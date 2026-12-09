// 移植自 TraceStudio-Preview-0.3.5 的轻量前端图像实验室：
// 1. BitmapResampler：从冻结原图重采样（自动 / 平滑 / 最近邻，限制 4096px 与 1200 万像素）
// 2. GradientMask：浅底金色/金属/渐变标志的通道最大距离灰度掩模（保留亮金色蓝通道差异与透明边缘）
// 3. ColorPalette + BrandTraceInput：7 色相家族加权主色提取、框选取色/框选范围、HSV 预分色与 4 边 BFS 清理贴框杂物

export const MAX_RESIZE_SIDE = 4096;
export const MAX_RESIZE_PIXELS = 12_000_000;

export function clampResizeDims(w, h) {
  let tw = Math.max(16, Math.min(MAX_RESIZE_SIDE, Math.round(w)));
  let th = Math.max(16, Math.min(MAX_RESIZE_SIDE, Math.round(h)));
  if (tw * th > MAX_RESIZE_PIXELS) {
    const k = Math.sqrt(MAX_RESIZE_PIXELS / (tw * th));
    tw = Math.max(16, Math.floor(tw * k));
    th = Math.max(16, Math.floor(th * k));
  }
  return { width: tw, height: th };
}

export function resampleImageToPng(origImgEl, targetW, targetH, mode = 'auto') {
  const { width, height } = clampResizeDims(targetW, targetH);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  const srcW = origImgEl.naturalWidth || origImgEl.width || width;
  const srcH = origImgEl.naturalHeight || origImgEl.height || height;
  const useNearest = mode === 'pixel' || (mode === 'auto' && Math.max(srcW, srcH) <= 128 && width >= srcW * 2);

  ctx.imageSmoothingEnabled = !useNearest;
  if (!useNearest) {
    ctx.imageSmoothingQuality = 'high';
  }
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(origImgEl, 0, 0, width, height);
  const dataUrl = canvas.toDataURL('image/png');
  return {
    width,
    height,
    dataUrl,
    base64: dataUrl.split(',')[1],
    size: Math.round((dataUrl.length * 3) / 4),
    usedMode: useNearest ? 'nearest' : 'smooth',
  };
}

// 快速 256 级像素亮度/对比度查找表（兼容旧版 macOS WKWebView 不支持 ctx.filter 的情况）
export function applyToneLUT(px, brightness = 0, contrast = 0) {
  if (brightness === 0 && contrast === 0) return;
  const bMul = Math.max(0.1, (100 + brightness) / 100);
  const cMul = Math.max(0.1, (100 + contrast) / 100);
  const lut = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    const v = ((i * bMul - 128) * cMul) + 128;
    lut[i] = v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
  }
  for (let o = 0; o < px.length; o += 4) {
    px[o] = lut[px[o]];
    px[o + 1] = lut[px[o + 1]];
    px[o + 2] = lut[px[o + 2]];
  }
}

// ==================== GradientMask（渐变取轮廓） ====================
const BORDER_SAMPLES_PER_SIDE = 256;
const MIN_CONTRAST = 20;
const MAX_CONTRAST = 64;
const EDGE_FEATHER = 12;

