/**
 * Dinggao Liquid Glass WebGL2 Engine (ported from MIT VaneAi888/dinggao-ui 01 / 03 / 09)
 *
 * Features:
 * - Single shared WebGL2 (#version 300 es) optical refraction shader with:
 *   · Exact analytical capsule/pill SDF & smooth bevel gradient (horizontal & vertical)
 *   · Convex optical rim refraction (pow(edgeT, 2.05)) + interior lens magnification
 *   · Exact RGB chromatic dispersion (1.12 / 1.00 / 0.88)
 *   · Dual-direction Fresnel specular rim (top-left pure white + bottom-right #38bdf8 cool-blue bounce)
 *   · Soft cool-blue radial aura behind active lens & cool sky-tinted diffused drop shadow (zero purple/pink)
 * - Frame-rate-independent exponential damping (dampFactor) with velocity-coupled squash & stretch
 *   (+20~24% along motion axis, -4~7% perpendicular) — ZERO teleporting, ZERO jump!
 * - Zero idle CPU/GPU: renders cleanly to per-control persistent 2D canvases and stops RAF once settled.
 * - Full pointer takeover: click-to-glide + continuous left/right (or up/down) drag across all items.
 */

const VERT_SRC = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](
  vec2(-1.0, -1.0),
  vec2( 3.0, -1.0),
  vec2(-1.0,  3.0)
);
out vec2 v_uv;
void main() {
  vec2 p = POS[gl_VertexID];
  v_uv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

// Faithful adaptation of dinggao-ui 01-liquid-dock / 03-segmented-capsule / 09-fluid-toggle
// with transparent alpha outside the lens + shadow so it composites cleanly over real live DOM!
const FRAG_SRC = `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 outColor;

uniform sampler2D u_tex;
uniform vec2 u_res;        // CSS pixel size of canvas
uniform vec2 u_center;     // Lens center in WebGL coords (bottom-left origin, CSS px)
uniform vec2 u_halfSize;   // Lens half-size (hw, hh) in CSS px
uniform float u_vel;       // Normalized velocity [-1..1]
uniform float u_refractX;  // Horizontal rim refraction strength (CSS px)
uniform float u_refractY;  // Vertical rim refraction strength (CSS px, clamped to prevent thin-pill echo)
uniform float u_coreMag;   // Interior magnification factor
uniform float u_dark;      // 0.0 light, 1.0 dark
uniform float u_aura;      // Cool sky-blue ambient aura strength inside/around lens
uniform float u_opacity;   // Overall visibility [0..1]

float sdRoundedBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

// Analytical smooth gradient for both horizontal and vertical capsules/circles
vec2 gradCapsule(vec2 p, vec2 b, float r) {
  vec2 q = p;
  float hx = max(0.0, b.x - r);
  float hy = max(0.0, b.y - r);
  q.x -= clamp(q.x, -hx, hx);
  q.y -= clamp(q.y, -hy, hy);
  float len = length(q);
  return len > 1e-4 ? (q / len) : vec2(0.0, 1.0);
}

// Soft diffused cool sky-blue radial aura behind active lens (exact dinggao 01/03 formula)
vec3 sampleWithAura(vec2 uv) {
  vec3 base = texture(u_tex, uv).rgb;
  vec2 px = uv * u_res;
  vec2 rel = (px - u_center) / vec2(max(u_halfSize.x, 12.0) * 1.85, max(u_halfSize.y, 12.0) * 2.2);
  float aura = exp(-dot(rel, rel) * 1.25) * u_aura;
  vec3 skyCol = vec3(0.220, 0.741, 0.973); // #38bdf8 cool sky-blue
  float lum = dot(base, vec3(0.299, 0.587, 0.114));
  if (u_dark > 0.5) {
    // Dark mode: lift dark surfaces softly with cool cyan-ice refraction glow while keeping bright text crisp
    return mix(base, mix(base, skyCol, 0.20), aura * (1.0 - smoothstep(0.55, 0.95, lum)));
  }
  // Light mode: apply softly to bright surfaces while keeping dark #0b0c10 text/icons razor sharp
  return mix(base, mix(base, skyCol, 0.24), aura * smoothstep(0.18, 0.88, lum));
}

void main() {
  if (u_opacity <= 0.002) {
    outColor = vec4(0.0);
    return;
  }

  vec2 px = v_uv * u_res;
  vec2 p = px - u_center;
  float r = min(u_halfSize.x, u_halfSize.y);
  float d = sdRoundedBox(p, u_halfSize, r);

  // Soft cool sky-tinted floating drop shadow + contact shadow (alpha-blended cleanly over DOM)
  float speedAmt = clamp(abs(u_vel), 0.0, 1.0);
  vec2 shadowShift = vec2(1.0, -3.5 - speedAmt * 2.5);
  float dShadow = sdRoundedBox(p - shadowShift, u_halfSize * vec2(0.97, 0.94), r * 0.94);
  float softShadow = 1.0 - smoothstep(-2.0, 13.0 + speedAmt * 5.0, dShadow);
  float contactShadow = 1.0 - smoothstep(-1.0, 4.5, dShadow + 1.2);

  // Subtle cool sky-blue halo outside lens (strictly cool blue, zero purple/pink)
  float haloField = (1.0 - smoothstep(-1.0, 15.0 + speedAmt * 4.0, d)) * u_aura;

  float aa = 0.85;
  float inside = 1.0 - smoothstep(-aa, aa, d);

  // Transparent shadow + cool halo layer outside the glass shape
  vec3 shColor = mix(vec3(0.07, 0.36, 0.62), vec3(0.0, 0.03, 0.08), u_dark);
  float shAlpha = (softShadow * mix(0.15, 0.42, u_dark) + contactShadow * mix(0.09, 0.26, u_dark));
  vec3 haloColor = vec3(0.220, 0.741, 0.973);
  float haloAlpha = haloField * mix(0.13, 0.16, u_dark);

  float outExtA = clamp(shAlpha + haloAlpha, 0.0, 0.65);
  vec3 outExtRgb = outExtA > 1e-4 ? (shColor * shAlpha + haloColor * haloAlpha) / (shAlpha + haloAlpha) : vec3(0.0);

  if (inside <= 0.001) {
    outColor = vec4(outExtRgb, outExtA * u_opacity);
    return;
  }

  vec2 grad = gradCapsule(p, u_halfSize, r);
  // Keep optical refraction concentrated on the crisp outer rim so icons/text in the crystal core never double-image
  float bezelW = clamp(r * 0.54, 4.5, 11.5);
  float edgeT = clamp(1.0 + d / bezelW, 0.0, 1.0);

  // Exact Dinggao convex optical rim refraction + interior magnification
  float rimProfile = pow(edgeT, 2.05);
  vec2 rimRefract = -grad * rimProfile * vec2(u_refractX, u_refractY) / u_res;
  vec2 coreMag = -p * u_coreMag / u_res;
  vec2 baseDisp = rimRefract + coreMag;

  // Exact RGB chromatic dispersion: 1.12 / 1.00 / 0.88
  vec2 uvR = clamp(v_uv + baseDisp * 1.12, 0.002, 0.998);
  vec2 uvG = clamp(v_uv + baseDisp * 1.00, 0.002, 0.998);
  vec2 uvB = clamp(v_uv + baseDisp * 0.88, 0.002, 0.998);

  vec3 refracted;
  refracted.r = sampleWithAura(uvR).r;
  refracted.g = sampleWithAura(uvG).g;
  refracted.b = sampleWithAura(uvB).b;

  // Cool crystalline glass body tint & top-left crystal sheen
  vec3 glass;
  if (u_dark > 0.5) {
    glass = mix(refracted, refracted * vec3(0.96, 1.02, 1.08) + vec3(0.03, 0.07, 0.11), 0.30);
  } else {
    glass = mix(refracted, refracted * vec3(0.96, 0.995, 1.03) + vec3(0.02, 0.05, 0.08), 0.24);
  }

  vec2 normP = p / max(u_halfSize, vec2(1.0));
  float topSheen = smoothstep(0.85, -0.55, normP.x * 0.38 - normP.y * 0.95) * (1.0 - edgeT * 0.42);
  glass = mix(glass, vec3(1.0), topSheen * mix(0.20, 0.11, u_dark));

  // Internal lower cool-blue caustic bounce
  float lowerRim = pow(edgeT, 2.35) * max(0.0, -grad.y);
  glass += vec3(0.220, 0.741, 0.973) * lowerRim * mix(0.18, 0.22, u_dark);

  // Dual-direction Fresnel specular rim highlights (top-left pure white + bottom-right #38bdf8 cool-blue)
  float rimBand = pow(edgeT, 3.15);
  vec2 dirA = normalize(vec2(-0.60,  0.80));
  vec2 dirB = normalize(vec2( 0.60, -0.80));
  float fresnelA = pow(max(0.0, dot(grad, dirA)), 1.45) * rimBand;
  float fresnelB = pow(max(0.0, dot(grad, dirB)), 1.75) * rimBand;

  glass = mix(glass, vec3(0.99, 0.996, 1.0), clamp(fresnelA * mix(0.95, 0.72, u_dark), 0.0, 1.0));
  glass += vec3(0.220, 0.741, 0.973) * fresnelB * mix(0.56, 0.62, u_dark);

  // Crisp optical contour bevel
  float strokeBand = smoothstep(0.90, 0.992, edgeT);
  float lightBias = clamp(dot(grad, dirA) * 0.5 + 0.5, 0.0, 1.0);
  vec3 contourCol = mix(
    mix(vec3(0.56, 0.74, 0.92), vec3(0.32, 0.66, 0.92), u_dark),
    vec3(1.0),
    lightBias
  );
  glass = mix(glass, contourCol, strokeBand * mix(0.60, 0.52, u_dark));

  // Composite glass body seamlessly over outer shadow/halo
  float bodyA = inside * u_opacity;
  float extA = outExtA * (1.0 - inside) * u_opacity;
  float finalA = bodyA + extA * (1.0 - bodyA);
  vec3 finalRgb = finalA > 1e-4 ? (clamp(glass, 0.0, 1.0) * bodyA + outExtRgb * extA * (1.0 - bodyA)) / finalA : vec3(0.0);
  outColor = vec4(finalRgb, finalA);
}
`;

// ==================== Single Shared WebGL2 Renderer (Zero-Alloc Per-Control Texture Cache) ====================
class SharedDinggaoRenderer {
  constructor() {
    this.glCanvas = document.createElement('canvas');
    this.gl = null;
    this.prog = null;
    this.vao = null;
    this.texCache = new WeakMap();
    this.u = {};
    this.ready = false;
    this.init();
  }

  init() {
    try {
      const gl = this.glCanvas.getContext('webgl2', {
        alpha: true,
        premultipliedAlpha: false,
        antialias: true,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
      if (!gl) return;
      const vs = this.compile(gl, gl.VERTEX_SHADER, VERT_SRC);
      const fs = this.compile(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
      if (!vs || !fs) return;
      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;

      this.gl = gl;
      this.prog = prog;
      this.vao = gl.createVertexArray();
      const names = [
        'u_tex', 'u_res', 'u_center', 'u_halfSize', 'u_vel',
        'u_refractX', 'u_refractY', 'u_coreMag', 'u_dark', 'u_aura', 'u_opacity',
      ];
      for (const n of names) this.u[n] = gl.getUniformLocation(prog, n);
      this.ready = true;
    } catch {
      this.ready = false;
    }
  }

  compile(gl, type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.warn('[LiquidGlass] Shader compile error:', gl.getShaderInfoLog(s));
      gl.deleteShader(s);
      return null;
    }
    return s;
  }

  renderTo(targetCanvas, backCanvas, params) {
    if (!this.ready || !targetCanvas || !backCanvas) return false;
    const gl = this.gl;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pw = Math.max(2, Math.round(params.cw * dpr));
    const ph = Math.max(2, Math.round(params.ch * dpr));

    if (this.glCanvas.width !== pw || this.glCanvas.height !== ph) {
      this.glCanvas.width = pw;
      this.glCanvas.height = ph;
    }
    if (targetCanvas.width !== pw || targetCanvas.height !== ph) {
      targetCanvas.width = pw;
      targetCanvas.height = ph;
    }

    gl.viewport(0, 0, pw, ph);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.prog);
    gl.bindVertexArray(this.vao);

    // Cached per-control GPU texture: skip uploads completely when texDirty === false,
    // and use zero-alloc texSubImage2D when dimensions match!
    let entry = this.texCache.get(targetCanvas);
    if (!entry) {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      entry = { tex, w: 0, h: 0 };
      this.texCache.set(targetCanvas, entry);
    }

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, entry.tex);
    const bw = backCanvas.width;
    const bh = backCanvas.height;
    if (entry.w !== bw || entry.h !== bh) {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, backCanvas);
      entry.w = bw;
      entry.h = bh;
    } else if (params.texDirty !== false) {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, backCanvas);
    }

    gl.uniform1i(this.u.u_tex, 0);
    gl.uniform2f(this.u.u_res, params.cw, params.ch);
    gl.uniform2f(this.u.u_center, params.cx, params.ch - params.cy);
    gl.uniform2f(this.u.u_halfSize, params.hw, params.hh);
    gl.uniform1f(this.u.u_vel, params.vel || 0);
    gl.uniform1f(this.u.u_refractX, params.refractX);
    gl.uniform1f(this.u.u_refractY, params.refractY);
    gl.uniform1f(this.u.u_coreMag, params.coreMag);
    gl.uniform1f(this.u.u_dark, params.dark ? 1.0 : 0.0);
    gl.uniform1f(this.u.u_aura, params.aura ?? 1.0);
    gl.uniform1f(this.u.u_opacity, params.opacity ?? 1.0);

    gl.drawArrays(gl.TRIANGLES, 0, 3);

    const ctx = targetCanvas.getContext('2d');
    if (!ctx) return false;
    ctx.clearRect(0, 0, pw, ph);
    ctx.drawImage(this.glCanvas, 0, 0);
    return true;
  }
}

