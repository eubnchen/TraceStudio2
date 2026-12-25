// 描摹工作台 TraceStudio2 · 防伪矢量制作引擎（6 大印前防伪模式 · 100% 纯数学矢量 · CDR 友好 SVG / 真矢量 PDF）
import { traceMonoSubpixelToSvg } from './subpixel-tracer.js';
import { parsePathToAbsolute } from './svg-engine.js';

const TWO_PI = Math.PI * 2;
const MM_TO_PT = 72 / 25.4;

export const SECURITY_MODES = [
  { id: 'relief', name: '浮雕底纹', en: 'Relief Wave', desc: '波浪底纹经文字/Logo 轮廓错位隆起，形成立体台阶折光防伪效果' },
  { id: 'guilloche', name: '团花花边', en: 'Guilloché', desc: '内外摆线参数化多瓣团花与四边无缝扭索花边，支持双色专色套印' },
  { id: 'intaglio', name: '版画雕刻', en: 'Intaglio', desc: '按图案灰度连续调制线条粗细，生成钞票雕刻风格闭合矢量线带' },
  { id: 'latent', name: '潜影折光', en: 'Latent Image', desc: '正交栅线或半周期错相潜影，平视隐蔽、侧看或折光下显影' },
  { id: 'microtext', name: '微缩文字', en: 'Microtext', desc: '沿波浪/边框/同心圆排布极细防伪微缩字，自动转曲防缺字库' },
  { id: 'pantograph', name: '防复印底纹', en: 'Void Pattern', desc: '同墨量大小网点阵列隐藏警示文字，肉眼均匀、复印扫描后显字' },
];

export const SECURITY_PRESETS = [
  {
    id: 'huayushi-relief',
    name: '经典流波浮雕',
    mode: 'relief',
    patch: {
      widthMm: 85, heightMm: 54, clipShape: 'rounded', clipRadiusMm: 7.5, showFrame: false,
      mainText: '花雨石', subText: 'HUAYUSHI', maskSource: 'text',
      fontFamily: 'sans', textScale: 88, letterSpacing: 8,
      inkColor: '#4c4f56', accentColor: '#1a4b8c', dualColor: false,
      reliefWave: 'flow', reliefDir: 'down', lineSpacingMm: 0.66, strokeWidthMm: 0.17,
      waveAmpMm: 3.9, waveFreq: 2.7, reliefShiftMm: 0.58, edgeBevel: 0, reliefHlr: false,
    },
  },
  {
    id: 'seal-rosette',
    name: '双色防伪团花',
    mode: 'guilloche',
    patch: {
      widthMm: 85, heightMm: 54, clipShape: 'rounded', clipRadiusMm: 6.5, showFrame: true,
      mainText: '正品', subText: 'AUTHENTIC',
      inkColor: '#173b7a', accentColor: '#b3342c', dualColor: true,
      guillocheStyle: 'certificate', rosettePetals: 16, rosetteStrands: 14,
      borderWidthMm: 5.0, waveFreq: 24, strokeWidthMm: 0.11,
    },
  },
  {
    id: 'banknote-intaglio',
    name: '钞票版画雕刻',
    mode: 'intaglio',
    patch: {
      widthMm: 85, heightMm: 54, clipShape: 'rounded', clipRadiusMm: 6, showFrame: true,
      mainText: '花雨石', subText: 'HUAYUSHI', maskSource: 'text',
      fontFamily: 'sans', textScale: 84, letterSpacing: 5,
      inkColor: '#23272e', accentColor: '#8c6223', dualColor: false,
      intaglioStyle: 'wave', lineSpacingMm: 0.58, intaglioMinMm: 0.07, intaglioMaxMm: 0.50,
      intaglioGamma: 1.05, waveAmpMm: 1.8, waveFreq: 2.2,
    },
  },
  {
    id: 'ortho-latent',
    name: '正交折光潜影',
    mode: 'latent',
    patch: {
      widthMm: 85, heightMm: 54, clipShape: 'rounded', clipRadiusMm: 6, showFrame: true,
      mainText: '正品', subText: 'GENUINE', maskSource: 'text',
      fontFamily: 'sans', textScale: 84, letterSpacing: 6,
      inkColor: '#2c384e', accentColor: '#2563eb',
      latentStyle: 'diag45', lineSpacingMm: 0.54, strokeWidthMm: 0.15,
    },
  },
  {
    id: 'wave-microtext',
    name: '波浪微缩防伪',
    mode: 'microtext',
    patch: {
      widthMm: 85, heightMm: 54, clipShape: 'rounded', clipRadiusMm: 6, showFrame: true,
      microText: '正品防伪 · AUTHENTIC · ', microLayout: 'waves', microHeightMm: 0.78,
      microRowGapMm: 1.55, waveAmpMm: 1.8, waveFreq: 2.0, microOutline: true,
      inkColor: '#1d3c6a', accentColor: '#9c6e27',
    },
  },
  {
    id: 'void-copy',
    name: '复印显字底纹',
    mode: 'pantograph',
    patch: {
      widthMm: 85, heightMm: 54, clipShape: 'rounded', clipRadiusMm: 5.5, showFrame: true,
      mainText: 'COPY', subText: '复印无效', maskSource: 'text',
      fontFamily: 'sans', textScale: 82, letterSpacing: 8,
      inkColor: '#333b48', accentColor: '#64748b',
      pantoDensity: 24, pantoFgPitchMm: 0.88, pantoBgPitchMm: 0.44,
      pantoBalance: 6, pantoCamo: true,
    },
  },
];

export function defaultSecurityConfig() {
  return {
    mode: 'relief',
    widthMm: 85,
    heightMm: 54,
    clipShape: 'rounded', // 'rounded' | 'rect' | 'ellipse' | 'circle'
    clipRadiusMm: 7.0,
    showFrame: false,
    bgColor: '#ffffff', // '#ffffff' | 'transparent' | custom hex

    // 内容源（文字 / 图像掩模）
    maskSource: 'text', // 'text' | 'image' | 'both'
    mainText: '花雨石',
    subText: 'HUAYUSHI',
    fontFamily: 'sans', // 'sans' | 'serif' | 'kaiti' | 'mono'
    textScale: 88, // %
    letterSpacing: 8, // % of em
    maskThreshold: 145,
    invertMask: false,

    // 墨色与线宽
    inkColor: '#4c4f56',
    accentColor: '#1a4b8c',
    dualColor: false,
    strokeWidthMm: 0.17,
    lineSpacingMm: 0.66,

    // 模式 1：浮雕底纹
    reliefWave: 'flow', // 'flow' | 'twist' | 'sine' | 'rings' | 'mesh'
    reliefDir: 'down', // 'down'（顶光上凸，顶部亮边+底部暗影）| 'up' | 'phase'
    waveAmpMm: 3.9,
    waveFreq: 2.7,
    reliefShiftMm: 0.58,
    edgeBevel: 0, // 0 = 锐利台阶（样图同款）; 1..100 = 柔和隆起
    reliefHlr: false, // 仅当手动将错位高度拉超 1.1× 线距时按需开启防交叉消隐

    // 模式 2：团花与花边
    guillocheStyle: 'certificate', // 'rosette' | 'border' | 'certificate'
    rosettePetals: 16,
    rosetteStrands: 14,
    borderWidthMm: 5.0,
    rosetteTwist: 1.0,

    // 模式 3：版画雕刻线
    intaglioStyle: 'wave', // 'wave' | 'horizontal' | 'crosshatch' | 'concentric' | 'spiral'
    intaglioMinMm: 0.07,
    intaglioMaxMm: 0.50,
    intaglioGamma: 1.05,

    // 模式 4：潜影折光
    latentStyle: 'diag45', // 'diag45' | 'ortho0' | 'phase180'

    // 模式 5：微缩文字
    microText: '正品防伪 · AUTHENTIC · ',
    microLayout: 'waves', // 'waves' | 'border' | 'rings' | 'relief'
    microHeightMm: 0.78,
    microRowGapMm: 1.55,
    microOutline: true, // 默认转曲矢量路径，导入 CDR 绝不缺字库

    // 模式 6：防复印底纹
    pantoDensity: 24, // 10..42 (%)
    pantoFgPitchMm: 0.88,
    pantoBgPitchMm: 0.44,
    pantoBalance: 6, // -25..25 (%)
    pantoCamo: true,

    // 导出选项
    exportFormat: 'pdf', // 'pdf' | 'svg' | 'png'
    compoundPerLayer: true,
    pngDpi: 600,
    includeBgInExport: false,
  };
}

// ==================== 数值与几何工具 ====================
const f2 = (n) => (Math.round(n * 100) / 100);
const f3 = (n) => (Math.round(n * 1000) / 1000);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function resolveFontStack(key) {
  if (key === 'serif') return '"Songti SC", "STSong", "SimSun", "Noto Serif CJK SC", Georgia, "Times New Roman", serif';
  if (key === 'kaiti') return '"Kaiti SC", "STKaiti", "KaiTi", "DFKai-SB", Georgia, serif';
  if (key === 'mono') return '"SF Mono", Menlo, Consolas, "PingFang SC", monospace';
  return '"PingFang SC", "Microsoft YaHei", "Helvetica Neue", Arial, sans-serif';
}

// 解析几何外框有向距离场：<= 0 在内部，> 0 在外部
export function makeClipSdf(W, H, shape, radiusMm) {
  const cx = W * 0.5;
  const cy = H * 0.5;
  if (shape === 'rect') {
    return (x, y) => Math.max(Math.abs(x - cx) - cx, Math.abs(y - cy) - cy);
  }
  if (shape === 'ellipse') {
    const rx = Math.max(1, cx);
    const ry = Math.max(1, cy);
    return (x, y) => {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      return Math.hypot(nx, ny) - 1;
    };
  }
  if (shape === 'circle') {
    const R = Math.max(1, Math.min(cx, cy));
    return (x, y) => Math.hypot(x - cx, y - cy) - R;
  }
  // 'rounded'
  const r = clamp(radiusMm || 0, 0, Math.min(cx, cy) - 0.1);
  const bx = cx - r;
  const by = cy - r;
  return (x, y) => {
    const qx = Math.abs(x - cx) - bx;
    const qy = Math.abs(y - cy) - by;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
  };
}

