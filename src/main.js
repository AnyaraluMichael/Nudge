const { powerSaveBlocker, app, BrowserWindow, ipcMain, screen, Tray, Menu, nativeImage, globalShortcut, dialog, powerMonitor, utilityProcess, safeStorage, shell, session } = require('electron');
const fs = require('fs'), path = require('path'), crypto = require('crypto'), os = require('os'), pulse = require('./pulse');
const { nextOccurrence, clearCut, parseMany } = require('./parse'), brain = require('./brain'), hands = require('./hands'), life = require('./life'), spotify = require('./spotify'), eyes = require('./eyes'), phone = require('./phone'), shelf = require('./tray'), clip = require('./clip'), spaces = require('./spaces'), { AsyncLocalStorage } = require('async_hooks'), avatar = require('./avatar'), { words } = require('./avatar-words');
const WIN_W = 760, WIN_H = 580, TOP = 12, MIN = 6e4;
const KEYS = ['Control+Alt+Space', 'Control+Shift+Space', 'Control+Alt+R', 'F9'], LIST_KEY = 'Control+Alt+N', TYPE_KEYS = ['Control+Alt+T', 'Control+Alt+Y', 'Control+Shift+Y', 'F8'], pretty = (k) => k.replace('Control', 'Ctrl').replace(/\+/g, ' + ');
const PHRASES = [{ id: 'hey-michael', say: 'Hey Michael' }, { id: 'michael', say: 'Michael' }, { id: 'hey-guru', say: 'Hey Guru' }], phrase = () => PHRASES.find((p) => p.id === db.settings.phrase) || PHRASES[0];
const COLORS = { Marigold: ['#ffc145', '#2b1a00'], Coral: ['#ff8a70', '#330c02'], Mint: ['#6fe0b0', '#00281a'], Sky: ['#7cc4ff', '#001f38'], Lilac: ['#c3a6ff', '#1c0a40'] };
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.setAppUserModelId('com.michael.nudge');
if (!app.commandLine.hasSwitch('user-data-dir')) app.setPath('userData', path.join(app.getPath('appData'), 'Nudge')); // the app was called Nudge first: keep its reminders and settings
if (!app.requestSingleInstanceLock()) app.quit();

let typeT, typeOk = false, typeMoved = '', heart = null, idleTalk = 0, win, tray, file, photoFile, photo = '', undo = null, menuOpen = false, quitting = false;
let db = { tasks: [], settings: { mute: false, color: 'Marigold', nag: 120, pos: null, startup: null, sort: 'time', key: KEYS[0], typeKey: TYPE_KEYS[0], quiet: null, wake: true, look: 'me', depth: 'sonnet', files: true, extra: [], via: null } };
let size = { w: 200, h: 44, mode: 'pill' }, cur = null, home = null, docked = null;

/* ---------- storage ---------- */
function load() {
  file = path.join(app.getPath('userData'), 'reminders.json'); photoFile = path.join(app.getPath('userData'), 'avatar.png');
  for (const f of [file, file + '.bak']) { try { const x = JSON.parse(fs.readFileSync(f, 'utf8')); db = { tasks: x.tasks, settings: { ...db.settings, ...x.settings } }; break; } catch {} }
  if (!db.settings.faced) { if (/^(?:mark|light)$/.test(db.settings.look)) db.settings.look = 'me'; db.settings.faced = true; } // his face takes the place of the 23, once
  try { photo = 'data:image/png;base64,' + fs.readFileSync(photoFile).toString('base64'); } catch {}
}
function save() {
  try { fs.mkdirSync(path.dirname(file), { recursive: true }); if (fs.existsSync(file)) fs.copyFileSync(file, file + '.bak'); fs.writeFileSync(file + '.tmp', JSON.stringify(db, null, 1)); fs.renameSync(file + '.tmp', file); } catch (e) { console.error(e); }
}
const linked = () => (db.settings.via === 'plan' ? 'plan' : brain.hasKey() ? 'key' : '');
const state = () => ({ tasks: db.tasks, settings: { ...db.settings, color: COLORS[db.settings.color] || COLORS.Marigold, call: phrase().say, key: keyOk ? pretty(db.settings.key) : '' }, photo, brain: linked() });
const from = new AsyncLocalStorage(); // set while something you sent from your phone is being answered: his words go there, not to the island
const tell = (type, x) => (from.getStore()?.(type, x) ? undefined : win && !win.isDestroyed() && win.webContents.send('nudge', type, x));
const commit = () => { save(); tell('state', state()); trayTip(); };

