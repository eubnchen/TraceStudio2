/**
 * Apple Glass Spectrum Loupe Color Picker (inspired by dinggao.design/design/apple-glass-spectrum-loupe)
 *
 * Features:
 * - Preserves top quick-pick preset swatches row (9 vivid + 3 studio neutrals: white/gray/black)
 * - Exact live circular color dot + editable #HEX + tabular RGB readout header
 * - 16:10 discrete 16x10 Apple color spectrum grid with real WebGL2 5-layer circular glass loupe:
 *   1. Soft diffused floating shadow
 *   2. Live-sampled-color tinted glass housing bezel with top-left specular highlight
 *   3. Crisp inner white caustic ring separating housing & dome
 *   4. Convex 1.4x magnifying optical dome with spherical rim bend & subtle RGB chromatic dispersion
 *   5. Crisp center hollow aiming reticle
 * - Smooth spring-damped pointer drag (dampFactor 18.0) with zero idle CPU usage
 * - Universal capture-phase interception of any <input type="color"> (Trace Palette + Collage Background)
 */

const PRESET_SWATCHES = [
  { hex: '#FFCC00', name: '明黄' },
  { hex: '#FF9500', name: '橙色' },
  { hex: '#FF3B30', name: '正红' },
  { hex: '#FF2D55', name: '玫红' },
  { hex: '#AF52DE', name: '紫罗兰' },
  { hex: '#5856D6', name: '靛蓝' },
  { hex: '#007AFF', name: '苹果蓝' },
  { hex: '#32ADE6', name: '天青' },
  { hex: '#34C759', name: '翠绿' },
  { hex: '#FFFFFF', name: '纯白' },
  { hex: '#8E8E93', name: '中灰' },
  { hex: '#111111', name: '纯黑' },
];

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