// 用 6 次二分法将任意折线精确裁切到 SDF <= 0 区域（零 <clipPath>，CDR 直接打开即裁切完毕）
function clipPolylineToSdf(pts, sdf) {
  const out = [];
  let cur = null;
  const n = pts.length;
  if (n < 2) return out;

  const bisect = (ax, ay, bx, by, aInside) => {
    let loX = ax, loY = ay, hiX = bx, hiY = by;
    for (let k = 0; k < 6; k++) {
      const mx = (loX + hiX) * 0.5;
      const my = (loY + hiY) * 0.5;
      const mIn = sdf(mx, my) <= 0;
      if (mIn === aInside) { loX = mx; loY = my; }
      else { hiX = mx; hiY = my; }
    }
    return [(loX + hiX) * 0.5, (loY + hiY) * 0.5];
  };

  let prevX = pts[0][0], prevY = pts[0][1];
  let prevIn = sdf(prevX, prevY) <= 0;
  if (prevIn) cur = [[prevX, prevY]];

  for (let i = 1; i < n; i++) {
    const x = pts[i][0], y = pts[i][1];
    const inside = sdf(x, y) <= 0;
    if (prevIn && inside) {
      cur.push([x, y]);
    } else if (prevIn && !inside) {
      const hit = bisect(prevX, prevY, x, y, true);
      cur.push(hit);
      if (cur.length >= 2) out.push(cur);
      cur = null;
    } else if (!prevIn && inside) {
      const hit = bisect(prevX, prevY, x, y, false);
      cur = [hit, [x, y]];
    }
    prevX = x; prevY = y; prevIn = inside;
  }
  if (cur && cur.length >= 2) out.push(cur);
  return out;
}

// 轻量 Douglas-Peucker 折线精简（保持浮雕尖锐台阶的同时大幅缩减 SVG/PDF 点数）
function simplifyPolyline(pts, tol = 0.015) {
  const n = pts.length;
  if (n <= 2 || tol <= 0) return pts;
  const tolSq = tol * tol;
  const keep = new Uint8Array(n);
  keep[0] = 1;
  keep[n - 1] = 1;
  const stack = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    if (b - a <= 1) continue;
    const ax = pts[a][0], ay = pts[a][1];
    const dx = pts[b][0] - ax, dy = pts[b][1] - ay;
    const lenSq = dx * dx + dy * dy;
    let maxD = -1, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const px = pts[i][0] - ax, py = pts[i][1] - ay;
      let dSq;
      if (lenSq < 1e-10) {
        dSq = px * px + py * py;
      } else {
        const t = clamp((px * dx + py * dy) / lenSq, 0, 1);
        const cx = px - t * dx, cy = py - t * dy;
        dSq = cx * cx + cy * cy;
      }
      if (dSq > maxD) { maxD = dSq; idx = i; }
    }
    if (maxD > tolSq && idx !== -1) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }
  const res = [];
  for (let i = 0; i < n; i++) if (keep[i]) res.push(pts[i]);
  return res;
}

function polylineToSegs(pts, closed = false) {
  const segs = [];
  if (pts.length < 2) return segs;
  segs.push({ t: 'M', x: f3(pts[0][0]), y: f3(pts[0][1]) });
  for (let i = 1; i < pts.length; i++) {
    segs.push({ t: 'L', x: f3(pts[i][0]), y: f3(pts[i][1]) });
  }
  if (closed) segs.push({ t: 'Z' });
  return segs;
}

function segsToPathD(segs) {
  const parts = new Array(segs.length);
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    if (s.t === 'M') parts[i] = `M${f3(s.x)} ${f3(s.y)}`;
    else if (s.t === 'L') parts[i] = `L${f3(s.x)} ${f3(s.y)}`;
    else if (s.t === 'C') parts[i] = `C${f3(s.x1)} ${f3(s.y1)} ${f3(s.x2)} ${f3(s.y2)} ${f3(s.x)} ${f3(s.y)}`;
    else parts[i] = 'Z';
  }
  return parts.join('');
}

// 构造精确外框闭合轮廓路径（用于圆角矩形/矩形/椭圆/圆外框线）
function buildClipOutlineSegs(W, H, shape, radiusMm, insetMm = 0) {
  const x0 = insetMm, y0 = insetMm;
  const w = Math.max(1, W - insetMm * 2);
  const h = Math.max(1, H - insetMm * 2);
  const k = 0.55228475; // 标准三次贝塞尔圆弧系数
  if (shape === 'ellipse' || shape === 'circle') {
    const cx = W * 0.5, cy = H * 0.5;
    const rx = shape === 'circle' ? Math.max(1, Math.min(w, h) * 0.5) : w * 0.5;
    const ry = shape === 'circle' ? rx : h * 0.5;
    const kx = rx * k, ky = ry * k;
    return [
      { t: 'M', x: f3(cx + rx), y: f3(cy) },
      { t: 'C', x1: f3(cx + rx), y1: f3(cy + ky), x2: f3(cx + kx), y2: f3(cy + ry), x: f3(cx), y: f3(cy + ry) },
      { t: 'C', x1: f3(cx - kx), y1: f3(cy + ry), x2: f3(cx - rx), y2: f3(cy + ky), x: f3(cx - rx), y: f3(cy) },
      { t: 'C', x1: f3(cx - rx), y1: f3(cy - ky), x2: f3(cx - kx), y2: f3(cy - ry), x: f3(cx), y: f3(cy - ry) },
      { t: 'C', x1: f3(cx + kx), y1: f3(cy - ry), x2: f3(cx + rx), y2: f3(cy - ky), x: f3(cx + rx), y: f3(cy) },
      { t: 'Z' },
    ];
  }
  const r = shape === 'rect' ? 0 : clamp((radiusMm || 0) - insetMm, 0, Math.min(w, h) * 0.5);
  if (r <= 0.05) {
    return [
      { t: 'M', x: f3(x0), y: f3(y0) },
      { t: 'L', x: f3(x0 + w), y: f3(y0) },
      { t: 'L', x: f3(x0 + w), y: f3(y0 + h) },
      { t: 'L', x: f3(x0), y: f3(y0 + h) },
      { t: 'Z' },
    ];
  }
  const kr = r * k;
  const x1 = x0 + w, y1 = y0 + h;
  return [
    { t: 'M', x: f3(x0 + r), y: f3(y0) },
    { t: 'L', x: f3(x1 - r), y: f3(y0) },
    { t: 'C', x1: f3(x1 - r + kr), y1: f3(y0), x2: f3(x1), y2: f3(y0 + r - kr), x: f3(x1), y: f3(y0 + r) },
    { t: 'L', x: f3(x1), y: f3(y1 - r) },
    { t: 'C', x1: f3(x1), y1: f3(y1 - r + kr), x2: f3(x1 - r + kr), y2: f3(y1), x: f3(x1 - r), y: f3(y1) },
    { t: 'L', x: f3(x0 + r), y: f3(y1) },
    { t: 'C', x1: f3(x0 + r - kr), y1: f3(y1), x2: f3(x0), y2: f3(y1 - r + kr), x: f3(x0), y: f3(y1 - r) },
    { t: 'L', x: f3(x0), y: f3(y0 + r) },
    { t: 'C', x1: f3(x0), y1: f3(y0 + r - kr), x2: f3(x0 + r - kr), y2: f3(y0), x: f3(x0 + r), y: f3(y0) },
    { t: 'Z' },
  ];
}

// 四段三次贝塞尔圆点（供防复印底纹矢量导出）
function appendCircleSegs(targetSegs, cx, cy, r) {
  const k = r * 0.55228475;
  targetSegs.push(
    { t: 'M', x: f3(cx + r), y: f3(cy) },
    { t: 'C', x1: f3(cx + r), y1: f3(cy + k), x2: f3(cx + k), y2: f3(cy + r), x: f3(cx), y: f3(cy + r) },
    { t: 'C', x1: f3(cx - k), y1: f3(cy + r), x2: f3(cx - r), y2: f3(cy + k), x: f3(cx - r), y: f3(cy) },
    { t: 'C', x1: f3(cx - r), y1: f3(cy - k), x2: f3(cx - k), y2: f3(cy - r), x: f3(cx), y: f3(cy - r) },
    { t: 'C', x1: f3(cx + k), y1: f3(cy - r), x2: f3(cx + r), y2: f3(cy - k), x: f3(cx + r), y: f3(cy) },
    { t: 'Z' }
  );
}

// ==================== 高度场与文字/Logo 掩模生成 ====================
function drawTrackedCanvasText(ctx, text, cx, cy, trackingPx) {
  if (!text) return;
  if (!trackingPx || Math.abs(trackingPx) < 0.25) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, cy);
    return;
  }
  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + trackingPx * Math.max(0, chars.length - 1);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let x = cx - total * 0.5;
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], x, cy);
    x += widths[i] + trackingPx;
  }
}

function fitFontSize(ctx, text, fontWeight, fontStack, maxW, maxH, trackingRatio) {
  let lo = 10, hi = Math.max(16, maxH * 1.15);
  for (let iter = 0; iter < 11; iter++) {
    const mid = (lo + hi) * 0.5;
    ctx.font = `${fontWeight} ${mid.toFixed(1)}px ${fontStack}`;
    const chars = Array.from(text);
    const tracking = mid * trackingRatio;
    let w = 0;
    for (let i = 0; i < chars.length; i++) w += ctx.measureText(chars[i]).width;
    w += tracking * Math.max(0, chars.length - 1);
    if (w <= maxW && mid <= maxH) lo = mid;
    else hi = mid;
  }
  return lo;
}

function boxBlurFloat(src, w, h, radius) {
  const r = Math.max(1, Math.round(radius));
  const tmp = new Float32Array(w * h);
  const dst = new Float32Array(w * h);
  const win = 2 * r + 1;

  // 水平积分滑窗
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += src[row + clamp(k, 0, w - 1)];
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum / win;
      sum += src[row + clamp(x + r + 1, 0, w - 1)] - src[row + clamp(x - r, 0, w - 1)];
    }
  }
  // 垂直积分滑窗
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += tmp[clamp(k, 0, h - 1) * w + x];
    for (let y = 0; y < h; y++) {
      dst[y * w + x] = sum / win;
      sum += tmp[clamp(y + r + 1, 0, h - 1) * w + x] - tmp[clamp(y - r, 0, h - 1) * w + x];
    }
  }
  return dst;
}

