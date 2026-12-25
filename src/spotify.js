// Spotify, through Spotify's own sign-in page (OAuth with PKCE): Guru never sees a password, and there is no secret to keep.
const { app, net, safeStorage, shell } = require('electron'), fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto'), os = require('os');
const TEST = !app.isPackaged && process.env.NUDGE_TEST_SPOTIFY, AUTH = TEST || 'https://accounts.spotify.com', API = TEST ? TEST + '/v1' : 'https://api.spotify.com/v1';
const PORT = 43117, REDIRECT = `http://127.0.0.1:${PORT}/guru`, SCOPE = 'user-modify-playback-state user-read-playback-state';
const oops = (say, x) => Object.assign(new Error(say), { say, ...x }), wait = (n) => new Promise((r) => setTimeout(r, n));
const file = () => path.join(app.getPath('userData'), 'spotify.key');
let keep = null, live = null, server = null;
const load = () => { if (!keep) try { keep = JSON.parse(safeStorage.decryptString(fs.readFileSync(file()))); } catch { keep = {}; } return keep; };
const save = (x) => { keep = x; fs.writeFileSync(file(), safeStorage.encryptString(JSON.stringify(x))); };
const linked = () => !!(fs.existsSync(file()) && load().refresh);
const forget = () => { keep = {}; live = null; fs.rmSync(file(), { force: true }); };
const b64 = (b) => b.toString('base64url');

async function token(form) {
  const r = await net.fetch(AUTH + '/api/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(form).toString(), signal: AbortSignal.timeout(15000) }), j = await r.json().catch(() => ({}));
  if (!r.ok) { if (j.error === 'invalid_grant' && form.grant_type === 'refresh_token') { save({ id: load().id }); live = null; throw oops('Spotify wants you to sign in again. It asks every 6 months. Right-click me and choose Connect Spotify.'); } throw oops(j.error === 'invalid_client' ? 'Spotify didn’t recognise that Client ID.' : 'Spotify didn’t accept the sign-in. Try once more.'); }
  live = { t: j.access_token, till: Date.now() + (j.expires_in - 60) * 1000 }; if (j.refresh_token) save({ id: form.client_id, refresh: j.refresh_token }); return live.t;
}
const page = (h, p) => `<!doctype html><meta charset="utf-8"><title>Guru</title><body style="margin:0;height:100vh;display:grid;place-items:center;background:#000;color:#fff;font:16px/24px system-ui;text-align:center"><div><h1 style="font-size:24px;margin:0 0 8px">${h}</h1><p style="margin:0;color:#aaa">${p}</p></div>`;
function connect(id) { // opens Spotify's page in your browser and waits here for the answer
  id = String(id || '').trim(); if (!/^[0-9a-f]{32}$/i.test(id)) return Promise.resolve('That doesn’t look like a Client ID. It is 32 letters and numbers, on your app’s page.');
  if (TEST && process.platform === 'linux') safeStorage.setUsePlainTextEncryption(true);
  if (!safeStorage.isEncryptionAvailable()) return Promise.resolve('Windows can’t store the sign-in safely right now, so I haven’t connected.');
  stop(); const verifier = b64(crypto.randomBytes(48)), state = b64(crypto.randomBytes(18));
  return new Promise((done) => {
    let over = false; const end = (x) => { if (over) return; over = true; clearTimeout(t); setTimeout(stop, 500); done(x); }, t = setTimeout(() => end('That took too long. Press Connect to try again.'), 5 * 6e4);
    const s = server = http.createServer(async (q, r) => {
      const u = new URL(q.url, REDIRECT); if (u.pathname !== '/guru') { r.writeHead(404); return r.end(); }
      const say = (h, p) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(page(h, p)); };
      if (u.searchParams.get('state') !== state) return say('That link is out of date', 'Go back to Guru and press Connect again.');
      if (u.searchParams.get('error') || !u.searchParams.get('code')) { say('Not connected', 'You can close this tab.'); return end('Spotify wasn’t connected. Press Agree on its page to allow it.'); }
      try { await token({ grant_type: 'authorization_code', code: u.searchParams.get('code'), redirect_uri: REDIRECT, client_id: id, code_verifier: verifier }); say('Spotify is connected', 'You can close this tab and go back to Guru.'); end(''); } catch (e) { say('That didn’t work', 'Go back to Guru to see why.'); end(e.say || 'Couldn’t reach Spotify. Check your internet.'); }
    });
    s.on('error', () => end('Something else on this laptop is using the connection Guru needs. Restart the laptop and try again.'));
    s.listen(PORT, '127.0.0.1', () => { const u = `${AUTH}/authorize?` + new URLSearchParams({ client_id: id, response_type: 'code', redirect_uri: REDIRECT, state, scope: SCOPE, code_challenge_method: 'S256', code_challenge: b64(crypto.createHash('sha256').update(verifier).digest()) }); if (TEST) net.fetch(u).catch(() => {}); else shell.openExternal(u); });
  });
}
function stop() { server?.close(); server = null; }