// ==================== Exact Dinggao Math & Damping Helpers ====================
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }
// C2 continuous quintic smootherstep & exact derivative (exact dinggao 01/03/09)
function smootherstep(t) {
  t = clamp(t, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}
function smootherstepDeriv(t) {
  t = clamp(t, 0, 1);
  return 30 * t * t * (t - 1) * (t - 1);
}
// Crisp Apple-keynote spring-quintic ease with subtle controlled overshoot (exact dinggao 01)
function springQuint(t, overshoot = 0.055) {
  t = clamp(t, 0, 1);
  const s = smootherstep(t);
  const bump = Math.sin(t * Math.PI) * Math.sin(t * Math.PI * 2.0) * overshoot * (1 - t);
  return s + bump;
}
// Frame-rate-independent exponential damping (exact dinggao 01/03/09)
function dampFactor(k, dt) {
  return 1 - Math.exp(-k * Math.min(dt, 0.05));
}

function stepSpring(state, target, omega, zeta, dt) {
  const f = (target - state.v) * (omega * omega) - 2 * zeta * omega * state.vel;
  state.vel += f * dt;
  state.v += state.vel * dt;
  return Math.abs(target - state.v) < 0.015 && Math.abs(state.vel) < 0.06;
}

function isDarkTheme() {
  return document.documentElement.getAttribute('data-theme') === 'dark';
}

function roundedRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

// Synchronous high-DPI inline SVG -> Canvas2D vector painter (0ms latency, zero async flicker)
function drawSvgElement(ctx, svgEl, dx, dy, dw, dh, strokeColor, strokeWidthOverride) {
  const vb = (svgEl.getAttribute('viewBox') || '0 0 24 24').trim().split(/[\s,]+/).map(Number);
  const vx = vb[0] || 0;
  const vy = vb[1] || 0;
  const vw = vb[2] || 24;
  const vh = vb[3] || 24;
  const sx = dw / vw;
  const sy = dh / vh;

  ctx.save();
  ctx.translate(dx - vx * sx, dy - vy * sy);
  ctx.scale(sx, sy);
  ctx.strokeStyle = strokeColor;
  ctx.fillStyle = strokeColor;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = strokeWidthOverride || Number(svgEl.getAttribute('stroke-width')) || 1.85;

  const nodes = svgEl.querySelectorAll('path, circle, rect, line, polyline, polygon');
  for (const el of nodes) {
    const tag = el.tagName.toLowerCase();
    const fillAttr = el.getAttribute('fill');
    const strokeAttr = el.getAttribute('stroke');
    const doFill = fillAttr && fillAttr !== 'none';
    const doStroke = strokeAttr !== 'none';

    if (tag === 'path') {
      const d = el.getAttribute('d');
      if (!d) continue;
      const p = new Path2D(d);
      if (doFill) ctx.fill(p);
      if (doStroke) ctx.stroke(p);
    } else if (tag === 'circle') {
      ctx.beginPath();
      ctx.arc(+el.getAttribute('cx') || 0, +el.getAttribute('cy') || 0, +el.getAttribute('r') || 0, 0, Math.PI * 2);
      if (doFill) ctx.fill();
      if (doStroke) ctx.stroke();
    } else if (tag === 'rect') {
      const rx = +el.getAttribute('x') || 0;
      const ry = +el.getAttribute('y') || 0;
      const rw = +el.getAttribute('width') || 0;
      const rh = +el.getAttribute('height') || 0;
      const rad = +el.getAttribute('rx') || +el.getAttribute('ry') || 0;
      roundedRectPath(ctx, rx, ry, rw, rh, rad);
      if (doFill) ctx.fill();
      if (doStroke) ctx.stroke();
    } else if (tag === 'line') {
      ctx.beginPath();
      ctx.moveTo(+el.getAttribute('x1') || 0, +el.getAttribute('y1') || 0);
      ctx.lineTo(+el.getAttribute('x2') || 0, +el.getAttribute('y2') || 0);
      ctx.stroke();
    } else if (tag === 'polyline' || tag === 'polygon') {
      const pts = (el.getAttribute('points') || '').trim().split(/[\s,]+/).map(Number);
      if (pts.length >= 4) {
        ctx.beginPath();
        ctx.moveTo(pts[0], pts[1]);
        for (let i = 2; i + 1 < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
        if (tag === 'polygon') ctx.closePath();
        if (doFill) ctx.fill();
        if (doStroke) ctx.stroke();
      }
    }
  }
  ctx.restore();
}

// ==================== Main Initializer ====================
export function initLiquidGlass() {
  if (typeof window === 'undefined' || window.__traceLiquidGlassReady) return;
  window.__traceLiquidGlassReady = true;

  const renderer = new SharedDinggaoRenderer();
  if (renderer.ready) document.documentElement.classList.add('lg-webgl-ready');

  const activeUpdaters = new Set();
  let rafId = 0;
  let lastTs = 0;

  const wake = (updater) => {
    activeUpdaters.add(updater);
    if (!rafId) {
      lastTs = performance.now();
      rafId = requestAnimationFrame(loop);
    }
  };

  function loop(ts) {
    const dt = Math.min(0.05, Math.max(0.002, (ts - lastTs) / 1000));
    lastTs = ts;
    for (const fn of Array.from(activeUpdaters)) {
      const keepGoing = fn(dt, ts);
      if (!keepGoing) activeUpdaters.delete(fn);
    }
    if (activeUpdaters.size > 0) {
      rafId = requestAnimationFrame(loop);
    } else {
      rafId = 0;
    }
  }

  // ==================== 1. Segmented Capsules (Dinggao 03: persistent WebGL2 lens + silky dampFactor(13.5) glide + left/right drag!) ====================
  const segSpecs = [
    { sel: '.ws-switcher', itemSel: '.ws-tab', activeSel: '.ws-tab.pressed' },
    { sel: '#viewModes', itemSel: '.vkey', activeSel: '.vkey.pressed' },
    { sel: '.col-mode-switch', itemSel: '.vkey', activeSel: '.vkey.pressed' },
    { sel: '#secModes', itemSel: '.vkey', activeSel: '.vkey.pressed' },
    { sel: '.seg:not(.seg-2)', itemSel: '.seg-tab', activeSel: '.seg-tab.on' },
    { sel: '.seg.seg-2', itemSel: '.seg-tab', activeSel: '.seg-tab.on' },
  ];
  const segControllers = [];

  for (const spec of segSpecs) {
    for (const host of document.querySelectorAll(spec.sel)) {
      host.classList.add('lg-seg-host');

      // Fallback CSS pill ONLY shown if WebGL2 is unavailable
      let fallbackPill = host.querySelector(':scope > .pill');
      if (!fallbackPill) {
        fallbackPill = document.createElement('span');
        fallbackPill.className = 'lg-fallback-pill';
        fallbackPill.setAttribute('aria-hidden', 'true');
        host.insertBefore(fallbackPill, host.firstChild);
      }

      // Persistent WebGL2 optical glass lens canvas (ALWAYS visible at z-index:20, stops RAF when settled!)
      const PAD_X = 20;
      const PAD_Y = 18;
      const lensCanvas = document.createElement('canvas');
      lensCanvas.className = 'lg-glass-canvas lg-seg-canvas';
      lensCanvas.setAttribute('aria-hidden', 'true');
      host.appendChild(lensCanvas);

      const backCanvas = document.createElement('canvas');

      const ctrl = {
        host,
        spec,
        fallbackPill,
        lensCanvas,
        backCanvas,
        cw: 0,
        ch: 0,
        curX: 0,   // Lens center X relative to host left border-box
        curW: 48,
        curY: 16,
        curH: 26,
        curVel: 0,
        tx: 0,     // Target center X
        tw: 48,
        // C2 quintic keynote glide state (zero snap, soft acceleration, peak stretch mid-flight, subtle overshoot!)
        animActive: false,
        animStartTs: 0,
        animDur: 340,
        fromX: 0,
        fromW: 48,
        dragging: false,
        backReady: false,
        texDirty: true,
        initialized: false,
        lastHostW: 0,

        getItems() {
          return Array.from(host.querySelectorAll(spec.itemSel)).filter((el) => el.offsetParent !== null);
        },
        getActive() {
          return host.querySelector(spec.activeSel) || this.getItems()[0] || null;
        },
        measureItem(el) {
          if (!el || host.offsetParent === null) return null;
          const hr = host.getBoundingClientRect();
          const er = el.getBoundingClientRect();
          if (hr.width < 2 || er.width < 2) return null;
          return {
            cx: (er.left - hr.left) + er.width * 0.5,
            cy: (er.top - hr.top) + er.height * 0.5,
            w: er.width,
            h: er.height,
            left: er.left - hr.left - host.clientLeft,
            top: er.top - hr.top - host.clientTop,
            hw: hr.width,
            hh: hr.height,
          };
        },
        updateFallback(m) {
          if (renderer.ready || !m || !fallbackPill.classList.contains('lg-fallback-pill')) return;
          fallbackPill.style.top = `${m.top.toFixed(2)}px`;
          fallbackPill.style.width = `${m.w.toFixed(2)}px`;
          fallbackPill.style.height = `${m.h.toFixed(2)}px`;
          fallbackPill.style.transform = `translate3d(${m.left.toFixed(2)}px, 0, 0)`;
          fallbackPill.style.opacity = '1';
        },
        snapshotBack() {
          const hr = host.getBoundingClientRect();
          if (hr.width < 4 || hr.height < 4) return false;
          const dark = isDarkTheme();
          const cw = hr.width + PAD_X * 2;
          const ch = hr.height + PAD_Y * 2;
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          this.cw = cw;
          this.ch = ch;
          this.lensCanvas.style.left = `${-PAD_X - host.clientLeft}px`;
          this.lensCanvas.style.top = `${-PAD_Y - host.clientTop}px`;
          this.lensCanvas.style.width = `${cw}px`;
          this.lensCanvas.style.height = `${ch}px`;

          this.backCanvas.width = Math.max(2, Math.round(cw * dpr));
          this.backCanvas.height = Math.max(2, Math.round(ch * dpr));
          const ctx = this.backCanvas.getContext('2d');
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

          // 1. Clean surrounding stage background
          ctx.fillStyle = dark ? '#18181b' : '#ffffff';
          ctx.fillRect(0, 0, cw, ch);

          // 2. Minimalist soft pill track (matching dinggao 03 rgba(15,23,42,0.035))
          roundedRectPath(ctx, PAD_X, PAD_Y, hr.width, hr.height, hr.height * 0.5);
          ctx.fillStyle = dark ? 'rgba(255, 255, 255, 0.065)' : 'rgba(15, 23, 42, 0.038)';
          ctx.fill();
          ctx.strokeStyle = dark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(15, 23, 42, 0.06)';
          ctx.lineWidth = 1;
          ctx.stroke();

          // 3. Paint EVERY tab label cleanly in #0b0c10 (light) / #f4f4f5 (dark)
          //    so the sliding WebGL2 lens refracts all labels smoothly as it glides over them!
          const items = this.getItems();
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          for (const item of items) {
            const ir = item.getBoundingClientRect();
            const cs = getComputedStyle(item);
            const lx = PAD_X + (ir.left - hr.left) + ir.width * 0.5;
            const ly = PAD_Y + (ir.top - hr.top) + ir.height * 0.5 + 0.5;
            ctx.font = `600 ${cs.fontSize || '12px'} ${cs.fontFamily}`;
            ctx.fillStyle = dark ? '#f4f4f5' : '#0b0c10';
            const label = item.textContent.replace(/\s+/g, ' ').trim();
            if (label) ctx.fillText(label, lx, ly);
          }

          this.backReady = true;
          this.texDirty = true;
          return true;
        },
        drawFrame() {
          if (!renderer.ready || !this.backReady || this.cw < 4) return;
          const absV = clamp(Math.abs(this.curVel), 0, 1.0);
          // Exact Dinggao 03 velocity-coupled elastic deformation: +20% horizontal stretch, -5% vertical compression!
          const halfW = (this.curW * 0.5 + 1.5) * (1.0 + 0.20 * absV);
          const halfH = (this.curH * 0.5 + 1.5) * (1.0 - 0.05 * absV);
          const r = Math.min(halfW, halfH);

          renderer.renderTo(this.lensCanvas, this.backCanvas, {
            cw: this.cw,
            ch: this.ch,
            cx: PAD_X + this.curX,
            cy: PAD_Y + this.curY,
            hw: halfW,
            hh: halfH,
            vel: this.curVel,
            // Anisotropic refraction: rich optical bend along rounded left/right caps, clamped vertically to avoid thin-pill text echo!
            refractX: r * 0.62,
            refractY: r * 0.30,
            coreMag: 0.075,
            dark: isDarkTheme(),
            aura: 0.95,
            opacity: 1.0,
            texDirty: this.texDirty,
          });
          this.texDirty = false;
          this.lensCanvas.style.opacity = '1';
        },
        snapNow() {
          const m = this.measureItem(this.getActive());
          if (!m) return;
          this.curX = m.cx;
          this.curY = m.cy;
          this.curW = m.w;
          this.curH = m.h;
          this.tx = m.cx;
          this.tw = m.w;
          this.curVel = 0;
          this.animActive = false;
          this.initialized = true;
          this.lastHostW = m.hw;
          this.updateFallback(m);
          if (renderer.ready && this.snapshotBack()) {
            this.drawFrame();
          }
        },
        glideTo(el) {
          const m = this.measureItem(el || this.getActive());
          if (!m) return;
          if (!this.initialized) {
            this.snapNow();
            return;
          }
          const dist = Math.abs(m.cx - this.curX);
          this.fromX = this.curX;
          this.fromW = this.curW;
          this.tx = m.cx;
          this.tw = m.w;
          this.curY = m.cy;
          this.curH = m.h;
          this.animStartTs = performance.now();
          // Distance-aware Dinggao keynote pacing: short adjacent tab ~280ms, full bar sweep (对比->节点) ~410ms!
          this.animDur = clamp(255 + dist * 0.72, 270, 420);
          this.animActive = true;
          this.updateFallback(m);
          if (!renderer.ready) return;
          if (!this.backReady) this.snapshotBack();
          wake(this.tick);
        },
        tick: null,
      };

      ctrl.tick = (dt, ts) => {
        if (ctrl.dragging) {
          ctrl.animActive = false;
          const prevX = ctrl.curX;
          ctrl.curX = lerp(ctrl.curX, ctrl.tx, dampFactor(16.0, dt));
          ctrl.curW = lerp(ctrl.curW, ctrl.tw, dampFactor(15.0, dt));
          const instVel = clamp(((ctrl.curX - prevX) / Math.max(dt, 0.004)) / 380, -1.0, 1.0);
          ctrl.curVel = lerp(ctrl.curVel, instVel, dampFactor(14.0, dt));
          ctrl.drawFrame();
          return true;
        }

        if (ctrl.animActive) {
          const u = clamp((ts - ctrl.animStartTs) / Math.max(1, ctrl.animDur), 0, 1);
          const eased = springQuint(u, 0.055);
          ctrl.curX = lerp(ctrl.fromX, ctrl.tx, eased);
          ctrl.curW = lerp(ctrl.fromW, ctrl.tw, smootherstep(u));
          const dir = ctrl.tx >= ctrl.fromX ? 1 : -1;
          const distScale = clamp(Math.abs(ctrl.tx - ctrl.fromX) / 95, 0.45, 1.0);
          // Exact Dinggao 03 bell-shaped velocity curve driving +20% W / -5% H stretch mid-flight!
          ctrl.curVel = dir * (smootherstepDeriv(u) / 1.875) * distScale;
          ctrl.drawFrame();
          if (u >= 1) {
            ctrl.animActive = false;
            ctrl.curX = ctrl.tx;
            ctrl.curW = ctrl.tw;
            ctrl.curVel = 0;
            ctrl.drawFrame();
            return false; // Zero idle CPU!
          }
          return true;
        }

        // Smooth settle fallback after drag release
        const prevX = ctrl.curX;
        ctrl.curX = lerp(ctrl.curX, ctrl.tx, dampFactor(13.5, dt));
        ctrl.curW = lerp(ctrl.curW, ctrl.tw, dampFactor(14.0, dt));
        const instVel = clamp(((ctrl.curX - prevX) / Math.max(dt, 0.004)) / 380, -1.0, 1.0);
        ctrl.curVel = lerp(ctrl.curVel, instVel, dampFactor(14.0, dt));
        ctrl.drawFrame();

        const settled = Math.abs(ctrl.tx - ctrl.curX) < 0.08
          && Math.abs(ctrl.tw - ctrl.curW) < 0.08
          && Math.abs(ctrl.curVel) < 0.005;
        if (settled) {
          ctrl.curX = ctrl.tx;
          ctrl.curW = ctrl.tw;
          ctrl.curVel = 0;
          ctrl.drawFrame();
          return false;
        }
        return true;
      };

      // Left/right drag takeover + clean non-jumping click!
      host.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || !renderer.ready) return;
        const btn = e.target instanceof Element ? e.target.closest(spec.itemSel) : null;
        if (!btn) return;
        if (!ctrl.initialized) ctrl.snapNow();

        const downX = e.clientX;
        let didDrag = false;
        const items = ctrl.getItems();
        if (!items.length) return;
        const hr = host.getBoundingClientRect();
        const firstM = ctrl.measureItem(items[0]);
        const lastM = ctrl.measureItem(items[items.length - 1]);
        if (!firstM || !lastM) return;

        const onMove = (me) => {
          if (!didDrag && Math.abs(me.clientX - downX) > 4) {
            didDrag = true;
            ctrl.dragging = true;
            if (!ctrl.backReady) ctrl.snapshotBack();
          }
          if (!didDrag) return;
          const curHr = host.getBoundingClientRect();
          const px = clamp(me.clientX - curHr.left, firstM.cx, lastM.cx);
          ctrl.tx = px;
          // Morph width smoothly toward whichever tab the pointer is passing over
          let nearest = items[0];
          let bestD = Infinity;
          for (const it of items) {
            const ir = it.getBoundingClientRect();
            const d = Math.abs(me.clientX - (ir.left + ir.width * 0.5));
            if (d < bestD) { bestD = d; nearest = it; }
          }
          ctrl.tw = nearest.getBoundingClientRect().width;
          wake(ctrl.tick);
        };

        const onUp = (ue) => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          if (didDrag) {
            ctrl.dragging = false;
            let nearest = items[0];
            let bestD = Infinity;
            for (const it of items) {
              const ir = it.getBoundingClientRect();
              const d = Math.abs(ue.clientX - (ir.left + ir.width * 0.5));
              if (d < bestD) { bestD = d; nearest = it; }
            }
            const nm = ctrl.measureItem(nearest);
            if (nm) { ctrl.tx = nm.cx; ctrl.tw = nm.w; }
            if (nearest && nearest !== ctrl.getActive()) {
              nearest.click();
            }
            wake(ctrl.tick);
          }
          // If !didDrag (plain click): do NOT touch tx here! Let native click toggle .pressed,
          // and MutationObserver below will smoothly glide curX from old tab -> new tab!
        };

        window.addEventListener('pointermove', onMove, { passive: true });
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      });

      // Observe active class changes AND dynamic badge text changes (e.g. 色板 0 -> 色板 1)
      const obs = new MutationObserver((records) => {
        const textChanged = records.some((r) => r.type === 'characterData' || r.type === 'childList');
        if (textChanged && host.offsetParent !== null) {
          ctrl.backReady = false;
          if (ctrl.initialized && ctrl.snapshotBack()) ctrl.drawFrame();
        }
        if (ctrl.dragging) return;
        const active = ctrl.getActive();
        const m = ctrl.measureItem(active);
        if (!m) return;
        if (!ctrl.initialized) {
          ctrl.snapNow();
          return;
        }
        if (Math.abs(m.cx - ctrl.tx) > 0.5 || Math.abs(m.w - ctrl.tw) > 0.5) {
          ctrl.glideTo(active);
        }
      });
      obs.observe(host, {
        attributes: true,
        subtree: true,
        attributeFilter: ['class'],
        childList: true,
        characterData: true,
      });

      new ResizeObserver(() => {
        if (host.offsetParent === null) return;
        const hw = host.getBoundingClientRect().width;
        if (hw < 4) return;
        if (!ctrl.initialized || Math.abs(hw - ctrl.lastHostW) > 1.5) {
          ctrl.backReady = false;
          if (!ctrl.dragging) ctrl.snapNow();
        }
      }).observe(host);

      segControllers.push(ctrl);
    }
  }

  // ==================== 2. Floating Dock (Dinggao 01: persistent WebGL2 convex droplet + magnetic glide + vertical drag!) ====================
  const dockControllers = [];
  for (const dock of document.querySelectorAll('.tools.floating-dock')) {
    dock.classList.add('lg-dock-host');
    const PAD = 20;
    const lensCanvas = document.createElement('canvas');
    lensCanvas.className = 'lg-glass-canvas lg-dock-canvas';
    lensCanvas.setAttribute('aria-hidden', 'true');
    dock.appendChild(lensCanvas);

    const backCanvas = document.createElement('canvas');
    const ctrl = {
      dock,
      lensCanvas,
      backCanvas,
      cw: 0,
      ch: 0,
      curX: 25,
      curY: 25,
      ty: 25,
      curVel: 0,
      btnSize: 36,
      hovering: false,
      backReady: false,
      texDirty: true,
      initialized: false,

      getActiveBtn() {
        return (
          dock.querySelector('.tool[aria-expanded="true"]') ||
          dock.querySelector('.tool.active-green') ||
          dock.querySelector('.tool:not(:disabled)')
        );
      },
      measureBtn(btn) {
        if (!btn || dock.offsetParent === null) return null;
        const dr = dock.getBoundingClientRect();
        const br = btn.getBoundingClientRect();
        if (dr.height < 4 || br.height < 4) return null;
        return {
          cx: (br.left - dr.left) + br.width * 0.5,
          cy: (br.top - dr.top) + br.height * 0.5,
          size: Math.max(br.width, br.height),
        };
      },
      snapshotBack() {
        const dr = dock.getBoundingClientRect();
        if (dr.width < 4 || dr.height < 4) return false;
        const dark = isDarkTheme();
        const cw = dr.width + PAD * 2;
        const ch = dr.height + PAD * 2;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        this.cw = cw;
        this.ch = ch;
        this.lensCanvas.style.left = `${-PAD - dock.clientLeft}px`;
        this.lensCanvas.style.top = `${-PAD - dock.clientTop}px`;
        this.lensCanvas.style.width = `${cw}px`;
        this.lensCanvas.style.height = `${ch}px`;

        this.backCanvas.width = Math.max(2, Math.round(cw * dpr));
        this.backCanvas.height = Math.max(2, Math.round(ch * dpr));
        const ctx = this.backCanvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        // 1. Canvas dot-grid background
        ctx.fillStyle = dark ? '#141416' : '#f7f8fa';
        ctx.fillRect(0, 0, cw, ch);
        ctx.fillStyle = dark ? 'rgba(255, 255, 255, 0.085)' : 'rgba(15, 23, 42, 0.11)';
        for (let gx = 8; gx < cw; gx += 18) {
          for (let gy = 8; gy < ch; gy += 18) {
            ctx.beginPath();
            ctx.arc(gx, gy, 1.0, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // 2. Minimalist frosted dock pill tray (matching dinggao 01)
        roundedRectPath(ctx, PAD, PAD, dr.width, dr.height, dr.width * 0.5);
        ctx.fillStyle = dark ? 'rgba(30, 32, 38, 0.90)' : 'rgba(255, 255, 255, 0.92)';
        ctx.fill();
        ctx.strokeStyle = dark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(11, 12, 16, 0.07)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // 3. Dividers
        for (const div of dock.querySelectorAll('.tool-div')) {
          if (div.offsetParent === null) continue;
          const r = div.getBoundingClientRect();
          ctx.fillStyle = dark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(15, 23, 42, 0.08)';
          ctx.fillRect(PAD + (r.left - dr.left), PAD + (r.top - dr.top), r.width, Math.max(1, r.height));
        }

        // 4. Ultra-crisp monochrome vector icons (matching dinggao 01 #0b0c10)
        for (const btn of dock.querySelectorAll('.tool')) {
          if (btn.offsetParent === null) continue;
          const svg = btn.querySelector('svg');
          if (!svg) continue;
          const sr = svg.getBoundingClientRect();
          const isAct = btn.classList.contains('active-green') || btn.getAttribute('aria-expanded') === 'true';
          const isDanger = btn.classList.contains('danger-tool');
          const stroke = btn.disabled
            ? (dark ? 'rgba(255,255,255,0.28)' : 'rgba(11,12,16,0.24)')
            : isDanger
              ? (dark ? '#f87171' : '#dc2626')
              : isAct
                ? (dark ? '#7dd3fc' : '#0b0c10')
                : (dark ? '#e4e4e7' : '#0b0c10');
          drawSvgElement(ctx, svg, PAD + (sr.left - dr.left), PAD + (sr.top - dr.top), sr.width, sr.height, stroke, isAct ? 2.0 : 1.8);
        }

        this.backReady = true;
        this.texDirty = true;
        return true;
      },
      drawFrame() {
        if (!renderer.ready || !this.backReady || this.cw < 4) return;
        const absV = clamp(Math.abs(this.curVel), 0, 1.0);
        // Exact Dinggao 01 velocity-coupled deformation: +22% stretch along motion axis, -7% perpendicular compression!
        const baseR = (this.btnSize + 8) * 0.5;
        const halfW = baseR * (1.0 - 0.07 * absV);
        const halfH = baseR * (1.0 + 0.22 * absV);

        renderer.renderTo(this.lensCanvas, this.backCanvas, {
          cw: this.cw,
          ch: this.ch,
          cx: PAD + this.curX,
          cy: PAD + this.curY,
          hw: halfW,
          hh: halfH,
          vel: this.curVel,
          refractX: baseR * 0.30,
          refractY: baseR * 0.30,
          coreMag: 0.085,
          dark: isDarkTheme(),
          aura: 0.95,
          opacity: 1.0,
          texDirty: this.texDirty,
        });
        this.texDirty = false;
        this.lensCanvas.style.opacity = '1';
      },
      snapToActive() {
        const m = this.measureBtn(this.getActiveBtn());
        if (!m) return;
        this.curX = m.cx;
        this.curY = m.cy;
        this.ty = m.cy;
        this.btnSize = m.size;
        this.curVel = 0;
        this.initialized = true;
        if (renderer.ready && this.snapshotBack()) {
          this.drawFrame();
        }
      },
      tick: null,
    };

    ctrl.tick = (dt) => {
      const prevY = ctrl.curY;
      // Exact Dinggao 01 exponential damping curve: k = 16.0!
      ctrl.curY = lerp(ctrl.curY, ctrl.ty, dampFactor(ctrl.hovering ? 16.0 : 13.5, dt));
      const instVel = clamp(((ctrl.curY - prevY) / Math.max(dt, 0.004)) / 360, -1.0, 1.0);
      ctrl.curVel = lerp(ctrl.curVel, instVel, dampFactor(16.0, dt));

      ctrl.drawFrame();

      const settled = !ctrl.hovering
        && Math.abs(ctrl.ty - ctrl.curY) < 0.08
        && Math.abs(ctrl.curVel) < 0.005;
      if (settled) {
        ctrl.curY = ctrl.ty;
        ctrl.curVel = 0;
        ctrl.drawFrame();
        return false; // Zero idle CPU!
      }
      return true;
    };

    dock.addEventListener('pointermove', (e) => {
      if (!(e.target instanceof Element) || !renderer.ready) return;
      if (e.target.closest('.align-popover')) {
        if (ctrl.hovering) {
          ctrl.hovering = false;
          const am = ctrl.measureBtn(ctrl.getActiveBtn());
          if (am) ctrl.ty = am.cy;
          wake(ctrl.tick);
        }
        return;
      }
      const btn = e.target.closest('.tool');
      if (!btn || btn.disabled) return;
      const m = ctrl.measureBtn(btn);
      if (!m) return;
      if (!ctrl.initialized) {
        ctrl.curX = m.cx;
        ctrl.curY = m.cy;
        ctrl.initialized = true;
      }
      if (!ctrl.backReady) ctrl.snapshotBack();
      ctrl.hovering = true;
      ctrl.curX = m.cx;
      ctrl.ty = m.cy;
      ctrl.btnSize = m.size;
      wake(ctrl.tick);
    });

    dock.addEventListener('pointerleave', () => {
      ctrl.hovering = false;
      const am = ctrl.measureBtn(ctrl.getActiveBtn());
      if (am) ctrl.ty = am.cy;
      wake(ctrl.tick);
    });

    const obs = new MutationObserver(() => {
      if (dock.offsetParent === null) return;
      ctrl.backReady = false;
      const am = ctrl.measureBtn(ctrl.getActiveBtn());
      if (!am) return;
      if (!ctrl.hovering) ctrl.ty = am.cy;
      ctrl.snapshotBack();
      wake(ctrl.tick);
    });
    obs.observe(dock, { attributes: true, subtree: true, attributeFilter: ['class', 'aria-expanded', 'disabled'] });

    new ResizeObserver(() => {
      if (dock.offsetParent === null) return;
      ctrl.backReady = false;
      if (!ctrl.hovering) ctrl.snapToActive();
    }).observe(dock);

    dockControllers.push(ctrl);
  }

  // ==================== 3. Fluid Switches (120fps cached rect, zero ticks, zero per-frame realloc!) ====================
  const switchOverlay = document.createElement('canvas');
  switchOverlay.className = 'lg-glass-canvas lg-switch-overlay';
  switchOverlay.setAttribute('aria-hidden', 'true');
  document.body.appendChild(switchOverlay);
  const switchBack = document.createElement('canvas');

  const switchControllers = [];
  for (const tog of document.querySelectorAll('.toggle')) {
    tog.classList.add('lg-switch-host');
    const PAD_X = 22;
    const PAD_Y = 18;

    const ctrl = {
      tog,
      rect: null,
      cw: 0,
      ch: 0,
      tw: 44,
      th: 24,
      curVal: tog.classList.contains('off') ? 0 : 1,
      targetVal: tog.classList.contains('off') ? 0 : 1,
      fromVal: tog.classList.contains('off') ? 0 : 1,
      animActive: false,
      animStartTs: 0,
      curVel: 0,
      morph: 0,
      targetMorph: 0,
      lastPaintedVal: -9,
      lastPaintedDark: null,
      dragging: false,
      suppressNextClick: false,
      holdUntil: 0,

      isOn() {
        return !tog.classList.contains('off');
      },
      captureRect() {
        const r = tog.getBoundingClientRect();
        if (r.width < 8 || r.height < 8) return false;
        this.rect = r;
        this.tw = r.width;
        this.th = r.height;
        this.cw = r.width + PAD_X * 2;
        this.ch = r.height + PAD_Y * 2;
        switchOverlay.style.left = `${r.left - PAD_X}px`;
        switchOverlay.style.top = `${r.top - PAD_Y}px`;
        switchOverlay.style.width = `${this.cw}px`;
        switchOverlay.style.height = `${this.ch}px`;
        this.lastPaintedVal = -9;
        return true;
      },
      snapshotBack(val) {
        if (!this.rect && !this.captureRect()) return false;
        const r = this.rect;
        const dark = isDarkTheme();
        const v = clamp(val, 0, 1);
        if (Math.abs(v - this.lastPaintedVal) < 0.002 && this.lastPaintedDark === dark) {
          return false; // Nothing changed — skip Canvas2D draw & GPU texture upload!
        }
        this.lastPaintedVal = v;
        this.lastPaintedDark = dark;

        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const bw = Math.max(2, Math.round(this.cw * dpr));
        const bh = Math.max(2, Math.round(this.ch * dpr));
        if (switchBack.width !== bw || switchBack.height !== bh) {
          switchBack.width = bw;
          switchBack.height = bh;
        }
        const ctx = switchBack.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        ctx.fillStyle = dark ? '#18181b' : '#ffffff';
        ctx.fillRect(0, 0, this.cw, this.ch);

        // Clean pure glass pill track (zero ruler ticks inside!)
        const trackR = r.height * 0.5;
        ctx.save();
        roundedRectPath(ctx, PAD_X, PAD_Y, r.width, r.height, trackR);
        const bgGrad = ctx.createLinearGradient(PAD_X, PAD_Y, PAD_X, PAD_Y + r.height);
        if (dark) {
          bgGrad.addColorStop(0, '#27272d');
          bgGrad.addColorStop(1, '#34343c');
        } else {
          bgGrad.addColorStop(0, '#e3e8f0');
          bgGrad.addColorStop(1, '#eef2f8');
        }
        ctx.fillStyle = bgGrad;
        ctx.fill();
        ctx.clip();

        if (v > 0.005) {
          const fillW = lerp(r.height, r.width, v);
          roundedRectPath(ctx, PAD_X, PAD_Y, fillW, r.height, trackR);
          const ag = ctx.createLinearGradient(PAD_X, PAD_Y, PAD_X + r.width, PAD_Y);
          ag.addColorStop(0, '#2563eb');
          ag.addColorStop(0.58, '#3b82f6');
          ag.addColorStop(1, '#38bdf8');
          ctx.globalAlpha = clamp(v * 1.4, 0, 1);
          ctx.fillStyle = ag;
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        ctx.restore();
        return true;
      },
      tick: null,
    };

    ctrl.tick = (dt, ts) => {
      if (ctrl.dragging) {
        ctrl.animActive = false;
        const prevV = ctrl.curVal;
        ctrl.curVal = lerp(ctrl.curVal, ctrl.targetVal, dampFactor(20.0, dt));
        const instVel = clamp(((ctrl.curVal - prevV) / Math.max(dt, 0.004)) * 0.42, -1.0, 1.0);
        ctrl.curVel = lerp(ctrl.curVel, instVel, dampFactor(14.0, dt));
      } else if (ctrl.animActive) {
        const u = clamp((ts - ctrl.animStartTs) / 230, 0, 1);
        ctrl.curVal = lerp(ctrl.fromVal, ctrl.targetVal, smootherstep(u));
        const dir = ctrl.targetVal >= ctrl.fromVal ? 1 : -1;
        ctrl.curVel = dir * (smootherstepDeriv(u) / 1.875);
        if (u >= 1) {
          ctrl.animActive = false;
          ctrl.curVal = ctrl.targetVal;
          ctrl.curVel = 0;
          ctrl.targetMorph = 0;
        }
      } else {
        ctrl.curVal = lerp(ctrl.curVal, ctrl.targetVal, dampFactor(15.0, dt));
        ctrl.curVel = lerp(ctrl.curVel, 0, dampFactor(16.0, dt));
        if (ts >= ctrl.holdUntil && Math.abs(ctrl.targetVal - ctrl.curVal) < 0.03) {
          ctrl.targetMorph = 0;
        }
      }

      ctrl.morph = lerp(ctrl.morph, ctrl.targetMorph, dampFactor(18.0, dt));

      if (renderer.ready && ctrl.rect) {
        const texDirty = ctrl.snapshotBack(ctrl.curVal);
        const isSm = tog.classList.contains('sm');
        const restKw = isSm ? 20 : 24;
        const restKh = isSm ? 15 : 18;
        const travel = ctrl.tw - restKw - 6;
        const cx = PAD_X + 3 + restKw * 0.5 + clamp(ctrl.curVal, -0.05, 1.05) * travel;
        const cy = PAD_Y + ctrl.th * 0.5;
        const absV = clamp(Math.abs(ctrl.curVel), 0, 1.0);
        const halfW = restKw * 0.5 * (1.0 + ctrl.morph * 0.28 + absV * 0.22);
        const halfH = restKh * 0.5 * (1.0 + ctrl.morph * 0.24 - absV * 0.05);

        renderer.renderTo(switchOverlay, switchBack, {
          cw: ctrl.cw,
          ch: ctrl.ch,
          cx,
          cy,
          hw: halfW,
          hh: halfH,
          vel: ctrl.curVel,
          refractX: halfH * 0.58,
          refractY: halfH * 0.52,
          coreMag: 0.12,
          dark: isDarkTheme(),
          aura: 0.85,
          opacity: clamp(ctrl.morph * 1.7, 0, 1),
          texDirty,
        });
      }

      const settled = !ctrl.dragging && !ctrl.animActive && ctrl.targetMorph === 0 && ctrl.morph < 0.03 && Math.abs(ctrl.targetVal - ctrl.curVal) < 0.02;
      if (settled) {
        ctrl.curVal = ctrl.targetVal;
        ctrl.curVel = 0;
        ctrl.morph = 0;
        ctrl.rect = null;
        delete tog.dataset.lgMorphing;
        switchOverlay.style.opacity = '0';
        return false;
      }
      return true;
    };

    tog.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !renderer.ready) return;
      if (!ctrl.captureRect()) return;
      const startOn = ctrl.isOn();
      const startVal = startOn ? 1 : 0;
      const startX = e.clientX;
      const travelPx = Math.max(12, ctrl.tw - 26);
      const samples = [{ x: e.clientX, t: performance.now() }];
      let moved = false;

      ctrl.dragging = true;
      ctrl.animActive = false;
      ctrl.curVal = startVal;
      ctrl.targetVal = startVal;
      ctrl.targetMorph = 1;
      ctrl.holdUntil = performance.now() + 99999;
      tog.dataset.lgMorphing = 'true';
      switchOverlay.style.opacity = '1';
      wake(ctrl.tick);

      const onMove = (me) => {
        const dx = me.clientX - startX;
        if (Math.abs(dx) > 4) moved = true;
        const now = performance.now();
        samples.push({ x: me.clientX, t: now });
        while (samples.length > 2 && now - samples[0].t > 80) samples.shift();
        if (moved) ctrl.targetVal = clamp(startVal + dx / travelPx, 0, 1);
      };

      const onUp = (ue) => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        ctrl.dragging = false;

        if (moved) {
          const dtMs = Math.max(1, performance.now() - samples[0].t);
          const vx = (ue.clientX - samples[0].x) / dtMs;
          let wantOn = ctrl.targetVal >= 0.5;
          if (Math.abs(vx) >= 0.11) wantOn = vx > 0;
          ctrl.targetVal = wantOn ? 1 : 0;
          ctrl.holdUntil = performance.now() + 80;
          ctrl.suppressNextClick = true;
          setTimeout(() => { ctrl.suppressNextClick = false; }, 50);
          if (wantOn !== startOn) {
            ctrl.suppressNextClick = false;
            if (!tog.contains(ue.target)) tog.click();
          }
        } else {
          // Smooth C2 quintic click flip!
          ctrl.fromVal = ctrl.curVal;
          ctrl.targetVal = startOn ? 0 : 1;
          ctrl.animStartTs = performance.now();
          ctrl.animActive = true;
        }
        wake(ctrl.tick);
      };

      window.addEventListener('pointermove', onMove, { passive: true });
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    });

    tog.addEventListener('click', (e) => {
      if (ctrl.suppressNextClick) {
        e.stopImmediatePropagation();
        e.preventDefault();
        ctrl.suppressNextClick = false;
        return;
      }
      if (!renderer.ready) return;
      requestAnimationFrame(() => {
        const want = ctrl.isOn() ? 1 : 0;
        if (!ctrl.rect) ctrl.captureRect();
        if (!ctrl.animActive || ctrl.targetVal !== want) {
          ctrl.fromVal = ctrl.curVal;
          ctrl.targetVal = want;
          ctrl.animStartTs = performance.now();
          ctrl.animActive = true;
        }
        ctrl.targetMorph = 1;
        tog.dataset.lgMorphing = 'true';
        switchOverlay.style.opacity = '1';
        wake(ctrl.tick);
      });
    }, true);

    switchControllers.push(ctrl);
  }

  // ==================== 4. Liquid Sliders (.ts-range: 120fps cached rect, zero realloc, sleek water drop!) ====================
  const sliderOverlay = document.createElement('canvas');
  sliderOverlay.className = 'lg-glass-canvas lg-slider-overlay';
  sliderOverlay.setAttribute('aria-hidden', 'true');
  document.body.appendChild(sliderOverlay);
  const sliderBack = document.createElement('canvas');

  const sliderState = {
    activeEl: null,
    rect: null,
    scrubbing: false,
    curX: 0,
    tx: 0,
    curVel: 0,
    morph: 0,
    targetMorph: 0,
    cw: 0,
    ch: 0,
    lastPaintedRatio: -9,
    lastPaintedDark: null,
  };
  const SLIDER_PAD_X = 28;
  const SLIDER_PAD_Y = 20;

  function captureSliderRect(el) {
    const r = el.getBoundingClientRect();
    sliderState.rect = r;
    sliderState.cw = r.width + SLIDER_PAD_X * 2;
    sliderState.ch = r.height + SLIDER_PAD_Y * 2;
    sliderOverlay.style.left = `${r.left - SLIDER_PAD_X}px`;
    sliderOverlay.style.top = `${r.top - SLIDER_PAD_Y}px`;
    sliderOverlay.style.width = `${sliderState.cw}px`;
    sliderOverlay.style.height = `${sliderState.ch}px`;
    sliderState.lastPaintedRatio = -9;
  }

  function snapshotSliderBack(ratio) {
    const r = sliderState.rect;
    if (!r) return false;
    const dark = isDarkTheme();
    const clamped = clamp(ratio, 0, 1);
    if (Math.abs(clamped - sliderState.lastPaintedRatio) < 0.002 && sliderState.lastPaintedDark === dark) {
      return false; // Zero Canvas2D redraw & zero GPU texture upload!
    }
    sliderState.lastPaintedRatio = clamped;
    sliderState.lastPaintedDark = dark;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const bw = Math.max(2, Math.round(sliderState.cw * dpr));
    const bh = Math.max(2, Math.round(sliderState.ch * dpr));
    if (sliderBack.width !== bw || sliderBack.height !== bh) {
      sliderBack.width = bw;
      sliderBack.height = bh;
    }
    const ctx = sliderBack.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = dark ? '#18181b' : '#ffffff';
    ctx.fillRect(0, 0, sliderState.cw, sliderState.ch);

    const railH = 5;
    const railY = SLIDER_PAD_Y + (r.height - railH) * 0.5;
    roundedRectPath(ctx, SLIDER_PAD_X, railY, r.width, railH, railH * 0.5);
    ctx.fillStyle = dark ? '#2d2d33' : '#e2e6ee';
    ctx.fill();

    const fillW = Math.max(railH, r.width * clamped);
    roundedRectPath(ctx, SLIDER_PAD_X, railY, fillW, railH, railH * 0.5);
    const fg = ctx.createLinearGradient(SLIDER_PAD_X, railY, SLIDER_PAD_X + r.width, railY);
    fg.addColorStop(0, '#2563eb');
    fg.addColorStop(1, '#38bdf8');
    ctx.fillStyle = fg;
    ctx.fill();
    return true;
  }

  function tickSlider(dt) {
    const el = sliderState.activeEl;
    const r = sliderState.rect;
    if (!el || !r || !renderer.ready) return false;
    const min = Number(el.min || 0);
    const max = Number(el.max || 100);
    const ratio = max > min ? (Number(el.value || 0) - min) / (max - min) : 0;
    const thumbW = 24;
    sliderState.tx = thumbW * 0.5 + ratio * Math.max(0, r.width - thumbW);

    const prevX = sliderState.curX;
    sliderState.curX = lerp(sliderState.curX, sliderState.tx, dampFactor(26.0, dt));
    const instVel = clamp(((sliderState.curX - prevX) / Math.max(dt, 0.004)) / 420, -1.0, 1.0);
    sliderState.curVel = lerp(sliderState.curVel, instVel, dampFactor(16.0, dt));
    sliderState.morph = lerp(sliderState.morph, sliderState.targetMorph, dampFactor(18.0, dt));

    const texDirty = snapshotSliderBack(ratio);
    const absV = clamp(Math.abs(sliderState.curVel), 0, 1.0);
    // Sleek crystal dome proportions so it bends the blue rail crisply WITHOUT hitting labels above!
    const hw = 12 * (1.0 + sliderState.morph * 0.40 + absV * 0.22);
    const hh = 7.5 * (1.0 + sliderState.morph * 0.28 - absV * 0.04);

    renderer.renderTo(sliderOverlay, sliderBack, {
      cw: sliderState.cw,
      ch: sliderState.ch,
      cx: SLIDER_PAD_X + sliderState.curX,
      cy: SLIDER_PAD_Y + r.height * 0.5,
      hw,
      hh,
      vel: sliderState.curVel,
      refractX: hh * 0.72,
      refractY: hh * 0.68,
      coreMag: 0.14,
      dark: isDarkTheme(),
      aura: 0.85,
      opacity: clamp(sliderState.morph * 1.7, 0, 1),
      texDirty,
    });

    if (!sliderState.scrubbing && sliderState.targetMorph === 0 && sliderState.morph < 0.03) {
      delete el.dataset.lgScrubbing;
      sliderOverlay.style.opacity = '0';
      sliderState.activeEl = null;
      sliderState.rect = null;
      return false;
    }
    return true;
  }

  document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !(e.target instanceof Element) || !renderer.ready) return;
    const range = e.target.closest('input.ts-range');
    if (!range || range.disabled) return;
    captureSliderRect(range);
    const min = Number(range.min || 0);
    const max = Number(range.max || 100);
    const ratio = max > min ? (Number(range.value || 0) - min) / (max - min) : 0;
    const startX = 12 + ratio * Math.max(0, sliderState.rect.width - 24);

    sliderState.activeEl = range;
    sliderState.scrubbing = true;
    sliderState.curX = startX;
    sliderState.tx = startX;
    sliderState.curVel = 0;
    sliderState.morph = 0.2;
    sliderState.targetMorph = 1;
    range.dataset.lgScrubbing = 'true';
    sliderOverlay.style.opacity = '1';
    wake(tickSlider);

    const onUp = () => {
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      sliderState.scrubbing = false;
      sliderState.targetMorph = 0;
      wake(tickSlider);
    };
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }, true);

  // ==================== 5. GlassButton Tactile Physics (Wobble + Rubber-Band Pull + Specular Tracking) ====================
  const btnSelector = '.pill-btn, .kbtn, .key.green, .pop-primary-btn, .compact-cta, .pop-btn, .fit-btn, .chip-toggle, .pop-align-icons .al-key, .icon-btn, .sample-btn';
  const btnStates = new WeakMap();

  function getBtnState(btn) {
    let st = btnStates.get(btn);
    if (!st) {
      st = {
        btn,
        sx: { v: 1, vel: 0 },
        sy: { v: 1, vel: 0 },
        tx: { v: 0, vel: 0 },
        ty: { v: 0, vel: 0 },
        targetSx: 1,
        targetSy: 1,
        targetTx: 0,
        targetTy: 0,
        hovering: false,
        pressing: false,
        tick: null,
      };
      st.tick = (dt) => {
        const xDone = stepSpring(st.sx, st.targetSx, st.pressing ? 16 : 17, st.pressing ? 0.56 : 0.44, dt);
        const yDone = stepSpring(st.sy, st.targetSy, st.pressing ? 16 : 12.5, st.pressing ? 0.56 : 0.36, dt);
        const txDone = stepSpring(st.tx, st.targetTx, st.pressing ? 22 : 16, st.pressing ? 0.78 : 0.52, dt);
        const tyDone = stepSpring(st.ty, st.targetTy, st.pressing ? 22 : 16, st.pressing ? 0.78 : 0.52, dt);

        btn.style.transform = `translate3d(${st.tx.v.toFixed(2)}px, ${st.ty.v.toFixed(2)}px, 0) scale(${st.sx.v.toFixed(4)}, ${st.sy.v.toFixed(4)})`;

        const resting = !st.hovering && !st.pressing && xDone && yDone && txDone && tyDone
          && Math.abs(st.sx.v - 1) < 0.002 && Math.abs(st.sy.v - 1) < 0.002
          && Math.abs(st.tx.v) < 0.08 && Math.abs(st.ty.v) < 0.08;
        if (resting) {
          btn.style.transform = '';
          return false;
        }
        return true;
      };
      btnStates.set(btn, st);
    }
    return st;
  }

  document.addEventListener('pointerover', (e) => {
    if (!(e.target instanceof Element)) return;
    const btn = e.target.closest(btnSelector);
    if (!btn || btn.disabled) return;
    if (e.relatedTarget instanceof Element && btn.contains(e.relatedTarget)) return;
    const st = getBtnState(btn);
    st.hovering = true;
    if (!st.pressing) {
      st.targetSx = 1.022;
      st.targetSy = 1.022;
      st.sx.vel += 0.30;
      st.sy.vel -= 0.20;
      wake(st.tick);
    }
  });

  document.addEventListener('pointerout', (e) => {
    if (!(e.target instanceof Element)) return;
    const btn = e.target.closest(btnSelector);
    if (!btn) return;
    if (e.relatedTarget instanceof Element && btn.contains(e.relatedTarget)) return;
    const st = getBtnState(btn);
    st.hovering = false;
    if (!st.pressing) {
      st.targetSx = 1;
      st.targetSy = 1;
      st.targetTx = 0;
      st.targetTy = 0;
      wake(st.tick);
    }
  });

  document.addEventListener('pointermove', (e) => {
    if (!(e.target instanceof Element)) return;
    const btn = e.target.closest(btnSelector);
    if (!btn || btn.disabled) return;
    const r = btn.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    btn.style.setProperty('--mx', `${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}%`);
    btn.style.setProperty('--my', `${(((e.clientY - r.top) / r.height) * 100).toFixed(1)}%`);
  }, { passive: true });

  document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !(e.target instanceof Element)) return;
    const btn = e.target.closest(btnSelector);
    if (!btn || btn.disabled) return;
    const st = getBtnState(btn);
    const startX = e.clientX;
    const startY = e.clientY;
    const rect = btn.getBoundingClientRect();
    const maxPull = Math.min(6, 2.5 + Math.min(rect.width, rect.height) * 0.08);

    st.pressing = true;
    st.targetSx = 1.042;
    st.targetSy = 1.036;
    btn.classList.add('lg-pressed');
    wake(st.tick);

    const onMove = (me) => {
      const dx = me.clientX - startX;
      const dy = me.clientY - startY;
      const dist = Math.hypot(dx, dy);
      if (dist > 2) {
        const pull = maxPull * (1 - Math.exp(-dist / 26));
        const nx = dx / dist;
        const ny = dy / dist;
        st.targetTx = nx * pull;
        st.targetTy = ny * pull;
        const stretch = 1 + Math.min(0.08, pull * 0.013);
        const thin = 1 / Math.sqrt(stretch);
        const nx2 = nx * nx;
        const ny2 = ny * ny;
        st.targetSx = 1.038 * (nx2 * stretch + ny2 * thin);
        st.targetSy = 1.038 * (ny2 * stretch + nx2 * thin);
        wake(st.tick);
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      st.pressing = false;
      btn.classList.remove('lg-pressed');
      st.targetTx = 0;
      st.targetTy = 0;
      st.targetSx = st.hovering ? 1.02 : 1;
      st.targetSy = st.hovering ? 1.02 : 1;
      st.sx.vel -= 0.42;
      st.sy.vel -= 0.42;
      wake(st.tick);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  });

  // ==================== 6. Theme / Workspace / Font Sync ====================
  const rebuildOnThemeOrFont = () => {
    requestAnimationFrame(() => {
      for (const c of segControllers) {
        c.backReady = false;
        if (c.host.offsetParent === null) continue;
        if (!c.initialized) c.snapNow();
        else if (c.snapshotBack()) c.drawFrame();
      }
      for (const c of dockControllers) {
        c.backReady = false;
        if (c.dock.offsetParent === null) continue;
        if (!c.initialized) c.snapToActive();
        else if (c.snapshotBack()) c.drawFrame();
      }
    });
  };

  // On workspace/mode switch, initialize newly revealed bars/docks WITHOUT cancelling active glides on .ws-switcher / .col-mode-switch!
  const initNewlyVisible = () => {
    requestAnimationFrame(() => {
      for (const c of segControllers) {
        if (c.host.offsetParent !== null && (!c.initialized || c.cw < 4)) {
          c.backReady = false;
          c.snapNow();
        }
      }
      for (const c of dockControllers) {
        if (c.dock.offsetParent !== null && (!c.initialized || c.cw < 4)) {
          c.backReady = false;
          c.snapToActive();
        }
      }
    });
  };

  const refreshAllLayouts = () => {
    requestAnimationFrame(() => {
      for (const c of segControllers) {
        c.backReady = false;
        if (c.host.offsetParent !== null) c.snapNow();
      }
      for (const c of dockControllers) {
        c.backReady = false;
        if (c.dock.offsetParent !== null) c.snapToActive();
      }
    });
  };
  window.__lgRefreshAll = refreshAllLayouts;

  new MutationObserver((records) => {
    const langChanged = records.some((r) => r.attributeName === 'data-lang');
    if (langChanged) refreshAllLayouts();
    else rebuildOnThemeOrFont();
  }).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme', 'data-lang'],
  });

  const appEl = document.getElementById('app');
  if (appEl) {
    new MutationObserver(() => initNewlyVisible()).observe(appEl, {
      attributes: true,
      attributeFilter: ['data-workspace', 'data-col-mode'],
    });
  }

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => rebuildOnThemeOrFont());
  }
  window.addEventListener('resize', () => {
    requestAnimationFrame(() => {
      for (const c of segControllers) {
        c.backReady = false;
        if (!c.dragging && c.host.offsetParent !== null) c.snapNow();
      }
      for (const c of dockControllers) {
        c.backReady = false;
        if (!c.hovering && c.dock.offsetParent !== null) c.snapToActive();
      }
    });
  });
  rebuildOnThemeOrFont();

  // Automated verification telemetry hook
  window.__lgDebug = {
    webglReady: renderer.ready,
    segCount: segControllers.length,
    dockCount: dockControllers.length,
    switchCount: switchControllers.length,
    getSegState(sel) {
      const c = segControllers.find((it) => it.host.matches(sel));
      return c ? { curX: c.curX, tx: c.tx, curW: c.curW, tw: c.tw, curVel: c.curVel } : null;
    },
    getDockState(sel) {
      const c = dockControllers.find((it) => it.dock.matches(sel));
      return c ? { curY: c.curY, ty: c.ty, curVel: c.curVel } : null;
    },
    holdSwitchLens(sel, val = 0.52) {
      const c = switchControllers.find((it) => it.tog.matches(sel));
      if (!c) return false;
      c.dragging = true;
      c.curVal = val;
      c.targetVal = val;
      c.morph = 1;
      c.targetMorph = 1;
      c.tog.dataset.lgMorphing = 'true';
      switchOverlay.style.opacity = '1';
      wake(c.tick);
      return true;
    },
    releaseSwitchHolds() {
      for (const c of switchControllers) {
        c.dragging = false;
        c.animActive = false;
        c.targetVal = c.isOn() ? 1 : 0;
        c.targetMorph = 0;
        c.morph = 0;
        c.holdUntil = 0;
        c.rect = null;
        delete c.tog.dataset.lgMorphing;
      }
      switchOverlay.style.opacity = '0';
    },
  };
}

