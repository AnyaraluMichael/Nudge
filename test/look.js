// Walks the island through everything it can show and photographs each one. Also fails on any page error.
const { _electron } = require('playwright-core'), fs = require('fs'), path = require('path'), only = process.argv[2]; const wait = (n) => new Promise((r) => setTimeout(r, n));
(async () => {
  const dir = fs.mkdtempSync('/tmp/look-'), H = 36e5, now = Date.now(), day = new Date(); day.setHours(17, 0, 0, 0); if (day < now) day.setDate(day.getDate() + 1);
  const T = (id, title, due, repeat = null) => ({ id, title, text: title, due, repeat, snooze: null, ringing: false, touched: now });
  fs.writeFileSync(path.join(dir, 'reminders.json'), JSON.stringify({ tasks: [T('a', 'Send the feed screens to the team', now + 2 * H), T('b', 'Call the bank', +day + H), T('c', 'Gym', +day + 25 * H, { unit: 'week', n: 1, days: [1, 3, 5] }), T('d', 'Renew the domain', null)], settings: { sound: false, wake: false, place: { name: 'Lagos', lat: 6.45, lon: 3.39 } } }));
  const a = await _electron.launch({ args: ['.', '--no-sandbox', `--user-data-dir=${dir}`, '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'], env: { ...process.env, LANG: 'en_GB.UTF-8' } });
  const p = await a.firstWindow(), errs = []; p.on('pageerror', (e) => { errs.push(String(e)); console.log('PAGE', String(e)); }); p.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text())); await wait(1800);
  await p.evaluate(() => { document.body.style.background = 'linear-gradient(160deg,#b9c6d8,#7f93ad 55%,#5d6f8c)'; });
  const send = (t, x) => a.evaluate(({ BrowserWindow }, [t, x]) => BrowserWindow.getAllWindows()[0].webContents.send('nudge', t, x), [t, x]);
  const shot = async (n, ms = 800) => { await wait(ms); await p.screenshot({ path: `shots/${n}.png` }); const m = await p.evaluate(() => { const i = document.getElementById('island'); const l = { pill: 'pill', panel: 'panel' }[i.dataset.mode]; const o = l && document.getElementById(l); return [i.dataset.mode, i.style.clipPath, o && o.offsetHeight, [...document.querySelectorAll('.body.on *')].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible' && getComputedStyle(e).textOverflow !== 'ellipsis').map((e) => e.className || e.id || e.tagName)]; }); console.log(n, JSON.stringify(m)); };
  const art = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 168; const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 168, 168); g.addColorStop(0, '#ff7a3d'); g.addColorStop(1, '#5a1fd1'); x.fillStyle = g; x.fillRect(0, 0, 168, 168); x.fillStyle = '#ffe1b3'; x.beginPath(); x.arc(108, 66, 34, 0, 7); x.fill(); x.fillStyle = '#2b0f66'; x.beginPath(); x.moveTo(0, 168); x.quadraticCurveTo(60, 80, 168, 140); x.lineTo(168, 168); x.fill(); return c.toDataURL('image/jpeg'); });
  const song = { app: 'Spotify', from: 'Spotify', title: 'Evening on the Lagoon', artist: 'The Test Band', playing: true, pos: 74, dur: 214, seek: true, next: true, previous: true, art, at: Date.now() };
  const days = [...Array(6)].map((_, i) => ({ d: new Date(now + i * 24 * H).toISOString().slice(0, 10), code: [2, 0, 61, 95, 3, 1][i], hi: 32 - (i % 3), lo: 24 - (i % 2), rain: [0, 0, 70, 85, 20, 0][i] }));
  const weather = { place: 'Lagos', t: 29, feels: 33, code: 2, sky: 'Partly cloudy', day: true, wind: 11, wet: 78, at: now, days };
  await send('weather', weather); await send('battery', { level: .66, charging: true }); await wait(100); await shot('01-task');
  await send('battery', { level: .66, charging: false }); await shot('02-unplugged', 600); await wait(3600);
  await send('media', song); await shot('03-music');
  await p.click('#pillText'); await shot('10-home');
  for (const t of ['tasks', 'calendar', 'weather', 'timer', 'tray']) { await p.click('#t-' + t); await shot('11-' + t); }
  await p.click('#t-timer'); await p.click('[data-n="15"]'); await p.fill('#tLabel', 'Rice'); await p.click('#tForm .btn'); await shot('12-timer-run'); await p.click('#close'); await shot('04-timer');
  await p.click('#pillText'); await p.click('[data-t=cancel]'); await p.click('#t-home'); await p.click('[data-go=mirror]'); await shot('13-mirror', 1500); console.log('camera on', await p.evaluate(() => !!document.getElementById('cam').srcObject)); await p.click('#t-home'); console.log('camera off', await p.evaluate(() => !document.getElementById('cam').srcObject)); await p.click('[data-go=power]'); await shot('14-power');
  const b = await p.locator('[data-hold=restart]').boundingBox(); await p.mouse.move(b.x + 40, b.y + 40); await p.mouse.down(); await shot('15-hold', 700); await p.mouse.up();
  await p.click('#t-tasks'); await p.fill('#input', 'Pay the light bill tomorrow 9am'); await shot('16-typing'); await p.keyboard.press('Enter'); await wait(300); await p.click('#t-home'); await shot('17-home-more');
  await send('media', null); await p.click('#close'); await send('dock', false); await shot('05-floating'); await send('dock', true);
  await a.evaluate(({ BrowserWindow }) => 0); await p.evaluate(() => nudge.send('add', { title: 'Join the design review', text: 'x', due: Date.now() + 300, repeat: null })); await p.waitForFunction(() => document.getElementById('island').dataset.mode === 'alert', null, { timeout: 30000 }); await shot('20-alert', 1200);
  await p.click('#done'); await wait(700); await send('media', { ...song, playing: false }); await p.click('#pillText'); await shot('18-paused');
  console.log(errs.length ? 'ERRORS ' + errs.length : 'no page errors'); await a.evaluate(({ app }) => app.exit()); process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.log(e); process.exit(1); });
