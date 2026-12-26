import { icon } from './icons.js';
import { parse, parseMany } from './parse.js';
import { makeDeck } from './deck.js';
import { paint, HW, HH } from './head.js';
const $ = (id) => document.getElementById(id);
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
document.querySelectorAll('[data-i]').forEach((e) => { e.innerHTML = icon(e.dataset.i); });
const island = $('island'), avatar = $('avatar'), input = $('input'), W = 660, NARROW = 380;
const wideNow = () => S.settings.look === 'mark' || S.settings.look === 'light'; let wide = false;
let S = { tasks: [], settings: {} }, open = false, editing = null, undoT, gladT, voice = null, heard = null, linking = false;

/* ---------- wording ---------- */
const time = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const dayDiff = (t) => { const a = new Date(t), b = new Date(); return Math.round((new Date(a.getFullYear(), a.getMonth(), a.getDate()) - new Date(b.getFullYear(), b.getMonth(), b.getDate())) / 864e5); };
const day = (t) => { const d = dayDiff(t), x = new Date(t); return d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : d === -1 ? 'Yesterday' : d > 1 && d < 7 ? x.toLocaleDateString('en-GB', { weekday: 'long' }) : x.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }); };
const when = (t) => `${day(t)}, ${time(t)}`;
const mins = (t) => Math.max(1, Math.ceil((t - Date.now()) / 6e4));
const soon = (t) => { const d = t - Date.now(); return d < 36e5 ? `in ${mins(t)} min` : dayDiff(t) === 0 ? time(t) : dayDiff(t) === 1 ? 'Tomorrow' : new Date(t).toLocaleDateString('en-GB', dayDiff(t) < 7 ? { weekday: 'short' } : { day: 'numeric', month: 'short' }); };
const DN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const rep = (r) => { if (!r) return ''; if (r.days) { const k = r.days.join(''); return k === '12345' ? 'Every weekday' : k === '06' ? 'Every weekend' : 'Every ' + r.days.map((d) => DN[d]).join(', '); } return r.n === 1 ? `Every ${r.unit}` : `Every ${r.n} ${r.unit}s`; };
const at = (t) => t.snooze || t.due;
const ago = (t) => { const m = Math.floor((Date.now() - t) / 6e4); return m < 2 ? 'Now' : m < 60 ? `Due ${m} min ago` : dayDiff(t) === 0 ? `Was due ${time(t)}` : `Missed ${when(t).replace("Yesterday", "yesterday")}`; };

/* ---------- render ---------- */
const ringing = () => S.tasks.filter((t) => t.ringing);
let typing = false, draft = '', past = [], typed = false;
const mode = () => (voice ? 'voice' : typing ? 'type' : linking ? 'link' : heard ? 'heard' : open ? 'panel' : ringing().length ? 'alert' : 'pill');

