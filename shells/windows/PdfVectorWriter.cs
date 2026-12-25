using System.Globalization;
using System.IO.Compression;
using System.Reflection;
using System.Text;
using System.Text.Json;

namespace TraceStudio;

/// <summary>
/// 零依赖纯矢量 PDF 1.4 生成器（1:1 物理尺寸 pt、三次贝塞尔曲线、nonzero/evenodd 孔洞、FlateDecode 压缩、原子写入）。
/// 输出与 macOS CoreGraphics CGPDFContext 保持一致，可直接导入 CorelDRAW / Adobe Illustrator。
/// </summary>
internal static class PdfVectorWriter
{
    private static readonly CultureInfo Inv = CultureInfo.InvariantCulture;
    private static readonly string AppVersion =
        typeof(PdfVectorWriter).Assembly.GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion?.Split('+')[0]
        ?? typeof(PdfVectorWriter).Assembly.GetName().Version?.ToString(3)
        ?? "1.5.0";

    public static void Write(string filePath, double widthPt, double heightPt, double vbW, double vbH, JsonElement pathsEl, string title)
    {
        double wPt = double.IsFinite(widthPt) ? Math.Max(1.0, widthPt) : 238.11;
        double hPt = double.IsFinite(heightPt) ? Math.Max(1.0, heightPt) : 238.11;
        double safeVbW = (double.IsFinite(vbW) && vbW > 1e-6) ? vbW : wPt;
        double safeVbH = (double.IsFinite(vbH) && vbH > 1e-6) ? vbH : hPt;
        double sx = wPt / safeVbW;
        double sy = hPt / safeVbH;

        var sb = new StringBuilder(64 * 1024);
        sb.Append("q\n");
        // 将 SVG 左上角坐标系 Y 轴翻转映射到 PDF 左下角坐标系（高精度避免超大 viewBox 缩放归零）
        sb.AppendFormat(Inv, "{0:0.########} 0 0 {1:0.########} 0 {2:0.###} cm\n", sx, -sy, hPt);

        if (pathsEl.ValueKind == JsonValueKind.Array)
        {
            foreach (var item in pathsEl.EnumerateArray())
            {
                if (!item.TryGetProperty("segs", out var segsEl) || segsEl.ValueKind != JsonValueKind.Array)
                    continue;

                string fillRaw = item.TryGetProperty("fill", out var fillEl) && fillEl.ValueKind == JsonValueKind.String
                    ? (fillEl.GetString() ?? "").Trim()
                    : "";
                string strokeRaw = item.TryGetProperty("stroke", out var strokeEl) && strokeEl.ValueKind == JsonValueKind.String
                    ? (strokeEl.GetString() ?? "").Trim()
                    : "";
                bool hasFill = fillRaw.Length > 0 && !string.Equals(fillRaw, "none", StringComparison.OrdinalIgnoreCase);
                bool hasStroke = strokeRaw.Length > 0 && !string.Equals(strokeRaw, "none", StringComparison.OrdinalIgnoreCase);
                if (!hasFill && !hasStroke) continue;

                bool hasMove = false;
                bool hasDraw = false;
                var pathBuf = new StringBuilder(512);

                foreach (var s in segsEl.EnumerateArray())
                {
                    if (!s.TryGetProperty("t", out var tEl) || tEl.ValueKind != JsonValueKind.String)
                        continue;
                    switch (tEl.GetString())
                    {
                        case "M":
                            if (TryNum(s, "x", out double mx) && TryNum(s, "y", out double my))
                            {
                                pathBuf.AppendFormat(Inv, "{0:0.###} {1:0.###} m\n", mx, my);
                                hasMove = true;
                            }
                            break;
                        case "L":
                            if (hasMove && TryNum(s, "x", out double lx) && TryNum(s, "y", out double ly))
                            {
                                pathBuf.AppendFormat(Inv, "{0:0.###} {1:0.###} l\n", lx, ly);
                                hasDraw = true;
                            }
                            break;
                        case "C":
                            if (hasMove &&
                                TryNum(s, "x1", out double x1) && TryNum(s, "y1", out double y1) &&
                                TryNum(s, "x2", out double x2) && TryNum(s, "y2", out double y2) &&
                                TryNum(s, "x", out double cx) && TryNum(s, "y", out double cy))
                            {
                                pathBuf.AppendFormat(Inv, "{0:0.###} {1:0.###} {2:0.###} {3:0.###} {4:0.###} {5:0.###} c\n", x1, y1, x2, y2, cx, cy);
                                hasDraw = true;
                            }
                            break;
                        case "Z":
                            if (hasMove)
                            {
                                pathBuf.Append("h\n");
                                hasMove = false;
                            }
                            break;
                    }
                }

                if (!hasDraw) continue;

                if (hasFill)
                {
                    var (r, g, b) = ParseHex(fillRaw);
                    bool evenOdd = item.TryGetProperty("fillRule", out var frEl) &&
                                   string.Equals(frEl.GetString(), "evenodd", StringComparison.OrdinalIgnoreCase);
                    sb.AppendFormat(Inv, "{0:0.####} {1:0.####} {2:0.####} rg\n", r, g, b);
                    sb.Append(pathBuf);
                    sb.Append(evenOdd ? "f*\n" : "f\n");
                }
                if (hasStroke)
                {
                    var (sr, sg, sbCol) = ParseHex(strokeRaw);
                    double sw = TryNum(item, "strokeWidth", out double parsedSw) && parsedSw > 0 ? parsedSw : 0.15;
                    string capStr = item.TryGetProperty("lineCap", out var capEl) && capEl.ValueKind == JsonValueKind.String ? (capEl.GetString() ?? "round") : "round";
                    string joinStr = item.TryGetProperty("lineJoin", out var joinEl) && joinEl.ValueKind == JsonValueKind.String ? (joinEl.GetString() ?? "round") : "round";
                    int cap = string.Equals(capStr, "butt", StringComparison.OrdinalIgnoreCase) ? 0 : (string.Equals(capStr, "square", StringComparison.OrdinalIgnoreCase) ? 2 : 1);
                    int join = string.Equals(joinStr, "miter", StringComparison.OrdinalIgnoreCase) ? 0 : (string.Equals(joinStr, "bevel", StringComparison.OrdinalIgnoreCase) ? 2 : 1);
                    sb.AppendFormat(Inv, "{0:0.####} {1:0.####} {2:0.####} RG\n", sr, sg, sbCol);
                    sb.AppendFormat(Inv, "{0:0.####} w {1} J {2} j\n", sw, cap, join);
                    sb.Append(pathBuf);
                    sb.Append("S\n");
                }
            }
        }
        sb.Append("Q\n");

        byte[] rawStream = Encoding.ASCII.GetBytes(sb.ToString());
        byte[] compressed;
        using (var ms = new MemoryStream())
        {
            using (var zs = new ZLibStream(ms, CompressionLevel.Optimal, leaveOpen: true))
                zs.Write(rawStream, 0, rawStream.Length);
            compressed = ms.ToArray();
        }

        string dir = Path.GetDirectoryName(Path.GetFullPath(filePath)) ?? ".";
        string tmpPath = Path.Combine(dir, $".tracestudio_pdf_{Guid.NewGuid():N}.tmp");
        try
        {
            using (var fs = new FileStream(tmpPath, FileMode.Create, FileAccess.Write, FileShare.None))
            {
                var offsets = new List<long> { 0 };

                void WriteAscii(string text)
                {
                    var bytes = Encoding.ASCII.GetBytes(text);
                    fs.Write(bytes, 0, bytes.Length);
                }

                WriteAscii("%PDF-1.4\n");
                fs.Write(new byte[] { 0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A });

                // 1: Catalog
                offsets.Add(fs.Position);
                WriteAscii("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

                // 2: Pages
                offsets.Add(fs.Position);
                WriteAscii("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

                // 3: Page
                offsets.Add(fs.Position);
                string box = string.Format(Inv, "[0 0 {0:0.###} {1:0.###}]", wPt, hPt);
                WriteAscii(string.Format(Inv, "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox {0} /CropBox {0} /Resources << /ColorSpace << >> >> /Contents 4 0 R >>\nendobj\n", box));

                // 4: Content Stream (FlateDecode)
                offsets.Add(fs.Position);
                WriteAscii(string.Format(Inv, "4 0 obj\n<< /Length {0} /Filter /FlateDecode >>\nstream\n", compressed.Length));
                fs.Write(compressed, 0, compressed.Length);
                WriteAscii("\nendstream\nendobj\n");

                // 5: Info
                offsets.Add(fs.Position);
                string safeTitle = EscapePdfHex(title);
                WriteAscii(string.Format(Inv, "5 0 obj\n<< /Creator (TraceStudio2 {0}) /Producer (TraceStudio2 Vector PDF Engine) /Title <{1}> >>\nendobj\n", AppVersion, safeTitle));

                long xrefPos = fs.Position;
                WriteAscii(string.Format(Inv, "xref\n0 {0}\n", offsets.Count));
                WriteAscii("0000000000 65535 f \n");
                for (int i = 1; i < offsets.Count; i++)
                {
                    WriteAscii(string.Format(Inv, "{0:D10} 00000 n \n", offsets[i]));
                }
                WriteAscii(string.Format(Inv, "trailer\n<< /Size {0} /Root 1 0 R /Info 5 0 R >>\nstartxref\n{1}\n%%EOF\n", offsets.Count, xrefPos));
            }
            File.Move(tmpPath, filePath, overwrite: true);
        }
        finally
        {
            try { if (File.Exists(tmpPath)) File.Delete(tmpPath); } catch { }
        }
    }

    private static bool TryNum(JsonElement obj, string prop, out double val)
    {
        if (obj.TryGetProperty(prop, out var el) && el.ValueKind == JsonValueKind.Number)
        {
            double v = el.GetDouble();
            if (double.IsFinite(v)) { val = v; return true; }
        }
        val = 0.0;
        return false;
    }

    private static (double r, double g, double b) ParseHex(string hex)
    {
        string raw = hex.Trim().TrimStart('#');
        string clean = raw.Length == 3
            ? string.Concat(raw[0], raw[0], raw[1], raw[1], raw[2], raw[2])
            : raw;
        if (clean.Length == 6 && uint.TryParse(clean, NumberStyles.HexNumber, Inv, out uint v))
        {
            return (((v >> 16) & 0xFF) / 255.0, ((v >> 8) & 0xFF) / 255.0, (v & 0xFF) / 255.0);
        }
        return (0, 0, 0);
    }

    private static string EscapePdfHex(string text)
    {
        // UTF-16BE with BOM，完整支持中文标题不乱码
        var bytes = Encoding.BigEndianUnicode.GetBytes(text ?? "TraceStudio2");
        var sb = new StringBuilder(4 + bytes.Length * 2);
        sb.Append("FEFF");
        foreach (byte b in bytes) sb.AppendFormat(Inv, "{0:X2}", b);
        return sb.ToString();
    }
}
