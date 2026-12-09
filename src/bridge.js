// 双端统一桥接层：macOS WKWebView / Windows WebView2 原生壳 <-> 本地 Node HTTP 服务

const isMacNative = () => Boolean(window.webkit?.messageHandlers?.traceStudio);
const isWinNative = () => Boolean(window.chrome?.webview?.postMessage);
const isNativeHost = () => isMacNative() || isWinNative();

let reqSeq = 1;
const pending = new Map();

// 供 Swift 端回调：window.__traceBridgeResolve(id, ok, payload)
window.__traceBridgeResolve = (id, ok, payload) => {
  const entry = pending.get(id);
  if (!entry) return;
  pending.delete(id);
  if (ok) entry.resolve(payload);
  else entry.reject(new Error(typeof payload === 'string' ? payload : (payload?.error || '原生调用失败')));
};

// 供 Swift 端主动推送事件（如菜单快捷键、拖文件到 Dock 图标）
const eventListeners = new Set();
window.__traceBridgeEvent = (name, detail) => {
  for (const fn of eventListeners) {
    try { fn(name, detail); } catch (err) { console.error(err); }
  }
};

export function onHostEvent(fn) {
  eventListeners.add(fn);
  return () => eventListeners.delete(fn);
}

// 跨平台快捷键文案转换（Windows 自动将 ⌘/⇧/⌥/⌫/访达 映射为 Ctrl/Shift/Alt/Del/文件夹）
export function formatPlatformText(str) {
  if (!str || !isWinNative()) return str;
  return String(str)
    .replace(/⇧⌘/g, 'Ctrl+Shift+')
    .replace(/⌘/g, 'Ctrl+')
    .replace(/⇧/g, 'Shift+')
    .replace(/⌥/g, 'Alt+')
    .replace(/⌫/g, 'Del')
    .replace(/访达/g, '文件夹');
}

export function applyPlatformLabels(root = document) {
  if (!isWinNative()) return;
  for (const el of root.querySelectorAll('.hk, .ret, .kbd, .kbd-mini')) {
    if (el.childElementCount === 0 && /[⌘⇧⌥⌫]/.test(el.textContent || '')) {
      el.textContent = formatPlatformText(el.textContent);
    }
  }
  for (const el of root.querySelectorAll('[title]')) {
    const t = el.getAttribute('title');
    if (t && /[⌘⇧⌥⌫]|访达/.test(t)) el.setAttribute('title', formatPlatformText(t));
  }
}

function invokeNative(action, data = {}, timeoutMs = 150000) {
  return new Promise((resolve, reject) => {
    const id = reqSeq++;
    const timer = timeoutMs > 0
      ? setTimeout(() => {
          if (pending.delete(id)) reject(new Error(`原生操作超时 (${action})`));
        }, timeoutMs)
      : null;
    pending.set(id, {
      resolve: (v) => { if (timer) clearTimeout(timer); resolve(v); },
      reject: (e) => { if (timer) clearTimeout(timer); reject(e); },
    });
    if (isMacNative()) {
      window.webkit.messageHandlers.traceStudio.postMessage({ id, action, data });
    } else if (isWinNative()) {
      window.chrome.webview.postMessage(JSON.stringify({ id, action, data }));
    } else {
      if (timer) clearTimeout(timer);
      pending.delete(id);
      reject(new Error('未检测到原生宿主环境'));
    }
  });
}

let activeFetchController = null;

