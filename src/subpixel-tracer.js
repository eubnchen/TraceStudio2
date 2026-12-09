// 亚像素高精度矢量化引擎（用于黑白线稿 / 扫描自适应 / 渐变取轮廓及双色平涂图）：
// 1. 形态学纸底包络展平（取代会令笔画严重发胖的 Bradley-Roth 85% 硬阈值，准确锁定 50% 墨迹中线）
// 2. 渐近判定 Marching Squares（1/256 px 级线性插值等值线，无整数阶梯、无鞍点粘连）
// 3. 切角还原（把像素网格略微削钝的直角/锐角精准延长求交，恢复印刷级字脚与方端头）
// 4. 固定角点下的零收缩 Taubin 平滑（消除亚像素微抖而不圆角、不变细）
// 5. 长直边自动切分 + Philip Schneider 最小二乘三次贝塞尔拟合（圆弧极少节点且与直边 G1 相切）

import { formatNum } from './svg-engine.js';

function encodeSegs(segs, prec) {
  const out = [];
  for (const s of segs) {
    if (s.t === 'M') out.push(`M${formatNum(s.x, prec)} ${formatNum(s.y, prec)}`);
    else if (s.t === 'L') out.push(`L${formatNum(s.x, prec)} ${formatNum(s.y, prec)}`);
    else if (s.t === 'C') out.push(`C${formatNum(s.x1, prec)} ${formatNum(s.y1, prec)} ${formatNum(s.x2, prec)} ${formatNum(s.y2, prec)} ${formatNum(s.x, prec)} ${formatNum(s.y, prec)}`);
    else if (s.t === 'Z') out.push('Z');
  }
  return out.join(' ');
}

export const SUBPIXEL_MAX_PIXELS = 50_000_000;

/**
 * 温和的 3×3 双边保边去噪（仅在光照不均的拍照/扫描模式下使用，清理底纸颗粒而不糊掉字角）
 */
function bilateralDenoise3x3(src, w, h, rangeSigma = 18) {
  const out = new Float32Array(w * h);
  const inv2r2 = 1 / (2 * rangeSigma * rangeSigma);
  for (let y = 0; y < h; y++) {
    const ym = y > 0 ? y - 1 : 0;
    const yp = y + 1 < h ? y + 1 : h - 1;
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const xm = x > 0 ? x - 1 : 0;
      const xp = x + 1 < w ? x + 1 : w - 1;
      const c = src[row + x];
      let sum = c * 4;
      let wsum = 4;
      const acc = (v, sw) => {
        const d = v - c;
        const wt = sw * Math.exp(-d * d * inv2r2);
        sum += v * wt;
        wsum += wt;
      };
      acc(src[ym * w + x], 2);
      acc(src[yp * w + x], 2);
      acc(src[row + xm], 2);
      acc(src[row + xp], 2);
      acc(src[ym * w + xm], 1);
      acc(src[ym * w + xp], 1);
      acc(src[yp * w + xm], 1);
      acc(src[yp * w + xp], 1);
      out[row + x] = sum / wsum;
    }
  }
  return out;
}

/**
 * 4× 降采样可分离滑动最大值 + 平滑均值，快速估计不均光底纸亮度包络。
 * 用原图除以底纸包络后再取局部黑白中点，避免 Bradley-Roth 在亮底上把浅灰抗锯齿晕染误判为前景导致笔画发胖，
 * 同时避免粗黑边框/实心图形内部被掏空。
 */
function flattenUnevenIllumination(luma, w, h, windowPx = 0) {
  const ds = Math.max(2, Math.min(8, Math.round(Math.max(w, h) / 260)));
  const sw = Math.max(4, Math.ceil(w / ds));
  const sh = Math.max(4, Math.ceil(h / ds));
  const small = new Float32Array(sw * sh);
  small.fill(0);
  // 每个降采样块取最大亮度（略过纯黑墨迹）
  for (let y = 0; y < h; y++) {
    const sy = Math.min(sh - 1, (y / ds) | 0);
    const srow = sy * sw;
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const sx = Math.min(sw - 1, (x / ds) | 0);
      const v = luma[row + x];
      if (v > small[srow + sx]) small[srow + sx] = v;
    }
  }
  const baseWin = windowPx > 0 ? windowPx : Math.max(36, Math.round(Math.min(w, h) * 0.14));
  const rad = Math.max(3, Math.min(Math.max(sw, sh), Math.ceil(baseWin / (2 * ds))));

  // 水平 + 垂直单调队列滑动最大值
  const tmp = new Float32Array(sw * sh);
  const dil = new Float32Array(sw * sh);
  const dq = new Int32Array(Math.max(sw, sh) + 2);
  for (let y = 0; y < sh; y++) {
    const row = y * sw;
    let head = 0, tail = 0;
    for (let x = 0; x < sw + rad; x++) {
      if (x < sw) {
        const v = small[row + x];
        while (tail > head && small[row + dq[tail - 1]] <= v) tail--;
        dq[tail++] = x;
      }
      const outX = x - rad;
      if (outX >= 0) {
        while (head < tail && dq[head] < outX - rad) head++;
        tmp[row + outX] = small[row + dq[head]];
      }
    }
  }
  for (let x = 0; x < sw; x++) {
    let head = 0, tail = 0;
    for (let y = 0; y < sh + rad; y++) {
      if (y < sh) {
        const v = tmp[y * sw + x];
        while (tail > head && tmp[dq[tail - 1] * sw + x] <= v) tail--;
        dq[tail++] = y;
      }
      const outY = y - rad;
      if (outY >= 0) {
        while (head < tail && dq[head] < outY - rad) head++;
        dil[outY * sw + x] = tmp[dq[head] * sw + x];
      }
    }
  }

  // 两遍可分离盒式滤波，得到平滑纸底亮度场
  const br = Math.max(2, Math.round(rad * 0.75));
  const boxPass = (inp, out) => {
    const mid = new Float32Array(sw * sh);
    for (let y = 0; y < sh; y++) {
      const row = y * sw;
      let acc = 0, cnt = 0;
      for (let x = 0; x <= Math.min(sw - 1, br); x++) { acc += inp[row + x]; cnt++; }
      for (let x = 0; x < sw; x++) {
        mid[row + x] = acc / cnt;
        const addX = x + br + 1;
        const remX = x - br;
        if (addX < sw) { acc += inp[row + addX]; cnt++; }
        if (remX >= 0) { acc -= inp[row + remX]; cnt--; }
      }
    }
    for (let x = 0; x < sw; x++) {
      let acc = 0, cnt = 0;
      for (let y = 0; y <= Math.min(sh - 1, br); y++) { acc += mid[y * sw + x]; cnt++; }
      for (let y = 0; y < sh; y++) {
        out[y * sw + x] = acc / cnt;
        const addY = y + br + 1;
        const remY = y - br;
        if (addY < sh) { acc += mid[addY * sw + x]; cnt++; }
        if (remY >= 0) { acc -= mid[remY * sw + x]; cnt--; }
      }
    }
  };
  const bg = new Float32Array(sw * sh);
  boxPass(dil, tmp);
  boxPass(tmp, bg);

  // 双线性上采样并归一化纸底到 255
  const norm = new Float32Array(w * h);
  const hist = new Uint32Array(256);
  for (let y = 0; y < h; y++) {
    const fy = (y + 0.5) / ds - 0.5;
    const y0 = Math.max(0, Math.min(sh - 1, Math.floor(fy)));
    const y1 = Math.min(sh - 1, y0 + 1);
    const wy = Math.max(0, Math.min(1, fy - y0));
    const r0 = y0 * sw, r1 = y1 * sw;
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const fx = (x + 0.5) / ds - 0.5;
      const x0 = Math.max(0, Math.min(sw - 1, Math.floor(fx)));
      const x1 = Math.min(sw - 1, x0 + 1);
      const wx = Math.max(0, Math.min(1, fx - x0));
      const b0 = bg[r0 + x0] * (1 - wx) + bg[r0 + x1] * wx;
      const b1 = bg[r1 + x0] * (1 - wx) + bg[r1 + x1] * wx;
      const paper = Math.max(28, b0 * (1 - wy) + b1 * wy);
      const nv = Math.max(0, Math.min(255, (luma[row + x] / paper) * 255));
      norm[row + x] = nv;
      hist[nv | 0]++;
    }
  }

  // Otsu / 墨迹底色中点估计：自动贴合真实 50% 抗锯齿边缘（兼容浅灰墨与浓黑墨）
  const total = w * h;
  let sumAll = 0;
  for (let i = 0; i < 256; i++) sumAll += i * hist[i];
  let wB = 0, sumB = 0, bestVar = -1, otsu = 136;
  for (let t = 16; t < 245; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const diff = mB - mF;
    const between = wB * wF * diff * diff;
    if (between > bestVar) {
      bestVar = between;
      otsu = (mB + mF) * 0.5;
    }
  }
  return { field: norm, autoLevel: Math.max(48, Math.min(228, otsu)) };
}

