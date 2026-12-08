// SVG 路径解析、几何统计、贝塞尔节点提取、自动去白底与高兼容导出（含 CDR X4 规范化）
import { normalizeHex } from './presets.js';

const CMD_PARAM_COUNT = {
  M: 2, m: 2,
  L: 2, l: 2,
  H: 1, h: 1,
  V: 1, v: 1,
  C: 6, c: 6,
  S: 4, s: 4,
  Q: 4, q: 4,
  T: 2, t: 2,
  A: 7, a: 7,
  Z: 0, z: 0,
};

// 解析紧凑 SVG d 属性（支持 12-5、.5.25、科学计数法、隐式重复指令）
export function parsePathToAbsolute(d, tx = 0, ty = 0) {
  const segs = [];
  if (!d) return segs;

  const len = d.length;
  let i = 0;
  let cmd = '';
  let cx = 0, cy = 0;
  let sx = 0, sy = 0;
  let lastCmd = '';
  let lastCpX = 0, lastCpY = 0;

  const skipSep = () => {
    while (i < len) {
      const ch = d.charCodeAt(i);
      if (ch === 32 || ch === 9 || ch === 10 || ch === 13 || ch === 44) i++;
      else break;
    }
  };

  const readNumber = () => {
    skipSep();
    if (i >= len) return null;
    const start = i;
    if (d[i] === '+' || d[i] === '-') i++;
    let hasDigit = false;
    while (i < len && d.charCodeAt(i) >= 48 && d.charCodeAt(i) <= 57) {
      hasDigit = true;
      i++;
    }
    if (i < len && d[i] === '.') {
      i++;
      while (i < len && d.charCodeAt(i) >= 48 && d.charCodeAt(i) <= 57) {
        hasDigit = true;
        i++;
      }
    }
    if (!hasDigit) {
      i = start;
      return null;
    }
    if (i < len && (d[i] === 'e' || d[i] === 'E')) {
      const eStart = i;
      i++;
      if (i < len && (d[i] === '+' || d[i] === '-')) i++;
      let expDigit = false;
      while (i < len && d.charCodeAt(i) >= 48 && d.charCodeAt(i) <= 57) {
        expDigit = true;
        i++;
      }
      if (!expDigit) i = eStart;
    }
    return parseFloat(d.slice(start, i));
  };

  const readFlag = () => {
    skipSep();
    if (i < len && (d[i] === '0' || d[i] === '1')) {
      return d[i++] === '1' ? 1 : 0;
    }
    return readNumber();
  };

  while (i < len) {
    skipSep();
    if (i >= len) break;
    const ch = d[i];
    if (Object.prototype.hasOwnProperty.call(CMD_PARAM_COUNT, ch)) {
      cmd = ch;
      i++;
    } else if (!cmd) {
      break;
    }

    if (cmd === 'Z' || cmd === 'z') {
      segs.push({ t: 'Z' });
      cx = sx;
      cy = sy;
      lastCmd = 'Z';
      cmd = '';
      continue;
    }

    const pCount = CMD_PARAM_COUNT[cmd];
    const isRel = cmd === cmd.toLowerCase();
    const upper = cmd.toUpperCase();

    const vals = [];
    for (let k = 0; k < pCount; k++) {
      const v = (upper === 'A' && (k === 3 || k === 4)) ? readFlag() : readNumber();
      if (v === null || Number.isNaN(v)) {
        return segs;
      }
      vals.push(v);
    }

    if (upper === 'M') {
      cx = isRel ? cx + vals[0] : vals[0];
      cy = isRel ? cy + vals[1] : vals[1];
      sx = cx;
      sy = cy;
      segs.push({ t: 'M', x: cx + tx, y: cy + ty });
      // M 后续隐式坐标转为 L
      cmd = isRel ? 'l' : 'L';
      lastCmd = 'M';
    } else if (upper === 'L') {
      cx = isRel ? cx + vals[0] : vals[0];
      cy = isRel ? cy + vals[1] : vals[1];
      segs.push({ t: 'L', x: cx + tx, y: cy + ty });
      lastCmd = 'L';
    } else if (upper === 'H') {
      cx = isRel ? cx + vals[0] : vals[0];
      segs.push({ t: 'L', x: cx + tx, y: cy + ty });
      lastCmd = 'L';
    } else if (upper === 'V') {
      cy = isRel ? cy + vals[0] : vals[0];
      segs.push({ t: 'L', x: cx + tx, y: cy + ty });
      lastCmd = 'L';
    } else if (upper === 'C') {
      const x1 = isRel ? cx + vals[0] : vals[0];
      const y1 = isRel ? cy + vals[1] : vals[1];
      const x2 = isRel ? cx + vals[2] : vals[2];
      const y2 = isRel ? cy + vals[3] : vals[3];
      const x = isRel ? cx + vals[4] : vals[4];
      const y = isRel ? cy + vals[5] : vals[5];
      segs.push({ t: 'C', x1: x1 + tx, y1: y1 + ty, x2: x2 + tx, y2: y2 + ty, x: x + tx, y: y + ty });
      lastCpX = x2;
      lastCpY = y2;
      cx = x;
      cy = y;
      lastCmd = 'C';
    } else if (upper === 'S') {
      const x1 = (lastCmd === 'C' || lastCmd === 'S') ? 2 * cx - lastCpX : cx;
      const y1 = (lastCmd === 'C' || lastCmd === 'S') ? 2 * cy - lastCpY : cy;
      const x2 = isRel ? cx + vals[0] : vals[0];
      const y2 = isRel ? cy + vals[1] : vals[1];
      const x = isRel ? cx + vals[2] : vals[2];
      const y = isRel ? cy + vals[3] : vals[3];
      segs.push({ t: 'C', x1: x1 + tx, y1: y1 + ty, x2: x2 + tx, y2: y2 + ty, x: x + tx, y: y + ty });
      lastCpX = x2;
      lastCpY = y2;
      cx = x;
      cy = y;
      lastCmd = 'S';
    } else if (upper === 'Q') {
      const qx = isRel ? cx + vals[0] : vals[0];
      const qy = isRel ? cy + vals[1] : vals[1];
      const x = isRel ? cx + vals[2] : vals[2];
      const y = isRel ? cy + vals[3] : vals[3];
      // 升阶为三次贝塞尔，保证 CDR 兼容性与节点检查统一
      const x1 = cx + (2 / 3) * (qx - cx);
      const y1 = cy + (2 / 3) * (qy - cy);
      const x2 = x + (2 / 3) * (qx - x);
      const y2 = y + (2 / 3) * (qy - y);
      segs.push({ t: 'C', x1: x1 + tx, y1: y1 + ty, x2: x2 + tx, y2: y2 + ty, x: x + tx, y: y + ty });
      lastCpX = qx;
      lastCpY = qy;
      cx = x;
      cy = y;
      lastCmd = 'Q';
    } else if (upper === 'T') {
      const qx = (lastCmd === 'Q' || lastCmd === 'T') ? 2 * cx - lastCpX : cx;
      const qy = (lastCmd === 'Q' || lastCmd === 'T') ? 2 * cy - lastCpY : cy;
      const x = isRel ? cx + vals[0] : vals[0];
      const y = isRel ? cy + vals[1] : vals[1];
      const x1 = cx + (2 / 3) * (qx - cx);
      const y1 = cy + (2 / 3) * (qy - cy);
      const x2 = x + (2 / 3) * (qx - x);
      const y2 = y + (2 / 3) * (qy - y);
      segs.push({ t: 'C', x1: x1 + tx, y1: y1 + ty, x2: x2 + tx, y2: y2 + ty, x: x + tx, y: y + ty });
      lastCpX = qx;
      lastCpY = qy;
      cx = x;
      cy = y;
      lastCmd = 'T';
    } else if (upper === 'A') {
      const x = isRel ? cx + vals[5] : vals[5];
      const y = isRel ? cy + vals[6] : vals[6];
      segs.push({ t: 'L', x: x + tx, y: y + ty });
      cx = x;
      cy = y;
      lastCmd = 'A';
    }
  }
  return segs;
}

