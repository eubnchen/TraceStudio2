using System.Diagnostics;
using System.Drawing.Imaging;
using System.Globalization;
using System.Net;
using System.Net.Http;
using System.Net.Sockets;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace TraceStudio;

internal sealed class MainForm : Form
{
    private const string VirtualHost = "app.tracestudio.local";
    private const int MaxRemoteBytes = 40 * 1024 * 1024;
    private const int TraceTimeoutMs = 120_000;
    private static readonly HttpClient Http = new(new SocketsHttpHandler
    {
        AllowAutoRedirect = false,
        ConnectTimeout = TimeSpan.FromSeconds(10),
    }) { Timeout = TimeSpan.FromSeconds(20) };
    private static readonly CultureInfo Inv = CultureInfo.InvariantCulture;
    private static readonly string AppVersion =
        typeof(MainForm).Assembly.GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion?.Split('+')[0]
        ?? typeof(MainForm).Assembly.GetName().Version?.ToString(3)
        ?? "1.3.0";

    private static readonly HashSet<string> SupportedExts = new(StringComparer.OrdinalIgnoreCase)
    {
        "png", "jpg", "jpeg", "webp", "gif", "bmp", "tif", "tiff", "ico", "svg", "heic", "heif", "avif"
    };

    private static readonly Dictionary<string, string> MimeMap = new(StringComparer.OrdinalIgnoreCase)
    {
        ["png"] = "image/png",
        ["jpg"] = "image/jpeg",
        ["jpeg"] = "image/jpeg",
        ["webp"] = "image/webp",
        ["gif"] = "image/gif",
        ["bmp"] = "image/bmp",
        ["tif"] = "image/tiff",
        ["tiff"] = "image/tiff",
        ["ico"] = "image/x-icon",
        ["svg"] = "image/svg+xml",
        ["heic"] = "image/heic",
        ["heif"] = "image/heif",
        ["avif"] = "image/avif",
    };

    private string[] _initialFiles;
    private bool _hostReady;
    private readonly bool _enableDevTools;
    private readonly string _appDir;
    private readonly string _webDir;
    private readonly string _vtracerExe;
    private readonly string _vectorFreeExe;
    private readonly string _stateDir;
    private readonly WebView2 _webView = new() { Dock = DockStyle.Fill };

