// How long does Guru's main part freeze when you call him? With the real Claude Code installed.
const { _electron } = require('playwright-core'), fs = require('fs'), path = require('path'), os = require('os'); const wait = (n) => new Promise((r) => setTimeout(r, n));
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lg-')); fs.writeFileSync(path.join(dir, 'reminders.json'), JSON.stringify({ tasks: [], settings: { via: 'plan', files: true, depth: 'sonnet', wake: true } }));
  const docs = path.join(os.homedir(), 'Documents', 'many'); for (let i = 0; i < 100; i++) { fs.mkdirSync(path.join(docs, 'f' + i), { recursive: true }); for (let j = 0; j < 100; j++) fs.writeFileSync(path.join(docs, 'f' + i, j + '.txt'), 'a'); }
  const a = await _electron.launch({ executablePath: process.argv[2], args: ['--no-sandbox', `--user-data-dir=${dir}`, '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] }), p = await a.firstWindow(); await wait(25000);
  const send = (t, x) => a.evaluate(({ BrowserWindow }, [t, x]) => BrowserWindow.getAllWindows()[0].webContents.send('nudge', t, x), [t, x]);
  const watch = () => a.evaluate(() => { globalThis.__l = []; let l = performance.now(); clearInterval(globalThis.__i); globalThis.__i = setInterval(() => { const n = performance.now(); if (n - l > 45) globalThis.__l.push(Math.round(n - l)); l = n; }, 10); }), got = () => a.evaluate(() => globalThis.__l);
  await watch(); await wait(8000); console.log('at rest, freezes over 45 ms:', JSON.stringify(await got()));
  for (let i = 0; i < 4; i++) { await watch(); await send('talk'); await wait(6000); const g = await got(); await p.evaluate(() => document.getElementById('vCancel').click()); console.log('calling him, freezes over 45 ms:', JSON.stringify(g)); await wait(i === 2 ? 46000 : 3000); }
  console.log(require('child_process').execSync('tasklist').toString().split('\n').filter((l) => /claude|guru/i.test(l)).join('\n')); await a.evaluate(({ app }) => app.exit()); process.exit(0);
})().catch((e) => { console.log(e); process.exit(1); });