// Exact 5-layer Apple Glass Spectrum Loupe fragment shader
const FRAG_SRC = `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 outColor;

uniform sampler2D u_tex;
uniform vec2 u_res;        // CSS pixel size of canvas (288 x 192)
uniform vec2 u_center;     // Loupe center in WebGL coords (bottom-left origin, CSS px)
uniform float u_radius;    // Outer circular radius (~34px)
uniform vec3 u_sampleCol;  // Live sampled color RGB [0..1] for housing bezel
uniform float u_neutral;   // 1.0 when showing neutral white/gray/black preset/initial color, 0.0 when picking spectrum
uniform float u_dark;      // 0.0 light, 1.0 dark

void main() {
  vec2 px = v_uv * u_res;
  vec2 p = px - u_center;
  float dist = length(p);
  vec3 bg = texture(u_tex, v_uv).rgb;

  // 1. Soft diffused floating drop shadow underneath circular loupe
  vec2 shP = p - vec2(0.0, -5.5);
  float dSh = length(shP) - u_radius * 0.96;
  float softSh = 1.0 - smoothstep(-3.0, 16.0, dSh);
  float contactSh = 1.0 - smoothstep(-1.5, 5.0, dSh + 1.5);
  float shAmt = softSh * mix(0.22, 0.48, u_dark) + contactSh * mix(0.14, 0.30, u_dark);
  vec3 shadowedBg = bg * (1.0 - shAmt);

  float aa = 0.85;
  float insideOuter = 1.0 - smoothstep(u_radius - aa, u_radius + aa, dist);
  if (insideOuter <= 0.001) {
    outColor = vec4(shadowedBg, 1.0);
    return;
  }

  vec2 dir = dist > 1e-4 ? (p / dist) : vec2(0.0, 1.0);
  vec2 dirTL = normalize(vec2(-0.62, 0.78));
  vec2 dirBR = normalize(vec2( 0.62, -0.78));

  float ringW = 6.2;
  float innerR = u_radius - ringW;

  // 2. Convex 1.4x Magnifying Optical Dome (interior dist < innerR)
  float rn = clamp(dist / max(innerR, 1.0), 0.0, 1.0);
  // 1.42x center magnification + subtle barrel curvature near inner ring
  vec2 magOffset = -p * (1.0 - 1.0 / 1.42) - dir * (pow(rn, 2.6) * 5.8);
  vec2 baseDisp = magOffset / u_res;
  // Subtle RGB chromatic dispersion concentrated at outer dome rim
  float ca = pow(rn, 2.4) * 0.075;
  vec2 uvR = clamp(v_uv + baseDisp * (1.0 + ca), 0.001, 0.999);
  vec2 uvG = clamp(v_uv + baseDisp,            0.001, 0.999);
  vec2 uvB = clamp(v_uv + baseDisp * (1.0 - ca), 0.001, 0.999);

  vec3 dome;
  dome.r = texture(u_tex, uvR).r;
  dome.g = texture(u_tex, uvG).g;
  dome.b = texture(u_tex, uvB).b;

  // Soft curved internal white glass specular dome sheen (top-left)
  vec2 normP = p / max(innerR, 1.0);
  float topDomeSheen = smoothstep(0.75, -0.65, normP.x * 0.36 - normP.y * 0.93) * (1.0 - rn * 0.35);
  // When holding a neutral white/gray/black swatch, frost the dome subtly toward that neutral tone so it never contradicts the readout
  dome = mix(dome, u_sampleCol, u_neutral * 0.68);
  dome = mix(dome, vec3(1.0), topDomeSheen * 0.24);
  // Subtle curved Fresnel catch along upper-left & lower-right interior dome edge
  float innerFresnel = pow(rn, 3.6);
  dome = mix(dome, vec3(1.0), innerFresnel * max(0.0, dot(dir, dirTL)) * 0.42);
  dome = mix(dome, vec3(1.0), innerFresnel * max(0.0, dot(dir, dirBR)) * 0.22);

  // 3. Live-Tinted Glass Housing Ring (innerR <= dist <= u_radius)
  // Sample slightly bent backdrop under ring & blend richly with live u_sampleCol
  vec3 underRing = texture(u_tex, clamp(v_uv - dir * 3.5 / u_res, 0.001, 0.999)).rgb;
  // Keep very dark colors readable as glossy tinted crystal
  vec3 liftedSample = mix(u_sampleCol, vec3(1.0), mix(0.14, 0.06, u_neutral));
  vec3 housing = mix(underRing, liftedSample, mix(0.72, 0.94, u_neutral));
  float ringT = clamp((dist - innerR) / ringW, 0.0, 1.0);
  // Convex bevel shading across housing ring
  float ringSpecTL = pow(max(0.0, dot(dir, dirTL)), 1.45) * smoothstep(0.15, 0.95, ringT);
  float ringSpecBR = pow(max(0.0, dot(dir, dirBR)), 1.85) * smoothstep(0.25, 0.95, ringT);
  housing = mix(housing, vec3(1.0), clamp(ringSpecTL * 0.82 + ringSpecBR * 0.32, 0.0, 0.90));
  // Crisp outer 1px glass contour rim
  float outerRim = smoothstep(u_radius - 1.4, u_radius - 0.15, dist);
  float rimLight = clamp(dot(dir, dirTL) * 0.5 + 0.5, 0.0, 1.0);
  housing = mix(housing, mix(vec3(0.76, 0.78, 0.82), vec3(1.0), rimLight), outerRim * 0.65);

  float isRing = smoothstep(innerR - 0.75, innerR + 0.75, dist);
  vec3 loupe = mix(dome, housing, isRing);

  // 4. Crisp Bright Inner White Caustic Ring separating housing & dome
  float causticRing = 1.0 - smoothstep(0.55, 1.65, abs(dist - innerR));
  loupe = mix(loupe, vec3(1.0), causticRing * 0.90);

  // 5. Tiny Crisp Center Aiming Reticle (hollow white circle with delicate contrast halo)
  float reticleR = 3.5;
  float reticleDist = abs(dist - reticleR);
  float reticleHalo = 1.0 - smoothstep(1.05, 2.0, reticleDist);
  float reticleCore = 1.0 - smoothstep(0.45, 1.15, reticleDist);
  loupe = mix(loupe, vec3(0.0), reticleHalo * 0.24);
  loupe = mix(loupe, vec3(1.0), reticleCore * 0.96);

  outColor = vec4(mix(shadowedBg, clamp(loupe, 0.0, 1.0), insideOuter), 1.0);
}
`;

