// The laptop's clipboard: put something on it from your phone, or have what's on it sent to your phone. Only ever read when you ask.
const { clipboard, ClipboardItem, nativeImage } = require('electron'), { points, LEAD } = require('./tray');
const LAP = '(?:the |my )?(?:laptop|computer|pc)', BOARD = `(?:${LAP}(?:['’]?s)? |the |my )?clipboard(?: (?:on|of) ${LAP})?`, END = '(?:\\s+(?:please|now|for me))?\\s*(?::([\\s\\S]+))?$';
const TO = [new RegExp(`^(?:copy|put|place|add|save|send|paste)\\s([\\s\\S]*?)\\s*\\b(?:to|on|onto|in|into) ${BOARD}${END}`, 'i'), new RegExp(`^copy\\s([\\s\\S]*?)\\s*\\b(?:to|on|onto) ${LAP}${END}`, 'i')];
const quoted = (s) => /^(?:["“])([\s\S]+)["”]$/.exec(s.trim())?.[1];
/* null: not about this. { text } his exact words. { it, picture } something he just sent */
function put(text) {
  const t = String(text || '').trim().replace(LEAD, '').replace(/[.!?]+$/, (x) => x), bare = t.replace(/[\s.!?]+$/, ''); let m;
  if ((m = new RegExp(`^copy\\s*:\\s*([\\s\\S]+)$`, 'i').exec(t))) return { text: m[1].trim() };
  for (const r of TO) { m = r.exec(bare); if (!m) { const c = r.exec(t); if (c?.[2]) m = c; } if (!m) continue; const rest = (r.exec(t)?.[2] || m[2] || '').trim(); if (rest) return points(m[1]) ? { text: quoted(rest) || rest } : null; const q = quoted(m[1]); if (q) return { text: q }; return points(m[1]) ? { it: true, picture: /pic|photo|image|screenshot|file/i.test(m[1]) } : null; }
  return null;
}
const COPIED = `(?:(?:${BOARD}|(?:what(?:ever)?(?:['’]s| is)?|the (?:last )?(?:thing|text|picture|image|link|one)) (?:(?:that )?(?:i|i['’]ve|i have)(?: just)?(?: last)? copied(?: (?:on|from) ${LAP})?|(?:in|on) ${BOARD})))`, ME = '(?:to (?:me|my phone|telegram|my telegram|here)|here|on (?:telegram|my phone))';
function get(text, away) { // "send me what I copied on my laptop"
  const t = String(text || '').trim().replace(LEAD, '').replace(/[\s.!?]+$/, '').replace(/\s+(?:please|now)$/i, ''); if (t.length > 100) return false;
  if (new RegExp(`^(?:send|show|give|get|forward|text|share|read) me ${COPIED}(?: ${ME})?$`, 'i').test(t) || new RegExp(`^(?:send|forward|share|copy|get|put) ${COPIED} ${ME}$`, 'i').test(t)) return away || /send|phone|telegram|forward|text/i.test(t);
  return !!away && (new RegExp(`^(?:send|show|share|get|paste) ${COPIED}$`, 'i').test(t) || new RegExp(`^(?:what(?:['’]s| is) (?:on|in) ${BOARD}|what (?:did|have) i (?:just |last )?(?:copy|copied)(?: (?:on|from) ${LAP})?)$`, 'i').test(t));
}
const oops = (say) => Object.assign(new Error(say), { say });
async function write(text) { await clipboard.writeText(text); }
async function writeImage(buf) { const i = nativeImage.createFromBuffer(buf); if (i.isEmpty()) return false; await clipboard.write([new ClipboardItem({ 'image/png': new Blob([i.toPNG()], { type: 'image/png' }) })]); return true; }
const has = (f) => clipboard.has(`electron application/osclipboard;format="${f}"`).catch(() => false);
async function read() {
  if (process.platform === 'win32' && ((await has('ExcludeClipboardContentFromMonitorProcessing')) || (await has('Clipboard Viewer Ignore')))) throw oops('That was copied as something private, like a password, so I haven’t sent it.'); // password managers mark what they copy
  const text = await clipboard.readText().catch(() => ''); if (text.trim()) return { text };
  for (const c of await clipboard.read().catch(() => [])) { const type = c.types.find((x) => /^image\//.test(x)); if (!type) continue; const i = nativeImage.createFromBuffer(Buffer.from(await (await c.getType(type)).arrayBuffer())); if (i.isEmpty()) continue; const s = i.getSize(), b = Buffer.from(i.toBitmap()); for (let k = 0; k < b.length; k += 4) { const w = 255 - b[k + 3]; if (w) { b[k] = Math.min(255, b[k] + w); b[k + 1] = Math.min(255, b[k + 1] + w); b[k + 2] = Math.min(255, b[k + 2] + w); b[k + 3] = 255; } } return { jpg: nativeImage.createFromBitmap(b, s).toJPEG(92) }; } // see-through parts become white, not black
  throw oops('There’s no text or picture on the laptop’s clipboard. Copied files can’t be sent this way.');
}
const parts = (t) => { const out = []; while (t.length && out.length < 5) { let n = t.length <= 3900 ? t.length : t.lastIndexOf('\n', 3900); if (n < 1500) n = Math.min(3900, t.length); out.push(t.slice(0, n)); t = t.slice(n); } return { out, more: !!t.length }; };
module.exports = { put, get, write, writeImage, read, parts };
