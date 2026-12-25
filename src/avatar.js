// The avatar's own window: a see-through sheet over the screen he is on. Clicks pass through everything but him and his bubble.
const { BrowserWindow, screen } = require('electron'), path = require('path'), os = require('os');
let wasOver = false, win = null, box = null, out = false, ready = false, queue = [], hits = [], holding = false, through = true, pollT, api, scene = null, ear = { state: 'off' }, full = false, hidden = false;
const say = (type, x) => { if (win && !win.isDestroyed() && ready) win.webContents.send('nudge', type, x); else queue.push([type, x]); };
const rel = (p) => ({ x: p.x - box.x, y: p.y - box.y });
function make() {
  if (win && !win.isDestroyed()) return; ready = false; queue = [];
  win = new BrowserWindow({ ...box, show: false, frame: false, transparent: true, backgroundColor: '#00000000', resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false, focusable: false, skipTaskbar: true, hasShadow: false, thickFrame: false, alwaysOnTop: true, title: 'Guru avatar', ...(process.platform === 'win32' ? { type: 'toolbar' } : {}), webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false, spellcheck: false } });
  win.setIgnoreMouseEvents(true); through = true; win.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); win.webContents.on('will-navigate', (e) => e.preventDefault());
  const mine = win; mine.webContents.on('render-process-gone', () => { if (win === mine) rebuild(); });
  win.on('blur', () => { if (keys) say('typeEnd'); }); win.on('close', (e) => { if (!api.quitting()) e.preventDefault(); }); win.loadFile(path.join(__dirname, 'buddy.html'));
}
let keys = false; // his window never takes the keyboard, except while you type to him; afterwards it goes back to the app you were in
function focus(v) { if (!win || win.isDestroyed()) return; if (v) { if (full || hidden) return api.tell('typeAway', ''); win.setFocusable(true); win.setSkipTaskbar(true); front(); win.focus(); win.webContents.focus(); keys = true; say('focus'); } else if (keys) { keys = false; if (win.isFocused()) win.blur(); win.setFocusable(false); win.setSkipTaskbar(true); front(); } }
let spot = null, falls = [], overT = 0;
function rebuild() { // his window stopped or crashed: a new one, standing where he stood. If it keeps happening he goes back in rather than leaving you without an island
  const w = win, n = Date.now(); win = null; hits = []; holding = false; falls = falls.filter((t) => n - t < 3e5); falls.push(n);
  try { const id = w?.webContents.getOSProcessId(); if (id) process.kill(id, 'SIGKILL'); } catch {} w?.destroy(); if (!out) return; if (falls.length > 3 || !spot || spot.leaving) return from.home();
  make(); say('stand', { at: [spot.x, spot.y], from: rel(api.notch()), size: size(), k: api.share(near({ x: box.x + box.width / 2, y: box.y + box.height / 2 }).bounds) }); say('free', api.settings().roam !== false); wasOver = false; say('ear', ear); if (scene) say('scene', scene); setTimeout(() => out && front(), 250);
}
const front = () => { if (win && !win.isDestroyed() && !full && !hidden) { if (!win.isVisible()) { win.showInactive(); sure = 0; } win.setAlwaysOnTop(true, 'screen-saver'); win.moveTop(); } };
const place = (d) => { say('share', api.share(d.bounds)); box = sheet(d); if (fullAt !== null) setTimeout(cover, 50); if (win && !win.isDestroyed()) { win.setBounds(box); const b = win.getBounds(); if (b.width !== box.width || b.height !== box.height) win.setBounds(box); } }; // twice: moving to a monitor with another scale resizes it once
const near = (p) => screen.getDisplayNearestPoint({ x: Math.round(p.x), y: Math.round(p.y) }), same = (d) => d.workArea.x === box.x && d.workArea.y === box.y;
let sure = 0, lastHand = '';
function grip(v) { const n = Date.now(); if (v !== through || n - sure > 500) { through = v; sure = n; win.setIgnoreMouseEvents(v); } } // said again now and then, in case Windows forgot
let pollAt = 0;
function poll() { clearTimeout(pollT); if (!out) return; try { follow(); } catch (e) { console.error('avatar poll', e); } pollAt = Date.now(); pollT = setTimeout(poll, holding ? 12 : 30); } // whatever happens, it looks again
function follow() {
  if (win && !win.isDestroyed() && win.isVisible()) {
    const c = screen.getCursorScreenPoint();
    if (holding) { // carried: he goes wherever the mouse goes, onto another monitor too
      const d = near(c); if (!same(d)) { const o = box; place(d); say('moved', { dx: o.x - box.x, dy: o.y - box.y }); lastHand = ''; }
      const h = c.x + ',' + c.y; if (h !== lastHand) { const first = !lastHand; lastHand = h; if (!first || !same(d)) say('hand', [c.x - box.x, c.y - box.y]); }
    } else lastHand = '';
    const p = rel(c), over = hits.some((h) => p.x >= h[0] && p.x <= h[0] + h[2] && p.y >= h[1] && p.y <= h[1] + h[3]); grip(!(holding || over));
    if (over !== wasOver) { wasOver = over; say('near', over); } // he stops for your mouse, so you can catch him
    if (over && !holding && !api.busy() && !full && !hidden && Date.now() - overT > 400) { overT = Date.now(); win.moveTop(); } // your mouse is on him: nothing else may lie in between
  }
}
let fullAt = null, fullT, hides = [];
function cover() { // only when it is on his own monitor, and never back and forth: if he keeps being sent away, the check is wrong and he stays
  const n = Date.now(); hides = hides.filter((t) => n - t < 60000); const v = out && fullAt !== null && near({ x: box.x + box.width / 2, y: box.y + box.height / 2 }).id === fullAt && (full || hides.length < 3); if (v === full) return; full = v; if (v) hides.push(n); if (!out) return;
  if (v) win?.hide(); else front(); api.tell('avatar', { v: v ? 'in' : 'out', quick: true });
}
// a sliver short of the whole screen, so Windows never takes his window for a full-screen app
const sheet = (d) => { const a = d.workArea, b = d.bounds; return { ...a, height: a.height - (a.width >= b.width && a.height >= b.height ? 2 : 0) }; };
const size = () => ({ tiny: .34, small: .5, normal: .67, big: 1 }[api.settings().avatarSize] || .5);
function enter(then) { // the notch melts first, then he drops out of it
  if (out) return then && say('do', then); const n = api.notch(), d = screen.getDisplayNearestPoint({ x: Math.round(n.x), y: Math.round(n.y) }); out = true; hidden = false; full = false; box = sheet(d); if (fullAt !== null) setTimeout(cover, 2500); make(); win.setBounds(box);
  api.tell('avatar', { v: 'out' }); setTimeout(() => { if (!out) return; front(); say('enter', { from: rel(n), size: size(), k: api.share(d.bounds), then }); say('free', api.settings().roam !== false); say('ear', ear); if (scene) say('scene', scene); poll(); }, 330);
}
const home = () => rel(api.notch());
function act(c) {
  if (c.do === 'out') return enter({ do: 'greet' }); if (c.do === 'in') { if (!out) return; const d = near(api.notch()); if (same(d)) return say('leave', home()); place(d); say('do', { do: 'here', fresh: true, at: [home().x, box.height * .5] }); return setTimeout(() => out && say('leave', home()), 1300); } // back to the notch's own monitor first
  if (c.do === 'free') return say('free', c.v);
  if (c.do === 'top') { const n = api.topCentre(out ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : null); if (out) say('do', { do: 'top', at: [n.x - box.x, n.y - box.y] }); return; } // the island's place moves too, on the monitor he is on
  if (c.do === 'drop' && !out) return enter({ do: 'greet' }); if (c.do === 'stay' || c.do === 'stroll') api.roam(c.do === 'stroll');
  let x = { ...c };
  if (c.do === 'here') { const p = screen.getCursorScreenPoint(), d = screen.getDisplayNearestPoint(p); if (out && (d.workArea.x !== box.x || d.workArea.y !== box.y)) { place(d); x.fresh = true; } else if (!out) box = sheet(d); x.at = [p.x - box.x, p.y - box.y]; }
  if (c.do === 'other') { if (!out) return enter({ do: 'greet' }); const l = screen.getAllDisplays(), n = l[c.to] || l[(l.findIndex(same) + 1) % l.length]; if (same(n)) return; place(n); return say('do', { do: 'here', fresh: true, at: [box.width / 2, box.height * .6] }); }
  if (!out) { if (c.do === 'here') { const n = api.notch(), nd = screen.getDisplayNearestPoint({ x: Math.round(n.x), y: Math.round(n.y) }).workArea; x.at = [x.at[0] + box.x - nd.x, x.at[1] + box.y - nd.y]; } return enter(x); } say('do', x);
}
let loose = 0;
const from = { // messages from his window
  ready() { ready = true; try { os.setPriority(win.webContents.getOSProcessId(), os.constants.priority.PRIORITY_ABOVE_NORMAL); } catch {} const q = queue; queue = []; q.forEach(([t, x]) => say(t, x)); }, hits(l) { hits = Array.isArray(l) ? l : []; }, hold(v) { holding = !!v; }, talk() { api.talk(); }, menu() { api.menu(); }, press(id) { id === 'micSettings' ? api.micSettings() : api.tell('press', id); }, hover(v) { api.tell('hovered', !!v); },
  pong(x) { api.pong(); if (!win || !x) return; spot = x; if (holding && !x.held) { if (++loose > 1) { loose = 0; holding = false; } } else loose = 0; },
  typed(t) { api.tell('typed', t === null ? null : String(t).slice(0, 600)); }, typeAway(t) { api.tell('typeAway', String(t || '').slice(0, 600)); },
  landed() { api.tell('thud'); }, back() { act({ do: 'in' }); },
  home() { out = false; full = false; hits = []; holding = false; clearTimeout(pollT); api.tell('avatar', { v: 'in' }); setTimeout(() => { if (!out && win && !win.isDestroyed()) win.hide(); }, 60); },
};
module.exports = {
  init(o) { api = o; if (process.env.GURU_TEST) globalThis.__guru = module.exports;
  },
  awake: () => out && ready && !!win && !win.isDestroyed() && win.isVisible() && !win.webContents.isLoading(), ping: () => say('ping'), rebuild,
  refresh() { if (!out) return; if (Date.now() - pollAt > 1500) poll(); if (!api.busy()) front(); },
  isOut: () => out, focus, where: () => near({ x: box.x + box.width / 2, y: box.y + box.height / 2 }), act, front, message(type, x) { if (Object.hasOwn(from, type)) from[type](x); },
  scene(x) { if (x?.k === 'alert' && box) x.at = x.id === scene?.id ? scene.at : Object.values(rel(screen.getCursorScreenPoint())); scene = x; if (out) say('scene', x); }, ear(x) { ear = x; if (out) say('ear', x); }, sound(x) { if (out) say('sound', x); }, level(x) { if (out) say('level', x); }, resize() { if (out) say('size', size()); },
  hide() { hidden = true; if (win && !win.isDestroyed()) win.hide(); }, show() { hidden = false; if (out) front(); },
  screens() { if (!out || !win || win.isDestroyed()) return; place(screen.getDisplayMatching(box)); say('do', { do: 'fit' }); },
  full(m) { fullAt = m.full ? near(screen.screenToDipPoint && m.x !== undefined ? screen.screenToDipPoint({ x: m.x, y: m.y }) : { x: m.x ?? box?.x ?? 0, y: m.y ?? box?.y ?? 0 }).id : null; clearTimeout(fullT); if (fullAt === null) cover(); else fullT = setTimeout(cover, 900); }, // a full-screen game or film: he keeps out of it, the island still shows what is due
  stop() { out = false; if (win && !win.isDestroyed()) win.destroy(); },
};
