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
  static async Task Command(string line) {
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
  static void Main() {
    Console.OutputEncoding = new UTF8Encoding(false);
    var keys = new Thread(() => { string l; while ((l = Console.In.ReadLine()) != null) Command(l).Wait(4000); Environment.Exit(0); }); keys.IsBackground = true; keys.Start();
    Run().Wait();
  }
}