export function buildMaskField(cfg, maskImgEl = null, { preserveGrayscale = false } = {}) {
  const W = Math.max(10, Number(cfg.widthMm) || 85);
  const H = Math.max(10, Number(cfg.heightMm) || 54);
  const aspect = W / H;
  const maxDim = 920;
  const cw = aspect >= 1 ? maxDim : Math.max(240, Math.round(maxDim * aspect));
  const ch = aspect >= 1 ? Math.max(240, Math.round(maxDim / aspect)) : maxDim;

  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, cw, ch);

  const scaleFactor = clamp((cfg.textScale ?? 96) / 100, 0.35, 1.45);
  const trackingRatio = (cfg.letterSpacing ?? 4) / 100;
  const fontStack = resolveFontStack(cfg.fontFamily);
  const hasImg = Boolean(maskImgEl && maskImgEl.naturalWidth > 0);
  const useImg = hasImg && (cfg.maskSource === 'image' || cfg.maskSource === 'both');
  const useText = cfg.maskSource === 'text' || cfg.maskSource === 'both' || !hasImg;

  const mainStr = (cfg.mainText || '').trim();
  const subStr = (cfg.subText || '').trim();

  if (useImg) {
    const padX = cw * 0.10;
    const padY = ch * (useText && (mainStr || subStr) ? 0.08 : 0.11);
    const boxW = (cw - padX * 2) * Math.min(1.15, scaleFactor);
    const boxH = (useText && (mainStr || subStr) ? ch * 0.50 : (ch - padY * 2)) * Math.min(1.15, scaleFactor);
    const iw = maskImgEl.naturalWidth;
    const ih = maskImgEl.naturalHeight;
    const sc = Math.min(boxW / iw, boxH / ih);
    const dw = iw * sc;
    const dh = ih * sc;
    const dx = (cw - dw) * 0.5;
    const dy = useText && (mainStr || subStr)
      ? ch * 0.09 + (ch * 0.48 - dh) * 0.5
      : (ch - dh) * 0.5;
    ctx.drawImage(maskImgEl, dx, dy, dw, dh);
  }

  if (useText && (mainStr || subStr)) {
    ctx.fillStyle = '#000000';
    const maxW = cw * 0.90 * Math.min(1.06, scaleFactor);
    if (useImg) {
      const line = [mainStr, subStr].filter(Boolean).join('  ');
      const sz = fitFontSize(ctx, line, 800, fontStack, maxW, ch * 0.22 * scaleFactor, trackingRatio);
      ctx.font = `800 ${sz.toFixed(1)}px ${fontStack}`;
      drawTrackedCanvasText(ctx, line, cw * 0.5, ch * 0.78, sz * trackingRatio);
    } else if (mainStr && subStr) {
      // 双行主副标题（中粗清透字重保留内腔留白，两行间预留完整过渡波带，一眼清晰可辨）
      const mainMaxH = ch * 0.42 * scaleFactor;
      const subMaxH = ch * 0.25 * scaleFactor;
      const mainSz = fitFontSize(ctx, mainStr, 700, fontStack, maxW, mainMaxH, trackingRatio);
      const subFont = '"Georgia", "Times New Roman", "Songti SC", "PingFang SC", serif';
      const subTrack = Math.max(0.08, trackingRatio + 0.02);
      const subSz = fitFontSize(ctx, subStr, 700, subFont, maxW * 0.94, subMaxH, subTrack);
      ctx.font = `700 ${mainSz.toFixed(1)}px ${fontStack}`;
      drawTrackedCanvasText(ctx, mainStr, cw * 0.5, ch * 0.33, mainSz * trackingRatio);
      ctx.font = `700 ${subSz.toFixed(1)}px ${subFont}`;
      drawTrackedCanvasText(ctx, subStr, cw * 0.5, ch * 0.75, subSz * subTrack);
    } else {
      const text = mainStr || subStr;
      const maxH = ch * 0.48 * scaleFactor;
      const sz = fitFontSize(ctx, text, 900, fontStack, maxW, maxH, trackingRatio);
      ctx.font = `900 ${sz.toFixed(1)}px ${fontStack}`;
      drawTrackedCanvasText(ctx, text, cw * 0.5, ch * 0.51, sz * trackingRatio);
    }
  }

  const imgData = ctx.getImageData(0, 0, cw, ch).data;
  const raw = new Float32Array(cw * ch);
  const threshNorm = clamp((cfg.maskThreshold ?? 145) / 255, 0.08, 0.94);
  const inv = Boolean(cfg.invertMask);

  for (let i = 0, p = 0; i < imgData.length; i += 4, p++) {
    const lum = (0.299 * imgData[i] + 0.587 * imgData[i + 1] + 0.114 * imgData[i + 2]) / 255;
    let val = 1 - lum; // 黑字/深色图形为 1，白底为 0
    if (!preserveGrayscale) {
      // 平滑抗锯齿阈化，保证二分边界精确无噪点
      const soft = 0.08;
      val = clamp((val - (1 - threshNorm) + soft * 0.5) / soft, 0, 1);
    }
    if (inv) val = 1 - val;
    raw[p] = val;
  }

  let field = raw;
  const bevel = Number(cfg.edgeBevel) || 0;
  if (bevel > 0 && !preserveGrayscale) {
    const r = Math.max(1, Math.round((bevel / 100) * Math.min(cw, ch) * 0.032));
    field = boxBlurFloat(boxBlurFloat(raw, cw, ch, r), cw, ch, Math.max(1, Math.round(r * 0.65)));
  }

  const sampleAt = (arr, xMm, yMm) => {
    const fx = (xMm / W) * (cw - 1);
    const fy = (yMm / H) * (ch - 1);
    if (fx < 0 || fy < 0 || fx >= cw - 1 || fy >= ch - 1) return 0;
    const x0 = fx | 0, y0 = fy | 0;
    const tx = fx - x0, ty = fy - y0;
    const i00 = y0 * cw + x0;
    const v0 = arr[i00] + (arr[i00 + 1] - arr[i00]) * tx;
    const v1 = arr[i00 + cw] + (arr[i00 + cw + 1] - arr[i00 + cw]) * tx;
    return v0 + (v1 - v0) * ty;
  };

  return {
    cw, ch, W, H, raw, field,
    sample: (x, y) => sampleAt(field, x, y),
    sampleRaw: (x, y) => sampleAt(raw, x, y),
  };
}

// ==================== 模式 1：浮雕底纹 (Relief Wave · 3D 遮挡消隐 + 丝绸大流波) ====================
// 浮动地平线遮挡消隐（Floating-Horizon HLR）：裁掉被前景凸起浮雕块遮住的背面底纹线，
// 彻底解决大浮雕高度跨行打架成网的问题，同时保留连续的 3D 峭壁立面与底部亮面
function clipPolylineByHorizon(pts, horizon, xMin, xMax, isUp) {
  const res = horizon.length - 1;
  const span = Math.max(1e-4, xMax - xMin);
  const sampleH = (x) => {
    const f = clamp((x - xMin) / span, 0, 1) * res;
    const i0 = f | 0;
    const i1 = Math.min(res, i0 + 1);
    const t = f - i0;
    const h0 = horizon[i0], h1 = horizon[i1];
    if (!Number.isFinite(h0) && !Number.isFinite(h1)) return isUp ? Infinity : -Infinity;
    if (!Number.isFinite(h0)) return h1;
    if (!Number.isFinite(h1)) return h0;
    return h0 + (h1 - h0) * t;
  };

  const eps = 0.012;
  const isVis = (x, y) => {
    const h = sampleH(x);
    return isUp ? (y < h - eps) : (y > h + eps);
  };

  const visibleRuns = [];
  let cur = null;
  const n = pts.length;
  if (n < 2) return visibleRuns;

  const bisectVis = (ax, ay, bx, by, aVis) => {
    let lx = ax, ly = ay, rx = bx, ry = by;
    for (let k = 0; k < 5; k++) {
      const mx = (lx + rx) * 0.5, my = (ly + ry) * 0.5;
      if (isVis(mx, my) === aVis) { lx = mx; ly = my; }
      else { rx = mx; ry = ry; }
    }
    return [(lx + rx) * 0.5, (ly + ry) * 0.5];
  };

  let px = pts[0][0], py = pts[0][1];
  let pVis = isVis(px, py);
  if (pVis) cur = [[px, py]];

  for (let i = 1; i < n; i++) {
    const x = pts[i][0], y = pts[i][1];
    const v = isVis(x, y);
    if (pVis && v) {
      cur.push([x, y]);
    } else if (pVis && !v) {
      cur.push(bisectVis(px, py, x, y, true));
      if (cur.length >= 2) visibleRuns.push(cur);
      cur = null;
    } else if (!pVis && v) {
      cur = [bisectVis(px, py, x, y, false), [x, y]];
    }
    px = x; py = y; pVis = v;
  }
  if (cur && cur.length >= 2) visibleRuns.push(cur);

  // 将当前整条曲线栅格化进地平线缓冲（供后续更靠后的背景线做遮挡判定）
  for (let i = 1; i < n; i++) {
    let x0 = pts[i - 1][0], y0 = pts[i - 1][1];
    let x1 = pts[i][0], y1 = pts[i][1];
    if (x0 > x1) { const tx = x0; x0 = x1; x1 = tx; const ty = y0; y0 = y1; y1 = ty; }
    const c0 = Math.max(0, Math.floor(((x0 - xMin) / span) * res));
    const c1 = Math.min(res, Math.ceil(((x1 - xMin) / span) * res));
    const dx = x1 - x0;
    for (let c = c0; c <= c1; c++) {
      const xc = xMin + (c / res) * span;
      const t = dx > 1e-5 ? clamp((xc - x0) / dx, 0, 1) : 0.5;
      const yc = y0 + (y1 - y0) * t;
      if (isUp) {
        if (yc < horizon[c]) horizon[c] = yc;
      } else {
        if (yc > horizon[c]) horizon[c] = yc;
      }
    }
  }

  return visibleRuns;
}

