import {
  DEFAULT_CONFIG,
  PRESETS,
  buildCliPayload,
  buildVectorFreePayload,
  normalizeHex,
  loadCustomPresets,
  saveCustomPreset,
  deleteCustomPreset,
  getStartupPresetId,
  setStartupPresetId,
  resolveStartupConfig,
} from './presets.js';
import {
  parseTracedSvg,
  extractNodeOverlay,
  applyStraightenToModel,
  rebuildPathGeometry,
  movePathAnchor,
  movePathHandle,
  deletePathAnchors,
  straightenPathAnchors,
  buildExportSvg,
  buildVectorPdfPayload,
  formatBytes,
  formatNum,
  isLightNeutral,
  isDarkNeutral,
} from './svg-engine.js';
import {
  resampleImageToPng,
  clampResizeDims,
  buildGradientMaskPng,
  prepareBrandTracePng,
  prepareColorCleanPng,
  extractShadowAwarePalette,
  applyToneLUT,
} from './image-lab.js';
import {
  SUBPIXEL_MAX_PIXELS,
  traceMonoSubpixelToSvg,
  traceTwoColorSubpixelToSvg,
} from './subpixel-tracer.js';
import { bridge, onHostEvent, formatPlatformText, applyPlatformLabels } from './bridge.js';
import { createRoasterySamplePng, createSealScanSamplePng } from './samples.js';
import { createCollageWorkbench } from './collage.js';
import { createSecurityWorkbench } from './security.js';
import { initLiquidGlass, attachVernierZoom } from './liquid-glass.js';
import { initSpectrumColorPicker } from './spectrum-picker.js';
import { initI18n, applyI18nToTree } from './i18n.js';

const $ = (id) => document.getElementById(id);
const SVG_NS = 'http://www.w3.org/2000/svg';

const PREVIEW_MAX_DIM = 2200;
const MONO_PREVIEW_MAX_DIM = 3600;
const MIN_ZOOM = 0.12;
const MAX_ZOOM = 12;

const ui = {
  app: $('app'),
  titlebar: $('titlebar'),
  wsBtnTrace: $('wsBtnTrace'),
  wsBtnCollage: $('wsBtnCollage'),
  wsBtnSecurity: $('wsBtnSecurity'),
  btnOpenTop: $('btnOpenTop'),
  btnDockAdd: $('btnDockAdd'),
  batchMultiActions: $('batchMultiActions'),
  btnBatchToggle: $('btnBatchToggle'),
  batchCountBadge: $('batchCountBadge'),
  btnTheme: $('btnTheme'),
  iconSun: $('iconSun'),
  iconMoon: $('iconMoon'),
  btnCopySvg: $('btnCopySvg'),
  btnExportTop: $('btnExportTop'),
  viewModes: $('viewModes'),
  bgSwatches: $('bgSwatches'),
  statPaths: $('statPaths'),
  statNodes: $('statNodes'),
  statSize: $('statSize'),
  statTime: $('statTime'),
  zoomTouchbar: $('zoomTouchbar'),
  zoomTrack: $('zoomTrack'),
  zoomFill: $('zoomFill'),
  zoomThumb: $('zoomThumb'),
  zoomVal: $('zoomVal'),
  btnZoomFit: $('btnZoomFit'),
  btnUndoTool: $('btnUndoTool'),
  btnRedoTool: $('btnRedoTool'),
  btnQuickRemoveBg: $('btnQuickRemoveBg'),
  bgLed: $('bgLed'),
  canvasStage: $('canvasStage'),
  emptyState: $('emptyState'),
  btnEmptyOpen: $('btnEmptyOpen'),
  btnSampleLogo: $('btnSampleLogo'),
  btnSampleScan: $('btnSampleScan'),
  viewport: $('viewport'),
  artMetaName: $('artMetaName'),
  artMetaDim: $('artMetaDim'),
  artMetaBadge: $('artMetaBadge'),
  stalePill: $('stalePill'),
  tracingPill: $('tracingPill'),
  roiModeBar: $('roiModeBar'),
  roiModeHint: $('roiModeHint'),
  btnCancelRoiMode: $('btnCancelRoiMode'),
  nodeSubBar: $('nodeSubBar'),
  togHandles: $('togHandles'),
  togDimFill: $('togDimFill'),
  btnNodeStraighten: $('btnNodeStraighten'),
  btnNodeDelete: $('btnNodeDelete'),
  btnNodeShowAll: $('btnNodeShowAll'),
  nodeTruncHint: $('nodeTruncHint'),
  soloBar: $('soloBar'),
  soloSwatch: $('soloSwatch'),
  soloLabel: $('soloLabel'),
  btnExitSolo: $('btnExitSolo'),
  artboardTransform: $('artboardTransform'),
  artboard: $('artboard'),
  layerOrig: $('layerOrig'),
  origImg: $('origImg'),
  layerVec: $('layerVec'),
  vecSvg: $('vecSvg'),
  layerNodes: $('layerNodes'),
  nodeSvg: $('nodeSvg'),
  roiTargetBox: $('roiTargetBox'),
  roiSampleBox: $('roiSampleBox'),
  badgeOrig: $('badgeOrig'),
  badgeVec: $('badgeVec'),
  splitLine: $('splitLine'),
  splitHandle: $('splitHandle'),
  sideCompare: $('sideCompare'),
  sidePaneLeft: $('sidePaneLeft'),
  sidePaneRight: $('sidePaneRight'),
  sideTfLeft: $('sideTfLeft'),
  sideTfRight: $('sideTfRight'),
  sideBoardLeft: $('sideBoardLeft'),
  sideBoardRight: $('sideBoardRight'),
  sideOrigImg: $('sideOrigImg'),
  sideVecSvg: $('sideVecSvg'),
  sideRoiTarget: $('sideRoiTarget'),
  sideRoiSample: $('sideRoiSample'),
  hudKey: $('hudKey'),
  hudText: $('hudText'),
  dropOverlay: $('dropOverlay'),
  batchDock: $('batchDock'),
  dockSummary: $('dockSummary'),
  batchList: $('batchList'),
  btnBatchPrev: $('btnBatchPrev'),
  btnBatchNext: $('btnBatchNext'),
  btnApplyAll: $('btnApplyAll'),
  btnExportBatchDock: $('btnExportBatchDock'),
  toast: $('toast'),
  toastIcon: $('toastIcon'),
  toastTitle: $('toastTitle'),
  toastSub: $('toastSub'),
  toastUndo: $('toastUndo'),
  segPill: $('segPill'),
  paletteCountBadge: $('paletteCountBadge'),
  paneTrace: $('paneTrace'),
  panePalette: $('panePalette'),
  paneExport: $('paneExport'),
  presetGrid: $('presetGrid'),
  btnSetDefaultPreset: $('btnSetDefaultPreset'),
  btnSavePresetToggle: $('btnSavePresetToggle'),
  savePresetBar: $('savePresetBar'),
  inpPresetName: $('inpPresetName'),
  btnSavePresetConfirm: $('btnSavePresetConfirm'),
  btnSavePresetCancel: $('btnSavePresetCancel'),
  customPresetRow: $('customPresetRow'),
  grpClustering: $('grpClustering'),
  rowHierarchical: $('rowHierarchical'),
  grpHierarchical: $('grpHierarchical'),
  grpMode: $('grpMode'),
  detailModeHint: $('detailModeHint'),
  ctrlSimplify: $('ctrlSimplify'),
  inpSimplify: $('inpSimplify'),
  valSimplify: $('valSimplify'),
  engineCardMeta: $('engineCardMeta'),
  grpEngine: $('grpEngine'),
  ctrlWatershed: $('ctrlWatershed'),
  inpWatershed: $('inpWatershed'),
  valWatershed: $('valWatershed'),
  ctrlColorPrecision: $('ctrlColorPrecision'),
  inpColorPrecision: $('inpColorPrecision'),
  valColorPrecision: $('valColorPrecision'),
  ctrlGradientStep: $('ctrlGradientStep'),
  inpGradientStep: $('inpGradientStep'),
  valGradientStep: $('valGradientStep'),
  ctrlGradientBias: $('ctrlGradientBias'),
  inpGradientBias: $('inpGradientBias'),
  valGradientBias: $('valGradientBias'),
  ctrlBrandBox: $('ctrlBrandBox'),
  valBrandCount: $('valBrandCount'),
  btnBrandUp: $('btnBrandUp'),
  btnBrandDown: $('btnBrandDown'),
  btnDrawSampleBox: $('btnDrawSampleBox'),
  btnDrawTargetBox: $('btnDrawTargetBox'),
  btnClearBoxes: $('btnClearBoxes'),
  rowClearEdge: $('rowClearEdge'),
  togClearEdge: $('togClearEdge'),
  brandSwatchesRow: $('brandSwatchesRow'),
  ctrlBwAdaptive: $('ctrlBwAdaptive'),
  togAdaptive: $('togAdaptive'),
  ctrlThreshold: $('ctrlThreshold'),
  inpThreshold: $('inpThreshold'),
  valThreshold: $('valThreshold'),
  ctrlAdaptiveT: $('ctrlAdaptiveT'),
  inpAdaptiveT: $('inpAdaptiveT'),
  valAdaptiveT: $('valAdaptiveT'),
  inpSpeckle: $('inpSpeckle'),
  valSpeckle: $('valSpeckle'),
  ctrlStraighten: $('ctrlStraighten'),
  togStraighten: $('togStraighten'),
  ctrlMaxColors: $('ctrlMaxColors'),
  maxColorsStepper: $('maxColorsStepper'),
  valMaxColors: $('valMaxColors'),
  btnColorsUp: $('btnColorsUp'),
  btnColorsDown: $('btnColorsDown'),
  togMaxColors: $('togMaxColors'),
  miniPaletteRow: $('miniPaletteRow'),
  resizeTag: $('resizeTag'),
  inpResizeW: $('inpResizeW'),
  inpResizeH: $('inpResizeH'),
  btnResizeLock: $('btnResizeLock'),
  grpResizeScale: $('grpResizeScale'),
  grpResizeMode: $('grpResizeMode'),
  btnApplyResize: $('btnApplyResize'),
  btnRestoreOrigSize: $('btnRestoreOrigSize'),
  preTag: $('preTag'),
  ctrlColorGuard: $('ctrlColorGuard'),
  togDefringe: $('togDefringe'),
  togPreserveShadows: $('togPreserveShadows'),
  togAutoBg: $('togAutoBg'),
  autoBgSub: $('autoBgSub'),
  inpContrast: $('inpContrast'),
  valContrast: $('valContrast'),
  inpBrightness: $('inpBrightness'),
  valBrightness: $('valBrightness'),
  paletteMeta: $('paletteMeta'),
  paletteEmpty: $('paletteEmpty'),
  paletteList: $('paletteList'),
  paletteActions: $('paletteActions'),
  btnAutoBgNow: $('btnAutoBgNow'),
  btnRestoreColors: $('btnRestoreColors'),
  deletedMeta: $('deletedMeta'),
  inpTinyArea: $('inpTinyArea'),
  valTinyArea: $('valTinyArea'),
  btnCleanTiny: $('btnCleanTiny'),
  btnRestorePaths: $('btnRestorePaths'),
  fixedPalTag: $('fixedPalTag'),
  togFixedPalette: $('togFixedPalette'),
  fixedSwatches: $('fixedSwatches'),
  inpHexColor: $('inpHexColor'),
  btnAddHex: $('btnAddHex'),
  btnLockCurrentPal: $('btnLockCurrentPal'),
  exportEstSize: $('exportEstSize'),
  grpExportFmt: $('grpExportFmt'),
  exportFmtDesc: $('exportFmtDesc'),
  exportRatioMeta: $('exportRatioMeta'),
  inpExpW: $('inpExpW'),
  inpExpH: $('inpExpH'),
  btnLockRatio: $('btnLockRatio'),
  selExpUnit: $('selExpUnit'),
  cardSvgOpts: $('cardSvgOpts'),
  togViewBox: $('togViewBox'),
  rowGroupColor: $('rowGroupColor'),
  togGroupColor: $('togGroupColor'),
  rowCompoundColor: $('rowCompoundColor'),
  togCompoundColor: $('togCompoundColor'),
  grpPrecision: $('grpPrecision'),
  batchExportCard: $('batchExportCard'),
  batchExpCount: $('batchExpCount'),
  btnExportAllTab: $('btnExportAllTab'),
  footerTrace: $('footerTrace'),
  footerExport: $('footerExport'),
  togLive: $('togLive'),
  btnRunTrace: $('btnRunTrace'),
  btnResetPreset: $('btnResetPreset'),
  btnCopyBottom: $('btnCopyBottom'),
  btnExportBottom: $('btnExportBottom'),
  exportBottomLabel: $('exportBottomLabel'),
  statusDoc: $('statusDoc'),
  statusColors: $('statusColors'),
  statusEngine: $('statusEngine'),
  statusCompat: $('statusCompat'),
  statusZoom: $('statusZoom'),
  fileInput: $('fileInput'),
};

const appState = {
  workspace: 'trace', // 'trace' | 'collage'
  hasVectorFree: false,
  theme: localStorage.getItem('ts_theme') || 'light',
  tab: 'trace',       // 'trace' | 'palette' | 'export'
  view: 'side',       // 'split' | 'side' | 'vector' | 'original' | 'wireframe' | 'nodes'
  tool: 'pan',        // 'pan' | 'split' | 'nodes' | 'eyedropper' | 'eraser'
  bg: localStorage.getItem('ts_bg') || 'checker',
  liveTrace: true,
  showHandles: true,
  dimFillInNodes: true,
  batchDockOpen: false,
  spaceDown: false,
  peekOrig: false,
  roiDrawMode: null,  // null | 'sample' | 'target'
  docs: [],
  activeId: null,
  nextDocId: 1,
  lastNodeCache: null,
  selectedNodes: new Set(), // Set<`${pid}:${segIdx}`>
};

let debounceTimer = null;
let toastTimer = null;
let collage = null;
let security = null;

function setWorkspace(ws) {
  const next = ws === 'collage' ? 'collage' : (ws === 'security' ? 'security' : 'trace');
  if (appState.workspace === next) return;
  appState.workspace = next;
  ui.app.dataset.workspace = next;
  const isTrace = next === 'trace';
  const isCollage = next === 'collage';
  const isSecurity = next === 'security';
  ui.wsBtnTrace.classList.toggle('pressed', isTrace);
  ui.wsBtnTrace.setAttribute('aria-selected', String(isTrace));
  ui.wsBtnCollage.classList.toggle('pressed', isCollage);
  ui.wsBtnCollage.setAttribute('aria-selected', String(isCollage));
  ui.wsBtnSecurity?.classList.toggle('pressed', isSecurity);
  ui.wsBtnSecurity?.setAttribute('aria-selected', String(isSecurity));
  collage?.setActive(isCollage);
  security?.setActive(isSecurity);
  if (isTrace && activeDoc()) {
    requestAnimationFrame(() => applyTransform());
  }
}

function activeDoc() {
  return appState.docs.find((d) => d.id === appState.activeId) || null;
}

// ==================== 初始化 ====================
async function init() {
  if (bridge.isMac()) {
    document.body.classList.add('is-mac');
  }
  initI18n();
  applyTheme(appState.theme, false);
  applyBg(appState.bg);
  renderPresets();
  collage = createCollageWorkbench({
    getTraceDocs: () => appState.docs,
    buildTraceDocSvg: (doc) =>
      buildExportSvg(doc.traceModel, doc, {
        ...doc.exportOpts,
        format: (doc.exportOpts.format === 'png' || doc.exportOpts.format === 'pdf') ? 'grouped-svg' : doc.exportOpts.format,
        includeViewBox: true,
      }),
    sendToTrace: async (fileObj) => {
      setWorkspace('trace');
      await ingestRawFiles([fileObj]);
      showToast('已送入描摹工作台', `${fileObj.width} × ${fileObj.height} px · 正在自动描摹`);
    },
    showToast,
  });
  security = createSecurityWorkbench({
    getActiveTraceDoc: () => activeDoc(),
    showToast,
  });
  bindEvents();

  const info = await bridge.getRuntimeInfo();
  appState.hasVectorFree = Boolean(info?.hasVectorFree);
  if (info?.engine) {
    const archTag = info.arch ? ` · ${String(info.arch).toUpperCase()}` : '';
    ui.statusEngine.textContent = `${info.engine.toUpperCase()}${archTag}`;
  }
  syncTraceControls();
  if (info?.platform === 'macos') {
    document.body.classList.add('is-mac');
  }
  applyPlatformLabels(document);

  // 监听原生壳主动推送的菜单/文件事件（按当前激活工作台路由）
  onHostEvent((name, detail) => {
    const inCol = appState.workspace === 'collage';
    const inSec = appState.workspace === 'security';
    if (name === 'open') { inCol ? collage?.openFiles() : (inSec ? security?.openFiles() : triggerOpenFiles()); }
    else if (name === 'copySvg') { inCol ? collage?.copyCollage() : (inSec ? security?.copySvg() : handleCopySvg()); }
    else if (name === 'export') { inCol ? collage?.exportCollage() : (inSec ? security?.exportFile() : handleExportSingle()); }
    else if (name === 'undo') { inCol ? collage?.undo() : (inSec ? security?.undo() : handleUndo()); }
    else if (name === 'redo') { inCol ? collage?.redo() : (inSec ? security?.redo() : handleRedo()); }
    else if (name === 'switchWorkspace' && detail?.workspace) { setWorkspace(detail.workspace); }
    else if (name === 'setView' && detail?.view) {
      setWorkspace('trace');
      setView(detail.view);
    }
    else if (name === 'runTrace') {
      setWorkspace('trace');
      if (activeDoc()) runTrace(activeDoc(), { forPreview: false });
    }
    else if (name === 'toggleBg') {
      setWorkspace('trace');
      toggleQuickRemoveBg();
    }
    else if (name === 'nativeDragState') {
      const active = Boolean(detail?.active);
      if (inCol) {
        ui.dropOverlay.classList.add('hidden');
        security?.setDropOverlay(false);
        collage?.setDropOverlay(active, detail?.point || null);
      } else if (inSec) {
        ui.dropOverlay.classList.add('hidden');
        collage?.setDropOverlay(false, null);
        security?.setDropOverlay(active);
      } else {
        collage?.setDropOverlay(false, null);
        security?.setDropOverlay(false);
        ui.dropOverlay.classList.toggle('hidden', !active);
      }
    }
    else if (name === 'hostToast' && detail?.title) {
      showToast(detail.title, detail.sub || '', { error: Boolean(detail.error), duration: detail.error ? 3600 : 2800 });
    }
    else if (name === 'zoomFit') { inCol ? collage?.fitCanvas() : (inSec ? security?.fitCanvas() : fitCanvas()); }
    else if (name === 'zoomIn') { inCol ? collage?.zoomByFactor(1.25) : (inSec ? security?.zoomByFactor(1.25) : zoomByFactor(1.25)); }
    else if (name === 'zoomOut') { inCol ? collage?.zoomByFactor(0.8) : (inSec ? security?.zoomByFactor(0.8) : zoomByFactor(0.8)); }
    else if (name === 'toggleTheme') applyTheme(appState.theme === 'light' ? 'dark' : 'light');
    else if (name === 'openFilesFromHost' && Array.isArray(detail?.files)) {
      if (inCol) collage?.importRawFiles(detail.files, detail?.dropPoint || null);
      else if (inSec) security?.importRawFiles(detail.files);
      else ingestRawFiles(detail.files);
    }
  });

  setTool(appState.tool, false);
  setView(appState.view);
  syncAllUI();
  applyI18nToTree(document.body);
  bridge.notifyReady();
}

function applyTheme(theme, persist = true) {
  appState.theme = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', appState.theme);
  ui.iconSun.classList.toggle('hidden', appState.theme === 'dark');
  ui.iconMoon.classList.toggle('hidden', appState.theme === 'light');
  if (persist) {
    localStorage.setItem('ts_theme', appState.theme);
  }
  bridge.syncTheme(appState.theme);
}

function applyBg(bg) {
  appState.bg = bg;
  localStorage.setItem('ts_bg', bg);
  for (const board of [ui.artboard, ui.sideBoardLeft, ui.sideBoardRight]) {
    if (!board) continue;
    board.classList.remove('bg-checker', 'bg-white', 'bg-gray', 'bg-dark');
    board.classList.add(`bg-${bg}`);
  }
  for (const btn of ui.bgSwatches.querySelectorAll('.bg-dot')) {
    btn.classList.toggle('on', btn.dataset.bg === bg);
  }
}

function setTab(tab) {
  appState.tab = tab;
  const idx = tab === 'trace' ? 0 : tab === 'palette' ? 1 : 2;
  ui.segPill.style.transform = `translateX(${idx * 100}%)`;
  for (const btn of document.querySelectorAll('.seg-tab')) {
    btn.classList.toggle('on', btn.dataset.tab === tab);
  }
  ui.paneTrace.classList.toggle('hidden', tab !== 'trace');
  ui.panePalette.classList.toggle('hidden', tab !== 'palette');
  ui.paneExport.classList.toggle('hidden', tab !== 'export');
  ui.footerTrace.classList.toggle('hidden', tab === 'export');
  ui.footerExport.classList.toggle('hidden', tab !== 'export');
  if (tab === 'export') updateExportEstimate();
}

function setView(view) {
  const prev = appState.view;
  appState.view = view;
  for (const btn of ui.viewModes.querySelectorAll('.vkey')) {
    btn.classList.toggle('pressed', btn.dataset.view === view);
  }
  if (view === 'split' && (appState.tool === 'nodes' || appState.tool === 'pan')) setTool('split', false);
  if (view === 'side' && appState.tool === 'split') setTool('pan', false);
  if (view === 'nodes' && appState.tool !== 'nodes') setTool('nodes', false);
  if (view !== 'nodes' && appState.tool === 'nodes') setTool('pan', false);
  updateCanvasVisibility();
  updateNodeOverlay();
  if ((prev === 'side') !== (view === 'side') && activeDoc()) {
    requestAnimationFrame(() => fitCanvas());
  }
}

