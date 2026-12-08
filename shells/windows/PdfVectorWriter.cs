using System.Globalization;
using System.IO.Compression;
using System.Text;
using System.Text.Json;

namespace TraceStudio;

/// <summary>
/// 零依赖纯矢量 PDF 1.4 生成器（1:1 物理尺寸 pt、三次贝塞尔曲线、nonzero/evenodd 孔洞、FlateDecode 压缩）。
/// 输出与 macOS CoreGraphics CGPDFContext 保持一致，可直接导入 CorelDRAW / Adobe Illustrator。
/// </summary>
internal static class PdfVectorWriter
{
    private static readonly CultureInfo Inv = CultureInfo.InvariantCulture;

    public static void Write(string filePath, double widthPt, double heightPt, double vbW, double vbH, JsonElement pathsEl, string title)
    {
        double wPt = Math.Max(1.0, widthPt);
        double hPt = Math.Max(1.0, heightPt);
        double sx = wPt / Math.Max(1e-6, vbW);
        double sy = hPt / Math.Max(1e-6, vbH);

        var sb = new StringBuilder(64 * 1024);
        sb.Append("q\n");
        // 将 SVG 左上角坐标系 Y 轴翻转映射到 PDF 左下角坐标系
        sb.AppendFormat(Inv, "{0:0.######} 0 0 {1:0.######} 0 {2:0.###} cm\n", sx, -sy, hPt);

        if (pathsEl.ValueKind == JsonValueKind.Array)
        {
            foreach (var item in pathsEl.EnumerateArray())
            {
                if (!item.TryGetProperty("fill", out var fillEl) || fillEl.ValueKind != JsonValueKind.String)
                    continue;
                if (!item.TryGetProperty("segs", out var segsEl) || segsEl.ValueKind != JsonValueKind.Array)
                    continue;

                var (r, g, b) = ParseHex(fillEl.GetString() ?? "#000000");
                bool anySeg = false;
                var pathBuf = new StringBuilder(512);

                foreach (var s in segsEl.EnumerateArray())
                {
                    if (!s.TryGetProperty("t", out var tEl) || tEl.ValueKind != JsonValueKind.String)
                        continue;
                    switch (tEl.GetString())
                    {
                        case "M":
                            pathBuf.AppendFormat(Inv, "{0:0.###} {1:0.###} m\n", Num(s, "x"), Num(s, "y"));
                            anySeg = true;
                            break;
                        case "L":
                            pathBuf.AppendFormat(Inv, "{0:0.###} {1:0.###} l\n", Num(s, "x"), Num(s, "y"));
                            anySeg = true;
                            break;
                        case "C":
                            pathBuf.AppendFormat(
                                Inv,
                                "{0:0.###} {1:0.###} {2:0.###} {3:0.###} {4:0.###} {5:0.###} c\n",
                                Num(s, "x1"), Num(s, "y1"),
                                Num(s, "x2"), Num(s, "y2"),
                                Num(s, "x"), Num(s, "y"));
                            anySeg = true;
                            break;
                        case "Z":
                            pathBuf.Append("h\n");
                            break;
                    }
                }

                if (!anySeg) continue;
                bool evenOdd = item.TryGetProperty("fillRule", out var frEl) &&
                               string.Equals(frEl.GetString(), "evenodd", StringComparison.OrdinalIgnoreCase);

                sb.AppendFormat(Inv, "{0:0.####} {1:0.####} {2:0.####} rg\n", r, g, b);
                sb.Append(pathBuf);
                sb.Append(evenOdd ? "f*\n" : "f\n");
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

        using var fs = new FileStream(filePath, FileMode.Create, FileAccess.Write, FileShare.None);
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
        WriteAscii($"3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox {box} /CropBox {box} /Resources << /ColorSpace << >> >> /Contents 4 0 R >>\nendobj\n");

        // 4: Content Stream (FlateDecode)
        offsets.Add(fs.Position);
        WriteAscii($"4 0 obj\n<< /Length {compressed.Length} /Filter /FlateDecode >>\nstream\n");
        fs.Write(compressed, 0, compressed.Length);
        WriteAscii("\nendstream\nendobj\n");

        // 5: Info
        offsets.Add(fs.Position);
        string safeTitle = EscapePdfHex(title);
        WriteAscii($"5 0 obj\n<< /Creator (TraceStudio 1.0 powered by VTracer 1.0) /Producer (TraceStudio Vector PDF Engine) /Title <{safeTitle}> >>\nendobj\n");

        long xrefPos = fs.Position;
        WriteAscii($"xref\n0 {offsets.Count}\n");
        WriteAscii("0000000000 65535 f \n");
        for (int i = 1; i < offsets.Count; i++)
        {
            WriteAscii(string.Format(Inv, "{0:D10} 00000 n \n", offsets[i]));
        }
        WriteAscii($"trailer\n<< /Size {offsets.Count} /Root 1 0 R /Info 5 0 R >>\nstartxref\n{xrefPos}\n%%EOF\n");
    }

    private static double Num(JsonElement obj, string prop)
    {
        if (obj.TryGetProperty(prop, out var el) && el.ValueKind == JsonValueKind.Number)
            return el.GetDouble();
        return 0.0;
    }

    private static (double r, double g, double b) ParseHex(string hex)
    {
        string clean = hex.Trim().TrimStart('#');
        if (clean.Length == 6 && uint.TryParse(clean, NumberStyles.HexNumber, Inv, out uint v))
        {
            return (((v >> 16) & 0xFF) / 255.0, ((v >> 8) & 0xFF) / 255.0, (v & 0xFF) / 255.0);
        }
        return (0, 0, 0);
    }

    private static string EscapePdfHex(string text)
    {
        // UTF-16BE with BOM，完整支持中文标题不乱码
        var bytes = Encoding.BigEndianUnicode.GetBytes(text ?? "TraceStudio");
        var sb = new StringBuilder(4 + bytes.Length * 2);
        sb.Append("FEFF");
        foreach (byte b in bytes) sb.AppendFormat(Inv, "{0:X2}", b);
        return sb.ToString();
    }
}