// ==================== Color Conversion & Exact 16:10 Apple Spectrum Mapping ====================
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function dampFactor(k, dt) { return 1 - Math.exp(-k * Math.min(dt, 0.05)); }

function hslToRgb(hDeg, s, l) {
  const h = ((hDeg % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [
    Math.round(clamp((r + m) * 255, 0, 255)),
    Math.round(clamp((g + m) * 255, 0, 255)),
    Math.round(clamp((b + m) * 255, 0, 255)),
  ];
}

function rgbToHex(r, g, b) {
  return `#${[r, g, b].map((n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

function hexToRgb(hex) {
  const m = String(hex || '').trim().match(/^#?([0-9a-f]{6}|[0-9a-f]{3})$/i);
  if (!m) return null;
  let s = m[1];
  if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
  return [
    parseInt(s.slice(0, 2), 16),
    parseInt(s.slice(2, 4), 16),
    parseInt(s.slice(4, 6), 16),
  ];
}

function rgbToHsl(r, g, b) {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
    else if (max === gn) h = ((bn - rn) / d + 2) * 60;
    else h = ((rn - gn) / d + 4) * 60;
  }
  return [h, s, l];
}

// Exact apple-glass-spectrum-loupe 16x10 hue/lightness field
// X: cyan-blue (192°) -> cobalt -> violet -> magenta -> red -> orange -> yellow -> lime/green (136°)
// Y: pastel high-lightness top -> vivid saturated bottom, scaled cleanly by shade [0.15..1.0]
function sampleSpectrumRgb(u, v, shade = 1.0) {
  const cu = clamp(u, 0, 1);
  const cv = clamp(v, 0, 1);
  const hue = (192 + cu * 304) % 360;
  const sat = lerp(0.46, 0.94, Math.pow(cv, 0.78));
  const light = lerp(0.82, 0.48, Math.pow(cv, 0.88)) * clamp(shade, 0.12, 1.0);
  return hslToRgb(hue, sat, light);
}

// Find closest (u, v, shade) on the spectrum for an initial/preset hex color
function locateColorOnSpectrum(rgb) {
  const [h, s, l] = rgbToHsl(rgb[0], rgb[1], rgb[2]);
  // For black/gray/white (e.g. B&W line art or white canvas bg!), keep 16x10 spectrum at 100% vibrant full brightness
  // and flag neutral=true so the loupe glass smoothly reflects the neutral white/gray/black tone!
  if (s < 0.08) {
    return { u: 0.50, v: 0.16, shade: 1.0, neutral: true };
  }
  let delta = (h - 192 + 360) % 360;
  if (delta > 304) {
    delta = (delta - 304) < (360 - delta) ? 304 : 0;
  }
  const u = clamp(delta / 304, 0.02, 0.98);
  const shade = l < 0.42 ? clamp(l / 0.48, 0.45, 1.0) : 1.0;
  const normL = clamp(l / shade, 0.48, 0.82);
  const v = clamp(Math.pow((0.82 - normL) / (0.82 - 0.48), 1 / 0.88), 0.04, 0.96);
  return { u, v, shade, neutral: false };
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

function isDarkTheme() {
  return document.documentElement.getAttribute('data-theme') === 'dark';
}

// ==================== Main Initializer ====================
export function initSpectrumColorPicker() {
  if (typeof window === 'undefined' || window.__traceSpectrumPickerReady) return;
  window.__traceSpectrumPickerReady = true;

  // Build single reusable floating popover DOM
  const pop = document.createElement('div');
  pop.id = 'lgColorPopover';
  pop.className = 'lg-color-popover hidden';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', '液态玻璃光谱拾色器');
  pop.innerHTML = `
    <div class="lg-cp-presets" role="group" aria-label="快捷预选颜色">
      ${PRESET_SWATCHES.map((s) => `<button class="lg-cp-sw" type="button" data-hex="${s.hex}" title="${s.name} ${s.hex}" style="background:${s.hex}"></button>`).join('')}
    </div>
    <div class="lg-cp-head">
      <div class="lg-cp-head-left">
        <span class="lg-cp-dot"></span>
        <input class="lg-cp-hex" type="text" maxlength="7" spellcheck="false" aria-label="十六进制色值" />
      </div>
      <span class="lg-cp-rgb">RGB 193, 227, 135</span>
    </div>
    <div class="lg-cp-stage">
      <canvas class="lg-cp-canvas" width="576" height="384"></canvas>
    </div>
    <div class="lg-cp-shade-row">
      <span class="lg-cp-shade-lbl">明暗</span>
      <input class="lg-cp-shade ts-range" type="range" min="15" max="100" step="1" value="100" aria-label="明暗调节" />
      <span class="lg-cp-shade-val">100%</span>
    </div>
  `;
  document.body.appendChild(pop);

  const presetsEl = pop.querySelector('.lg-cp-presets');
  const dotEl = pop.querySelector('.lg-cp-dot');
  const hexInput = pop.querySelector('.lg-cp-hex');
  const rgbEl = pop.querySelector('.lg-cp-rgb');
  const canvas = pop.querySelector('.lg-cp-canvas');
  const shadeInput = pop.querySelector('.lg-cp-shade');
  const shadeValEl = pop.querySelector('.lg-cp-shade-val');

  // Canvas & 16:10 spectrum layout (oversized margins so 68px loupe never clips at edges!)
  const CW = 288;
  const CH = 192;
  const SPEC_X = 20;
  const SPEC_Y = 18;
  const SPEC_W = 248; // 16:10 exact (248 / 155 = 1.60)
  const SPEC_H = 155;
  const SPEC_R = 12;
  const COLS = 16;
  const ROWS = 10;

  const backCanvas = document.createElement('canvas');
  let gl = null, prog = null, vao = null, glTex = null;
  const uLoc = {};
  let webglReady = false;

  // Initialize dedicated lightweight WebGL2 context for the loupe popover
  try {
    gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    if (gl) {
      const compile = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
          console.warn('[SpectrumLoupe] shader error:', gl.getShaderInfoLog(s));
          gl.deleteShader(s);
          return null;
        }
        return s;
      };
      const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
      const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
      if (vs && fs) {
        prog = gl.createProgram();
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
          vao = gl.createVertexArray();
          glTex = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, glTex);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          for (const n of ['u_tex', 'u_res', 'u_center', 'u_radius', 'u_sampleCol', 'u_neutral', 'u_dark']) {
            uLoc[n] = gl.getUniformLocation(prog, n);
          }
          webglReady = true;
        }
      }
    }
  } catch {
    webglReady = false;
  }

  let activeInput = null;
  let isOpen = false;
  let dragging = false;
  let shade = 1.0;
  let curU = 0.78, curV = 0.30;
  let targetU = 0.78, targetV = 0.30;
  let curRadius = 33;
  let targetRadius = 33;
  let curNeutral = 0;
  let targetNeutral = 0;
  let curRgb = [193, 227, 135];
  let curHex = '#C1E387';
  let lastBuiltShade = -1;
  let lastBuiltDark = null;
  let lastEmitTs = 0;
  let rafId = 0;
  let lastTs = 0;

  function syncShadeTrackFill() {
    const pct = ((Number(shadeInput.value) - Number(shadeInput.min)) / (Number(shadeInput.max) - Number(shadeInput.min))) * 100;
    shadeInput.style.setProperty('--pct', `${pct.toFixed(1)}%`);
    shadeValEl.textContent = `${shadeInput.value}%`;
  }

  function rebuildBackdrop(force = false) {
    const dark = isDarkTheme();
    if (!force && Math.abs(shade - lastBuiltShade) < 0.005 && dark === lastBuiltDark) return false;
    lastBuiltShade = shade;
    lastBuiltDark = dark;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pw = Math.round(CW * dpr);
    const ph = Math.round(CH * dpr);
    if (backCanvas.width !== pw || backCanvas.height !== ph) {
      backCanvas.width = pw;
      backCanvas.height = ph;
    }
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }

    const ctx = backCanvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Card backdrop around spectrum (visible refracted cleanly when loupe moves to edges!)
    ctx.fillStyle = dark ? '#1c1c20' : '#ffffff';
    ctx.fillRect(0, 0, CW, CH);

    // 16x10 Discrete Apple Color Spectrum Grid inside rounded 12px frame
    ctx.save();
    roundedRectPath(ctx, SPEC_X, SPEC_Y, SPEC_W, SPEC_H, SPEC_R);
    ctx.clip();

    const cellW = SPEC_W / COLS;
    const cellH = SPEC_H / ROWS;
    for (let r = 0; r < ROWS; r++) {
      const v = (r + 0.5) / ROWS;
      for (let c = 0; c < COLS; c++) {
        const u = (c + 0.5) / COLS;
        const [rr, gg, bb] = sampleSpectrumRgb(u, v, shade);
        ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
        ctx.fillRect(SPEC_X + c * cellW, SPEC_Y + r * cellH, Math.ceil(cellW + 0.5), Math.ceil(cellH + 0.5));
      }
    }

    // Subtle 1px translucent white cell hairlines (exact apple-glass-spectrum-loupe grid!)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.20)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    for (let c = 1; c < COLS; c++) {
      const x = SPEC_X + c * cellW;
      ctx.moveTo(x, SPEC_Y);
      ctx.lineTo(x, SPEC_Y + SPEC_H);
    }
    for (let r = 1; r < ROWS; r++) {
      const y = SPEC_Y + r * cellH;
      ctx.moveTo(SPEC_X, y);
      ctx.lineTo(SPEC_X + SPEC_W, y);
    }
    ctx.stroke();
    ctx.restore();

    // Subtle concentric border around spectrum
    roundedRectPath(ctx, SPEC_X + 0.5, SPEC_Y + 0.5, SPEC_W - 1, SPEC_H - 1, SPEC_R);
    ctx.strokeStyle = dark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(15, 23, 42, 0.08)';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (webglReady && gl && glTex) {
      gl.bindTexture(gl.TEXTURE_2D, glTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, backCanvas);
    }
    return true;
  }

  function renderLoupe() {
    const cx = SPEC_X + curU * SPEC_W;
    const cy = SPEC_Y + curV * SPEC_H;

    if (webglReady && gl && prog) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(prog);
      gl.bindVertexArray(vao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, glTex);
      gl.uniform1i(uLoc.u_tex, 0);
      gl.uniform2f(uLoc.u_res, CW, CH);
      gl.uniform2f(uLoc.u_center, cx, CH - cy);
      gl.uniform1f(uLoc.u_radius, curRadius);
      gl.uniform3f(uLoc.u_sampleCol, curRgb[0] / 255, curRgb[1] / 255, curRgb[2] / 255);
      gl.uniform1f(uLoc.u_neutral, curNeutral);
      gl.uniform1f(uLoc.u_dark, isDarkTheme() ? 1.0 : 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } else {
      // Clean Canvas2D fallback if WebGL2 unavailable
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(backCanvas, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, curRadius, 0, Math.PI * 2);
      ctx.strokeStyle = curHex;
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, curRadius - 3, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }
  }

  function updateReadout(rgb, hex) {
    curRgb = rgb;
    curHex = hex.toUpperCase();
    dotEl.style.background = curHex;
    if (document.activeElement !== hexInput) hexInput.value = curHex;
    rgbEl.textContent = `RGB ${rgb[0]}, ${rgb[1]}, ${rgb[2]}`;
    for (const sw of presetsEl.querySelectorAll('.lg-cp-sw')) {
      sw.classList.toggle('picked', sw.dataset.hex.toUpperCase() === curHex);
    }
  }

  function emitColorToInput(hex, force = false) {
    if (!activeInput) return;
    const now = performance.now();
    if (!force && now - lastEmitTs < 24) return;
    lastEmitTs = now;
    const lower = hex.toLowerCase();
    if (activeInput.value.toLowerCase() !== lower) {
      activeInput.value = lower;
      activeInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (force) {
      activeInput.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  function wake() {
    if (!rafId && isOpen) {
      lastTs = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  }

  function tick(ts) {
    if (!isOpen) { rafId = 0; return; }
    const dt = Math.min(0.05, Math.max(0.002, (ts - lastTs) / 1000));
    lastTs = ts;

    // Smooth spring-damped tracking (matches apple-glass-spectrum-loupe damping feel)
    const k = dragging ? 20.0 : 15.0;
    curU = lerp(curU, targetU, dampFactor(k, dt));
    curV = lerp(curV, targetV, dampFactor(k, dt));
    curRadius = lerp(curRadius, targetRadius, dampFactor(16.0, dt));
    curNeutral = lerp(curNeutral, targetNeutral, dampFactor(16.0, dt));

    if (dragging) {
      const rgb = sampleSpectrumRgb(curU, curV, shade);
      const hex = rgbToHex(rgb[0], rgb[1], rgb[2]);
      updateReadout(rgb, hex);
      emitColorToInput(hex, false);
    }

    renderLoupe();

    const settled = !dragging
      && Math.abs(targetU - curU) < 0.0008
      && Math.abs(targetV - curV) < 0.0008
      && Math.abs(targetRadius - curRadius) < 0.05
      && Math.abs(targetNeutral - curNeutral) < 0.01;
    if (settled) {
      curU = targetU;
      curV = targetV;
      curRadius = targetRadius;
      curNeutral = targetNeutral;
      renderLoupe();
      rafId = 0; // Zero idle CPU!
    } else {
      rafId = requestAnimationFrame(tick);
    }
  }

  function setTargetFromPointer(e) {
    const r = canvas.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return;
    const sx = ((e.clientX - r.left) / r.width) * CW;
    const sy = ((e.clientY - r.top) / r.height) * CH;
    targetU = clamp((sx - SPEC_X) / SPEC_W, 0, 1);
    targetV = clamp((sy - SPEC_Y) / SPEC_H, 0, 1);
  }

  // Interactive Spectrum Loupe click & drag
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    dragging = true;
    targetRadius = 35.5;
    targetNeutral = 0;
    setTargetFromPointer(e);
    const rgb = sampleSpectrumRgb(targetU, targetV, shade);
    const hex = rgbToHex(rgb[0], rgb[1], rgb[2]);
    updateReadout(rgb, hex);
    emitColorToInput(hex, false);
    canvas.setPointerCapture(e.pointerId);
    wake();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    setTargetFromPointer(e);
    wake();
  });
  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    targetRadius = 33;
    const rgb = sampleSpectrumRgb(targetU, targetV, shade);
    const hex = rgbToHex(rgb[0], rgb[1], rgb[2]);
    updateReadout(rgb, hex);
    emitColorToInput(hex, true);
    wake();
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  // Top Preset Swatches click (保留上面的预选颜色!)
  presetsEl.addEventListener('click', (e) => {
    const btn = e.target instanceof Element ? e.target.closest('.lg-cp-sw') : null;
    if (!btn) return;
    const hex = btn.dataset.hex;
    const rgb = hexToRgb(hex);
    if (!rgb) return;
    const loc = locateColorOnSpectrum(rgb);
    shade = loc.shade;
    shadeInput.value = String(Math.round(shade * 100));
    syncShadeTrackFill();
    rebuildBackdrop(true);
    targetU = loc.u;
    targetV = loc.v;
    targetNeutral = loc.neutral ? 1 : 0;
    updateReadout(rgb, hex);
    emitColorToInput(hex, true);
    wake();
  });

  // Editable #HEX input
  hexInput.addEventListener('change', () => {
    const rgb = hexToRgb(hexInput.value);
    if (!rgb) {
      hexInput.value = curHex;
      return;
    }
    const hex = rgbToHex(rgb[0], rgb[1], rgb[2]);
    const loc = locateColorOnSpectrum(rgb);
    shade = loc.shade;
    shadeInput.value = String(Math.round(shade * 100));
    syncShadeTrackFill();
    rebuildBackdrop(true);
    targetU = loc.u;
    targetV = loc.v;
    targetNeutral = loc.neutral ? 1 : 0;
    updateReadout(rgb, hex);
    emitColorToInput(hex, true);
    wake();
  });
  hexInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') hexInput.blur();
  });

  // Shade / Brightness fine-tune rail
  shadeInput.addEventListener('input', () => {
    shade = clamp(Number(shadeInput.value) / 100, 0.15, 1.0);
    targetNeutral = 0;
    curNeutral = 0;
    syncShadeTrackFill();
    rebuildBackdrop(true);
    const rgb = sampleSpectrumRgb(targetU, targetV, shade);
    const hex = rgbToHex(rgb[0], rgb[1], rgb[2]);
    updateReadout(rgb, hex);
    emitColorToInput(hex, false);
    renderLoupe();
  });
  shadeInput.addEventListener('change', () => {
    emitColorToInput(curHex, true);
  });

  function positionPopover(anchorEl) {
    const ar = anchorEl.getBoundingClientRect();
    const popW = 316;
    const popH = 314;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    // Open cleanly to the left of right-inspector swatches, with smart viewport clamping
    let left = ar.left - popW - 14;
    if (left < 12) left = Math.min(vw - popW - 12, ar.right + 14);
    let top = ar.top - 40;
    top = clamp(top, 56, Math.max(56, vh - popH - 16));
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
  }

  function openForInput(inp, anchorEl) {
    activeInput = inp;
    const initRgb = hexToRgb(inp.value) || [193, 227, 135];
    const initHex = rgbToHex(initRgb[0], initRgb[1], initRgb[2]);
    const loc = locateColorOnSpectrum(initRgb);
    shade = loc.shade;
    shadeInput.value = String(Math.round(shade * 100));
    syncShadeTrackFill();
    curU = targetU = loc.u;
    curV = targetV = loc.v;
    curRadius = targetRadius = 33;
    curNeutral = targetNeutral = loc.neutral ? 1 : 0;
    updateReadout(initRgb, initHex);

    pop.classList.remove('hidden');
    isOpen = true;
    positionPopover(anchorEl || inp);
    rebuildBackdrop(true);
    renderLoupe();
  }

  function closePopover() {
    if (!isOpen) return;
    isOpen = false;
    dragging = false;
    activeInput = null;
    pop.classList.add('hidden');
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  // Intercept any <input type="color"> click in capture phase (prevents native OS dialog while keeping app undo/click listeners!)
  document.addEventListener('click', (e) => {
    if (!(e.target instanceof Element)) return;
    if (pop.contains(e.target) || e.target.closest('#btnTheme')) return;

    const colorInp = e.target.matches('input[type="color"]')
      ? e.target
      : e.target.closest('label')?.querySelector('input[type="color"]');
    if (colorInp) {
      e.preventDefault();
      if (isOpen && activeInput === colorInp) {
        closePopover();
        return;
      }
      const anchor = colorInp.closest('label') || colorInp;
      // Trigger app history hook cleanly if click hit the <label> instead of the <input>
      openForInput(colorInp, anchor);
      return;
    }

    if (isOpen) closePopover();
  }, true);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen) closePopover();
  });

  new MutationObserver(() => {
    if (isOpen) {
      rebuildBackdrop(true);
      renderLoupe();
    }
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  window.__lgSpectrumPicker = {
    webglReady,
    isOpen: () => isOpen,
    getColor: () => ({ hex: curHex, rgb: curRgb, u: curU, v: curV, shade }),
    openFirst() {
      const inp = document.querySelector('#paletteList input[type="color"], #colInpBgColor');
      if (inp) openForInput(inp, inp.closest('label') || inp);
      return Boolean(inp);
    },
    close: closePopover,
  };
}