/**
 * 渐近判定 Marching Squares 提取严格闭合的亚像素等值线（前景为 field < level）。
 * 输出闭合多边形列表，每个元素为 Float64Array [x0, y0, x1, y1, ...]。
 */
function extractIsoContours(field, w, h, level, minArea) {
  // 虚拟外扩 1 px 纸底（255）确保触边图形闭合在原画布边界，零额外整图内存拷贝（兼容 8K 5760×7680）
  const pw = w + 2;
  const ph = h + 2;

  // 边索引编码：
  // 水平边 (gx in [0, pw-2], gy in [0, ph-1]): id = gy * pw + gx
  // 垂直边 (gx in [0, pw-1], gy in [0, ph-2]): id = hStride + gy * pw + gx
  const hStride = pw * ph;
  const edgeNext = new Map();
  const edgePtX = new Map();
  const edgePtY = new Map();

  const interp = (v0, v1) => {
    const d = v1 - v0;
    if (Math.abs(d) < 1e-6) return 0.5;
    const t = (level - v0) / d;
    return t < 1e-3 ? 1e-3 : (t > 1 - 1e-3 ? 1 - 1e-3 : t);
  };

  const clampX = (x) => (x < 0 ? 0 : (x > w ? w : x));
  const clampY = (y) => (y < 0 ? 0 : (y > h ? h : y));

  const addSeg = (eFrom, fx, fy, eTo, tx, ty) => {
    edgeNext.set(eFrom, eTo);
    edgePtX.set(eFrom, clampX(fx));
    edgePtY.set(eFrom, clampY(fy));
    if (!edgePtX.has(eTo)) {
      edgePtX.set(eTo, clampX(tx));
      edgePtY.set(eTo, clampY(ty));
    }
  };

  // 角点位定义（y 向下，保持前景在有向边左侧）：
  // bit0: TL (x, y), bit1: TR (x+1, y), bit2: BR (x+1, y+1), bit3: BL (x, y+1)
  // 边编号：0=Top, 1=Right, 2=Bottom, 3=Left
  for (let y = 0; y < ph - 1; y++) {
    const r0 = y * pw;
    const r1 = r0 + pw;
    const fy0 = y - 1;
    const fy1 = y;
    const inY0 = fy0 >= 0 && fy0 < h;
    const inY1 = fy1 >= 0 && fy1 < h;
    const innerRow = inY0 && inY1;
    const fr0 = fy0 * w;
    const fr1 = fy1 * w;
    for (let x = 0; x < pw - 1; x++) {
      let v0, v1, v2, v3;
      if (innerRow && x >= 1 && x < w) {
        v0 = field[fr0 + x - 1];
        v1 = field[fr0 + x];
        v2 = field[fr1 + x];
        v3 = field[fr1 + x - 1];
      } else {
        const fx0 = x - 1;
        const fx1 = x;
        const inX0 = fx0 >= 0 && fx0 < w;
        const inX1 = fx1 >= 0 && fx1 < w;
        v0 = (inY0 && inX0) ? field[fr0 + fx0] : 255;
        v1 = (inY0 && inX1) ? field[fr0 + fx1] : 255;
        v2 = (inY1 && inX1) ? field[fr1 + fx1] : 255;
        v3 = (inY1 && inX0) ? field[fr1 + fx0] : 255;
      }
      const mask = (v0 < level ? 1 : 0)
        | (v1 < level ? 2 : 0)
        | (v2 < level ? 4 : 0)
        | (v3 < level ? 8 : 0);
      if (mask === 0 || mask === 15) continue;

      // 映射到原图坐标：pad(1,1) 对应像素 (0,0) 的中心 (0.5, 0.5)
      const ox = x - 0.5;
      const oy = y - 0.5;
      const eTop = r0 + x;
      const eBot = r1 + x;
      const eLeft = hStride + r0 + x;
      const eRight = hStride + r0 + x + 1;

      const emit = (a, b) => {
        let ax, ay, bx, by, ea, eb;
        if (a === 0) { ea = eTop; ax = ox + interp(v0, v1); ay = oy; }
        else if (a === 1) { ea = eRight; ax = ox + 1; ay = oy + interp(v1, v2); }
        else if (a === 2) { ea = eBot; ax = ox + interp(v3, v2); ay = oy + 1; }
        else { ea = eLeft; ax = ox; ay = oy + interp(v0, v3); }

        if (b === 0) { eb = eTop; bx = ox + interp(v0, v1); by = oy; }
        else if (b === 1) { eb = eRight; bx = ox + 1; by = oy + interp(v1, v2); }
        else if (b === 2) { eb = eBot; bx = ox + interp(v3, v2); by = oy + 1; }
        else { eb = eLeft; bx = ox; by = oy + interp(v0, v3); }

        addSeg(ea, ax, ay, eb, bx, by);
      };

      switch (mask) {
        case 1: emit(0, 3); break;
        case 2: emit(1, 0); break;
        case 3: emit(1, 3); break;
        case 4: emit(2, 1); break;
        case 6: emit(2, 0); break;
        case 7: emit(2, 3); break;
        case 8: emit(3, 2); break;
        case 9: emit(0, 2); break;
        case 11: emit(1, 2); break;
        case 12: emit(3, 1); break;
        case 13: emit(0, 1); break;
        case 14: emit(3, 0); break;
        case 5: {
          const den = (v0 + v2) - (v1 + v3);
          const center = Math.abs(den) > 1e-6 ? (v0 * v2 - v1 * v3) / den : 0.25 * (v0 + v1 + v2 + v3);
          if (center < level) { emit(0, 1); emit(2, 3); }
          else { emit(0, 3); emit(2, 1); }
          break;
        }
        case 10: {
          const den = (v0 + v2) - (v1 + v3);
          const center = Math.abs(den) > 1e-6 ? (v0 * v2 - v1 * v3) / den : 0.25 * (v0 + v1 + v2 + v3);
          if (center < level) { emit(1, 2); emit(3, 0); }
          else { emit(1, 0); emit(3, 2); }
          break;
        }
      }
    }
  }

  const visited = new Set();
  const loops = [];
  for (const start of edgeNext.keys()) {
    if (visited.has(start)) continue;
    const coords = [];
    let cur = start;
    while (cur !== undefined && !visited.has(cur)) {
      visited.add(cur);
      const px = edgePtX.get(cur);
      const py = edgePtY.get(cur);
      const len = coords.length;
      if (len === 0 || Math.hypot(px - coords[len - 2], py - coords[len - 1]) > 1e-3) {
        coords.push(px, py);
      }
      cur = edgeNext.get(cur);
      if (cur === start) break;
    }
    if (coords.length >= 6) {
      // 去除首尾重合点
      const last = coords.length;
      if (Math.hypot(coords[0] - coords[last - 2], coords[1] - coords[last - 1]) <= 1e-3) {
        coords.length -= 2;
      }
    }
    const n = coords.length / 2;
    if (n < 3) continue;
    let area2 = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      area2 += coords[i * 2] * coords[j * 2 + 1] - coords[j * 2] * coords[i * 2 + 1];
    }
    if (Math.abs(area2) * 0.5 < minArea) continue;
    loops.push(Float64Array.from(coords));
  }
  return loops;
}