export function buildGradientMaskPng(imgEl, width, height, { contrastBias = 0, brightness = 0, contrast = 0 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(imgEl, 0, 0, width, height);

  const imgData = ctx.getImageData(0, 0, width, height);
  const px = imgData.data; // RGBA
  applyToneLUT(px, brightness, contrast);
  const bg = estimateGradientBg(px, width, height, contrastBias);

  const alphaCutoff = Math.max(16, Math.min(238, 128 + contrastBias * 2.5));
  const total = width * height;
  for (let i = 0, off = 0; i < total; i++, off += 4) {
    const a = px[off + 3];
    let gVal;
    if (bg.useAlpha) {
      const cov = (a - (alphaCutoff - EDGE_FEATHER * 2)) / (4 * EDGE_FEATHER);
      const clamped = cov < 0 ? 0 : cov > 1 ? 1 : cov;
      gVal = Math.round(255 * (1 - clamped));
    } else {
      const dist = maxChannelDist(px, off, bg) * (a / 255);
      const cov = (dist - (bg.contrast - EDGE_FEATHER)) / (2 * EDGE_FEATHER);
      const clamped = cov < 0 ? 0 : cov > 1 ? 1 : cov;
      gVal = Math.round(255 * (1 - clamped));
    }
    px[off] = gVal;
    px[off + 1] = gVal;
    px[off + 2] = gVal;
    px[off + 3] = 255;
  }

  ctx.putImageData(imgData, 0, 0);
  const dataUrl = canvas.toDataURL('image/png');
  return {
    base64: dataUrl.split(',')[1],
    rgba: px,
    useAlpha: bg.useAlpha,
    contrast: bg.contrast,
    bgHex: bg.useAlpha ? null : rgbToHex(bg.r, bg.g, bg.b),
  };
}

function estimateGradientBg(px, width, height, contrastBias = 0) {
  const border = [];
  const sampleSide = (len, stride, opposite) => {
    const n = Math.min(len, BORDER_SAMPLES_PER_SIDE);
    for (let i = 0; i < n; i++) {
      const along = n === 1 ? 0 : Math.floor((i * (len - 1)) / (n - 1));
      const off = along * stride;
      border.push(off, off + opposite);
    }
  };
  sampleSide(width, 4, (height - 1) * width * 4);
  sampleSide(height, width * 4, (width - 1) * 4);

  const opaque = [];
  let transparent = 0;
  for (let i = 0; i < border.length; i++) {
    const a = px[border[i] + 3];
    if (a <= 96) transparent++;
    if (a >= 240) opaque.push(border[i]);
  }
  if (transparent * 2 > border.length || opaque.length === 0) {
    return { useAlpha: true, r: 255, g: 255, b: 255, contrast: 32 };
  }

  const rs = new Int32Array(opaque.length);
  const gs = new Int32Array(opaque.length);
  const bs = new Int32Array(opaque.length);
  for (let i = 0; i < opaque.length; i++) {
    const o = opaque[i];
    rs[i] = px[o];
    gs[i] = px[o + 1];
    bs[i] = px[o + 2];
  }
  const bg = {
    useAlpha: false,
    r: percentileInt(rs, 0.5),
    g: percentileInt(gs, 0.5),
    b: percentileInt(bs, 0.5),
    contrast: 32,
  };
  const dists = new Int32Array(opaque.length);
  for (let i = 0; i < opaque.length; i++) {
    dists[i] = maxChannelDist(px, opaque[i], bg);
  }
  const baseContrast = Math.max(MIN_CONTRAST, Math.min(MAX_CONTRAST, percentileInt(dists, 0.65) + 16));
  bg.contrast = Math.max(10, Math.min(110, Math.round(baseContrast + contrastBias)));
  return bg;
}

function maxChannelDist(px, off, bg) {
  const dr = Math.abs(px[off] - bg.r);
  const dg = Math.abs(px[off + 1] - bg.g);
  const db = Math.abs(px[off + 2] - bg.b);
  return dr > dg ? (dr > db ? dr : db) : (dg > db ? dg : db);
}

function percentileInt(arr, frac) {
  arr.sort();
  return arr[Math.floor((arr.length - 1) * frac)];
}

// ==================== ColorPalette + BrandTraceInput（品牌色板·智能主色） ====================
const SAMPLE_BUDGET = 110_000;
const HUE_INTERVAL = 5;
const HUE_BINS = 360 / HUE_INTERVAL;

function hueFamily(hue) {
  if (hue < 14 || hue >= 348) return 0; // 红（跨越 0°）
  if (hue < 45) return 1;
  if (hue < 69) return 2;
  if (hue < 166) return 3;
  if (hue < 252) return 4;
  if (hue < 313) return 5;
  return 6;
}

function hueDist(a, b) {
  const d = Math.abs(a - b);
  return d < 360 - d ? d : 360 - d;
}

function rgbToHue(r, g, b, max, chroma) {
  let angle;
  if (max === r) angle = (60 * (g - b)) / chroma;
  else if (max === g) angle = 120 + (60 * (b - r)) / chroma;
  else angle = 240 + (60 * (r - g)) / chroma;
  return Math.floor(angle < 0 ? angle + 360 : angle) % 360;
}

function toHsv(r, g, b) {
  const max = r > g ? (r > b ? r : b) : (g > b ? g : b);
  const min = r < g ? (r < b ? r : b) : (g < b ? g : b);
  const delta = max - min;
  const s = max === 0 ? 0 : delta / max;
  let h = 0;
  if (delta !== 0) {
    if (max === r) h = 60 * ((g - b) / delta);
    else if (max === g) h = 120 + 60 * ((b - r) / delta);
    else h = 240 + 60 * ((r - g) / delta);
    if (h < 0) h += 360;
  }
  return { h, s, v: max };
}

function rgbToHex(r, g, b) {
  const h = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

function parsePaint(hex) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const hsv = toHsv(r, g, b);
  return { r, g, b, h: hsv.h, s: hsv.s, v: hsv.v, hex: hex.toLowerCase() };
}

function representativePixel(samples) {
  let sr = 0, sg = 0, sb = 0, sw = 0;
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i];
    sr += p.r * p.w;
    sg += p.g * p.w;
    sb += p.b * p.w;
    sw += p.w;
  }
  sr /= sw; sg /= sw; sb /= sw;
  let best = samples[0];
  let bestD = Infinity;
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i];
    const d = (p.r - sr) ** 2 + (p.g - sg) ** 2 + (p.b - sb) ** 2;
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

function isDistinctColor(p, chosen, sep) {
  const sq = sep * sep;
  for (let i = 0; i < chosen.length; i++) {
    const c = chosen[i];
    if ((c.r - p.r) ** 2 + (c.g - p.g) ** 2 + (c.b - p.b) ** 2 < sq) return false;
  }
  return true;
}