function generateReliefMode(cfg, maskImgEl) {
  const W = cfg.widthMm;
  const H = cfg.heightMm;
  const sdf = makeClipSdf(W, H, cfg.clipShape, cfg.clipRadiusMm);
  const mask = buildMaskField(cfg, maskImgEl, { preserveGrayscale: false });

  const spacing = clamp(cfg.lineSpacingMm || 0.66, 0.25, 3.0);
  const amp = clamp(cfg.waveAmpMm ?? 3.9, 0, 12);
  const freq = clamp(cfg.waveFreq ?? 2.7, 0.4, 8.0);
  const shift = clamp(cfg.reliefShiftMm ?? 0.58, 0.1, 8.0);
  const sharpStep = (cfg.edgeBevel || 0) <= 3;
  const dirSign = cfg.reliefDir === 'down' ? 1 : -1;
  const isPhaseShift = cfg.reliefDir === 'phase';
  const useHlr = Boolean(cfg.reliefHlr) && !isPhaseShift && cfg.reliefWave !== 'mesh' && cfg.reliefWave !== 'rings';

  const waveBaseY = (x, y0, variant = 0) => {
    const nx = x / W;
    const ny = y0 / H;
    if (cfg.reliefWave === 'sine') {
      return y0 + amp * Math.sin(TWO_PI * freq * nx + variant * 1.1);
    }
    if (cfg.reliefWave === 'twist') {
      const ph = ny * Math.PI * 2.2 + variant * Math.PI;
      return y0 + amp * Math.sin(TWO_PI * freq * nx + ph) * (0.65 + 0.35 * Math.cos(Math.PI * (nx * 1.5 - ny)));
    }
    if (cfg.reliefWave === 'mesh') {
      const sign = variant === 0 ? 1 : -1;
      return y0 + amp * 0.72 * Math.sin(TWO_PI * freq * nx + sign * ny * Math.PI * 2.8);
    }
    // 'flow'（丝绸大流波：大幅斜向多峰起伏 + 柔和均匀呼吸间距 ∂y/∂y0 ∈ [0.80, 1.20]，四角绝不挤黑）
    const p1 = TWO_PI * (freq * 0.92) * nx + ny * 2.55 + variant * 0.55;
    const p2 = TWO_PI * (freq * 1.58) * nx - ny * 2.75 + 1.15;
    const env = 0.84 + 0.16 * Math.sin(TWO_PI * 0.55 * nx + ny * 1.8);
    return y0 + amp * env * (0.68 * Math.sin(p1) + 0.32 * Math.sin(p2));
  };

  const primarySegs = [];
  const accentSegs = [];

  if (cfg.reliefWave === 'rings') {
    // 同心浮雕波纹（适合圆形防伪标/印章）
    const cx = W * 0.5, cy = H * 0.5;
    const maxR = Math.hypot(cx, cy) + shift + amp + 2;
    const petals = Math.max(3, Math.round(freq * 4));
    for (let r0 = spacing; r0 <= maxR; r0 += spacing) {
      const steps = Math.max(96, Math.round((TWO_PI * r0) / 0.28));
      const pts = [];
      let prevH = -1, prevAng = 0;
      const evalRing = (ang) => {
        const waveR = r0 + amp * 0.45 * Math.sin(petals * ang + r0 * 0.22);
        const bx = cx + waveR * Math.cos(ang);
        const by = cy + waveR * Math.sin(ang);
        const h = mask.sample(bx, by);
        const rFin = waveR + dirSign * shift * h;
        return { x: cx + rFin * Math.cos(ang), y: cy + rFin * Math.sin(ang), h, waveR };
      };
      for (let i = 0; i <= steps; i++) {
        const ang = (i / steps) * TWO_PI;
        const cur = evalRing(ang);
        if (sharpStep && prevH >= 0 && ((prevH < 0.5) !== (cur.h < 0.5))) {
          let lo = prevAng, hi = ang;
          const loSide = prevH >= 0.5;
          for (let b = 0; b < 5; b++) {
            const m = (lo + hi) * 0.5;
            if ((evalRing(m).h >= 0.5) === loSide) lo = m;
            else hi = m;
          }
          const midR = r0 + amp * 0.45 * Math.sin(petals * lo + r0 * 0.22);
          const rA = midR + dirSign * shift * (loSide ? 1 : 0);
          const rB = midR + dirSign * shift * (loSide ? 0 : 1);
          pts.push([cx + rA * Math.cos(lo), cy + rA * Math.sin(lo)]);
          pts.push([cx + rB * Math.cos(hi), cy + rB * Math.sin(hi)]);
        }
        pts.push([cur.x, cur.y]);
        prevH = cur.h;
        prevAng = ang;
      }
      for (const segPts of clipPolylineToSdf(pts, sdf)) {
        const simp = simplifyPolyline(segPts, 0.014);
        primarySegs.push(...polylineToSegs(simp, false));
      }
    }
  } else {
    const passes = cfg.reliefWave === 'mesh' ? [0, 1] : (cfg.dualColor ? [0, 1] : [0]);
    const margin = amp + shift + spacing * 3;
    const stepX = clamp(W / 460, 0.12, 0.25);
    const xStart = -1.5, xEnd = W + 1.5;

    for (const passIdx of passes) {
      const targetSegs = passIdx === 1 && cfg.dualColor ? accentSegs : primarySegs;
      const yShift = passIdx === 1 && cfg.reliefWave !== 'mesh' ? spacing * 0.5 : 0;

      // 构造行序列：启用 3D 遮挡消隐时，上凸从下往上扫（前景在下方）、下凹从上往下扫
      const yRows = [];
      for (let y0 = -margin + yShift; y0 <= H + margin; y0 += spacing) yRows.push(y0);
      const isUp = dirSign < 0;
      if (useHlr && isUp) yRows.reverse();

      const horizon = useHlr ? new Float64Array(2401).fill(isUp ? Infinity : -Infinity) : null;

      for (const y0 of yRows) {
        const pts = [];
        let prevX = -1, prevH = -1;

        const evalPoint = (x, hOverride = null) => {
          const by = waveBaseY(x, y0, passIdx);
          const h = hOverride !== null ? hOverride : mask.sample(x, by);
          if (isPhaseShift) {
            const yPh = waveBaseY(x + shift * 2.2 * h, y0, passIdx);
            return { x, y: yPh, h };
          }
          return { x, y: by + dirSign * shift * h, h };
        };

        for (let x = xStart; x <= xEnd; x += stepX) {
          const by = waveBaseY(x, y0, passIdx);
          const h = mask.sample(x, by);
          const hBin = sharpStep ? (h >= 0.5 ? 1 : 0) : h;

          if (sharpStep && prevH >= 0 && ((prevH >= 0.5) !== (h >= 0.5))) {
            let lo = prevX, hi = x;
            const loIn = prevH >= 0.5;
            for (let b = 0; b < 5; b++) {
              const mx = (lo + hi) * 0.5;
              const my = waveBaseY(mx, y0, passIdx);
              if ((mask.sample(mx, my) >= 0.5) === loIn) lo = mx;
              else hi = mx;
            }
            const xEdge = (lo + hi) * 0.5;
            const pA = evalPoint(xEdge, loIn ? 1 : 0);
            const pB = evalPoint(xEdge + 0.012, loIn ? 0 : 1);
            pts.push([pA.x, pA.y], [pB.x, pB.y]);
          }
          const p = evalPoint(x, hBin);
          pts.push([p.x, p.y]);
          prevX = x;
          prevH = h;
        }

        const visibleRuns = horizon ? clipPolylineByHorizon(pts, horizon, xStart, xEnd, isUp) : [pts];
        for (const runPts of visibleRuns) {
          for (const segPts of clipPolylineToSdf(runPts, sdf)) {
            const simp = simplifyPolyline(segPts, 0.014);
            targetSegs.push(...polylineToSegs(simp, false));
          }
        }
      }
    }
  }

  const layers = [
    {
      id: 'sec-relief-waves',
      label: '浮雕主底纹',
      stroke: cfg.inkColor,
      strokeWidth: cfg.strokeWidthMm,
      lineCap: 'round',
      lineJoin: 'round',
      fill: null,
      segs: primarySegs,
    },
  ];
  if (accentSegs.length > 0) {
    layers.push({
      id: 'sec-relief-accent',
      label: '副色套印波纹',
      stroke: cfg.accentColor,
      strokeWidth: Math.max(0.06, cfg.strokeWidthMm * 0.85),
      lineCap: 'round',
      lineJoin: 'round',
      fill: null,
      segs: accentSegs,
    });
  }
  return layers;
}

// ==================== 模式 2：团花与花边 (Guilloché Rosette & Border) ====================
function buildRosetteSegs(cx, cy, outerR, innerR, petals, strands, twist, phaseOffset = 0) {
  const segs = [];
  const midR = (outerR + innerR) * 0.5;
  const amp = (outerR - innerR) * 0.44;
  const steps = Math.max(220, petals * 26);

  for (let s = 0; s < strands; s++) {
    const frac = s / Math.max(1, strands);
    const phi = frac * TWO_PI + phaseOffset;
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * TWO_PI;
      const wave1 = Math.cos(petals * t + phi);
      const wave2 = 0.28 * Math.sin(petals * 2 * t - phi * twist);
      const r = midR + amp * (0.76 * wave1 + wave2);
      const ang = t + 0.032 * twist * Math.sin(petals * t - phi);
      pts.push([cx + r * Math.cos(ang), cy + r * Math.sin(ang)]);
    }
    segs.push(...polylineToSegs(pts, true));
  }
  return segs;
}

// 圆角矩形等弧长采样，用于生成无缝闭环四边扭索花边
function sampleRoundedRectPerimeter(W, H, inset, radius, totalSamples) {
  const x0 = inset, y0 = inset;
  const w = Math.max(4, W - inset * 2);
  const h = Math.max(4, H - inset * 2);
  const r = clamp(radius, 0.4, Math.min(w, h) * 0.42);
  const topLen = Math.max(0, w - 2 * r);
  const sideLen = Math.max(0, h - 2 * r);
  const arcLen = Math.PI * 0.5 * r;
  const totalLen = 2 * topLen + 2 * sideLen + 4 * arcLen;

  const evalAt = (s) => {
    let d = ((s % totalLen) + totalLen) % totalLen;
    // 上边（左→右）
    if (d <= topLen) return { x: x0 + r + d, y: y0, nx: 0, ny: 1 };
    d -= topLen;
    // 右上圆角
    if (d <= arcLen) {
      const a = -Math.PI * 0.5 + (d / arcLen) * (Math.PI * 0.5);
      return { x: x0 + w - r + r * Math.cos(a), y: y0 + r + r * Math.sin(a), nx: -Math.cos(a), ny: -Math.sin(a) };
    }
    d -= arcLen;
    // 右边（上→下）
    if (d <= sideLen) return { x: x0 + w, y: y0 + r + d, nx: -1, ny: 0 };
    d -= sideLen;
    // 右下圆角
    if (d <= arcLen) {
      const a = (d / arcLen) * (Math.PI * 0.5);
      return { x: x0 + w - r + r * Math.cos(a), y: y0 + h - r + r * Math.sin(a), nx: -Math.cos(a), ny: -Math.sin(a) };
    }
    d -= arcLen;
    // 下边（右→左）
    if (d <= topLen) return { x: x0 + w - r - d, y: y0 + h, nx: 0, ny: -1 };
    d -= topLen;
    // 左下圆角
    if (d <= arcLen) {
      const a = Math.PI * 0.5 + (d / arcLen) * (Math.PI * 0.5);
      return { x: x0 + r + r * Math.cos(a), y: y0 + h - r + r * Math.sin(a), nx: -Math.cos(a), ny: -Math.sin(a) };
    }
    d -= arcLen;
    // 左边（下→上）
    if (d <= sideLen) return { x: x0, y: y0 + h - r - d, nx: 1, ny: 0 };
    d -= sideLen;
    // 左上圆角
    const a = Math.PI + (d / Math.max(1e-4, arcLen)) * (Math.PI * 0.5);
    return { x: x0 + r + r * Math.cos(a), y: y0 + r + r * Math.sin(a), nx: -Math.cos(a), ny: -Math.sin(a) };
  };

  const samples = new Array(totalSamples);
  for (let i = 0; i < totalSamples; i++) {
    samples[i] = evalAt((i / totalSamples) * totalLen);
  }
  return { samples, totalLen };
}