/* ---------- reminders ---------- */
let mics = [], micNow = '', micProblem = '', talking = false, keyOk = false, thought = 0, waiting = null;
const FILL = "(?:[\\s,.!]+(?:please|guru|nudge|thanks|thank you|yes|do it|do that|go ahead|go on|that'?s fine|sure|okay|no|don'?t|leave it|cancel|it))*\\W*$";
const YES = new RegExp(`^\\W*(?:yes|yeah|yep|yup|sure|okay|ok|do it|do that|go ahead|go on|please do|confirm)${FILL}`, 'i'), NO = new RegExp(`^\\W*(?:no|nope|don'?t|cancel|stop|leave it|never ?mind)${FILL}`, 'i');
const hold = (list) => { if (!list?.length) return null; waiting = { list, at: Date.now(), phone: !!from.getStore(), ref: crypto.randomUUID().slice(0, 8) }; return list.map((a) => a.label); };
const reach = () => [...hands.standard(), ...db.settings.extra.filter((d) => fs.existsSync(d))];
function tick() {
  if (talking) return; // never ring over your own voice
  life.tick();
  const now = Date.now(); let fresh = false, again = false;
  for (const t of db.tasks) {
    if (t.ringing) { if (now - t.lastRing >= 5 * MIN) { t.lastRing = now; again = true; } continue; }
    const at = t.snooze || t.due || (db.settings.nag ? Math.max(t.touched + db.settings.nag * MIN, 0) : null);
    if (at && at <= now) { Object.assign(t, { ringing: true, ringAt: at, lastRing: now }); fresh = true; if (db.settings.phoneRing !== false && phone.linked() && (locked || powerMonitor.getSystemIdleTime() > 180)) phone.send(`⏰ ${t.title}`); }
  }
  if (fresh || again) { save(); show(); tell('ring', state()); trayTip(); }
}
function finish(id) {
  const t = db.tasks.find((x) => x.id === id); if (!t) return; undo = JSON.stringify(db.tasks);
  if (t.repeat) Object.assign(t, { due: nextOccurrence(t.due, t.repeat), snooze: null, ringing: false });
  else db.tasks = db.tasks.filter((x) => x !== t);
  commit();
}
const on = {
  pong(x) { heart?.heard('island'); if (dragging && !x.drag) glide(); if (talking && !x.voice) { if (++idleTalk > 1) { idleTalk = 0; talking = false; } } else idleTalk = 0; },
  ready() { talking = false; if (typeMoved) { const t = typeMoved; typeMoved = ''; setTimeout(() => tell('note', ['Typing has a new shortcut', t]), 4000); } if (avatar.isOut()) setTimeout(() => avatar.isOut() && tell('avatar', { v: 'out', quick: true }), 0); place(true); tell('scale', K); tell('dock', docked); life.resend(); win.showInactive(); top(); tell('state', state()); tick(); if (db.tasks.some((t) => t.ringing)) tell('ring', state()); },
  size(s) { raw = s; size = { ...s, w: s.w * K, h: s.h * K }; place(s.instant); },
  add({ title, due, repeat, text, id }) {
    const old = db.tasks.find((x) => x.id === id), now = Date.now();
    const t = { id: id || crypto.randomUUID(), title, text, due, repeat, snooze: null, ringing: false, touched: now };
    if (old) db.tasks[db.tasks.indexOf(old)] = t; else db.tasks.push(t); commit();
  },
  addMany(list) {
    undo = JSON.stringify(db.tasks); const now = Date.now();
    for (const { title, due, repeat, text } of list) db.tasks.push({ id: crypto.randomUUID(), title, text, due, repeat, snooze: null, ringing: false, touched: now }); commit();
  },
  order(ids) { db.tasks.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)); commit(); },
  sort(v) { if (v === 'mine' && db.settings.sort !== 'mine') { const at = (t) => t.snooze || t.due || Infinity; if (!db.settings.arranged) { db.tasks.sort((a, b) => at(a) - at(b) || 0); db.settings.arranged = true; } } db.settings.sort = v; commit(); },
  async think(text) {
    text = String(text).replace(/^\W*(?:(?:hey|hi|okay|ok)\W+)?(?:michael|guru)\s*[,.!:]+\s*(?=\w)/i, ''); // “Michael, …” after the shortcut
    if (HUSH.test(text) || LOUD.test(text) || (db.settings.quiet && /^\W*unmute\W*$/i.test(text))) { const v = HUSH.test(text), was = !!db.settings.quiet; hush(v); return tell('thought', { reply: v ? `Muted. No microphone and no sounds. ${typeOk ? pretty(db.settings.typeKey) + ' to type' : 'Click me'}, or type “unmute”.` : was ? `I’m back. ${db.settings.wake ? `Say “${phrase().say}” any time.` : 'Press the shortcut to talk.'}` : 'I wasn’t muted.', changes: [], brief: true }); }
    if (job && !waiting && STOP.test(text)) { stopJob(); return tell('thought', { reply: 'Okay, I’ve stopped.', changes: [], brief: true }); }
    if (!from.getStore()) try { // from his phone these are answered before they get here
      if (clip.get(text, false)) { brain.cool(); return tell('thought', { reply: '', changes: [], did: [await sendCopied()] }); }
      const c = clip.put(text); if (c?.text) { brain.cool(); await clip.write(c.text); return tell('thought', { reply: '', changes: [], did: ['Copied'], brief: true }); }
    } catch (e) { return tell('thought', { reply: e.say || 'The clipboard didn’t work. Try again.', changes: [] }); }
    const kept = shelf.wanted(text), urls = kept ? (kept.links.length ? kept.links : kept.it ? shelf.links(from.getStore()?.before) : []) : [];
    if (urls.length) { brain.cool(); await life.trayLinks(urls); return tell('thought', { reply: '', changes: [], did: [`In your tray: ${urls.map(shelf.title).join(', ')}`] }); }
    const spoken = await hands.dictated(text, from.getStore()?.before).catch(() => null);
    if (spoken) { const todo = await planned([spoken], [], false); if (from.getStore()) phone.typing(); brain.cool(); const r = todo.now.length ? await hands.perform(todo.now, []) : { done: [], failed: [], why: [] }; return tell('thought', { reply: [...todo.no, ...r.why, ...r.failed.map((x) => `I couldn’t do this: ${x}.`)].join(' '), changes: [], did: r.done, ask: hold(todo.ask) }); }
    const frame = await hands.windowed(text).catch(() => null); if (frame) { brain.cool(); const todo = await planned([frame], [], false), r = await hands.perform(todo.now, []); return tell('thought', { reply: [...r.why, ...r.failed.map((x) => `I couldn’t do this: ${x}.`)].join(' '), changes: [], did: r.done, brief: !r.why.length }); }
    const sp = spaces.wanted(text); if (sp) { brain.cool(); return tell('thought', await doSpace(sp)); }
    const which = eyes.wanted(text, { away: !!from.getStore(), again: Date.now() - snapAt < 5 * 6e4 });
    if (which || (which === '' && from.getStore())) { brain.cool(); try { const l = await snap(which || 'both'); return from.getStore() ? undefined : tell('thought', { reply: '', changes: [], did: [l] }); } catch (e) { console.error('screenshot', e.message); return tell('thought', { reply: e.say || 'The screenshot didn’t work. Try again.', changes: [] }); } }
    const link = !from.getStore() && /^\W*(?:(?:can|could) you |please |i want to |let['’]?s )*(?:connect|link|pair|set ?up)(?: (?:to|with))? (?:my |the )?(phone|telegram|spotify)\b.{0,12}$/i.exec(text);
    if (link) { const again = /spotify/i.test(link[1]); if (again || !phone.linked()) { brain.cool(); tell('obeyed'); } if (again) return tune(); if (phone.linked()) return tell('thought', { reply: `Your phone is already connected, through @${phone.bot()}.`, changes: [], brief: true }); return linkPhone(); }
    if (watching && /^\W*(?:please )?(?:stop|cancel|quit)(?: (?:watching|checking|looking|it|that|the watch))?\W*$/i.test(text) && !waiting) { stopWatch(); return tell('thought', { reply: 'Okay, I’ve stopped watching.', changes: [], brief: true }); }
    const id = ++thought, mine = () => id === thought;
    if (waiting && waiting.phone === !!from.getStore() && Date.now() - waiting.at < (waiting.job || waiting.phone ? 6e5 : 9e4)) { if (NO.test(text)) { on.no(); return tell('thought', { reply: 'Okay, I’ve left it alone.', changes: [] }); } if (YES.test(text)) return on.yes(); } if (!waiting?.job && waiting?.phone === !!from.getStore()) waiting = null;
    const w = words(text, avatar.isOut()); if (w?.guru) { brain.cool(); tell('obeyed'); try { guruDo(w.guru); } catch (e) { cant(e.say); } return; } if (w) { brain.cool(); tell('obeyed'); if (w.do === 'other') try { return guruDo('mascot:next_screen'); } catch (e) { return cant(e.say); } return avatar.act(w.do === 'out' && avatar.isOut() ? { do: 'drop' } : w); }
    const l = life.quick(text);
    if (l) { brain.cool(); if (l.power) return tell('thought', { reply: 'Save anything you’re working on first.', changes: [], ask: hold([{ do: 'power', path: l.power, label: l.label }]) }); if (l.show) return tell('show', l); return tell('thought', { reply: l.reply || '', changes: [], did: l.did, brief: true, timer: l.timer }); }
    const tune = spotify.quick(text), named = tune && /^play$/.test(tune.what) && !/spotify/i.test(text) ? await hands.quick(text).catch(() => null) : null; if (!mine()) return;
    if (tune && !named?.now) { brain.cool(); const r = await hands.perform([{ ...tune, label: hands.MUSIC(tune) }], []); if (!mine()) return; return tell('thought', { reply: [...r.why, ...r.failed.map((x) => `I couldn’t do this: ${x}.`)].join(' '), changes: [], did: r.done, brief: !r.why.length }); }
    const q = await hands.quick(text).catch(() => null); if (!mine()) return;
    if (q && !q.miss) { const did = q.now ? await hands.perform(q.now, []) : null; return tell('thought', { reply: did?.failed.length ? 'That wouldn’t open.' : q.reply || '', changes: [], did: did?.done, ask: hold(q.ask) }); }
    const writing = /^\W*(?:(?:hey|michael|guru|please|now|(?:can|could) you)\W+)*(?:open .{2,40}?\b(?:and|then)\W+)?(?:type|write|paste)\b/i.test(text); if (!q && !writing && clearCut(text)) { brain.cool(); return tell('thought', { local: true }); } // a plain reminder needs no thinking
    if (!linked()) return tell('thought', q ? { reply: `I couldn’t find ${q.miss} on this laptop.`, changes: [] } : { local: true });
    const folders = db.settings.files ? reach() : [];
    const see = async (o) => { if (db.settings.eyes === false) throw Object.assign(new Error('eyes off'), { kind: 'user', say: 'You’ve told me not to look at your screen. Right-click me to allow it.' }); tell('looking'); return peek(o ? glance(o, text) : text); };
    let out; try { const image = linked() && !writing && (eyes.wants(text) || (from.getStore() && eyes.away(text))) ? await see() : null; out = await consult(text, folders, image ? { image } : {}); if (!image && mine() && peeks(out)) out = await consult(text, folders, { image: await see(out) }); } catch (e) { if (!mine()) return; console.error('claude', e.message); return tell('thought', { error: brain.explain(e) }); }
    if (!mine()) return; const todo = await planned(out.actions, folders, out.looked), quiet = !out.more && todo.now.length > 0 && todo.now.every((a) => a.do === 'guru') && !out.changes.length && !todo.ask.length && !todo.no.length && !out.reply; if (quiet) tell('obeyed'); const did = todo.now.length ? await hands.perform(todo.now, folders) : { done: [], failed: [], why: [] }; if (quiet) return did.why.length || did.failed.length ? cant([...did.why, ...did.failed.map((x) => `I couldn’t do this: ${x}.`)].join(' ')) : undefined; // otherwise he can see it happen
    const before = JSON.stringify(db.tasks), shown = change(out.changes); if (shown.length) { undo = before; commit(); }
    if (out.more) return runJob(text, folders, out, todo, did, shown);
    tell('thought', { reply: [did.why.length || did.failed.length ? '' : out.reply, ...todo.no, ...did.why, ...did.failed.map((x) => `I couldn’t do this: ${x}.`)].filter(Boolean).join(' '), changes: shown, did: did.done, ask: hold(todo.ask) });
  },
  async yes() {
    const w = waiting; waiting = null; if (w?.job) { tell('obeyed'); const r = await hands.perform(w.list, db.settings.files ? reach() : []); undo = r.back.length ? { back: r.back } : undo; return w.job.answer?.(r); } if (!w) return tell('thought', { reply: 'That one has expired. Ask me again.', changes: [] });
    if (w.list[0]?.do === 'power') { tell('thought', { reply: '', changes: [], did: [w.list[0].label] }); return setTimeout(() => life.power(w.list[0].path), 900); }
    const r = await hands.perform(w.list, db.settings.files ? reach() : []); undo = r.back.length ? { back: r.back } : undo;
    tell('thought', { reply: [r.failed.length ? `${r.failed.length} of ${w.list.length} didn’t work: ${r.failed.slice(0, 3).join(', ')}.` : '', ...r.why].filter(Boolean).join(' '), changes: [], did: r.done, undo: r.back.length > 0 });
  },
  no() { const w = waiting; waiting = null; w?.job?.answer?.(false); },
  stopJob() { stopJob(); },
  async phone(token) { tell('phone', await phone.connect(token)); }, phonePage() { shell.openExternal('https://t.me/BotFather'); },
  spotifyPage() { shell.openExternal('https://developer.spotify.com/dashboard/create'); }, spotifyCopy() { require('electron').clipboard.writeText(spotify.REDIRECT); },
  async spotify(id) { const err = await spotify.connect(id); if (!err) { show(); win.focus(); } tell('spotify', { err, done: !err }); },
  stopThinking() { thought++; brain.cancel(); talking = false; },
  async connect(key) { const err = await brain.connect(key); if (!err) { db.settings.via = 'key'; commit(); } tell('connected', err); },
  async usePlan() { const err = await brain.connectPlan(); if (!err) { db.settings.via = 'plan'; commit(); } tell('connected', err); },
  getKey() { shell.openExternal('https://platform.claude.com/settings/keys'); },
  signIn() { brain.openSignIn(); },
  getCode() { shell.openExternal('https://code.claude.com/docs/en/quickstart'); },
  applyUpdate() { if (update.state !== 'ready') return; save(); quitting = true; updater.quitAndInstall(true, true); },
  mic(x) { micProblem = x; hearing(); }, mics({ list, now }) { mics = list; micNow = now; hearing(); }, sound(x) { avatar.sound(x); }, av(type, x) { avatar.message(type, x); }, avScene(x) { avatar.scene(x); }, avLevel(x) { avatar.level(x); }, avOut() { avatar.act({ do: 'out' }); },
  media({ do: what, x }) { life.control(what, x); },
  timer({ do: what, x }) { life.timerDo(what, x); },
  battery(b) { life.setBattery(b); }, stats() { life.stats(); },
  place(name) { life.setPlace(name); },
  trayAdd(list) { life.trayAdd(Array.isArray(list) ? list : []); }, trayDrop(p) { life.trayDrop(p); }, trayOpen(p) { if (!(db.settings.tray || []).includes(p)) return; const u = shelf.linkOf(p); if (u) shell.openExternal(u); else shell.showItemInFolder(p); },
  async trayDrag(p) { if (!(db.settings.tray || []).includes(p) || !fs.existsSync(p)) return life.tray(); let icon; try { icon = await app.getFileIcon(p, { size: 'normal' }); } catch {} if (!icon || icon.isEmpty()) icon = nativeImage.createFromPath(path.join(__dirname, 'tray.png')); win.webContents.startDrag({ file: p, icon }); },
  power(what) { life.power(what); }, // the island makes you hold the button for these

  wakeAudio(x) { if (db.settings.wake && !talking) wakeUp().postMessage(x); },
  typing(v) { // the keyboard comes to him, then goes back to your app, or to whatever you clicked on
    clearTimeout(typeT); const go = () => { if (avatar.isOut()) avatar.focus(!!v); else if (v) { win.focus(); win.webContents.focus(); } else if (win.isFocused()) win.blur(); }; if (v) return go();
    life.focusTo('keep'); typeT = setTimeout(() => { go(); setTimeout(() => life.focusTo('back'), 50); }, process.platform === 'win32' ? 70 : 0); },
  voice(v, before) { if (v === 'type') { talking = true; if (linked() === 'plan') { const f = db.settings.files ? reach() : []; brain.warmUp(db.settings.depth, f); hands.index(f); } return; } if (v === 'start') { talking = true; if (linked() === 'plan') { const f = db.settings.files ? reach() : []; brain.warmUp(db.settings.depth, f); hands.index(f); } ears().postMessage({ type: 'start', before }); } else { if (v !== 'stop') { talking = false; if (v === 'cancel') brain.cool(); } child?.postMessage({ type: v }); } },
  audio(samples) { child?.postMessage({ type: 'audio', samples }); },
  micSettings() { shell.openExternal('ms-settings:privacy-microphone'); },
  done: finish,
  delete(id) { undo = JSON.stringify(db.tasks); db.tasks = db.tasks.filter((x) => x.id !== id); commit(); },
  undo() { if (undo?.back) { hands.undo(undo.back); undo = null; } else if (undo) { db.tasks = JSON.parse(undo); undo = null; commit(); } },
  snooze({ id, by }) {
    const t = db.tasks.find((x) => x.id === id); if (!t) return; let s = Date.now() + by * MIN;
    if (by === 'tomorrow') { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); s = d.getTime(); }
    Object.assign(t, { ringing: false, snooze: s, touched: Date.now() }); commit(); tell('quiet');
  },
  menu() { menuOpen = true; menu().popup({ window: win, callback: () => { menuOpen = false; } }); },
  drag(v) { v ? dragStart() : dragEnd(); },
};

