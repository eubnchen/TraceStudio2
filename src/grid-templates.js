// 网格拼图预设模板库（3 格 ~ 10 格，所有矩形归一化到 [0, 1]×[0, 1]，无缝满铺且零重叠）

function rows(rowSpecs) {
  // rowSpecs: [[hWeight, [wWeight1, wWeight2, ...]], ...]
  const totalH = rowSpecs.reduce((s, r) => s + r[0], 0);
  const out = [];
  let y = 0;
  for (let ri = 0; ri < rowSpecs.length; ri++) {
    const [hw, cols] = rowSpecs[ri];
    const h = ri === rowSpecs.length - 1 ? 1 - y : hw / totalH;
    const totalW = cols.reduce((s, w) => s + w, 0);
    let x = 0;
    for (let ci = 0; ci < cols.length; ci++) {
      const w = ci === cols.length - 1 ? 1 - x : cols[ci] / totalW;
      out.push({ x, y, w, h });
      x += w;
    }
    y += h;
  }
  return out;
}

function cols(colSpecs) {
  // colSpecs: [[wWeight, [hWeight1, hWeight2, ...]], ...]
  const totalW = colSpecs.reduce((s, c) => s + c[0], 0);
  const out = [];
  let x = 0;
  for (let ci = 0; ci < colSpecs.length; ci++) {
    const [ww, rws] = colSpecs[ci];
    const w = ci === colSpecs.length - 1 ? 1 - x : ww / totalW;
    const totalH = rws.reduce((s, h) => s + h, 0);
    let y = 0;
    for (let ri = 0; ri < rws.length; ri++) {
      const h = ri === rws.length - 1 ? 1 - y : rws[ri] / totalH;
      out.push({ x, y, w, h });
      y += h;
    }
    x += w;
  }
  return out;
}

function band(x0, y0, bw, bh, rects) {
  return rects.map((r) => ({
    x: x0 + r.x * bw,
    y: y0 + r.y * bh,
    w: r.w * bw,
    h: r.h * bh,
  }));
}

export const BASIC_TWO_TEMPLATES = {
  lr: { id: '2-lr', name: '左右拼', rects: cols([[1, [1]], [1, [1]]]) },
  tb: { id: '2-tb', name: '上下拼', rects: rows([[1, [1]], [1, [1]]]) },
};

export const GRID_TEMPLATE_COUNTS = [3, 4, 5, 6, 7, 8, 9, 10];