const byTime = (a, b) => (at(a) || Infinity) - (at(b) || Infinity) || a.touched - b.touched;
const ordered = () => (S.settings.sort === 'mine' ? [...S.tasks] : [...S.tasks].sort(byTime));
function drawPill() { deck.pill(); }
let listKey = '', sorting = false;
function drawPanel() {
  const n = S.tasks.length;
  deck.home(ordered());
  const items = ordered(), mine = S.settings.sort === 'mine';
  if (sorting) return;
  $('sort').classList.toggle('on', n > 1); $('sort').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.sort === 'mine') === mine)));
  const html = items.map((t) => `<li data-id="${t.id}" class="${t.ringing ? 'late' : ''}"><button class="check" aria-label="Mark ${esc(t.title)} done">${icon('tick')}</button><button class="txt" title="Edit"><strong>${esc(t.title)}</strong><span>${t.repeat ? icon('repeat') : ''}${t.ringing && t.due ? ago(t.ringAt || t.due) : at(t) ? when(at(t)) + (t.snooze ? ' (snoozed)' : '') : 'Until you tick it off'}${t.repeat ? ' · ' + rep(t.repeat) : ''}</span></button><button class="icon del" aria-label="Delete ${esc(t.title)}">${icon('del')}</button>${mine && n > 1 ? `<span class="handle" title="Drag to reorder">${icon('handle')}</span>` : ''}</li>`).join('')
    || `<li class="empty">${S.settings.wake ? `Say “${esc(S.settings.call || '')}”, or press` : 'Press'} ${esc(S.settings.key || 'the mic')}, then: “Remind me to submit my assignment by 12.” No time? It stays here until you tick it off.</li>`;
  if (html !== listKey) { const y = $('list').scrollTop; $('list').innerHTML = listKey = html; $('list').scrollTop = y; }
}
let hintKey = '';
function drawHint() {
  const v = input.value.trim(); $('add').disabled = !v; $('form').classList.toggle('typing', !!v);
  let html;
  if (v) { const p = parse(v); html = icon('clock') + (p.due ? `<b>${when(p.due)}</b>${p.repeat ? rep(p.repeat) : ''}` : '<span>No time. Stays until you tick it off</span>'); if (!p.due) html = html + ''; }
  else html = ['in 10 minutes', 'in 1 hour', 'tonight', 'tomorrow'].map((c) => `<button type="button" class="chip" data-c="${c}">${{ 'in 10 minutes': '10 min', 'in 1 hour': '1 hour', tonight: 'Tonight', tomorrow: 'Tomorrow' }[c]}</button>`).join('');
  if (html !== hintKey) $('hint').innerHTML = hintKey = html;
}
function drawAlert() {
  const r = ringing().sort((a, b) => a.ringAt - b.ringAt), t = r[0]; if (!t) return;
  const rest = ordered().filter((x) => x !== t); if (S.settings.sort !== 'mine') rest.sort((a, b) => b.ringing - a.ringing);
  $('agenda').hidden = !rest.length; const cap = rest.length > 5 ? 4 : 5;
  $('aList').innerHTML = rest.slice(0, cap).map((x) => `<li class="${x.ringing ? 'now' : ''}"><span>${x.ringing ? 'Due now' : at(x) ? (dayDiff(at(x)) === 0 ? time(at(x)) : soon(at(x))) : 'Any time'}</span><b>${esc(x.title)}</b></li>`).join('');
  $('aAll').textContent = rest.length > cap ? `See ${rest.length - cap} more` : '';
  $('alert').dataset.id = t.id;
  $('aWhen').textContent = t.due ? ago(t.ringAt) : 'Still on your list';
  $('aMore').textContent = r.length > 1 ? `${r.length} due` : '';
  $('aTitle').textContent = t.title;
}
let scale = 1, last = '', docked = true, out = false, outT = 0, told = '', hovered = false;
/* ---------- his face: the eyes follow the mouse, wherever it is on your screens ---------- */
const big = document.createElement('canvas'), BIG = 8; big.width = HW * BIG; big.height = HH * BIG; let gaze = '', aim = [0, 0], blink = false, spotAv = [0, 0, 1], facing = false;
function look() {
  if (!facing || !$('head')) return; const cx = (spotAv[0] + 32 * spotAv[2] - W / 2) * scale, cy = (spotAv[1] + 46 * spotAv[2]) * scale, dx = aim[0] - cx, dy = aim[1] - cy, d = Math.hypot(dx, dy) || 1, far = d < 22 ? 0 : d < 150 ? 1.2 : 2.4;
  const gx = Math.max(-2, Math.min(2, Math.round(dx / d * far))), gy = Math.max(-2, Math.min(2, Math.round(dy / d * far))), px = Math.max(24, Math.round(64 * spotAv[2] * scale * devicePixelRatio)), k = [gx, gy, blink, px].join(); if (k === gaze) return; gaze = k;
  paint(big.getContext('2d'), BIG, gx, gy, blink); const c = $('head'), g = c.getContext('2d'); c.height = px; c.width = Math.round(px * HW / HH); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(big, 0, 0, c.width, c.height); c.dataset.look = gx + ',' + gy;
}
(function blinks() { setTimeout(() => { if (facing && !out && !document.hidden) { blink = true; look(); setTimeout(() => { blink = false; look(); }, 130); } blinks(); }, 3500 + Math.random() * 5000); })();
/* ---------- when the avatar is out he does the showing: this passes on what the island would have said ---------- */
function mirrorOut() {
  if (!out) return; const m = mode(), tx = (id) => $(id).textContent.trim(); let x = null;
  if (m === 'voice') x = { k: 'voice', woken: !!voice.woken, head: tx('vText'), btns: voice.stage === 'listen' ? [{ id: 'vStop', label: 'Done', main: true }, { id: 'vType', label: 'Type' }, { id: 'vCancel', label: 'Cancel' }] : [{ id: 'vCancel', label: 'Cancel' }] };
  else if (m === 'type') x = { k: 'type', draft, past };
  else if (m === 'heard') x = { k: 'heard', head: tx('hHead') === 'Guru' ? '' : tx('hHead'), say: tx('hSay'), items: [...$('hList').children].map((l) => { const b = l.querySelector('b'), s = l.querySelector('span'), i = l.querySelector('i'); return b ? { b: (i ? i.textContent + ': ' : '') + b.textContent, s: s?.textContent || '', plain: !!s?.classList.contains('plain') } : { s: l.textContent, plain: true }; }), btns: [...(heard.ask || heard.settings || heard.update ? [{ id: 'hMore', label: tx('hMore'), main: true }] : []), ...($('hUndo').hidden ? [] : [{ id: 'hUndo', label: tx('hUndo') }])] };
  else if (m === 'alert') x = { k: 'alert', id: $('alert').dataset.id, head: tx('aTitle'), side: tx('aMore'), say: tx('aWhen'), btns: [{ id: 'done', label: 'Done', main: true }, { id: 'snooze', label: '+10 min' }] };
  else if (m === 'pill') x = deck.brief(); else x = { music: false };
  const k = JSON.stringify(x); if (k !== told) { told = k; nudge.send('avScene', x); }
}
function setOut(v, quick) { // the notch melts down, then he drops out of it; coming back it grows again
  clearTimeout(outT); told = ''; const melt = v && !quick && !matchMedia('(prefers-reduced-motion: reduce)').matches; out = v; island.classList.toggle('gone', v); $('shadow').classList.toggle('gone', v); last = '';
  if (v) { heard = null; if (open) setOpen(false); }
  if (melt) { $('shadow').classList.add('melt'); const t = docked ? 0 : 60; island.style.clipPath = `inset(0px ${(W - 150) / 2}px ${520 - 190}px ${(W - 150) / 2}px round ${t}px ${t}px 75px 75px)`; outT = setTimeout(() => { island.style.clipPath = `inset(0px ${(W - 110) / 2}px 520px ${(W - 110) / 2}px round 0px 0px 55px 55px)`; outT = setTimeout(() => { $('shadow').classList.remove('melt'); last = ''; draw(); mirrorOut(); }, 300); }, 300); nudge.send('size', { w: 0, h: 0, mode: 'out' }); }
  else { $('shadow').classList.remove('melt'); draw(); mirrorOut(); }
}
function layout(instant) {
  if ($('shadow').classList.contains('melt')) return; const m = mode(), narrow = (W - NARROW) / 2, away = out && m !== 'panel' && m !== 'link'; let w = NARROW, h, r, av, show = true; const mark = (x, y, s) => (wide || facing ? [x, y, s / 64] : [x + 2, y + 4, (s - 8) / 64]);
  if (m === 'pill') { w = Math.ceil($('pill').offsetWidth); h = docked ? 38 : 44; r = docked ? 18 : 22; av = facing ? [(W - w) / 2 + 8, (h - (docked ? 34 : 38)) / 2, (docked ? 34 : 38) / 64] : wide ? [(W - w) / 2 + 12, h / 2 - 18, 36 / 64] : [(W - w) / 2 + 10, h / 2 - 15, 30 / 64]; show = deck.showsMark(); }
  else if (m === 'panel') { w = 640; h = Math.ceil($('panel').offsetHeight); r = 30; av = mark((W - w) / 2 + 20, 8, 40); }
  else if (m === 'type') { w = 460; h = 62; r = 31; av = facing ? [(W - w) / 2 + 9, 5, 52 / 64] : [(W - w) / 2 + 12, 9, 44 / 64]; }
  else if (m === 'voice') { w = 356; h = 68; r = 34; av = facing ? [(W - w) / 2 + 10, 5, 58 / 64] : [(W - w) / 2 + 14, 12, 44 / 64]; }
  else if (m === 'heard') { h = Math.ceil($('heard').offsetHeight); r = 32; av = mark(narrow + 18, 13, 46); }
  else if (m === 'link') { h = Math.ceil($('link').offsetHeight); r = 30; av = mark(narrow + 18, 11, 46); }
  else { h = Math.ceil($('alert').offsetHeight); r = 32; av = [narrow + 20, 20, 1]; }
  $('shadow').classList.toggle('gone', away); if (away) { w = 120; h = 0; show = false; }
  const key = [m, w, h, wide, facing, docked, show, away].join(); if (key === last) return;
  last = key;
  if (instant) { $('shadow').classList.add('instant'); requestAnimationFrame(() => requestAnimationFrame(() => $('shadow').classList.remove('instant'))); }
  island.dataset.mode = $('shadow').dataset.mode = m; $('shadow').classList.toggle('docked', docked); avatar.classList.toggle('away', !show);
  const x = (W - w) / 2, t = docked ? 0 : r; island.style.clipPath = `inset(0px ${x}px ${520 - h}px ${x}px round ${t}px ${t}px ${r}px ${r}px)`;
  $('flareL').style.transform = `translateX(${x - 13}px)`; $('flareR').style.transform = `translateX(${W - x - 1}px)`;
  avatar.style.transform = `translate(${av[0]}px,${av[1]}px) scale(${av[2]})`; spotAv = av; look();
  nudge.send('size', away ? { w: 0, h: 0, mode: 'out', instant } : { w, h, mode: m, instant });
}
function draw(instant) {
  facing = S.settings.look === 'me' && !S.photo; avatar.classList.toggle('is-me', facing); wide = wideNow() && !S.photo; document.body.classList.toggle('wide', wide || facing); document.body.classList.toggle('me', facing); avatar.classList.toggle('is-23', wide); avatar.classList.toggle('light', S.settings.look === 'light');
  document.body.classList.toggle('wakes', !!S.settings.wake); drawPanel(); drawPill(); drawHint(); drawAlert(); layout(instant);
  avatar.classList.toggle('sleep', !S.tasks.length && mode() === 'pill');
  const s = S.settings, root = document.documentElement.style;
  if (s.color) { root.setProperty('--skin', s.color[0]); root.setProperty('--face', s.color[1]); }
  mirrorOut(); avatar.classList.toggle('has-photo', !!S.photo); $('photo').hidden = !S.photo; if (S.photo && $('photo').src !== S.photo) $('photo').src = S.photo;
}
function setOpen(v, instant, tab) {
  if (v && tab) deck.go(tab, true); if (v === open) return v && draw(instant); open = v; deck.opened(v);
  if (!v) { input.value = ''; editing = null; input.blur(); } draw(instant);
  if (v && deck.tab() === 'tasks') input.focus({ preventScroll: true });
}
function glad() { avatar.classList.remove('ringing'); avatar.classList.add('glad-now'); clearTimeout(gladT); gladT = setTimeout(() => avatar.classList.remove('glad-now'), 1400); }
function showUndo(text) { $('undo').firstElementChild.textContent = text; $('undo').classList.add('on'); clearTimeout(undoT); undoT = setTimeout(() => { $('undo').classList.remove('on'); layout(); }, 6000); }