function boxToRect(box, w, h) {
  if (!box || box.w <= 0.002 || box.h <= 0.002) {
    return { x: 0, y: 0, w, h, boxed: false };
  }
  const left = Math.max(0, Math.min(w - 1, Math.floor(box.x * w)));
  const top = Math.max(0, Math.min(h - 1, Math.floor(box.y * h)));
  const right = Math.max(left + 1, Math.min(w, Math.ceil((box.x + box.w) * w)));
  const bottom = Math.max(top + 1, Math.min(h, Math.ceil((box.y + box.h) * h)));
  return { x: left, y: top, w: right - left, h: bottom - top, boxed: true };
}

export function extractSmartPalette(px, width, height, area, count) {
  const families = Array.from({ length: 7 }, () => ({ pixels: [], weight: 0 }));
  const neutral = [];

  const step = Math.max(1, Math.sqrt((area.w * area.h) / SAMPLE_BUDGET));
  const rows = Math.min(area.h, Math.max(1, Math.floor(area.h / step)));
  const cols = step <= 1 ? area.w : Math.min(area.w, Math.max(1, Math.floor(SAMPLE_BUDGET / rows)));
  let sampleCount = 0;

  for (let y = 0; y < rows; y++) {
    const sy = area.y + Math.floor(((y + 0.5) * area.h) / rows);
    const rowOff = sy * width * 4;
    for (let x = 0; x < cols; x++) {
      const sx = area.x + Math.floor(((x + 0.5) * area.w) / cols);
      const o = rowOff + sx * 4;
      const a = px[o + 3];
      if (a < 160) continue;
      const r = px[o], g = px[o + 1], b = px[o + 2];
      const max = r > g ? (r > b ? r : b) : (g > b ? g : b);
      const min = r < g ? (r < b ? r : b) : (g < b ? g : b);
      const chroma = max - min;
      sampleCount++;

      if (chroma < 26 || chroma * 100 < max * 23 || max < 42) {
        neutral.push({ r, g, b, max, chroma, w: a / 255 });
        continue;
      }
      const hue = rgbToHue(r, g, b, max, chroma);
      const cu = chroma / 255;
      const wVal = cu * cu * Math.sqrt(cu) * (a / 255);
      const fam = families[hueFamily(hue)];
      fam.pixels.push({ r, g, b, hue, max, chroma, w: wVal });
      fam.weight += wVal;
    }
  }

  const minPixels = sampleCount <= 2 ? 1 : Math.max(2, Math.floor(sampleCount / 2200));
  const distinct = families
    .filter((b) => b.pixels.length >= minPixels && (sampleCount <= 2 || b.weight >= minPixels * 0.12))
    .sort((a, b) => b.weight - a.weight);

  const chosen = [];
  for (let i = 0; i < distinct.length && chosen.length < count; i++) {
    const fam = distinct[i];
    const hist = new Float64Array(HUE_BINS);
    for (const p of fam.pixels) hist[Math.floor(p.hue / HUE_INTERVAL)] += p.w;
    let peak = 0, best = -1;
    for (let k = 0; k < HUE_BINS; k++) {
      const s = 2 * hist[k] + hist[(k + HUE_BINS - 1) % HUE_BINS] + hist[(k + 1) % HUE_BINS];
      if (s > best) { best = s; peak = k; }
    }
    const center = peak * HUE_INTERVAL + Math.floor(HUE_INTERVAL / 2);
    const near = fam.pixels.filter((p) => hueDist(center, p.hue) <= 14);
    const rep = representativePixel(near.length ? near : fam.pixels);
    if (isDistinctColor(rep, chosen, 30)) chosen.push(rep);
  }

  if (chosen.length === 0) {
    const shades = new Map();
    for (const p of neutral) {
      const k = Math.floor((0.2126 * p.r + 0.7152 * p.g + 0.0722 * p.b) / 32);
      if (!shades.has(k)) shades.set(k, []);
      shades.get(k).push(p);
    }
    const ordered = Array.from(shades.values())
      .filter((g) => g.length >= Math.max(1, minPixels))
      .sort((a, b) => b.length - a.length);
    for (const g of ordered) {
      if (chosen.length >= count) break;
      const rep = representativePixel(g);
      if (isDistinctColor(rep, chosen, 36)) chosen.push(rep);
    }
  } else if (chosen.length < count) {
    const cands = new Map();
    for (const fam of distinct) {
      for (const p of fam.pixels) {
        const key = (Math.floor(p.hue / 16) << 6) + (Math.floor(p.max / 32) << 3) + Math.floor(p.chroma / 32);
        let b = cands.get(key);
        if (!b) { b = { pixels: [], weight: 0 }; cands.set(key, b); }
        b.pixels.push(p);
        b.weight += p.w;
      }
    }
    const ordered = Array.from(cands.values())
      .filter((b) => b.pixels.length >= 3 * minPixels && b.weight >= 0.3 * minPixels)
      .sort((a, b) => b.weight - a.weight);
    for (const b of ordered) {
      if (chosen.length >= count) break;
      const rep = representativePixel(b.pixels);
      if (isDistinctColor(rep, chosen, 54)) chosen.push(rep);
    }
  }

  return chosen.map((p) => rgbToHex(p.r, p.g, p.b));
}

