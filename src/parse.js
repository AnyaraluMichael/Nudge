const chrono = require('chrono-node');
const speech = require('./speech');
const DAY = 864e5, MIN = 6e4;
const WD = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
const wd = '(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?)(?:day)?s?';
const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, other: 2, second: 2 };
const PART = { morning: 8, afternoon: 14, evening: 18, night: 21 };

function takeRepeat(s) {
  let m, r = null, hour = null;
  const cut = (x) => { s = s.slice(0, x.index) + ' ' + s.slice(x.index + x[0].length); };
  if ((m = s.match(new RegExp(`\\b(?:every|each)\\s+(${wd}(?:\\s*(?:,|and|&|,\\s*and)\\s*${wd})*)\\b`, 'i')))) {
    const days = [...new Set(m[1].toLowerCase().match(new RegExp(wd, 'g')).map((d) => WD[d.slice(0, 3)]))].sort();
    r = { unit: 'week', n: 1, days }; cut(m);
  } else if ((m = s.match(/\b(?:every|each)\s+(?:week\s?day|working day)s?\b|\bon weekdays\b/i))) { r = { unit: 'week', n: 1, days: [1, 2, 3, 4, 5] }; cut(m);
  } else if ((m = s.match(/\b(?:every|each)\s+weekends?\b/i))) { r = { unit: 'week', n: 1, days: [0, 6] }; cut(m);
  } else if ((m = s.match(/\b(?:every|each)\s+(morning|afternoon|evening|night)\b/i))) { r = { unit: 'day', n: 1 }; hour = PART[m[1].toLowerCase()]; cut(m);
  } else if ((m = s.match(/\b(?:every|each)\s+(?:(\d+|an?|one|two|three|four|five|six|other|second)\s+)?(min(?:ute)?|hour|hr|day|week|month)s?\b/i))) {
    const u = m[2].toLowerCase();
    r = { unit: u.startsWith('min') ? 'minute' : u.startsWith('h') ? 'hour' : u, n: Math.max(1, m[1] ? NUM[m[1].toLowerCase()] || +m[1] : 1) }; cut(m);
  } else if ((m = s.match(/\b(hourly|daily|weekly|monthly)\b/i))) { r = { unit: { hourly: 'hour', daily: 'day', weekly: 'week', monthly: 'month' }[m[1].toLowerCase()], n: 1 }; cut(m); }
  return { s, r, hour };
}