function generateGuillocheMode(cfg) {
  const W = cfg.widthMm;
  const H = cfg.heightMm;
  const cx = W * 0.5;
  const cy = H * 0.5;
  const minDim = Math.min(W, H);
  const style = cfg.guillocheStyle || 'certificate';
  const petals = clamp(Math.round(cfg.rosettePetals || 16), 4, 48);
  const strands = clamp(Math.round(cfg.rosetteStrands || 14), 4, 32);
  const bw = clamp(cfg.borderWidthMm || 5.5, 2.0, minDim * 0.28);
  const twist = clamp(cfg.rosetteTwist ?? 1.0, 0, 2.5);
  const sw = clamp(cfg.strokeWidthMm || 0.11, 0.04, 0.5);

  const primarySegs = [];
  const accentSegs = [];

  if (style === 'border' || style === 'certificate') {
    const outerInset = 1.6;
    const midInset = outerInset + bw * 0.5;
    // 关键：保证中心轨圆角半径 >= bw * 0.85 + 1.4，彻底消除内角法线自交打结，并严格随用户圆角同步
    const baseR = cfg.clipShape === 'rect' ? 2.2 : clamp(cfg.clipRadiusMm || 6.5, 2.5, minDim * 0.32);
    const outerR = Math.max(baseR, bw * 1.15 + 1.2);
    const centerR = Math.max(bw * 0.65 + 1.0, outerR - bw * 0.5);
    const innerR = Math.max(0.8, outerR - bw);
    const waveN = Math.max(18, Math.round(clamp(cfg.waveFreq || 24, 10, 60)) * 2);
    const totalSamples = Math.max(600, waveN * 14);
    const { samples } = sampleRoundedRectPerimeter(W, H, midInset, centerR, totalSamples);
    const amp = bw * 0.42;

    // 外/内精制圆角装饰轨线（与花边中心轨严格同心贴合，零越界零尖角冲突）
    primarySegs.push(...buildClipOutlineSegs(W, H, 'rounded', outerR, outerInset));
    primarySegs.push(...buildClipOutlineSegs(W, H, 'rounded', innerR, outerInset + bw));

    const borderStrands = Math.max(6, Math.min(20, strands));
    for (let j = 0; j < borderStrands; j++) {
      const phi = (j / borderStrands) * TWO_PI;
      const pts = new Array(totalSamples + 1);
      for (let i = 0; i <= totalSamples; i++) {
        const sp = samples[i % totalSamples];
        const t = (i / totalSamples) * TWO_PI;
        const offset = amp * (0.74 * Math.sin(waveN * t + phi) + 0.26 * Math.cos(waveN * 2 * t - phi));
        pts[i] = [sp.x + sp.nx * offset, sp.y + sp.ny * offset];
      }
      const target = (cfg.dualColor && j % 2 === 1) ? accentSegs : primarySegs;
      target.push(...polylineToSegs(pts, true));
    }

    // 证书四角精致内角小花（严格置于内边框以内，绝不与外花边叠撞越界）
    if (style === 'certificate') {
      const innerLeft = outerInset + bw;
      const innerW = W - innerLeft * 2;
      const innerH = H - innerLeft * 2;
      const cr = clamp(Math.min(innerW, innerH) * 0.145, 3.2, 6.2);
      const cOff = innerLeft + cr + 1.6;
      if (W - cOff * 2 > cr * 2.4 && H - cOff * 2 > cr * 2.2) {
        const corners = [
          [cOff, cOff], [W - cOff, cOff], [W - cOff, H - cOff], [cOff, H - cOff],
        ];
        const cornerTarget = cfg.dualColor ? accentSegs : primarySegs;
        for (const [kx, ky] of corners) {
          cornerTarget.push(...buildRosetteSegs(kx, ky, cr, cr * 0.38, Math.max(8, Math.round(petals * 0.5)), 6, 0.75));
        }
      }
    }
  }

  if (style === 'rosette' || style === 'certificate') {
    const maxR = style === 'certificate' ? (minDim * 0.5 - bw - 2.6) : (minDim * 0.46);
    const safeR = Math.max(6, maxR);
    // 外瓣主团花（饱满舒展）
    primarySegs.push(...buildRosetteSegs(cx, cy, safeR, safeR * 0.44, petals, strands, twist, 0));
    // 中环副色交织团花
    const innerTarget = cfg.dualColor ? accentSegs : primarySegs;
    innerTarget.push(...buildRosetteSegs(cx, cy, safeR * 0.78, safeR * 0.28, Math.max(6, Math.round(petals * 0.75)), Math.max(6, Math.round(strands * 0.75)), twist * 1.15, Math.PI / petals));
    // 中心精饰徽章环
    primarySegs.push(...buildRosetteSegs(cx, cy, safeR * 0.32, safeR * 0.16, Math.max(6, Math.round(petals * 0.5)), 6, 0.5));
  }

  const layers = [
    {
      id: 'sec-guilloche-primary',
      label: '主色团花/花边',
      stroke: cfg.inkColor,
      strokeWidth: sw,
      lineCap: 'round',
      lineJoin: 'round',
      fill: null,
      segs: primarySegs,
    },
  ];
  if (accentSegs.length > 0) {
    layers.push({
      id: 'sec-guilloche-accent',
      label: '副色套印花纹',
      stroke: cfg.accentColor,
      strokeWidth: sw,
      lineCap: 'round',
      lineJoin: 'round',
      fill: null,
      segs: accentSegs,
    });
  }
  return layers;
}

// ==================== 模式 3：版画雕刻线 (Intaglio Variable-Width Ribbons) ====================
function buildVariableRibbonSegs(samples, sdf, minW, maxW, gamma, dropThreshold = 0.03) {
  const segs = [];
  const n = samples.length;
  if (n < 2) return segs;

  // 先按亮部截断与外框裁切切分为连续有效段
  const runs = [];
  let cur = null;
  for (let i = 0; i < n; i++) {
    const s = samples[i];
    const inside = sdf(s.x, s.y) <= 0;
    const active = inside && (minW > 0.015 || s.d >= dropThreshold);
    if (active) {
      if (!cur) cur = [];
      cur.push(s);
    } else if (cur) {
      if (cur.length >= 2) runs.push(cur);
      cur = null;
    }
  }
  if (cur && cur.length >= 2) runs.push(cur);

  for (const run of runs) {
    const m = run.length;
    const top = new Array(m);
    const bot = new Array(m);
    for (let i = 0; i < m; i++) {
      const prev = run[Math.max(0, i - 1)];
      const next = run[Math.min(m - 1, i + 1)];
      const tx = next.x - prev.x;
      const ty = next.y - prev.y;
      const len = Math.hypot(tx, ty) || 1;
      const nx = -ty / len;
      const ny = tx / len;
      const w = minW + Math.pow(clamp(run[i].d, 0, 1), gamma) * (maxW - minW);
      const hr = w * 0.5;
      top[i] = [run[i].x + nx * hr, run[i].y + ny * hr];
      bot[i] = [run[i].x - nx * hr, run[i].y - ny * hr];
    }
    const simpTop = simplifyPolyline(top, 0.018);
    const simpBot = simplifyPolyline(bot, 0.018).reverse();
    const poly = simpTop.concat(simpBot);
    if (poly.length >= 3) segs.push(...polylineToSegs(poly, true));
  }
  return segs;
}

