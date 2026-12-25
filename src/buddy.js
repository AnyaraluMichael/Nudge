// The avatar on your screen. He lives on a grid of chunky pixels: every pose is drawn, never tilted or stretched.
import { icon } from './icons.js';
import { image, walk, FX } from './sprite.js';
const $ = (id) => document.getElementById(id), me = $('me'), shade = $('shade'), dustC = $('dust'), box = $('say'), calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a, b) => Math.max(a, Math.min(Math.max(a, b), v));
let W = innerWidth, H = innerHeight, Z = 5, sizing = 1, t = 0, scene = null, own = null, ownT, hop0 = 0, notch = { x: W / 2, y: 0 }, level = 0;
const b = { on: false, x: W / 2, y: H * .7, z: 0, vz: 0, d: 0, want: 0, turnT: 0, spin: 0, spinT: 0, mode: 'idle', frame: 0, ft: 0, wave: 0, crouch: 0, blink: 2, shut: 0, vx: 0, dust: [], to: null, then: null, hero: 0, heroic: false, leaving: 0, stroll: false, strollT: 3, dance: 0, hand: null, nap: null, yawn: 0 };
const fall = () => 2500 * (b.heroic || b.leaving ? Math.max(Z / 6, H / 1080) : Z / 6); // a long drop takes the same time however small he is
const fall1 = () => 2500 * Math.max(Z / 6, H / 1080);
let K = 1; const bubbleSize = (v) => { if (v) { K = v; box.style.setProperty('--k', v); } };
const k = () => Z / 6; // everything was tuned at 6 screen pixels to one of his
function measure() { W = innerWidth; H = innerHeight; const r = devicePixelRatio; Z = Math.max(2, Math.round(6 * Math.min(H * r / 1016, W * r / 1920) * sizing)) / r; for (const [c, w, h] of [[me, 46, 50], [shade, 26, 4], [dustC, 60, 14]]) { c.style.width = w * Z + 'px'; c.style.height = h * Z + 'px'; } b.x = clamp(b.x, 13 * Z, W - 13 * Z); b.y = clamp(b.y, 38 * Z, H - Z * 2); last = ''; }

