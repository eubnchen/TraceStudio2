// 内置 2 张真实光栅示例图（现场用 Canvas 2D 生成带轻微扫描感/抗锯齿的 PNG，开箱即测 VTracer 1.0）

export function createRoasterySamplePng() {
  const w = 840;
  const h = 790;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // 轻微暖白纸底
  ctx.fillStyle = '#f3efe5';
  ctx.fillRect(0, 0, w, h);

  const cx = w / 2;
  const cy = 360;

  // 外圈深炭
  ctx.fillStyle = '#2e2d2a';
  ctx.beginPath();
  ctx.arc(cx, cy, 260, 0, Math.PI * 2);
  ctx.fill();

  // 内白环
  ctx.fillStyle = '#f3efe5';
  ctx.beginPath();
  ctx.arc(cx, cy, 236, 0, Math.PI * 2);
  ctx.fill();

  // 内描边圆
  ctx.fillStyle = '#f8f5ec';
  ctx.strokeStyle = '#2e2d2a';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, 212, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 裁切内部景观
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 202, 0, Math.PI * 2);
  ctx.clip();

  // 天空底
  ctx.fillStyle = '#f4eee0';
  ctx.fillRect(cx - 210, cy - 210, 420, 420);

  // 琥珀太阳
  ctx.fillStyle = '#ecb22e';
  ctx.beginPath();
  ctx.arc(cx + 58, cy - 48, 82, 0, Math.PI * 2);
  ctx.fill();

  // 远山（Apple Studio Blue）
  ctx.fillStyle = '#2563eb';
  ctx.beginPath();
  ctx.moveTo(cx - 220, cy + 78);
  ctx.lineTo(cx - 108, cy - 68);
  ctx.lineTo(cx - 18, cy + 28);
  ctx.lineTo(cx + 88, cy - 92);
  ctx.lineTo(cx + 225, cy + 72);
  ctx.lineTo(cx + 225, cy + 220);
  ctx.lineTo(cx - 220, cy + 220);
  ctx.closePath();
  ctx.fill();

  // 远山雪顶
  ctx.fillStyle = '#f8f5ec';
  ctx.beginPath();
  ctx.moveTo(cx + 88, cy - 92);
  ctx.lineTo(cx + 62, cy - 60);
  ctx.lineTo(cx + 80, cy - 66);
  ctx.lineTo(cx + 96, cy - 54);
  ctx.lineTo(cx + 114, cy - 62);
  ctx.closePath();
  ctx.fill();

  // 近山（深炭）
  ctx.fillStyle = '#2e2d2a';
  ctx.beginPath();
  ctx.moveTo(cx - 220, cy + 132);
  ctx.lineTo(cx - 132, cy + 4);
  ctx.lineTo(cx - 56, cy + 80);
  ctx.lineTo(cx + 22, cy - 34);
  ctx.lineTo(cx + 118, cy + 90);
  ctx.lineTo(cx + 168, cy + 44);
  ctx.lineTo(cx + 225, cy + 124);
  ctx.lineTo(cx + 225, cy + 220);
  ctx.lineTo(cx - 220, cy + 220);
  ctx.closePath();
  ctx.fill();

  // 近山雪顶
  ctx.fillStyle = '#f8f5ec';
  ctx.beginPath();
  ctx.moveTo(cx + 22, cy - 34);
  ctx.lineTo(cx - 8, cy + 10);
  ctx.lineTo(cx + 14, cy + 2);
  ctx.lineTo(cx + 32, cy + 18);
  ctx.lineTo(cx + 52, cy + 4);
  ctx.closePath();
  ctx.fill();

  // 朱红山谷波浪
  ctx.fillStyle = '#df4a38';
  ctx.beginPath();
  ctx.moveTo(cx - 220, cy + 112);
  ctx.bezierCurveTo(cx - 135, cy + 78, cx - 50, cy + 142, cx + 28, cy + 112);
  ctx.bezierCurveTo(cx + 105, cy + 82, cx + 165, cy + 130, cx + 225, cy + 104);
  ctx.lineTo(cx + 225, cy + 220);
  ctx.lineTo(cx - 220, cy + 220);
  ctx.closePath();
  ctx.fill();

  // 底部深炭弧
  ctx.fillStyle = '#2e2d2a';
  ctx.fillRect(cx - 220, cy + 148, 440, 80);
  ctx.restore();

  // 咖啡豆图标
  ctx.save();
  ctx.translate(cx - 56, cy - 104);
  ctx.rotate(-0.42);
  ctx.fillStyle = '#2e2d2a';
  ctx.beginPath();
  ctx.ellipse(0, 0, 18, 24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f4eee0';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, -21);
  ctx.bezierCurveTo(8, -7, -8, 7, 0, 21);
  ctx.stroke();
  ctx.restore();

  // 四角星芒
  ctx.save();
  ctx.translate(cx + 146, cy - 8);
  ctx.fillStyle = '#2e2d2a';
  ctx.beginPath();
  ctx.moveTo(0, -17);
  ctx.lineTo(4.5, -4.5);
  ctx.lineTo(17, 0);
  ctx.lineTo(4.5, 4.5);
  ctx.lineTo(0, 17);
  ctx.lineTo(-4.5, 4.5);
  ctx.lineTo(-17, 0);
  ctx.lineTo(-4.5, -4.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 横跨朱红缎带尾翼
  ctx.fillStyle = '#a82d1f';
  ctx.beginPath();
  ctx.moveTo(cx - 296, cy + 52);
  ctx.lineTo(cx - 244, cy + 52);
  ctx.lineTo(cx - 244, cy + 126);
  ctx.lineTo(cx - 296, cy + 126);
  ctx.lineTo(cx - 274, cy + 89);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cx + 296, cy + 52);
  ctx.lineTo(cx + 244, cy + 52);
  ctx.lineTo(cx + 244, cy + 126);
  ctx.lineTo(cx + 296, cy + 126);
  ctx.lineTo(cx + 274, cy + 89);
  ctx.closePath();
  ctx.fill();

  // 缎带主体
  roundRect(ctx, cx - 254, cy + 40, 508, 76, 12);
  ctx.fillStyle = '#df4a38';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#2e2d2a';
  ctx.stroke();

  // 缎带粗体文字
  ctx.fillStyle = '#f8f5ec';
  ctx.font = '800 42px "PingFang SC", -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('山 野 烘 焙', cx, cy + 79);

  // 底部年份
  ctx.font = '700 18px "SF Mono", Menlo, monospace';
  ctx.fillText('EST · 1978', cx, cy + 180);

  // 底部条形标牌
  roundRect(ctx, cx - 216, 668, 432, 50, 10);
  ctx.fillStyle = '#2e2d2a';
  ctx.fill();
  ctx.fillStyle = '#f8f5ec';
  ctx.font = '700 20px "PingFang SC", -apple-system, sans-serif';
  ctx.fillText('ROASTERY · 云南保山 · 250G', cx, 694);

  // 加一点点真实扫描细碎噪点（测试 filter_speckle）
  ctx.fillStyle = '#b9b2a4';
  const dots = [[102, 122], [728, 152], [116, 610], [742, 628], [210, 74], [640, 78]];
  for (const [dx, dy] of dots) {
    ctx.fillRect(dx, dy, 2, 2);
  }

  const dataUrl = canvas.toDataURL('image/png');
  return {
    name: '山野烘焙_徽章示例.png',
    mime: 'image/png',
    width: w,
    height: h,
    dataUrl,
    base64: dataUrl.split(',')[1],
    size: Math.round((dataUrl.length * 3) / 4),
    recommendedPreset: 'logo',
  };
}