/**
 * 切角还原：还原抗锯齿 Marching Squares 在尖角/直角端头处切出的单格斜切面，
 * 把两侧直边精确延长求交并锁定为硬角点，让中英文字脚与矩形端头利落笔直。
 */
function sharpenGridCorners(coords, w, h) {
  const n = coords.length / 2;
  if (n < 6) return { pts: coords, pinned: new Uint8Array(n) };
  const px = (i) => coords[((i % n) + n) % n * 2];
  const py = (i) => coords[((i % n) + n) % n * 2 + 1];

  // 从索引 i 沿方向 dir (±1) 累计约 targetLen 弧长拟合方向向量
  const armFit = (i, dir, targetLen) => {
    const ax = px(i), ay = py(i);
    let acc = 0, lastX = ax, lastY = ay, endIdx = i;
    let maxSteps = Math.min(8, Math.floor(n / 3));
    const samples = [[ax, ay]];
    for (let s = 1; s <= maxSteps; s++) {
      const idx = i + dir * s;
      const cx = px(idx), cy = py(idx);
      const step = Math.hypot(cx - lastX, cy - lastY);
      acc += step;
      lastX = cx; lastY = cy; endIdx = idx;
      samples.push([cx, cy]);
      if (acc >= targetLen) break;
    }
    if (acc < 1.35 || samples.length < 2) return null;
    const dx = lastX - ax, dy = lastY - ay;
    const len = Math.hypot(dx, dy);
    if (len < 1.3) return null;
    const ux = dx / len, uy = dy / len;
    let maxDev = 0;
    for (const [sx, sy] of samples) {
      const dev = Math.abs((sx - ax) * (-uy) + (sy - ay) * ux);
      if (dev > maxDev) maxDev = dev;
    }
    if (maxDev > 0.16) return null;
    return { x: ax, y: ay, ux, uy, dev: maxDev, endIdx };
  };

  const replace = new Map(); // startIdx -> { skip, x, y }
  const used = new Uint8Array(n);

  for (let i = 0; i < n; i++) {
    if (used[i]) continue;
    let best = null;
    for (const gap of [0, 1, 2]) {
      const iL = i;
      const iR = (i + gap) % n;
      // 跳过过长的过渡段（那是小圆角而不是单格采样切角）
      let chordSum = 0;
      for (let g = 0; g < gap; g++) {
        chordSum += Math.hypot(px(i + g + 1) - px(i + g), py(i + g + 1) - py(i + g));
      }
      if (chordSum > 1.75) continue;
      const left = armFit(iL, -1, 2.3);
      const right = armFit(iR, 1, 2.3);
      if (!left || !right) continue;
      // 两条射线指向角点内部：v1 = -left.u, v2 = right.u
      const v1x = -left.ux, v1y = -left.uy;
      const v2x = right.ux, v2y = right.uy;
      const dot = v1x * v2x + v1y * v2y;
      if (dot > 0.72) continue; // 转角 < ~44°，不是硬角
      const cross = left.ux * right.uy - left.uy * right.ux;
      if (Math.abs(cross) < 0.25) continue;
      const rx = right.x - left.x, ry = right.y - left.y;
      const t = (rx * right.uy - ry * right.ux) / cross;
      const ix = left.x + t * left.ux;
      const iy = left.y + t * left.uy;
      if (ix < -0.5 || iy < -0.5 || ix > w + 0.5 || iy > h + 0.5) continue;
      const midX = (left.x + right.x) * 0.5;
      const midY = (left.y + right.y) * 0.5;
      const shift = Math.hypot(ix - midX, iy - midY);
      if (shift > 0.92) continue;
      const score = (1 - dot) - shift * 0.35 - (left.dev + right.dev) * 2;
      if (!best || score > best.score) {
        best = { gap, ix: Math.max(0, Math.min(w, ix)), iy: Math.max(0, Math.min(h, iy)), score };
      }
    }
    if (best) {
      let conflict = false;
      for (let g = 0; g <= best.gap; g++) {
        if (used[(i + g) % n]) { conflict = true; break; }
      }
      if (conflict) continue;
      for (let g = 0; g <= best.gap; g++) used[(i + g) % n] = 1;
      replace.set(i, { gap: best.gap, x: best.ix, y: best.iy });
    }
  }

  const out = [];
  const pinArr = [];
  const skipped = new Uint8Array(n);
  for (const [idx, info] of replace.entries()) {
    for (let g = 1; g <= info.gap; g++) skipped[(idx + g) % n] = 1;
  }
  for (let i = 0; i < n; i++) {
    if (skipped[i]) continue;
    const rep = replace.get(i);
    if (rep) {
      out.push(rep.x, rep.y);
      pinArr.push(1);
    } else {
      out.push(coords[i * 2], coords[i * 2 + 1]);
      pinArr.push(0);
    }
  }
  return { pts: Float64Array.from(out), pinned: Uint8Array.from(pinArr) };
}

/**
 * 结合切角还原角点与多尺度弧长弦向量转角检测尖角（保留平滑曲线与圆弧）。
 */