function generateIntaglioMode(cfg, maskImgEl) {
  const W = cfg.widthMm;
  const H = cfg.heightMm;
  const sdf = makeClipSdf(W, H, cfg.clipShape, cfg.clipRadiusMm);
  const mask = buildMaskField(cfg, maskImgEl, { preserveGrayscale: true });
  // 对灰度掩模施加轻量 2 遍雕版刀锋柔化，消除纯文字二值硬切感，形成钞票版画「细入—饱满—细出」过渡
  const smoothR = Math.max(2, Math.round(Math.min(mask.cw, mask.ch) * 0.0085));
  const softTone = boxBlurFloat(boxBlurFloat(mask.raw, mask.cw, mask.ch, smoothR), mask.cw, mask.ch, Math.max(1, Math.round(smoothR * 0.6)));
  const sampleTone = (xMm, yMm) => {
    const fx = (xMm / W) * (mask.cw - 1);
    const fy = (yMm / H) * (mask.ch - 1);
    if (fx < 0 || fy < 0 || fx >= mask.cw - 1 || fy >= mask.ch - 1) return 0;
    const x0 = fx | 0, y0 = fy | 0;
    const tx = fx - x0, ty = fy - y0;
    const i00 = y0 * mask.cw + x0;
    const v0 = softTone[i00] + (softTone[i00 + 1] - softTone[i00]) * tx;
    const v1 = softTone[i00 + mask.cw] + (softTone[i00 + mask.cw + 1] - softTone[i00 + mask.cw]) * tx;
    return v0 + (v1 - v0) * ty;
  };

  const spacing = clamp(cfg.lineSpacingMm || 0.58, 0.32, 3.2);
  const minW = clamp(cfg.intaglioMinMm ?? 0.07, 0.0, spacing * 0.6);
  const maxW = clamp(cfg.intaglioMaxMm ?? 0.50, Math.max(0.12, minW + 0.05), spacing * 0.94);
  const gamma = clamp(cfg.intaglioGamma ?? 1.05, 0.4, 2.6);
  const amp = clamp(cfg.waveAmpMm ?? 1.8, 0, 8);
  const freq = clamp(cfg.waveFreq ?? 2.2, 0.5, 8);
  const style = cfg.intaglioStyle || 'wave';

  const primarySegs = [];
  const accentSegs = [];

  if (style === 'concentric') {
    const cx = W * 0.5, cy = H * 0.5;
    const maxR = Math.hypot(cx, cy) + 1;
    for (let r = spacing; r <= maxR; r += spacing) {
      const steps = Math.max(64, Math.round((TWO_PI * r) / 0.4));
      const samples = [];
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * TWO_PI;
        const x = cx + r * Math.cos(a);
        const y = cy + r * Math.sin(a);
        samples.push({ x, y, d: sampleTone(x, y) });
      }
      primarySegs.push(...buildVariableRibbonSegs(samples, sdf, minW, maxW, gamma));
    }
  } else if (style === 'spiral') {
    const cx = W * 0.5, cy = H * 0.5;
    const maxR = Math.hypot(cx, cy) + 1;
    const b = spacing / TWO_PI;
    const samples = [];
    let theta = 0.6;
    while (b * theta <= maxR) {
      const r = b * theta;
      const x = cx + r * Math.cos(theta);
      const y = cy + r * Math.sin(theta);
      samples.push({ x, y, d: sampleTone(x, y) });
      theta += clamp(0.38 / Math.max(1.2, r), 0.015, 0.25);
    }
    primarySegs.push(...buildVariableRibbonSegs(samples, sdf, minW, maxW, gamma));
  } else {
    // 'wave' | 'horizontal' | 'crosshatch'
    const stepX = clamp(W / 320, 0.18, 0.36);
    const margin = amp + spacing * 2;
    for (let y0 = -margin; y0 <= H + margin; y0 += spacing) {
      const samples = [];
      for (let x = -1; x <= W + 1; x += stepX) {
        const y = style === 'wave'
          ? y0 + amp * Math.sin(TWO_PI * freq * (x / W) + (y0 / H) * 3.2)
          : y0;
        samples.push({ x, y, d: sampleTone(x, y) });
      }
      primarySegs.push(...buildVariableRibbonSegs(samples, sdf, minW, maxW, gamma));
    }
    if (style === 'crosshatch') {
      // 暗部 45° 交叉雕刻线
      const diag = Math.hypot(W, H);
      const cx = W * 0.5, cy = H * 0.5;
      const ang = Math.PI * 0.25;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const target = cfg.dualColor ? accentSegs : primarySegs;
      for (let u = -diag * 0.6; u <= diag * 0.6; u += spacing * 1.15) {
        const samples = [];
        for (let v = -diag * 0.6; v <= diag * 0.6; v += 0.36) {
          const x = cx + v * ca - u * sa;
          const y = cy + v * sa + u * ca;
          const rawD = sampleTone(x, y);
          const d = rawD > 0.32 ? (rawD - 0.32) / 0.68 : 0;
          samples.push({ x, y, d });
        }
        target.push(...buildVariableRibbonSegs(samples, sdf, 0, maxW * 0.72, 1.0, 0.05));
      }
    }
  }

  const layers = [
    {
      id: 'sec-intaglio-primary',
      label: '版画主雕刻线',
      stroke: null,
      fill: cfg.inkColor,
      fillRule: 'nonzero',
      segs: primarySegs,
    },
  ];
  if (accentSegs.length > 0) {
    layers.push({
      id: 'sec-intaglio-cross',
      label: '暗部交叉雕刻线',
      stroke: null,
      fill: cfg.accentColor,
      fillRule: 'nonzero',
      segs: accentSegs,
    });
  }
  return layers;
}

// ==================== 模式 4：潜影折光 (Latent Image · 正交栅线/错相潜影) ====================
function generateParallelMaskedLines(W, H, sdf, angleRad, spacing, phaseOffset, predicate) {
  const cx = W * 0.5, cy = H * 0.5;
  const halfDiag = Math.hypot(W, H) * 0.56;
  const ca = Math.cos(angleRad), sa = Math.sin(angleRad);
  const step = 0.22;
  const segs = [];

  const bisect = (v0, v1, u, in0) => {
    let lo = v0, hi = v1;
    for (let k = 0; k < 5; k++) {
      const m = (lo + hi) * 0.5;
      const x = cx + m * ca - u * sa;
      const y = cy + m * sa + u * ca;
      if (predicate(x, y) === in0) lo = m;
      else hi = m;
    }
    const vm = (lo + hi) * 0.5;
    return [cx + vm * ca - u * sa, cy + vm * sa + u * ca];
  };

  for (let u = -halfDiag + phaseOffset; u <= halfDiag; u += spacing) {
    let segStart = null;
    let prevV = -halfDiag;
    let prevIn = false;
    for (let v = -halfDiag; v <= halfDiag; v += step) {
      const x = cx + v * ca - u * sa;
      const y = cy + v * sa + u * ca;
      const inside = sdf(x, y) <= -0.28 && predicate(x, y);
      if (!prevIn && inside) {
        segStart = v === -halfDiag ? [x, y] : bisect(prevV, v, u, false);
      } else if (prevIn && !inside) {
        const segEnd = bisect(prevV, v, u, true);
        if (segStart && Math.hypot(segEnd[0] - segStart[0], segEnd[1] - segStart[1]) > 0.32) {
          segs.push({ t: 'M', x: f3(segStart[0]), y: f3(segStart[1]) }, { t: 'L', x: f3(segEnd[0]), y: f3(segEnd[1]) });
        }
        segStart = null;
      }
      prevV = v;
      prevIn = inside;
    }
    if (prevIn && segStart) {
      const ex = cx + halfDiag * ca - u * sa;
      const ey = cy + halfDiag * sa + u * ca;
      segs.push({ t: 'M', x: f3(segStart[0]), y: f3(segStart[1]) }, { t: 'L', x: f3(ex), y: f3(ey) });
    }
  }
  return segs;
}

function generateLatentMode(cfg, maskImgEl) {
  const W = cfg.widthMm;
  const H = cfg.heightMm;
  const sdf = makeClipSdf(W, H, cfg.clipShape, cfg.clipRadiusMm);
  const mask = buildMaskField(cfg, maskImgEl, { preserveGrayscale: false });

  const spacing = clamp(cfg.lineSpacingMm || 0.56, 0.25, 2.0);
  const sw = clamp(cfg.strokeWidthMm || 0.16, 0.05, spacing * 0.65);
  const style = cfg.latentStyle || 'diag45';

  let bgAngle = Math.PI * 0.25;
  let fgAngle = Math.PI * 0.75;
  let fgPhase = 0;
  if (style === 'ortho0') {
    bgAngle = 0;
    fgAngle = Math.PI * 0.5;
  } else if (style === 'phase180') {
    bgAngle = Math.PI * 0.25;
    fgAngle = Math.PI * 0.25;
    fgPhase = spacing * 0.5;
  }

  const bgSegs = generateParallelMaskedLines(W, H, sdf, bgAngle, spacing, 0, (x, y) => mask.sampleRaw(x, y) < 0.5);
  const fgSegs = generateParallelMaskedLines(W, H, sdf, fgAngle, spacing, fgPhase, (x, y) => mask.sampleRaw(x, y) >= 0.5);

  return [
    {
      id: 'sec-latent-bg',
      label: '潜影背景栅线',
      stroke: cfg.inkColor,
      strokeWidth: sw,
      lineCap: 'butt',
      lineJoin: 'miter',
      fill: null,
      segs: bgSegs,
    },
    {
      id: 'sec-latent-fg',
      label: '潜影隐藏文字栅线',
      stroke: cfg.inkColor,
      strokeWidth: sw,
      lineCap: 'butt',
      lineJoin: 'miter',
      fill: null,
      segs: fgSegs,
    },
  ];
}

// ==================== 模式 5：微缩文字 (Microtext · 自动转曲零缺字库) ====================
const glyphCache = new Map();

function getVectorGlyph(ch, fontStack) {
  const key = `${fontStack}|${ch}`;
  if (glyphCache.has(key)) return glyphCache.get(key);

  if (ch === ' ' || ch === '\t') {
    const entry = { adv: 0.42, paths: [] };
    glyphCache.set(key, entry);
    return entry;
  }

  const box = 72;
  const fontSize = 54;
  const c = document.createElement('canvas');
  c.width = box;
  c.height = box;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, box, box);
  ctx.font = `700 ${fontSize}px ${fontStack}`;
  const metrics = ctx.measureText(ch);
  const adv = clamp(metrics.width / fontSize, 0.28, 1.15);

  ctx.fillStyle = '#000000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ch, box * 0.5, box * 0.52);

  const imgData = ctx.getImageData(0, 0, box, box);
  const svg = traceMonoSubpixelToSvg(imgData.data, box, box, {
    adaptive: false,
    threshold: 148,
    simplify: 0.65,
    filterSpeckle: 2,
    mode: 'spline',
    straightenLines: true,
    pathPrecision: 2,
  });

  // 解析描摹出来的纯矢量路径并归一化到字高 = 1 单位，中心在 (0, 0)
  const paths = [];
  const dMatches = svg.matchAll(/\bd="([^"]+)"/g);
  for (const m of dMatches) {
    const segs = parsePathToAbsolute(m[1]);
    if (!segs || segs.length < 3) continue;
    const norm = segs.map((s) => {
      if (s.t === 'Z') return { t: 'Z' };
      const nx = (x) => (x - box * 0.5) / fontSize;
      const ny = (y) => (y - box * 0.52) / fontSize;
      if (s.t === 'C') {
        return { t: 'C', x1: nx(s.x1), y1: ny(s.y1), x2: nx(s.x2), y2: ny(s.y2), x: nx(s.x), y: ny(s.y) };
      }
      return { t: s.t, x: nx(s.x), y: ny(s.y) };
    });
    paths.push(norm);
  }

  const entry = { adv, paths };
  if (glyphCache.size > 400) glyphCache.clear();
  glyphCache.set(key, entry);
  return entry;
}