function findCarrier(px, width, height, area) {
  const light = [];
  const dark = [];
  let samples = 0;
  const hDepth = Math.min(3, Math.max(1, area.h));
  const vDepth = Math.min(3, Math.max(1, area.w));

  for (let edge = 0; edge < 4; edge++) {
    const alongX = edge < 2;
    const depth = alongX ? hDepth : vDepth;
    const len = alongX ? area.w : area.h;
    const step = Math.max(1, Math.floor(len / 192));
    for (let line = 0; line < depth; line++) {
      for (let j = 0; j < len; j += step) {
        samples++;
        const x = alongX ? area.x + j : (edge === 2 ? area.x + line : area.x + area.w - 1 - line);
        const y = alongX ? (edge === 0 ? area.y + line : area.y + area.h - 1 - line) : area.y + j;
        const o = (y * width + x) * 4;
        if (px[o + 3] < 230) continue;
        const r = px[o], g = px[o + 1], b = px[o + 2];
        const max = Math.max(r, g, b), min = Math.min(r, g, b);
        if (max >= 169 && max - min <= 48) light.push([r, g, b]);
        else if (max <= 99 && max - min <= 26) dark.push([r, g, b]);
      }
    }
  }

  // 若四边已有明显的深色底（如黑底徽标），优先尊重四边深底，不再被中心浅白字/高光反客为主
  const strongDarkBorder = dark.length >= Math.max(6, samples * 0.42) && dark.length > light.length * 1.8;
  if (!area.boxed && !strongDarkBorder) {
    const x0 = area.x + Math.floor(area.w / 5);
    const x1 = area.x + Math.floor((area.w * 4) / 5);
    const y0 = area.y + Math.floor(area.h / 5);
    const y1 = area.y + Math.floor((area.h * 3) / 4);
    if (x1 > x0 && y1 > y0) {
      const hits = [];
      const xs = Math.max(1, Math.floor((x1 - x0) / 120));
      const ys = Math.max(1, Math.floor((y1 - y0) / 72));
      let ps = 0;
      for (let y = y0; y < y1; y += ys) {
        for (let x = x0; x < x1; x += xs) {
          ps++;
          const o = (y * width + x) * 4;
          const r = px[o], g = px[o + 1], b = px[o + 2];
          const min = Math.min(r, g, b), max = Math.max(r, g, b);
          if (px[o + 3] >= 230 && min >= 210 && max - min <= 42) hits.push([r, g, b]);
        }
      }
      if (hits.length >= Math.max(12, Math.floor(ps / 8))) {
        return medianPaint(hits);
      }
    }
  }

  const dom = light.length >= dark.length ? light : dark;
  if (dom.length < Math.max(3, samples * (area.boxed ? 0.30 : 0.16))) return null;
  return medianPaint(dom);
}

function medianPaint(triples) {
  const rs = triples.map((t) => t[0]).sort((a, b) => a - b);
  const gs = triples.map((t) => t[1]).sort((a, b) => a - b);
  const bs = triples.map((t) => t[2]).sort((a, b) => a - b);
  const mid = Math.floor(triples.length / 2);
  return parsePaint(rgbToHex(rs[mid], gs[mid], bs[mid]));
}

function nearestBrandPaint(r, g, b, paints, carrier) {
  const hsv = toHsv(r, g, b);
  if (
    carrier &&
    hsv.s <= 0.31 &&
    Math.abs(hsv.v - carrier.v) < 88 &&
    Math.max(Math.abs(r - carrier.r), Math.abs(g - carrier.g), Math.abs(b - carrier.b)) < 88
  ) {
    return carrier;
  }
  let best = paints[0];
  let bestScore = Infinity;
  const chromatic = hsv.s >= 0.22 && hsv.v >= 37;
  for (let i = 0; i < paints.length; i++) {
    const p = paints[i];
    let score;
    if (chromatic) {
      const d = Math.abs(hsv.h - p.h);
      const ang = d < 360 - d ? d : 360 - d;
      score = ang + Math.abs(hsv.v - p.v) * 0.07 + Math.abs(hsv.s - p.s) * 5;
    } else {
      score = Math.abs(r - p.r) + Math.abs(g - p.g) + Math.abs(b - p.b);
    }
    if (score < bestScore) { bestScore = score; best = p; }
  }
  return best;
}

