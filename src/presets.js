// VTracer 1.0 场景预设与参数规范

export const DEFAULT_CONFIG = {
  engine: 'auto',               // 'auto' (优先 VectorFree，缺省用亚像素) | 'vectorfree' | 'subpixel' | 'vtracer'
  presetId: 'bw',
  clustering: 'bw',             // 'color-cluster' | 'watershed' | 'bw'
  hierarchical: 'stacked',      // 'stacked' | 'cutout'
  mode: 'spline',               // 'pixel' | 'polygon' | 'spline'
  simplify: 0.8,                // 0 = 关闭, 0.2..4.0 px
  filterSpeckle: 3,             // 0..128 px
  watershedDetail: 198,         // 16..384 (VTracer 1.0 uncapped)
  colorPrecision: 6,            // 1..8 bits
  gradientStep: 18,             // 0..255
  useMaxColors: false,
  maxColors: 6,                 // 2..32
  usePalette: false,
  palette: [],                  // ['#rrggbb', ...]
  adaptive: false,              // bw mode Bradley-Roth
  threshold: 168,               // bw fixed 0..255（兼顾锐利黑字与浅灰铅笔细折线）
  adaptiveWindow: 0,            // 0 = auto
  adaptiveT: 15,                // 1..50
  pathPrecision: 2,             // 0..4
  optimize: 2,                  // 0 | 1 | 2
  // 轻量预处理与 0.3.5 专项模式
  autoRemoveBg: true,
  defringe: true,               // 抗锯齿防跑色：消除黑白灰边在限色时吸附成粉色/浅彩色
  preserveShadows: false,       // 浅色/阴影感知取色：保住卡通腮红、帽檐/衣褶/鞋底浅影
  straightenLines: true,        // 直线/斜线规整：把波浪状近直线样条链合并为笔直 L 线段
  contrast: 0,                  // -40..+60
  brightness: 0,                // -40..+40
  gradientOutline: false,       // 渐变取轮廓（浅底金色/金属/细字单色轮廓）
  gradientBias: 0,              // -18..+24 掩模对比偏移
  smartColors: false,           // 0.3.5 品牌色板 · 7 色相家族智能主色
  brandCount: 6,                // 2..12 智能主色数
  clearEdge: false,             // 框选范围时清理贴框杂物
};

