import AppKit
import CoreGraphics
import Foundation

// 生成 1024x1024 工业键帽风「描摹工作台 TraceStudio」macOS 应用图标
let outPath = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "icon_1024.png"
let size = 1024
let cs = CGColorSpace(name: CGColorSpace.sRGB)!

guard let ctx = CGContext(
    data: nil,
    width: size,
    height: size,
    bitsPerComponent: 8,
    bytesPerRow: 0,
    space: cs,
    bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
) else {
    fatalError("Failed to create bitmap context")
}

func color(_ hex: UInt32, _ a: CGFloat = 1.0) -> CGColor {
    let r = CGFloat((hex >> 16) & 0xFF) / 255.0
    let g = CGFloat((hex >> 8) & 0xFF) / 255.0
    let b = CGFloat(hex & 0xFF) / 255.0
    return CGColor(colorSpace: cs, components: [r, g, b, a])!
}

func roundedRectPath(_ rect: CGRect, radius: CGFloat) -> CGPath {
    CGPath(roundedRect: rect, cornerWidth: radius, cornerHeight: radius, transform: nil)
}

ctx.setAllowsAntialiasing(true)
ctx.setShouldAntialias(true)

// 1. 外壳圆角矩形（留 macOS 图标安全边距）
let shellRect = CGRect(x: 92, y: 92, width: 840, height: 840)
let shellPath = roundedRectPath(shellRect, radius: 192)

ctx.saveGState()
ctx.setShadow(offset: CGSize(width: 0, height: -18), blur: 36, color: color(0x1f1c18, 0.28))
ctx.addPath(shellPath)
ctx.setFillColor(color(0xd8d4cc))
ctx.fillPath()
ctx.restoreGState()

// 外壳暖灰渐变
ctx.saveGState()
ctx.addPath(shellPath)
ctx.clip()
let shellGrad = CGGradient(
    colorsSpace: cs,
    colors: [color(0xe7e5df), color(0xd1cdc4)] as CFArray,
    locations: [0.0, 1.0]
)!
ctx.drawLinearGradient(shellGrad, start: CGPoint(x: 512, y: 932), end: CGPoint(x: 512, y: 92), options: [])

// 外壳内高光边
ctx.addPath(roundedRectPath(shellRect.insetBy(dx: 3, dy: 3), radius: 189))
ctx.setStrokeColor(color(0xffffff, 0.65))
ctx.setLineWidth(6)
ctx.strokePath()
ctx.restoreGState()

// 2. 键帽侧壁（物理下唇立体感）
let lipRect = CGRect(x: 162, y: 156, width: 700, height: 690)
let lipPath = roundedRectPath(lipRect, radius: 146)
ctx.saveGState()
ctx.setShadow(offset: CGSize(width: 0, height: -18), blur: 28, color: color(0x3a3228, 0.24))
ctx.addPath(lipPath)
ctx.setFillColor(color(0xbcb7ad))
ctx.fillPath()
ctx.restoreGState()

// 3. 哑光 PBT 暖白键帽顶面
let capRect = CGRect(x: 162, y: 204, width: 700, height: 658)
let capPath = roundedRectPath(capRect, radius: 142)
ctx.saveGState()
ctx.addPath(capPath)
ctx.clip()
let capGrad = CGGradient(
    colorsSpace: cs,
    colors: [color(0xfcfbf8), color(0xeeece6)] as CFArray,
    locations: [0.0, 1.0]
)!
ctx.drawLinearGradient(capGrad, start: CGPoint(x: 512, y: 862), end: CGPoint(x: 512, y: 204), options: [])

// 顶部白色高光脊
ctx.addPath(roundedRectPath(capRect.insetBy(dx: 4, dy: 4), radius: 138))
ctx.setStrokeColor(color(0xffffff, 0.94))
ctx.setLineWidth(8)
ctx.strokePath()
ctx.restoreGState()

// 4. 右上角深靛蓝微 LED 指示灯（TraceStudio2 标志色 #0C006E）
let ledCenter = CGPoint(x: 752, y: 748)
ctx.saveGState()
ctx.setShadow(offset: .zero, blur: 28, color: color(0x0c006e, 0.85))
ctx.setFillColor(color(0x0c006e))
ctx.fillEllipse(in: CGRect(x: ledCenter.x - 24, y: ledCenter.y - 24, width: 48, height: 48))
ctx.restoreGState()
ctx.setFillColor(color(0x9c96ff, 0.9))
ctx.fillEllipse(in: CGRect(x: ledCenter.x - 10, y: ledCenter.y + 2, width: 16, height: 16))

// 5. 左上角丝印等宽键标 "TR"
let nsCtx = NSGraphicsContext(cgContext: ctx, flipped: false)
NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = nsCtx
let legendAttrs: [NSAttributedString.Key: Any] = [
    .font: NSFont.monospacedSystemFont(ofSize: 54, weight: .bold),
    .foregroundColor: NSColor(srgbRed: 0.56, green: 0.54, blue: 0.50, alpha: 0.92),
]
NSAttributedString(string: "TRACE", attributes: legendAttrs).draw(at: CGPoint(x: 236, y: 724))
NSGraphicsContext.restoreGraphicsState()