function setRoiDrawMode(mode) {
  appState.roiDrawMode = mode;
  ui.viewport.classList.toggle('roi-drawing', Boolean(mode));
  ui.roiModeBar.classList.toggle('hidden', !mode);
  ui.btnDrawSampleBox.classList.toggle('on', mode === 'sample');
  ui.btnDrawTargetBox.classList.toggle('on', mode === 'target');
  if (mode === 'sample') {
    ui.roiModeHint.textContent = '在原图上拖动框选代表性颜色区域（取色框）';
    if (appState.view === 'vector' || appState.view === 'wireframe') setView('original');
  } else if (mode === 'target') {
    ui.roiModeHint.textContent = '在原图上拖动框选要描摹的标志范围（保留原画布坐标）';
    if (appState.view === 'vector' || appState.view === 'wireframe') setView('original');
  }
}

function setTool(tool, syncView = true) {
  appState.tool = tool;
  for (const btn of document.querySelectorAll('.tools .tool[data-tool]')) {
    const t = btn.dataset.tool;
    btn.classList.remove('active-green', 'home-rest');
    if (t === tool) btn.classList.add('active-green');
    else if (t === 'pan') btn.classList.add('home-rest');
  }
  ui.viewport.classList.remove('tool-eyedropper', 'tool-eraser', 'tool-split');
  if (tool === 'eyedropper') ui.viewport.classList.add('tool-eyedropper');
  else if (tool === 'eraser') ui.viewport.classList.add('tool-eraser');
  else if (tool === 'split') ui.viewport.classList.add('tool-split');

  const hudMap = {
    pan: ['1-6', '切换视图'],
    split: ['A', '卷帘对比'],
    nodes: ['N', '拖点/手柄微调 · 双击或 ⌫ 删点'],
    eyedropper: ['I', '吸管定位 · ⌥点击去底'],
    eraser: ['E', '点选删碎斑 · ⌘Z撤销'],
  };
  const [k, label] = hudMap[tool] || ['SPC', '抓手'];
  ui.hudKey.textContent = k;
  ui.hudText.textContent = formatPlatformText(label);

  if (syncView) {
    if (tool === 'split' && appState.view !== 'split') setView('split');
    else if (tool === 'nodes' && appState.view !== 'nodes') setView('nodes');
    else if ((tool === 'eyedropper' || tool === 'eraser') && (appState.view === 'original' || appState.view === 'split')) {
      setView('vector');
    }
  }
  renderVectorSvg();
}

function showToast(title, sub = '', { error = false, undoable = false, duration = 2600 } = {}) {
  ui.toastTitle.textContent = formatPlatformText(title);
  const subText = formatPlatformText(sub);
  ui.toastSub.textContent = subText;
  ui.toastSub.classList.toggle('hidden', !subText);
  ui.toastIcon.textContent = error ? '!' : '✓';
  ui.toastIcon.classList.toggle('err', error);
  ui.toastUndo.classList.toggle('hidden', !undoable);
  const dockUp = appState.workspace === 'collage'
    ? !$('colTrayDock').classList.contains('hidden')
    : (appState.batchDockOpen && appState.docs.length >= 1);
  ui.toast.classList.toggle('above-dock', dockUp);
  ui.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ui.toast.classList.add('hidden'), duration);
}

// ==================== 预设卡片 & 自定义预设 ====================
function renderPresets() {
  ui.presetGrid.innerHTML = PRESETS.map(
    (p) => `
      <button class="preset" data-preset="${p.id}" title="${p.desc}" type="button">
        <div class="thumb">${p.thumb}</div>
        <span class="chk">✓</span>
        <div class="cap">${p.name}</div>
      </button>
    `
  ).join('');

  ui.presetGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('.preset');
    if (!btn) return;
    applyPreset(btn.dataset.preset);
  });

  renderCustomPresets();
}

function renderCustomPresets() {
  const list = loadCustomPresets();
  const defId = getStartupPresetId();
  const curId = activeDoc()?.config.presetId || '';
  ui.customPresetRow.classList.toggle('hidden', list.length === 0);
  ui.customPresetRow.innerHTML = list
    .map((p) => {
      const picked = curId === p.id ? 'picked' : '';
      const isDef = defId === p.id;
      return `
        <div class="cp-chip ${picked}" data-custom-preset="${p.id}" title="应用自定义预设：${escapeHtml(p.name)}">
          <span>${escapeHtml(p.name)}</span>
          <button class="star ${isDef ? 'on' : ''}" data-star-preset="${p.id}" title="${isDef ? '已是启动默认' : '设为启动默认'}" type="button">${isDef ? '★' : '☆'}</button>
          <button class="del" data-del-preset="${p.id}" title="删除预设" type="button">×</button>
        </div>
      `;
    })
    .join('');

  const curIsDef = Boolean(curId) && curId === defId;
  ui.btnSetDefaultPreset.textContent = curIsDef ? '★ 默认' : '☆ 设默认';
  ui.btnSetDefaultPreset.classList.toggle('is-default', curIsDef);
}

function applyPreset(presetId, { runNow = true, recordUndo = true } = {}) {
  const preset = PRESETS.find((p) => p.id === presetId) || loadCustomPresets().find((p) => p.id === presetId);
  const doc = activeDoc();
  if (!preset || !doc) return;
  if (recordUndo) pushTraceHistory(doc, 'config');
  doc.config = {
    ...DEFAULT_CONFIG,
    ...doc.config,
    gradientOutline: false,
    smartColors: false,
    preserveShadows: false,
    defringe: true,
    usePalette: false,
    clearEdge: false,
    ...structuredClone(preset.config),
    presetId: preset.id,
  };
  setRoiDrawMode(null);
  syncTraceControls();
  if (runNow) {
    if (appState.liveTrace) runTrace(doc, { forPreview: true });
    else markDocStale(doc);
  }
}

// ==================== 文件导入与示例 ====================
async function triggerOpenFiles() {
  const nativeFiles = await bridge.openFilesDialog();
  if (nativeFiles !== null) {
    if (nativeFiles.length > 0) await ingestRawFiles(nativeFiles);
    return;
  }
  ui.fileInput.value = '';
  ui.fileInput.click();
}

async function ingestBrowserFiles(fileList) {
  const accepted = [];
  for (const file of Array.from(fileList)) {
    if (!file.type.startsWith('image/') && !/\.(png|jpe?g|webp|gif|bmp|tiff?|ico|tga|qoi)$/i.test(file.name)) {
      continue;
    }
    const dataUrl = await readFileAsDataUrl(file);
    accepted.push({
      name: file.name || `粘贴图片_${Date.now()}.png`,
      mime: file.type || 'image/png',
      dataUrl,
      base64: dataUrl.split(',')[1],
      size: file.size,
    });
  }
  if (accepted.length === 0) {
    showToast('未识别到图片文件', '支持 PNG / JPG / WebP / TIFF / BMP / GIF', { error: true });
    return;
  }
  await ingestRawFiles(accepted);
}

async function ingestRawFiles(rawFiles) {
  let firstAdded = null;
  for (const rf of rawFiles) {
    const mime = rf.mime || guessMime(rf.name);
    let dataUrl = rf.dataUrl || `data:${mime};base64,${rf.base64}`;
    let finalMime = mime;
    let finalBase64 = rf.base64;
    let imgEl;
    try {
      imgEl = await loadImage(dataUrl);
    } catch {
      showToast('图片解码失败', rf.name, { error: true });
      continue;
    }
    // 若用户直接把 SVG 拖/粘到描摹工作台，自动转为高清 PNG 供 VTracer 描摹
    if (/svg/i.test(mime) || /\.svg$/i.test(rf.name || '')) {
      const sw = Math.max(128, Math.min(2048, imgEl.naturalWidth || 1024));
      const sh = Math.max(128, Math.min(2048, imgEl.naturalHeight || 1024));
      const c = document.createElement('canvas');
      c.width = sw; c.height = sh;
      c.getContext('2d').drawImage(imgEl, 0, 0, sw, sh);
      dataUrl = c.toDataURL('image/png');
      finalBase64 = dataUrl.split(',')[1];
      finalMime = 'image/png';
      imgEl = await loadImage(dataUrl);
    }
    const w = imgEl.naturalWidth || rf.width || 512;
    const h = imgEl.naturalHeight || rf.height || 512;
    const dpi = 300;
    const wMm = Number(((w / dpi) * 25.4).toFixed(1));
    const hMm = Number(((h / dpi) * 25.4).toFixed(1));
    const ext = (rf.name.split('.').pop() || 'png').toLowerCase().slice(0, 4);

    const cfg = resolveStartupConfig();
    if (rf.recommendedPreset) {
      const p = PRESETS.find((x) => x.id === rf.recommendedPreset);
      if (p) {
        Object.assign(
          cfg,
          { gradientOutline: false, smartColors: false, preserveShadows: false, defringe: true, usePalette: false, clearEdge: false },
          structuredClone(p.config),
          { presetId: p.id }
        );
      }
    }
    const thumbUrl = makeThumbDataUrl(imgEl, 140);

    const doc = {
      id: appState.nextDocId++,
      name: rf.name,
      ext,
      mime: finalMime,
      size: rf.size || Math.round((finalBase64.length * 3) / 4),
      // 冻结原图（图像大小调整每次都从原图重采样，绝不累计劣化）
      origWidth: w,
      origHeight: h,
      origDataUrl: dataUrl,
      origThumbUrl: thumbUrl,
      origBase64: finalBase64,
      origImgEl: imgEl,
      origSize: rf.size || Math.round((finalBase64.length * 3) / 4),
      isResized: false,
      resizeMode: 'auto',
      resizeLock: true,
      // 当前工作图
      width: w,
      height: h,
      dataUrl,
      thumbUrl,
      base64: finalBase64,
      imgEl,
      config: cfg,
      sampleBox: null,
      targetBox: null,
      brandPalette: [],
      brandCarrier: null,
      stale: false,
      traceModel: null,
      traceSeq: 0,
      nodeEditRev: 0,
      editedPathIds: new Set(),
      focusNodePid: null,
      svgEstCache: null,
      elapsedMs: 0,
      previewScale: 1,
      status: 'idle',
      error: '',
      hiddenColors: new Set(),
      colorOverrides: new Map(),
      deletedIds: new Set(),
      undoStack: [],
      redoStack: [],
      soloColor: null,
      selectedColor: null,
      exportOpts: {
        format: 'pdf',
        unit: 'mm',
        widthVal: wMm,
        heightVal: hMm,
        lockRatio: true,
        dpi,
        includeViewBox: true,
        groupByColor: true,
        compoundByColor: false,
        precision: 2,
      },
      zoom: 1,
      panX: 0,
      panY: 0,
      splitPos: 0.5,
      hasFitted: false,
    };
    appState.docs.push(doc);
    if (!firstAdded) firstAdded = doc;
  }

  if (!firstAdded) return;
  if (appState.docs.length >= 1) {
    appState.batchDockOpen = true;
  }
  collage?.refreshTraceAssets();
  selectDoc(firstAdded.id);
}

function selectDoc(id) {
  appState.activeId = id;
  appState.lastNodeCache = null;
  const doc = activeDoc();
  syncAllUI();
  if (!doc) return;

  ui.origImg.src = doc.dataUrl;
  ui.sideOrigImg.src = doc.dataUrl;
  for (const b of [ui.artboard, ui.sideBoardLeft, ui.sideBoardRight]) {
    b.style.width = `${doc.width}px`;
    b.style.height = `${doc.height}px`;
  }
  setRoiDrawMode(null);
  renderRoiBoxes();
  syncResizeControls();
  if (!doc.hasFitted) {
    requestAnimationFrame(() => fitCanvas());
    doc.hasFitted = true;
  } else {
    applyTransform();
  }
  updateSplitVisual();
  if (doc.status === 'idle') {
    runTrace(doc, { forPreview: true });
  } else {
    renderVectorSvg();
    updateNodeOverlay();
    renderPalettePanel();
    updateTelemetry();
  }
}

function closeDoc(id) {
  const idx = appState.docs.findIndex((d) => d.id === id);
  if (idx === -1) return;
  appState.docs.splice(idx, 1);
  if (appState.docs.length === 0) appState.batchDockOpen = false;
  collage?.refreshTraceAssets();
  if (appState.activeId === id) {
    const next = appState.docs[idx] || appState.docs[idx - 1] || null;
    appState.activeId = next ? next.id : null;
    if (next) selectDoc(next.id);
    else {
      ui.origImg.removeAttribute('src');
      ui.sideOrigImg.removeAttribute('src');
      const peekImg = $('sidePeekImg');
      if (peekImg) {
        peekImg.removeAttribute('src');
        peekImg.classList.add('hidden');
      }
      ui.vecSvg.innerHTML = '';
      ui.sideVecSvg.innerHTML = '';
      ui.nodeSvg.innerHTML = '';
      ui.tracingPill.classList.add('hidden');
      syncAllUI();
    }
  } else {
    renderTabs();
    renderBatchDock();
  }
}

// ==================== 图像预处理（含 0.3.5 渐变取轮廓 & 品牌色板）与 VTracer 1.0 执行 ====================
function markDocStale(doc) {
  if (!doc) return;
  doc.stale = true;
  if (doc.id === appState.activeId) {
    ui.stalePill.classList.remove('hidden');
  }
}

function resolveTraceEngine(cfg) {
  const pref = cfg?.engine || 'auto';
  if (cfg?.mode === 'pixel') return 'vtracer';
  if (cfg?.clustering === 'bw' && cfg?.adaptive && !cfg?.gradientOutline) return 'subpixel';
  if (pref === 'vtracer') return 'vtracer';
  if (pref === 'subpixel') return 'subpixel';
  if (pref === 'vectorfree' || pref === 'auto') {
    return appState.hasVectorFree ? 'vectorfree' : 'subpixel';
  }
  return 'subpixel';
}

function prepareRaster(doc, { forPreview = true } = {}) {
  const cfg = doc.config;
  const resolvedEngine = resolveTraceEngine(cfg);
  const useVectorFree = resolvedEngine === 'vectorfree';
  const allowSubpixel = resolvedEngine === 'subpixel';
  const isMonoCfg = cfg.clustering === 'bw' || Boolean(cfg.gradientOutline);
  const maxDim = Math.max(doc.width, doc.height);
  const previewCap = isMonoCfg ? MONO_PREVIEW_MAX_DIM : PREVIEW_MAX_DIM;
  // VectorFree 走原图全分辨率（与旧版 0.3.13 一致，不压缩 8K 清晰度）
  const needScale = !useVectorFree && forPreview && maxDim > previewCap;
  const scale = needScale ? previewCap / maxDim : 1;
  const tw = Math.max(1, Math.round(doc.width * scale));
  const th = Math.max(1, Math.round(doc.height * scale));
  const canSubpixel = allowSubpixel && cfg.mode !== 'pixel' && tw * th <= SUBPIXEL_MAX_PIXELS;
  const spSimplify = scale < 1 ? cfg.simplify * scale : cfg.simplify;
  const spSpeckle = scale < 1 ? Math.max(1, Math.round(cfg.filterSpeckle * scale)) : cfg.filterSpeckle;
  const spStraighten = cfg.mode === 'spline' && cfg.straightenLines !== false;

  // 1. 0.3.5 渐变取轮廓（RGB 最大通道差 / 透明度灰度掩模 -> 亚像素单色矢量轮廓）
  if (cfg.gradientOutline) {
    const mask = buildGradientMaskPng(doc.imgEl, tw, th, {
      contrastBias: cfg.gradientBias || 0,
      brightness: cfg.brightness || 0,
      contrast: cfg.contrast || 0,
    });
    if (canSubpixel && mask.rgba) {
      const localSvg = traceMonoSubpixelToSvg(mask.rgba, tw, th, {
        adaptive: false,
        threshold: 128,
        simplify: spSimplify,
        filterSpeckle: spSpeckle,
        mode: cfg.mode,
        straightenLines: spStraighten,
        pathPrecision: cfg.pathPrecision ?? 2,
      });
      return { base64: null, localSvg, scale, overrideCli: null, carrierHint: null, brandColors: [] };
    }
    return {
      base64: mask.base64,
      useVectorFree,
      scale,
      overrideCli: useVectorFree ? { blackWhite: true } : { clustering: 'bw', hierarchical: 'stacked', adaptive: false, threshold: 128 },
      carrierHint: useVectorFree ? '#ffffff' : null,
      brandColors: [],
    };
  }

  const isMono = cfg.clustering === 'bw' || Boolean(cfg.gradientOutline);
  const needFilter = cfg.contrast !== 0 || cfg.brightness !== 0;

  // 1B. 黑白线稿 / 扫描自适应：优先走亚像素等值线 + Schneider 拟合（保留 50% 真实笔画粗细、小字与方角）
  if (isMono && canSubpixel) {
    const canvas = document.createElement('canvas');
    canvas.width = tw;
    canvas.height = th;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(doc.imgEl, 0, 0, tw, th);
    const imgData = ctx.getImageData(0, 0, tw, th);
    if (needFilter) applyToneLUT(imgData.data, cfg.brightness || 0, cfg.contrast || 0);
    const localSvg = traceMonoSubpixelToSvg(imgData.data, tw, th, {
      adaptive: Boolean(cfg.adaptive),
      adaptiveWindow: cfg.adaptiveWindow ? Math.round(cfg.adaptiveWindow * scale) : 0,
      adaptiveT: cfg.adaptiveT ?? 15,
      threshold: cfg.threshold ?? 138,
      simplify: spSimplify,
      filterSpeckle: spSpeckle,
      mode: cfg.mode,
      straightenLines: spStraighten,
      pathPrecision: cfg.pathPrecision ?? 2,
    });
    return { base64: null, localSvg, scale, overrideCli: null, carrierHint: null, brandColors: [] };
  }

  // 1C. VectorFree 0.5.0（旧版 0.3.13 同款全分辨率引擎：无损透传原图字节，品牌色板/渐变掩模复用前处理结果）
  if (useVectorFree) {
    if (cfg.smartColors || (doc.targetBox && !isMono)) {
      const plan = prepareBrandTracePng(doc.imgEl, tw, th, {
        sampleBox: doc.sampleBox,
        targetBox: doc.targetBox,
        count: cfg.brandCount || 6,
        clearEdge: Boolean(cfg.clearEdge && doc.targetBox),
        brightness: cfg.brightness || 0,
        contrast: cfg.contrast || 0,
      });
      if (plan.active && plan.base64) {
        const overrideCli = {};
        if (plan.palette?.length >= 2) overrideCli.palette = plan.palette;
        return { base64: plan.base64, useVectorFree: true, scale: 1, overrideCli, carrierHint: plan.carrier, brandColors: plan.colors || [] };
      }
    }
    if (!needFilter && /^image\/(png|jpeg|webp|gif|bmp)$/i.test(doc.mime)) {
      return { base64: doc.base64, useVectorFree: true, scale: 1, overrideCli: null, carrierHint: isMono ? '#ffffff' : null, brandColors: [] };
    }
    const canvas = document.createElement('canvas');
    canvas.width = tw;
    canvas.height = th;
    const ctx = canvas.getContext('2d', { willReadFrequently: needFilter });
    ctx.drawImage(doc.imgEl, 0, 0, tw, th);
    if (needFilter) {
      const imgData = ctx.getImageData(0, 0, tw, th);
      applyToneLUT(imgData.data, cfg.brightness || 0, cfg.contrast || 0);
      ctx.putImageData(imgData, 0, 0);
    }
    return { base64: canvas.toDataURL('image/png').split(',')[1], useVectorFree: true, scale: 1, overrideCli: null, carrierHint: isMono ? '#ffffff' : null, brandColors: [] };
  }

  // 2. 0.3.5 品牌色板 · 7 色相家族智能主色 + 框选取色/框选描摹范围 + 贴框清理
  if (cfg.smartColors || (doc.targetBox && !isMono)) {
    const plan = prepareBrandTracePng(doc.imgEl, tw, th, {
      sampleBox: doc.sampleBox,
      targetBox: doc.targetBox,
      count: cfg.brandCount || 6,
      clearEdge: Boolean(cfg.clearEdge && doc.targetBox),
      brightness: cfg.brightness || 0,
      contrast: cfg.contrast || 0,
    });
    if (plan.active && plan.base64) {
      const overrideCli = {};
      if (plan.palette?.length >= 2) {
        overrideCli.palette = plan.palette;
        delete overrideCli.maxColors;
      }
      return {
        base64: plan.base64,
        scale,
        overrideCli,
        carrierHint: plan.carrier,
        brandColors: plan.colors || [],
      };
    }
  }

  const isColorMode = !isMono;
  const cleanFixedPal = cfg.usePalette && Array.isArray(cfg.palette)
    ? cfg.palette.filter((h) => typeof h === 'string' && /^#[0-9a-f]{6}$/i.test(h))
    : [];
  const wantTwoColorSubpixel = isColorMode && canSubpixel && (
    (cfg.usePalette && cleanFixedPal.length === 2) ||
    (!cfg.usePalette && cfg.useMaxColors && cfg.maxColors === 2)
  );
  if (wantTwoColorSubpixel) {
    const canvas = document.createElement('canvas');
    canvas.width = tw;
    canvas.height = th;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(doc.imgEl, 0, 0, tw, th);
    const imgData = ctx.getImageData(0, 0, tw, th);
    if (needFilter) applyToneLUT(imgData.data, cfg.brightness || 0, cfg.contrast || 0);
    const pal2 = cleanFixedPal.length === 2
      ? cleanFixedPal
      : extractShadowAwarePalette(imgData.data, tw, th, 2, { areaExponent: cfg.preserveShadows ? 0.22 : 0.65 });
    if (pal2?.length === 2) {
      const res2 = traceTwoColorSubpixelToSvg(imgData.data, tw, th, pal2[0], pal2[1], {
        hierarchical: cfg.hierarchical || 'cutout',
        simplify: spSimplify,
        filterSpeckle: spSpeckle,
        mode: cfg.mode,
        straightenLines: spStraighten,
        pathPrecision: cfg.pathPrecision ?? 2,
      });
      if (res2) {
        return { base64: null, localSvg: res2.svg, scale, overrideCli: null, carrierHint: res2.bgHex, brandColors: [] };
      }
    }
  }

  const wantStackedSnap = isColorMode && cfg.hierarchical === 'stacked' && (cfg.useMaxColors || cfg.usePalette) && cfg.mode !== 'pixel';
  const wantDefringe = isColorMode && cfg.defringe !== false && cfg.mode !== 'pixel';
  const wantShadows = isColorMode && Boolean(cfg.preserveShadows) && cfg.useMaxColors && !cfg.usePalette;

  if (wantStackedSnap || wantDefringe || wantShadows) {
    const cleaned = prepareColorCleanPng(doc.imgEl, tw, th, {
      brightness: cfg.brightness || 0,
      contrast: cfg.contrast || 0,
      defringe: wantDefringe,
      preserveShadows: wantShadows,
      useMaxColors: Boolean(cfg.useMaxColors),
      maxColors: cfg.maxColors || 6,
      usePalette: Boolean(cfg.usePalette),
      fixedPalette: cfg.palette,
      snapForStacked: wantStackedSnap,
    });
    const overrideCli = cleaned.snappedToPalette && cleaned.palette?.length >= 2
      ? { clustering: 'color-cluster', palette: cleaned.palette }
      : (cleaned.palette?.length >= 2 ? { palette: cleaned.palette } : null);
    return {
      base64: cleaned.base64,
      scale,
      overrideCli,
      carrierHint: null,
      brandColors: [],
    };
  }

  if (!needScale && !needFilter && /^image\/(png|jpeg|webp|gif|bmp)$/i.test(doc.mime)) {
    return { base64: doc.base64, scale: 1, overrideCli: null, carrierHint: null, brandColors: [] };
  }

  const canvas = document.createElement('canvas');
  canvas.width = tw;
  canvas.height = th;
  const ctx = canvas.getContext('2d', { willReadFrequently: needFilter });
  ctx.drawImage(doc.imgEl, 0, 0, tw, th);
  if (needFilter) {
    const imgData = ctx.getImageData(0, 0, tw, th);
    applyToneLUT(imgData.data, cfg.brightness || 0, cfg.contrast || 0);
    ctx.putImageData(imgData, 0, 0);
  }
  const pngUrl = canvas.toDataURL('image/png');
  return { base64: pngUrl.split(',')[1], scale, overrideCli: null, carrierHint: null, brandColors: [] };
}

let activeRangeDrag = false;
let pendingTraceAfterDrag = false;

function scheduleTrace(delay = 140) {
  const doc = activeDoc();
  if (!doc) return;
  if (!appState.liveTrace) {
    markDocStale(doc);
    return;
  }
  // 拖动参数滑块期间暂缓重算，松手后立即执行，彻底避免大图描摹卡顿拖动手感
  if (activeRangeDrag) {
    pendingTraceAfterDrag = true;
    return;
  }
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => runTrace(doc, { forPreview: true }), delay);
}

