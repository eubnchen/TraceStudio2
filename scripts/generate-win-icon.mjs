#!/usr/bin/env node
/**
 * 从 1024×1024 PNG 主图标生成标准多尺寸 Windows .ico（16 / 24 / 32 / 48 / 64 / 128 / 256）。
 * 用法：node scripts/generate-win-icon.mjs <icon_1024.png> <AppIcon.ico>
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [srcPng, outIco] = process.argv.slice(2);
if (!srcPng || !outIco) {
  console.error('用法: node scripts/generate-win-icon.mjs <icon_1024.png> <AppIcon.ico>');
  process.exit(1);
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tracestudio-ico-'));
try {
  const croppedPng = path.join(tmpDir, 'base_900.png');
  execFileSync('sips', ['-c', '900', '900', srcPng, '--out', croppedPng], { stdio: 'ignore' });

  const sizes = [16, 24, 32, 48, 64, 128, 256];
  const frames = sizes.map((sz) => {
    const p = path.join(tmpDir, `icon_${sz}.png`);
    execFileSync('sips', ['-z', String(sz), String(sz), croppedPng, '--out', p], { stdio: 'ignore' });
    return { size: sz, data: fs.readFileSync(p) };
  });

  const headerSize = 6;
  const dirEntrySize = 16;
  let offset = headerSize + frames.length * dirEntrySize;

  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(frames.length, 4);

  const dirEntries = frames.map((f) => {
    const entry = Buffer.alloc(dirEntrySize);
    entry.writeUInt8(f.size >= 256 ? 0 : f.size, 0);
    entry.writeUInt8(f.size >= 256 ? 0 : f.size, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(f.data.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += f.data.length;
    return entry;
  });

  fs.mkdirSync(path.dirname(path.resolve(outIco)), { recursive: true });
  fs.writeFileSync(outIco, Buffer.concat([header, ...dirEntries, ...frames.map((f) => f.data)]));
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
