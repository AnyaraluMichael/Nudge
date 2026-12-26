// Guru on your phone, through your own private Telegram bot. He answers one person: the account that sent him the code shown on the laptop.
const { app, net, safeStorage } = require('electron'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const TEST = !app.isPackaged && process.env.NUDGE_TEST_TELEGRAM, API = TEST || 'https://api.telegram.org';
const file = () => path.join(app.getPath('userData'), 'telegram.key'), wait = (n) => new Promise((r) => setTimeout(r, n));
let keep = null, on = null, run = 0, hold = null, pair = null, line = Promise.resolve();
const load = () => { if (!keep) try { keep = JSON.parse(safeStorage.decryptString(fs.readFileSync(file()))); } catch { keep = {}; } return keep; };
const save = (x) => { keep = x; fs.writeFileSync(file(), safeStorage.encryptString(JSON.stringify(x))); };
const linked = () => !!(load().token && load().chat), bot = () => load().bot || '';
const oops = (say, x) => Object.assign(new Error(say), { say, ...x });

async function call(method, body, { token = load().token, signal, ms = 20000 } = {}) {
  let r; const files = body?.photo, head = {}; let data;
  if (files) { // a picture: sent as a form
    const b = 'guru' + crypto.randomBytes(12).toString('hex'), part = (n, v) => Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="${n}"\r\n\r\n${v}\r\n`);
    data = Buffer.concat([...Object.entries(body).filter(([k]) => k !== 'photo').map(([k, v]) => part(k, v)), Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="photo"; filename="screen.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`), files, Buffer.from(`\r\n--${b}--\r\n`)]); head['content-type'] = 'multipart/form-data; boundary=' + b;
  } else { data = JSON.stringify(body || {}); head['content-type'] = 'application/json'; }
  try { r = await net.fetch(`${API}/bot${token}/${method}`, { method: 'POST', headers: head, body: data, signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(ms)]) : AbortSignal.timeout(ms) }); } catch (e) { throw oops('Couldn’t reach Telegram. Check your internet.', { net: true }); } // never log the address: the token is in it
  const j = await r.json().catch(() => ({})); if (j.ok) return j.result;
  throw oops(r.status === 401 || r.status === 404 ? 'Telegram didn’t accept that token. Copy it again from BotFather.' : r.status === 409 ? 'Another program is using this bot.' : 'Telegram had a problem. Try again.', { status: r.status, after: j.parameters?.retry_after });
}
const cut = (s) => (s.length > 4000 ? s.slice(0, 3990) + '…' : s);
const chatId = () => load().chat;
const send = async (text, buttons) => { if (!linked() || !text) return false; try { await call('sendMessage', { chat_id: chatId(), text: cut(text), link_preview_options: { is_disabled: true }, ...(buttons ? { reply_markup: { inline_keyboard: [buttons.map(([t, d]) => ({ text: t, callback_data: d }))] } } : {}) }); return true; } catch (e) { console.error('phone', e.message); return false; } };
const photo = async (b64, caption = '') => { if (!linked()) return false; try { await call('sendPhoto', { chat_id: String(chatId()), caption: caption.slice(0, 1000), photo: Buffer.from(b64, 'base64') }, { ms: 60000 }); return true; } catch (e) { console.error('phone', e.message); return false; } };
const typing = () => call('sendChatAction', { chat_id: chatId(), action: 'typing' }).catch(() => {});

/* ---------- connecting: first the bot, then a code only you can see ---------- */
async function connect(token) {
  token = String(token || '').trim(); const m = /\d{6,12}:[A-Za-z0-9_-]{30,60}/.exec(token); if (!m) return { err: 'That doesn’t look like a bot token. It’s the long line BotFather gives you, with a colon in it.' };
  if (TEST && process.platform === 'linux') safeStorage.setUsePlainTextEncryption(true); if (!safeStorage.isEncryptionAvailable()) return { err: 'Windows can’t store the token safely right now, so I haven’t connected.' };
  try { const me = await call('getMe', {}, { token: m[0] }); if (!me.is_bot) return { err: 'That isn’t a bot.' }; save({ token: m[0], bot: me.username }); newCode(); start(); return { bot: me.username, code: pair.code }; } catch (e) { return { err: e.say || 'That didn’t work. Try again.' }; }
}
const newCode = () => { pair = { code: String(crypto.randomInt(0, 1e6)).padStart(6, '0'), left: 5, till: Date.now() + 15 * 6e4 }; };
function tryPair(msg) { // a stranger who finds the bot gets nothing: five wrong guesses and the code is dead
  if (!pair || Date.now() > pair.till || pair.left < 1 || msg.chat.type !== 'private') return; const said = String(msg.text || '').replace(/\D/g, ''); if (said.length !== 6) return;
  if (said !== pair.code) { if (--pair.left < 1) { newCode(); on.code(pair.code); } return; }
  pair = null; save({ ...load(), chat: msg.chat.id, user: msg.from.id }); on.paired(); send('Connected. I’m Guru, on your laptop. Ask me things like “what’s on my screen?”, “how’s the battery?” or “tell me when the installation is done”.');
}
function forget() { run++; hold?.abort(); keep = {}; pair = null; fs.rmSync(file(), { force: true }); }