async function runTrace(doc, { forPreview = true, cancelPrevious = true, preserveEdits = false, restoreEdits = null } = {}) {
  if (!doc) return null;
  const seq = (doc.traceSeq = (doc.traceSeq || 0) + 1);
  doc.status = 'tracing';
  doc.error = '';
  if (doc.id === appState.activeId) {
    ui.tracingPill.classList.remove('hidden');
  }
  renderBatchDock();

  const t0 = performance.now();
  const prep = prepareRaster(doc, { forPreview });
  const { base64, localSvg, scale } = prep;
  const usedSubpixel = typeof localSvg === 'string';
  const usedVectorFree = !usedSubpixel && Boolean(prep.useVectorFree);
  const cliOpts = usedSubpixel
    ? null
    : (usedVectorFree ? buildVectorFreePayload(doc.config) : buildCliPayload(doc.config));
  if (cliOpts && prep.overrideCli) {
    Object.assign(cliOpts, prep.overrideCli);
    if (!usedVectorFree && prep.overrideCli.palette) delete cliOpts.maxColors;
    if (!usedVectorFree && prep.overrideCli.clustering === 'bw') {
      delete cliOpts.watershedDetail;
      delete cliOpts.colorPrecision;
      delete cliOpts.gradientStep;
      delete cliOpts.maxColors;
      delete cliOpts.palette;
    }
  }
  if (cliOpts && !usedVectorFree && scale < 1) {
    if (cliOpts.simplify) cliOpts.simplify = Number((cliOpts.simplify * scale).toFixed(2));
    if (cliOpts.filterSpeckle) cliOpts.filterSpeckle = Math.max(1, Math.round(cliOpts.filterSpeckle * scale * scale));
  }

  try {
    const res = usedSubpixel
      ? { svg: localSvg, elapsedMs: Math.max(1, Math.round(performance.now() - t0)) }
      : await bridge.traceImage(base64, cliOpts, { cancelPrevious });
    if (seq !== doc.traceSeq) {
      return null;
    }
    const wantStraighten = !usedSubpixel && !usedVectorFree && doc.config.mode === 'spline' && doc.config.straightenLines !== false;
    const isColorStacked = !usedSubpixel && !usedVectorFree && doc.config.clustering !== 'bw' && !doc.config.gradientOutline && doc.config.hierarchical === 'stacked';
    const model = parseTracedSvg(res.svg, Math.round(doc.width * scale), Math.round(doc.height * scale), {
      carrierHint: prep.carrierHint,
      straighten: wantStraighten,
      stripHairlines: isColorStacked,
    });
    const prevHidden = new Set(doc.hiddenColors);
    const prevOverrides = new Map(doc.colorOverrides);

    doc.traceModel = model;
    doc.usedSubpixel = usedSubpixel;
    doc.usedVectorFree = usedVectorFree;
    doc.nodeEditRev = 0;
    doc.editedPathIds = new Set();
    doc.focusNodePid = null;
    if (doc.id === appState.activeId) appState.selectedNodes.clear();
    doc.svgEstCache = null;
    doc.brandPalette = prep.brandColors || [];
    doc.brandCarrier = prep.carrierHint || null;
    doc.stale = false;
    doc.elapsedMs = Math.max(1, Math.round(res.elapsedMs ?? (performance.now() - t0)));
    doc.previewScale = scale;
    doc.status = 'done';
    doc.deletedIds = new Set();
    doc.soloColor = null;

    if (restoreEdits) {
      const validColors = new Set(model.colors.map((m) => m.origColor));
      const validPids = new Set(model.paths.map((p) => p.id));
      doc.hiddenColors = new Set((restoreEdits.hiddenColors || []).filter((c) => validColors.has(c)));
      doc.colorOverrides = new Map((restoreEdits.colorOverrides || []).filter(([c]) => validColors.has(c)));
      doc.deletedIds = new Set((restoreEdits.deletedIds || []).filter((id) => validPids.has(id)));
      doc.soloColor = restoreEdits.soloColor && validColors.has(restoreEdits.soloColor) ? restoreEdits.soloColor : null;
    } else if (preserveEdits) {
      doc.hiddenColors = new Set([...prevHidden].filter((c) => model.colors.some((m) => m.origColor === c)));
      doc.colorOverrides = new Map([...prevOverrides].filter(([c]) => model.colors.some((m) => m.origColor === c)));
      if (doc.config.autoRemoveBg && (usedVectorFree || (doc.config.clustering !== 'bw' && !doc.config.gradientOutline)) && model.outerBgPathIds?.length) {
        for (const pid of model.outerBgPathIds) doc.deletedIds.add(pid);
      }
    } else {
      doc.hiddenColors = new Set();
      doc.colorOverrides = new Map();
      if (doc.config.autoRemoveBg && (usedVectorFree || (doc.config.clustering !== 'bw' && !doc.config.gradientOutline))) {
        if (model.outerBgPathIds?.length) {
          for (const pid of model.outerBgPathIds) doc.deletedIds.add(pid);
        } else {
          const bg = model.colors.find((c) => c.isLikelyBg);
          if (bg) doc.hiddenColors.add(bg.origColor);
        }
      }
    }

    if (doc.id === appState.activeId) {
      appState.lastNodeCache = null;
      ui.tracingPill.classList.add('hidden');
      ui.stalePill.classList.add('hidden');
      updateSoloBar();
      renderVectorSvg();
      updateNodeOverlay();
      renderPalettePanel();
      renderMiniPalette();
      renderBrandSwatches();
      updateTelemetry();
      updateArtMeta();
      updateQuickBgLed();
      if (appState.tab === 'export') updateExportEstimate();
    }
    renderBatchDock();
    collage?.refreshTraceAssets();
    return model;
  } catch (err) {
    if (err.name === 'AbortError' || /cancelled|canceled/i.test(String(err.message))) {
      if (seq === doc.traceSeq) {
        doc.status = doc.traceModel ? 'done' : 'idle';
        if (doc.id === appState.activeId) {
          ui.tracingPill.classList.add('hidden');
        }
        renderBatchDock();
      }
      return null;
    }
    if (seq !== doc.traceSeq) return null;
    doc.status = 'error';
    doc.error = err.message || '描摹失败';
    if (doc.id === appState.activeId) {
      ui.tracingPill.classList.add('hidden');
      showToast('描摹失败', doc.error, { error: true, duration: 4000 });
    }
    renderBatchDock();
    return null;
  }
}

// ==================== 画布渲染 ====================
function renderVectorSvg() {
  const doc = activeDoc();
  const svg = ui.vecSvg;
  svg.innerHTML = '';
  if (!doc?.traceModel) {
    ui.sideVecSvg.innerHTML = '';
    return;
  }

  const model = doc.traceModel;
  svg.setAttribute('viewBox', `0 0 ${model.width} ${model.height}`);
  svg.setAttribute('preserveAspectRatio', 'none');

  const isWire = appState.view === 'wireframe';
  const isNodes = appState.view === 'nodes';
  const isEraser = appState.tool === 'eraser';
  const frag = document.createDocumentFragment();

  if ((doc.config.clustering === 'bw' || doc.config.gradientOutline) && !model.hasOwnBg && doc.config.autoRemoveBg === false && !isWire) {
    const bgRect = document.createElementNS(SVG_NS, 'rect');
    bgRect.setAttribute('x', '0');
    bgRect.setAttribute('y', '0');
    bgRect.setAttribute('width', String(model.width));
    bgRect.setAttribute('height', String(model.height));
    bgRect.setAttribute('fill', '#ffffff');
    frag.appendChild(bgRect);
  }

  for (const p of model.paths) {
    if (doc.deletedIds.has(p.id)) continue;
    if (doc.soloColor && p.origColor !== doc.soloColor) continue;
    if (!doc.soloColor && doc.hiddenColors.has(p.origColor)) continue;

    const el = document.createElementNS(SVG_NS, 'path');
    el.setAttribute('d', p.rawD);
    el.dataset.pid = String(p.id);
    el.dataset.origColor = p.origColor;
    if (p.fillRule) el.setAttribute('fill-rule', p.fillRule);

    const fill = doc.colorOverrides.get(p.origColor) || p.origColor;

    if (isWire) {
      el.setAttribute('fill', 'none');
      el.setAttribute('stroke', appState.bg === 'dark' ? '#e7e4dc' : '#2b2a28');
      el.setAttribute('stroke-width', '1');
      el.setAttribute('vector-effect', 'non-scaling-stroke');
    } else if (isNodes) {
      el.setAttribute('fill', fill);
      el.setAttribute('fill-opacity', appState.dimFillInNodes ? '0.28' : '0.88');
      const highlight = doc.selectedColor === p.origColor;
      el.setAttribute('stroke', highlight ? '#2563eb' : (doc.config.hierarchical === 'cutout' ? '#2563eb' : '#4a4843'));
      el.setAttribute('stroke-width', highlight ? '2' : '1.25');
      el.setAttribute('vector-effect', 'non-scaling-stroke');
    } else {
      el.setAttribute('fill', fill);
      if (doc.selectedColor && doc.selectedColor === p.origColor && appState.tab === 'palette') {
        el.setAttribute('stroke', '#2563eb');
        el.setAttribute('stroke-width', '1.8');
        el.setAttribute('vector-effect', 'non-scaling-stroke');
      }
    }

    if (isEraser) el.classList.add('erase-hover');
    frag.appendChild(el);
  }
  svg.appendChild(frag);

  // 同步并排对照视图的右侧矢量 SVG
  if (appState.view === 'side') {
    ui.sideVecSvg.setAttribute('viewBox', `0 0 ${model.width} ${model.height}`);
    ui.sideVecSvg.setAttribute('preserveAspectRatio', 'none');
    ui.sideVecSvg.innerHTML = svg.innerHTML;
  } else {
    ui.sideVecSvg.innerHTML = '';
  }
}

function renderRoiBoxes() {
  const doc = activeDoc();
  const applyBox = (el, box) => {
    if (!el) return;
    if (!box || box.w <= 0.002 || box.h <= 0.002) {
      el.classList.add('hidden');
      return;
    }
    el.classList.remove('hidden');
    el.style.left = `${(box.x * 100).toFixed(3)}%`;
    el.style.top = `${(box.y * 100).toFixed(3)}%`;
    el.style.width = `${(box.w * 100).toFixed(3)}%`;
    el.style.height = `${(box.h * 100).toFixed(3)}%`;
    el.style.borderWidth = '2px';
    const tag = el.querySelector('span');
    if (tag) tag.style.transform = '';
  };
  applyBox(ui.roiSampleBox, doc?.sampleBox);
  applyBox(ui.roiTargetBox, doc?.targetBox);
  applyBox(ui.sideRoiSample, doc?.sampleBox);
  applyBox(ui.sideRoiTarget, doc?.targetBox);
  if (ui.rowClearEdge) {
    ui.rowClearEdge.classList.toggle('hidden', !doc?.targetBox);
  }
}

function updateNodeToolbar() {
  const doc = activeDoc();
  const hasSel = appState.view === 'nodes' && appState.selectedNodes.size > 0;
  if (ui.btnNodeDelete) ui.btnNodeDelete.disabled = !hasSel;
  if (ui.btnNodeStraighten) ui.btnNodeStraighten.disabled = !hasSel;
  if (ui.btnNodeShowAll) ui.btnNodeShowAll.classList.toggle('hidden', doc?.focusNodePid == null);
}

function updateNodeOverlay() {
  const doc = activeDoc();
  const visible = Boolean(doc?.traceModel) && appState.view === 'nodes' && !appState.peekOrig;
  ui.layerNodes.classList.toggle('hidden', !visible);
  ui.nodeSubBar.classList.toggle('hidden', appState.view !== 'nodes');
  updateNodeToolbar();
  if (!visible) return;

  const model = doc.traceModel;
  const focusPid = doc.focusNodePid ?? null;
  const cacheKey = `${doc.id}|${doc.hiddenColors.size}|${doc.deletedIds.size}|${doc.soloColor || ''}|${model.paths.length}|${doc.nodeEditRev || 0}|${focusPid ?? ''}`;
  if (!appState.lastNodeCache || appState.lastNodeCache.key !== cacheKey) {
    appState.lastNodeCache = {
      key: cacheKey,
      data: extractNodeOverlay(model.paths, doc.hiddenColors, doc.deletedIds, doc.soloColor, 2600, focusPid),
    };
  }
  const { corners, smooths, handles, truncated, anchorMap } = appState.lastNodeCache.data;
  for (const k of Array.from(appState.selectedNodes)) {
    if (!anchorMap.has(k)) appState.selectedNodes.delete(k);
  }
  updateNodeToolbar();

  ui.nodeTruncHint.classList.toggle('hidden', !truncated);
  if (truncated) ui.nodeTruncHint.textContent = '仅显示前 2600 点（点击任意色块可单独编辑）';

  const svg = ui.nodeSvg;
  svg.setAttribute('viewBox', `0 0 ${model.width} ${model.height}`);
  svg.setAttribute('preserveAspectRatio', 'none');

  // 保证锚点与手柄在任意缩放倍数下保持恒定屏幕像素大小
  const pxPerUnit = doc.zoom * (doc.width / model.width);
  const inv = 1 / Math.max(0.05, pxPerUnit);
  const sw = (1.25 * inv).toFixed(3);
  const sq = (6.4 * inv).toFixed(3);
  const sqHalf = (3.2 * inv).toFixed(3);
  const sqSel = (8.4 * inv).toFixed(3);
  const sqSelHalf = (4.2 * inv).toFixed(3);
  const cr = (3.5 * inv).toFixed(3);
  const crSel = (4.8 * inv).toFixed(3);
  const hr = (2.6 * inv).toFixed(3);
  const hitR = (7.5 * inv).toFixed(3);

  const chunks = [];
  if (appState.showHandles && handles.length > 0) {
    const lineD = handles.map((h) => `M${h.ax.toFixed(2)},${h.ay.toFixed(2)}L${h.hx.toFixed(2)},${h.hy.toFixed(2)}`).join('');
    chunks.push(`<path d="${lineD}" stroke="#d99b18" stroke-width="${(0.95 * inv).toFixed(3)}" fill="none" opacity="0.88" pointer-events="none"/>`);
    const dots = handles
      .map((h) => `<circle data-handle-key="${h.key}" cx="${h.hx.toFixed(2)}" cy="${h.hy.toFixed(2)}" r="${hr}"/>`)
      .join('');
    chunks.push(`<g fill="#ecb22e" stroke="#2b2a28" stroke-width="${(0.75 * inv).toFixed(3)}">${dots}</g>`);
  }
  if (corners.length > 0) {
    const rects = [];
    for (const pt of corners) {
      const sel = appState.selectedNodes.has(pt.key);
      if (sel) {
        rects.push(`<rect data-node-key="${pt.key}" x="${(pt.x - sqSelHalf).toFixed(2)}" y="${(pt.y - sqSelHalf).toFixed(2)}" width="${sqSel}" height="${sqSel}" fill="#df4a38" stroke="#ffffff" stroke-width="${(1.5 * inv).toFixed(3)}"/>`);
      } else {
        rects.push(`<rect data-node-key="${pt.key}" x="${(pt.x - sqHalf).toFixed(2)}" y="${(pt.y - sqHalf).toFixed(2)}" width="${sq}" height="${sq}"/>`);
      }
    }
    chunks.push(`<g fill="#ffffff" stroke="#2563eb" stroke-width="${sw}">${rects.join('')}</g>`);
  }
  if (smooths.length > 0) {
    const circs = [];
    for (const pt of smooths) {
      const sel = appState.selectedNodes.has(pt.key);
      if (sel) {
        circs.push(`<circle data-node-key="${pt.key}" cx="${pt.x.toFixed(2)}" cy="${pt.y.toFixed(2)}" r="${crSel}" fill="#df4a38" stroke="#ffffff" stroke-width="${(1.5 * inv).toFixed(3)}"/>`);
      } else {
        circs.push(`<circle data-node-key="${pt.key}" cx="${pt.x.toFixed(2)}" cy="${pt.y.toFixed(2)}" r="${cr}"/>`);
      }
    }
    chunks.push(`<g fill="#ffffff" stroke="#d99b18" stroke-width="${sw}">${circs.join('')}</g>`);
  }
  // 放大选中点/手柄隐形热区，高缩放下易于拖动
  if (appState.selectedNodes.size > 0) {
    const hits = [];
    for (const k of appState.selectedNodes) {
      const pt = anchorMap.get(k);
      if (pt) hits.push(`<circle data-node-key="${pt.key}" cx="${pt.x.toFixed(2)}" cy="${pt.y.toFixed(2)}" r="${hitR}" fill="transparent"/>`);
    }
    if (appState.showHandles) {
      for (const h of handles) {
        if (appState.selectedNodes.has(h.anchorKey)) {
          hits.push(`<circle data-handle-key="${h.key}" cx="${h.hx.toFixed(2)}" cy="${h.hy.toFixed(2)}" r="${(6.5 * inv).toFixed(3)}" fill="transparent"/>`);
        }
      }
    }
    if (hits.length) chunks.push(`<g>${hits.join('')}</g>`);
  }
  svg.innerHTML = chunks.join('');
}

function clientToModelPoint(doc, clientX, clientY) {
  const r = ui.artboard.getBoundingClientRect();
  return {
    x: ((clientX - r.left) / Math.max(1, r.width)) * doc.traceModel.width,
    y: ((clientY - r.top) / Math.max(1, r.height)) * doc.traceModel.height,
  };
}

function deleteSelectedNodes(explicitKeys = null) {
  const doc = activeDoc();
  const model = doc?.traceModel;
  const cache = appState.lastNodeCache?.data;
  if (!doc || !model || !cache) return false;
  const keys = explicitKeys ? Array.from(explicitKeys) : Array.from(appState.selectedNodes);
  if (keys.length === 0) return false;
  const byPid = new Map();
  for (const k of keys) {
    const a = cache.anchorMap.get(k);
    if (!a) continue;
    if (!byPid.has(a.pid)) byPid.set(a.pid, new Set());
    byPid.get(a.pid).add(a.segIdx);
  }
  if (byPid.size === 0) return false;
  for (const pid of byPid.keys()) doc.editedPathIds.add(pid);
  pushTraceHistory(doc, 'nodes');
  let removed = 0;
  for (const [pid, siSet] of byPid.entries()) {
    const p = model.paths.find((item) => item.id === pid);
    if (!p) continue;
    removed += siSet.size;
    const alive = deletePathAnchors(p, siSet);
    if (!alive) {
      doc.deletedIds.add(pid);
      if (doc.focusNodePid === pid) doc.focusNodePid = null;
    }
  }
  appState.selectedNodes.clear();
  doc.nodeEditRev = (doc.nodeEditRev || 0) + 1;
  doc.svgEstCache = null;
  appState.lastNodeCache = null;
  renderVectorSvg();
  updateNodeOverlay();
  updateTelemetry();
  renderBatchDock();
  if (appState.tab === 'export') updateExportEstimate();
  showToast(`已删除 ${removed} 个节点`, '', { undoable: true });
  return true;
}

