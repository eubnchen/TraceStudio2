// 自由拼图工作台（双模式：网格拼图 + 自由拼图）
import { bridge, formatPlatformText } from './bridge.js';
import { formatNum } from './svg-engine.js';
import { BASIC_TWO_TEMPLATES, GRID_TEMPLATES, renderTemplateThumbSvg } from './grid-templates.js';
import { attachVernierZoom } from './liquid-glass.js';

const $ = (id) => document.getElementById(id);
const MIN_ZOOM = 0.05;
const MAX_ZOOM = 8;
const MAX_EXPORT_AREA = 8192 * 8192; // 防止超高分辨率导出触发 WebKit canvas 内存上限

export function createCollageWorkbench({ getTraceDocs, buildTraceDocSvg, sendToTrace, showToast }) {
  const el = {
    app: $('app'),
    modeGrid: $('colModeGrid'),
    modeFree: $('colModeFree'),
    metaName: $('colMetaName'),
    gridLayer: $('colGridLayer'),
    btnAddRight: $('colBtnAddRight'),
    btnAddBottom: $('colBtnAddBottom'),
    btnApplySize: $('colBtnApplySize'),
    gridCountMeta: $('colGridCountMeta'),
    gridLR: $('colGridLR'),
    gridTB: $('colGridTB'),
    gridSplitLR: $('colGridSplitLR'),
    gridSplitTB: $('colGridSplitTB'),
    cellLabel: $('colCellLabel'),
    gridRemoveCell: $('colGridRemoveCell'),
    cellFreeZoom: $('colCellFreeZoom'),
    cellClear: $('colCellClear'),
    cellRotL90: $('colCellRotL90'),
    cellRotR90: $('colCellRotR90'),
    cellFlipH: $('colCellFlipH'),
    cellFlipV: $('colCellFlipV'),
    cellFitGrp: $('colCellFitGrp'),
    cellZoomRow: $('colCellZoomRow'),
    cellZoom: $('colCellZoom'),
    cellZoomVal: $('colCellZoomVal'),
    tplMeta: $('colTplMeta'),
    tplTabs: $('colTplTabs'),
    tplGrid: $('colTplGrid'),
    layerCount: $('colLayerCount'),
    layerList: $('colLayerList'),
    btnRotL90: $('colBtnRotL90'),
    btnRotR90: $('colBtnRotR90'),
    btnRemoveSel: $('colBtnRemoveSel'),
    trayPrev: $('colTrayPrev'),
    trayNext: $('colTrayNext'),
    keyHudFree: $('colKeyHudFree'),
    hudDelCell: $('colHudDelCell'),
    btnAddTop: $('colBtnAddTop'),
    btnTrayToggle: $('colBtnTrayToggle'),
    trayCountBadge: $('colTrayCountBadge'),
    btnSendTrace: $('colBtnSendTrace'),
    btnSendTraceTab: $('colBtnSendTraceTab'),
    btnExportTop: $('colBtnExportTop'),
    btnExportBottom: $('colBtnExportBottom'),
    expBottomLabel: $('colExpBottomLabel'),
    btnCopyImg: $('colBtnCopyImg'),
    actRow: $('colActRow'),
    actCol: $('colActCol'),
    actGrid: $('colActGrid'),
    actMirror2x2: $('colActMirror2x2'),
    actFitBoard: $('colActFitBoard'),
    actCompact: $('colActCompact'),
    alignGroup: $('colAlignGroup'),
    toolAlign: $('colToolAlign'),
    alignPopover: $('colAlignPopover'),
    alignGridAll: $('colAlignGridAll'),
    alignGridCols: $('colAlignGridCols'),
    alignGridRows: $('colAlignGridRows'),
    alignGridCenter: $('colAlignGridCenter'),
    alignGridTrim: $('colAlignGridTrim'),
    alignGridContain: $('colAlignGridContain'),
    alignGridFill: $('colAlignGridFill'),
    alignCompactBtn: $('colAlignCompactBtn'),
    distH: $('colDistH'),
    distV: $('colDistV'),
    sameW: $('colSameW'),
    sameH: $('colSameH'),
    btnSnap: $('colBtnSnap'),
    zoomTouchbar: $('colZoomTouchbar'),
    zoomTrack: $('colZoomTrack'),
    zoomFill: $('colZoomFill'),
    zoomThumb: $('colZoomThumb'),
    zoomVal: $('colZoomVal'),
    btnZoomFit: $('colBtnZoomFit'),
    toolDup: $('colToolDup'),
    toolRotL: $('colToolRotL'),
    toolFlipH: $('colToolFlipH'),
    toolFlipV: $('colToolFlipV'),
    toolRotate: $('colToolRotate'),
    toolCrop: $('colToolCrop'),
    toolUndo: $('colToolUndo'),
    toolRedo: $('colToolRedo'),
    toolDelete: $('colToolDelete'),
    stage: $('collageStage'),
    viewport: $('colViewport'),
    metaDim: $('colMetaDim'),
    metaCount: $('colMetaCount'),
    transform: $('colTransform'),
    board: $('colBoard'),
    itemsLayer: $('colItemsLayer'),
    boardEmpty: $('colBoardEmpty'),
    btnEmptyAdd: $('colBtnEmptyAdd'),
    btnImportAllTrace: $('colBtnImportAllTrace'),
    guidesLayer: $('colGuidesLayer'),
    selectionLayer: $('colSelectionLayer'),
    marquee: $('colMarquee'),
    dropOverlay: $('colDropOverlay'),
    trayDock: $('colTrayDock'),
    traySummary: $('colTraySummary'),
    btnTrayAdd: $('colBtnTrayAdd'),
    trayList: $('colTrayList'),
    btnClearBoard: $('colBtnClearBoard'),
    segPill: $('colSegPill'),
    paneLayout: $('colPaneLayout'),
    paneExport: $('colPaneExport'),
    boardMmMeta: $('colBoardMmMeta'),
    canvasPresets: $('colCanvasPresets'),
    inpBoardW: $('colInpBoardW'),
    inpBoardH: $('colInpBoardH'),
    btnSwapWH: $('colBtnSwapWH'),
    bgPicker: $('colBgPicker'),
    inpBgColor: $('colInpBgColor'),
    inpGap: $('colInpGap'),
    valGap: $('colValGap'),
    inpRadius: $('colInpRadius'),
    valRadius: $('colValRadius'),
    togShadow: $('colTogShadow'),
    selMeta: $('colSelMeta'),
    selEmpty: $('colSelEmpty'),
    selBody: $('colSelBody'),
    selRot: $('colSelRot'),
    selRotVal: $('colSelRotVal'),
    selOp: $('colSelOp'),
    selOpVal: $('colSelOpVal'),
    btnFlipH: $('colBtnFlipH'),
    btnFlipV: $('colBtnFlipV'),
    btnResetRot: $('colBtnResetRot'),
    btnFillBoard: $('colBtnFillBoard'),
    btnZTop: $('colBtnZTop'),
    btnZUp: $('colBtnZUp'),
    btnZDown: $('colBtnZDown'),
    btnZBot: $('colBtnZBot'),
    expDimMeta: $('colExpDimMeta'),
    grpExpFmt: $('colGrpExpFmt'),
    expFmtDesc: $('colExpFmtDesc'),
    cardScale: $('colCardScale'),
    expMmMeta: $('colExpMmMeta'),
    grpExpScale: $('colGrpExpScale'),
    rowJpgQ: $('colRowJpgQ'),
    inpJpgQ: $('colInpJpgQ'),
    valJpgQ: $('colValJpgQ'),
    statusInfo: $('colStatusInfo'),
    statusHint: $('colStatusHint'),
    statusFmt: $('colStatusFmt'),
    statusZoom: $('colStatusZoom'),
    fileInput: $('colFileInput'),
  };

  // 素材缓存池（避免复制/撤销重复拷贝大图 dataUrl）
  const assetPool = new Map();
  let nextAssetId = 1;
  let nextItemId = 1;
  let nextCellId = 1;

  function makeCell(rect, prev = null) {
    return {
      id: nextCellId++,
      x: rect.x,
      y: rect.y,
      w: rect.w,
      h: rect.h,
      assetId: prev ? prev.assetId : null,
      name: prev ? prev.name : '',
      isVector: prev ? prev.isVector : false,
      fit: prev ? (prev.fit === 'cover' ? 'contain' : prev.fit) : 'contain', // 'contain' | 'fitW' | 'fitH' | 'stretch'
      scale: 1,
      scaleX: 1,
      scaleY: 1,
      panX: 0,
      panY: 0,
      freeZoom: false,
      flipH: prev ? Boolean(prev.flipH) : false,
      flipV: prev ? Boolean(prev.flipV) : false,
      rot: prev ? (prev.rot || 0) : 0,
    };
  }

  const initialCells = BASIC_TWO_TEMPLATES.lr.rects.map((r) => makeCell(r));

  const state = {
    active: false,
    mode: 'grid',           // 'grid' | 'free'
    tab: 'layout',          // 'layout' | 'export'
    tool: 'select',         // 'select' | 'pan'
    boardW: 1200,
    boardH: 900,
    presetKey: '4:3',
    bg: 'transparent',      // 'transparent' | '#rrggbb'
    gap: 14,                // 自由拼图自动排布/一键紧凑整理间距 (px)
    radius: 0,
    shadow: false,
    snap: true,
    alignPopOpen: false,
    trayOpen: true,
    zoom: 0.45,
    panX: 0,
    panY: 0,
    hasFitted: false,
    spaceDown: false,
    localAssets: [],        // 仅在拼图模式单独导入的本地图片/SVG
    gridCells: initialCells,
    activeCellId: initialCells[0].id,
    wholeSelected: false,
    cropRect: null,         // { x, y, w, h } 交互式整体裁切框（画布像素坐标）
    hoverDropCellId: null,
    tplCount: 3,
    tplId: '2-lr',
    items: [],              // [{ id, assetId, name, isVector, x, y, w, h, rot, flipH, flipV, opacity }]
    selectedIds: new Set(),
    undoStack: [],
    redoStack: [],
    exportFmt: 'jpg',       // 'png' | 'jpg' | 'svg'
    exportScale: 1,
    jpgQuality: 92,
  };

  function registerAsset({ name, width, height, dataUrl, thumbUrl = '', imgEl, isVector = false, svgText = '', sourceKey = '' }) {
    if (sourceKey) {
      for (const a of assetPool.values()) {
        if (a.sourceKey === sourceKey && a.dataUrl === dataUrl) return a;
      }
    }
    const asset = {
      id: `a${nextAssetId++}`,
      name,
      width: Math.max(1, width),
      height: Math.max(1, height),
      dataUrl,
      thumbUrl: thumbUrl || (isVector ? dataUrl : makeCollageThumb(imgEl, 140) || dataUrl),
      imgEl,
      isVector,
      svgText,
      sourceKey,
    };
    assetPool.set(asset.id, asset);
    return asset;
  }

  function snapshotState() {
    return {
      mode: state.mode,
      boardW: state.boardW,
      boardH: state.boardH,
      presetKey: state.presetKey,
      bg: state.bg,
      gap: state.gap,
      radius: state.radius,
      shadow: state.shadow,
      gridCells: state.gridCells.map((c) => ({ ...c })),
      activeCellId: state.activeCellId,
      tplId: state.tplId,
      items: state.items.map((it) => ({ ...it })),
      selectedIds: Array.from(state.selectedIds),
    };
  }

  function applySnapshot(snap) {
    if (snap.mode) state.mode = snap.mode;
    state.boardW = snap.boardW;
    state.boardH = snap.boardH;
    if (snap.presetKey !== undefined) state.presetKey = snap.presetKey;
    if (snap.bg !== undefined) state.bg = snap.bg;
    if (snap.gap !== undefined) state.gap = snap.gap;
    if (snap.radius !== undefined) state.radius = snap.radius;
    if (snap.shadow !== undefined) state.shadow = snap.shadow;
    if (Array.isArray(snap.gridCells)) {
      state.gridCells = snap.gridCells.map((c) => ({ ...c }));
      state.activeCellId = snap.activeCellId ?? state.gridCells[0]?.id ?? null;
    }
    if (snap.tplId !== undefined) state.tplId = snap.tplId;
    state.items = snap.items.map((it) => ({ ...it }));
    state.selectedIds = new Set(snap.selectedIds);
    state.wholeSelected = false;
    state.cropRect = null;
    syncModeDom();
  }

  function activeCell() {
    return state.gridCells.find((c) => c.id === state.activeCellId) || state.gridCells[0] || null;
  }

  function hasExportableContent() {
    if (state.mode === 'grid') return state.gridCells.some((c) => Boolean(c.assetId));
    return state.items.length > 0;
  }

  function syncModeDom() {
    if (el.app) el.app.dataset.colMode = state.mode;
    el.modeGrid?.classList.toggle('pressed', state.mode === 'grid');
    el.modeFree?.classList.toggle('pressed', state.mode === 'free');
    if (el.metaName) {
      el.metaName.textContent = state.mode === 'grid' ? '网格拼图画布' : '自由拼图画布';
    }
  }

  function setMode(nextMode) {
    const m = nextMode === 'free' ? 'free' : 'grid';
    if (state.mode === m) return;
    state.mode = m;
    state.hoverDropCellId = null;
    state.wholeSelected = false;
    state.cropRect = null;
    setAlignPopover(false);
    el.viewport.classList.remove('single-cell-mod', 'seam-hover', 'seam-dragging');
    el.viewport.style.cursor = '';
    syncModeDom();
    syncAll();
    if (state.active) requestAnimationFrame(() => applyTransform());
  }

  function normalizeDeg(deg) {
    let r = (deg || 0) % 360;
    if (r > 180) r -= 360;
    if (r <= -180) r += 360;
    if (Math.abs(r - Math.round(r)) < 1e-4) r = Math.round(r);
    return r === 0 ? 0 : Number(r.toFixed(1));
  }

  function isSingleCellMod(e) {
    return Boolean(e && (e.shiftKey || (e.ctrlKey && !e.metaKey)));
  }

  function selectWholeBoard() {
    state.cropRect = null;
    state.wholeSelected = true;
    if (state.mode === 'free') {
      state.selectedIds = new Set(state.items.map((it) => it.id));
    }
    renderBoard();
    syncInspector();
  }

  function rotateWholeCanvas(deltaDeg) {
    state.cropRect = null;
    const oldW = state.boardW;
    const oldH = state.boardH;
    const newW = oldH;
    const newH = oldW;
    const cw = deltaDeg > 0;
    pushUndo();
    if (state.mode === 'grid') {
      for (const c of state.gridCells) {
        const a = c.assetId ? assetPool.get(c.assetId) : null;
        const r0 = a ? computeCellImageRect(c, a, oldW, oldH) : null;
        const ox = c.x, oy = c.y, ow = c.w, oh = c.h;
        const px0 = c.panX || 0;
        const py0 = c.panY || 0;
        if (cw) {
          c.x = 1 - (oy + oh);
          c.y = ox;
          c.panX = -py0;
          c.panY = px0;
        } else {
          c.x = oy;
          c.y = 1 - (ox + ow);
          c.panX = py0;
          c.panY = -px0;
        }
        c.w = oh;
        c.h = ow;
        c.rot = normalizeDeg((c.rot || 0) + deltaDeg);
        if (a && r0) {
          const baseNew = computeCellBaseSize(c, a, newW, newH);
          const sx = r0.iw / Math.max(1, baseNew.baseW);
          const sy = r0.ih / Math.max(1, baseNew.baseH);
          c.scaleX = Math.abs(sx - 1) < 1e-4 ? 1 : sx;
          c.scaleY = Math.abs(sy - 1) < 1e-4 ? 1 : sy;
          c.scale = (c.scaleX + c.scaleY) / 2;
        }
      }
      state.tplId = 'custom';
    } else {
      for (const it of state.items) {
        const cx = it.x + it.w / 2;
        const cy = it.y + it.h / 2;
        const ncx = cw ? oldH - cy : cy;
        const ncy = cw ? cx : oldW - cx;
        it.x = Math.round(ncx - it.w / 2);
        it.y = Math.round(ncy - it.h / 2);
        it.rot = normalizeDeg((it.rot || 0) + deltaDeg);
      }
    }
    state.boardW = newW;
    state.boardH = newH;
    state.presetKey = '';
    syncAll();
    fitCanvas();
    showToast(`整体画布已${cw ? '顺' : '逆'}时针旋转 90°`, '', { undoable: true });
  }

  function flipWholeCanvas(axis) {
    state.cropRect = null;
    const isH = axis === 'h';
    pushUndo();
    if (state.mode === 'grid') {
      for (const c of state.gridCells) {
        if (isH) {
          c.x = 1 - (c.x + c.w);
          c.panX = -(c.panX || 0);
          if (c.assetId) {
            c.flipH = !c.flipH;
            c.rot = normalizeDeg(-(c.rot || 0));
          }
        } else {
          c.y = 1 - (c.y + c.h);
          c.panY = -(c.panY || 0);
          if (c.assetId) {
            c.flipV = !c.flipV;
            c.rot = normalizeDeg(-(c.rot || 0));
          }
        }
      }
      state.tplId = 'custom';
    } else {
      for (const it of state.items) {
        if (isH) {
          it.x = Math.round(state.boardW - (it.x + it.w));
          it.flipH = !it.flipH;
        } else {
          it.y = Math.round(state.boardH - (it.y + it.h));
          it.flipV = !it.flipV;
        }
        it.rot = normalizeDeg(-(it.rot || 0));
      }
    }
    syncAll();
    showToast(`整体画布已${isH ? '水平' : '垂直'}镜像`, '', { undoable: true });
  }

  function computeContentCropBounds() {
    const bw = state.boardW;
    const bh = state.boardH;
    let minX = bw, minY = bh, maxX = 0, maxY = 0;
    let found = false;
    const include = (x0, y0, x1, y1) => {
      const cx0 = Math.max(0, Math.min(bw, x0));
      const cy0 = Math.max(0, Math.min(bh, y0));
      const cx1 = Math.max(0, Math.min(bw, x1));
      const cy1 = Math.max(0, Math.min(bh, y1));
      if (cx1 - cx0 < 1 || cy1 - cy0 < 1) return;
      minX = Math.min(minX, cx0);
      minY = Math.min(minY, cy0);
      maxX = Math.max(maxX, cx1);
      maxY = Math.max(maxY, cy1);
      found = true;
    };
    if (state.mode === 'grid') {
      for (const c of state.gridCells) {
        const a = c.assetId ? assetPool.get(c.assetId) : null;
        if (!a) continue;
        const r = computeCellImageRect(c, a, bw, bh);
        const box = itemAABB({ x: r.cx + r.ix, y: r.cy + r.iy, w: r.iw, h: r.ih, rot: c.rot || 0 });
        include(Math.max(r.cx, box.minX), Math.max(r.cy, box.minY), Math.min(r.cx + r.cw, box.maxX), Math.min(r.cy + r.ch, box.maxY));
      }
    } else {
      for (const it of state.items) {
        const box = itemAABB(it);
        include(box.minX, box.minY, box.maxX, box.maxY);
      }
    }
    if (!found || maxX - minX < 32 || maxY - minY < 32) return null;
    const x = Math.floor(minX);
    const y = Math.floor(minY);
    const w = Math.min(bw - x, Math.ceil(maxX) - x);
    const h = Math.min(bh - y, Math.ceil(maxY) - y);
    return { x, y, w, h };
  }

  function setAlignPopover(open) {
    state.alignPopOpen = Boolean(open);
    el.alignPopover?.classList.toggle('hidden', !state.alignPopOpen);
    el.toolAlign?.classList.toggle('active-green', state.alignPopOpen);
    el.toolAlign?.setAttribute('aria-expanded', String(state.alignPopOpen));
  }

  function equalizeGridAxis(axis) {
    const startKey = axis === 'x' ? 'x' : 'y';
    const sizeKey = axis === 'x' ? 'w' : 'h';
    const orthStart = axis === 'x' ? 'y' : 'x';
    const orthSize = axis === 'x' ? 'h' : 'w';
    const eps = 1e-3;

    const orthOverlap = (a, b) => {
      const s = Math.max(a[orthStart], b[orthStart]);
      const e = Math.min(a[orthStart] + a[orthSize], b[orthStart] + b[orthSize]);
      return e - s;
    };

    const centerOf = (c) => c[startKey] + c[sizeKey] / 2;
    const isBefore = (o, c) => orthOverlap(c, o) > 0.02 && centerOf(o) < centerOf(c) - 0.02 && o[startKey] < c[startKey] - 0.01;
    const isAfter = (o, c) => orthOverlap(c, o) > 0.02 && centerOf(o) > centerOf(c) + 0.02 && (o[startKey] + o[sizeKey]) > (c[startKey] + c[sizeKey]) + 0.01;

    // 1. 吸附无邻居的外侧边界到 0 或 1（修补 Ctrl/Shift 拖单格留出的边缘空隙）
    for (const c of state.gridCells) {
      const cEnd = c[startKey] + c[sizeKey];
      const hasBefore = state.gridCells.some((o) => o !== c && isBefore(o, c));
      const hasAfter = state.gridCells.some((o) => o !== c && isAfter(o, c));
      if (!hasBefore) {
        c[startKey] = 0;
        c[sizeKey] = Math.max(0.04, cEnd);
      }
      if (!hasAfter) {
        c[sizeKey] = Math.max(0.04, 1 - c[startKey]);
      }
    }

    // 2. 同时闭合相邻格之间的空隙与重叠（按中心顺序找到紧邻后继格，拉齐到共同中点）
    for (let i = 0; i < state.gridCells.length; i++) {
      const a = state.gridCells[i];
      const aCenter = centerOf(a);
      let nearest = null;
      let minDist = Infinity;
      for (let j = 0; j < state.gridCells.length; j++) {
        if (i === j) continue;
        const b = state.gridCells[j];
        if (!isAfter(b, a)) continue;
        const dist = centerOf(b) - aCenter;
        if (dist < minDist) {
          minDist = dist;
          nearest = b;
        }
      }
      if (nearest) {
        const aEnd = a[startKey] + a[sizeKey];
        const bStart = nearest[startKey];
        if (Math.abs(bStart - aEnd) > eps) {
          const lo = a[startKey] + 0.04;
          const hi = nearest[startKey] + nearest[sizeKey] - 0.04;
          if (hi > lo) {
            const mid = Math.max(lo, Math.min(hi, (aEnd + bStart) / 2));
            const bEnd = nearest[startKey] + nearest[sizeKey];
            a[sizeKey] = Math.max(0.04, mid - a[startKey]);
            nearest[startKey] = mid;
            nearest[sizeKey] = Math.max(0.04, bEnd - mid);
          }
        }
      }
    }

    // 3. 聚类并均分所有内部网格线
    const raw = [0, 1];
    for (const c of state.gridCells) {
      raw.push(c[startKey], c[startKey] + c[sizeKey]);
    }
    raw.sort((a, b) => a - b);
    const clusters = [];
    for (const v of raw) {
      const last = clusters[clusters.length - 1];
      if (!last || Math.abs(v - last.rep) > 0.06) {
        clusters.push({ sum: v, count: 1, rep: v, fixed: v <= eps ? 0 : (v >= 1 - eps ? 1 : null) });
      } else {
        last.sum += v;
        last.count += 1;
        last.rep = last.sum / last.count;
        if (v <= eps) last.fixed = 0;
        else if (v >= 1 - eps) last.fixed = 1;
      }
    }
    const stops = clusters.map((cl, idx) => {
      if (cl.fixed !== null) return cl.fixed;
      if (idx === 0) return 0;
      if (idx === clusters.length - 1) return 1;
      return idx / Math.max(1, clusters.length - 1);
    });
    const mapCoord = (val) => {
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < clusters.length; i++) {
        const d = Math.abs(val - clusters[i].rep);
        if (d < bestDist) { bestDist = d; bestIdx = i; }
      }
      return stops[bestIdx];
    };
    const MIN_SPAN = 0.04;
    for (const c of state.gridCells) {
      const ns = mapCoord(c[startKey]);
      let ne = mapCoord(c[startKey] + c[sizeKey]);
      if (ne - ns < MIN_SPAN) {
        const idx = stops.indexOf(ns);
        ne = idx >= 0 && idx + 1 < stops.length ? stops[idx + 1] : Math.min(1, ns + MIN_SPAN);
      }
      c[startKey] = ns;
      c[sizeKey] = Math.max(MIN_SPAN, ne - ns);
    }
  }

  function alignGridCells(action) {
    setAlignPopover(false);
    if (state.mode !== 'grid' || state.gridCells.length === 0) return;
    if (action === 'trim') {
      const bounds = computeContentCropBounds();
      if (!bounds) {
        showToast('当前画布暂无可自动裁切的图片内容');
        return;
      }
      state.cropRect = bounds;
      applyCrop();
      return;
    }
    pushUndo();
    if (action === 'all') {
      equalizeGridAxis('x');
      equalizeGridAxis('y');
      for (const c of state.gridCells) {
        if (Math.abs(Math.round(c.rot || 0)) % 90 !== 0) c.rot = 0;
        c.panX = 0; c.panY = 0; c.scale = 1; c.scaleX = 1; c.scaleY = 1; c.freeZoom = false;
      }
      state.tplId = 'custom';
      syncAll();
      showToast('已一键规整全部格线与图片', '', { undoable: true });
      return;
    }
    if (action === 'cols') {
      equalizeGridAxis('x');
      state.tplId = 'custom';
      syncAll();
      showToast('已均分对齐全部列宽', '', { undoable: true });
      return;
    }
    if (action === 'rows') {
      equalizeGridAxis('y');
      state.tplId = 'custom';
      syncAll();
      showToast('已均分对齐全部行高', '', { undoable: true });
      return;
    }
    if (action === 'center') {
      for (const c of state.gridCells) { c.panX = 0; c.panY = 0; }
      syncAll();
      showToast('所有格内图片已居中对齐', '', { undoable: true });
      return;
    }
    if (action === 'contain' || action === 'stretch') {
      for (const c of state.gridCells) {
        c.fit = action;
        c.freeZoom = false;
        c.scale = 1; c.scaleX = 1; c.scaleY = 1; c.panX = 0; c.panY = 0;
      }
      syncAll();
      showToast(action === 'contain' ? '全部格子已切换为完整显示' : '全部格子已切换为填满格子', '', { undoable: true });
    }
  }

  function enterCropMode() {
    setAlignPopover(false);
    if (state.cropRect) {
      cancelCrop();
      return;
    }
    state.cropRect = { x: 0, y: 0, w: state.boardW, h: state.boardH };
    renderSeamGuide(null);
    el.viewport.classList.remove('single-cell-mod', 'seam-hover', 'seam-dragging');
    el.viewport.style.cursor = '';
    renderBoard();
    syncInspector();
  }

  function cancelCrop() {
    if (!state.cropRect) return;
    state.cropRect = null;
    renderBoard();
    syncInspector();
  }

  function applyCrop() {
    const cr = state.cropRect;
    if (!cr) return;
    const oldW = state.boardW;
    const oldH = state.boardH;
    const rx = Math.max(0, Math.min(oldW - 32, Math.round(cr.x)));
    const ry = Math.max(0, Math.min(oldH - 32, Math.round(cr.y)));
    const rw = Math.max(32, Math.min(oldW - rx, Math.round(cr.w)));
    const rh = Math.max(32, Math.min(oldH - ry, Math.round(cr.h)));
    if (rx === 0 && ry === 0 && rw === oldW && rh === oldH) {
      cancelCrop();
      showToast('画布尺寸未变化');
      return;
    }
    if (state.mode === 'grid') {
      const prepared = [];
      for (const c of state.gridCells) {
        const cx0 = c.x * oldW;
        const cy0 = c.y * oldH;
        const cx1 = (c.x + c.w) * oldW;
        const cy1 = (c.y + c.h) * oldH;
        const nx0 = Math.max(cx0, rx);
        const ny0 = Math.max(cy0, ry);
        const nx1 = Math.min(cx1, rx + rw);
        const ny1 = Math.min(cy1, ry + rh);
        if (nx1 - nx0 < 2 || ny1 - ny0 < 2) continue;
        const a = c.assetId ? assetPool.get(c.assetId) : null;
        const r0 = a ? computeCellImageRect(c, a, oldW, oldH) : null;
        prepared.push({ c, nx0, ny0, nx1, ny1, a, r0 });
      }
      if (prepared.length === 0) {
        showToast('裁切区域内没有有效格子');
        return;
      }
      pushUndo();
      const kept = [];
      for (const p of prepared) {
        const { c, nx0, ny0, nx1, ny1, a, r0 } = p;
        const imgWorldCx = r0 ? r0.cx + r0.cw / 2 + (c.panX || 0) : 0;
        const imgWorldCy = r0 ? r0.cy + r0.ch / 2 + (c.panY || 0) : 0;
        c.x = (nx0 - rx) / rw;
        c.y = (ny0 - ry) / rh;
        c.w = (nx1 - nx0) / rw;
        c.h = (ny1 - ny0) / rh;
        c.freeZoom = false;
        if (a && r0) {
          const newCellCx = (nx0 - rx) + (nx1 - nx0) / 2;
          const newCellCy = (ny0 - ry) + (ny1 - ny0) / 2;
          const baseNew = computeCellBaseSize(c, a, rw, rh);
          c.panX = (imgWorldCx - rx) - newCellCx;
          c.panY = (imgWorldCy - ry) - newCellCy;
          const sx = r0.iw / Math.max(1, baseNew.baseW);
          const sy = r0.ih / Math.max(1, baseNew.baseH);
          c.scaleX = Math.abs(sx - 1) < 1e-4 ? 1 : sx;
          c.scaleY = Math.abs(sy - 1) < 1e-4 ? 1 : sy;
          c.scale = (c.scaleX + c.scaleY) / 2;
        } else {
          c.panX = 0;
          c.panY = 0;
        }
        kept.push(c);
      }
      state.gridCells = kept;
      if (!kept.some((c) => c.id === state.activeCellId)) {
        state.activeCellId = kept[0].id;
      }
      state.tplId = 'custom';
    } else {
      pushUndo();
      for (const it of state.items) {
        it.x = Math.round(it.x - rx);
        it.y = Math.round(it.y - ry);
      }
    }
    state.boardW = rw;
    state.boardH = rh;
    state.presetKey = '';
    state.cropRect = null;
    syncAll();
    fitCanvas();
    showToast(`已裁切画布为 ${rw} × ${rh} px`, '', { undoable: true });
  }

  // ==================== 网格拼图核心计算与操作 ====================
  function itemRadiusPx(it) {
    if (!state.radius || state.radius <= 0) return 0;
    return Math.round(Math.min(it.w, it.h) * (Math.min(50, state.radius) / 100));
  }

  function boardShadowMetrics() {
    const base = Math.max(400, Math.min(state.boardW, state.boardH));
    const y1 = Math.max(10, Math.round(base * 0.022));
    const blur1 = Math.max(22, Math.round(base * 0.048));
    const y2 = Math.max(4, Math.round(base * 0.007));
    const blur2 = Math.max(8, Math.round(base * 0.016));
    return { y1, blur1, y2, blur2 };
  }

  function computeCellBaseSize(cell, asset, boardW, boardH) {
    const cw = Math.max(1, cell.w * boardW);
    const ch = Math.max(1, cell.h * boardH);
    const aw = Math.max(1, asset.width);
    const ah = Math.max(1, asset.height);
    const rot90 = Math.abs(Math.round(cell.rot || 0)) % 180 === 90;
    const effW = rot90 ? ah : aw;
    const effH = rot90 ? aw : ah;
    let baseW = cw;
    let baseH = ch;
    if (cell.fit === 'stretch') {
      // 填满格子：完整显示整张图片，哪怕变形也要铺满整格（90° 旋转时交换目标宽高）
      baseW = rot90 ? ch : cw;
      baseH = rot90 ? cw : ch;
    } else if (cell.fit === 'fitW') {
      const s = cw / effW;
      baseW = aw * s;
      baseH = ah * s;
    } else if (cell.fit === 'fitH') {
      const s = ch / effH;
      baseW = aw * s;
      baseH = ah * s;
    } else if (cell.fit === 'cover') {
      const s = Math.max(cw / effW, ch / effH);
      baseW = aw * s;
      baseH = ah * s;
    } else {
      // 'contain'：完整显示，保持原比例
      const s = Math.min(cw / effW, ch / effH);
      baseW = aw * s;
      baseH = ah * s;
    }
    return { cw, ch, baseW, baseH };
  }

  function computeCellImageRect(cell, asset, boardW, boardH) {
    const { cw, ch, baseW, baseH } = computeCellBaseSize(cell, asset, boardW, boardH);
    const sx = cell.scaleX ?? cell.scale ?? 1;
    const sy = cell.scaleY ?? cell.scale ?? 1;
    const iw = Math.max(8, baseW * sx);
    const ih = Math.max(8, baseH * sy);
    return {
      cx: cell.x * boardW,
      cy: cell.y * boardH,
      cw,
      ch,
      baseW,
      baseH,
      ix: (cw - iw) / 2 + (cell.panX || 0),
      iy: (ch - ih) / 2 + (cell.panY || 0),
      iw,
      ih,
    };
  }

  // 检测鼠标是否悬停在任意网格边框（支持内部共享边联动拖动、十字角点双向拖动、Shift 单格独立调边）
  function hitTestGridSeam(clientX, clientY, { singleOnly = false } = {}) {
    if (state.mode !== 'grid' || state.gridCells.length === 0) return null;
    const vp = el.viewport.getBoundingClientRect();
    const bx = (clientX - vp.left - state.panX) / state.zoom;
    const by = (clientY - vp.top - state.panY) / state.zoom;
    const padPx = 10 / Math.max(0.05, state.zoom);
    if (bx < -padPx || by < -padPx || bx > state.boardW + padPx || by > state.boardH + padPx) return null;

    const nx = bx / state.boardW;
    const ny = by / state.boardH;
    const tolX = Math.max(0.005, 9 / Math.max(1, state.zoom * state.boardW));
    const tolY = Math.max(0.005, 9 / Math.max(1, state.zoom * state.boardH));
    const eps = 1e-3;

    if (singleOnly) {
      const checkCellEdge = (cell) => {
        if (!cell) return null;
        let vSide = null, hSide = null;
        if (ny >= cell.y - tolY && ny <= cell.y + cell.h + tolY) {
          if (Math.abs(nx - cell.x) <= tolX) vSide = 'l';
          else if (Math.abs(nx - (cell.x + cell.w)) <= tolX) vSide = 'r';
        }
        if (nx >= cell.x - tolX && nx <= cell.x + cell.w + tolX) {
          if (Math.abs(ny - cell.y) <= tolY) hSide = 't';
          else if (Math.abs(ny - (cell.y + cell.h)) <= tolY) hSide = 'b';
        }
        if (!vSide && !hSide) return null;
        const cursor = vSide && hSide
          ? ((vSide === 'l') === (hSide === 't') ? 'nwse-resize' : 'nesw-resize')
          : (vSide ? 'ew-resize' : 'ns-resize');
        return {
          single: true,
          cell,
          vSide,
          hSide,
          vPos: vSide === 'l' ? cell.x : (vSide === 'r' ? cell.x + cell.w : null),
          hPos: hSide === 't' ? cell.y : (hSide === 'b' ? cell.y + cell.h : null),
          vSpan: [cell.y, cell.y + cell.h],
          hSpan: [cell.x, cell.x + cell.w],
          cursor,
        };
      };
      if (!state.wholeSelected) {
        const hitActive = checkCellEdge(activeCell());
        if (hitActive) return hitActive;
      }
      // 未紧贴当前激活格边框时，自动命中指针所在或最近的单个格子边框
      const inside = hitTestGridCell(clientX, clientY);
      const hitInside = checkCellEdge(inside);
      if (hitInside) return hitInside;
      for (let i = state.gridCells.length - 1; i >= 0; i--) {
        const res = checkCellEdge(state.gridCells[i]);
        if (res) return res;
      }
      return null;
    }

    // 找最近的内部竖边
    let bestV = null, bestVD = tolX;
    for (const c of state.gridCells) {
      if (ny < c.y - tolY || ny > c.y + c.h + tolY) continue;
      for (const edge of [c.x, c.x + c.w]) {
        if (edge <= eps || edge >= 1 - eps) continue;
        const d = Math.abs(nx - edge);
        if (d <= bestVD) { bestVD = d; bestV = edge; }
      }
    }
    // 找最近的内部横边
    let bestH = null, bestHD = tolY;
    for (const c of state.gridCells) {
      if (nx < c.x - tolX || nx > c.x + c.w + tolX) continue;
      for (const edge of [c.y, c.y + c.h]) {
        if (edge <= eps || edge >= 1 - eps) continue;
        const d = Math.abs(ny - edge);
        if (d <= bestHD) { bestHD = d; bestH = edge; }
      }
    }

    if (bestV === null && bestH === null) return null;

    // 收集与该边连续相连的左右/上下格（兼容 T 型交界，不会误拖远处无关格）
    const collectV = (pos) => {
      const candL = state.gridCells.filter((c) => Math.abs(c.x + c.w - pos) <= eps * 2);
      const candR = state.gridCells.filter((c) => Math.abs(c.x - pos) <= eps * 2);
      const all = [...candL, ...candR];
      if (!all.length) return null;
      let yMin = ny - tolY, yMax = ny + tolY;
      let changed = true;
      const picked = new Set();
      while (changed) {
        changed = false;
        for (const c of all) {
          if (picked.has(c)) continue;
          if (c.y <= yMax + eps && c.y + c.h >= yMin - eps) {
            picked.add(c);
            yMin = picked.size === 1 ? c.y : Math.min(yMin, c.y);
            yMax = picked.size === 1 ? c.y + c.h : Math.max(yMax, c.y + c.h);
            changed = true;
          }
        }
      }
      const leftCells = candL.filter((c) => picked.has(c));
      const rightCells = candR.filter((c) => picked.has(c));
      if (!leftCells.length && !rightCells.length) return null;
      return { leftCells, rightCells, span: [yMin, yMax] };
    };

    const collectH = (pos) => {
      const candT = state.gridCells.filter((c) => Math.abs(c.y + c.h - pos) <= eps * 2);
      const candB = state.gridCells.filter((c) => Math.abs(c.y - pos) <= eps * 2);
      const all = [...candT, ...candB];
      if (!all.length) return null;
      let xMin = nx - tolX, xMax = nx + tolX;
      let changed = true;
      const picked = new Set();
      while (changed) {
        changed = false;
        for (const c of all) {
          if (picked.has(c)) continue;
          if (c.x <= xMax + eps && c.x + c.w >= xMin - eps) {
            picked.add(c);
            xMin = picked.size === 1 ? c.x : Math.min(xMin, c.x);
            xMax = picked.size === 1 ? c.x + c.w : Math.max(xMax, c.x + c.w);
            changed = true;
          }
        }
      }
      const topCells = candT.filter((c) => picked.has(c));
      const botCells = candB.filter((c) => picked.has(c));
      if (!topCells.length && !botCells.length) return null;
      return { topCells, botCells, span: [xMin, xMax] };
    };

    const vInfo = bestV !== null ? collectV(bestV) : null;
    const hInfo = bestH !== null ? collectH(bestH) : null;
    if (!vInfo && !hInfo) return null;
    const cursor = vInfo && hInfo ? 'move' : (vInfo ? 'ew-resize' : 'ns-resize');
    return { single: false, vPos: bestV, hPos: bestH, vInfo, hInfo, cursor };
  }

  function renderSeamGuide(seam) {
    if (state.mode !== 'grid') return;
    if (!seam) {
      el.guidesLayer.innerHTML = '';
      return;
    }
    const inv = 1 / Math.max(0.05, state.zoom);
    const thick = (3 * inv).toFixed(2);
    const half = (1.5 * inv).toFixed(2);
    const parts = [];
    if (seam.vPos !== null && (seam.vInfo || seam.vSpan)) {
      const [y0, y1] = seam.vInfo ? seam.vInfo.span : seam.vSpan;
      parts.push(`<div class="col-seam-guide" style="left:calc(${seam.vPos * state.boardW}px - ${half}px);top:${y0 * state.boardH}px;width:${thick}px;height:${(y1 - y0) * state.boardH}px"></div>`);
    }
    if (seam.hPos !== null && (seam.hInfo || seam.hSpan)) {
      const [x0, x1] = seam.hInfo ? seam.hInfo.span : seam.hSpan;
      parts.push(`<div class="col-seam-guide" style="left:${x0 * state.boardW}px;top:calc(${seam.hPos * state.boardH}px - ${half}px);width:${(x1 - x0) * state.boardW}px;height:${thick}px"></div>`);
    }
    el.guidesLayer.style.width = `${state.boardW}px`;
    el.guidesLayer.style.height = `${state.boardH}px`;
    el.guidesLayer.innerHTML = parts.join('');
  }

  function hitTestGridCell(clientX, clientY) {
    if (state.mode !== 'grid' || !Number.isFinite(clientX) || !Number.isFinite(clientY)) return null;
    const vp = el.viewport.getBoundingClientRect();
    const bx = (clientX - vp.left - state.panX) / state.zoom;
    const by = (clientY - vp.top - state.panY) / state.zoom;
    if (bx < 0 || by < 0 || bx > state.boardW || by > state.boardH) return null;
    const nx = bx / state.boardW;
    const ny = by / state.boardH;
    for (const c of state.gridCells) {
      if (nx >= c.x && nx <= c.x + c.w && ny >= c.y && ny <= c.y + c.h) return c;
    }
    return null;
  }

  function applyGridTemplate(tplId, rects, { recordUndo = true } = {}) {
    if (recordUndo) pushUndo();
    const existing = state.gridCells.filter((c) => Boolean(c.assetId));
    const next = rects.map((r, i) => makeCell(r, existing[i] || null));
    state.gridCells = next;
    state.activeCellId = next[0]?.id ?? null;
    state.tplId = tplId;
    syncAll();
  }

  function splitActiveCell(axis) {
    const c = activeCell();
    if (!c) return;
    if (state.gridCells.length >= 24) {
      showToast('已达最大分格上限 (24 格)', '', { error: true });
      return;
    }
    pushUndo();
    const idx = state.gridCells.indexOf(c);
    let sibling;
    if (axis === 'h') {
      const half = c.w / 2;
      c.w = half;
      sibling = makeCell({ x: c.x + half, y: c.y, w: half, h: c.h });
    } else {
      const half = c.h / 2;
      c.h = half;
      sibling = makeCell({ x: c.x, y: c.y + half, w: c.w, h: half });
    }
    c.panX = 0;
    c.panY = 0;
    state.gridCells.splice(idx + 1, 0, sibling);
    state.activeCellId = sibling.id;
    state.tplId = 'custom';
    syncAll();
  }

  function addEdgeCell(side) {
    if (state.gridCells.length >= 24) {
      showToast('已达最大分格上限 (24 格)', '可先选中空格按 Delete 删除多余格子', { error: true });
      return;
    }
    pushUndo();
    if (side === 'right') {
      const minW = Math.min(...state.gridCells.map((c) => c.w));
      const approxCols = Math.max(1, Math.min(7, Math.round(1 / Math.max(0.1, minW))));
      const k = approxCols / (approxCols + 1);
      for (const c of state.gridCells) {
        c.x *= k;
        c.w *= k;
        c.panX *= k;
      }
      const added = makeCell({ x: k, y: 0, w: 1 - k, h: 1 });
      state.gridCells.push(added);
      state.activeCellId = added.id;
    } else {
      const minH = Math.min(...state.gridCells.map((c) => c.h));
      const approxRows = Math.max(1, Math.min(7, Math.round(1 / Math.max(0.1, minH))));
      const k = approxRows / (approxRows + 1);
      for (const c of state.gridCells) {
        c.y *= k;
        c.h *= k;
        c.panY *= k;
      }
      const added = makeCell({ x: 0, y: k, w: 1, h: 1 - k });
      state.gridCells.push(added);
      state.activeCellId = added.id;
    }
    state.tplId = 'custom';
    state.wholeSelected = false;
    state.cropRect = null;
    syncAll();
  }

  function coversInterval(list, startKey, sizeKey, t0, t1, eps) {
    if (!list.length) return false;
    const sorted = [...list].sort((a, b) => a[startKey] - b[startKey]);
    if (Math.abs(sorted[0][startKey] - t0) > eps) return false;
    let cur = t0;
    for (const item of sorted) {
      if (Math.abs(item[startKey] - cur) > eps) return false;
      cur = item[startKey] + item[sizeKey];
    }
    return Math.abs(cur - t1) <= eps;
  }

  function removeCellById(cellId) {
    if (state.gridCells.length <= 1) {
      showToast('至少保留 1 个格子');
      return;
    }
    const c = state.gridCells.find((o) => o.id === cellId) || activeCell();
    if (!c) return;
    const idxNum = state.gridCells.indexOf(c) + 1;
    const eps = 2e-3;
    const eq = (a, b) => Math.abs(a - b) < eps;
    pushUndo();
    const rest = state.gridCells.filter((o) => o.id !== c.id);
    const prevSizes = new Map(rest.map((o) => [o.id, { w: o.w, h: o.h }]));

    // 1. 单一相邻整边合并（优先左右，其次上下）
    const hSingle = rest.find((o) => eq(o.y, c.y) && eq(o.h, c.h) && (eq(o.x + o.w, c.x) || eq(c.x + c.w, o.x)));
    const vSingle = !hSingle && rest.find((o) => eq(o.x, c.x) && eq(o.w, c.w) && (eq(o.y + o.h, c.y) || eq(c.y + c.h, o.y)));
    if (hSingle) {
      hSingle.x = Math.min(hSingle.x, c.x);
      hSingle.w += c.w;
      state.gridCells = rest;
      state.activeCellId = hSingle.id;
    } else if (vSingle) {
      vSingle.y = Math.min(vSingle.y, c.y);
      vSingle.h += c.h;
      state.gridCells = rest;
      state.activeCellId = vSingle.id;
    } else {
      // 2. 多格拼接整边合并（如右侧/左侧有多个堆叠子格刚好覆盖 c 的高度）
      const leftSpan = rest.filter((o) => eq(o.x + o.w, c.x) && o.y >= c.y - eps && o.y + o.h <= c.y + c.h + eps);
      const rightSpan = rest.filter((o) => eq(o.x, c.x + c.w) && o.y >= c.y - eps && o.y + o.h <= c.y + c.h + eps);
      const topSpan = rest.filter((o) => eq(o.y + o.h, c.y) && o.x >= c.x - eps && o.x + o.w <= c.x + c.w + eps);
      const botSpan = rest.filter((o) => eq(o.y, c.y + c.h) && o.x >= c.x - eps && o.x + o.w <= c.x + c.w + eps);
      if (coversInterval(leftSpan, 'y', 'h', c.y, c.y + c.h, eps)) {
        for (const o of leftSpan) o.w += c.w;
        state.gridCells = rest;
        state.activeCellId = leftSpan[0].id;
      } else if (coversInterval(rightSpan, 'y', 'h', c.y, c.y + c.h, eps)) {
        for (const o of rightSpan) { o.x = c.x; o.w += c.w; }
        state.gridCells = rest;
        state.activeCellId = rightSpan[0].id;
      } else if (coversInterval(topSpan, 'x', 'w', c.x, c.x + c.w, eps)) {
        for (const o of topSpan) o.h += c.h;
        state.gridCells = rest;
        state.activeCellId = topSpan[0].id;
      } else if (coversInterval(botSpan, 'x', 'w', c.x, c.x + c.w, eps)) {
        for (const o of botSpan) { o.y = c.y; o.h += c.h; }
        state.gridCells = rest;
        state.activeCellId = botSpan[0].id;
      } else if (eq(c.y, 0) && eq(c.h, 1) && rest.every((o) => o.x + o.w <= c.x + eps || o.x >= c.x + c.w - eps)) {
        const k = 1 / (1 - c.w);
        for (const o of rest) {
          if (o.x >= c.x + c.w - eps) o.x -= c.w;
          o.x *= k; o.w *= k;
        }
        state.gridCells = rest;
        state.activeCellId = rest[Math.min(idxNum - 1, rest.length - 1)].id;
      } else if (eq(c.x, 0) && eq(c.w, 1) && rest.every((o) => o.y + o.h <= c.y + eps || o.y >= c.y + c.h - eps)) {
        const k = 1 / (1 - c.h);
        for (const o of rest) {
          if (o.y >= c.y + c.h - eps) o.y -= c.h;
          o.y *= k; o.h *= k;
        }
        state.gridCells = rest;
        state.activeCellId = rest[Math.min(idxNum - 1, rest.length - 1)].id;
      } else {
        // 3. 任意不规则单格：直接移除（保留其余格子原位与图片，用户也可继续拖边补齐）
        state.gridCells = rest;
        state.activeCellId = rest[Math.min(idxNum - 1, rest.length - 1)].id;
      }
    }
    for (const o of state.gridCells) {
      const p = prevSizes.get(o.id);
      if (!p) continue;
      if (p.w > 0 && Math.abs(o.w - p.w) > 1e-6 && o.panX) o.panX *= o.w / p.w;
      if (p.h > 0 && Math.abs(o.h - p.h) > 1e-6 && o.panY) o.panY *= o.h / p.h;
    }
    state.tplId = 'custom';
    syncAll();
    showToast(`已删除第 ${idxNum} 格`, '', { undoable: true });
  }

  function removeActiveCell() {
    const c = activeCell();
    if (c) removeCellById(c.id);
  }

  function clearActiveCell() {
    const c = activeCell();
    if (!c || !c.assetId) return;
    const idxNum = state.gridCells.indexOf(c) + 1;
    pushUndo();
    c.assetId = null;
    c.name = '';
    c.isVector = false;
    c.scale = 1;
    c.scaleX = 1;
    c.scaleY = 1;
    c.panX = 0;
    c.panY = 0;
    c.freeZoom = false;
    c.flipH = false;
    c.flipV = false;
    c.rot = 0;
    syncAll();
    showToast(`已清空第 ${idxNum} 格图片`, state.gridCells.length > 1 ? '再按一次 Delete 可删格' : '', { undoable: true });
  }

  function deleteOrClearActiveCell() {
    const c = activeCell();
    if (!c) return;
    if (c.assetId) clearActiveCell();
    else if (state.gridCells.length > 1) removeCellById(c.id);
  }

  function assignAssetToCell(cell, asset) {
    if (!cell || !asset) return;
    cell.assetId = asset.id;
    cell.name = asset.name;
    cell.isVector = asset.isVector;
    cell.scale = 1;
    cell.scaleX = 1;
    cell.scaleY = 1;
    cell.panX = 0;
    cell.panY = 0;
    cell.freeZoom = false;
    cell.flipH = false;
    cell.flipV = false;
    cell.rot = 0;
  }

  function placeAssetInGrid(asset, { targetCellId = null, recordUndo = true } = {}) {
    if (recordUndo) pushUndo();
    let target = targetCellId ? state.gridCells.find((c) => c.id === targetCellId) : activeCell();
    if (!target) target = state.gridCells[0];
    assignAssetToCell(target, asset);
    state.activeCellId = target.id;
    state.wholeSelected = false;
    state.cropRect = null;
    syncAll();
    return target;
  }

  function renderTemplateGrid() {
    if (!el.tplGrid) return;
    const list = GRID_TEMPLATES[state.tplCount] || [];
    if (el.tplMeta) el.tplMeta.textContent = `${state.tplCount} 格 · ${list.length} 套`;
    if (el.tplTabs) {
      for (const b of el.tplTabs.querySelectorAll('[data-tcount]')) {
        b.classList.toggle('on', Number(b.dataset.tcount) === state.tplCount);
      }
    }
    el.tplGrid.innerHTML = list
      .map(
        (t) => `<button class="key sm col-tpl-btn${state.tplId === t.id ? ' on' : ''}" data-tpl-id="${t.id}" title="${escapeHtml(t.name)}" type="button">${renderTemplateThumbSvg(t.rects)}</button>`
      )
      .join('');
  }

  function pushUndo() {
    state.undoStack.push(snapshotState());
    if (state.undoStack.length > 40) state.undoStack.shift();
    state.redoStack.length = 0;
    updateActionButtons();
  }

  function undo() {
    if (state.undoStack.length === 0) return;
    state.redoStack.push(snapshotState());
    applySnapshot(state.undoStack.pop());
    syncAll();
    showToast('已返回上一步', `可再撤销 ${state.undoStack.length} 步`);
  }

  function redo() {
    if (state.redoStack.length === 0) return;
    state.undoStack.push(snapshotState());
    applySnapshot(state.redoStack.pop());
    syncAll();
    showToast('已前进下一步', `还可重做 ${state.redoStack.length} 步`);
  }

  function selectedItems() {
    return state.items.filter((it) => state.selectedIds.has(it.id));
  }

  // ==================== 添加图片/矢量到画布 ====================
  function placeAsset(asset, { offsetIndex = 0, select = true, recordUndo = true, autoSizeFirst = true } = {}) {
    if (recordUndo) pushUndo();

    // 若画布原本是空的且还没手动改过尺寸，顺手把画布尺寸贴合第一张图（或合理比例）
    if (autoSizeFirst && state.items.length === 0) {
      const w = Math.min(8192, Math.max(256, Math.round(asset.width)));
      const h = Math.min(8192, Math.max(256, Math.round(asset.height)));
      state.boardW = w;
      state.boardH = h;
      state.presetKey = w === h ? '1:1' : '';
    }

    const availW = Math.max(64, state.boardW);
    const availH = Math.max(64, state.boardH);
    const fitScale = Math.min(availW / asset.width, availH / asset.height, 1);
    const ratio = state.items.length === 0 ? fitScale : Math.min(fitScale * 0.65, 1);
    const w = Math.max(32, Math.round(asset.width * ratio));
    const h = Math.max(32, Math.round(asset.height * ratio));
    const step = Math.round(Math.min(state.boardW, state.boardH) * 0.035);
    const cx = (state.boardW - w) / 2 + offsetIndex * step;
    const cy = (state.boardH - h) / 2 + offsetIndex * step;

    const item = {
      id: nextItemId++,
      assetId: asset.id,
      name: asset.name,
      isVector: asset.isVector,
      x: Math.round(Math.max(-w * 0.5, Math.min(state.boardW - w * 0.5, cx))),
      y: Math.round(Math.max(-h * 0.5, Math.min(state.boardH - h * 0.5, cy))),
      w,
      h,
      rot: 0,
      flipH: false,
      flipV: false,
      opacity: 1,
    };
    state.items.push(item);
    if (select) {
      state.selectedIds = new Set([item.id]);
    }
    syncAll();
    if (state.items.length === 1 && state.active) {
      requestAnimationFrame(() => fitCanvas());
    }
    return item;
  }

  async function addTraceDoc(doc, { asVector = false, recordUndo = true, autoSizeFirst = true, offsetIndex = 0, targetCellId = null } = {}) {
    if (!doc) return null;
    if (asVector && doc.traceModel) {
      const svgText = buildTraceDocSvg(doc);
      const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;
      const imgEl = await loadImage(dataUrl);
      const asset = registerAsset({
        name: `${doc.name.replace(/\.[^.]+$/, '')}.svg`,
        width: doc.width,
        height: doc.height,
        dataUrl,
        thumbUrl: dataUrl,
        imgEl,
        isVector: true,
        svgText,
        sourceKey: `trace-vec-${doc.id}`,
      });
      if (state.mode === 'grid') return placeAssetInGrid(asset, { targetCellId, recordUndo });
      return placeAsset(asset, { recordUndo, autoSizeFirst, offsetIndex });
    }
    const asset = registerAsset({
      name: doc.name,
      width: doc.width,
      height: doc.height,
      dataUrl: doc.dataUrl,
      thumbUrl: doc.thumbUrl || doc.dataUrl,
      imgEl: doc.imgEl,
      isVector: false,
      sourceKey: `trace-raw-${doc.id}`,
    });
    if (state.mode === 'grid') return placeAssetInGrid(asset, { targetCellId, recordUndo });
    return placeAsset(asset, { recordUndo, autoSizeFirst, offsetIndex });
  }

  async function importRawFiles(rawFiles, dropPoint = null) {
    if (!rawFiles?.length) return;
    // 在异步解码图片前锁定落点格子，避免解码期间画布移动导致偏格
    const initialHitCellId = (state.mode === 'grid' && dropPoint)
      ? (hitTestGridCell(dropPoint.x, dropPoint.y)?.id ?? null)
      : null;
    const assets = [];
    for (const rf of rawFiles) {
      const isSvg = /svg/i.test(rf.mime || '') || /\.svg$/i.test(rf.name || '');
      let dataUrl = rf.dataUrl;
      let svgText = '';
      if (isSvg) {
        if (rf.svgText) {
          svgText = rf.svgText;
        } else if (rf.base64) {
          svgText = decodeBase64Utf8(rf.base64);
        } else if (dataUrl?.startsWith('data:image/svg+xml;base64,')) {
          svgText = decodeBase64Utf8(dataUrl.split(',')[1]);
        }
        dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;
      } else if (!dataUrl && rf.base64) {
        const mime = rf.mime || guessMime(rf.name);
        dataUrl = `data:${mime};base64,${rf.base64}`;
      }
      try {
        const imgEl = await loadImage(dataUrl);
        let w = imgEl.naturalWidth || 800;
        let h = imgEl.naturalHeight || 800;
        if (isSvg && svgText) {
          const parsed = parseSvgSize(svgText);
          if (parsed.w > 0 && parsed.h > 0) {
            w = parsed.w;
            h = parsed.h;
          }
        }
        const asset = registerAsset({
          name: rf.name || `图片_${Date.now()}.png`,
          width: w,
          height: h,
          dataUrl,
          imgEl,
          isVector: isSvg,
          svgText,
        });
        state.localAssets.push(asset);
        assets.push(asset);
      } catch {
        showToast('图片无法加载', rf.name || '', { error: true });
      }
    }
    if (assets.length === 0) return;

    pushUndo();
    if (state.mode === 'grid') {
      const allEmpty = state.gridCells.every((c) => !c.assetId);
      if (allEmpty && assets.length > state.gridCells.length && assets.length <= 10) {
        const autoTpl = GRID_TEMPLATES[assets.length]?.[0];
        if (autoTpl) {
          state.gridCells = autoTpl.rects.map((r) => makeCell(r));
          state.tplId = autoTpl.id;
          state.tplCount = assets.length;
        }
      }
      const hitCell = (initialHitCellId !== null ? state.gridCells.find((c) => c.id === initialHitCellId) : null)
        || (dropPoint ? hitTestGridCell(dropPoint.x, dropPoint.y) : null);
      if (assets.length === 1) {
        const target = hitCell || activeCell() || state.gridCells[0];
        assignAssetToCell(target, assets[0]);
        state.activeCellId = target.id;
        const idx = state.gridCells.indexOf(target) + 1;
        syncAll();
        showToast(`已放入第 ${idx} 格`, `${assets[0].name} · 滚轮缩放 / 拖动取景`);
        return;
      }
      const startCell = hitCell || activeCell() || state.gridCells[0];
      const startIdx = Math.max(0, state.gridCells.indexOf(startCell));
      const order = [
        ...state.gridCells.slice(startIdx),
        ...state.gridCells.slice(0, startIdx),
      ];
      const targets = [
        order[0],
        ...order.slice(1).filter((c) => !c.assetId),
        ...order.slice(1).filter((c) => Boolean(c.assetId)),
      ];
      let placed = 0;
      for (let i = 0; i < assets.length && i < targets.length; i++) {
        assignAssetToCell(targets[i], assets[i]);
        state.activeCellId = targets[i].id;
        placed++;
      }
      syncAll();
      showToast(`已填入 ${placed} 个网格`, assets.length > placed ? `其余 ${assets.length - placed} 张已存入下方素材托盘` : '可拖动各格图片微调取景');
      return;
    }

    const wasEmpty = state.items.length === 0;
    state.selectedIds.clear();
    for (let i = 0; i < assets.length; i++) {
      const it = placeAsset(assets[i], {
        offsetIndex: i,
        select: false,
        recordUndo: false,
        autoSizeFirst: wasEmpty && i === 0 && assets.length === 1,
      });
      state.selectedIds.add(it.id);
    }
    // 一次拖入多张到空画布时，自动按横向或智能网格排好，立刻整洁美观
    if (wasEmpty && assets.length === 2) {
      layoutHorizontal({ recordUndo: false });
    } else if (wasEmpty && assets.length >= 3) {
      layoutGrid({ recordUndo: false });
    } else {
      syncAll();
      if (wasEmpty) requestAnimationFrame(() => fitCanvas());
    }
    showToast(`已添加 ${assets.length} 张素材到拼图`, assets.length > 1 ? '可继续自由拖动或点顶部一键排版' : assets[0].name);
  }

  async function importBrowserFiles(fileList, dropPoint = null) {
    const raw = [];
    for (const file of Array.from(fileList)) {
      const ok = file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|tiff?|svg)$/i.test(file.name);
      if (!ok) continue;
      if (/svg/i.test(file.type) || /\.svg$/i.test(file.name)) {
        const svgText = await file.text();
        raw.push({ name: file.name, mime: 'image/svg+xml', svgText });
      } else {
        const dataUrl = await readFileAsDataUrl(file);
        raw.push({ name: file.name || `粘贴图片_${Date.now()}.png`, mime: file.type || 'image/png', dataUrl });
      }
    }
    if (raw.length === 0) {
      showToast('未识别到图片或 SVG 文件', '', { error: true });
      return;
    }
    await importRawFiles(raw, dropPoint);
  }

  async function triggerOpenFiles() {
    if (!bridge.isNative()) {
      el.fileInput.value = '';
      el.fileInput.click();
      return;
    }
    const nativeFiles = await bridge.openFilesDialog({ allowSvg: true });
    if (nativeFiles !== null && nativeFiles.length > 0) {
      await importRawFiles(nativeFiles);
    }
  }

  // ==================== 快捷一键排版 ====================
  function layoutHorizontal({ recordUndo = true } = {}) {
    if (state.items.length === 0) return;
    if (recordUndo) pushUndo();
    const gap = Math.max(0, state.gap || 0);
    const targetH = Math.max(64, Math.round(state.items[0].h));
    let x = gap;
    for (const it of state.items) {
      const a = assetPool.get(it.assetId);
      const aspect = a ? a.width / a.height : it.w / Math.max(1, it.h);
      it.rot = 0;
      it.h = targetH;
      it.w = Math.max(16, Math.round(targetH * aspect));
      it.x = x;
      it.y = gap;
      x += it.w + gap;
    }
    state.boardW = Math.max(64, x);
    state.boardH = Math.max(64, targetH + gap * 2);
    state.presetKey = '';
    syncAll();
    requestAnimationFrame(() => fitCanvas());
  }

  function layoutVertical({ recordUndo = true } = {}) {
    if (state.items.length === 0) return;
    if (recordUndo) pushUndo();
    const gap = Math.max(0, state.gap || 0);
    const targetW = Math.max(64, Math.round(state.items[0].w));
    let y = gap;
    for (const it of state.items) {
      const a = assetPool.get(it.assetId);
      const aspect = a ? a.height / a.width : it.h / Math.max(1, it.w);
      it.rot = 0;
      it.w = targetW;
      it.h = Math.max(16, Math.round(targetW * aspect));
      it.x = gap;
      it.y = y;
      y += it.h + gap;
    }
    state.boardW = Math.max(64, targetW + gap * 2);
    state.boardH = Math.max(64, y);
    state.presetKey = '';
    syncAll();
    requestAnimationFrame(() => fitCanvas());
  }

  function layoutGrid({ recordUndo = true } = {}) {
    const n = state.items.length;
    if (n === 0) return;
    if (recordUndo) pushUndo();
    const gap = Math.max(0, state.gap || 0);
    const cols = Math.ceil(Math.sqrt(n));
    const rows = Math.ceil(n / cols);
    const ref = state.items[0];
    const cellW = Math.max(64, Math.round(ref.w));
    const cellH = Math.max(64, Math.round(ref.h));

    for (let i = 0; i < n; i++) {
      const it = state.items[i];
      const r = Math.floor(i / cols);
      const c = i % cols;
      const a = assetPool.get(it.assetId);
      const ar = a ? a.width / a.height : it.w / Math.max(1, it.h);
      let w = cellW;
      let h = Math.round(cellW / ar);
      if (h > cellH) {
        h = cellH;
        w = Math.round(cellH * ar);
      }
      it.rot = 0;
      it.w = w;
      it.h = h;
      it.x = Math.round(gap + c * (cellW + gap) + (cellW - w) / 2);
      it.y = Math.round(gap + r * (cellH + gap) + (cellH - h) / 2);
    }
    state.boardW = Math.max(64, cols * cellW + (cols + 1) * gap);
    state.boardH = Math.max(64, rows * cellH + (rows + 1) * gap);
    state.presetKey = '';
    syncAll();
    requestAnimationFrame(() => fitCanvas());
  }

  // 一键紧凑整理：按当前间距做 Apple Photos 风格等宽齐行紧凑排布
  function compactArrangeFree() {
    setAlignPopover(false);
    const sel = selectedItems();
    const useSubset = sel.length >= 2 && sel.length < state.items.length;
    const list = useSubset ? sel : state.items;
    if (list.length === 0) {
      showToast('画布暂无图片可整理');
      return;
    }
    pushUndo();
    const gap = Math.max(0, state.gap || 0);
    const n = list.length;
    const cols = n <= 2 ? n : (n <= 4 ? 2 : Math.ceil(Math.sqrt(n)));
    const rows = [];
    for (let i = 0; i < n; i += cols) rows.push(list.slice(i, i + cols));

    const aspectOf = (it) => {
      const a = assetPool.get(it.assetId);
      return a && a.height > 0 ? a.width / a.height : Math.max(0.2, it.w / Math.max(1, it.h));
    };

    const originX = useSubset ? Math.min(...list.map((it) => it.x)) : gap;
    const originY = useSubset ? Math.min(...list.map((it) => it.y)) : gap;
    const targetRowW = useSubset
      ? Math.max(240, Math.max(...list.map((it) => it.x + it.w)) - originX)
      : Math.max(360, state.boardW - gap * 2);

    let curY = originY;
    let prevRowH = Math.max(120, Math.round(targetRowW / Math.max(1, cols)));
    let maxRight = originX;

    for (let rIdx = 0; rIdx < rows.length; rIdx++) {
      const row = rows[rIdx];
      const sumAr = row.reduce((acc, it) => acc + aspectOf(it), 0);
      const usableW = Math.max(64, targetRowW - gap * (row.length - 1));
      let rowH = usableW / Math.max(0.1, sumAr);
      // 末行不满列时避免单张图被过度撑大
      if (rIdx > 0 && row.length < cols) {
        rowH = Math.min(rowH, prevRowH);
      }
      rowH = Math.max(48, Math.round(rowH));
      prevRowH = rowH;
      let curX = originX;
      for (const it of row) {
        const w = Math.max(24, Math.round(rowH * aspectOf(it)));
        it.rot = 0;
        it.x = curX;
        it.y = curY;
        it.w = w;
        it.h = rowH;
        curX += w + gap;
      }
      maxRight = Math.max(maxRight, curX - gap);
      curY += rowH + gap;
    }

    if (!useSubset) {
      state.boardW = Math.max(64, Math.round(maxRight + gap));
      state.boardH = Math.max(64, Math.round(curY));
      state.presetKey = '';
      state.wholeSelected = false;
    }
    syncAll();
    if (!useSubset) requestAnimationFrame(() => fitCanvas());
    showToast('已完成一键紧凑整理', `间距 ${gap}px · ${list.length} 张图片`, { undoable: true });
  }

  function distributeSelected(axis) {
    setAlignPopover(false);
    const sel = selectedItems();
    const list = sel.length >= 3 ? sel : (state.items.length >= 3 ? state.items : []);
    if (list.length < 3) {
      showToast('至少需要 3 张图片才能等距分布');
      return;
    }
    pushUndo();
    const entries = list.map((it) => {
      const b = itemAABB(it);
      return { it, b, cx: (b.minX + b.maxX) / 2, cy: (b.minY + b.maxY) / 2, bw: b.maxX - b.minX, bh: b.maxY - b.minY };
    });
    if (axis === 'h') {
      entries.sort((a, b) => a.cx - b.cx);
      const first = entries[0].b.minX;
      const last = entries[entries.length - 1].b.maxX;
      const totalW = entries.reduce((s, e) => s + e.bw, 0);
      const space = (last - first - totalW) / (entries.length - 1);
      let cur = first;
      for (const e of entries) {
        e.it.x = Math.round(e.it.x + (cur - e.b.minX));
        cur += e.bw + space;
      }
    } else {
      entries.sort((a, b) => a.cy - b.cy);
      const first = entries[0].b.minY;
      const last = entries[entries.length - 1].b.maxY;
      const totalH = entries.reduce((s, e) => s + e.bh, 0);
      const space = (last - first - totalH) / (entries.length - 1);
      let cur = first;
      for (const e of entries) {
        e.it.y = Math.round(e.it.y + (cur - e.b.minY));
        cur += e.bh + space;
      }
    }
    syncAll();
    showToast(axis === 'h' ? '已水平等距分布' : '已垂直等距分布', '', { undoable: true });
  }

  function matchSelectedSize(axis) {
    setAlignPopover(false);
    const sel = selectedItems();
    const list = sel.length >= 2 ? sel : (state.items.length >= 2 ? state.items : []);
    if (list.length < 2) {
      showToast('至少需要 2 张图片才能统一尺寸');
      return;
    }
    pushUndo();
    const ref = list[0];
    const targetW = Math.max(24, Math.round(ref.w));
    const targetH = Math.max(24, Math.round(ref.h));
    for (const it of list) {
      const a = assetPool.get(it.assetId);
      const ar = a && a.height > 0 ? a.width / a.height : it.w / Math.max(1, it.h);
      const cx = it.x + it.w / 2;
      const cy = it.y + it.h / 2;
      if (axis === 'w') {
        it.w = targetW;
        it.h = Math.max(16, Math.round(targetW / ar));
      } else {
        it.h = targetH;
        it.w = Math.max(16, Math.round(targetH * ar));
      }
      it.x = Math.round(cx - it.w / 2);
      it.y = Math.round(cy - it.h / 2);
    }
    syncAll();
    showToast(axis === 'w' ? `已统一宽度为 ${targetW}px` : `已统一高度为 ${targetH}px`, '', { undoable: true });
  }

  // 四方镜像无缝拼贴（非常适合木纹/包装底纹！）
  function layoutMirror2x2() {
    if (state.items.length === 0) return;
    pushUndo();
    const sel = selectedItems();
    const base = sel[0] || state.items[0];
    const w = Math.max(64, Math.round(base.w));
    const h = Math.max(64, Math.round(base.h));

    // 当只有 1 张或选中了单张时，基于该图生成 2×2 四方镜像
    if (state.items.length === 1 || sel.length === 1) {
      const mirrors = [
        { c: 0, r: 0, fh: false, fv: false },
        { c: 1, r: 0, fh: true, fv: false },
        { c: 0, r: 1, fh: false, fv: true },
        { c: 1, r: 1, fh: true, fv: true },
      ];
      const others = state.items.filter((it) => it.id !== base.id);
      const created = mirrors.map((m, idx) => {
        if (idx === 0) {
          base.x = 0;
          base.y = 0;
          base.w = w;
          base.h = h;
          base.rot = 0;
          base.flipH = false;
          base.flipV = false;
          return base;
        }
        return {
          ...base,
          id: nextItemId++,
          x: m.c * w,
          y: m.r * h,
          w,
          h,
          rot: 0,
          flipH: m.fh,
          flipV: m.fv,
        };
      });
      state.items = [...others, ...created];
      state.selectedIds = new Set(created.map((it) => it.id));
      state.boardW = w * 2;
      state.boardH = h * 2;
      state.presetKey = state.boardW === state.boardH ? '1:1' : '';
      syncAll();
      requestAnimationFrame(() => fitCanvas());
      showToast('已生成 2×2 四方镜像拼贴', `${state.boardW} × ${state.boardH} px`);
      return;
    }

    // 多张时按 2 列排布并给奇偶列/行加镜像
    const cols = 2;
    const rows = Math.ceil(state.items.length / 2);
    state.items.forEach((it, idx) => {
      const c = idx % 2;
      const r = Math.floor(idx / 2);
      it.x = c * w;
      it.y = r * h;
      it.w = w;
      it.h = h;
      it.rot = 0;
      it.flipH = c === 1;
      it.flipV = r % 2 === 1;
    });
    state.boardW = cols * w;
    state.boardH = rows * h;
    state.presetKey = '';
    syncAll();
    requestAnimationFrame(() => fitCanvas());
    showToast('已按 2×2 镜像排布');
  }

  function fitBoardToContent() {
    if (state.items.length === 0) return;
    pushUndo();
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const it of state.items) {
      const b = itemAABB(it);
      minX = Math.min(minX, b.minX);
      minY = Math.min(minY, b.minY);
      maxX = Math.max(maxX, b.maxX);
      maxY = Math.max(maxY, b.maxY);
    }
    const dx = -minX;
    const dy = -minY;
    for (const it of state.items) {
      it.x = Math.round(it.x + dx);
      it.y = Math.round(it.y + dy);
    }
    state.boardW = Math.max(64, Math.round(maxX - minX));
    state.boardH = Math.max(64, Math.round(maxY - minY));
    state.presetKey = '';
    syncAll();
    requestAnimationFrame(() => fitCanvas());
    showToast('画布已贴合内容边界', `${state.boardW} × ${state.boardH} px`);
  }

  function alignSelected(mode) {
    const sel = selectedItems();
    const list = sel.length > 0 ? sel : (state.items.length > 0 ? state.items : []);
    if (list.length === 0) return;
    pushUndo();
    let minX = 0;
    let minY = 0;
    let maxX = state.boardW;
    let maxY = state.boardH;

    const boxes = list.map((it) => ({ it, b: itemAABB(it) }));
    if (list.length >= 2) {
      minX = Math.min(...boxes.map((x) => x.b.minX));
      minY = Math.min(...boxes.map((x) => x.b.minY));
      maxX = Math.max(...boxes.map((x) => x.b.maxX));
      maxY = Math.max(...boxes.map((x) => x.b.maxY));
    }
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;

    for (const { it, b } of boxes) {
      const bcx = (b.minX + b.maxX) / 2;
      const bcy = (b.minY + b.maxY) / 2;
      if (mode === 'left') it.x = Math.round(it.x + (minX - b.minX));
      else if (mode === 'centerX') it.x = Math.round(it.x + (cx - bcx));
      else if (mode === 'right') it.x = Math.round(it.x + (maxX - b.maxX));
      else if (mode === 'top') it.y = Math.round(it.y + (minY - b.minY));
      else if (mode === 'centerY') it.y = Math.round(it.y + (cy - bcy));
      else if (mode === 'bottom') it.y = Math.round(it.y + (maxY - b.maxY));
    }
    syncAll();
  }

  // ==================== 图层变换操作 ====================
  function duplicateSelected() {
    const list = selectedItems();
    if (list.length === 0) return;
    pushUndo();
    const off = Math.max(16, Math.round(Math.min(state.boardW, state.boardH) * 0.03));
    const added = list.map((it) => ({
      ...it,
      id: nextItemId++,
      x: Math.round(it.x + off),
      y: Math.round(it.y + off),
    }));
    state.items.push(...added);
    state.selectedIds = new Set(added.map((a) => a.id));
    syncAll();
  }

  function deleteSelected() {
    if (state.selectedIds.size === 0) return;
    const count = state.selectedIds.size;
    pushUndo();
    state.items = state.items.filter((it) => !state.selectedIds.has(it.id));
    state.selectedIds.clear();
    syncAll();
    showToast(`已删除 ${count} 个图层`, '按 ⌘Z 可撤销');
  }

  function flipSelected(axis) {
    if (state.mode === 'grid') {
      if (state.wholeSelected) return;
      const c = activeCell();
      if (!c?.assetId) return;
      pushUndo();
      if (axis === 'h') c.flipH = !c.flipH;
      else c.flipV = !c.flipV;
      c.rot = normalizeDeg(-(c.rot || 0));
      syncAll();
      return;
    }
    const list = selectedItems();
    if (list.length === 0) return;
    pushUndo();
    for (const it of list) {
      if (axis === 'h') it.flipH = !it.flipH;
      else it.flipV = !it.flipV;
      it.rot = normalizeDeg(-(it.rot || 0));
    }
    syncAll();
  }

  function rotateSelectedBy(deltaDeg) {
    if (state.mode === 'grid') {
      if (state.wholeSelected) return;
      const c = activeCell();
      if (!c?.assetId) return;
      pushUndo();
      c.rot = normalizeDeg((c.rot || 0) + deltaDeg);
      syncAll();
      return;
    }
    const list = selectedItems();
    if (list.length === 0) return;
    pushUndo();
    for (const it of list) {
      it.rot = normalizeDeg((it.rot || 0) + deltaDeg);
    }
    syncAll();
  }

  function rotateSelected90() {
    rotateSelectedBy(90);
  }

  function fillSelectedToBoard() {
    const list = selectedItems();
    if (list.length === 0) return;
    pushUndo();
    const aw = Math.max(32, state.boardW);
    const ah = Math.max(32, state.boardH);
    for (const it of list) {
      const a = assetPool.get(it.assetId);
      const ar = a ? a.width / a.height : it.w / Math.max(1, it.h);
      const scale = Math.min(aw / ar, ah);
      it.rot = 0;
      it.w = Math.round(scale * ar);
      it.h = Math.round(scale);
      it.x = Math.round((state.boardW - it.w) / 2);
      it.y = Math.round((state.boardH - it.h) / 2);
    }
    syncAll();
  }

  function reorderSelected(dir) {
    if (state.selectedIds.size === 0 || state.items.length < 2) return;
    const selSet = state.selectedIds;
    let next = state.items.slice();
    if (dir === 'top') {
      next = [...state.items.filter((it) => !selSet.has(it.id)), ...state.items.filter((it) => selSet.has(it.id))];
    } else if (dir === 'bot') {
      next = [...state.items.filter((it) => selSet.has(it.id)), ...state.items.filter((it) => !selSet.has(it.id))];
    } else if (dir === 'up') {
      for (let i = next.length - 2; i >= 0; i--) {
        if (selSet.has(next[i].id) && !selSet.has(next[i + 1].id)) {
          [next[i], next[i + 1]] = [next[i + 1], next[i]];
        }
      }
    } else if (dir === 'down') {
      for (let i = 1; i < next.length; i++) {
        if (selSet.has(next[i].id) && !selSet.has(next[i - 1].id)) {
          [next[i - 1], next[i]] = [next[i], next[i - 1]];
        }
      }
    }
    if (!next.some((it, i) => it.id !== state.items[i].id)) return;
    pushUndo();
    state.items = next;
    syncAll();
  }

  // ==================== 智能磁吸计算 ====================
  function computeSnap(movingRect, ignoreIds) {
    if (!state.snap) return { dx: 0, dy: 0, guides: [] };
    const thresh = Math.max(4, 9 / state.zoom);

    const xTargets = [0, state.boardW / 2, state.boardW];
    const yTargets = [0, state.boardH / 2, state.boardH];

    for (const o of state.items) {
      if (ignoreIds.has(o.id)) continue;
      xTargets.push(o.x, o.x + o.w / 2, o.x + o.w);
      yTargets.push(o.y, o.y + o.h / 2, o.y + o.h);
    }

    const mX = [movingRect.x, movingRect.x + movingRect.w / 2, movingRect.x + movingRect.w];
    const mY = [movingRect.y, movingRect.y + movingRect.h / 2, movingRect.y + movingRect.h];

    let bestDx = 0, bestXDist = thresh + 1, snapXLine = null;
    for (const px of mX) {
      for (const tx of xTargets) {
        const d = Math.abs(tx - px);
        if (d < bestXDist) {
          bestXDist = d;
          bestDx = tx - px;
          snapXLine = tx;
        }
      }
    }

    let bestDy = 0, bestYDist = thresh + 1, snapYLine = null;
    for (const py of mY) {
      for (const ty of yTargets) {
        const d = Math.abs(ty - py);
        if (d < bestYDist) {
          bestYDist = d;
          bestDy = ty - py;
          snapYLine = ty;
        }
      }
    }

    const guides = [];
    if (snapXLine !== null && bestXDist <= thresh) guides.push({ axis: 'v', pos: snapXLine });
    if (snapYLine !== null && bestYDist <= thresh) guides.push({ axis: 'h', pos: snapYLine });
    return {
      dx: bestXDist <= thresh ? bestDx : 0,
      dy: bestYDist <= thresh ? bestDy : 0,
      guides,
    };
  }

  function renderGuides(guides = []) {
    if (guides.length === 0) {
      el.guidesLayer.innerHTML = '';
      return;
    }
    const inv = 1 / Math.max(0.03, state.zoom);
    const thick = (1.5 * inv).toFixed(2);
    el.guidesLayer.style.width = `${state.boardW}px`;
    el.guidesLayer.style.height = `${state.boardH}px`;
    el.guidesLayer.innerHTML = guides
      .map((g) =>
        g.axis === 'v'
          ? `<div class="col-guide v" style="left:${g.pos}px;width:${thick}px"></div>`
          : `<div class="col-guide h" style="top:${g.pos}px;height:${thick}px"></div>`
      )
      .join('');
  }

  // ==================== 渲染画布与面板 ====================
  function renderBoard() {
    el.board.style.width = `${state.boardW}px`;
    el.board.style.height = `${state.boardH}px`;
    el.guidesLayer.style.width = `${state.boardW}px`;
    el.guidesLayer.style.height = `${state.boardH}px`;
    el.selectionLayer.style.width = `${state.boardW}px`;
    el.selectionLayer.style.height = `${state.boardH}px`;

    const isTrans = state.bg === 'transparent';
    el.board.classList.toggle('is-transparent', isTrans);
    el.board.classList.toggle('is-dark-board', !isTrans && isDarkHex(state.bg));
    el.board.style.backgroundColor = isTrans ? '#ffffff' : state.bg;
    el.board.classList.remove('bg-white');

    if (state.mode === 'grid') {
      renderGridBoard();
      renderSelectionOverlay();
      return;
    }

    const sm = boardShadowMetrics();
    el.itemsLayer.style.setProperty('--col-shadow-y', `${sm.y1}px`);
    el.itemsLayer.style.setProperty('--col-shadow-blur', `${sm.blur1}px`);
    el.itemsLayer.style.setProperty('--col-shadow-y2', `${sm.y2}px`);
    el.itemsLayer.style.setProperty('--col-shadow-blur2', `${sm.blur2}px`);

    const empty = state.items.length === 0;
    el.boardEmpty.classList.toggle('hidden', !empty);
    const traceDocs = getTraceDocs();
    el.btnImportAllTrace.classList.toggle('hidden', traceDocs.length === 0);
    if (traceDocs.length > 0) {
      el.btnImportAllTrace.textContent = `一键引入描摹队列 (${traceDocs.length})`;
    }

    // 渲染所有拼图图层
    const frag = document.createDocumentFragment();
    for (const it of state.items) {
      const a = assetPool.get(it.assetId);
      if (!a) continue;
      const node = document.createElement('div');
      node.className = `col-item${state.shadow ? ' with-shadow' : ''}`;
      node.dataset.itemId = String(it.id);
      node.style.left = `${it.x}px`;
      node.style.top = `${it.y}px`;
      node.style.width = `${it.w}px`;
      node.style.height = `${it.h}px`;
      node.style.opacity = String(it.opacity);
      node.style.transform = `rotate(${it.rot}deg)`;

      const inner = document.createElement('div');
      inner.className = 'col-item-inner';
      const rPx = itemRadiusPx(it);
      inner.style.borderRadius = `${rPx}px`;

      const img = document.createElement('img');
      img.src = a.dataUrl;
      img.alt = it.name;
      img.draggable = false;
      if (rPx > 0) img.style.borderRadius = `${rPx}px`;
      const sx = it.flipH ? -1 : 1;
      const sy = it.flipV ? -1 : 1;
      if (sx !== 1 || sy !== 1) {
        img.style.transform = `scale(${sx}, ${sy})`;
      }
      inner.appendChild(img);
      node.appendChild(inner);
      frag.appendChild(node);
    }
    el.itemsLayer.innerHTML = '';
    el.itemsLayer.appendChild(frag);

    renderSelectionOverlay();
    syncBoardEmptyScale();
  }

  function renderGridBoard() {
    if (!el.gridLayer) return;
    const inv = 1 / Math.max(0.06, state.zoom);
    el.gridLayer.style.setProperty('--grid-bw', `${(1.1 * inv).toFixed(2)}px`);
    el.gridLayer.style.setProperty('--grid-abw', `${(2.3 * inv).toFixed(2)}px`);

    const frag = document.createDocumentFragment();
    state.gridCells.forEach((c, idx) => {
      const cellEl = document.createElement('div');
      const isAct = !state.wholeSelected && !state.cropRect && c.id === state.activeCellId;
      const isDrop = c.id === state.hoverDropCellId;
      const a = c.assetId ? assetPool.get(c.assetId) : null;
      cellEl.className = `col-grid-cell${isAct ? ' active' : ''}${isDrop ? ' drop-target' : ''}${a ? ' has-img' : ''}`;
      cellEl.dataset.cellId = String(c.id);
      const cx = c.x * state.boardW;
      const cy = c.y * state.boardH;
      const cw = c.w * state.boardW;
      const ch = c.h * state.boardH;
      cellEl.style.left = `${cx}px`;
      cellEl.style.top = `${cy}px`;
      cellEl.style.width = `${cw}px`;
      cellEl.style.height = `${ch}px`;

      if (a) {
        const r = computeCellImageRect(c, a, state.boardW, state.boardH);
        const img = document.createElement('img');
        img.src = a.dataUrl;
        img.alt = c.name;
        img.draggable = false;
        img.style.left = `${r.ix}px`;
        img.style.top = `${r.iy}px`;
        img.style.width = `${r.iw}px`;
        img.style.height = `${r.ih}px`;
        const tfs = [];
        if (c.rot) tfs.push(`rotate(${c.rot}deg)`);
        if (c.flipH || c.flipV) tfs.push(`scale(${c.flipH ? -1 : 1}, ${c.flipV ? -1 : 1})`);
        if (tfs.length) img.style.transform = tfs.join(' ');
        cellEl.appendChild(img);
      } else {
        const ph = document.createElement('div');
        ph.className = 'col-grid-placeholder';
        const showLong = cw * state.zoom > 155;
        ph.textContent = showLong ? `第 ${idx + 1} 格 · 双击选图或拖入` : `第 ${idx + 1} 格`;
        ph.style.transform = `translate(-50%, -50%) scale(${inv.toFixed(3)})`;
        cellEl.appendChild(ph);
      }
      if (state.gridCells.length > 1) {
        const del = document.createElement('button');
        del.className = 'col-cell-del';
        del.type = 'button';
        del.dataset.delCell = String(c.id);
        del.title = `删除第 ${idx + 1} 格`;
        del.textContent = '×';
        del.style.transform = `scale(${inv.toFixed(3)})`;
        cellEl.appendChild(del);
      }
      frag.appendChild(cellEl);
    });
    el.gridLayer.innerHTML = '';
    el.gridLayer.appendChild(frag);
  }

  function syncGridChromeScale() {
    if (state.mode !== 'grid' || !el.gridLayer) return;
    const inv = 1 / Math.max(0.06, state.zoom);
    el.gridLayer.style.setProperty('--grid-bw', `${(1.1 * inv).toFixed(2)}px`);
    el.gridLayer.style.setProperty('--grid-abw', `${(2.3 * inv).toFixed(2)}px`);
    for (const ph of el.gridLayer.querySelectorAll('.col-grid-placeholder')) {
      const cellEl = ph.parentElement;
      const cw = parseFloat(cellEl?.style.width) || 0;
      const cid = Number(cellEl?.dataset.cellId);
      const idx = state.gridCells.findIndex((c) => c.id === cid);
      if (idx >= 0) {
        ph.textContent = cw * state.zoom > 155 ? `第 ${idx + 1} 格 · 双击选图或拖入` : `第 ${idx + 1} 格`;
      }
      ph.style.transform = `translate(-50%, -50%) scale(${inv.toFixed(3)})`;
    }
    for (const del of el.gridLayer.querySelectorAll('.col-cell-del')) {
      del.style.transform = `scale(${inv.toFixed(3)})`;
    }
  }

  function renderLayerList() {
    if (!el.layerList) return;
    const n = state.items.length;
    if (el.layerCount) el.layerCount.textContent = `${n} 项`;
    if (n === 0) {
      el.layerList.innerHTML = `<div class="col-layer-empty">暂无图片，拖入、粘贴或点下方素材放入</div>`;
      return;
    }
    const rowsHtml = [];
    for (let i = n - 1; i >= 0; i--) {
      const it = state.items[i];
      const a = assetPool.get(it.assetId);
      const sel = state.selectedIds.has(it.id) ? ' sel' : '';
      const orderNum = n - i;
      rowsHtml.push(`
        <div class="col-layer-row${sel}" data-layer-id="${it.id}" draggable="true" title="点击选中 · 拖动调整前后层级">
          <span class="col-layer-grip">⋮⋮</span>
          <img class="col-layer-thumb" src="${a?.thumbUrl || a?.dataUrl || ''}" alt="" draggable="false" />
          <span class="col-layer-name">${escapeHtml(it.name)}</span>
          <span class="col-layer-idx">#${orderNum}</span>
          <button class="col-layer-del" data-layer-del="${it.id}" type="button" title="移除此图片">×</button>
        </div>
      `);
    }
    el.layerList.innerHTML = rowsHtml.join('');
  }

  function syncBoardEmptyScale() {
    if (state.items.length > 0) return;
    const inv = 1 / Math.max(0.06, state.zoom);
    el.boardEmpty.style.transform = `scale(${inv.toFixed(3)})`;
    el.boardEmpty.style.transformOrigin = 'center center';
  }

  function renderSelectionOverlay() {
    const inv = 1 / Math.max(0.04, state.zoom);
    const bw = (1.6 * inv).toFixed(2);
    const hs = (9.5 * inv).toFixed(2);
    const hbw = (1.7 * inv).toFixed(2);
    const stemH = (22 * inv).toFixed(2);
    const rotSize = (11.5 * inv).toFixed(2);

    // 交互式整体裁切框（网格与自由模式共用）
    if (state.cropRect) {
      const cr = state.cropRect;
      const W = state.boardW;
      const H = state.boardH;
      const rx = Math.max(0, Math.min(W, cr.x));
      const ry = Math.max(0, Math.min(H, cr.y));
      const rw = Math.max(1, Math.min(W - rx, cr.w));
      const rh = Math.max(1, Math.min(H - ry, cr.h));
      const chs = (11 * inv).toFixed(2);
      const cropHandles = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']
        .map((h) => `<div class="col-handle ${h}" data-crop="${h}" style="width:${chs}px;height:${chs}px;border-width:${hbw}px;border-radius:${(2.5 * inv).toFixed(2)}px"></div>`)
        .join('');
      const hasContent = hasExportableContent();
      const placeBarInside = (H - (ry + rh)) < 56 * inv;
      const barTransform = placeBarInside
        ? `transform:translate(-50%, -${(10 * inv).toFixed(1)}px) scale(${inv.toFixed(3)});transform-origin:bottom center`
        : `transform:translate(-50%, calc(100% + ${(10 * inv).toFixed(1)}px)) scale(${inv.toFixed(3)});transform-origin:top center`;
      el.selectionLayer.innerHTML = `
        <div class="col-crop-scrim" style="left:0;top:0;width:${W}px;height:${ry}px"></div>
        <div class="col-crop-scrim" style="left:0;top:${ry + rh}px;width:${W}px;height:${Math.max(0, H - ry - rh)}px"></div>
        <div class="col-crop-scrim" style="left:0;top:${ry}px;width:${rx}px;height:${rh}px"></div>
        <div class="col-crop-scrim" style="left:${rx + rw}px;top:${ry}px;width:${Math.max(0, W - rx - rw)}px;height:${rh}px"></div>
        <div class="col-crop-box" data-crop="move" style="left:${rx}px;top:${ry}px;width:${rw}px;height:${rh}px;border-width:${(2.2 * inv).toFixed(2)}px">
          <div class="col-crop-grid"></div>
          ${cropHandles}
          <div class="col-crop-bar" style="${barTransform}">
            <span class="col-crop-dim">${Math.round(rw)} × ${Math.round(rh)} px</span>
            ${hasContent ? '<button class="col-crop-btn" data-crop-act="trim" type="button" title="自动裁去四周空白/透明区域">去留白</button>' : ''}
            <button class="col-crop-btn primary" data-crop-act="apply" type="button">应用裁切</button>
            <button class="col-crop-btn" data-crop-act="cancel" type="button">取消</button>
          </div>
        </div>
      `;
      return;
    }

    if (state.mode === 'grid') {
      if (state.wholeSelected) {
        el.selectionLayer.innerHTML = `
          <div class="col-whole-box" style="border-width:${(2.6 * inv).toFixed(2)}px">
            <div class="col-whole-pill" style="transform:translate(-50%, ${(10 * inv).toFixed(1)}px) scale(${inv.toFixed(3)});transform-origin:top center">已选整体画布 · 左侧可旋转 / 镜像 / 裁切</div>
          </div>
        `;
        return;
      }
      const ac = activeCell();
      const a = ac?.assetId ? assetPool.get(ac.assetId) : null;
      if (!ac || !a || !ac.freeZoom) {
        el.selectionLayer.innerHTML = '';
        return;
      }
      const r = computeCellImageRect(ac, a, state.boardW, state.boardH);
      const handles = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']
        .map((h) => `<div class="col-handle ${h}" data-ghandle="${h}" style="width:${hs}px;height:${hs}px;border-width:${hbw}px;border-radius:${(2 * inv).toFixed(2)}px"></div>`)
        .join('');
      const px = Math.round((ac.scaleX ?? ac.scale ?? 1) * 100);
      const py = Math.round((ac.scaleY ?? ac.scale ?? 1) * 100);
      const rot = Math.round((ac.rot || 0) * 10) / 10;
      const scaleTag = px === py ? `自由缩放 ${px}%` : `自由缩放 ${px}% × ${py}%`;
      const tag = Math.abs(rot) > 0.05 ? `${scaleTag} · ${rot}°` : scaleTag;
      el.selectionLayer.innerHTML = `
        <div class="col-sel-box" style="left:${r.cx + r.ix}px;top:${r.cy + r.iy}px;width:${r.iw}px;height:${r.ih}px;transform:rotate(${ac.rot || 0}deg);border-width:${bw}px;border-style:dashed">
          ${handles}
          <div class="col-rot-stem" style="width:${(1.5 * inv).toFixed(2)}px;height:${stemH}px"></div>
          <div class="col-rot-handle" data-ghandle="rot" title="拖动随意旋转（按住 Shift 15° 吸附）" style="top:-${stemH}px;width:${rotSize}px;height:${rotSize}px;border-width:${hbw}px"></div>
          <div class="col-size-pill" style="transform:translate(-50%, calc(100% + ${(7 * inv).toFixed(1)}px)) scale(${inv.toFixed(3)});transform-origin:top center">${tag}</div>
        </div>
      `;
      return;
    }

    const sel = selectedItems();
    const wholeFrame = state.wholeSelected
      ? `<div class="col-whole-box" style="border-width:${(2.4 * inv).toFixed(2)}px"></div>`
      : '';
    if (sel.length === 0) {
      el.selectionLayer.innerHTML = wholeFrame;
      return;
    }

    if (sel.length === 1 && !state.wholeSelected) {
      const it = sel[0];
      const handles = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']
        .map((h) => `<div class="col-handle ${h}" data-handle="${h}" style="width:${hs}px;height:${hs}px;border-width:${hbw}px;border-radius:${(2 * inv).toFixed(2)}px"></div>`)
        .join('');
      const pillText = it.rot !== 0 ? `${Math.round(it.w)} × ${Math.round(it.h)} · ${Math.round(it.rot)}°` : `${Math.round(it.w)} × ${Math.round(it.h)} px`;
      el.selectionLayer.innerHTML = `
        <div class="col-sel-box" style="left:${it.x}px;top:${it.y}px;width:${it.w}px;height:${it.h}px;transform:rotate(${it.rot}deg);border-width:${bw}px">
          ${handles}
          <div class="col-rot-stem" style="width:${(1.5 * inv).toFixed(2)}px;height:${stemH}px"></div>
          <div class="col-rot-handle" data-handle="rot" title="拖动旋转（按住 Shift 15° 吸附）" style="top:-${stemH}px;width:${rotSize}px;height:${rotSize}px;border-width:${hbw}px"></div>
          <div class="col-size-pill" style="transform:translate(-50%, calc(100% + ${(7 * inv).toFixed(1)}px)) scale(${inv.toFixed(3)});transform-origin:top center">${pillText}</div>
        </div>
      `;
    } else {
      el.selectionLayer.innerHTML = wholeFrame + sel
        .map((it) => `<div class="col-sel-box multi" style="left:${it.x}px;top:${it.y}px;width:${it.w}px;height:${it.h}px;transform:rotate(${it.rot}deg);border-width:${bw}px"></div>`)
        .join('');
    }
  }

  function updateTrayScrollBtns() {
    if (!el.trayList) return;
    const maxScroll = Math.max(0, el.trayList.scrollWidth - el.trayList.clientWidth);
    const hasOverflow = maxScroll > 2;
    if (el.trayPrev) {
      el.trayPrev.classList.toggle('hidden', !hasOverflow);
      el.trayPrev.disabled = el.trayList.scrollLeft <= 1;
    }
    if (el.trayNext) {
      el.trayNext.classList.toggle('hidden', !hasOverflow);
      el.trayNext.disabled = el.trayList.scrollLeft >= maxScroll - 1;
    }
  }

  function renderTray() {
    const traceDocs = getTraceDocs();
    const totalCount = traceDocs.length + state.localAssets.length;
    el.trayCountBadge.textContent = String(totalCount);
    el.btnTrayToggle.classList.toggle('pressed', state.trayOpen);
    el.trayDock.classList.toggle('hidden', !state.trayOpen);
    el.viewport.classList.toggle('dock-open', state.trayOpen);
    el.traySummary.textContent = totalCount > 0 ? `${totalCount} 张` : '点 + 加图';

    if (!state.trayOpen) return;
    const prevScroll = el.trayList.scrollLeft;
    if (totalCount === 0) {
      el.trayList.innerHTML = `<span style="font-size:11px;color:var(--ink-3);padding-left:6px">${escapeHtml(formatPlatformText('暂无素材 · 拖入、⌘V 粘贴或点左侧 + 添加'))}</span>`;
      updateTrayScrollBtns();
      return;
    }

    // 极简满格预览图卡片（去掉冗余文字说明；点击或拖入网格放入，带矢量结果时右下角悬浮小 SVG 徽章）
    const cards = [];
    for (const d of traceDocs) {
      const hasVec = Boolean(d.traceModel);
      cards.push(`
        <div class="tthumb" data-add-trace="${d.id}" data-kind="raw" title="${escapeHtml(d.name)} (${d.width}×${d.height}) · 点击或拖入目标格">
          <img src="${d.thumbUrl || d.dataUrl}" alt="${escapeHtml(d.name)}" draggable="false" />
          ${hasVec ? `<button class="tthumb-svg" data-add-trace="${d.id}" data-kind="vec" type="button" title="点击或拖入真矢量 SVG">SVG</button>` : ''}
        </div>
      `);
    }
    for (const a of state.localAssets) {
      cards.push(`
        <div class="tthumb" data-add-local="${a.id}" title="${escapeHtml(a.name)} (${Math.round(a.width)}×${Math.round(a.height)}) · 点击或拖入目标格">
          <img src="${a.thumbUrl || a.dataUrl}" alt="${escapeHtml(a.name)}" draggable="false" />
          ${a.isVector ? `<span class="tthumb-svg" style="pointer-events:none">SVG</span>` : ''}
        </div>
      `);
    }
    el.trayList.innerHTML = cards.join('');
    el.trayList.scrollLeft = prevScroll;
    requestAnimationFrame(updateTrayScrollBtns);
  }

  function syncInspector() {
    el.inpBoardW.value = String(Math.round(state.boardW));
    el.inpBoardH.value = String(Math.round(state.boardH));
    const wMm = ((state.boardW / 300) * 25.4).toFixed(1);
    const hMm = ((state.boardH / 300) * 25.4).toFixed(1);
    el.boardMmMeta.textContent = `${wMm} × ${hMm} mm`;

    for (const b of el.canvasPresets.querySelectorAll('.kbtn')) {
      b.classList.toggle('on', b.dataset.cp === state.presetKey);
    }
    for (const d of el.bgPicker.querySelectorAll('.bg-dot[data-cbg]')) {
      d.classList.toggle('on', d.dataset.cbg === state.bg);
    }
    if (state.bg.startsWith('#')) el.inpBgColor.value = state.bg;

    if (el.inpGap) {
      el.inpGap.value = String(state.gap);
      if (el.valGap) el.valGap.textContent = `${state.gap}px`;
    }
    el.inpRadius.value = String(state.radius);
    el.valRadius.textContent = `${state.radius}%`;
    setToggle(el.togShadow, state.shadow);
    el.btnSnap.classList.toggle('pressed', state.snap);

    // 网格拼图专属检查器
    if (state.mode === 'grid') {
      const total = state.gridCells.length;
      const filled = state.gridCells.filter((c) => Boolean(c.assetId)).length;
      const isCropping = Boolean(state.cropRect);
      const isWhole = state.wholeSelected || isCropping;
      const ac = isWhole ? null : activeCell();
      const acIdx = ac ? state.gridCells.indexOf(ac) + 1 : 0;
      if (el.gridCountMeta) el.gridCountMeta.textContent = `${total} 格`;
      el.gridLR?.classList.toggle('on', state.tplId === '2-lr');
      el.gridTB?.classList.toggle('on', state.tplId === '2-tb');
      if (el.gridSplitLR) el.gridSplitLR.disabled = isWhole;
      if (el.gridSplitTB) el.gridSplitTB.disabled = isWhole;
      if (el.cellLabel) {
        if (isCropping) {
          el.cellLabel.textContent = '裁切整体画布 · 回车应用';
        } else if (isWhole) {
          el.cellLabel.textContent = '已选整体画布 · 点单格编辑';
        } else {
          const nm = ac?.assetId ? ac.name.slice(0, 14) : '空';
          el.cellLabel.textContent = `第 ${acIdx} 格 · ${nm}`;
        }
      }
      el.gridRemoveCell?.classList.toggle('hidden', isWhole || total <= 1);
      if (el.cellFreeZoom) {
        el.cellFreeZoom.disabled = isWhole;
        el.cellFreeZoom.classList.toggle('on', Boolean(ac?.freeZoom));
      }
      if (el.cellClear) el.cellClear.disabled = !ac?.assetId;
      if (el.cellRotL90) el.cellRotL90.disabled = !ac?.assetId;
      if (el.cellRotR90) el.cellRotR90.disabled = !ac?.assetId;
      if (el.cellFlipH) el.cellFlipH.disabled = !ac?.assetId;
      if (el.cellFlipV) el.cellFlipV.disabled = !ac?.assetId;
      if (el.cellFitGrp) {
        for (const b of el.cellFitGrp.querySelectorAll('[data-gfit]')) {
          b.disabled = isWhole;
          b.classList.toggle('on', Boolean(ac && !ac.freeZoom && b.dataset.gfit === ac.fit));
        }
      }
      if (el.cellZoomRow && el.cellZoom && el.cellZoomVal) {
        el.cellZoomRow.classList.toggle('hidden', !ac?.assetId);
        const sx = Math.round((ac?.scaleX ?? ac?.scale ?? 1) * 100);
        const sy = Math.round((ac?.scaleY ?? ac?.scale ?? 1) * 100);
        const avg = Math.round((sx + sy) / 2);
        el.cellZoom.value = String(Math.max(25, Math.min(400, avg)));
        el.cellZoomVal.textContent = sx === sy ? `${sx}%` : `${sx}% × ${sy}%`;
      }
      renderTemplateGrid();
      el.metaDim.textContent = `${Math.round(state.boardW)} × ${Math.round(state.boardH)} px`;
      el.metaCount.textContent = isCropping ? `裁切中 · ${filled}/${total} 格` : (isWhole ? `整体 · ${filled}/${total} 格` : `${filled} / ${total} 格`);
      el.statusInfo.textContent = `${Math.round(state.boardW)} × ${Math.round(state.boardH)} px · ${wMm} × ${hMm} mm`;
      el.statusHint.textContent = state.cropRect
        ? `裁切模式 · 拖动边框调整范围 · 回车应用 / Esc 取消`
        : isWhole
          ? `网格拼图 · 已选整体画布（左侧工具栏旋转 / 镜像 / 裁切）· 单击任意格子编辑单格`
          : formatPlatformText(`网格拼图 · 第 ${acIdx}/${total} 格（已放 ${filled} 张）· 点画布外选整体或 ⌘V 粘贴`);
    } else {
      // 自由拼图：图层前后列表 + 选中项属性
      renderLayerList();
      const sel = selectedItems();
      const hasSel = sel.length > 0;
      const canUp = hasSel && state.items.some((it, i) => state.selectedIds.has(it.id) && i < state.items.length - 1 && !state.selectedIds.has(state.items[i + 1].id));
      const canDown = hasSel && state.items.some((it, i) => state.selectedIds.has(it.id) && i > 0 && !state.selectedIds.has(state.items[i - 1].id));
      if (el.btnZTop) el.btnZTop.disabled = !canUp;
      if (el.btnZUp) el.btnZUp.disabled = !canUp;
      if (el.btnZDown) el.btnZDown.disabled = !canDown;
      if (el.btnZBot) el.btnZBot.disabled = !canDown;
      if (el.btnRotL90) el.btnRotL90.disabled = !hasSel;
      if (el.btnRotR90) el.btnRotR90.disabled = !hasSel;
      if (el.btnRemoveSel) el.btnRemoveSel.disabled = !hasSel;

      if (sel.length === 0) {
        el.selMeta.textContent = '未选中';
        el.selEmpty.classList.remove('hidden');
        el.selBody.classList.add('hidden');
      } else {
        const it = sel[0];
        el.selMeta.textContent = sel.length === 1 ? (it.isVector ? 'SVG 矢量' : '位图图层') : `已选 ${sel.length} 项`;
        el.selEmpty.classList.add('hidden');
        el.selBody.classList.remove('hidden');
        el.selRot.value = String(Math.round(it.rot));
        el.selRotVal.textContent = `${Math.round(it.rot)}°`;
        const op = Math.round(it.opacity * 100);
        el.selOp.value = String(op);
        el.selOpVal.textContent = `${op}%`;
      }
      el.metaDim.textContent = `${Math.round(state.boardW)} × ${Math.round(state.boardH)} px`;
      el.metaCount.textContent = `${state.items.length} 图层`;
      el.statusInfo.textContent = `${Math.round(state.boardW)} × ${Math.round(state.boardH)} px · ${wMm} × ${hMm} mm`;
      el.statusHint.textContent = state.cropRect
        ? `裁切模式 · 拖动边框调整范围 · 回车应用 / Esc 取消`
        : state.wholeSelected
          ? `自由拼图 · 已选整体画布（${state.items.length} 图层）· 左侧工具栏可旋转 / 镜像 / 裁切`
          : sel.length > 0
            ? `自由拼图 · 已选 ${sel.length} / ${state.items.length} 个图层 · 方向键可微调位置 · 点画布外全选`
            : `自由拼图 · ${state.items.length} 个图层 · 拖入图片或点下方素材开始拼图`;
    }

    // 导出面板
    const isSvg = state.exportFmt === 'svg';
    const isJpg = state.exportFmt === 'jpg';
    const isWebp = state.exportFmt === 'webp';
    const outW = isSvg ? state.boardW : Math.round(state.boardW * state.exportScale);
    const outH = isSvg ? state.boardH : Math.round(state.boardH * state.exportScale);
    el.expDimMeta.textContent = `${outW} × ${outH} px`;
    el.expMmMeta.textContent = `${wMm} × ${hMm} mm @300DPI`;
    el.cardScale.classList.toggle('hidden', isSvg);
    el.rowJpgQ.classList.toggle('hidden', !isJpg && !isWebp);
    el.valJpgQ.textContent = `${state.jpgQuality}%`;

    const modeTag = state.mode === 'grid' ? '网格拼图' : '自由拼图';
    if (state.exportFmt === 'png') {
      el.expFmtDesc.textContent = '无损 PNG，完整保留透明背景、网格裁切、圆角与柔和投影。';
      if (el.expBottomLabel) el.expBottomLabel.textContent = '导出 PNG';
      el.statusFmt.textContent = `${modeTag} · PNG`;
    } else if (isJpg) {
      el.expFmtDesc.textContent = '高画质 JPEG，体积更小（透明背景会自动垫纯白底）；保存弹窗也可随时切换 PNG / WebP / SVG。';
      if (el.expBottomLabel) el.expBottomLabel.textContent = '导出 JPG';
      el.statusFmt.textContent = `${modeTag} · JPG`;
    } else if (isWebp) {
      el.expFmtDesc.textContent = '高效压缩 WebP，体积更小且支持透明背景。';
      if (el.expBottomLabel) el.expBottomLabel.textContent = '导出 WebP';
      el.statusFmt.textContent = `${modeTag} · WebP`;
    } else {
      el.expFmtDesc.textContent = '混合矢量 SVG：从描摹工作台引入的矢量图层保留真实可编辑路径，位图高清内嵌，可直接进 CDR / AI。';
      if (el.expBottomLabel) el.expBottomLabel.textContent = '导出 SVG';
      el.statusFmt.textContent = `${modeTag} · SVG`;
    }

    for (const b of el.grpExpFmt.querySelectorAll('.kbtn')) {
      b.classList.toggle('on', b.dataset.val === state.exportFmt);
    }
    for (const b of el.grpExpScale.querySelectorAll('.kbtn')) {
      b.classList.toggle('on', Number(b.dataset.val) === state.exportScale);
    }

    updateActionButtons();
  }

  function updateActionButtons() {
    const hasItems = hasExportableContent();
    const isGrid = state.mode === 'grid';
    const isWholeAction = isGrid || state.wholeSelected || state.selectedIds.size === 0;
    const ac = isGrid && !state.wholeSelected ? activeCell() : null;
    const hasSel = isGrid ? Boolean(ac?.assetId) : state.selectedIds.size > 0;
    const canTransform = isWholeAction ? true : hasSel;
    el.btnSendTrace.disabled = !hasItems;
    if (el.btnSendTraceTab) el.btnSendTraceTab.disabled = !hasItems;
    el.btnExportTop.disabled = !hasItems;
    if (el.btnExportBottom) el.btnExportBottom.disabled = !hasItems;
    if (el.btnCopyImg) el.btnCopyImg.disabled = !hasItems;
    el.toolDup.disabled = isGrid || !hasSel;
    if (el.toolRotL) {
      el.toolRotL.disabled = !canTransform;
      el.toolRotL.title = isWholeAction ? '整张画布逆时针旋转 90°' : '逆时针旋转所选图层 90°';
    }
    el.toolRotate.disabled = !canTransform;
    el.toolRotate.title = isWholeAction ? '整张画布顺时针旋转 90°' : '顺时针旋转所选图层 90° (⇧R)';
    el.toolFlipH.disabled = !canTransform;
    el.toolFlipH.title = isWholeAction ? '整张画布水平镜像' : '水平镜像翻转所选图层 (H)';
    if (el.toolFlipV) {
      el.toolFlipV.disabled = !canTransform;
      el.toolFlipV.title = isWholeAction ? '整张画布垂直镜像' : '垂直镜像翻转所选图层';
    }
    const isCropping = Boolean(state.cropRect);
    el.stage?.classList.toggle('is-cropping', isCropping);
    el.viewport?.classList.toggle('is-cropping', isCropping);
    for (const b of document.querySelectorAll('[data-col-tool]')) {
      const t = b.dataset.colTool;
      b.classList.remove('active-green', 'home-rest');
      if (!isCropping && t === state.tool) b.classList.add('active-green');
      else if (t === 'pan') b.classList.add('home-rest');
    }
    if (el.toolCrop) {
      el.toolCrop.disabled = false;
      el.toolCrop.classList.toggle('active-green', isCropping);
      el.toolCrop.title = isCropping ? '退出裁切模式 (Esc)' : '裁切整张画布 (C)';
    }
    el.toolDelete.disabled = isGrid ? (state.wholeSelected || (!hasSel && state.gridCells.length <= 1)) : !hasSel;
    el.toolDelete.title = isGrid
      ? (state.wholeSelected ? '请先单击单个格子再清空或删除' : (hasSel ? '清空当前格图片 (Delete)' : '删除当前空格 (Delete)'))
      : '删除选中图片 (Delete)';
    el.toolUndo.disabled = state.undoStack.length === 0;
    el.toolRedo.disabled = state.redoStack.length === 0;
  }

  function syncAll() {
    renderBoard();
    renderTray();
    syncInspector();
  }

  // ==================== 缩放与平移 ====================
  function zoomToSlider(z) {
    return Math.max(0, Math.min(1, (Math.log(z) - Math.log(MIN_ZOOM)) / (Math.log(MAX_ZOOM) - Math.log(MIN_ZOOM))));
  }
  function sliderToZoom(t) {
    return Math.exp(Math.log(MIN_ZOOM) + Math.max(0, Math.min(1, t)) * (Math.log(MAX_ZOOM) - Math.log(MIN_ZOOM)));
  }

  function applyTransform() {
    el.transform.style.transform = `translate(${state.panX}px, ${state.panY}px) scale(${state.zoom})`;
    const pct = Math.max(1, Math.round(state.zoom * 100));
    el.zoomVal.textContent = `${pct}%`;
    el.statusZoom.textContent = `${pct}%`;
    const r = zoomToSlider(state.zoom) * 100;
    el.zoomFill.style.width = `${r.toFixed(1)}%`;
    el.zoomThumb.style.left = `calc(${r.toFixed(1)}% - 6px)`;
    window.__lgSyncVernier?.('colZoomVernier', r / 100);
    renderSelectionOverlay();
    syncBoardEmptyScale();
    syncGridChromeScale();
  }

  function fitCanvas() {
    const rect = el.viewport.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 40) return;
    const padLeft = 82;
    const padRight = 40;
    const padTop = 64;
    const padBot = 54;
    const aw = Math.max(100, rect.width - padLeft - padRight);
    const ah = Math.max(100, rect.height - padTop - padBot);
    state.zoom = Math.max(MIN_ZOOM, Math.min(2, Math.min(aw / state.boardW, ah / state.boardH)));
    state.panX = padLeft + (aw - state.boardW * state.zoom) / 2;
    state.panY = padTop + (ah - state.boardH * state.zoom) / 2;
    state.hasFitted = true;
    applyTransform();
  }

  function zoomAt(newZoom, clientX, clientY) {
    const rect = el.viewport.getBoundingClientRect();
    const mx = clientX - rect.left;
    const my = clientY - rect.top;
    const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, newZoom));
    const wx = (mx - state.panX) / state.zoom;
    const wy = (my - state.panY) / state.zoom;
    state.zoom = clamped;
    state.panX = mx - wx * state.zoom;
    state.panY = my - wy * state.zoom;
    applyTransform();
  }

  function zoomByFactor(factor) {
    const rect = el.viewport.getBoundingClientRect();
    zoomAt(state.zoom * factor, rect.left + rect.width / 2, rect.top + rect.height / 2);
  }

  function setTool(tool) {
    state.tool = tool;
    for (const b of document.querySelectorAll('[data-col-tool]')) {
      const t = b.dataset.colTool;
      b.classList.remove('active-green', 'home-rest');
      if (t === tool) b.classList.add('active-green');
      else if (t === 'pan') b.classList.add('home-rest');
    }
    el.viewport.classList.toggle('tool-pan', tool === 'pan');
  }

  function setTab(tab) {
    state.tab = tab;
    el.segPill.style.transform = `translateX(${tab === 'export' ? 100 : 0}%)`;
    for (const b of document.querySelectorAll('.col-seg-tab')) {
      b.classList.toggle('on', b.dataset.colTab === tab);
    }
    el.paneLayout.classList.toggle('hidden', tab !== 'layout');
    el.paneExport.classList.toggle('hidden', tab !== 'export');
  }

  // ==================== 渲染合成与导出（PNG / JPG / 真矢量混合 SVG） ====================
  function renderToCanvas(scale = 1, { forceOpaqueWhite = false, maxDimCap = 0 } = {}) {
    let w = Math.max(1, Math.round(state.boardW * scale));
    let h = Math.max(1, Math.round(state.boardH * scale));
    let effScale = scale;

    if (maxDimCap > 0 && Math.max(w, h) > maxDimCap) {
      const k = maxDimCap / Math.max(w, h);
      w = Math.max(1, Math.round(w * k));
      h = Math.max(1, Math.round(h * k));
      effScale *= k;
    }
    if (w * h > MAX_EXPORT_AREA) {
      const k = Math.sqrt(MAX_EXPORT_AREA / (w * h));
      w = Math.max(1, Math.round(w * k));
      h = Math.max(1, Math.round(h * k));
      effScale *= k;
    }

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if (state.bg !== 'transparent') {
      ctx.fillStyle = state.bg;
      ctx.fillRect(0, 0, w, h);
    } else if (forceOpaqueWhite) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
    }

    ctx.scale(effScale, effScale);

    if (state.mode === 'grid') {
      for (const c of state.gridCells) {
        if (!c.assetId) continue;
        const a = assetPool.get(c.assetId);
        if (!a?.imgEl) continue;
        const r = computeCellImageRect(c, a, state.boardW, state.boardH);
        ctx.save();
        ctx.beginPath();
        ctx.rect(r.cx, r.cy, r.cw, r.ch);
        ctx.clip();
        ctx.translate(r.cx + r.ix + r.iw / 2, r.cy + r.iy + r.ih / 2);
        if (c.rot) ctx.rotate((c.rot * Math.PI) / 180);
        if (c.flipH || c.flipV) ctx.scale(c.flipH ? -1 : 1, c.flipV ? -1 : 1);
        ctx.drawImage(a.imgEl, -r.iw / 2, -r.ih / 2, r.iw, r.ih);
        ctx.restore();
      }
      return { canvas, width: w, height: h, clamped: Math.abs(effScale - scale) > 0.01 };
    }

    const sm = boardShadowMetrics();
    for (const it of state.items) {
      const a = assetPool.get(it.assetId);
      if (!a?.imgEl) continue;
      const rPx = itemRadiusPx(it);
      ctx.save();
      ctx.globalAlpha = it.opacity;
      const cx = it.x + it.w / 2;
      const cy = it.y + it.h / 2;
      ctx.translate(cx, cy);
      if (it.rot) ctx.rotate((it.rot * Math.PI) / 180);

      if (state.shadow) {
        // 先用离屏裁剪后的真实图像投射阴影（不透明与透明 PNG/SVG 均准确且不衰减）
        const off = document.createElement('canvas');
        off.width = Math.max(1, Math.round(it.w * effScale));
        off.height = Math.max(1, Math.round(it.h * effScale));
        const octx = off.getContext('2d');
        octx.imageSmoothingEnabled = true;
        octx.imageSmoothingQuality = 'high';
        octx.scale(effScale, effScale);
        if (rPx > 0) {
          drawRoundedPath(octx, 0, 0, it.w, it.h, rPx);
          octx.clip();
        }
        octx.translate(it.w / 2, it.h / 2);
        if (it.flipH || it.flipV) octx.scale(it.flipH ? -1 : 1, it.flipV ? -1 : 1);
        octx.drawImage(a.imgEl, -it.w / 2, -it.h / 2, it.w, it.h);

        ctx.shadowColor = 'rgba(16, 14, 11, 0.42)';
        ctx.shadowBlur = sm.blur1 * effScale;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = sm.y1 * effScale;
        ctx.drawImage(off, -it.w / 2, -it.h / 2, it.w, it.h);
      } else {
        if (rPx > 0) {
          drawRoundedPath(ctx, -it.w / 2, -it.h / 2, it.w, it.h, rPx);
          ctx.clip();
        }
        if (it.flipH || it.flipV) {
          ctx.scale(it.flipH ? -1 : 1, it.flipV ? -1 : 1);
        }
        ctx.drawImage(a.imgEl, -it.w / 2, -it.h / 2, it.w, it.h);
      }
      ctx.restore();
    }

    return { canvas, width: w, height: h, clamped: Math.abs(effScale - scale) > 0.01 };
  }

  function buildCollageSvg() {
    const w = state.boardW;
    const h = state.boardH;
    const wMm = formatNum((w / 300) * 25.4, 2);
    const hMm = formatNum((h / 300) * 25.4, 2);
    const defs = [];
    const body = [];

    if (state.bg !== 'transparent') {
      body.push(`  <rect width="${w}" height="${h}" fill="${state.bg}"/>`);
    }

    if (state.mode === 'grid') {
      state.gridCells.forEach((c, idx) => {
        if (!c.assetId) return;
        const a = assetPool.get(c.assetId);
        if (!a) return;
        const r = computeCellImageRect(c, a, w, h);
        const cid = `gcell_${idx + 1}`;
        defs.push(`    <clipPath id="${cid}"><rect x="${formatNum(r.cx, 2)}" y="${formatNum(r.cy, 2)}" width="${formatNum(r.cw, 2)}" height="${formatNum(r.ch, 2)}"/></clipPath>`);
        const midX = formatNum(r.cx + r.ix + r.iw / 2, 2);
        const midY = formatNum(r.cy + r.iy + r.ih / 2, 2);
        const tf = [`translate(${midX} ${midY})`];
        if (c.rot) tf.push(`rotate(${formatNum(c.rot, 2)})`);
        if (c.flipH || c.flipV) tf.push(`scale(${c.flipH ? -1 : 1} ${c.flipV ? -1 : 1})`);
        const x0 = formatNum(-r.iw / 2, 2);
        const y0 = formatNum(-r.ih / 2, 2);
        const iw = formatNum(r.iw, 2);
        const ih = formatNum(r.ih, 2);
        if (a.isVector && a.svgText) {
          const inner = extractInnerSvg(a.svgText, a.width, a.height, `g${idx + 1}_`);
          body.push(
            `  <g clip-path="url(#${cid})">`,
            `    <g transform="${tf.join(' ')}">`,
            `      <svg x="${x0}" y="${y0}" width="${iw}" height="${ih}" viewBox="${inner.viewBox}" preserveAspectRatio="none">`,
            inner.content,
            `      </svg>`,
            `    </g>`,
            `  </g>`
          );
        } else {
          body.push(
            `  <g clip-path="url(#${cid})">`,
            `    <g transform="${tf.join(' ')}">`,
            `      <image x="${x0}" y="${y0}" width="${iw}" height="${ih}" preserveAspectRatio="none" href="${a.dataUrl}"/>`,
            `    </g>`,
            `  </g>`
          );
        }
      });
    } else {
      const useShadow = Boolean(state.shadow);
      if (useShadow) {
        const sm = boardShadowMetrics();
        const stdDev = formatNum(sm.blur1 / 2, 2);
        defs.push(`    <filter id="col_shadow" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="${sm.y1}" stdDeviation="${stdDev}" flood-color="#100e0b" flood-opacity="0.42"/></filter>`);
      }
      state.items.forEach((it, idx) => {
        const a = assetPool.get(it.assetId);
        if (!a) return;
        const cx = it.x + it.w / 2;
        const cy = it.y + it.h / 2;
        const tf = [`translate(${formatNum(cx, 2)} ${formatNum(cy, 2)})`];
        if (it.rot) tf.push(`rotate(${formatNum(it.rot, 2)})`);
        if (it.flipH || it.flipV) tf.push(`scale(${it.flipH ? -1 : 1} ${it.flipV ? -1 : 1})`);

        let clipAttr = '';
        const rPx = itemRadiusPx(it);
        if (rPx > 0) {
          const cid = `clip_${idx + 1}`;
          defs.push(`    <clipPath id="${cid}"><rect x="${formatNum(-it.w / 2, 2)}" y="${formatNum(-it.h / 2, 2)}" width="${formatNum(it.w, 2)}" height="${formatNum(it.h, 2)}" rx="${rPx}" ry="${rPx}"/></clipPath>`);
          clipAttr = ` clip-path="url(#${cid})"`;
        }
        const opAttr = it.opacity < 0.99 ? ` opacity="${formatNum(it.opacity, 2)}"` : '';
        const x0 = formatNum(-it.w / 2, 2);
        const y0 = formatNum(-it.h / 2, 2);
        const iw = formatNum(it.w, 2);
        const ih = formatNum(it.h, 2);
        const contentLines = (a.isVector && a.svgText)
          ? (() => {
            const inner = extractInnerSvg(a.svgText, a.width, a.height, `svg${idx + 1}_`);
            return [
              `    <svg x="${x0}" y="${y0}" width="${iw}" height="${ih}" viewBox="${inner.viewBox}" preserveAspectRatio="none">`,
              inner.content,
              `    </svg>`,
            ];
          })()
          : [`    <image x="${x0}" y="${y0}" width="${iw}" height="${ih}" preserveAspectRatio="none" href="${a.dataUrl}"/>`];

        if (useShadow) {
          body.push(
            `  <g filter="url(#col_shadow)"${opAttr}>`,
            `    <g transform="${tf.join(' ')}"${clipAttr}>`,
            ...contentLines,
            `    </g>`,
            `  </g>`
          );
        } else {
          body.push(
            `  <g transform="${tf.join(' ')}"${opAttr}${clipAttr}>`,
            ...contentLines,
            `  </g>`
          );
        }
      });
    }

    const lines = [
      `<?xml version="1.0" encoding="UTF-8"?>`,
      `<!-- Generator: TraceStudio2 1.2 Collage Workbench -->`,
      `<svg version="1.1" xmlns="http://www.w3.org/2000/svg" width="${wMm}mm" height="${hMm}mm" viewBox="0 0 ${w} ${h}">`,
    ];
    if (defs.length) {
      lines.push('  <defs>', ...defs, '  </defs>');
    }
    lines.push(...body, '</svg>');
    return lines.join('\n');
  }

  async function handleExport() {
    if (!hasExportableContent()) return;
    try {
      const { canvas, width, height, clamped } = renderToCanvas(state.exportScale, { forceOpaqueWhite: false });
      let jpgCanvas = canvas;
      if (state.bg === 'transparent') {
        jpgCanvas = document.createElement('canvas');
        jpgCanvas.width = width;
        jpgCanvas.height = height;
        const jctx = jpgCanvas.getContext('2d');
        jctx.fillStyle = '#ffffff';
        jctx.fillRect(0, 0, width, height);
        jctx.drawImage(canvas, 0, 0);
      }
      const q = state.jpgQuality / 100;
      const jpgB64 = jpgCanvas.toDataURL('image/jpeg', q).split(',')[1];
      const pngB64 = canvas.toDataURL('image/png').split(',')[1];
      const webpUrl = canvas.toDataURL('image/webp', q);
      const choices = [
        { ext: 'jpg', label: 'JPEG 图片 (*.jpg;*.jpeg)', pattern: '*.jpg;*.jpeg', isBase64: true, content: jpgB64 },
        { ext: 'png', label: 'PNG 图片 (*.png)', pattern: '*.png', isBase64: true, content: pngB64 },
      ];
      if (webpUrl.startsWith('data:image/webp;base64,')) {
        choices.push({ ext: 'webp', label: 'WebP 图片 (*.webp)', pattern: '*.webp', isBase64: true, content: webpUrl.split(',')[1] });
      }
      choices.push({ ext: 'svg', label: 'SVG 矢量图 (*.svg)', pattern: '*.svg', isBase64: false, content: buildCollageSvg() });

      const defaultExt = choices.some((c) => c.ext === state.exportFmt) ? state.exportFmt : 'jpg';
      const baseName = `拼图_${width}x${height}`;
      const res = await bridge.saveMultiFormatFile(baseName, defaultExt, choices);
      if (res?.saved) {
        const finalExt = (res.ext || defaultExt).toUpperCase();
        showToast(
          `${finalExt} 拼图导出成功`,
          finalExt === 'SVG'
            ? `${baseName}.svg · 保留矢量图层`
            : `${width} × ${height} px${clamped ? '（已自动限制最大像素面积）' : ''}`
        );
      }
    } catch (err) {
      showToast('导出拼图失败', err.message, { error: true });
    }
  }

  async function handleCopy() {
    if (!hasExportableContent()) return;
    try {
      const { canvas, width, height } = renderToCanvas(1, { maxDimCap: 4096 });
      const b64 = canvas.toDataURL('image/png').split(',')[1];
      await bridge.copyImageBase64(b64);
      showToast('已复制拼图到剪贴板', `PNG · ${width} × ${height} px`);
    } catch (err) {
      showToast('复制拼图失败', err.message, { error: true });
    }
  }

  async function handleSendToTrace() {
    if (!hasExportableContent()) return;
    const { canvas, width, height } = renderToCanvas(1, { maxDimCap: 4096 });
    const dataUrl = canvas.toDataURL('image/png');
    await sendToTrace({
      name: `拼图合成_${width}x${height}.png`,
      mime: 'image/png',
      width,
      height,
      dataUrl,
      base64: dataUrl.split(',')[1],
      size: Math.round((dataUrl.length * 3) / 4),
    });
  }

  // ==================== 事件绑定 ====================
  function bindEvents() {
    el.btnAddTop.addEventListener('click', triggerOpenFiles);
    el.btnEmptyAdd.addEventListener('click', triggerOpenFiles);
    el.btnTrayAdd.addEventListener('click', triggerOpenFiles);
    el.fileInput.addEventListener('change', (e) => {
      if (e.target.files?.length) importBrowserFiles(e.target.files);
    });

    el.btnImportAllTrace.addEventListener('click', async () => {
      const docs = getTraceDocs();
      if (!docs.length) return;
      pushUndo();
      state.selectedIds.clear();
      for (let i = 0; i < docs.length; i++) {
        const it = await addTraceDoc(docs[i], {
          asVector: false,
          recordUndo: false,
          autoSizeFirst: i === 0 && docs.length === 1,
          offsetIndex: i,
        });
        if (it) state.selectedIds.add(it.id);
      }
      if (docs.length === 2) layoutHorizontal({ recordUndo: false });
      else if (docs.length >= 3) layoutGrid({ recordUndo: false });
      showToast(`已引入 ${docs.length} 张描摹图片`);
    });

    el.btnTrayToggle.addEventListener('click', () => {
      state.trayOpen = !state.trayOpen;
      renderTray();
    });
    el.btnClearBoard.addEventListener('click', () => {
      if (state.mode === 'grid') {
        if (!state.gridCells.some((c) => c.assetId)) return;
        pushUndo();
        for (const c of state.gridCells) {
          c.assetId = null; c.name = ''; c.isVector = false;
          c.scale = 1; c.scaleX = 1; c.scaleY = 1; c.panX = 0; c.panY = 0; c.freeZoom = false; c.flipH = false; c.flipV = false; c.rot = 0;
        }
        syncAll();
        showToast('已清空所有网格图片', '', { undoable: true });
        return;
      }
      if (state.items.length === 0) return;
      pushUndo();
      state.items = [];
      state.selectedIds.clear();
      syncAll();
      showToast('已清空拼图画布', '', { undoable: true });
    });

    // 双模式切换：网格拼图 / 自由拼图
    el.modeGrid?.addEventListener('click', () => setMode('grid'));
    el.modeFree?.addEventListener('click', () => setMode('free'));

    // 网格拼图快捷操作与模板
    el.btnAddRight?.addEventListener('click', () => addEdgeCell('right'));
    el.btnAddBottom?.addEventListener('click', () => addEdgeCell('bottom'));
    el.gridLR?.addEventListener('click', () => { state.wholeSelected = false; state.cropRect = null; applyGridTemplate('2-lr', BASIC_TWO_TEMPLATES.lr.rects); });
    el.gridTB?.addEventListener('click', () => { state.wholeSelected = false; state.cropRect = null; applyGridTemplate('2-tb', BASIC_TWO_TEMPLATES.tb.rects); });
    el.gridSplitLR?.addEventListener('click', () => { if (!state.wholeSelected) { state.cropRect = null; splitActiveCell('h'); } });
    el.gridSplitTB?.addEventListener('click', () => { if (!state.wholeSelected) { state.cropRect = null; splitActiveCell('v'); } });
    el.gridRemoveCell?.addEventListener('click', () => { if (!state.wholeSelected) removeActiveCell(); });
    el.cellClear?.addEventListener('click', () => { if (!state.wholeSelected) clearActiveCell(); });
    el.cellRotL90?.addEventListener('click', () => rotateSelectedBy(-90));
    el.cellRotR90?.addEventListener('click', () => rotateSelectedBy(90));
    el.cellFlipH?.addEventListener('click', () => flipSelected('h'));
    el.cellFlipV?.addEventListener('click', () => flipSelected('v'));
    el.cellFreeZoom?.addEventListener('click', () => {
      if (state.wholeSelected) return;
      const c = activeCell();
      if (!c) return;
      if (!c.assetId) {
        showToast('请先向当前格放入图片');
        return;
      }
      pushUndo();
      c.freeZoom = !c.freeZoom;
      if (!c.freeZoom) { c.scale = 1; c.scaleX = 1; c.scaleY = 1; c.panX = 0; c.panY = 0; }
      renderBoard();
      syncInspector();
      if (c.freeZoom) showToast('已开启自由缩放', '拖动 8 向手柄自由拉伸缩放（按 Shift 等比），拖动顶部圆点任意旋转');
    });
    el.cellFitGrp?.addEventListener('click', (e) => {
      if (state.wholeSelected) return;
      const b = e.target.closest('[data-gfit]');
      const c = activeCell();
      if (!b || !c) return;
      pushUndo();
      c.fit = b.dataset.gfit;
      c.freeZoom = false;
      c.scale = 1;
      c.scaleX = 1;
      c.scaleY = 1;
      c.panX = 0;
      c.panY = 0;
      syncAll();
    });
    el.cellZoom?.addEventListener('pointerdown', () => {
      if (activeCell()?.assetId) pushUndo();
    });
    el.cellZoom?.addEventListener('input', () => {
      const c = activeCell();
      if (!c?.assetId) return;
      const pct = Math.max(25, Math.min(400, parseInt(el.cellZoom.value, 10) || 100));
      const curSx = c.scaleX ?? c.scale ?? 1;
      const curSy = c.scaleY ?? c.scale ?? 1;
      const avg = Math.max(0.05, (curSx + curSy) / 2);
      const ratio = (pct / 100) / avg;
      c.scale = pct / 100;
      c.scaleX = Math.max(0.1, Math.min(8, curSx * ratio));
      c.scaleY = Math.max(0.1, Math.min(8, curSy * ratio));
      c.freeZoom = true;
      const rx = Math.round(c.scaleX * 100);
      const ry = Math.round(c.scaleY * 100);
      el.cellZoomVal.textContent = rx === ry ? `${rx}%` : `${rx}% × ${ry}%`;
      renderGridBoard();
      renderSelectionOverlay();
      el.cellFreeZoom?.classList.add('on');
    });
    el.tplTabs?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-tcount]');
      if (!b) return;
      state.tplCount = Number(b.dataset.tcount) || 3;
      renderTemplateGrid();
    });
    el.tplGrid?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-tpl-id]');
      if (!b) return;
      const list = GRID_TEMPLATES[state.tplCount] || [];
      const tpl = list.find((t) => t.id === b.dataset.tplId);
      if (tpl) {
        state.wholeSelected = false;
        state.cropRect = null;
        applyGridTemplate(tpl.id, tpl.rects);
        showToast(`已套用模板：${tpl.name}`, '已保留原有图片');
      }
    });

    // 自由拼图「图片图层」列表点击、删除与拖拽排序
    let dragLayerId = null;
    el.layerList?.addEventListener('click', (e) => {
      const delBtn = e.target.closest('[data-layer-del]');
      if (delBtn) {
        const id = Number(delBtn.dataset.layerDel);
        pushUndo();
        state.items = state.items.filter((it) => it.id !== id);
        state.selectedIds.delete(id);
        syncAll();
        return;
      }
      const row = e.target.closest('[data-layer-id]');
      if (!row) return;
      const id = Number(row.dataset.layerId);
      state.wholeSelected = false;
      if (e.shiftKey) {
        if (state.selectedIds.has(id)) state.selectedIds.delete(id);
        else state.selectedIds.add(id);
      } else {
        state.selectedIds = new Set([id]);
      }
      renderSelectionOverlay();
      syncInspector();
    });
    el.layerList?.addEventListener('dragstart', (e) => {
      const row = e.target.closest('[data-layer-id]');
      if (!row) return;
      dragLayerId = Number(row.dataset.layerId);
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(dragLayerId));
    });
    el.layerList?.addEventListener('dragover', (e) => {
      if (dragLayerId === null) return;
      const row = e.target.closest('[data-layer-id]');
      if (!row || Number(row.dataset.layerId) === dragLayerId) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      for (const r of el.layerList.querySelectorAll('.col-layer-row')) {
        r.classList.remove('drag-over-top', 'drag-over-bot');
      }
      const rect = row.getBoundingClientRect();
      row.classList.add(e.clientY < rect.top + rect.height / 2 ? 'drag-over-top' : 'drag-over-bot');
    });
    el.layerList?.addEventListener('dragleave', (e) => {
      const row = e.target.closest('[data-layer-id]');
      if (row && !row.contains(e.relatedTarget)) {
        row.classList.remove('drag-over-top', 'drag-over-bot');
      }
    });
    el.layerList?.addEventListener('drop', (e) => {
      if (dragLayerId === null) return;
      const row = e.target.closest('[data-layer-id]');
      for (const r of el.layerList.querySelectorAll('.col-layer-row')) {
        r.classList.remove('drag-over-top', 'drag-over-bot');
      }
      if (!row) { dragLayerId = null; return; }
      e.preventDefault();
      e.stopPropagation();
      const targetId = Number(row.dataset.layerId);
      if (targetId === dragLayerId) { dragLayerId = null; return; }
      const rect = row.getBoundingClientRect();
      const placeAbove = e.clientY < rect.top + rect.height / 2;
      const fromIdx = state.items.findIndex((it) => it.id === dragLayerId);
      if (fromIdx === -1) { dragLayerId = null; return; }
      pushUndo();
      const [moved] = state.items.splice(fromIdx, 1);
      const tIdx = state.items.findIndex((it) => it.id === targetId);
      const insertIdx = placeAbove ? tIdx + 1 : tIdx;
      state.items.splice(Math.max(0, Math.min(state.items.length, insertIdx)), 0, moved);
      state.selectedIds = new Set([moved.id]);
      dragLayerId = null;
      syncAll();
    });
    el.layerList?.addEventListener('dragend', () => {
      dragLayerId = null;
      for (const r of el.layerList.querySelectorAll('.col-layer-row')) {
        r.classList.remove('drag-over-top', 'drag-over-bot');
      }
    });
    el.btnRotL90?.addEventListener('click', () => rotateSelectedBy(-90));
    el.btnRotR90?.addEventListener('click', () => rotateSelectedBy(90));
    el.btnRemoveSel?.addEventListener('click', deleteSelected);

    // 底部素材托盘：左右滚动键 + 滚轮横滚
    el.trayPrev?.addEventListener('click', () => {
      el.trayList.scrollBy({ left: -260, behavior: 'smooth' });
    });
    el.trayNext?.addEventListener('click', () => {
      el.trayList.scrollBy({ left: 260, behavior: 'smooth' });
    });
    el.trayList.addEventListener('scroll', updateTrayScrollBtns, { passive: true });
    el.trayList.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        el.trayList.scrollLeft += e.deltaY;
        updateTrayScrollBtns();
      }
    }, { passive: false });

    // 底部黑色快捷键提示条：支持直接点击执行对齐/删格
    el.keyHudFree?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-hud-align]');
      if (!b) return;
      if (state.selectedIds.size === 0) {
        showToast('请先选中图片', '按住 Shift 可连续多选多张图片对齐');
        return;
      }
      alignSelected(b.dataset.hudAlign);
    });
    el.hudDelCell?.addEventListener('click', deleteOrClearActiveCell);

    // 底部素材托盘：支持点击放入，也支持在网格模式下直接指针拖入任意格子
    let suppressTrayClick = false;
    el.trayList.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || state.mode !== 'grid') return;
      const tBtn = e.target.closest('[data-add-trace]');
      const lBtn = !tBtn ? e.target.closest('[data-add-local]') : null;
      const card = e.target.closest('.tthumb');
      if (!card || (!tBtn && !lBtn)) return;
      const imgSrc = card.querySelector('img')?.getAttribute('src') || '';
      const sx = e.clientX;
      const sy = e.clientY;
      let ghost = null;
      let dragging = false;

      const onMove = (ev) => {
        if (!dragging && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 8) {
          dragging = true;
          suppressTrayClick = true;
          ghost = document.createElement('div');
          ghost.className = 'col-drag-ghost';
          if (imgSrc) {
            const im = document.createElement('img');
            im.src = imgSrc;
            im.alt = '';
            ghost.appendChild(im);
          }
          document.body.appendChild(ghost);
        }
        if (!dragging || !ghost) return;
        ghost.style.left = `${ev.clientX}px`;
        ghost.style.top = `${ev.clientY}px`;
        const hit = hitTestGridCell(ev.clientX, ev.clientY);
        const nextId = hit ? hit.id : null;
        if (nextId !== state.hoverDropCellId) {
          state.hoverDropCellId = nextId;
          renderGridBoard();
        }
      };

      const onUp = async (ev) => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        if (ghost) { ghost.remove(); ghost = null; }
        const hit = dragging ? hitTestGridCell(ev.clientX, ev.clientY) : null;
        if (state.hoverDropCellId !== null) {
          state.hoverDropCellId = null;
          renderGridBoard();
        }
        if (dragging) {
          setTimeout(() => { suppressTrayClick = false; }, 40);
          if (hit) {
            const idxNum = state.gridCells.indexOf(hit) + 1;
            if (tBtn) {
              const doc = getTraceDocs().find((d) => d.id === Number(tBtn.dataset.addTrace));
              if (doc) {
                const asVec = tBtn.dataset.kind === 'vec';
                await addTraceDoc(doc, { asVector: asVec, targetCellId: hit.id });
                showToast(`已拖入第 ${idxNum} 格`, doc.name);
              }
            } else if (lBtn) {
              const a = assetPool.get(lBtn.dataset.addLocal);
              if (a) {
                placeAssetInGrid(a, { targetCellId: hit.id });
                showToast(`已拖入第 ${idxNum} 格`, a.name);
              }
            }
          }
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });

    el.trayList.addEventListener('click', async (e) => {
      if (suppressTrayClick) return;
      const tBtn = e.target.closest('[data-add-trace]');
      if (tBtn) {
        const docId = Number(tBtn.dataset.addTrace);
        const doc = getTraceDocs().find((d) => d.id === docId);
        if (doc) {
          const asVec = tBtn.dataset.kind === 'vec';
          await addTraceDoc(doc, { asVector: asVec, offsetIndex: state.items.length % 5 });
          showToast(asVec ? '已放入矢量 SVG 图层' : '已放入原图图层', doc.name);
        }
        return;
      }
      const lBtn = e.target.closest('[data-add-local]');
      if (lBtn) {
        const a = assetPool.get(lBtn.dataset.addLocal);
        if (a) {
          if (state.mode === 'grid') placeAssetInGrid(a);
          else placeAsset(a, { offsetIndex: state.items.length % 5 });
          showToast(state.mode === 'grid' ? '已放入当前网格' : '已放入画布', a.name);
        }
      }
    });

    // 自动排布 & 一键对齐
    el.actRow.addEventListener('click', () => layoutHorizontal());
    el.actCol.addEventListener('click', () => layoutVertical());
    el.actGrid.addEventListener('click', () => layoutGrid());
    el.actMirror2x2.addEventListener('click', () => layoutMirror2x2());
    el.actFitBoard.addEventListener('click', () => fitBoardToContent());
    el.actCompact?.addEventListener('click', compactArrangeFree);
    el.alignGroup.addEventListener('click', (e) => {
      const b = e.target.closest('[data-align]');
      if (b) {
        alignSelected(b.dataset.align);
        setAlignPopover(false);
      }
    });
    el.toolAlign?.addEventListener('click', (e) => {
      e.stopPropagation();
      setAlignPopover(!state.alignPopOpen);
    });
    el.alignGridAll?.addEventListener('click', () => alignGridCells('all'));
    el.alignGridCols?.addEventListener('click', () => alignGridCells('cols'));
    el.alignGridRows?.addEventListener('click', () => alignGridCells('rows'));
    el.alignGridCenter?.addEventListener('click', () => alignGridCells('center'));
    el.alignGridTrim?.addEventListener('click', () => alignGridCells('trim'));
    el.alignGridContain?.addEventListener('click', () => alignGridCells('contain'));
    el.alignGridFill?.addEventListener('click', () => alignGridCells('stretch'));
    el.alignCompactBtn?.addEventListener('click', compactArrangeFree);
    el.distH?.addEventListener('click', () => distributeSelected('h'));
    el.distV?.addEventListener('click', () => distributeSelected('v'));
    el.sameW?.addEventListener('click', () => matchSelectedSize('w'));
    el.sameH?.addEventListener('click', () => matchSelectedSize('h'));
    document.addEventListener('pointerdown', (e) => {
      if (state.alignPopOpen && !(e.target instanceof Element && e.target.closest('.dock-pop-wrap'))) {
        setAlignPopover(false);
      }
    });
    el.btnSnap.addEventListener('click', () => {
      state.snap = !state.snap;
      el.btnSnap.classList.toggle('pressed', state.snap);
    });

    // 左侧工具箱（网格模式及“已选整体”时一律作用于整张画布；右侧检查器作用于当前格子/图层）
    for (const b of document.querySelectorAll('[data-col-tool]')) {
      b.addEventListener('click', () => setTool(b.dataset.colTool));
    }
    const useWholeToolbarAction = () => state.mode === 'grid' || state.wholeSelected || state.selectedIds.size === 0;
    el.toolDup.addEventListener('click', duplicateSelected);
    el.toolRotL?.addEventListener('click', () => (useWholeToolbarAction() ? rotateWholeCanvas(-90) : rotateSelectedBy(-90)));
    el.toolRotate.addEventListener('click', () => (useWholeToolbarAction() ? rotateWholeCanvas(90) : rotateSelected90()));
    el.toolFlipH.addEventListener('click', () => (useWholeToolbarAction() ? flipWholeCanvas('h') : flipSelected('h')));
    el.toolFlipV?.addEventListener('click', () => (useWholeToolbarAction() ? flipWholeCanvas('v') : flipSelected('v')));
    el.toolCrop?.addEventListener('click', enterCropMode);
    el.toolUndo.addEventListener('click', undo);
    el.toolRedo.addEventListener('click', redo);
    el.toolDelete.addEventListener('click', () => {
      if (state.mode === 'grid') {
        if (!state.wholeSelected) deleteOrClearActiveCell();
      } else {
        deleteSelected();
      }
    });

    // 右上角磁力游标精密刻度尺缩放（定稿 Vernier 物理惯性阻尼）
    attachVernierZoom({
      id: 'colZoomVernier',
      container: el.zoomTouchbar,
      canvas: $('colZoomVernier'),
      getRatio: () => zoomToSlider(state.zoom),
      onChangeRatio: (ratio) => {
        const vp = el.viewport.getBoundingClientRect();
        zoomAt(sliderToZoom(ratio), vp.left + vp.width / 2, vp.top + vp.height / 2);
      },
      onReset: () => fitCanvas(),
    });
    el.btnZoomFit.addEventListener('click', fitCanvas);

    // 滚轮缩放/平移（网格模式下悬停有图格子直接缩放格内图，按住 ⌘/Ctrl 缩放画布；每次滚轮手势合并记 1 步撤销）
    let wheelUndoTimer = null;
    let wheelUndoCellId = null;
    el.viewport.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (state.mode === 'grid' && !state.cropRect && !e.ctrlKey && !e.metaKey) {
        const hit = hitTestGridCell(e.clientX, e.clientY);
        if (hit && hit.assetId) {
          state.wholeSelected = false;
          if (wheelUndoCellId !== hit.id) {
            pushUndo();
            wheelUndoCellId = hit.id;
          }
          clearTimeout(wheelUndoTimer);
          wheelUndoTimer = setTimeout(() => { wheelUndoCellId = null; }, 420);
          const factor = Math.exp(-e.deltaY * 0.00087);
          const curSx = hit.scaleX ?? hit.scale ?? 1;
          const curSy = hit.scaleY ?? hit.scale ?? 1;
          const nextSx = Math.max(0.15, Math.min(8, curSx * factor));
          const ratio = nextSx / curSx;
          const nextSy = Math.max(0.15, Math.min(8, curSy * ratio));
          const vp = el.viewport.getBoundingClientRect();
          const bx = (e.clientX - vp.left - state.panX) / state.zoom;
          const by = (e.clientY - vp.top - state.panY) / state.zoom;
          const ccx = (hit.x + hit.w / 2) * state.boardW;
          const ccy = (hit.y + hit.h / 2) * state.boardH;
          hit.panX = (bx - ccx) - ((bx - ccx) - (hit.panX || 0)) * ratio;
          hit.panY = (by - ccy) - ((by - ccy) - (hit.panY || 0)) * ratio;
          hit.scaleX = nextSx;
          hit.scaleY = nextSy;
          hit.scale = (nextSx + nextSy) / 2;
          hit.freeZoom = true;
          state.activeCellId = hit.id;
          renderGridBoard();
          renderSelectionOverlay();
          syncInspector();
          return;
        }
      }
      if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
        const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.004 : 0.00093));
        zoomAt(state.zoom * factor, e.clientX, e.clientY);
      } else {
        state.panX -= e.deltaX;
        state.panY -= e.deltaY;
        applyTransform();
      }
    }, { passive: false });

    // 双击裁切框直接应用；双击空格子打开选图；双击有图格子复位取景
    el.viewport.addEventListener('dblclick', (e) => {
      if (state.cropRect) {
        if (e.target instanceof Element && e.target.closest('.col-crop-box') && !e.target.closest('.col-crop-bar')) {
          applyCrop();
        }
        return;
      }
      if (state.mode !== 'grid') return;
      if (e.target instanceof Element && e.target.closest('.col-cell-del, [data-ghandle]')) return;
      const cellEl = e.target instanceof Element ? e.target.closest('.col-grid-cell') : null;
      const c = cellEl
        ? state.gridCells.find((x) => x.id === Number(cellEl.dataset.cellId))
        : hitTestGridCell(e.clientX, e.clientY);
      if (!c) return;
      state.wholeSelected = false;
      state.activeCellId = c.id;
      for (const node of el.gridLayer.querySelectorAll('.col-grid-cell')) {
        node.classList.toggle('active', Number(node.dataset.cellId) === c.id);
      }
      if (!c.assetId) {
        renderSelectionOverlay();
        syncInspector();
        triggerOpenFiles();
        return;
      }
      pushUndo();
      if (c.freeZoom && Math.abs(Math.round(c.rot || 0)) % 90 !== 0) c.rot = 0;
      c.scale = 1; c.scaleX = 1; c.scaleY = 1; c.panX = 0; c.panY = 0; c.freeZoom = false;
      syncAll();
      showToast('已复位格内取景');
    });

    // 网格模式下悬停边框显示箭头调节光标；按住 Shift/Ctrl 时强制使用箭头/缩放箭头光标（绝不出现手掌）
    let draggingSeam = false;
    const lastPointer = { x: 0, y: 0, inside: false };
    const updateGridHoverCursor = (clientX, clientY, singleMod, targetEl = null) => {
      if (state.mode !== 'grid' || draggingSeam || state.cropRect || state.spaceDown || state.tool === 'pan') {
        if (!draggingSeam) {
          el.viewport.classList.remove('single-cell-mod', 'seam-hover');
        }
        return;
      }
      el.viewport.classList.toggle('single-cell-mod', singleMod);
      const hitTarget = targetEl instanceof Element ? targetEl : document.elementFromPoint(clientX, clientY);
      if (hitTarget && hitTarget.closest('.col-edge-add, .art-meta-bar, .key-hud, .col-cell-del, [data-ghandle]')) {
        el.viewport.classList.remove('seam-hover');
        el.viewport.style.cursor = singleMod ? 'default' : '';
        renderSeamGuide(null);
        return;
      }
      const seam = hitTestGridSeam(clientX, clientY, { singleOnly: singleMod });
      el.viewport.classList.toggle('seam-hover', Boolean(seam));
      if (seam) {
        el.viewport.style.cursor = seam.cursor;
      } else {
        el.viewport.style.cursor = singleMod ? 'default' : '';
      }
      renderSeamGuide(seam);
    };
    el.viewport.addEventListener('pointermove', (e) => {
      lastPointer.x = e.clientX;
      lastPointer.y = e.clientY;
      lastPointer.inside = true;
      updateGridHoverCursor(e.clientX, e.clientY, isSingleCellMod(e), e.target);
    });
    el.viewport.addEventListener('pointerleave', () => {
      lastPointer.inside = false;
      if (state.mode === 'grid' && !draggingSeam) {
        el.viewport.classList.remove('single-cell-mod', 'seam-hover');
        el.viewport.style.cursor = '';
        renderSeamGuide(null);
      }
    });
    // macOS 下按住 Ctrl 拖边独立调单格时阻止弹出系统右键菜单
    el.viewport.addEventListener('contextmenu', (e) => {
      if (state.mode === 'grid' && e.ctrlKey) e.preventDefault();
    });
    const syncSingleModFromKey = (e) => {
      if (!state.active || state.mode !== 'grid' || draggingSeam || state.cropRect) return;
      if (e.key !== 'Shift' && e.key !== 'Control') return;
      const singleMod = isSingleCellMod(e);
      if (lastPointer.inside) {
        updateGridHoverCursor(lastPointer.x, lastPointer.y, singleMod);
      } else {
        el.viewport.classList.toggle('single-cell-mod', singleMod);
        if (!singleMod) {
          el.viewport.classList.remove('seam-hover');
          el.viewport.style.cursor = '';
          renderSeamGuide(null);
        }
      }
    };
    window.addEventListener('keydown', syncSingleModFromKey);
    window.addEventListener('keyup', syncSingleModFromKey);
    window.addEventListener('blur', () => {
      if (!draggingSeam) {
        el.viewport.classList.remove('single-cell-mod', 'seam-hover');
        el.viewport.style.cursor = '';
        renderSeamGuide(null);
      }
    });

    // 画布核心指针交互：网格取景/交换 | 自由手柄缩放/旋转/拖动磁吸/框选/平移
    el.viewport.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.art-meta-bar, .key-hud, .col-empty-btns, .col-edge-add')) return;

      // 1. 抓手平移
      if (state.tool === 'pan' || state.spaceDown || e.button === 1) {
        const sx = e.clientX, sy = e.clientY;
        const bx = state.panX, by = state.panY;
        el.viewport.classList.add('dragging');
        const onMove = (ev) => {
          state.panX = bx + (ev.clientX - sx);
          state.panY = by + (ev.clientY - sy);
          applyTransform();
        };
        const onUp = () => {
          el.viewport.classList.remove('dragging');
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        return;
      }

      if (e.button !== 0) return;

      // 1A. 交互式整体裁切模式
      if (state.cropRect) {
        const actBtn = e.target.closest('[data-crop-act]');
        if (actBtn) {
          e.preventDefault();
          e.stopPropagation();
          const act = actBtn.dataset.cropAct;
          if (act === 'apply') applyCrop();
          else if (act === 'cancel') cancelCrop();
          else if (act === 'trim') {
            const bounds = computeContentCropBounds();
            if (!bounds) {
              showToast('当前画布暂无可自动裁切的图片内容');
            } else {
              state.cropRect = bounds;
              renderSelectionOverlay();
            }
          }
          return;
        }
        const cropEl = e.target.closest('[data-crop]');
        if (!cropEl) return;
        e.preventDefault();
        const mode = cropEl.dataset.crop;
        const orig = { ...state.cropRect };
        const sx = e.clientX, sy = e.clientY;
        const W = state.boardW, H = state.boardH;
        const MIN_CROP = 32;
        const onMove = (ev) => {
          const dx = (ev.clientX - sx) / state.zoom;
          const dy = (ev.clientY - sy) / state.zoom;
          if (mode === 'move') {
            state.cropRect.x = Math.max(0, Math.min(W - orig.w, orig.x + dx));
            state.cropRect.y = Math.max(0, Math.min(H - orig.h, orig.y + dy));
          } else {
            let x0 = orig.x, y0 = orig.y, x1 = orig.x + orig.w, y1 = orig.y + orig.h;
            if (mode.includes('w')) x0 = Math.max(0, Math.min(x1 - MIN_CROP, orig.x + dx));
            if (mode.includes('e')) x1 = Math.min(W, Math.max(x0 + MIN_CROP, orig.x + orig.w + dx));
            if (mode.includes('n')) y0 = Math.max(0, Math.min(y1 - MIN_CROP, orig.y + dy));
            if (mode.includes('s')) y1 = Math.min(H, Math.max(y0 + MIN_CROP, orig.y + orig.h + dy));
            state.cropRect = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
          }
          renderSelectionOverlay();
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
        return;
      }

      // 1B. 网格拼图：单格右上角删除 × / 自由拉伸手柄 / 拖动边框调整格子大小 / 拖动取景 / Alt+拖换格
      if (state.mode === 'grid') {
        const delBtn = e.target.closest('[data-del-cell]');
        if (delBtn) {
          e.preventDefault();
          e.stopPropagation();
          removeCellById(Number(delBtn.dataset.delCell));
          return;
        }

        // 1B-i. 自由缩放 8 向拉伸缩放与顶部圆点随意旋转
        const ghEl = e.target.closest('[data-ghandle]');
        if (ghEl && !state.wholeSelected) {
          const ac = activeCell();
          const a = ac?.assetId ? assetPool.get(ac.assetId) : null;
          if (!ac || !a) return;
          e.preventDefault();
          pushUndo();
          const hType = ghEl.dataset.ghandle;
          const r0 = computeCellImageRect(ac, a, state.boardW, state.boardH);

          if (hType === 'rot') {
            const vpRect = el.viewport.getBoundingClientRect();
            const cxScreen = vpRect.left + state.panX + (r0.cx + r0.ix + r0.iw / 2) * state.zoom;
            const cyScreen = vpRect.top + state.panY + (r0.cy + r0.iy + r0.ih / 2) * state.zoom;
            const origIw = r0.iw;
            const origIh = r0.ih;
            document.body.style.cursor = 'grabbing';
            const onMove = (ev) => {
              let deg = (Math.atan2(ev.clientY - cyScreen, ev.clientX - cxScreen) * 180) / Math.PI + 90;
              if (deg > 180) deg -= 360;
              if (deg <= -180) deg += 360;
              if (ev.shiftKey) deg = Math.round(deg / 15) * 15;
              else if (Math.abs(deg) < 2.5) deg = 0;
              else if (Math.abs(Math.abs(deg) - 90) < 2.5) deg = deg > 0 ? 90 : -90;
              else if (Math.abs(Math.abs(deg) - 180) < 2.5) deg = 180;
              ac.rot = normalizeDeg(deg);
              // 经过 ±90° 时按当前视觉尺寸反算缩放，防止 computeCellBaseSize 宽高互换造成尺寸跳变
              const baseNow = computeCellBaseSize(ac, a, state.boardW, state.boardH);
              ac.scaleX = Math.max(0.05, Math.min(12, origIw / Math.max(1, baseNow.baseW)));
              ac.scaleY = Math.max(0.05, Math.min(12, origIh / Math.max(1, baseNow.baseH)));
              ac.scale = (ac.scaleX + ac.scaleY) / 2;
              ac.freeZoom = true;
              renderGridBoard();
              renderSelectionOverlay();
              syncInspector();
            };
            const onUp = () => {
              document.body.style.cursor = '';
              window.removeEventListener('pointermove', onMove);
              window.removeEventListener('pointerup', onUp);
              window.removeEventListener('pointercancel', onUp);
            };
            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
            window.addEventListener('pointercancel', onUp);
            return;
          }

          const sx = e.clientX, sy = e.clientY;
          const orig = {
            ix: r0.ix, iy: r0.iy, iw: r0.iw, ih: r0.ih,
            baseW: r0.baseW, baseH: r0.baseH, cw: r0.cw, ch: r0.ch,
            panX: ac.panX || 0, panY: ac.panY || 0,
          };
          const rad = (-(ac.rot || 0) * Math.PI) / 180;
          const cos = Math.cos(rad), sin = Math.sin(rad);
          const isCorner = hType.length === 2;
          const aspect = orig.iw / Math.max(1, orig.ih);

          const onMove = (ev) => {
            const rdx = (ev.clientX - sx) / state.zoom;
            const rdy = (ev.clientY - sy) / state.zoom;
            const dx = rdx * cos - rdy * sin;
            const dy = rdx * sin + rdy * cos;
            let nix = orig.ix, niy = orig.iy, niw = orig.iw, nih = orig.ih;
            if (hType.includes('e')) niw = Math.max(16, orig.iw + dx);
            if (hType.includes('s')) nih = Math.max(16, orig.ih + dy);
            if (hType.includes('w')) { niw = Math.max(16, orig.iw - dx); nix = orig.ix + (orig.iw - niw); }
            if (hType.includes('n')) { nih = Math.max(16, orig.ih - dy); niy = orig.iy + (orig.ih - nih); }
            // 自由缩放默认允许自由缩放/拉伸；按住 Shift 锁定等比
            if (isCorner && ev.shiftKey) {
              if (Math.abs(niw / orig.iw - 1) >= Math.abs(nih / orig.ih - 1)) {
                nih = Math.max(16, niw / aspect);
                if (hType.includes('n')) niy = orig.iy + (orig.ih - nih);
              } else {
                niw = Math.max(16, nih * aspect);
                if (hType.includes('w')) nix = orig.ix + (orig.iw - niw);
              }
            }
            // 将局部坐标系下的中心位移旋回画布坐标系，保证旋转状态下对边锚点牢牢固定
            const lcx = (nix + niw / 2) - (orig.ix + orig.iw / 2);
            const lcy = (niy + nih / 2) - (orig.iy + orig.ih / 2);
            ac.scaleX = Math.max(0.05, Math.min(12, niw / Math.max(1, orig.baseW)));
            ac.scaleY = Math.max(0.05, Math.min(12, nih / Math.max(1, orig.baseH)));
            ac.scale = (ac.scaleX + ac.scaleY) / 2;
            ac.panX = orig.panX + (lcx * cos + lcy * sin);
            ac.panY = orig.panY + (-lcx * sin + lcy * cos);
            ac.freeZoom = true;
            renderGridBoard();
            renderSelectionOverlay();
            syncInspector();
          };
          const onUp = () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);
          };
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
          window.addEventListener('pointercancel', onUp);
          return;
        }

        // 1B-ii. 拖动格子边框自由调整大小/位置（共享边联动；按住 Shift 或 Ctrl 独立调单格，全程保持箭头调节光标）
        const singleMod = isSingleCellMod(e);
        const seam = hitTestGridSeam(e.clientX, e.clientY, { singleOnly: singleMod });
        if (seam) {
          e.preventDefault();
          draggingSeam = true;
          if (seam.single && seam.cell) {
            state.wholeSelected = false;
            state.activeCellId = seam.cell.id;
          }
          pushUndo();
          const MIN_CELL = 0.04;
          const snapStops = [0.25, 1 / 3, 0.5, 2 / 3, 0.75];
          const snapVal = (v, others, bypass) => {
            if (bypass) return v;
            const tol = 0.008;
            for (const s of [...snapStops, ...others]) {
              if (Math.abs(v - s) <= tol) return s;
            }
            return v;
          };
          const initRects = new Map(state.gridCells.map((c) => [c.id, { x: c.x, y: c.y, w: c.w, h: c.h, panX: c.panX || 0, panY: c.panY || 0 }]));
          const otherXs = state.gridCells.flatMap((c) => [c.x, c.x + c.w]).filter((v) => seam.vPos === null || Math.abs(v - seam.vPos) > 0.005);
          const otherYs = state.gridCells.flatMap((c) => [c.y, c.y + c.h]).filter((v) => seam.hPos === null || Math.abs(v - seam.hPos) > 0.005);
          const sx = e.clientX, sy = e.clientY;
          el.viewport.classList.add('seam-dragging');
          el.viewport.classList.toggle('single-cell-mod', singleMod);
          el.viewport.style.cursor = seam.cursor;
          document.body.style.cursor = seam.cursor;

          const onMove = (ev) => {
            const dnx = (ev.clientX - sx) / Math.max(1, state.zoom * state.boardW);
            const dny = (ev.clientY - sy) / Math.max(1, state.zoom * state.boardH);
            const scalePan = (cell) => {
              const o = initRects.get(cell.id);
              if (!o) return;
              if (o.panX && o.w > 0) cell.panX = o.panX * (cell.w / o.w);
              if (o.panY && o.h > 0) cell.panY = o.panY * (cell.h / o.h);
            };
            if (seam.single) {
              const o = initRects.get(seam.cell.id);
              if (seam.vSide === 'l') {
                const nx = Math.max(0, Math.min(o.x + o.w - MIN_CELL, snapVal(o.x + dnx, otherXs, ev.altKey)));
                seam.cell.x = nx; seam.cell.w = o.x + o.w - nx; seam.vPos = nx;
              } else if (seam.vSide === 'r') {
                const nr = Math.min(1, Math.max(o.x + MIN_CELL, snapVal(o.x + o.w + dnx, otherXs, ev.altKey)));
                seam.cell.w = nr - o.x; seam.vPos = nr;
              }
              if (seam.hSide === 't') {
                const ny = Math.max(0, Math.min(o.y + o.h - MIN_CELL, snapVal(o.y + dny, otherYs, ev.altKey)));
                seam.cell.y = ny; seam.cell.h = o.y + o.h - ny; seam.hPos = ny;
              } else if (seam.hSide === 'b') {
                const nb = Math.min(1, Math.max(o.y + MIN_CELL, snapVal(o.y + o.h + dny, otherYs, ev.altKey)));
                seam.cell.h = nb - o.y; seam.hPos = nb;
              }
              scalePan(seam.cell);
              seam.vSpan = [seam.cell.y, seam.cell.y + seam.cell.h];
              seam.hSpan = [seam.cell.x, seam.cell.x + seam.cell.w];
            } else {
              if (seam.vInfo) {
                const { leftCells, rightCells } = seam.vInfo;
                const minV = leftCells.length ? Math.max(...leftCells.map((c) => initRects.get(c.id).x + MIN_CELL)) : 0;
                const maxV = rightCells.length ? Math.min(...rightCells.map((c) => initRects.get(c.id).x + initRects.get(c.id).w - MIN_CELL)) : 1;
                const rawV = Math.max(minV, Math.min(maxV, seam.vPos + dnx));
                const nv = Math.max(minV, Math.min(maxV, snapVal(rawV, otherXs, ev.altKey)));
                for (const c of leftCells) {
                  const o = initRects.get(c.id);
                  c.w = nv - o.x;
                  scalePan(c);
                }
                for (const c of rightCells) {
                  const o = initRects.get(c.id);
                  c.x = nv;
                  c.w = (o.x + o.w) - nv;
                  scalePan(c);
                }
                seam._curV = nv;
              }
              if (seam.hInfo) {
                const { topCells, botCells } = seam.hInfo;
                const minH = topCells.length ? Math.max(...topCells.map((c) => initRects.get(c.id).y + MIN_CELL)) : 0;
                const maxH = botCells.length ? Math.min(...botCells.map((c) => initRects.get(c.id).y + initRects.get(c.id).h - MIN_CELL)) : 1;
                const rawH = Math.max(minH, Math.min(maxH, seam.hPos + dny));
                const nh = Math.max(minH, Math.min(maxH, snapVal(rawH, otherYs, ev.altKey)));
                for (const c of topCells) {
                  const o = initRects.get(c.id);
                  c.h = nh - o.y;
                  scalePan(c);
                }
                for (const c of botCells) {
                  const o = initRects.get(c.id);
                  c.y = nh;
                  c.h = (o.y + o.h) - nh;
                  scalePan(c);
                }
                seam._curH = nh;
              }
              // 同步刷新 T 型交界参考线端点范围
              if (seam.vInfo) {
                const allV = [...seam.vInfo.leftCells, ...seam.vInfo.rightCells];
                seam.vInfo.span = [Math.min(...allV.map((c) => c.y)), Math.max(...allV.map((c) => c.y + c.h))];
              }
              if (seam.hInfo) {
                const allH = [...seam.hInfo.topCells, ...seam.hInfo.botCells];
                seam.hInfo.span = [Math.min(...allH.map((c) => c.x)), Math.max(...allH.map((c) => c.x + c.w))];
              }
            }
            state.tplId = 'custom';
            renderGridBoard();
            renderSelectionOverlay();
            renderSeamGuide({
              ...seam,
              vPos: seam.single ? seam.vPos : (seam._curV ?? seam.vPos),
              hPos: seam.single ? seam.hPos : (seam._curH ?? seam.hPos),
            });
          };
          const onUp = (ev) => {
            draggingSeam = false;
            el.viewport.classList.remove('seam-dragging');
            document.body.style.cursor = '';
            el.viewport.style.cursor = '';
            renderSeamGuide(null);
            if (lastPointer.inside) {
              updateGridHoverCursor(ev.clientX, ev.clientY, isSingleCellMod(ev));
            } else {
              el.viewport.classList.remove('single-cell-mod', 'seam-hover');
            }
            syncInspector();
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);
          };
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
          window.addEventListener('pointercancel', onUp);
          return;
        }

        const cellEl = e.target.closest('.col-grid-cell');
        if (!cellEl) {
          // 单击画布外空白背景默认选中整体画布；按下拖动（>= 4px）平滑平移整个画布
          const sx = e.clientX, sy = e.clientY;
          const bx = state.panX, by = state.panY;
          let dragged = false;
          const onMove = (ev) => {
            if (!dragged && Math.hypot(ev.clientX - sx, ev.clientY - sy) >= 4) {
              dragged = true;
              el.viewport.classList.add('dragging');
            }
            if (!dragged) return;
            state.panX = bx + (ev.clientX - sx);
            state.panY = by + (ev.clientY - sy);
            applyTransform();
          };
          const onUp = () => {
            el.viewport.classList.remove('dragging');
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);
            if (!dragged) selectWholeBoard();
          };
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
          window.addEventListener('pointercancel', onUp);
          return;
        }
        e.preventDefault();
        const cid = Number(cellEl.dataset.cellId);
        const c = state.gridCells.find((x) => x.id === cid);
        if (!c) return;
        state.wholeSelected = false;
        state.activeCellId = c.id;
        for (const node of el.gridLayer.querySelectorAll('.col-grid-cell')) {
          node.classList.toggle('active', Number(node.dataset.cellId) === c.id);
        }
        renderSelectionOverlay();
        syncInspector();
        if (!c.assetId) {
          // 单击空格仅选中；双击由 dblclick 打开选图；按下拖动（>= 4px）平移整个画布
          const sx = e.clientX, sy = e.clientY;
          const bx = state.panX, by = state.panY;
          let dragged = false;
          const onMove = (ev) => {
            if (!dragged && Math.hypot(ev.clientX - sx, ev.clientY - sy) >= 4) {
              dragged = true;
              el.viewport.classList.add('dragging');
            }
            if (!dragged) return;
            state.panX = bx + (ev.clientX - sx);
            state.panY = by + (ev.clientY - sy);
            applyTransform();
          };
          const onUp = () => {
            el.viewport.classList.remove('dragging');
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);
          };
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
          window.addEventListener('pointercancel', onUp);
          return;
        }

        const isSwap = e.altKey;
        const sx = e.clientX, sy = e.clientY;
        const startPanX = c.panX || 0;
        const startPanY = c.panY || 0;
        let pushed = false;
        const onMove = (ev) => {
          if (isSwap) {
            const target = hitTestGridCell(ev.clientX, ev.clientY);
            const nextHover = target && target.id !== c.id ? target.id : null;
            if (nextHover !== state.hoverDropCellId) {
              state.hoverDropCellId = nextHover;
              renderGridBoard();
            }
            return;
          }
          if (!pushed && (Math.abs(ev.clientX - sx) > 2 || Math.abs(ev.clientY - sy) > 2)) {
            pushUndo();
            pushed = true;
          }
          if (!pushed) return;
          c.panX = startPanX + (ev.clientX - sx) / state.zoom;
          c.panY = startPanY + (ev.clientY - sy) / state.zoom;
          renderGridBoard();
          renderSelectionOverlay();
        };
        const onUp = (ev) => {
          if (isSwap) {
            const target = hitTestGridCell(ev.clientX, ev.clientY);
            state.hoverDropCellId = null;
            if (target && target.id !== c.id) {
              pushUndo();
              const fields = ['assetId', 'name', 'isVector', 'fit', 'scale', 'scaleX', 'scaleY', 'panX', 'panY', 'freeZoom', 'flipH', 'rot'];
              for (const k of fields) {
                const tmp = c[k]; c[k] = target[k]; target[k] = tmp;
              }
              c.panX = 0; c.panY = 0; target.panX = 0; target.panY = 0;
              state.activeCellId = target.id;
              syncAll();
              showToast('已交换两格图片');
            } else {
              renderGridBoard();
            }
          }
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        return;
      }

      // 2. 选中控制手柄（缩放 / 旋转）
      const hEl = e.target.closest('[data-handle]');
      if (hEl && state.selectedIds.size === 1) {
        e.preventDefault();
        const hType = hEl.dataset.handle;
        const it = selectedItems()[0];
        if (!it) return;
        pushUndo();

        if (hType === 'rot') {
          const vpRect = el.viewport.getBoundingClientRect();
          const cxScreen = vpRect.left + state.panX + (it.x + it.w / 2) * state.zoom;
          const cyScreen = vpRect.top + state.panY + (it.y + it.h / 2) * state.zoom;
          const onMove = (ev) => {
            let deg = (Math.atan2(ev.clientY - cyScreen, ev.clientX - cxScreen) * 180) / Math.PI + 90;
            if (deg > 180) deg -= 360;
            if (deg < -180) deg += 360;
            if (ev.shiftKey) deg = Math.round(deg / 15) * 15;
            else if (Math.abs(deg) < 3) deg = 0;
            else if (Math.abs(Math.abs(deg) - 90) < 3) deg = deg > 0 ? 90 : -90;
            it.rot = Math.round(deg);
            renderBoard();
            syncInspector();
          };
          const onUp = () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
          };
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
          return;
        }

        // 8 向缩放（四角默认等比，按住 Shift 自由拉伸）
        const sx = e.clientX, sy = e.clientY;
        const orig = { x: it.x, y: it.y, w: it.w, h: it.h };
        const aspect = orig.w / Math.max(1, orig.h);
        const rad = (-it.rot * Math.PI) / 180;
        const cos = Math.cos(rad), sin = Math.sin(rad);
        const isCorner = hType.length === 2;

        const onMove = (ev) => {
          const rdx = (ev.clientX - sx) / state.zoom;
          const rdy = (ev.clientY - sy) / state.zoom;
          const dx = rdx * cos - rdy * sin;
          const dy = rdx * sin + rdy * cos;

          let nx = orig.x, ny = orig.y, nw = orig.w, nh = orig.h;
          if (hType.includes('e')) nw = Math.max(20, orig.w + dx);
          if (hType.includes('s')) nh = Math.max(20, orig.h + dy);
          if (hType.includes('w')) { nw = Math.max(20, orig.w - dx); nx = orig.x + (orig.w - nw); }
          if (hType.includes('n')) { nh = Math.max(20, orig.h - dy); ny = orig.y + (orig.h - nh); }

          if (isCorner && !ev.shiftKey) {
            if (Math.abs(nw / orig.w - 1) >= Math.abs(nh / orig.h - 1)) {
              nh = Math.max(20, nw / aspect);
              if (hType.includes('n')) ny = orig.y + (orig.h - nh);
            } else {
              nw = Math.max(20, nh * aspect);
              if (hType.includes('w')) nx = orig.x + (orig.w - nw);
            }
          }
          it.x = Math.round(nx);
          it.y = Math.round(ny);
          it.w = Math.round(nw);
          it.h = Math.round(nh);
          renderBoard();
          syncInspector();
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        return;
      }

      // 3. 点击画布中的拼图图层 -> 选中并拖动（含智能磁吸）
      const itemEl = e.target.closest('.col-item');
      if (itemEl) {
        e.preventDefault();
        const id = Number(itemEl.dataset.itemId);
        state.wholeSelected = false;
        if (e.shiftKey) {
          if (state.selectedIds.has(id)) state.selectedIds.delete(id);
          else state.selectedIds.add(id);
        } else if (!state.selectedIds.has(id)) {
          state.selectedIds = new Set([id]);
        }
        renderSelectionOverlay();
        syncInspector();

        const moving = selectedItems();
        if (moving.length === 0) return;
        const starts = moving.map((m) => ({ it: m, x: m.x, y: m.y }));
        const sx = e.clientX, sy = e.clientY;
        const minX0 = Math.min(...moving.map((m) => m.x));
        const minY0 = Math.min(...moving.map((m) => m.y));
        const maxX0 = Math.max(...moving.map((m) => m.x + m.w));
        const maxY0 = Math.max(...moving.map((m) => m.y + m.h));
        const groupW = maxX0 - minX0;
        const groupH = maxY0 - minY0;
        let pushed = false;

        const onMove = (ev) => {
          const dxRaw = (ev.clientX - sx) / state.zoom;
          const dyRaw = (ev.clientY - sy) / state.zoom;
          if (!pushed && (Math.abs(ev.clientX - sx) > 2 || Math.abs(ev.clientY - sy) > 2)) {
            pushUndo();
            pushed = true;
          }
          if (!pushed) return;
          const snapRes = ev.altKey
            ? { dx: 0, dy: 0, guides: [] }
            : computeSnap({ x: minX0 + dxRaw, y: minY0 + dyRaw, w: groupW, h: groupH }, state.selectedIds);
          const dx = dxRaw + snapRes.dx;
          const dy = dyRaw + snapRes.dy;
          for (const st of starts) {
            st.it.x = Math.round(st.x + dx);
            st.it.y = Math.round(st.y + dy);
          }
          renderBoard();
          renderGuides(snapRes.guides);
          syncInspector();
        };
        const onUp = () => {
          renderGuides([]);
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        return;
      }

      // 4. 点击画布外默认全选整体；点击画布内空白清除选择；拖动则框选（按住 Shift 追加保留原选中项）
      const clickedOutsideBoard = !(e.target instanceof Element && e.target.closest('#colBoard'));
      const baseSel = e.shiftKey ? new Set(state.selectedIds) : new Set();
      if (!e.shiftKey && !clickedOutsideBoard) {
        state.wholeSelected = false;
        state.selectedIds.clear();
        renderSelectionOverlay();
        syncInspector();
      }
      const vpRect = el.viewport.getBoundingClientRect();
      const x0 = e.clientX - vpRect.left;
      const y0 = e.clientY - vpRect.top;
      let activeMarquee = false;
      const onMove = (ev) => {
        const x1 = ev.clientX - vpRect.left;
        const y1 = ev.clientY - vpRect.top;
        if (!activeMarquee && Math.hypot(x1 - x0, y1 - y0) > 5) {
          activeMarquee = true;
          state.wholeSelected = false;
          el.marquee.classList.remove('hidden');
        }
        if (!activeMarquee) return;
        const left = Math.min(x0, x1);
        const top = Math.min(y0, y1);
        const width = Math.abs(x1 - x0);
        const height = Math.abs(y1 - y0);
        el.marquee.style.left = `${left}px`;
        el.marquee.style.top = `${top}px`;
        el.marquee.style.width = `${width}px`;
        el.marquee.style.height = `${height}px`;

        const wx0 = (left - state.panX) / state.zoom;
        const wy0 = (top - state.panY) / state.zoom;
        const wx1 = (left + width - state.panX) / state.zoom;
        const wy1 = (top + height - state.panY) / state.zoom;
        state.selectedIds = new Set(baseSel);
        for (const it of state.items) {
          const b = itemAABB(it);
          if (b.maxX >= wx0 && b.minX <= wx1 && b.maxY >= wy0 && b.minY <= wy1) {
            state.selectedIds.add(it.id);
          }
        }
        renderSelectionOverlay();
      };
      const onUp = () => {
        el.marquee.classList.add('hidden');
        if (activeMarquee) syncInspector();
        else if (clickedOutsideBoard && !e.shiftKey) selectWholeBoard();
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });

    // 右侧标签切换
    for (const b of document.querySelectorAll('.col-seg-tab')) {
      b.addEventListener('click', () => setTab(b.dataset.colTab));
    }

    // 画布预设尺寸
    const presetSizes = {
      '4:3': [1200, 900],
      '1:1': [2000, 2000],
      'A4': [2480, 3508],
      '16:9': [2560, 1440],
      '3:4': [1800, 2400],
    };
    const applyInputBoardSize = () => {
      const nw = Math.max(64, Math.min(16384, parseInt(el.inpBoardW.value, 10) || state.boardW));
      const nh = Math.max(64, Math.min(16384, parseInt(el.inpBoardH.value, 10) || state.boardH));
      if (nw === state.boardW && nh === state.boardH) return;
      pushUndo();
      state.boardW = nw;
      state.boardH = nh;
      state.presetKey = '';
      syncAll();
      fitCanvas();
    };
    el.btnApplySize?.addEventListener('click', applyInputBoardSize);
    el.canvasPresets.addEventListener('click', (e) => {
      const b = e.target.closest('[data-cp]');
      if (!b) return;
      const sz = presetSizes[b.dataset.cp];
      if (!sz) return;
      pushUndo();
      state.boardW = sz[0];
      state.boardH = sz[1];
      state.presetKey = b.dataset.cp;
      syncAll();
      requestAnimationFrame(() => fitCanvas());
    });
    el.inpBoardW.addEventListener('change', () => {
      const v = Math.max(64, Math.min(16384, parseInt(el.inpBoardW.value, 10) || state.boardW));
      if (v === state.boardW) { el.inpBoardW.value = String(v); return; }
      pushUndo();
      state.boardW = v;
      state.presetKey = '';
      syncAll();
      fitCanvas();
    });
    el.inpBoardH.addEventListener('change', () => {
      const v = Math.max(64, Math.min(16384, parseInt(el.inpBoardH.value, 10) || state.boardH));
      if (v === state.boardH) { el.inpBoardH.value = String(v); return; }
      pushUndo();
      state.boardH = v;
      state.presetKey = '';
      syncAll();
      fitCanvas();
    });
    el.btnSwapWH.addEventListener('click', () => {
      pushUndo();
      [state.boardW, state.boardH] = [state.boardH, state.boardW];
      state.presetKey = '';
      syncAll();
      fitCanvas();
    });

    // 画布底色
    el.bgPicker.addEventListener('click', (e) => {
      const d = e.target.closest('.bg-dot[data-cbg]');
      if (!d || d.dataset.cbg === state.bg) return;
      pushUndo();
      state.bg = d.dataset.cbg;
      syncAll();
    });
    el.inpBgColor.addEventListener('click', () => pushUndo());
    el.inpBgColor.addEventListener('input', () => {
      state.bg = el.inpBgColor.value;
      renderBoard();
      syncInspector();
    });

    // 拼贴全局样式（间距 / 比例圆角 0~50% / 柔和投影，对全部已有与新加图片即时生效）
    el.inpGap?.addEventListener('input', () => {
      state.gap = Math.max(0, Math.min(48, parseInt(el.inpGap.value, 10) || 0));
      if (el.valGap) el.valGap.textContent = `${state.gap}px`;
    });
    el.inpRadius.addEventListener('pointerdown', () => pushUndo());
    el.inpRadius.addEventListener('input', () => {
      state.radius = Math.max(0, Math.min(50, parseInt(el.inpRadius.value, 10) || 0));
      el.valRadius.textContent = `${state.radius}%`;
      renderBoard();
    });
    el.togShadow.addEventListener('click', () => {
      pushUndo();
      state.shadow = !state.shadow;
      setToggle(el.togShadow, state.shadow);
      renderBoard();
    });

    // 选中项旋转与不透明度（拖动一次记 1 步撤销）
    el.selRot.addEventListener('pointerdown', () => {
      if (state.selectedIds.size > 0) pushUndo();
    });
    el.selRot.addEventListener('input', () => {
      const v = parseInt(el.selRot.value, 10) || 0;
      for (const it of selectedItems()) it.rot = v;
      el.selRotVal.textContent = `${v}°`;
      renderBoard();
    });
    el.selOp.addEventListener('pointerdown', () => {
      if (state.selectedIds.size > 0) pushUndo();
    });
    el.selOp.addEventListener('input', () => {
      const v = parseInt(el.selOp.value, 10) || 100;
      for (const it of selectedItems()) it.opacity = v / 100;
      el.selOpVal.textContent = `${v}%`;
      renderBoard();
    });

    el.btnFlipH.addEventListener('click', () => flipSelected('h'));
    el.btnFlipV.addEventListener('click', () => flipSelected('v'));
    el.btnResetRot?.addEventListener('click', () => {
      const list = selectedItems();
      if (list.length === 0 || list.every((it) => it.rot === 0)) return;
      pushUndo();
      for (const it of list) it.rot = 0;
      syncAll();
    });
    el.btnFillBoard.addEventListener('click', fillSelectedToBoard);
    el.btnZTop.addEventListener('click', () => reorderSelected('top'));
    el.btnZUp.addEventListener('click', () => reorderSelected('up'));
    el.btnZDown.addEventListener('click', () => reorderSelected('down'));
    el.btnZBot.addEventListener('click', () => reorderSelected('bot'));

    // 导出设置与按钮
    el.grpExpFmt.addEventListener('click', (e) => {
      const b = e.target.closest('.kbtn');
      if (!b) return;
      state.exportFmt = b.dataset.val;
      syncInspector();
    });
    el.grpExpScale.addEventListener('click', (e) => {
      const b = e.target.closest('.kbtn');
      if (!b) return;
      state.exportScale = Number(b.dataset.val);
      syncInspector();
    });
    el.inpJpgQ.addEventListener('input', () => {
      state.jpgQuality = parseInt(el.inpJpgQ.value, 10) || 92;
      el.valJpgQ.textContent = `${state.jpgQuality}%`;
    });

    el.btnExportTop.addEventListener('click', handleExport);
    el.btnExportBottom?.addEventListener('click', handleExport);
    el.btnCopyImg?.addEventListener('click', handleCopy);
    el.btnSendTrace.addEventListener('click', handleSendToTrace);
    el.btnSendTraceTab?.addEventListener('click', handleSendToTrace);

    window.addEventListener('blur', () => {
      if (state.spaceDown) {
        state.spaceDown = false;
        el.viewport.style.cursor = '';
      }
    });

    window.addEventListener('resize', () => {
      if (state.active) {
        applyTransform();
        updateTrayScrollBtns();
      }
    });
  }

  bindEvents();
  syncModeDom();
  syncAll();

  return {
    setActive(on) {
      state.active = on;
      if (on) {
        renderTray();
        syncInspector();
        requestAnimationFrame(() => {
          if (!state.hasFitted) fitCanvas();
          else applyTransform();
        });
      }
    },
    refreshTraceAssets() {
      renderTray();
      if (state.items.length === 0) renderBoard();
    },
    setDropOverlay(show, point = null) {
      el.dropOverlay.classList.toggle('hidden', !show);
      if (state.mode === 'grid') {
        const hit = show && point ? hitTestGridCell(point.x, point.y) : null;
        const nextHover = hit ? hit.id : null;
        if (nextHover !== state.hoverDropCellId) {
          state.hoverDropCellId = nextHover;
          renderGridBoard();
        }
      }
    },
    setMode,
    openFiles: triggerOpenFiles,
    importBrowserFiles,
    importRawFiles,
    exportCollage: handleExport,
    copyCollage: handleCopy,
    undo,
    redo,
    fitCanvas,
    zoomByFactor,
    handleKeyDown(e) {
      const inInput = e.target instanceof Element && Boolean(e.target.closest('input, textarea, select'));
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'o') { e.preventDefault(); triggerOpenFiles(); return true; }
      if (mod && !e.shiftKey && e.key.toLowerCase() === 's') { e.preventDefault(); handleExport(); return true; }
      if (mod && e.shiftKey && e.key.toLowerCase() === 'e') { e.preventDefault(); handleExport(); return true; }
      if (mod && e.shiftKey && e.key.toLowerCase() === 'c') { e.preventDefault(); handleCopy(); return true; }
      if (mod && ((e.shiftKey && e.key.toLowerCase() === 'z') || (!e.shiftKey && e.key.toLowerCase() === 'y')) && !inInput) { e.preventDefault(); redo(); return true; }
      if (mod && e.key.toLowerCase() === 'z' && !inInput) { e.preventDefault(); undo(); return true; }
      if (mod && e.key.toLowerCase() === 'd' && !inInput) { e.preventDefault(); duplicateSelected(); return true; }
      if (mod && e.key.toLowerCase() === 'a' && !inInput) {
        e.preventDefault();
        selectWholeBoard();
        return true;
      }
      if (mod && e.key.toLowerCase() === 'b' && !inInput) { e.preventDefault(); state.trayOpen = !state.trayOpen; renderTray(); return true; }
      if (mod && e.key === '0') { e.preventDefault(); fitCanvas(); return true; }
      if (mod && (e.key === '=' || e.key === '+')) { e.preventDefault(); zoomByFactor(1.25); return true; }
      if (mod && e.key === '-') { e.preventDefault(); zoomByFactor(0.8); return true; }
      if (inInput || mod || e.altKey) return false;

      if (state.alignPopOpen && e.key === 'Escape') {
        setAlignPopover(false);
        return true;
      }
      if (state.cropRect && !inInput) {
        if (e.key === 'Enter') { e.preventDefault(); applyCrop(); return true; }
        if (e.key === 'Escape') { e.preventDefault(); cancelCrop(); return true; }
      }
      if (e.key === 'Escape' && state.wholeSelected && !inInput) {
        state.wholeSelected = false;
        if (state.mode === 'free') state.selectedIds.clear();
        renderBoard();
        syncInspector();
        return true;
      }
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        state.spaceDown = true;
        el.viewport.style.cursor = 'grab';
        return true;
      }
      const kl = e.key.toLowerCase();
      if (kl === 'v') { setTool('select'); return true; }
      if (kl === 'h') {
        if (state.wholeSelected) flipWholeCanvas('h');
        else flipSelected('h');
        return true;
      }
      if (state.mode === 'free') {
        // 轻绘 / CorelDRAW 同款对齐快捷键 + PageUp/PageDown 调图层先后
        if (kl === 'c' && (state.selectedIds.size === 0 || state.wholeSelected)) { e.preventDefault(); enterCropMode(); return true; }
        if (kl === 'l' && state.selectedIds.size > 0) { e.preventDefault(); alignSelected('left'); return true; }
        if (kl === 'c' && state.selectedIds.size > 0) { e.preventDefault(); alignSelected('centerX'); return true; }
        if (kl === 'r' && !e.shiftKey && state.selectedIds.size > 0) { e.preventDefault(); alignSelected('right'); return true; }
        if (kl === 't' && state.selectedIds.size > 0) { e.preventDefault(); alignSelected('top'); return true; }
        if (kl === 'e' && state.selectedIds.size > 0) { e.preventDefault(); alignSelected('centerY'); return true; }
        if (kl === 'b' && state.selectedIds.size > 0) { e.preventDefault(); alignSelected('bottom'); return true; }
        if (kl === 'r' && e.shiftKey) {
          e.preventDefault();
          if (state.wholeSelected || state.selectedIds.size === 0) rotateWholeCanvas(90);
          else rotateSelected90();
          return true;
        }
        if (e.key === 'PageUp' && state.selectedIds.size > 0) {
          e.preventDefault();
          reorderSelected(e.shiftKey ? 'top' : 'up');
          return true;
        }
        if (e.key === 'PageDown' && state.selectedIds.size > 0) {
          e.preventDefault();
          reorderSelected(e.shiftKey ? 'bot' : 'down');
          return true;
        }
      } else if (kl === 'r') {
        if (state.wholeSelected) rotateWholeCanvas(90);
        else rotateSelected90();
        return true;
      } else if (kl === 'c') {
        e.preventDefault();
        enterCropMode();
        return true;
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        if (state.mode === 'grid') {
          if (!state.wholeSelected && (activeCell()?.assetId || state.gridCells.length > 1)) {
            e.preventDefault();
            deleteOrClearActiveCell();
            return true;
          }
        } else if (state.selectedIds.size > 0) {
          e.preventDefault(); deleteSelected(); return true;
        }
      }
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        if (state.mode === 'grid' && activeCell()?.assetId) {
          e.preventDefault();
          if (!e.repeat) pushUndo();
          const step = e.shiftKey ? 10 : 1;
          const c = activeCell();
          if (e.key === 'ArrowLeft') c.panX -= step;
          else if (e.key === 'ArrowRight') c.panX += step;
          else if (e.key === 'ArrowUp') c.panY -= step;
          else if (e.key === 'ArrowDown') c.panY += step;
          renderGridBoard();
          renderSelectionOverlay();
          return true;
        }
        if (state.selectedIds.size > 0) {
          e.preventDefault();
          if (!e.repeat) pushUndo();
          const step = e.shiftKey ? 10 : 1;
          for (const it of selectedItems()) {
            if (e.key === 'ArrowLeft') it.x -= step;
            else if (e.key === 'ArrowRight') it.x += step;
            else if (e.key === 'ArrowUp') it.y -= step;
            else if (e.key === 'ArrowDown') it.y += step;
          }
          renderBoard();
          syncInspector();
          return true;
        }
      }
      return false;
    },
    handleKeyUp(e) {
      if (e.code === 'Space') {
        state.spaceDown = false;
        el.viewport.style.cursor = '';
      }
    },
  };
}