async function call(method, p, body, again) {
  if (!linked()) throw oops('Spotify isn’t connected yet. Right-click me and choose Connect Spotify.');
  const t = live && live.till > Date.now() ? live.t : await token({ grant_type: 'refresh_token', refresh_token: load().refresh, client_id: load().id }); let r;
  try { r = await net.fetch(API + p, { method, headers: { authorization: 'Bearer ' + t, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(12000) }); } catch { throw oops('Couldn’t reach Spotify. Check your internet.'); }
  if (r.status === 401 && !again) { live = null; return call(method, p, body, true); }
  const j = await r.json().catch(() => null); if (r.ok) return j;
  throw oops(r.status === 429 ? 'Spotify asked me to slow down. Try again in a minute.' : j?.error?.reason === 'PREMIUM_REQUIRED' ? 'Spotify only lets me start songs on a Premium account.' : r.status === 403 ? 'Spotify wouldn’t allow that just now.' : r.status === 404 ? 'Spotify lost track of this laptop. Open Spotify and try again.' : 'Spotify had a problem. Try again in a moment.', { status: r.status });
}
async function device(openIt) { // this laptop first; Spotify is opened if it isn't running
  for (let i = 0; i < 16; i++) {
    const l = ((await call('GET', '/me/player/devices'))?.devices || []).filter((d) => d.id && !d.is_restricted), me = os.hostname().toLowerCase();
    const d = l.find((x) => x.name.toLowerCase() === me) || l.find((x) => x.type === 'Computer' && x.is_active) || l.find((x) => x.type === 'Computer') || (i > 9 && l.find((x) => x.is_active)); if (d) return d.id;
    if (!i) await openIt(); await wait(TEST ? 60 : 1200);
  }
  throw oops('Spotify didn’t open in time. Try again once it’s up.');
}
const same = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
async function find(q, kind) {
  const types = ['track', 'artist', 'album', 'playlist'].includes(kind) ? kind : 'track,artist,album,playlist', j = await call('GET', '/search?' + new URLSearchParams({ q: q.slice(0, 200), type: types, limit: '10' }));
  const L = (k) => (j?.[k + 's']?.items || []).filter(Boolean), by = (x) => (x.artists || []).map((a) => a.name).join(', ');
  let k = types === kind ? kind : null; if (!k) k = ['artist', 'track', 'album', 'playlist'].find((t) => L(t).some((x) => same(x.name) === same(q))) || (L('track').length ? 'track' : ['artist', 'album', 'playlist'].find((t) => L(t).length));
  if (!k || !L(k).length) throw oops(`I couldn’t find ${q} on Spotify.`); const l = L(k), want = ` ${same(q)} `, score = (x) => (same(x.name) === same(q) ? 4 : want.includes(` ${same(x.name)} `) ? 2 : 0) + ((x.artists || []).some((y) => want.includes(` ${same(y.name)} `)) ? 1 : 0), top = l.reduce((m, x) => (score(x) > score(m) ? x : m), l[0]); // title and artist both count
  return { kind: k, top, list: k === 'track' ? [top, ...l.filter((x) => x !== top)] : [top], name: k === 'track' || k === 'album' ? `${top.name}${by(top) ? ` by ${by(top)}` : ''}` : top.name };
}
/* Starts it, then looks at what is really playing before saying so. */
async function play(q, kind, openIt) {
  const f = await find(q, kind), id = await device(openIt), body = f.kind === 'track' ? { uris: f.list.map((x) => x.uri) } : { context_uri: f.top.uri }, go = () => call('PUT', '/me/player/play?device_id=' + encodeURIComponent(id), body);
  try { await go(); } catch (e) { if (e.status !== 404 && e.status !== 502) throw e; await wait(TEST ? 50 : 1500); await go(); }
  for (let i = 0; i < 7; i++) {
    await wait(TEST ? 50 : 700); const s = await call('GET', '/me/player').catch(() => null), t = s?.item; if (!s?.is_playing || !t) continue;
    const right = f.kind === 'track' ? t.uri === f.top.uri || same(t.name) === same(f.top.name) : s.context?.uri === f.top.uri; if (right) return `Playing ${t.name}${t.artists?.length ? ` by ${t.artists.map((a) => a.name).join(', ')}` : ''}`;
  }
  throw oops(`I asked Spotify for ${f.name}, but it hasn’t started. Try once more.`);
}
async function queue(q, kind, openIt) { const f = await find(q, 'track'), id = await device(openIt); await call('POST', '/me/player/queue?' + new URLSearchParams({ uri: f.top.uri, device_id: id })); return `Queued ${f.name}`; }
/* "play Bryant Barnes", "open Spotify and search for…": no thinking needed */
function quick(text) {
  const t = text.trim().replace(/[?.!,\s]+$/, '').replace(/^(?:please|can you|could you|will you|i want you to|i need you to)\s+/i, '').replace(/\s+(?:for me|please|now|right now)$/i, '');
  let m = /^(?:open|launch|start|go (?:to|on|into)) spotify,?(?: and)?(?: then)? (search(?: for)?|look for|look up|find|play|put on) (.{2,80})$/i.exec(t) || /^(search|look|play|put on|queue|find)(?: for| up)? (.{2,80}?) (?:on|in|from) spotify$/i.exec(t) || (linked() && /^(play|put on|queue|add) (.{2,80}?)(?: (?:to|in) (?:the|my) queue)?$/i.exec(t)); if (!m) return null;
  let q = m[2].trim(), what = /^(?:play|put)/i.test(m[1]) ? 'play' : /^(?:queue|add)/i.test(m[1]) ? 'queue' : 'search'; if (what === 'queue' && /^add/i.test(m[1]) && !/queue$/i.test(t)) return null;
  if (/\b(?:and|then|after|when|at \d|every|tomorrow|tonight|youtube|video|movie|film|game|something|anything|similar|like (?:this|that)|it|this|that|a song|some songs?|some music|music|timer|reminder|list)\b/i.test(q)) return null;
  let kind = ''; const k = /^(?:the |my )?(album|artist|playlist|song|track) (?:called |named |by )?(.+)$/i.exec(q) || /^(?:the |some |songs? by |music by )(.+)$/i.exec(q); if (k && k[2]) { kind = k[1].toLowerCase().replace('song', 'track'); q = k[2]; } else if (/^(?:songs?|music) by /i.test(q)) { kind = 'artist'; q = k[1]; } else if (/^some /i.test(q)) q = q.slice(5);
  const by = /^(.+?) by (.+)$/i.exec(q); if (by) { kind = kind || 'track'; q = `${by[1]} ${by[2]}`; } return { do: 'music', what, kind, q };
}
module.exports = { REDIRECT, linked, connect, forget, stop, play, queue, find, quick, id: () => load().id || '' };