export const PRESETS = [
  {
    id: 'logo',
    name: '扁平 Logo',
    desc: '净色投票 + 无缝共边 + 适度简化，适合标徽与包装印前',
    config: {
      clustering: 'watershed',
      hierarchical: 'cutout',
      mode: 'spline',
      simplify: 0.75,
      filterSpeckle: 3,
      watershedDetail: 204,
      useMaxColors: true,
      maxColors: 6,
      autoRemoveBg: true,
      defringe: true,
      preserveShadows: false,
      gradientOutline: false,
      smartColors: false,
    },
    thumb: `<svg viewBox="0 0 88 44" width="100%" height="100%">
      <rect width="88" height="44" fill="#ffffff"/>
      <circle cx="44" cy="22" r="14" fill="#2b2a28"/>
      <circle cx="44" cy="22" r="10.5" fill="#ecb22e"/>
      <path d="M34,26 L42,16 L49,23 L54,18 L57,26 Z" fill="#2c9f78"/>
      <rect x="27" y="23" width="34" height="5.5" rx="1.5" fill="#df4a38"/>
    </svg>`,
  },
  {
    id: 'bw',
    name: '黑白线稿',
    desc: '亚像素高精度二值轮廓，适合清晰黑白图、字标与矢量印章',
    config: {
      clustering: 'bw',
      hierarchical: 'stacked',
      mode: 'spline',
      simplify: 0.8,
      filterSpeckle: 3,
      adaptive: false,
      threshold: 168,
      useMaxColors: false,
      autoRemoveBg: true,
      gradientOutline: false,
      smartColors: false,
    },
    thumb: `<svg viewBox="0 0 88 44" width="100%" height="100%">
      <rect width="88" height="44" fill="#f9f8f4"/>
      <circle cx="44" cy="22" r="13" fill="none" stroke="#2e2d2b" stroke-width="2.4"/>
      <path d="M33,26 L42,14 L49,22 L54,16 L58,26" fill="none" stroke="#2e2d2b" stroke-width="2" stroke-linejoin="round"/>
    </svg>`,
  },
  {
    id: 'scan',
    name: '扫描自适应',
    desc: '底纸光照展平 + 亚像素中线拟合，专治不均光拍照与扫描件（笔画不发胖）',
    config: {
      clustering: 'bw',
      hierarchical: 'stacked',
      mode: 'spline',
      simplify: 0.85,
      filterSpeckle: 3,
      adaptive: true,
      adaptiveWindow: 0,
      adaptiveT: 15,
      useMaxColors: false,
      autoRemoveBg: true,
      gradientOutline: false,
      smartColors: false,
    },
    thumb: `<svg viewBox="0 0 88 44" width="100%" height="100%">
      <defs><linearGradient id="ts-pg-scan" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d7d1c3"/><stop offset="1" stop-color="#ffffff"/></linearGradient></defs>
      <rect width="88" height="44" fill="url(#ts-pg-scan)"/>
      <path d="M22,29 C30,14 40,14 44,24 C48,32 58,28 66,14" fill="none" stroke="#2e2d2b" stroke-width="2.6" stroke-linecap="round"/>
      <line x1="44" y1="0" x2="44" y2="44" stroke="#2c9f78" stroke-width="1.2" stroke-dasharray="2 2"/>
    </svg>`,
  },
  {
    id: 'gradient-outline',
    name: '渐变取轮廓',
    desc: '专治浅底金色/烫金标志与细字：按 RGB 最大通道差生成掩模，保留亮部与字孔',
    config: {
      clustering: 'bw',
      hierarchical: 'stacked',
      mode: 'spline',
      simplify: 0.8,
      filterSpeckle: 3,
      adaptive: false,
      threshold: 128,
      useMaxColors: false,
      autoRemoveBg: true,
      gradientOutline: true,
      gradientBias: 0,
      smartColors: false,
    },
    thumb: `<svg viewBox="0 0 88 44" width="100%" height="100%">
      <defs><linearGradient id="ts-pg-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6e3a8"/><stop offset="0.5" stop-color="#d8a836"/><stop offset="1" stop-color="#9e7012"/></linearGradient></defs>
      <rect width="88" height="44" fill="#fdfcf8"/>
      <circle cx="31" cy="22" r="12" fill="none" stroke="url(#ts-pg-gold)" stroke-width="4.5"/>
      <path d="M46,22h8m-3-3 3 3-3 3" stroke="#949089" stroke-width="1.4" fill="none" stroke-linecap="round"/>
      <circle cx="64" cy="22" r="12" fill="none" stroke="#2b2a28" stroke-width="4.2"/>
    </svg>`,
  },
  {
    id: 'brand-colors',
    name: '品牌色板',
    desc: '7 色相家族智能主色提取（默认 6 色），支持框选取色、框选描摹范围与清理贴框杂物',
    config: {
      clustering: 'watershed',
      hierarchical: 'cutout',
      mode: 'spline',
      simplify: 1.1,
      filterSpeckle: 4,
      watershedDetail: 186,
      useMaxColors: false,
      autoRemoveBg: true,
      gradientOutline: false,
      smartColors: true,
      brandCount: 6,
      clearEdge: false,
    },
    thumb: `<svg viewBox="0 0 88 44" width="100%" height="100%">
      <rect width="88" height="44" fill="#f9f8f4"/>
      <rect x="8" y="11" width="11" height="22" rx="3" fill="#df4a38"/>
      <rect x="21" y="11" width="11" height="22" rx="3" fill="#f08c28"/>
      <rect x="34" y="11" width="11" height="22" rx="3" fill="#ecb22e"/>
      <rect x="47" y="11" width="11" height="22" rx="3" fill="#2c9f78"/>
      <rect x="60" y="11" width="11" height="22" rx="3" fill="#2b74c7"/>
      <rect x="73" y="11" width="7" height="22" rx="2.5" fill="#7c4ec4"/>
    </svg>`,
  },
  {
    id: 'mosaic',
    name: '无缝拼贴',
    desc: '共享边界零白缝马赛克，适合刻字膜、丝印分色与激光切割',
    config: {
      clustering: 'watershed',
      hierarchical: 'cutout',
      mode: 'spline',
      simplify: 1.8,
      filterSpeckle: 8,
      watershedDetail: 168,
      useMaxColors: false,
      autoRemoveBg: false,
      gradientOutline: false,
      smartColors: false,
    },
    thumb: `<svg viewBox="0 0 88 44" width="100%" height="100%">
      <polygon points="0,0 48,0 34,26 0,20" fill="#2c9f78"/>
      <polygon points="48,0 88,0 88,24 34,26" fill="#ecb22e"/>
      <polygon points="0,20 34,26 42,44 0,44" fill="#2b2a28"/>
      <polygon points="34,26 88,24 88,44 42,44" fill="#df4a38"/>
      <path d="M48,0 L34,26 L0,20 M34,26 L88,24 M34,26 L42,44" stroke="#fff" stroke-width="1.2"/>
    </svg>`,
  },
  {
    id: 'poster',
    name: '插画海报',
    desc: '卡通/插画优选：保住腮红与帽檐衣褶浅色阴影，曲线顺滑节点少、自动防灰边跑色',
    config: {
      clustering: 'watershed',
      hierarchical: 'cutout',
      mode: 'spline',
      simplify: 0.9,
      filterSpeckle: 4,
      watershedDetail: 224,
      colorPrecision: 7,
      gradientStep: 12,
      useMaxColors: true,
      maxColors: 12,
      autoRemoveBg: true,
      defringe: true,
      preserveShadows: true,
      gradientOutline: false,
      smartColors: false,
    },
    thumb: `<svg viewBox="0 0 88 44" width="100%" height="100%">
      <rect width="88" height="44" fill="#f3e5cf"/>
      <circle cx="62" cy="14" r="9" fill="#df4a38"/>
      <path d="M0,30 Q26,12 52,26 T88,22 L88,44 L0,44 Z" fill="#2c9f78"/>
      <path d="M0,36 Q32,26 62,36 T88,33 L88,44 L0,44 Z" fill="#2b2a28"/>
    </svg>`,
  },
  {
    id: 'pixel',
    name: '像素画',
    desc: '逐像素直角轮廓，保留复古游戏与图标像素锐度',
    config: {
      clustering: 'color-cluster',
      hierarchical: 'cutout',
      mode: 'pixel',
      simplify: 0,
      filterSpeckle: 0,
      colorPrecision: 8,
      gradientStep: 0,
      useMaxColors: false,
      autoRemoveBg: true,
      gradientOutline: false,
      smartColors: false,
    },
    thumb: `<svg viewBox="0 0 88 44" width="100%" height="100%" shape-rendering="crispEdges">
      <rect width="88" height="44" fill="#f4f3ef"/>
      <rect x="28" y="10" width="8" height="8" fill="#df4a38"/>
      <rect x="36" y="10" width="8" height="8" fill="#df4a38"/>
      <rect x="44" y="10" width="8" height="8" fill="#ecb22e"/>
      <rect x="52" y="10" width="8" height="8" fill="#ecb22e"/>
      <rect x="28" y="18" width="8" height="8" fill="#2c9f78"/>
      <rect x="36" y="18" width="16" height="8" fill="#2b2a28"/>
      <rect x="52" y="18" width="8" height="8" fill="#2c9f78"/>
      <rect x="36" y="26" width="16" height="8" fill="#2c9f78"/>
    </svg>`,
  },
];