function parseTranslate(attr) {
  if (!attr) return [0, 0];
  const m = attr.match(/translate\(\s*([+-]?[\d.eE+-]+)(?:[\s,]+([+-]?[\d.eE+-]+))?\s*\)/);
  if (!m) return [0, 0];
  return [parseFloat(m[1]) || 0, parseFloat(m[2]) || 0];
}

// 计算单条路径的净面积（正确处理镂空复合路径的反向/同向子环）、包围盒与节点数
function analyzeSegments(segs) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const ringAreas = [];
  let ringArea = 0;
  let nodeCount = 0;
  let cubicCount = 0;
  let curX = 0, curY = 0;
  let startX = 0, startY = 0;
  let inRing = false;

  const touch = (x, y) => {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };

  const closeRing = () => {
    if (inRing) {
      ringArea += curX * startY - startX * curY;
      ringAreas.push(ringArea * 0.5);
      ringArea = 0;
      inRing = false;
    }
  };

  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    if (s.t === 'M') {
      closeRing();
      curX = startX = s.x;
      curY = startY = s.y;
      touch(s.x, s.y);
      nodeCount++;
      inRing = true;
    } else if (s.t === 'L') {
      ringArea += curX * s.y - s.x * curY;
      curX = s.x;
      curY = s.y;
      touch(s.x, s.y);
      nodeCount++;
    } else if (s.t === 'C') {
      cubicCount++;
      touch(s.x1, s.y1);
      touch(s.x2, s.y2);
      touch(s.x, s.y);
      // 4 段采样近似面积
      let px = curX, py = curY;
      for (let step = 1; step <= 4; step++) {
        const t = step / 4;
        const mt = 1 - t;
        const bx = mt*mt*mt*curX + 3*mt*mt*t*s.x1 + 3*mt*t*t*s.x2 + t*t*t*s.x;
        const by = mt*mt*mt*curY + 3*mt*mt*t*s.y1 + 3*mt*t*t*s.y2 + t*t*t*s.y;
        ringArea += px * by - bx * py;
        px = bx;
        py = by;
      }
      curX = s.x;
      curY = s.y;
      nodeCount++;
    } else if (s.t === 'Z') {
      // 如果末尾点与起点重合，避免重复计节点
      if (Math.hypot(curX - startX, curY - startY) < 0.05 && nodeCount > 1) {
        nodeCount--;
      }
      closeRing();
      curX = startX;
      curY = startY;
    }
  }
  closeRing();

  if (!Number.isFinite(minX)) {
    minX = minY = maxX = maxY = 0;
  }

  // 复合路径净面积：正负绕向直接代数和；同绕向时优先避免多岛路径被误扣成极小面积
  let netArea = 0;
  if (ringAreas.length === 1) {
    netArea = Math.abs(ringAreas[0]);
  } else if (ringAreas.length > 1) {
    const hasPos = ringAreas.some((a) => a > 0.01);
    const hasNeg = ringAreas.some((a) => a < -0.01);
    if (hasPos && hasNeg) {
      netArea = Math.abs(ringAreas.reduce((s, a) => s + a, 0));
    } else {
      const absSorted = ringAreas.map((a) => Math.abs(a)).sort((a, b) => b - a);
      const restSum = absSorted.slice(1).reduce((s, a) => s + a, 0);
      // 若其余子环总面积小于最大环，按内孔估算；否则视为并列多岛直接求和
      netArea = restSum < absSorted[0] ? Math.max(absSorted[0] * 0.15, absSorted[0] - restSum) : (absSorted[0] + restSum);
    }
  }

  return {
    area: Math.max(0.1, netArea),
    bbox: { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY },
    nodeCount,
    cubicCount,
  };
}

