using System.Diagnostics;
using Microsoft.Web.WebView2.Core;

namespace TraceStudio;

internal static class Program
{
    [STAThread]
    private static void Main(string[] args)
    {
        ApplicationConfiguration.Initialize();

        bool enableDevTools = args.Any(a => string.Equals(a, "--devtools", StringComparison.OrdinalIgnoreCase));
        var initialFiles = args
            .Where(a => !a.StartsWith("--", StringComparison.Ordinal) && File.Exists(a))
            .ToArray();

        try
        {
            var ver = CoreWebView2Environment.GetAvailableBrowserVersionString();
            if (string.IsNullOrWhiteSpace(ver))
                throw new WebView2RuntimeNotFoundException();
        }
        catch (WebView2RuntimeNotFoundException)
        {
            var res = MessageBox.Show(
                "未检测到 Microsoft Edge WebView2 运行时。\n\nWindows 11 已自带；Windows 10 点击「是」前往微软官网下载安装 Evergreen 引导程序后重新打开即可。",
                "描摹工作台 TraceStudio2",
                MessageBoxButtons.YesNo,
                MessageBoxIcon.Information);
            if (res == DialogResult.Yes)
            {
                try
                {
                    Process.Start(new ProcessStartInfo
                    {
                        FileName = "https://developer.microsoft.com/microsoft-edge/webview2/",
                        UseShellExecute = true,
                    });
                }
                catch { }
            }
            return;
        }
        catch (Exception ex)
        {
            MessageBox.Show(
                $"启动初始化失败（请确认 WebView2Loader.dll、bin 与 web 与 TraceStudio2.exe 位于同一目录）：\n\n{ex.Message}",
                "描摹工作台 TraceStudio2",
                MessageBoxButtons.OK,
                MessageBoxIcon.Error);
            return;
        }

        Application.Run(new MainForm(initialFiles, enableDevTools));
    }
}
