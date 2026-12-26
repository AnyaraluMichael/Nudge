// A look at your screen, only when you ask for one. The picture goes to Claude with that one question and is never saved.
const { desktopCapturer, nativeImage, screen } = require('electron'), life = require('./life');
const NOT = /\b(?:screenshot|screen ?shot|screen saver|move|put|send|bring|take|go to|come to|walk|jump|island|notch|mascot|avatar|settings|brightness|remind|full ?screen)\b/i;
const THING = '(?:error|message|page|website|word|sentence|chart|graph|code|email|picture|image|photo|design|thing|text|document|video|game|button|icon|app|window|form)';
const SEE = [
  /\b(?:what|which|who|how|anything|something|everything|text|error|message)\b.{0,40}\bon (?:my|the|this|both|all)(?: (?:other|second|next|laptop|big|external|current|left|right|left.?hand|right.?hand))?(?: my| laptop)? (?:screens?|monitors?|display)\b/i,
  /\b(?:look at|see|read|check|analy[sz]e|describe|explain|summari[sz]e|review|scan|examine|critique|translate)\b.{0,24}\b(?:screens?|monitors?|display|window)\b/i,
  /\bwhat(?:['’]?s| is| am i| i['’]?m| are you)?(?: i)? (?:looking at|do you see|you see)\b|\bwhat do you see\b|\bcan you see (?:this|that|it|what)\b|\blook at (?:this|that|it|what)\b/i,
  new RegExp(`^\\W*(?:(?:hey|so|and|okay|ok|please|michael|guru)\\W+)*what(?:['’]?s| is| does| do| are)? (?:this|that|these|those)(?: ${THING})?(?: (?:mean|about|say|saying|do|for|on the screen))?(?: here)?\\W*$`, 'i'),
  new RegExp(`^\\W*(?:(?:hey|so|and|okay|ok|please|michael|guru|can you|could you|help me)\\W+)*(?:read|explain|summari[sz]e|translate|review|critique|check|analy[sz]e|understand|describe)(?: me| to me)? (?:this|that|these)(?: ${THING})?(?: (?:to|for) me)?(?: here)?(?: (?:in|into|to) \\w+)?\\W*$`, 'i') ];
