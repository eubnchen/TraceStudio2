# 描摹工作台 TraceStudio

轻量、零 Electron、高精度本地位图转矢量描摹与自由拼图桌面工具（**macOS Apple Silicon** & **Windows 10/11 x64** 双端原生壳），内置官方 [visioncortex/vtracer](https://github.com/visioncortex/vtracer) `v1.0.0` 引擎，采用工业 PBT 键帽视觉语言（支持「暖灰键帽」浅色与「石墨深色」主题）。

## 核心特性

### 1. 描摹工作台 (`⌘1` / `Ctrl+1`)
- **双栏同步并排对照**：默认进入 `2 并排` 视图（原图 / 矢量结果 1:1 同步平移与缩放），支持 `1 对比`（卷帘）/ `2 并排` / `3 矢量` / `4 原图` / `5 线框` / `6 节点`。
- **8 套场景预设 + 自定义预设**：默认 `黑白线稿` + 开启 `移除背景`；内置 `扁平 Logo`、`黑白线稿`、`扫描自适应`、`渐变取轮廓`（白底亮金/金属/细字）、`品牌色板`（7 色相家族加权 + 框选取色/框选范围 + 清理贴框杂物）、`无缝拼贴`、`插画海报`（阴影/腮红保护）、`像素画`；支持保存自定义预设与设置启动默认。
- **抗锯齿防跑色 & 浅色阴影增强**：自动消除黑白线稿抗锯齿灰边在限色时偏成浅粉/浅彩色的跑色问题；平坦区感知取色保护卡通腮红、帽檐/衣褶/鞋底等低对比浅色阴影。
- **CorelDRAW / AI 印前友好导出**：
  - 默认 **按色组合 SVG**（`grouped-svg`）：同一种颜色严格合并为 **1 个命名组合 `<g id="color-RRGGBB">`**，展开为绝对 `M/L/C/Z` 路径，导入 CorelDRAW 解散最外层一次即可整组选中同色部件；可选 **同色合并为复合路径**。
  - **真矢量 PDF**：macOS 原生 `CGPDFContext` / Windows 零依赖纯矢量 PDF 1.4 引擎，1:1 物理尺寸（`mm` / `cm` / `px@DPI`），无缝/黑白模式下自动按色合为复合曲线。
  - 另支持 **平铺 SVG**、**透明 PNG**、**批量导出** 与 **一键复制 SVG**。
- **图像大小调整（原图重采样）**：始终从冻结原图重采样（上限 `4096 px` / `1200 万像素`），一键 `还原原图`。
- **无损移除背景 (`W`)**：支持黑白透明底/白底板、浅色底、品牌纸底与全幅深黑底，切换零重描、不改动前景路径。

### 2. 自由拼图工作台 (`⌘2` / `Ctrl+2`)
- **网格拼图模式**：
  - 内置 `左右拼` / `上下拼` 与 **`3 格` ~ `10 格` 共 62 套** SVG 缩略图模板；切换模板自动保留已放入的图片。
  - **任意模板自由拖边调格**（共享边联动、十字角点双向拖动、`Shift` 独立调单格），边缘悬浮 `+ 向右加格` / `+ 向下加格`，支持 `拆成左右` / `拆成上下`。
  - 支持直接拖图入指定目标格、滚轮缩放、`Alt+拖` 交换两格、`完整显示` / `适合宽度` / `适合高度` / `填满格子`（完整拉伸不裁切）、**`自由缩放`（8 向独立拉伸宽/高）**；`Delete` / 垃圾桶 / 角标 `×` 可清空并删除任意格子。
- **自由拼图模式**：
  - 自由拖动、8 向缩放、旋转、`左转 90°` / `右转 90°`、磁吸对齐参考线、一键排版（`横拼` / `竖拼` / `网格` / `2×2 镜像` / `贴合内容`）。
  - **`图片图层` 面板**：拖拽排序、`置顶 / 上一层 / 下一层 / 置底`、`移除选中图片`。
  - 全局比例 **`圆角 (0%–50%)`** 与自适应 **`柔和投影`**，同步支持 `PNG` / `JPG` / **混合矢量 `SVG`** 导出与 **`送去描摹`** 一键联动。
  - **CorelDRAW / 轻绘同款快捷键**：`Shift` 多选，`L` 左 / `C` 水平居中 / `R` 右 / `T` 顶 / `E` 垂直居中 / `B` 底对齐，`PageUp / PageDown` 调整图层先后（`+Shift` 置顶/置底），方向键轻移。
- **跨应用导入 & 撤销重做**：支持从微信、QQ、浏览器、访达/资源管理器直接拖入或粘贴图片，双工作台均支持 40 步上一步 (`⌘Z` / `Ctrl+Z`) / 下一步 (`⇧⌘Z` / `Ctrl+Y`)。

## 本地运行与打包

> 前端完全零依赖（原生 ES Modules，无需 `npm install`）。构建前运行 `zsh scripts/fetch-vtracer.sh` 一键下载官方 [VTracer 1.0.0](https://github.com/visioncortex/vtracer/releases/tag/1.0.0) 双端可执行文件到 `bin/`（macOS: `bin/vtracer`，Windows: `bin/vtracer.exe`）。版本号统一由 [`version.json`](version.json) 管理。

```bash
# 首次构建：下载官方 VTracer 1.0.0 双端内核（macOS arm64 + Windows x64）
zsh scripts/fetch-vtracer.sh

# 本地浏览器调试服务（需要 Node.js 20+）
node scripts/dev-server.mjs

# 打包 macOS Apple Silicon 原生 .app 与 .zip（需要 Xcode Command Line Tools）
zsh scripts/build-mac.sh

# 交叉编译 Windows 64位便携版与 UTF-8 .zip（需要 .NET 10 SDK）
zsh scripts/build-win.sh

# 同时构建双端
zsh scripts/build-all.sh
```

## 更新日志

### v1.3.1
- 恢复顶栏软件主名称显示为 **「描摹工作台」**（副标 `TraceStudio2`），修正此前界面改版误显示为「描拼」的问题。

### v1.3.0
- **Windows 矢量渲染清晰度根治**：移除 `.artboard-transform` 与按钮静态 `will-change: transform`，并将画布缩放改为真实显示像素尺寸 + 设备像素对齐平移（彻底消除 Windows WebView2 / Chromium 在放大或分数 DPI 下锁定低分位图导致的矢量边缘发虚与棋盘格模糊）；为 SVG 启用 `shape-rendering: geometricPrecision`，将透明棋盘格升级为无斜线接缝的 `conic-gradient`，并配置 `MainForm` `AutoScaleMode.Dpi` 与 `_webView.ZoomFactor = 1.0`。
- **Apple 液态玻璃交互升级**：接入 WebGL2 液态玻璃悬浮胶囊与分段滑块、磁力游标精密刻度尺缩放条、Apple Glass Spectrum Loupe 光学放大镜取色器（保留 12 格预选色并支持 HEX/RGB 实时精调）、流畅无卡顿参数滑块与流体开关，以及醒目的橙色液态玻璃导出主按钮。
- **拼图整体操作与一键对齐**：左侧工具栏升级为整体画布操作栏并新增「一键对齐」悬浮面板（支持网格规整与自由拼图多向对齐/紧凑整理），支持点击画布外自动全选整体旋转/镜像/裁切、自由缩放态自由旋转，以及 `Shift/Ctrl` 箭头指针单格独立拖边。

### v1.2.0
- 更名为 **TraceStudio2**，新增亚像素高精度黑白/双色描摹与 VectorFree 引擎支持、鼠标滚轮精细化缩放（单步 1/3 幅度）、PDF 默认导出与多格式拼图导出（JPEG/PNG/SVG），全面切换深蓝 `#0C006E` 主题配色与图标。

### v1.1.0
- **描摹引擎与画布交互**：修复默认 `2 并排` 视图下吸管 (`I`) 与橡皮擦 (`E`) 无法点选、ROI 框选仅限左侧、缩放条中心偏移及按 `X` 偷看原图跳位问题；新增窗口失焦自动释放 `Space`/`X`；修复切换文件时 `traceSeq`/`AbortError` 状态残留、撤销恢复丢失 ROI/颜色编辑与预设切换参数泄漏；用 256 项 LUT 替换 `ctx.filter` 兼容旧版 WKWebView；修复超大图 PDF 导出超过 65k 曲线段时的栈溢出与 `fill="none"` 误判为黑色问题；优化防跑色延迟拷贝（4K 省 ~48 MB 内存）并先取浅色阴影色板再去灰边、米白纸边不再泛白晕；统一使用 `140px` 缩略图与 SVG 体积估算缓存。
- **双模式拼图与界面精简**：支持从底部素材托盘直接指针拖入任意网格；修复 90° 旋转格子的 `填满格子`/适配计算、拖边与删格时按比例保持 `panX/panY`、十字角点与 T 型交界参考线、方向键微调同步自由拉伸框；网格滚轮缩放支持防抖合并撤销；`自由拼图` 支持多选图层批量 `置顶/上移/下移/置底`（`PageUp/PageDown`）与 `Shift` 追加旋转 AABB 框选；混合矢量 SVG 导出新增 `<feDropShadow>` 柔和投影与内嵌 SVG `id` 自动防冲突命名空间；精简重复文案、补齐深色画板对比度并清理 193 行冗余 CSS；Toast 撤销按钮同步支持拼图撤销。
- **Windows / macOS 原生壳与构建**：Windows 端修复标题栏拖拽崩溃、快捷键提示自动映射为 `Ctrl/Shift/Alt/Del/文件夹`、`Ctrl+V` 不抢占文本输入并新增 `CF_HTML` 本地图片提取、消除 `.NET 10` `WFDEV005` 警告与 `copyImage` GDI 泄漏、修复 `vtracer.exe` stdout 死锁/超时与 `palette: []` 跳过限色问题、新增窗口位置记忆；macOS 端修复拖拽 `pasteboard` 异步过期与 `stderr` 管道死锁、`⌘V/⌘Z/⇧⌘Z` 尊重文本框编辑、丰富 `视图` 菜单并默认关闭开发者工具（`--devtools` 按需开启）；双端新增 `hostReady` 启动握手、远程图片 SSRF 私有 IP 拦截与 40 MB 流式上限、原子 PDF 写入；`version.json` 统一版本号，Windows `.zip` 强制写入 UTF-8 EFS 标记与 CRLF 说明书。

## 开源许可

- 本项目源码采用 [MIT License](LICENSE) 开源。
- 第三方组件版权说明详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)（VTracer v1.0.0 为 MIT / Apache-2.0 双许可）。