export function buildVectorFreePayload(cfg) {
  const isBwLike = cfg.clustering === 'bw' || Boolean(cfg.gradientOutline);
  const tol = cfg.simplify <= 0.01 ? 0.1 : Math.max(0.1, Math.min(4.0, Number((cfg.simplify * 0.625).toFixed(1))));
  const minArea = Math.max(0, Math.min(128, Math.round(cfg.filterSpeckle ?? 2)));
  const payload = {
    engine: 'vectorfree',
    quality: 'medium',
    blackWhite: isBwLike,
    smoothing: 1.0,
    corner: 110,
    minArea,
    tolerance: tol,
    cleanLines: cfg.straightenLines !== false,
  };
  if (!isBwLike) {
    if (cfg.usePalette && Array.isArray(cfg.palette) && cfg.palette.length >= 2) {
      const clean = cfg.palette.map((c) => normalizeHex(c)).filter(Boolean);
      if (clean.length >= 2) payload.palette = clean;
    }
    if (!payload.palette) {
      payload.colors = Math.max(2, Math.min(32, Math.round(cfg.useMaxColors ? (cfg.maxColors || 6) : 8)));
    }
  }
  return payload;
}

export function buildCliPayload(cfg) {
  const payload = {
    clustering: cfg.clustering,
    hierarchical: cfg.clustering === 'bw' ? 'stacked' : cfg.hierarchical,
    mode: cfg.mode,
    filterSpeckle: Math.max(0, Math.min(128, Math.round(cfg.filterSpeckle))),
    pathPrecision: Math.max(0, Math.min(4, Math.round(cfg.pathPrecision ?? 2))),
    optimize: Math.max(0, Math.min(2, Math.round(cfg.optimize ?? 2))),
  };

  if (cfg.mode !== 'pixel' && cfg.simplify > 0.01) {
    payload.simplify = Number(cfg.simplify.toFixed(2));
  }

  if (cfg.clustering === 'watershed') {
    payload.watershedDetail = Math.max(8, Math.round(cfg.watershedDetail));
  } else if (cfg.clustering === 'color-cluster') {
    payload.colorPrecision = Math.max(1, Math.min(8, Math.round(cfg.colorPrecision)));
    payload.gradientStep = Math.max(0, Math.min(255, Math.round(cfg.gradientStep)));
  } else if (cfg.clustering === 'bw') {
    if (cfg.adaptive) {
      payload.adaptive = true;
      payload.adaptiveWindow = Math.max(0, Math.round(cfg.adaptiveWindow || 0));
      payload.adaptiveT = Number((cfg.adaptiveT ?? 15).toFixed(1));
    } else {
      payload.threshold = Math.max(0, Math.min(255, Math.round(cfg.threshold ?? 128)));
    }
  }

  if (cfg.clustering !== 'bw') {
    if (cfg.usePalette && Array.isArray(cfg.palette) && cfg.palette.length > 0) {
      const clean = cfg.palette
        .map((c) => normalizeHex(c))
        .filter(Boolean);
      if (clean.length > 0) {
        payload.palette = clean;
      }
    } else if (cfg.useMaxColors && cfg.maxColors >= 2) {
      payload.maxColors = Math.max(2, Math.min(64, Math.round(cfg.maxColors)));
    }
  }

  return payload;
}