function straightenSelectedNodes() {
  const doc = activeDoc();
  const model = doc?.traceModel;
  const cache = appState.lastNodeCache?.data;
  if (!doc || !model || !cache || appState.selectedNodes.size === 0) return;
  const byPid = new Map();
  for (const k of appState.selectedNodes) {
    const a = cache.anchorMap.get(k);
    if (!a) continue;
    if (!byPid.has(a.pid)) byPid.set(a.pid, []);
    byPid.get(a.pid).push(a);
  }
  if (byPid.size === 0) return;
  for (const pid of byPid.keys()) doc.editedPathIds.add(pid);
  const preSnap = captureTraceSnapshot(doc, 'nodes');
  let changed = 0;
  for (const [pid, anchors] of byPid.entries()) {
    const p = model.paths.find((item) => item.id === pid);
    if (p) changed += straightenPathAnchors(p, anchors);
  }
  if (changed === 0) {
    showToast('所选相邻线段已是直线');
    return;
  }
  doc.undoStack.push(preSnap);
  if (doc.undoStack.length > 40) doc.undoStack.shift();
  doc.redoStack.length = 0;
  updateUndoBtn();
  doc.nodeEditRev = (doc.nodeEditRev || 0) + 1;
  doc.svgEstCache = null;
  appState.lastNodeCache = null;
  renderVectorSvg();
  updateNodeOverlay();
  updateTelemetry();
  renderBatchDock();
  showToast(`已拉直 ${changed} 条曲线段`, '', { undoable: true });
}

function updateCanvasVisibility() {
  const doc = activeDoc();
  if (!doc) return;
  const isSide = appState.view === 'side';
  const view = (appState.peekOrig && !isSide) ? 'original' : appState.view;
  const isSplit = view === 'split';
  const showOrig = isSplit || view === 'original';
  const showVec = !appState.peekOrig && view !== 'original' && !isSide;

  ui.artboardTransform.classList.toggle('hidden', isSide);
  ui.sideCompare.classList.toggle('hidden', !isSide);
  ui.layerOrig.classList.toggle('hidden', !showOrig);
  ui.layerVec.classList.toggle('hidden', !showVec);
  ui.splitLine.classList.toggle('hidden', !isSplit);
  ui.badgeOrig.classList.toggle('hidden', !isSplit);
  ui.badgeVec.classList.toggle('hidden', !isSplit);

  if (isSide) {
    let peekImg = $('sidePeekImg');
    if (appState.peekOrig) {
      if (!peekImg) {
        peekImg = document.createElement('img');
        peekImg.id = 'sidePeekImg';
        peekImg.alt = '';
        peekImg.draggable = false;
        peekImg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:fill;pointer-events:none;';
        ui.sideBoardRight.appendChild(peekImg);
      }
      if (peekImg.getAttribute('src') !== doc.dataUrl) peekImg.src = doc.dataUrl;
      peekImg.classList.remove('hidden');
      ui.sideVecSvg.classList.add('hidden');
    } else {
      peekImg?.classList.add('hidden');
      ui.sideVecSvg.classList.remove('hidden');
    }
  } else {
    $('sidePeekImg')?.classList.add('hidden');
    ui.sideVecSvg.classList.remove('hidden');
  }

  if (!isSplit) {
    ui.layerOrig.style.clipPath = 'none';
    ui.layerVec.style.clipPath = 'none';
  } else {
    updateSplitVisual();
  }
  renderVectorSvg();
  updateNodeOverlay();
  renderRoiBoxes();
}

function updateSplitVisual() {
  const doc = activeDoc();
  if (!doc) return;
  const pct = (doc.splitPos * 100).toFixed(2);
  const rightPct = (100 - doc.splitPos * 100).toFixed(2);
  ui.splitLine.style.left = `${pct}%`;
  if (appState.view === 'split' && !appState.peekOrig) {
    ui.layerOrig.style.clipPath = `inset(0 ${rightPct}% 0 0)`;
    ui.layerVec.style.clipPath = `inset(0 0 0 ${pct}%)`;
  }
}

// ==================== 缩放与平移（含并排双栏共享视点） ====================
function activeViewportRect(targetEl = null) {
  if (appState.view === 'side') {
    const pane = targetEl?.closest?.('.side-pane') || ui.sidePaneLeft;
    return pane.getBoundingClientRect();
  }
  return ui.viewport.getBoundingClientRect();
}

function applyTransform() {
  const doc = activeDoc();
  if (!doc) return;
  // 按真实显示像素尺寸渲染画板与 SVG（不使用 CSS scale()），确保 Windows WebView2 (Chromium/Skia)
  // 在任意缩放倍率与 DPI 下均以原生像素重新光栅化矢量曲线与棋盘格，彻底消除放大发虚
  const wStr = `${Math.max(1, doc.width * doc.zoom).toFixed(2)}px`;
  const hStr = `${Math.max(1, doc.height * doc.zoom).toFixed(2)}px`;
  for (const b of [ui.artboard, ui.sideBoardLeft, ui.sideBoardRight]) {
    if (b.style.width !== wStr) b.style.width = wStr;
    if (b.style.height !== hStr) b.style.height = hStr;
  }
  const dpr = window.devicePixelRatio || 1;
  const snapX = Math.round(doc.panX * dpr) / dpr;
  const snapY = Math.round(doc.panY * dpr) / dpr;
  const tf = `translate(${snapX}px, ${snapY}px)`;
  ui.artboardTransform.style.transform = tf;
  ui.sideTfLeft.style.transform = tf;
  ui.sideTfRight.style.transform = tf;
  const pct = Math.round(doc.zoom * 100);
  ui.zoomVal.textContent = `${pct}%`;
  ui.statusZoom.textContent = `${pct}%`;
  const ratio = zoomToSlider(doc.zoom);
  ui.zoomFill.style.width = `${(ratio * 100).toFixed(1)}%`;
  ui.zoomThumb.style.left = `calc(${(ratio * 100).toFixed(1)}% - 6px)`;
  window.__lgSyncVernier?.('zoomVernier', ratio);
  if (appState.view === 'nodes') {
    updateNodeOverlay();
  }
  if (doc.sampleBox || doc.targetBox) {
    renderRoiBoxes();
  }
}

function zoomToSlider(z) {
  const minL = Math.log(MIN_ZOOM);
  const maxL = Math.log(MAX_ZOOM);
  return Math.max(0, Math.min(1, (Math.log(z) - minL) / (maxL - minL)));
}

function sliderToZoom(t) {
  const minL = Math.log(MIN_ZOOM);
  const maxL = Math.log(MAX_ZOOM);
  return Math.exp(minL + Math.max(0, Math.min(1, t)) * (maxL - minL));
}

function fitCanvas() {
  const doc = activeDoc();
  if (!doc) return;
  const rect = activeViewportRect();
  if (rect.width < 40 || rect.height < 40) return;
  const padLeft = appState.view === 'side' ? 76 : 84;
  const padRight = appState.view === 'side' ? 28 : 44;
  const padTop = appState.view === 'side' ? 84 : 86;
  const padBot = 58;
  const availW = Math.max(100, rect.width - padLeft - padRight);
  const availH = Math.max(100, rect.height - padTop - padBot);
  const z = Math.min(availW / doc.width, availH / doc.height, 2.2);
  doc.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));
  doc.panX = padLeft + (availW - doc.width * doc.zoom) / 2;
  doc.panY = padTop + (availH - doc.height * doc.zoom) / 2;
  applyTransform();
}

function zoomAtPoint(newZoom, clientX, clientY, targetEl = null) {
  const doc = activeDoc();
  if (!doc) return;
  const rect = activeViewportRect(targetEl);
  const mx = clientX - rect.left;
  const my = clientY - rect.top;
  const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, newZoom));
  const worldX = (mx - doc.panX) / doc.zoom;
  const worldY = (my - doc.panY) / doc.zoom;
  doc.zoom = clamped;
  doc.panX = mx - worldX * doc.zoom;
  doc.panY = my - worldY * doc.zoom;
  applyTransform();
}

function zoomByFactor(factor) {
  const doc = activeDoc();
  if (!doc) return;
  const rect = activeViewportRect();
  zoomAtPoint(doc.zoom * factor, rect.left + rect.width / 2, rect.top + rect.height / 2);
}

// ==================== UI 同步 ====================
function syncAllUI() {
  const doc = activeDoc();
  const hasDoc = Boolean(doc);
  ui.emptyState.classList.toggle('hidden', hasDoc);
  ui.viewport.classList.toggle('hidden', !hasDoc);
  ui.btnCopySvg.disabled = !hasDoc;
  ui.btnExportTop.disabled = !hasDoc;
  ui.btnCopyBottom.disabled = !hasDoc;
  ui.btnExportBottom.disabled = !hasDoc;
  ui.btnRunTrace.disabled = !hasDoc;
  ui.btnQuickRemoveBg.disabled = !hasDoc;

  renderTabs();
  renderBatchDock();
  syncTraceControls();
  syncResizeControls();
  renderPalettePanel();
  renderMiniPalette();
  renderBrandSwatches();
  syncExportControls();
  updateTelemetry();
  updateArtMeta();
  updateQuickBgLed();
  updateUndoBtn();
  updateSoloBar();
  ui.stalePill.classList.toggle('hidden', !doc?.stale);
  if (hasDoc) updateCanvasVisibility();
}

function renderTabs() {
  const hasAny = appState.docs.length >= 1;
  const multi = appState.docs.length > 1;
  ui.btnBatchToggle.classList.toggle('hidden', !hasAny);
  ui.batchCountBadge.textContent = String(appState.docs.length);
  ui.btnBatchToggle.classList.toggle('pressed', appState.batchDockOpen && hasAny);
  ui.batchExportCard.classList.toggle('hidden', !multi);
  ui.batchExpCount.textContent = `${appState.docs.length} 张`;
}

function renderBatchDock() {
  const show = appState.batchDockOpen && appState.docs.length >= 1;
  const multi = appState.docs.length > 1;
  ui.batchDock.classList.toggle('hidden', !show);
  ui.viewport.classList.toggle('dock-open', show);
  ui.batchMultiActions.classList.toggle('hidden', !multi);
  if (!show) return;

  const doneCount = appState.docs.filter((d) => d.status === 'done').length;
  ui.dockSummary.textContent = `${doneCount} / ${appState.docs.length} 已描`;

  ui.batchList.innerHTML = appState.docs
    .map((d) => {
      const isCur = d.id === appState.activeId;
      const statClass = d.status === 'done' ? 'done' : 'wait';
      const statText = d.status === 'done' ? '✓' : d.status === 'tracing' ? '…' : '待描';
      const sub = d.traceModel
        ? `${d.traceModel.colors.length - d.hiddenColors.size}色 · ${formatBytes(d.svgEstCache?.bytes ?? d.traceModel.rawSvgBytes)}`
        : `${d.width}×${d.height}`;
      return `
        <div class="bitem ${isCur ? 'cur' : ''}" data-doc-id="${d.id}" role="button" tabindex="0" title="${escapeHtml(d.name)}">
          <img src="${d.thumbUrl || d.dataUrl}" alt="" draggable="false" />
          <div class="binfo">
            <b>${escapeHtml(d.name)}</b>
            <span>${sub}</span>
          </div>
          <span class="bstat ${statClass}">${statText}</span>
          <button class="bclose" data-close-id="${d.id}" title="关闭文件" type="button" aria-label="关闭">×</button>
        </div>
      `;
    })
    .join('');
}

function syncTraceControls() {
  const cfg = activeDoc()?.config || DEFAULT_CONFIG;

  for (const el of ui.presetGrid.querySelectorAll('.preset')) {
    el.classList.toggle('picked', el.dataset.preset === cfg.presetId);
  }
  syncKeyGroup(ui.grpClustering, cfg.clustering);
  syncKeyGroup(ui.grpHierarchical, cfg.hierarchical);
  syncKeyGroup(ui.grpMode, cfg.mode);

  const isGrad = Boolean(cfg.gradientOutline);
  const isBrand = Boolean(cfg.smartColors);
  const isBw = cfg.clustering === 'bw' && !isGrad;
  const isWs = cfg.clustering === 'watershed' && !isGrad;
  const isCc = cfg.clustering === 'color-cluster' && !isGrad;
  const isPx = cfg.mode === 'pixel';

  const activeEng = resolveTraceEngine(cfg);
  const isVf = activeEng === 'vectorfree';
  ui.rowHierarchical.classList.toggle('hidden', isBw || isGrad || isVf);
  ui.ctrlSimplify.classList.toggle('hidden', isPx);
  ui.ctrlWatershed.classList.toggle('hidden', !isWs || isVf);
  ui.ctrlColorPrecision.classList.toggle('hidden', !isCc || isVf);
  ui.ctrlGradientStep.classList.toggle('hidden', !isCc || isVf);
  ui.ctrlGradientBias.classList.toggle('hidden', !isGrad);
  ui.ctrlBrandBox.classList.toggle('hidden', !isBrand);
  ui.ctrlBwAdaptive.classList.toggle('hidden', !isBw);
  ui.ctrlThreshold.classList.toggle('hidden', !isBw || cfg.adaptive || isVf);
  ui.ctrlAdaptiveT.classList.toggle('hidden', !isBw || !cfg.adaptive);
  ui.ctrlMaxColors.classList.toggle('hidden', isBw || isGrad || isBrand);

  if (ui.grpEngine) {
    syncKeyGroup(ui.grpEngine, activeEng);
    const vfBtn = ui.grpEngine.querySelector('[data-val="vectorfree"]');
    if (vfBtn) {
      vfBtn.style.opacity = appState.hasVectorFree ? '' : '0.48';
      vfBtn.title = appState.hasVectorFree
        ? '旧版 0.3.13 同款 VectorFree 0.5.0 原图精度引擎'
        : '当前平台未内置 vectorfree-cli（Windows 版已内置并默认启用；macOS 可放入 Resources/bin/vectorfree-cli）';
    }
  }
  if (ui.engineCardMeta) {
    ui.engineCardMeta.textContent = activeEng === 'vectorfree'
      ? 'VECTORFREE 0.5'
      : (activeEng === 'subpixel' ? '亚像素高精度' : 'VTRACER 1.0');
  }
  const cLabel = isGrad ? '渐变取轮廓' : isBrand ? '品牌色板' : isWs ? '分水岭' : isCc ? '聚类' : '黑白';
  const mLabel = isPx ? '像素' : cfg.mode === 'polygon' ? '折线' : '样条';
  ui.detailModeHint.textContent = `${cLabel} · ${mLabel}`;

  const gb = cfg.gradientBias || 0;
  ui.inpGradientBias.value = String(gb);
  ui.valGradientBias.textContent = gb === 0 ? '自动' : (gb > 0 ? `+${gb}` : String(gb));
  ui.valBrandCount.textContent = String(cfg.brandCount || 6);
  setToggle(ui.togClearEdge, Boolean(cfg.clearEdge));
  const doc = activeDoc();
  ui.rowClearEdge.classList.toggle('hidden', !doc?.targetBox);
  renderCustomPresets();
  renderBrandSwatches();

  ui.inpSimplify.value = String(cfg.simplify);
  ui.valSimplify.textContent = cfg.simplify > 0.01 ? `${cfg.simplify.toFixed(1)} px` : '关闭';
  ui.inpWatershed.value = String(cfg.watershedDetail);
  ui.valWatershed.textContent = String(cfg.watershedDetail);
  ui.inpColorPrecision.value = String(cfg.colorPrecision);
  ui.valColorPrecision.textContent = String(cfg.colorPrecision);
  ui.inpGradientStep.value = String(cfg.gradientStep);
  ui.valGradientStep.textContent = String(cfg.gradientStep);
  setToggle(ui.togAdaptive, cfg.adaptive);
  ui.inpThreshold.value = String(cfg.threshold);
  ui.valThreshold.textContent = String(cfg.threshold);
  ui.inpAdaptiveT.value = String(cfg.adaptiveT);
  ui.valAdaptiveT.textContent = `${cfg.adaptiveT}%`;
  ui.inpSpeckle.value = String(cfg.filterSpeckle);
  ui.valSpeckle.textContent = `${cfg.filterSpeckle} px`;
  ui.ctrlStraighten?.classList.toggle('hidden', cfg.mode !== 'spline');
  if (ui.togStraighten) setToggle(ui.togStraighten, cfg.straightenLines !== false);

  setToggle(ui.togMaxColors, cfg.useMaxColors && !cfg.usePalette);
  ui.valMaxColors.textContent = String(cfg.maxColors);
  ui.maxColorsStepper.classList.toggle('disabled', !cfg.useMaxColors || cfg.usePalette);

  const showColorGuard = !isBw && !cfg.gradientOutline && !cfg.smartColors && cfg.mode !== 'pixel';
  ui.ctrlColorGuard?.classList.toggle('hidden', !showColorGuard);
  if (ui.togDefringe) setToggle(ui.togDefringe, cfg.defringe !== false);
  if (ui.togPreserveShadows) setToggle(ui.togPreserveShadows, Boolean(cfg.preserveShadows));

  setToggle(ui.togAutoBg, cfg.autoRemoveBg);
  if (ui.autoBgSub) {
    if (isBw || isGrad) {
      ui.autoBgSub.textContent = cfg.autoRemoveBg
        ? '已开启 · 透明底输出（不含白底框）'
        : '已关闭 · 导出与预览保留纯白底板';
    } else {
      ui.autoBgSub.textContent = cfg.autoRemoveBg
        ? '无损隐藏最外圈底色 · 保留内部高光字'
        : '已关闭 · 保留完整背景色块';
    }
  }
  ui.inpContrast.value = String(cfg.contrast);
  ui.valContrast.textContent = cfg.contrast > 0 ? `+${cfg.contrast}` : String(cfg.contrast);
  ui.inpBrightness.value = String(cfg.brightness);
  ui.valBrightness.textContent = cfg.brightness > 0 ? `+${cfg.brightness}` : String(cfg.brightness);

  const preActive = [];
  if (cfg.contrast !== 0) preActive.push('对比度');
  if (cfg.brightness !== 0) preActive.push('亮度');
  ui.preTag.textContent = preActive.length ? preActive.join(' · ') : '默认';
  ui.preTag.classList.toggle('muted', preActive.length === 0);

  setToggle(ui.togFixedPalette, cfg.usePalette);
  ui.fixedPalTag.textContent = cfg.usePalette && cfg.palette.length ? `${cfg.palette.length} 色锁定` : '关闭';
  ui.fixedPalTag.classList.toggle('muted', !cfg.usePalette || cfg.palette.length === 0);
  renderFixedSwatches();
}

function renderBrandSwatches() {
  const doc = activeDoc();
  if (!doc?.config.smartColors || !doc.brandPalette?.length) {
    ui.brandSwatchesRow.classList.add('hidden');
    return;
  }
  ui.brandSwatchesRow.classList.remove('hidden');
  ui.brandSwatchesRow.innerHTML =
    doc.brandPalette.map((hex) => `<i style="background:${hex}" title="主色 ${hex.toUpperCase()}"></i>`).join('') +
    (doc.brandCarrier ? `<i class="removed" style="background:${doc.brandCarrier}" title="识别底色 ${doc.brandCarrier.toUpperCase()}"></i>` : '') +
    `<span>${doc.brandPalette.length} 主色</span>`;
}

function syncResizeControls() {
  const doc = activeDoc();
  if (!doc) {
    ui.inpResizeW.value = '';
    ui.inpResizeH.value = '';
    ui.resizeTag.textContent = '原尺寸';
    ui.resizeTag.classList.add('muted');
    return;
  }
  ui.inpResizeW.value = String(doc.width);
  ui.inpResizeH.value = String(doc.height);
  ui.btnResizeLock.classList.toggle('on', doc.resizeLock);
  syncKeyGroup(ui.grpResizeMode, doc.resizeMode || 'auto');
  if (doc.isResized) {
    const ratio = (doc.width / doc.origWidth).toFixed(1).replace(/\.0$/, '');
    ui.resizeTag.textContent = `${ratio}× · ${doc.width}×${doc.height}`;
    ui.resizeTag.classList.remove('muted');
  } else {
    ui.resizeTag.textContent = `${doc.origWidth}×${doc.origHeight}`;
    ui.resizeTag.classList.add('muted');
  }
}

async function applyDocResize(targetW, targetH) {
  const doc = activeDoc();
  if (!doc) return;
  const clamped = clampResizeDims(targetW, targetH);
  const res = resampleImageToPng(doc.origImgEl, clamped.width, clamped.height, doc.resizeMode || 'auto');
  const imgEl = await loadImage(res.dataUrl);
  doc.width = res.width;
  doc.height = res.height;
  doc.dataUrl = res.dataUrl;
  doc.thumbUrl = makeThumbDataUrl(imgEl, 140);
  doc.base64 = res.base64;
  doc.imgEl = imgEl;
  doc.size = res.size;
  doc.isResized = res.width !== doc.origWidth || res.height !== doc.origHeight;
  doc.traceModel = null;
  doc.svgEstCache = null;
  doc.stale = true;
  // 同步更新导出物理尺寸
  const dpi = doc.exportOpts.dpi || 300;
  if (doc.exportOpts.unit === 'px') {
    doc.exportOpts.widthVal = res.width;
    doc.exportOpts.heightVal = res.height;
  } else {
    const mul = doc.exportOpts.unit === 'cm' ? 2.54 : 25.4;
    doc.exportOpts.widthVal = (res.width / dpi) * mul;
    doc.exportOpts.heightVal = (res.height / dpi) * mul;
  }
  ui.origImg.src = doc.dataUrl;
  ui.sideOrigImg.src = doc.dataUrl;
  for (const b of [ui.artboard, ui.sideBoardLeft, ui.sideBoardRight]) {
    b.style.width = `${doc.width}px`;
    b.style.height = `${doc.height}px`;
  }
  syncResizeControls();
  syncExportControls();
  updateArtMeta();
  fitCanvas();
  showToast('已更新工作图像素尺寸', `${res.width} × ${res.height} px（基于冻结原图重采样）`);
  if (appState.liveTrace) {
    runTrace(doc, { forPreview: true });
  } else {
    renderVectorSvg();
    updateTelemetry();
    ui.stalePill.classList.remove('hidden');
  }
}

