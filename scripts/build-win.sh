#!/usr/bin/env zsh
# 一键交叉编译 Windows 10 / 11 64位便携免安装版（C# + WebView2 + VTracer 1.0.0）
# 输出：发布/v<version>/Windows/描摹工作台 TraceStudio/ 与同名 .zip 压缩包（UTF-8 文件名标记）
set -euo pipefail

export PATH="$HOME/.local/opt/node/bin:$HOME/.dotnet:$PATH"
export DOTNET_CLI_TELEMETRY_OPTOUT=1
export DOTNET_NOLOGO=1

REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
PROJECT_HOME="$(cd "$REPO_DIR/.." && pwd)"
WIN_SHELL_DIR="$REPO_DIR/shells/windows"
MAC_SHELL_DIR="$REPO_DIR/shells/macos"
VTRACER_EXE="$REPO_DIR/bin/vtracer.exe"
WV2_VERSION="1.0.4370.26"

VERSION="$(python3 -c "import json; print(json.load(open('$REPO_DIR/version.json'))['version'])")"
BUILD_NO="$(python3 -c "import json; print(json.load(open('$REPO_DIR/version.json'))['build'])")"
APP_FOLDER_NAME="描摹工作台 TraceStudio2"
OUT_ROOT="${OUT_DIR_OVERRIDE:-$PROJECT_HOME/发布/v$VERSION/Windows}"
APP_OUT="$OUT_ROOT/$APP_FOLDER_NAME"
ZIP_OUT="$OUT_ROOT/${ZIP_NAME_OVERRIDE:-TraceStudio2-v${VERSION}-win-x64.zip}"
BUILD_TMP="$REPO_DIR/.winbuild"
STAGE_OUT="$BUILD_TMP/stage/$APP_FOLDER_NAME"

if [[ ! -f "$VTRACER_EXE" ]]; then
  echo "缺少 $VTRACER_EXE，请先运行 zsh scripts/fetch-vtracer.sh 下载 VTracer 1.0.0 引擎。" >&2
  exit 1
fi

trap 'rm -rf "$BUILD_TMP"' EXIT
rm -rf "$BUILD_TMP"
mkdir -p "$STAGE_OUT/web" "$STAGE_OUT/bin"

echo "==> 构建 $APP_FOLDER_NAME Windows 64位便携版 v$VERSION (Build $BUILD_NO)"

echo "==> [1/4] 生成 Windows 多尺寸图标 (AppIcon.ico)..."
swift "$MAC_SHELL_DIR/generate_icon.swift" "$BUILD_TMP/icon_1024.png" >/dev/null
node "$REPO_DIR/scripts/generate-win-icon.mjs" "$BUILD_TMP/icon_1024.png" "$WIN_SHELL_DIR/AppIcon.ico"

echo "==> [2/4] 交叉编译 Windows 64位原生外壳 (TraceStudio2.exe)..."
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

echo "==> [3/4] 装配前端资源、WebView2Loader.dll ($WV2_VERSION) 与 VTracer 1.0.0 引擎..."
cp "$BUILD_TMP/publish/TraceStudio2.exe" "$STAGE_OUT/TraceStudio2.exe"
cp "$VTRACER_EXE" "$STAGE_OUT/bin/vtracer.exe"
if [[ -f "$REPO_DIR/bin/vectorfree-cli.exe" ]]; then
  cp "$REPO_DIR/bin/vectorfree-cli.exe" "$STAGE_OUT/bin/vectorfree-cli.exe"
fi
if [[ -d "$REPO_DIR/licenses/vectorfree" ]]; then
  mkdir -p "$STAGE_OUT/licenses/vectorfree"
  cp -R "$REPO_DIR/licenses/vectorfree/"* "$STAGE_OUT/licenses/vectorfree/"
fi
cp "$REPO_DIR/THIRD_PARTY_NOTICES.md" "$STAGE_OUT/THIRD_PARTY_NOTICES.md"

LOADER_SRC="$HOME/.nuget/packages/microsoft.web.webview2/$WV2_VERSION/runtimes/win-x64/native/WebView2Loader.dll"
if [[ ! -f "$LOADER_SRC" ]]; then
  echo "缺少精确版本的 WebView2Loader.dll: $LOADER_SRC" >&2
  exit 1
