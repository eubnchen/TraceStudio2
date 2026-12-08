#!/usr/bin/env zsh
# 下载官方 visioncortex/vtracer v1.0.0（MIT / Apache-2.0）双端预编译引擎到 bin/
set -euo pipefail

REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
BIN_DIR="$REPO_DIR/bin"
TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/fetch_vtracer.XXXXXX")"
trap 'rm -rf "$TMP_DIR"' EXIT
mkdir -p "$BIN_DIR"

echo "==> 下载 VTracer 1.0.0 macOS (arm64)..."
curl -fSL "https://github.com/visioncortex/vtracer/releases/download/1.0.0/vtracer-aarch64-apple-darwin.tar.gz" -o "$TMP_DIR/mac.tar.gz"
tar -xzf "$TMP_DIR/mac.tar.gz" -C "$TMP_DIR"
find "$TMP_DIR" -name "vtracer" -type f -exec cp {} "$BIN_DIR/vtracer" \;
chmod +x "$BIN_DIR/vtracer"

echo "==> 下载 VTracer 1.0.0 Windows (x64)..."
curl -fSL "https://github.com/visioncortex/vtracer/releases/download/1.0.0/vtracer-x86_64-pc-windows-msvc.zip" -o "$TMP_DIR/win.zip"
unzip -o -j "$TMP_DIR/win.zip" "*vtracer.exe" -d "$BIN_DIR"

ls -lh "$BIN_DIR/vtracer" "$BIN_DIR/vtracer.exe"