const wants = (t) => !NOT.test(t) && SEE.some((r) => r.test(t));
/* ---------- which screen ---------- */
const sorted = () => [...screen.getAllDisplays()].sort((a, b) => a.bounds.x - b.bounds.x || a.bounds.y - b.bounds.y);
const cursorOn = () => screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
const SCR = '(?:screens?|monitors?|displays?|side)';
function named(text, loose) { // loose: we already know it's about screens, so a bare "the left one" is enough
  const t = ' ' + String(text).toLowerCase().replace(/\bright (?:now|away|here|this)\b/g, ' ').replace(/\b(?:not|without|except|instead of)\b.*$/, '') + ' ', has = (w) => new RegExp(loose ? `\\b(?:${w})\\b` : `\\b(?:${w})(?:[ -]hand)?(?: \\w+)? ${SCR}\\b`).test(t);
  if (/\bleft\b.{0,24}\b(?:and|&|plus)\b.{0,12}\bright\b|\bright\b.{0,24}\b(?:and|&|plus)\b.{0,12}\bleft\b/.test(t) || new RegExp(`\\b(?:both|all|two|every|each)\\b.{0,16}\\b${SCR}\\b`).test(t) || (loose && /\bboth\b/.test(t))) return 'both';
  if (has('left')) return 'left'; if (has('right')) return 'right'; if (new RegExp(`\\b(?:laptop|built.?in)(?:['’]s)?(?: \\w+)? ${SCR}\\b`).test(t)) return 'laptop';
  if (new RegExp(`\\b(?:external|big|hp|desktop)(?: \\w+)? ${SCR}\\b`).test(t)) return 'monitor'; if (new RegExp(`\\b(?:other|second|next) ${loose ? `(?:${SCR}|one)` : SCR}\\b`).test(t)) return 'other'; return '';
}
function pick(which) {
  const l = sorted(), here = cursorOn(), inside = l.find((d) => d.internal); if (l.length < 2) return l;
  if (which === 'both') return l; if (which === 'left') return [l[0]]; if (which === 'right') return [l[l.length - 1]]; if (which === 'other') return [l.find((d) => d.id !== here.id)];
  if (which === 'laptop' && inside) return [inside]; if (which === 'monitor' && inside) return l.filter((d) => d !== inside).slice(0, 1); if (which === 'laptop' || which === 'monitor') return l; // Windows doesn't say which one is the laptop: show them all rather than the wrong one
  return [l.find((d) => d.id === here.id) || l[0]];
}
function nameOf(d) { const l = sorted(), i = l.findIndex((x) => x.id === d.id); if (l.length < 2) return 'Your screen'; const side = l[0].bounds.x === l[l.length - 1].bounds.x ? ['Top', 'Bottom'] : ['Left', 'Right']; return `${i === 0 ? side[0] : i === l.length - 1 ? side[1] : 'Middle'} screen${d.internal ? ' (laptop)' : ''}`; }
/* Each screen is photographed by itself. Windows' own capture only hands over a screen when something on it moves, so the helper copies the pixels directly; the other way is the spare. */
async function shots(which) {
  const l = screen.getAllDisplays(), out = [], missed = []; let got = null;
  for (const d of pick(which)) {
    let image = null; if (process.platform === 'win32') { const b = await life.shot(screen.dipToScreenRect(null, d.bounds)).catch(() => null); if (b) image = nativeImage.createFromBuffer(b); }
    if (!image || image.isEmpty()) { got = got || await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 2560, height: 2560 } }); const s = got.find((x) => x.display_id === String(d.id)) || (l.length === 1 ? got[0] : null); image = s?.thumbnail; } // never a guess: the wrong screen is worse than none
    if (image && !image.isEmpty()) out.push({ name: nameOf(d), image }); else missed.push(nameOf(d));
  }
  if (!out.length) throw Object.assign(new Error('no picture'), { say: `Windows wouldn’t let me see ${missed.length === 1 && l.length > 1 ? 'the ' + missed[0].toLowerCase() : 'the screen'} just now. Try again.` }); return { out, missed };
}
/* for Claude: the screen your mouse is on, unless you say another one */
async function look(text = '', all = false) {
  const { out } = await shots(named(text) || (all ? 'both' : 'current')), small = (i) => { const { width: w, height: h } = i.getSize(), k = 1920 / Math.max(w, h); return k < 1 ? i.resize({ width: Math.round(w * k), height: Math.round(h * k), quality: 'best' }) : i; };
  return Object.assign(out.map((x) => small(x.image).toJPEG(84).toString('base64')), { names: out.map((x) => x.name) });
}
/* "take a screenshot of the left screen": which one, "" for no particular one, or null when it's something else */
const LEAD = /^\W*(?:(?:hey|hi|ok|okay|and|now|so|no|then|michael|guru|please|just|(?:can|could|will) you|i (?:want|need)(?: you to)?)\b\W*)*/i;
function wanted(text, { away, again } = {}) {
  const t = String(text).trim().replace(LEAD, '').replace(/[\s.!?]+$/, ''); if (t.length > 120) return null;
  const A = /^(?:(?:send|show|take|get|give|grab|do|snap|make)(?: me)?(?: only| just)?(?: an?| the| my| another| separate)?(?: new| fresh| quick)?(?: of)?\s+)?((?:both |left |right |laptop )?(?:screens? )?)(screen ?shots?|snapshots?|pictures?|photos?|images?)\b(.*)$/i.exec(t), about = new RegExp(`\\b(?:${SCR}|laptop|left|right|both)\\b`, 'i');
  if (A && /\b(?:and|then)\b(?!\s+(?:the |my )?(?:left|right|other|laptop)\b)/i.test(A[3])) return null; // more to do after it
  if (A && (/^s/i.test(A[2]) ? !A[3].trim() || about.test(A[1] + A[3]) || /^\s*(?:please|again|for me|to me|now)\b/i.test(A[3]) : /^(?:send|show|take|get|give|grab|snap)/i.test(t) && (about.test(A[1] + A[3]) || (away && !A[3].trim() && !/\bmy\b/i.test(t) && !/s$/i.test(A[2]))))) return named(A[1] + ' ' + A[3], true);
  if (/^(?:capture|snap|screen ?shot)\b/i.test(t) && about.test(t)) return named(t, true);
  if (away && new RegExp(`^(?:send|show|give)(?: me)? (?:only |just )?(?:the |my |both |all )*(?:left |right |laptop |other )?(?:screens?|monitors?)(?: (?:only|alone|too|please|now))*$`, 'i').test(t)) return named(t, true);
  if (again && /^(?:only |just )?(?:the |my )?(?:left|right|other|laptop|both|all)(?:(?: and(?: the)?)? (?:right|left))?(?: (?:screens?|monitors?|ones?|sides?|two|of them))?(?: (?:only|alone|too|as well|now))*$/i.test(t)) return named(t, true) || null;
  return null;
}
/* from your phone you can't see the laptop, so anything about how it is getting on means looking */
const STATE = /\b(?:install(?:ing|ation|ed|er|s)?|download(?:ing|ed|s)?|updat(?:e|es|ing)|upload(?:ing|ed)?|render(?:ing)?|export(?:ing)?|copying|progress|percent|state of|status|going on|happening|finished|done yet|still (?:running|going)|stuck|loading)\b/i;
const away = (t) => STATE.test(t) && !/\bremind\b/i.test(t);
/* where a window can go on the screen he names, in real pixels */
function places(which) {
  const l = sorted(), px = (d) => (process.platform === 'win32' ? screen.dipToScreenRect(null, d.workArea) : d.workArea); if (l.length < 2) throw Object.assign(new Error('one screen'), { say: 'Only one screen is connected right now.' });
  if (which === 'other') return l.map(px); const p = pick(which); if (p.length > 1) throw Object.assign(new Error('which'), { say: 'Windows doesn’t tell me which screen is the laptop. Say left or right instead.' }); return p.map(px);
}
const order = () => sorted().map(nameOf);
module.exports = { places, wants, order, named, wanted, shots, look, away };
