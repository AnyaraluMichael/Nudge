// What does the installed app say when it checks the real download page?
const { _electron } = require('playwright-core'), wait = (n) => new Promise((r) => setTimeout(r, n));
(async () => {
  const a = await _electron.launch({ executablePath: process.argv[2], args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  a.process().stderr.on('data', (d) => /update/i.test(d) && console.log('STDERR', String(d).slice(0, 900)));
  const p = await a.firstWindow(); for (let i = 0; i < 60; i++) { await wait(2000); const t = await p.evaluate(() => document.getElementById('hHead').textContent); if (/Update/.test(t)) { console.log('CARD', t, await p.evaluate(() => document.getElementById('hSay').textContent)); break; } if (i === 25) console.log('no card after 50 s'); if (i >= 25 && process.argv[2] && !/downloading/.test(t)) { if (i > 58) console.log('no update offered'); } }
  await a.evaluate(({ app }) => app.exit()); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
