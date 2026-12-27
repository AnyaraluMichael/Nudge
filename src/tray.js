// What you say about the tray, and turning a link or something sent from your phone into a thing the tray can hold.
const fs = require('fs'), path = require('path');
const TRAY = '(?:the |my |your |guru[’\']?s? )?(?:file |island )?tray', ISLAND = '(?: (?:in|on|of|inside) (?:the |my )?(?:dynamic )?(?:island|notch|laptop))?';
const PUT = new RegExp(`^(?:put|place|add|drop|save|keep|send|stick|pop|move|throw|store|leave)\\b([\\s\\S]*?)\\b(?:in|into|on|onto|to|inside)(?: to)? ${TRAY}${ISLAND}\\b([\\s\\S]*)$`, 'i');
const LEAD = /^\W*(?:(?:hey|hi|ok|okay|and|now|so|michael|guru|please|also|just|(?:can|could|will) you|i (?:want|need) you to)\b[\s,]*)*/i;
const URLS = /\bhttps?:\/\/[^\s<>"“”]+|\b(?:www\.)?(?:[a-z0-9-]+\.)+(?:com|org|net|io|co|app|dev|ng|ai|me|tv|gg|uk|xyz|design|site|be|ly)(?:\/[^\s<>"“”]*)?(?![\w@.-]*@)/gi;
function links(text) {
  const out = []; for (const m of String(text || '').matchAll(URLS)) { if (/[@.\w]$/.test(m.input.slice(0, m.index))) continue; let s = m[0].replace(/[),.;:!?’']+$/, ''); if (!/^https?:/i.test(s)) s = 'https://' + s; try { const u = new URL(s); if (!u.username && !out.includes(u.href)) out.push(u.href); } catch {} } return out.slice(0, 10);
}
const points = (rest) => /^(?:(?:all |both )?(?:of )?(?:this|it|that|these|those|them|the)?\s*(?:last |two |three |\d+ )?(?:pictures?|pics?|photos?|images?|files?|documents?|docs?|pdfs?|videos?|links?|things?|ones?|attachments?|screenshots?|songs?|audio)?(?: (?:i|that i) (?:just )?(?:sent|send|shared)(?: you)?(?: now)?)?)$/.test(String(rest).trim().toLowerCase());
/* null when it isn't about putting something in the tray; otherwise the links in it, or "this", meaning something he just sent; or a name, which Claude finds */
function wanted(text) {
  const t = String(text || '').trim().replace(LEAD, '').replace(/[\s.!?]+$/, ''); let m; if (new RegExp(`^(?:(?:in|to|into|on|for) )?${TRAY}${ISLAND}(?: please)?$`, 'i').test(t) || new RegExp(`^tray (?:this|it|that)$`, 'i').test(t)) return { links: [], it: true };
  if ((m = new RegExp(`^(?:in|into|on) ${TRAY}${ISLAND},? ?(?:please )?(?:put|place|add|drop|save|keep)\\b([\\s\\S]*)$`, 'i').exec(t))) m = [m[0], m[1], '']; else m = PUT.exec(t); if (!m) return null;
  const l = links(m[1] + ' ' + m[2]), rest = m[1].trim().toLowerCase(), more = /^[\s,]*(?:and|then)\b/i.test(m[2]); if (more) return null; // there is more to do after it
  if (l.length) return { links: l, it: false };
  return { links: [], it: points(rest) };
}
const safe = (s) => String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').replace(/[. ]+$/, '').replace(/^(con|prn|aux|nul|com\d|lpt\d)(?=\.|$)/i, '$1_'); // a name from outside can never point somewhere else
function fresh(dir, name) { const n = safe(String(name || '').split(/[\\/]/).pop()) || 'File', e = path.extname(n).slice(0, 16), b = n.slice(0, n.length - path.extname(n).length).slice(0, 110) || 'File'; for (let i = 1; ; i++) { const p = path.join(dir, `${b}${i > 1 ? ` (${i})` : ''}${e}`); if (!fs.existsSync(p)) return p; } }
const title = (href) => { const u = new URL(href), last = u.pathname.split('/').filter(Boolean).pop() || ''; let s = last; try { s = decodeURIComponent(last); } catch {} s = s.replace(/\.\w{2,5}$/, '').replace(/[-_+]+/g, ' ').trim(); return u.hostname.replace(/^www\./, '') + (s && s.length < 60 && !/^[\w]{16,}$/.test(s) ? ` ${s}` : ''); };
function addLink(dir, href) { // the ordinary Windows internet shortcut, so it can be dragged out like any file
  const u = new URL(href); if (!/^https?:$/.test(u.protocol)) throw new Error('link'); fs.mkdirSync(dir, { recursive: true }); for (const f of fs.readdirSync(dir)) if (linkOf(path.join(dir, f)) === u.href) return path.join(dir, f);
  const p = fresh(dir, title(href) + '.url'); fs.writeFileSync(p, `[InternetShortcut]\r\nURL=${u.href}\r\n`, { flag: 'wx' }); return p;
}
const linkOf = (p) => { if (!/\.url$/i.test(p)) return ''; try { const u = new URL(/^URL=(.+)$/m.exec(fs.readFileSync(p, 'utf8'))[1].trim()); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; } };
module.exports = { points, LEAD, wanted, links, addLink, linkOf, fresh, title };