    private readonly object _traceLock = new();
    private CancellationTokenSource? _activeTraceCts;
    private Process? _activeTraceProc;

    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int attrValue, int attrSize);

    public MainForm(string[] initialFiles, bool enableDevTools)
    {
        _initialFiles = initialFiles;
        _enableDevTools = enableDevTools;
        _appDir = AppContext.BaseDirectory;
        _webDir = Path.Combine(_appDir, "web");
        _vtracerExe = Path.Combine(_appDir, "bin", "vtracer.exe");
        _vectorFreeExe = Path.Combine(_appDir, "bin", "vectorfree-cli.exe");
        _stateDir = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "TraceStudio2");

        Text = "描摹工作台 TraceStudio2";
        AutoScaleMode = AutoScaleMode.Dpi;
        Width = 1440;
        Height = 900;
        MinimumSize = new Size(1040, 680);
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(0xF7, 0xF8, 0xFA);
        KeyPreview = true;
        RestoreWindowBounds();

        try
        {
            var exeIcon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            if (exeIcon != null) Icon = exeIcon;
        }
        catch { }

        Controls.Add(_webView);
        Load += async (_, _) => await InitWebViewAsync();
        FormClosing += (_, _) =>
        {
            SaveWindowBounds();
            CancelActiveTrace();
        };
    }

    private async Task InitWebViewAsync()
    {
        if (!Directory.Exists(_webDir) || !File.Exists(Path.Combine(_webDir, "index.html")))
        {
            MessageBox.Show(
                $"缺少前端资源目录：\n{_webDir}\n\n请保持 TraceStudio2.exe、WebView2Loader.dll、bin 与 web 文件夹在同一目录内。",
                "描摹工作台 TraceStudio2",
                MessageBoxButtons.OK,
                MessageBoxIcon.Error);
            Close();
            return;
        }

        string userData = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "TraceStudio2",
            "WebView2");
        Directory.CreateDirectory(userData);

        var env = await CoreWebView2Environment.CreateAsync(null, userData);
        await _webView.EnsureCoreWebView2Async(env);
        _webView.ZoomFactor = 1.0;

        var core = _webView.CoreWebView2;
        core.Settings.IsStatusBarEnabled = false;
        core.Settings.AreDefaultContextMenusEnabled = _enableDevTools;
        core.Settings.AreDevToolsEnabled = _enableDevTools;
        core.Settings.IsZoomControlEnabled = false;
        core.Settings.IsPinchZoomEnabled = false;
        core.Settings.IsBuiltInErrorPageEnabled = true;

        // 允许从资源管理器 / 微信 / QQ / 浏览器直接拖入图片（由前端 drop 精准识别目标网格）
        _webView.AllowExternalDrop = true;

        core.SetVirtualHostNameToFolderMapping(
            VirtualHost,
            _webDir,
            CoreWebView2HostResourceAccessKind.Allow);

        // 拦截所有非本地虚拟主机跳转（防止拖入 file:// 覆盖界面；http/https 交给默认浏览器）
        core.NavigationStarting += (_, e) =>
        {
            if (string.Equals(e.Uri, "about:blank", StringComparison.OrdinalIgnoreCase))
                return;
            if (!Uri.TryCreate(e.Uri, UriKind.Absolute, out var u))
            {
                e.Cancel = true;
                return;
            }
            if (string.Equals(u.Scheme, "https", StringComparison.OrdinalIgnoreCase) &&
                string.Equals(u.Host, VirtualHost, StringComparison.OrdinalIgnoreCase))
            {
                return;
            }
            e.Cancel = true;
            if (u.Scheme is "http" or "https")
            {
                try { Process.Start(new ProcessStartInfo { FileName = e.Uri, UseShellExecute = true }); } catch { }
            }
        };

        // 仅在启用 --devtools 时响应 F12（Ctrl+V 统一在 ProcessCmdKey 处理，避免重复触发）
        core.ProcessFailed += (_, _) => { };
        _webView.KeyDown += (_, e) =>
        {
            if (e.KeyCode == Keys.F12 && _enableDevTools)
            {
                core.OpenDevToolsWindow();
            }
        };

        core.WebMessageReceived += async (_, e) =>
        {
            try
            {
                string raw = e.TryGetWebMessageAsString();
                using var doc = JsonDocument.Parse(raw);
                var root = doc.RootElement;
                int id = root.TryGetProperty("id", out var idEl) ? idEl.GetInt32() : 0;
                string action = root.TryGetProperty("action", out var aEl) ? (aEl.GetString() ?? "") : "";
                var data = root.TryGetProperty("data", out var dEl) ? dEl.Clone() : default;
                await HandleBridgeAsync(id, action, data);
            }
            catch (Exception ex)
            {
                Debug.WriteLine($"Bridge parse error: {ex.Message}");
            }
        };

        core.NavigationCompleted += (_, e) =>
        {
            if (!e.IsSuccess) return;
            if (_hostReady) FlushInitialFiles();
        };

        // 屏蔽 WebView2 默认把拖入本地图片直接导航打开
        core.NewWindowRequested += (_, e) => { e.Handled = true; };

        core.Navigate($"https://{VirtualHost}/index.html");
    }

    private void FlushInitialFiles()
    {
        if (!_hostReady || _initialFiles.Length == 0) return;
        var pending = _initialFiles;
        _initialFiles = Array.Empty<string>();
        var encoded = EncodeFilePaths(pending);
        if (encoded.Count > 0)
            EmitEvent("openFilesFromHost", new { files = encoded });
    }

    protected override bool ProcessCmdKey(ref Message msg, Keys keyData)
    {
        if (keyData == (Keys.Control | Keys.V))
        {
            // 仅在剪贴板确实包含图片/文件列表/CF_HTML 本地图片时接管，绝不抢占输入框纯文本粘贴
            bool hasImage = false;
            try
            {
                hasImage = Clipboard.ContainsFileDropList()
                    || Clipboard.ContainsData("PNG")
                    || Clipboard.ContainsImage()
                    || HasHtmlLocalImage();
            }
            catch { }
            if (hasImage && TrySendClipboardImages())
                return true;
        }
        return base.ProcessCmdKey(ref msg, keyData);
    }

    private static List<string> ExtractHtmlLocalImagePaths()
    {
        var paths = new List<string>();
        if (!Clipboard.ContainsText(TextDataFormat.Html)) return paths;
        string html = Clipboard.GetText(TextDataFormat.Html);
        if (string.IsNullOrEmpty(html)) return paths;
        foreach (Match m in Regex.Matches(html, @"<img\b[^>]*?\bsrc\s*=\s*(?:""([^""]+)""|'([^']+)')", RegexOptions.IgnoreCase))
        {
            string raw = (m.Groups[1].Success ? m.Groups[1].Value : m.Groups[2].Value).Replace("&amp;", "&").Trim();
            if (!raw.StartsWith("file:", StringComparison.OrdinalIgnoreCase)) continue;
            if (Uri.TryCreate(raw, UriKind.Absolute, out var u) && u.IsFile && File.Exists(u.LocalPath))
            {
                paths.Add(u.LocalPath);
            }
        }
        return paths;
    }

    private static bool HasHtmlLocalImage() => ExtractHtmlLocalImagePaths().Count > 0;

    private bool TrySendClipboardImages()
    {
        try
        {
            var items = new List<Dictionary<string, object>>();

            // 1. 文件列表（微信/QQ/资源管理器复制图片文件）
            if (Clipboard.ContainsFileDropList())
            {
                var files = Clipboard.GetFileDropList();
                var paths = new List<string>();
                foreach (string? p in files)
                {
                    if (!string.IsNullOrEmpty(p) && File.Exists(p)) paths.Add(p);
                }
                items.AddRange(EncodeFilePaths(paths));
            }

            // 2. CF_HTML 中的 <img src="file:///...">（Windows 微信/QQ/Edge 复制原图常见）
            if (items.Count == 0)
            {
                var htmlPaths = ExtractHtmlLocalImagePaths();
                if (htmlPaths.Count > 0)
                    items.AddRange(EncodeFilePaths(htmlPaths));
            }

            // 3. 原始 PNG 流（保留透明通道，使用 .NET 10 TryGetData 消除 WFDEV005 警告并正确释放流）
            if (items.Count == 0 && Clipboard.TryGetData<MemoryStream>("PNG", out var pngStream) && pngStream != null)
            {
                using (pngStream)
                {
                    if (pngStream.Length > 0)
                    {
                        byte[] raw = pngStream.ToArray();
                        items.Add(new Dictionary<string, object>
                        {
                            ["name"] = $"粘贴图片_{DateTime.Now:HHmmss}.png",
                            ["mime"] = "image/png",
                            ["base64"] = Convert.ToBase64String(raw),
                            ["size"] = raw.Length,
                        });
                    }
                }
            }

            // 4. 通用 GDI 位图（截图工具 / 微信右键复制 / 浏览器复制图片）
            if (items.Count == 0 && Clipboard.ContainsImage())
            {
                using var img = Clipboard.GetImage();
                if (img != null)
                {
                    using var ms = new MemoryStream();
                    img.Save(ms, ImageFormat.Png);
                    byte[] raw = ms.ToArray();
                    items.Add(new Dictionary<string, object>
                    {
                        ["name"] = $"粘贴图片_{DateTime.Now:HHmmss}.png",
                        ["mime"] = "image/png",
                        ["base64"] = Convert.ToBase64String(raw),
                        ["size"] = raw.Length,
                    });
                }
            }

            if (items.Count > 0)
            {
                EmitEvent("openFilesFromHost", new { files = items });
                return true;
            }
        }
        catch { }
        return false;
    }

    private async Task HandleBridgeAsync(int id, string action, JsonElement data)
    {
        try
        {
            switch (action)
            {
                case "hostReady":
                    _hostReady = true;
                    FlushInitialFiles();
                    ResolveJS(id, true, new { ok = true });
                    break;

                case "getInfo":
                {
                    bool hasVf = File.Exists(_vectorFreeExe);
                    ResolveJS(id, true, new
                    {
                        platform = "windows",
                        engine = hasVf ? "VectorFree 0.5.0" : "VTracer 1.0",
                        hasVectorFree = hasVf,
                        arch = "x64",
                        version = AppVersion,
                    });
                    break;
                }

                case "syncTheme":
                {
                    string theme = data.TryGetProperty("theme", out var tEl) ? (tEl.GetString() ?? "light") : "light";
                    bool dark = string.Equals(theme, "dark", StringComparison.OrdinalIgnoreCase);
                    ApplyTitleBarTheme(dark);
                    ResolveJS(id, true, new { ok = true });
                    break;
                }

                case "trace":
                {
                    string b64 = data.TryGetProperty("pngBase64", out var bEl) ? (bEl.GetString() ?? "") : "";
                    bool cancelPrev = !data.TryGetProperty("cancelPrevious", out var cEl) || cEl.GetBoolean();
                    var opts = data.TryGetProperty("options", out var oEl) ? oEl.Clone() : default;
                    if (string.IsNullOrEmpty(b64))
                    {
                        ResolveJS(id, false, "缺少输入图片数据");
                        return;
                    }
                    var (svg, elapsedMs) = await RunVTracerAsync(b64, opts, cancelPrev);
                    ResolveJS(id, true, new { svg, elapsedMs });
                    break;
                }

                case "copySvg":
                {
                    string svg = data.TryGetProperty("svg", out var sEl) ? (sEl.GetString() ?? "") : "";
                    if (!string.IsNullOrEmpty(svg))
                        Clipboard.SetText(svg, TextDataFormat.UnicodeText);
                    ResolveJS(id, true, new { ok = true });
                    break;
                }

                case "copyImage":
                {
                    string b64 = data.TryGetProperty("base64", out var bEl) ? (bEl.GetString() ?? "") : "";
                    if (string.IsNullOrWhiteSpace(b64))
                    {
                        ResolveJS(id, false, "无效的图片数据");
                        return;
                    }
                    byte[] bytes = Convert.FromBase64String(b64);
                    using var msImg = new MemoryStream(bytes);
                    using var bmp = new Bitmap(msImg);
                    using var pngCopy = new MemoryStream(bytes);
                    var dataObj = new DataObject();
                    dataObj.SetData(DataFormats.Bitmap, true, bmp);
                    dataObj.SetData("PNG", false, pngCopy);
                    Clipboard.SetDataObject(dataObj, true);
                    ResolveJS(id, true, new { ok = true });
                    break;
                }

                case "openFiles":
                {
                    bool allowSvg = data.TryGetProperty("allowSvg", out var aEl) && aEl.GetBoolean();
                    using var dlg = new OpenFileDialog
                    {
                        Title = allowSvg ? "选择图片或 SVG 文件" : "选择要描摹的图片",
                        Multiselect = true,
                        Filter = allowSvg
                            ? "图片与 SVG|*.png;*.jpg;*.jpeg;*.webp;*.gif;*.bmp;*.tif;*.tiff;*.ico;*.heic;*.heif;*.avif;*.svg|所有文件|*.*"
                            : "图片文件|*.png;*.jpg;*.jpeg;*.webp;*.gif;*.bmp;*.tif;*.tiff;*.ico;*.heic;*.heif;*.avif|所有文件|*.*",
                    };
                    if (dlg.ShowDialog(this) == DialogResult.OK && dlg.FileNames.Length > 0)
                    {
                        ResolveJS(id, true, new { files = EncodeFilePaths(dlg.FileNames) });
                    }
                    else
                    {
                        ResolveJS(id, true, new { files = Array.Empty<object>() });
                    }
                    break;
                }

                case "saveFile":
                {
                    string defaultName = data.TryGetProperty("defaultName", out var nEl) ? (nEl.GetString() ?? "output.svg") : "output.svg";
                    string content = data.TryGetProperty("content", out var cEl) ? (cEl.GetString() ?? "") : "";
                    string ext = data.TryGetProperty("ext", out var eEl) ? (eEl.GetString() ?? "svg").ToLowerInvariant() : "svg";
                    bool isBase64 = data.TryGetProperty("isBase64", out var bEl) && bEl.GetBoolean();

                    using var dlg = new SaveFileDialog
                    {
                        Title = "导出文件",
                        FileName = SanitizeFileName(defaultName),
                        DefaultExt = ext,
                        Filter = ext switch
                        {
                            "svg" => "SVG 矢量图 (*.svg)|*.svg|所有文件|*.*",
                            "png" => "PNG 图片 (*.png)|*.png|所有文件|*.*",
                            "jpg" or "jpeg" => "JPEG 图片 (*.jpg)|*.jpg|所有文件|*.*",
                            _ => "所有文件|*.*",
                        },
                    };
                    if (dlg.ShowDialog(this) == DialogResult.OK)
                    {
                        if (isBase64)
                            await File.WriteAllBytesAsync(dlg.FileName, Convert.FromBase64String(content));
                        else
                            await File.WriteAllTextAsync(dlg.FileName, content, new UTF8Encoding(false));
                        ResolveJS(id, true, new { saved = true, path = dlg.FileName });
                    }
                    else
                    {
                        ResolveJS(id, true, new { saved = false });
                    }
                    break;
                }

                case "saveMultiFile":
                {
                    string baseName = data.TryGetProperty("baseName", out var bnEl) ? (bnEl.GetString() ?? "collage") : "collage";
                    string defaultExt = data.TryGetProperty("defaultExt", out var deEl) ? (deEl.GetString() ?? "jpg").ToLowerInvariant() : "jpg";
                    var list = new List<(string ext, string label, string pattern, bool isBase64, string content)>();
                    if (data.TryGetProperty("choices", out var chEl) && chEl.ValueKind == JsonValueKind.Array)
                    {
                        foreach (var item in chEl.EnumerateArray())
                        {
                            string ce = item.TryGetProperty("ext", out var x) ? (x.GetString() ?? "").ToLowerInvariant() : "";
                            string cl = item.TryGetProperty("label", out var l) ? (l.GetString() ?? ce.ToUpperInvariant()) : ce.ToUpperInvariant();
                            string cp = item.TryGetProperty("pattern", out var p) ? (p.GetString() ?? $"*.{ce}") : $"*.{ce}";
                            bool cb = item.TryGetProperty("isBase64", out var b) && b.GetBoolean();
                            string cc = item.TryGetProperty("content", out var c) ? (c.GetString() ?? "") : "";
                            if (!string.IsNullOrEmpty(ce)) list.Add((ce, cl, cp, cb, cc));
                        }
                    }
                    if (list.Count == 0) { ResolveJS(id, false, "没有可导出的格式"); break; }
                    int defIdx = Math.Max(0, list.FindIndex(x => x.ext == defaultExt));
                    var filterParts = list.Select(x => $"{x.label}|{x.pattern}").Append("所有文件|*.*");
                    using var dlg = new SaveFileDialog
                    {
                        Title = "导出拼图",
                        FileName = SanitizeFileName($"{baseName}.{list[defIdx].ext}"),
                        DefaultExt = list[defIdx].ext,
                        Filter = string.Join("|", filterParts),
                        FilterIndex = defIdx + 1,
                        AddExtension = true,
                    };
                    if (dlg.ShowDialog(this) == DialogResult.OK)
                    {
                        string typedExt = Path.GetExtension(dlg.FileName).TrimStart('.').ToLowerInvariant();
                        if (typedExt == "jpeg") typedExt = "jpg";
                        int matchIdx = !string.IsNullOrEmpty(typedExt) ? list.FindIndex(x => x.ext == typedExt) : -1;
                        int pickIdx = matchIdx >= 0 ? matchIdx : (dlg.FilterIndex >= 1 && dlg.FilterIndex <= list.Count ? dlg.FilterIndex - 1 : defIdx);
                        var chosen = list[pickIdx];
                        string outPath = dlg.FileName;
                        if (matchIdx < 0)
                            outPath = string.IsNullOrEmpty(typedExt) ? $"{outPath}.{chosen.ext}" : Path.ChangeExtension(outPath, "." + chosen.ext);
                        if (chosen.isBase64)
                            await File.WriteAllBytesAsync(outPath, Convert.FromBase64String(chosen.content));
                        else
                            await File.WriteAllTextAsync(outPath, chosen.content, new UTF8Encoding(false));
                        ResolveJS(id, true, new { saved = true, path = outPath, ext = chosen.ext });
                    }
                    else
                    {
                        ResolveJS(id, true, new { saved = false });
                    }
                    break;
                }

                case "saveVectorPdf":
                {
                    string defaultName = data.TryGetProperty("defaultName", out var nEl) ? (nEl.GetString() ?? "output.pdf") : "output.pdf";
                    double widthPt = data.TryGetProperty("widthPt", out var wEl) ? wEl.GetDouble() : 238.11;
                    double heightPt = data.TryGetProperty("heightPt", out var hEl) ? hEl.GetDouble() : 238.11;
                    double vbW = data.TryGetProperty("viewBoxW", out var vwEl) ? vwEl.GetDouble() : 100;
                    double vbH = data.TryGetProperty("viewBoxH", out var vhEl) ? vhEl.GetDouble() : 100;
                    var pathsEl = data.TryGetProperty("paths", out var pEl) ? pEl : default;
                    string? svgFallback = data.TryGetProperty("svgFallback", out var sfEl) ? sfEl.GetString() : null;
                    bool hasSvgAlt = !string.IsNullOrEmpty(svgFallback);

                    using var dlg = new SaveFileDialog
                    {
                        Title = "导出矢量文件",
                        FileName = SanitizeFileName(defaultName),
                        DefaultExt = "pdf",
                        Filter = hasSvgAlt
                            ? "PDF 矢量文档 (*.pdf)|*.pdf|按颜色分组的 SVG (*.svg)|*.svg|所有文件|*.*"
                            : "PDF 矢量文档 (*.pdf)|*.pdf|所有文件|*.*",
                        FilterIndex = 1,
                    };
                    if (dlg.ShowDialog(this) == DialogResult.OK)
                    {
                        string chosenExt = Path.GetExtension(dlg.FileName).ToLowerInvariant();
                        if (hasSvgAlt && (chosenExt == ".svg" || (dlg.FilterIndex == 2 && chosenExt != ".pdf")))
                        {
                            string outSvg = chosenExt == ".svg" ? dlg.FileName : Path.ChangeExtension(dlg.FileName, ".svg");
                            await File.WriteAllTextAsync(outSvg, svgFallback!, new UTF8Encoding(false));
                            ResolveJS(id, true, new { saved = true, path = outSvg, format = "svg" });
                        }
                        else
                        {
                            string title = Path.GetFileNameWithoutExtension(dlg.FileName);
                            PdfVectorWriter.Write(dlg.FileName, widthPt, heightPt, vbW, vbH, pathsEl, title);
                            ResolveJS(id, true, new { saved = true, path = dlg.FileName, format = "pdf" });
                        }
                    }
                    else
                    {
                        ResolveJS(id, true, new { saved = false });
                    }
                    break;
                }

                case "saveBatch":
                {
                    using var dlg = new FolderBrowserDialog
                    {
                        Description = "选择批量导出 SVG 的目标文件夹",
                        UseDescriptionForTitle = true,
                    };
                    if (dlg.ShowDialog(this) == DialogResult.OK &&
                        data.TryGetProperty("items", out var itemsEl) &&
                        itemsEl.ValueKind == JsonValueKind.Array)
                    {
                        int written = 0;
                        foreach (var item in itemsEl.EnumerateArray())
                        {
                            string fn = item.TryGetProperty("filename", out var fEl) ? (fEl.GetString() ?? "") : "";
                            string content = item.TryGetProperty("content", out var cEl) ? (cEl.GetString() ?? "") : "";
                            if (string.IsNullOrWhiteSpace(fn)) continue;
                            string safe = SanitizeFileName(Path.GetFileName(fn));
                            await File.WriteAllTextAsync(Path.Combine(dlg.SelectedPath, safe), content, new UTF8Encoding(false));
                            written++;
                        }
                        ResolveJS(id, true, new { saved = true, count = written, dir = dlg.SelectedPath });
                    }
                    else
                    {
                        ResolveJS(id, true, new { saved = false, count = 0 });
                    }
                    break;
                }

                case "fetchRemoteImage":
                {
                    string urlStr = data.TryGetProperty("url", out var uEl) ? (uEl.GetString() ?? "") : "";
                    var fetched = await FetchRemoteImageSafeAsync(urlStr);
                    ResolveJS(id, true, fetched);
                    break;
                }

                default:
                    ResolveJS(id, false, $"未知指令: {action}");
                    break;
            }
        }
        catch (OperationCanceledException)
        {
            ResolveJS(id, false, "cancelled");
        }
        catch (Exception ex)
        {
            ResolveJS(id, false, ex.Message);
        }
    }

    private void CancelActiveTrace()
    {
        lock (_traceLock)
        {
            try { _activeTraceCts?.Cancel(); } catch { }
            try
            {
                if (_activeTraceProc is { HasExited: false })
                    _activeTraceProc.Kill(entireProcessTree: true);
            }
            catch { }
            _activeTraceProc = null;
        }
    }

    private async Task<(string svg, int elapsedMs)> RunVTracerAsync(string base64, JsonElement opts, bool cancelPrev)
    {
        bool useVf = opts.ValueKind == JsonValueKind.Object
            && opts.TryGetProperty("engine", out var engEl)
            && string.Equals(engEl.GetString(), "vectorfree", StringComparison.OrdinalIgnoreCase)
            && File.Exists(_vectorFreeExe);
        string exePath = useVf ? _vectorFreeExe : _vtracerExe;
        if (!File.Exists(exePath))
            throw new FileNotFoundException($"找不到描摹引擎：{exePath}");

        CancellationTokenSource cts = new(TraceTimeoutMs);
        bool externalCancel = false;
        if (cancelPrev)
        {
            CancelActiveTrace();
            lock (_traceLock) { _activeTraceCts = cts; }
        }

        byte[] imgBytes = Convert.FromBase64String(base64);
        string ext = DetectExtByMagic(imgBytes) ?? "png";
        string tmpDir = Path.Combine(Path.GetTempPath(), "TraceStudio2_" + Guid.NewGuid().ToString("N"));
        string outDir = Path.Combine(tmpDir, "out");
        Directory.CreateDirectory(outDir);
        string inPath = Path.Combine(tmpDir, "input." + ext);
        string outPath = Path.Combine(tmpDir, "output.svg");
        Process? proc = null;

        try
        {
            await File.WriteAllBytesAsync(inPath, imgBytes, cts.Token);
            var psi = new ProcessStartInfo
            {
                FileName = exePath,
                WorkingDirectory = outDir,
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardError = true,
                RedirectStandardOutput = useVf,
            };
            if (useVf)
            {
                AppendVectorFreeArgs(psi.ArgumentList, inPath, outDir, opts);
            }
            else
            {
                psi.ArgumentList.Add(inPath);
                psi.ArgumentList.Add(outPath);
                AppendCliArgs(psi.ArgumentList, opts);
            }

            var sw = Stopwatch.StartNew();
            proc = Process.Start(psi) ?? throw new InvalidOperationException($"无法启动 {Path.GetFileName(exePath)}");
            if (cancelPrev)
            {
                lock (_traceLock)
                {
                    if (_activeTraceCts != cts || cts.IsCancellationRequested)
                    {
                        externalCancel = true;
                        try { if (!proc.HasExited) proc.Kill(entireProcessTree: true); } catch { }
                        throw new OperationCanceledException();
                    }
                    _activeTraceProc = proc;
                }
            }

            using var reg = cts.Token.Register(() =>
            {
                try { if (proc is { HasExited: false }) proc.Kill(entireProcessTree: true); } catch { }
            });

            Task<string>? stdoutTask = useVf ? proc.StandardOutput.ReadToEndAsync(cts.Token) : null;
            string stderr = await proc.StandardError.ReadToEndAsync(cts.Token);
            string stdout = stdoutTask != null ? await stdoutTask : "";
            await proc.WaitForExitAsync(cts.Token);
            sw.Stop();

            if (cts.IsCancellationRequested)
            {
                lock (_traceLock) { externalCancel = cancelPrev && _activeTraceCts != cts; }
                if (externalCancel) throw new OperationCanceledException();
                throw new TimeoutException("描摹超时（超过 120 秒），请先缩小图像尺寸或调高碎斑过滤");
            }

            string finalSvgPath = outPath;
            if (useVf)
            {
                var found = Directory.GetFiles(outDir, "*.svg", SearchOption.AllDirectories);
                finalSvgPath = found.FirstOrDefault() ?? "";
            }
            if (proc.ExitCode != 0 || string.IsNullOrEmpty(finalSvgPath) || !File.Exists(finalSvgPath))
            {
                string detail = string.IsNullOrWhiteSpace(stderr) ? stdout.Trim() : stderr.Trim();
                throw new InvalidOperationException(string.IsNullOrWhiteSpace(detail) ? $"{Path.GetFileName(exePath)} 退出码 {proc.ExitCode}" : detail);
            }

            string svg = await File.ReadAllTextAsync(finalSvgPath, Encoding.UTF8, cts.Token);
            return (svg, Math.Max(1, (int)Math.Round(sw.Elapsed.TotalMilliseconds)));
        }
        catch (OperationCanceledException) when (!externalCancel)
        {
            bool superseded = false;
            lock (_traceLock) { superseded = cancelPrev && _activeTraceCts != cts; }
            if (superseded) throw;
            throw new TimeoutException("描摹超时（超过 120 秒），请先缩小图像尺寸或调高碎斑过滤");
        }
        finally
        {
            if (proc != null)
            {
                try
                {
                    if (!proc.HasExited) proc.Kill(entireProcessTree: true);
                    proc.WaitForExit(1500);
                }
                catch { }
                proc.Dispose();
            }
            if (cancelPrev)
            {
                lock (_traceLock)
                {
                    if (_activeTraceCts == cts) { _activeTraceCts = null; _activeTraceProc = null; }
                }
            }
            cts.Dispose();
            try { Directory.Delete(tmpDir, recursive: true); } catch { }
        }
    }

    private static void AppendVectorFreeArgs(ICollection<string> args, string inputPath, string outDir, JsonElement o)
    {
        var Inv = CultureInfo.InvariantCulture;
        string? Str(string k) => o.ValueKind == JsonValueKind.Object && o.TryGetProperty(k, out var e) && e.ValueKind == JsonValueKind.String ? e.GetString() : null;
        double? Num(string k) => o.ValueKind == JsonValueKind.Object && o.TryGetProperty(k, out var e) && e.ValueKind == JsonValueKind.Number && e.TryGetDouble(out var v) && double.IsFinite(v) ? v : null;
        bool Bool(string k, bool def = false) => o.ValueKind == JsonValueKind.Object && o.TryGetProperty(k, out var e) && (e.ValueKind == JsonValueKind.True || e.ValueKind == JsonValueKind.False) ? e.GetBoolean() : def;

        string quality = Str("quality") switch { "low" => "low", "high" => "high", _ => "medium" };
        args.Add(inputPath);
        args.Add("-o"); args.Add(outDir);
        args.Add("-f"); args.Add("svg");
        args.Add("-t"); args.Add("blended");
        args.Add("-q"); args.Add(quality);

        if (o.ValueKind == JsonValueKind.Object && o.TryGetProperty("palette", out var palEl) && palEl.ValueKind == JsonValueKind.Array)
        {
            var hexes = new List<string>();
            foreach (var item in palEl.EnumerateArray())
            {
                var h = item.GetString()?.Trim();
                if (!string.IsNullOrEmpty(h) && Regex.IsMatch(h, "^#[0-9a-fA-F]{6}$")) hexes.Add(h.ToLowerInvariant());
            }
            if (hexes.Count >= 2) { args.Add("-p"); args.Add(string.Join(",", hexes)); }
        }
        else if (Bool("blackWhite"))
        {
            args.Add("-p"); args.Add("#000000,#ffffff");
        }
        else
        {
            int c = Math.Clamp((int)Math.Round(Num("colors") ?? 6), 2, 32);
            args.Add("-c"); args.Add(c.ToString(Inv));
        }

        double smoothing = Math.Clamp(Num("smoothing") ?? 1.0, 0.0, 4.0);
        int corner = Math.Clamp((int)Math.Round(Num("corner") ?? 110), 60, 175);
        int minArea = Math.Clamp((int)Math.Round(Num("minArea") ?? 2), 0, 128);
        double tolerance = Math.Clamp(Num("tolerance") ?? 0.5, 0.1, 4.0);
        args.Add("--smoothing"); args.Add(smoothing.ToString("0.0", Inv));
        args.Add("--corner"); args.Add(corner.ToString(Inv));
        args.Add("--min-area"); args.Add(minArea.ToString(Inv));
        args.Add("--tolerance"); args.Add(tolerance.ToString("0.0", Inv));
        if (Bool("cleanLines", true)) args.Add("--clean-lines");
    }

    private static void AppendCliArgs(ICollection<string> args, JsonElement o)
    {
        if (o.ValueKind != JsonValueKind.Object) return;

        string? Str(string k) => o.TryGetProperty(k, out var el) && el.ValueKind == JsonValueKind.String ? el.GetString() : null;
        double? Num(string k)
        {
            if (o.TryGetProperty(k, out var el) && el.ValueKind == JsonValueKind.Number)
            {
                double v = el.GetDouble();
                if (double.IsFinite(v)) return v;
            }
            return null;
        }
        bool Bool(string k) => o.TryGetProperty(k, out var el) && el.ValueKind == JsonValueKind.True;

        var clustering = Str("clustering");
        if (clustering is "color-cluster" or "bw" or "watershed") { args.Add("--clustering"); args.Add(clustering); }

        var hier = Str("hierarchical");
        if (hier is "stacked" or "cutout") { args.Add("--hierarchical"); args.Add(hier); }

        var mode = Str("mode");
        if (mode is "pixel" or "polygon" or "spline") { args.Add("--mode"); args.Add(mode); }

        if (Num("filterSpeckle") is double fs) { args.Add("--filter-speckle"); args.Add(Math.Clamp((int)Math.Round(fs), 0, 128).ToString(Inv)); }
        if (Num("colorPrecision") is double cp) { args.Add("--color-precision"); args.Add(Math.Clamp((int)Math.Round(cp), 1, 8).ToString(Inv)); }
        if (Num("gradientStep") is double gs) { args.Add("--gradient-step"); args.Add(Math.Clamp((int)Math.Round(gs), 0, 255).ToString(Inv)); }
        if (Num("simplify") is double sm && sm > 0.01) { args.Add("--simplify"); args.Add(sm.ToString("0.00", Inv)); }
        if (Num("pathPrecision") is double pp) { args.Add("--path-precision"); args.Add(Math.Clamp((int)Math.Round(pp), 0, 6).ToString(Inv)); }
        if (Num("optimize") is double op) { args.Add("--optimize"); args.Add(Math.Clamp((int)Math.Round(op), 0, 2).ToString(Inv)); }
        if (Num("watershedDetail") is double wd) { args.Add("--watershed-detail"); args.Add(Math.Max(4, (int)Math.Round(wd)).ToString(Inv)); }

        if (Bool("adaptive"))
        {
            args.Add("--adaptive");
            if (Num("adaptiveWindow") is double aw) { args.Add("--adaptive-window"); args.Add(Math.Max(0, (int)Math.Round(aw)).ToString(Inv)); }
            if (Num("adaptiveT") is double at) { args.Add("--adaptive-t"); args.Add(at.ToString("0.0", Inv)); }
        }
        else if (Num("threshold") is double th)
        {
            args.Add("--threshold");
            args.Add(Math.Clamp((int)Math.Round(th), 0, 255).ToString(Inv));
        }

        bool usedPalette = false;
        if (o.TryGetProperty("palette", out var palEl) && palEl.ValueKind == JsonValueKind.Array)
        {
            var hexes = new List<string>();
            foreach (var it in palEl.EnumerateArray())
            {
                string? h = it.ValueKind == JsonValueKind.String ? it.GetString()?.Trim() : null;
                if (!string.IsNullOrEmpty(h) && Regex.IsMatch(h, "^#[0-9a-fA-F]{6}$"))
                    hexes.Add(h.ToLowerInvariant());
            }
            if (hexes.Count > 0)
            {
                args.Add("--palette");
                args.Add(string.Join(",", hexes));
                usedPalette = true;
            }
        }
        if (!usedPalette && Num("maxColors") is double mc && mc >= 2)
        {
            args.Add("--max-colors");
            args.Add(Math.Clamp((int)Math.Round(mc), 2, 64).ToString(Inv));
        }
    }

    private static List<Dictionary<string, object>> EncodeFilePaths(IEnumerable<string> paths)
    {
        var result = new List<Dictionary<string, object>>();
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var p in paths)
        {
            if (string.IsNullOrWhiteSpace(p) || !File.Exists(p)) continue;
            string full = Path.GetFullPath(p);
            if (!seen.Add(full)) continue;
            try
            {
                byte[] raw = File.ReadAllBytes(full);
                if (raw.Length == 0) continue;
                string ext = Path.GetExtension(full).TrimStart('.').ToLowerInvariant();
                string? magic = DetectExtByMagic(raw);
                string finalExt = magic ?? ext;
                if (!SupportedExts.Contains(finalExt)) continue;

                // TIFF/ICO 转 PNG 以确保 WebView2 稳定显示
                if (finalExt is "tif" or "tiff" or "ico")
                {
                    using var msIn = new MemoryStream(raw);
                    using var img = Image.FromStream(msIn);
                    using var msOut = new MemoryStream();
                    img.Save(msOut, ImageFormat.Png);
                    raw = msOut.ToArray();
                    finalExt = "png";
                }

                string name = Path.GetFileName(full);
                if (string.IsNullOrEmpty(Path.GetExtension(name)))
                    name += "." + finalExt;

                result.Add(new Dictionary<string, object>
                {
                    ["name"] = name,
                    ["mime"] = MimeMap.GetValueOrDefault(finalExt, "image/png"),
                    ["base64"] = Convert.ToBase64String(raw),
                    ["size"] = raw.Length,
                });
            }
            catch { }
        }
        return result;
    }

    private static string? DetectExtByMagic(byte[] b)
    {
        if (b.Length >= 8 && b[0] == 0x89 && b[1] == 0x50 && b[2] == 0x4E && b[3] == 0x47) return "png";
        if (b.Length >= 3 && b[0] == 0xFF && b[1] == 0xD8 && b[2] == 0xFF) return "jpg";
        if (b.Length >= 12 && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F' && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') return "webp";
        if (b.Length >= 4 && b[0] == 'G' && b[1] == 'I' && b[2] == 'F' && b[3] == '8') return "gif";
        if (b.Length >= 2 && b[0] == 'B' && b[1] == 'M') return "bmp";
        if (b.Length >= 4 && ((b[0] == 'I' && b[1] == 'I' && b[2] == 0x2A && b[3] == 0x00) ||
                              (b[0] == 'M' && b[1] == 'M' && b[2] == 0x00 && b[3] == 0x2A))) return "tif";
        if (b.Length >= 12 && b[4] == 'f' && b[5] == 't' && b[6] == 'y' && b[7] == 'p')
        {
            string brand = Encoding.ASCII.GetString(b, 8, 4);
            if (brand is "heic" or "heix" or "hevc" or "mif1") return "heic";
            if (brand is "avif" or "avis") return "avif";
        }
        if (b.Length >= 16)
        {
            string head = Encoding.UTF8.GetString(b, 0, Math.Min(256, b.Length)).TrimStart('\uFEFF', ' ', '\t', '\r', '\n');
            if (head.StartsWith("<svg", StringComparison.OrdinalIgnoreCase) ||
                (head.StartsWith("<?xml", StringComparison.OrdinalIgnoreCase) && head.Contains("<svg", StringComparison.OrdinalIgnoreCase)))
                return "svg";
        }
        return null;
    }

    private static bool IsPrivateIp(IPAddress ip)
    {
        if (ip.IsIPv4MappedToIPv6) ip = ip.MapToIPv4();
        byte[] b = ip.GetAddressBytes();
        if (ip.AddressFamily == AddressFamily.InterNetwork && b.Length == 4)
        {
            return b[0] == 0 || b[0] == 10 || b[0] == 127
                || (b[0] == 169 && b[1] == 254)
                || (b[0] == 172 && b[1] >= 16 && b[1] <= 31)
                || (b[0] == 192 && b[1] == 168)
                || (b[0] == 100 && b[1] >= 64 && b[1] <= 127)
                || b[0] >= 224;
        }
        if (ip.AddressFamily == AddressFamily.InterNetworkV6 && b.Length == 16)
        {
            return IPAddress.IsLoopback(ip)
                || ip.Equals(IPAddress.IPv6None)
                || ip.Equals(IPAddress.IPv6Any)
                || ip.IsIPv6LinkLocal
                || ip.IsIPv6SiteLocal
                || ip.IsIPv6Multicast
                || (b[0] & 0xFE) == 0xFC;
        }
        return true;
    }

    private static async Task<bool> IsPublicRemoteUriAsync(Uri u)
    {
        if (u.Scheme is not ("http" or "https")) return false;
        string host = u.DnsSafeHost.ToLowerInvariant();
        if (string.IsNullOrEmpty(host) || host == "localhost" || host.EndsWith(".localhost") || host.EndsWith(".local"))
            return false;
        try
        {
            var addrs = IPAddress.TryParse(host, out var parsed)
                ? new[] { parsed }
                : await Dns.GetHostAddressesAsync(host);
            return addrs.Length > 0 && addrs.All(a => !IsPrivateIp(a));
        }
        catch
        {
            return false;
        }
    }

    private static async Task<object?> FetchRemoteImageSafeAsync(string urlStr)
    {
        if (!Uri.TryCreate(urlStr, UriKind.Absolute, out var cur)) return null;
        for (int hop = 0; hop < 5; hop++)
        {
            if (!await IsPublicRemoteUriAsync(cur)) return null;
            using var req = new HttpRequestMessage(HttpMethod.Get, cur);
            req.Headers.UserAgent.ParseAdd("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 TraceStudio2/" + AppVersion);
            req.Headers.Referrer = new Uri($"{cur.Scheme}://{cur.Authority}/");
            using var resp = await Http.SendAsync(req, HttpCompletionOption.ResponseHeadersRead);
            int code = (int)resp.StatusCode;
            if (code is 301 or 302 or 303 or 307 or 308 && resp.Headers.Location != null)
            {
                cur = resp.Headers.Location.IsAbsoluteUri ? resp.Headers.Location : new Uri(cur, resp.Headers.Location);
                continue;
            }
            if (!resp.IsSuccessStatusCode) return null;
            if (resp.Content.Headers.ContentLength is long cl && cl > MaxRemoteBytes) return null;

            await using var stream = await resp.Content.ReadAsStreamAsync();
            using var ms = new MemoryStream();
            byte[] buf = new byte[32 * 1024];
            int n;
            while ((n = await stream.ReadAsync(buf)) > 0)
            {
                if (ms.Length + n > MaxRemoteBytes) return null;
                ms.Write(buf, 0, n);
            }
            byte[] raw = ms.ToArray();
            if (raw.Length == 0) return null;
            string? ext = DetectExtByMagic(raw);
            if (ext == null) return null;
            string name = Path.GetFileName(cur.LocalPath);
            if (string.IsNullOrWhiteSpace(name) || name.Length > 80) name = $"网络图片_{DateTime.Now:HHmmss}.{ext}";
            return new
            {
                name,
                mime = MimeMap.GetValueOrDefault(ext, "image/png"),
                base64 = Convert.ToBase64String(raw),
                size = raw.Length,
            };
        }
        return null;
    }

    private void RestoreWindowBounds()
    {
        try
        {
            string path = Path.Combine(_stateDir, "window.json");
            if (!File.Exists(path)) return;
            using var doc = JsonDocument.Parse(File.ReadAllText(path, Encoding.UTF8));
            var r = doc.RootElement;
            int x = r.GetProperty("x").GetInt32();
            int y = r.GetProperty("y").GetInt32();
            int w = Math.Max(MinimumSize.Width, r.GetProperty("w").GetInt32());
            int h = Math.Max(MinimumSize.Height, r.GetProperty("h").GetInt32());
            bool max = r.TryGetProperty("maximized", out var mEl) && mEl.GetBoolean();
            var rect = new Rectangle(x, y, w, h);
            if (Screen.AllScreens.Any(s => s.WorkingArea.IntersectsWith(new Rectangle(x + 40, y + 20, Math.Min(w, 200), 60))))
            {
                StartPosition = FormStartPosition.Manual;
                Bounds = rect;
            }
            else
            {
                Size = new Size(w, h);
            }
            if (max) WindowState = FormWindowState.Maximized;
        }
        catch { }
    }

    private void SaveWindowBounds()
    {
        try
        {
            Directory.CreateDirectory(_stateDir);
            var b = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
            var payload = new
            {
                x = b.X,
                y = b.Y,
                w = Math.Max(MinimumSize.Width, b.Width),
                h = Math.Max(MinimumSize.Height, b.Height),
                maximized = WindowState == FormWindowState.Maximized,
            };
            File.WriteAllText(Path.Combine(_stateDir, "window.json"), JsonSerializer.Serialize(payload), new UTF8Encoding(false));
        }
        catch { }
    }

    private static string SanitizeFileName(string name)
    {
        foreach (char ch in Path.GetInvalidFileNameChars())
            name = name.Replace(ch, '_');
        return string.IsNullOrWhiteSpace(name) ? "output" : name;
    }

    private void ApplyTitleBarTheme(bool dark)
    {
        BackColor = dark ? Color.FromArgb(0x14, 0x15, 0x18) : Color.FromArgb(0xF7, 0xF8, 0xFA);
        int val = dark ? 1 : 0;
        _ = DwmSetWindowAttribute(Handle, 20, ref val, sizeof(int));
        _ = DwmSetWindowAttribute(Handle, 19, ref val, sizeof(int));
    }

    private void SafeExecScript(string js)
    {
        if (IsDisposed || Disposing || _webView.IsDisposed || _webView.CoreWebView2 == null) return;
        try { _ = _webView.CoreWebView2.ExecuteScriptAsync(js); } catch { }
    }

    private void ResolveJS(int id, bool ok, object? payload)
    {
        if (id <= 0 || IsDisposed || _webView.IsDisposed || _webView.CoreWebView2 == null) return;
        string json = JsonSerializer.Serialize(payload);
        string js = $"window.__traceBridgeResolve({id}, {(ok ? "true" : "false")}, {json});";
        if (InvokeRequired) BeginInvoke(() => SafeExecScript(js));
        else SafeExecScript(js);
    }

    private void EmitEvent(string name, object detail)
    {
        if (IsDisposed || _webView.IsDisposed || _webView.CoreWebView2 == null) return;
        string nameJson = JsonSerializer.Serialize(name);
        string detailJson = JsonSerializer.Serialize(detail);
        string js = $"window.__traceBridgeEvent && window.__traceBridgeEvent({nameJson}, {detailJson});";
        if (InvokeRequired) BeginInvoke(() => SafeExecScript(js));
        else SafeExecScript(js);
    }
}