fi
cp "$LOADER_SRC" "$STAGE_OUT/WebView2Loader.dll"

cp -R "$REPO_DIR/src/"* "$STAGE_OUT/web/"
find "$STAGE_OUT/web" -name ".DS_Store" -delete 2>/dev/null || true

# 带 UTF-8 BOM + CRLF 换行的使用说明，兼容旧版 Windows 记事本
python3 - "$STAGE_OUT/使用说明.txt" "$VERSION" <<'PYEOF'
import sys
out_path, ver = sys.argv[1], sys.argv[2]
text = f"""描摹工作台 TraceStudio2 v{ver} · Windows 64位便携免安装版
==========================================================

1. 运行方式：
   解压完整文件夹后，双击「TraceStudio2.exe」即可使用（支持 Windows 10 / 11 64位）。
   * Windows 11 已自带 WebView2；若 Windows 10 提示缺少 WebView2，按弹窗提示安装微软官方 Evergreen 运行时即可。

2. 请保持目录完整：
   请勿单独把 TraceStudio2.exe 拖出目录（需与 WebView2Loader.dll、bin 引擎目录、web 文件夹同级）。
   如需桌面图标，请右键 TraceStudio2.exe →「发送到 → 桌面快捷方式」。

3. 常用快捷键：
   - Ctrl+1 / Ctrl+2 / Ctrl+3：切换「图片描摹」「自由拼图」「防伪制作」三大工作台
   - Ctrl+O：打开图片   |   Ctrl+V：直接粘贴微信/QQ/浏览器图片
   - Ctrl+S：导出文件   |   Ctrl+Z / Ctrl+Y：上一步 / 下一步
   - F5：重新描摹       |   W：开关移除背景   |   1~6：切换视图（默认 2 并排）
   - 自由拼图对齐：Shift 多选后按 L 左 / C 水平居中 / R 右 / T 顶 / E 垂直居中 / B 底
   - 自由拼图层级：PageUp 上一层 / PageDown 下一层（+Shift 置顶/置底）

4. 调试面板：
   命令行运行 TraceStudio2.exe --devtools 可启用 F12 开发者工具。
"""
with open(out_path, "wb") as f:
    f.write(b"\xef\xbb\xbf" + text.replace("\r\n", "\n").replace("\n", "\r\n").encode("utf-8"))
PYEOF

echo "==> [4/4] 原子发布目录并打包 UTF-8 便携压缩包 (.zip)..."
STAGE_ZIP="$BUILD_TMP/TraceStudio2-v${VERSION}-win-x64.zip"
python3 - "$BUILD_TMP/stage" "$APP_FOLDER_NAME" "$STAGE_ZIP" <<'PYEOF'
import os, sys, zipfile
root, folder, zip_path = sys.argv[1], sys.argv[2], sys.argv[3]
target = os.path.join(root, folder)
with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
    for dirpath, dirnames, filenames in os.walk(target):
        dirnames[:] = sorted(d for d in dirnames if d != "__MACOSX")
        for fn in sorted(filenames):
            if fn == ".DS_Store":
                continue
            full = os.path.join(dirpath, fn)
            rel = os.path.relpath(full, root).replace(os.sep, "/")
            zi = zipfile.ZipInfo.from_file(full, arcname=rel)
            zi.compress_type = zipfile.ZIP_DEFLATED
            zi.flag_bits |= 0x800  # UTF-8 EFS flag，防止旧版 Windows 资源管理器中文乱码
            with open(full, "rb") as src:
                zf.writestr(zi, src.read(), compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
PYEOF

rm -rf "$OUT_ROOT"
mkdir -p "$OUT_ROOT"
mv "$STAGE_OUT" "$APP_OUT"
mv "$STAGE_ZIP" "$ZIP_OUT"

echo "==> Windows 版构建完成："
echo "  · 解压目录: $APP_OUT"
echo "  · 便携压缩包: $ZIP_OUT ($(du -sh "$ZIP_OUT" | awk '{print $1}'))"
