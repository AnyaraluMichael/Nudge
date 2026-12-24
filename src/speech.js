// Turns how people talk ("half past two", "by twelve o'clock") into what the date parser reads ("at 2:30", "at 12").
const ONES = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50 };
const ORD = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12, thirteenth: 13, fourteenth: 14, fifteenth: 15, sixteenth: 16, seventeenth: 17, eighteenth: 18, nineteenth: 19, twentieth: 20, thirtieth: 30 };
const o = Object.keys(ONES).join('|'), t = Object.keys(TENS).join('|');
const W = `(?:(?:${t})(?:[ -](?:one|two|three|four|five|six|seven|eight|nine))?|${o}|\\d{1,2})`;
const val = (s) => { s = s.toLowerCase(); if (/^\d+$/.test(s)) return +s; return s.split(/[ -]/).reduce((a, w) => a + (TENS[w] ?? ONES[w] ?? 0), 0); };
const two = (n) => String(n).padStart(2, '0');
const re = (s, f = 'gi') => new RegExp(s, f);
const END = '(?=\\s*(?:$|[,.;!?]|(?:to|today|tonight|tomorrow|on|for|every|and|so|in|about|that|this|next|sharp|mon|tue|wed|thu|fri|sat|sun)))';

function normalise(s) {
  s = s.replace(/[\u2018\u2019]/g, "'").replace(/\b([ap])\.\s?m\b\.?/gi, '$1m').replace(/\b(\d{1,2})[.](\d{2})(?=\s*(?:am|pm)\b)/gi, '$1:$2');
  s = s.replace(/\b(noon|midday)\b/gi, 'noon').replace(/\bby (noon|midnight)\b/gi, 'at $1');
  s = s.replace(/\b(?:12|twelve) noon\b/gi, 'noon').replace(/\b(?:12|twelve) midnight\b/gi, 'midnight').replace(/\bby noon\b/gi, 'at noon').replace(/\bby midnight\b/gi, 'at midnight');
  s = s.replace(re(`\\b((?:${W})(?::\\d\\d)?(?: (?:thirty|fifteen))?)(?: o'?clock)? (?:in the|at) (morning|afternoon|evening|night)\\b`), (m, n, part) => `${n} ${/morn/i.test(part) ? 'am' : 'pm'}`);
  s = s.replace(/\b(?:at|by|on)\s+(?=noon|midnight)/gi, '').replace(/\bmidnight\b/gi, 'at 12am').replace(/\bnoon\b/gi, 'at 12pm');
  // durations
  s = s.replace(/\b(?:an|one|1) hour and (?:a )?half\b/gi, '90 minutes').replace(re(`\\b(${W}) and (?:a )?half hours\\b`), (_, n) => `${val(n) * 60 + 30} minutes`).replace(re(`\\b(${W}) hours? and (?:a )?half\\b`), (_, n) => `${val(n) * 60 + 30} minutes`)
    .replace(/\bhalf an? hour\b/gi, '30 minutes').replace(/\b(?:a )?quarter of an hour\b/gi, '15 minutes').replace(/\ba couple of (minutes|hours|days)\b/gi, '2 $1');
  s = s.replace(re(`\\b(${W})(?=[ -]?(?:minutes?|mins?|hours?|hrs?|days?|weeks?|months?)\\b)`), (m, n) => (/^\d/.test(n) ? m : String(val(n))));
  // clock phrases
  const pre = '(?:\\b(?:by|at|around|about|before|from)\\s+)?';
  s = s.replace(re(`${pre}\\bhalf past (${W})\\b`), (_, h) => ` at ${val(h)}:30`)
    .replace(re(`${pre}\\b(?:a )?quarter past (${W})\\b`), (_, h) => ` at ${val(h)}:15`)
    .replace(re(`${pre}\\b(?:a )?quarter to (${W})\\b`), (_, h) => ` at ${val(h) === 1 ? 12 : val(h) - 1}:45`)
    .replace(re(`${pre}\\b(${W})(?: minutes?)? past (${W})\\b`), (_, m, h) => ` at ${val(h)}:${two(val(m))}`)
    .replace(re(`\\b(?:by|at|around|before)\\s+(${W})(?: minutes?)? to (${W})\\b${END}`), (m, a, h) => (val(a) % 5 || val(a) > 25 || val(h) > 12 ? m : ` at ${val(h) === 1 ? 12 : val(h) - 1}:${two(60 - val(a))}`));
  s = s.replace(re(`\\b(${W})(?:[ :](${W}))? ?o'? ?clock\\b`), (_, h) => `${val(h)}`);
  s = s.replace(re(`\\b(by|at|around|before)\\s+(?:about\\s+)?(${o}|\\d{1,2})[ :-](?:(oh|o)[ -])?(${W})\\b(?=\\s*(?:am|pm)\\b|${END.slice(3, -1)})`), (m, p, h, z, mm) => (val(h) > 23 || val(mm) > 59 || (!z && val(mm) < 10 && !/^\d\d$/.test(mm)) ? m : `at ${val(h)}:${two(val(mm))}`));
  s = s.replace(re(`\\b(by|at|around|before)\\s+(?:about\\s+)?(${W})(?=\\s*(?:am|pm)\\b|${END.slice(3, -1)})`), (m, p, h) => (val(h) > 23 || val(h) < 1 ? m : `at ${val(h)}`));
  s = s.replace(/\b(?:by|around|before)\s+(?:about\s+)?(?=\d{1,2}(?::\d\d)?\s*(?:am|pm)\b|\d{1,2}:\d\d\b)/gi, 'at ');
  s = s.replace(re(`\\b(${W})(?= ?(?:am|pm)\\b)`), (m) => String(val(m))).replace(re(`\\b(${o}) (${W})(?= ?(?:am|pm)\\b)`), (_, h, m) => `${val(h)}:${two(val(m))}`);
  // dates: "the twenty eighth"
  s = s.replace(re(`\\b(on |the )(?:the )?(?:(${t})[ -])?(${Object.keys(ORD).join('|')})\\b(?=\\s*(?:$|[,.]|of|to|at|by|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))`), (m, p, a, b) => { const n = (a ? TENS[a.toLowerCase()] : 0) + ORD[b.toLowerCase()]; return n > 31 ? m : `on the ${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`; });
  return s.replace(/\s+/g, ' ').trim();
}