export function createSealScanSamplePng() {
  const w = 720;
  const h = 720;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // 模拟光线不均的纸面拍照渐变（用来直观体现 Bradley–Roth 自适应阈值威力）
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#cdc6b8');
  grad.addColorStop(0.55, '#ede8dc');
  grad.addColorStop(1, '#f8f6f0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const cx = w / 2;
  const cy = h / 2;

  ctx.strokeStyle = '#262421';
  ctx.fillStyle = '#262421';
  ctx.lineWidth = 18;
  roundRect(ctx, 130, 130, 460, 460, 46);
  ctx.stroke();

  ctx.lineWidth = 6;
  roundRect(ctx, 162, 162, 396, 396, 28);
  ctx.stroke();

  // 中央几何印章图形（十字 + 植物叶 + 汉字）
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy - 36, 98, 0, Math.PI * 2);
  ctx.stroke();

  // 叶片曲线
  ctx.beginPath();
  ctx.moveTo(cx, cy + 44);
  ctx.lineTo(cx, cy - 102);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx, cy - 12);
  ctx.bezierCurveTo(cx - 64, cy - 22, cx - 68, cy - 78, cx - 22, cy - 92);
  ctx.bezierCurveTo(cx - 2, cy - 70, cx, cy - 42, cx, cy - 12);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cx, cy - 34);
  ctx.bezierCurveTo(cx + 62, cy - 44, cx + 66, cy - 96, cx + 22, cy - 108);
  ctx.bezierCurveTo(cx + 2, cy - 88, cx, cy - 60, cx, cy - 34);
  ctx.fill();

  ctx.font = '800 58px "PingFang SC", -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('轻 绘 印 造', cx, cy + 128);

  const dataUrl = canvas.toDataURL('image/png');
  return {
    name: '印章拍照_不均光示例.png',
    mime: 'image/png',
    width: w,
    height: h,
    dataUrl,
    base64: dataUrl.split(',')[1],
    size: Math.round((dataUrl.length * 3) / 4),
    recommendedPreset: 'scan',
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