function detectCorners(pts, pinned, cornerDeg = 52) {
  const n = pts.length / 2;
  const corners = Uint8Array.from(pinned);
  if (n < 5) return corners;
  const cosThresh = Math.cos((cornerDeg * Math.PI) / 180);
  const score = new Float64Array(n);

  const stepPoint = (start, dir, targetArc) => {
    let acc = 0;
    let prev = start;
    const maxStep = Math.min(10, Math.floor(n / 3));
    for (let s = 1; s <= maxStep; s++) {
      const cur = ((start + dir * s) % n + n) % n;
      const dx = pts[cur * 2] - pts[prev * 2];
      const dy = pts[cur * 2 + 1] - pts[prev * 2 + 1];
      acc += Math.hypot(dx, dy);
      prev = cur;
      if (pinned[cur] && acc >= 0.8) break;
      if (acc >= targetArc) break;
    }
    return [pts[prev * 2], pts[prev * 2 + 1]];
  };

  for (let i = 0; i < n; i++) {
    if (corners[i]) { score[i] = 2; continue; }
    const cx = pts[i * 2], cy = pts[i * 2 + 1];
    // 兼顾短尺度（小字撇捺尖端）与中尺度（正常折角）
    let worstCos = 1;
    for (const span of [1.8, 3.0]) {
      const [bx, by] = stepPoint(i, -1, span);
      const [fx, fy] = stepPoint(i, 1, span);
      const v1x = cx - bx, v1y = cy - by;
      const v2x = fx - cx, v2y = fy - cy;
      const l1 = Math.hypot(v1x, v1y);
      const l2 = Math.hypot(v2x, v2y);
      if (l1 < 0.7 || l2 < 0.7) continue;
      const c = (v1x * v2x + v1y * v2y) / (l1 * l2);
      if (c < worstCos) worstCos = c;
    }
    if (worstCos < cosThresh) {
      score[i] = 1 - worstCos;
    }
  }

  // 非极大值抑制（同一折角仅留最锐利 1 个锚点）
  for (let i = 0; i < n; i++) {
    if (corners[i] || score[i] <= 0) continue;
    let isMax = true;
    for (const dir of [-1, 1]) {
      let acc = 0, prev = i;
      for (let s = 1; s <= 5; s++) {
        const nb = ((i + dir * s) % n + n) % n;
        acc += Math.hypot(pts[nb * 2] - pts[prev * 2], pts[nb * 2 + 1] - pts[prev * 2 + 1]);
        prev = nb;
        if (acc > 2.6) break;
        if (corners[nb] || score[nb] > score[i] || (score[nb] === score[i] && nb < i)) {
          isMax = false;
          break;
        }
      }
      if (!isMax) break;
    }
    if (isMax) corners[i] = 1;
  }
  return corners;
}

/**
 * 零收缩 Taubin 平滑（λ / μ 交替），硬角点完全钉死不动。
 */
function smoothBetweenCorners(pts, corners, passes = 2) {
  const n = pts.length / 2;
  if (n < 5) return pts;
  let cur = Float64Array.from(pts);
  let nxt = new Float64Array(cur.length);
  const factors = [0.42, -0.43];
  for (let p = 0; p < passes; p++) {
    for (const lam of factors) {
      for (let i = 0; i < n; i++) {
        const o = i * 2;
        if (corners[i]) {
          nxt[o] = cur[o];
          nxt[o + 1] = cur[o + 1];
          continue;
        }
        const im = (i === 0 ? n - 1 : i - 1) * 2;
        const ip = (i === n - 1 ? 0 : i + 1) * 2;
        const d1 = Math.hypot(cur[o] - cur[im], cur[o + 1] - cur[im + 1]);
        const d2 = Math.hypot(cur[ip] - cur[o], cur[ip + 1] - cur[o + 1]);
        if (d1 + d2 < 1e-6) {
          nxt[o] = cur[o];
          nxt[o + 1] = cur[o + 1];
          continue;
        }
        const w1 = d2 / (d1 + d2);
        const w2 = 1 - w1;
        const avgX = cur[im] * w1 + cur[ip] * w2;
        const avgY = cur[im + 1] * w1 + cur[ip + 1] * w2;
        nxt[o] = cur[o] + lam * (avgX - cur[o]);
        nxt[o + 1] = cur[o + 1] + lam * (avgY - cur[o + 1]);
      }
      const swap = cur;
      cur = nxt;
      nxt = swap;
    }
  }
  return cur;
}

// ==================== Philip Schneider 三次贝塞尔曲线拟合 ====================
function evalCubic(b0x, b0y, b1x, b1y, b2x, b2y, b3x, b3y, t) {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return [
    mt2 * mt * b0x + 3 * mt2 * t * b1x + 3 * mt * t2 * b2x + t2 * t * b3x,
    mt2 * mt * b0y + 3 * mt2 * t * b1y + 3 * mt * t2 * b2y + t2 * t * b3y,
  ];
}

function unitVec(dx, dy) {
  const l = Math.hypot(dx, dy);
  return l > 1e-8 ? [dx / l, dy / l] : [1, 0];
}

function estimateLeftTangent(pts, first, last) {
  const x0 = pts[first * 2], y0 = pts[first * 2 + 1];
  for (let i = first + 1; i <= last; i++) {
    const dx = pts[i * 2] - x0, dy = pts[i * 2 + 1] - y0;
    if (Math.hypot(dx, dy) >= 1.5 || i === last) return unitVec(dx, dy);
  }
  return [1, 0];
}

function estimateRightTangent(pts, first, last) {
  const x0 = pts[last * 2], y0 = pts[last * 2 + 1];
  for (let i = last - 1; i >= first; i--) {
    const dx = pts[i * 2] - x0, dy = pts[i * 2 + 1] - y0;
    if (Math.hypot(dx, dy) >= 1.5 || i === first) return unitVec(dx, dy);
  }
  return [-1, 0];
}

function estimateCenterTangent(pts, center, first, last) {
  const p = Math.max(first, center - 1);
  const q = Math.min(last, center + 1);
  const v1x = pts[p * 2] - pts[center * 2], v1y = pts[p * 2 + 1] - pts[center * 2 + 1];
  const v2x = pts[center * 2] - pts[q * 2], v2y = pts[center * 2 + 1] - pts[q * 2 + 1];
  const dx = (v1x + v2x) * 0.5;
  const dy = (v1y + v2y) * 0.5;
  if (Math.hypot(dx, dy) < 1e-6) return unitVec(-v1y, v1x);
  return unitVec(dx, dy);
}

function chordLengthParam(pts, first, last) {
  const len = last - first + 1;
  const u = new Float64Array(len);
  for (let i = 1; i < len; i++) {
    const o = (first + i) * 2;
    u[i] = u[i - 1] + Math.hypot(pts[o] - pts[o - 2], pts[o + 1] - pts[o - 1]);
  }
  const total = u[len - 1];
  if (total > 1e-8) {
    for (let i = 1; i < len; i++) u[i] /= total;
  }
  u[len - 1] = 1;
  return u;
}