export function formatNum(n, precision = 2) {
  const factor = Math.pow(10, precision);
  const rounded = Math.round(n * factor) / factor;
  if (Object.is(rounded, -0) || rounded === 0) return '0';
  return precision === 0 ? String(Math.round(rounded)) : String(Number(rounded.toFixed(precision)));
}

// 规范展开为绝对 M / L / C / Z（对 CorelDRAW X4 / 旧版 AI 极其友好）
export function serializeAbsolutePath(segs, precision = 2, scaleX = 1, scaleY = 1) {
  const parts = [];
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    if (s.t === 'M') {
      parts.push(`M ${formatNum(s.x * scaleX, precision)} ${formatNum(s.y * scaleY, precision)}`);
    } else if (s.t === 'L') {
      parts.push(`L ${formatNum(s.x * scaleX, precision)} ${formatNum(s.y * scaleY, precision)}`);
    } else if (s.t === 'C') {
      parts.push(
        `C ${formatNum(s.x1 * scaleX, precision)} ${formatNum(s.y1 * scaleY, precision)} ` +
        `${formatNum(s.x2 * scaleX, precision)} ${formatNum(s.y2 * scaleY, precision)} ` +
        `${formatNum(s.x * scaleX, precision)} ${formatNum(s.y * scaleY, precision)}`
      );
    } else if (s.t === 'Z') {
      parts.push('Z');
    }
  }
  return parts.join(' ');
}

export function hexToRgb(hex) {
  const h = normalizeHex(hex) || '#000000';
  return {
    r: parseInt(h.slice(1, 3), 16),
    g: parseInt(h.slice(3, 5), 16),
    b: parseInt(h.slice(5, 7), 16),
  };
}

