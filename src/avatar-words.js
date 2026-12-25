// What you can say to the avatar. Returns { do, ... } or null. `out` is whether he is on the screen.
const PLACE = /\b(?:top|upper|bottom|lower|left|right|middle|cent(?:er|re)|up|down)\b/, FILL = /\b(?:top|upper|bottom|lower|left|right|middle|cent(?:er|re)|up|down|corner|side|hand|edge|of|the|my|screen|over|and|to|a|bit|little|there|please|now)\b/g;
const words = (t, out) => {
  t = String(t).toLowerCase().replace(/[’]/g, "'").replace(/[^a-z' ]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:(?:hey|hi|okay|ok) )?(?:michael|guru) (?=\w)/, '').replace(/^(?:please|can you|could you|will you|i want you to|i need you to|okay|ok|now) /, '').replace(/ (?:for me|please|now|for a (?:bit|while))$/, '');
  if (/\b(?:tomorrow|tonight|later|when|at \d|in \w+ (?:minutes?|hours?))\b/.test(t)) return null;
  const HIM = '(?:(?:my|the|your|this|that) )?(?:mascot|muscat|avatar|character|little man)', SCREEN = '(?:screen|monitor|display|skin)';
  if (/^(?:get|come|jump|drop|climb|hop|step|fall|leap|go|walk|slide)(?: on)? ?(?:down|off|out|outside)(?: (?:from|of|off))*(?: (?:the|my|your|that|this))?(?: (?:dynamic )?(?:island|highland|notch|pill|bar)| there| up there| here)(?: (?:to|onto|on) (?:the|my) screen)?$/.test(t) && !(/(?:there|here)$/.test(t) && (out || !/\bdown\b/.test(t))) || (!out && /^(?:get|come|jump|climb|hop) down$/.test(t))) return { do: 'drop' }; // off the island
  if (/\b(?:dynamic (?:island|highland)|island|notch|pill)\b/.test(t) && !/\b(?:and|then|remind|timer|bigger|smaller)\b/.test(t) && /^(?:move|take|put|send|bring|shift|slide|get|switch|throw)\b/.test(t) && !/\b(?:mascot|avatar|character|him)\b/.test(t)) { // the island itself
    if (new RegExp(`\\b(?:next|other|second|another) (?:\\w+ )?${SCREEN}\\b`).test(t)) return { guru: 'island:next_screen' };
    if (!/\b(?:bottom|lower|down|screen \w+|monitor \w+)\b/.test(t)) { if (/\bleft\b/.test(t)) return { guru: 'island:left' }; if (/\bright\b/.test(t)) return { guru: 'island:right' }; if (/\b(?:cent(?:er|re)|middle)\b/.test(t)) return { guru: 'island:center' }; }
    return null;
  }
  if (new RegExp(`^(?:drop (?:down )?${HIM}(?: down)?|(?:make |let |have |tell )?${HIM} (?:to )?drop(?: down| in)?|drop (?:down|in))$`).test(t)) return { do: 'drop' };
  t = t.replace(new RegExp(`^${HIM} (?:should |must |please |to )?(?=(?:go|come|move|get|return|walk|head|back|spin|dance|jump|wave|stay|nap)\\b)`), '').replace(/^(send|move|take|put|bring|get|walk) him\b/, '$1 the mascot');
  if (new RegExp(`^(?:(?:send|move|take|put|bring|get) ${HIM}|go|come|get|move) back up(?: (?:to|at) (?:the )?(?:top|screen))?$`).test(t)) return { do: 'top' }; if (out && new RegExp(`^(?:(?:send|move|take|put|bring|get) ${HIM}|go|come|get|move)(?: back)?(?: up)? (?:in|into|to|inside)(?: to)? (?:the |your |my )?(?:dynamic )?(?:island|notch)$`).test(t)) return { do: 'in' };
  t = t.replace(new RegExp(`^(?:make|tell|have|get|let|ask) ${HIM} (?:to )?(?=\\w)`), '').replace(new RegExp(`^(?:move|send|take|put|walk|bring|get) ${HIM} (?=(?:back )?(?:to|over|here|in|into|up|down|left|right)\\b)`), 'move ');
  if (/\b(?:remind|reminder|remember|tomorrow|tonight|timer|call|buy)\b/.test(t)) return null;
  if (/\b(?:morph\w*|morf\w*|more f\w+|turn|change|changed|transform|switch|convert)\b.*\b(?:avatar|abatar|mascots?|muscat|character)\b/.test(t) && !/\bback\b/.test(t)) return { do: 'out' };
  if (/^(?:step(?:ped)?|stepp|come|came|pop|hop|jump|climb) ?out(?: (?:here|of there|of the notch|to me|side))?$|^outside$|^(?:show|bring|call|wake)(?: me)?(?: out| up)?(?: your| my| the)? ?(?:avatar|mascot|character)(?: out)?$/.test(t)) return { do: 'out' };
  if (/^(?:(?:do|be|go|become|like) )?(?:an? |the |my |your )?super ?(?:hero|heroes|hiro|heroe|zero)(?: (?:landing|land|mode|time|jump|smash|pose))?$/.test(t)) return { do: 'drop' }; // up into the sky, and a smash landing
  if (/^(?:the |do )?(?:domain|do ?main|the ?main|main|domaine?|remain|romain|domin\w*) (?:exp[aeio]n[a-z]*|extension)$/.test(t)) return { do: 'drop' };
  if (/^(?:(?:michael|guru) )?(?:(?:go |come |get )?back (?:in|and|to) (?:the )?black|(?:(?:return|go|move|get|come|head|walk|run)(?: back)?|back) (?:to|at) (?:the )?(?:very )?top(?: (?:cent(?:er|re)|middle))?(?: (?:of|off|on) (?:the |my )?(?:screen|page|monitor))?)$/.test(t)) return { do: 'top' };
  if (/\b(?:into|to|in) the (?:notch|island)$|^(?:morph|turn|change|switch) back\b/.test(t)) return { do: 'in' };
  if (out && /^(?:(?:go|get|come|jump|hop|step|climb) (?:back )?(?:in|inside|home)|go back|back in|go back in there|get back in there)$/.test(t)) return { do: 'in' };
  if (/^(?:come|get|walk|run|move|go)(?: over| back)? (?:here|to me|over here|to my (?:mouse|cursor|pointer)|where i am)$|^over here$/.test(t)) return { do: 'here' };
  if (/^(?:go|move|walk|run|head|jump|come|hop)\b.*\b(?:other|second|next|main|first|big|laptop)(?: one| side)? ?(?:screen|monitor|display)$/.test(t)) return { do: 'other' };
  const m = /^(?:go|move|walk|run|head|stand|jump|come|stay|wait)\b(.*)$/.exec(t);
  if (m && PLACE.test(m[1]) && !m[1].replace(FILL, '').replace(/\b(?:at|in|on|into|over|by|near)\b/g, '').trim()) {
    const p = m[1], x = /\bleft\b/.test(p) ? 0 : /\bright\b/.test(p) ? 1 : null, y = /\b(?:top|upper|up)\b/.test(p) ? 0 : /\b(?:bottom|lower|down)\b/.test(p) ? 1 : null, mid = /\b(?:middle|cent)/.test(p);
    return { do: 'go', x: x ?? (mid || (y !== null && /\b(?:top|bottom)$/.test(p)) ? .5 : null), y: y ?? (mid ? .5 : null) };
  }
  if (!out) return null;
  if (/\b(?:in|out of) (?:my|the) way\b|^(?:move|move away|shift|step aside|move over|go away|excuse me)$/.test(t)) return { do: 'aside' };
  if (/^(?:take|have) a (?:nap|rest)$|^nap(?: time)?$/.test(t)) return { do: 'nap' };
  if (/^(?:take a walk|go for a walk|walk around|wander(?: around)?|stroll|take a stroll|roam(?: around)?)$/.test(t)) return { do: 'stroll' };
  if (/^(?:stay|stay there|stay here|stand still|stop walking|stop moving|wait there|don't move|stop there|freeze)$/.test(t)) return { do: 'stay' };
  if (/^(?:do a )?(?:spin|twirl)(?: around)?$|^turn around$/.test(t)) return { do: 'spin' }; if (/^(?:dance|do a dance|start dancing|dance with me)$/.test(t)) return { do: 'dance' };
  if (/^(?:jump|hop)$/.test(t)) return { do: 'jump' }; if (/^(?:wave|wave at me|say (?:hi|hello)(?: to \w+)?)$/.test(t)) return { do: 'wave' };
  return null;
};
module.exports = { words };