/* ---------- moving ---------- */
const face = (d) => { b.want = d; }, dirTo = (X, Y) => (Math.round(Math.atan2(X - b.x, (Y - b.y) * 1.25) / (Math.PI / 4)) + 8) % 8;
function go(X, Y, then) { X = clamp(X, 14 * Z, W - 14 * Z); Y = clamp(Y, 40 * Z, H - 3 * Z); b.then = null; b.hero = 0; if (b.mode === 'air' || b.mode === 'held') { b.after = () => go(X, Y, then); return; } if (Math.hypot(X - b.x, Y - b.y) < 6) { b.mode = 'idle'; face(0); return then && then(); } b.to = [X, Y]; b.then = then || null; b.mode = 'turn'; face(dirTo(X, Y)); }
function hop(v, spin, then) { b.mode = 'air'; b.vz = v * k(); b.spin = calm.matches ? 0 : spin || 0; b.spinT = 0; b.then = then || null; }
const puff = () => { if (!calm.matches) for (let i = 0; i < 8; i++) b.dust.push({ x: 30 + (i - 3.5) * 1.2, y: 11, vx: (i - 3.5) * 7, vy: -5 - ((i * 7) % 4) * 2.6, l: 0, gx: b.x, gy: b.y }); };
const HERO = 1.3, blast = () => { if (!calm.matches) for (let i = 0; i < 14; i++) { const s = i % 2 ? 1 : -1; b.dust.push({ x: 30 + s * 6, y: 12 - (i % 3), vx: s * (30 + (i * 13) % 46), vy: -2 - (i % 4) * 5, l: -.12 * ((i * 5) % 3) / 2, gx: b.x, gy: b.y }); } }; // the ground takes the hit
const after = () => { const f = b.then || b.after; b.then = b.after = null; if (f) f(); else face(0); };
/* ---------- a life of his own: he ambles about, and after five quiet minutes he takes a nap ---------- */
let free = true, near = false, usedAt = performance.now(), quiet = 3e5; const rnd = (a, c) => a + Math.random() * (c - a);
const used = () => { usedAt = performance.now(); if (b.nap) { b.nap = null; b.crouch = .16; } };
const calmNow = () => b.mode === 'idle' && !b.leaving && !b.hero && !b.spin && !(b.crouch > 0) && !(b.wave > 0) && b.dance <= 0 && !press && !own && (!scene || scene.k === 'timer' || scene.k === 'job');
function amble() {
  const L = 18 * Z, R = W - 18 * Z, T = 52 * Z, B = H - 5 * Z, fx = b.x < W / 2 ? 0 : 1, fy = b.y < H / 2 ? 0 : 1, r = Math.random(); let x, y;
  if (r < .25) { x = fx ? L : R; y = fy ? T : B; } // right across, corner to corner
  else if (r < .5) { const side = Math.random() < .5; x = (side ? fx : 1 - fx) ? R : L; y = (side ? 1 - fy : fy) ? B : T; } // along an edge to the next corner
  else if (r < .7) { x = rnd(L, R); y = B; } else { x = clamp(b.x + rnd(-.4, .4) * W, L, R); y = clamp(b.y + rnd(-.4, .4) * H, T, B); }
  if (Math.hypot(x - b.x, y - b.y) < 30 * Z) x = b.x < W / 2 ? rnd(W * .6, R) : rnd(L, W * .4);
  go(x, y, () => { b.stroll = false; b.strollT = rnd(3, 12); face(0); const q = Math.random(); if (q < .1) b.spin = 8; else if (q < .2) hop(480, 0); else if (q < .28) b.wave = 1.6; }); b.stroll = true;
}
function own_life(dt) {
  if (b.nap) { b.nap.t += dt; if (b.nap.t > b.nap.len) { b.nap = null; b.crouch = .16; b.yawn = 1.5; usedAt = performance.now(); b.strollT = 2.2; } return; }
  if (b.yawn > 0) { b.yawn -= dt; return; } if (!calmNow()) { if (scene && scene.k !== 'timer' && scene.k !== 'job') b.strollT = Math.max(b.strollT, 8); return; }
  if (performance.now() - usedAt > quiet) { b.stroll = false; if (b.x < 23 * Z || b.x > W - 23 * Z) return go(clamp(b.x, 25 * Z, W - 25 * Z), b.y); const side = b.x > W / 2 ? 1 : -1; b.nap = { t: -.5, len: rnd(30, 60), side }; face(side > 0 ? 7 : 1); return; }
  if (free && !near && !calm.matches && (b.strollT -= dt) < 0) amble();
}
function step(dt) {
  t += dt; if (called > 0) called -= dt; b.blink -= dt; if (b.blink < 0) { b.blink = 1.8 + Math.random() * 2.6; b.shut = .13; } b.shut -= dt; b.wave = Math.max(0, b.wave - dt); b.crouch = Math.max(0, b.crouch - dt); if (b.hero > 0 && (b.hero -= dt) <= 0) { b.hero = 0; if (b.mode === 'idle') after(); }
  for (const p of b.dust) { p.l += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - 3 * dt; p.vy += 10 * dt; } b.dust = b.dust.filter((p) => p.l < .42);
  if (b.spin > 0) { b.spinT -= dt; if (b.spinT <= 0) { b.spinT = .05; b.d = (b.d + 1) % 8; b.spin--; b.want = b.d; } }
  else if (b.d !== b.want) { b.turnT -= dt; if (b.turnT <= 0) { const n = (b.want - b.d + 8) % 8; b.d = (b.d + (n <= 4 ? 1 : 7)) % 8; b.turnT = .065; } }
  if (b.mode === 'turn' && b.d === b.want && !b.spin) { b.mode = 'walk'; b.ft = b.frame = 0; }
  if (b.mode === 'walk') { const dx = b.to[0] - b.x, dy = b.to[1] - b.y, L = Math.hypot(dx, dy), fast = b.stroll ? .8 : L > 260 || b.quick ? 1.6 : 1, v = Math.max(350 * k() * fast, b.stroll ? 0 : (fast > 1 ? 440 : 230) * W / 1920) * dt; b.quick = fast > 1 && L > 40; b.ft += dt * fast; if (b.ft > 1 / 18) { b.ft -= 1 / 18; b.frame = (b.frame + 1) % 8; } if (L <= v) { [b.x, b.y] = b.to; b.mode = 'idle'; b.quick = false; after(); } else { b.x += dx / L * v; b.y += dy / L * v; } }
  if (b.mode === 'air') { b.vz -= fall() * dt; b.z += b.vz * dt; if (b.leaving && b.y - b.z < notch.y + 4 * Z) return gone(); if (b.z <= 0 && b.vz < 0) { b.z = 0; b.mode = 'idle'; b.spin = 0; if (b.heroic) { b.heroic = false; b.hero = HERO; b.d = b.want = 0; puff(); blast(); nudge.send('av', 'landed'); } else { b.crouch = .2; b.want = 0; puff(); after(); } } }
  if (b.mode === 'held') { const [hx, hy] = b.hand, px = b.x, e = 1 - Math.exp(-dt * 24); b.x += (hx - b.x) * e; b.y += (hy + 32 * Z + b.z - b.y) * e; b.vx += ((b.x - px) / dt - b.vx) * (1 - Math.exp(-dt * 9)); const v = b.vx / k(); face(v > 420 ? 2 : v > 110 ? 1 : v < -420 ? 6 : v < -110 ? 7 : 0); }
  own_life(dt);
  if (b.mode === 'idle' && !b.leaving && !b.hero) {
    if (scene?.k === 'alert') { b.stroll = false; if (b.wave < .3) b.wave = 1.2; }
    if (b.dance > 0) { b.dance -= dt; hop(420, 8, () => {}); }
  }
}
function pose() {
  const d = b.d, f = Math.floor(t * 8), leg = (x, l) => ({ f: x, l });
  if (b.mode === 'walk') return walk(d, b.frame);
  if (b.mode === 'held') { const s = Math.round(clamp(-b.vx / k() / 260, -3, 3) * (FX[d] >= 0 ? 1 : -1)), q = f % 2 ? 1 : -1; return { d, L: leg(s + q, 1), R: leg(s - q, 1), l: { f: 0, o: 4, u: f % 2 ? 5 : 4 }, r: { f: 0, o: 4, u: f % 2 ? 4 : 5 }, dy: 0, hy: f % 4 < 2 ? 0 : 1 }; }
  if (b.mode === 'air') { const u = b.vz < 0 ? 6 : 2; return { d, L: leg(1, b.vz > 0 ? 2 : 1), R: leg(-1, b.vz > 0 ? 1 : 2), l: { f: 0, o: 4, u }, r: { f: 0, o: 4, u }, dy: 0, hy: b.vz < 0 ? -1 : 0 }; }
  if (b.hero > 0) { const h = HERO - b.hero; // palm down, holds it, looks up at you, rises
    if (h < 1.05) return { d: 0, hero: 1, hy: h < .08 ? 5 : h < .5 ? 4 : 3, shut: h < .5 ? 1 : 0 }; return { d: 0, L: leg(0, 0), R: leg(0, 0), l: { f: 0, o: 3, u: 3 }, r: { f: 0, o: 2, u: 1 }, dy: h < 1.17 ? 4 : 2, hy: h < 1.17 ? 5 : 2 }; }
  const L = leg(0, 0), R = leg(0, 0); if (b.nap) { const n = b.nap.t; if (n < 0) return { d, L, R, l: { f: 0 }, r: { f: 0 }, dy: n < -.25 ? 0 : 3, hy: n < -.25 ? 1 : 4, shut: 1 }; return { nap: b.nap.side, up: n % 3 > 1.6 ? 1 : 0, z: calm.matches ? 3 : Math.floor(n / .8) % 5 > 2 ? 3 : Math.floor(n / .8) % 5 }; }
  if (b.yawn > 0 && !(b.crouch > 0)) return { d, L, R, l: { f: 0, u: b.yawn > .4 ? 13 : 5, o: 3 }, r: { f: 0, u: b.yawn > .4 ? 13 : 5, o: 3 }, dy: 0, hy: 0, shut: b.yawn > .35 ? 1 : 0 }; // up, and a good stretch
  if (b.crouch > 0) { const c = b.crouch > .07; return { d, L, R, l: { f: 0, o: 3, u: 2 }, r: { f: 0, o: 3, u: 2 }, dy: c ? 3 : 1, hy: c ? 4 : 1 }; }
  const listen = scene?.k === 'voice', p = { d, L, R, l: { f: 0 }, r: { f: 0 }, dy: 0, hy: 0, shut: b.shut > 0 ? 1 : 0 };
  if (b.wave > 0 && d === 0) p.l = { f: 0, u: 14, o: Math.floor(t * 7) % 2 ? 7 : 4 }; else if (listen && d === 0) p.l = { f: 0, u: 9, o: 1 }; return p; // hand to his ear
}

