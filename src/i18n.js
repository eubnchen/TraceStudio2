// 双语界面引擎（中文 ⇄ English）：零依赖、实时无刷新切换，自动联动液态玻璃胶囊重绘
import { formatPlatformText, bridge } from './bridge.js';

const STORAGE_KEY = 'ts_lang';
const CJK_RE = /[\u4e00-\u9fff]/;

// 精确中英词典（覆盖全部静态界面、预设、色板、导出、拼图、拾色器与提示语）
const ZH_TO_EN = {
  // 顶栏与工作台切换
  '描摹工作台 TraceStudio2': 'TraceStudio2 — Vector Tracer & Collage',
  '描摹工作台': 'TraceStudio2',
  '图片描摹': 'Vector Trace',
  '自由拼图': 'Collage',
  '防伪制作': 'Security',
  '自由拼图工作台': 'Collage Studio',
  '防伪制作工作台': 'Security Studio',
  '导入': 'Import',
  '导图': 'Image',
  '文件': 'Files',
  '加图': 'Add',
  '素材': 'Assets',
  '复制 SVG': 'Copy SVG',
  '导出': 'Export',
  '送去描摹': 'To Trace',

  // 描摹视图副栏
  '对比': 'Split',
  '并排': 'Side',
  '矢量': 'Vector',
  '原图': 'Orig',
  '线框': 'Wire',
  '节点': 'Nodes',
  '路径': 'Paths',
  '体积': 'Size',
  '耗时': 'Time',
  '适应': 'Fit',
  '矢量结果': 'Vector Result',
  '卷帘对比': 'Split View',
  '切换视图': 'Switch View',
  '按住看原图': 'Hold Original',
  '抓手': 'Pan',
  '拖点/手柄微调 · 双击或 ⌫ 删点': 'Drag nodes/handles · Dbl-click or ⌫ to delete',
  '吸管定位 · ⌥点击去底': 'Pick color · ⌥Click to hide BG',
  '点选删碎斑 · ⌘Z撤销': 'Click path to erase · ⌘Z undo',

  // 拼图视图副栏与对齐面板
  '网格拼图': 'Grid',
  '双击复位 · Shift/Ctrl+拖边调单格 · 点画布外选整体 · 滚轮缩放': 'Dbl-click reset · Shift/Ctrl+drag cell · Click outside for canvas · Wheel zoom',
  '磁吸对齐': 'Snap',
  '点击画布外全选整体 · 左侧栏一键对齐与裁切': 'Click outside to select all · Align & crop on left rail',
  '一键对齐': 'Quick Align',
  '一键规整格线与图片': 'Auto-Tidy Grid & Images',
  '均分列宽': 'Equal Columns',
  '均分行高': 'Equal Rows',
  '图片全居中': 'Center All',
  '一键去留白': 'Trim Margins',
  '全完整显示': 'Fit All',
  '全填满格子': 'Fill All',
  '一键紧凑整理': 'Auto Compact',
  '水平等距': 'Distribute H',
  '垂直等距': 'Distribute V',
  '统一宽度': 'Same Width',
  '统一高度': 'Same Height',
  '应用裁切': 'Apply Crop',
  '已选整体画布 · 左侧可旋转 / 镜像 / 裁切': 'Canvas selected · Rotate / Flip / Crop on left rail',

  // 空状态与拖放
  '拖入图片，或按': 'Drop an image, or press',
  '直接粘贴': 'to paste',
  '支持微信 · QQ · 浏览器 · 访达复制粘贴或拖入（PNG / JPG / WebP / HEIC / TIFF）': 'Paste or drop from WeChat, QQ, Browser, or Finder (PNG / JPG / WebP / HEIC / TIFF)',
  '选择图片文件': 'Choose Image…',
  '或者先试一张内置示例': 'Or try a built-in sample',
  '山野烘焙 · 多色徽章': 'Roastery · Badge',
  '印章拍照 · 不均光扫描': 'Stamp · Scan',
  '待重描 · F5': 'Outdated · F5',
  '描摹中…': 'Tracing…',
  '在画布上拖动框选区域': 'Drag on canvas to draw region',
  '完成 (Esc)': 'Done (Esc)',
  '手柄': 'Handles',
  '半透明填充': 'Dim Fill',
  '拉直': 'Straighten',
  '删点': 'Delete',
  '显示全部': 'Show All',
  '角点': 'Corner',
  '平滑': 'Smooth',
  '正在独显：': 'Solo: ',
  '退出独显': 'Exit Solo',
  '描摹范围': 'Trace ROI',
  '取色框': 'Sample ROI',
  '松手即可导入描摹': 'Drop to import & trace',
  '支持单张或多张批量拖入': 'Supports single or batch images',
  '已开文件': 'Open Files',
  '套用参数到全部': 'Apply to All',
  '批量导出': 'Batch Export',

  // 拼图空状态 / 画布 / HUD / 底部托盘
  '网格拼图画布': 'Grid Collage',
  '自由拼图画布': 'Freeform Collage',
  '拖入或按': 'Drop or press',
  '粘贴图片': 'to paste',
  '支持 PNG · JPG · WebP · SVG': 'Supports PNG · JPG · WebP · SVG',
  '选择图片添加': 'Add Images…',
  '一键引入描摹队列': 'Import Traced Queue',
  '+ 向右加格': '+ Col',
  '+ 向下加格': '+ Row',
  '多选': 'Multi',
  '左': 'Left',
  '中': 'Ctr',
  '右': 'Right',
  '顶': 'Top',
  '垂中': 'Mid',
  '底': 'Bot',
  '拖边': 'Drag',
  '调格': 'Resize',
  '滚轮': 'Wheel',
  '缩放': 'Zoom',
  'ALT+拖': 'ALT+Drag',
  '换格': 'Swap',
  '清空/删格': 'Clear/Del',
  '松手添加到拼图画布': 'Drop to add to collage',
  '支持 PNG / JPG / WebP / SVG 混排': 'Supports PNG / JPG / WebP / SVG mix',
  '拼图素材': 'Assets',
  '点卡片放入': 'Click to place',
  '点 + 加图': 'Click + to add',
  '清空画布': 'Clear Canvas',
  '暂无素材 · 拖入、⌘V 粘贴或点左侧 + 添加': 'No assets yet · Drop, press ⌘V, or click +',
  '点击或拖入真矢量 SVG': 'Click or drag true-vector SVG',

  // 右侧检查器标签与预设
  '描摹': 'Trace',
  '色板': 'Palette',
  '场景预设': 'Presets',
  '☆ 设默认': '☆ Default',
  '★ 默认': '★ Default',
  '+ 保存': '+ Save',
  '保存': 'Save',
  '取消': 'Cancel',
  '扁平 Logo': 'Flat Logo',
  '黑白线稿': 'B&W Line',
  '扫描自适应': 'Scan Adapt',
  '渐变取轮廓': 'Gold / Grad',
  '品牌色板': 'Brand Kit',
  '无缝拼贴': 'Seamless',
  '插画海报': 'Poster Art',
  '像素画': 'Pixel Art',
  '净色投票 + 无缝共边 + 适度简化，适合标徽与包装印前': 'Clean color voting + cutout edges + light smoothing for logos & print',
  '亚像素高精度二值轮廓，适合清晰黑白图、字标与矢量印章': 'Subpixel high-precision B&W contours for crisp line art, lettering & stamps',
  '底纸光照展平 + 亚像素中线拟合，专治不均光拍照与扫描件（笔画不发胖）': 'Background illumination flattening + subpixel fit for uneven scans & photos',
  '专治浅底金色/烫金标志与细字：按 RGB 最大通道差生成掩模，保留亮部与字孔': 'For foil/gold logos & thin text on light paper via max RGB channel delta',
  '7 色相家族智能主色提取（默认 6 色），支持框选取色、框选描摹范围与清理贴框杂物': '7-hue family brand palette (6 colors default) with ROI sampling & edge cleanup',
  '共享边界零白缝马赛克，适合刻字膜、丝印分色与激光切割': 'Zero-gap cutout mosaic ideal for vinyl cutting, screen print & laser',
  '卡通/插画优选：保住腮红与帽檐衣褶浅色阴影，曲线顺滑节点少、自动防灰边跑色': 'Preserves subtle blush/shading with smooth curves and anti-fringe cleanup',
  '逐像素直角轮廓，保留复古游戏与图标像素锐度': 'Pixel-accurate orthogonal paths preserving crisp retro pixel edges',

  // 描摹引擎与参数
  '描摹引擎': 'Trace Engine',
  '亚像素 / VTRACER': 'SUBPIXEL / VTRACER',
  '亚像素高精度': 'Subpixel HD',
  '核心引擎': 'Engine',
  '亚像素': 'Subpixel',
  '区域分割': 'Clustering',
  '颜色聚类': 'Cluster',
  '分水岭': 'Watershed',
  '聚类': 'Cluster',
  '黑白二值': 'B&W',
  '黑白': 'B&W',
  '合成方式': 'Hierarchy',
  '叠层 Stacked': 'Stacked',
  '无缝 Cutout': 'Cutout',
  '曲线拟合': 'Curve Fit',
  '像素': 'Pixel',
  '折线': 'Polygon',
  '样条': 'Spline',
  '核心精调': 'Fine Tuning',
  '分水岭 · 样条': 'Watershed · Spline',
  '曲线简化': 'Simplify',
  '0 关闭': '0 Off',
  '越大约顺滑 · 节点更少': 'Higher = smoother · fewer nodes',
  '分水岭细节': 'Detail',
  '色彩精度': 'Color Bits',
  '色层步进': 'Layer Step',
  '轮廓灵敏度': 'Outline Sens.',
  '自动': 'Auto',
  '保留更淡亮部': 'Keep faint highlights',
  '去浅底杂纹': 'Drop paper noise',
  '智能主色': 'Smart Colors',
  '7 色相家族加权 · 底色另计': '7-hue family weighting · excludes BG',
  '色': 'colors',
  '框选取色': 'Sample Box',
  '框选范围': 'Trace Box',
  '清除框': 'Clear',
  '清理贴框杂物（保留主体）': 'Trim edge artifacts (keep subject)',
  '自适应阈值': 'Adaptive Thresh',
  'Bradley–Roth · 适合拍照与阴影扫描件': 'Bradley–Roth · best for shaded scans & photos',
  '黑白阈值': 'B&W Threshold',
  '局部灵敏度': 'Local Sens.',
  '过滤碎斑': 'Despeckle',
  '斜线 / 直线规整': 'Straighten Lines',
  '拉直波浪状斜边，保留真实圆弧与角点': 'Straighten wavy diagonals while keeping true arcs & corners',
  '自动限色': 'Auto Limit',
  '3×3 投票 · 抗锯齿不占色槽': '3×3 voting · keeps AA edges off palette',
  '抗锯齿防跑色': 'Defringe Edges',
  '消除黑白灰边在限色时偏成浅粉/浅彩': 'Prevents gray AA halos tinting pink/colored',
  '浅色阴影增强': 'Preserve Shadows',
  '保住腮红、帽檐与衣褶等低对比浅影': 'Protects subtle low-contrast shading & blush',
  '移除背景': 'Remove BG',
  '已开启 · 透明底输出（不含白底框）': 'On · Transparent output (no white backdrop)',
  '已关闭 · 导出与预览保留纯白底板': 'Off · Keeps solid white background',
  '无损隐藏最外圈底色 · 保留内部高光字': 'Hides outer backdrop · keeps inner highlights',
  '已关闭 · 保留完整背景色块': 'Off · Keeps full background fills',

  // 图像大小调整与预处理
  '图像大小调整': 'Image Resize',
  '原图重采样': 'Resample Source',
  '原尺寸': 'Original',
  '平滑插值': 'Smooth',
  '最近邻': 'Nearest',
  '应用尺寸': 'Apply Size',
  '还原原图': 'Restore',
  '上限 4096px · 1200 万像素 · 始终从原图重采样': 'Max 4096px · 12MP · Always resamples from original',
  '预处理': 'Preprocess',
  '对比度 · 亮度': 'Contrast · Brightness',
  '默认': 'Default',
  '对比度': 'Contrast',
  '亮度': 'Brightness',

  // 色板面板
  '颜色图层清理': 'Color Layers',
  '0 色': '0 colors',
  '导入并描摹图片后，可在此改色、去底或隐藏杂色。': 'Trace an image to recolor, remove background, or hide stray colors.',
  '一键去白底': 'Remove White BG',
  '恢复全部色块': 'Restore All Colors',
  '碎斑二次清理': 'Cleanup Tiny Paths',
  '已删 0 条': '0 removed',
  '面积阈值': 'Area Threshold',
  '清理微小路径': 'Prune Small Paths',
  '还原已删路径': 'Restore Deleted',
  '固定色板吸附': 'Fixed Palette Snap',
  '关闭': 'Off',
  '启用自定义色板锁定': 'Lock to Custom Palette',
  '添加': 'Add',
  '吸取当前': 'Use Current',
  '暂无颜色，点「吸取当前」或输入 #HEX 添加': 'No colors yet — click "Use Current" or enter #HEX',
  ' · 底色': ' · BG',
  '点击替换颜色': 'Click to replace color',
  '已隐藏': 'Hidden',
  '独显该色': 'Solo color',
  '恢复显示': 'Show layer',
  '隐藏/去底': 'Hide / Remove BG',

  // 描摹导出面板
  '输出格式': 'Output Format',
  '分组SVG': 'Group SVG',
  '平铺SVG': 'Flat SVG',
  '原生真矢量 PDF（1:1 物理尺寸），无缝/黑白模式下同色自动合并为复合曲线，导入 CorelDRAW 点一下即选中整组同色。': 'Native true-vector PDF (1:1 physical size). Merges same-color shapes into compound paths for one-click selection in CorelDRAW / AI.',
  '同一种颜色严格合并为': 'Same-color shapes are grouped into',
  '1 个命名组合': '1 named group',
  '），展开绝对': '), with absolute',
  '路径；导入 CorelDRAW 解散最外层一次即可整组选中同色部件。': 'paths; ungroup once in CorelDRAW to select each color together.',
  '无': 'No',
  '分组，全部平铺为绝对': 'groups — flat absolute',
  '路径，兼容最严格的旧版脚本或老版本 CorelDRAW X4。': 'paths for legacy scripts & CorelDRAW X4.',
  '将当前清理/改色后的矢量结果渲染为高清透明背景 PNG 位图。': 'Renders the cleaned vector result to a crisp transparent PNG.',
  '输出物理尺寸': 'Physical Size',
  '1:1 像素': '1:1 Pixels',
  '像素 1:1': '1:1 Pixels',
  'SVG 选项': 'SVG Options',
  '规范化': 'Normalize',
  '自动补齐': 'Auto-fill',
  '按连续同色': 'By color',
  '分组': 'group',
  '同色合并为复合路径': 'Merge Same-Color Compound Path',
  '开启后每色合为 1 条曲线（CDR 点选即全选）': '1 compound path per color (one-click select in CDR)',
  '坐标小数精度': 'Decimal Precision',
  '0 张': '0 files',
  '导出全部队列图片': 'Export Entire Queue',
  '实时': 'Live',
  '重新描摹': 'Re-trace',
  '导出矢量 PDF': 'Export Vector PDF',
  '导出分组 SVG': 'Export Grouped SVG',
  '导出平铺 SVG': 'Export Flat SVG',
  '导出 PNG 预览': 'Export PNG',
  '真矢量 PDF': 'Vector PDF',
  '同色组合 SVG': 'Grouped SVG',
  '平铺 CDR SVG': 'Flat SVG',
  '透明 PNG 预览': 'PNG Preview',
  '按色分组 SVG': 'Grouped SVG',

  // 拼图右侧面板
  '排版': 'Layout',
  '导出拼图': 'Export',
  '画布比例': 'Canvas Ratio',
  '应用': 'Apply',
  '背景': 'Background',
  '网格布局': 'Grid Layout',
  '左右拼': 'Side-by-Side',
  '上下拼': 'Top & Bottom',
  '拆分当前格': 'Split Cell',
  '拆成左右': 'Split L / R',
  '拆成上下': 'Split T / B',
  '第 1 格 · 空': 'Cell 1 · Empty',
  '删格': 'Delete Cell',
  '自由缩放': 'Free Scale',
  '清空当前格': 'Clear Cell',
  '左转 90°': 'Rotate -90°',
  '右转 90°': 'Rotate +90°',
  '水平镜像': 'Flip H',
  '垂直镜像': 'Flip V',
  '完整显示': 'Contain',
  '适合宽度': 'Fit W',
  '适合高度': 'Fit H',
  '填满格子': 'Stretch',
  '格内缩放': 'Cell Zoom',
  '拼图模板': 'Templates',
  '自动排布': 'Auto Layout',
  '贴合内容': 'Fit Content',
  '样式': 'Style',
  '全局': 'Global',
  '间距': 'Spacing',
  '圆角': 'Radius',
  '柔和投影': 'Soft Shadow',
  '为全部图片添加立体阴影': 'Add subtle drop shadow to all images',
  '图层': 'Layers',
  '0 项': '0 items',
  '置顶': 'Front',
  '上移': 'Up',
  '下移': 'Down',
  '置底': 'Back',
  '移除选中图片': 'Remove Selected',
  '选中调整': 'Selection',
  '未选中': 'None',
  '选中图层可调角度、透明度与镜像，拖动上方行排序': 'Select a layer to adjust rotation, opacity & flip; drag rows above to reorder',
  '旋转角度': 'Rotation',
  '不透明度': 'Opacity',
  '水平翻': 'Flip H',
  '垂直翻': 'Flip V',
  '复位 0°': 'Reset 0°',
  '铺满': 'Fill Canvas',
  '暂无图片，拖入、粘贴或点下方素材放入': 'No layers yet — drop, paste, or click an asset below',
  '导出格式': 'Export Format',
  '高画质 JPG，体积更小（透明背景会自动垫纯白底）。': 'High-quality JPG with compact size (transparent areas fill white).',
  '无损 PNG，完整保留透明背景、网格裁切、圆角与柔和投影。': 'Lossless PNG preserving transparency, grid crops, radius & soft shadows.',
  '高画质 JPEG，体积更小（透明背景会自动垫纯白底）；保存弹窗也可随时切换 PNG / WebP / SVG。': 'High-quality JPEG (white backdrop for transparency); switch to PNG / WebP / SVG anytime.',
  '高效压缩 WebP，体积更小且支持透明背景。': 'Compact WebP with full transparency support.',
  '混合矢量 SVG：从描摹工作台引入的矢量图层保留真实可编辑路径，位图高清内嵌，可直接进 CDR / AI。': 'Hybrid SVG: traced layers stay editable vector paths while photos embed in HD for CDR / AI.',
  '分辨率倍率': 'Resolution Scale',
  '1× 原尺寸': '1× Original',
  '2× 高清': '2× Retina HD',
  '0.5× 轻量': '0.5× Compact',
  'JPG 画质': 'JPG Quality',
  '导出 PNG': 'Export PNG',
  '导出 JPG': 'Export JPG',
  '导出 WebP': 'Export WebP',
  '导出 SVG': 'Export SVG',
  'SVG 矢量': 'SVG Vector',
  '位图图层': 'Bitmap Layer',
  '空': 'Empty',
  '待描': 'Queued',

  // 状态栏与 Toast
  '未载入图片': 'No image loaded',
  '正在准备描摹…': 'Preparing trace…',
  '拖入或按 ⌘V 粘贴开始': 'Drop an image or press ⌘V to start',
  '0 / 2 格 · 拖入目标格或 ⌘V 粘贴': '0 / 2 cells · Drop into a cell or press ⌘V',
  '网格拼图 · JPG': 'Grid · JPG',
  '已完成': 'Done',
  '撤销 ⌘Z': 'Undo ⌘Z',
  '已送入描摹工作台': 'Sent to Vector Trace',
  '在原图上拖动框选代表性颜色区域（取色框）': 'Drag on original image to select color sample box',
  '在原图上拖动框选要描摹的标志范围（保留原画布坐标）': 'Drag on original image to define trace region (keeps canvas coords)',
  '未识别到图片文件': 'No image file detected',
  '支持 PNG / JPG / WebP / TIFF / BMP / GIF': 'Supports PNG / JPG / WebP / TIFF / BMP / GIF',
  '图片解码失败': 'Image decode failed',
  '描摹失败': 'Trace failed',
  '仅显示前 2600 点（点击任意色块可单独编辑）': 'Showing first 2,600 nodes (click a shape to isolate)',
  '所选相邻线段已是直线': 'Selected segments are already straight',
  '已更新工作图像素尺寸': 'Working image size updated',
  '已还原原图尺寸': 'Restored original size',
  '已去外围底': 'Outer BG removed',
  'BW 自适应': 'BW Adaptive',
  'BW 二值': 'B&W',
  '已开启移除背景': 'Background removal enabled',
  '已保留纯白背景': 'White background preserved',
  '透明底输出，不改动前景曲线': 'Transparent output without altering foreground paths',
  '导出与预览附加纯白底板': 'Adds solid white backdrop to preview & export',
  '已恢复外围背景': 'Outer background restored',
  '已智能去除外围白底': 'Outer white background removed',
  '已保留内部白色文字与高光': 'Inner white text & highlights preserved',
  '未检测到浅色背景': 'No light background detected',
  '可用吸管 (I) 按住 ⌥ 点击任意背景色去除': 'Use Eyedropper (I) + ⌥Click any color to hide',
  '已一键去白底': 'White background removed',
  '已恢复背景色': 'Background color restored',
  '已返回上一步': 'Undone',
  '已前进下一步': 'Redone',
  '正在按最新参数重新描摹…': 'Re-tracing with updated settings…',
  '正在以原图全分辨率生成…': 'Generating full-resolution vector…',
  '已复制 SVG 到剪贴板': 'SVG copied to clipboard',
  '复制失败': 'Copy failed',
  'SVG 导出成功': 'SVG exported',
  '真矢量 PDF 导出成功': 'Vector PDF exported',
  'PNG 导出成功': 'PNG exported',
  '导出失败': 'Export failed',
  '批量导出完成': 'Batch export complete',
  '批量导出失败': 'Batch export failed',
  '已套用参数到全部队列': 'Settings applied to all files',
  '正在后台依次重新描摹…': 'Re-tracing queue in background…',
  '全部队列描摹完成': 'Queue tracing complete',
  '已设置取色框': 'Color sample box set',
  '已设置描摹范围框': 'Trace region box set',
  '保留原画布坐标': 'Preserving original canvas coordinates',
  '已隐藏吸取的颜色': 'Picked color hidden',
  '已定位颜色图层': 'Color layer selected',
  '已删除 1 条路径': 'Deleted 1 path',
  '请先保存当前参数为预设': 'Save current settings as a preset first',
  '点右侧「+ 保存」后再设为启动默认': 'Click "+ Save" first before setting as startup default',
  '已设为启动默认预设': 'Set as startup default preset',
  '新导入图片将自动采用此预设': 'New images will automatically use this preset',
  '请输入预设名称': 'Please enter a preset name',
  '预设已保存': 'Preset saved',
  '已删除自定义预设': 'Custom preset deleted',
  '已清除取色框与范围框': 'Cleared sample & trace boxes',
  '当前端未内置 VectorFree': 'VectorFree not bundled on this platform',
  'Windows 版已内置并默认启用；macOS 端默认使用亚像素引擎': 'Bundled on Windows; macOS uses the built-in Subpixel engine',
  '已恢复预设默认参数': 'Reset to preset defaults',
  '已恢复全部颜色与原色': 'Restored all colors',
  '没有小于该阈值的碎路径': 'No paths smaller than threshold',
  '已还原所有手动删除的路径': 'Restored all deleted paths',
  '颜色格式不正确': 'Invalid color format',
  '请输入如 #2563EB 的 6 位 HEX 色值': 'Enter a 6-digit hex color like #2563EB',
  '已吸取当前色板': 'Captured current palette',
  '正在拉取网页图片…': 'Fetching web image…',
  '无法读取拖入的图片': 'Could not read dropped image',
  '请尝试右键复制图片后 ⌘V 粘贴': 'Try right-clicking Copy Image, then press ⌘V',

  // 拼图 Toast 与提示
  '整体画布已顺时针旋转 90°': 'Canvas rotated +90°',
  '整体画布已逆时针旋转 90°': 'Canvas rotated -90°',
  '整体画布已水平镜像': 'Canvas flipped horizontally',
  '整体画布已垂直镜像': 'Canvas flipped vertically',
  '当前画布暂无可自动裁切的图片内容': 'No image content to auto-trim',
  '已一键规整全部格线与图片': 'Grid lines & images tidied',
  '已均分对齐全部列宽': 'Columns equalized',
  '已均分对齐全部行高': 'Rows equalized',
  '所有格内图片已居中对齐': 'All cell images centered',
  '全部格子已切换为完整显示': 'All cells set to Contain',
  '全部格子已切换为填满格子': 'All cells set to Stretch Fill',
  '画布尺寸未变化': 'Canvas size unchanged',
  '裁切区域内没有有效格子': 'No valid cells inside crop region',
  '已达最大分格上限 (24 格)': 'Maximum cell limit reached (24 cells)',
  '可先选中空格按 Delete 删除多余格子': 'Select empty cells and press Delete to remove extras',
  '至少保留 1 个格子': 'At least 1 cell must remain',
  '再按一次 Delete 可删格': 'Press Delete again to remove cell',
  '图片无法加载': 'Failed to load image',
  '可拖动各格图片微调取景': 'Drag inside cells to adjust framing',
  '可继续自由拖动或点顶部一键排版': 'Drag freely or use Auto Layout',
  '未识别到图片或 SVG 文件': 'No image or SVG file detected',
  '画布暂无图片可整理': 'No images on canvas to arrange',
  '已完成一键紧凑整理': 'Auto-compacted layout',
  '至少需要 3 张图片才能等距分布': 'Select at least 3 layers to distribute evenly',
  '已水平等距分布': 'Distributed horizontally',
  '已垂直等距分布': 'Distributed vertically',
  '至少需要 2 张图片才能统一尺寸': 'Select at least 2 layers to match size',
  '已生成 2×2 四方镜像拼贴': 'Generated 2×2 mirrored mosaic',
  '已按 2×2 镜像排布': 'Arranged as 2×2 mirrored grid',
  '画布已贴合内容边界': 'Canvas fitted to content bounds',
  '按 ⌘Z 可撤销': 'Press ⌘Z to undo',
  '裁切整体画布 · 回车应用': 'Cropping canvas · Enter to apply',
  '已选整体画布 · 点单格编辑': 'Canvas selected · Click cell to edit',
  '裁切模式 · 拖动边框调整范围 · 回车应用 / Esc 取消': 'Crop mode · Drag edges · Enter to apply / Esc to cancel',
  '网格拼图 · 已选整体画布（左侧工具栏旋转 / 镜像 / 裁切）· 单击任意格子编辑单格': 'Grid · Canvas selected (Rotate / Flip / Crop on left rail) · Click any cell to edit',
  '导出拼图失败': 'Collage export failed',
  '已复制拼图到剪贴板': 'Collage copied to clipboard',
  '复制拼图失败': 'Copy collage failed',
  '已清空所有网格图片': 'Cleared all grid images',
  '已清空拼图画布': 'Cleared collage canvas',
  '请先向当前格放入图片': 'Place an image in this cell first',
  '已开启自由缩放': 'Free Scale enabled',
  '拖动 8 向手柄自由拉伸缩放（按 Shift 等比），拖动顶部圆点任意旋转': 'Drag 8 handles to resize (hold Shift for aspect), drag top dot to rotate',
  '已保留原有图片': 'Existing images preserved',
  '请先选中图片': 'Select an image first',
  '按住 Shift 可连续多选多张图片对齐': 'Hold Shift to multi-select layers for alignment',
  '已放入矢量 SVG 图层': 'Placed vector SVG layer',
  '已放入原图图层': 'Placed bitmap layer',
  '已放入当前网格': 'Placed in current cell',
  '已放入画布': 'Placed on canvas',
  '已复位格内取景': 'Cell framing reset',
  '已交换两格图片': 'Swapped two cells',
  '（已自动限制最大像素面积）': ' (clamped to max pixel area)',

  // 光谱放大镜拾色器
  '明暗': 'Luma',
  '明黄': 'Yellow',
  '橙色': 'Orange',
  '正红': 'Red',
  '玫红': 'Rose',
  '紫罗兰': 'Violet',
  '靛蓝': 'Indigo',
  '苹果蓝': 'Blue',
  '天青': 'Cyan',
  '翠绿': 'Emerald',
  '纯白': 'White',
  '中灰': 'Gray',
  '纯黑': 'Black',
  '米白': 'Cream White',
  '浅灰白': 'Off-White',
  '深炭黑': 'Charcoal Black',
  '暗红': 'Dark Red',
  '朱红': 'Vermilion',
  '暖橙': 'Warm Orange',
  '琥珀黄': 'Amber',
  '草绿': 'Leaf Green',
  '翡翠绿': 'Emerald',
  '青蓝': 'Cyan Blue',
  '钴蓝': 'Cobalt Blue',
  '靛紫': 'Indigo',
  '品红': 'Magenta',
  '液态玻璃光谱拾色器': 'Spectrum Loupe Color Picker',
  '快捷预选颜色': 'Preset Swatches',
  '十六进制色值': 'Hex Color Value',
  '明暗调节': 'Brightness',

  // 属性与 Tooltip (title / placeholder / aria-label)
  '撤销 (⌘Z)': 'Undo (⌘Z)',
  '撤销': 'Undo',
  '重做 (⇧⌘Z)': 'Redo (⇧⌘Z)',
  '重做': 'Redo',
  '工作台切换': 'Workspace Switcher',
  '切换到描摹工作台 (⌘1)': 'Switch to Vector Trace (⌘1)',
  '切换到自由拼图工作台 (⌘2)': 'Switch to Collage (⌘2)',
  '打开/追加图片 (⌘O)': 'Open / Add Images (⌘O)',
  '展开/收起底部文件栏 (B)': 'Toggle File Dock (B)',
  '添加图片/SVG 到拼图画布 (⌘O)': 'Add Images / SVG to Collage (⌘O)',
  '展开/收起底部素材托盘 (⌘B)': 'Toggle Asset Tray (⌘B)',
  '切换 浅色 / 深色外观': 'Toggle Light / Dark Theme',
  '切换主题': 'Toggle Theme',
  '复制 SVG 代码 (⇧⌘C)': 'Copy SVG Code (⇧⌘C)',
  '导出文件 (⌘S / ⇧⌘E)': 'Export File (⌘S / ⇧⌘E)',
  '将当前拼图合成为图片并送入描摹工作台': 'Flatten collage & send to Vector Trace',
  '导出拼图文件 (⌘S / ⇧⌘E)': 'Export Collage (⌘S / ⇧⌘E)',
  '视图模式': 'View Mode',
  '卷帘对比 (1)': 'Split Curtain (1)',
  '左右并排同步对比 · 拖任一侧同步锁定坐标 (2)': 'Side-by-Side Sync Compare (2)',
  '纯矢量 (3)': 'Vector Only (3)',
  '原图 (4)': 'Original Only (4)',
  '纯线框 (5)': 'Wireframe (5)',
  '节点与贝塞尔手柄 (6)': 'Nodes & Bezier Handles (6)',
  '画板底色': 'Artboard Background',
  '透明棋盘格': 'Transparent Checkerboard',
  '纯白校色底': 'Pure White',
  '中性灰底': 'Neutral Gray',
  '深炭底': 'Dark Charcoal',
  '左右拖动或滚轮精密调节缩放（双击适应画布）': 'Drag or scroll to adjust zoom (dbl-click to fit)',
  '适应画布 (⌘0)': 'Fit to Canvas (⌘0)',
  '拼图子模式': 'Collage Mode',
  '按网格模板与分格拼图（支持拖图入格、滚轮缩放、拖动取景）': 'Grid templates & split cells (drop, zoom & pan)',
  '自由摆放、旋转缩放、磁吸对齐与图层前后调整': 'Freeform placement, rotation, snapping & layer order',
  '开关边缘与中心磁吸对齐': 'Toggle edge & center snapping',
  '左右拖动或滚轮精密调节拼图缩放（双击适应画布）': 'Drag or scroll to adjust collage zoom (dbl-click to fit)',
  '描摹工具箱': 'Trace Tools',
  '抓手平移 (Space)': 'Pan Tool (Space)',
  'A/B 卷帘对比 (A)': 'A/B Split Curtain (A)',
  '节点与贝塞尔检查 (N)': 'Node & Bezier Inspector (N)',
  '吸管定位颜色 · 按住 ⌥ 点击直接去底 (I)': 'Eyedropper · ⌥Click to hide color (I)',
  '点选删除碎斑路径 · ⌘Z 撤销 (E)': 'Path Eraser · ⌘Z to undo (E)',
  '一键去白底 / 恢复底色 (W)': 'Toggle Remove Background (W)',
  '拼图总体工具箱': 'Collage Canvas Tools',
  '选择与变换 (V)': 'Select & Transform (V)',
  '一键对齐与整理（网格规整 / 自由对齐）': 'Quick Align & Tidy (Grid / Freeform)',
  '一键对齐面板': 'Quick Align Panel',
  '将网格各列拉齐为均匀等宽': 'Equalize all column widths',
  '将网格各行拉齐为均匀等高': 'Equalize all row heights',
  '所有格子内图片居中复位': 'Center all cell images',
  '自动裁去画布四周透明/留白': 'Auto-trim transparent / blank margins',
  '自动裁去四周空白/透明区域': 'Auto-trim transparent / blank margins',
  '所有格子统一等比完整显示': 'Set all cells to Contain',
  '所有格子统一拉伸填满格子': 'Set all cells to Stretch Fill',
  '左对齐 (L)': 'Align Left (L)',
  '水平居中 (C)': 'Align Center H (C)',
  '右对齐 (R)': 'Align Right (R)',
  '顶对齐 (T)': 'Align Top (T)',
  '垂直居中 (E)': 'Align Center V (E)',
  '底对齐 (B)': 'Align Bottom (B)',
  '3 张及以上图层水平等距分布': 'Distribute 3+ layers evenly horizontally',
  '3 张及以上图层垂直等距分布': 'Distribute 3+ layers evenly vertically',
  '等比统一宽度为首项宽度': 'Match width to first selected layer',
  '等比统一高度为首项高度': 'Match height to first selected layer',
  '整张画布逆时针旋转 90°': 'Rotate whole canvas -90°',
  '整张画布顺时针旋转 90°': 'Rotate whole canvas +90°',
  '整张画布水平镜像': 'Flip whole canvas horizontally',
  '整张画布垂直镜像': 'Flip whole canvas vertically',
  '裁切整张画布 (C)': 'Crop whole canvas (C)',
  '退出裁切模式 (Esc)': 'Exit crop mode (Esc)',
  '逆时针旋转所选图层 90°': 'Rotate selected layer -90°',
  '顺时针旋转所选图层 90° (⇧R)': 'Rotate selected layer +90° (⇧R)',
  '水平镜像翻转所选图层 (H)': 'Flip selected layer horizontally (H)',
  '垂直镜像翻转所选图层': 'Flip selected layer vertically',
  '复制所选图层 (⌘D)': 'Duplicate selected layer (⌘D)',
  '删除所选 (⌫)': 'Delete selected (⌫)',
  '按 F5 或点击重新描摹更新结果': 'Press F5 or click Re-trace to update',
  '将选中节点相邻曲线段拉直为直线': 'Straighten segments adjacent to selected nodes',
  '删除选中节点（快捷键 ⌫ / 也可双击节点直接删除）': 'Delete selected nodes (⌫ or double-click node)',
  '退出单色块聚焦，显示全部节点': 'Exit isolated shape and show all nodes',
  '左右拖动对比 (按住 X 临时看原图)': 'Drag left/right to compare (hold X for original)',
  '追加打开图片 (⌘O)': 'Add more images (⌘O)',
  '向左滚动': 'Scroll left',
  '向右滚动': 'Scroll right',
  '把当前参数复制到队列所有图片并重新描摹': 'Apply current settings to all queued images & re-trace',
  '在画布右侧新增一整列格子': 'Add a new column on the right',
  '在画布底部新增一整行格子': 'Add a new row at the bottom',
  '对齐快捷键': 'Alignment Shortcuts',
  '网格快捷键': 'Grid Shortcuts',
  '清空当前格 / 再按删除空格 (Delete)': 'Clear cell / press again to delete empty cell (Delete)',
  '导入本地图片或 SVG 到拼图': 'Import local image or SVG to collage',
  '向左滚动素材': 'Scroll assets left',
  '向右滚动素材': 'Scroll assets right',
  '清空当前拼图画布': 'Clear collage canvas',
  '将当前预设设为新图启动默认': 'Set current preset as startup default',
  '已是启动默认': 'Current startup default',
  '设为启动默认': 'Set as startup default',
  '删除预设': 'Delete preset',
  '保存当前参数为自定义预设': 'Save current settings as custom preset',
  '输入预设名称…': 'Preset name…',
  '旧版 0.3.13 同款 VectorFree 0.5.0 原图精度引擎': 'Classic VectorFree 0.5.0 full-resolution tracing engine',
  '当前平台未内置 vectorfree-cli（Windows 版已内置并默认启用；macOS 可放入 Resources/bin/vectorfree-cli）': 'vectorfree-cli is bundled on Windows; macOS uses built-in Subpixel engine',
  '内置亚像素等值线 + 贝塞尔拟合（黑白/渐变/双色支持至 8K）': 'Built-in subpixel marching + Bezier fitting (up to 8K for B&W / 2-color)',
  'VTracer 1.0 引擎（支持分水岭/像素画/无缝拼贴）': 'VTracer 1.0 engine (Watershed / Pixel Art / Cutout)',
  '增加主色': 'Add primary color',
  '减少主色': 'Remove primary color',
  '在原图上框选代表性色块进行取色': 'Draw sample box on original image to pick palette',
  '框选只描摹的标志范围（保留原画布坐标）': 'Draw region box to trace only target logo',
  '清除取色框与范围框': 'Clear sample & target boxes',
  '将轻微波动的近直线样条合并为笔直 L 线段（即时切换，无需重描）': 'Flatten wavy near-straight splines into crisp lines (instant, no re-trace)',
  '增加颜色': 'Increase max colors',
  '减少颜色': 'Decrease max colors',
  '点击进入色板清理': 'Open Palette Cleanup',
  '消除黑白线稿抗锯齿灰边跑色': 'Remove colored halos on B&W antialiased edges',
  '用平坦区感知取色保护小面积浅色与阴影': 'Protect small subtle shadows & blush tones',
  '开关移除背景 (W)': 'Toggle Remove Background (W)',
  '锁定原图比例': 'Lock aspect ratio',
  '导入当前保留的颜色': 'Import active colors',
  '锁定宽高比': 'Lock aspect ratio',
  '尺寸单位': 'Unit',
  '拖动滑块后自动防抖描摹': 'Auto re-trace after slider release',
  '重新描摹 (F5 / Enter)': 'Re-trace (F5 / Enter)',
  '恢复当前预设默认值': 'Reset preset defaults',
  '互换宽高': 'Swap width & height',
  '应用画布像素尺寸': 'Apply canvas dimensions',
  '透明背景': 'Transparent',
  '纯白': 'White',
  '暖米白': 'Warm Cream',
  '浅灰': 'Light Gray',
  '深炭': 'Charcoal',
  '自定义底色': 'Custom color',
  '移除当前格子': 'Delete current cell',
  '开启自由缩放：8 向手柄自由拉伸缩放（按 Shift 等比），顶部圆点随意旋转': 'Free Scale: 8-way resize handles (Shift for aspect) + top rotation handle',
  '清空当前格内的图片 (Delete)': 'Clear image in cell (Delete)',
  '逆时针旋转当前格图片 90°': 'Rotate cell image -90°',
  '顺时针旋转当前格图片 90° (R)': 'Rotate cell image +90° (R)',
  '水平镜像当前格图片 (H)': 'Flip cell image horizontally (H)',
  '垂直镜像当前格图片': 'Flip cell image vertically',
  '完整显示整张图，保持原比例': 'Show full image preserving aspect ratio',
  '等比贴合格子宽度': 'Fit image to cell width',
  '等比贴合格子高度': 'Fit image to cell height',
  '把整张图全部拉伸填满格子（允许变形不裁切）': 'Stretch full image to fill cell without cropping',
  '把画布裁剪为刚好贴合全部图片边界': 'Trim canvas tightly around all layers',
  '智能网格排布': 'Smart grid arrangement',
  '四方镜像无缝拼贴（1 张时自动复制镜像为 2×2）': '2×2 mirrored seamless tile (auto-duplicates 1 image)',
  '所有图片横向等高拼接': 'Join all images horizontally at equal height',
  '所有图片纵向等宽拼接': 'Join all images vertically at equal width',
  '按下方间距一键整齐紧凑排布所有图片': 'Pack all layers neatly using spacing below',
  '为所有图层添加立体阴影': 'Add soft drop shadow to all layers',
  '移到最顶层': 'Bring to Front',
  '上移一层': 'Bring Forward',
  '下移一层': 'Send Backward',
  '移到最底层': 'Send to Back',
  '逆时针旋转 90°': 'Rotate -90°',
  '顺时针旋转 90°': 'Rotate +90°',
  '水平翻转': 'Flip Horizontal',
  '垂直翻转': 'Flip Vertical',
  '重置旋转角度为 0°': 'Reset rotation to 0°',
  '等比铺满画布': 'Fit layer to fill canvas',
  '点击选中 · 拖动调整前后层级': 'Click to select · Drag to reorder',
  '移除此图片': 'Remove layer',
  '拖动随意旋转（按住 Shift 15° 吸附）': 'Drag to rotate (hold Shift for 15° snap)',
  '拖动旋转（按住 Shift 15° 吸附）': 'Drag to rotate (hold Shift for 15° snap)',
  '请先单击单个格子再清空或删除': 'Click a single cell first to clear or delete',
  '清空当前格图片 (Delete)': 'Clear cell image (Delete)',
  '删除当前空格 (Delete)': 'Delete empty cell (Delete)',
  '删除选中图片 (Delete)': 'Delete selected layer (Delete)',
  '关闭文件': 'Close file',

  // 防伪制作工作台 (Security Studio)
  '切换到防伪制作工作台 (⌘3)': 'Switch to Security Studio (⌘3)',
  '导入 Logo 或图形作为防伪掩模 (⌘O)': 'Import Logo / Image as security mask (⌘O)',
  '复制防伪矢量 SVG (⇧⌘C)': 'Copy Security Vector SVG (⇧⌘C)',
  '导出防伪矢量文件 (⌘S / ⇧⌘E)': 'Export Security Vector (⌘S / ⇧⌘E)',
  '防伪模式': 'Security Mode',
  '浮雕底纹': 'Relief',
  '团花花边': 'Guilloché',
  '版画雕刻': 'Intaglio',
  '潜影折光': 'Latent',
  '微缩文字': 'Microtext',
  '防复印': 'Void Copy',
  '防复印底纹': 'Void Pattern',
  '折光检视': 'Tilt Check',
  '模拟复印': 'Copy Sim',
  '曲线': 'Curves',
  '防伪工具箱': 'Security Tools',
  '缩放检视': 'Zoom',
  '拖动': 'Drag',
  '平移画布': 'Pan',
  '真矢量 PDF / SVG 进 CDR': 'True Vector PDF / SVG for CDR',
  '松手导入为防伪图案掩模': 'Drop to use as security mask',
  '支持 Logo / 文字图 / PNG / JPG / SVG': 'Supports Logo / Text art / PNG / JPG / SVG',
  '防伪设计': 'Design',
  'CDR 导出': 'CDR Export',
  '经典防伪预设': 'Security Presets',
  '6 种工艺': '6 Styles',
  '经典流波浮雕': 'Relief Wave',
  '双色防伪团花': 'Dual Rosette',
  '钞票版画雕刻': 'Intaglio Art',
  '正交折光潜影': 'Ortho Latent',
  '波浪微缩防伪': 'Wave Micro',
  '复印显字底纹': 'Void Copy',
  '防伪文字 / 图形': 'Text / Graphic Mask',
  '文字': 'Text',
  'Logo图': 'Logo',
  '图文': 'Both',
  '主文字': 'Main',
  '副文字': 'Subtext',
  '输入防伪品牌名或文字…': 'Brand or security text…',
  '可选英文 / 编号（留空则单行）': 'Optional subtitle / code',
  '宋体': 'Song',
  '黑体': 'Sans',
  '楷书': 'Kaiti',
  '仿宋': 'FangSong',
  '圆体': 'Rounded',
  '行楷': 'Callig',
  '隶书': 'Clerical',
  '衬线': 'Didot',
  '粗黑': 'Heavy',
  '等宽': 'Mono',
  '文字行 · 点选行调字体': 'Text Lines · Click row for font',
  '+ 添加行': '+ Add Line',
  '新增一行防伪文字（最多 6 行）': 'Add a text line (up to 6)',
  '删除此行': 'Remove line',
  '最多支持 6 行防伪文字': 'Up to 6 text lines supported',
  '当前行字号权重': 'Selected Line Size',
  '整体字号占比': 'Overall Scale',
  '字号占比': 'Text Scale',
  '字距微调': 'Letter Spacing',
  '未导入 Logo / 图像': 'No logo / image loaded',
  '清除': 'Clear',
  '导入图片 / Logo': 'Import Logo',
  '引入描摹当前图': 'Use Active Trace',
  '掩模阈值': 'Mask Threshold',
  '反相掩模（阴刻 / 阳刻）': 'Invert Mask (Emboss / Deboss)',
  '浮雕底纹参数': 'Relief Parameters',
  '团花花边参数': 'Guilloché Parameters',
  '版画雕刻参数': 'Intaglio Parameters',
  '潜影折光参数': 'Latent Parameters',
  '微缩文字参数': 'Microtext Parameters',
  '防复印底纹参数': 'Void Pattern Parameters',
  '底纹线型': 'Wave Pattern',
  '流波': 'Flow',
  '扭波': 'Twist',
  '正弦': 'Sine',
  '同心': 'Rings',
  '菱网': 'Mesh',
  '浮雕方式': 'Relief Mode',
  '顶光浮雕': 'Top-Lit',
  '底光浮雕': 'Bottom-Lit',
  '上凸台阶': 'Raise Step',
  '下凹台阶': 'Sink Step',
  '错相折光': 'Phase Shift',
  '浮雕错位高度': 'Relief Offset',
  '波浪振幅': 'Wave Amplitude',
  '波浪频率': 'Wave Frequency',
  '边缘斜坡平滑': 'Edge Smoothness',
  '锐利台阶': 'Crisp Step',
  '大落差遮挡消隐': 'Deep-Relief Occlusion',
  '错位大于 1 倍线距时开启，避免跨行交叉': 'Hides overlapping lines when offset exceeds 1× pitch',
  '构图形式': 'Composition',
  '团花+花边': 'Full Cert',
  '中心团花': 'Rosette',
  '四边花边': 'Border',
  '花瓣对称数': 'Petals',
  '交织股数': 'Strands',
  '花边带宽': 'Border Width',
  '扭转张力': 'Twist Factor',
  '花边波节数': 'Border Waves',
  '雕刻线族': 'Engraving Lines',
  '波浪': 'Wave',
  '水平': 'Horiz',
  '交叉': 'Cross',
  '螺旋': 'Spiral',
  '亮部最细线宽': 'Min Width',
  '暗部最粗线宽': 'Max Width',
  '灰度反差伽马': 'Tone Gamma',
  '波浪起伏幅度': 'Wave Swing',
  '潜影栅线角度': 'Grating Orientation',
  '半周期错相': '180° Phase',
  '背景与隐藏文字采用完全相同的线距与极细线宽，平视均匀隐蔽，侧光折光或光栅片下清晰显影。点上方「折光检视」可高亮核对位置。': 'Background and hidden text share identical pitch & hairline width. Use "Tilt Check" above to inspect placement.',
  '微缩内容': 'Microtext',
  '循环排布的防伪微缩文字…': 'Repeating microtext string…',
  '排布方式': 'Layout',
  '满版波浪': 'Waves',
  '微缩边框': 'Border',
  '同心圆环': 'Rings',
  '浮雕微缩': 'Relief',
  '微缩字高': 'Cap Height',
  '行间距': 'Row Spacing',
  '波浪起伏': 'Wave Amp',
  '自动转曲矢量路径': 'Convert Text to Outlines',
  '开启后导入 CorelDRAW 绝不缺字库': 'Zero missing fonts when opened in CorelDRAW / AI',
  '基准墨量密度': 'Ink Coverage',
  '隐藏字大点间距': 'Hidden Dot Pitch',
  '背景微点间距': 'BG Micro Pitch',
  '隐藏度平衡微调': 'Stealth Balance',
  '叠加肉眼混淆波纹': 'Camouflage Wave Overlay',
  '点上方「模拟复印」验证复印显字效果': 'Click "Copy Sim" above to preview copier reveal',
  '线宽 · 墨色 · 物理尺寸': 'Stroke · Ink · Size',
  'mm 印前精度': 'mm Prepress',
  '底纹线距': 'Line Pitch',
  '线条粗细': 'Stroke Width',
  '主专色': 'Ink 1',
  '副专色': 'Ink 2',
  '双色套印': '2-Color',
  '物理幅面 (mm)': 'Physical Size (mm)',
  '60圆标': '60 Seal',
  '宽': 'W',
  '高': 'H',
  '外框形状': 'Outer Shape',
  '圆角框': 'Rounded',
  '直角框': 'Rect',
  '圆形': 'Circle',
  '椭圆形': 'Ellipse',
  '半圆形': 'Half Circle',
  '胶囊形': 'Capsule',
  '切角框': 'Chamfer',
  '盾牌标': 'Shield',
  '椭圆': 'Ellipse',
  '正圆': 'Circle',
  '圆角矩形外框': 'Rounded rectangle frame',
  '直角矩形外框': 'Sharp 90° rectangle frame',
  '正圆形外框': 'Perfect circle frame',
  '椭圆形外框': 'Full ellipse frame',
  '180° 平底半圆形外框': '180° flat-base semicircle frame',
  '胶囊 / 跑道形外框': 'Stadium / capsule pill frame',
  '八角切角牌外框': 'Beveled octagon chamfer frame',
  '防伪盾牌徽章外框': 'Security crest shield frame',
  '外框圆角半径': 'Corner Radius',
  '外框切角大小': 'Chamfer Size',
  '显示外框裁切细线': 'Show Outer Hairline Frame',
  'CDR / 印前输出格式': 'CDR / Prepress Export',
  '矢量 SVG': 'Vector SVG',
  '高清 PNG': 'HD PNG',
  '1:1 物理毫米真矢量 PDF（原生细线描边 + 闭合曲线），直接拖入 CorelDRAW / AI 即可改线宽、套专色或出菲林。': '1:1 physical mm true-vector PDF (hairline strokes & closed curves), ready for CorelDRAW / AI spot inks & plates.',
  'CorelDRAW 友好纯矢量 SVG（含物理 mm 尺寸与按层分组，所有外框已数学裁切，零 clipPath 兼容异常）。': 'CDR-ready true-vector SVG with mm dimensions, named layers & analytically clipped borders (zero clipPath bugs).',
  '超高分辨率印刷级 PNG 位图（支持 300 / 600 / 1200 DPI），适合数码快印或快速发客户确认稿。': 'High-res print PNG (300 / 600 / 1200 DPI) for digital proofing & client approval.',
  '按图层合并为复合曲线': 'Merge Compound Path per Layer',
  '导入 CDR 点一下即选中整层底纹': 'One-click layer selection in CorelDRAW',
  '印刷分辨率 (DPI)': 'Print Resolution (DPI)',
  '导出包含纯白底板': 'Include White Backdrop',
  '导出真矢量 PDF': 'Export Vector PDF',
  '导出矢量 SVG': 'Export Vector SVG',
  '一键复制 SVG': 'Copy SVG',
  '印前规格核验': 'Prepress Spec Check',
  '✓ 满足印前最细线标准': '✓ Print Hairline OK',
  '⚠ 线宽偏细 · 建议 ≥ 0.08 mm': '⚠ Thin · Suggest ≥ 0.08 mm',
  '物理幅面': 'Dimensions',
  '矢量规模': 'Vector Count',
  '最细线条': 'Min Hairline',
  '外框裁切': 'Border Clip',
  '数学精确修剪 · 零 clipPath': 'Exact Trim · Zero clipPath',
  'CDR 兼容': 'CDR Ready',
  '按专色分层 · 微缩字已转曲': 'Spot Layers · Outlined Text',
  '纯矢量防伪曲线 · 导入 CDR 可直接改线宽与专色': 'True vector security curves · Ready for CDR stroke & spot-color edits',
  '已套用防伪预设': 'Applied security preset',
  '已重置当前防伪模式默认参数': 'Reset security mode defaults',
  '已载入防伪图形掩模': 'Loaded security graphic mask',
  '描摹工作台暂无图片': 'No active image in Vector Trace',
  '请先在「图片描摹」中打开一张 Logo 或文字图片': 'Open a logo or image in Vector Trace first',
  '已复制防伪矢量 SVG': 'Security SVG copied',
  '防伪 SVG 导出成功': 'Security SVG exported',
  '高清 PNG 导出成功': 'HD PNG exported',
  '已载入图形': 'Graphic loaded',
  '抓手平移画布 · 滚轮精密放大检查微缩与细线': 'Pan canvas · Scroll to inspect microtext & hairlines',
  '导入 Logo / 图片作为防伪掩模 (⌘O)': 'Import Logo / Image mask (⌘O)',
  '一键引入「图片描摹」当前图片作为防伪图案': 'Use active image from Vector Trace as mask',
  '反相掩模（凹凸/阴刻阳刻切换）': 'Invert mask (Emboss / Deboss)',
  '重置当前防伪模式默认参数': 'Reset current security mode defaults',
  '波浪底纹错位浮雕（支持文字与 Logo 掩模）': 'Wave relief displacement (supports text & logo masks)',
  '多瓣扭索团花与四边防伪花边': 'Parametric guilloché rosettes & seamless borders',
  '钞票雕刻风格灰度调制线宽': 'Banknote intaglio tone-modulated engraving lines',
  '正交栅线 / 错相折光潜影': 'Orthogonal grating / phase-shift latent image',
  '防伪微缩文字底纹与边框（自动转曲）': 'Security microtext waves, borders & rings (outlined)',
  '大小网点防复印显字底纹': 'Copy-evident dual-pitch void pantograph background',
  '预览高亮隐藏潜影区域（不影响导出颜色）': 'Highlight hidden latent region (preview only)',
  '模拟 600 DPI 复印机低通滤波后隐藏字显现效果（仅预览）': 'Simulate 600 DPI copier reveal (preview only)',
};