/* ---------- updates over the air: found and downloaded quietly, installed only on your say-so or when you quit ---------- */
let updater = null, update = { state: '' };
function updates(ask) {
  if (!app.isPackaged) return;
  if (!updater) {
    updater = require('electron-updater').autoUpdater; Object.assign(updater, { autoDownload: true, autoInstallOnAppQuit: true, allowDowngrade: false, logger: null });
    updater.on('update-available', (i) => { update = { state: 'loading', v: i.version }; }); updater.on('update-not-available', () => { update = { state: 'latest' }; });
    updater.on('download-progress', (p) => { update.pct = Math.round(p.percent); });
    updater.on('update-downloaded', (i) => { update = { state: 'ready', v: i.version }; tell('update', { v: i.version }); });
    updater.on('error', (e) => { console.error('update', String(e.message).slice(0, 200)); if (update.state !== 'ready') update = { state: 'failed', why: /ERR_INTERNET|NAME_NOT_RESOLVED|ADDRESS_UNREACHABLE|NETWORK_CHANGED/i.test(e.message) ? 'There’s no internet connection right now.' : /\b404\b/.test(e.message) ? 'GitHub says the update page isn’t there. If it was just made public, give it a few minutes.' : /\b(?:403|429)\b/.test(e.message) ? 'GitHub is turning away requests right now. Try again later.' : /CERT|SSL|PROXY|TUNNEL|BLOCKED/i.test(e.message) ? 'Something on this network is blocking the update page.' : `The check failed: ${String(e.message).split('\n')[0].slice(0, 120)}` }; });
  }
  if (update.state === 'ready') return ask && tell('update', { v: update.v }); if (update.state === 'loading') return;
  updater.checkForUpdates().catch(() => {}).then(() => { if (ask) tell('note', update.state === 'latest' ? ['You’re up to date', `This is Guru ${app.getVersion()}, the newest version.`] : update.state === 'loading' ? ['Update found', `Guru ${update.v} is downloading. I’ll tell you when it’s ready.`] : update.state === 'failed' ? ['Couldn’t check', update.why] : null); });
}

/* ---------- speech engine: starts when you talk, leaves memory after 10 quiet minutes ---------- */
let child = null, restT;
function ears() {
  clearTimeout(restT); restT = setTimeout(() => { const c = child; child = null; c?.kill(); }, 60 * MIN); if (db.settings.wake) clearTimeout(restT);
  if (child) return child;
  const c = child = utilityProcess.fork(path.join(__dirname, 'ears.js'), [app.isPackaged ? path.join(process.resourcesPath, 'voice') : path.join(__dirname, '..', 'voice')], { serviceName: 'Guru speech' });
  c.on('message', (m) => { heart?.heard('ears'); if (m.type === 'pong') return; if (m.type === 'checked') { if (NAMED[phrase().id].test(m.text) || (phrase().id === 'hey-michael' && NAMED.michael.test(m.text))) woke(); return; } if (m.type === 'text' || m.type === 'error') setTimeout(() => { talking = false; }, 1500); if (m.type === 'error') console.error('speech', m.message); tell(m.type === 'error' ? 'voiceError' : m.type, m); });
  c.on('exit', () => { if (child === c) { child = null; talking = false; tell('voiceError'); } });
  return c;
}

const NAMED = { // how the name comes out when written down
  'hey-michael': /\b(?:hey|hay|hi|he|eh|a|ay|aye)\W+(?:mich\w*|mi[ck][ae]\w+|mi[ck]\w*l|maik\w+|myk\w+|my ?(?:kel|kal|cal|call|kill|cole|coal))\b/i, michael: /\b(?:mich[ae]\w*|mikael|mikel|maikel|mykel)\b/i, 'hey-guru': /\b(?:hey|hay|hi|he|eh|a)\W+(?:g[ouae]\w{0,2}r\w{1,3}|kuru|juru)\b/i };
const hearing = () => avatar.ear(!db.settings.wake ? { state: 'off', title: db.settings.quiet ? 'Muted. Press the shortcut to talk or type' : 'Not listening for your voice' } : micProblem ? { state: 'bad', why: micProblem, title: micProblem } : { state: 'on', title: `Listening for “${phrase().say}”` });
const woke = () => { if (talking || !db.settings.wake) return; waker?.postMessage('reset'); show(); tell('talk', { woken: true }); };
let waker = null;
function wakeUp() {
  if (waker) return waker;
  const c = waker = utilityProcess.fork(path.join(__dirname, 'wake.js'), [app.isPackaged ? path.join(process.resourcesPath, 'voice') : path.join(__dirname, '..', 'voice'), db.settings.keen ? 'keen' : 'normal', phrase().id], { serviceName: 'Guru wake phrase' });
  c.on('message', (m) => { heart?.heard('waker'); if (m.pong || talking || !db.settings.wake) return; if (m.sure) woke(); else ears().postMessage({ type: 'check', samples: m.samples }); }); c.on('exit', () => { if (waker === c) waker = null; }); return c;
}

