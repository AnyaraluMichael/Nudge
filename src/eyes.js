// A look at your screen, only when you ask for one. The picture goes to Claude with that one question and is never saved.
const { desktopCapturer, screen } = require('electron');
const NOT = /\b(?:screenshot|screen ?shot|screen saver|move|put|send|bring|take|go to|come to|walk|jump|island|notch|mascot|avatar|settings|brightness|remind|full ?screen)\b/i;
const THING = '(?:error|message|page|website|word|sentence|chart|graph|code|email|picture|image|photo|design|thing|text|document|video|game|button|icon|app|window|form)';
const SEE = [
  /\b(?:what|which|who|how|anything|something|everything|text|error|message)\b.{0,40}\bon (?:my|the|this|both|all)(?: (?:other|second|next|laptop|big|external|current))?(?: my)? (?:screens?|monitors?|display)\b/i,
  /\b(?:look at|see|read|check|analy[sz]e|describe|explain|summari[sz]e|review|scan|examine|critique|translate)\b.{0,24}\b(?:screens?|monitors?|display|window)\b/i,
  /\bwhat(?:['’]?s| is| am i| i['’]?m| are you)?(?: i)? (?:looking at|do you see|you see)\b|\bwhat do you see\b|\bcan you see (?:this|that|it|what)\b|\blook at (?:this|that|it|what)\b/i,
  new RegExp(`^\\W*(?:(?:hey|so|and|okay|ok|please|michael|guru)\\W+)*what(?:['’]?s| is| does| do| are)? (?:this|that|these|those)(?: ${THING})?(?: (?:mean|about|say|saying|do|for|on the screen))?(?: here)?\\W*$`, 'i'),
  new RegExp(`^\\W*(?:(?:hey|so|and|okay|ok|please|michael|guru|can you|could you|help me)\\W+)*(?:read|explain|summari[sz]e|translate|review|critique|check|analy[sz]e|understand|describe)(?: me| to me)? (?:this|that|these)(?: ${THING})?(?: (?:to|for) me)?(?: here)?(?: (?:in|into|to) \\w+)?\\W*$`, 'i') ];
const wants = (t) => !NOT.test(t) && SEE.some((r) => r.test(t));
/* the screen your mouse is on, unless you say another one */
async function look(text = '', all = false) {
  const l = screen.getAllDisplays(), here = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()), other = l.find((d) => d.id !== here.id);
  const pick = all ? l.slice(0, 3) : l.length > 1 && /\b(?:both|all|two|every)\b.{0,12}\b(?:screens|monitors)\b/i.test(text) ? l : [other && /\b(?:other|second|next) (?:screen|monitor)\b/i.test(text) ? other : here];
  const got = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1920, height: 1920 } }), out = [];
  for (const d of pick) { const s = got.find((x) => x.display_id === String(d.id)) || got[l.indexOf(d)] || (got.length === 1 && got[0]); if (s && !s.thumbnail.isEmpty()) out.push(s.thumbnail.toJPEG(84).toString('base64')); }
  if (!out.length) throw Object.assign(new Error('no picture'), { say: 'Windows wouldn’t let me see the screen just now. Try again.' }); return out;
}
/* from your phone you can't see the laptop, so anything about how it is getting on means looking */
const STATE = /\b(?:install(?:ing|ation|ed|er|s)?|download(?:ing|ed|s)?|updat(?:e|es|ing)|upload(?:ing|ed)?|render(?:ing)?|export(?:ing)?|copying|progress|percent|state of|status|going on|happening|finished|done yet|still (?:running|going)|stuck|loading)\b/i;
const away = (t) => STATE.test(t) && !/\bremind\b/i.test(t);
module.exports = { wants, look, away };