export function isLightNeutral(hex) {
  const { r, g, b } = hexToRgb(hex);
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  const sat = Math.max(r, g, b) - Math.min(r, g, b);
  return lum >= 208 && sat <= 46;
}

export function isDarkNeutral(hex) {
  const { r, g, b } = hexToRgb(hex);
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  const sat = Math.max(r, g, b) - Math.min(r, g, b);
  return lum <= 58 && sat <= 32;
}

export function getColorLabel(hex) {
  const { r, g, b } = hexToRgb(hex);
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const sat = max - min;
  if (lum >= 242 && sat < 18) return '纯白';
  if (lum >= 210 && sat < 40) return r > b + 6 ? '米白' : '浅灰白';
  if (lum <= 48 && sat < 28) return '深炭黑';
  if (sat < 26) return lum > 135 ? '浅灰' : '中灰';
  let hue = 0;
  if (max === r) hue = ((g - b) / sat) % 6;
  else if (max === g) hue = (b - r) / sat + 2;
  else hue = (r - g) / sat + 4;
  hue = Math.round(hue * 60);
  if (hue < 0) hue += 360;
  if (hue < 18 || hue >= 340) return lum < 110 ? '暗红' : '朱红';
  if (hue < 42) return '暖橙';
  if (hue < 68) return '琥珀黄';
  if (hue < 130) return '草绿';
  if (hue < 178) return '翡翠绿';
  if (hue < 210) return '青蓝';
  if (hue < 252) return '钴蓝';
  if (hue < 292) return '靛紫';
  return '品红';
}