function generateBezier(pts, first, last, u, t1x, t1y, t2x, t2y) {
  const p0x = pts[first * 2], p0y = pts[first * 2 + 1];
  const p3x = pts[last * 2], p3y = pts[last * 2 + 1];
  let c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0;
  const count = last - first + 1;
  for (let i = 0; i < count; i++) {
    const t = u[i], mt = 1 - t;
    const b0 = mt * mt * mt;
    const b1 = 3 * mt * mt * t;
    const b2 = 3 * mt * t * t;
    const b3 = t * t * t;
    const a1x = t1x * b1, a1y = t1y * b1;
    const a2x = t2x * b2, a2y = t2y * b2;
    c00 += a1x * a1x + a1y * a1y;
    c01 += a1x * a2x + a1y * a2y;
    c11 += a2x * a2x + a2y * a2y;
    const o = (first + i) * 2;
    const tx = pts[o] - (p0x * (b0 + b1) + p3x * (b2 + b3));
    const ty = pts[o + 1] - (p0y * (b0 + b1) + p3y * (b2 + b3));
    x0 += a1x * tx + a1y * ty;
    x1 += a2x * tx + a2y * ty;
  }
  const detC0C1 = c00 * c11 - c01 * c01;
  const detC0X = c00 * x1 - c01 * x0;
  const detXC1 = x0 * c11 - x1 * c01;
  let alphaL = Math.abs(detC0C1) > 1e-10 ? detXC1 / detC0C1 : 0;
  let alphaR = Math.abs(detC0C1) > 1e-10 ? detC0X / detC0C1 : 0;
  const segLen = Math.hypot(p3x - p0x, p3y - p0y);
  const eps = 1e-6 * segLen;
  if (alphaL < eps || alphaR < eps || alphaL > segLen * 1.4 || alphaR > segLen * 1.4) {
    alphaL = alphaR = segLen / 3;
  }
  return [p0x, p0y, p0x + t1x * alphaL, p0y + t1y * alphaL, p3x + t2x * alphaR, p3y + t2y * alphaR, p3x, p3y];
}

function computeMaxError(pts, first, last, bez, u) {
  let maxDist = 0;
  let split = Math.floor((first + last) / 2);
  const [b0x, b0y, b1x, b1y, b2x, b2y, b3x, b3y] = bez;
  for (let i = first + 1; i < last; i++) {
    const [qx, qy] = evalCubic(b0x, b0y, b1x, b1y, b2x, b2y, b3x, b3y, u[i - first]);
    const o = i * 2;
    const dx = qx - pts[o], dy = qy - pts[o + 1];
    const d2 = dx * dx + dy * dy;
    if (d2 >= maxDist) {
      maxDist = d2;
      split = i;
    }
  }
  return [maxDist, split];
}

function reparameterize(pts, first, last, u, bez) {
  const [b0x, b0y, b1x, b1y, b2x, b2y, b3x, b3y] = bez;
  const q10x = 3 * (b1x - b0x), q10y = 3 * (b1y - b0y);
  const q11x = 3 * (b2x - b1x), q11y = 3 * (b2y - b1y);
  const q12x = 3 * (b3x - b2x), q12y = 3 * (b3y - b2y);
  const q20x = 2 * (q11x - q10x), q20y = 2 * (q11y - q10y);
  const q21x = 2 * (q12x - q11x), q21y = 2 * (q12y - q11y);
  const out = new Float64Array(u.length);
  out[u.length - 1] = 1;
  for (let i = 1; i < u.length - 1; i++) {
    const t = u[i], mt = 1 - t;
    const [qx, qy] = evalCubic(b0x, b0y, b1x, b1y, b2x, b2y, b3x, b3y, t);
    const d1x = mt * mt * q10x + 2 * mt * t * q11x + t * t * q12x;
    const d1y = mt * mt * q10y + 2 * mt * t * q11y + t * t * q12y;
    const d2x = mt * q20x + t * q21x;
    const d2y = mt * q20y + t * q21y;
    const o = (first + i) * 2;
    const rx = qx - pts[o], ry = qy - pts[o + 1];
    const num = rx * d1x + ry * d1y;
    const den = d1x * d1x + d1y * d1y + rx * d2x + ry * d2y;
    let nt = Math.abs(den) > 1e-10 ? t - num / den : t;
    if (nt <= out[i - 1]) nt = t;
    else if (nt >= 1) nt = (out[i - 1] + 1) * 0.5;
    out[i] = nt;
  }
  return out;
}

function spanMaxLineDev(pts, first, last) {
  const ax = pts[first * 2], ay = pts[first * 2 + 1];
  const bx = pts[last * 2], by = pts[last * 2 + 1];
  const dx = bx - ax, dy = by - ay;
  const L = Math.hypot(dx, dy);
  if (L < 1e-6) return { L: 0, maxAbs: 0, oneSided: false };
  const nx = -dy / L, ny = dx / L;
  let maxAbs = 0, minS = 0, maxS = 0;
  for (let i = first + 1; i < last; i++) {
    const sd = (pts[i * 2] - ax) * nx + (pts[i * 2 + 1] - ay) * ny;
    const ad = Math.abs(sd);
    if (ad > maxAbs) maxAbs = ad;
    if (sd < minS) minS = sd;
    if (sd > maxS) maxS = sd;
  }
  return { L, maxAbs, oneSided: minS > -0.06 || maxS < 0.06 };
}

function fitCubicSpan(pts, first, last, t1x, t1y, t2x, t2y, errTol, out, depth = 0) {
  const count = last - first + 1;
  if (count <= 2) {
    out.push({ t: 'L', x: pts[last * 2], y: pts[last * 2 + 1] });
    return;
  }
  const dev = spanMaxLineDev(pts, first, last);
  const lineTol = dev.oneSided ? Math.min(0.28, errTol * 0.62) : Math.min(0.48, errTol * 0.95);
  if (dev.maxAbs <= lineTol && (dev.L < 10 || dev.maxAbs / dev.L <= 0.014)) {
    out.push({ t: 'L', x: pts[last * 2], y: pts[last * 2 + 1] });
    return;
  }
  const errSq = errTol * errTol;
  const iterErr = errSq * 4;
  let u = chordLengthParam(pts, first, last);
  let bez = generateBezier(pts, first, last, u, t1x, t1y, t2x, t2y);
  let [maxErr, split] = computeMaxError(pts, first, last, bez, u);
  if (maxErr > errSq && maxErr < iterErr) {
    for (let it = 0; it < 4; it++) {
      const uPrime = reparameterize(pts, first, last, u, bez);
      const bPrime = generateBezier(pts, first, last, uPrime, t1x, t1y, t2x, t2y);
      const [ePrime, sPrime] = computeMaxError(pts, first, last, bPrime, uPrime);
      if (ePrime < maxErr) {
        u = uPrime; bez = bPrime; maxErr = ePrime; split = sPrime;
      }
      if (maxErr <= errSq) break;
    }
  }
  if (maxErr <= errSq || depth >= 14 || count <= 3) {
    out.push({ t: 'C', x1: bez[2], y1: bez[3], x2: bez[4], y2: bez[5], x: bez[6], y: bez[7] });
    return;
  }
  const sIdx = Math.max(first + 1, Math.min(last - 1, split));
  const [tcx, tcy] = estimateCenterTangent(pts, sIdx, first, last);
  fitCubicSpan(pts, first, sIdx, t1x, t1y, tcx, tcy, errTol, out, depth + 1);
  fitCubicSpan(pts, sIdx, last, -tcx, -tcy, t2x, t2y, errTol, out, depth + 1);
}

/**
 * 在两硬角点之间（含圆角矩形整圈闭合无硬角点路径）先切出笔直长边作为精确 L，
 * 再对相邻弧段用端切线钉死的 Philip Schneider 拟合，保证直边绝对平直且圆角顺滑相切。
 */
