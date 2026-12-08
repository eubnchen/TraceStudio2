#!/usr/bin/env zsh
# 一键打包 macOS 原生轻量版「描摹工作台 TraceStudio.app」(Apple Silicon arm64)
set -euo pipefail

REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
PROJECT_HOME="$(cd "$REPO_DIR/.." && pwd)"
SHELL_DIR="$REPO_DIR/shells/macos"
VTRACER_BIN="$REPO_DIR/bin/vtracer"

VERSION="1.0.0"
BUILD_NO="1"
APP_NAME="描摹工作台 TraceStudio"
EXEC_NAME="TraceStudio"
OUT_DIR="$PROJECT_HOME/发布/v$VERSION"
APP_BUNDLE="$OUT_DIR/$APP_NAME.app"

if [[ ! -x "$VTRACER_BIN" ]]; then
  echo "缺少 $VTRACER_BIN，请先下载 VTracer 1.0.0 macOS arm64 可执行文件。" >&2
  exit 1
fi

BUILD_TMP="$(mktemp -d "${TMPDIR:-/tmp}/tracestudio_build.XXXXXX")"
trap 'rm -rf "$BUILD_TMP"' EXIT
STAGE_APP="$BUILD_TMP/$APP_NAME.app"

echo "==> 构建 $APP_NAME v$VERSION (Build $BUILD_NO)"

echo "==> [1/4] 生成工业键帽风 AppIcon.icns..."
ICONSET="$BUILD_TMP/AppIcon.iconset"
mkdir -p "$ICONSET"
swift "$SHELL_DIR/generate_icon.swift" "$BUILD_TMP/icon_1024.png" >/dev/null
for sz in 16 32 128 256 512; do
  sips -z $sz $sz "$BUILD_TMP/icon_1024.png" --out "$ICONSET/icon_${sz}x${sz}.png" >/dev/null
  sz2=$((sz * 2))
  sips -z $sz2 $sz2 "$BUILD_TMP/icon_1024.png" --out "$ICONSET/icon_${sz}x${sz}@2x.png" >/dev/null
done
iconutil -c icns "$ICONSET" -o "$BUILD_TMP/AppIcon.icns"

echo "==> [2/4] 编译 Swift 原生壳 (arm64-apple-macos13.0)..."
mkdir -p "$STAGE_APP/Contents/MacOS"
mkdir -p "$STAGE_APP/Contents/Resources/web"
mkdir -p "$STAGE_APP/Contents/Resources/bin"

swiftc -O -swift-version 5 \
  -target arm64-apple-macos13.0 \
  -framework AppKit \
  -framework ImageIO \
  -framework WebKit \
  -framework UniformTypeIdentifiers \
  "$SHELL_DIR/TraceStudioApp.swift" \
  -o "$STAGE_APP/Contents/MacOS/$EXEC_NAME"

echo "==> [3/4] 装配前端资源与 VTracer 1.0.0 内核..."
cp -X "$BUILD_TMP/AppIcon.icns" "$STAGE_APP/Contents/Resources/AppIcon.icns"
cp -RX "$REPO_DIR/src/"* "$STAGE_APP/Contents/Resources/web/"
cp -X "$VTRACER_BIN" "$STAGE_APP/Contents/Resources/bin/vtracer"
chmod +x "$STAGE_APP/Contents/Resources/bin/vtracer"

cat > "$STAGE_APP/Contents/Info.plist" << EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>zh_CN</string>
  <key>CFBundleDisplayName</key>
  <string>描摹工作台 TraceStudio</string>
  <key>CFBundleExecutable</key>
  <string>$EXEC_NAME</string>
  <key>CFBundleIconFile</key>
  <string>AppIcon</string>
  <key>CFBundleIdentifier</key>
  <string>com.studio.tracestudio.mac</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>描摹工作台</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>$VERSION</string>
  <key>CFBundleVersion</key>
  <string>$BUILD_NO</string>
  <key>LSMinimumSystemVersion</key>
  <string>13.0</string>
  <key>NSHighResolutionCapable</key>
  <true/>
  <key>NSSupportsAutomaticGraphicsSwitching</key>
  <true/>
  <key>CFBundleDocumentTypes</key>
  <array>
    <dict>
      <key>CFBundleTypeName</key>
      <string>Raster Image</string>
      <key>CFBundleTypeRole</key>
      <string>Viewer</string>
      <key>LSItemContentTypes</key>
      <array>
        <string>public.png</string>
        <string>public.jpeg</string>
        <string>org.webmproject.webp</string>
        <string>com.compuserve.gif</string>
        <string>com.microsoft.bmp</string>
        <string>public.tiff</string>
      </array>
    </dict>
  </array>
</dict>
</plist>
EOF

echo "==> [4/4] 清理扩展属性并执行本地 Ad-Hoc 签名..."
xattr -cr "$STAGE_APP" 2>/dev/null || true
codesign --force --sign - "$STAGE_APP/Contents/Resources/bin/vtracer"
codesign --force --deep --sign - "$STAGE_APP"

mkdir -p "$OUT_DIR"
rm -rf "$APP_BUNDLE"
cp -R "$STAGE_APP" "$APP_BUNDLE"

echo "==> 打包完成：$APP_BUNDLE"
du -sh "$APP_BUNDLE"