const LEAD = /^(?:(?:hey,? (?:michael|micheal|guru)|okay|ok|so|um+|uh+|erm|hey|hi|guru|nudge|alright|right|and|also|then|well|please|yeah|yes)\b[,.]?\s*)+/i;
const ASK = /^(?:(?:can|could|would) you\s+)?(?:(?:i\s+)?(?:want|need|would like|'d like)\s+(?:you\s+)?to\s+)?(?:please\s+)?(?:(?:set|add|create|make)\s+(?:me\s+)?a\s+(?:reminder|task)\b|(?:remind|tell|nudge|ping|alert)\s+me\b|don'?t\s+(?:let me\s+)?forget\b|(?:i|we)(?:'ve| have)?\s+(?:need|have|got|must|should)\b(?=\s+to\b)|i must\b|i should\b)\s*(?:to\b\s*)?/i;
function strip(s) { let p; do { p = s; s = s.replace(LEAD, '').replace(ASK, ''); } while (s !== p); return s.trim(); }

// One breath can hold several reminders: "Call mum at 5, and submit the assignment by 12. Also buy milk."
function split(text, hasTime) {
  let parts = text.replace(/\b([ap])\.\s?m\.(?=\s+[A-Z]|\s*$)/g, '$1m. ').replace(/\b([ap])\.\s?m\b\.?/gi, '$1m').split(/(?<=[.!?;])\s+|\n+/).filter((x) => /[a-z0-9]/i.test(x));
  const merged = [];
  for (const p of parts) { if (merged.length && /^(?:it'?s|it is|it was|that'?s|this is|because|which|he|she|they)\b/i.test(p.trim())) merged[merged.length - 1] = merged[merged.length - 1].replace(/[.!?;]+$/, '') + ', ' + p; else merged.push(p); }
  const out = [];
  for (const p of merged) {
    let bits = p.split(/,?\s+(?:and|then|also|and then|and also)\s+(?=(?:also\s+)?(?:please\s+)?(?:remind me|don'?t forget|i (?:also )?(?:need|have) to)\b)|,?\s+(?:and\s+)?also\s+/i);
    bits = bits.flatMap((b) => { const c = b.split(/,\s*(?:and\s+)?(?:then\s+)?|\s+and\s+(?:then\s+)?/i).filter(Boolean); return c.length > 1 && c.every((x) => /[a-z]{3,}/i.test(x) && hasTime(x)) ? c : [b]; });
    out.push(...bits);
  }
  const junk = /^(?:thanks?(?: you)?|okay|ok|bye|that'?s (?:all|it)|yes|no|you|hmm+|um+|uh+|so)?$/i;
  return out.map((x) => x.trim().replace(/[.!?;,\s]+$/, '')).filter((x) => !junk.test(x.trim()) && /[a-z]{2,}/i.test(x));
}
// People wrap the task in talk: "What I want you to do for me is set a reminder to call the man". Speech-to-text also
// garbles "set a reminder" ("set your mind up", "set remainder"). Find the last wrapper near the start and keep what follows.
const FRAMES = [
  /^.{0,90}?\b(?:remind(?:er|ers|ed|s)?|remainder|re-?mind(?: ?her)?|set (?:me |you |your |a |my |the )*mind(?:er)?(?: up)?|mind up)\b(?:\s+(?:me|for me|for myself|up|please|again|okay|ok|now|just))*[\s,]*(?:\s(?:to|about|that|of|when|so (?:that )?i (?:can|don'?t forget to))\b|(?=\s(?:in|at|by|on|tomorrow|today|tonight|every)\b))\s*/i,
  /^.{0,60}?\b(?:(?:what|all|the thing|something|one thing) (?:that )?i(?:'d| would)? (?:want|need|like)|i(?:'d| would)?(?: just| also| really)? (?:want|need|like)) (?:you |guru |nudge )?to (?:do|remember|help me)?(?: (?:with|for me|for|is|today|now|right now|remember|just|this))*[\s,]*(?:is |was )?(?:to |that )?/i,
  /^(?:(?:please |just |also |can you |could you )*(?:help me|make sure|ensure|note(?: down)?|(?:put|write)(?: it| this| that)? down|add a (?:task|reminder|note)|keep in mind|remember))(?: (?:that|to|for me|i|me|this))*[\s,:]+/i,
  /^(?:i(?:'m| am) (?:supposed|meant|going|trying|planning) to|i(?:'ve| have)? got to|i gotta|i(?:'ll| will) (?:have|need) to|i(?: also| just)? (?:have|need|want|must|should)(?: to)?(?= (?!a |an |some |no )\w)|(?:the|my) (?:task|assignment|plan|thing)(?: today)? is to|let me|let'?s)\s+/i,
  /^(?:i(?:'ve| have)(?: got)?|there(?:'s| is)|i got) (?:a|an|my|the|some)\s+(?=(?:\w+ ){0,3}(?:meeting|call|appointment|class|exam|test|interview|deadline|presentation|lecture|flight|event|session|assignment|review|lunch|dinner|party|date|standup|stand-up)\b)/i,
];
function unwrap(s) { // returns { head, task }
  let head = '', task = s.trim().replace(/^(?:that|to|about)\s+(?=\S)/i, '');
  for (let i = 0; i < 6; i++) {
    let hit = null; for (const f of FRAMES) { const m = task.match(f); if (m && m[0].length && /[a-z]{2,}/i.test(task.slice(m[0].length))) { hit = m[0]; break; } }
    if (!hit) break; head += ' ' + hit; task = task.slice(hit.length).trim();
  }
  return { head: head.trim(), task };
}
const polish = (t) => { let p; do { p = t; t = t.replace(/[\s,]+(?:for me|please|thanks|thank you|okay|ok|alright|you know|do you get|right|guru|nudge|as well|too)$/i, '').replace(/^(?:for me|please|just|also|then|okay|ok|so|like|you know|do|i can|i should|i need to|i have to|to)[\s,]+(?=\S)/i, ''); } while (p !== t); return t; };
module.exports = { normalise, strip, split, unwrap, polish };