/* ---------- sound: two soft bell notes ---------- */
let ac;
function chime() {
  if (S.settings.mute) return; ac = ac || new AudioContext();
  [[880, 0], [1318.5, .16], [880, .7], [1318.5, .86]].forEach(([f, d]) => [[1, .22], [2.76, .05]].forEach(([k, g]) => {
    const o = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime + d + .03; o.frequency.value = f * k;
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + .008); v.gain.exponentialRampToValueAtTime(.0001, t + (k > 1 ? .35 : 1.1));
    o.connect(v).connect(ac.destination); o.start(t); o.stop(t + 1.2);
  }));
}
function pop() { if (S.settings.mute) return; ac = ac || new AudioContext(); const o = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime + .02; o.frequency.setValueAtTime(660, t); o.frequency.setValueAtTime(988, t + .07); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(.12, t + .01); v.gain.exponentialRampToValueAtTime(.0001, t + .3); o.connect(v).connect(ac.destination); o.start(t); o.stop(t + .35); }
function thud() { if (S.settings.mute) return; ac = ac || new AudioContext(); const o = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime + .01; o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(42, t + .16); v.gain.setValueAtTime(.38, t); v.gain.exponentialRampToValueAtTime(.0001, t + .24); o.connect(v).connect(ac.destination); o.start(t); o.stop(t + .26); } // he lands
function ring() { avatar.classList.remove('ringing', 'glad-now'); void avatar.offsetWidth; avatar.classList.add('ringing'); chime(); }

/* ---------- input ---------- */
$('form').onsubmit = (e) => {
  e.preventDefault(); const text = input.value.trim(); if (!text) return;
  nudge.send('add', { ...parse(text), text, id: editing }); input.value = ''; editing = null; glad(); drawHint();
};
input.oninput = drawHint;
$('hint').onmousedown = (e) => { const c = e.target.closest('.chip'); if (!c) return; e.preventDefault(); input.value = ' ' + c.dataset.c; input.focus(); input.setSelectionRange(0, 0); drawHint(); };
$('list').onclick = (e) => {
  const li = e.target.closest('li[data-id]'); if (!li) return; const t = S.tasks.find((x) => x.id === li.dataset.id); if (!t) return;
  if (e.target.closest('.check')) { glad(); showUndo(`Done: ${t.title}`); nudge.send('done', t.id); }
  else if (e.target.closest('.del')) { showUndo(`Deleted: ${t.title}`); nudge.send('delete', t.id); }
  else if (e.target.closest('.txt')) { editing = t.id; input.value = t.text; input.focus(); input.select(); drawHint(); }
};
$('undoBtn').onclick = () => { $('undo').classList.remove('on'); nudge.send('undo'); };
$('sort').onclick = (e) => { const b = e.target.closest('button'); if (b) nudge.send('sort', b.dataset.sort); };
$('aAll').onclick = () => setOpen(true, false, 'tasks');
$('menu').onclick = () => nudge.send('menu');
$('close').onclick = () => setOpen(false);
$('done').onclick = () => { glad(); nudge.send('done', $('alert').dataset.id); };
document.querySelectorAll('[data-snooze]').forEach((b) => { b.onclick = () => nudge.send('snooze', { id: $('alert').dataset.id, by: b.dataset.snooze }); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && typing) return endType(''); if (e.key === 'Escape' && linking) return setLink(false); if (e.key === 'Escape' && voice) return stopVoice(true); if (e.key === 'Escape' && heard) return closeHeard(); if (e.key === 'Escape' && open) { if (input.value) { input.value = ''; editing = null; drawHint(); } else setOpen(false, true); } });
addEventListener('contextmenu', (e) => { e.preventDefault(); nudge.send('menu'); });

