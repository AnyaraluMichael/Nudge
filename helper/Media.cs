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
  /* ---------- a picture of one exact part of the desktop, still or moving ---------- */
  [System.Runtime.InteropServices.DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);
  static void Shot(string id, int x, int y, int w, int h) {
    try {
      try { SetThreadDpiAwarenessContext(new IntPtr(-4)); } catch { } // real pixels on every monitor, whatever its scaling
      using (var b = new System.Drawing.Bitmap(w, h, System.Drawing.Imaging.PixelFormat.Format24bppRgb)) { using (var g = System.Drawing.Graphics.FromImage(b)) g.CopyFromScreen(x, y, 0, 0, new System.Drawing.Size(w, h)); using (var m = new MemoryStream()) { b.Save(m, System.Drawing.Imaging.ImageFormat.Png); Say("{\"id\":" + S(id) + ",\"png\":\"" + Convert.ToBase64String(m.ToArray()) + "\"}"); } }
    } catch (Exception e) { Console.Error.WriteLine("shot " + e.Message); Say("{\"id\":" + S(id) + ",\"why\":\"shot\"}"); }
  }
  /* ---------- typing into another app: only what you asked for, only into a text box, and it stops if another window comes up ---------- */
  struct KI { public ushort Vk, Scan; public uint Flags, Time; public UIntPtr Extra; }
  [System.Runtime.InteropServices.StructLayout(System.Runtime.InteropServices.LayoutKind.Explicit, Size = 40)] struct In { [System.Runtime.InteropServices.FieldOffset(0)] public uint Type; [System.Runtime.InteropServices.FieldOffset(8)] public KI K; }
  [System.Runtime.InteropServices.DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint n, In[] a, int size);
  delegate bool Each(IntPtr h, IntPtr x);
  [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool EnumWindows(Each f, IntPtr x);
  [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int n);
  [System.Runtime.InteropServices.DllImport("user32.dll", CharSet = System.Runtime.InteropServices.CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [System.Runtime.InteropServices.DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int n);
  static uint Pid(IntPtr h) { uint p; GetWindowThreadProcessId(h, out p); return p; }
  static string Proc(IntPtr h) { try { return System.Diagnostics.Process.GetProcessById((int)Pid(h)).ProcessName.ToLowerInvariant(); } catch { return ""; } }
  static string Desc(IntPtr h) { try { return System.Diagnostics.Process.GetProcessById((int)Pid(h)).MainModule.FileVersionInfo.FileDescription ?? ""; } catch { return ""; } }
  static string Title(IntPtr h) { var s = new StringBuilder(300); GetWindowText(h, s, 300); return s.ToString(); }
  static bool Has(string all, string part) { return System.Text.RegularExpressions.Regex.IsMatch(all, @"(?<![\w+])" + System.Text.RegularExpressions.Regex.Escape(part) + @"(?![\w+])", System.Text.RegularExpressions.RegexOptions.IgnoreCase); }
  static IntPtr FindApp(string want, bool files = false) { // the front-most window that belongs to the app
    IntPtr best = IntPtr.Zero; int top = 0; string flat = want.Replace(" ", "").ToLowerInvariant();
    EnumWindows((h, x) => {
      int cloaked = 0; if (!IsWindowVisible(h) || (GetWindowLong(h, -20) & 0x80) != 0) return true; DwmGetWindowAttribute(h, 14, out cloaked, 4); if (cloaked != 0) return true;
      string t = Title(h), p = Proc(h); if (t == "" || p.StartsWith("guru")) return true; if (p == "explorer") { var k = new StringBuilder(64); GetClassName(h, k, 64); if (files && top < 3 && k.ToString() == "CabinetWClass" && (Has(want, "explorer") || Has(t, want))) { top = 3; best = h; } return true; } string d = Desc(h);
      int n = p == flat || string.Equals(d, want, StringComparison.OrdinalIgnoreCase) ? 3 : Has(d, want) ? 2 : Has(t, want) && p != "chrome" && p != "msedge" && p != "firefox" ? 1 : 0; if (n > top) { top = n; best = h; } return true;
    }, IntPtr.Zero); return best;
  }
  static void Key(ushort vk, char c, bool up) { var i = new In[1]; i[0].Type = 1; i[0].K.Vk = vk; i[0].K.Scan = vk == 0 ? c : (ushort)0; i[0].K.Flags = (vk == 0 ? 4u : 0u) | (up ? 2u : 0u); SendInput(1, i, 40); }
  static void Chord(ushort mod, ushort k) { Key(mod, '\0', false); Key(k, '\0', false); Key(k, '\0', true); Key(mod, '\0', true); }
  static string Ready(int tries) { // is the cursor in something you can write in?
    try {
      for (int i = 0; i < tries; i++) {
        var e = System.Windows.Automation.AutomationElement.FocusedElement;
        if (e != null) {
          var c = e.Current; var t = c.ControlType; bool web = c.FrameworkId == "Chrome" || c.FrameworkId == "Gecko"; object p; if (c.IsPassword) return "secret";
          if (t == System.Windows.Automation.ControlType.Edit || t == System.Windows.Automation.ControlType.ComboBox || (!web && (t == System.Windows.Automation.ControlType.Document || t == System.Windows.Automation.ControlType.DataItem))) return "yes";
          if (t != System.Windows.Automation.ControlType.Document && e.TryGetCurrentPattern(System.Windows.Automation.ValuePattern.Pattern, out p) && !((System.Windows.Automation.ValuePattern)p).Current.IsReadOnly) return "yes";
        }
        Thread.Sleep(200);
      }
      return "no";
    } catch (Exception e) { Console.Error.WriteLine("box " + e.Message); return "unknown"; }
  }
  static bool Reach(IntPtr top) { // an app whose message box isn't selected: put the cursor in the lowest text box it shows
    try {
      var A = System.Windows.Automation.AutomationElement.FromHandle(top); System.Windows.Automation.AutomationElement best = null; double low = double.MinValue;
      foreach (System.Windows.Automation.AutomationElement e in A.FindAll(System.Windows.Automation.TreeScope.Descendants, new System.Windows.Automation.AndCondition(new System.Windows.Automation.PropertyCondition(System.Windows.Automation.AutomationElement.ControlTypeProperty, System.Windows.Automation.ControlType.Edit), new System.Windows.Automation.PropertyCondition(System.Windows.Automation.AutomationElement.IsEnabledProperty, true), new System.Windows.Automation.PropertyCondition(System.Windows.Automation.AutomationElement.IsPasswordProperty, false), new System.Windows.Automation.PropertyCondition(System.Windows.Automation.AutomationElement.IsOffscreenProperty, false)))) { var r = e.Current.BoundingRectangle; if (!r.IsEmpty && r.Bottom > low) { low = r.Bottom; best = e; } }
      if (best == null) return false; best.SetFocus(); Thread.Sleep(250); return true;
    } catch (Exception e) { Console.Error.WriteLine("reach " + e.Message); return false; }
  }
  static readonly string[] Shells = { "cmd", "powershell", "pwsh", "powershell_ise", "windowsterminal", "openconsole", "conhost", "mintty", "bash", "wsl", "regedit", "mmc", "explorer", "consent", "credentialuibroker", "taskmgr" }, Browsers = { "chrome", "msedge", "firefox", "brave", "opera", "vivaldi", "arc" };
  static string TypeInto(string want, string text, string flags, out string app) {
    app = want; IntPtr h; if (want == "") { h = GetForegroundWindow(); if (h == IntPtr.Zero || Mine(h)) h = before; } else h = FindApp(want); if (h == IntPtr.Zero || !IsWindow(h)) return "notopen";
    string who = Proc(h); if (Array.IndexOf(Shells, who) >= 0) return "shell"; if (want == "") { var d = Desc(h); app = d != "" ? d : Title(h); }
    held = true; try {
      if (IsIconic(h)) ShowWindow(h, 9);
      for (int i = 0; i < 12 && GetForegroundWindow() != h; i++) { keybd_event(0, 0, 0, UIntPtr.Zero); keybd_event(0, 0, 2, UIntPtr.Zero); SetForegroundWindow(h); Thread.Sleep(100); }
      uint pid = Pid(h); if (Pid(GetForegroundWindow()) != pid) return "front"; Thread.Sleep(300);
      if (flags.Contains("n")) { Chord(0x11, 0x4E); Thread.Sleep(1500); if (Pid(GetForegroundWindow()) != pid) return "front"; }
      bool browser = Array.IndexOf(Browsers, who) >= 0; string box = Ready(6); if (box == "no" && !browser && Reach(GetForegroundWindow())) box = Ready(4); if (box == "no") return "box"; if (box == "secret") return "secret";
      int n = 0; foreach (char c in text) {
        if (c == '\r') continue; if (c == '\n') Chord(0x10, 0x0D); else { Key(0, c == '\t' ? ' ' : c, false); Key(0, c == '\t' ? ' ' : c, true); } // Shift+Enter is a new line everywhere and never sends
        if (++n % 16 == 0) { Thread.Sleep(14); if (Pid(GetForegroundWindow()) != pid) return "moved"; }
      }
      Thread.Sleep(120); if (flags.Contains("e")) { if (Pid(GetForegroundWindow()) != pid) return "moved"; Key(0x0D, '\0', false); Key(0x0D, '\0', true); }
      before = GetForegroundWindow(); return "";
    } finally { held = false; }
  }
  /* ---------- the size and place of a window: the same things its own buttons and dragging do ---------- */
  [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr h, int n);
  [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
  [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int hi, uint f);
  [System.Runtime.InteropServices.DllImport("dwmapi.dll", EntryPoint = "DwmGetWindowAttribute")] static extern int FrameOf(IntPtr h, int a, out Box b, int n);
  static bool Until(Func<bool> f) { for (int i = 0; i < 30; i++) { if (f()) return true; Thread.Sleep(80); } return false; }
  static bool Inside(Box w, Box r) { int x = (r.L + r.R) / 2, y = (r.T + r.B) / 2; return x >= w.L && x < w.R && y >= w.T && y < w.B; }
  static bool Fit(IntPtr h, int x, int y, int w, int hi) { // the visible edge lands there, not Windows' invisible border; twice, since a new monitor can change the scale
    for (int i = 0; i < 2; i++) { Box r, f; GetWindowRect(h, out r); if (FrameOf(h, 9, out f, 16) != 0) f = r; if (!SetWindowPos(h, IntPtr.Zero, x - (f.L - r.L), y - (f.T - r.T), w + (f.L - r.L) + (r.R - f.R), hi + (f.T - r.T) + (r.B - f.B), 0x14)) return false; Thread.Sleep(250); } return true;
  }
  static void Clamp(ref Box b) { // a saved spot can land off-screen if the monitors changed: slide it onto the nearest one
    var m = new Mon(); m.Size = System.Runtime.InteropServices.Marshal.SizeOf(typeof(Mon)); if (!GetMonitorInfo(MonitorFromRect(ref b, 2), ref m)) return; Box W = m.Work;
    int w = Math.Min(b.R - b.L, W.R - W.L), hi = Math.Min(b.B - b.T, W.B - W.T), x = Math.Max(W.L, Math.Min(b.L, W.R - w)), y = Math.Max(W.T, Math.Min(b.T, W.B - hi)); b.L = x; b.T = y; b.R = x + w; b.B = y + hi;
  }
  static string Layout() { // every ordinary window on screen, with where and how big it is, so a workspace can be put back exactly
    try { SetThreadDpiAwarenessContext(new IntPtr(-4)); } catch { } var sb = new StringBuilder();
    EnumWindows((h, x) => {
      if (!IsWindowVisible(h) || (GetWindowLong(h, -20) & 0x80) != 0) return true; int cloaked = 0; DwmGetWindowAttribute(h, 14, out cloaked, 4); if (cloaked != 0) return true;
      string t = Title(h), p = Proc(h); if (t == "" || p.StartsWith("guru") || p == "explorer" || p == "textinputhost" || p == "searchhost" || p == "shellexperiencehost" || p == "startmenuexperiencehost" || p == "lockapp") return true;
      string state = IsIconic(h) ? "min" : IsZoomed(h) ? "max" : "normal"; Box r, f; GetWindowRect(h, out r); if (IsIconic(h) || FrameOf(h, 9, out f, 16) != 0) f = r;
      if (sb.Length > 0) sb.Append(','); sb.Append("{\"proc\":" + S(p) + ",\"title\":" + S(t) + ",\"desc\":" + S(Desc(h)) + ",\"state\":" + S(state) + ",\"x\":" + f.L + ",\"y\":" + f.T + ",\"w\":" + (f.R - f.L) + ",\"h\":" + (f.B - f.T) + "}"); return true;
    }, IntPtr.Zero); return sb.ToString();
  }
  static string Arrange(string want, string verb, string places, bool other, out string app) {
    app = want; try { SetThreadDpiAwarenessContext(new IntPtr(-4)); } catch { }
    IntPtr h; if (want == "") { h = GetForegroundWindow(); if (h == IntPtr.Zero || Mine(h)) h = before; } else h = FindApp(want, true); if (h == IntPtr.Zero || !IsWindow(h)) return "notopen"; if (want == "") { var d = Desc(h); app = d != "" ? d : Title(h); }
    if (verb == "min") { ShowWindowAsync(h, 6); return Until(() => IsIconic(h)) ? "" : "refused"; }
    int style = GetWindowLong(h, -16); bool sizes = (style & 0x40000) != 0, grows = sizes || (style & 0x10000) != 0, half = verb == "left" || verb == "right" || verb == "top" || verb == "bottom", full = IsZoomed(h); if ((verb == "max" && !grows) || (half && !sizes)) return "fixed";
    Box r; var m = new Mon(); m.Size = System.Runtime.InteropServices.Marshal.SizeOf(typeof(Mon)); if (IsIconic(h)) { ShowWindowAsync(h, 9); if (!Until(() => !IsIconic(h))) return "refused"; Thread.Sleep(200); full = IsZoomed(h); }
    if (!GetMonitorInfo(MonitorFromWindow(h, 2), ref m)) return "refused"; Box W = m.Work; GetWindowRect(h, out r); bool go = false;
    if (verb == "exact") { var n = places.Split(';')[0].Split(','); if (n.Length != 4) return "refused"; Box b; b.L = int.Parse(n[0]); b.T = int.Parse(n[1]); b.R = b.L + int.Parse(n[2]); b.B = b.T + int.Parse(n[3]); Clamp(ref b);
      if (full) { ShowWindowAsync(h, 9); if (!Until(() => !IsZoomed(h))) return "refused"; Thread.Sleep(150); } if (!(sizes ? Fit(h, b.L, b.T, b.R - b.L, b.B - b.T) : SetWindowPos(h, IntPtr.Zero, b.L, b.T, 0, 0, 0x15))) return "refused";
      for (int i = 0; i < 8 && GetForegroundWindow() != h; i++) { keybd_event(0, 0, 0, UIntPtr.Zero); keybd_event(0, 0, 2, UIntPtr.Zero); SetForegroundWindow(h); Thread.Sleep(80); } before = h; return ""; }
    foreach (var p in places.Split(';')) { var n = p.Split(','); if (n.Length != 4) continue; Box b; b.L = int.Parse(n[0]); b.T = int.Parse(n[1]); b.R = b.L + int.Parse(n[2]); b.B = b.T + int.Parse(n[3]); if (other && Inside(b, m.All)) continue; W = b; go = !Inside(b, m.All); break; }
    if ((half || go || verb == "restore") && full) { ShowWindowAsync(h, 9); if (!Until(() => !IsZoomed(h))) return "refused"; Thread.Sleep(200); GetWindowRect(h, out r); }
    int ww = W.R - W.L, wh = W.B - W.T;
    if (half) { bool side = verb == "left" || verb == "right"; int hw = side ? ww / 2 : ww, hh = side ? wh : wh / 2; if (!Fit(h, verb == "right" ? W.R - hw : W.L, verb == "bottom" ? W.B - hh : W.T, hw, hh)) return "refused"; }
    else if (go) { int w = Math.Min(r.R - r.L, ww), hi = Math.Min(r.B - r.T, wh); if (!SetWindowPos(h, IntPtr.Zero, W.L + (ww - w) / 2, W.T + (wh - hi) / 2, w, hi, sizes ? 0x14u : 0x15u)) return "refused"; Thread.Sleep(300); }
    if (verb == "max" || (verb == "move" && full)) { ShowWindowAsync(h, 3); if (!Until(() => IsZoomed(h))) return "refused"; }
    GetWindowRect(h, out r); if ((half || go) && !Inside(W, r)) return "refused";
    for (int i = 0; i < 8 && GetForegroundWindow() != h; i++) { keybd_event(0, 0, 0, UIntPtr.Zero); keybd_event(0, 0, 2, UIntPtr.Zero); SetForegroundWindow(h); Thread.Sleep(80); } before = h; return "";
  }
  static readonly object oneAtATime = new object();
  static string Text64(string s) { return s == "-" ? "" : Encoding.UTF8.GetString(Convert.FromBase64String(s)); }
  static async Task Command(string line) {
    var word = line.Trim(); var q = word.Split(' ');
    if (q[0] == "shot" && q.Length == 6) { int x = int.Parse(q[2]), y = int.Parse(q[3]), wide = int.Parse(q[4]), high = int.Parse(q[5]); var th = new Thread(() => Shot(q[1], x, y, wide, high)); th.IsBackground = true; th.Start(); return; }
    if (q[0] == "layout" && q.Length == 2) { var th = new Thread(() => { string wins; try { wins = Layout(); } catch (Exception e) { Console.Error.WriteLine("layout " + e.Message); wins = ""; } Say("{\"id\":" + S(q[1]) + ",\"wins\":[" + wins + "]}"); }); th.IsBackground = true; th.Start(); return; }
    if (q[0] == "window" && q.Length == 6) { var th = new Thread(() => { lock (oneAtATime) { string app = "", why; try { why = Arrange(Text64(q[2]), q[3], q[4], q[5] == "other", out app); } catch (Exception e) { Console.Error.WriteLine("window " + e.Message); why = "failed"; } Say("{\"id\":" + S(q[1]) + ",\"why\":" + S(why) + ",\"app\":" + S(app) + "}"); } }); th.IsBackground = true; th.Start(); return; }
    if (q[0] == "type" && q.Length == 5) { var th = new Thread(() => { lock (oneAtATime) { string app = "", why; try { why = TypeInto(Text64(q[2]), Text64(q[3]), q[4], out app); } catch (Exception e) { Console.Error.WriteLine("type " + e.Message); why = "failed"; } Say("{\"id\":" + S(q[1]) + ",\"why\":" + S(why) + ",\"app\":" + S(app) + "}"); } }); th.IsBackground = true; th.Start(); return; }
    if (word == "keep") { Keep(); held = true; return; } if (word == "back") { Back(); return; }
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
  [System.Runtime.InteropServices.DllImport("user32.dll")] static extern IntPtr MonitorFromRect(ref Box b, uint f);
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