function fitSpanWithStraightRuns(chain, closedNoCorners, errTol, out) {
  const m = chain.length / 2;
  if (m < 2) return;
  const flatTol = Math.min(0.18, Math.max(0.09, errTol * 0.36));
  const minRunLen = 11.0;

  // 若无硬角点且整圈是一条平滑曲线，优先尝试找出最长平直边并旋转起点到直边开头
  let pts = chain;
  if (closedNoCorners && m >= 14) {
    const ring = m - 1;
    const isFlatRing = (s, len) => {
      const ax = chain[s * 2], ay = chain[s * 2 + 1];
      const e = (s + len) % ring;
      const bx = chain[e * 2], by = chain[e * 2 + 1];
      const L = Math.hypot(bx - ax, by - ay);
      if (L < minRunLen) return 0;
      const nx = -(by - ay) / L, ny = (bx - ax) / L;
      let minS = 0, maxS = 0;
      for (let k = 1; k < len; k++) {
        const idx = (s + k) % ring;
        const sd = (chain[idx * 2] - ax) * nx + (chain[idx * 2 + 1] - ay) * ny;
        if (Math.abs(sd) > flatTol) return 0;
        if (sd < minS) minS = sd;
        if (sd > maxS) maxS = sd;
      }
      if ((minS > -0.04 || maxS < 0.04) && Math.max(-minS, maxS) > 0.085) return 0;
      return L;
    };
    let bestStart = -1, bestL = 0;
    for (let s = 0; s < ring; s += 2) {
      let step = 6;
      while (step < ring - 6 && isFlatRing(s, step) > 0) step += 2;
      const L = isFlatRing(s, Math.max(6, step - 2));
      if (L > bestL) { bestL = L; bestStart = s; }
    }
    if (bestStart > 0) {
      const rot = new Float64Array(m * 2);
      for (let k = 0; k < m; k++) {
        const src = (bestStart + k) % ring;
        rot[k * 2] = chain[src * 2];
        rot[k * 2 + 1] = chain[src * 2 + 1];
      }
      pts = rot;
    } else if (bestStart === -1) {
      // 纯圆/椭圆（无长直边）：对半切成两段并用对称切线拟合（圆仅 4~8 段曲线）
      const mid = Math.floor(ring / 2);
      const [t0x, t0y] = estimateCenterTangent(pts, mid, 0, ring);
      const txS = pts[2] - pts[(ring - 1) * 2];
      const tyS = pts[3] - pts[(ring - 1) * 2 + 1];
      const [tsx, tsy] = unitVec(txS, tyS);
      out.push({ t: 'M', x: pts[0], y: pts[1] });
      fitCubicSpan(pts, 0, mid, tsx, tsy, t0x, t0y, errTol, out, 0);
      fitCubicSpan(pts, mid, ring, -t0x, -t0y, -tsx, -tsy, errTol, out, 0);
      return;
    }
    out.push({ t: 'M', x: pts[0], y: pts[1] });
  }

  // 切分 genuinely 平直长边与弧段（单侧拱起 > 0.085 px 即留给三次贝塞尔，避免把椭圆/叶片切成多边形折线）
  const pieces = [];
  let i = 0;
  let curveStart = 0;
  while (i < m - 5) {
    let bestJ = -1;
    for (let j = i + 5; j < m; j++) {
      const dev = spanMaxLineDev(pts, i, j);
      if (dev.maxAbs > flatTol) break;
      if (dev.oneSided && dev.maxAbs > 0.085) break;
      if (dev.L >= minRunLen) bestJ = j;
    }
    if (bestJ > i) {
      if (i > curveStart) pieces.push({ line: false, a: curveStart, b: i });
      pieces.push({ line: true, a: i, b: bestJ });
      i = bestJ;
      curveStart = bestJ;
    } else {
      i++;
    }
  }
  if (curveStart < m - 1) pieces.push({ line: false, a: curveStart, b: m - 1 });

  for (let pi = 0; pi < pieces.length; pi++) {
    const pc = pieces[pi];
    if (pc.line) {
      out.push({ t: 'L', x: pts[pc.b * 2], y: pts[pc.b * 2 + 1] });
      continue;
    }
    const prev = pieces[pi - 1] || (closedNoCorners ? pieces[pieces.length - 1] : null);
    const next = pieces[pi + 1] || (closedNoCorners ? pieces[0] : null);
    const [t1x, t1y] = prev?.line
      ? unitVec(pts[prev.b * 2] - pts[prev.a * 2], pts[prev.b * 2 + 1] - pts[prev.a * 2 + 1])
      : estimateLeftTangent(pts, pc.a, pc.b);
    const [t2x, t2y] = next?.line
      ? unitVec(pts[next.a * 2] - pts[next.b * 2], pts[next.a * 2 + 1] - pts[next.b * 2 + 1])
      : estimateRightTangent(pts, pc.a, pc.b);
    fitCubicSpan(pts, pc.a, pc.b, t1x, t1y, t2x, t2y, errTol, out, 0);
  }
}

function mergeCollinearLines(segs, distTol = 0.09) {
  if (segs.length < 4) return segs;
  const out = [segs[0]];
  let runStart = segs[0];
  const mids = [];
  for (let i = 1; i < segs.length; i++) {
    const s = segs[i];
    const prev = out[out.length - 1];
    if (s.t === 'L' && prev.t === 'L') {
      const ax = runStart.x, ay = runStart.y;
      const bx = s.x, by = s.y;
      const L = Math.hypot(bx - ax, by - ay);
      let ok = L > 1e-4;
      if (ok) {
        const ux = (bx - ax) / L, uy = (by - ay) / L;
        const nx = -uy, ny = ux;
        const check = (pt) => {
          const proj = (pt.x - ax) * ux + (pt.y - ay) * uy;
          return proj >= -0.05 && proj <= L + 0.05 && Math.abs((pt.x - ax) * nx + (pt.y - ay) * ny) <= distTol;
        };
        if (!check(prev)) ok = false;
        for (let k = 0; ok && k < mids.length; k++) {
          if (!check(mids[k])) ok = false;
        }
      }
      if (ok) {
        mids.push(prev);
        out[out.length - 1] = s;
        continue;
      }
      runStart = prev;
      mids.length = 0;
    } else {
      runStart = prev.t === 'Z' ? s : prev;
      mids.length = 0;
    }
    out.push(s);
  }
  return out;
}