/* ---------- drawing ---------- */
let called = 0, ear = { state: 'off' }, earLevel = 0; // the light by his ear
let last = '', lastPos = '', hitT = 0, saidT = 0, lastHit = '', music = false; const cx = me.getContext('2d'), sx = shade.getContext('2d'), dx = dustC.getContext('2d'); const snap = (v) => Math.round(v * devicePixelRatio) / devicePixelRatio;
sx.fillStyle = '#0a0f1e'; [[3, 0, 20], [1, 1, 24], [1, 2, 24], [3, 3, 20]].forEach(([x, y, w]) => sx.fillRect(x, y, w, 1));
function lamp() { const e = $('ear'), s = scene?.k === 'voice' ? 'live' : ear.state; if (e.dataset.s !== s) e.dataset.s = s; e.style.translate = `${snap(b.x - (b.nap ? 20 : 13) * Z - 5)}px ${snap(b.y - b.z - 21 * Z)}px`; const m = $('mark'); m.classList.toggle('on', called > 0); if (called > 0) m.style.translate = `${snap(b.x - m.offsetWidth / 2)}px ${snap(b.y - b.z - 36 * Z - m.offsetHeight)}px`; }
function draw() {
  lamp();
  const p = pose(), key = JSON.stringify(p); if (key !== last) { last = key; cx.clearRect(0, 0, 46, 50); cx.putImageData(image(p), 0, 0); }
  const X = snap(b.x - 23 * Z), Y = snap(b.y - b.z - 44 * Z), wide = b.nap && b.nap.t > 0 ? 1.5 : 1, pos = X + ',' + Y + ',' + Z + ',' + Math.round(b.z) + wide; if (pos !== lastPos) { lastPos = pos; me.style.transform = `translate(${X}px,${Y}px)`; const q = clamp(1 - b.z / (700 * k()), .35, 1) * wide; shade.style.transform = `translate(${snap(b.x - 13 * Z * q)}px,${snap(b.y - 2 * Z)}px) scale(${q},1)`; seat(); }
  if (b.dust.length || dustC.dataset.on) { dx.clearRect(0, 0, 60, 14); dustC.dataset.on = b.dust.length ? 1 : ''; for (const q of b.dust) { dx.fillStyle = `rgba(255,255,255,${.85 * (1 - q.l / .42)})`; const s = q.l < .2 ? 2 : 1; dx.fillRect(Math.round(q.x), Math.round(q.y) - 1, s, s); } if (b.dust[0]) dustC.style.transform = `translate(${snap(b.dust[0].gx - 30 * Z)}px,${snap(b.dust[0].gy - 11 * Z)}px)`; }
  const now = performance.now(); if (now - hitT > 80) { hitT = now; const l = [b.nap ? [b.x - 19 * Z, b.y - 32 * Z, 38 * Z, 33 * Z] : [b.x - 11 * Z, b.y - b.z - 34 * Z, 22 * Z, 35 * Z]]; if (box.classList.contains('on')) l.push([bx, by, box.offsetWidth * K, box.offsetHeight * K]); const s = JSON.stringify(l.map((r) => r.map(Math.round))); if (s !== lastHit || now - saidT > 1000) { lastHit = s; saidT = now; nudge.send('av', 'hits', JSON.parse(s)); } }
}
let lastT = 0, loopT = 0, raf = 0; const busy = () => b.mode !== 'idle' || b.d !== b.want || b.spin || b.crouch > 0 || b.hero > 0 || b.dust.length || b.wave > 0 || b.dance > 0;
function loop() { raf = 0; if (!b.on) return; const n = performance.now(); let e = Math.min(.12, (n - lastT) / 1000); lastT = n; while (e > 0 && b.on) { step(Math.min(e, 1 / 120)); e -= 1 / 120; } if (!b.on) return; draw(); next(); }
function next() { clearTimeout(loopT); if (busy()) { if (!raf) raf = requestAnimationFrame(loop); } else loopT = setTimeout(loop, 110); } // at rest he costs almost nothing
const wake = () => { if (b.on && !raf) { clearTimeout(loopT); lastT = Math.max(lastT, performance.now() - 20); raf = requestAnimationFrame(loop); } };