function restoreDocOrigSize() {
  const doc = activeDoc();
  if (!doc || !doc.isResized) return;
  doc.width = doc.origWidth;
  doc.height = doc.origHeight;
  doc.dataUrl = doc.origDataUrl;
  doc.thumbUrl = doc.origThumbUrl || doc.origDataUrl;
  doc.base64 = doc.origBase64;
  doc.imgEl = doc.origImgEl;
  doc.size = doc.origSize;
  doc.isResized = false;
  doc.traceModel = null;
  doc.svgEstCache = null;
  doc.stale = true;
  const dpi = doc.exportOpts.dpi || 300;
  if (doc.exportOpts.unit === 'px') {
    doc.exportOpts.widthVal = doc.width;
    doc.exportOpts.heightVal = doc.height;
  } else {
    const mul = doc.exportOpts.unit === 'cm' ? 2.54 : 25.4;
    doc.exportOpts.widthVal = (doc.width / dpi) * mul;
    doc.exportOpts.heightVal = (doc.height / dpi) * mul;
  }
  ui.origImg.src = doc.dataUrl;
  ui.sideOrigImg.src = doc.dataUrl;
  for (const b of [ui.artboard, ui.sideBoardLeft, ui.sideBoardRight]) {
    b.style.width = `${doc.width}px`;
    b.style.height = `${doc.height}px`;
  }
  syncResizeControls();
  syncExportControls();
  updateArtMeta();
  fitCanvas();
  showToast('已还原原图尺寸', `${doc.width} × ${doc.height} px`);
  if (appState.liveTrace) runTrace(doc, { forPreview: true });
  else { renderVectorSvg(); updateTelemetry(); ui.stalePill.classList.remove('hidden'); }
}

function renderMiniPalette() {
  const doc = activeDoc();
  if (!doc?.traceModel || doc.config.clustering === 'bw' || doc.config.gradientOutline) {
    ui.miniPaletteRow.classList.add('hidden');
    return;
  }
  const cols = doc.traceModel.colors.slice(0, 8);
  ui.miniPaletteRow.classList.remove('hidden');
  const outerRemoved = Boolean(doc.traceModel.outerBgPathIds?.length && doc.traceModel.outerBgPathIds.every((id) => doc.deletedIds.has(id)));
  const bgHint = doc.hiddenColors.size > 0 ? `已隐藏 ${doc.hiddenColors.size} 色` : outerRemoved ? '已去外围底' : `${doc.traceModel.colors.length} 色`;
  ui.miniPaletteRow.innerHTML =
    cols
      .map((c) => {
        const fill = doc.colorOverrides.get(c.origColor) || c.origColor;
        const rem = doc.hiddenColors.has(c.origColor) ? 'removed' : '';
        return `<i class="${rem}" style="background:${fill}" title="${fill.toUpperCase()}"></i>`;
      })
      .join('') +
    `<span>${bgHint} ›</span>`;
}

function renderPalettePanel() {
  const doc = activeDoc();
  const model = doc?.traceModel;
  if (!model || model.colors.length === 0) {
    ui.paletteCountBadge.textContent = '0';
    ui.paletteMeta.textContent = '0 色';
    ui.paletteEmpty.classList.remove('hidden');
    ui.paletteList.innerHTML = '';
    ui.paletteActions.classList.add('hidden');
    ui.deletedMeta.textContent = '已删 0 条';
    return;
  }

  const total = model.colors.length;
  const hidden = doc.hiddenColors.size;
  ui.paletteCountBadge.textContent = String(total - hidden);
  ui.paletteMeta.textContent = hidden > 0 ? `${total - hidden} 保留 · ${hidden} 已隐藏` : `${total} 色`;
  ui.paletteEmpty.classList.add('hidden');
  ui.paletteActions.classList.remove('hidden');
  ui.deletedMeta.textContent = `已删 ${doc.deletedIds.size} 条`;

  const maxShare = Math.max(1, ...model.colors.map((c) => c.share));

  ui.paletteList.innerHTML = model.colors
    .map((c) => {
      const isMuted = doc.hiddenColors.has(c.origColor);
      const isSolo = doc.soloColor === c.origColor;
      const isSel = doc.selectedColor === c.origColor;
      const curHex = doc.colorOverrides.get(c.origColor) || c.origColor;
      const barW = Math.max(4, Math.round((c.share / maxShare) * 100));
      const bgTag = c.isLikelyBg ? ' · 底色' : '';
      return `
        <div class="color-row ${isMuted ? 'muted' : ''} ${isSel || isSolo ? 'selected' : ''}" data-color="${c.origColor}">
          <label class="swatch-pick" style="background:${curHex}" title="点击替换颜色">
            <input type="color" value="${curHex}" data-recolor="${c.origColor}" />
          </label>
          <div class="cmeta">
            <div class="top">
              <span class="cname">${c.name}${bgTag}</span>
              <span class="hex">${isMuted ? '已隐藏' : curHex.toUpperCase()}</span>
            </div>
            <div class="bar-wrap">
              <div class="bar"><i style="width:${barW}%;background:${isLightNeutral(curHex) ? '#9e9a91' : curHex}"></i></div>
              <span>${c.share < 1 ? '<1' : Math.round(c.share)}% · ${c.count}</span>
            </div>
          </div>
          <div class="cacts">
            <button class="cbtn ${isSolo ? 'on' : ''}" data-solo="${c.origColor}" title="${isSolo ? '退出独显' : '独显该色'}" type="button">
              <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>
            </button>
            <button class="cbtn ${isMuted ? '' : 'del'}" data-toggle-color="${c.origColor}" title="${isMuted ? '恢复显示' : '隐藏/去底'}" type="button">
              ${isMuted
                ? '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5"/><path d="M4 4v4.5h4.5"/></svg>'
                : '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>'}
            </button>
          </div>
        </div>
      `;
    })
    .join('');
}

function renderFixedSwatches() {
  const doc = activeDoc();
  const list = doc?.config.palette || [];
  if (list.length === 0) {
    ui.fixedSwatches.innerHTML = `<span style="font-size:10px;color:var(--ink-3)">暂无颜色，点「吸取当前」或输入 #HEX 添加</span>`;
    return;
  }
  ui.fixedSwatches.innerHTML = list
    .map((hex, i) => `<button class="oklab-chip" data-rm-pal="${i}" style="background:${hex}" title="点击移除 ${hex.toUpperCase()}" type="button"></button>`)
    .join('');
}

function syncExportControls() {
  const doc = activeDoc();
  const opts = doc?.exportOpts || {
    format: 'pdf',
    unit: 'mm',
    widthVal: 84,
    heightVal: 84,
    lockRatio: true,
    dpi: 300,
    includeViewBox: true,
    groupByColor: true,
    precision: 2,
  };
  syncKeyGroup(ui.grpExportFmt, opts.format);
  syncKeyGroup(ui.grpPrecision, String(opts.precision));
  ui.inpExpW.value = opts.unit === 'px' ? String(Math.round(opts.widthVal)) : formatNum(opts.widthVal, 1);
  ui.inpExpH.value = opts.unit === 'px' ? String(Math.round(opts.heightVal)) : formatNum(opts.heightVal, 1);
  ui.selExpUnit.value = opts.unit;
  ui.btnLockRatio.classList.toggle('on', opts.lockRatio);
  setToggle(ui.togViewBox, opts.includeViewBox);
  setToggle(ui.togGroupColor, opts.groupByColor);
  if (ui.togCompoundColor) setToggle(ui.togCompoundColor, Boolean(opts.compoundByColor));

  const isPng = opts.format === 'png';
  const isPdf = opts.format === 'pdf';
  const isGrouped = opts.format === 'grouped-svg';
  const isCdr = opts.format === 'cdr-svg';
  ui.cardSvgOpts.classList.toggle('hidden', isPng || isPdf);
  ui.rowGroupColor.classList.toggle('hidden', isGrouped || isCdr || isPng || isPdf);
  if (ui.rowCompoundColor) ui.rowCompoundColor.classList.toggle('hidden', !isGrouped);

  if (isGrouped) {
    ui.exportFmtDesc.innerHTML = '同一种颜色严格合并为 <strong>1 个命名组合</strong>（<code>id="color-EA3D01"</code>），展开绝对 <code>M/L/C/Z</code> 路径；导入 CorelDRAW 解散最外层一次即可整组选中同色部件。';
    ui.exportBottomLabel.textContent = '导出分组 SVG';
    ui.statusCompat.textContent = '同色组合 SVG';
  } else if (isPdf) {
    ui.exportFmtDesc.textContent = '原生真矢量 PDF（1:1 物理尺寸），无缝/黑白模式下同色自动合并为复合曲线，导入 CorelDRAW 点一下即选中整组同色。';
    ui.exportBottomLabel.textContent = '导出矢量 PDF';
    ui.statusCompat.textContent = '真矢量 PDF';
  } else if (isCdr) {
    ui.exportFmtDesc.innerHTML = '无 <code>&lt;g&gt;</code> 分组，全部平铺为绝对 <code>M/L/C/Z</code> 路径，兼容最严格的旧版脚本或老版本 CorelDRAW X4。';
    ui.exportBottomLabel.textContent = '导出平铺 SVG';
    ui.statusCompat.textContent = '平铺 CDR SVG';
  } else {
    ui.exportFmtDesc.textContent = '将当前清理/改色后的矢量结果渲染为高清透明背景 PNG 位图。';
    ui.exportBottomLabel.textContent = '导出 PNG 预览';
    ui.statusCompat.textContent = '透明 PNG 预览';
  }
  ui.exportRatioMeta.textContent = opts.unit === 'px' ? '像素 1:1' : `${opts.dpi} DPI`;
  updateExportEstimate();
}

function estimateDocSvgBytes(doc, opts) {
  const key = [
    opts.format, opts.unit, opts.widthVal, opts.heightVal, opts.precision,
    opts.includeViewBox ? 1 : 0, opts.groupByColor ? 1 : 0, opts.compoundByColor ? 1 : 0,
    doc.config.autoRemoveBg ? 1 : 0, doc.config.clustering, doc.config.gradientOutline ? 1 : 0,
    doc.config.hierarchical, doc.deletedIds.size, doc.nodeEditRev || 0,
    doc.config.straightenLines !== false ? 1 : 0,
    Array.from(doc.hiddenColors).join(','),
    Array.from(doc.colorOverrides.entries()).map(([k, v]) => `${k}:${v}`).join(','),
  ].join('|');
  if (doc.svgEstCache && doc.svgEstCache.model === doc.traceModel && doc.svgEstCache.key === key) {
    return doc.svgEstCache.bytes;
  }
  const svg = buildExportSvg(doc.traceModel, doc, opts);
  const bytes = new Blob([svg]).size;
  doc.svgEstCache = { model: doc.traceModel, key, bytes };
  return bytes;
}

function updateExportEstimate() {
  const doc = activeDoc();
  if (!doc?.traceModel) {
    ui.exportEstSize.textContent = '—';
    return;
  }
  if (doc.exportOpts.format === 'png') {
    ui.exportEstSize.textContent = `${doc.width}×${doc.height} px`;
    return;
  }
  if (doc.exportOpts.format === 'pdf') {
    const activeCount = doc.traceModel.paths.filter((p) => !doc.deletedIds.has(p.id) && !doc.hiddenColors.has(p.origColor)).length;
    ui.exportEstSize.textContent = `${activeCount} 条矢量路径`;
    return;
  }
  const bytes = estimateDocSvgBytes(doc, doc.exportOpts);
  ui.exportEstSize.textContent = formatBytes(bytes);
  ui.statSize.textContent = formatBytes(bytes);
}

function updateTelemetry() {
  const doc = activeDoc();
  if (!doc?.traceModel) {
    ui.statPaths.textContent = '—';
    ui.statNodes.textContent = '—';
    ui.statSize.textContent = '—';
    ui.statTime.textContent = '—';
    ui.statusDoc.textContent = doc ? `${doc.width} × ${doc.height} px` : '未载入图片';
    ui.statusColors.textContent = doc ? '正在准备描摹…' : formatPlatformText('拖入或按 ⌘V 粘贴开始');
    return;
  }
  const active = doc.traceModel.paths.filter(
    (p) => !doc.deletedIds.has(p.id) && !doc.hiddenColors.has(p.origColor)
  );
  let nodeSum = 0;
  for (const p of active) nodeSum += p.nodeCount;
  const rawFmt = doc.exportOpts.format;
  const estOpts = (rawFmt === 'pdf' || rawFmt === 'png') ? { ...doc.exportOpts, format: 'grouped-svg' } : doc.exportOpts;
  const bytes = estimateDocSvgBytes(doc, estOpts);

  ui.statPaths.textContent = String(active.length);
  ui.statNodes.textContent = String(nodeSum);
  ui.statSize.textContent = formatBytes(bytes);
  ui.statTime.textContent = `${doc.elapsedMs}ms`;
  ui.badgeOrig.textContent = `原图 · ${formatBytes(doc.size)}`;
  ui.badgeVec.textContent = `矢量 · ${formatBytes(bytes)}`;

  const keepColors = doc.traceModel.colors.length - doc.hiddenColors.size;
  const o = doc.exportOpts;
  const dimText = `${formatNum(o.widthVal, o.unit === 'px' ? 0 : 1)} × ${formatNum(o.heightVal, o.unit === 'px' ? 0 : 1)} ${o.unit}`;
  ui.statusDoc.textContent = `${doc.width} × ${doc.height} px · ${dimText}`;
  ui.statusColors.textContent =
    doc.hiddenColors.size > 0
      ? `${keepColors} 色（已去底/隐藏 ${doc.hiddenColors.size}）· ${doc.elapsedMs} ms`
      : `${keepColors} 色 · ${doc.elapsedMs} ms`;
}

function updateArtMeta() {
  const doc = activeDoc();
  if (!doc) return;
  ui.artMetaName.textContent = doc.name;
  const o = doc.exportOpts;
  ui.artMetaDim.textContent = `${doc.width}×${doc.height} px → ${formatNum(o.widthVal, o.unit === 'px' ? 0 : 1)}×${formatNum(o.heightVal, o.unit === 'px' ? 0 : 1)} ${o.unit}`;
  const alg = doc.config.gradientOutline
    ? '渐变取轮廓'
    : doc.config.smartColors
      ? `品牌色板 · ${doc.config.brandCount}色`
      : doc.config.clustering === 'watershed'
        ? 'WATERSHED'
        : doc.config.clustering === 'bw'
          ? (doc.config.adaptive ? 'BW 自适应' : 'BW 二值')
          : 'CLUSTER';
  const comp = (doc.config.clustering === 'bw' || doc.config.gradientOutline) ? '' : (doc.config.hierarchical === 'cutout' ? ' · 无缝' : ' · 叠层');
  const scaleTag = doc.isResized ? ' · 已重采样' : (doc.previewScale < 1 ? ' · 预览缩放' : '');
  ui.artMetaBadge.textContent = `${alg}${comp}${scaleTag}`;
  ui.stalePill.classList.toggle('hidden', !doc.stale);
}

function updateQuickBgLed() {
  const doc = activeDoc();
  const model = doc?.traceModel;
  const bwRemoved = Boolean(doc && (doc.config.clustering === 'bw' || doc.config.gradientOutline) && doc.config.autoRemoveBg);
  const outerRemoved = Boolean(model?.outerBgPathIds?.length && model.outerBgPathIds.every((id) => doc.deletedIds.has(id)));
  const colorHidden = Boolean(model?.colors.some((c) => c.isLikelyBg && doc.hiddenColors.has(c.origColor)));
  ui.bgLed.classList.toggle('hidden', !(bwRemoved || outerRemoved || colorHidden));
}

function updateUndoBtn() {
  const doc = activeDoc();
  ui.btnUndoTool.disabled = !doc || doc.undoStack.length === 0;
  ui.btnRedoTool.disabled = !doc || doc.redoStack.length === 0;
}

function updateSoloBar() {
  const doc = activeDoc();
  const hasSolo = Boolean(doc?.soloColor);
  ui.soloBar.classList.toggle('hidden', !hasSolo);
  if (hasSolo) {
    const hex = doc.colorOverrides.get(doc.soloColor) || doc.soloColor;
    ui.soloSwatch.style.background = hex;
    ui.soloLabel.textContent = hex.toUpperCase();
  }
}

// ==================== 描摹历史栈（上一步 / 下一步）与清理 ====================
function captureTraceSnapshot(doc, kind = 'edits') {
  const editedPaths = [];
  if (doc.traceModel && doc.editedPathIds?.size) {
    for (const pid of doc.editedPathIds) {
      const p = doc.traceModel.paths.find((item) => item.id === pid);
      if (p) editedPaths.push([pid, p.segs.map((s) => ({ ...s }))]);
    }
  }
  return {
    kind,
    config: structuredClone(doc.config),
    sampleBox: doc.sampleBox ? { ...doc.sampleBox } : null,
    targetBox: doc.targetBox ? { ...doc.targetBox } : null,
    hiddenColors: Array.from(doc.hiddenColors),
    colorOverrides: Array.from(doc.colorOverrides.entries()),
    deletedIds: Array.from(doc.deletedIds),
    soloColor: doc.soloColor,
    editedPaths,
    editedPathIds: Array.from(doc.editedPathIds || []),
  };
}

function pushTraceHistory(doc, kind = 'edits') {
  if (!doc) return;
  doc.undoStack.push(captureTraceSnapshot(doc, kind));
  if (doc.undoStack.length > 40) doc.undoStack.shift();
  doc.redoStack.length = 0;
  updateUndoBtn();
}

function restoreTraceSnapshot(doc, snap, needRetrace) {
  const prevStraighten = doc.config.straightenLines !== false;
  doc.config = structuredClone(snap.config);
  doc.sampleBox = snap.sampleBox ? { ...snap.sampleBox } : null;
  doc.targetBox = snap.targetBox ? { ...snap.targetBox } : null;
  doc.hiddenColors = new Set(snap.hiddenColors);
  doc.colorOverrides = new Map(snap.colorOverrides);
  doc.deletedIds = new Set(snap.deletedIds);
  doc.soloColor = snap.soloColor;
  if (!needRetrace && doc.traceModel) {
    doc.editedPathIds = new Set(snap.editedPathIds || []);
    if (Array.isArray(snap.editedPaths)) {
      for (const [pid, segs] of snap.editedPaths) {
        const p = doc.traceModel.paths.find((item) => item.id === pid);
        if (p) {
          p.segs = segs.map((s) => ({ ...s }));
          rebuildPathGeometry(p, 2);
        }
      }
    }
    const nextStraighten = doc.config.straightenLines !== false;
    if (prevStraighten !== nextStraighten && doc.config.mode === 'spline') {
      applyStraightenToModel(doc.traceModel, nextStraighten, doc.editedPathIds);
    }
    doc.nodeEditRev = (doc.nodeEditRev || 0) + 1;
  }
  appState.selectedNodes.clear();
  doc.svgEstCache = null;
  appState.lastNodeCache = null;
  syncTraceControls();
  renderRoiBoxes();
  updateSoloBar();
  if (needRetrace) {
    runTrace(doc, {
      forPreview: true,
      restoreEdits: {
        hiddenColors: snap.hiddenColors,
        colorOverrides: snap.colorOverrides,
        deletedIds: snap.deletedIds,
        soloColor: snap.soloColor,
      },
    });
  } else {
    renderVectorSvg();
    updateNodeOverlay();
    renderPalettePanel();
    renderMiniPalette();
    updateTelemetry();
    updateQuickBgLed();
    renderBatchDock();
  }
  updateUndoBtn();
}

function toggleColorHidden(origColor, { recordUndo = true } = {}) {
  const doc = activeDoc();
  if (!doc) return;
  if (recordUndo) pushTraceHistory(doc, 'edits');
  const wasHidden = doc.hiddenColors.has(origColor);
  if (wasHidden) doc.hiddenColors.delete(origColor);
  else {
    doc.hiddenColors.add(origColor);
    if (doc.soloColor === origColor) doc.soloColor = null;
  }
  appState.lastNodeCache = null;
  renderVectorSvg();
  updateNodeOverlay();
  renderPalettePanel();
  renderMiniPalette();
  updateTelemetry();
  updateQuickBgLed();
  updateUndoBtn();
  updateSoloBar();
}

function toggleQuickRemoveBg() {
  const doc = activeDoc();
  const model = doc?.traceModel;
  if (!doc) return;
  if ((doc.config.clustering === 'bw' || doc.config.gradientOutline) && !model?.hasOwnBg) {
    pushTraceHistory(doc, 'edits');
    doc.config.autoRemoveBg = !doc.config.autoRemoveBg;
    syncTraceControls();
    renderVectorSvg();
    updateTelemetry();
    updateQuickBgLed();
    updateUndoBtn();
    showToast(doc.config.autoRemoveBg ? '已开启移除背景' : '已保留纯白背景', doc.config.autoRemoveBg ? '透明底输出，不改动前景曲线' : '导出与预览附加纯白底板', { undoable: true });
    return;
  }
  if (!model) return;
  if (model.outerBgPathIds?.length) {
    pushTraceHistory(doc, 'edits');
    const allRemoved = model.outerBgPathIds.every((id) => doc.deletedIds.has(id));
    if (allRemoved) {
      for (const id of model.outerBgPathIds) doc.deletedIds.delete(id);
      doc.config.autoRemoveBg = false;
    } else {
      for (const id of model.outerBgPathIds) doc.deletedIds.add(id);
      doc.config.autoRemoveBg = true;
    }
    appState.lastNodeCache = null;
    syncTraceControls();
    renderVectorSvg();
    updateNodeOverlay();
    renderPalettePanel();
    renderMiniPalette();
    updateTelemetry();
    updateQuickBgLed();
    updateUndoBtn();
    showToast(allRemoved ? '已恢复外围背景' : '已智能去除外围白底', '已保留内部白色文字与高光', { undoable: true });
    return;
  }
  const bg = model.colors.find((c) => c.isLikelyBg) || model.colors.find((c) => isLightNeutral(c.origColor) || isDarkNeutral(c.origColor));
  if (!bg) {
    showToast('未检测到浅色背景', '可用吸管 (I) 按住 ⌥ 点击任意背景色去除');
    return;
  }
  const willHide = !doc.hiddenColors.has(bg.origColor);
  pushTraceHistory(doc, 'edits');
  doc.config.autoRemoveBg = willHide;
  syncTraceControls();
  toggleColorHidden(bg.origColor, { recordUndo: false });
  showToast(willHide ? '已一键去白底' : '已恢复背景色', bg.origColor.toUpperCase(), { undoable: true });
}

