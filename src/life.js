// Everything on the island that isn't a reminder: music, timer, weather, memory, the file tray and the power buttons.
const { app, net, nativeImage, shell } = require('electron'), fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process');
const { normalise } = require('./speech');
let tell = () => {}, db = null, save = () => {}, onTimer = () => {}, onFull = () => {};

/* ---------- music ---------- */
let media = null, helper = null, falls = 0;
function startMedia() {
  const exe = path.join(process.resourcesPath, 'helper', 'guru-media.exe'); if (process.platform !== 'win32' || !fs.existsSync(exe) || helper) return;
  const c = helper = spawn(exe, [], { windowsHide: true }); let buf = ''; c.stdout.setEncoding('utf8'); c.stdin.on('error', () => {}); c.on('error', () => {});
  c.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); try { heardMedia(JSON.parse(l)); } catch {} } });
  c.stderr.on('data', (d) => console.error('media', String(d).slice(0, 200)));
  c.on('close', () => { helper = null; media = null; tell('media', null); if (++falls < 6) setTimeout(startMedia, 3000 * falls); });
}
/* a question to the helper, answered by id: a picture of a screen, or typing into an app */
const asked = new Map(); let askN = 0; const b64 = (s) => (s ? Buffer.from(s, 'utf8').toString('base64') : '-');
const ask = (what, args, ms) => new Promise((ok) => { if (!helper) return ok(null); const id = 'q' + ++askN, t = setTimeout(() => { asked.delete(id); ok(null); }, ms); asked.set(id, (m) => { clearTimeout(t); asked.delete(id); ok(m); }); helper.stdin.write([what, id, ...args].join(' ') + '\n'); });
const shot = (r) => ask('shot', [r.x, r.y, r.width, r.height].map(Math.round), 9000).then((m) => (m?.png ? Buffer.from(m.png, 'base64') : null));
const typeInto = (name, text, flags) => (!app.isPackaged && process.env.NUDGE_TEST_TYPE ? (fs.appendFileSync(process.env.NUDGE_TEST_TYPE, JSON.stringify({ name, text, flags }) + '\n'), Promise.resolve({ why: '', app: name || 'Front App' })) : ask('type', [b64(name), b64(text), '-' + flags], 60000));
const layout = () => (!app.isPackaged && process.env.NUDGE_TEST_WINDOWS ? Promise.resolve(JSON.parse(process.env.NUDGE_TEST_WINDOWS)) : ask('layout', [], 9000).then((m) => (m && m.wins) || []));
const arrange = (name, verb, places, other) => (!app.isPackaged && process.env.NUDGE_TEST_TYPE ? (fs.appendFileSync(process.env.NUDGE_TEST_TYPE, JSON.stringify({ name, verb, places, other }) + '\n'), Promise.resolve({ why: '', app: name || 'Front App' })) : ask('window', [b64(name), verb, places.map((r) => [r.x, r.y, r.width, r.height].map(Math.round).join(',')).join(';') || '-', other ? 'other' : '-'], 15000));
function heardMedia(m) {
  if (m.id) return asked.get(m.id)?.(m);
  if (m.ready) return; if ('full' in m) return onFull(m); if (m.none || !m.title) { media = null; return tell('media', null); }
  const same = media && media.title === m.title && media.artist === m.artist; let art = same ? media.art : '';
  if (m.art) { try { const i = nativeImage.createFromBuffer(Buffer.from(m.art, 'base64')); if (!i.isEmpty()) { const { width: w, height: h } = i.getSize(), s = Math.min(w, h); art = 'data:image/jpeg;base64,' + i.crop({ x: (w - s) >> 1, y: (h - s) >> 1, width: s, height: s }).resize({ width: 168, height: 168, quality: 'best' }).toJPEG(86).toString('base64'); } } catch {} }
  media = { ...m, art, at: Date.now(), from: source(m.app) }; tell('media', media);
}
const source = (id) => { const n = String(id || '').replace(/^.*[\\/]/, '').replace(/\.exe$/i, '').replace(/^.*!/, ''); for (const [r, s] of [[/spotify/i, 'Spotify'], [/chrome/i, 'Chrome'], [/msedge|edge/i, 'Edge'], [/firefox|308046B0/i, 'Firefox'], [/brave/i, 'Brave'], [/opera/i, 'Opera'], [/zune|mediaplayer/i, 'Media Player'], [/apple.*music|itunes/i, 'Apple Music'], [/vlc/i, 'VLC'], [/youtube/i, 'YouTube Music'], [/audiomack/i, 'Audiomack'], [/boomplay/i, 'Boomplay']]) if (r.test(id || '')) return s; return n.length < 18 ? n : ''; };
function control(what, x) {
  if (!['toggle', 'play', 'pause', 'next', 'previous', 'seek'].includes(what)) return false; if (!helper || !media) return false;
  helper.stdin.write(what === 'seek' ? `seek ${Math.max(0, +x || 0).toFixed(1)}\n` : what + '\n'); return true;
}

