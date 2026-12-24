// Drives the installed app: speaks through a fake microphone and checks the reminder that comes out.
const { _electron } = require('playwright-core'), fs = require('fs'), path = require('path'), os = require('os'), { execSync } = require('child_process');
const wait = (n) => new Promise((r) => setTimeout(r, n)), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nudge-'));
(async () => {
  fs.mkdirSync('shots', { recursive: true });
  const a = await _electron.launch({ executablePath: process.argv[2], args: ['--no-sandbox', `--user-data-dir=${dir}`, '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${path.resolve('test/hey-michael.wav')}%noloop`] });
  const p = await a.firstWindow(); const errs = []; p.on('pageerror', (e) => errs.push(String(e))); await wait(3000);
  const desk = (n) => { if (process.platform === 'win32') try { execSync(`powershell -c "Add-Type -A System.Windows.Forms,System.Drawing; $b=[Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object Drawing.Bitmap $b.Width,$b.Height; [Drawing.Graphics]::FromImage($i).CopyFromScreen(0,0,0,0,$b.Size); $i.Save('${path.resolve('shots', n + '.png')}')"`); } catch (e) { console.log(String(e)); } };
  desk('win-1-resting'); await p.waitForFunction(() => document.getElementById('island').dataset.mode === 'voice', null, { timeout: 30000 }); console.log('woken by voice'); await wait(1200); desk('win-2-listening');
  await p.waitForFunction(() => document.getElementById('island').dataset.mode === 'heard', null, { timeout: 60000 }); await wait(700); desk('win-3-heard');
  const t = JSON.parse(fs.readFileSync(path.join(dir, 'reminders.json'))).tasks; console.log(t.map((x) => `${x.title} @ ${new Date(x.due)}`));
  if (t.length !== 1 || !/call my m[uo]m/i.test(t[0].title) || new Date(t[0].due).getHours() !== 17) throw new Error('Heard the wrong thing');
  await p.evaluate(() => nudge.send('add', { title: 'Submit my assignment', text: 'x', due: Date.now() + 500, repeat: null })); await p.waitForFunction(() => document.getElementById('island').dataset.mode === 'alert', null, { timeout: 30000 }); await wait(900); desk('win-4-due');
  // the real Claude Code is installed on the build machine but signed out: Guru must find it and say so
  await p.click('#done'); await wait(800);
  await a.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('nudge', 'link')); await wait(800); await p.click('#lPlan');
  await p.waitForFunction(() => { const t = document.getElementById('lMsg').textContent; return t && !t.startsWith('Checking'); }, null, { timeout: 60000 }); desk('win-5-connect');
  const msg = await p.textContent('#lMsg'); console.log('Claude Code:', msg); if (!/not signed in/.test(msg)) throw new Error('Did not find Claude Code');
  // questions and opening a real app, no Claude needed
  await p.click('#lClose'); const say = async (t) => { await wait(500); await p.evaluate(() => document.querySelector('#pillMic').click()); await wait(700); await a.evaluate(({ BrowserWindow }, x) => BrowserWindow.getAllWindows()[0].webContents.send('nudge', 'text', { text: x }), t); await p.waitForFunction(() => document.getElementById('island').dataset.mode === 'heard', null, { timeout: 60000 }); const r = (await p.evaluate(() => document.getElementById('heard').innerText)).replace(/\n+/g, ' / '); console.log(t, '→', r); return r; };
  if (!/It’s \d/.test(await say("What's the time today?"))) throw new Error('No time'); await p.keyboard.press('Escape'); await p.mouse.move(400, 540);
  const before = execSync('tasklist').toString(); if (!/Open Notepad/.test(await say('Open Notepad for me'))) throw new Error('Did not open'); await wait(5000); desk('win-6-open'); if (/notepad/i.test(before) || !/notepad/i.test(execSync('tasklist').toString())) throw new Error('Notepad is not running'); console.log('Notepad is running');
  if (errs.length) throw new Error(errs.join('\n')); console.log('ok'); await a.evaluate(({ app }) => app.exit());
})().catch((e) => { console.error(e); process.exit(1); });