function handleUndo() {
  const doc = activeDoc();
  if (!doc || doc.undoStack.length === 0) return;
  const prev = doc.undoStack.pop();
  const needRetrace = prev.kind === 'config';
  doc.redoStack.push(captureTraceSnapshot(doc, prev.kind));
  restoreTraceSnapshot(doc, prev, needRetrace);
  showToast('已返回上一步', `可再撤销 ${doc.undoStack.length} 步`);
}

function handleRedo() {
  const doc = activeDoc();
  if (!doc || doc.redoStack.length === 0) return;
  const next = doc.redoStack.pop();
  const needRetrace = next.kind === 'config';
  doc.undoStack.push(captureTraceSnapshot(doc, next.kind));
  restoreTraceSnapshot(doc, next, needRetrace);
  showToast('已前进下一步', `还可重做 ${doc.redoStack.length} 步`);
}

// ==================== 复制与导出 ====================
async function ensureFullResModel(doc) {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  // 若用户在节点视图手工编辑过路径，导出直接沿用当前矢量几何（避免全分辨率重描覆盖手调结果）
  if (doc.editedPathIds?.size > 0 && doc.traceModel && !doc.stale) {
    return doc.traceModel;
  }
  if (!doc.traceModel || doc.stale || doc.previewScale < 1) {
    showToast(doc.stale ? '正在按最新参数重新描摹…' : '正在以原图全分辨率生成…', `${doc.width} × ${doc.height} px`, { duration: 4000 });
    await runTrace(doc, { forPreview: false, cancelPrevious: false, preserveEdits: Boolean(doc.traceModel && !doc.stale) });
  }
  return doc.traceModel;
}

async function handleCopySvg() {
  const doc = activeDoc();
  if (!doc) return;
  const model = await ensureFullResModel(doc);
  if (!model) return;
  const rawFmt = doc.exportOpts.format;
  const fmt = (rawFmt === 'png' || rawFmt === 'pdf') ? 'grouped-svg' : rawFmt;
  const opts = { ...doc.exportOpts, format: fmt };
  const svg = buildExportSvg(model, doc, opts);
  try {
    await bridge.copySvg(svg);
    const label = fmt === 'grouped-svg' ? '按色分组 SVG' : '平铺 CDR SVG';
    showToast('已复制 SVG 到剪贴板', `${label} · ${formatBytes(new Blob([svg]).size)}`);
  } catch (err) {
    showToast('复制失败', err.message, { error: true });
  }
}

async function handleExportSingle() {
  const doc = activeDoc();
  if (!doc) return;
  const model = await ensureFullResModel(doc);
  if (!model) return;
  const baseName = doc.name.replace(/\.[^.]+$/, '');
  const opts = doc.exportOpts;

  try {
    if (opts.format === 'pdf') {
      const payload = buildVectorPdfPayload(model, doc, opts);
      if (bridge.isWindows()) {
        payload.svgFallback = buildExportSvg(model, doc, { ...opts, format: 'grouped-svg' });
      }
      const res = await bridge.saveVectorPdf(`${baseName}.pdf`, payload);
      if (res?.saved) {
        if (res.format === 'svg') {
          showToast('SVG 导出成功', `${baseName}.svg · 按颜色分组`);
        } else {
          showToast('真矢量 PDF 导出成功', `${baseName}.pdf · ${payload.paths.length} 条路径`);
        }
      }
      return;
    }

    if (opts.format === 'png') {
      const svg = buildExportSvg(model, doc, { ...opts, format: 'grouped-svg', unit: 'px', widthVal: doc.width, heightVal: doc.height, includeViewBox: true });
      const b64 = await rasterizeSvgToPngBase64(svg, doc.width, doc.height);
      const res = await bridge.saveBase64File(`${baseName}_vector.png`, b64, 'png');
      if (res?.saved) showToast('PNG 导出成功', `${baseName}_vector.png`);
      return;
    }

    const svg = buildExportSvg(model, doc, opts);
    const suffix = opts.format === 'cdr-svg' ? '_flat.svg' : '.svg';
    const res = await bridge.saveTextFile(`${baseName}${suffix}`, svg, 'svg');
    if (res?.saved) {
      showToast('SVG 导出成功', `${baseName}${suffix} · ${formatBytes(new Blob([svg]).size)}`);
    }
  } catch (err) {
    showToast('导出失败', err.message, { error: true });
  }
}

async function handleBatchExport() {
  if (appState.docs.length === 0) return;
  const items = [];
  for (let i = 0; i < appState.docs.length; i++) {
    const d = appState.docs[i];
    showToast(`批量处理中 (${i + 1}/${appState.docs.length})`, d.name, { duration: 6000 });
    const model = await ensureFullResModel(d);
    if (!model) continue;
    const baseName = d.name.replace(/\.[^.]+$/, '');
    const fmt = (d.exportOpts.format === 'png' || d.exportOpts.format === 'pdf') ? 'grouped-svg' : d.exportOpts.format;
    const svg = buildExportSvg(model, d, { ...d.exportOpts, format: fmt });
    items.push({ filename: `${baseName}${fmt === 'cdr-svg' ? '_flat' : ''}.svg`, content: svg });
  }
  if (items.length === 0) return;
  try {
    const res = await bridge.saveBatchFolder(items);
    if (res?.saved) {
      showToast('批量导出完成', `共导出 ${items.length} 个 SVG 文件`);
    }
  } catch (err) {
    showToast('批量导出失败', err.message, { error: true });
  }
}

async function handleApplyConfigToAll() {
  const cur = activeDoc();
  if (!cur || appState.docs.length <= 1) return;
  const snapshot = structuredClone(cur.config);
  const expFmt = cur.exportOpts.format;
  for (const d of appState.docs) {
    if (d.id === cur.id) continue;
    d.config = structuredClone(snapshot);
    d.exportOpts.format = expFmt;
    d.status = 'idle';
  }
  showToast('已套用参数到全部队列', '正在后台依次重新描摹…');
  for (const d of appState.docs) {
    if (d.id === cur.id) continue;
    await runTrace(d, { forPreview: true, cancelPrevious: false });
  }
  showToast('全部队列描摹完成', `${appState.docs.length} 张已就绪`);
}

