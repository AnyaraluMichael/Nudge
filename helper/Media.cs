// Guru's ears for whatever is playing. Reads Windows' own "now playing" (Spotify, YouTube in a browser, anything) and passes on play, next, seek.
// One JSON line out per change; one command per line in. Ends when Guru does.
using System; using System.Collections.Generic; using System.Globalization; using System.IO; using System.Text; using System.Threading; using System.Threading.Tasks;
using Windows.Media.Control; using Windows.Storage.Streams;
static class GuruMedia {
  static GlobalSystemMediaTransportControlsSessionManager manager; static GlobalSystemMediaTransportControlsSession now; static readonly object gate = new object();
  static string S(string s) { var b = new StringBuilder("\""); foreach (var c in s ?? "") { if (c == '"' || c == '\\') b.Append('\\').Append(c); else if (c < 32 || c == 0x2028 || c == 0x2029) b.Append("\\u").Append(((int)c).ToString("x4")); else b.Append(c); } return b.Append('"').ToString(); }
  static string N(double d) { return Math.Round(d, 2).ToString(CultureInfo.InvariantCulture); }
  static void Say(string s) { lock (gate) { Console.Out.WriteLine(s); Console.Out.Flush(); } }
  static bool Playing(GlobalSystemMediaTransportControlsSession s) { try { var p = s.GetPlaybackInfo(); return p != null && p.PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing; } catch { return false; } }
  static GlobalSystemMediaTransportControlsSession Pick() {
    // always from the live list: a closed player's old session can go on claiming it is playing
    GlobalSystemMediaTransportControlsSession playing = null, same = null;
    foreach (var s in manager.GetSessions()) { bool mine = now != null && s.SourceAppUserModelId == now.SourceAppUserModelId; if (mine) same = s; if (Playing(s) && (playing == null || mine)) playing = s; }
    return playing ?? same ?? manager.GetCurrentSession();
  }
  static async Task<string> Art(GlobalSystemMediaTransportControlsSessionMediaProperties p) {
    if (p == null || p.Thumbnail == null) return "";
    try { using (var r = await p.Thumbnail.OpenReadAsync()) { if (r.Size == 0 || r.Size > 6000000) return ""; using (var m = new MemoryStream()) { await r.AsStreamForRead().CopyToAsync(m); return Convert.ToBase64String(m.ToArray()); } } } catch { return ""; }
  }
  // the app you were in before you typed to Guru, so the keyboard can go back to it
  [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
  [System.Runtime.InteropServices.DllImport("user32.dll")] static extern void keybd_event(byte k, byte s, uint f, UIntPtr x);
  static IntPtr before = IntPtr.Zero;
  static bool Mine(IntPtr h) { uint pid; GetWindowThreadProcessId(h, out pid); try { return System.Diagnostics.Process.GetProcessById((int)pid).ProcessName.ToLowerInvariant().StartsWith("guru"); } catch { return false; } }
  static void Keep() { var h = GetForegroundWindow(); if (h != IntPtr.Zero && !Mine(h)) before = h; }
  static volatile bool held = false; // while you type to Guru, the remembered app stays as it is
  static void Back() {
    for (int i = 0; i < 6 && before != IntPtr.Zero && IsWindow(before) && GetForegroundWindow() != before; i++) { keybd_event(0, 0, 0, UIntPtr.Zero); keybd_event(0, 0, 2, UIntPtr.Zero); SetForegroundWindow(before); Thread.Sleep(60); }
    held = false;
  }
  static async Task Command(string line) {
    var word = line.Trim(); if (word == "keep") { Keep(); held = true; return; } if (word == "back") { Back(); return; }
    var s = now; if (s == null) return; var a = line.Trim().Split(' ');
    try {
      if (a[0] == "toggle") await s.TryTogglePlayPauseAsync(); else if (a[0] == "play") await s.TryPlayAsync(); else if (a[0] == "pause") await s.TryPauseAsync();
      else if (a[0] == "next") await s.TrySkipNextAsync(); else if (a[0] == "previous") await s.TrySkipPreviousAsync();
      else if (a[0] == "seek") await s.TryChangePlaybackPositionAsync((long)(double.Parse(a[1], CultureInfo.InvariantCulture) * 10000000));
    } catch (Exception e) { Console.Error.WriteLine("command " + e.Message); }
  }
  static async Task Run() {
    manager = await GlobalSystemMediaTransportControlsSessionManager.RequestAsync(); Say("{\"ready\":true}");
    string track = "", state = "", art = ""; int tries = 0, quiet = 0; double lastPos = 0; DateTime lastSaid = DateTime.MinValue;
    for (;;) {
      try {
        now = Pick();
        if (now == null) { if (state != "none") { state = "none"; track = ""; Say("{\"none\":true}"); } }
        else {
          var p = await now.TryGetMediaPropertiesAsync(); var b = now.GetPlaybackInfo(); var t = now.GetTimelineProperties(); bool on = Playing(now);
          string title = p == null ? "" : p.Title, artist = p == null ? "" : (string.IsNullOrEmpty(p.Artist) ? p.AlbumArtist : p.Artist), id = now.SourceAppUserModelId + "|" + title + "|" + artist;
          bool fresh = id != track; if (fresh) { track = id; art = ""; tries = 0; }
          bool newArt = false; if (art == "" && tries < 8) { tries++; art = await Art(p); newArt = art != ""; }
          double dur = (t.EndTime - t.StartTime).TotalSeconds, pos = (t.Position - t.StartTime).TotalSeconds; if (on && dur > 0 && t.LastUpdatedTime.Year > 2000) pos += (DateTimeOffset.Now - t.LastUpdatedTime).TotalSeconds; pos = Math.Max(0, Math.Min(dur > 0 ? dur : pos, pos));
          double expected = lastPos + (on ? (DateTime.UtcNow - lastSaid).TotalSeconds : 0); string st = id + "|" + on + "|" + N(dur);
          if (st != state || newArt || Math.Abs(pos - expected) > 1.5 || ++quiet > 40) {
            quiet = 0; state = st; lastPos = pos; lastSaid = DateTime.UtcNow; var c = b == null ? null : b.Controls;
            Say("{\"app\":" + S(now.SourceAppUserModelId) + ",\"title\":" + S(title) + ",\"artist\":" + S(artist) + ",\"playing\":" + (on ? "true" : "false") + ",\"pos\":" + N(pos) + ",\"dur\":" + N(dur) + ",\"seek\":" + (c != null && c.IsPlaybackPositionEnabled ? "true" : "false") + ",\"next\":" + (c != null && c.IsNextEnabled ? "true" : "false") + ",\"previous\":" + (c != null && c.IsPreviousEnabled ? "true" : "false") + (fresh || newArt ? ",\"art\":" + S(art) : "") + "}");
          }
        }
      } catch (Exception e) { Console.Error.WriteLine("read " + e.Message); now = null; }
      await Task.Delay(400);
    }
  }
  // is a game or film filling the screen? Windows' own answer, the one it uses to hold back notifications
  [System.Runtime.InteropServices.DllImport("shell32.dll")] static extern int SHQueryUserNotificationState(out int state);
  struct Box { public int L, T, R, B; }
  struct Mon { public int Size; public Box All, Work; public int Flags; }
  [System.Runtime.InteropServices.DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out Box b);
  [System.Runtime.InteropServices.DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h, int f);
  [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr m, ref Mon i);
  [System.Runtime.InteropServices.DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
  [System.Runtime.InteropServices.DllImport("user32.dll", CharSet = System.Runtime.InteropServices.CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [System.Runtime.InteropServices.DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  // Windows' answer misses borderless games, so also look at the front window: no title bar, covering its whole monitor, and not the desktop itself
  static bool Covers() {
    var h = GetForegroundWindow(); if (h == IntPtr.Zero) return false; var n = new StringBuilder(64); GetClassName(h, n, 64); var c = n.ToString(); if (c == "Progman" || c == "WorkerW" || c == "Shell_TrayWnd" || c.StartsWith("Windows.UI.Core") || c.StartsWith("XamlExplorer") || c == "MultitaskingViewFrame" || c == "ForegroundStaging") return false;
    if ((GetWindowLong(h, -20) & 0x080000A0) != 0) return false; uint pid; GetWindowThreadProcessId(h, out pid); try { var who = System.Diagnostics.Process.GetProcessById((int)pid).ProcessName.ToLowerInvariant(); if (who == "guru" || who.Contains("overlay")) return false; } catch { } // overlays, ours included, are not games
    Box b; if (!GetWindowRect(h, out b)) return false; var m = new Mon(); m.Size = System.Runtime.InteropServices.Marshal.SizeOf(typeof(Mon)); if (!GetMonitorInfo(MonitorFromWindow(h, 2), ref m)) return false; midX = (m.All.L + m.All.R) / 2; midY = (m.All.T + m.All.B) / 2;
    return (GetWindowLong(h, -16) & 0xC00000) != 0xC00000 && b.L <= m.All.L && b.T <= m.All.T && b.R >= m.All.R && b.B >= m.All.B;
  }
  static int midX, midY;
  static void Screen() { // Windows' plain "busy" answer is not used: on a monitor with no taskbar it counts Guru's own see-through window as a full-screen app
    string was = ""; try { SetProcessDPIAware(); } catch { }
    for (;;) { try { if (!held) Keep(); } catch { } int s; bool full = false; try { full = Covers() || (SHQueryUserNotificationState(out s) == 0 && s == 3); } catch { } string now = full ? "{\"full\":true,\"x\":" + midX + ",\"y\":" + midY + "}" : "{\"full\":false}"; if (now != was && !(was == "" && !full)) { was = now; Say(now); } Thread.Sleep(700); }
  }
  static void Main() {
    Console.OutputEncoding = new UTF8Encoding(false);
    var w = new Thread(Screen); w.IsBackground = true; w.Start();
    var keys = new Thread(() => { string l; while ((l = Console.In.ReadLine()) != null) Command(l).Wait(4000); Environment.Exit(0); }); keys.IsBackground = true; keys.Start();
    Run().Wait();
  }
}