export const GRID_TEMPLATES = {
  3: [
    { id: '3-t1b2', name: '上1下2（均分）', rects: rows([[1, [1]], [1, [1, 1]]]) },
    { id: '3-t2b1', name: '上2下1（均分）', rects: rows([[1, [1, 1]], [1, [1]]]) },
    { id: '3-l1r2', name: '左1右2（均分）', rects: cols([[1, [1]], [1, [1, 1]]]) },
    { id: '3-l2r1', name: '左2右1（均分）', rects: cols([[1, [1, 1]], [1, [1]]]) },
    { id: '3-cols', name: '三竖栏', rects: cols([[1, [1]], [1, [1]], [1, [1]]]) },
    { id: '3-rows', name: '三横行', rects: rows([[1, [1]], [1, [1]], [1, [1]]]) },
    { id: '3-hero-t', name: '上大图 + 下2小', rects: rows([[0.64, [1]], [0.36, [1, 1]]]) },
    { id: '3-hero-l', name: '左大图 + 右2小', rects: cols([[0.62, [1]], [0.38, [1, 1]]]) },
    { id: '3-hero-r', name: '左2小 + 右大图', rects: cols([[0.38, [1, 1]], [0.62, [1]]]) },
  ],
  4: [
    { id: '4-2x2', name: '2×2 田字格', rects: rows([[1, [1, 1]], [1, [1, 1]]]) },
    { id: '4-cols', name: '四竖栏', rects: cols([[1, [1]], [1, [1]], [1, [1]], [1, [1]]]) },
    { id: '4-rows', name: '四横行', rects: rows([[1, [1]], [1, [1]], [1, [1]], [1, [1]]]) },
    { id: '4-t1b3', name: '上1大 + 下3小', rects: rows([[0.6, [1]], [0.4, [1, 1, 1]]]) },
    { id: '4-t3b1', name: '上3小 + 下1大', rects: rows([[0.4, [1, 1, 1]], [0.6, [1]]]) },
    { id: '4-l1r3', name: '左1大 + 右3小', rects: cols([[0.58, [1]], [0.42, [1, 1, 1]]]) },
    { id: '4-l3r1', name: '左3小 + 右1大', rects: cols([[0.42, [1, 1, 1]], [0.58, [1]]]) },
    { id: '4-asym-r', name: '左1大 + 右上1下2', rects: [
      { x: 0, y: 0, w: 0.52, h: 1 },
      ...band(0.52, 0, 0.48, 1, rows([[1, [1]], [1, [1, 1]]])),
    ] },
    { id: '4-zigzag', name: '错位 2×2', rects: rows([[1, [0.62, 0.38]], [1, [0.38, 0.62]]]) },
  ],
  5: [
    { id: '5-t2b3', name: '上2下3', rects: rows([[0.52, [1, 1]], [0.48, [1, 1, 1]]]) },
    { id: '5-t3b2', name: '上3下2', rects: rows([[0.48, [1, 1, 1]], [0.52, [1, 1]]]) },
    { id: '5-l1r4', name: '左1大 + 右2×2', rects: [
      { x: 0, y: 0, w: 0.46, h: 1 },
      ...band(0.46, 0, 0.54, 1, rows([[1, [1, 1]], [1, [1, 1]]])),
    ] },
    { id: '5-l4r1', name: '左2×2 + 右1大', rects: [
      ...band(0, 0, 0.54, 1, rows([[1, [1, 1]], [1, [1, 1]]])),
      { x: 0.54, y: 0, w: 0.46, h: 1 },
    ] },
    { id: '5-t1b4', name: '上1大 + 下4小', rects: rows([[0.6, [1]], [0.4, [1, 1, 1, 1]]]) },
    { id: '5-l2r3', name: '左2右3', rects: cols([[0.5, [1, 1]], [0.5, [1, 1, 1]]]) },
    { id: '5-center', name: '左2 + 中1大 + 右2', rects: cols([[0.28, [1, 1]], [0.44, [1]], [0.28, [1, 1]]]) },
    { id: '5-cols', name: '五竖栏', rects: cols([[1, [1]], [1, [1]], [1, [1]], [1, [1]], [1, [1]]]) },
    { id: '5-rows', name: '五横行', rects: rows([[1, [1]], [1, [1]], [1, [1]], [1, [1]], [1, [1]]]) },
  ],
  6: [
    { id: '6-3x2', name: '3×2 六宫格', rects: rows([[1, [1, 1, 1]], [1, [1, 1, 1]]]) },
    { id: '6-2x3', name: '2×3 竖六格', rects: rows([[1, [1, 1]], [1, [1, 1]], [1, [1, 1]]]) },
    { id: '6-hero-tl', name: '左上大图 + 环绕5格', rects: [
      { x: 0, y: 0, w: 2 / 3, h: 2 / 3 },
      { x: 2 / 3, y: 0, w: 1 / 3, h: 1 / 3 },
      { x: 2 / 3, y: 1 / 3, w: 1 / 3, h: 1 / 3 },
      { x: 0, y: 2 / 3, w: 1 / 3, h: 1 / 3 },
      { x: 1 / 3, y: 2 / 3, w: 1 / 3, h: 1 / 3 },
      { x: 2 / 3, y: 2 / 3, w: 1 / 3, h: 1 / 3 },
    ] },
    { id: '6-l1r5', name: '左1大 + 右(上2下3)', rects: [
      { x: 0, y: 0, w: 0.4, h: 1 },
      ...band(0.4, 0, 0.6, 1, rows([[1, [1, 1]], [1, [1, 1, 1]]])),
    ] },
    { id: '6-t1b5', name: '上1大 + 下5小', rects: rows([[0.58, [1]], [0.42, [1, 1, 1, 1, 1]]]) },
    { id: '6-t2b4', name: '上2大 + 下4小', rects: rows([[0.56, [1, 1]], [0.44, [1, 1, 1, 1]]]) },
    { id: '6-1-3-2', name: '上1 + 中3 + 下2', rects: rows([[0.36, [1]], [0.32, [1, 1, 1]], [0.32, [1, 1]]]) },
    { id: '6-zigzag', name: '杂志错位6格', rects: rows([[1, [0.5, 0.25, 0.25]], [1, [0.25, 0.25, 0.5]]]) },
    { id: '6-cols', name: '六竖栏', rects: cols([[1, [1]], [1, [1]], [1, [1]], [1, [1]], [1, [1]], [1, [1]]]) },
  ],
  7: [
    { id: '7-t3b4', name: '上3下4', rects: rows([[0.5, [1, 1, 1]], [0.5, [1, 1, 1, 1]]]) },
    { id: '7-t4b3', name: '上4下3', rects: rows([[0.5, [1, 1, 1, 1]], [0.5, [1, 1, 1]]]) },
    { id: '7-l1r6', name: '左1大 + 右3×2', rects: [
      { x: 0, y: 0, w: 0.38, h: 1 },
      ...band(0.38, 0, 0.62, 1, rows([[1, [1, 1, 1]], [1, [1, 1, 1]]])),
    ] },
    { id: '7-t1b6', name: '上1大 + 下3×2', rects: [
      { x: 0, y: 0, w: 1, h: 0.42 },
      ...band(0, 0.42, 1, 0.58, rows([[1, [1, 1, 1]], [1, [1, 1, 1]]])),
    ] },
    { id: '7-2-3-2', name: '上2 + 中3 + 下2', rects: rows([[1, [1, 1]], [1, [1, 1, 1]], [1, [1, 1]]]) },
    { id: '7-c-232', name: '左2 + 中3 + 右2', rects: cols([[1, [1, 1]], [1, [1, 1, 1]], [1, [1, 1]]]) },
  ],
  8: [
    { id: '8-4x2', name: '4×2 八宫格', rects: rows([[1, [1, 1, 1, 1]], [1, [1, 1, 1, 1]]]) },
    { id: '8-2x4', name: '2×4 竖八格', rects: rows([[1, [1, 1]], [1, [1, 1]], [1, [1, 1]], [1, [1, 1]]]) },
    { id: '8-2-3-3', name: '上2 + 中3 + 下3', rects: rows([[0.36, [1, 1]], [0.32, [1, 1, 1]], [0.32, [1, 1, 1]]]) },
    { id: '8-3-3-2', name: '上3 + 中3 + 下2', rects: rows([[0.32, [1, 1, 1]], [0.32, [1, 1, 1]], [0.36, [1, 1]]]) },
    { id: '8-l2r6', name: '左2大 + 右3×2', rects: [
      ...band(0, 0, 0.38, 1, rows([[1, [1]], [1, [1]]])),
      ...band(0.38, 0, 0.62, 1, rows([[1, [1, 1, 1]], [1, [1, 1, 1]]])),
    ] },
    { id: '8-1-3-4', name: '上1大 + 中3 + 下4', rects: rows([[0.4, [1]], [0.3, [1, 1, 1]], [0.3, [1, 1, 1, 1]]]) },
  ],
  9: [
    { id: '9-3x3', name: '3×3 九宫格', rects: rows([[1, [1, 1, 1]], [1, [1, 1, 1]], [1, [1, 1, 1]]]) },
    { id: '9-t1b8', name: '上1大 + 下4×2', rects: [
      { x: 0, y: 0, w: 1, h: 0.4 },
      ...band(0, 0.4, 1, 0.6, rows([[1, [1, 1, 1, 1]], [1, [1, 1, 1, 1]]])),
    ] },
    { id: '9-l1r8', name: '左1大 + 右2×4', rects: [
      { x: 0, y: 0, w: 0.4, h: 1 },
      ...band(0.4, 0, 0.6, 1, rows([[1, [1, 1]], [1, [1, 1]], [1, [1, 1]], [1, [1, 1]]])),
    ] },
    { id: '9-center', name: '中1大 + 四周8格', rects: [
      ...band(0, 0, 1, 0.26, rows([[1, [1, 1, 1]]])),
      { x: 0, y: 0.26, w: 0.26, h: 0.48 },
      { x: 0.26, y: 0.26, w: 0.48, h: 0.48 },
      { x: 0.74, y: 0.26, w: 0.26, h: 0.48 },
      ...band(0, 0.74, 1, 0.26, rows([[1, [1, 1, 1]]])),
    ] },
    { id: '9-2-3-4', name: '上2 + 中3 + 下4', rects: rows([[0.36, [1, 1]], [0.32, [1, 1, 1]], [0.32, [1, 1, 1, 1]]]) },
    { id: '9-4-1-4', name: '上4 + 中1横 + 下4', rects: rows([[0.3, [1, 1, 1, 1]], [0.4, [1]], [0.3, [1, 1, 1, 1]]]) },
  ],
  10: [
    { id: '10-5x2', name: '5×2 十宫格', rects: rows([[1, [1, 1, 1, 1, 1]], [1, [1, 1, 1, 1, 1]]]) },
    { id: '10-2x5', name: '2×5 竖十格', rects: rows([[1, [1, 1]], [1, [1, 1]], [1, [1, 1]], [1, [1, 1]], [1, [1, 1]]]) },
    { id: '10-3-4-3', name: '上3 + 中4 + 下3', rects: rows([[1, [1, 1, 1]], [1, [1, 1, 1, 1]], [1, [1, 1, 1]]]) },
    { id: '10-2-4-4', name: '上2大 + 中4 + 下4', rects: rows([[0.38, [1, 1]], [0.31, [1, 1, 1, 1]], [0.31, [1, 1, 1, 1]]]) },
    { id: '10-4-4-2', name: '上4 + 中4 + 下2大', rects: rows([[0.31, [1, 1, 1, 1]], [0.31, [1, 1, 1, 1]], [0.38, [1, 1]]]) },
    { id: '10-l2r8', name: '左2竖 + 右4×2', rects: [
      ...band(0, 0, 0.32, 1, rows([[1, [1]], [1, [1]]])),
      ...band(0.32, 0, 0.68, 1, rows([[1, [1, 1, 1, 1]], [1, [1, 1, 1, 1]]])),
    ] },
  ],
};

export function renderTemplateThumbSvg(rects) {
  const vw = 68;
  const vh = 40;
  const pad = 2;
  const gap = 1.6;
  const iw = vw - pad * 2;
  const ih = vh - pad * 2;
  const items = rects
    .map((r) => {
      const rx = pad + r.x * iw + gap * 0.5;
      const ry = pad + r.y * ih + gap * 0.5;
      const rw = Math.max(2, r.w * iw - gap);
      const rh = Math.max(2, r.h * ih - gap);
      return `<rect x="${rx.toFixed(2)}" y="${ry.toFixed(2)}" width="${rw.toFixed(2)}" height="${rh.toFixed(2)}" rx="1.4"/>`;
    })
    .join('');
  return `<svg viewBox="0 0 ${vw} ${vh}" width="100%" height="100%" aria-hidden="true">${items}</svg>`;
}