function clearBorderIslands(outPx, width, area, carrier) {
  const aw = area.w, ah = area.h;
  const isInk = (lx, ly) => {
    const o = ((ly + area.y) * width + (lx + area.x)) * 4;
    return outPx[o + 3] !== 0 && (outPx[o] !== carrier.r || outPx[o + 1] !== carrier.g || outPx[o + 2] !== carrier.b);
  };

  let totalInk = 0;
  for (let y = 0; y < ah; y++) {
    for (let x = 0; x < aw; x++) {
      if (isInk(x, y)) totalInk++;
    }
  }
  if (totalInk === 0) return;

  const visited = new Uint8Array(aw * ah);
  const limit = Math.floor(totalInk / 4);
  let removed = 0;
  const queue = [];

  const pushIfInk = (x, y) => {
    if (x < 0 || y < 0 || x >= aw || y >= ah) return;
    const idx = y * aw + x;
    if (visited[idx]) return;
    visited[idx] = 1;
    if (isInk(x, y)) queue.push(idx);
  };

  for (let edge = 0; edge < 4; edge++) {
    const len = edge < 2 ? aw : ah;
    for (let i = 0; i < len; i++) {
      const sx = edge < 2 ? i : (edge === 2 ? 0 : aw - 1);
      const sy = edge < 2 ? (edge === 0 ? 0 : ah - 1) : i;
      queue.length = 0;
      pushIfInk(sx, sy);
      for (let head = 0; head < queue.length; head++) {
        const cur = queue[head];
        const cx = cur % aw;
        const cy = (cur - cx) / aw;
        pushIfInk(cx - 1, cy);
        pushIfInk(cx + 1, cy);
        pushIfInk(cx, cy - 1);
        pushIfInk(cx, cy + 1);
      }
      if (queue.length > 0 && removed + queue.length <= limit) {
        for (let k = 0; k < queue.length; k++) {
          const cur = queue[k];
          const cx = cur % aw;
          const cy = (cur - cx) / aw;
          const o = ((cy + area.y) * width + (cx + area.x)) * 4;
          outPx[o] = carrier.r;
          outPx[o + 1] = carrier.g;
          outPx[o + 2] = carrier.b;
          outPx[o + 3] = 255;
        }
        removed += queue.length;
      }
    }
  }
}

export function prepareBrandTracePng(imgEl, width, height, {
  sampleBox = null,
  targetBox = null,
  count = 6,
  clearEdge = false,
  brightness = 0,
  contrast = 0,
} = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(imgEl, 0, 0, width, height);

  const srcData = ctx.getImageData(0, 0, width, height);
  const srcPx = srcData.data;
  applyToneLUT(srcPx, brightness, contrast);

  const sRect = boxToRect(sampleBox, width, height);
  const tRect = boxToRect(targetBox, width, height);
  const recognized = extractSmartPalette(srcPx, width, height, sRect, Math.max(2, Math.min(16, count)));

  const seen = new Set();
  let paints = recognized
    .map(parsePaint)
    .filter((p) => p.s >= 0.34 && p.v >= 54 && !seen.has(p.hex) && (seen.add(p.hex), true))
    .slice(0, count);

  if (!sRect.boxed && paints.length < Math.min(count, 2)) paints = [];
  if (paints.length < 2) paints = [];

  if (paints.length === 0 && !tRect.boxed) {
    return { active: false, colors: recognized, carrier: null, base64: null };
  }

  const carrier = findCarrier(srcPx, width, height, tRect);
  const outImg = ctx.createImageData(width, height);
  const outPx = outImg.data;

  if (carrier && tRect.boxed) {
    for (let o = 0; o < outPx.length; o += 4) {
      outPx[o] = carrier.r;
      outPx[o + 1] = carrier.g;
      outPx[o + 2] = carrier.b;
      outPx[o + 3] = 255;
    }
  }

  for (let y = tRect.y; y < tRect.y + tRect.h; y++) {
    for (let x = tRect.x; x < tRect.x + tRect.w; x++) {
      const o = (y * width + x) * 4;
      const a = srcPx[o + 3];
      if (a === 0) {
        outPx[o + 3] = 0;
        continue;
      }
      if (paints.length === 0) {
        outPx[o] = srcPx[o];
        outPx[o + 1] = srcPx[o + 1];
        outPx[o + 2] = srcPx[o + 2];
        outPx[o + 3] = a;
      } else {
        const p = nearestBrandPaint(srcPx[o], srcPx[o + 1], srcPx[o + 2], paints, carrier);
        outPx[o] = p.r;
        outPx[o + 1] = p.g;
        outPx[o + 2] = p.b;
        outPx[o + 3] = a;
      }
    }
  }

  if (clearEdge && tRect.boxed && carrier && paints.length > 0) {
    clearBorderIslands(outPx, width, tRect, carrier);
  }

  ctx.putImageData(outImg, 0, 0);
  const palColors = paints.map((p) => p.hex);
  const fullPalette = carrier ? [...palColors, carrier.hex] : palColors;
  return {
    active: true,
    colors: palColors,
    carrier: carrier ? carrier.hex : null,
    palette: fullPalette.length >= 2 ? fullPalette : null,
    base64: canvas.toDataURL('image/png').split(',')[1],
  };
}

