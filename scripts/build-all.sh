#!/usr/bin/env zsh
# 一键同时构建 macOS (Apple Silicon) 与 Windows (x64 便携版)
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
zsh "$SCRIPT_DIR/build-mac.sh"
zsh "$SCRIPT_DIR/build-win.sh"