// 解析 VTracer 输出的 SVG 字符串，返回结构化文档模型（支持浅底 / 深黑底 / 品牌色 carrier 识别）
export function parseTracedSvg(svgText, fallbackW = 512, fallbackH = 512, { carrierHint = null } = {}) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgText, 'image/svg+xml');
  const svgEl = doc.querySelector('svg');
  if (!svgEl) {
    throw new Error('无法解析 VTracer 输出的 SVG');
  }

  let width = parseFloat(svgEl.getAttribute('width')) || 0;
  let height = parseFloat(svgEl.getAttribute('height')) || 0;
  const vb = svgEl.getAttribute('viewBox');
  if (vb) {
    const nums = vb.trim().split(/[\s,]+/).map(Number);
    if (nums.length === 4 && nums[2] > 0 && nums[3] > 0) {
      if (!width) width = nums[2];
      if (!height) height = nums[3];
    }
  }
  if (!width) width = fallbackW;
  if (!height) height = fallbackH;

  const paths = [];
  let nextId = 1;

  const walk = (node, inheritedFill, offX, offY) => {
    for (let child = node.firstElementChild; child; child = child.nextElementSibling) {
      const tag = child.tagName.toLowerCase();
      const [dx, dy] = parseTranslate(child.getAttribute('transform'));
      const curX = offX + dx;
      const curY = offY + dy;
      const fillAttr = child.getAttribute('fill');
      const fillTrim = fillAttr ? fillAttr.trim().toLowerCase() : '';
      const isNoFill = fillTrim === 'none' || fillTrim === 'transparent';
      const fill = isNoFill ? 'none' : (fillAttr ? (normalizeHex(fillAttr) || inheritedFill) : inheritedFill);

      if (tag === 'g') {
        walk(child, fill, curX, curY);
      } else if (tag === 'path') {
        if (fill === 'none') continue;
        const rawD = child.getAttribute('d') || '';
        if (!rawD.trim()) continue;
        const opacity = child.getAttribute('opacity') ?? child.getAttribute('fill-opacity');
        if (opacity !== null && parseFloat(opacity) === 0) continue;
        const color = fill || '#000000';
        const segs = parsePathToAbsolute(rawD, curX, curY);
        if (segs.length === 0) continue;
        const metrics = analyzeSegments(segs);
        const needBaked = Math.abs(curX) > 1e-4 || Math.abs(curY) > 1e-4;
        paths.push({
          id: nextId++,
          origColor: color,
          rawD: needBaked ? serializeAbsolutePath(segs, 2) : rawD.trim(),
          segs,
          area: metrics.area,
          bbox: metrics.bbox,
          nodeCount: metrics.nodeCount,
          cubicCount: metrics.cubicCount,
          fillRule: child.getAttribute('fill-rule') || '',
        });
      }
    }
  };

  walk(svgEl, '#000000', 0, 0);

  // 按原始颜色聚合色板统计
  const colorMap = new Map();
  let totalArea = 0;
  const edgePad = Math.max(2, Math.min(width, height) * 0.015);

  for (const p of paths) {
    totalArea += p.area;
    let entry = colorMap.get(p.origColor);
    if (!entry) {
      entry = {
        origColor: p.origColor,
        name: getColorLabel(p.origColor),
        count: 0,
        area: 0,
        nodeCount: 0,
        edgeTouchCount: 0,
        coversFrame: false,
      };
      colorMap.set(p.origColor, entry);
    }
    entry.count++;
    entry.area += p.area;
    entry.nodeCount += p.nodeCount;

    const b = p.bbox;
    let sides = 0;
    if (b.minX <= edgePad) sides++;
    if (b.minY <= edgePad) sides++;
    if (b.maxX >= width - edgePad) sides++;
    if (b.maxY >= height - edgePad) sides++;
    if (sides >= 2) entry.edgeTouchCount++;
    if (sides >= 3 && b.w >= width * 0.72 && b.h >= height * 0.72) {
      entry.coversFrame = true;
    }
  }

  const colors = Array.from(colorMap.values())
    .sort((a, b) => b.area - a.area)
    .map((c) => ({
      ...c,
      share: totalArea > 0 ? (c.area / totalArea) * 100 : 0,
      isLikelyBg: false,
    }));

  // 识别贴边单色外围背景路径（优先匹配品牌色 carrier，其次浅白底，最后满框深黑底；绝不改动前景路径）
  const outerBgPathIds = [];
  if (colors.length > 1) {
    let bgCol = null;
    if (carrierHint) {
      const ch = normalizeHex(carrierHint);
      if (ch) {
        const cr = hexToRgb(ch);
        bgCol = colors
          .filter((c) => c.coversFrame || c.edgeTouchCount > 0)
          .map((c) => {
            const rgb = hexToRgb(c.origColor);
            const dist = Math.hypot(rgb.r - cr.r, rgb.g - cr.g, rgb.b - cr.b);
            return { c, dist };
          })
          .filter((x) => x.dist <= 36)
          .sort((a, b) => a.dist - b.dist)[0]?.c || null;
      }
    }
    if (!bgCol) {
      const lightCands = colors.filter(
        (c) => isLightNeutral(c.origColor) && (c.coversFrame || (c.edgeTouchCount > 0 && c.share >= 6))
      );
      if (lightCands.length > 0) {
        lightCands.sort((a, b) => (b.coversFrame ? 1 : 0) - (a.coversFrame ? 1 : 0) || b.area - a.area);
        bgCol = lightCands[0];
      }
    }
    if (!bgCol) {
      const darkCands = colors.filter(
        (c) => isDarkNeutral(c.origColor) && (c.coversFrame || (c.edgeTouchCount > 0 && c.share >= 18))
      );
      if (darkCands.length > 0) {
        darkCands.sort((a, b) => (b.coversFrame ? 1 : 0) - (a.coversFrame ? 1 : 0) || b.area - a.area);
        bgCol = darkCands[0];
      }
    }
    if (bgCol) {
      bgCol.isLikelyBg = true;
      for (const p of paths) {
        if (p.origColor !== bgCol.origColor) continue;
        const b = p.bbox;
        let sides = 0;
        if (b.minX <= edgePad) sides++;
        if (b.minY <= edgePad) sides++;
        if (b.maxX >= width - edgePad) sides++;
        if (b.maxY >= height - edgePad) sides++;
        if (sides >= 2) outerBgPathIds.push(p.id);
      }
    }
  }

  return {
    width,
    height,
    rawSvgBytes: new Blob([svgText]).size,
    paths,
    colors,
    outerBgPathIds,
  };
}