// ==================== 5. 抗锯齿防跑色 & 浅色/阴影感知取色 ====================
// 根因修复：当调色板仅含「白 + 黑 + 浅彩（如浅粉/浅黄/浅蓝）」时，黑白线稿边缘的
// 中性灰抗锯齿像素（如 RGB 185,185,185）到浅粉（255,192,203）的欧氏距离反而小于到
// 纯白（255,255,255）和纯黑（0,0,0），导致黑线旁跑出粉色噪边。
// 本函数仅锐化「无邻近高饱和彩色」的中性灰过渡边与窄灰缝，完全保留真实彩色区域与大面积纯灰面。
const DEFRINGE_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function defringeNeutralEdges(px, width, height, { maxColors = 6, useMaxColors = false, usePalette = false } = {}) {
  const n = width * height;
  if (n < 16 || (!useMaxColors && !usePalette)) return 0;
  const lumArr = new Uint8Array(n);
  const chrArr = new Uint8Array(n);
  for (let i = 0, o = 0; i < n; i++, o += 4) {
    const r = px[o], g = px[o + 1], b = px[o + 2];
    lumArr[i] = (77 * r + 150 * g + 29 * b) >> 8;
    const mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
    const mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
    chrArr[i] = mx - mn;
  }

  const tightPalette = Boolean(useMaxColors && maxColors <= 6);
  let out = null; // 惰性拷贝，未改动时不分配 4K 整图缓冲
  let fixed = 0;

  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      const idx = rowOff + x;
      const o = idx * 4;
      if (px[o + 3] < 190) continue;
      const chr = chrArr[idx];
      if (chr > 24) continue;
      const lum = lumArr[idx];
      if (lum <= 30 || lum >= 236) continue;

      let hasChroma = false;
      const y0c = y > 2 ? y - 2 : 0;
      const y1c = y + 2 < height ? y + 2 : height - 1;
      const x0c = x > 2 ? x - 2 : 0;
      const x1c = x + 2 < width ? x + 2 : width - 1;
      for (let yy = y0c; yy <= y1c && !hasChroma; yy++) {
        const ro = yy * width;
        for (let xx = x0c; xx <= x1c; xx++) {
          if (chrArr[ro + xx] >= 30) { hasChroma = true; break; }
        }
      }
      if (hasChroma) continue;

      let minLum = 255, maxLum = 0;
      let dIdx = -1, lIdx = -1;
      const y0 = y > 3 ? y - 3 : 0;
      const y1 = y + 3 < height ? y + 3 : height - 1;
      const x0 = x > 3 ? x - 3 : 0;
      const x1 = x + 3 < width ? x + 3 : width - 1;
      for (let yy = y0; yy <= y1; yy++) {
        const ro = yy * width;
        for (let xx = x0; xx <= x1; xx++) {
          const ni = ro + xx;
          if (chrArr[ni] > 28 || px[ni * 4 + 3] < 190) continue;
          const nl = lumArr[ni];
          if (nl < minLum) { minLum = nl; dIdx = ni; }
          if (nl > maxLum) { maxLum = nl; lIdx = ni; }
        }
      }

      const isBwEdge = minLum <= 76 && maxLum >= 198 && (maxLum - minLum) >= 115;
      let isSandwiched = false;
      if (!isBwEdge && tightPalette && chr <= 20) {
        let hasChromaWide = false;
        for (let yy = y0; yy <= y1 && !hasChromaWide; yy++) {
          const ro = yy * width;
          for (let xx = x0; xx <= x1; xx++) {
            if (chrArr[ro + xx] >= 32) { hasChromaWide = true; break; }
          }
        }
        if (!hasChromaWide) {
          let darkHits = 0;
          for (let d = 0; d < 4; d++) {
            const dx = DEFRINGE_DIRS[d][0], dy = DEFRINGE_DIRS[d][1];
            for (let step = 1; step <= 7; step++) {
              const nx = x + dx * step, ny = y + dy * step;
              if (nx < 0 || ny < 0 || nx >= width || ny >= height) break;
              const ni = ny * width + nx;
              if (chrArr[ni] >= 32) break;
              if (lumArr[ni] <= 72) {
                darkHits++;
                if (dIdx < 0 || lumArr[ni] < lumArr[dIdx]) dIdx = ni;
                break;
              }
            }
          }
          if (darkHits >= 2) isSandwiched = true;
        }
      }

      if (!isBwEdge && !isSandwiched) continue;
      if (!out) out = new Uint8ClampedArray(px);

      if (lum < 138 && dIdx >= 0) {
        const doff = dIdx * 4;
        out[o] = px[doff];
        out[o + 1] = px[doff + 1];
        out[o + 2] = px[doff + 2];
        fixed++;
      } else if (isBwEdge && !isSandwiched && lIdx >= 0 && maxLum >= 228) {
        // 优先吸附到局部极亮纸底（如米白 #f2ead8，避免纯白光晕），窄灰缝（如 #d2d2d2）仍归白防跑色
        const loff = lIdx * 4;
        out[o] = px[loff];
        out[o + 1] = px[loff + 1];
        out[o + 2] = px[loff + 2];
        fixed++;
      } else {
        out[o] = 255;
        out[o + 1] = 255;
        out[o + 2] = 255;
        fixed++;
      }
    }
  }

  if (out && fixed > 0) px.set(out);
  return fixed;
}