function fitContourToSegs(rawLoop, w, h, { errTol, straightenLines, isPolygon }) {
  const { pts: sharpPts, pinned } = sharpenGridCorners(rawLoop, w, h);
  const corners = detectCorners(sharpPts, pinned, 52);
  const pts = isPolygon ? sharpPts : smoothBetweenCorners(sharpPts, corners, 2);
  const n = pts.length / 2;
  if (n < 3) return [];

  const cIdx = [];
  for (let i = 0; i < n; i++) {
    if (corners[i]) cIdx.push(i);
  }

  const out = [];
  if (cIdx.length === 0) {
    const closed = new Float64Array((n + 1) * 2);
    closed.set(pts, 0);
    closed[n * 2] = pts[0];
    closed[n * 2 + 1] = pts[1];
    if (isPolygon) {
      out.push({ t: 'M', x: closed[0], y: closed[1] });
      rdpEmit(closed, 0, n, errTol, out);
    } else if (straightenLines) {
      fitSpanWithStraightRuns(closed, true, errTol, out);
    } else {
      const mid = Math.floor(n / 2);
      const [t0x, t0y] = estimateCenterTangent(closed, mid, 0, n);
      const [tsx, tsy] = unitVec(closed[2] - closed[(n - 1) * 2], closed[3] - closed[(n - 1) * 2 + 1]);
      out.push({ t: 'M', x: closed[0], y: closed[1] });
      fitCubicSpan(closed, 0, mid, tsx, tsy, t0x, t0y, errTol, out, 0);
      fitCubicSpan(closed, mid, n, -t0x, -t0y, -tsx, -tsy, errTol, out, 0);
    }
    out.push({ t: 'Z' });
    return mergeCollinearLines(out);
  }

  out.push({ t: 'M', x: pts[cIdx[0] * 2], y: pts[cIdx[0] * 2 + 1] });
  for (let ci = 0; ci < cIdx.length; ci++) {
    const s = cIdx[ci];
    const e = cIdx[(ci + 1) % cIdx.length];
    const steps = e > s ? (e - s) : (n - s + e);
    if (steps <= 0) continue;
    const chain = new Float64Array((steps + 1) * 2);
    for (let k = 0; k <= steps; k++) {
      const idx = (s + k) % n;
      chain[k * 2] = pts[idx * 2];
      chain[k * 2 + 1] = pts[idx * 2 + 1];
    }
    if (isPolygon) {
      rdpEmit(chain, 0, steps, errTol, out);
    } else if (straightenLines) {
      fitSpanWithStraightRuns(chain, false, errTol, out);
    } else {
      const [t1x, t1y] = estimateLeftTangent(chain, 0, steps);
      const [t2x, t2y] = estimateRightTangent(chain, 0, steps);
      fitCubicSpan(chain, 0, steps, t1x, t1y, t2x, t2y, errTol, out, 0);
    }
  }
  out.push({ t: 'Z' });
  return mergeCollinearLines(out);
}

function rdpEmit(pts, first, last, tol, out) {
  if (last <= first + 1) {
    out.push({ t: 'L', x: pts[last * 2], y: pts[last * 2 + 1] });
    return;
  }
  const ax = pts[first * 2], ay = pts[first * 2 + 1];
  const bx = pts[last * 2], by = pts[last * 2 + 1];
  const dx = bx - ax, dy = by - ay;
  const L = Math.hypot(dx, dy);
  let maxD = -1, idx = first;
  for (let i = first + 1; i < last; i++) {
    const d = L > 1e-6
      ? Math.abs((pts[i * 2] - ax) * dy - (pts[i * 2 + 1] - ay) * dx) / L
      : Math.hypot(pts[i * 2] - ax, pts[i * 2 + 1] - ay);
    if (d > maxD) { maxD = d; idx = i; }
  }
  if (maxD > tol && idx > first && idx < last) {
    rdpEmit(pts, first, idx, tol, out);
    rdpEmit(pts, idx, last, tol, out);
  } else {
    out.push({ t: 'L', x: bx, y: by });
  }
}

/**
 * 将外环与内孔按点包含关系归组为独立字形/部件 path（支持 CorelDRAW 单独选字），
 * 并在需要保留白底时附加完整画布底框。
 */
function groupLoopsIntoPaths(loops, segsList) {
  const items = loops.map((coords, idx) => {
    const n = coords.length / 2;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, area2 = 0;
    for (let i = 0; i < n; i++) {
      const x = coords[i * 2], y = coords[i * 2 + 1];
      const j = (i + 1) % n;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      area2 += x * coords[j * 2 + 1] - coords[j * 2] * y;
    }
    return {
      idx,
      coords,
      segs: segsList[idx],
      minX, minY, maxX, maxY,
      absArea: Math.abs(area2) * 0.5,
      parent: -1,
      depth: 0,
    };
  });

  const pointInPoly = (x, y, coords) => {
    let inside = false;
    const n = coords.length / 2;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const xi = coords[i * 2], yi = coords[i * 2 + 1];
      const xj = coords[j * 2], yj = coords[j * 2 + 1];
      if (((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)) {
        inside = !inside;
      }
    }
    return inside;
  };

  // 按面积升序找最小外包父环
  const order = items.map((_, i) => i).sort((a, b) => items[a].absArea - items[b].absArea);
  for (let ai = 0; ai < order.length; ai++) {
    const a = items[order[ai]];
    const tx = a.coords[0], ty = a.coords[1];
    for (let bi = ai + 1; bi < order.length; bi++) {
      const b = items[order[bi]];
      if (b.absArea <= a.absArea * 1.001) continue;
      if (tx < b.minX || tx > b.maxX || ty < b.minY || ty > b.maxY) continue;
      if (pointInPoly(tx, ty, b.coords)) {
        a.parent = b.idx;
        break;
      }
    }
  }
  for (const it of items) {
    let d = 0, p = it.parent;
    while (p !== -1) { d++; p = items[p].parent; }
    it.depth = d;
  }

  // depth 为偶数的是实心外轮廓；depth 为奇数的是其直接父外轮廓的镂空内孔
  const groups = new Map();
  for (const it of items) {
    if (it.depth % 2 === 0 && it.segs.length >= 3) {
      groups.set(it.idx, [it.segs]);
    }
  }
  for (const it of items) {
    if (it.depth % 2 === 1 && it.segs.length >= 3 && groups.has(it.parent)) {
      groups.get(it.parent).push(it.segs);
    }
  }
  return Array.from(groups.values()).map((parts) => parts.flat());
}

/**
 * 主入口：从 RGBA8 像素缓冲直接矢量化为标准单色 SVG 字符串。
 * 兼容 `黑白线稿`、`扫描自适应`、`渐变取轮廓`（与双色前景/背景投影）。
 */