// 提取可视化的角点、平滑锚点与三次贝塞尔控制手柄（用于「节点检查」视图）
export function extractNodeOverlay(paths, hiddenColors, deletedIds, soloColor, maxNodes = 2800) {
  const corners = [];
  const smooths = [];
  const handles = [];
  let truncated = false;

  for (const p of paths) {
    if (deletedIds.has(p.id)) continue;
    if (soloColor && p.origColor !== soloColor) continue;
    if (!soloColor && hiddenColors.has(p.origColor)) continue;

    // 拆分子路径
    const subpaths = [];
    let cur = null;
    for (const s of p.segs) {
      if (s.t === 'M') {
        cur = { start: { x: s.x, y: s.y }, items: [], closed: false };
        subpaths.push(cur);
      } else if (s.t === 'Z') {
        if (cur) cur.closed = true;
      } else if (cur) {
        cur.items.push(s);
      }
    }

    for (const sp of subpaths) {
      if (sp.items.length === 0) continue;
      let px = sp.start.x, py = sp.start.y;
      const edges = [];

      for (const s of sp.items) {
        if (s.t === 'L') {
          if (Math.hypot(s.x - px, s.y - py) > 1e-3) {
            edges.push({
              kind: 'L',
              x0: px, y0: py,
              x1: s.x, y1: s.y,
              outDx: s.x - px, outDy: s.y - py,
              inDx: s.x - px, inDy: s.y - py,
            });
          }
          px = s.x; py = s.y;
        } else if (s.t === 'C') {
          edges.push({
            kind: 'C',
            x0: px, y0: py,
            c1x: s.x1, c1y: s.y1,
            c2x: s.x2, c2y: s.y2,
            x1: s.x, y1: s.y,
            outDx: Math.hypot(s.x1 - px, s.y1 - py) > 1e-3 ? s.x1 - px : s.x - px,
            outDy: Math.hypot(s.x1 - px, s.y1 - py) > 1e-3 ? s.y1 - py : s.y - py,
            inDx: Math.hypot(s.x - s.x2, s.y - s.y2) > 1e-3 ? s.x - s.x2 : s.x - px,
            inDy: Math.hypot(s.x - s.x2, s.y - s.y2) > 1e-3 ? s.y - s.y2 : s.y - py,
          });
          handles.push({ ax: px, ay: py, hx: s.x1, hy: s.y1 });
          handles.push({ ax: s.x, ay: s.y, hx: s.x2, hy: s.y2 });
          px = s.x; py = s.y;
        }
      }

      const n = edges.length;
      if (n === 0) continue;

      for (let k = 0; k < n; k++) {
        if (corners.length + smooths.length >= maxNodes) {
          truncated = true;
          return { corners, smooths, handles, truncated };
        }
        const eNext = edges[k];
        const ePrev = k > 0 ? edges[k - 1] : (sp.closed ? edges[n - 1] : null);
        let isSmooth = false;
        if (ePrev && (ePrev.kind === 'C' || eNext.kind === 'C')) {
          const l1 = Math.hypot(ePrev.inDx, ePrev.inDy);
          const l2 = Math.hypot(eNext.outDx, eNext.outDy);
          if (l1 > 1e-3 && l2 > 1e-3) {
            const dot = (ePrev.inDx * eNext.outDx + ePrev.inDy * eNext.outDy) / (l1 * l2);
            if (dot > 0.94) isSmooth = true; // 夹角 < ~20° 判为平滑锚点
          }
        }
        if (isSmooth) smooths.push({ x: eNext.x0, y: eNext.y0 });
        else corners.push({ x: eNext.x0, y: eNext.y0 });
      }
      if (!sp.closed) {
        const last = edges[n - 1];
        corners.push({ x: last.x1, y: last.y1 });
      }
    }
  }

  return { corners, smooths, handles, truncated };
}

// 将活动路径按最终填充色归入唯一色组（保证每色严格 1 个组合，导入 CDR 无需逐个点选）
function groupPathsByColor(activePaths, resolveFill, hierarchical = 'cutout') {
  const map = new Map();
  activePaths.forEach((p, idx) => {
    const fill = resolveFill(p);
    let bucket = map.get(fill);
    if (!bucket) {
      bucket = { fill, list: [], firstIdx: idx, totalArea: 0, maxArea: 0 };
      map.set(fill, bucket);
    }
    bucket.list.push(p);
    const a = Number.isFinite(p.area) ? p.area : 0;
    bucket.totalArea += a;
    if (a > bucket.maxArea) bucket.maxArea = a;
  });
  const buckets = Array.from(map.values());
  if (hierarchical === 'stacked') {
    // 叠层模式：最大单块面积靠前作底，小细节靠后置顶，兼顾遮挡次序与同色单组
    buckets.sort((a, b) => (b.maxArea - a.maxArea) || (a.firstIdx - b.firstIdx));
  } else {
    // 无缝/黑白模式区域互不重叠：按总面积降序，CDR 对象管理器层次清晰
    buckets.sort((a, b) => (b.totalArea - a.totalArea) || (a.firstIdx - b.firstIdx));
  }
  return buckets;
}

