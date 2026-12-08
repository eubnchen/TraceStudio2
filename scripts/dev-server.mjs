#!/usr/bin/env node
// 零依赖本地 Web 调试/运行服务（直接调用同目录 bin/vtracer 1.0.0）
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import dns from 'node:dns/promises';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_DIR = path.resolve(__dirname, '..');
const SRC_DIR = path.join(REPO_DIR, 'src');
const VTRACER_BIN = path.join(REPO_DIR, 'bin', process.platform === 'win32' ? 'vtracer.exe' : 'vtracer');
const PORT = Number(process.env.PORT || 4780);
const HOST = '127.0.0.1';
const MAX_REMOTE_BYTES = 40 * 1024 * 1024;
let APP_VERSION = '1.1.0';
try {
  const meta = JSON.parse(await fs.readFile(path.join(REPO_DIR, 'version.json'), 'utf8'));
  if (meta?.version) APP_VERSION = String(meta.version);
} catch {}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.tif': 'image/tiff',
  '.tiff': 'image/tiff',
  '.ico': 'image/x-icon',
};

function isPrivateIp(addr) {
  const low = addr.toLowerCase().replace(/^::ffff:/, '');
  if (net.isIPv4(low)) {
    const [a, b] = low.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
      || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  if (net.isIPv6(addr)) {
    return addr === '::' || addr === '::1' || /^(fc|fd|fe[89ab]|ff)/i.test(addr);
  }
  return true;
}

async function assertPublicUrl(u) {
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('仅支持 http/https 图片链接');
  const host = u.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) {
    throw new Error('已阻止本地或内网地址');
  }
  const addrs = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true });
  if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) {
    throw new Error('已阻止私网或保留 IP 地址');
  }
}

function detectExt(buf) {
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'png';
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  if (buf.length >= 4 && buf.toString('ascii', 0, 4) === 'GIF8') return 'gif';
  if (buf.length >= 2 && buf[0] === 0x42 && buf[1] === 0x4d) return 'bmp';
  if (buf.length >= 4 && ((buf[0] === 0x49 && buf[1] === 0x49 && buf[2] === 0x2a) || (buf[0] === 0x4d && buf[1] === 0x4d && buf[3] === 0x2a))) return 'tif';
  return 'png';
}

function buildArgs(inPath, outPath, opts = {}) {
  const args = [inPath, outPath];
  if (['color-cluster', 'bw', 'watershed'].includes(opts.clustering)) args.push('--clustering', opts.clustering);
  if (['stacked', 'cutout'].includes(opts.hierarchical)) args.push('--hierarchical', opts.hierarchical);
  if (['pixel', 'polygon', 'spline'].includes(opts.mode)) args.push('--mode', opts.mode);
  if (Number.isFinite(opts.filterSpeckle)) args.push('--filter-speckle', String(Math.max(0, Math.min(128, Math.round(opts.filterSpeckle)))));
  if (Number.isFinite(opts.colorPrecision)) args.push('--color-precision', String(Math.max(1, Math.min(8, Math.round(opts.colorPrecision)))));
  if (Number.isFinite(opts.gradientStep)) args.push('--gradient-step', String(Math.max(0, Math.min(255, Math.round(opts.gradientStep)))));
  if (Number.isFinite(opts.simplify) && opts.simplify > 0.01) args.push('--simplify', Number(opts.simplify).toFixed(2));
  if (Number.isFinite(opts.pathPrecision)) args.push('--path-precision', String(Math.max(0, Math.min(6, Math.round(opts.pathPrecision)))));
  if (Number.isFinite(opts.optimize)) args.push('--optimize', String(Math.max(0, Math.min(2, Math.round(opts.optimize)))));
  if (Number.isFinite(opts.watershedDetail)) args.push('--watershed-detail', String(Math.max(4, Math.round(opts.watershedDetail))));

  if (opts.adaptive) {
    args.push('--adaptive');
    if (Number.isFinite(opts.adaptiveWindow)) args.push('--adaptive-window', String(Math.max(0, Math.round(opts.adaptiveWindow))));
    if (Number.isFinite(opts.adaptiveT)) args.push('--adaptive-t', Number(opts.adaptiveT).toFixed(1));
  } else if (Number.isFinite(opts.threshold)) {
    args.push('--threshold', String(Math.max(0, Math.min(255, Math.round(opts.threshold)))));
  }

  if (Array.isArray(opts.palette) && opts.palette.length > 0) {
    const safe = opts.palette.filter((c) => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c));
    if (safe.length > 0) args.push('--palette', safe.join(','));
  } else if (Number.isFinite(opts.maxColors) && opts.maxColors >= 2) {
    args.push('--max-colors', String(Math.min(64, Math.round(opts.maxColors))));
  }
  return args;
}

