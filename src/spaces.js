// Saved window layouts ("workspaces"): the phrases, turned into save / open / list / forget.
const WS = '(?:work ?spaces?|layouts?|window layout|setups?|set ?ups?|window arrangement|arrangement)';
const LEAD = /^\W*(?:(?:hey|hi|ok|okay|and|now|so|michael|guru|please|just|(?:can|could|will) you|i (?:want|need)(?: you to)?)\b[\s,]*)*/i;
const FILLER = /^(?:my|the|a|this|that|current|window|windows|it|one|same)$/i;
function clean(s) {
  let n = String(s || '').toLowerCase().trim().replace(/[\s.!?]+$/, '').replace(new RegExp('\\s*' + WS + '$', 'i'), '').trim();
  while (/^(?:my|the|a|this|that|current|window|windows)\s+\S/i.test(n)) n = n.replace(/^\S+\s+/, '');
  return FILLER.test(n) || !n ? '' : n.replace(/\s+/g, ' ').slice(0, 30);
}
function wanted(text) {
  const t = String(text || '').trim().replace(LEAD, '').replace(/[\s.!?]+$/, ''); if (t.length > 70) return null; let m;
  if (new RegExp('^(?:what|which|list|show me)\\b.*\\b(?:' + WS + '|workspaces|layouts)\\b', 'i').test(t) || /^(?:my )?(?:saved )?(?:workspaces|layouts)$/i.test(t)) return { list: true };
  if ((m = new RegExp('^(?:forget|delete|remove|drop|clear) (?:my |the )?(.*?)\\s*' + WS + '$', 'i').exec(t))) return { forget: clean(m[1]) };
  if ((m = new RegExp('^(?:save|remember|store) (?:this |my |the |a |current |window )*' + WS + '? ?as (?:my |a )?(.+)$', 'i').exec(t))) return { save: clean(m[1]) };
  if ((m = new RegExp('^(?:save|store|remember) (.+?) ' + WS + '$', 'i').exec(t))) return { save: clean(m[1]) };
  if (new RegExp('^(?:save|remember|store)(?: this| my| the)?(?: current)?(?: window)? ' + WS + '$', 'i').test(t)) return { save: '' };
  if ((m = new RegExp('^(?:set ?up|open|restore|load|bring up|launch|start|go to|switch to|use|resume) (?:my |the |to )*(.+?) ' + WS + '$', 'i').exec(t))) return { open: clean(m[1]) };
  if (new RegExp('^(?:set ?up|open|restore|load|bring up|launch|resume) (?:my|the) (?:window )?' + WS + '$', 'i').test(t)) return { open: '' };
  if ((m = new RegExp('^(\\w[\\w ]{0,28}?) ' + WS + '$', 'i').exec(t)) && !/^(?:resize|move|close|open|make|maximi[sz]e|minimi[sz]e|this|that)$/i.test(m[1].trim())) return { open: clean(m[1]) };
  return null;
}
module.exports = { wanted };