// 浅色/阴影感知平坦区取色：仅统计 3×3 均匀内部像素（检查邻域透明度，同时保留细黑描边锚点），
// 使用温和面积幂次（count^0.22）+ 缓存 minDist（O(K·M)）避免大面积主色挤掉腮红与浅影
export function extractShadowAwarePalette(px, width, height, targetCount = 12, { areaExponent = 0.22 } = {}) {
  const k = Math.max(2, Math.min(32, Math.round(targetCount)));
  const stride = Math.max(1, Math.floor(Math.sqrt((width * height) / 160000)));
  const rowBytes = width * 4;
  const bins = new Map();
  let totalFlat = 0;
  let darkCount = 0, darkSr = 0, darkSg = 0, darkSb = 0;

  for (let y = 1; y < height - 1; y += stride) {
    const rowOff = y * rowBytes;
    for (let x = 1; x < width - 1; x += stride) {
      const o = rowOff + x * 4;
      if (px[o + 3] < 210) continue;
      const r = px[o], g = px[o + 1], b = px[o + 2];
      if ((77 * r + 150 * g + 29 * b) >> 8 <= 62) {
        darkCount++;
        darkSr += r; darkSg += g; darkSb += b;
      }
      const oL = o - 4, oR = o + 4, oU = o - rowBytes, oD = o + rowBytes;
      if (px[oL + 3] < 210 || px[oR + 3] < 210 || px[oU + 3] < 210 || px[oD + 3] < 210) continue;
      const d1 = Math.max(Math.abs(r - px[oL]), Math.abs(g - px[oL + 1]), Math.abs(b - px[oL + 2]));
      const d2 = Math.max(Math.abs(r - px[oR]), Math.abs(g - px[oR + 1]), Math.abs(b - px[oR + 2]));
      const d3 = Math.max(Math.abs(r - px[oU]), Math.abs(g - px[oU + 1]), Math.abs(b - px[oU + 2]));
      const d4 = Math.max(Math.abs(r - px[oD]), Math.abs(g - px[oD + 1]), Math.abs(b - px[oD + 2]));
      if (d1 > 20 || d2 > 20 || d3 > 20 || d4 > 20) continue;

      totalFlat++;
      const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      let entry = bins.get(key);
      if (!entry) {
        entry = { count: 0, sr: 0, sg: 0, sb: 0 };
        bins.set(key, entry);
      }
      entry.count++;
      entry.sr += r;
      entry.sg += g;
      entry.sb += b;
    }
  }

  if (totalFlat < 32 || bins.size < 2) return null;

  const minSupport = Math.max(4, Math.floor(totalFlat * 0.00035));
  let cands = [];
  for (const e of bins.values()) {
    if (e.count < minSupport) continue;
    cands.push({ count: e.count, r: e.sr / e.count, g: e.sg / e.count, b: e.sb / e.count });
  }
  if (cands.length < 2) {
    cands = Array.from(bins.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, Math.max(k * 3, 24))
      .map((e) => ({ count: e.count, r: e.sr / e.count, g: e.sg / e.count, b: e.sb / e.count }));
  }

  cands.sort((a, b) => b.count - a.count);
  const colorDistSq = (a, b) => {
    const dr = a.r - b.r, dg = a.g - b.g, db = a.b - b.b;
    const dy = 0.299 * dr + 0.587 * dg + 0.114 * db;
    const dcb = -0.169 * dr - 0.331 * dg + 0.5 * db;
    const dcr = 0.5 * dr - 0.419 * dg - 0.081 * db;
    return dy * dy * 1.05 + (dcb * dcb + dcr * dcr) * 1.9;
  };
  const merged = [];
  for (const c of cands) {
    let hit = null;
    for (let i = 0; i < merged.length; i++) {
      if (colorDistSq(c, merged[i]) < 169) { hit = merged[i]; break; } // 13^2
    }
    if (hit) {
      const tot = hit.count + c.count;
      hit.r = (hit.r * hit.count + c.r * c.count) / tot;
      hit.g = (hit.g * hit.count + c.g * c.count) / tot;
      hit.b = (hit.b * hit.count + c.b * c.count) / tot;
      hit.count = tot;
    } else {
      merged.push({ ...c });
    }
  }
  // 细描边补救：若图中有明显 1~2px 深色线稿未进入平坦桶，主动补入深色锚点
  if (darkCount >= Math.max(12, Math.floor(totalFlat * 0.006))) {
    const dc = { count: darkCount, r: darkSr / darkCount, g: darkSg / darkCount, b: darkSb / darkCount };
    if (!merged.some((m) => colorDistSq(m, dc) < 400)) merged.push(dc);
  }
  if (merged.length <= k) {
    return merged.map((m) => rgbToHex(Math.round(m.r), Math.round(m.g), Math.round(m.b)));
  }

  const mLen = merged.length;
  const pickedFlag = new Uint8Array(mLen);
  const minDistSq = new Float32Array(mLen);
  minDistSq.fill(Infinity);
  const chosen = [];

  const pickIdx = (idx) => {
    pickedFlag[idx] = 1;
    const ch = merged[idx];
    chosen.push(ch);
    for (let i = 0; i < mLen; i++) {
      if (pickedFlag[i]) continue;
      const d = colorDistSq(merged[i], ch);
      if (d < minDistSq[i]) minDistSq[i] = d;
    }
  };

  pickIdx(0);
  const darkIdx = merged.findIndex(
    (m, i) => i > 0 && (0.299 * m.r + 0.587 * m.g + 0.114 * m.b) <= 68 && m.count >= totalFlat * 0.004 && minDistSq[i] >= 784
  );
  if (darkIdx >= 0 && chosen.length < k) pickIdx(darkIdx);

  while (chosen.length < k) {
    let bestIdx = -1;
    let bestScore = -1;
    for (let i = 0; i < mLen; i++) {
      if (pickedFlag[i] || minDistSq[i] < 256) continue; // 16^2
      const score = Math.sqrt(minDistSq[i]) * Math.pow(merged[i].count, areaExponent);
      if (score > bestScore) { bestScore = score; bestIdx = i; }
    }
    if (bestIdx < 0) break;
    pickIdx(bestIdx);
  }

  const seen = new Set();
  const hexes = [];
  for (const c of chosen) {
    const h = rgbToHex(Math.round(c.r), Math.round(c.g), Math.round(c.b));
    if (!seen.has(h)) { seen.add(h); hexes.push(h); }
  }
  return hexes.length >= 2 ? hexes : null;
}