/* ---------- drag rows into your own order ---------- */
$('list').addEventListener('pointerdown', (e) => {
  const h = e.target.closest('.handle'); if (!h || e.button) return; e.preventDefault();
  const list = $('list'), li = h.closest('li'), rows = [...list.children], from = rows.indexOf(li), H = li.offsetHeight, y0 = e.clientY, k = scale, s0 = list.scrollTop; let to = from;
  sorting = true; list.classList.add('sorting'); li.classList.add('lift'); h.setPointerCapture(e.pointerId);
  const move = (v) => {
    const r = list.getBoundingClientRect(); if (v.clientY > r.bottom - 24) list.scrollTop += 6; else if (v.clientY < r.top + 24) list.scrollTop -= 6;
    const dy = Math.max(-from * H, Math.min((rows.length - 1 - from) * H, (v.clientY - y0) / k + list.scrollTop - s0)); li.style.transform = `translateY(${dy}px)`;
    to = Math.max(0, Math.min(rows.length - 1, from + Math.round(dy / H)));
    rows.forEach((x, i) => { if (x !== li) x.style.transform = i > from && i <= to ? `translateY(${-H}px)` : i < from && i >= to ? `translateY(${H}px)` : ''; });
  };
  const end = () => {
    h.removeEventListener('pointermove', move); sorting = false; list.classList.remove('sorting');
    const ids = rows.map((x) => x.dataset.id); ids.splice(to, 0, ids.splice(from, 1)[0]); listKey = ''; S.tasks.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)); draw(); nudge.send('order', ids);
  };
  h.addEventListener('pointermove', move); h.addEventListener('lostpointercapture', end, { once: true });
});