// ==================== 7. Dinggao 08 Magnetic Vernier Precision Ruler (磁力游标精密刻度尺 · 右上角缩放专用) ====================
const vernierRegistry = new Map();

if (typeof window !== 'undefined') {
  window.__lgSyncVernier = (id, ratio) => {
    const v = vernierRegistry.get(id);
    if (v) v.syncExternal(ratio);
  };
}

export function attachVernierZoom({ id, container, canvas, getRatio, onChangeRatio, onReset }) {
  if (!container || !canvas) return null;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return null;

  const TWO_PI = Math.PI * 2;
  let cssW = 148;
  let cssH = 26;
  let dpr = Math.min(2, window.devicePixelRatio || 1);

  let curVal = clamp(typeof getRatio === 'function' ? getRatio() : 0.35, 0, 1);
  let targetVal = curVal;
  let inertiaVel = 0;
  let dragging = false;
  let dragStartX = 0;
  let dragStartVal = curVal;
  let lastDragX = 0;
  let lastDragTs = 0;
  let rafId = 0;
  let lastTs = 0;

  function resize() {
    const r = canvas.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return false;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cssW = r.width;
    cssH = r.height;
    const pw = Math.max(2, Math.round(cssW * dpr));
    const ph = Math.max(2, Math.round(cssH * dpr));
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    draw(curVal);
    return true;
  }

  // Exact Dinggao 08 Magnetic Vernier Precision Ruler optics filtered for compact Light & Dark top-right Zoom!
  function draw(val) {
    if (cssW < 10 || cssH < 10) return;
    const dark = isDarkTheme();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    // Clip cleanly inside rounded instrument pill
    ctx.save();
    roundedRectPath(ctx, 0.5, 0.5, cssW - 1, cssH - 1, (cssH - 1) * 0.5);
    ctx.fillStyle = dark ? '#060709' : '#f2f5fa';
    ctx.fill();
    ctx.clip();

    const cx = cssW * 0.5;
    const rulerY = cssH * 0.54;

    // Subtle ambient sky-blue glow behind central needle tip (strictly cool sky-blue, zero purple/pink)
    const glowR = cssH * 1.45;
    const needleGlow = ctx.createRadialGradient(cx, rulerY - 2, 0, cx, rulerY - 2, glowR);
    if (dark) {
      needleGlow.addColorStop(0, 'rgba(56, 189, 248, 0.24)');
      needleGlow.addColorStop(0.55, 'rgba(37, 99, 235, 0.08)');
      needleGlow.addColorStop(1, 'rgba(6, 7, 9, 0)');
    } else {
      needleGlow.addColorStop(0, 'rgba(56, 189, 248, 0.20)');
      needleGlow.addColorStop(0.55, 'rgba(37, 99, 235, 0.06)');
      needleGlow.addColorStop(1, 'rgba(242, 245, 250, 0)');
    }
    ctx.fillStyle = needleGlow;
    ctx.fillRect(0, 0, cssW, cssH);

    // 81 crisp vertical hairline ticks with exact Dinggao Gaussian proximity expansion + magnetic repulsion!
    const totalTicks = 81;
    const tickSpacing = 5.8;
    const centerTickIdx = clamp(val, 0, 1) * (totalTicks - 1);
    const sigma = 20.5;

    ctx.lineCap = 'round';
    for (let i = 0; i < totalTicks; i++) {
      const rawDx = (i - centerTickIdx) * tickSpacing;
      if (Math.abs(rawDx) > cssW * 0.48) continue;

      const gauss = Math.exp(-(rawDx * rawDx) / (2 * sigma * sigma));
      // Subtle outward magnetic repulsion near center needle
      const repel = Math.sign(rawDx) * gauss * (1 - gauss) * 4.2;
      const x = cx + rawDx + repel;

      const isMajor = (i % 5 === 0);
      const baseH = isMajor ? 7.2 : 4.2;
      const expandedH = baseH + gauss * (isMajor ? 6.2 : 4.4);
      const edgeFade = clamp(1 - Math.abs(rawDx) / (cssW * 0.45), 0, 1);

      const yTop = rulerY - expandedH * 0.5;
      const yBot = rulerY + expandedH * 0.5;

      ctx.beginPath();
      ctx.moveTo(x, yTop);
      ctx.lineTo(x, yBot);
      ctx.lineWidth = (isMajor ? 1.25 : 0.9) + gauss * 0.45;

      if (gauss > 0.32) {
        const tBlue = clamp((gauss - 0.32) / 0.68, 0, 1);
        if (dark) {
          const rC = Math.round(lerp(226, 56, tBlue * 0.70));
          const gC = Math.round(lerp(232, 189, tBlue * 0.70));
          const bC = Math.round(lerp(240, 248, tBlue * 0.70));
          ctx.strokeStyle = `rgba(${rC},${gC},${bC},${((0.36 + 0.64 * gauss) * edgeFade).toFixed(3)})`;
        } else {
          const rC = Math.round(lerp(30, 14, tBlue * 0.85));
          const gC = Math.round(lerp(41, 165, tBlue * 0.85));
          const bC = Math.round(lerp(59, 233, tBlue * 0.85));
          ctx.strokeStyle = `rgba(${rC},${gC},${bC},${((0.38 + 0.60 * gauss) * edgeFade).toFixed(3)})`;
        }
      } else {
        const alpha = (isMajor ? (dark ? 0.34 : 0.32) : (dark ? 0.18 : 0.17)) * edgeFade;
        ctx.strokeStyle = dark
          ? `rgba(255, 255, 255, ${alpha.toFixed(3)})`
          : `rgba(15, 23, 42, ${alpha.toFixed(3)})`;
      }
      ctx.stroke();

      // Subtle micro-dot cap above major ticks
      if (isMajor && edgeFade > 0.18) {
        ctx.fillStyle = gauss > 0.45
          ? `rgba(56, 189, 248, ${(gauss * edgeFade).toFixed(3)})`
          : (dark
            ? `rgba(255, 255, 255, ${(0.28 * edgeFade).toFixed(3)})`
            : `rgba(15, 23, 42, ${(0.24 * edgeFade).toFixed(3)})`);
        ctx.beginPath();
        ctx.arc(x, yTop - 2.3, 0.8 + gauss * 0.35, 0, TWO_PI);
        ctx.fill();
      }
    }

    // Fixed central luminous sky-blue precision needle + tip cap
    const needleH = 16.5;
    ctx.beginPath();
    ctx.moveTo(cx, rulerY - needleH * 0.5);
    ctx.lineTo(cx, rulerY + needleH * 0.5);
    ctx.strokeStyle = dark ? '#38bdf8' : '#0ea5e9';
    ctx.lineWidth = 1.75;
    ctx.stroke();

    ctx.fillStyle = dark ? '#e0f2fe' : '#38bdf8';
    ctx.beginPath();
    ctx.arc(cx, rulerY - needleH * 0.5 - 2.2, 1.5, 0, TWO_PI);
    ctx.fill();
    ctx.restore();

    // Crisp hairline instrument border
    roundedRectPath(ctx, 0.5, 0.5, cssW - 1, cssH - 1, (cssH - 1) * 0.5);
    ctx.strokeStyle = dark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(15, 23, 42, 0.08)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  let emitFromEngine = false;
  function kick() {
    if (!rafId) {
      lastTs = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  }

  function tick(ts) {
    const dt = Math.min(0.05, Math.max(0.002, (ts - lastTs) / 1000));
    lastTs = ts;

    // Apply silky release flick inertia coasting (precisely damped so zoom never overshoots wildly)
    if (!dragging && Math.abs(inertiaVel) > 0.002) {
      targetVal = clamp(targetVal + inertiaVel * dt, 0, 1);
      inertiaVel *= Math.exp(-13.5 * dt);
      if (targetVal <= 0 || targetVal >= 1) inertiaVel = 0;
    }

    const prev = curVal;
    // Exact Dinggao Vernier exponential damping (k = 14.0)
    curVal = lerp(curVal, targetVal, dampFactor(14.0, dt));
    draw(curVal);

    if (emitFromEngine && Math.abs(curVal - prev) > 0.0002) {
      onChangeRatio?.(curVal);
    }

    const settled = !dragging && Math.abs(inertiaVel) <= 0.002 && Math.abs(targetVal - curVal) < 0.0005;
    if (settled) {
      curVal = targetVal;
      draw(curVal);
      if (emitFromEngine) {
        onChangeRatio?.(curVal);
        emitFromEngine = false;
      }
      rafId = 0; // Zero idle CPU!
    } else {
      rafId = requestAnimationFrame(tick);
    }
  }

  // Left/right drag with 1:1 physical vernier tape tracking + release flick inertia!
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    dragging = true;
    emitFromEngine = true;
    inertiaVel = 0;
    dragStartX = e.clientX;
    lastDragX = e.clientX;
    lastDragTs = performance.now();
    dragStartVal = curVal;
    canvas.setPointerCapture(e.pointerId);
    kick();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const now = performance.now();
    // Precision Leica-like zoom gearing: smooth surgical control across 12%..1200% without jumpy overshoots
    const spanPx = Math.max(320, cssW * 3.0);
    const dx = (e.clientX - dragStartX) / spanPx;
    // Physical vernier tape: dragging left moves tape left & pulls higher zoom under center needle (exact dinggao 08!)
    targetVal = clamp(dragStartVal - dx, 0, 1);
    const stepDt = Math.max(0.006, (now - lastDragTs) / 1000);
    const instVel = -((e.clientX - lastDragX) / spanPx) / stepDt;
    inertiaVel = lerp(inertiaVel, clamp(instVel, -0.55, 0.55), 0.40);
    lastDragX = e.clientX;
    lastDragTs = now;
    kick();
  });

  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    if (performance.now() - lastDragTs > 70) inertiaVel = 0;
    kick();
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  // Fine precision scroll-wheel nudge directly over the vernier ruler
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    emitFromEngine = true;
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    targetVal = clamp(targetVal - delta * 0.00055, 0, 1);
    inertiaVel = 0;
    kick();
  }, { passive: false });

  // Double-click vernier ruler to fit canvas
  canvas.addEventListener('dblclick', () => {
    emitFromEngine = false;
    inertiaVel = 0;
    onReset?.();
  });

  // Sync external zoom changes (canvas wheel / ⌘+ / 适应 button) silently into ruler
  const api = {
    syncExternal(ratio) {
      if (dragging || emitFromEngine) return;
      targetVal = clamp(ratio, 0, 1);
      inertiaVel = 0;
      kick();
    },
    redraw() {
      resize();
    },
    getState() {
      return { curVal, targetVal, cssW, cssH };
    },
  };

  vernierRegistry.set(id, api);
  new ResizeObserver(() => resize()).observe(canvas);
  new MutationObserver(() => draw(curVal)).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  const appEl = document.getElementById('app');
  if (appEl) {
    new MutationObserver(() => requestAnimationFrame(() => resize())).observe(appEl, {
      attributes: true,
      attributeFilter: ['data-workspace'],
    });
  }
  requestAnimationFrame(() => resize());
  return api;
}
