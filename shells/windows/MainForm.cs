using System.Diagnostics;
using System.Drawing.Imaging;
using System.Globalization;
using System.Net.Http;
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
    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromSeconds(18) };
    private static readonly CultureInfo Inv = CultureInfo.InvariantCulture;

    private static readonly HashSet<string> SupportedExts = new(StringComparer.OrdinalIgnoreCase)
    {
        "png", "jpg", "jpeg", "webp", "gif", "bmp", "tif", "tiff", "ico", "svg"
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
    };

    private readonly string[] _initialFiles;
    private readonly bool _enableDevTools;
    private readonly string _appDir;
    private readonly string _webDir;
    private readonly string _vtracerExe;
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

        Text = "描摹工作台 TraceStudio";
        Width = 1440;
        Height = 900;
        MinimumSize = new Size(1040, 680);
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(0xE8, 0xE5, 0xDC);
        KeyPreview = true;

        try
        {
            var exeIcon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            if (exeIcon != null) Icon = exeIcon;
        }
        catch { }

        Controls.Add(_webView);
        Load += async (_, _) => await InitWebViewAsync();
        FormClosing += (_, _) => CancelActiveTrace();
    }

    private async Task InitWebViewAsync()
    {
        if (!Directory.Exists(_webDir) || !File.Exists(Path.Combine(_webDir, "index.html")))
        {
            MessageBox.Show(
                $"缺少前端资源目录：\n{_webDir}\n\n请保持 TraceStudio.exe、WebView2Loader.dll、bin 与 web 文件夹在同一目录内。",
                "描摹工作台 TraceStudio",
                MessageBoxButtons.OK,
                MessageBoxIcon.Error);
            Close();
            return;
        }

        string userData = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "TraceStudio",
            "WebView2");
        Directory.CreateDirectory(userData);

        var env = await CoreWebView2Environment.CreateAsync(null, userData);
        await _webView.EnsureCoreWebView2Async(env);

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

        // 拦截外部链接跳转，改为系统默认浏览器打开
        core.NavigationStarting += (_, e) =>
        {
            if (Uri.TryCreate(e.Uri, UriKind.Absolute, out var u) &&
                !string.Equals(u.Host, VirtualHost, StringComparison.OrdinalIgnoreCase) &&
                (u.Scheme == "http" || u.Scheme == "https"))
            {
                e.Cancel = true;
                try { Process.Start(new ProcessStartInfo { FileName = e.Uri, UseShellExecute = true }); } catch { }
            }
        };

        // 接管原生快捷键（如 Ctrl+V 增强剪贴板读微信/QQ 图片）
        core.ProcessFailed += (_, _) => { };
        _webView.KeyDown += (_, e) =>
        {
            if (e.Control && !e.Alt && !e.Shift && e.KeyCode == Keys.V)
            {
                if (TrySendClipboardImages()) e.Handled = true;
            }
            else if (e.KeyCode == Keys.F12 && _enableDevTools)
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
            if (_initialFiles.Length > 0)
            {
                var encoded = EncodeFilePaths(_initialFiles);
                if (encoded.Count > 0)
                    EmitEvent("openFilesFromHost", new { files = encoded });
            }
        };

        // 屏蔽 WebView2 默认把拖入本地图片直接导航打开
        core.NewWindowRequested += (_, e) => { e.Handled = true; };

        core.Navigate($"https://{VirtualHost}/index.html");
    }

    protected override bool ProcessCmdKey(ref Message msg, Keys keyData)
    {
        if (keyData == (Keys.Control | Keys.V))
        {
            // 若剪贴板含微信/QQ 文件列表或位图且不是纯文本输入，先由原生读取（支持 file drop / PNG / DIB）
            if (Clipboard.ContainsFileDropList() || Clipboard.ContainsData("PNG") || Clipboard.ContainsImage())
            {
                if (TrySendClipboardImages()) return true;
            }
        }
        return base.ProcessCmdKey(ref msg, keyData);
    }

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

            // 2. 原始 PNG 流（保留透明通道）
            if (items.Count == 0 && Clipboard.ContainsData("PNG"))
            {
                if (Clipboard.GetData("PNG") is MemoryStream ms && ms.Length > 0)
                {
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

            // 3. 通用 GDI 位图（截图工具 / 微信右键复制 / 浏览器复制图片）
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
                case "getInfo":
                    ResolveJS(id, true, new
                    {
                        platform = "windows",
                        engine = "VTracer 1.0",
                        arch = "x64",
                        version = "1.0.0",
                    });
                    break;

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
                    byte[] bytes = Convert.FromBase64String(b64);
                    using var msImg = new MemoryStream(bytes);
                    using var bmp = new Bitmap(msImg);
                    var dataObj = new DataObject();
                    dataObj.SetData(DataFormats.Bitmap, true, new Bitmap(bmp));
                    dataObj.SetData("PNG", false, new MemoryStream(bytes));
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
                            ? "图片与 SVG|*.png;*.jpg;*.jpeg;*.webp;*.gif;*.bmp;*.tif;*.tiff;*.ico;*.svg|所有文件|*.*"
                            : "图片文件|*.png;*.jpg;*.jpeg;*.webp;*.gif;*.bmp;*.tif;*.tiff;*.ico|所有文件|*.*",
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

                case "saveVectorPdf":
                {
                    string defaultName = data.TryGetProperty("defaultName", out var nEl) ? (nEl.GetString() ?? "output.pdf") : "output.pdf";
                    double widthPt = data.TryGetProperty("widthPt", out var wEl) ? wEl.GetDouble() : 238.11;
                    double heightPt = data.TryGetProperty("heightPt", out var hEl) ? hEl.GetDouble() : 238.11;
                    double vbW = data.TryGetProperty("viewBoxW", out var vwEl) ? vwEl.GetDouble() : 100;
                    double vbH = data.TryGetProperty("viewBoxH", out var vhEl) ? vhEl.GetDouble() : 100;
                    var pathsEl = data.TryGetProperty("paths", out var pEl) ? pEl : default;

                    using var dlg = new SaveFileDialog
                    {
                        Title = "导出真矢量 PDF",
                        FileName = SanitizeFileName(defaultName),
                        DefaultExt = "pdf",
                        Filter = "PDF 矢量文档 (*.pdf)|*.pdf|所有文件|*.*",
                    };
                    if (dlg.ShowDialog(this) == DialogResult.OK)
                    {
                        string title = Path.GetFileNameWithoutExtension(dlg.FileName);
                        PdfVectorWriter.Write(dlg.FileName, widthPt, heightPt, vbW, vbH, pathsEl, title);
                        ResolveJS(id, true, new { saved = true, path = dlg.FileName });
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
                        ResolveJS(id, true, new { saved = false });
                    }
                    break;
                }

                case "fetchRemoteImage":
                {
                    string urlStr = data.TryGetProperty("url", out var uEl) ? (uEl.GetString() ?? "") : "";
                    if (!Uri.TryCreate(urlStr, UriKind.Absolute, out var u) || (u.Scheme != "http" && u.Scheme != "https"))
                    {
                        ResolveJS(id, true, (object?)null);
                        return;
                    }
                    using var req = new HttpRequestMessage(HttpMethod.Get, u);
                    req.Headers.UserAgent.ParseAdd("Mozilla/5.0 TraceStudio/1.0");
                    using var resp = await Http.SendAsync(req, HttpCompletionOption.ResponseHeadersRead);
                    if (!resp.IsSuccessStatusCode)
                    {
                        ResolveJS(id, true, (object?)null);
                        return;
                    }
                    byte[] raw = await resp.Content.ReadAsByteArrayAsync();
                    if (raw.Length == 0 || raw.Length > MaxRemoteBytes)
                    {
                        ResolveJS(id, true, (object?)null);
                        return;
                    }
                    string? ext = DetectExtByMagic(raw);
                    if (ext == null)
                    {
                        ResolveJS(id, true, (object?)null);
                        return;
                    }
                    string name = Path.GetFileName(u.LocalPath);
                    if (string.IsNullOrWhiteSpace(name)) name = $"网络图片_{DateTime.Now:HHmmss}.{ext}";
                    ResolveJS(id, true, new
                    {
                        name,
                        mime = MimeMap.GetValueOrDefault(ext, "image/png"),
                        base64 = Convert.ToBase64String(raw),
                        size = raw.Length,
                    });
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
        if (!File.Exists(_vtracerExe))
            throw new FileNotFoundException($"找不到 VTracer 引擎：{_vtracerExe}");

        CancellationTokenSource cts = new();
        if (cancelPrev)
        {
            CancelActiveTrace();
            lock (_traceLock) { _activeTraceCts = cts; }
        }

        byte[] imgBytes = Convert.FromBase64String(base64);
        string ext = DetectExtByMagic(imgBytes) ?? "png";
        string tmpDir = Path.Combine(Path.GetTempPath(), "TraceStudio_" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(tmpDir);
        string inPath = Path.Combine(tmpDir, "input." + ext);
        string outPath = Path.Combine(tmpDir, "output.svg");

        try
        {
            await File.WriteAllBytesAsync(inPath, imgBytes, cts.Token);
            var psi = new ProcessStartInfo
            {
                FileName = _vtracerExe,
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardError = true,
                RedirectStandardOutput = true,
            };
            psi.ArgumentList.Add(inPath);
            psi.ArgumentList.Add(outPath);
            AppendCliArgs(psi.ArgumentList, opts);

            var sw = Stopwatch.StartNew();
            using var proc = Process.Start(psi) ?? throw new InvalidOperationException("无法启动 vtracer.exe");
            if (cancelPrev)
            {
                lock (_traceLock) { _activeTraceProc = proc; }
            }

            string stderr = await proc.StandardError.ReadToEndAsync(cts.Token);
            await proc.WaitForExitAsync(cts.Token);
            sw.Stop();

            if (cts.IsCancellationRequested)
                throw new OperationCanceledException();

            if (proc.ExitCode != 0 || !File.Exists(outPath))
                throw new InvalidOperationException(string.IsNullOrWhiteSpace(stderr) ? $"VTracer 退出码 {proc.ExitCode}" : stderr.Trim());

            string svg = await File.ReadAllTextAsync(outPath, Encoding.UTF8, cts.Token);
            return (svg, Math.Max(1, (int)Math.Round(sw.Elapsed.TotalMilliseconds)));
        }
        finally
        {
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

    private static void AppendCliArgs(ICollection<string> args, JsonElement o)
    {
        if (o.ValueKind != JsonValueKind.Object) return;

        string? Str(string k) => o.TryGetProperty(k, out var el) && el.ValueKind == JsonValueKind.String ? el.GetString() : null;
        double? Num(string k) => o.TryGetProperty(k, out var el) && el.ValueKind == JsonValueKind.Number ? el.GetDouble() : null;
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

        if (o.TryGetProperty("palette", out var palEl) && palEl.ValueKind == JsonValueKind.Array)
        {
            var hexes = new List<string>();
            foreach (var it in palEl.EnumerateArray())
            {
                string? h = it.ValueKind == JsonValueKind.String ? it.GetString()?.Trim() : null;
                if (!string.IsNullOrEmpty(h) && Regex.IsMatch(h, "^#[0-9a-fA-F]{6}$"))
                    hexes.Add(h.ToLowerInvariant());
            }
            if (hexes.Count > 0) { args.Add("--palette"); args.Add(string.Join(",", hexes)); }
        }
        else if (Num("maxColors") is double mc && mc >= 2)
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
        if (b.Length >= 4 && ((b[0] == 'I' && b[1] == 'I' && b[2] == 0x2A) || (b[0] == 'M' && b[1] == 'M' && b[3] == 0x2A))) return "tif";
        if (b.Length >= 16)
        {
            string head = Encoding.UTF8.GetString(b, 0, Math.Min(256, b.Length));
            if (head.Contains("<svg", StringComparison.OrdinalIgnoreCase)) return "svg";
        }
        return null;
    }

    private static string SanitizeFileName(string name)
    {
        foreach (char ch in Path.GetInvalidFileNameChars())
            name = name.Replace(ch, '_');
        return string.IsNullOrWhiteSpace(name) ? "output" : name;
    }

    private void ApplyTitleBarTheme(bool dark)
    {
        BackColor = dark ? Color.FromArgb(0x1E, 0x1E, 0x22) : Color.FromArgb(0xE8, 0xE5, 0xDC);
        int val = dark ? 1 : 0;
        _ = DwmSetWindowAttribute(Handle, 20, ref val, sizeof(int));
        _ = DwmSetWindowAttribute(Handle, 19, ref val, sizeof(int));
    }

    private void ResolveJS(int id, bool ok, object? payload)
    {
        if (id <= 0 || _webView.CoreWebView2 == null) return;
        string json = JsonSerializer.Serialize(payload);
        string js = $"window.__traceBridgeResolve({id}, {(ok ? "true" : "false")}, {json});";
        if (InvokeRequired) BeginInvoke(() => _webView.CoreWebView2?.ExecuteScriptAsync(js));
        else _webView.CoreWebView2.ExecuteScriptAsync(js);
    }

    private void EmitEvent(string name, object detail)
    {
        if (_webView.CoreWebView2 == null) return;
        string nameJson = JsonSerializer.Serialize(name);
        string detailJson = JsonSerializer.Serialize(detail);
        string js = $"window.__traceBridgeEvent && window.__traceBridgeEvent({nameJson}, {detailJson});";
        if (InvokeRequired) BeginInvoke(() => _webView.CoreWebView2?.ExecuteScriptAsync(js));
        else _webView.CoreWebView2.ExecuteScriptAsync(js);
    }
}