export const bridge = {
  isNative: isNativeHost,
  isMac: isMacNative,
  isWindows: isWinNative,

  notifyReady() {
    if (isNativeHost()) {
      invokeNative('hostReady', {}, 10000).catch(() => {});
    }
  },

  async getRuntimeInfo() {
    if (isNativeHost()) {
      return invokeNative('getInfo');
    }
    try {
      const res = await fetch('/api/info');
      if (res.ok) return res.json();
    } catch {}
    return { platform: 'web', engine: 'VTracer 1.0', arch: 'local' };
  },

  async syncTheme(theme) {
    if (isNativeHost()) {
      try { await invokeNative('syncTheme', { theme }); } catch {}
    }
  },

  // 执行单次描摹：pngBase64（不含 data: 前缀）+ VTracer 1.0 参数对象
  async traceImage(pngBase64, options, { cancelPrevious = true } = {}) {
    if (isNativeHost()) {
      return invokeNative('trace', { pngBase64, options, cancelPrevious });
    }
    if (cancelPrevious && activeFetchController) {
      activeFetchController.abort();
    }
    const ctrl = cancelPrevious ? new AbortController() : null;
    if (ctrl) activeFetchController = ctrl;

    try {
      const res = await fetch('/api/trace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pngBase64, options }),
        signal: ctrl?.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `描摹失败 (${res.status})`);
      }
      return data; // { svg, elapsedMs }
    } finally {
      if (ctrl && activeFetchController === ctrl) activeFetchController = null;
    }
  },

  async copySvg(svgText) {
    if (isNativeHost()) {
      return invokeNative('copySvg', { svg: svgText });
    }
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(svgText);
      return { ok: true };
    }
    const ta = document.createElement('textarea');
    ta.value = svgText;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    return { ok: true };
  },

  async copyImageBase64(pngBase64) {
    if (isNativeHost()) {
      return invokeNative('copyImage', { base64: pngBase64 });
    }
    const bin = atob(pngBase64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const blob = new Blob([bytes], { type: 'image/png' });
    if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return { ok: true };
    }
    throw new Error('当前浏览器不支持直接复制图片，请使用导出功能');
  },

  async openFilesDialog({ allowSvg = false } = {}) {
    if (isNativeHost()) {
      const res = await invokeNative('openFiles', { allowSvg });
      return res?.files || []; // [{ name, mime, base64, size }]
    }
    return null; // 交由 <input type="file"> 处理
  },

  async saveTextFile(defaultName, content, ext = 'svg') {
    if (isNativeHost()) {
      return invokeNative('saveFile', { defaultName, content, ext, isBase64: false });
    }
    const mime = ext === 'svg' ? 'image/svg+xml;charset=utf-8' : 'text/plain;charset=utf-8';
    const blob = new Blob([content], { type: mime });
    triggerDownload(blob, defaultName);
    return { saved: true, path: defaultName };
  },

  async saveBase64File(defaultName, base64, ext = 'png') {
    if (isNativeHost()) {
      return invokeNative('saveFile', { defaultName, content: base64, ext, isBase64: true });
    }
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const mime = ext === 'png'
      ? 'image/png'
      : (ext === 'jpg' || ext === 'jpeg')
        ? 'image/jpeg'
        : ext === 'webp'
          ? 'image/webp'
          : 'application/octet-stream';
    const blob = new Blob([bytes], { type: mime });
    triggerDownload(blob, defaultName);
    return { saved: true, path: defaultName, ext };
  },

  async saveMultiFormatFile(baseName, defaultExt, choices) {
    if (isNativeHost()) {
      return invokeNative('saveMultiFile', { baseName, defaultExt, choices });
    }
    const picked = choices.find((c) => c.ext === defaultExt) || choices[0];
    if (!picked) return { saved: false };
    const filename = `${baseName}.${picked.ext}`;
    if (picked.isBase64) {
      return this.saveBase64File(filename, picked.content, picked.ext);
    }
    const res = await this.saveTextFile(filename, picked.content, picked.ext);
    return res ? { ...res, ext: picked.ext } : res;
  },

  async fetchRemoteImage(url) {
    if (isWinNative()) {
      try { return await invokeNative('fetchRemoteImage', { url }); } catch { return null; }
    }
    if (isMacNative()) return null;
    const res = await fetch('/api/fetch-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });
    if (!res.ok) return null;
    return res.json();
  },

  async saveVectorPdf(defaultName, pdfPayload) {
    if (isNativeHost()) {
      return invokeNative('saveVectorPdf', { defaultName, ...pdfPayload });
    }
    throw new Error('真矢量 PDF 导出请在桌面客户端（macOS / Windows）中使用');
  },

  async saveBatchFolder(items) {
    // items: [{ filename, content }]
    if (isNativeHost()) {
      return invokeNative('saveBatch', { items });
    }
    for (const it of items) {
      const blob = new Blob([it.content], { type: 'image/svg+xml;charset=utf-8' });
      triggerDownload(blob, it.filename);
      await new Promise((r) => setTimeout(r, 120));
    }
    return { saved: true, count: items.length };
  },
};

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