/* ---------- his bubble: whatever the island would have shown ---------- */
let bx = 0, by = 0, shown = '', typeOn = false; $('bars').hidden = false;
function seat() { // beside his head, on whichever side has room
  if (!box.classList.contains('on')) return; const uw = box.offsetWidth, uh = box.offsetHeight, w = uw * K, h = uh * K, timer = box.classList.contains('timer'), up = b.wave > 0 || scene?.k === 'alert' || own ? 15 : 12, flip = b.x + up * Z + w > W - 8; bx = snap(clamp(flip ? b.x - 12 * Z - w : b.x + up * Z, 8, W - w - 8)); by = snap(clamp(b.y - b.z - (timer ? 32 : 30) * Z - h + 10 * Z * .4, 8, H - h - 8)); box.classList.toggle('flip', flip); box.style.translate = `${flip ? bx + w - uw : bx}px ${by + h - uh}px`; // it grows from the corner beside him
}
function bubble() {
  const s = b.leaving || b.mode === 'held' ? null : scene?.k ? scene : own, key = s ? JSON.stringify(s) : ''; if (key === shown) return; const was = shown; shown = key; box.classList.toggle('on', !!s); if (!s) { if (scene?.k !== 'type') typeBox(null); return; } typeBox(s, typeOn); typeOn = s.k === 'type';
  box.classList.toggle('timer', s.k === 'timer'); $('head').textContent = s.head || ''; $('side').textContent = s.side || ''; $('text').textContent = s.say || '';
  $('items').replaceChildren(...(s.items || []).map((i) => { const li = document.createElement('li'); if (i.b) { const e = document.createElement('b'); e.textContent = i.b; li.append(e); } if (i.s) { const e = document.createElement('span'); e.textContent = i.s; if (i.plain) e.className = 'plain'; li.append(e); } return li; }));
  if (s.k === 'voice') { if (!$('bars').children.length) $('bars').innerHTML = '<i></i>'.repeat(14); } else $('bars').replaceChildren();
  $('btns').replaceChildren(...(s.btns || []).map((q) => { const e = document.createElement('button'); e.textContent = q.label; if (q.main) e.className = 'main'; e.onclick = () => { if (q.id === 'done') { hop(760, 8); wake(); } nudge.send('av', 'press', q.id); }; return e; }));
  seat(); if (!was) lastHit = '';
}
/* ---------- typing to him, in his bubble ---------- */
const ask = $('ask'), field = $('box'); let words = '', past = [], pick = 0; const full = () => ask.classList.toggle('blank', !field.value.trim());
$('up').outerHTML = icon('add');
ask.onsubmit = (e) => { e.preventDefault(); const v = field.value.trim(); if (v) { words = ''; nudge.send('av', 'typed', v); } }; field.oninput = () => { words = field.value; full(); };
field.onkeydown = (e) => { if (e.key === 'Escape') { words = ''; nudge.send('av', 'typed', null); } if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return; e.preventDefault(); pick = clamp(pick + (e.key === 'ArrowUp' ? -1 : 1), 0, past.length); field.value = words = past[pick] || ''; full(); field.setSelectionRange(600, 600); };
function typeBox(s, was) { const on = s?.k === 'type'; ask.hidden = !on; box.classList.toggle('type', on); if (!on) return; if (!was) { words = s.draft || ''; past = s.past || []; pick = past.length; } field.value = words; full(); field.focus({ preventScroll: true }); }
function tellYou(head, ms = 3200) { clearTimeout(ownT); own = { head }; bubble(); ownT = setTimeout(() => { own = null; bubble(); }, ms); }
box.onmouseenter = () => nudge.send('av', 'hover', true); box.onmouseleave = () => nudge.send('av', 'hover', false);

