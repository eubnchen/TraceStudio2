// 描摹工作台 TraceStudio2 · 防伪制作工作台交互控制器（6 大防伪模式 · 真矢量 SVG/PDF 导出至 CDR）
import { bridge } from './bridge.js';
import { attachVernierZoom } from './liquid-glass.js';
import {
  SECURITY_MODES,
  SECURITY_FONTS,
  SECURITY_PRESETS,
  defaultSecurityConfig,
  normalizeTextLines,
  resolveFontMeta,
  generateSecurityModel,
  buildSecuritySvg,
  buildSecurityPdfPayload,
  renderSecurityPngBase64,
} from './security-engine.js';

const $ = (id) => document.getElementById(id);
const SVG_NS = 'http://www.w3.org/2000/svg';
const BASE_PX_PER_MM = 8.0;
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 12.0;

function cloneCfg(cfg) {
  return JSON.parse(JSON.stringify(cfg));
}

function formatBytes(n) {
  if (!n) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function createSecurityWorkbench({ getActiveTraceDoc, showToast }) {
  if (bridge.isWindows()) {
    document.documentElement.classList.add('is-win');
  }

  const state = {
    active: false,
    tab: 'design', // 'design' | 'export'
    activePresetId: 'flow-relief',
    activeLineIdx: 0,
    cfg: defaultSecurityConfig(),
    model: null,
    maskImg: null,
    maskImgName: '',
    maskImgUrl: '',
    zoom: 1.0,
    panX: 60,
    panY: 60,
    hasFitted: false,
    canvasBg: 'white', // 'checker' | 'white' | 'gray' | 'dark'
    tiltPreview: false, // 潜影模式：折光检视高亮
    copySim: false, // 防复印模式：模拟复印机低通滤波显字
    undoStack: [],
    redoStack: [],
  };

  let renderTimer = null;
  let sliderDragging = false;
  let pendingAfterDrag = false;
  let pendingHistorySnap = null;

  const el = {
    app: $('app'),
    undoBtn: $('secToolUndo'),
    redoBtn: $('secToolRedo'),
    btnImportMaskTop: $('secBtnImportMaskTop'),
    btnCopySvgTop: $('secBtnCopySvg'),
    btnExportTop: $('secBtnExportTop'),
    modeSwitcher: $('secModes'),
    bgSwatches: $('secBgSwatches'),
    btnTiltPreview: $('secBtnTiltPreview'),
    btnCopySim: $('secBtnCopySim'),
    statPaths: $('secStatPaths'),
    statSize: $('secStatSize'),
    statTime: $('secStatTime'),
    zoomTouchbar: $('secZoomTouchbar'),
    zoomVernier: $('secZoomVernier'),
    zoomFill: $('secZoomFill'),
    zoomThumb: $('secZoomThumb'),
    zoomVal: $('secZoomVal'),
    btnZoomFit: $('secBtnZoomFit'),
    viewport: $('secViewport'),
    transform: $('secTransform'),
    board: $('secBoard'),
    svg: $('secSvg'),
    metaName: $('secMetaName'),
    metaDim: $('secMetaDim'),
    metaBadge: $('secMetaBadge'),
    dropOverlay: $('secDropOverlay'),
    fileInput: $('secFileInput'),

    // 左侧悬浮玻璃快捷栏
    btnDockImport: $('secDockImport'),
    btnDockFromTrace: $('secDockFromTrace'),
    btnDockReset: $('secDockReset'),
    btnDockInvert: $('secDockInvert'),

    // 右侧检查器标签与面板
    segTabs: $('secSegTabs'),
    segPill: $('secSegPill'),
    paneDesign: $('secPaneDesign'),
    paneExport: $('secPaneExport'),
    presetGrid: $('secPresetGrid'),

    // 尺寸与外框
    grpSizePreset: $('secGrpSizePreset'),
    inpW: $('secInpW'),
    inpH: $('secInpH'),
    grpClipShape: $('secGrpClipShape'),
    rowRadius: $('secRowRadius'),
    radiusLabel: $('secRadiusLabel'),
    inpRadius: $('secInpRadius'),
    valRadius: $('secValRadius'),
    togFrame: $('secTogFrame'),

    // 内容掩模卡片
    cardContent: $('secCardContent'),
    grpMaskSource: $('secGrpMaskSource'),
    textFieldsWrap: $('secTextFieldsWrap'),
    btnAddLine: $('secBtnAddLine'),
    textLinesList: $('secTextLinesList'),
    activeLineLabel: $('secActiveLineLabel'),
    activeFontName: $('secActiveFontName'),
    grpFont: $('secGrpFont'),
    inpLineSize: $('secInpLineSize'),
    valLineSize: $('secValLineSize'),
    inpTextScale: $('secInpTextScale'),
    valTextScale: $('secValTextScale'),
    inpTracking: $('secInpTracking'),
    valTracking: $('secValTracking'),
    imgFieldsWrap: $('secImgFieldsWrap'),
    maskThumb: $('secMaskThumb'),
    maskName: $('secMaskName'),
    btnPickMask: $('secBtnPickMask'),
    btnUseTraceMask: $('secBtnUseTraceMask'),
    btnClearMask: $('secBtnClearMask'),
    inpMaskThresh: $('secInpMaskThresh'),
    valMaskThresh: $('secValMaskThresh'),
    togInvertMask: $('secTogInvertMask'),

    // 墨色与线宽
    inpInkColor: $('secInkColor'),
    inpAccentColor: $('secAccentColor'),
    togDualColor: $('secTogDualColor'),
    rowStrokeW: $('secRowStrokeW'),
    inpStrokeW: $('secInpStrokeW'),
    valStrokeW: $('secValStrokeW'),
    rowLineGap: $('secRowLineGap'),
    inpLineGap: $('secInpLineGap'),
    valLineGap: $('secValLineGap'),

    // 模式专属参数组
    secModeParamTitle: $('secModeParamTitle'),
    secModeParamBadge: $('secModeParamBadge'),
    panelRelief: $('secParamsRelief'),
    grpReliefWave: $('secGrpReliefWave'),
    grpReliefDir: $('secGrpReliefDir'),
    inpWaveAmp: $('secInpWaveAmp'),
    valWaveAmp: $('secValWaveAmp'),
    inpWaveFreq: $('secInpWaveFreq'),
    valWaveFreq: $('secValWaveFreq'),
    inpReliefShift: $('secInpReliefShift'),
    valReliefShift: $('secValReliefShift'),
    inpEdgeBevel: $('secInpEdgeBevel'),
    valEdgeBevel: $('secValEdgeBevel'),
    togReliefHlr: $('secTogReliefHlr'),

    panelGuilloche: $('secParamsGuilloche'),
    grpGuillocheStyle: $('secGrpGuillocheStyle'),
    inpPetals: $('secInpPetals'),
    valPetals: $('secValPetals'),
    inpStrands: $('secInpStrands'),
    valStrands: $('secValStrands'),
    inpBorderW: $('secInpBorderW'),
    valBorderW: $('secValBorderW'),
    inpTwist: $('secInpTwist'),
    valTwist: $('secValTwist'),
    inpGuillocheFreq: $('secInpGuillocheFreq'),
    valGuillocheFreq: $('secValGuillocheFreq'),

    panelIntaglio: $('secParamsIntaglio'),
    grpIntaglioStyle: $('secGrpIntaglioStyle'),
    inpIntMin: $('secInpIntMin'),
    valIntMin: $('secValIntMin'),
    inpIntMax: $('secInpIntMax'),
    valIntMax: $('secValIntMax'),
    inpIntGamma: $('secInpIntGamma'),
    valIntGamma: $('secValIntGamma'),
    inpIntWaveAmp: $('secInpIntWaveAmp'),
    valIntWaveAmp: $('secValIntWaveAmp'),

    panelLatent: $('secParamsLatent'),
    grpLatentStyle: $('secGrpLatentStyle'),

    panelMicrotext: $('secParamsMicrotext'),
    inpMicroText: $('secInpMicroText'),
    grpMicroLayout: $('secGrpMicroLayout'),
    inpMicroH: $('secInpMicroH'),
    valMicroH: $('secValMicroH'),
    inpMicroGap: $('secInpMicroGap'),
    valMicroGap: $('secValMicroGap'),
    inpMicroAmp: $('secInpMicroAmp'),
    valMicroAmp: $('secValMicroAmp'),
    togMicroOutline: $('secTogMicroOutline'),

    panelPantograph: $('secParamsPantograph'),
    inpPantoDensity: $('secInpPantoDensity'),
    valPantoDensity: $('secValPantoDensity'),
    inpPantoFgPitch: $('secInpPantoFgPitch'),
    valPantoFgPitch: $('secValPantoFgPitch'),
    inpPantoBgPitch: $('secInpPantoBgPitch'),
    valPantoBgPitch: $('secValPantoBgPitch'),
    inpPantoBalance: $('secInpPantoBalance'),
    valPantoBalance: $('secValPantoBalance'),
    togPantoCamo: $('secTogPantoCamo'),

    // 导出面板
    grpExportFmt: $('secGrpExportFmt'),
    exportDesc: $('secExportDesc'),
    exportEstSize: $('secExportEstSize'),
    rowCompound: $('secRowCompound'),
    togCompound: $('secTogCompound'),
    rowPngDpi: $('secRowPngDpi'),
    grpPngDpi: $('secGrpPngDpi'),
    togIncludeBg: $('secTogIncludeBg'),
    btnExportBottom: $('secBtnExportBottom'),
    btnCopyBottom: $('secBtnCopyBottom'),
    specDim: $('secSpecDim'),
    specCurves: $('secSpecCurves'),
    specMinStroke: $('secSpecMinStroke'),
    specCheckPill: $('secSpecCheckPill'),

    // 状态栏
    statusInfo: $('secStatusInfo'),
    statusHint: $('secStatusHint'),
    statusFmt: $('secStatusFmt'),
    statusZoom: $('secStatusZoom'),
  };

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

  function updateUndoButtons() {
    if (el.undoBtn) el.undoBtn.disabled = state.undoStack.length === 0;
    if (el.redoBtn) el.redoBtn.disabled = state.redoStack.length === 0;
  }

  function pushHistory(preCfg = null) {
    const snap = preCfg ? cloneCfg(preCfg) : cloneCfg(state.cfg);
    state.undoStack.push(snap);
    if (state.undoStack.length > 40) state.undoStack.shift();
    state.redoStack.length = 0;
    updateUndoButtons();
  }

  function undo() {
    if (!state.undoStack.length) return;
    state.redoStack.push(cloneCfg(state.cfg));
    state.cfg = state.undoStack.pop();
    updateUndoButtons();
    syncControls();
    regenerateNow();
    showToast('已返回上一步', `可再撤销 ${state.undoStack.length} 步`);
  }

  function redo() {
    if (!state.redoStack.length) return;
    state.undoStack.push(cloneCfg(state.cfg));
    state.cfg = state.redoStack.pop();
    updateUndoButtons();
    syncControls();
    regenerateNow();
    showToast('已前进下一步', `还可重做 ${state.redoStack.length} 步`);
  }

  function applyCanvasBg(bg) {
    state.canvasBg = bg;
    if (!el.board) return;
    el.board.classList.remove('bg-checker', 'bg-white', 'bg-gray', 'bg-dark');
    el.board.classList.add(`bg-${bg}`);
    for (const dot of el.bgSwatches?.querySelectorAll('.bg-dot') || []) {
      dot.classList.toggle('on', dot.dataset.bg === bg);
    }
  }

  // 与描摹工作台一致的 Windows WebView2 真像素清晰缩放（绝不对 SVG 使用 CSS scale()）
  function applyTransform() {
    const W = Math.max(15, Number(state.cfg.widthMm) || 85);
    const H = Math.max(15, Number(state.cfg.heightMm) || 54);
    const cssW = Math.max(20, W * BASE_PX_PER_MM * state.zoom);
    const cssH = Math.max(20, H * BASE_PX_PER_MM * state.zoom);
    el.board.style.width = `${cssW.toFixed(2)}px`;
    el.board.style.height = `${cssH.toFixed(2)}px`;
    const dpr = window.devicePixelRatio || 1;
    const snapX = Math.round(state.panX * dpr) / dpr;
    const snapY = Math.round(state.panY * dpr) / dpr;
    el.transform.style.transform = `translate(${snapX}px, ${snapY}px)`;

    const pct = Math.round(state.zoom * 100);
    el.zoomVal.textContent = `${pct}%`;
    el.statusZoom.textContent = `${pct}%`;
    const ratio = zoomToSlider(state.zoom);
    el.zoomFill.style.width = `${(ratio * 100).toFixed(1)}%`;
    el.zoomThumb.style.left = `calc(${(ratio * 100).toFixed(1)}% - 6px)`;
    window.__lgSyncVernier?.('secZoomVernier', ratio);
  }

  function fitCanvas() {
    const rect = el.viewport?.getBoundingClientRect();
    if (!rect || rect.width < 60 || rect.height < 60) return;
    const baseW = (Number(state.cfg.widthMm) || 85) * BASE_PX_PER_MM;
    const baseH = (Number(state.cfg.heightMm) || 54) * BASE_PX_PER_MM;
    const padL = 84, padR = 44, padT = 82, padB = 54;
    const availW = Math.max(120, rect.width - padL - padR);
    const availH = Math.max(120, rect.height - padT - padB);
    const z = Math.max(MIN_ZOOM, Math.min(2.4, Math.min(availW / baseW, availH / baseH)));
    state.zoom = z;
    state.panX = padL + (availW - baseW * z) * 0.5;
    state.panY = padT + (availH - baseH * z) * 0.5;
    applyTransform();
  }

  function zoomAtPoint(newZoom, clientX, clientY) {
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
    zoomAtPoint(state.zoom * factor, rect.left + rect.width * 0.5, rect.top + rect.height * 0.5);
  }

  // ==================== 矢量画布渲染（支持折光检视与复印模拟滤镜） ====================
  function renderPreviewSvg() {
    const model = state.model;
    const svg = el.svg;
    if (!model || !svg) return;

    svg.setAttribute('viewBox', `0 0 ${model.widthMm} ${model.heightMm}`);
    svg.setAttribute('preserveAspectRatio', 'none');

    const chunks = [];
    const wantCopySim = state.cfg.mode === 'pantograph' && state.copySim;
    const wantTilt = state.cfg.mode === 'latent' && state.tiltPreview;

    if (wantCopySim) {
      // 模拟 600 DPI 复印机低通光学模糊 + 二值高对比增益：小微点被滤除，大网点字样立即浮现
      const blurStd = Math.max(0.14, (state.cfg.pantoBgPitchMm || 0.48) * 0.44).toFixed(3);
      chunks.push(
        `<defs><filter id="secCopySimFilter" color-interpolation-filters="sRGB">`,
        `<feFlood flood-color="#ffffff" result="bg"/>`,
        `<feComposite in="SourceGraphic" in2="bg" operator="over" result="flat"/>`,
        `<feGaussianBlur in="flat" stdDeviation="${blurStd}" result="blur"/>`,
        `<feComponentTransfer in="blur">`,
        `<feFuncR type="linear" slope="6.5" intercept="-4.65"/>`,
        `<feFuncG type="linear" slope="6.5" intercept="-4.65"/>`,
        `<feFuncB type="linear" slope="6.5" intercept="-4.65"/>`,
        `</feComponentTransfer></filter></defs>`
      );
    }

    let tpSeq = 1;
    const defsExtra = [];
    const body = [];

    for (const layer of model.layers) {
      if (layer.textPaths && layer.textPaths.length > 0) {
        const gParts = [];
        for (const tp of layer.textPaths) {
          const pid = `sec_pv_tp_${tpSeq++}`;
          defsExtra.push(`<path id="${pid}" d="${tp.d}"/>`);
          const esc = tp.text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
          gParts.push(
            `<text fill="${layer.fill || '#000000'}" font-size="${(layer.fontSizeMm || 1).toFixed(3)}" font-weight="700" font-family="${(layer.fontStack || 'sans-serif').replace(/"/g, "'")}"><textPath href="#${pid}">${esc}</textPath></text>`
          );
        }
        body.push(`<g id="${layer.id}">${gParts.join('')}</g>`);
      } else if (layer.d) {
        let stroke = layer.stroke;
        let sw = layer.strokeWidth || 0.14;
        if (wantTilt && layer.id === 'sec-latent-fg') {
          stroke = '#2563eb';
          sw = sw * 1.25;
        }
        const fillAttr = layer.fill ? ` fill="${layer.fill}"${layer.fillRule === 'evenodd' ? ' fill-rule="evenodd"' : ''}` : ' fill="none"';
        const strokeAttr = stroke
          ? ` stroke="${stroke}" stroke-width="${sw.toFixed(3)}" stroke-linecap="${layer.lineCap || 'round'}" stroke-linejoin="${layer.lineJoin || 'round'}"`
          : ' stroke="none"';
        body.push(`<path d="${layer.d}"${fillAttr}${strokeAttr}/>`);
      }
    }

    if (defsExtra.length > 0) chunks.push(`<defs>${defsExtra.join('')}</defs>`);
    if (wantCopySim) {
      chunks.push(`<g filter="url(#secCopySimFilter)">${body.join('')}</g>`);
    } else {
      chunks.push(body.join(''));
    }

    svg.innerHTML = chunks.join('');
    applyTransform();

    // 同步指标与状态栏
    const modeInfo = SECURITY_MODES.find((m) => m.id === model.mode) || SECURITY_MODES[0];
    const approxBytes = model.layers.reduce((acc, l) => acc + (l.d?.length || 0) + (l.textPaths ? l.textPaths.length * 160 : 0), 320);
    el.statPaths.textContent = model.stats.pathCount.toLocaleString();
    el.statSize.textContent = formatBytes(approxBytes);
    el.statTime.textContent = `${model.stats.elapsedMs}ms`;
    el.exportEstSize.textContent = `≈ ${formatBytes(approxBytes)}`;

    el.metaName.textContent = modeInfo.name;
    el.metaDim.textContent = `${model.widthMm} × ${model.heightMm} mm`;
    el.metaBadge.textContent = `${model.stats.layerCount} 图层 · ${model.stats.pathCount} 曲线`;

    el.statusInfo.textContent = `${model.widthMm} × ${model.heightMm} mm · ${modeInfo.name}`;
    el.statusHint.textContent = `${model.stats.pathCount} 条纯矢量曲线 · 导入 CDR 可直接改线宽与专色`;
    const fmtLabel = state.cfg.exportFormat === 'pdf' ? '真矢量 PDF' : state.cfg.exportFormat === 'svg' ? 'CDR 矢量 SVG' : `高清 PNG ${state.cfg.pngDpi}DPI`;
    el.statusFmt.textContent = `${modeInfo.name} · ${fmtLabel}`;

    // 同步 CDR 导出页「印前工艺规格核验」卡片
    if (el.specDim) {
      const wPt = (model.widthMm * 72 / 25.4).toFixed(1);
      const hPt = (model.heightMm * 72 / 25.4).toFixed(1);
      el.specDim.textContent = `${model.widthMm} × ${model.heightMm} mm (${wPt} × ${hPt} pt)`;
    }
    if (el.specCurves) {
      el.specCurves.textContent = `${model.stats.layerCount} 图层 · ${model.stats.pathCount.toLocaleString()} 曲线`;
    }
    if (el.specMinStroke) {
      let minSw = state.cfg.strokeWidthMm || 0.13;
      if (model.mode === 'intaglio') minSw = state.cfg.intaglioMinMm ?? 0.07;
      else if (model.mode === 'microtext') minSw = (state.cfg.microHeightMm || 0.78) * 0.12;
      else if (model.mode === 'pantograph') minSw = (state.cfg.pantoBgPitchMm || 0.44) * 0.35;
      el.specMinStroke.textContent = `${minSw.toFixed(2)} mm`;
      if (el.specCheckPill) {
        const ok = minSw >= 0.07;
        el.specCheckPill.textContent = ok ? '✓ 满足印前最细线标准' : '⚠ 线宽偏细 · 建议 ≥ 0.08 mm';
        el.specCheckPill.classList.toggle('warn', !ok);
      }
    }
  }

  function regenerateNow() {
    clearTimeout(renderTimer);
    renderTimer = null;
    state.model = generateSecurityModel(state.cfg, state.maskImg);
    renderPreviewSvg();
  }

  function scheduleRegenerate(delay = 90) {
    if (sliderDragging) {
      pendingAfterDrag = true;
      clearTimeout(renderTimer);
      // 轻模式实时跟手预览，微缩/防复印拖动时稍延长防抖保持丝滑
      const liveDelay = (state.cfg.mode === 'pantograph' || state.cfg.mode === 'microtext') ? 220 : 100;
      renderTimer = setTimeout(() => {
        pendingAfterDrag = false;
        regenerateNow();
      }, liveDelay);
      return;
    }
    clearTimeout(renderTimer);
    renderTimer = setTimeout(regenerateNow, delay);
  }

  // ==================== 控件状态同步 ====================
  function setGroupActive(groupEl, val) {
    if (!groupEl) return;
    const str = String(val);
    for (const btn of groupEl.querySelectorAll('[data-val]')) {
      btn.classList.toggle('on', btn.dataset.val === str);
    }
  }

  function syncRangeVisual(inp) {
    if (!inp) return;
    const min = parseFloat(inp.min) || 0;
    const max = parseFloat(inp.max) || 100;
    const val = parseFloat(inp.value) || 0;
    const pct = max > min ? Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100)) : 0;
    inp.style.setProperty('--pct', `${pct.toFixed(1)}%`);
  }

  function setTab(tab) {
    state.tab = tab === 'export' ? 'export' : 'design';
    if (el.segPill) el.segPill.style.transform = `translateX(${state.tab === 'export' ? 100 : 0}%)`;
    for (const btn of el.segTabs?.querySelectorAll('.seg-tab') || []) {
      btn.classList.toggle('on', btn.dataset.secTab === state.tab);
    }
    el.paneDesign?.classList.toggle('hidden', state.tab !== 'design');
    el.paneExport?.classList.toggle('hidden', state.tab !== 'export');
  }

  function setToggle(btn, on) {
    if (!btn) return;
    btn.classList.toggle('off', !on);
    btn.setAttribute('aria-checked', String(Boolean(on)));
  }

  function bindToggle(btn, getVal, setVal, delay = 220) {
    if (!btn) return;
    btn.addEventListener('click', () => {
      pushHistory();
      const next = !getVal();
      setVal(next);
      setToggle(btn, next);
      syncControls();
      // 延迟 220ms 避开流体开关水滴弹性动画帧，手感 120fps 无卡顿
      scheduleRegenerate(delay);
    });
  }

  function ensureTextLines() {
    state.cfg.textLines = normalizeTextLines(state.cfg);
    if (state.activeLineIdx >= state.cfg.textLines.length) {
      state.activeLineIdx = Math.max(0, state.cfg.textLines.length - 1);
    }
    state.cfg.mainText = state.cfg.textLines[0]?.text || '';
    state.cfg.subText = state.cfg.textLines[1]?.text || '';
    return state.cfg.textLines;
  }

  function syncActiveLineControls() {
    const lines = ensureTextLines();
    const idx = Math.max(0, Math.min(state.activeLineIdx, lines.length - 1));
    state.activeLineIdx = idx;
    const line = lines[idx];
    const fontMeta = resolveFontMeta(line.font);

    if (el.activeLineLabel) el.activeLineLabel.textContent = `第 ${idx + 1} 行字体`;
    if (el.activeFontName) el.activeFontName.textContent = fontMeta.name;
    setGroupActive(el.grpFont, fontMeta.id);

    if (el.inpLineSize) {
      el.inpLineSize.value = String(line.size);
      syncRangeVisual(el.inpLineSize);
    }
    if (el.valLineSize) el.valLineSize.textContent = `${line.size}%`;

    const rows = el.textLinesList?.querySelectorAll('.sec-line-item') || [];
    rows.forEach((row, i) => {
      row.classList.toggle('active', i === idx);
      const tag = row.querySelector('.sec-line-font-tag');
      if (tag && lines[i]) tag.textContent = resolveFontMeta(lines[i].font).name;
    });
  }

  function renderTextLinesList({ forceRebuild = false } = {}) {
    if (!el.textLinesList) return;
    const lines = ensureTextLines();
    if (el.btnAddLine) el.btnAddLine.disabled = lines.length >= 6;

    const existing = el.textLinesList.querySelectorAll('.sec-line-item');
    if (!forceRebuild && existing.length === lines.length) {
      existing.forEach((row, i) => {
        const inp = row.querySelector('.sec-line-inp');
        if (inp && document.activeElement !== inp && inp.value !== lines[i].text) {
          inp.value = lines[i].text;
        }
        const del = row.querySelector('.sec-line-del');
        if (del) del.disabled = lines.length <= 1;
      });
      syncActiveLineControls();
      return;
    }

    el.textLinesList.innerHTML = lines.map((line, i) => {
      const activeCls = i === state.activeLineIdx ? ' active' : '';
      const fontMeta = resolveFontMeta(line.font);
      const safeVal = (line.text || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
      const dis = lines.length <= 1 ? ' disabled' : '';
      return `<div class="sec-line-item${activeCls}" data-line-idx="${i}">
        <span class="sec-line-num">${i + 1}</span>
        <input class="sec-line-inp" data-line-input="${i}" type="text" value="${safeVal}" placeholder="输入第 ${i + 1} 行文字…" maxlength="36" />
        <span class="sec-line-font-tag">${fontMeta.name}</span>
        <button class="sec-line-del" data-line-del="${i}" type="button" title="删除此行"${dis}>×</button>
      </div>`;
    }).join('');
    syncActiveLineControls();
  }

  function renderFontButtons() {
    if (!el.grpFont) return;
    el.grpFont.innerHTML = SECURITY_FONTS.map((f) => {
      const safeStack = f.stack.replace(/"/g, '&quot;');
      return `<button class="key sm kbtn" data-val="${f.id}" type="button" style="font-family:${safeStack}" title="${f.name} (${f.en})">${f.name}</button>`;
    }).join('');
  }

  function syncControls() {
    const c = state.cfg;
    const modeInfo = SECURITY_MODES.find((m) => m.id === c.mode) || SECURITY_MODES[0];

    // 预设图标卡激活态同步
    for (const btn of el.presetGrid?.querySelectorAll('[data-sec-preset]') || []) {
      btn.classList.toggle('picked', btn.dataset.secPreset === state.activePresetId);
    }

    // 副栏 6 模式分段按钮
    for (const btn of el.modeSwitcher?.querySelectorAll('.vkey') || []) {
      const on = btn.dataset.secMode === c.mode;
      btn.classList.toggle('pressed', on);
      btn.setAttribute('aria-selected', String(on));
    }
    // 光学检视按钮按模式显隐
    el.btnTiltPreview?.classList.toggle('hidden', c.mode !== 'latent');
    el.btnTiltPreview?.classList.toggle('pressed', state.tiltPreview);
    el.btnCopySim?.classList.toggle('hidden', c.mode !== 'pantograph');
    el.btnCopySim?.classList.toggle('pressed', state.copySim);

    // 物理尺寸与外框
    el.inpW.value = String(c.widthMm);
    el.inpH.value = String(c.heightMm);
    const szKey = `${c.widthMm}x${c.heightMm}`;
    setGroupActive(el.grpSizePreset, szKey);
    setGroupActive(el.grpClipShape, c.clipShape);
    const showCornerCtrl = c.clipShape === 'rounded' || c.clipShape === 'chamfer';
    el.rowRadius?.classList.toggle('hidden', !showCornerCtrl);
    if (el.radiusLabel) {
      el.radiusLabel.textContent = c.clipShape === 'chamfer' ? '外框切角大小' : '外框圆角半径';
    }
    el.inpRadius.value = String(c.clipRadiusMm);
    el.valRadius.textContent = `${c.clipRadiusMm} mm`;
    setToggle(el.togFrame, Boolean(c.showFrame));

    // 内容源（团花纯图形模式下隐藏文字掩模卡，微缩文字仅在 relief 布局下显示掩模卡）
    const needMaskCard = c.mode === 'relief' || c.mode === 'intaglio' || c.mode === 'latent' || c.mode === 'pantograph' || (c.mode === 'microtext' && c.microLayout === 'relief');
    el.cardContent?.classList.toggle('hidden', !needMaskCard);
    setGroupActive(el.grpMaskSource, c.maskSource);
    el.textFieldsWrap?.classList.toggle('hidden', c.maskSource === 'image');
    el.imgFieldsWrap?.classList.toggle('hidden', c.maskSource === 'text');
    renderTextLinesList();
    el.inpTextScale.value = String(c.textScale);
    el.valTextScale.textContent = `${c.textScale}%`;
    el.inpTracking.value = String(c.letterSpacing);
    el.valTracking.textContent = `${c.letterSpacing}%`;
    el.inpMaskThresh.value = String(c.maskThreshold);
    el.valMaskThresh.textContent = String(c.maskThreshold);
    setToggle(el.togInvertMask, Boolean(c.invertMask));
    el.btnDockInvert?.classList.toggle('active-green', Boolean(c.invertMask));
    if (state.maskImgUrl) {
      el.maskThumb.src = state.maskImgUrl;
      el.maskThumb.classList.remove('hidden');
      el.maskName.textContent = state.maskImgName || '已载入图形';
      el.btnClearMask.classList.remove('hidden');
    } else {
      el.maskThumb.classList.add('hidden');
      el.maskName.textContent = '未导入 Logo / 图像';
      el.btnClearMask.classList.add('hidden');
    }

    // 墨色与全局线宽/线距
    el.inpInkColor.value = c.inkColor;
    el.inpAccentColor.value = c.accentColor;
    setToggle(el.togDualColor, Boolean(c.dualColor));
    const usesStrokeW = c.mode === 'relief' || c.mode === 'guilloche' || c.mode === 'latent';
    const usesLineGap = c.mode === 'relief' || c.mode === 'intaglio' || c.mode === 'latent';
    el.rowStrokeW?.classList.toggle('hidden', !usesStrokeW);
    el.rowLineGap?.classList.toggle('hidden', !usesLineGap);
    el.inpStrokeW.value = String(c.strokeWidthMm);
    el.valStrokeW.textContent = `${Number(c.strokeWidthMm).toFixed(2)} mm`;
    el.inpLineGap.value = String(c.lineSpacingMm);
    el.valLineGap.textContent = `${Number(c.lineSpacingMm).toFixed(2)} mm`;

    // 模式专属面板
    el.secModeParamTitle.textContent = `${modeInfo.name}参数`;
    el.secModeParamBadge.textContent = modeInfo.en;
    el.panelRelief?.classList.toggle('hidden', c.mode !== 'relief');
    el.panelGuilloche?.classList.toggle('hidden', c.mode !== 'guilloche');
    el.panelIntaglio?.classList.toggle('hidden', c.mode !== 'intaglio');
    el.panelLatent?.classList.toggle('hidden', c.mode !== 'latent');
    el.panelMicrotext?.classList.toggle('hidden', c.mode !== 'microtext');
    el.panelPantograph?.classList.toggle('hidden', c.mode !== 'pantograph');

    // 模式 1
    setGroupActive(el.grpReliefWave, c.reliefWave);
    setGroupActive(el.grpReliefDir, c.reliefDir);
    el.inpWaveAmp.value = String(c.waveAmpMm);
    el.valWaveAmp.textContent = `${Number(c.waveAmpMm).toFixed(1)} mm`;
    el.inpWaveFreq.value = String(c.waveFreq);
    el.valWaveFreq.textContent = `${Number(c.waveFreq).toFixed(1)}×`;
    el.inpReliefShift.value = String(c.reliefShiftMm);
    el.valReliefShift.textContent = `${Number(c.reliefShiftMm).toFixed(2)} mm`;
    el.inpEdgeBevel.value = String(c.edgeBevel);
    el.valEdgeBevel.textContent = c.edgeBevel <= 3 ? '锐利台阶' : `${c.edgeBevel}%`;
    setToggle(el.togReliefHlr, Boolean(c.reliefHlr));

    // 模式 2
    setGroupActive(el.grpGuillocheStyle, c.guillocheStyle);
    el.inpPetals.value = String(c.rosettePetals);
    el.valPetals.textContent = `${c.rosettePetals} 瓣`;
    el.inpStrands.value = String(c.rosetteStrands);
    el.valStrands.textContent = `${c.rosetteStrands} 股`;
    el.inpBorderW.value = String(c.borderWidthMm);
    el.valBorderW.textContent = `${Number(c.borderWidthMm).toFixed(1)} mm`;
    el.inpTwist.value = String(c.rosetteTwist);
    el.valTwist.textContent = `${Number(c.rosetteTwist).toFixed(1)}`;
    el.inpGuillocheFreq.value = String(Math.round(c.waveFreq));
    el.valGuillocheFreq.textContent = `${Math.round(c.waveFreq)} 节`;

    // 模式 3
    setGroupActive(el.grpIntaglioStyle, c.intaglioStyle);
    el.inpIntMin.value = String(c.intaglioMinMm);
    el.valIntMin.textContent = `${Number(c.intaglioMinMm).toFixed(2)} mm`;
    el.inpIntMax.value = String(c.intaglioMaxMm);
    el.valIntMax.textContent = `${Number(c.intaglioMaxMm).toFixed(2)} mm`;
    el.inpIntGamma.value = String(c.intaglioGamma);
    el.valIntGamma.textContent = Number(c.intaglioGamma).toFixed(2);
    el.inpIntWaveAmp.value = String(c.waveAmpMm);
    el.valIntWaveAmp.textContent = `${Number(c.waveAmpMm).toFixed(1)} mm`;

    // 模式 4
    setGroupActive(el.grpLatentStyle, c.latentStyle);

    // 模式 5
    if (document.activeElement !== el.inpMicroText) el.inpMicroText.value = c.microText;
    setGroupActive(el.grpMicroLayout, c.microLayout);
    el.inpMicroH.value = String(c.microHeightMm);
    el.valMicroH.textContent = `${Number(c.microHeightMm).toFixed(2)} mm`;
    el.inpMicroGap.value = String(c.microRowGapMm);
    el.valMicroGap.textContent = `${Number(c.microRowGapMm).toFixed(2)} mm`;
    el.inpMicroAmp.value = String(c.waveAmpMm);
    el.valMicroAmp.textContent = `${Number(c.waveAmpMm).toFixed(1)} mm`;
    setToggle(el.togMicroOutline, c.microOutline !== false);

    // 模式 6
    el.inpPantoDensity.value = String(c.pantoDensity);
    el.valPantoDensity.textContent = `${c.pantoDensity}%`;
    el.inpPantoFgPitch.value = String(c.pantoFgPitchMm);
    el.valPantoFgPitch.textContent = `${Number(c.pantoFgPitchMm).toFixed(2)} mm`;
    el.inpPantoBgPitch.value = String(c.pantoBgPitchMm);
    el.valPantoBgPitch.textContent = `${Number(c.pantoBgPitchMm).toFixed(2)} mm`;
    el.inpPantoBalance.value = String(c.pantoBalance);
    el.valPantoBalance.textContent = `${c.pantoBalance > 0 ? '+' : ''}${c.pantoBalance}%`;
    setToggle(el.togPantoCamo, Boolean(c.pantoCamo));

    // 导出选项卡
    setGroupActive(el.grpExportFmt, c.exportFormat);
    el.rowCompound?.classList.toggle('hidden', c.exportFormat !== 'svg');
    el.rowPngDpi?.classList.toggle('hidden', c.exportFormat !== 'png');
    setToggle(el.togCompound, c.compoundPerLayer !== false);
    setGroupActive(el.grpPngDpi, c.pngDpi);
    setToggle(el.togIncludeBg, Boolean(c.includeBgInExport));
    if (c.exportFormat === 'pdf') {
      el.exportDesc.textContent = '1:1 物理毫米真矢量 PDF（原生细线描边 + 闭合曲线），直接拖入 CorelDRAW / AI 即可改线宽、套专色或出菲林。';
      el.btnExportBottom.textContent = '导出真矢量 PDF';
    } else if (c.exportFormat === 'svg') {
      el.exportDesc.textContent = 'CorelDRAW 友好纯矢量 SVG（含物理 mm 尺寸与按层分组，所有外框已数学裁切，零 clipPath 兼容异常）。';
      el.btnExportBottom.textContent = '导出矢量 SVG';
    } else {
      el.exportDesc.textContent = '超高分辨率印刷级 PNG 位图（支持 300 / 600 / 1200 DPI），适合数码快印或快速发客户确认稿。';
      el.btnExportBottom.textContent = `导出 ${c.pngDpi} DPI PNG`;
    }

    // 刷新所有滑块进度条
    for (const inp of document.querySelectorAll('.only-security input.ts-range')) {
      syncRangeVisual(inp);
    }
  }

  // ==================== 图片/描摹掩模导入 ====================
  async function loadMaskDataUrl(dataUrl, name = '导入图形') {
    try {
      const img = new Image();
      img.src = dataUrl;
      await img.decode();
      pushHistory();
      state.maskImg = img;
      state.maskImgName = name;
      state.maskImgUrl = dataUrl;
      if (state.cfg.maskSource === 'text') state.cfg.maskSource = 'image';
      if (state.cfg.mode === 'guilloche') state.cfg.mode = 'relief';
      syncControls();
      regenerateNow();
      showToast('已载入防伪图形掩模', `${name} (${img.naturalWidth}×${img.naturalHeight})`);
    } catch {
      showToast('图片无法加载', '请选择 PNG / JPG / WebP / SVG 图片', { error: true });
    }
  }

  async function importRawFiles(files) {
    if (!files || !files.length) return;
    const f = files[0];
    if (f.base64) {
      const mime = f.mime || 'image/png';
      await loadMaskDataUrl(`data:${mime};base64,${f.base64}`, f.name || '粘贴图形');
    }
  }

  async function openMaskFiles() {
    const nativeFiles = await bridge.openFilesDialog({ allowSvg: true });
    if (nativeFiles && nativeFiles.length) {
      await importRawFiles(nativeFiles);
      return;
    }
    if (nativeFiles === null && el.fileInput) {
      el.fileInput.value = '';
      el.fileInput.click();
    }
  }

  function importFromActiveTrace() {
    const doc = getActiveTraceDoc?.();
    if (!doc) {
      showToast('描摹工作台暂无图片', '请先在「图片描摹」中打开一张 Logo 或文字图片');
      return;
    }
    loadMaskDataUrl(doc.dataUrl, doc.name || '描摹当前图');
  }

  // ==================== 导出 & 复制 ====================
  function buildDefaultBaseName() {
    const modeInfo = SECURITY_MODES.find((m) => m.id === state.cfg.mode);
    const firstLine = normalizeTextLines(state.cfg).find((l) => l.text.trim())?.text || '';
    const label = (firstLine || modeInfo?.name || '防伪底纹').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 18);
    return `${label}_${state.cfg.mode}_${state.cfg.widthMm}x${state.cfg.heightMm}mm`;
  }

  async function copySvg() {
    if (!state.model) regenerateNow();
    try {
      const svg = buildSecuritySvg(state.model, {
        compoundPerLayer: state.cfg.compoundPerLayer !== false,
        includeBg: Boolean(state.cfg.includeBgInExport),
      });
      await bridge.copySvg(svg);
      showToast('已复制防伪矢量 SVG', `${state.model.widthMm}×${state.model.heightMm} mm · 可直接粘贴至 CDR / AI`);
    } catch (err) {
      showToast('复制失败', err.message || '', { error: true });
    }
  }

  async function exportFile() {
    if (!state.model) regenerateNow();
    const baseName = buildDefaultBaseName();
    const fmt = state.cfg.exportFormat || 'pdf';
    try {
      if (fmt === 'pdf') {
        // PDF 导出时若微缩文字关闭了转曲，自动用转曲模型确保无字体缺失
        let exportModel = state.model;
        if (state.cfg.mode === 'microtext' && state.cfg.microOutline === false) {
          exportModel = generateSecurityModel({ ...state.cfg, microOutline: true }, state.maskImg);
        }
        const payload = buildSecurityPdfPayload(exportModel, { includeBg: Boolean(state.cfg.includeBgInExport) });
        const res = await bridge.saveVectorPdf(`${baseName}.pdf`, payload);
        if (res?.saved) {
          const isSvg = res.format === 'svg' || /\.svg$/i.test(res.path || '');
          showToast(
            isSvg ? '防伪 SVG 导出成功' : '真矢量 PDF 导出成功',
            `${baseName}.${isSvg ? 'svg' : 'pdf'} · ${exportModel.widthMm}×${exportModel.heightMm} mm (1:1 物理尺寸)`
          );
        }
        return;
      }
      if (fmt === 'svg') {
        const svg = buildSecuritySvg(state.model, {
          compoundPerLayer: state.cfg.compoundPerLayer !== false,
          includeBg: Boolean(state.cfg.includeBgInExport),
        });
        const res = await bridge.saveTextFile(`${baseName}.svg`, svg, 'svg');
        if (res?.saved) {
          showToast('防伪 SVG 导出成功', `${baseName}.svg · 按防伪图层分组`);
        }
        return;
      }
      const png = await renderSecurityPngBase64(state.model, state.cfg.pngDpi || 600, Boolean(state.cfg.includeBgInExport));
      const res = await bridge.saveBase64File(`${baseName}_${state.cfg.pngDpi}dpi.png`, png.base64, 'png');
      if (res?.saved) {
        showToast('高清 PNG 导出成功', `${png.width} × ${png.height} px (${state.cfg.pngDpi} DPI)`);
      }
    } catch (err) {
      showToast('导出失败', err.message || String(err), { error: true, duration: 4000 });
    }
  }

  // ==================== 预设渲染与事件绑定 ====================
  function renderPresetCards() {
    if (!el.presetGrid) return;
    el.presetGrid.innerHTML = SECURITY_PRESETS.map((p) => {
      const picked = state.activePresetId === p.id ? ' picked' : '';
      return `<button class="preset${picked}" data-sec-preset="${p.id}" type="button" title="${p.name}">
        <div class="thumb"><img src="${p.thumb}" alt="" draggable="false" /></div>
        <span class="chk">✓</span>
        <div class="cap">${p.name}</div>
      </button>`;
    }).join('');
    el.presetGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-sec-preset]');
      if (!btn) return;
      const preset = SECURITY_PRESETS.find((p) => p.id === btn.dataset.secPreset);
      if (!preset) return;
      pushHistory();
      state.activePresetId = preset.id;
      state.activeLineIdx = 0;
      state.cfg = { ...state.cfg, mode: preset.mode, ...cloneCfg(preset.patch) };
      state.tiltPreview = false;
      state.copySim = false;
      syncControls();
      regenerateNow();
      fitCanvas();
      showToast('已套用防伪预设', preset.name);
    });
  }

  function bindRange(inputEl, setter, delay = 90) {
    if (!inputEl) return;
    inputEl.addEventListener('pointerdown', () => {
      sliderDragging = true;
      pendingHistorySnap = cloneCfg(state.cfg);
    });
    const finishDrag = () => {
      if (!sliderDragging) return;
      sliderDragging = false;
      if (pendingHistorySnap) {
        pushHistory(pendingHistorySnap);
        pendingHistorySnap = null;
      }
      if (pendingAfterDrag) {
        pendingAfterDrag = false;
        regenerateNow();
      }
    };
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
    inputEl.addEventListener('input', () => {
      setter(parseFloat(inputEl.value));
      syncControls();
      scheduleRegenerate(delay);
    });
  }

  function bindGroup(groupEl, onPick) {
    if (!groupEl) return;
    groupEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-val]');
      if (!btn) return;
      pushHistory();
      onPick(btn.dataset.val);
      syncControls();
      regenerateNow();
    });
  }

  // 动态补偿右侧属性栏滚动条占位宽度（macOS 覆盖滚动条 0px / Windows 经典滚动条 5px），使左右边距严格对称居中
  function syncInspectorScrollbarComp() {
    for (const pane of document.querySelectorAll('.inspector .panel-body')) {
      const sbw = Math.max(0, Math.min(10, pane.offsetWidth - pane.clientWidth));
      pane.style.setProperty('--sbw', `${sbw}px`);
    }
  }
  const inspRo = new ResizeObserver(() => syncInspectorScrollbarComp());
  for (const pane of document.querySelectorAll('.inspector .panel-body')) {
    inspRo.observe(pane);
  }
  requestAnimationFrame(syncInspectorScrollbarComp);

  function bindEvents() {
    el.undoBtn?.addEventListener('click', undo);
    el.redoBtn?.addEventListener('click', redo);
    el.btnImportMaskTop?.addEventListener('click', openMaskFiles);
    el.btnCopySvgTop?.addEventListener('click', copySvg);
    el.btnExportTop?.addEventListener('click', exportFile);
    el.btnCopyBottom?.addEventListener('click', copySvg);
    el.btnExportBottom?.addEventListener('click', exportFile);
    el.btnZoomFit?.addEventListener('click', fitCanvas);

    // 6 模式切换
    el.modeSwitcher?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-sec-mode]');
      if (!btn) return;
      const nextMode = btn.dataset.secMode;
      if (nextMode === state.cfg.mode) return;
      pushHistory();
      state.cfg.mode = nextMode;
      const matchingPreset = SECURITY_PRESETS.find((p) => p.mode === nextMode);
      state.activePresetId = matchingPreset ? matchingPreset.id : '';
      // 切到团花/防复印等模式时自动微调至该模式最舒适的推荐默认值（保留用户已输入的文字/尺寸）
      if (nextMode === 'guilloche' && state.cfg.strokeWidthMm > 0.14) state.cfg.strokeWidthMm = 0.11;
      if (nextMode === 'latent' && state.cfg.lineSpacingMm > 0.65) state.cfg.lineSpacingMm = 0.54;
      if (nextMode === 'intaglio' && state.cfg.lineSpacingMm > 0.72) state.cfg.lineSpacingMm = 0.58;
      if (nextMode === 'relief' && state.cfg.lineSpacingMm > 0.65) state.cfg.lineSpacingMm = 0.52;
      syncControls();
      regenerateNow();
    });

    // 画板底色
    el.bgSwatches?.addEventListener('click', (e) => {
      const dot = e.target.closest('.bg-dot');
      if (dot?.dataset.bg) applyCanvasBg(dot.dataset.bg);
    });

    // 潜影折光检视 & 防复印模拟
    el.btnTiltPreview?.addEventListener('click', () => {
      state.tiltPreview = !state.tiltPreview;
      el.btnTiltPreview.classList.toggle('pressed', state.tiltPreview);
      renderPreviewSvg();
    });
    el.btnCopySim?.addEventListener('click', () => {
      state.copySim = !state.copySim;
      el.btnCopySim.classList.toggle('pressed', state.copySim);
      renderPreviewSvg();
    });

    // 右侧 2 标签切换
    el.segTabs?.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-tab');
      if (btn?.dataset.secTab) setTab(btn.dataset.secTab);
    });

    // 左侧悬浮快捷栏
    el.btnDockImport?.addEventListener('click', openMaskFiles);
    el.btnDockFromTrace?.addEventListener('click', importFromActiveTrace);
    el.btnDockInvert?.addEventListener('click', () => {
      pushHistory();
      state.cfg.invertMask = !state.cfg.invertMask;
      syncControls();
      regenerateNow();
    });
    el.btnDockReset?.addEventListener('click', () => {
      const mode = state.cfg.mode;
      const match = SECURITY_PRESETS.find((p) => p.mode === mode);
      pushHistory();
      state.activeLineIdx = 0;
      state.cfg = { ...defaultSecurityConfig(), mode, ...(match?.patch ? cloneCfg(match.patch) : {}) };
      state.tiltPreview = false;
      state.copySim = false;
      syncControls();
      regenerateNow();
      fitCanvas();
      showToast('已重置当前防伪模式默认参数');
    });

    // 物理尺寸
    bindGroup(el.grpSizePreset, (val) => {
      const [w, h] = val.split('x').map(Number);
      if (w > 0 && h > 0) {
        state.cfg.widthMm = w;
        state.cfg.heightMm = h;
        if (w === h) state.cfg.clipShape = 'circle';
        else if (state.cfg.clipShape === 'circle') state.cfg.clipShape = 'rounded';
        requestAnimationFrame(() => fitCanvas());
      }
    });
    const onDimChange = () => {
      const w = Math.max(15, Math.min(420, Number(el.inpW.value) || 85));
      const h = Math.max(15, Math.min(420, Number(el.inpH.value) || 54));
      pushHistory();
      state.cfg.widthMm = w;
      state.cfg.heightMm = h;
      syncControls();
      regenerateNow();
      fitCanvas();
    };
    el.inpW?.addEventListener('change', onDimChange);
    el.inpH?.addEventListener('change', onDimChange);
    bindGroup(el.grpClipShape, (v) => { state.cfg.clipShape = v; });
    bindRange(el.inpRadius, (v) => { state.cfg.clipRadiusMm = v; });
    bindToggle(el.togFrame, () => state.cfg.showFrame, (v) => { state.cfg.showFrame = v; });

    // 内容源（多行文字 + 逐行点选调字体）
    bindGroup(el.grpMaskSource, (v) => { state.cfg.maskSource = v; });

    el.btnAddLine?.addEventListener('click', () => {
      const lines = ensureTextLines();
      if (lines.length >= 6) {
        showToast('最多支持 6 行防伪文字');
        return;
      }
      pushHistory();
      const samples = ['描摹工作台', 'TraceStudio', '正品防伪', 'NO. 2026001', 'AUTHENTIC', 'SECURITY'];
      const defaultFonts = ['sans', 'en-serif', 'serif', 'mono', 'kaiti', 'en-slab'];
      const nextIdx = lines.length;
      lines.push({
        text: samples[nextIdx] || `LINE ${nextIdx + 1}`,
        font: defaultFonts[nextIdx] || 'sans',
        size: nextIdx === 0 ? 100 : 64,
      });
      state.activeLineIdx = nextIdx;
      renderTextLinesList({ forceRebuild: true });
      regenerateNow();
      const newInp = el.textLinesList?.querySelector(`[data-line-input="${nextIdx}"]`);
      if (newInp) {
        newInp.focus();
        newInp.select();
      }
    });

    el.textLinesList?.addEventListener('click', (e) => {
      const delBtn = e.target.closest('[data-line-del]');
      if (delBtn) {
        const idx = Number(delBtn.dataset.lineDel);
        const lines = ensureTextLines();
        if (lines.length <= 1 || Number.isNaN(idx)) return;
        pushHistory();
        lines.splice(idx, 1);
        state.activeLineIdx = Math.max(0, Math.min(state.activeLineIdx, lines.length - 1));
        renderTextLinesList({ forceRebuild: true });
        regenerateNow();
        return;
      }
      const row = e.target.closest('.sec-line-item');
      if (row) {
        const idx = Number(row.dataset.lineIdx);
        if (!Number.isNaN(idx)) {
          state.activeLineIdx = idx;
          syncActiveLineControls();
          if (!e.target.closest('input')) {
            row.querySelector('.sec-line-inp')?.focus();
          }
        }
      }
    });

    el.textLinesList?.addEventListener('focusin', (e) => {
      const row = e.target.closest('.sec-line-item');
      if (!row) return;
      const idx = Number(row.dataset.lineIdx);
      if (!Number.isNaN(idx) && state.activeLineIdx !== idx) {
        state.activeLineIdx = idx;
        syncActiveLineControls();
      }
    });

    el.textLinesList?.addEventListener('input', (e) => {
      const inp = e.target.closest('[data-line-input]');
      if (!inp) return;
      const idx = Number(inp.dataset.lineInput);
      const lines = ensureTextLines();
      if (Number.isNaN(idx) || !lines[idx]) return;
      lines[idx].text = inp.value;
      state.cfg.mainText = lines[0]?.text || '';
      state.cfg.subText = lines[1]?.text || '';
      scheduleRegenerate(130);
    });

    bindGroup(el.grpFont, (v) => {
      const lines = ensureTextLines();
      const idx = Math.max(0, Math.min(state.activeLineIdx, lines.length - 1));
      if (lines[idx]) lines[idx].font = v;
      state.cfg.fontFamily = v;
    });
    bindRange(el.inpLineSize, (v) => {
      const lines = ensureTextLines();
      const idx = Math.max(0, Math.min(state.activeLineIdx, lines.length - 1));
      if (lines[idx]) lines[idx].size = Math.round(v);
    });
    bindRange(el.inpTextScale, (v) => { state.cfg.textScale = v; });
    bindRange(el.inpTracking, (v) => { state.cfg.letterSpacing = v; });
    el.btnPickMask?.addEventListener('click', openMaskFiles);
    el.btnUseTraceMask?.addEventListener('click', importFromActiveTrace);
    el.btnClearMask?.addEventListener('click', () => {
      pushHistory();
      state.maskImg = null;
      state.maskImgName = '';
      state.maskImgUrl = '';
      state.cfg.maskSource = 'text';
      syncControls();
      regenerateNow();
    });
    bindRange(el.inpMaskThresh, (v) => { state.cfg.maskThreshold = v; });
    bindToggle(el.togInvertMask, () => state.cfg.invertMask, (v) => { state.cfg.invertMask = v; });

    // 墨色与线宽
    el.inpInkColor?.addEventListener('input', () => {
      state.cfg.inkColor = el.inpInkColor.value;
      scheduleRegenerate(60);
    });
    el.inpAccentColor?.addEventListener('input', () => {
      state.cfg.accentColor = el.inpAccentColor.value;
      if (!state.cfg.dualColor) {
        state.cfg.dualColor = true;
        setToggle(el.togDualColor, true);
      }
      scheduleRegenerate(60);
    });
    bindToggle(el.togDualColor, () => state.cfg.dualColor, (v) => { state.cfg.dualColor = v; });
    bindRange(el.inpStrokeW, (v) => { state.cfg.strokeWidthMm = v; });
    bindRange(el.inpLineGap, (v) => { state.cfg.lineSpacingMm = v; });

    // 模式 1：浮雕底纹
    bindGroup(el.grpReliefWave, (v) => { state.cfg.reliefWave = v; });
    bindGroup(el.grpReliefDir, (v) => { state.cfg.reliefDir = v; });
    bindRange(el.inpWaveAmp, (v) => { state.cfg.waveAmpMm = v; });
    bindRange(el.inpWaveFreq, (v) => { state.cfg.waveFreq = v; });
    bindRange(el.inpReliefShift, (v) => { state.cfg.reliefShiftMm = v; });
    bindRange(el.inpEdgeBevel, (v) => { state.cfg.edgeBevel = v; });
    bindToggle(el.togReliefHlr, () => Boolean(state.cfg.reliefHlr), (v) => { state.cfg.reliefHlr = v; });

    // 模式 2：团花花边
    bindGroup(el.grpGuillocheStyle, (v) => { state.cfg.guillocheStyle = v; });
    bindRange(el.inpPetals, (v) => { state.cfg.rosettePetals = v; });
    bindRange(el.inpStrands, (v) => { state.cfg.rosetteStrands = v; });
    bindRange(el.inpBorderW, (v) => { state.cfg.borderWidthMm = v; });
    bindRange(el.inpTwist, (v) => { state.cfg.rosetteTwist = v; });
    bindRange(el.inpGuillocheFreq, (v) => { state.cfg.waveFreq = v; });

    // 模式 3：版画雕刻
    bindGroup(el.grpIntaglioStyle, (v) => { state.cfg.intaglioStyle = v; });
    bindRange(el.inpIntMin, (v) => { state.cfg.intaglioMinMm = v; });
    bindRange(el.inpIntMax, (v) => { state.cfg.intaglioMaxMm = v; });
    bindRange(el.inpIntGamma, (v) => { state.cfg.intaglioGamma = v; });
    bindRange(el.inpIntWaveAmp, (v) => { state.cfg.waveAmpMm = v; });

    // 模式 4：潜影折光
    bindGroup(el.grpLatentStyle, (v) => { state.cfg.latentStyle = v; });

    // 模式 5：微缩文字
    el.inpMicroText?.addEventListener('input', () => {
      state.cfg.microText = el.inpMicroText.value;
      scheduleRegenerate(180);
    });
    bindGroup(el.grpMicroLayout, (v) => { state.cfg.microLayout = v; });
    bindRange(el.inpMicroH, (v) => { state.cfg.microHeightMm = v; }, 160);
    bindRange(el.inpMicroGap, (v) => { state.cfg.microRowGapMm = v; }, 160);
    bindRange(el.inpMicroAmp, (v) => { state.cfg.waveAmpMm = v; }, 160);
    bindToggle(el.togMicroOutline, () => state.cfg.microOutline !== false, (v) => { state.cfg.microOutline = v; }, 220);

    // 模式 6：防复印底纹
    bindRange(el.inpPantoDensity, (v) => { state.cfg.pantoDensity = v; }, 160);
    bindRange(el.inpPantoFgPitch, (v) => { state.cfg.pantoFgPitchMm = v; }, 160);
    bindRange(el.inpPantoBgPitch, (v) => { state.cfg.pantoBgPitchMm = v; }, 160);
    bindRange(el.inpPantoBalance, (v) => { state.cfg.pantoBalance = v; }, 160);
    bindToggle(el.togPantoCamo, () => state.cfg.pantoCamo, (v) => { state.cfg.pantoCamo = v; }, 220);

    // 导出选项卡
    bindGroup(el.grpExportFmt, (v) => { state.cfg.exportFormat = v; });
    bindGroup(el.grpPngDpi, (v) => { state.cfg.pngDpi = Number(v) || 600; });
    bindToggle(el.togCompound, () => state.cfg.compoundPerLayer !== false, (v) => { state.cfg.compoundPerLayer = v; }, 0);
    bindToggle(el.togIncludeBg, () => state.cfg.includeBgInExport, (v) => { state.cfg.includeBgInExport = v; }, 0);

    // 浏览器文件选择器
    el.fileInput?.addEventListener('change', async () => {
      const f = el.fileInput.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => loadMaskDataUrl(String(reader.result || ''), f.name);
      reader.readAsDataURL(f);
    });

    // 画布拖放图片作为掩模
    el.viewport?.addEventListener('dragover', (e) => {
      if (!state.active) return;
      e.preventDefault();
      el.dropOverlay?.classList.remove('hidden');
    });
    el.viewport?.addEventListener('dragleave', (e) => {
      if (e.target === el.viewport || e.target === el.dropOverlay) {
        el.dropOverlay?.classList.add('hidden');
      }
    });
    el.viewport?.addEventListener('drop', (e) => {
      if (!state.active) return;
      e.preventDefault();
      el.dropOverlay?.classList.add('hidden');
      const f = e.dataTransfer?.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => loadMaskDataUrl(String(reader.result || ''), f.name);
      reader.readAsDataURL(f);
    });

    // 画布滚轮缩放（与描摹一致的柔和 1/3 步幅）
    el.viewport?.addEventListener('wheel', (e) => {
      if (!state.active) return;
      e.preventDefault();
      if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
        const delta = Math.max(-160, Math.min(160, e.deltaY));
        const factor = Math.exp(-delta * 0.0018);
        zoomAtPoint(state.zoom * factor, e.clientX, e.clientY);
      } else {
        state.panX -= e.deltaX;
        state.panY -= e.deltaY;
        applyTransform();
      }
    }, { passive: false });

    // 画布拖拽平移
    el.viewport?.addEventListener('pointerdown', (e) => {
      if (!state.active) return;
      if (e.target.closest('.art-meta-bar, .key-hud')) return;
      if (e.button !== 0 && e.button !== 1) return;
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
    });

    // 磁力游标精密刻度尺缩放条
    if (el.zoomTouchbar && el.zoomVernier) {
      attachVernierZoom({
        id: 'secZoomVernier',
        container: el.zoomTouchbar,
        canvas: el.zoomVernier,
        getRatio: () => zoomToSlider(state.zoom),
        onChangeRatio: (t) => {
          const rect = el.viewport.getBoundingClientRect();
          zoomAtPoint(sliderToZoom(t), rect.left + rect.width * 0.5, rect.top + rect.height * 0.5);
        },
        onReset: () => fitCanvas(),
      });
    }

    // 窗口 resize 自动重算
    window.addEventListener('resize', () => {
      syncInspectorScrollbarComp();
      if (state.active) requestAnimationFrame(() => applyTransform());
    });
  }

  renderPresetCards();
  renderFontButtons();
  bindEvents();
  applyCanvasBg('white');
  syncControls();

  return {
    setActive(on) {
      state.active = Boolean(on);
      if (state.active) {
        requestAnimationFrame(syncInspectorScrollbarComp);
        if (!state.model) regenerateNow();
        if (!state.hasFitted) {
          state.hasFitted = true;
          requestAnimationFrame(() => fitCanvas());
        } else {
          requestAnimationFrame(() => applyTransform());
        }
      }
    },
    setDropOverlay(active) {
      el.dropOverlay?.classList.toggle('hidden', !active);
    },
    openFiles: openMaskFiles,
    importRawFiles,
    importBrowserFiles(files) {
      const f = files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => loadMaskDataUrl(String(reader.result || ''), f.name || '拖入图形');
      reader.readAsDataURL(f);
    },
    handleKeyDown(e) {
      const inInput = e.target instanceof Element && Boolean(e.target.closest('input, textarea, select'));
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'o') { e.preventDefault(); openMaskFiles(); return; }
      if (mod && e.shiftKey && e.key.toLowerCase() === 'c') { e.preventDefault(); copySvg(); return; }
      if (mod && ((e.shiftKey && e.key.toLowerCase() === 'e') || (!e.shiftKey && e.key.toLowerCase() === 's'))) { e.preventDefault(); exportFile(); return; }
      if (mod && ((e.shiftKey && e.key.toLowerCase() === 'z') || (!e.shiftKey && e.key.toLowerCase() === 'y')) && !inInput) { e.preventDefault(); redo(); return; }
      if (mod && e.key.toLowerCase() === 'z' && !inInput) { e.preventDefault(); undo(); return; }
      if (mod && e.key === '0') { e.preventDefault(); fitCanvas(); return; }
      if (mod && (e.key === '=' || e.key === '+')) { e.preventDefault(); zoomByFactor(1.25); return; }
      if (mod && e.key === '-') { e.preventDefault(); zoomByFactor(0.8); return; }
    },
    importFromActiveTrace,
    copySvg,
    exportFile,
    undo,
    redo,
    fitCanvas,
    zoomByFactor,
    getState: () => state,
    regenerateNow,
  };
}