// ==================== 事件绑定 ====================
function bindEvents() {
  // macOS 原生窗口拖拽（仅 macOS WKWebView 存在 webkit.messageHandlers）
  ui.titlebar.addEventListener('mousedown', (e) => {
    if (!bridge.isMac() || e.button !== 0) return;
    if (e.target.closest('button, input, select')) return;
    window.webkit?.messageHandlers?.traceStudio?.postMessage({ id: 0, action: 'startWindowDrag', data: {} });
  });
  ui.titlebar.addEventListener('dblclick', (e) => {
    if (!bridge.isMac()) return;
    if (e.target.closest('button, input, select')) return;
    window.webkit?.messageHandlers?.traceStudio?.postMessage({ id: 0, action: 'toggleWindowZoom', data: {} });
  });

  // 顶部三工作台切换胶囊
  ui.wsBtnTrace.addEventListener('click', () => setWorkspace('trace'));
  ui.wsBtnCollage.addEventListener('click', () => setWorkspace('collage'));
  ui.wsBtnSecurity?.addEventListener('click', () => setWorkspace('security'));

  // 打开文件 / 示例 / 底部文件栏切换与关闭
  ui.btnOpenTop.addEventListener('click', triggerOpenFiles);
  ui.btnDockAdd.addEventListener('click', triggerOpenFiles);
  ui.btnEmptyOpen.addEventListener('click', triggerOpenFiles);
  ui.fileInput.addEventListener('change', (e) => {
    if (e.target.files?.length) ingestBrowserFiles(e.target.files);
  });
  ui.btnSampleLogo.addEventListener('click', () => ingestRawFiles([createRoasterySamplePng()]));
  ui.btnSampleScan.addEventListener('click', () => ingestRawFiles([createSealScanSamplePng()]));

  ui.batchList.addEventListener('click', (e) => {
    const closeBtn = e.target.closest('[data-close-id]');
    if (closeBtn) {
      e.stopPropagation();
      closeDoc(Number(closeBtn.dataset.closeId));
      return;
    }
    const item = e.target.closest('[data-doc-id]');
    if (item) selectDoc(Number(item.dataset.docId));
  });

  ui.btnBatchToggle.addEventListener('click', () => {
    appState.batchDockOpen = !appState.batchDockOpen;
    renderTabs();
    renderBatchDock();
  });
  ui.btnApplyAll.addEventListener('click', handleApplyConfigToAll);
  ui.btnExportBatchDock.addEventListener('click', handleBatchExport);
  ui.btnExportAllTab.addEventListener('click', handleBatchExport);

  // 主题、复制、导出
  ui.btnTheme.addEventListener('click', () => applyTheme(appState.theme === 'light' ? 'dark' : 'light'));
  ui.btnCopySvg.addEventListener('click', handleCopySvg);
  ui.btnCopyBottom.addEventListener('click', handleCopySvg);
  ui.btnExportTop.addEventListener('click', handleExportSingle);
  ui.btnExportBottom.addEventListener('click', handleExportSingle);

  // 视图模式与画板底色
  ui.viewModes.addEventListener('click', (e) => {
    const btn = e.target.closest('.vkey');
    if (btn) setView(btn.dataset.view);
  });
  ui.bgSwatches.addEventListener('click', (e) => {
    const btn = e.target.closest('.bg-dot');
    if (btn) applyBg(btn.dataset.bg);
  });

  // 左侧工具箱
  document.querySelector('.tools').addEventListener('click', (e) => {
    const btn = e.target.closest('.tool[data-tool]');
    if (btn) setTool(btn.dataset.tool);
  });
  ui.btnUndoTool.addEventListener('click', handleUndo);
  ui.btnRedoTool.addEventListener('click', handleRedo);
  ui.toastUndo.addEventListener('click', () => {
    if (appState.workspace === 'collage') collage?.undo();
    else handleUndo();
  });
  ui.btnQuickRemoveBg.addEventListener('click', toggleQuickRemoveBg);

  // 节点检查子开关 & 退出独显
  ui.togHandles.addEventListener('click', () => {
    appState.showHandles = !appState.showHandles;
    ui.togHandles.classList.toggle('on', appState.showHandles);
    updateNodeOverlay();
  });
  ui.togDimFill.addEventListener('click', () => {
    appState.dimFillInNodes = !appState.dimFillInNodes;
    ui.togDimFill.classList.toggle('on', appState.dimFillInNodes);
    renderVectorSvg();
  });
  ui.btnNodeDelete?.addEventListener('click', () => deleteSelectedNodes());
  ui.btnNodeStraighten?.addEventListener('click', straightenSelectedNodes);
  ui.btnNodeShowAll?.addEventListener('click', () => {
    const doc = activeDoc();
    if (!doc) return;
    doc.focusNodePid = null;
    appState.selectedNodes.clear();
    appState.lastNodeCache = null;
    updateNodeOverlay();
  });
  ui.nodeSvg.addEventListener('dblclick', (e) => {
    if (appState.view !== 'nodes') return;
    const nodeEl = e.target.closest?.('[data-node-key]');
    if (!nodeEl) return;
    e.preventDefault();
    e.stopPropagation();
    deleteSelectedNodes([nodeEl.dataset.nodeKey]);
  });
  ui.btnExitSolo.addEventListener('click', () => {
    const doc = activeDoc();
    if (!doc) return;
    doc.soloColor = null;
    appState.lastNodeCache = null;
    updateSoloBar();
    renderVectorSvg();
    updateNodeOverlay();
    renderPalettePanel();
  });

  // 右上角磁力游标精密刻度尺缩放（定稿 Vernier 物理惯性阻尼）
  attachVernierZoom({
    id: 'zoomVernier',
    container: ui.zoomTouchbar,
    canvas: $('zoomVernier'),
    getRatio: () => {
      const doc = activeDoc();
      return doc ? zoomToSlider(doc.zoom) : 0.35;
    },
    onChangeRatio: (ratio) => {
      const doc = activeDoc();
      if (!doc) return;
      const vp = activeViewportRect();
      zoomAtPoint(sliderToZoom(ratio), vp.left + vp.width / 2, vp.top + vp.height / 2);
    },
    onReset: () => fitCanvas(),
  });
  ui.btnZoomFit.addEventListener('click', fitCanvas);

  // 画布滚轮/双指缩放（支持并排双栏光标处同坐标同步缩放）
  ui.viewport.addEventListener('wheel', (e) => {
    const doc = activeDoc();
    if (!doc) return;
    e.preventDefault();
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
      const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.004 : 0.00093));
      zoomAtPoint(doc.zoom * factor, e.clientX, e.clientY, e.target);
    } else {
      doc.panX -= e.deltaX;
      doc.panY -= e.deltaY;
      applyTransform();
    }
  }, { passive: false });

  ui.viewport.addEventListener('pointerdown', (e) => {
    const doc = activeDoc();
    if (!doc || e.target.closest('.art-meta-bar, .node-sub-bar, .solo-bar, .key-hud')) return;

    // 0. 品牌色板框选取色 / 框选描摹范围（归一化原图坐标）
    if (appState.roiDrawMode && !appState.spaceDown && e.button === 0) {
      const boardEl = appState.view === 'side'
        ? (e.target.closest('#sidePaneRight') ? ui.sideBoardRight : ui.sideBoardLeft)
        : ui.artboard;
      const bRect = boardEl.getBoundingClientRect();
      if (bRect.width > 4 && bRect.height > 4) {
        e.preventDefault();
        const mode = appState.roiDrawMode;
        const prevBox = mode === 'sample'
          ? (doc.sampleBox ? { ...doc.sampleBox } : null)
          : (doc.targetBox ? { ...doc.targetBox } : null);
        const clamp01 = (v) => Math.max(0, Math.min(1, v));
        const x0 = clamp01((e.clientX - bRect.left) / bRect.width);
        const y0 = clamp01((e.clientY - bRect.top) / bRect.height);
        const updateBox = (ev) => {
          const x1 = clamp01((ev.clientX - bRect.left) / bRect.width);
          const y1 = clamp01((ev.clientY - bRect.top) / bRect.height);
          const box = {
            x: Math.min(x0, x1),
            y: Math.min(y0, y1),
            w: Math.abs(x1 - x0),
            h: Math.abs(y1 - y0),
          };
          if (mode === 'sample') doc.sampleBox = box;
          else doc.targetBox = box;
          renderRoiBoxes();
        };
        const onMove = (ev) => updateBox(ev);
        const onUp = (ev) => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          updateBox(ev);
          const chosen = mode === 'sample' ? doc.sampleBox : doc.targetBox;
          if (!chosen || chosen.w < 0.01 || chosen.h < 0.01) {
            if (mode === 'sample') doc.sampleBox = prevBox;
            else doc.targetBox = prevBox;
            renderRoiBoxes();
          } else {
            const committed = { ...chosen };
            if (mode === 'sample') doc.sampleBox = prevBox;
            else doc.targetBox = prevBox;
            pushTraceHistory(doc, 'config');
            if (mode === 'sample') doc.sampleBox = committed;
            else doc.targetBox = committed;
            renderRoiBoxes();
            showToast(mode === 'sample' ? '已设置取色框' : '已设置描摹范围框', '保留原画布坐标', { undoable: true });
            setRoiDrawMode(null);
            scheduleTrace(60);
          }
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        return;
      }
    }

    // 1. 拖动卷帘滑柄
    const hitSplit = e.target.closest('#splitLine, #splitHandle') ||
      (appState.tool === 'split' && appState.view === 'split' && !appState.spaceDown && e.button === 0 && e.target.closest('#artboard'));
    if (hitSplit) {
      e.preventDefault();
      const updatePos = (ev) => {
        const abRect = ui.artboard.getBoundingClientRect();
        if (abRect.width <= 0) return;
        doc.splitPos = Math.max(0.02, Math.min(0.98, (ev.clientX - abRect.left) / abRect.width));
        updateSplitVisual();
      };
      updatePos(e);
      const onMove = (ev) => updatePos(ev);
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      return;
    }

    // 1B. 节点视图（6 节点）：选中/拖动锚点与贝塞尔手柄（Alt 断开平滑切线）；超量截断时点路径可单独聚焦
    if (appState.view === 'nodes' && !appState.spaceDown && e.button === 0 && doc.traceModel) {
      const cache = appState.lastNodeCache?.data;
      const handleEl = e.target.closest?.('[data-handle-key]');
      if (handleEl && cache) {
        const h = cache.handleMap.get(handleEl.dataset.handleKey);
        const pathObj = h ? doc.traceModel.paths.find((p) => p.id === h.pid) : null;
        if (h && pathObj) {
          e.preventDefault();
          e.stopPropagation();
          appState.selectedNodes = new Set([h.anchorKey]);
          doc.editedPathIds.add(pathObj.id);
          const preSnap = captureTraceSnapshot(doc, 'nodes');
          let moved = false;
          const livePath = ui.vecSvg.querySelector(`path[data-pid="${pathObj.id}"]`);
          const onMove = (ev) => {
            moved = true;
            const pt = clientToModelPoint(doc, ev.clientX, ev.clientY);
            movePathHandle(pathObj, h, pt.x, pt.y, { breakTangent: ev.altKey });
            if (livePath) livePath.setAttribute('d', pathObj.rawD);
            doc.nodeEditRev = (doc.nodeEditRev || 0) + 1;
            appState.lastNodeCache = null;
            updateNodeOverlay();
          };
          const onUp = () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            if (moved) {
              doc.undoStack.push(preSnap);
              if (doc.undoStack.length > 40) doc.undoStack.shift();
              doc.redoStack.length = 0;
              updateUndoBtn();
              doc.svgEstCache = null;
              updateTelemetry();
              renderBatchDock();
            }
          };
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
          return;
        }
      }
      const nodeEl = e.target.closest?.('[data-node-key]');
      if (nodeEl && cache) {
        const key = nodeEl.dataset.nodeKey;
        const anchor = cache.anchorMap.get(key);
        const pathObj = anchor ? doc.traceModel.paths.find((p) => p.id === anchor.pid) : null;
        if (anchor && pathObj) {
          e.preventDefault();
          e.stopPropagation();
          if (e.shiftKey) {
            if (appState.selectedNodes.has(key)) appState.selectedNodes.delete(key);
            else appState.selectedNodes.add(key);
            updateNodeOverlay();
            return;
          }
          if (!appState.selectedNodes.has(key)) {
            appState.selectedNodes = new Set([key]);
            updateNodeOverlay();
          }
          const dragAnchors = Array.from(appState.selectedNodes)
            .map((k) => {
              const a = cache.anchorMap.get(k);
              const po = a ? doc.traceModel.paths.find((p) => p.id === a.pid) : null;
              return a && po ? { a, po, x0: a.x, y0: a.y } : null;
            })
            .filter(Boolean);
          for (const d of dragAnchors) doc.editedPathIds.add(d.po.id);
          const preSnap = captureTraceSnapshot(doc, 'nodes');
          const p0 = clientToModelPoint(doc, e.clientX, e.clientY);
          const sx = e.clientX, sy = e.clientY;
          let moved = false;
          const onMove = (ev) => {
            if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 2) return;
            moved = true;
            const pt = clientToModelPoint(doc, ev.clientX, ev.clientY);
            const dx = pt.x - p0.x;
            const dy = pt.y - p0.y;
            const touched = new Set();
            for (const d of dragAnchors) {
              movePathAnchor(d.po, d.a, d.x0 + dx, d.y0 + dy);
              touched.add(d.po);
            }
            for (const po of touched) {
              const el = ui.vecSvg.querySelector(`path[data-pid="${po.id}"]`);
              if (el) el.setAttribute('d', po.rawD);
            }
            doc.nodeEditRev = (doc.nodeEditRev || 0) + 1;
            appState.lastNodeCache = null;
            updateNodeOverlay();
          };
          const onUp = () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            if (moved) {
              doc.undoStack.push(preSnap);
              if (doc.undoStack.length > 40) doc.undoStack.shift();
              doc.redoStack.length = 0;
              updateUndoBtn();
              doc.svgEstCache = null;
              updateTelemetry();
              renderBatchDock();
            }
          };
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
          return;
        }
      }
      const clickedPath = e.target.closest?.('#vecSvg path');
      if (clickedPath && cache?.truncated && doc.focusNodePid == null) {
        const pid = Number(clickedPath.dataset.pid);
        if (pid > 0) {
          doc.focusNodePid = pid;
          appState.selectedNodes.clear();
          appState.lastNodeCache = null;
          updateNodeOverlay();
          return;
        }
      } else if (appState.selectedNodes.size > 0 && !e.shiftKey) {
        appState.selectedNodes.clear();
        updateNodeOverlay();
      }
    }

    // 2. 吸管取色 / 橡皮擦删路径
    if (!appState.spaceDown && e.button === 0 && (appState.tool === 'eyedropper' || appState.tool === 'eraser')) {
      const pathEl = e.target.closest('#vecSvg path, #sideVecSvg path');
      if (pathEl) {
        if (appState.tool === 'eyedropper') {
          const origColor = pathEl.dataset.origColor;
          if (e.altKey) {
            toggleColorHidden(origColor);
            showToast('已隐藏吸取的颜色', origColor.toUpperCase(), { undoable: true });
          } else {
            doc.selectedColor = origColor;
            setTab('palette');
            renderPalettePanel();
            renderVectorSvg();
            const row = ui.paletteList.querySelector(`[data-color="${origColor}"]`);
            row?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            showToast('已定位颜色图层', `${origColor.toUpperCase()}（按住 ⌥ 点击可直接隐藏）`);
          }
          return;
        }
        if (appState.tool === 'eraser') {
          const pid = Number(pathEl.dataset.pid);
          pushTraceHistory(doc, 'edits');
          doc.deletedIds.add(pid);
          appState.lastNodeCache = null;
          renderVectorSvg();
          updateNodeOverlay();
          renderPalettePanel();
          updateTelemetry();
          updateUndoBtn();
          showToast('已删除 1 条路径', `剩余 ${ui.statPaths.textContent} 条`, { undoable: true, duration: 2200 });
          return;
        }
      }
    }

    // 3. 画布平移（抓手 / 空格 / 中键 / 空白处拖动）
    if (e.button === 0 || e.button === 1) {
      const startX = e.clientX;
      const startY = e.clientY;
      const baseX = doc.panX;
      const baseY = doc.panY;
      ui.viewport.classList.add('dragging');
      const onMove = (ev) => {
        doc.panX = baseX + (ev.clientX - startX);
        doc.panY = baseY + (ev.clientY - startY);
        applyTransform();
      };
      const onUp = () => {
        ui.viewport.classList.remove('dragging');
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    }
  });

  // 右侧 3 段标签
  document.querySelector('.seg').addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-tab');
    if (btn) setTab(btn.dataset.tab);
  });

  // 自定义预设保存 / 设默认 / 删除
  ui.btnSetDefaultPreset.addEventListener('click', () => {
    const doc = activeDoc();
    const pid = doc?.config.presetId;
    if (!pid) {
      showToast('请先保存当前参数为预设', '点右侧「+ 保存」后再设为启动默认');
      return;
    }
    setStartupPresetId(pid);
    renderCustomPresets();
    showToast('已设为启动默认预设', '新导入图片将自动采用此预设');
  });
  ui.btnSavePresetToggle.addEventListener('click', () => {
    ui.savePresetBar.classList.toggle('hidden');
    if (!ui.savePresetBar.classList.contains('hidden')) {
      ui.inpPresetName.value = '';
      ui.inpPresetName.focus();
    }
  });
  ui.btnSavePresetCancel.addEventListener('click', () => ui.savePresetBar.classList.add('hidden'));
  const confirmSavePreset = () => {
    const doc = activeDoc();
    const cfg = doc ? doc.config : DEFAULT_CONFIG;
    const saved = saveCustomPreset(ui.inpPresetName.value, cfg);
    if (!saved) {
      showToast('请输入预设名称', '', { error: true });
      return;
    }
    if (doc) doc.config.presetId = saved.id;
    ui.savePresetBar.classList.add('hidden');
    renderCustomPresets();
    showToast('预设已保存', `${saved.name}（点 ☆ 可设为启动默认）`);
  };
  ui.btnSavePresetConfirm.addEventListener('click', confirmSavePreset);
  ui.inpPresetName.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') confirmSavePreset();
    else if (e.key === 'Escape') ui.savePresetBar.classList.add('hidden');
  });
  ui.customPresetRow.addEventListener('click', (e) => {
    const del = e.target.closest('[data-del-preset]');
    if (del) {
      e.stopPropagation();
      deleteCustomPreset(del.dataset.delPreset);
      renderCustomPresets();
      showToast('已删除自定义预设');
      return;
    }
    const star = e.target.closest('[data-star-preset]');
    if (star) {
      e.stopPropagation();
      setStartupPresetId(star.dataset.starPreset);
      renderCustomPresets();
      showToast('已设为启动默认预设');
      return;
    }
    const chip = e.target.closest('[data-custom-preset]');
    if (chip) applyPreset(chip.dataset.customPreset);
  });

  // 渐变取轮廓灵敏度 & 品牌色板框选
  ui.inpGradientBias.addEventListener('pointerdown', () => {
    const d = activeDoc();
    if (d) pushTraceHistory(d, 'config');
  });
  bindSlider(ui.inpGradientBias, (v) => {
    const doc = activeDoc();
    if (!doc) return;
    const n = parseInt(v, 10) || 0;
    doc.config.gradientBias = n;
    ui.valGradientBias.textContent = n === 0 ? '自动' : (n > 0 ? `+${n}` : String(n));
    scheduleTrace(140);
  });
  ui.btnBrandUp.addEventListener('click', () => {
    const doc = activeDoc();
    if (!doc) return;
    pushTraceHistory(doc, 'config');
    doc.config.brandCount = Math.min(12, (doc.config.brandCount || 6) + 1);
    syncTraceControls();
    scheduleTrace(120);
  });
  ui.btnBrandDown.addEventListener('click', () => {
    const doc = activeDoc();
    if (!doc) return;
    pushTraceHistory(doc, 'config');
    doc.config.brandCount = Math.max(2, (doc.config.brandCount || 6) - 1);
    syncTraceControls();
    scheduleTrace(120);
  });
  ui.btnDrawSampleBox.addEventListener('click', () => setRoiDrawMode(appState.roiDrawMode === 'sample' ? null : 'sample'));
  ui.btnDrawTargetBox.addEventListener('click', () => setRoiDrawMode(appState.roiDrawMode === 'target' ? null : 'target'));
  ui.btnCancelRoiMode.addEventListener('click', () => setRoiDrawMode(null));
  ui.btnClearBoxes.addEventListener('click', () => {
    const doc = activeDoc();
    if (!doc) return;
    if (!doc.sampleBox && !doc.targetBox && !doc.config.clearEdge) return;
    pushTraceHistory(doc, 'config');
    doc.sampleBox = null;
    doc.targetBox = null;
    doc.config.clearEdge = false;
    setRoiDrawMode(null);
    renderRoiBoxes();
    syncTraceControls();
    scheduleTrace(60);
    showToast('已清除取色框与范围框', '', { undoable: true });
  });
  ui.togClearEdge.addEventListener('click', () => {
    const doc = activeDoc();
    if (!doc) return;
    pushTraceHistory(doc, 'config');
    doc.config.clearEdge = !doc.config.clearEdge;
    syncTraceControls();
    scheduleTrace(60);
  });

  // 0.3.5 图像大小调整（始终从冻结原图重采样）
  ui.btnResizeLock.addEventListener('click', () => {
    const doc = activeDoc();
    if (!doc) return;
    doc.resizeLock = !doc.resizeLock;
    ui.btnResizeLock.classList.toggle('on', doc.resizeLock);
  });
  ui.inpResizeW.addEventListener('input', () => {
    const doc = activeDoc();
    if (!doc || !doc.resizeLock) return;
    const w = parseInt(ui.inpResizeW.value, 10);
    if (w > 0) ui.inpResizeH.value = String(Math.max(16, Math.round((w * doc.origHeight) / doc.origWidth)));
  });
  ui.inpResizeH.addEventListener('input', () => {
    const doc = activeDoc();
    if (!doc || !doc.resizeLock) return;
    const h = parseInt(ui.inpResizeH.value, 10);
    if (h > 0) ui.inpResizeW.value = String(Math.max(16, Math.round((h * doc.origWidth) / doc.origHeight)));
  });
  ui.grpResizeScale.addEventListener('click', (e) => {
    const b = e.target.closest('[data-rscale]');
    const doc = activeDoc();
    if (!b || !doc) return;
    const k = parseFloat(b.dataset.rscale);
    const c = clampResizeDims(doc.origWidth * k, doc.origHeight * k);
    ui.inpResizeW.value = String(c.width);
    ui.inpResizeH.value = String(c.height);
  });
  bindKeyGroup(ui.grpResizeMode, (val) => {
    const doc = activeDoc();
    if (!doc) return;
    doc.resizeMode = val;
    syncKeyGroup(ui.grpResizeMode, val);
  });
  ui.btnApplyResize.addEventListener('click', () => {
    const w = parseInt(ui.inpResizeW.value, 10);
    const h = parseInt(ui.inpResizeH.value, 10);
    if (w >= 16 && h >= 16) applyDocResize(w, h);
  });
  ui.btnRestoreOrigSize.addEventListener('click', restoreDocOrigSize);

  // 引擎键帽组
  if (ui.grpEngine) {
    bindKeyGroup(ui.grpEngine, (val) => {
      const doc = activeDoc();
      if (val === 'vectorfree' && !appState.hasVectorFree) {
        showToast('当前端未内置 VectorFree', 'Windows 版已内置并默认启用；macOS 端默认使用亚像素引擎');
        syncTraceControls();
        return;
      }
      if (!doc || doc.config.engine === val) return;
      pushTraceHistory(doc, 'config');
      doc.config.engine = val;
      if (val === 'vectorfree') {
        if (doc.config.mode === 'pixel') doc.config.mode = 'spline';
        if (doc.config.clustering === 'bw' && doc.config.adaptive) doc.config.adaptive = false;
      }
      syncTraceControls();
      scheduleTrace(40);
    });
  }
  bindKeyGroup(ui.grpClustering, (val) => {
    const doc = activeDoc();
    if (!doc) return;
    pushTraceHistory(doc, 'config');
    doc.config.clustering = val;
    doc.config.gradientOutline = false;
    if (val === 'bw') doc.config.smartColors = false;
    doc.config.presetId = '';
    syncTraceControls();
    scheduleTrace(40);
  });
  bindKeyGroup(ui.grpHierarchical, (val) => {
    const doc = activeDoc();
    if (!doc || doc.config.hierarchical === val) return;
    pushTraceHistory(doc, 'config');
    doc.config.hierarchical = val;
    doc.config.presetId = '';
    syncTraceControls();
    scheduleTrace(40);
  });
  bindKeyGroup(ui.grpMode, (val) => {
    const doc = activeDoc();
    if (!doc || doc.config.mode === val) return;
    pushTraceHistory(doc, 'config');
    doc.config.mode = val;
    doc.config.presetId = '';
    syncTraceControls();
    scheduleTrace(40);
  });

  // 精调滑块（按下开始拖动时记 1 步上一步快照；拖动期间锁定 120fps 手感，松手即刻触发重描）
  const trackTraceSliderUndo = (el) => {
    el.addEventListener('pointerdown', () => {
      const d = activeDoc();
      if (d) pushTraceHistory(d, 'config');
      activeRangeDrag = true;
      pendingTraceAfterDrag = false;
      clearTimeout(debounceTimer);
      const endDrag = () => {
        window.removeEventListener('pointerup', endDrag);
        window.removeEventListener('pointercancel', endDrag);
        activeRangeDrag = false;
        if (pendingTraceAfterDrag) {
          pendingTraceAfterDrag = false;
          scheduleTrace(40);
        }
      };
      window.addEventListener('pointerup', endDrag);
      window.addEventListener('pointercancel', endDrag);
    });
  };
  [ui.inpSimplify, ui.inpWatershed, ui.inpColorPrecision, ui.inpGradientStep, ui.inpThreshold, ui.inpAdaptiveT, ui.inpSpeckle, ui.inpContrast, ui.inpBrightness].forEach(trackTraceSliderUndo);
  bindSlider(ui.inpSimplify, (v) => {
    const doc = activeDoc();
    if (!doc) return;
    doc.config.simplify = parseFloat(v);
    doc.config.presetId = '';
    ui.valSimplify.textContent = doc.config.simplify > 0.01 ? `${doc.config.simplify.toFixed(1)} px` : '关闭';
    scheduleTrace(130);
  });
  bindSlider(ui.inpWatershed, (v) => {
    const doc = activeDoc();
    if (!doc) return;
    doc.config.watershedDetail = parseInt(v, 10);
    doc.config.presetId = '';
    ui.valWatershed.textContent = v;
    scheduleTrace(160);
  });
  bindSlider(ui.inpColorPrecision, (v) => {
    const doc = activeDoc();
    if (!doc) return;
    doc.config.colorPrecision = parseInt(v, 10);
    doc.config.presetId = '';
    ui.valColorPrecision.textContent = v;
    scheduleTrace(140);
  });
  bindSlider(ui.inpGradientStep, (v) => {
    const doc = activeDoc();
    if (!doc) return;
    doc.config.gradientStep = parseInt(v, 10);
    doc.config.presetId = '';
    ui.valGradientStep.textContent = v;
    scheduleTrace(140);
  });
  bindSlider(ui.inpThreshold, (v) => {
    const doc = activeDoc();
    if (!doc) return;
    doc.config.threshold = parseInt(v, 10);
    ui.valThreshold.textContent = v;
    scheduleTrace(120);
  });
  bindSlider(ui.inpAdaptiveT, (v) => {
    const doc = activeDoc();
    if (!doc) return;
    doc.config.adaptiveT = parseInt(v, 10);
    ui.valAdaptiveT.textContent = `${v}%`;
    scheduleTrace(140);
  });
  bindSlider(ui.inpSpeckle, (v) => {
    const doc = activeDoc();
    if (!doc) return;
    doc.config.filterSpeckle = parseInt(v, 10);
    ui.valSpeckle.textContent = `${v} px`;
    scheduleTrace(130);
  });
  bindSlider(ui.inpContrast, (v) => {
    const doc = activeDoc();
    if (!doc) return;
    doc.config.contrast = parseInt(v, 10);
    syncTraceControls();
    scheduleTrace(180);
  });
  bindSlider(ui.inpBrightness, (v) => {
    const doc = activeDoc();
    if (!doc) return;
    doc.config.brightness = parseInt(v, 10);
    syncTraceControls();
    scheduleTrace(180);
  });

  ui.togAdaptive.addEventListener('click', () => {
    const doc = activeDoc();
    if (!doc) return;
    pushTraceHistory(doc, 'config');
    doc.config.adaptive = !doc.config.adaptive;
    syncTraceControls();
    scheduleTrace(240);
  });
  ui.togMaxColors.addEventListener('click', () => {
    const doc = activeDoc();
    if (!doc) return;
    pushTraceHistory(doc, 'config');
    doc.config.useMaxColors = !doc.config.useMaxColors;
    if (doc.config.useMaxColors) doc.config.usePalette = false;
    syncTraceControls();
    scheduleTrace(240);
  });
  ui.btnColorsUp.addEventListener('click', () => {
    const doc = activeDoc();
    if (!doc) return;
    pushTraceHistory(doc, 'config');
    doc.config.maxColors = Math.min(32, doc.config.maxColors + 1);
    syncTraceControls();
    scheduleTrace(120);
  });
  ui.btnColorsDown.addEventListener('click', () => {
    const doc = activeDoc();
    if (!doc) return;
    pushTraceHistory(doc, 'config');
    doc.config.maxColors = Math.max(2, doc.config.maxColors - 1);
    syncTraceControls();
    scheduleTrace(120);
  });
  ui.miniPaletteRow.addEventListener('click', () => setTab('palette'));

  ui.togStraighten?.addEventListener('click', () => {
    const doc = activeDoc();
    if (!doc) return;
    pushTraceHistory(doc, 'edits');
    doc.config.straightenLines = doc.config.straightenLines === false;
    syncTraceControls();
    if (doc.traceModel && doc.config.mode === 'spline') {
      if (doc.usedSubpixel || doc.usedVectorFree) {
        scheduleTrace(240);
        return;
      }
      setTimeout(() => {
        applyStraightenToModel(doc.traceModel, doc.config.straightenLines !== false, doc.editedPathIds);
        doc.nodeEditRev = (doc.nodeEditRev || 0) + 1;
        doc.svgEstCache = null;
        appState.lastNodeCache = null;
        renderVectorSvg();
        updateNodeOverlay();
        updateTelemetry();
        renderBatchDock();
        if (appState.tab === 'export') updateExportEstimate();
      }, 180);
    }
  });
  ui.togDefringe?.addEventListener('click', () => {
    const doc = activeDoc();
    if (!doc) return;
    pushTraceHistory(doc, 'config');
    doc.config.defringe = doc.config.defringe === false;
    syncTraceControls();
    scheduleTrace(240);
  });
  ui.togPreserveShadows?.addEventListener('click', () => {
    const doc = activeDoc();
    if (!doc) return;
    pushTraceHistory(doc, 'config');
    doc.config.preserveShadows = !doc.config.preserveShadows;
    if (doc.config.preserveShadows) {
      doc.config.useMaxColors = true;
      doc.config.usePalette = false;
    }
    syncTraceControls();
    scheduleTrace(240);
  });
  ui.btnBatchPrev?.addEventListener('click', () => {
    ui.batchList?.scrollBy({ left: -240, behavior: 'smooth' });
  });
  ui.btnBatchNext?.addEventListener('click', () => {
    ui.batchList?.scrollBy({ left: 240, behavior: 'smooth' });
  });
  ui.batchList?.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.preventDefault();
      ui.batchList.scrollLeft += e.deltaY;
    }
  }, { passive: false });

  ui.togAutoBg.addEventListener('click', () => {
    const doc = activeDoc();
    if (!doc) return;
    pushTraceHistory(doc, 'edits');
    doc.config.autoRemoveBg = !doc.config.autoRemoveBg;
    syncTraceControls();
    if (doc.traceModel) {
      setTimeout(() => {
        if (doc.traceModel.hasOwnBg || (doc.config.clustering !== 'bw' && !doc.config.gradientOutline)) {
          if (doc.traceModel.outerBgPathIds?.length) {
            for (const pid of doc.traceModel.outerBgPathIds) {
              if (doc.config.autoRemoveBg) doc.deletedIds.add(pid);
              else doc.deletedIds.delete(pid);
            }
          } else {
            const bg = doc.traceModel.colors.find((c) => c.isLikelyBg)
              || doc.traceModel.colors.find((c) => isLightNeutral(c.origColor) || isDarkNeutral(c.origColor));
            if (bg) {
              if (doc.config.autoRemoveBg) doc.hiddenColors.add(bg.origColor);
              else doc.hiddenColors.delete(bg.origColor);
            }
          }
        }
        appState.lastNodeCache = null;
        renderVectorSvg();
        updateNodeOverlay();
        renderPalettePanel();
        renderMiniPalette();
        updateTelemetry();
        updateQuickBgLed();
        updateUndoBtn();
      }, 160);
    }
  });

  ui.togLive.addEventListener('click', () => {
    appState.liveTrace = !appState.liveTrace;
    setToggle(ui.togLive, appState.liveTrace);
  });
  ui.btnRunTrace.addEventListener('click', () => {
    const doc = activeDoc();
    if (doc) runTrace(doc, { forPreview: false });
  });
  ui.btnResetPreset.addEventListener('click', () => {
    const doc = activeDoc();
    if (!doc) return;
    pushTraceHistory(doc, 'config');
    const pid = doc.config.presetId || 'bw';
    doc.config = { ...DEFAULT_CONFIG };
    applyPreset(pid, { runNow: true, recordUndo: false });
    showToast('已恢复预设默认参数');
  });

  // 色板列表交互
  ui.paletteList.addEventListener('click', (e) => {
    const colorInp = e.target.closest('input[data-recolor]');
    if (colorInp) {
      const d = activeDoc();
      if (d) pushTraceHistory(d, 'edits');
      return;
    }
    const doc = activeDoc();
    if (!doc) return;
    const soloBtn = e.target.closest('[data-solo]');
    if (soloBtn) {
      const col = soloBtn.dataset.solo;
      doc.soloColor = doc.soloColor === col ? null : col;
      doc.selectedColor = doc.soloColor;
      appState.lastNodeCache = null;
      updateSoloBar();
      renderVectorSvg();
      updateNodeOverlay();
      renderPalettePanel();
      return;
    }
    const togBtn = e.target.closest('[data-toggle-color]');
    if (togBtn) {
      toggleColorHidden(togBtn.dataset.toggleColor);
      return;
    }
    if (e.target.closest('.swatch-pick')) return;
    const row = e.target.closest('.color-row');
    if (row) {
      const col = row.dataset.color;
      doc.selectedColor = doc.selectedColor === col ? null : col;
      renderPalettePanel();
      renderVectorSvg();
    }
  });
  ui.paletteList.addEventListener('input', (e) => {
    const inp = e.target.closest('input[data-recolor]');
    const doc = activeDoc();
    if (!inp || !doc) return;
    const orig = inp.dataset.recolor;
    const next = normalizeHex(inp.value);
    if (!next) return;
    if (next === orig) doc.colorOverrides.delete(orig);
    else doc.colorOverrides.set(orig, next);
    const label = inp.closest('.swatch-pick');
    if (label) label.style.background = next;
    const hexEl = inp.closest('.color-row')?.querySelector('.hex');
    if (hexEl && !doc.hiddenColors.has(orig)) hexEl.textContent = next.toUpperCase();
    renderVectorSvg();
    renderMiniPalette();
  });

  ui.btnAutoBgNow.addEventListener('click', toggleQuickRemoveBg);
  ui.btnRestoreColors.addEventListener('click', () => {
    const doc = activeDoc();
    if (!doc) return;
    pushTraceHistory(doc, 'edits');
    doc.hiddenColors.clear();
    doc.colorOverrides.clear();
    doc.soloColor = null;
    appState.lastNodeCache = null;
    updateSoloBar();
    renderVectorSvg();
    updateNodeOverlay();
    renderPalettePanel();
    renderMiniPalette();
    updateTelemetry();
    updateQuickBgLed();
    showToast('已恢复全部颜色与原色');
  });

  bindSlider(ui.inpTinyArea, (v) => { ui.valTinyArea.textContent = `${v} px²`; });
  ui.btnCleanTiny.addEventListener('click', () => {
    const doc = activeDoc();
    if (!doc?.traceModel) return;
    const thresh = parseFloat(ui.inpTinyArea.value) || 12;
    const removed = [];
    for (const p of doc.traceModel.paths) {
      if (!doc.deletedIds.has(p.id) && p.area < thresh) {
        doc.deletedIds.add(p.id);
        removed.push(p.id);
      }
    }
    if (removed.length === 0) {
      showToast('没有小于该阈值的碎路径');
      return;
    }
    // 撤销前先恢复再压栈，确保快照包含清理前状态
    for (const pid of removed) doc.deletedIds.delete(pid);
    pushTraceHistory(doc, 'edits');
    for (const pid of removed) doc.deletedIds.add(pid);
    appState.lastNodeCache = null;
    renderVectorSvg();
    updateNodeOverlay();
    renderPalettePanel();
    updateTelemetry();
    updateUndoBtn();
    showToast(`已清理 ${removed.length} 条碎路径`, `面积 < ${thresh} px²`, { undoable: true });
  });
  ui.btnRestorePaths.addEventListener('click', () => {
    const doc = activeDoc();
    if (!doc || doc.deletedIds.size === 0) return;
    pushTraceHistory(doc, 'edits');
    const hadOuter = Boolean(doc.traceModel?.outerBgPathIds?.some((id) => doc.deletedIds.has(id)));
    doc.deletedIds.clear();
    if (hadOuter) doc.config.autoRemoveBg = false;
    appState.lastNodeCache = null;
    syncTraceControls();
    renderVectorSvg();
    updateNodeOverlay();
    renderPalettePanel();
    updateTelemetry();
    updateQuickBgLed();
    showToast('已还原所有手动删除的路径', '', { undoable: true });
  });

  // OKLab 固定色板
  ui.togFixedPalette.addEventListener('click', () => {
    const doc = activeDoc();
    if (!doc) return;
    pushTraceHistory(doc, 'config');
    doc.config.usePalette = !doc.config.usePalette;
    if (doc.config.usePalette && doc.config.palette.length === 0 && doc.traceModel) {
      doc.config.palette = doc.traceModel.colors
        .filter((c) => !doc.hiddenColors.has(c.origColor))
        .slice(0, 12)
        .map((c) => doc.colorOverrides.get(c.origColor) || c.origColor);
    }
    syncTraceControls();
    if (doc.config.palette.length > 0) runTrace(doc, { forPreview: true });
  });
  ui.btnAddHex.addEventListener('click', () => {
    const doc = activeDoc();
    if (!doc) return;
    const hex = normalizeHex(ui.inpHexColor.value);
    if (!hex) {
      showToast('颜色格式不正确', '请输入如 #2563EB 的 6 位 HEX 色值', { error: true });
      return;
    }
    pushTraceHistory(doc, 'config');
    if (!doc.config.palette.includes(hex)) {
      doc.config.palette.push(hex);
    }
    ui.inpHexColor.value = '';
    doc.config.usePalette = true;
    syncTraceControls();
    runTrace(doc, { forPreview: true });
  });
  ui.btnLockCurrentPal.addEventListener('click', () => {
    const doc = activeDoc();
    if (!doc?.traceModel) return;
    pushTraceHistory(doc, 'config');
    doc.config.palette = doc.traceModel.colors
      .filter((c) => !doc.hiddenColors.has(c.origColor))
      .slice(0, 16)
      .map((c) => doc.colorOverrides.get(c.origColor) || c.origColor);
    doc.config.usePalette = true;
    syncTraceControls();
    showToast('已吸取当前色板', `${doc.config.palette.length} 色 · OKLab 吸附已开启`);
  });
  ui.fixedSwatches.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-rm-pal]');
    const doc = activeDoc();
    if (!btn || !doc) return;
    pushTraceHistory(doc, 'config');
    doc.config.palette.splice(Number(btn.dataset.rmPal), 1);
    if (doc.config.palette.length === 0) doc.config.usePalette = false;
    syncTraceControls();
    runTrace(doc, { forPreview: true });
  });

  // 导出设置
  bindKeyGroup(ui.grpExportFmt, (val) => {
    const doc = activeDoc();
    if (!doc) return;
    doc.exportOpts.format = val;
    syncExportControls();
    updateTelemetry();
  });
  bindKeyGroup(ui.grpPrecision, (val) => {
    const doc = activeDoc();
    if (!doc) return;
    doc.exportOpts.precision = parseInt(val, 10);
    doc.config.pathPrecision = doc.exportOpts.precision;
    syncExportControls();
    updateTelemetry();
  });
  ui.togViewBox.addEventListener('click', () => {
    const doc = activeDoc();
    if (!doc) return;
    doc.exportOpts.includeViewBox = !doc.exportOpts.includeViewBox;
    syncExportControls();
  });
  ui.togGroupColor.addEventListener('click', () => {
    const doc = activeDoc();
    if (!doc) return;
    doc.exportOpts.groupByColor = !doc.exportOpts.groupByColor;
    syncExportControls();
  });
  ui.togCompoundColor?.addEventListener('click', () => {
    const doc = activeDoc();
    if (!doc) return;
    doc.exportOpts.compoundByColor = !doc.exportOpts.compoundByColor;
    syncExportControls();
    updateTelemetry();
  });
  ui.btnLockRatio.addEventListener('click', () => {
    const doc = activeDoc();
    if (!doc) return;
    doc.exportOpts.lockRatio = !doc.exportOpts.lockRatio;
    syncExportControls();
  });
  ui.inpExpW.addEventListener('input', () => {
    const doc = activeDoc();
    if (!doc) return;
    const w = parseFloat(ui.inpExpW.value);
    if (!Number.isFinite(w) || w <= 0) return;
    doc.exportOpts.widthVal = w;
    if (doc.exportOpts.lockRatio) {
      doc.exportOpts.heightVal = (w * doc.height) / doc.width;
      ui.inpExpH.value = doc.exportOpts.unit === 'px' ? String(Math.round(doc.exportOpts.heightVal)) : formatNum(doc.exportOpts.heightVal, 1);
    }
    updateArtMeta();
    updateTelemetry();
  });
  ui.inpExpH.addEventListener('input', () => {
    const doc = activeDoc();
    if (!doc) return;
    const h = parseFloat(ui.inpExpH.value);
    if (!Number.isFinite(h) || h <= 0) return;
    doc.exportOpts.heightVal = h;
    if (doc.exportOpts.lockRatio) {
      doc.exportOpts.widthVal = (h * doc.width) / doc.height;
      ui.inpExpW.value = doc.exportOpts.unit === 'px' ? String(Math.round(doc.exportOpts.widthVal)) : formatNum(doc.exportOpts.widthVal, 1);
    }
    updateArtMeta();
    updateTelemetry();
  });
  ui.selExpUnit.addEventListener('change', () => {
    const doc = activeDoc();
    if (!doc) return;
    const prev = doc.exportOpts.unit;
    const next = ui.selExpUnit.value;
    if (prev === next) return;
    const toMm = (val, u) => (u === 'mm' ? val : u === 'cm' ? val * 10 : (val / doc.exportOpts.dpi) * 25.4);
    const fromMm = (mm, u) => (u === 'mm' ? mm : u === 'cm' ? mm / 10 : (mm / 25.4) * doc.exportOpts.dpi);
    doc.exportOpts.widthVal = fromMm(toMm(doc.exportOpts.widthVal, prev), next);
    doc.exportOpts.heightVal = fromMm(toMm(doc.exportOpts.heightVal, prev), next);
    doc.exportOpts.unit = next;
    syncExportControls();
    updateArtMeta();
    updateTelemetry();
  });
  for (const btn of document.querySelectorAll('[data-dpi]')) {
    btn.addEventListener('click', () => {
      const doc = activeDoc();
      if (!doc) return;
      const dpi = Number(btn.dataset.dpi);
      doc.exportOpts.dpi = dpi;
      if (dpi === 96) {
        doc.exportOpts.unit = 'px';
        doc.exportOpts.widthVal = doc.width;
        doc.exportOpts.heightVal = doc.height;
      } else {
        const u = doc.exportOpts.unit === 'cm' ? 'cm' : 'mm';
        doc.exportOpts.unit = u;
        const mul = u === 'cm' ? 2.54 : 25.4;
        doc.exportOpts.widthVal = (doc.width / dpi) * mul;
        doc.exportOpts.heightVal = (doc.height / dpi) * mul;
      }
      syncExportControls();
      updateArtMeta();
      updateTelemetry();
    });
  }

  // 全局拖拽导入（支持文件、浏览器 <img> HTML、data:image、远程图片 URL）
  let dragDepth = 0;
  let lastDragPoint = null;
  const readDragPoint = (e) => {
    if (Number.isFinite(e.clientX) && Number.isFinite(e.clientY) && (e.clientX !== 0 || e.clientY !== 0)) {
      lastDragPoint = { x: e.clientX, y: e.clientY };
    }
    return lastDragPoint;
  };
  const hasDroppablePayload = (dt) => {
    if (!dt?.types) return false;
    const ts = Array.from(dt.types);
    return ts.includes('Files') || ts.includes('text/html') || ts.includes('text/uri-list');
  };
  window.addEventListener('dragenter', (e) => {
    if (bridge.isMac()) return; // macOS 原生 UniversalDropWebView 已接管；Windows WebView2 走 HTML5 drop
    if (hasDroppablePayload(e.dataTransfer)) {
      dragDepth++;
      const pt = readDragPoint(e);
      if (appState.workspace === 'collage') collage?.setDropOverlay(true, pt);
      else if (appState.workspace === 'security') security?.setDropOverlay(true);
      else ui.dropOverlay.classList.remove('hidden');
    }
  });
  window.addEventListener('dragover', (e) => {
    if (hasDroppablePayload(e.dataTransfer)) {
      e.preventDefault();
      if (!bridge.isMac() && appState.workspace === 'collage') {
        collage?.setDropOverlay(true, readDragPoint(e));
      }
    }
  });
  window.addEventListener('dragleave', () => {
    if (bridge.isMac()) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) {
      lastDragPoint = null;
      ui.dropOverlay.classList.add('hidden');
      collage?.setDropOverlay(false, null);
      security?.setDropOverlay(false);
    }
  });
  window.addEventListener('drop', async (e) => {
    if (bridge.isMac()) { e.preventDefault(); return; }
    if (!hasDroppablePayload(e.dataTransfer)) return;
    e.preventDefault();
    const dropPoint = readDragPoint(e);
    dragDepth = 0;
    lastDragPoint = null;
    ui.dropOverlay.classList.add('hidden');
    collage?.setDropOverlay(false, null);
    security?.setDropOverlay(false);
    await handleDataTransferImport(e.dataTransfer, { dropPoint });
  });

  // ⌘V 粘贴图片（macOS 原生壳通过 menuPaste 全面接管；此处处理浏览器端及 HTML/URL 粘贴）
  window.addEventListener('paste', async (e) => {
    if (e.target instanceof Element && e.target.closest('input, textarea')) {
      const hasFile = Array.from(e.clipboardData?.items || []).some((it) => it.kind === 'file' && it.type.startsWith('image/'));
      if (!hasFile) return;
    }
    const ok = await handleDataTransferImport(e.clipboardData, { silentEmpty: true });
    if (ok) e.preventDefault();
  });

  // 键盘快捷键
  window.addEventListener('keydown', (e) => {
    const inInput = e.target instanceof Element && Boolean(e.target.closest('input, textarea, select'));
    const mod = e.metaKey || e.ctrlKey;

    if (mod && !e.shiftKey && e.key === '1') {
      e.preventDefault();
      setWorkspace('trace');
      return;
    }
    if (mod && !e.shiftKey && e.key === '2') {
      e.preventDefault();
      setWorkspace('collage');
      return;
    }
    if (mod && !e.shiftKey && e.key === '3') {
      e.preventDefault();
      setWorkspace('security');
      return;
    }

    if (appState.workspace === 'collage') {
      collage?.handleKeyDown(e);
      return;
    }
    if (appState.workspace === 'security') {
      security?.handleKeyDown(e);
      return;
    }

    if (mod && e.key.toLowerCase() === 'o') {
      e.preventDefault();
      triggerOpenFiles();
      return;
    }
    if (mod && e.shiftKey && e.key.toLowerCase() === 'c') {
      e.preventDefault();
      handleCopySvg();
      return;
    }
    if (mod && ((e.shiftKey && e.key.toLowerCase() === 'e') || (!e.shiftKey && e.key.toLowerCase() === 's'))) {
      e.preventDefault();
      handleExportSingle();
      return;
    }
    if (mod && ((e.shiftKey && e.key.toLowerCase() === 'z') || (!e.shiftKey && e.key.toLowerCase() === 'y')) && !inInput) {
      e.preventDefault();
      handleRedo();
      return;
    }
    if (mod && e.key.toLowerCase() === 'z' && !inInput) {
      e.preventDefault();
      handleUndo();
      return;
    }
    if (mod && e.key === '0') {
      e.preventDefault();
      fitCanvas();
      return;
    }
    if (mod && (e.key === '=' || e.key === '+')) {
      e.preventDefault();
      zoomByFactor(1.25);
      return;
    }
    if (mod && e.key === '-') {
      e.preventDefault();
      zoomByFactor(0.8);
      return;
    }

    if (inInput || mod || e.altKey) return;

    if (e.code === 'Space' && !e.repeat) {
      e.preventDefault();
      appState.spaceDown = true;
      ui.viewport.style.cursor = 'grab';
    } else if (e.key.toLowerCase() === 'x' && !e.repeat && activeDoc()) {
      appState.peekOrig = true;
      updateCanvasVisibility();
    } else if (e.key === '1') setView('split');
    else if (e.key === '2') setView('side');
    else if (e.key === '3') setView('vector');
    else if (e.key === '4') setView('original');
    else if (e.key === '5') setView('wireframe');
    else if (e.key === '6') setView('nodes');
    else if (e.key === 'Escape') {
      if (appState.roiDrawMode) setRoiDrawMode(null);
      if (appState.view === 'nodes' && (appState.selectedNodes.size > 0 || activeDoc()?.focusNodePid != null)) {
        appState.selectedNodes.clear();
        if (activeDoc()) activeDoc().focusNodePid = null;
        appState.lastNodeCache = null;
        updateNodeOverlay();
      }
      ui.savePresetBar.classList.add('hidden');
    }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && appState.view === 'nodes' && appState.selectedNodes.size > 0) {
      e.preventDefault();
      deleteSelectedNodes();
    }
    else if (e.key.toLowerCase() === 'a') setTool('split');
    else if (e.key.toLowerCase() === 'n') setTool('nodes');
    else if (e.key.toLowerCase() === 'i') setTool('eyedropper');
    else if (e.key.toLowerCase() === 'e') setTool('eraser');
    else if (e.key.toLowerCase() === 'w') toggleQuickRemoveBg();
    else if (e.key.toLowerCase() === 'b' && appState.docs.length >= 1) {
      appState.batchDockOpen = !appState.batchDockOpen;
      renderTabs();
      renderBatchDock();
    } else if ((e.key === 'Enter' || e.key === 'F5') && activeDoc()) {
      e.preventDefault();
      runTrace(activeDoc(), { forPreview: false });
    }
  });

  window.addEventListener('keyup', (e) => {
    if (appState.workspace === 'collage') {
      collage?.handleKeyUp(e);
      return;
    }
    if (e.code === 'Space') {
      appState.spaceDown = false;
      ui.viewport.style.cursor = '';
    } else if (e.key.toLowerCase() === 'x') {
      appState.peekOrig = false;
      updateCanvasVisibility();
    }
  });

  window.addEventListener('blur', () => {
    if (appState.spaceDown) {
      appState.spaceDown = false;
      ui.viewport.style.cursor = '';
    }
    if (appState.peekOrig) {
      appState.peekOrig = false;
      updateCanvasVisibility();
    }
  });

  window.addEventListener('resize', () => {
    if (activeDoc()) applyTransform();
  });
}

