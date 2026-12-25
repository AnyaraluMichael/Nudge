// The avatar's own window: a see-through sheet over the screen he is on. Clicks pass through everything but him and his bubble.
const { BrowserWindow, screen, powerMonitor } = require('electron'), path = require('path');
let win = null, box = null, out = false, ready = false, queue = [], hits = [], holding = false, through = true, pollT, api, away = false, scene = null, full = false, hidden = false;
const say = (type, x) => { if (win && !win.isDestroyed() && ready) win.webContents.send('nudge', type, x); else queue.push([type, x]); };
const rel = (p) => ({ x: p.x - box.x, y: p.y - box.y });
function make() {
  if (win && !win.isDestroyed()) return; ready = false; queue = [];
  win = new BrowserWindow({ ...box, show: false, frame: false, transparent: true, backgroundColor: '#00000000', resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false, focusable: false, skipTaskbar: true, hasShadow: false, thickFrame: false, alwaysOnTop: true, title: 'Guru avatar', ...(process.platform === 'win32' ? { type: 'toolbar' } : {}), webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false, spellcheck: false } });
  win.setIgnoreMouseEvents(true); through = true; win.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.on('render-process-gone', () => { const w = win; win = null; if (out) { out = false; api.tell('avatar', { v: 'in' }); } w?.destroy(); }); // he goes back in rather than leaving you without an island
  win.on('close', (e) => { if (!api.quitting()) e.preventDefault(); }); win.loadFile(path.join(__dirname, 'buddy.html'));
}
const front = () => { if (win && !win.isDestroyed() && !full && !hidden) { if (!win.isVisible()) win.showInactive(); win.setAlwaysOnTop(true, 'screen-saver'); win.moveTop(); } };
const place = (d) => { box = { ...d.workArea }; win && !win.isDestroyed() && win.setBounds(box); };
function poll() {
  clearTimeout(pollT); if (!out) return;
  if (win && !win.isDestroyed() && win.isVisible()) { const p = rel(screen.getCursorScreenPoint()), inside = holding || hits.some((h) => p.x >= h[0] && p.x <= h[0] + h[2] && p.y >= h[1] && p.y <= h[1] + h[3]); if (inside === through) { through = !inside; win.setIgnoreMouseEvents(through); } }
  pollT = setTimeout(poll, 30);
}
const size = () => ({ tiny: .34, small: .5, normal: .67, big: 1 }[api.settings().avatarSize] || .5);
function enter(then) { // the notch melts first, then he drops out of it
  if (out) return then && say('do', then); const n = api.notch(), d = screen.getDisplayNearestPoint({ x: Math.round(n.x), y: Math.round(n.y) }); out = true; hidden = false; box = { ...d.workArea }; make(); win.setBounds(box);
  api.tell('avatar', { v: 'out' }); setTimeout(() => { if (!out) return; front(); say('enter', { from: rel(n), size: size(), then }); if (scene) say('scene', scene); poll(); }, 330);
}
const home = () => rel(api.notch());
function act(c) {
  if (c.do === 'out') return enter({ do: 'greet' }); if (c.do === 'in') return out ? say('leave', home()) : null;
  let x = { ...c };
  if (c.do === 'here') { const p = screen.getCursorScreenPoint(), d = screen.getDisplayNearestPoint(p); if (out && (d.workArea.x !== box.x || d.workArea.y !== box.y)) { place(d); x.fresh = true; } else if (!out) box = { ...d.workArea }; x.at = [p.x - box.x, p.y - box.y]; }
  if (!out) { if (c.do === 'here') { const n = api.notch(), nd = screen.getDisplayNearestPoint({ x: Math.round(n.x), y: Math.round(n.y) }).workArea; x.at = [x.at[0] + box.x - nd.x, x.at[1] + box.y - nd.y]; } return enter(x); } say('do', x);
}
const from = { // messages from his window
  ready() { ready = true; const q = queue; queue = []; q.forEach(([t, x]) => say(t, x)); }, hits(l) { hits = Array.isArray(l) ? l : []; }, hold(v) { holding = !!v; }, talk() { api.talk(); }, menu() { api.menu(); }, press(id) { api.tell('press', id); }, hover(v) { api.tell('hovered', !!v); },
  landed() { api.tell('thud'); }, back() { act({ do: 'in' }); },
  home() { out = false; hits = []; holding = false; clearTimeout(pollT); api.tell('avatar', { v: 'in' }); setTimeout(() => { if (!out && win && !win.isDestroyed()) win.hide(); }, 60); },
};
module.exports = {
  init(o) { api = o; setInterval(() => { if (!out) return; front(); const a = powerMonitor.getSystemIdleTime() > 240; if (a !== away) { away = a; say('away', a); } }, 5000); },
  isOut: () => out, act, front, message(type, x) { if (Object.hasOwn(from, type)) from[type](x); },
  scene(x) { if (x?.k === 'alert' && box) x.at = x.id === scene?.id ? scene.at : Object.values(rel(screen.getCursorScreenPoint())); scene = x; if (out) say('scene', x); }, level(x) { if (out) say('level', x); }, resize() { if (out) say('size', size()); },
  hide() { hidden = true; if (win && !win.isDestroyed()) win.hide(); }, show() { hidden = false; if (out) front(); },
  screens() { if (!out || !win || win.isDestroyed()) return; place(screen.getDisplayMatching(box)); say('do', { do: 'fit' }); },
  full(v) { full = !!v; if (!out) return; if (full) win?.hide(); else front(); api.tell('avatar', { v: full ? 'in' : 'out', quick: true }); }, // a full-screen game or film: he keeps out of it, the island still shows what is due
  stop() { out = false; if (win && !win.isDestroyed()) win.destroy(); },
};