// 将全部不透明像素吸附到平坦区主色调色板，彻底消除叠层模式（Stacked）下由抗锯齿过渡色产生的 1~2px 边缘幽灵细条
export function snapPixelsToPalette(px, width, height, hexPalette) {
  if (!Array.isArray(hexPalette) || hexPalette.length < 2) return 0;
  const k = hexPalette.length;
  const pr = new Uint8Array(k);
  const pg = new Uint8Array(k);
  const pb = new Uint8Array(k);
  for (let i = 0; i < k; i++) {
    const h = String(hexPalette[i]).replace('#', '');
    const v = parseInt(h, 16) || 0;
    pr[i] = (v >> 16) & 255;
    pg[i] = (v >> 8) & 255;
    pb[i] = v & 255;
  }
  const len = width * height * 4;
  let changed = 0;
  for (let o = 0; o < len; o += 4) {
    if (px[o + 3] < 128) continue;
    const r = px[o], g = px[o + 1], b = px[o + 2];
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < k; i++) {
      const dr = r - pr[i], dg = g - pg[i], db = b - pb[i];
      const dy = 0.299 * dr + 0.587 * dg + 0.114 * db;
      const dcb = -0.169 * dr - 0.331 * dg + 0.5 * db;
      const dcr = 0.5 * dr - 0.419 * dg - 0.081 * db;
      const d = dy * dy * 1.05 + (dcb * dcb + dcr * dcr) * 1.9;
      if (d < bestD) { bestD = d; best = i; }
    }
    const nr = pr[best], ng = pg[best], nb = pb[best];
    if (r !== nr || g !== ng || b !== nb) {
      px[o] = nr;
      px[o + 1] = ng;
      px[o + 2] = nb;
      changed++;
    }
  }
  return changed;
}

// 彩色描摹一体化前处理（LUT 亮度/对比度 + 先采浅色阴影调色板 + 抗锯齿防跑色 + 叠层模式抗锯齿硬吸附）
export function prepareColorCleanPng(imgEl, width, height, {
  brightness = 0,
  contrast = 0,
  defringe = true,
  preserveShadows = false,
  useMaxColors = false,
  maxColors = 6,
  usePalette = false,
  fixedPalette = null,
  snapForStacked = false,
} = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(imgEl, 0, 0, width, height);

  const imgData = ctx.getImageData(0, 0, width, height);
  const px = imgData.data;
  const hadTone = brightness !== 0 || contrast !== 0;
  if (hadTone) applyToneLUT(px, brightness, contrast);

  // 先于去杂边采样，避免窄浅灰阴影在取色前被抹掉
  let palette = null;
  if (preserveShadows && !usePalette && useMaxColors && maxColors >= 2) {
    palette = extractShadowAwarePalette(px, width, height, maxColors, { areaExponent: 0.22 });
  }

  let fixedPx = 0;
  let snappedToPalette = false;
  if (snapForStacked) {
    const cleanFixed = usePalette && Array.isArray(fixedPalette)
      ? fixedPalette.filter((h) => typeof h === 'string' && /^#[0-9a-f]{6}$/i.test(h))
      : null;
    const targetPal = (cleanFixed && cleanFixed.length >= 2)
      ? cleanFixed
      : (palette || (useMaxColors && maxColors >= 2
        ? extractShadowAwarePalette(px, width, height, maxColors, { areaExponent: 0.65 })
        : null));
    if (targetPal && targetPal.length >= 2) {
      fixedPx = snapPixelsToPalette(px, width, height, targetPal);
      palette = targetPal;
      snappedToPalette = true;
    }
  }
  if (!snappedToPalette && defringe) {
    fixedPx = defringeNeutralEdges(px, width, height, {
      maxColors,
      useMaxColors,
      usePalette: Boolean(usePalette || palette),
    });
  }
  if (hadTone || fixedPx > 0) ctx.putImageData(imgData, 0, 0);

  return {
    base64: canvas.toDataURL('image/png').split(',')[1],
    fixedPx,
    palette,
    snappedToPalette,
  };
}