function nextOccurrence(due, r, now = Date.now()) {
  if (r.unit === 'minute' || r.unit === 'hour') {
    const step = r.n * (r.unit === 'hour' ? 60 * MIN : MIN);
    return due + step * Math.max(1, Math.floor((now - due) / step) + 1);
  }
  const d = new Date(due), dom = r.dom || d.getDate();
  let i = 0;
  do {
    if (r.unit === 'month') { d.setDate(1); d.setMonth(d.getMonth() + r.n); d.setDate(Math.min(dom, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); }
    else if (r.unit === 'week' && r.days) { do d.setDate(d.getDate() + 1); while (!r.days.includes(d.getDay())); }
    else d.setDate(d.getDate() + r.n * (r.unit === 'week' ? 7 : 1));
  } while (d.getTime() <= now && ++i < 5000);
  return d.getTime();
}

const tidy = (s) => {
  s = s.replace(/\s+/g, ' ').replace(/\s+([,.!?])/g, '$1').trim();
  let p;
  do { p = s;
    s = s.replace(/^(?:to|about|that|of|and|please|,|-|:)\s+/i, '').replace(/[\s,;:.!-]+$/, '').replace(/\s+(?:by|at|on|before|due|in|from|starting|around|until|for)$/i, '').replace(/^[,;:\-\s]+/, '');
  } while (s !== p);
  return s ? s[0].toUpperCase() + s.slice(1) : '';
};

function framed(text, nowMs) { // drop the talk around the task, but keep a time that was said inside it: "at 12 I want you to remind me to..."
  const { head, task } = speech.unwrap(text); if (!head) return text;
  const h = ' ' + speech.normalise(head.replace(/\s+(?=(?:please|i|can|could|set|remind|guru|what|make|help)\b)/gi, ', ')) + ' ', times = chrono.casual.parse(h, new Date(nowMs), { forwardDate: true }).map((r) => r.text).filter((x) => !/^(?:now|second|may|for .*)$/i.test(x)), every = h.match(/\b(?:every|each) (?:\w+)\b/i);
  return [task, ...(every ? [every[0]] : []), ...times.map((x) => (/^\d/.test(x) ? 'at ' + x : x))].join(' ');
}

function parse(text, nowMs = Date.now()) {
  const now = new Date(nowMs);
  let s = ' ' + speech.normalise(framed(speech.strip(text.trim()), nowMs)).replace(/[.!]+$/, '') + ' ';
  const rep = takeRepeat(s); s = rep.s; const repeat = rep.r;
  s = s.replace(new RegExp(`\\b(?:on\\s+)?(?:next week\\s+(?:on\\s+)?(${wd})|(${wd})\\s+next week)\\b`, 'i'), (_, a, b) => { // the one in next calendar week
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate()), n = WD[(a || b).toLowerCase().slice(0, 3)];
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + 7 + ((n + 6) % 7)); return ` on ${d.getDate()} ${d.toLocaleString('en-GB', { month: 'long' })} ${d.getFullYear()} `;
  });
  // "call mum 20 mins" means "in 20 mins"; "run for 20 mins" does not
  s = s.replace(/(\S+)\s+(\d+)\s*(m|mins?|minutes?|h|hrs?|hours?)\s*$/i, (all, w, n, u) => /^(in|for|every|within|a|the|after|last|next|and|\d+)$/i.test(w) || /(hour|hr|h)s?$/i.test(w) ? all : `${w} in ${n} ${u[0].toLowerCase() === 'h' ? 'hours' : 'minutes'} `);
  s = s.replace(/\bin half an hour\b/i, 'in 30 minutes');
  s = s.replace(/\b(?:on\s+)?the\s+(\d{1,2})(?:st|nd|rd|th)\b(?!\s+(?:of|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|\w+\s+(?:floor|item|page)))/i, (all, n) => {
    if (+n < 1 || +n > 31 || (!/^on/i.test(all) && !repeat)) return all;
    const d = new Date(now.getFullYear(), now.getMonth(), +n);
    if (d < new Date(now.getFullYear(), now.getMonth(), now.getDate())) d.setMonth(d.getMonth() + 1);
    return ` on ${d.getDate()} ${d.toLocaleString('en-GB', { month: 'long' })} ${d.getFullYear()} `;
  });
  let res = chrono.casual.parse(s, now, { forwardDate: true }).filter((r) =>
    !/^for\s/i.test(r.text) && !/^(may|mar|march|sun|sat|second|now|the \w+)$/i.test(r.text.trim()) && !/^\d+([.\/-]\d+)?$/.test(r.text.trim()));
  let due = null;
  if (res.length) {
    const time = res.find((r) => r.start.isCertain('hour') && !r.start.isCertain('day') && !r.start.isCertain('weekday'));
    const date = res.find((r) => r !== time && !r.start.isCertain('hour') && (r.start.isCertain('day') || r.start.isCertain('weekday')));
    const used = time && date ? [time, date] : [res[0].start.isCertain('hour') || res.length === 1 ? res[0] : res[res.length - 1]];
    const main = used[0].start, d = (time && date ? date.start : main).date();
    const words = used.map((u) => u.text).join(' ').toLowerCase();
    const hasDay = used.some((u) => u.start.isCertain('day') || u.start.isCertain('weekday'));
    d.setSeconds(0, 0);
    if (/\b(sec|min|hour|hr|h|m)\w*\b/.test(words) && /\b(in|within|after|later)\b/.test(words)) due = main.date().getTime();
    else {
      const setH = (h, m = 0) => d.setHours(h, m, 0, 0);
      const part = (words.match(/morning|afternoon|evening|tonight|night/) || [])[0];
      if (main.isCertain('hour')) {
        let h = main.get('hour');
        const fuzzy = !main.isCertain('meridiem') && h >= 1 && h <= 12 && !/\b0\d|noon|midnight/.test(words);
        if (fuzzy && h < 12 && (/evening|night/.test(words + s) || (part === 'afternoon') || (hasDay && h < 7))) h += 12;
        setH(h, main.get('minute') || 0);
        if (!hasDay) {
          d.setFullYear(now.getFullYear(), now.getMonth(), now.getDate());
          if (fuzzy && !repeat && h < 12 && d.getTime() <= nowMs) d.setHours(h + 12);
          else if (fuzzy && h < 7) d.setHours(h + 12);
          else if (fuzzy && h === 12 && !repeat && d.getTime() <= nowMs) d.setHours(24);
          if (d.getTime() <= nowMs) { d.setDate(d.getDate() + 1); if (fuzzy && h >= 7 && h < 12) d.setHours(h); }
        }
      } else if (part) { setH(part === 'tonight' || part === 'night' ? 20 : PART[part]); if (d.getTime() <= nowMs) { if (part === 'tonight' || part === 'night') setH(22); } if (d.getTime() <= nowMs) d.setTime(nowMs + 60 * MIN);
      } else if (hasDay || /week|month|year|day/.test(words)) {
        setH(9);
        if (d.getTime() <= nowMs && d.toDateString() === now.toDateString()) now.getHours() < 17 ? setH(18) : d.setTime(nowMs + 60 * MIN);
      }
      due = d.getTime();
    }
    if (due <= nowMs) due = null;
    else for (const u of [...used].sort((a, b) => b.index - a.index)) s = s.slice(0, u.index) + ' ' + s.slice(u.index + u.text.length);
  }
  if (repeat) {
    const sub = repeat.unit === 'minute' || repeat.unit === 'hour';
    if (due == null) {
      if (sub) due = nowMs + repeat.n * (repeat.unit === 'hour' ? 60 : 1) * MIN;
      else { const d = new Date(nowMs); d.setHours(rep.hour ?? 9, 0, 0, 0); if (d.getTime() <= nowMs) d.setDate(d.getDate() + 1); due = d.getTime(); }
    } else if (!repeat.days && repeat.unit === 'day' && due - nowMs > DAY && !res.some((r) => r.start.isCertain('day'))) due -= DAY;
    if (repeat.days) { const d = new Date(due); while (!repeat.days.includes(d.getDay())) d.setDate(d.getDate() + 1); due = d.getTime(); }
    if (repeat.unit === 'month') repeat.dom = new Date(due).getDate();
  }
  return { title: tidy(speech.polish(tidy(s))) || 'Reminder', due, repeat };
}
function parseMany(text, now = Date.now()) {
  const list = speech.split(text, (x) => { const p = parse(x, now); return !!p.due; });
  return list.map((x) => ({ ...parse(x, now), text: x }));
}
function clearCut(text, now = Date.now()) { // "remind me to call mum at 5": one task, a time, an obvious request
  const t = speech.strip(text.trim()), asked = /\b(?:remind me|set (?:me )?(?:a|the) reminder|don'?t let me forget)\b/i.test(text); if (!asked || text.length > 110 || /[?]/.test(text)) return false;
  if (/\b(?:and|also|then|before|after|when|if|instead|change|move|cancel|delete|steps|plan|file|folder|actually|no wait|sorry|except|until|unless|or)\b/i.test(t)) return false;
  const l = parseMany(text, now); return l.length === 1 && !!l[0].due && /^(?!(?:this|that|it|the|something|them|him|her|reminder)\b)\w{3,}/i.test(l[0].title) && l[0].title.split(' ').length <= 9 && !/\b(?:remind|reminder|remainder|i|you|want|need|at|by|mind)\b/i.test(l[0].title) && !/\d/.test(l[0].title);
}
module.exports = { clearCut, parse, parseMany, nextOccurrence };