/* ---------- timer ---------- */
const timer = () => db.settings.timer || null;
const setTimer = (t) => { db.settings.timer = t; save(); tell('timer', t); };
const left = (t = timer()) => (!t ? 0 : t.paused ? t.left : Math.max(0, t.end - Date.now()));
const startTimer = (ms, label = '') => { ms = Math.max(1000, Math.min(ms, 24 * 36e5)); setTimer({ total: ms, end: Date.now() + ms, left: ms, paused: false, label: label.slice(0, 60) }); };
function timerDo(what, x) {
  const t = timer(); if (what === 'start') return startTimer(x.ms, x.label); if (!t) return;
  if (what === 'pause' && !t.paused) setTimer({ ...t, left: left(t), paused: true }); else if (what === 'resume' && t.paused) setTimer({ ...t, end: Date.now() + t.left, paused: false });
  else if (what === 'add') { const n = Math.max(1000, left(t) + x); setTimer({ ...t, total: Math.max(t.total, n), left: n, end: Date.now() + n }); } else if (what === 'cancel') setTimer(null);
}
function tick() { const t = timer(); if (t && !t.paused && t.end <= Date.now()) { setTimer(null); onTimer(t); } }
const UNIT = { h: 36e5, m: 6e4, s: 1e3 };
function duration(s) { let ms = 0; const rest = s.replace(/(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\b(?:\s*(?:and|,)\s*(?=\d))?/gi, (_, n, u) => { ms += n * UNIT[u[0].toLowerCase()]; return ' '; }); return { ms, rest }; }
const spell = (ms) => { const s = Math.round(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return [h && `${h} hour${h > 1 ? 's' : ''}`, m && `${m} minute${m > 1 ? 's' : ''}`, (x || !s) && !h && `${x} second${x === 1 ? '' : 's'}`].filter(Boolean).join(' '); };

/* ---------- weather, from Open-Meteo: free, no account; it is sent a place, never who you are ---------- */
let weather = null, weatherT;
const SKY = (c) => (c === 0 ? 'Clear' : c <= 2 ? 'Partly cloudy' : c === 3 ? 'Cloudy' : c <= 48 ? 'Fog' : c <= 57 ? 'Drizzle' : c <= 67 ? 'Rain' : c <= 77 ? 'Snow' : c <= 82 ? 'Showers' : c <= 86 ? 'Snow showers' : 'Thunderstorm');
const get = async (u) => { const r = await net.fetch(u, { signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error('weather ' + r.status); return r.json(); };
async function find(name) { const j = await get(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name=${encodeURIComponent(name)}`), p = j.results?.[0]; return p ? { name: p.name, lat: p.latitude, lon: p.longitude } : null; }
async function refreshWeather() {
  clearTimeout(weatherT); let wait = 30;
  try {
    if (!db.settings.place) { const p = await find(Intl.DateTimeFormat().resolvedOptions().timeZone.split('/').pop().replace(/_/g, ' ')); if (!p) throw new Error('no place'); db.settings.place = p; save(); } // the city in Windows' time zone, until you pick yours
    const p = db.settings.place, f = db.settings.fahrenheit ? '&temperature_unit=fahrenheit' : '';
    const j = await get(`https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,relative_humidity_2m,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=6&timezone=auto${f}`);
    const c = j.current, d = j.daily; weather = { place: p.name, t: Math.round(c.temperature_2m), feels: Math.round(c.apparent_temperature), code: c.weather_code, sky: SKY(c.weather_code), day: !!c.is_day, wind: Math.round(c.wind_speed_10m), wet: c.relative_humidity_2m, at: Date.now(), days: d.time.map((x, i) => ({ d: x, code: d.weather_code[i], sky: SKY(d.weather_code[i]), hi: Math.round(d.temperature_2m_max[i]), lo: Math.round(d.temperature_2m_min[i]), rain: d.precipitation_probability_max[i] ?? 0 })) };
  } catch (e) { console.error('weather', e.message); wait = 4; if (weather && Date.now() - weather.at > 6 * 36e5) weather = null; }
  tell('weather', weather); weatherT = setTimeout(refreshWeather, wait * 6e4);
}
async function setPlace(name) { let p; try { p = await find(String(name).slice(0, 80)); } catch { return tell('place', 'Couldn’t reach the weather service. Check your internet.'); } if (!p) return tell('place', 'I couldn’t find that place. Try the nearest big town.'); db.settings.place = p; save(); await refreshWeather(); tell('place', ''); }

/* ---------- file tray: keeps a shortcut to each file, never a copy. A link is a small shortcut file of its own ---------- */
const shelf = require('./tray'), linkDir = () => path.join(app.getPath('userData'), 'tray-links');
const trayLinks = (l) => trayAdd(l.map((u) => shelf.addLink(linkDir(), u)));
async function tray() {
  const list = (db.settings.tray || []).filter((p) => fs.existsSync(p)); db.settings.tray = list;
  tell('tray', await Promise.all(list.map(async (p) => { let pic = ''; try { pic = /\.(png|jpe?g|webp|gif|bmp)$/i.test(p) && process.platform === 'win32' ? (await nativeImage.createThumbnailFromPath(p, { width: 96, height: 96 })).toDataURL() : (await app.getFileIcon(p, { size: 'large' })).toDataURL(); } catch {} const link = shelf.linkOf(p); let dir = false; try { dir = fs.statSync(p).isDirectory(); } catch {} return { p, name: link ? path.basename(p, path.extname(p)) : path.basename(p), pic: link || dir ? '' : pic, kind: link ? 'link' : dir ? 'folder' : '', link }; })));
}
function trayAdd(paths) { db.settings.tray = [...new Set([...(db.settings.tray || []), ...paths.filter((p) => typeof p === 'string' && path.isAbsolute(p) && fs.existsSync(p))])].slice(-24); save(); return tray(); }
function trayDrop(p) { for (const x of p ? [p] : db.settings.tray || []) if ((db.settings.tray || []).includes(x) && path.dirname(x) === linkDir()) fs.rmSync(x, { force: true }); // only the shortcuts he made himself; your files are never touched
  db.settings.tray = p ? (db.settings.tray || []).filter((x) => x !== p) : []; save(); return tray(); }

/* ---------- power ---------- */
const POWER = { lock: ['Lock', 'rundll32.exe', ['user32.dll,LockWorkStation']], sleep: ['Sleep', 'rundll32.exe', ['powrprof.dll,SetSuspendState', '0,1,0']], restart: ['Restart', 'shutdown.exe', ['/r', '/t', '0']], off: ['Shut down', 'shutdown.exe', ['/s', '/t', '0']] }; // no /f: Windows still stops for unsaved work
function power(what) { const p = POWER[what]; if (!p || process.platform !== 'win32') return; save(); spawn(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', p[1]), p[2], { detached: true, stdio: 'ignore', windowsHide: true }).on('error', () => {}).unref(); }

/* ---------- things you can just say ---------- */
let battery = null;
function quick(text) {
  const raw = text.trim().replace(/[?.!,\s]+$/, ''), t = normalise(raw).toLowerCase().replace(/^(?:please|can you|could you|will you|i want you to|i need you to)\s+/, '').replace(/\s+(?:for me|please|now)$/, '');
  if (/\btimers?\b/.test(t) || /^(?:count ?down|time me)\b/.test(t)) {
    const now = timer(), { ms, rest } = duration(t);
    if (/^(?:cancel|stop|delete|remove|clear|end|turn off)\b/.test(t)) { if (!now) return { reply: 'There’s no timer running.' }; timerDo('cancel'); return { reply: 'Timer cancelled.' }; }
    if (/^pause\b/.test(t)) { if (!now) return { reply: 'There’s no timer running.' }; timerDo('pause'); return { reply: `Paused with ${spell(left())} left.` }; }
    if (/^(?:resume|continue|unpause|carry on)\b/.test(t)) { if (!now) return { reply: 'There’s no timer running.' }; timerDo('resume'); return { reply: `Going again, ${spell(left())} left.` }; }
    if (ms && now && /^(?:add|give)\b/.test(t)) { timerDo('add', ms); return { reply: `Added. ${spell(left())} to go.` }; }
    if (ms) { const label = rest.replace(/\b(?:set|start|put|make|create|give me|run|another|new|a|an|the|me|timers?|count ?down|time|for|of|with|called|named|on|in|to|my|please|and|i|want|need|long)\b/g, ' ').replace(/[^\w\s'-]/g, ' ').replace(/\s+/g, ' ').trim(); startTimer(ms, label && label[0].toUpperCase() + label.slice(1)); return { reply: `${spell(ms)}, starting now.`, timer: true }; }
    if (/\b(?:how (?:long|much)|left|remaining)\b/.test(t)) return { reply: now ? `${spell(left())} left${now.paused ? ', and it’s paused' : ''}.` : 'There’s no timer running.' };
    if (/^(?:set|start|make|create|put|open|show)\b/.test(t)) return { show: 'timer', reply: 'How long for? Pick one, or say it, like “ten minutes”.' };
  }
  if (/^how (?:long|much time) (?:is |have i |do i have )?(?:left|remaining|got left)/.test(t) && timer()) return { reply: `${spell(left())} left.` };
  if (/^(?:what(?:'s| is)?|who(?:'s| is)?|which)\b.*\b(?:playing|song|singing|this track)\b/.test(t)) return { reply: media ? `${media.title}${media.artist ? ` by ${media.artist}` : ''}.` : 'Nothing is playing right now.' };
  const m = /^(?:next|skip|skip (?:it|this)|(?:next|skip (?:to )?(?:the )?next|skip this) (?:song|track|one))$/.test(t) ? 'next' : /^(?:previous|(?:play )?(?:the )?(?:previous|last) (?:song|track|one)|go back a (?:song|track))$/.test(t) ? 'previous' : /^(?:pause|stop)(?: (?:it|this|the (?:music|song|video|track)|music|playing|spotify))?$/.test(t) ? 'pause' : /^(?:play|resume|continue|unpause)(?: (?:it|the (?:music|song|video)|music|playing|spotify))?$/.test(t) ? 'play' : '';
  if (m) { if (control(m)) return { did: [{ next: 'Next track', previous: 'Previous track', pause: 'Paused', play: 'Playing' }[m]] }; return media || !/music|song|track|next|skip|previous/.test(t) ? null : { reply: 'Nothing is playing right now. Start something first and I can control it.' }; }
  const s = t.match(/^(?:open|show|show me|use|turn on)(?: me)?(?: the| my)? (mirror|calendar|weather|timer|file tray|tray)$/); if (s) return { show: s[1].replace('file ', '') };
  if (weather && t.length < 70 && /\b(?:weather|temperature|how (?:hot|cold|warm)|(?:is it|will it|going to) rain(?:ing)?|umbrella|forecast)\b/.test(t) && !/\b(?:in|at) (?!the\b|my\b|lagos\b)[a-z]{3,}/.test(t.replace(new RegExp(`\\b${weather.place.toLowerCase().replace(/[^a-z ]/g, '')}\\b`), ''))) {
    const tom = /\btomorrow\b/.test(t), d = weather.days[tom ? 1 : 0]; if (/\b(?:week|weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/.test(t)) return { show: 'weather' };
    return { reply: tom ? `Tomorrow in ${weather.place}: ${d.sky.toLowerCase()}, ${d.lo} to ${d.hi}°, ${d.rain}% chance of rain.` : `${weather.t}° and ${weather.sky.toLowerCase()} in ${weather.place}. High of ${d.hi}°, ${d.rain}% chance of rain.` };
  }
  if (/\bbattery\b/.test(t) && t.length < 50 && battery) return { reply: `${Math.round(battery.level * 100)}%${battery.charging ? ', and charging' : ', running on battery'}.` };
  const p = /^lock\b.*\b(?:laptop|computer|pc|screen)$|^lock it$/.test(t) ? 'lock' : /^(?:restart|reboot)(?: (?:my|the))?(?: (?:laptop|computer|pc))?$/.test(t) ? 'restart' : /^(?:shut ?down|turn off|power off)(?: (?:my|the))?(?: (?:laptop|computer|pc))$|^shut ?down$/.test(t) ? 'off' : /^(?:sleep|put (?:my |the )?(?:laptop|computer|pc) to sleep|go to sleep)$/.test(t) ? 'sleep' : '';
  if (p === 'lock') { power(p); return { did: ['Locked'] }; } if (p) return { power: p, label: POWER[p][0] + ' the laptop' };
  return null;
}
const facts = () => [media && `Playing: ${media.title}${media.artist ? ` by ${media.artist}` : ''} (${media.playing ? 'playing' : 'paused'})`, timer() && `Timer: ${spell(left())} left${timer().label ? ` for ${timer().label}` : ''}${timer().paused ? ', paused' : ''}`, weather && `Weather in ${weather.place}: ${weather.t}°, ${weather.sky.toLowerCase()}; next days ${weather.days.slice(1, 5).map((d) => `${d.d} ${d.sky.toLowerCase()} ${d.lo}-${d.hi}° rain ${d.rain}%`).join(', ')}`, battery && `Battery: ${Math.round(battery.level * 100)}%${battery.charging ? ' charging' : ''}`].filter(Boolean).join('\n');
const stats = () => tell('stats', { mem: Math.round((1 - os.freemem() / os.totalmem()) * 100), user: (() => { try { return os.userInfo().username; } catch { return ''; } })(), host: os.hostname() });
const focusTo = (w) => { if (helper) helper.stdin.write(w + '\n'); }; // keep: remember the app in front. back: give it the keyboard again
module.exports = { trayList: () => db.settings.tray || [], trayLinks, layout, arrange, shot, typeInto, focusTo, init(o) { ({ tell, db, save, onTimer, onFull = onFull } = o); }, begin() { startMedia(); refreshWeather(); tray(); tell('timer', timer()); }, resend() { tell('media', media); tell('weather', weather); tell('timer', timer()); tray(); }, stop() { falls = 99; helper?.stdin.end(); }, setBattery(b) { battery = b; }, control, timerDo, tick, setPlace, refreshWeather, tray, trayAdd, trayDrop, power, quick, facts, stats, duration, spell };