// ==================== 辅助函数 ====================
function itemAABB(it) {
  if (!it.rot) {
    return { minX: it.x, minY: it.y, maxX: it.x + it.w, maxY: it.y + it.h };
  }
  const cx = it.x + it.w / 2;
  const cy = it.y + it.h / 2;
  const rad = (it.rot * Math.PI) / 180;
  const c = Math.abs(Math.cos(rad));
  const s = Math.abs(Math.sin(rad));
  const hw = (it.w * c + it.h * s) / 2;
  const hh = (it.w * s + it.h * c) / 2;
  return { minX: cx - hw, minY: cy - hh, maxX: cx + hw, maxY: cy + hh };
}

function drawRoundedPath(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function parseSvgSize(svgText) {
  const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
  const s = doc.querySelector('svg');
  if (!s) return { w: 0, h: 0 };
  const vb = s.getAttribute('viewBox');
  if (vb) {
    const p = vb.trim().split(/[\s,]+/).map(Number);
    if (p.length === 4 && p[2] > 0 && p[3] > 0) return { w: p[2], h: p[3] };
  }
  return { w: parseFloat(s.getAttribute('width')) || 0, h: parseFloat(s.getAttribute('height')) || 0 };
}

function extractInnerSvg(svgText, fallbackW, fallbackH, idPrefix = '') {
  const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
  const s = doc.querySelector('svg');
  if (!s) return { viewBox: `0 0 ${fallbackW} ${fallbackH}`, content: '' };
  const vb = s.getAttribute('viewBox') || `0 0 ${parseFloat(s.getAttribute('width')) || fallbackW} ${parseFloat(s.getAttribute('height')) || fallbackH}`;
  let content = s.innerHTML;
  if (idPrefix) {
    const ids = new Set();
    content.replace(/\bid=(?:"([^"]+)"|'([^']+)')/g, (_, a, b) => {
      const v = a || b;
      if (v) ids.add(v);
      return _;
    });
    if (ids.size > 0) {
      content = content
        .replace(/\bid=(["'])([^"']+)\1/g, (m, q, id) => (ids.has(id) ? `id=${q}${idPrefix}${id}${q}` : m))
        .replace(/url\(#([^)\s'"]+)\)/g, (m, id) => (ids.has(id) ? `url(#${idPrefix}${id})` : m))
        .replace(/(\b(?:xlink:)?href=)(["'])#([^"']+)\2/g, (m, attr, q, id) => (ids.has(id) ? `${attr}${q}#${idPrefix}${id}${q}` : m));
    }
  }
  return { viewBox: vb, content };
}

function isDarkHex(hex) {
  if (typeof hex !== 'string' || !hex.startsWith('#')) return false;
  const h = hex.slice(1);
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  if (full.length !== 6) return false;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return false;
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (r * 0.299 + g * 0.587 + b * 0.114) < 110;
}

function makeCollageThumb(imgEl, maxSide = 140) {
  const nw = imgEl?.naturalWidth || 0;
  const nh = imgEl?.naturalHeight || 0;
  if (!nw || !nh || Math.max(nw, nh) <= maxSide) return '';
  const k = maxSide / Math.max(nw, nh);
  try {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(nw * k));
    c.height = Math.max(1, Math.round(nh * k));
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    ctx.drawImage(imgEl, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  } catch {
    return '';
  }
}

function setToggle(el, on) {
  el.classList.toggle('off', !on);
  el.setAttribute('aria-checked', String(Boolean(on)));
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

function decodeBase64Utf8(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder('utf-8').decode(bytes);
}

function guessMime(name = '') {
  const ext = name.split('.').pop()?.toLowerCase();
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'bmp') return 'image/bmp';
  if (ext === 'tif' || ext === 'tiff') return 'image/tiff';
  if (ext === 'svg') return 'image/svg+xml';
  return 'image/png';
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}