// 动态模板句式翻译（处理带数字、颜色、文件名的运行时文案）
const DYNAMIC_RULES = [
  [/^第 (\d+) 格 · 双击选图或拖入$/, 'Cell $1 · Dbl-click or drop'],
  [/^第 (\d+) 格 · 空$/, 'Cell $1 · Empty'],
  [/^第 (\d+) 格 · (.+)$/, 'Cell $1 · $2'],
  [/^第 (\d+) 格$/, 'Cell $1'],
  [/^删除第 (\d+) 格$/, 'Delete Cell $1'],
  [/^已删除第 (\d+) 格$/, 'Deleted Cell $1'],
  [/^已清空第 (\d+) 格图片$/, 'Cleared Cell $1'],
  [/^已放入第 (\d+) 格$/, 'Placed in Cell $1'],
  [/^已拖入第 (\d+) 格$/, 'Dropped into Cell $1'],
  [/^(\d+) 格 · (\d+) 套$/, '$1 Cells · $2 layouts'],
  [/^裁切中 · (\d+)\/(\d+) 格$/, 'Cropping · $1/$2'],
  [/^整体 · (\d+)\/(\d+) 格$/, 'Canvas · $1/$2'],
  [/^(\d+)\s*\/\s*(\d+)\s*格$/, (_, a, b) => `${a} / ${b} ${Number(b) === 1 ? 'cell' : 'cells'}`],
  [/^(\d+)\s*格$/, (_, n) => `${n} ${Number(n) === 1 ? 'Cell' : 'Cells'}`],
  [/^(\d+)\s*项$/, (_, n) => `${n} ${Number(n) === 1 ? 'item' : 'items'}`],
  [/^(\d+)\s*张$/, (_, n) => `${n} ${Number(n) === 1 ? 'file' : 'files'}`],
  [/^(\d+)\s*色$/, (_, n) => `${n} ${Number(n) === 1 ? 'color' : 'colors'}`],
  [/^(\d+)\s*主色$/, (_, n) => `${n} ${Number(n) === 1 ? 'primary' : 'primaries'}`],
  [/^(\d+)\s*色锁定$/, '$1 locked'],
  [/^(\d+)\s*图层$/, (_, n) => `${n} ${Number(n) === 1 ? 'layer' : 'layers'}`],
  [/^已选 (\d+) 项$/, '$1 selected'],
  [/^已删 (\d+) 条$/, '$1 removed'],
  [/^(\d+) 保留 · (\d+) 已隐藏$/, '$1 active · $2 hidden'],
  [/^已隐藏 (\d+) 色$/, '$1 hidden'],
  [/^(\d+) \/ (\d+) 已描$/, '$1 / $2 traced'],
  [/^(\d+)色 · (.+)$/, '$1c · $2'],
  [/^原图 · (.+)$/, 'Orig · $1'],
  [/^矢量 · (.+)$/, 'Vec · $1'],
  [/^(\d+) 色（已去底\/隐藏 (\d+)）· (\d+) ms$/, (_, n, h, ms) => `${n} ${Number(n) === 1 ? 'color' : 'colors'} (${h} hidden) · ${ms} ms`],
  [/^(\d+) 色 · (\d+) ms$/, (_, n, ms) => `${n} ${Number(n) === 1 ? 'color' : 'colors'} · ${ms} ms`],
  [/^(\d+) 条矢量路径$/, (_, n) => `${n} vector ${Number(n) === 1 ? 'path' : 'paths'}`],
  [/^品牌色板 · (\d+)色$/, 'Brand · $1c'],
  [/^主色 (#[0-9A-F]{6})$/i, 'Primary $1'],
  [/^识别底色 (#[0-9A-F]{6})$/i, 'Detected BG $1'],
  [/^点击移除 (#[0-9A-F]{6})$/i, 'Click to remove $1'],
  [/^一键引入描摹队列 \((\d+)\)$/, 'Import Traced Queue ($1)'],
  [/^自由缩放 (\d+)% × (\d+)%$/, 'Free Scale $1% × $2%'],
  [/^自由缩放 (\d+)%$/, 'Free Scale $1%'],
  [/^应用自定义预设：(.+)$/, 'Apply custom preset: $1'],
  [/^已套用模板：(.+)$/, 'Applied template: $1'],
  [/^已删除 (\d+) 个节点$/, 'Deleted $1 node(s)'],
  [/^已拉直 (\d+) 条曲线段$/, 'Straightened $1 segment(s)'],
  [/^已清理 (\d+) 条碎路径$/, 'Pruned $1 tiny path(s)'],
  [/^面积 < (.+) px²$/, 'Area < $1 px²'],
  [/^剩余 (.+) 条$/, '$1 remaining'],
  [/^可再撤销 (\d+) 步$/, '$1 undo step(s) left'],
  [/^还可重做 (\d+) 步$/, '$1 redo step(s) left'],
  [/^批量处理中 \((\d+)\/(\d+)\)$/, 'Batch processing ($1/$2)'],
  [/^共导出 (\d+) 个 SVG 文件$/, 'Exported $1 SVG file(s)'],
  [/^(\d+) 张已就绪$/, '$1 file(s) ready'],
  [/^(.+) · 按颜色分组$/, '$1 · Grouped by color'],
  [/^(.+) · (\d+) 条路径$/, '$1 · $2 paths'],
  [/^(.+) · 保留矢量图层$/, '$1 · Vector layers preserved'],
  [/^(.+) 拼图导出成功$/, '$1 collage exported'],
  [/^(.+)（点 ☆ 可设为启动默认）$/, '$1 (click ☆ to set as startup default)'],
  [/^(.+)（按住 ⌥ 点击可直接隐藏）$/, '$1 (⌥Click to hide directly)'],
  [/^(\d+) 色 · OKLab 吸附已开启$/, '$1 colors · OKLab snap active'],
  [/^(\d+) × (\d+) px · 正在自动描摹$/, '$1 × $2 px · Auto-tracing…'],
  [/^(\d+) × (\d+) px（基于冻结原图重采样）$/, '$1 × $2 px (resampled from source)'],
  [/^已裁切画布为 (\d+) × (\d+) px$/, 'Cropped canvas to $1 × $2 px'],
  [/^已填入 (\d+) 个网格$/, 'Placed into $1 grid cell(s)'],
  [/^其余 (\d+) 张已存入下方素材托盘$/, '$1 remaining image(s) saved in asset tray'],
  [/^已添加 (\d+) 张素材到拼图$/, 'Added $1 image(s) to collage'],
  [/^间距 (\d+)px · (\d+) 张图片$/, 'Spacing $1px · $2 image(s)'],
  [/^已统一宽度为 (\d+)px$/, 'Matched width to $1px'],
  [/^已统一高度为 (\d+)px$/, 'Matched height to $1px'],
  [/^已删除 (\d+) 个图层$/, 'Deleted $1 layer(s)'],
  [/^已引入 (\d+) 张描摹图片$/, 'Imported $1 traced image(s)'],
  [/^(.+) · 滚轮缩放 \/ 拖动取景$/, '$1 · Scroll to zoom / Drag to pan'],
  [/^(.+) \((\d+)×(\d+)\) · 点击或拖入目标格$/, '$1 ($2×$3) · Click or drag to a cell'],
  [/^网格拼图 · 第 (\d+)\/(\d+) 格（已放 (\d+) 张）· 点画布外选整体或 (?:⌘V|Ctrl\+V) 粘贴$/, 'Grid · Cell $1/$2 ($3 placed) · Click outside for canvas or press ⌘V'],
  [/^自由拼图 · 已选整体画布（(\d+) 图层）· 左侧工具栏可旋转 \/ 镜像 \/ 裁切$/, 'Freeform · Canvas selected ($1 layers) · Rotate / Flip / Crop on left rail'],
  [/^自由拼图 · 已选 (\d+) \/ (\d+) 个图层 · 方向键可微调位置 · 点画布外全选$/, 'Freeform · $1 / $2 selected · Arrow keys nudge · Click outside for all'],
  [/^自由拼图 · (\d+) 个图层 · 拖入图片或点下方素材开始拼图$/, 'Freeform · $1 layer(s) · Drop images or click assets below'],
  // 网格模板名称与描摹状态徽章片段
  [/^第 (\d+) 行字体$/, 'Line $1 Font'],
  [/^输入第 (\d+) 行文字…$/, 'Enter line $1 text…'],
  [/^(\d+)\s*瓣$/, '$1 petals'],
  [/^(\d+)\s*股$/, '$1 strands'],
  [/^(\d+)\s*节$/, '$1 waves'],
  [/^(\d+)\s*图层 · ([\d,]+)\s*曲线$/, (_, l, c) => `${l} ${Number(l) === 1 ? 'layer' : 'layers'} · ${c} ${c === '1' ? 'curve' : 'curves'}`],
  [/^([\d,]+)\s*条纯矢量曲线 · 导入 CDR 可直接改线宽与专色$/, '$1 pure vector curves · Ready for CDR edits'],
  [/^导出 (\d+) DPI PNG$/, 'Export $1 DPI PNG'],
  [/^(.+) × (.+) mm · (浮雕底纹|团花花边|版画雕刻|潜影折光|微缩文字|防复印底纹)$/, (_, w, h, m) => `${w} × ${h} mm · ${ZH_TO_EN[m] || m}`],
  [/^(浮雕底纹|团花花边|版画雕刻|潜影折光|微缩文字|防复印底纹) · (.+)$/, (_, m, fmt) => `${ZH_TO_EN[m] || m} · ${translateText(fmt)}`],
  [/^CDR 矢量 SVG$/, 'CDR Vector SVG'],
  [/^高清 PNG (\d+)DPI$/, 'HD PNG $1 DPI'],
  [/^(.+) · 可直接粘贴至 CDR \/ AI$/, '$1 · Ready to paste into CDR / AI'],
  [/^(.+) · 按防伪图层分组$/, '$1 · Grouped by security layer'],
  [/^(.+) \(1:1 物理尺寸\)$/, '$1 (1:1 physical mm)'],
  [/^网格拼图 · (.+)$/, 'Grid · $1'],
  [/^自由拼图 · (.+)$/, 'Freeform · $1'],
  [/^(?:上|左|右|下|中|三|四|五|六|杂志|错位|\d×\d).*(?:格|栏|行|大|小|均分|环绕).*$/, (m) => translateTemplateName(m)],
  [/^(.+?) · (无缝|叠层|已重采样|预览缩放)(.*)$/, (_, a, b, c) => {
    const map = { '无缝': 'Cutout', '叠层': 'Stacked', '已重采样': 'Resampled', '预览缩放': 'Preview' };
    return `${translateText(a)} · ${map[b] || b}${translateText(c)}`;
  }],
  [/^ · (无缝|叠层|已重采样|预览缩放)$/, (_, b) => {
    const map = { '无缝': 'Cutout', '叠层': 'Stacked', '已重采样': 'Resampled', '预览缩放': 'Preview' };
    return ` · ${map[b] || b}`;
  }],
  [/^(分水岭|聚类|黑白|渐变取轮廓|品牌色板) · (像素|折线|样条)$/, (_, a, b) => `${ZH_TO_EN[a] || a} · ${ZH_TO_EN[b] || b}`],
  [/^对比度 ([+-]\d+)(?: · 亮度 ([+-]\d+))?$/, (_, c, b) => (b ? `Contrast ${c} · Brightness ${b}` : `Contrast ${c}`)],
  [/^亮度 ([+-]\d+)$/, 'Brightness $1'],
];

function translateTemplateName(name) {
  return name
    .replace(/（均分）/g, ' (Even)')
    .replace(/田字格/g, 'Grid')
    .replace(/六宫格/g, 'Grid')
    .replace(/八宫格/g, 'Grid')
    .replace(/九宫格/g, 'Grid')
    .replace(/十宫格/g, 'Grid')
    .replace(/竖六格/g, 'Vertical')
    .replace(/竖八格/g, 'Vertical')
    .replace(/竖十格/g, 'Vertical')
    .replace(/杂志错位6格/g, 'Magazine 6')
    .replace(/错位/g, 'Staggered')
    .replace(/三竖栏/g, '3 Columns')
    .replace(/三横行/g, '3 Rows')
    .replace(/四竖栏/g, '4 Columns')
    .replace(/四横行/g, '4 Rows')
    .replace(/五竖栏/g, '5 Columns')
    .replace(/五横行/g, '5 Rows')
    .replace(/六竖栏/g, '6 Columns')
    .replace(/左上大图/g, 'Top-Left Hero')
    .replace(/环绕(\d+)格/g, 'Wrap $1')
    .replace(/四周(\d+)格/g, 'Around $1')
    .replace(/上大图/g, 'Top Hero')
    .replace(/左大图/g, 'Left Hero')
    .replace(/右大图/g, 'Right Hero')
    .replace(/中1大/g, 'Center Hero')
    .replace(/中1横/g, 'Mid Row')
    .replace(/右上/g, 'TR ')
    .replace(/左(\d+)竖/g, 'L$1 Cols')
    .replace(/左(\d+)大/g, 'L$1 Hero')
    .replace(/右(\d+)大/g, 'R$1 Hero')
    .replace(/上(\d+)大/g, 'T$1 Hero')
    .replace(/下(\d+)大/g, 'B$1 Hero')
    .replace(/左(\d+)小/g, 'L$1')
    .replace(/右(\d+)小/g, 'R$1')
    .replace(/上(\d+)小/g, 'T$1')
    .replace(/下(\d+)小/g, 'B$1')
    .replace(/左(\d+)/g, 'L$1 ')
    .replace(/右(\d+)/g, 'R$1')
    .replace(/上(\d+)/g, 'T$1 ')
    .replace(/下(\d+)/g, 'B$1')
    .replace(/中(\d+)/g, 'M$1')
    .replace(/\s+/g, ' ')
    .trim();
}

let currentLang = (() => {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'en' ? 'en' : 'zh';
  } catch {
    return 'zh';
  }
})();

const textOrigMap = new WeakMap(); // Text -> original zh string
const attrOrigMap = new WeakMap(); // Element -> { title?, placeholder?, 'aria-label'? }
const TRANSLATABLE_ATTRS = ['title', 'placeholder', 'aria-label'];
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'CANVAS', 'PATH', 'POLYLINE', 'POLYGON', 'CIRCLE', 'RECT', 'LINE']);
const SKIP_IDS = new Set(['artMetaName', 'vecSvg', 'sideVecSvg', 'nodeSvg']);
const SKIP_CLASSES = ['batch-name', 'col-layer-name'];

const listeners = new Set();
let applyingDom = false;
let observer = null;
let scheduledNodes = new Set();
let flushQueued = false;

function formatForHost(str) {
  if (!str) return str;
  let out = formatPlatformText(str);
  if (bridge.isWindows()) {
    out = out.replace(/\bFinder\b/g, 'Explorer');
  }
  return out;
}

export function translateText(raw) {
  if (!raw || typeof raw !== 'string') return raw;
  const trimmed = raw.trim();
  if (!trimmed) return raw;
  if (!CJK_RE.test(trimmed)) return raw;

  let hit = ZH_TO_EN[trimmed];
  if (hit === undefined) {
    for (const [re, rep] of DYNAMIC_RULES) {
      if (re.test(trimmed)) {
        hit = typeof rep === 'function' ? trimmed.replace(re, rep) : trimmed.replace(re, rep);
        break;
      }
    }
  }
  if (hit === undefined) return raw;

  const formatted = formatForHost(hit);
  // 保留原始首尾空白（用于混合文本节点，如 "拖入图片，或按 " + <kbd> + " 直接粘贴"）
  const lead = raw.match(/^\s*/)[0];
  const trail = raw.match(/\s*$/)[0];
  return `${lead}${formatted}${trail}`;
}

function shouldSkipElement(el) {
  if (!el || el.nodeType !== 1) return false;
  if (SKIP_TAGS.has(el.tagName)) return true;
  if (el.id && SKIP_IDS.has(el.id)) return true;
  if (el.hasAttribute('data-i18n-skip')) return true;
  for (const cls of SKIP_CLASSES) {
    if (el.classList?.contains(cls)) return true;
  }
  return false;
}

function isInsideSkipped(node) {
  let cur = node.nodeType === 1 ? node : node.parentElement;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    if (shouldSkipElement(cur)) return true;
    cur = cur.parentElement;
  }
  return false;
}

function processTextNode(node) {
  if (!node || node.nodeType !== 3) return;
  const parent = node.parentElement;
  if (!parent || isInsideSkipped(parent)) return;
  const val = node.nodeValue || '';
  if (!val.trim()) return;

  if (CJK_RE.test(val)) {
    textOrigMap.set(node, val);
    if (currentLang === 'en') {
      const override = parent.dataset?.i18nEn;
      const en = override !== undefined ? formatForHost(override) : translateText(val);
      if (en !== val) node.nodeValue = en;
    }
  } else if (currentLang === 'zh' && textOrigMap.has(node)) {
    const orig = textOrigMap.get(node);
    const override = parent.dataset?.i18nEn;
    const expectedEn = override !== undefined ? formatForHost(override) : translateText(orig);
    if (val === expectedEn) {
      node.nodeValue = formatPlatformText(orig);
    }
  }
}

function processElementAttrs(el) {
  if (!el || el.nodeType !== 1 || shouldSkipElement(el)) return;
  let cache = attrOrigMap.get(el);
  for (const attr of TRANSLATABLE_ATTRS) {
    if (!el.hasAttribute(attr)) continue;
    const val = el.getAttribute(attr) || '';
    if (!val.trim()) continue;
    if (CJK_RE.test(val)) {
      if (!cache) {
        cache = {};
        attrOrigMap.set(el, cache);
      }
      cache[attr] = val;
      if (currentLang === 'en') {
        const en = translateText(val);
        if (en !== val) el.setAttribute(attr, en);
      }
    } else if (currentLang === 'zh' && cache && cache[attr]) {
      const orig = cache[attr];
      if (val === translateText(orig)) {
        el.setAttribute(attr, formatPlatformText(orig));
      }
    }
  }
}

function walkSubtree(root) {
  if (!root) return;
  if (root.nodeType === 3) {
    processTextNode(root);
    return;
  }
  if (root.nodeType === 1) {
    if (shouldSkipElement(root)) return;
    processElementAttrs(root);
  }
  const walker = document.createTreeWalker(
    root,
    NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
    {
      acceptNode(n) {
        if (n.nodeType === 1 && shouldSkipElement(n)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    }
  );
  let cur;
  while ((cur = walker.nextNode())) {
    if (cur.nodeType === 3) processTextNode(cur);
    else if (cur.nodeType === 1) processElementAttrs(cur);
  }
}

function updateLangButton() {
  const btn = document.getElementById('btnLang');
  if (!btn) return;
  const label = btn.querySelector('.lang-code');
  if (label) label.textContent = currentLang === 'en' ? '中' : 'EN';
  btn.title = currentLang === 'en' ? '切换为中文界面' : 'Switch to English UI';
  btn.setAttribute('aria-label', btn.title);
}

export function applyI18nToTree(root = document.body) {
  if (!root) return;
  applyingDom = true;
  try {
    walkSubtree(root);
    document.title = currentLang === 'en'
      ? 'TraceStudio2 — Vector Tracer & Collage'
      : '描摹工作台 TraceStudio2';
    updateLangButton();
  } finally {
    applyingDom = false;
  }
}

function scheduleFlush(node) {
  scheduledNodes.add(node);
  if (flushQueued) return;
  flushQueued = true;
  queueMicrotask(() => {
    flushQueued = false;
    const batch = Array.from(scheduledNodes);
    scheduledNodes.clear();
    if (currentLang !== 'en') {
      // 中文模式下仍记录新写入的中文原文，便于随时切英文
      applyingDom = true;
      try {
        for (const n of batch) {
          if (n.isConnected) walkSubtree(n);
        }
      } finally {
        applyingDom = false;
      }
      return;
    }
    applyingDom = true;
    try {
      for (const n of batch) {
        if (n.isConnected) walkSubtree(n);
      }
    } finally {
      applyingDom = false;
    }
  });
}

export function getLang() {
  return currentLang;
}

export function setLang(lang, persist = true) {
  const next = lang === 'en' ? 'en' : 'zh';
  currentLang = next;
  if (persist) {
    try { localStorage.setItem(STORAGE_KEY, next); } catch {}
  }
  document.documentElement.lang = next === 'en' ? 'en' : 'zh-CN';
  document.documentElement.setAttribute('data-lang', next);
  applyI18nToTree(document.body);
  for (const fn of listeners) {
    try { fn(next); } catch (err) { console.error(err); }
  }
  // 通知液态玻璃分段胶囊重新测量按钮宽度并重绘 GPU 纹理
  requestAnimationFrame(() => window.__lgRefreshAll?.());
}

export function toggleLang() {
  setLang(currentLang === 'en' ? 'zh' : 'en', true);
}

export function onLangChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function initI18n() {
  document.documentElement.lang = currentLang === 'en' ? 'en' : 'zh-CN';
  document.documentElement.setAttribute('data-lang', currentLang);
  applyI18nToTree(document.body);

  const btn = document.getElementById('btnLang');
  if (btn && !btn.dataset.i18nBound) {
    btn.dataset.i18nBound = '1';
    btn.addEventListener('click', () => toggleLang());
  }

  if (!observer && document.body) {
    observer = new MutationObserver((records) => {
      if (applyingDom) return;
      for (const rec of records) {
        if (rec.type === 'characterData' && rec.target) {
          scheduleFlush(rec.target);
        } else if (rec.type === 'attributes' && rec.target) {
          scheduleFlush(rec.target);
        } else if (rec.type === 'childList') {
          for (const added of rec.addedNodes) {
            if (added.nodeType === 1 || added.nodeType === 3) scheduleFlush(added);
          }
        }
      }
    });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: TRANSLATABLE_ATTRS,
    });
  }

  window.__tsI18n = {
    getLang,
    setLang,
    toggleLang,
    translateText,
    applyI18nToTree,
  };
}