// ==================== 通用 DataTransfer 图片提取（浏览器端兜底） ====================
async function handleDataTransferImport(dt, { silentEmpty = false, dropPoint = null } = {}) {
  if (!dt) return false;
  const inCol = appState.workspace === 'collage';
  const inSec = appState.workspace === 'security';

  // 1. 直接文件 / 剪贴板图片流
  const directFiles = [];
  if (dt.files?.length) {
    for (const f of Array.from(dt.files)) {
      if (f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|tiff?|svg|heic)$/i.test(f.name || '')) {
        directFiles.push(f);
      }
    }
  } else if (dt.items?.length) {
    for (const it of Array.from(dt.items)) {
      if (it.kind === 'file' && it.type.startsWith('image/')) {
        const f = it.getAsFile();
        if (f) directFiles.push(f);
      }
    }
  }
  if (directFiles.length > 0) {
    if (inCol) await collage?.importBrowserFiles(directFiles, dropPoint);
    else if (inSec) security?.importBrowserFiles(directFiles);
    else await ingestBrowserFiles(directFiles);
    return true;
  }

  // 2. HTML <img src="...">（从浏览器/网页拖图或复制图片）
  const urls = [];
  const html = dt.getData?.('text/html') || '';
  if (html) {
    const re = /<img\b[^>]*?\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)')/gi;
    let m;
    while ((m = re.exec(html)) !== null) {
      const src = (m[1] || m[2] || '').replace(/&amp;/g, '&').trim();
      if (src) urls.push(src);
    }
  }
  const uriList = dt.getData?.('text/uri-list') || '';
  if (uriList) {
    for (const line of uriList.split(/\r?\n/)) {
      const t = line.trim();
      if (t && !t.startsWith('#')) urls.push(t);
    }
  }
  const plain = (dt.getData?.('text/plain') || '').trim();
  if (plain && !plain.includes('\n') && (/^data:image\//i.test(plain) || /^https?:\/\/.+\.(png|jpe?g|webp|gif|bmp|svg)(\?.*)?$/i.test(plain))) {
    urls.push(plain);
  }

  const unique = Array.from(new Set(urls));
  if (unique.length === 0) return false;

  const rawItems = [];
  for (const src of unique.slice(0, 8)) {
    if (/^data:image\//i.test(src)) {
      const comma = src.indexOf(',');
      if (comma === -1) continue;
      const head = src.slice(0, comma).toLowerCase();
      if (head.includes('svg')) {
        const payload = src.slice(comma + 1);
        const svgText = head.includes(';base64') ? atob(payload) : decodeURIComponent(payload);
        rawItems.push({ name: `粘贴矢量_${Date.now()}.svg`, mime: 'image/svg+xml', svgText, dataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}` });
      } else if (head.includes(';base64')) {
        const ext = head.includes('jpeg') ? 'jpg' : head.includes('webp') ? 'webp' : head.includes('gif') ? 'gif' : 'png';
        rawItems.push({ name: `粘贴图片_${Date.now()}.${ext}`, mime: `image/${ext === 'jpg' ? 'jpeg' : ext}`, dataUrl: src, base64: src.slice(comma + 1) });
      }
    } else if (/^https?:\/\//i.test(src)) {
      showToast('正在拉取网页图片…', src.slice(0, 48));
      const fetched = await bridge.fetchRemoteImage(src).catch(() => null);
      if (fetched?.base64) rawItems.push(fetched);
    }
  }

  if (rawItems.length === 0) {
    if (!silentEmpty) showToast('无法读取拖入的图片', '请尝试右键复制图片后 ⌘V 粘贴', { error: true });
    return false;
  }
  if (inCol) await collage?.importRawFiles(rawItems, dropPoint);
  else if (inSec) await security?.importRawFiles(rawItems);
  else await ingestRawFiles(rawItems);
  return true;
}

// ==================== 辅助函数 ====================
function syncKeyGroup(container, value) {
  for (const btn of container.querySelectorAll('.kbtn')) {
    btn.classList.toggle('on', btn.dataset.val === value);
  }
}

function bindKeyGroup(container, cb) {
  container.addEventListener('click', (e) => {
    const btn = e.target.closest('.kbtn');
    if (btn && btn.dataset.val !== undefined) cb(btn.dataset.val);
  });
}

function bindSlider(el, cb) {
  el.addEventListener('input', () => cb(el.value));
}

function setToggle(el, on) {
  el.classList.toggle('off', !on);
  el.setAttribute('aria-checked', String(Boolean(on)));
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });
}

function rasterizeSvgToPngBase64(svgText, width, height) {
  const maxDim = 4096;
  const scale = Math.min(2, maxDim / Math.max(width, height));
  const tw = Math.max(1, Math.round(width * scale));
  const th = Math.max(1, Math.round(height * scale));
  return new Promise((resolve, reject) => {
    const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = tw;
      c.height = th;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, tw, th);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/png').split(',')[1]);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

function makeThumbDataUrl(imgEl, maxSide = 140) {
  const nw = imgEl?.naturalWidth || 0;
  const nh = imgEl?.naturalHeight || 0;
  if (!nw || !nh) return '';
  if (Math.max(nw, nh) <= maxSide) return imgEl.src || '';
  const scale = maxSide / Math.max(nw, nh);
  const w = Math.max(1, Math.round(nw * scale));
  const h = Math.max(1, Math.round(nh * scale));
  try {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    ctx.drawImage(imgEl, 0, 0, w, h);
    return c.toDataURL('image/png');
  } catch {
    return imgEl.src || '';
  }
}

function guessMime(name = '') {
  const ext = name.split('.').pop()?.toLowerCase();
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'bmp') return 'image/bmp';
  if (ext === 'tif' || ext === 'tiff') return 'image/tiff';
  return 'image/png';
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

function syncRangeFill(el) {
  if (!el || el.type !== 'range') return;
  const min = parseFloat(el.min) || 0;
  const max = parseFloat(el.max) || 100;
  const val = parseFloat(el.value) || 0;
  const pct = max > min ? Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100)) : 0;
  el.style.setProperty('--pct', `${pct.toFixed(1)}%`);
}
function syncAllRangeFills() {
  for (const r of document.querySelectorAll('input.ts-range')) syncRangeFill(r);
}
document.addEventListener('input', (e) => {
  if (e.target instanceof HTMLInputElement && e.target.classList.contains('ts-range')) {
    syncRangeFill(e.target);
  }
});
document.addEventListener('click', () => requestAnimationFrame(syncAllRangeFills));

init();
requestAnimationFrame(() => {
  syncAllRangeFills();
  initLiquidGlass();
  initSpectrumColorPicker();
});
