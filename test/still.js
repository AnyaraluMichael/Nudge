// On a monitor with no taskbar his window has the whole screen to itself. He must stay put, and not take himself for a full-screen app.
const { _electron } = require('playwright-core'), fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process'); const wait = (n) => new Promise((r) => setTimeout(r, n)), exe = process.argv[2];
const bar = (hide) => { fs.writeFileSync('bar.ps1', `Add-Type @'
using System; using System.Runtime.InteropServices;
public class B { [StructLayout(LayoutKind.Sequential)] public struct D { public int cb; public IntPtr h; public int m; public int e; public int l,t,r,b; public IntPtr p; }
[DllImport("shell32.dll")] public static extern IntPtr SHAppBarMessage(int m, ref D d); [DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern IntPtr FindWindow(string c,string n);
public static void Set(int s) { var d=new D(); d.cb=Marshal.SizeOf(typeof(D)); d.h=FindWindow("Shell_TrayWnd",null); d.p=(IntPtr)s; SHAppBarMessage(10,ref d); } }
'@
[B]::Set(${hide ? 1 : 2})`); execFileSync('powershell', ['-ExecutionPolicy', 'Bypass', '-File', 'bar.ps1'], { stdio: 'inherit' }); };
(async () => {
  if (process.platform === 'win32') { bar(true); await wait(3000); }
  const a = await _electron.launch({ env: { ...process.env, GURU_TEST: '1' }, ...(exe ? { executablePath: exe } : {}), args: [...(exe ? [] : ['.']), '--no-sandbox', `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), 'st-'))}`, '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] }), p = await a.firstWindow(); await wait(3000);
  console.log(JSON.stringify(await a.evaluate(({ screen }) => { const d = screen.getPrimaryDisplay(); return { bounds: d.bounds, workArea: d.workArea }; })));
  const q0 = a.waitForEvent('window'); await p.evaluate(() => nudge.send('avOut')); const q = await q0; await q.waitForFunction(() => window.__b?.on, null, { timeout: 15000 });
  const seen = []; let was = null; const t0 = Date.now(); while (Date.now() - t0 < 14000) { const v = await a.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Guru avatar')?.isVisible()); if (v !== was) { was = v; seen.push(`${((Date.now() - t0) / 1000).toFixed(1)}s ${v ? 'shown' : 'hidden'}`); } await wait(60); }
  console.log(seen.join(', ')); let bad = seen.length > 2 || !was;
  const shown = () => a.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Guru avatar').isVisible()), box = await a.evaluate(({ BrowserWindow, screen }) => [BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Guru avatar').getBounds(), screen.getPrimaryDisplay().bounds]); if (box[0].height >= box[1].height && box[0].width >= box[1].width) { bad = true; console.log('FAIL his window covers the whole screen'); } else console.log('ok   his window is short of the whole screen', box[0].height, 'of', box[1].height);
  { const full = (m) => a.evaluate((_e, m) => globalThis.__guru.full(m), m); let hid = 0; for (let i = 0; i < 6; i++) { await full({ full: true, x: 500, y: 500 }); await wait(1100); if (!await shown()) hid++; await full({ full: false }); await wait(250); } console.log(hid === 3 && await shown() ? 'ok  ' : (bad = true, 'FAIL'), 'a check that keeps changing its mind is ignored', hid); } console.log(bad ? 'FAIL he comes and goes' : 'ok   he stays put'); if (process.platform === 'win32') bar(false);
  await a.evaluate(({ app }) => app.exit()); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log(e); process.exit(1); });