/* ---------- listening ---------- */
async function start() {
  if (!load().token) return; const me = ++run; hold?.abort(); let slow = 0;
  while (me === run) {
    hold = new AbortController();
    try {
      const list = await call('getUpdates', { offset: load().next || 0, timeout: TEST ? 1 : 50, allowed_updates: ['message', 'callback_query'] }, { signal: hold.signal, ms: 65000 }); slow = 0; if (me !== run) return;
      for (const u of list) { save({ ...load(), next: u.update_id + 1 }); take(u); }
    } catch (e) {
      if (me !== run) return; if (e.status === 401 || e.status === 404) { on.lost(); return; }
      slow = Math.min(slow + 1, 6); await wait(e.after ? e.after * 1000 : TEST ? 80 : slow * 5000);
    }
  }
}
function take(u) {
  const q = u.callback_query, m = u.message || q?.message, who = (q || m)?.from?.id; if (!m || !who) return;
  if (!load().chat) return u.message ? tryPair(u.message) : undefined;
  if (who !== load().user || m.chat.id !== load().chat) return; // anyone else is ignored, without a word
  if (q) { call('answerCallbackQuery', { callback_query_id: q.id }).catch(() => {}); call('editMessageReplyMarkup', { chat_id: m.chat.id, message_id: m.message_id }).catch(() => {}); if (/^(?:yes|no|tray):[\w-]{1,20}$/.test(q.data || '')) hear(q.data.split(':')[0], q.data.split(':')[1]); return; }
  const text = String(m.text || '').trim(), old = Date.now() / 1000 - m.date > 600;
  if (sent(m)) return received(m); if (!text) return void send('I can’t use that kind of message. Send me text, a link, a picture or a file.'); if (old && !m.reply_to_message && require('./tray').wanted(text)?.links.length) return hear(text.slice(0, 4096)); if (old) return void send(`The laptop was off or asleep when you sent “${text.slice(0, 80)}”, so I haven’t done it. Send it again if you still want it.`); // nothing old runs by surprise
  hear(/^\/start\b/.test(text) ? '' : text.slice(0, 4096), undefined, String(m.reply_to_message?.text || '').slice(0, 4096), m.reply_to_message && sent(m.reply_to_message));
}
function hear(text, ref, quote, file) { if (!text) return void send('I’m here. What do you need?'); if (ref || /^\W*(?:stop|cancel|yes|yeah|yep|no|nope|ok|okay)\b.{0,20}$/i.test(text)) return void on.message(text, ref); line = line.then(() => on.message(text, ref, quote, file)).catch((e) => console.error('phone', e.message)); }
/* ---------- pictures and files he sends: only fetched when he wants them kept ---------- */
const MAX = 20 * 1048576; // the most Telegram lets a bot fetch
function sent(m) {
  const d = new Date(m.date * 1000), z = (n) => String(n).padStart(2, '0'), at = `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}.${z(d.getMinutes())}`, g = (f, name) => ({ id: f.file_id, size: f.file_size || 0, name: String(f.file_name || name) });
  if (m.document) return g(m.document, `File ${at}`); if (m.photo?.length) return g([...m.photo].reverse().find((p) => (p.file_size || 0) <= MAX) || m.photo[0], `Photo ${at}.jpg`); if (m.video) return g(m.video, `Video ${at}.mp4`); if (m.audio) return g(m.audio, `Audio ${at}.mp3`); if (m.voice) return g(m.voice, `Voice note ${at}.ogg`); if (m.video_note) return g(m.video_note, `Video note ${at}.mp4`); return null;
}
async function fetchTo(f, to) {
  const big = () => oops(`${f.name} is bigger than 20 MB, the most Telegram lets me fetch.`); if (f.size > MAX) throw big(); let r; const g = await call('getFile', { file_id: f.id }).catch((e) => { throw e.status === 400 ? oops(`Telegram wouldn’t give me ${f.name}. It may be over 20 MB, or too old. Send it again.`) : e; });
  try { r = await net.fetch(`${API}/file/bot${load().token}/${g.file_path}`, { signal: AbortSignal.timeout(180000) }); if (!r.ok) throw 0; const b = Buffer.from(await r.arrayBuffer()); if (b.length > MAX) throw big(); fs.writeFileSync(to, b, { flag: 'wx' }); } catch (e) { throw e?.say ? e : oops(`I couldn’t fetch ${f.name}. Send it again.`); } // never the address: the token is in it
}
const albums = new Map(); // several pictures sent together arrive one by one
function received(m) {
  const f = sent(m), go = (x) => { line = line.then(() => on.files(x.list, x.caption)).catch((e) => console.error('phone', e.message)); }, k = m.media_group_id; if (!k) return go({ list: [f], caption: String(m.caption || '') });
  const a = albums.get(k) || { list: [], caption: '' }; albums.set(k, a); a.list.push(f); a.caption = a.caption || String(m.caption || ''); clearTimeout(a.t); a.t = setTimeout(() => { albums.delete(k); go(a); }, 1500);
}
module.exports = { fetchTo, init(o) { on = o; }, start, again() { if (load().token) start(); }, connect, forget, linked, bot, send, photo, typing, code: () => pair?.code || '' };