function stampTextAlongPolyline(targetSegs, pts, glyphs, charH, sdf, startOffsetMm = 0) {
  if (pts.length < 2 || glyphs.length === 0) return;
  // 预计算折线累积弧长
  const acc = new Float32Array(pts.length);
  for (let i = 1; i < pts.length; i++) {
    acc[i] = acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  }
  const totalLen = acc[pts.length - 1];
  if (totalLen < charH) return;

  let sPos = startOffsetMm;
  let gIdx = 0;
  let segCursor = 0;

  while (sPos < totalLen - charH * 0.4) {
    const g = glyphs[gIdx % glyphs.length];
    gIdx++;
    const stepMm = Math.max(charH * 0.26, g.adv * charH * 1.06);
    const midS = sPos + stepMm * 0.5;
    sPos += stepMm;
    if (midS >= totalLen) break;

    while (segCursor < pts.length - 2 && acc[segCursor + 1] < midS) segCursor++;
    const segLen = Math.max(1e-5, acc[segCursor + 1] - acc[segCursor]);
    const t = clamp((midS - acc[segCursor]) / segLen, 0, 1);
    const p0 = pts[segCursor], p1 = pts[segCursor + 1];
    const px = p0[0] + (p1[0] - p0[0]) * t;
    const py = p0[1] + (p1[1] - p0[1]) * t;
    if (sdf && sdf(px, py) > -charH * 0.32) continue;

    const ang = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
    const ca = Math.cos(ang) * charH;
    const sa = Math.sin(ang) * charH;

    for (const gp of g.paths) {
      for (const seg of gp) {
        if (seg.t === 'Z') {
          targetSegs.push({ t: 'Z' });
        } else if (seg.t === 'C') {
          targetSegs.push({
            t: 'C',
            x1: f3(px + seg.x1 * ca - seg.y1 * sa),
            y1: f3(py + seg.x1 * sa + seg.y1 * ca),
            x2: f3(px + seg.x2 * ca - seg.y2 * sa),
            y2: f3(py + seg.x2 * sa + seg.y2 * ca),
            x: f3(px + seg.x * ca - seg.y * sa),
            y: f3(py + seg.x * sa + seg.y * ca),
          });
        } else {
          targetSegs.push({
            t: seg.t,
            x: f3(px + seg.x * ca - seg.y * sa),
            y: f3(py + seg.x * sa + seg.y * ca),
          });
        }
      }
    }
  }
}

function generateMicrotextMode(cfg, maskImgEl) {
  const W = cfg.widthMm;
  const H = cfg.heightMm;
  const sdf = makeClipSdf(W, H, cfg.clipShape, cfg.clipRadiusMm);
  const textRaw = (cfg.microText || '正品防伪 · AUTHENTIC · ').trim() + ' ';
  const charH = clamp(cfg.microHeightMm || 1.05, 0.45, 3.2);
  const rowGap = clamp(cfg.microRowGapMm || 2.35, charH * 1.15, 8.0);
  const amp = clamp(cfg.waveAmpMm ?? 1.8, 0, 8.0);
  const freq = clamp(cfg.waveFreq ?? 2.0, 0.5, 6.0);
  const layout = cfg.microLayout || 'waves';
  const fontStack = resolveFontStack(cfg.fontFamily);
  const chars = Array.from(textRaw);
  const glyphs = chars.map((ch) => getVectorGlyph(ch, fontStack));

  const fillSegs = [];
  const railSegs = [];
  const textPaths = []; // 当 microOutline=false 时提供可编辑 SVG <textPath>

  const emitCurve = (pts, offsetMm, clipSdf) => {
    if (cfg.microOutline !== false) {
      stampTextAlongPolyline(fillSegs, pts, glyphs, charH, clipSdf, offsetMm);
    } else {
      const clipped = clipSdf ? clipPolylineToSdf(pts, clipSdf) : [pts];
      for (const cp of clipped) {
        if (cp.length >= 2) textPaths.push({ d: segsToPathD(polylineToSegs(cp, false)), text: textRaw.repeat(18) });
      }
    }
  };

  if (layout === 'border') {
    const inset = 3.2;
    const cornerR = clamp((cfg.clipRadiusMm || 6) - 1.5, 1.5, Math.min(W, H) * 0.35);
    const { samples } = sampleRoundedRectPerimeter(W, H, inset, cornerR, 360);
    const pts = samples.map((s) => [s.x, s.y]);
    pts.push(pts[0]);
    emitCurve(pts, 0, null);
    // 外内微缩保护双细轨
    railSegs.push(...buildClipOutlineSegs(W, H, 'rounded', cornerR + charH * 0.9, Math.max(0.8, inset - charH * 0.95)));
    railSegs.push(...buildClipOutlineSegs(W, H, 'rounded', Math.max(0.5, cornerR - charH * 0.9), inset + charH * 0.95));
    // 第二内圈微缩
    const inset2 = inset + charH * 2.1;
    if (Math.min(W, H) - inset2 * 2 > 14) {
      const { samples: s2 } = sampleRoundedRectPerimeter(W, H, inset2, Math.max(1, cornerR - charH * 2), 300);
      const pts2 = s2.map((s) => [s.x, s.y]);
      pts2.push(pts2[0]);
      emitCurve(pts2, charH * 2, null);
    }
  } else if (layout === 'rings') {
    const cx = W * 0.5, cy = H * 0.5;
    const maxR = Math.min(cx, cy) - 1.5;
    let ringIdx = 0;
    for (let r = Math.max(4.5, rowGap * 1.4); r <= maxR; r += rowGap) {
      const steps = Math.max(72, Math.round((TWO_PI * r) / 0.8));
      const pts = [];
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * TWO_PI - Math.PI * 0.5;
        pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
      }
      emitCurve(pts, (ringIdx % 3) * charH * 1.6, null);
      if (ringIdx % 2 === 1) {
        railSegs.push(...buildClipOutlineSegs(W, H, 'circle', 0, Math.min(cx, cy) - (r + rowGap * 0.5)));
      }
      ringIdx++;
    }
  } else {
    // 'waves' 或 'relief'（波浪满版微缩 / 带浮雕偏移的微缩底纹）
    const mask = layout === 'relief' ? buildMaskField(cfg, maskImgEl, { preserveGrayscale: false }) : null;
    const shift = clamp(cfg.reliefShiftMm ?? 1.4, 0.3, 4.0);
    const margin = amp + rowGap;
    let rowIdx = 0;
    for (let y0 = -margin; y0 <= H + margin; y0 += rowGap) {
      const pts = [];
      for (let x = 0; x <= W; x += 0.55) {
        let y = y0 + amp * Math.sin(TWO_PI * freq * (x / W) + (y0 / H) * 3.6);
        if (mask) y -= shift * mask.sample(x, y);
        pts.push([x, y]);
      }
      emitCurve(pts, (rowIdx % 5) * charH * 1.4, sdf);
      rowIdx++;
    }
  }

  const layers = [];
  if (railSegs.length > 0) {
    layers.push({
      id: 'sec-micro-rails',
      label: '微缩保护轨线',
      stroke: cfg.dualColor ? cfg.accentColor : cfg.inkColor,
      strokeWidth: Math.max(0.06, (cfg.strokeWidthMm || 0.12) * 0.8),
      lineCap: 'round',
      lineJoin: 'round',
      fill: null,
      segs: railSegs,
    });
  }
  layers.push({
    id: 'sec-microtext',
    label: '微缩防伪文字',
    stroke: null,
    fill: cfg.inkColor,
    fillRule: 'evenodd',
    segs: fillSegs,
    textPaths: cfg.microOutline === false ? textPaths : null,
    fontSizeMm: charH,
    fontStack,
  });
  return layers;
}

// ==================== 模式 6：防复印底纹 (Void Pantograph) ====================
function generatePantographMode(cfg, maskImgEl) {
  const W = cfg.widthMm;
  const H = cfg.heightMm;
  const sdf = makeClipSdf(W, H, cfg.clipShape, cfg.clipRadiusMm);
  const mask = buildMaskField(cfg, maskImgEl, { preserveGrayscale: false });

  const density = clamp((cfg.pantoDensity ?? 24) / 100, 0.08, 0.46);
  const fgPitch = clamp(cfg.pantoFgPitchMm || 0.88, 0.55, 2.2);
  const bgPitch = clamp(cfg.pantoBgPitchMm || 0.44, 0.28, fgPitch * 0.82);
  const balanceMul = 1 + clamp((cfg.pantoBalance ?? 6) / 100, -0.35, 0.35);

  // 同视觉黑度面积标定：考虑人眼对粗网点光学增益差异，消除平视发白与边界白沟
  const bgR = clamp(Math.sqrt((density * bgPitch * bgPitch) / Math.PI), 0.06, bgPitch * 0.44);
  const fgR = clamp(Math.sqrt((density * 1.08 * balanceMul * fgPitch * fgPitch) / Math.PI), 0.13, fgPitch * 0.46);

  const bgSegs = [];
  const fgSegs = [];
  const cx = W * 0.5, cy = H * 0.5;
  const halfDiag = Math.hypot(W, H) * 0.56;
  const ang = Math.PI * 0.25;
  const ca = Math.cos(ang), sa = Math.sin(ang);

  // 1. 先放置隐藏字低频大网点并记录其空间网格，用于消除边界白沟且绝不碰撞微点
  const fgDots = [];
  const cellSz = Math.max(0.5, fgPitch);
  const spatial = new Map();
  const keyOf = (gx, gy) => (gx + 4096) * 8192 + (gy + 4096);

  for (let u = -halfDiag; u <= halfDiag; u += fgPitch) {
    for (let v = -halfDiag; v <= halfDiag; v += fgPitch) {
      const x = cx + v * ca - u * sa;
      const y = cy + v * sa + u * ca;
      if (x < -1 || x > W + 1 || y < -1 || y > H + 1) continue;
      if (sdf(x, y) > -fgR - 0.15) continue;
      if (mask.sampleRaw(x, y) < 0.36) continue;
      appendCircleSegs(fgSegs, x, y, fgR);
      fgDots.push(x, y);
      const gx = Math.floor(x / cellSz), gy = Math.floor(y / cellSz);
      const k = keyOf(gx, gy);
      let arr = spatial.get(k);
      if (!arr) { arr = []; spatial.set(k, arr); }
      arr.push(x, y);
    }
  }

  // 2. 填充背景高频微网点：紧贴大网点外缘无白沟，仅剔除与已放置大点距离 < (fgR + bgR) * 1.08 的点
  const minGapSq = Math.pow((fgR + bgR) * 1.08, 2);
  for (let u = -halfDiag; u <= halfDiag; u += bgPitch) {
    for (let v = -halfDiag; v <= halfDiag; v += bgPitch) {
      const x = cx + v * ca - u * sa;
      const y = cy + v * sa + u * ca;
      if (x < -1 || x > W + 1 || y < -1 || y > H + 1) continue;
      if (sdf(x, y) > -bgR - 0.15) continue;
      if (mask.sampleRaw(x, y) >= 0.56) continue;
      const gx = Math.floor(x / cellSz), gy = Math.floor(y / cellSz);
      let collide = false;
      for (let oy = -1; oy <= 1 && !collide; oy++) {
        for (let ox = -1; ox <= 1 && !collide; ox++) {
          const arr = spatial.get(keyOf(gx + ox, gy + oy));
          if (!arr) continue;
          for (let i = 0; i < arr.length; i += 2) {
            const dx = x - arr[i], dy = y - arr[i + 1];
            if (dx * dx + dy * dy < minGapSq) { collide = true; break; }
          }
        }
      }
      if (collide) continue;
      appendCircleSegs(bgSegs, x, y, bgR);
    }
  }

  const layers = [
    {
      id: 'sec-pantograph-bg',
      label: '高频微点背景（复印消隐）',
      stroke: null,
      fill: cfg.inkColor,
      fillRule: 'nonzero',
      segs: bgSegs,
    },
    {
      id: 'sec-pantograph-fg',
      label: '低频大点隐藏字（复印显现）',
      stroke: null,
      fill: cfg.inkColor,
      fillRule: 'nonzero',
      segs: fgSegs,
    },
  ];

  // 3. 可选防伪波浪干扰线（进一步迷惑肉眼，隐藏字边界更难被直视察觉）
  if (cfg.pantoCamo) {
    const camoSegs = [];
    const gap = Math.max(2.2, fgPitch * 2.4);
    for (let y0 = -2; y0 <= H + 2; y0 += gap) {
      const pts = [];
      for (let x = -1; x <= W + 1; x += 0.6) {
        const y = y0 + 1.15 * Math.sin(TWO_PI * 2.5 * (x / W) + (y0 / H) * 3.1);
        pts.push([x, y]);
      }
      for (const segPts of clipPolylineToSdf(pts, sdf)) {
        camoSegs.push(...polylineToSegs(simplifyPolyline(segPts, 0.02), false));
      }
    }
    layers.push({
      id: 'sec-pantograph-camo',
      label: '肉眼混淆干扰波纹',
      stroke: cfg.dualColor ? cfg.accentColor : cfg.inkColor,
      strokeWidth: 0.09,
      lineCap: 'round',
      lineJoin: 'round',
      fill: null,
      segs: camoSegs,
    });
  }

  return layers;
}