export function normalizeHex(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let s = raw.trim().toLowerCase();
  if (s === 'none' || s === 'transparent') return null;
  if (s.startsWith('rgb')) {
    const m = s.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
    if (!m) return null;
    const toHex = (n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0');
    return `#${toHex(m[1])}${toHex(m[2])}${toHex(m[3])}`;
  }
  if (!s.startsWith('#')) s = `#${s}`;
  if (/^#[0-9a-f]{3}$/.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  }
  if (/^#[0-9a-f]{6}$/.test(s)) return s;
  return null;
}

// ==================== 自定义预设与启动默认持久化 ====================
const CUSTOM_PRESETS_KEY = 'ts_custom_presets_v1';
const DEFAULT_PRESET_KEY = 'ts_startup_preset_v1';

export function loadCustomPresets() {
  try {
    const raw = JSON.parse(localStorage.getItem(CUSTOM_PRESETS_KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw.filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string' && p.config);
  } catch {
    return [];
  }
}

export function saveCustomPreset(name, config) {
  const cleanName = String(name || '').trim().slice(0, 24);
  if (!cleanName) return null;
  const list = loadCustomPresets();
  const id = `custom-${Date.now().toString(36)}`;
  const entry = {
    id,
    name: cleanName,
    config: { ...DEFAULT_CONFIG, ...structuredClone(config), presetId: id },
  };
  list.push(entry);
  localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(list));
  return entry;
}

export function deleteCustomPreset(id) {
  const list = loadCustomPresets().filter((p) => p.id !== id);
  localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(list));
  if (getStartupPresetId() === id) {
    setStartupPresetId('bw');
  }
  return list;
}

export function getStartupPresetId() {
  return localStorage.getItem(DEFAULT_PRESET_KEY) || 'bw';
}

export function setStartupPresetId(id) {
  localStorage.setItem(DEFAULT_PRESET_KEY, id || 'bw');
}

export function resolveStartupConfig() {
  const id = getStartupPresetId();
  const builtin = PRESETS.find((p) => p.id === id);
  if (builtin) return { ...DEFAULT_CONFIG, ...builtin.config, presetId: builtin.id };
  const custom = loadCustomPresets().find((p) => p.id === id);
  if (custom) return { ...DEFAULT_CONFIG, ...structuredClone(custom.config), presetId: custom.id };
  return { ...DEFAULT_CONFIG };
}