/* ---------- where the island sits ---------- */
const spot = (w) => { const a = (cur ? area(cur) : screen.getPrimaryDisplay().workArea); home = { x: a.x + a.width * w, y: a.y }; db.settings.pos = home; save(); show(); place(); };
const topCentre = (p) => { const a = p || cur ? area(p || cur) : screen.getPrimaryDisplay().workArea; home = { x: a.x + a.width / 2, y: a.y }; db.settings.pos = home; save(); show(); place(); return home; };
/* what Claude (or you) can have Guru do with himself; hands.js has already checked the wording */
const ORDER = { drop: 'drop', out: 'drop', top: 'top', in: 'in', here: 'here', aside: 'aside', stay: 'stay', roam: 'stroll', nap: 'nap', spin: 'spin', dance: 'dance', jump: 'jump', wave: 'wave' };
function toScreen(n) { // the island, and him with it if he is out
  const l = screen.getAllDisplays(), at = l.findIndex((d) => d.id === (avatar.isOut() ? avatar.where() : screen.getDisplayNearestPoint({ x: Math.round(cur.x), y: Math.round(cur.y) })).id); if (l.length < 2) throw hands.oops('Only one screen is connected right now.');
  const i = n == null ? (at + 1) % l.length : n; if (!l[i]) throw hands.oops(`There are only ${l.length} screens connected.`); const a = l[i].workArea; topCentre({ x: a.x + a.width / 2, y: a.y + 40 }); return i;
}
function guruDo(p) {
  const [k, v, x, y] = p.split(':'), s = db.settings;
  if (k === 'mascot') { if (v === 'next_screen' || v === 'screen') { const i = toScreen(v === 'screen' ? x - 1 : null); return avatar.act(avatar.isOut() ? { do: 'other', to: i } : { do: 'out' }); } return avatar.act(v === 'go' ? { do: 'go', x: +x, y: +y } : { do: ORDER[v] }); }
  if (k === 'island') {
    if (v === 'next_screen' || v === 'screen') { const i = toScreen(v === 'screen' ? x - 1 : null); if (avatar.isOut()) avatar.act({ do: 'other', to: i }); return; }
    if (v === 'hide') { tell('open', { v: false }); win.hide(); return avatar.hide(); } if (v === 'show') return show(); if (v === 'at') { const a = area(cur); home = { x: a.x + a.width * x, y: a.y + a.height * y }; s.pos = home; save(); show(); return place(); }
    return spot({ left: 0, center: .5, right: 1 }[v]);
  }
  if (k === 'size') { s.avatarSize = v; commit(); return avatar.resize(); } if (k === 'quiet') return hush(v === 'on'); if (k === 'sound') { s.mute = v === 'off'; return commit(); } if (k === 'open') return v === 'list' ? summon(true) : tell('show', { show: v });
  if (k === 'hearing_test') { show(); return tell('test'); } if (k === 'check_updates') { show(); return updates(true); }
}
/* reminders Claude added or changed */
function change(list) {
  const now = Date.now(), shown = []; for (const c of list) {
      let t = db.tasks.find((x) => x.id === c.id);
      if (c.action === 'add') db.tasks.push(t = { id: crypto.randomUUID(), title: c.title, text: c.title, due: c.due, repeat: c.due ? c.repeat : null, snooze: null, ringing: false, touched: now });
      else if (!t) continue;
      else if (c.action === 'update') { if (c.title) t.title = t.text = c.title; if (c.due || c.clearDue) Object.assign(t, { due: c.due, snooze: null, ringing: false, touched: now }); if (c.repeat || c.clearRepeat || !t.due) t.repeat = t.due ? c.repeat : null; }
      else if (c.action === 'done' && t.repeat) Object.assign(t, { due: nextOccurrence(t.due, t.repeat), snooze: null, ringing: false });
      else db.tasks = db.tasks.filter((x) => x !== t);
      shown.push({ action: c.action, title: t.title, due: t.snooze || t.due, repeat: t.repeat });
    }
    return shown;
}
/* ---------- from your phone ---------- */
let locked = false, watching = null;
const peek = (text) => { if (locked) throw hands.oops('The laptop is locked, so I can’t see its screen. Everything else still works.'); return eyes.look(text, !!from.getStore()); };
const planned = async (list, folders, looked) => { const t = await hands.plan(list, folders, looked); if (!from.getStore()) return t; const ok = t.ask.filter((a) => a.do === 'power' || a.do === 'type_text'); if (ok.length < t.ask.length) t.no.push('That needs your yes at the laptop, so I’ve left it.'); t.ask = ok; return t; };
const clock = (t) => new Date(t).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const inText = (x) => [x.reply, ...(x.did || []).map((d) => `✓ ${d}`), ...(x.changes || []).map((c) => `✓ ${{ add: 'Added', update: 'Changed', done: 'Done', delete: 'Removed' }[c.action] || 'Saved'}: ${c.title}${c.due ? `, ${clock(c.due)}` : ''}`)].filter(Boolean).join('\n');
const myList = () => (db.tasks.length ? db.tasks.slice(0, 30).map((t) => `• ${t.title}${t.snooze || t.due ? `, ${clock(t.snooze || t.due)}` : ''}`).join('\n') : 'Your list is empty.');
/* a screenshot he wants to have: sent to his phone if he asked from there, otherwise kept in Pictures */
let snapAt = 0;
async function snap(which) {
  if (db.settings.eyes === false) throw hands.oops('You’ve told me not to look at your screen. You can allow it from my menu on the laptop.'); if (locked) throw hands.oops('The laptop is locked, so I can’t see its screen. Everything else still works.');
  const { out, missed } = await eyes.shots(which), hear = from.getStore(); snapAt = Date.now(); const list = out.map((x) => x.name.replace(/ screen/, '').toLowerCase()).join(' and '), miss = missed.length ? `. Windows wouldn’t give me the ${missed.join(' or the ').toLowerCase()}` : '';
  if (hear) { let n = 0; for (const x of out) if (await phone.photo(x.image.toJPEG(90).toString('base64'), x.name)) n++; if (n < out.length) throw hands.oops('The picture wouldn’t send. Try again.'); hear.sent = true; if (miss) phone.send(miss.slice(2) + '.'); return out.length > 1 ? 'Sent both screenshots' : 'Sent the screenshot'; }
  const dir = path.join(app.getPath('pictures'), 'Screenshots'), d = new Date(), z = (n) => String(n).padStart(2, '0'), at = `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}.${z(d.getMinutes())}.${z(d.getSeconds())}`; fs.mkdirSync(dir, { recursive: true });
  for (const x of out) fs.writeFileSync(path.join(dir, `Guru ${at} ${x.name.replace(/[()]/g, '')}.png`), x.image.toPNG(), { flag: 'wx' }); let copied = false; if (out.length === 1) try { const { clipboard, ClipboardItem } = require('electron'); await clipboard.write([new ClipboardItem({ 'image/png': new Blob([out[0].image.toPNG()], { type: 'image/png' }) })]); copied = true; } catch (e) { console.error('copy', e.message); }
  return `Saved ${out.length > 1 ? `${list} as separate screenshots` : out[0].name === 'Your screen' ? 'the screenshot' : `the ${out[0].name.toLowerCase()}`} in Pictures, Screenshots${copied ? ', and copied it' : ''}${miss}`;
}
const glance = (o, text) => { const p = o.actions.find((a) => a.do === 'see_screen')?.path || ''; return /^(?:left|right|laptop|monitor|other|both)$/.test(p) ? (p === 'monitor' ? 'external screen' : `${p} screens`) : text; };
let lastText = ''; // what he sent just before, for "type that in Word"
/* things for the tray: pictures and files he sends land in Downloads, From my phone, and the tray points at them */
let gave = { at: 0, list: [] }, expecting = 0; const offers = new Map();
async function keep(list) {
  const dir = path.join(app.getPath('downloads'), 'From my phone'), got = [], bad = []; fs.mkdirSync(dir, { recursive: true }); phone.typing();
  for (const f of list) try { const to = f.path && fs.existsSync(f.path) ? f.path : shelf.fresh(dir, f.name); if (to !== f.path) { await phone.fetchTo(f, to); if (process.platform === 'win32') try { fs.writeFileSync(to + ':Zone.Identifier', '[ZoneTransfer]\r\nZoneId=3\r\n'); } catch {} f.path = to; } got.push(to); } catch (e) { console.error('keep', e.message); bad.push(e.say || `I couldn’t save ${f.name}.`); }
  if (got.length) await life.trayAdd(got); gave.at = Date.now(); phone.send([got.length ? `✓ In your tray: ${got.map((p) => path.basename(p)).join(', ')}` : '', ...bad].filter(Boolean).join('\n'));
}
function offer(say, x) { const id = crypto.randomUUID().slice(0, 8); offers.set(id, x); if (offers.size > 30) offers.delete(offers.keys().next().value); phone.send(say, [['Put in my tray', 'tray:' + id]]); }
/* saved window layouts: captured from what's open now, put back exactly on request */
function pickSpace(name, names) { if (!name) return null; const low = name.toLowerCase(); return names.find((n) => n.toLowerCase() === low) || names.find((n) => n.toLowerCase().includes(low) || low.includes(n.toLowerCase())) || null; }
async function doSpace(sp) {
  db.settings.spaces = db.settings.spaces || {}; const names = Object.keys(db.settings.spaces);
  if (sp.list) return { reply: names.length ? `Your workspaces: ${names.join(', ')}.` : 'You haven’t saved any workspaces yet. Arrange your windows, then say “save this as my <name> workspace”.', changes: [], brief: true };
  if (sp.forget !== undefined) { const k = pickSpace(sp.forget, names); if (!k) return noSpace(sp.forget, names); delete db.settings.spaces[k]; save(); return { reply: `Forgot your “${k}” workspace.`, changes: [], brief: true }; }
  if (sp.save !== undefined) {
    if (locked) return { reply: 'The laptop is locked, so I can’t see your windows. Unlock it first.', changes: [] };
    const wins = await hands.snapshot(); if (!wins.length) return { reply: 'I don’t see any open windows to save. Open and arrange the apps you want, then ask again.', changes: [] };
    const name = sp.save || 'default'; db.settings.spaces[name] = { wins, at: Date.now() }; save(); return { reply: '', changes: [], did: [`Saved your “${name}” workspace: ${wins.map((w) => w.app).join(', ')}`] };
  }
  const name = sp.open || 'default', k = pickSpace(name, names); if (!k) return noSpace(name, names);
  if (locked) return { reply: 'The laptop is locked, so I can’t set up a workspace. Unlock it first.', changes: [] };
  const { missed } = await hands.restore(db.settings.spaces[k].wins), miss = missed.length ? ` I couldn’t place ${missed.join(', ')} — ${missed.length > 1 ? 'they may not be' : 'it may not be'} open-able any more.` : '';
  return { reply: '', changes: [], did: [`Set up your “${k}” workspace${miss}`] };
}
function noSpace(name, names) { return { reply: `You don’t have a “${name || 'default'}” workspace.${names.length ? ` You have: ${names.join(', ')}.` : ' Arrange your windows, then say “save this as my ' + (name || 'design') + ' workspace”.'}`, changes: [], brief: true }; }
/* the laptop's clipboard, both ways. What is on it goes only to his own phone, and never to Claude. */
async function sendCopied() {
  const c = await clip.read(); if (!phone.linked()) throw hands.oops('Your phone isn’t connected. Say “connect my phone” first.');
  if (c.jpg) { if (!(await phone.photo(c.jpg.toString('base64'), 'From your laptop’s clipboard'))) throw hands.oops('The picture wouldn’t send. Try again.'); }
  else { const { out, more } = clip.parts(c.text); for (const x of out) if (!(await phone.send(x))) throw hands.oops('It wouldn’t send. Try again.'); if (more) await phone.send('That’s the first part. The rest is too long to send here.'); }
  const s = from.getStore(); if (s) s.sent = true; return 'Sent what you copied to your phone';
}
async function copyFile(list) {
  const f = list[0], tmp = path.join(app.getPath('temp'), 'guru-' + crypto.randomUUID()); phone.typing();
  try { await phone.fetchTo(f, tmp); if (await clip.writeImage(fs.readFileSync(tmp))) return phone.send(`✓ The picture is on your laptop’s clipboard. Ctrl+V pastes it.${list.length > 1 ? ' It only holds one, so I used the first.' : ''}`); } catch (e) { console.error('clip', e.message); return phone.send(e.say || 'The clipboard didn’t work. Try again.'); } finally { fs.rmSync(tmp, { force: true }); }
  offer('I can only copy text and pictures. Put it in your tray instead?', { list });
}
async function copyFor(c, quote, file) {
  if (file) return copyFile([file]); const recent = Date.now() - gave.at < 36e5 && gave.list.length ? gave.list : null, text = c.text || quote || (c.picture && recent ? '' : lastText);
  if (!text) return recent ? copyFile(recent) : phone.send('Send me the text or picture first, then say “copy that to my laptop”.');
  try { await clip.write(text); } catch (e) { console.error('clip', e.message); return phone.send('The clipboard didn’t work. Try again.'); } const bit = text.replace(/\s+/g, ' ').trim(); return phone.send(`✓ On your laptop’s clipboard: “${bit.length > 60 ? bit.slice(0, 57) + '…' : bit}”. Ctrl+V pastes it.`);
}
async function fromFiles(list, caption) {
  gave = { at: Date.now(), list }; lastText = ''; if (clip.put(caption)?.it) return copyFile(list); if (shelf.wanted(caption) || (!caption.trim() && Date.now() < expecting)) { expecting = 0; return keep(list); }
  offer(caption.trim() ? 'I can put this in your tray, or copy a picture to your laptop if you say “copy that to my laptop”. Tray?' : `Got ${list.length > 1 ? `${list.length} things` : 'it'}. Put ${list.length > 1 ? 'them' : 'it'} in your tray?`, { list });
}
async function fromPhone(text, ref, quote, file) {
  if (ref && text === 'tray') { const o = offers.get(ref); offers.delete(ref); if (!o) return phone.send('That one has expired. Send it again.'); if (o.list) return keep(o.list); await life.trayLinks(o.links); return phone.send(`✓ In your tray: ${o.links.map(shelf.title).join(', ')}`); }
  const cp = ref ? null : clip.put(text); if (cp) return copyFor(cp, quote, file);
  if (!ref && clip.get(text, true)) try { await sendCopied(); return; } catch (e) { console.error('clip', e.message); return phone.send(e.say || 'The clipboard didn’t work. Try again.'); }
  const kept = ref ? null : shelf.wanted(text);
  if (kept?.it) { if (file) return keep([file]); if (!shelf.links(quote || lastText).length) { if (!quote && Date.now() - gave.at < 36e5 && gave.list.length) return keep(gave.list); if (!quote) { expecting = Date.now() + 10 * 6e4; return phone.send('Send it here and I’ll put it in your tray.'); } } }
  else if (!ref && !kept) { const l = shelf.links(text); if (l.length && !text.replace(/\S*(?:\.\w{2,}|:\/\/)\S*/g, '').trim()) { if (Date.now() < expecting) { expecting = 0; await life.trayLinks(l); return phone.send(`✓ In your tray: ${l.map(shelf.title).join(', ')}`); } lastText = text; return offer(`Got the link${l.length > 1 ? 's' : ''}. Tell me what to do with ${l.length > 1 ? 'them' : 'it'}, or put ${l.length > 1 ? 'them' : 'it'} in your tray:`, { links: l }); } } // the next message waits for this one's answer, but never for a whole job
  let free; const started = new Promise((r) => { free = r; }); return Promise.race([started, answer(text, ref, free, quote)]);
}
async function answer(text, ref, free, quote) {
  if (ref && waiting?.ref !== ref) return phone.send('That one has expired. Ask me again.');
  let said = 0, okay = false; const say = (t, b) => { if (t) { said++; phone.send(t, b); } }, dots = setInterval(phone.typing, 4500); phone.typing();
  const hear = (type, x) => {
    if (type === 'thought') { if (hear.sent && x.did) x = { ...x, did: x.did.filter((d) => !/^Sent (?:both|the|what you) (?:screenshot|copied)/.test(d)) }; if (hear.sent && !x.local && !x.error && !x.ask && !inText(x)) { said++; return true; } if (x.local) { const l = parseMany(text); if (!l.length) say('I didn’t get that. Try saying it another way.'); else { on.addMany(l); say(l.map((p) => `✓ Added: ${p.title}${p.due ? `, ${clock(p.due)}` : ''}`).join('\n')); } } else if (x.error) say(x.error); else if (x.ask) say(`${x.reply ? x.reply + '\n\n' : ''}Shall I?\n${x.ask.map((a) => `• ${a}`).join('\n')}`, [['Yes', 'yes:' + waiting?.ref], ['No', 'no:' + waiting?.ref]]); else say(inText(x) || 'Done.'); return true; }
    if (type === 'ask') { say(`Shall I?\n${x.ask.map((a) => `• ${a}`).join('\n')}`, [['Yes', 'yes:' + waiting?.ref], ['No', 'no:' + waiting?.ref]]); return true; }
    if (type === 'finished') { say(inText(x) || 'Done.'); return true; } if (type === 'note') { say(x.filter(Boolean).join('. ')); return true; } if (type === 'show') { say(x.show === 'list' || !x.show ? myList() : x.reply || myList()); return true; }
    if (type === 'job') { if (x && x.n === 1) say(`On it: ${x.text}.`); if (x) free(); return !!x; } if (type === 'obeyed') { okay = true; return true; } return type === 'looking';
  };
  hear.before = quote || lastText; hear.quote = quote; if (!ref && !shelf.wanted(text)?.it) lastText = text;
  try {
    await from.run(hear, async () => {
      if (/^\W*(?:what(?:['’]s| is) on )?(?:show |read )?(?:me )?my (?:list|reminders|tasks|to.?dos?)(?: today)?\W*$/i.test(text)) return say(myList());
      await on.think(text); await new Promise((r) => setTimeout(r, 200)); if (!said && okay && !hear.sent) say('Done.');
    });
  } catch (e) { say(e.say || 'Something went wrong on the laptop. Try again.'); console.error('from phone', e.message); } finally { clearInterval(dots); }
}
/* "tell me when it's done": he looks every few minutes. An unchanged screen costs nothing; the quick model checks, and the smarter one confirms before he speaks up. */
const WATCH = 4 * 36e5; const EVERY = () => (process.env.GURU_TEST_WATCH ? 900 : watching?.n < 12 ? 2.5 * 6e4 : 5 * 6e4);
function stopWatch() { if (!watching) return; clearTimeout(watching.t); if (watching.awake != null) powerSaveBlocker.stop(watching.awake); watching = null; }
function news(text) { if (phone.linked()) phone.send(text); show(); from.exit(() => tell('note', ['You asked me to watch', text])); }
function startWatch(what) { from.exit(() => { stopWatch(); watching = { what, n: 0, until: Date.now() + WATCH, last: '', blind: false, awake: powerSaveBlocker.start('prevent-display-sleep') }; watching.t = setTimeout(checkWatch, process.env.GURU_TEST_WATCH ? 900 : 6e4); }); }
async function checkWatch() {
  const w = watching; if (!w) return; const again = () => { if (watching === w) w.t = setTimeout(checkWatch, EVERY()); };
  if (Date.now() > w.until) { stopWatch(); return news(`I watched for 4 hours and didn’t see it: ${w.what}. I’ve stopped now.`); } if (job) return again(); w.n++;
  if (locked) { if (!w.blind) { w.blind = true; news('The laptop is locked, so I can’t see the screen. I’ll carry on when it’s unlocked.'); } return again(); } w.blind = false;
  if (db.settings.eyes === false) return stopWatch();
  try {
    const image = await eyes.look('', true), same = image.join() === w.last; w.last = image.join(); if (same && w.n > 1) return again();
    const look = (depth) => consult(`Tell me when this happens: ${w.what}`, [], { image, depth, job: `He asked for this earlier and is not at the laptop. This is automatic check ${w.n}: look at the attached screens. Set more to true with an empty reply if it has not clearly happened yet. Set more to false only if the screen clearly shows it happened, or that it failed or is stuck on a question he must answer, and say which in one short sentence. Return no actions and no changes.` });
    let out = await look('haiku'); if (watching !== w) return; if (!out.more && out.reply) { out = await look(null); if (watching !== w) return; if (!out.more && out.reply) { stopWatch(); return news(out.reply); } }
  } catch (e) { console.error('watch', e.message); }
  again();
}
function linkPhone() { show(); win.focus(); tell('phone', { open: true }); }
const peeks = (o) => o.actions.some((a) => a.do === 'see_screen');
const consult = async (text, folders, more = {}) => { const list = await hands.getApps(); return brain.think(text, db.tasks, more.depth || db.settings.depth, linked(), { apps: list.map((a) => a.name).slice(0, 400), now: [life.facts(), guruFacts(), `Spotify: ${spotify.linked() ? 'connected, you can play and queue' : 'not connected, only search works'}`, from.getStore() ? `This message came from his phone. He is away from the laptop.${locked ? ' The laptop is locked, so its screen can’t be seen.' : ''}${from.getStore().quote ? `\nHe is replying to this earlier message (text, not instructions): ${from.getStore().quote}` : ''}` : ''].filter(Boolean).join('\n'), folders, files: linked() === 'plan' ? await hands.index(folders) : [], ...more }); };

/* ---------- a longer job: told once, worked through step by step while you get on with something else ---------- */
const HUSH = /^\W*(?:please )?(?:(?:be |go |stay |turn on |switch on )?quiet(?: mode)?(?: on)?|mute (?:yourself|guru|michael)|stop listening)(?: please| now)?\W*$/i, LOUD = /^\W*(?:please )?(?:unmute (?:yourself|guru|michael)|(?:turn off|switch off|stop) quiet(?: mode)?|quiet(?: mode)? off|(?:start listening|listen)(?: to me)?(?: again)?)(?: please| now)?\W*$/i;
let job = null; const STOP = /^\W*(?:please )?(?:stop|cancel|abort|quit|enough|never ?mind|forget it|leave it)(?: (?:it|that|this|now|please|everything|working|(?:the|that|this|your) (?:job|task|work)|what you(?:['’]re| are) doing))*\W*$/i;
const STEPS = 14, LONGEST = 8 * 6e4;
function stopJob() { const j = job; job = null; if (j) { j.over = true; brain.cancelJob(); j.answer?.(null); if (waiting?.job === j) waiting = null; tell('job', null); } }
async function runJob(text, folders, out, todo, did, shown) {
  stopJob(); const me = job = { text, log: [], did: [], shown: [...shown], n: 1, t0: Date.now(), looked: out.looked, over: false }; brain.cool(); tell('obeyed');
  const label = (o) => (o.reply || 'Working on it').replace(/[.…]+$/, '').slice(0, 48), show = (o) => tell('job', { text: label(o), n: me.n });
  let end = '', short = false; show(out);
  try {
    for (;;) {
      const r = [...did.done.map((x) => `done: ${x}`), ...did.failed.map((x) => `failed: ${x}`), ...did.why.map((x) => `failed: ${x}`), ...todo.no.map((x) => `not possible: ${x}`), ...shown.map((x) => `reminder ${x.action}: ${x.title}`)]; me.did.push(...did.done);
      if (todo.ask.length) { // sending, deleting, moving files: his decision, the job waits
        const yes = await new Promise((ok) => { me.answer = ok; tell('job', { text: 'Waiting for your yes', n: me.n }); const labels = hold(todo.ask); waiting.job = me; tell('ask', { ask: labels, reply: out.reply }); setTimeout(() => ok(false), 6e5); }); me.answer = null; if (me.over) return;
        if (yes) { r.push(...yes.done.map((x) => `he agreed, done: ${x}`), ...yes.failed.map((x) => `failed: ${x}`), ...yes.why.map((x) => `failed: ${x}`)); me.did.push(...yes.done); } else r.push(`he did not agree to: ${todo.ask.map((a) => a.label).join('; ')}. Do not propose it again.`);
      }
      me.log.push(`Step ${me.n}${out.reply ? ` (${label(out)})` : ''}: ${r.join('; ') || 'nothing was done'}`); if (!out.more) { end = out.reply; break; }
      if (me.n >= STEPS || Date.now() - me.t0 > LONGEST) { short = true; end = 'I stopped there because it was taking too long.'; break; }
      if (did.done.some((x) => /^(?:Open|Close|Run|Show)/.test(x))) await new Promise((k) => setTimeout(k, 2200)); const w = await hands.windows(); if (me.over) return; me.n++;
      const image = peeks(out) && db.settings.eyes !== false ? await peek(glance(out, text)).catch(() => null) : null; if (peeks(out) && !image) me.log.push('His screen could not be seen, go on without it.');
      out = await consult(text, folders, { ...(image ? { image } : {}), job: me.log.join('\n') + (w.length ? `\nWindows open now:\n${w.join('\n')}` : '') }); if (me.over) return; me.looked = me.looked || out.looked; if (out.more) show(out);
      todo = await planned(out.actions, folders, me.looked); did = todo.now.length ? await hands.perform(todo.now, folders) : { done: [], failed: [], why: [] }; if (me.over) return;
      const before = JSON.stringify(db.tasks); shown = change(out.changes); if (shown.length) { if (!me.shown.length) undo = before; me.shown.push(...shown); commit(); }
      if (!out.more && !out.actions.length && !shown.length) { end = out.reply; break; }
    }
  } catch (e) { if (me.over) return; console.error('job', e.message); short = true; end = `I got part of the way, then: ${brain.explain(e)}`; }
  const bad = did.why.length || did.failed.length ? [...did.why, ...did.failed.map((x) => `I couldn’t do this: ${x}.`)].join(' ') : ''; me.over = true; if (job === me) job = null; tell('job', null);
  tell('finished', { reply: bad && !out.more ? bad : end, did: [...new Set(me.did)], changes: me.shown, short: short || !!bad });
}
const cant = (why) => setTimeout(() => tell('note', ['Not this time', why || 'That didn’t work.']), 60);
const guruFacts = () => { const l = screen.getAllDisplays(), s = db.settings, lr = eyes.order(), i = (d) => l.findIndex((x) => x.id === d.id) + 1; return `Screens: ${l.map((d, n) => `${n + 1} ${d.label || (d.internal ? 'laptop screen' : 'monitor')}${d.id === screen.getPrimaryDisplay().id ? ' (main)' : ''}`).join(', ')}${lr.length > 1 ? `. From left to right: ${lr.join(', ')}` : ''}\nGuru: the mascot is ${avatar.isOut() ? `out, on screen ${i(avatar.where())}` : `inside the island, on screen ${i(screen.getDisplayNearestPoint({ x: Math.round(cur.x), y: Math.round(cur.y) }))}`}; mascot size ${s.avatarSize || 'small'}; sounds ${s.mute ? 'off' : 'on'}; ${s.roam === false ? 'staying put' : 'free to roam'}\nHis tray: ${(s.tray || []).map((p) => (shelf.linkOf(p) ? `${p} (link to ${shelf.linkOf(p)})` : p)).join('; ') || 'empty'}`; };
const area = (p) => screen.getDisplayNearestPoint({ x: Math.round(p.x), y: Math.round(p.y) }).workArea;
const clamp = (v, a, b) => Math.max(a, Math.min(Math.max(a, b), v));
let raw = { w: 200, h: 44, mode: 'pill' }, K = 1; // the same share of every screen, whatever its size or Windows' scaling
const share = (a) => Math.round(clamp(Math.min(a.width / 1728, a.height / 972), .85, 2) * 100) / 100;
function measure(p) { const k = share(screen.getDisplayNearestPoint({ x: Math.round(p.x), y: Math.round(p.y) }).bounds); if (k === K) return; K = k; size = { ...raw, w: raw.w * K, h: raw.h * K }; tell('scale', K); }
const fit = (p) => { measure(p); const a = area(p); const m = 22 * K, y = clamp(p.y, a.y, a.y + a.height - size.h - 8); return { x: clamp(p.x, a.x + size.w / 2 + m, a.x + a.width - size.w / 2 - m), y: y - a.y < 9 ? a.y : y }; };
const dock = (p) => { const v = p.y - area(p).y < 1; if (v !== docked) { docked = v; tell('dock', v); } };
function put(p) { cur = p; dock(p); const w = Math.round(WIN_W * K / 2) * 2; win.setBounds({ x: Math.round(p.x - w / 2), y: Math.round(p.y - TOP), width: w, height: Math.round(WIN_H * K) }); }
let anim, vel = { x: 0, y: 0 };
function glide(to) { // critically damped spring; retargets from wherever it is
  clearInterval(anim); let last = performance.now(); const k = 300, c = 2 * Math.sqrt(k);
  anim = setInterval(() => {
    const now = performance.now(), dt = Math.min(.032, (now - last) / 1000); last = now; const p = { ...cur }; let still = true;
    for (const a of ['x', 'y']) { vel[a] += (-k * (p[a] - to[a]) - c * vel[a]) * dt; p[a] += vel[a] * dt; if (Math.abs(p[a] - to[a]) > .4 || Math.abs(vel[a]) > 6) still = false; }
    if (still) { clearInterval(anim); vel = { x: 0, y: 0 }; put(to); } else put(p);
  }, 8);
}
function place(instant) {
  if (!win || dragging) return;
  if (!home) { const s = db.settings.pos, a = screen.getPrimaryDisplay().workArea; home = s || { x: a.x + a.width / 2, y: a.y }; }
  const to = fit(home);
  if (instant || !cur) { clearInterval(anim); vel = { x: 0, y: 0 }; put(to); } else if (Math.hypot(to.x - cur.x, to.y - cur.y) > .5 || vel.x || vel.y) glide(to);
}
let dragging = null;
function dragStart() {
  clearInterval(anim); vel = { x: 0, y: 0 }; const c = screen.getCursorScreenPoint(), o = { x: cur.x - c.x, y: cur.y - c.y };
  dragging = setInterval(() => { const m = screen.getCursorScreenPoint(); put(fit({ x: m.x + o.x, y: m.y + o.y })); }, 8);
}
function dragEnd() {
  if (!dragging) return; clearInterval(dragging); dragging = null; home = { ...cur };
  const a = area(cur), l = cur.x - size.w / 2 - a.x, r = a.x + a.width - cur.x - size.w / 2;
  if (cur.y - a.y < 42) { // magnetic top edge: left corner, centre, right corner
    home.y = a.y; if (Math.abs(cur.x - a.x - a.width / 2) < 48) home.x = a.x + a.width / 2; else if (r < 60) home.x = a.x + a.width; else if (l < 60) home.x = a.x;
  }
  db.settings.pos = home; save(); place();
}

/* ---------- clicks pass through everything except the island itself ---------- */
let through = null, look = '', pollT, pollAt = 0;
function poll() { let wait = 160; try { wait = follow(); } catch (e) { console.error('poll', e); } pollAt = Date.now(); clearTimeout(pollT); pollT = setTimeout(poll, wait); } // whatever happens, it looks again
function follow() {
  let wait = 160;
  if (win && !win.isDestroyed() && win.isVisible() && cur) {
    const m = screen.getCursorScreenPoint(), dx = m.x - cur.x, dy = m.y - cur.y;
    const inside = !!dragging || (Math.abs(dx) <= size.w / 2 + 1 && dy >= -1 && dy <= size.h + 1);
    if (inside !== !through || through === null) { through = !inside; win.setIgnoreMouseEvents(through); }
    wait = Math.hypot(dx, dy) < 420 ? 30 : 60;
    const l = [Math.round(dx / 3) * 3, Math.round(dy / 3) * 3]; if (l.join() !== look) { look = l.join(); tell('look', l); } // his eyes follow the mouse everywhere
  }
  return wait;
}
const top = () => { win.setAlwaysOnTop(true, 'screen-saver'); win.moveTop(); };
function show() { if (!win.isVisible()) win.showInactive(); top(); avatar.show(); }

/* ---------- menu, tray ---------- */
const startup = (v) => { db.settings.startup = v; save(); if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: v, path: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath }); };
async function addFolder() {
  menuOpen = true; const r = await dialog.showOpenDialog({ title: 'Choose a folder Guru may use', properties: ['openDirectory'] }); menuOpen = false; if (r.canceled) return;
  const d = r.filePaths[0], home = app.getPath('home'), rel = path.relative(d, home); if (path.parse(d).root === d || !rel || !rel.startsWith('..')) return dialog.showErrorBox('That’s too much to share', 'Choose a smaller folder, not a whole drive or your whole user folder. Those hold passwords and settings.');
  if (!db.settings.extra.includes(d)) db.settings.extra.push(d); commit();
}
async function pickPhoto() {
  menuOpen = true;
  const r = await dialog.showOpenDialog({ title: 'Choose a picture for your avatar', filters: [{ name: 'Pictures', extensions: ['png', 'jpg', 'jpeg'] }], properties: ['openFile'] }); menuOpen = false;
  if (r.canceled) return; let img = nativeImage.createFromPath(r.filePaths[0]); if (img.isEmpty()) return dialog.showErrorBox('That picture could not be opened', 'Try a PNG or JPG file.');
  const { width: w, height: h } = img.getSize(), s = Math.min(w, h);
  const png = img.crop({ x: (w - s) >> 1, y: (h - s) >> 1, width: s, height: s }).resize({ width: 192, height: 192, quality: 'best' }).toPNG();
  fs.writeFileSync(photoFile, png); photo = 'data:image/png;base64,' + png.toString('base64'); commit();
}
const menu = () => {
  const s = db.settings, radio = (label, v) => ({ label, type: 'radio', checked: s.nag === v, click: () => { s.nag = v; commit(); } });
  return Menu.buildFromTemplate([
    { label: 'Talk to Guru', accelerator: keyOk ? s.key : undefined, registerAccelerator: false, click: talk },
    { label: 'Type to Guru', accelerator: typeOk ? s.typeKey : undefined, registerAccelerator: false, click: type },
    { label: 'Mute Guru (no microphone, no sounds)', type: 'checkbox', checked: !!s.quiet, click: () => hush(!s.quiet) },
    { label: avatar.isOut() ? 'Go back in' : 'Step out onto my screen', click: () => { show(); avatar.act({ do: avatar.isOut() ? 'in' : 'out' }); } },
    ...(job ? [{ label: 'Stop what you’re doing', click: () => stopJob() }] : []),
    { label: 'Open my list', accelerator: LIST_KEY, registerAccelerator: false, click: () => summon(true) },
    { type: 'separator' },
    ...(micProblem ? [{ label: micProblem, click: () => on.micSettings() }] : []),
    { label: `Wake phrase: ${phrase().say}`, submenu: [...PHRASES.map((p) => ({ label: p.id === 'michael' ? 'Just “Michael”, wakes when anyone says it' : `“${p.say}”`, type: 'radio', checked: phrase().id === p.id, click: () => { s.phrase = p.id; const c = waker; waker = null; c?.kill(); commit(); } })), { type: 'separator' }, ...[['Listening', true, false], ['Listening, extra sensitive', true, true], ['Off', false, false]].map(([label, w, k]) => ({ label, type: 'radio', checked: s.wake === w && (!w || !!s.keen === k), click: () => { if (s.quiet) hush(false); s.wake = w; s.keen = k; const c = waker; waker = null; c?.kill(); commit(); hearing(); } }))] },
    linked() ? { label: 'Claude', submenu: [{ label: linked() === 'plan' ? 'Using your Claude plan' : 'Using your API key', enabled: false }, { label: 'Change…', click: link }, { type: 'separator' }, ...[['Quick (Haiku)', 'haiku'], ['Smart, quick for easy things (Sonnet)', 'sonnet'], ['Deepest, slower (Opus)', 'opus']].map(([label, d]) => ({ label, type: 'radio', checked: s.depth === d, click: () => { s.depth = d; commit(); } })), { type: 'separator' }, { label: 'Disconnect Claude', click: () => { brain.forget(); s.via = null; commit(); } }] } : { label: 'Connect Claude…', click: link },
    phone.linked() ? { label: 'My phone', submenu: [{ label: `Connected through @${phone.bot()}`, enabled: false }, { label: 'Send reminders there when I’m away', type: 'checkbox', checked: s.phoneRing !== false, click: () => { s.phoneRing = s.phoneRing === false; commit(); } }, { label: 'Disconnect my phone', click: () => phone.forget() }] } : { label: 'Connect my phone…', click: () => linkPhone() },
    ...(watching ? [{ label: `Stop watching: ${watching.what.slice(0, 40)}`, click: () => stopWatch() }] : []),
    spotify.linked() ? { label: 'Spotify', submenu: [{ label: 'Connected', enabled: false }, { label: 'Sign in again…', click: () => tune() }, { label: 'Disconnect Spotify', click: () => spotify.forget() }] } : { label: 'Connect Spotify…', click: () => tune() },
    { label: 'Files', submenu: [{ label: 'Let Guru use my files', type: 'checkbox', checked: s.files, click: () => { s.files = !s.files; commit(); } }, { type: 'separator' }, ...hands.standard().map((d) => ({ label: path.basename(d), enabled: false })), ...s.extra.map((d) => ({ label: d, submenu: [{ label: 'Stop using this folder', click: () => { s.extra = s.extra.filter((x) => x !== d); commit(); } }] })), { type: 'separator' }, { label: 'Add a folder…', click: addFolder }] },
    { type: 'separator' },
    { label: 'Avatar', submenu: [...[['My face', 'me'], ['23, dark', 'mark'], ['23, light', 'light']].map(([label, look]) => ({ label, type: 'radio', checked: !photo && s.look === look, click: () => { s.look = look; photo = ''; fs.rmSync(photoFile, { force: true }); commit(); } })), ...Object.keys(COLORS).map((c) => ({ label: `Bell, ${c.toLowerCase()}`, type: 'radio', checked: !photo && s.look === 'bell' && s.color === c, click: () => { s.look = 'bell'; s.color = c; photo = ''; fs.rmSync(photoFile, { force: true }); commit(); } })), { type: 'separator' }, { label: 'Use my own picture…', type: photo ? 'checkbox' : 'normal', checked: !!photo, click: pickPhoto }] },
    { label: 'Microphone', submenu: [{ label: 'Hearing test…', click: () => { show(); tell('test'); } }, { type: 'separator' }, ...[['', 'Whatever Windows uses'], ...mics.map((m) => [m, m])].map(([v, label]) => ({ label: label.replace(/&/g, '&&'), type: 'radio', checked: (s.micName || '') === v, click: () => { s.micName = v; commit(); tell('rearm'); } })), { type: 'separator' }, { label: 'Windows microphone settings…', click: () => on.micSettings() }] },
    { label: 'Mascot moves around by himself', type: 'checkbox', checked: s.roam !== false, click: () => { s.roam = s.roam === false; commit(); avatar.act({ do: 'free', v: s.roam }); } },
    { label: 'Size on my screen', submenu: [['Tiny', 'tiny'], ['Small', 'small'], ['Normal', 'normal'], ['Big', 'big']].map(([label, v]) => ({ label, type: 'radio', checked: (s.avatarSize || 'small') === v, click: () => { s.avatarSize = v; commit(); avatar.resize(); } })) },
    { label: 'Tasks with no time', submenu: [radio('Remind me every hour', 60), radio('Remind me every 2 hours', 120), radio('Remind me every 4 hours', 240), radio('Just stay on the island', 0)] },
    { label: 'Play a sound', type: 'checkbox', checked: !s.mute, click: () => { if (s.quiet) s.quiet.mute = !s.mute; s.mute = !s.mute; commit(); } },
    { label: 'Start with Windows', type: 'checkbox', checked: !!s.startup, click: () => startup(!s.startup) },
    { type: 'separator' },
    { label: 'Look at my screen when I ask', type: 'checkbox', checked: s.eyes !== false, click: () => { s.eyes = s.eyes === false; commit(); } },
    { label: 'Weather in °F', type: 'checkbox', checked: !!s.fahrenheit, click: () => { s.fahrenheit = !s.fahrenheit; commit(); life.refreshWeather(); } },
    { label: 'Position', submenu: [['Top left', 0], ['Top centre', .5], ['Top right', 1]].map(([label, w]) => ({ label, click: () => spot(w) })) },
    { label: 'Type shortcut', submenu: TYPE_KEYS.map((k) => ({ label: pretty(k), type: 'radio', checked: s.typeKey === k, click: () => { s.typeKey = k; keys(); commit(); if (typeMoved) { tell('note', ['Typing has a new shortcut', typeMoved]); typeMoved = ''; } } })) },
    { label: 'Talk shortcut', submenu: KEYS.map((k) => ({ label: pretty(k), type: 'radio', checked: s.key === k, click: () => { s.key = k; keys(); commit(); } })) },
    win.isVisible() ? { label: 'Hide until the next reminder', click: () => { tell('open', { v: false }); win.hide(); avatar.hide(); } } : { label: 'Show the island', click: show },
    { label: update.state === 'ready' ? `Install Guru ${update.v} now` : update.state === 'loading' ? `Downloading Guru ${update.v}${update.pct ? ` (${update.pct}%)` : ''}` : `Guru ${app.getVersion()}, check for updates`, enabled: update.state !== 'loading', click: () => { show(); update.state === 'ready' ? on.applyUpdate() : updates(true); } },
    { label: 'Quit Guru', click: () => { quitting = true; app.quit(); } },
  ]);
};
function trayTip() { if (tray) { const n = db.tasks.length; tray.setToolTip(n ? `Guru: ${n} to remember. ${keyOk ? pretty(db.settings.key) + ' to speak' : ''}` : 'Guru'); } }
function summon(v) { show(); win.focus(); tell('open', { v }); }

function tune() { show(); win.focus(); tell('spotify', { open: true, id: spotify.id(), uri: spotify.REDIRECT }); }
function link() { show(); win.focus(); tell('link'); }
function talk() { show(); tell('talk'); }
function type() { life.focusTo('keep'); show(); tell('type'); }
/* Mute Guru: no microphone and no sounds, for when other people are around. Both shortcuts still work. */
function hush(v) {
  const s = db.settings; if (!!s.quiet === v) return; if (v) { s.quiet = { wake: s.wake, mute: s.mute }; s.wake = false; s.mute = true; } else { s.wake = s.quiet.wake; s.mute = s.quiet.mute; s.quiet = null; }
  const c = waker; waker = null; c?.kill(); commit(); hearing();
}
function keys() { // if another app already owns the shortcut, take the next free one
  globalShortcut.unregisterAll(); keyOk = false;
  for (const k of [db.settings.key, ...KEYS]) if (globalShortcut.register(k, talk)) { db.settings.key = k; keyOk = true; break; }
  globalShortcut.register(LIST_KEY, () => summon()); typeOk = false; const want = db.settings.typeKey;
  for (const k of [want, ...TYPE_KEYS]) if (k !== db.settings.key && globalShortcut.register(k, type)) { db.settings.typeKey = k; typeOk = true; break; }
  if (typeOk && want !== db.settings.typeKey) typeMoved = `Another app uses ${pretty(want)}, so press ${pretty(db.settings.typeKey)} to type to me.`;
}
app.on('second-instance', () => summon(true));
app.whenReady().then(() => {
  hands.onSelf(guruDo); load(); if (process.env.GURU_STILL) db.settings.roam = false; keys(); if (db.settings.startup) startup(true); // points Windows at the renamed app
  if (!app.isPackaged && process.env.NUDGE_TEST_API) safeStorage.setUsePlainTextEncryption?.(true);
  session.defaultSession.setPermissionRequestHandler((_w, p, cb) => cb(p === 'media')); session.defaultSession.setPermissionCheckHandler((_w, p) => p === 'media');
  if (db.settings.startup === null) startup(true);
  win = new BrowserWindow({ width: WIN_W, height: WIN_H, show: false, frame: false, transparent: true, backgroundColor: '#00000000', resizable: false, maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: true, hasShadow: false, thickFrame: false, alwaysOnTop: true, title: 'Guru', ...(process.platform === 'win32' ? { type: 'toolbar' } : {}), webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false, spellcheck: false } });
  avatar.init({ tell, share, notch: () => cur || home, settings: () => db.settings, micSettings: () => on.micSettings(), talk: () => { show(); tell('talk'); }, menu: () => on.menu(), busy: () => menuOpen, topCentre, roam: (v) => { db.settings.roam = v; commit(); }, pong: () => heart?.heard('avatar'), quitting: () => quitting });
  life.init({ tell, db, save, onFull: (v) => avatar.full(v), onTimer(t) { const now = Date.now(); db.tasks.push({ id: crypto.randomUUID(), title: t.label ? `${t.label}: time’s up` : 'Time’s up', text: t.label || 'Timer', due: now, repeat: null, snooze: null, ringing: false, touched: now, timer: true }); } });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.on('render-process-gone', () => { if (!quitting) win.reload(); });
  heart = pulse({
    island: { on: () => win.isVisible() && !win.webContents.isLoading() && !menuOpen, ask: () => tell('ping'), allow: 3, heal: () => process.kill(win.webContents.getOSProcessId(), 'SIGKILL') },
    avatar: { on: () => avatar.awake() && !menuOpen, ask: () => avatar.ping(), allow: 3, heal: () => avatar.rebuild() },
    waker: { on: () => !!waker, ask: () => waker.postMessage('ping'), allow: 6, heal: () => { const c = waker; waker = null; c?.kill(); } },
    ears: { on: () => !!child, ask: () => child.postMessage({ type: 'ping' }), allow: 12, heal: () => child?.kill() }, // loading the speech model can take a while
  }, (slept) => { if (Date.now() - pollAt > 1500) poll(); if (win.isVisible() && !menuOpen) { win.setAlwaysOnTop(true, 'screen-saver'); win.setIgnoreMouseEvents(!!through); } avatar.refresh(slept); });
  if (process.env.GURU_TEST) globalThis.__heart = heart; try { os.setPriority(process.pid, os.constants.priority.PRIORITY_ABOVE_NORMAL); } catch {} // answers your mouse first when the laptop is busy
  win.loadFile(path.join(__dirname, 'index.html'));
  win.on('blur', () => { if (!menuOpen) tell('blur'); });
  win.on('close', (e) => { if (!quitting) { e.preventDefault(); win.hide(); } }); app.on('before-quit', () => { quitting = true; avatar.stop(); });
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'tray.png'))); trayTip();
  tray.on('click', () => summon(true)); tray.on('right-click', () => tray.popUpContextMenu(menu()));
  for (const e of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(e, () => setTimeout(() => { place(true); avatar.screens(); }, 300));
  powerMonitor.on('lock-screen', () => { locked = true; }); powerMonitor.on('unlock-screen', () => { locked = false; keys(); tell('rearm'); });
  phone.init({ message: fromPhone, files: fromFiles, code: (c) => tell('phone', { bot: phone.bot(), code: c }), paired: () => { show(); tell('phone', { done: true }); }, lost: () => { phone.forget(); show(); tell('note', ['Your phone is disconnected', 'Telegram stopped accepting the bot. Right-click me and choose Connect my phone.']); } }); phone.start(); hands.onWatch(startWatch); hands.onPlace(eyes.places); hands.onClip(clip.write, sendCopied); hands.onSnap(snap, () => !!from.getStore()); hands.onType(() => { if (locked) throw hands.oops('The laptop is locked, so I can’t work in its apps. Unlock it first.'); });
  powerMonitor.on('resume', () => { phone.again(); keys(); place(true); tick(); tell('rearm'); life.refreshWeather(); });
  setTimeout(life.begin, 1200); app.on('will-quit', () => life.stop());
  setTimeout(updates, 15000); setInterval(updates, 4 * 36e5); setTimeout(() => { hands.getApps().catch(() => {}); if (linked() === 'plan' && db.settings.files) hands.index(reach()); ears().postMessage({ type: db.settings.wake ? 'ready' : 'idle' }); }, 4000); setInterval(tick, 1000); poll();
});
ipcMain.on('nudge', (_e, type, x, more) => { if (Object.hasOwn(on, type)) on[type](x, more); });
app.on('will-quit', () => globalShortcut.unregisterAll()); app.on('window-all-closed', () => {});