// ==================== 统一入口：生成结构化纯矢量防伪模型 ====================
export function generateSecurityModel(cfg, maskImgEl = null) {
  const t0 = performance.now();
  const W = clamp(Number(cfg.widthMm) || 85, 15, 420);
  const H = clamp(Number(cfg.heightMm) || 54, 15, 420);
  const safeCfg = { ...cfg, widthMm: W, heightMm: H };

  let layers = [];
  if (safeCfg.mode === 'guilloche') layers = generateGuillocheMode(safeCfg);
  else if (safeCfg.mode === 'intaglio') layers = generateIntaglioMode(safeCfg, maskImgEl);
  else if (safeCfg.mode === 'latent') layers = generateLatentMode(safeCfg, maskImgEl);
  else if (safeCfg.mode === 'microtext') layers = generateMicrotextMode(safeCfg, maskImgEl);
  else if (safeCfg.mode === 'pantograph') layers = generatePantographMode(safeCfg, maskImgEl);
  else layers = generateReliefMode(safeCfg, maskImgEl);

  if (safeCfg.showFrame && safeCfg.mode !== 'guilloche') {
    layers.push({
      id: 'sec-frame',
      label: '外框裁切细线',
      stroke: safeCfg.dualColor ? safeCfg.accentColor : safeCfg.inkColor,
      strokeWidth: Math.max(0.10, (safeCfg.strokeWidthMm || 0.14) * 1.15),
      lineCap: 'round',
      lineJoin: 'round',
      fill: null,
      segs: buildClipOutlineSegs(W, H, safeCfg.clipShape, safeCfg.clipRadiusMm, 0.2),
    });
  }

  let subPathCount = 0;
  let segCount = 0;
  for (const layer of layers) {
    layer.d = layer.segs && layer.segs.length ? segsToPathD(layer.segs) : '';
    let moves = 0;
    if (layer.segs) {
      segCount += layer.segs.length;
      for (let i = 0; i < layer.segs.length; i++) if (layer.segs[i].t === 'M') moves++;
    }
    if (layer.textPaths) moves += layer.textPaths.length;
    subPathCount += moves;
  }

  return {
    mode: safeCfg.mode,
    widthMm: W,
    heightMm: H,
    bgColor: safeCfg.bgColor || '#ffffff',
    clipShape: safeCfg.clipShape,
    clipRadiusMm: safeCfg.clipRadiusMm,
    layers,
    stats: {
      layerCount: layers.length,
      pathCount: subPathCount,
      segmentCount: segCount,
      elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
    },
  };
}

// ==================== 导出 1：CorelDRAW / AI 友好真矢量 SVG ====================
function splitSegsIntoSubpaths(segs) {
  const subs = [];
  let cur = [];
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    if (s.t === 'M' && cur.length > 0) {
      subs.push(cur);
      cur = [s];
    } else {
      cur.push(s);
    }
  }
  if (cur.length > 0) subs.push(cur);
  return subs;
}

export function buildSecuritySvg(model, { compoundPerLayer = true, includeBg = false } = {}) {
  const W = f2(model.widthMm);
  const H = f2(model.heightMm);
  const lines = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<!-- Generator: TraceStudio2 Security Studio (CDR/AI True-Vector ${W}x${H}mm) -->`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}">`,
  ];

  const defs = [];
  const body = [];

  if (includeBg && model.bgColor && model.bgColor !== 'transparent') {
    const bgD = segsToPathD(buildClipOutlineSegs(model.widthMm, model.heightMm, model.clipShape, model.clipRadiusMm, 0));
    body.push(`  <g id="sec-backdrop"><path d="${bgD}" fill="${model.bgColor}" stroke="none"/></g>`);
  }

  let tpSeq = 1;
  for (const layer of model.layers) {
    body.push(`  <g id="${layer.id}">`);
    if (layer.textPaths && layer.textPaths.length > 0) {
      for (const tp of layer.textPaths) {
        const pid = `sec_tp_${tpSeq++}`;
        defs.push(`    <path id="${pid}" d="${tp.d}"/>`);
        const esc = tp.text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        body.push(
          `    <text fill="${layer.fill || '#000000'}" font-size="${f3(layer.fontSizeMm || 1)}" font-weight="700" font-family="${(layer.fontStack || 'sans-serif').replace(/"/g, "'")}"><textPath href="#${pid}">${esc}</textPath></text>`
        );
      }
    } else if (layer.segs && layer.segs.length > 0) {
      const fillAttr = layer.fill ? ` fill="${layer.fill}"${layer.fillRule === 'evenodd' ? ' fill-rule="evenodd"' : ''}` : ' fill="none"';
      const strokeAttr = layer.stroke
        ? ` stroke="${layer.stroke}" stroke-width="${f3(layer.strokeWidth || 0.14)}" stroke-linecap="${layer.lineCap || 'round'}" stroke-linejoin="${layer.lineJoin || 'round'}"`
        : ' stroke="none"';

      if (compoundPerLayer || layer.segs.length > 8000) {
        body.push(`    <path d="${layer.d}"${fillAttr}${strokeAttr}/>`);
      } else {
        for (const sub of splitSegsIntoSubpaths(layer.segs)) {
          body.push(`    <path d="${segsToPathD(sub)}"${fillAttr}${strokeAttr}/>`);
        }
      }
    }
    body.push('  </g>');
  }

  if (defs.length > 0) {
    lines.push('  <defs>', ...defs, '  </defs>');
  }
  lines.push(...body, '</svg>');
  return lines.join('\n');
}

// ==================== 导出 2：1:1 物理毫米真矢量 PDF Payload ====================
export function buildSecurityPdfPayload(model, { includeBg = false } = {}) {
  const paths = [];
  if (includeBg && model.bgColor && model.bgColor !== 'transparent') {
    paths.push({
      fill: model.bgColor,
      fillRule: 'nonzero',
      segs: buildClipOutlineSegs(model.widthMm, model.heightMm, model.clipShape, model.clipRadiusMm, 0),
    });
  }
  for (const layer of model.layers) {
    if (!layer.segs || layer.segs.length === 0) continue;
    // 分块避免单条路径过长导致老版 PDF 阅读器栈限制
    const MAX_CHUNK = 18000;
    if (layer.segs.length <= MAX_CHUNK) {
      paths.push({
        fill: layer.fill || 'none',
        fillRule: layer.fillRule || 'nonzero',
        stroke: layer.stroke || 'none',
        strokeWidth: layer.strokeWidth || 0.14,
        lineCap: layer.lineCap || 'round',
        lineJoin: layer.lineJoin || 'round',
        segs: layer.segs,
      });
    } else {
      let chunk = [];
      for (let i = 0; i < layer.segs.length; i++) {
        const s = layer.segs[i];
        if (s.t === 'M' && chunk.length >= MAX_CHUNK) {
          paths.push({
            fill: layer.fill || 'none',
            fillRule: layer.fillRule || 'nonzero',
            stroke: layer.stroke || 'none',
            strokeWidth: layer.strokeWidth || 0.14,
            lineCap: layer.lineCap || 'round',
            lineJoin: layer.lineJoin || 'round',
            segs: chunk,
          });
          chunk = [s];
        } else {
          chunk.push(s);
        }
      }
      if (chunk.length > 0) {
        paths.push({
          fill: layer.fill || 'none',
          fillRule: layer.fillRule || 'nonzero',
          stroke: layer.stroke || 'none',
          strokeWidth: layer.strokeWidth || 0.14,
          lineCap: layer.lineCap || 'round',
          lineJoin: layer.lineJoin || 'round',
          segs: chunk,
        });
      }
    }
  }
  return {
    widthPt: Number((model.widthMm * MM_TO_PT).toFixed(3)),
    heightPt: Number((model.heightMm * MM_TO_PT).toFixed(3)),
    viewBoxW: model.widthMm,
    viewBoxH: model.heightMm,
    paths,
    svgFallback: buildSecuritySvg(model, { compoundPerLayer: true, includeBg }),
  };
}

// ==================== 导出 3：高清 300/600/1200 DPI PNG 位图 ====================
export async function renderSecurityPngBase64(model, dpi = 600, includeBg = true) {
  const pxPerMm = clamp(dpi, 150, 1200) / 25.4;
  let w = Math.max(64, Math.round(model.widthMm * pxPerMm));
  let h = Math.max(64, Math.round(model.heightMm * pxPerMm));
  const maxSide = 6000;
  if (Math.max(w, h) > maxSide) {
    const sc = maxSide / Math.max(w, h);
    w = Math.round(w * sc);
    h = Math.round(h * sc);
  }
  const svgStr = buildSecuritySvg(model, { compoundPerLayer: true, includeBg });
  const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (includeBg && model.bgColor && model.bgColor !== 'transparent') {
      ctx.fillStyle = model.bgColor;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);
    return { base64: canvas.toDataURL('image/png').split(',')[1], width: w, height: h };
  } finally {
    URL.revokeObjectURL(url);
  }
}