// 6. 中央核心图形：左像素锯齿块 → 中轴分割 → 右丝滑贝塞尔曲线与锚点
// 左侧像素阶梯（象征 Bitmap 原图）
let pxSize: CGFloat = 52
let pxOriginX: CGFloat = 258
let pxOriginY: CGFloat = 326
let pixels: [(Int, Int, UInt32)] = [
    (0, 0, 0x2e2d2b), (1, 0, 0x2e2d2b), (2, 0, 0x0c006e), (3, 0, 0x0c006e),
    (1, 1, 0x2e2d2b), (2, 1, 0x2e2d2b), (3, 1, 0x0c006e),
    (2, 2, 0x2e2d2b), (3, 2, 0x2e2d2b),
    (3, 3, 0x2e2d2b),
    (0, 1, 0xb8b2a6), (1, 2, 0xc9c3b8), (2, 3, 0xd4cfc5),
    (2, 4, 0xecb22e), (3, 4, 0xecb22e), (3, 5, 0xecb22e),
]
for (gx, gy, hex) in pixels {
    let r = CGRect(x: pxOriginX + CGFloat(gx) * pxSize, y: pxOriginY + CGFloat(gy) * pxSize, width: pxSize - 3, height: pxSize - 3)
    ctx.setFillColor(color(hex))
    ctx.addPath(roundedRectPath(r, radius: 6))
    ctx.fillPath()
}

// 右侧光滑矢量山峰 + 琥珀太阳
ctx.saveGState()
let rightClip = roundedRectPath(CGRect(x: 472, y: 326, width: 292, height: 320), radius: 22)
ctx.addPath(rightClip)
ctx.clip()

// 琥珀太阳
ctx.setFillColor(color(0xecb22e))
ctx.fillEllipse(in: CGRect(x: 560, y: 470, width: 170, height: 170))

// 深靛蓝矢量平滑坡
let vecPath = CGMutablePath()
vecPath.move(to: CGPoint(x: 468, y: 530))
vecPath.addCurve(to: CGPoint(x: 770, y: 330), control1: CGPoint(x: 580, y: 540), control2: CGPoint(x: 684, y: 440))
vecPath.addLine(to: CGPoint(x: 770, y: 318))
vecPath.addLine(to: CGPoint(x: 468, y: 318))
vecPath.closeSubpath()
ctx.addPath(vecPath)
ctx.setFillColor(color(0x0c006e))
ctx.fillPath()

// 深炭矢量前景曲线
let darkPath = CGMutablePath()
darkPath.move(to: CGPoint(x: 468, y: 460))
darkPath.addCurve(to: CGPoint(x: 690, y: 318), control1: CGPoint(x: 545, y: 465), control2: CGPoint(x: 625, y: 392))
darkPath.addLine(to: CGPoint(x: 468, y: 318))
darkPath.closeSubpath()
ctx.addPath(darkPath)
ctx.setFillColor(color(0x2e2d2b))
ctx.fillPath()
ctx.restoreGState()

// 光滑贝塞尔高亮描边 + 手柄 + 锚点
let bez = CGMutablePath()
bez.move(to: CGPoint(x: 472, y: 530))
bez.addCurve(to: CGPoint(x: 752, y: 344), control1: CGPoint(x: 580, y: 540), control2: CGPoint(x: 678, y: 448))
ctx.addPath(bez)
ctx.setStrokeColor(color(0xdf4a38))
ctx.setLineWidth(14)
ctx.setLineCap(.round)
ctx.strokePath()

// 手柄线
ctx.setStrokeColor(color(0x2e2d2b, 0.72))
ctx.setLineWidth(7)
ctx.move(to: CGPoint(x: 540, y: 525))
ctx.addLine(to: CGPoint(x: 716, y: 492))
ctx.strokePath()
ctx.setFillColor(color(0xecb22e))
ctx.fillEllipse(in: CGRect(x: 700, y: 476, width: 32, height: 32))
ctx.setStrokeColor(color(0x2e2d2b))
ctx.setLineWidth(6)
ctx.strokeEllipse(in: CGRect(x: 700, y: 476, width: 32, height: 32))

// 中央 A/B 分割线
ctx.setFillColor(color(0x2a2a29))
ctx.addPath(roundedRectPath(CGRect(x: 466, y: 304, width: 12, height: 362), radius: 6))
ctx.fillPath()

// 中央方形角点锚点
let anchorRect = CGRect(x: 450, y: 508, width: 44, height: 44)
ctx.setFillColor(color(0xffffff))
ctx.addPath(roundedRectPath(anchorRect, radius: 10))
ctx.fillPath()
ctx.setStrokeColor(color(0xdf4a38))
ctx.setLineWidth(10)
ctx.addPath(roundedRectPath(anchorRect, radius: 10))
ctx.strokePath()

// 7. 底部三色 Braun 微指示条
let bars: [(CGFloat, UInt32)] = [(266, 0x0c006e), (324, 0xecb22e), (382, 0xdf4a38)]
for (bx, hex) in bars {
    ctx.setFillColor(color(hex))
    ctx.addPath(roundedRectPath(CGRect(x: bx, y: 248, width: 42, height: 14), radius: 7))
    ctx.fillPath()
}

guard let cgImg = ctx.makeImage() else { fatalError("Failed to make image") }
let rep = NSBitmapImageRep(cgImage: cgImg)
guard let png = rep.representation(using: .png, properties: [:]) else { fatalError("Failed to encode PNG") }
try png.write(to: URL(fileURLWithPath: outPath))
print("Generated icon: \(outPath)")