/* ---------- talk to it ---------- */
const BARS = 22; $('bars').innerHTML = '<i></i>'.repeat(BARS); const bars = [...$('bars').children];
let levels = new Array(BARS).fill(0), heardT;
/* one microphone, shared by "Hey Guru" and dictation */
const tidy = (l) => l.replace(/^(?:Default|Communications) - /, '').replace(/ \([0-9a-f]{4}:[0-9a-f]{4}\)$/i, '').trim();
let micName = ''; async function listMics(stream) { micName = tidy(stream.getAudioTracks()[0]?.label || ''); const l = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter((d) => d.kind === 'audioinput' && d.deviceId !== 'default' && d.deviceId !== 'communications').map((d) => tidy(d.label)).filter(Boolean); nudge.send('mics', { list: [...new Set(l)], now: micName }); }
let loud = 0, soundAt = 0; // how strongly sound is reaching the microphone, for the little light
function hearSound(data) { let e = 0; for (const x of data) e += x * x; const v = Math.min(1, Math.max(0, Math.sqrt(e / data.length) * 7 - .06)); loud = Math.max(v, loud * .72); const q = loud < .05 ? 0 : Math.round(loud * 10) / 10; if (q !== soundAt) { soundAt = q; if (out) nudge.send('sound', q); $('pillMic').style.setProperty('--l', q); } return v; }
let mic = null, micOpening = null; const RING = 36, recent = [];
async function openMic() {
  heardAt = Date.now(); if (mic) return mic; if (micOpening) return micOpening;
  return micOpening = (async () => {
    let stream; try {
      const want = S.settings.micName, dev = want && (await navigator.mediaDevices.enumerateDevices()).find((d) => d.kind === 'audioinput' && tidy(d.label) === want);
      stream = await navigator.mediaDevices.getUserMedia({ audio: { ...(dev ? { deviceId: { exact: dev.deviceId } } : {}), channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true } }); listMics(stream);
      const ctx = new AudioContext({ sampleRate: 16000 }); await ctx.audioWorklet.addModule('mic-worklet.js');
      const node = new AudioWorkletNode(ctx, 'mic', { numberOfOutputs: 0 }), m = { stream, ctx }; ctx.createMediaStreamSource(stream).connect(node); node.port.onmessage = ({ data }) => { if (mic === m) onAudio(data); };
      stream.getAudioTracks()[0].onended = () => { if (mic === m) { closeMic(); setTimeout(armWake, 1500); } }; mic = m; return m;
    } catch (e) { stream?.getTracks().forEach((t) => t.stop()); throw e; } finally { micOpening = null; }
  })();
}
/* say so when "Hey Guru" can't work, instead of failing quietly */
let micBad = '', peak = 0, peakAt = Date.now();
function micState(problem) { if (problem === micBad) return; micBad = problem; const b = $('pillMic'); b.classList.toggle('bad', !!problem); b.title = problem || 'Speak'; nudge.send('mic', problem); if (problem && !out && !voice && !heard && !open && S.settings.wake) showHeard('I can’t hear you', '', false, true, problem); }
function closeMic() { const m = mic; mic = null; recent.length = 0; m?.stream.getTracks().forEach((t) => t.stop()); m?.ctx.close(); }
async function armWake() { // keep listening for the phrase, quietly retry if there is no microphone
  if (!S.settings.wake) { micState(''); if (!voice) closeMic(); return; } try { await openMic(); peak = 0; peakAt = Date.now(); micState(''); if (!S.settings.wake && !voice) closeMic(); } catch (e) { micState(e.name === 'NotFoundError' ? 'No microphone found' : 'Windows is blocking the microphone'); }
}
navigator.mediaDevices.addEventListener('devicechange', () => { if (!voice) { closeMic(); setTimeout(armWake, 800); } }); setInterval(() => { if (!mic) armWake(); }, 60000);
let heardAt = Date.now();
setInterval(() => { if (mic && !micOpening && Date.now() - heardAt > (voice?.stage === 'listen' ? 2500 : 6000)) { heardAt = Date.now(); closeMic(); if (voice?.stage === 'listen') { stopVoice(); setTimeout(armWake, 1200); } else armWake(); } else if (voice?.stage === 'listen' && !mic && Date.now() - voice.t0 > 12000) fail('The microphone didn’t start. Try once more.'); }, 1500); // sound stopped arriving (sleep, another app, a new headset): reconnect
function onAudio(data) {
  heardAt = Date.now();
  recent.push(data); if (recent.length > RING) recent.shift();
  for (const x of data) if (x > peak) peak = x; if (peak > 1e-4) { micState(''); if (Date.now() - peakAt > 10000) { peak = 0; peakAt = Date.now(); } } else if (Date.now() - peakAt > 60000) micState('The microphone is silent. Is it muted?');
  const v = voice, l = hearSound(data); if (v?.stage === 'test') { v.top = Math.max(v.top, l); levels.push(l); levels.shift(); if (out) nudge.send('avLevel', levels.slice(-14)); bars.forEach((b, i) => { b.style.transform = `scaleY(${.14 + .86 * levels[i]})`; }); if (S.settings.wake) nudge.send('wakeAudio', data); return; }
  if (!v) { if (S.settings.wake) nudge.send('wakeAudio', data); return; }
  if (v.stage !== 'listen') return; nudge.send('audio', data);
  let e = 0; for (const x of data) e += x * x; levels.push(Math.min(1, Math.sqrt(e / data.length) * 5)); levels.shift();
  if (out) nudge.send('avLevel', levels.slice(-14)); bars.forEach((b, i) => { b.style.transform = `scaleY(${.14 + .86 * levels[i]})`; }); if (Date.now() - v.t0 > 9e4) stopVoice();
}
let testT; // say the phrase and see for yourself whether it gets through
async function hearingTest() {
  if (voice) return; clearTimeout(heardT); heard = null; if (!S.settings.wake) return showHeard('Listening is off', '', false, false, 'Right-click me, choose Wake phrase, then Listening.');
  const v = voice = { stage: 'test', top: 0 }; $('voice').classList.remove('thinking'); $('vText').textContent = `Say “${S.settings.call || 'Hey Michael'}”`; levels.fill(0); draw(); try { await openMic(); } catch {}
  clearTimeout(testT); testT = setTimeout(() => { if (voice !== v) return; voice = null; const m = micName ? `I’m using “${micName}”.` : ''; v.top < .06 ? showHeard('I heard nothing at all', '', false, true, `${m} Check it isn’t muted, or pick another one: right-click me, then Microphone.`) : showHeard('I hear you, but missed my name', '', false, false, `Sound is coming through. ${m} Come a little closer or turn the music down, or choose Wake phrase, then “Listening, extra sensitive”.`); }, 15000);
}
/* ---------- typing: everything your voice can do, without a sound ---------- */
const tBox = $('tBox');
function startType() {
  if (typing) return endType(''); if (voice?.stage === 'think') return; if (voice) stopVoice(true); // someone walked up while you were talking: he stops listening at once
  clearTimeout(heardT); heard = null; linking = false; if (open) setOpen(false); typing = true; tBox.value = draft; pick = past.length; full(); avatar.classList.remove('ringing', 'glad-now', 'sleep');
  nudge.send('voice', 'type'); nudge.send('typing', true); draw(); if (!out) tBox.focus({ preventScroll: true });
}
function endType(keep = '') { if (!typing) return; typing = false; draft = keep; tBox.blur(); nudge.send('typing', false); nudge.send('voice', 'idle'); draw(); }
function sendTyped(text) {
  text = String(text || '').trim(); if (!typing || !text) return; typing = false; draft = ''; tBox.value = ''; tBox.blur(); past = [...past.filter((x) => x !== text), text].slice(-30); nudge.send('typing', false); typed = true;
  const v = voice = { stage: 'think', woken: false, t0: Date.now(), text }; $('vText').textContent = 'Thinking'; $('voice').classList.add('thinking'); draw(); nudge.send('think', text); setTimeout(() => { if (voice === v) $('vText').textContent = 'Still on it'; mirrorOut(); }, 9000);
}
let pick = 0; const full = () => $('type').classList.toggle('blank', !tBox.value.trim());
$('type').onsubmit = (e) => { e.preventDefault(); sendTyped(tBox.value); }; tBox.oninput = full; $('vType').onclick = () => startType();
tBox.onkeydown = (e) => { // up and down go through what you typed before
  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return; e.preventDefault(); pick = Math.max(0, Math.min(past.length, pick + (e.key === 'ArrowUp' ? -1 : 1))); tBox.value = past[pick] || ''; full(); tBox.setSelectionRange(600, 600);
};
async function startVoice(woken) {
  woken = woken === true; if (voice?.stage === 'test') { voice = null; clearTimeout(testT); if (woken) { pop(); showHeard('I heard you', '', false, false, 'That’s all it takes. Say it any time and I’ll jump.'); } else draw(); return; } if (voice) return voice.stage === 'listen' && !woken ? stopVoice() : null;
  if (typing) { if (woken) return; endType(tBox.value); } typed = false; clearTimeout(heardT); heard = null; linking = false; const v = voice = { stage: 'listen', woken, t0: Date.now() };
  $('vText').textContent = woken ? 'Yes, Michael?' : 'Listening'; if (woken) pop(); $('voice').classList.remove('thinking'); levels.fill(0); bars.forEach((b) => { b.style.transform = ''; });
  avatar.classList.remove('ringing', 'glad-now', 'sleep'); avatar.classList.add('hearing');
  nudge.send('voice', 'start', woken ? recent.slice() : null); draw(); // after the phrase, keep the last second so nothing you said is lost
  try { await openMic(); v.t0 = Date.now(); if (voice !== v && !S.settings.wake) closeMic(); }
  catch (e) { if (voice === v) fail(e.name === 'NotFoundError' ? 'No microphone found. Plug one in and try again.' : 'Windows is blocking the microphone. Allow it for desktop apps in Settings.', e.name === 'NotAllowedError' || e.name === 'NotReadableError'); }
}
function release() { if (!S.settings.wake) closeMic(); avatar.classList.remove('hearing'); }
function stopVoice(cancel) {
  const v = voice; if (!v) return; release();
  if (v.stage === 'test') { clearTimeout(testT); voice = null; return draw(); }
  if (cancel) { if (v.stage === 'think') nudge.send('stopThinking'); voice = null; nudge.send('voice', 'cancel'); return draw(); }
  if (v.stage !== 'listen') return; v.stage = 'think'; $('vText').textContent = 'Writing it down'; $('voice').classList.add('thinking'); bars.forEach((b, i) => { b.style.transform = ''; b.style.animationDelay = `${i * 40}ms`; }); nudge.send('voice', 'stop'); mirrorOut();
}
function onLevel({ spoken, quiet, need = 2.4 }) { // finishes by itself after a pause
  if (!voice || voice.stage !== 'listen') return; if (spoken > .2) $('vText').textContent = quiet > 1.2 && need > 2 ? 'Go on' : 'Listening';
  mirrorOut(); if ((spoken > .3 && quiet > need) || (spoken <= .3 && quiet > (voice.woken ? 5 : 8))) stopVoice();
}
function showHeard(head, items, undoable, settings, say = '', ask = null) {
  $('hSay').textContent = say;
  release(); voice = null; heard = { settings, ask: !!ask, t0: Date.now() };
  $('hHead').textContent = head; $('hList').innerHTML = items; $('hUndo').hidden = !undoable && !ask; $('hUndo').textContent = ask ? 'No' : 'Undo'; $('hMore').lastElementChild.textContent = ask ? 'Yes, do it' : settings ? 'Open microphone settings' : /^(?:Didn|Can)/.test(head) ? 'Try again' : typed ? 'Type more' : 'Say more'; $('hMore').firstElementChild.style.display = settings || ask || typed ? 'none' : '';
  draw(); clearTimeout(heardT); heardT = setTimeout(closeHeard, ask ? 60000 : Math.max(7000, say.length * 75 + 3000));
}
let newer = '';
function offerUpdate() { // waits for a quiet moment
  if (!newer || voice || typing || heard || linking || open || ringing().length) return; const v = newer; newer = '';
  showHeard('Update ready', '', false, false, `Guru ${v} has downloaded. Updating takes a few seconds and keeps everything.`, ['x']); heard.update = true; $('hUndo').textContent = 'Later'; $('hMore').lastElementChild.textContent = 'Update now'; layout(); mirrorOut();
}
setInterval(offerUpdate, 5000);
function closeHeard() { if (!heard) return; if ((hovered || $('heard').matches(':hover')) && Date.now() - heard.t0 < 20000) { heardT = setTimeout(closeHeard, 2000); return; } if (heard.job && asked) { asked.cut = false; asked.at = Date.now(); } heard = null; nudge.send('voice', 'idle'); draw(); }
const fail = (msg, settings) => { nudge.send('voice', 'cancel'); showHeard(settings || msg.startsWith('No') ? 'Can’t hear you' : 'Didn’t catch that', `<li class="plain">${esc(msg)}</li>`, false, settings); };
const CALLED = /^\W*(?:(?:hey|hay|hi|he|eh|a|okay|ok|and)\W+)?(?:mich\w*|mi[ck][ae]\w+|mi[ck]\w*l|mike|maik\w+|myk\w+|my ?(?:kel|kal|cal|call|kill|cole|coal)|g[ouae]\w{0,2}r\w{1,3}|kuru|juru)\b/i; // was it really my name?
const CALL = /^\W*(?:(?:hey|hay)\W+(?!remind|what|open|call|can|set|i\b)[\w']+|(?:(?:hi|he|a|okay|ok|and|they)\W+)?(?:mich(?:ae|ea|e)l(?:'?s)?|mikael|mikel|mike|guru'?s?|gooroo|gooru|guroo|goru|garou|kuru|gurru|juru))\b\W*/i;
let confirming = false; const DOING = /^(?:open|launch|find|move|copy|rename|delete|create|make|write|turn|play|pause|lock|mute|look|search|read)\b/i;
const QUESTION = /^(?:what|which|how|when|who|where|why|should|do i|am i|is there|show|list|read|tell me|explain|can you|could you|who's|what's|how's)\b/i;
const line = (kind, p) => `<li>${kind ? `<i>${kind}</i>` : ''}<b>${esc(p.title)}</b><span class="${p.due ? '' : 'plain'}">${kind === 'Done' || kind === 'Removed' ? '' : p.due ? when(p.due) + (p.repeat ? ' · ' + rep(p.repeat) : '') : 'No time, stays until you tick it off'}</span></li>`;
function saveHere(text, note = '') { // no Claude: file it with the built-in rules
  const list = parseMany(text); if (!list.length) return fail('Say it again, a little closer to the microphone.');
  nudge.send('addMany', list); showHeard(list.length === 1 ? 'Got it' : `Got it, ${list.length} reminders`, list.map((p) => line('', p)).join(''), true, false, note); glad(); pop();
}
function onText(text) {
  const v = voice; if (!v) return; if (v.woken) { const called = CALLED.test(text); text = text.replace(CALL, ''); if (!called && !/\b(?:remind|remember|forget|guru|add|buy|call|send|timer|music|song|weather|battery|avatar|mascot|step out|come here|go back|expansion|super ?hero\w*|back in black|top|spotify|song|queue|stop|island|notch|screen)\b/i.test(text) && !QUESTION.test(text) && !DOING.test(text) && !parseMany(text).some((p) => p.due)) text = ''; } // overheard, not meant for me
  if (!/[a-z0-9]{2}/i.test(text)) { if (!v.woken) return fail('Say it again, a little closer to the microphone.'); release(); voice = null; nudge.send('voice', 'idle'); return draw(); }
  v.stage = 'think'; v.text = text; $('vText').textContent = 'Thinking'; $('voice').classList.add('thinking'); mirrorOut(); nudge.send('think', text);
  setTimeout(() => { if (voice === v) $('vText').textContent = 'Still on it'; mirrorOut(); }, 9000);
}
const CHORE = /\b(?:remind|reminder|remember|don['’]?t (?:let me )?forget|note|buy|pay|call|submit|collect|pick up|finish|renew|return)\b/i; // only these become a reminder when Claude can't be reached; a command never does
function onThought(x) {
  const had = voice?.stage === 'think' ? voice : confirming ? { text: '' } : null; confirming = false; if (!had) return;
  if (x.local) return QUESTION.test(had.text) ? showHeard('That needs Claude', '', false, false, 'I can save reminders, open apps and tell the time on my own. For anything else, right-click me and choose Connect Claude.') : saveHere(had.text);
  if (x.error) return QUESTION.test(had.text) || DOING.test(had.text) ? showHeard('No answer this time', '', false, false, x.error) : CHORE.test(had.text) || parseMany(had.text).some((p) => p.due) ? saveHere(had.text, x.error + ' I saved this without it.') : showHeard('No answer this time', '', false, false, x.error + ' Nothing was saved. Try again in a moment.');
  const N = { add: 'Added', update: 'Changed', done: 'Done', delete: 'Removed' }, c = x.changes || [], did = x.did || [], ask = x.ask, only = c.length && !did.length && c.every((y) => y.action === 'add');
  const few = (l) => l.slice(0, 6).map((t) => `<li><b>${esc(t)}</b></li>`).join('') + (l.length > 6 ? `<li class="plain">and ${l.length - 6} more</li>` : '');
  showHeard(ask ? (ask.length === 1 ? 'Shall I?' : `Shall I? ${ask.length} steps`) : only ? (c.length === 1 ? 'Got it' : `Got it, ${c.length} reminders`) : did.length && !c.length && !x.undo ? 'On it' : c.length || did.length ? 'Done' : 'Guru',
    c.map((y) => line(only ? '' : N[y.action], y)).join('') + few(did) + (ask ? few(ask) : ''), (c.length > 0 && !ask) || !!x.undo, false, x.reply || (c.length || did.length || ask ? '' : 'Nothing to change there.'), ask);
  if (c.length || did.length || x.timer) { glad(); pop(); }
  if (x.brief) { clearTimeout(heardT); heardT = setTimeout(closeHeard, x.reply ? 4200 : 2400); }
}
/* ---------- connecting Claude ---------- */
const linkBusy = (on, msg = '') => { $('lGo').disabled = $('lPlan').disabled = on; $('lMsg').textContent = msg; $('lCode').hidden = on || !/isn’t on this laptop/.test(msg); $('lSign').hidden = on || !/not signed in/.test(msg); layout(); };
function setLink(v) { $('link').classList.remove('tune', 'phone'); $('lHead').textContent = 'Connect Claude'; linking = v; open = false; $('lKey').value = ''; linkBusy(false); draw(); if (v) $('lPlan').focus({ preventScroll: true }); }
$('lForm').onsubmit = (e) => { e.preventDefault(); $('lGo').click(); }; $('lClose').onclick = () => setLink(false); $('lGet').onclick = () => nudge.send('getKey'); $('lSign').onclick = () => nudge.send('signIn'); $('lCode').onclick = () => nudge.send('getCode');
$('lPlan').onclick = () => { linkBusy(true, 'Checking with Claude Code'); nudge.send('usePlan'); };
$('lGo').onclick = () => { const k = $('lKey').value.trim(); if (!k) return $('lKey').focus(); linkBusy(true, 'Checking with Claude'); nudge.send('connect', k); };
function onConnected(err) { if (err) return linkBusy(false, err); setLink(false); showHeard('Claude is connected', '', false, false, `${S.brain === 'plan' ? 'Using your Claude plan. ' : ''}Try “${S.settings.wake ? S.settings.call + ', ' : ''}what did I download this week?”`); glad(); pop(); }
/* ---------- connecting Spotify ---------- */
const tuneBusy = (on, msg = '') => { $('tGo').disabled = on; $('tGo').textContent = on ? 'Waiting for Spotify' : 'Connect Spotify'; $('tMsg').textContent = msg; layout(); };
function onSpotify(x) {
  if (x.open) { setLink(true); $('link').classList.add('tune'); $('lHead').textContent = 'Connect Spotify'; $('tUri').textContent = x.uri; $('tId').value = x.id || ''; tuneBusy(false); $('tId').focus({ preventScroll: true }); return; }
  if (x.err) return tuneBusy(false, x.err); setLink(false); showHeard('Spotify is connected', '', false, false, `Try “${S.settings.wake ? S.settings.call + ', ' : ''}play Bryant Barnes”.`); glad(); pop();
}
/* ---------- connecting your phone ---------- */
const phBusy = (b, msg = '') => { $('phGo').disabled = b; $('phGo').textContent = b ? 'Checking' : 'Connect'; $('phMsg').textContent = msg; layout(); };
function onPhone(x) {
  if (x.open) { setLink(true); $('link').classList.add('phone'); $('ph').classList.remove('two'); $('lHead').textContent = 'Connect your phone'; $('phTok').value = ''; phBusy(false); $('phTok').focus({ preventScroll: true }); return; }
  if (x.err) return phBusy(false, x.err); if (x.done) { setLink(false); showHeard('Your phone is connected', '', false, false, 'Message me there any time this laptop is on.'); glad(); pop(); return; }
  if (!linking) return; $('phTok').value = ''; $('phBot').textContent = '@' + x.bot; $('phCode').textContent = x.code.slice(0, 3) + ' ' + x.code.slice(3); $('ph').classList.add('two'); phBusy(false);
}
$('phPage').onclick = () => nudge.send('phonePage'); $('phForm').onsubmit = (e) => { e.preventDefault(); const v = $('phTok').value.trim(); if (!v) return $('phTok').focus(); phBusy(true); nudge.send('phone', v); };
$('tPage').onclick = () => nudge.send('spotifyPage'); $('tCopy').onclick = () => { nudge.send('spotifyCopy'); $('tCopy').textContent = 'Copied'; setTimeout(() => { $('tCopy').textContent = 'Copy the address'; }, 1600); };
$('tForm').onsubmit = (e) => { e.preventDefault(); const v = $('tId').value.trim(); if (!v) return $('tId').focus(); tuneBusy(true, 'Press Agree on the page that just opened.'); nudge.send('spotify', v); };
/* ---------- news from a longer job: never cuts you off while you're speaking ---------- */
let asked = null; // a question the job is still waiting on: if something else takes its place, it comes back
setInterval(() => { if (asked && !voice && !typing && !heard && !open && !linking && !news.length && Date.now() - asked.at > (asked.cut ? 0 : 12e4)) jobNews('ask', asked.x); }, 1200);
let news = []; const jobNews = (type, x) => { news.push([type, x]); tellNews(); };
function tellNews() {
  if (!news.length) return; if (voice || typing || linking || (heard && Date.now() - heard.t0 < 2500) || heard?.ask) return void setTimeout(tellNews, 700); const [type, x] = news.shift(); if (open) setOpen(false);
  const rows = (l) => l.slice(0, 6).map((t) => `<li><b>${esc(t)}</b></li>`).join('') + (l.length > 6 ? `<li class="plain">and ${l.length - 6} more</li>` : '');
  if (type === 'ask') { showHeard('Shall I?', rows(x.ask), false, false, x.reply || '', x.ask); heard.job = true; asked = { x, at: Date.now(), cut: true }; } else { showHeard(x.short ? 'Not all of it' : x.did.length || x.changes.length ? 'All done' : 'Guru', rows([...x.did, ...x.changes.map((c) => ({ add: 'Added: ', update: 'Changed: ', done: 'Done: ', delete: 'Removed: ' }[c.action] + c.title))]), x.changes.length > 0, false, x.reply || ''); glad(); chime?.(); }
  if (news.length) setTimeout(tellNews, 3000);
}
$('pillMic').onclick = $('mic').onclick = () => startVoice(); $('vStop').onclick = () => stopVoice(); $('vCancel').onclick = () => stopVoice(true);
$('hUndo').onclick = () => { if (heard?.ask) asked = null; nudge.send(heard?.update ? 'mic' : heard?.ask ? 'no' : 'undo', heard?.update ? micBad : undefined); heard = null; nudge.send('voice', 'idle'); draw(); };
$('hMore').onclick = () => { if (heard?.update) { heard.ask = false; $('hMore').lastElementChild.textContent = 'Updating'; return nudge.send('applyUpdate'); } if (heard?.ask) { confirming = true; heard.ask = false; $('hMore').lastElementChild.textContent = 'Doing it'; asked = null; return nudge.send('yes'); } if (heard?.settings) { nudge.send('micSettings'); heard = null; nudge.send('voice', 'idle'); draw(); } else typed ? startType() : startVoice(); };

const deck = makeDeck({ nudge, icon, $, esc, at, time, dayDiff, soon, rep, state: () => S, layout, draw, isOpen: () => open, setOpen, startVoice, mirrorOut: () => mirrorOut(), busy: () => !!(voice || typing || heard || linking || ringing().length), pop: () => pop() });

/* ---------- drag anywhere that isn't a control ---------- */
let d = null;
island.addEventListener('pointerdown', (e) => {
  if (e.button || e.target.closest('button,input,ul,p,#agenda,.body')) return;
  d = { x: e.screenX, y: e.screenY, on: false, pill: mode() === 'pill' }; island.setPointerCapture(e.pointerId);
});
island.addEventListener('pointermove', (e) => { if (d && !(e.buttons & 1)) return drop(e); if (d && !d.on && Math.hypot(e.screenX - d.x, e.screenY - d.y) > 5) { d.on = true; island.classList.add('dragging'); nudge.send('drag', true); } });
const drop = (e) => { if (!d) return; const was = d; d = null; island.classList.remove('dragging'); if (was.on) nudge.send('drag', false); else if (was.pill && e.type === 'pointerup') setOpen(true, false, deck.startTab()); };
island.addEventListener('pointerup', drop); island.addEventListener('pointercancel', drop); island.addEventListener('lostpointercapture', drop);
$('pill').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(true, true, 'home'); } };

nudge.on((type, x) => {
  if (type === 'ping') return nudge.send('pong', { voice: !!(voice || typing), drag: !!d?.on });
  if (type === 'job') { if (!x || x.text !== 'Waiting for your yes') asked = null; if (!x) news = news.filter(([t]) => t !== 'ask'); if (!x && heard?.ask && heard.job) { heard = null; draw(); } deck.job(x); return; }
  if (type === 'ask' || type === 'finished') return jobNews(type, x);
  if (type === 'spotify') return onSpotify(x);
  if (type === 'phone') return onPhone(x);
  if (deck.on(type, x)) return;
  if (type === 'avatar') setOut(x.v === 'out', x.quick);
  else if (type === 'obeyed') { release(); voice = null; heard = null; clearTimeout(heardT); nudge.send('voice', 'idle'); draw(); }
  else if (type === 'press') { if (x === 'snooze') document.querySelector('[data-snooze="10"]').click(); else if (x === 'jobStop') nudge.send('stopJob'); else if (['done', 'hMore', 'hUndo', 'vStop', 'vType', 'vCancel'].includes(x)) $(x).click(); }
  else if (type === 'thud') thud();
  else if (type === 'scale') { scale = x; $('shadow').style.setProperty('--k', x); }
  else if (type === 'hovered') hovered = x;
  else if (type === 'dock') { docked = !!x; layout(); }
  else if (type === 'show') { release(); voice = null; nudge.send('voice', 'idle'); setOpen(true, false, x.show); }
  else if (type === 'state') { const w = S.settings.wake; S = x; draw(); if (w !== x.settings.wake) armWake(); }
  else if (type === 'thought') onThought(x);
  else if (type === 'link') setLink(true);
  else if (type === 'update') { newer = x.v; offerUpdate(); }
  else if (type === 'note') { if (x && !voice) showHeard(x[0], '', false, false, x[1]); }
  else if (type === 'connected') onConnected(x);
  else if (type === 'rearm') { if (!voice) { closeMic(); armWake(); } }
  else if (type === 'ring') { S = x; clearTimeout(heardT); heard = null; if (open && !input.value.trim()) setOpen(false); draw(); ring(); }
  else if (type === 'quiet') avatar.classList.remove('ringing');
  else if (type === 'open') setOpen(x.v ?? !open, true, 'tasks');
  else if (type === 'test') hearingTest();
  else if (type === 'talk') startVoice(x?.woken);
  else if (type === 'level') onLevel(x);
  else if (type === 'text') onText(x.text);
  else if (type === 'voiceError') { if (voice) fail('The speech engine stopped. Try once more.'); }
  else if (type === 'looking') { if (voice?.stage === 'think') { $('vText').textContent = 'Looking at your screen'; mirrorOut(); } }
  else if (type === 'type') startType();
  else if (type === 'typed') { if (x === null) endType(''); else sendTyped(x); }
  else if (type === 'typeAway') endType(String(x || '')); // you clicked somewhere else: what you had is kept for next time
  else if (type === 'blur') { if (typing && !out) endType(tBox.value); if (open && !input.value.trim()) setOpen(false); }
  else if (type === 'look') { aim = x; look(); const n = Math.hypot(...x) < 420; $('look').style.transform = n ? `translate(${Math.max(-3, Math.min(3, x[0] / 60))}px,${Math.max(-2, Math.min(3, x[1] / 60))}px)` : ''; }
});
setInterval(() => draw(), 10000);
document.fonts.ready.then(() => { draw(true); nudge.send('ready'); });