function hexToRgbTuple(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/**
 * 2 色平涂图（海报字标 / 双色包装 / 丝印稿）亚像素色彩轴投影矢量化。
 * 将每个抗锯齿像素投影到 fg↔bg 颜色线段上保留真实过渡覆盖率，彻底消除锯齿斜边与叠层毛边；
 * 若画布中超过 14% 采样像素偏离该双色轴（说明是多彩照片），返回 null 交回 VTracer 处理。
 */
export function traceTwoColorSubpixelToSvg(rgba, w, h, hexA, hexB, {
  hierarchical = 'cutout',
  simplify = 0.8,
  filterSpeckle = 3,
  mode = 'spline',
  straightenLines = true,
  pathPrecision = 2,
} = {}) {
  const cA = hexToRgbTuple(hexA);
  const cB = hexToRgbTuple(hexB);
  const abR = cB[0] - cA[0], abG = cB[1] - cA[1], abB = cB[2] - cA[2];
  const abLen2 = abR * abR + abG * abG + abB * abB;
  if (abLen2 < 400) return null;

  // 采样四边判断透明边与外底色
  let bTotal = 0, bTrans = 0, votesA = 0, votesB = 0;
  const stepX = Math.max(1, Math.floor(w / 128));
  const stepY = Math.max(1, Math.floor(h / 128));
  const votePx = (x, y) => {
    const o = (y * w + x) * 4;
    bTotal++;
    if (rgba[o + 3] < 128) { bTrans++; return; }
    const dA = (rgba[o] - cA[0]) ** 2 + (rgba[o + 1] - cA[1]) ** 2 + (rgba[o + 2] - cA[2]) ** 2;
    const dB = (rgba[o] - cB[0]) ** 2 + (rgba[o + 1] - cB[1]) ** 2 + (rgba[o + 2] - cB[2]) ** 2;
    if (dA <= dB) votesA++;
    else votesB++;
  };
  for (let x = 0; x < w; x += stepX) { votePx(x, 0); votePx(x, h - 1); }
  for (let y = 0; y < h; y += stepY) { votePx(0, y); votePx(w - 1, y); }
  if (bTotal === 0 || bTrans / bTotal > 0.1) return null;

  const bgIsA = votesA >= votesB;
  const bgHex = (bgIsA ? hexA : hexB).toLowerCase();
  const fgHex = (bgIsA ? hexB : hexA).toLowerCase();
  const bg = bgIsA ? cA : cB;
  const fg = bgIsA ? cB : cA;
  const vx = bg[0] - fg[0], vy = bg[1] - fg[1], vz = bg[2] - fg[2];
  const invLen2 = 1 / (vx * vx + vy * vy + vz * vz);

  // 抽样校验是否真的是双色平涂/抗锯齿图
  let sCount = 0, sFit = 0;
  const stride = Math.max(1, Math.floor(Math.sqrt((w * h) / 18000)));
  const maxOrtho2 = 46 * 46;
  for (let y = 0; y < h; y += stride) {
    for (let x = 0; x < w; x += stride) {
      const o = (y * w + x) * 4;
      if (rgba[o + 3] < 128) continue;
      sCount++;
      const dr = rgba[o] - fg[0], dg = rgba[o + 1] - fg[1], db = rgba[o + 2] - fg[2];
      const t = Math.max(0, Math.min(1, (dr * vx + dg * vy + db * vz) * invLen2));
      const er = dr - t * vx, eg = dg - t * vy, eb = db - t * vz;
      if (er * er + eg * eg + eb * eb <= maxOrtho2) sFit++;
    }
  }
  if (sCount < 64 || sFit / sCount < 0.86) return null;

  const n = w * h;
  const field = new Float32Array(n);
  for (let i = 0, o = 0; i < n; i++, o += 4) {
    if (rgba[o + 3] < 128) { field[i] = 255; continue; }
    const dr = rgba[o] - fg[0], dg = rgba[o + 1] - fg[1], db = rgba[o + 2] - fg[2];
    const t = (dr * vx + dg * vy + db * vz) * invLen2;
    field[i] = t <= 0 ? 0 : (t >= 1 ? 255 : t * 255);
  }

  const minArea = filterSpeckle <= 0 ? 0.5 : Math.max(1.0, filterSpeckle * filterSpeckle * 0.55);
  const loops = extractIsoContours(field, w, h, 127.5, minArea);
  const errTol = simplify <= 0.01 ? 0.16 : Math.max(0.16, Math.min(2.6, simplify * 0.44));
  const isPolygon = mode === 'polygon';
  const segsList = loops.map((lp) => fitContourToSegs(lp, w, h, { errTol, straightenLines, isPolygon }));
  const groupedPaths = groupLoopsIntoPaths(loops, segsList);
  const prec = Math.max(1, Math.min(4, Math.round(pathPrecision)));

  const lines = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<!-- Generator: TraceStudio Subpixel 2-Color Vectorizer -->`,
    `<svg version="1.1" xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`,
  ];
  const rectD = `M0 0 L${w} 0 L${w} ${h} L0 ${h} Z`;
  if (hierarchical === 'cutout' && segsList.length > 0) {
    const holeParts = segsList.map((s) => encodeSegs(s, prec)).filter(Boolean);
    lines.push(`<path fill="${bgHex}" fill-rule="evenodd" d="${rectD} ${holeParts.join(' ')}"/>`);
  } else {
    lines.push(`<path fill="${bgHex}" d="${rectD}"/>`);
  }
  for (const segs of groupedPaths) {
    const d = encodeSegs(segs, prec);
    if (d) lines.push(`<path fill="${fgHex}" fill-rule="evenodd" d="${d}"/>`);
  }
  lines.push('</svg>');
  return { svg: lines.join('\n'), bgHex, fgHex };
}

export function traceMonoSubpixelToSvg(rgba, w, h, {
  adaptive = false,
  adaptiveWindow = 0,
  adaptiveT = 15,
  threshold = 138,
  simplify = 0.8,
  filterSpeckle = 3,
  mode = 'spline',
  straightenLines = true,
  pathPrecision = 2,
  fillHex = '#000000',
  bgHex = null,
} = {}) {
  const n = w * h;
  let field;
  let level = threshold;
  if (adaptive) {
    const rawLuma = new Float32Array(n);
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      const a = rgba[p + 3];
      if (a === 255) {
        rawLuma[i] = 0.2126 * rgba[p] + 0.7152 * rgba[p + 1] + 0.0722 * rgba[p + 2];
      } else {
        const af = a / 255;
        rawLuma[i] = (0.2126 * rgba[p] + 0.7152 * rgba[p + 1] + 0.0722 * rgba[p + 2]) * af + 255 * (1 - af);
      }
    }
    const denoised = bilateralDenoise3x3(rawLuma, w, h, 18);
    const flat = flattenUnevenIllumination(denoised, w, h, adaptiveWindow);
    field = flat.field;
    // adaptiveT 默认 15 恰好命中纸底/墨迹真实 50% 中点；调大更克制（变细），调小更敏感（变粗/抓浅迹）
    level = Math.max(24, Math.min(242, flat.autoLevel + (15 - adaptiveT) * 2.6));
  } else {
    const rawU8 = new Uint8Array(n);
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      const a = rgba[p + 3];
      if (a === 255) {
        rawU8[i] = (54 * rgba[p] + 183 * rgba[p + 1] + 19 * rgba[p + 2]) >> 8;
      } else {
        const l = (54 * rgba[p] + 183 * rgba[p + 1] + 19 * rgba[p + 2]) >> 8;
        rawU8[i] = ((l * a + 255 * (255 - a)) / 255) | 0;
      }
    }
    field = rawU8;
  }

  // speckle 换算为合理最小像素面积，避免误吞中文点画与标点 middot
  const minArea = filterSpeckle <= 0 ? 0.5 : Math.max(1.0, filterSpeckle * filterSpeckle * 0.55);
  const loops = extractIsoContours(field, w, h, level, minArea);

  const errTol = simplify <= 0.01 ? 0.16 : Math.max(0.16, Math.min(2.6, simplify * 0.44));
  const isPolygon = mode === 'polygon';
  const segsList = loops.map((lp) => fitContourToSegs(lp, w, h, { errTol, straightenLines, isPolygon }));
  const groupedPaths = groupLoopsIntoPaths(loops, segsList);

  const prec = Math.max(1, Math.min(4, Math.round(pathPrecision)));
  const lines = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<!-- Generator: TraceStudio Subpixel Vectorizer -->`,
    `<svg version="1.1" xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`,
  ];
  if (bgHex) {
    lines.push(`<path fill="${bgHex}" d="M0 0 L${w} 0 L${w} ${h} L0 ${h} Z"/>`);
  }
  for (const segs of groupedPaths) {
    const d = encodeSegs(segs, prec);
    if (d) lines.push(`<path fill="${fillHex}" fill-rule="evenodd" d="${d}"/>`);
  }
  lines.push('</svg>');
  return lines.join('\n');
}