// 生成最终导出 SVG（支持「按色分组 SVG (id="color-RRGGBB")」「平铺 CDR 版」「紧凑标准 SVG」）
export function buildExportSvg(docModel, state, exportOpts) {
  const {
    hiddenColors,
    colorOverrides,
    deletedIds,
    config = {},
  } = state;

  const {
    format = 'grouped-svg',   // 'grouped-svg' | 'cdr-svg' | 'svg'
    widthVal = 84,
    heightVal = 84,
    unit = 'mm',              // 'mm' | 'cm' | 'px'
    includeViewBox = true,
    groupByColor = true,
    compoundByColor = false,
    precision = 2,
    hierarchical = config.hierarchical || 'cutout',
    includeWhiteBg = false,
  } = exportOpts;

  const isGrouped = format === 'grouped-svg';
  const isCdr = format === 'cdr-svg';
  const activePaths = docModel.paths.filter(
    (p) => !deletedIds.has(p.id) && !hiddenColors.has(p.origColor)
  );
  const isBwLike = config.clustering === 'bw' || Boolean(config.gradientOutline);
  const needWhiteBackdrop = Boolean(includeWhiteBg || (isBwLike && config.autoRemoveBg === false));

  const wAttr = unit === 'px'
    ? `${formatNum(widthVal, 0)}`
    : `${formatNum(widthVal, 2)}${unit}`;
  const hAttr = unit === 'px'
    ? `${formatNum(heightVal, 0)}`
    : `${formatNum(heightVal, 2)}${unit}`;

  const vbW = docModel.width;
  const vbH = docModel.height;
  const vbAttr = includeViewBox ? ` viewBox="0 0 ${formatNum(vbW, 2)} ${formatNum(vbH, 2)}"` : '';
  const modeNote = isGrouped ? ' · Color Grouped' : isCdr ? ' · CDR Flat' : '';

  const lines = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<!-- Generator: TraceStudio 1.1 (powered by VTracer 1.0${modeNote}) -->`,
    `<svg version="1.1" xmlns="http://www.w3.org/2000/svg" width="${wAttr}" height="${hAttr}"${vbAttr}>`,
  ];

  const backdropD = `M 0 0 L ${formatNum(vbW, precision)} 0 L ${formatNum(vbW, precision)} ${formatNum(vbH, precision)} L 0 ${formatNum(vbH, precision)} Z`;
  const resolveFill = (p) => (colorOverrides.get(p.origColor) || p.origColor).toLowerCase();
  const groupIdFor = (hex) => `color-${hex.replace('#', '').toUpperCase()}`;

  if (isGrouped) {
    // 严格保证：同一种颜色只生成 1 个命名组合 <g id="color-RRGGBB">，导入 CDR 解散最外层一次即保持同色组合状态
    const buckets = groupPathsByColor(activePaths, resolveFill, hierarchical);
    if (needWhiteBackdrop) {
      const bgPseudo = { fillRule: '', _rawBackdropD: backdropD };
      const existingWhite = buckets.find((b) => b.fill === '#ffffff');
      if (existingWhite) existingWhite.list.unshift(bgPseudo);
      else buckets.unshift({ fill: '#ffffff', list: [bgPseudo] });
    }
    // 叠层模式路径可能重叠，禁止复合合并以免镂空；仅无缝/黑白模式安全启用复合路径
    const useCompound = Boolean(compoundByColor) && (hierarchical === 'cutout' || isBwLike);
    for (const { fill, list } of buckets) {
      const gid = groupIdFor(fill);
      if (useCompound && list.length > 1) {
        const subRuleMap = new Map();
        for (const p of list) {
          const rKey = (p.fillRule || 'nonzero').toLowerCase();
          if (!subRuleMap.has(rKey)) subRuleMap.set(rKey, []);
          subRuleMap.get(rKey).push(p._rawBackdropD || serializeAbsolutePath(p.segs, precision));
        }
        if (subRuleMap.size === 1) {
          const [[rKey, dParts]] = Array.from(subRuleMap.entries());
          const fr = rKey === 'evenodd' ? ' fill-rule="evenodd"' : '';
          lines.push(`  <g id="${gid}">`);
          lines.push(`    <path id="${gid}-path" fill="${fill}"${fr} stroke="none" d="${dParts.join(' ')}"/>`);
          lines.push(`  </g>`);
          continue;
        }
      }
      lines.push(`  <g id="${gid}">`);
      for (const p of list) {
        const fr = p.fillRule ? ` fill-rule="${p.fillRule}"` : '';
        const d = p._rawBackdropD || serializeAbsolutePath(p.segs, precision);
        lines.push(`    <path fill="${fill}"${fr} stroke="none" d="${d}"/>`);
      }
      lines.push(`  </g>`);
    }
  } else if (isCdr) {
    if (needWhiteBackdrop) {
      lines.push(`  <path fill="#ffffff" stroke="none" d="${backdropD}"/>`);
    }
    for (const p of activePaths) {
      const fill = resolveFill(p);
      const fr = p.fillRule ? ` fill-rule="${p.fillRule}"` : '';
      const d = serializeAbsolutePath(p.segs, precision);
      lines.push(`  <path fill="${fill}"${fr} stroke="none" d="${d}"/>`);
    }
  } else if (groupByColor) {
    const buckets = groupPathsByColor(activePaths, resolveFill, hierarchical);
    if (needWhiteBackdrop) {
      const bgPseudo = { fillRule: '', rawD: backdropD };
      const existingWhite = buckets.find((b) => b.fill === '#ffffff');
      if (existingWhite) existingWhite.list.unshift(bgPseudo);
      else buckets.unshift({ fill: '#ffffff', list: [bgPseudo] });
    }
    for (const { fill, list } of buckets) {
      lines.push(`  <g id="${groupIdFor(fill)}" fill="${fill}">`);
      for (const p of list) {
        const fr = p.fillRule ? ` fill-rule="${p.fillRule}"` : '';
        lines.push(`    <path${fr} d="${p.rawD}"/>`);
      }
      lines.push(`  </g>`);
    }
  } else {
    if (needWhiteBackdrop) {
      lines.push(`  <path fill="#ffffff" d="${backdropD}"/>`);
    }
    for (const p of activePaths) {
      const fill = resolveFill(p);
      const fr = p.fillRule ? ` fill-rule="${p.fillRule}"` : '';
      lines.push(`  <path fill="${fill}"${fr} d="${p.rawD}"/>`);
    }
  }

  lines.push('</svg>');
  return lines.join('\n');
}

// 构造原生 CGPDFContext 真矢量 PDF 数据包（1:1 物理尺寸 pt；同色聚合，无缝/黑白模式合并为同色复合路径）
export function buildVectorPdfPayload(docModel, state, exportOpts) {
  const { hiddenColors, colorOverrides, deletedIds, config = {} } = state;
  const {
    widthVal = 84,
    heightVal = 84,
    unit = 'mm',
    dpi = 300,
    hierarchical = config.hierarchical || 'cutout',
    includeWhiteBg = false,
  } = exportOpts;
  const toPt = (v) => {
    if (unit === 'mm') return (v / 25.4) * 72;
    if (unit === 'cm') return (v / 2.54) * 72;
    return (v / Math.max(1, dpi || 72)) * 72;
  };
  const active = docModel.paths.filter((p) => !deletedIds.has(p.id) && !hiddenColors.has(p.origColor));
  const resolveFill = (p) => (colorOverrides.get(p.origColor) || p.origColor).toLowerCase();
  const buckets = groupPathsByColor(active, resolveFill, hierarchical);
  const isBwLike = config.clustering === 'bw' || Boolean(config.gradientOutline);
  const canCompound = hierarchical === 'cutout' || isBwLike;

  const paths = [];
  if (includeWhiteBg || (isBwLike && config.autoRemoveBg === false)) {
    paths.push({
      fill: '#ffffff',
      fillRule: 'nonzero',
      segs: [
        { t: 'M', x: 0, y: 0 },
        { t: 'L', x: docModel.width, y: 0 },
        { t: 'L', x: docModel.width, y: docModel.height },
        { t: 'L', x: 0, y: docModel.height },
        { t: 'Z' },
      ],
    });
  }
  for (const { fill, list } of buckets) {
    if (canCompound && list.length > 1) {
      const byRule = new Map();
      for (const p of list) {
        const r = (p.fillRule || 'nonzero').toLowerCase();
        let arr = byRule.get(r);
        if (!arr) { arr = []; byRule.set(r, arr); }
        // 避免超大图 (>65k 节点) 使用 push(...p.segs) 触发调用栈溢出
        for (let i = 0; i < p.segs.length; i++) arr.push(p.segs[i]);
      }
      for (const [fillRule, segs] of byRule.entries()) {
        paths.push({ fill, fillRule, segs });
      }
    } else {
      for (const p of list) {
        paths.push({
          fill,
          fillRule: p.fillRule || 'nonzero',
          segs: p.segs,
        });
      }
    }
  }
  return {
    widthPt: Math.max(1, Number(toPt(widthVal).toFixed(3))),
    heightPt: Math.max(1, Number(toPt(heightVal).toFixed(3))),
    viewBoxW: docModel.width,
    viewBoxH: docModel.height,
    paths,
  };
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