/* ---------- coming and going ---------- */
function gone() { b.on = false; b.leaving = 0; own = null; for (const c of [me, shade, dustC, $('ear')]) c.style.visibility = 'hidden'; $('mark').classList.remove('on'); box.classList.remove('on'); shown = ''; nudge.send('av', 'home'); }
function leave(n) { notch = n; b.stroll = false; b.dance = 0; own = null; const up = () => { b.leaving = 1; bubble(); face(4); setTimeout(() => { if (!b.on) return; b.crouch = .16; wake(); setTimeout(() => { if (!b.on) return; b.crouch = 0; puff(); hop(Math.sqrt(2 * fall() * Math.max(200, b.y - notch.y + 60 * k())) / k(), 40); wake(); }, 150); }, 330); }; b.nap = null; b.yawn = 0; const under = Math.min(H - 4 * Z, notch.y + 90 * Z); b.y - notch.y < 46 * Z || Math.abs(b.x - n.x) > 4 * Z || b.y > under + 40 * Z ? go(n.x, clamp(b.y, notch.y + 60 * Z, under), up) : up(); wake(); }
function command(c) {
  const a = c.do; used(); b.stroll = false; b.yawn = 0; b.dance = 0; b.strollT = ['go', 'here', 'aside', 'top'].includes(a) ? 45 : 10; // told where to be, he stays there a while
  if (a === 'greet') { b.wave = 2; b.strollT = 9; tellYou('Where do you need me?'); } else if (a === 'go') go(c.x == null ? b.x : 0 + W * (.09 + .82 * c.x), c.y == null ? b.y : c.y === 0 ? 46 * Z : c.y === 1 ? H - 6 * Z : H * .6);
  else if (a === 'here') { const [x, y] = c.at, left = x > W - 40 * Z; if (c.fresh) { b.x = clamp(x - (left ? 1 : -1) * 0, 14 * Z, W - 14 * Z); b.y = clamp(y + 16 * Z, 40 * Z, H - 3 * Z); b.z = b.y + 20 * Z; hop(0, 16, () => go(x - 22 * Z, y + 16 * Z)); } else go(b.x < x || left ? x - 22 * Z : x + 22 * Z, y + 16 * Z); }
  else if (a === 'aside') { const p = b.x < W / 2; go(p ? 0 : W, H - 6 * Z); } else if (a === 'stroll') { free = true; b.strollT = .2; } else if (a === 'top') { notch = { x: c.at[0], y: c.at[1] }; go(notch.x, notch.y + 52 * Z); } else if (a === 'drop') { b.then = b.after = null; b.to = null; if (b.mode !== 'air') { b.mode = 'idle'; face(0); b.crouch = .2; setTimeout(() => { if (!b.on || b.leaving || b.mode !== 'idle') return; b.crouch = 0; puff(); const up = b.y + 70 * Z, low = b.y < H * .6 ? H * .82 - b.y : 0; b.y += low; b.z += low; hop(Math.sqrt(2 * fall1() * up) / k(), 16, () => face(0)); b.heroic = true; wake(); }, 190); } } else if (a === 'nap') { usedAt = -1e9; b.strollT = 9; } else if (a === 'stay') { free = false; if (b.mode === 'walk' || b.mode === 'turn') { b.mode = 'idle'; b.then = null; } face(0); }
  else if (a === 'spin') { b.spin = calm.matches ? 0 : 16; b.spinT = 0; } else if (a === 'jump') hop(900, 0); else if (a === 'dance') b.dance = .03 * 120; else if (a === 'wave') { face(0); b.wave = 2.4; } else if (a === 'fit') measure(); wake();
}
nudge.on((type, x) => {
  if (type === 'typeEnd') { if (scene?.k === 'type') nudge.send('av', 'typeAway', words); return; } if (type === 'focus') { field.focus({ preventScroll: true }); return; }
  if (type === 'ping') { nudge.send('av', 'pong', { x: b.to && b.mode === 'walk' ? b.to[0] : b.x, y: b.to && b.mode === 'walk' ? b.to[1] : b.y, held: !!press, leaving: !!b.leaving }); if (b.on) { lastHit = ''; wake(); } return; }
  if (type === 'stand') { bubbleSize(x.k); sizing = x.size; notch = x.from; Object.assign(b, { on: true, x: x.at[0], y: x.at[1], z: 0, d: 0, want: 0, mode: 'idle', strollT: 10 }); measure(); for (const c of [me, shade, dustC, $('ear')]) c.style.visibility = 'visible'; lastT = performance.now(); last = lastPos = lastHit = ''; draw(); bubble(); wake(); return; }
  if (type === 'enter') { bubbleSize(x.k); sizing = x.size; notch = x.from; measure(); Object.assign(b, { on: true, x: clamp(notch.x, 14 * Z, W - 14 * Z), d: 0, want: 0, leaving: 0, stroll: false, dance: 0, wave: 0, crouch: 0, hero: 0, heroic: true, dust: [], after: null, nap: null, yawn: 0, strollT: 12 }); used(); b.y = clamp(Math.max(H * .7, notch.y + 70 * Z), 40 * Z, H - 4 * Z); b.z = b.y - notch.y - 14 * Z; for (const c of [me, shade, dustC, $('ear')]) c.style.visibility = 'visible'; lastT = performance.now(); last = lastPos = lastHit = ''; hop(0, 16, () => { face(0); if (x.then) command(x.then); }); draw(); bubble(); wake(); }
  else if (type === 'leave') leave(x); else if (type === 'do') command(x); else if (type === 'free') free = x; else if (type === 'near') { near = x; if (x && b.stroll && (b.mode === 'walk' || b.mode === 'turn')) { b.mode = 'idle'; b.then = null; b.stroll = false; face(0); } b.strollT = Math.max(b.strollT, 4); wake(); } else if (type === 'size') { sizing = x; measure(); wake(); }
  else if (type === 'share') { bubbleSize(x); seat(); } else if (type === 'moved') { b.x += x.dx; b.y += x.dy; notch = { x: notch.x + x.dx, y: notch.y + x.dy }; if (b.hand) b.hand = [b.hand[0] + x.dx, b.hand[1] + x.dy]; wake(); } else if (type === 'hand') { if (press?.on) { b.hand = x; wake(); } }
  else if (type === 'ear') { const was = ear; ear = x; me.title = x.title || ''; if (x.state === 'bad' && was.why !== x.why && b.on && !scene) { clearTimeout(ownT); own = { head: 'I can’t hear you', say: x.why, btns: [{ id: 'micSettings', label: 'Microphone settings', main: true }] }; bubble(); ownT = setTimeout(() => { own = null; bubble(); }, 12000); } lamp(); wake(); }
  else if (type === 'sound') $('ear').style.setProperty('--l', x);
  else if (type === 'level') { const l = [...$('bars').children]; l.forEach((i, n) => { i.style.transform = `scaleY(${.16 + .84 * (x[x.length - l.length + n] || 0)})`; }); }
  else if (type === 'scene') {
    const was = scene; music = !!x?.music; scene = x?.k ? x : null; if (scene) { if (scene.k !== 'timer' && scene.k !== 'job') { used(); b.yawn = 0; if (b.stroll && (b.mode === 'walk' || b.mode === 'turn')) { b.mode = 'idle'; b.then = null; } b.stroll = false; } if (b.mode === 'idle' && !b.hero) face(0); if (scene.k !== 'timer') { clearTimeout(ownT); own = null; } }
    if (scene?.k === 'voice' && was?.k !== 'voice' && b.on && !b.leaving) { // he heard his name: stop, look at you, jump
      if (b.mode === 'walk' || b.mode === 'turn') { b.mode = 'idle'; b.then = b.after = null; b.quick = false; face(0); } if (scene.woken) { called = 1; if (b.mode === 'idle' && !b.hero && !calm.matches) hop(430, 0); }
    }
    me.classList.toggle('hearing', scene?.k === 'voice');
    if (scene?.k === 'alert' && was?.id !== scene.id && b.on && !b.leaving && scene.at) { const [mx, my] = scene.at; if (mx > 0 && mx < W && my > 0 && my < H && Math.hypot(mx - b.x, my - b.y) > 90 * Z) go(b.x < mx ? mx - 34 * Z : mx + 34 * Z, Math.max(my + 20 * Z, 70 * Z)); else if (!b.hero && b.mode === 'idle') hop(500, 0); }
    bubble(); wake();
  }
});
/* ---------- pick him up, put him down where you want him ---------- */
let press = null;
me.onpointerdown = (e) => { if (e.button || b.leaving) return; me.setPointerCapture(e.pointerId); used(); b.yawn = 0; press = { x: e.clientX, y: e.clientY, on: false, loose: 0 }; nudge.send('av', 'hold', true); };
me.onpointermove = (e) => { if (!press) return; if (!(e.buttons & 1)) { if (++press.loose > 2) letGo(e); return; } press.loose = 0; if (!press.on && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 5) { press.on = true; b.stroll = false; b.dance = 0; b.then = b.after = null; b.spin = 0; b.hero = 0; b.heroic = false; b.mode = 'held'; b.vx = 0; b.z = Math.max(b.z, 9 * Z); me.classList.add('held'); bubble(); } if (press.on) { b.hand = [e.clientX, e.clientY]; wake(); } };
const letGo = (e) => { if (!press) return; const p = press; press = null; b.strollT = p.on ? 45 : 10; me.classList.remove('held'); nudge.send('av', 'hold', false); if (!p.on) { if (e.type === 'pointerup') nudge.send('av', 'talk'); return; } b.x = clamp(b.x, 14 * Z, W - 14 * Z); const feet = b.y - b.z; b.y = clamp(b.y, 40 * Z, H - 3 * Z); b.z = Math.max(0, b.y - feet); if (Math.abs(e.clientX - notch.x) < 130 && e.clientY < notch.y + 60) { b.mode = 'idle'; b.z = 0; nudge.send('av', 'back'); } else hop(0, 0); bubble(); wake(); };
me.onpointerup = letGo; me.onpointercancel = letGo; addEventListener('contextmenu', (e) => { e.preventDefault(); nudge.send('av', 'menu'); }); addEventListener('resize', () => { measure(); wake(); });
window.__b = b; window.__why = () => ({ mode: b.mode, near, free, nap: b.nap?.t, own: own?.head, scene: scene?.k || null, head: scene?.head, spin: b.spin, wave: b.wave, crouch: b.crouch, yawn: b.yawn, press: !!press, idle: Math.round(performance.now() - usedAt), quiet, x: Math.round(b.x), W }); window.__life = { quiet: (v) => { quiet = v; }, used }; measure(); nudge.send('av', 'ready');
