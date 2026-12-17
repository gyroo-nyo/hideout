// Hideout for Windows: a window for the dashboard and an icon next to the clock.
// It starts server.mjs when nothing is running yet, and stops only the server it started.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

static class Program
{
    [STAThread]
    static void Main()
    {
        using (var show = new EventWaitHandle(false, EventResetMode.AutoReset, "Hideout.Show", out bool first))
        {
            if (!first) { show.Set(); return; }   // already running: bring that window back
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            using (var window = new Window())
            {
                window.CreateControl();
                var handle = window.Handle;
                ThreadPool.RegisterWaitForSingleObject(show, (_, __) => { try { window.BeginInvoke((Action)window.Bring); } catch (InvalidOperationException) { } }, null, -1, false);
                Application.Run(window);
            }
        }
    }
}

class Window : Form
{
    static readonly string Port = Environment.GetEnvironmentVariable("PORT") ?? "2027";
    static readonly string Home = "http://127.0.0.1:" + Port + "/";
    static readonly string Own = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Hideout");
    readonly WebView2 page = new WebView2 { Dock = DockStyle.Fill };
    readonly Label note = new Label { Dock = DockStyle.Fill, TextAlign = ContentAlignment.MiddleCenter, Text = "Opening Hideout…", Font = new Font("Segoe UI", 12) };
    readonly NotifyIcon tray;
    readonly System.Windows.Forms.Timer minute = new System.Windows.Forms.Timer { Interval = 60_000 };
    readonly HttpClient http = new HttpClient { Timeout = TimeSpan.FromSeconds(20) };
    readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = 10_000_000 };
    readonly HashSet<string> rung = new HashSet<string>();
    Process server;
    bool quitting, toldAboutTray;
    Dictionary<string, object> now;
    DateTime? focusUntil;
    string focusWhat = "";

    public Window()
    {
        Text = "Hideout";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition = FormStartPosition.CenterScreen;
        ClientSize = new Size(LogicalToDeviceUnits(1440), LogicalToDeviceUnits(900));
        MinimumSize = new Size(LogicalToDeviceUnits(760), LogicalToDeviceUnits(540));
        var space = Screen.PrimaryScreen.WorkingArea.Size;
        if (Width > space.Width || Height > space.Height) WindowState = FormWindowState.Maximized;
        page.Visible = false;
        Controls.Add(page);
        Controls.Add(note);
        tray = new NotifyIcon { Icon = Icon, Text = "Hideout", Visible = true, ContextMenuStrip = new ContextMenuStrip() };
        tray.ContextMenuStrip.Opening += (_, e) => { FillMenu(); e.Cancel = false; };
        tray.MouseClick += (_, e) => { if (e.Button == MouseButtons.Left) Bring(); };
        tray.BalloonTipClicked += (_, __) => Bring();
        minute.Tick += async (_, __) => await Ask();
        Shown += async (_, __) => await Open();
    }

    public void Bring()
    {
        Show();
        if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
        Activate();
    }

    // Closing the window leaves Hideout next to the clock, so reminders still come. Quit is in that menu.
    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        if (e.CloseReason == CloseReason.UserClosing && !quitting)
        {
            e.Cancel = true;
            Hide();
            if (!toldAboutTray) { toldAboutTray = true; tray.ShowBalloonTip(5000, "Hideout is still here", "Click the icon next to the clock to open it. Right-click it to quit.", ToolTipIcon.None); }
            return;
        }
        tray.Visible = false;
        try { if (server != null && !server.HasExited) server.Kill(); } catch (InvalidOperationException) { }
        base.OnFormClosing(e);
    }

    // ---------- server ----------
    async Task<bool> Answers()
    {
        try { return (await http.GetStringAsync(Home + "api/now")).StartsWith("{"); } catch (Exception e) when (e is HttpRequestException || e is TaskCanceledException) { return false; }
    }

    async Task Open()
    {
        try
        {
            if (!await Answers())
            {
                StartServer();
                var up = false;
                for (var i = 0; i < 60 && !up && !server.HasExited; i++) { await Task.Delay(250); up = await Answers(); }
                if (!up) { Fail("Hideout's server did not start. Is another program using port " + Port + "?"); return; }
            }
            var browser = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Own, "browser"));
            await page.EnsureCoreWebView2Async(browser);
            var web = page.CoreWebView2;
            web.Settings.IsStatusBarEnabled = false;
            web.Settings.IsPasswordAutosaveEnabled = false;
            web.Settings.IsGeneralAutofillEnabled = false;
            web.NewWindowRequested += (_, e) => { e.Handled = true; OpenOutside(e.Uri); };
            web.NavigationStarting += (_, e) => { if (!e.Uri.StartsWith(Home)) { e.Cancel = true; OpenOutside(e.Uri); } };
            web.WebMessageReceived += (_, e) => { if (e.Source.StartsWith(Home)) Hear(e.WebMessageAsJson); };
            web.NavigationCompleted += (_, __) => { page.Visible = true; note.Visible = false; page.Focus(); };
            web.Navigate(Home);
            minute.Start();
            await Ask();
        }
        catch (WebView2RuntimeNotFoundException) { Fail("Hideout needs the Microsoft Edge WebView2 Runtime. Get it from Microsoft, then open Hideout again."); }
        catch (Exception e) { Fail("Hideout could not open: " + e.Message); }
    }

    void Fail(string why) { note.Text = why; note.Visible = true; page.Visible = false; }

    void StartServer()
    {
        var folder = AppDomain.CurrentDomain.BaseDirectory;
        var node = Path.Combine(folder, "node.exe");   // the download brings its own Node
        var start = new ProcessStartInfo(File.Exists(node) ? node : "node.exe", "server.mjs") { WorkingDirectory = folder, UseShellExecute = false, CreateNoWindow = true };
        start.EnvironmentVariables["PORT"] = Port;
        server = Process.Start(start);
    }

    static void OpenOutside(string address)
    {
        if (Uri.TryCreate(address, UriKind.Absolute, out var u) && new[] { "http", "https", "obsidian" }.Contains(u.Scheme)) Process.Start(new ProcessStartInfo(u.AbsoluteUri) { UseShellExecute = true });
    }

    // ---------- what the page says ----------
    void Hear(string text)
    {
        if (!(json.DeserializeObject(text) is Dictionary<string, object> said)) return;
        if (said.TryGetValue("night", out var night)) { var on = night is true ? 1 : 0; DwmSetWindowAttribute(Handle, 20, ref on, sizeof(int)); }   // a dark title bar for the night page
        focusUntil = said.TryGetValue("until", out var until) ? DateTimeOffset.FromUnixTimeMilliseconds(Convert.ToInt64(until)).LocalDateTime : (DateTime?)null;
        focusWhat = said.TryGetValue("what", out var what) ? what as string ?? "Focus" : "";
    }
    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr window, int what, ref int value, int size);

    // ---------- the icon next to the clock ----------
    async Task Ask()
    {
        try { now = json.DeserializeObject(await http.GetStringAsync(Home + "api/now")) as Dictionary<string, object>; } catch (Exception e) when (e is HttpRequestException || e is TaskCanceledException || e is ArgumentException) { return; }
        var bar = now == null ? "" : now["bar"] as string;
        tray.Text = Short(string.IsNullOrEmpty(bar) ? "Hideout" : "Hideout: " + bar, 63);   // Windows allows 63 characters
        foreach (Dictionary<string, object> r in List("ring")) if (rung.Add((string)r["id"])) tray.ShowBalloonTip(10_000, "Reminder", (string)r["title"], ToolTipIcon.None);
    }
    IEnumerable List(string name) => now != null && now.TryGetValue(name, out var x) && x is object[] list ? list : new object[0];
    static string Short(string text, int most) => text.Length > most ? text.Substring(0, most - 1).TrimEnd() + "…" : text;

    void FillMenu()
    {
        var menu = tray.ContextMenuStrip.Items;
        menu.Clear();
        void Say(string text) => menu.Add(new ToolStripMenuItem(Short(text.Replace("&", "&&"), 70)) { Enabled = false });
        void Do(string text, Action act) => menu.Add(new ToolStripMenuItem(Short(text.Replace("&", "&&"), 70), null, (_, __) => act()));
        if (focusUntil > DateTime.Now)
        {
            Say(focusWhat + ", until " + focusUntil.Value.ToShortTimeString());
            Do("Stop and save", () => Run("window.hideout?.stop()"));
        }
        else if (now != null)
        {
            Say((string)now["free"]);
            foreach (Dictionary<string, object> t in List("todo")) { Do("Start " + t["min"] + " min: " + t["text"], () => Run("window.hideout?.begin(" + t["min"] + "," + json.Serialize(t["text"]) + ")")); break; }
        }
        if (now != null)
        {
            if (now["next"] is Dictionary<string, object> next) { menu.Add(new ToolStripSeparator()); Say("Next: " + next["at"] + " " + next["title"] + ((string)next["where"] == "" ? "" : ", " + next["where"])); }
            foreach (var w in List("watch").Cast<Dictionary<string, object>>().Take(3)) Say((string)w["text"]);
        }
        menu.Add(new ToolStripSeparator());
        Do("Open Hideout", Bring);
        Do("Quit Hideout", () => { quitting = true; Close(); });
    }
    async void Run(string code) { if (page.CoreWebView2 != null) await page.CoreWebView2.ExecuteScriptAsync(code); }
}
