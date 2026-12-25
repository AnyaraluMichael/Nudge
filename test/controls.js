// The laptop controls, on real Windows.
const { app } = require('electron'), { execFileSync, spawn } = require('child_process'), h = require('../src/hands'); const ps = (s) => execFileSync('powershell', ['-NoProfile', '-Command', s]).toString().trim(), wait = (n) => new Promise((r) => setTimeout(r, n)); let bad = 0; const ok = (v, n, x = '') => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n, x); };
app.whenReady().then(async () => {
  if (process.platform !== 'win32') return app.exit(0);
  const go = async (a, p) => { const t = await h.plan([{ do: a, path: p }], []); return h.perform(t.now, []); }, theme = () => ps("(Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize').AppsUseLightTheme");
  let r = await go('control', 'dark_mode'); ok(theme() === '0' && r.done.length, 'dark mode'); r = await go('control', 'light_mode'); ok(theme() === '1' && r.done.length, 'light mode');
  spawn('notepad.exe', { detached: true, stdio: 'ignore' }).unref(); await wait(4000); const open = () => +ps('@(Get-Process notepad -ErrorAction SilentlyContinue).Count'); const was = open(); const w = await h.windows(); ok(w.some((x) => /notepad/i.test(x)), 'sees which windows are open', JSON.stringify(w)); r = await go('control', 'show_desktop'); ok(r.done.length, 'shows the desktop', r.failed.join()); r = await go('control', 'restore_windows'); ok(r.done.length, 'brings the windows back'); await wait(800);
  r = await go('close_app', 'Notepad'); await wait(2500); ok(was > 0 && open() === 0 && r.done.length, 'closes an app', `${was} > ${open()}`); r = await go('close_app', 'Notepad'); ok(/isn’t open/.test(r.why[0]), 'says when it isn’t open', r.why[0]);
  r = await go('control', 'brightness:40'); console.log('brightness on a machine with no screen:', r.done.length ? 'done' : 'says it couldn’t'); const t = await h.plan([{ do: 'control', path: 'shut_down' }, { do: 'close_app', path: 'explorer' }, { do: 'settings', path: '../x' }], []); ok(t.ask.length === 1 && !t.now.length, 'shutting down still asks first');
  console.log(bad ? bad + ' FAILED' : 'controls ok'); app.exit(bad ? 1 : 0);
});
