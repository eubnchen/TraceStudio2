#!/usr/bin/env zsh
# 一键交叉编译 Windows 10 / 11 64位便携免安装版（C# + WebView2 + VTracer 1.0.0）
# 输出：发布/v1.0.0/Windows/描摹工作台 TraceStudio/ 与同名 .zip 压缩包
set -euo pipefail

export PATH="$HOME/.local/opt/node/bin:$HOME/.dotnet:$PATH"
export DOTNET_CLI_TELEMETRY_OPTOUT=1
export DOTNET_NOLOGO=1

REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
PROJECT_HOME="$(cd "$REPO_DIR/.." && pwd)"
WIN_SHELL_DIR="$REPO_DIR/shells/windows"
MAC_SHELL_DIR="$REPO_DIR/shells/macos"
VTRACER_EXE="$REPO_DIR/bin/vtracer.exe"

VERSION="1.0.0"
BUILD_NO="1"
APP_FOLDER_NAME="描摹工作台 TraceStudio"
OUT_ROOT="$PROJECT_HOME/发布/v$VERSION/Windows"
APP_OUT="$OUT_ROOT/$APP_FOLDER_NAME"
ZIP_OUT="$OUT_ROOT/TraceStudio-v${VERSION}-win-x64.zip"
BUILD_TMP="$REPO_DIR/.winbuild"

if [[ ! -f "$VTRACER_EXE" ]]; then
  echo "缺少 $VTRACER_EXE，请先下载 VTracer 1.0.0 Windows x64 (vtracer.exe)。" >&2
  exit 1
fi

trap 'rm -rf "$BUILD_TMP"' EXIT
rm -rf "$BUILD_TMP"
mkdir -p "$BUILD_TMP"

echo "==> 构建 $APP_FOLDER_NAME Windows 64位便携版 v$VERSION (Build $BUILD_NO)"

echo "==> [1/4] 生成 Windows 多尺寸图标 (AppIcon.ico)..."
swift "$MAC_SHELL_DIR/generate_icon.swift" "$BUILD_TMP/icon_1024.png" >/dev/null
node "$REPO_DIR/scripts/generate-win-icon.mjs" "$BUILD_TMP/icon_1024.png" "$WIN_SHELL_DIR/AppIcon.ico"

echo "==> [2/4] 交叉编译 Windows 64位原生外壳 (TraceStudio.exe)..."
rm -rf "$OUT_ROOT"
mkdir -p "$APP_OUT/web" "$APP_OUT/bin"

dotnet publish "$WIN_SHELL_DIR/TraceStudio.Windows.csproj" \
  -c Release \
  -r win-x64 \
  -p:PlatformTarget=x64 \
  --self-contained true \
  -p:PublishSingleFile=true \
  -p:IncludeNativeLibrariesForSelfExtract=true \
  -p:EnableCompressionInSingleFile=true \
  -p:DebugType=none \
  -p:DebugSymbols=false \
  -p:Version="$VERSION" \
  -p:InformationalVersion="$VERSION" \
  -p:FileVersion="${VERSION}.${BUILD_NO}" \
  -o "$BUILD_TMP/publish"

echo "==> [3/4] 装配前端资源、WebView2Loader.dll 与 VTracer 1.0.0 引擎..."
cp "$BUILD_TMP/publish/TraceStudio.exe" "$APP_OUT/TraceStudio.exe"
cp "$VTRACER_EXE" "$APP_OUT/bin/vtracer.exe"

LOADER_SRC="$(find "$HOME/.nuget/packages/microsoft.web.webview2" -path "*/runtimes/win-x64/native/WebView2Loader.dll" | sort -V | tail -n 1 || true)"
if [[ -n "$LOADER_SRC" && -f "$LOADER_SRC" ]]; then
  cp "$LOADER_SRC" "$APP_OUT/WebView2Loader.dll"
fi

cp -R "$REPO_DIR/src/"* "$APP_OUT/web/"

# 带 UTF-8 BOM 的使用说明，兼容 Windows 记事本
printf '\xEF\xBB\xBF' > "$APP_OUT/使用说明.txt"
cat >> "$APP_OUT/使用说明.txt" << EOF
描摹工作台 TraceStudio v$VERSION · Windows 64位便携免安装版
==========================================================

1. 运行方式：
   解压完整文件夹后，双击「TraceStudio.exe」即可使用（支持 Windows 10 / 11 64位）。
   * Windows 11 已自带 WebView2；若 Windows 10 提示缺少 WebView2，按弹窗提示安装微软官方 Evergreen 运行时即可。

2. 请保持目录完整：
   请勿单独把 TraceStudio.exe 拖出目录（需与 WebView2Loader.dll、bin\\vtracer.exe、web 文件夹同级）。
   如需桌面图标，请右键 TraceStudio.exe →「发送到 → 桌面快捷方式」。

3. 常用快捷键：
   - Ctrl+1 / Ctrl+2：切换「描摹工作台」与「自由拼图工作台」
   - Ctrl+O：打开图片   |   Ctrl+V：直接粘贴微信/QQ/浏览器图片
   - Ctrl+S：导出文件   |   Ctrl+Z / Ctrl+Y：上一步 / 下一步
   - F5：重新描摹       |   W：开关移除背景   |   1~6：切换视图（默认 2 并排）
   - 自由拼图对齐：Shift 多选后按 L 左 / C 水平居中 / R 右 / T 顶 / E 垂直居中 / B 底
   - 自由拼图层级：PageUp 上一层 / PageDown 下一层（+Shift 置顶/置底）

4. 调试面板：
   命令行运行 TraceStudio.exe --devtools 可启用 F12 开发者工具。
EOF

echo "==> [4/4] 打包便携压缩包 (.zip)..."
(
  cd "$OUT_ROOT"
  COPYFILE_DISABLE=1 zip -qry -9 "$ZIP_OUT" "$APP_FOLDER_NAME" -x "*.DS_Store" -x "__MACOSX/*"
)

echo "==> Windows 版构建完成："
echo "  · 解压目录: $APP_OUT"
echo "  · 便携压缩包: $ZIP_OUT ($(du -sh "$ZIP_OUT" | awk '{print $1}'))"