function runVtracer(buf, options, signal = null) {
  return new Promise(async (resolve, reject) => {
    const id = crypto.randomUUID();
    const ext = detectExt(buf);
    const inPath = path.join(os.tmpdir(), `ts_dev_${id}.${ext}`);
    const outPath = path.join(os.tmpdir(), `ts_dev_${id}.svg`);
    let settled = false;
    let child = null;
    const cleanup = async () => {
      await fs.rm(inPath, { force: true }).catch(() => {});
      await fs.rm(outPath, { force: true }).catch(() => {});
    };
    const onAbort = () => {
      if (child && !child.killed) child.kill('SIGTERM');
    };
    if (signal) {
      if (signal.aborted) { reject(new Error('cancelled')); return; }
      signal.addEventListener('abort', onAbort, { once: true });
    }
    try {
      await fs.writeFile(inPath, buf);
      const t0 = performance.now();
      child = execFile(VTRACER_BIN, buildArgs(inPath, outPath, options), { timeout: 120000 }, async (err, _stdout, stderr) => {
        if (settled) return;
        settled = true;
        signal?.removeEventListener('abort', onAbort);
        const elapsedMs = Math.max(1, Math.round(performance.now() - t0));
        if (err) {
          await cleanup();
          reject(new Error(signal?.aborted ? 'cancelled' : (stderr || err.message || 'vtracer 执行失败').trim()));
          return;
        }
        try {
          const svg = await fs.readFile(outPath, 'utf8');
          await cleanup();
          resolve({ svg, elapsedMs });
        } catch (readErr) {
          await cleanup();
          reject(readErr);
        }
      });
    } catch (e) {
      signal?.removeEventListener('abort', onAbort);
      await cleanup();
      reject(e);
    }
  });
}

function readJsonBody(req, maxBytes = 64 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('图片体积超过 64 MB 限制'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('无效的 JSON 请求体'));
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (req.method === 'GET' && urlPath === '/api/info') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ platform: 'web', engine: 'VTracer 1.0', arch: process.arch, version: APP_VERSION }));
    return;
  }

  if (req.method === 'POST' && urlPath === '/api/fetch-image') {
    try {
      const body = await readJsonBody(req, 64 * 1024);
      let cur = new URL(String(body?.url || '').trim());
      let resp = null;
      for (let hop = 0; hop < 5; hop++) {
        await assertPublicUrl(cur);
        resp = await fetch(cur.toString(), {
          redirect: 'manual',
          headers: {
            'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15',
            Referer: `${cur.origin}/`,
          },
          signal: AbortSignal.timeout(12000),
        });
        if ([301, 302, 303, 307, 308].includes(resp.status) && resp.headers.get('location')) {
          cur = new URL(resp.headers.get('location'), cur);
          continue;
        }
        break;
      }
      if (!resp || !resp.ok) throw new Error(`HTTP ${resp?.status || 0}`);
      const cl = Number(resp.headers.get('content-length') || 0);
      if (cl > MAX_REMOTE_BYTES) throw new Error('图片体积超过 40 MB 限制');
      const ct = (resp.headers.get('content-type') || '').toLowerCase();
      const chunks = [];
      let total = 0;
      for await (const chunk of resp.body) {
        total += chunk.length;
        if (total > MAX_REMOTE_BYTES) throw new Error('图片体积超过 40 MB 限制');
        chunks.push(chunk);
      }
      const buf = Buffer.concat(chunks);
      if (buf.length === 0) throw new Error('图片体积无效');
      const ext = detectExt(buf);
      const isSvg = ct.includes('svg') || /^\s*(?:<\?xml[\s\S]*?)?<svg\b/i.test(buf.subarray(0, 256).toString('utf8'));
      if (!ct.startsWith('image/') && !isSvg && ext === 'png' && !(buf[0] === 0x89 && buf[1] === 0x50)) {
        throw new Error('目标链接不是图片');
      }
      const mime = isSvg ? 'image/svg+xml' : (MIME[`.${ext}`] || 'image/png');
      const base = path.basename(cur.pathname) || `网页图片.${isSvg ? 'svg' : ext}`;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ name: base, mime, size: buf.length, base64: buf.toString('base64') }));
    } catch (err) {
      const code = /阻止|仅支持/.test(err.message) ? 400 : 502;
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  if (req.method === 'POST' && urlPath === '/api/trace') {
    const ac = new AbortController();
    res.on('close', () => { if (!res.writableEnded) ac.abort(); });
    try {
      const body = await readJsonBody(req);
      if (!body?.pngBase64) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: '缺少 pngBase64' }));
        return;
      }
      const buf = Buffer.from(body.pngBase64, 'base64');
      const result = await runVtracer(buf, body.options || {}, ac.signal);
      if (!res.writableEnded) {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(result));
      }
    } catch (err) {
      if (!res.writableEnded) {
        res.writeHead(err.message === 'cancelled' ? 499 : 500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: err.message }));
      }
    }
    return;
  }

  // 静态文件
  let decodedPath = urlPath;
  try { decodedPath = decodeURIComponent(urlPath); } catch {
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }
  const rel = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
  const target = path.resolve(SRC_DIR, rel);
  if (!target.startsWith(SRC_DIR + path.sep) && target !== SRC_DIR) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  try {
    const data = await fs.readFile(target);
    const ext = path.extname(target).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('Not Found');
  }
});

server.listen(PORT, HOST, () => {
  console.log(`TraceStudio local server running at http://${HOST}:${PORT}`);
});
