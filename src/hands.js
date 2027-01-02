// What Guru can do on the laptop. Opening things is instant. Anything that changes a file is described first and only runs after a yes.
const shelf = require('./tray');
const { app, shell } = require('electron'), fs = require('fs'), path = require('path'), { spawn, execFile } = require('child_process'), life = require('./life');
const WIN = process.platform === 'win32';
const run = (exe, args, ms = 20000) => new Promise((ok) => execFile(exe, args, { windowsHide: true, timeout: ms, maxBuffer: 2e7, encoding: 'utf8' }, (e, out) => ok(e ? '' : out)));
const spotify = require('./spotify');
const PS = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const ps = (s, ms) => run(PS, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(s, 'utf16le').toString('base64')], ms);

/* ---------- apps and games ---------- */
let apps = [], appsAt = 0, loading = null;
const ls = (d) => { try { return fs.readdirSync(d); } catch { return []; } }, cat = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
async function findApps() {
  const out = new Map(), add = (name, open) => { name = String(name || '').trim(); if (name && !/\b(uninstall|readme|release notes|help|manual|website|documentation)\b/i.test(name) && !out.has(name.toLowerCase())) out.set(name.toLowerCase(), { name, open }); };
  if (!app.isPackaged && process.env.NUDGE_TEST_APPS) JSON.parse(process.env.NUDGE_TEST_APPS).forEach((n) => add(n, { test: n }));
  if (WIN) {
    const steam = (await run('reg.exe', ['query', 'HKCU\\Software\\Valve\\Steam', '/v', 'SteamPath'])).match(/SteamPath\s+REG_SZ\s+(.+)/)?.[1]?.trim();
    if (steam) for (const lib of new Set([steam, ...[...cat(path.join(steam, 'steamapps', 'libraryfolders.vdf')).matchAll(/"path"\s+"([^"]+)"/g)].map((m) => m[1].replace(/\\\\/g, '\\'))])) for (const f of ls(path.join(lib, 'steamapps'))) if (/^appmanifest_\d+\.acf$/.test(f)) { const t = cat(path.join(lib, 'steamapps', f)); add(t.match(/"name"\s+"([^"]+)"/)?.[1], { url: `steam://rungameid/${f.match(/\d+/)[0]}` }); }
    const epic = path.join(process.env.ProgramData || 'C:\\ProgramData', 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests');
    for (const f of ls(epic)) if (f.endsWith('.item')) try { const j = JSON.parse(cat(path.join(epic, f))); add(j.DisplayName, { url: `com.epicgames.launcher://apps/${encodeURIComponent(j.AppName)}?action=launch&silent=true` }); } catch {}
    try { for (const a of [].concat(JSON.parse(await ps('[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-StartApps | Select-Object Name,AppID | ConvertTo-Json -Compress', 40000) || '[]'))) if (a.AppID && !/^https?:/i.test(a.AppID)) add(a.Name, { id: a.AppID }); } catch {}
    for (const d of [app.getPath('desktop'), path.join(process.env.PUBLIC || 'C:\\Users\\Public', 'Desktop')]) for (const f of ls(d)) if (/\.(lnk|url)$/i.test(f)) add(f.replace(/\.\w+$/, ''), { file: path.join(d, f) });
  }
  apps = [...out.values()]; appsAt = Date.now(); return apps;
}
const getApps = (fresh) => {
  if (fresh || !appsAt || Date.now() - appsAt > 18e5) loading = loading || findApps().finally(() => { loading = null; });
  return fresh || !appsAt ? loading || Promise.resolve(apps) : Promise.resolve(apps); // an old list is good enough while a new one loads
};
const N = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, twenty: 20, thirty: 30 };
const words = (s) => s.toLowerCase().replace(/\btwenty[ -](one|two|three|four|five|six|seven|eight|nine)\b/g, (_, x) => 20 + N[x]).replace(/&/g, ' and ').replace(/([a-z])(\d)/g, '$1 $2').replace(/['’.]/g, '').split(/[^a-z0-9+#]+/).filter(Boolean).map((w) => (w in N ? String(N[w]) : w));
const ALIAS = [[/\bfifa\b/i, 'ea sports fc'], [/\b(?:vs|v s) ?code\b/i, 'visual studio code'], [/\bchrome\b/i, 'google chrome'], [/\b(?:file )?explorer\b|\bmy files\b/i, 'file explorer'], [/\bpowerpoint\b/i, 'powerpoint'], [/\bwhats ?app\b/i, 'whatsapp'], [/\bgenshin\b(?! impact)/i, 'genshin impact']];
function match(q, list = apps) { // returns { app, sure }
  const forms = [q, ...ALIAS.filter(([r]) => r.test(q)).map(([r, to]) => q.replace(r, to))]; let best = null;
  for (const f of forms) {
    const want = words(f).filter((w) => !['the', 'my', 'app', 'game', 'please', 'a', 'program'].includes(w)); if (!want.length) continue; const nums = want.filter((w) => /^\d+$/.test(w)), names = want.filter((w) => !/^\d+$/.test(w));
    for (const a of list) {
      const have = words(a.name), hn = have.filter((w) => /^\d+$/.test(w)), hit = names.filter((w) => have.includes(w) || (w.length > 3 && have.some((h) => h.startsWith(w) || h === w + 's'))).length;
      if (!names.length ? have.join() !== want.join() : hit < names.length && have.join('') !== want.join('')) continue;
      const numsOk = nums.every((n) => hn.includes(n)), score = 100 - Math.abs(have.length - want.length) * 4 + (have.join() === want.join() ? 50 : 0) - (numsOk ? 0 : 60) - (f === q ? 0 : 3) + (nums.length ? 0 : Math.max(0, ...hn.map(Number).filter((x) => x < 100)) / 100);
      if (!best || score > best.score) best = { app: a, score, sure: numsOk && score > 78 };
    }
  }
  return best;
}
const opened = new Map(), justOpened = (a) => Date.now() - (opened.get(a.name) || 0) < 25000; let lastApp = { name: '', at: 0 }; const about = (n) => { if (n) lastApp = { name: n, at: Date.now() }; };
async function launch(a) {
  opened.set(a.name, Date.now()); about(a.name);
  const o = a.open; if (o.test) return; if (o.url) return shell.openExternal(o.url); if (o.file) { const e = await shell.openPath(o.file); if (e) throw new Error(e); return; }
  spawn(path.join(process.env.SystemRoot || 'C:\\Windows', 'explorer.exe'), [`shell:AppsFolder\\${o.id}`], { detached: true, stdio: 'ignore' }).unref();
}

/* ---------- folders it may look in ---------- */
const standard = () => ['desktop', 'documents', 'downloads', 'pictures', 'videos', 'music'].map((k) => { try { return app.getPath(k); } catch { return ''; } }).filter((d) => d && fs.existsSync(d));
const real = (p) => { let q = path.resolve(p), tail = []; for (;;) { try { return path.join(fs.realpathSync.native(q), ...tail); } catch { const up = path.dirname(q); if (up === q) return path.resolve(p); tail.unshift(path.basename(q)); q = up; } } };
const low = (s) => (WIN ? s.toLowerCase() : s);
function allowed(p, folders) { // must sit inside a folder the user allowed, after following links
  if (!p || !path.isAbsolute(p) || /^\\\\/.test(p)) return false; const r = low(real(p));
  return folders.some((f) => { const b = low(real(f)); return r !== b && r.startsWith(b.endsWith(path.sep) ? b : b + path.sep); });
}
const SKIP = /^(\.|node_modules$|\$recycle|appdata$|__pycache__$)/i;
let files = { key: '', list: [], at: 0 }, walking = null;
async function walk(folders, cap = 20000) {
  const out = [], q = folders.map((d) => [d, 0]), end = Date.now() + 20000, fp = fs.promises;
  while (q.length && out.length < cap && Date.now() < end) { const [d, n] = q.shift(); let es; try { es = await fp.readdir(d, { withFileTypes: true }); } catch { continue; }
    await Promise.all(es.map(async (e) => { if (SKIP.test(e.name) || e.isSymbolicLink()) return; const p = path.join(d, e.name); if (e.isDirectory()) { out.push({ p: p + path.sep, m: 0, s: 0 }); if (n < 7) q.push([p, n + 1]); } else if (e.isFile()) try { const s = await fp.stat(p); out.push({ p, m: s.mtimeMs, s: s.size }); } catch {} })); }
  return out;
}
function index(folders) { // answers at once from the last list and refreshes it behind the scenes; only the very first list is waited for
  const key = folders.join('|'); if (!folders.length) return Promise.resolve([]);
  if (!walking && (files.key !== key || Date.now() - files.at > 45000)) walking = walk(folders).then((list) => { files = { key, list, at: Date.now() }; return list; }).finally(() => { walking = null; });
  return files.key === key ? Promise.resolve(files.list) : walking.then(() => files.list);
}

/* ---------- doing ---------- */
const RUNS = /\.(exe|com|bat|cmd|ps1|psm1|vbs|vbe|js|jse|wsf|wsh|msi|msix|appx|scr|pif|reg|hta|cpl|jar|lnk|url|scf|inf|py|pyw|application|appref-ms|chm|iso|img|vhd|vhdx|settingcontent-ms|library-ms|website|one)$/i;
const OPENERS = ['open_app', 'open_file', 'show_in_folder', 'open_url', 'control'], CHANGES = ['move', 'copy', 'make_folder', 'write_file', 'recycle'], TEXT = /\.(txt|md|csv)$/i;
const CONTROL = { mute: [173, 'Mute or unmute'], volume_down: [174, 'Turn the volume down'], volume_up: [175, 'Turn the volume up'], next_track: [176, 'Next track'], previous_track: [177, 'Previous track'], play_pause: [179, 'Play or pause'], lock: [0, 'Lock the laptop'],
  dark_mode: ['theme 0', 'Turn on dark mode'], light_mode: ['theme 1', 'Turn on light mode'], screenshot: ['snip', 'Take a screenshot'], show_desktop: ['MinimizeAll', 'Show the desktop'], restore_windows: ['UndoMinimizeALL', 'Bring the windows back'] };
const POWER = { sleep: ['sleep', 'Sleep the laptop'], restart: ['restart', 'Restart the laptop'], shut_down: ['off', 'Shut down the laptop'] };
/* everything Guru can do with himself. The words Claude sends must match one of these exactly. */
const NUM = '(?:0(?:\\.\\d+)?|1(?:\\.0+)?|\\.\\d+)', SELF = [
  [/^mascot:(?:drop|out)$/, 'Drop in'], [/^mascot:in$/, 'Go back in'], [/^mascot:here$/, 'Walk to your cursor'], [/^mascot:next_screen$/, 'Go to the next screen'], [/^mascot:screen:\d$/, 'Go to that screen'], [new RegExp(`^mascot:go:${NUM}:${NUM}$`), 'Walk there'], [/^mascot:(?:top|aside|stay|roam|nap|spin|dance|jump|wave)$/, 'Do that'],
  [/^island:next_screen$/, 'Move the island to the next screen'], [/^island:screen:\d$/, 'Move the island to that screen'], [/^island:(?:left|center|right)$/, 'Move the island'], [new RegExp(`^island:at:${NUM}:${NUM}$`), 'Move the island'], [/^island:hide$/, 'Hide the island'], [/^island:show$/, 'Show the island'],
  [/^size:(?:tiny|small|normal|big)$/, 'Change the mascot’s size'], [/^quiet:(?:on|off)$/, 'Mute or unmute me'], [/^sound:on$/, 'Sounds on'], [/^sound:off$/, 'Sounds off'], [/^open:(?:list|calendar|timer|weather|mirror|tray)$/, 'Open that'], [/^hearing_test$/, 'Hearing test'], [/^check_updates$/, 'Check for updates'] ];
const MUSIC = (a) => ({ play: `Play ${a.q}`, queue: `Queue ${a.q}`, search: `Search Spotify for ${a.q}` }[a.what]);
const openSpotify = () => shell.openExternal('spotify:').catch(() => { throw oops('Spotify isn’t on this laptop.'); });
async function music(a) { // with Spotify connected it really plays; without, its search is one click away
  const find = async () => { const q = encodeURIComponent(a.q); if (!app.isPackaged && process.env.NUDGE_TEST_SPOTIFY) return; try { await shell.openExternal('spotify:search:' + q); } catch { await shell.openExternal('https://open.spotify.com/search/' + q); } };
  if (a.what === 'search') { await find(); return `Spotify is showing ${a.q}`; } if (spotify.linked()) return spotify[a.what](a.q, a.kind, app.isPackaged ? openSpotify : async () => {});
  await find(); throw oops(`I’ve opened ${a.q} in Spotify. To let me press play too, right-click me and choose Connect Spotify.`);
}
/* the windows that are open, so a long task can see whether something worked */
async function windows() { if (process.platform !== 'win32') return []; const o = await ps(`Get-Process | ? { $_.MainWindowTitle -and $_.ProcessName -notin 'guru','TextInputHost' } | % { $_.ProcessName + ': ' + $_.MainWindowTitle }`, 8000); return String(o).split(/\r?\n/).map((x) => x.trim().slice(0, 140)).filter(Boolean).slice(0, 25); }
const KNOWN = /^https:\/\/(?:www\.google\.com\/(?:search\?|maps\/search\/)|www\.youtube\.com\/results\?|open\.spotify\.com\/search\/|mail\.google\.com\/mail\/\?view=cm|wa\.me\/\?text=)/; // plain searches and unsent drafts: nothing here can carry what he read to a stranger
const itself = (p) => SELF.find(([re]) => re.test(p)); let self = () => { throw new Error('not ready'); };
const base = (p) => path.basename(p) || p;
/* Splits what Claude asked for into: do now, ask first, refuse. Nothing here trusts the request. */
async function plan(actions, folders, readFiles) {
  const now = [], ask = [], no = [];
  for (const a of (Array.isArray(actions) ? actions : []).slice(0, 200)) {
    const p = String(a.path || ''), to = String(a.to || '');
    if (a.do === 'open_app') { await getApps(); let m = match(p); if (!m) { await getApps(true); m = match(p); } if (!m) no.push(`I couldn’t find ${p} on this laptop.`); else (m.sure ? now : ask).push({ do: 'open_app', app: m.app, label: `Open ${m.app.name}` }); }
    else if (a.do === 'open_url') { let u; try { u = new URL(p); } catch {} if (!u || !/^https?:$/.test(u.protocol) || u.username) no.push('That web address didn’t look right.'); else (readFiles && !KNOWN.test(u.href) ? ask : now).push({ do: 'open_url', path: u.href, label: `Open ${u.hostname.replace(/^www\./, '')}${readFiles ? u.pathname + u.search : ''}`.slice(0, 160) }); }
    else if (a.do === 'control' && /^timer:\d{1,5}(?::|$)/.test(p)) { const [, n, l = ''] = p.split(':'); now.push({ do: 'timer', ms: n * 1000, name: l, label: `Timer, ${life.spell(n * 1000)}${l ? ` for ${l}` : ''}` }); }
    else if (a.do === 'music') { const q = String(a.content || '').trim().slice(0, 120); if (q && /^(?:play|queue|search)$/.test(p)) { const x = { do: 'music', what: p, kind: /^(?:track|artist|album|playlist)$/.test(to) ? to : '', q }; now.push({ ...x, label: MUSIC(x) }); } }
    else if (a.do === 'type_text') {
      const text = String(a.content || '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').slice(0, 4000), enter = /enter/i.test(to); if (!text && !enter) continue; if (SHELL.test(p)) { no.push('I don’t type into command windows.'); continue; }
      let m = null; if (p) { await getApps(); m = match(p); } const name = m?.sure ? m.app.name : p.slice(0, 60), x = { do: 'type_text', name, app: m?.sure ? m.app : null, text, enter, fresh: /new/i.test(to) }, bit = text.replace(/\s+/g, ' ').trim();
      (enter || readFiles ? ask : now).push({ ...x, label: `Type “${bit.length > 70 ? bit.slice(0, 67) + '…' : bit}” in ${name || 'the app in front'}${enter ? ' and press Enter' : ''}` });
    }
    else if (a.do === 'control' && /^screenshot:(?:left|right|laptop|monitor|other|both|current)$/.test(p)) now.push({ do: 'shot', which: p.slice(11), label: 'Screenshot' });
    else if (a.do === 'tray_add') {
      const l = /^(?:https?:|www\.)/i.test(p) ? shelf.links(p) : []; if (l.length) { now.push({ do: 'tray_add', link: l[0], label: `Put ${shelf.title(l[0])} in your tray` }); continue; }
      const root = folders.some((f) => low(real(f)) === low(real(p || '.'))); if (!(root || allowed(p, folders))) no.push('That’s outside the folders you’ve allowed me.'); else if (!fs.existsSync(p)) no.push(`I couldn’t find ${base(p)}.`); else now.push({ do: 'tray_add', path: p, label: `Put ${base(p)} in your tray` });
    }
    else if (a.do === 'tray_remove') { if (p === 'all') now.push({ do: 'tray_remove', path: null, label: 'Emptied your tray' }); else { const w = low(p.trim()), t = life.trayList(), hit = t.find((x) => low(x) === w) || t.find((x) => low(base(x)) === low(base(p.trim())) || low(base(x)) === w + '.url'); if (!hit) no.push(`${base(p.trim())} isn’t in your tray.`); else now.push({ do: 'tray_remove', path: hit, label: `Took ${base(hit).replace(/\.url$/i, '')} off your tray` }); } }
    else if (a.do === 'copy_text') { const t = String(a.content || '').slice(0, 1e5); if (t) now.push({ do: 'copy_text', text: t, label: 'Copied to the laptop’s clipboard' }); }
    else if (a.do === 'send_clipboard') now.push({ do: 'send_clipboard', label: 'Sent what you copied to your phone' });
    else if (a.do === 'window') {
      const w = to.toLowerCase(), side = /\b(left|right|top|bottom)_half\b/.exec(w)?.[1], where = /\bscreen:(left|right|laptop|monitor|other)\b/.exec(w)?.[1] || '', verb = /\bminimi[sz]e/.test(w) ? 'min' : side || (/\bmaximi[sz]e|\bfull/.test(w) ? 'max' : /\brestore/.test(w) ? 'restore' : where ? 'move' : ''); if (!verb) continue;
      let m = null; if (p) { await getApps(); m = match(p); } now.push({ do: 'window', name: m?.sure ? m.app.name : p.slice(0, 60), app: m?.sure ? m.app : null, verb, where, label: { min: `Minimize ${p || 'the window'}`, max: `Make ${p || 'the window'} full screen`, restore: `Put ${p || 'the window'} back to normal size` }[verb] || `Move ${p || 'the window'}` });
    }
    else if (a.do === 'watch') { const q = String(a.content || '').trim().slice(0, 200); if (q) now.push({ do: 'watch', q, label: `Watching for: ${q}` }); }
    else if (a.do === 'guru') { const g = itself(p); if (g) now.push({ do: 'guru', path: p, label: g[1] }); }
    else if (a.do === 'settings') { if (/^[a-z][a-z-]{1,40}$/.test(p)) now.push({ do: 'settings', path: p, label: `Open ${p.replace(/-/g, ' ')} settings` }); }
    else if (a.do === 'close_app') { const n = p.replace(/\.exe$/i, '').replace(/[^\p{L}\p{N} .+&-]/gu, '').trim().slice(0, 60); if (n.length > 1 && !/^(?:guru|explorer|windows)$/i.test(n)) (readFiles ? ask : now).push({ do: 'close_app', path: n, label: `Close ${n}` }); }
    else if (a.do === 'control' && /^timer:(?:cancel|pause|resume)$/.test(p)) now.push({ do: 'timer', act: p.slice(6), label: { cancel: 'Timer cancelled', pause: 'Timer paused', resume: 'Timer going again' }[p.slice(6)] });
    else if (a.do === 'control' && /^brightness:\d{1,3}$/.test(p)) { const n = Math.min(100, +p.slice(11)); now.push({ do: 'control', path: 'brightness', n, label: `Brightness ${n}%` }); }
    else if (a.do === 'control' && POWER[p]) ask.push({ do: 'power', path: POWER[p][0], label: POWER[p][1] });
    else if (a.do === 'control') { if (CONTROL[p]) now.push({ do: 'control', path: p, label: CONTROL[p][1] }); }
    else if (a.do === 'open_file' || a.do === 'show_in_folder') {
      const root = folders.some((f) => low(real(f)) === low(real(p || '.')));
      if (!(root || allowed(p, folders))) no.push('That’s outside the folders you’ve allowed me.'); else if (!fs.existsSync(p)) no.push(`I couldn’t find ${base(p)}.`); else if (a.do === 'open_file' && RUNS.test(p)) ask.push({ do: 'open_file', path: p, label: `Run ${base(p)}` }); else now.push({ do: a.do, path: p, label: a.do === 'open_file' ? `Open ${base(p)}` : `Show ${base(p)} in its folder` });
    } else if (CHANGES.includes(a.do)) {
      if (!allowed(p, folders) || (to && !allowed(to, folders))) { no.push('That’s outside the folders you’ve allowed me.'); continue; }
      const src = ['move', 'copy', 'recycle'].includes(a.do); if (src && !fs.existsSync(p)) { no.push(`I couldn’t find ${base(p)}.`); continue; } if (['move', 'copy'].includes(a.do) && !to) continue;
      if (a.do === 'write_file' && !TEXT.test(p)) { no.push('I can only write text, Markdown and CSV files.'); continue; } if (a.do === 'move' && RUNS.test(to) && !RUNS.test(p)) { no.push('I won’t turn a file into a program.'); continue; }
      const same = path.dirname(p) === path.dirname(to), L = { move: same ? `Rename ${base(p)} to ${base(to)}` : `Move ${base(p)} to ${base(path.dirname(to))}${base(to) !== base(p) ? ` as ${base(to)}` : ''}`, copy: `Copy ${base(p)} to ${base(path.dirname(to))}`, make_folder: `Make a folder called ${base(p)}`, write_file: `Create ${base(p)} in ${base(path.dirname(p))}`, recycle: `Move ${base(p)} to the Recycle Bin` };
      ask.push({ do: a.do, path: p, to, content: String(a.content || '').slice(0, 2e5), label: L[a.do] });
    }
  }
  return { now, ask, no: [...new Set(no)] };
}
const free = (p) => { if (!fs.existsSync(p)) return p; const e = path.extname(p), b = p.slice(0, p.length - e.length); for (let i = 2; ; i++) if (!fs.existsSync(`${b} (${i})${e}`)) return `${b} (${i})${e}`; }; // never overwrite
const psOk = async (s) => { if (!/did-it/.test(await ps(`${s}; 'did-it'`))) throw new Error('windows refused'); };
const oops = (say) => Object.assign(new Error(say), { say });
async function closeApp(n) { // asks the window to close, the same as its X, so unsaved work still gets its own warning
  const q = n.replace(/'/g, "''"), out = await ps(`$n='${q}'; $w=Get-Process | ? { $_.MainWindowHandle -ne 0 -and $_.ProcessName -notin 'guru','explorer' -and ($_.ProcessName -like "*$($n -replace ' ','')*" -or $_.Description -like "*$n*" -or ($_.ProcessName -eq 'ApplicationFrameHost' -and $_.MainWindowTitle -like "*$n*")) }; $w | % { [void]$_.CloseMainWindow() }; 'closed ' + @($w).Count`);
  if (!/closed [1-9]/.test(String(out))) throw oops(`${n} isn’t open.`);
}
async function perform(list, folders) {
  const done = [], failed = [], back = [], why = [];
  let prev = ''; for (const a of list) try {
    if (a.do === 'shot' || a.path === 'screenshot') await new Promise((k) => setTimeout(k, /^open/.test(prev) ? 2500 : prev === 'window' ? 500 : 0)); prev = a.do; // what he just asked for is on the screen before the picture is taken
    if (CHANGES.includes(a.do) && (!allowed(a.path, folders) || (a.to && !allowed(a.to, folders)))) throw new Error('outside');
    if (a.do === 'open_app') await launch(a.app);
    else if (a.do === 'open_url') await shell.openExternal(a.path);
    else if (a.do === 'open_file') { const e = await shell.openPath(a.path); if (e) throw new Error(e); }
    else if (a.do === 'show_in_folder') shell.showItemInFolder(a.path);
    else if (a.do === 'music') a.label = await music(a);
    else if (a.do === 'watch') watch(a.q);
    else if (a.do === 'shot' || (a.do === 'control' && a.path === 'screenshot' && snap.away())) a.label = await snap(a.which || 'both');
    else if (a.do === 'type_text') a.label = await typeText(a);
    else if (a.do === 'window') a.label = await arrange(a);
    else if (a.do === 'copy_text') await board.write(a.text);
    else if (a.do === 'send_clipboard') await board.send();
    else if (a.do === 'tray_add') await (a.link ? life.trayLinks([a.link]) : life.trayAdd([a.path]));
    else if (a.do === 'tray_remove') await life.trayDrop(a.path);
    else if (a.do === 'guru') await self(a.path);
    else if (a.do === 'power') setTimeout(() => life.power(a.path), 900);
    else if (a.do === 'settings') await shell.openExternal('ms-settings:' + a.path);
    else if (a.do === 'close_app') await closeApp(a.path);
    else if (a.do === 'timer' && a.act) life.timerDo(a.act);
    else if (a.do === 'timer') life.timerDo('start', { ms: a.ms, label: a.name });
    else if (a.do === 'control' && /^(?:play_pause|next_track|previous_track)$/.test(a.path) && life.control({ play_pause: 'toggle', next_track: 'next', previous_track: 'previous' }[a.path])) {}
    else if (a.path === 'screenshot') await shell.openExternal('ms-screenclip:');
    else if (a.path === 'brightness') await psOk(`$ErrorActionPreference='Stop'; Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods | Invoke-CimMethod -MethodName WmiSetBrightness -Arguments @{Timeout=[uint32]1;Brightness=[byte]${a.n | 0}} | Out-Null`);
    else if (/^(?:dark|light)_mode$/.test(a.path)) await psOk(`$ErrorActionPreference='Stop'; $k='HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize'; foreach($n in 'AppsUseLightTheme','SystemUsesLightTheme'){ Set-ItemProperty $k $n ${a.path === 'light_mode' ? 1 : 0} -Type DWord }`);
    else if (/^(?:show_desktop|restore_windows)$/.test(a.path)) await psOk(`(New-Object -ComObject Shell.Application).${CONTROL[a.path][0]}()`);
    else if (a.do === 'control') { if (a.path === 'lock') spawn('rundll32.exe', ['user32.dll,LockWorkStation'], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref(); else await ps(`$s=New-Object -ComObject WScript.Shell; 1..${/^volume/.test(a.path) ? 5 : 1} | % { $s.SendKeys([char]${CONTROL[a.path][0]}) }`); }
    else if (a.do === 'move') { const to = free(a.to); fs.mkdirSync(path.dirname(to), { recursive: true }); try { fs.renameSync(a.path, to); } catch (e) { if (e.code !== 'EXDEV') throw e; fs.cpSync(a.path, to, { recursive: true, errorOnExist: true, force: false }); await shell.trashItem(a.path); } back.unshift({ move: [to, a.path] }); }
    else if (a.do === 'copy') { const to = free(a.to); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.cpSync(a.path, to, { recursive: true, errorOnExist: true, force: false }); back.unshift({ trash: to }); }
    else if (a.do === 'make_folder') { if (!fs.existsSync(a.path)) { fs.mkdirSync(a.path, { recursive: true }); back.unshift({ rmdir: a.path }); } }
    else if (a.do === 'write_file') { const to = free(a.path); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, a.content, { flag: 'wx' }); back.unshift({ trash: to }); }
    else if (a.do === 'recycle') await shell.trashItem(a.path);
    done.push(a.label);
  } catch (e) { (e.say ? why : failed).push(e.say || a.label); console.error('hands', a.do, e.message); }
  return { done, failed, why, back, final: list.some((a) => a.do === 'recycle') };
}
async function undo(back) { for (const b of back) try { if (b.move) { if (!fs.existsSync(b.move[1])) fs.renameSync(...b.move); } else if (b.trash) await shell.trashItem(b.trash); else fs.rmdirSync(b.rmdir); } catch {} }

/* ---------- things that need no thinking ---------- */
async function quick(text) {
  const t = text.trim().replace(/[?.!,\s]+$/, '').replace(/^(?:please|can you|could you|will you|i want you to|i need you to)\s+/i, '').replace(/\s+(?:for me|please|now|right now)$/i, ''), d = new Date();
  if (/^(?:what(?:'s|’s| is)?|tell me)\s+(?:the\s+)?(?:current\s+)?time(?:\s+(?:is it|it is|now|today))*$/i.test(t) || /^what time is it(?: now)?$/i.test(t)) return { reply: `It’s ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.` };
  if (/^(?:what(?:'s|’s| is)?|tell me)\s+(?:the\s+)?(?:today(?:'s|’s)?\s+)?(?:date|day)(?:\s+(?:is it|it is|today|is today))*$/i.test(t) || /^what(?:'s| is) today$/i.test(t)) return { reply: `It’s ${d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}.` };
  const m = t.match(/^(?:open|launch|start|run|play)(?: up)?\s+(.{2,60})$/i); if (!m || /\b(?:and|then|at \d|by \d|tomorrow|tonight|every|file|folder|document|website)\b/i.test(m[1])) return null;
  await getApps(); let x = match(m[1]); if (!x) { await getApps(true); x = match(m[1]); }
  if (!x) return /^(?:start|play|run)/i.test(t) ? null : { miss: m[1] }; if (/^(?:start|run|play)/i.test(t) && !x.sure) return null;
  return x.sure ? { now: [{ do: 'open_app', app: x.app, label: `Open ${x.app.name}` }] } : { reply: `I couldn’t find ${m[1].replace(/^./, (c) => c.toUpperCase())} exactly. The closest is ${x.app.name}.`, ask: [{ do: 'open_app', app: x.app, label: `Open ${x.app.name}` }] };
}
let watch = () => {}, snap = Object.assign(async () => { throw new Error('not ready'); }, { away: () => false }), ready = () => {};
const SHELL = /\b(?:cmd|command (?:prompt|line)|powershell|(?:windows )?terminal|git bash|wsl|ubuntu|registry editor|regedit|run (?:box|dialog)|task manager)\b/i;
const NOTYPE = { front: (n) => `Windows wouldn’t bring ${n} to the front, so I haven’t typed anything.`, box: (n) => `${n} is open, but no text box is selected, so I haven’t typed anything.`, secret: () => 'The cursor is in a password box, so I haven’t typed anything.', shell: () => 'I don’t type into command windows.', moved: (n) => `Another window came up while I was typing in ${n}, so I stopped partway. Check what’s there.`, notopen: (n) => (n ? `${n} didn’t open in time, so I haven’t typed anything.` : 'No app is in front, so I haven’t typed anything. Tell me which one.') };
async function typeText(a) {
  ready(); const flags = (a.fresh ? 'n' : '') + (a.enter ? 'e' : ''), go = () => life.typeInto(a.name, a.text, flags); let r = await go();
  if (r?.why === 'notopen' && a.app) { if (!justOpened(a.app)) await launch(a.app); for (const end = Date.now() + 25000; r?.why === 'notopen' && Date.now() < end;) { await new Promise((k) => setTimeout(k, 900)); r = await go(); } }
  about(a.name); if (!r || r.why) throw oops(NOTYPE[r?.why] ? NOTYPE[r.why](a.name || r.app) : 'The typing didn’t work. Try again.'); return `Typed it in ${a.name || r.app}${a.enter ? ' and pressed Enter' : ''}`;
}
const NOMOVE = { fixed: (n) => `${n} has a fixed size, so Windows won’t let it change.`, refused: (n) => `Windows wouldn’t let me change ${n}. It may be running as administrator.`, notopen: (n) => (n ? `${n} isn’t open.` : 'No window is in front. Tell me which app.') };
async function arrange(a) { // an app that isn't open is opened first, unless he only wants it out of the way
  ready(); const spots = a.where ? place(a.where) : [], go = () => life.arrange(a.name, a.verb, spots, a.where === 'other'); let r = await go();
  if (r && a.app && ((r.why === 'notopen' && a.verb !== 'min') || (r.why && justOpened(a.app)))) { // the first thing a starting app shows is often a small splash picture: wait for the real window
    if (!justOpened(a.app)) await launch(a.app); for (const end = Date.now() + 25000; r?.why && Date.now() < end;) { await new Promise((k) => setTimeout(k, 900)); r = await go(); }
    if (r && !r.why) { await new Promise((k) => setTimeout(k, 1500)); const again = await go(); if (again && !again.why) r = again; }
  }
  const n = a.name || r?.app || 'that window'; if (!r || r.why) throw oops(NOMOVE[r?.why] ? NOMOVE[r.why](r.why === 'notopen' ? a.name : n) : 'That didn’t work on this window. Try again.'); about(a.name);
  const on = a.where ? ` on the ${{ other: 'other screen', laptop: 'laptop screen', monitor: 'monitor' }[a.where] || a.where + ' screen'}` : ''; return { max: `Made ${n} full screen${on}`, min: `Minimized ${n}`, restore: `Put ${n} back to normal size${on}`, move: `Moved ${n}${on.replace(' on ', ' to ')}` }[a.verb] || `Put ${n} on the ${a.verb} half${on.replace(' on ', ' of ')}`;
}
/* "make Notepad full screen", "put Word on the left half": plain window commands, done at once. Anything longer goes to Claude. */
async function windowed(text) {
  const t = String(text).trim().replace(/^\W*(?:(?:hey|ok|okay|michael|guru|please|now|and|(?:can|could|will) you|i want you to)\b\W*)*/i, '').replace(/[\s.!?]+$/, '').replace(/\s+(?:for me|please|now)$/i, ''); if (t.length > 90 || /\b(?:and|then|island|notch|mascot|avatar|yourself|you|volume|remind)\b|["“:]/i.test(t)) return null;
  const X = '(.{2,40}?)', S = '(?:screen|monitor|display)', R = (s) => new RegExp(`^${s}$`, 'i').exec(t); let m, to = '';
  if ((m = R(`(?:maximi[sz]e|enlarge|expand|full ?-?screen) ${X}`)) || (m = R(`(?:make|put|set|turn|open|get) ${X} (?:(?:in|to|into|on|as) )?(?:the )?(?:full ?-?screen|full ?-?size|maximi[sz]ed|fill the (?:whole )?screen)(?: mode)?`)) || ((m = R(`make ${X} (?:bigger|larger)`)) && !/^(?:it|this|that)$/i.test(m[1]))) to = 'maximize';
  else if ((m = R(`minimi[sz]e ${X}`))) to = 'minimize'; else if ((m = R(`(?:restore|un-?maximi[sz]e|un-?minimi[sz]e) ${X}`)) || (m = R(`(?:put|make|set|bring) ${X} (?:back )?(?:to )?(?:its )?(?:normal|original|previous)(?: size)?`))) to = 'restore';
  else if ((m = R(`(?:put|snap|move|place|dock) ${X} (?:(?:on|to|in|into|at) )?(?:the )?(left|right|top|bottom)[- ](?:half|side)(?: of (?:the |my )?${S})?`))) to = m[2].toLowerCase() + '_half';
  else if ((m = R(`(?:put|move|send|bring|drag|take) ${X} (?:on|to|onto|over to) (?:the |my )?(left|right|other|second|next|laptop|big|external|hp)(?:[- ]hand)? ${S}`)) && !/^(?:it|this|that)$/i.test(m[1])) to = 'screen:' + ({ second: 'other', next: 'other', big: 'monitor', external: 'monitor', hp: 'monitor' }[m[2].toLowerCase()] || m[2].toLowerCase());
  if (!to) return null; const n = m[1].replace(/^(?:the|my|this|that)\s+(?=\S)/i, '').replace(/\s+(?:app|window)$/i, '');
  if (/^(?:it|this|that|window|current window|app)$/i.test(n)) return { do: 'window', path: snap.away() && Date.now() - lastApp.at < 9e5 ? lastApp.name : '', to, content: '' }; // from his phone "it" is the app he was just talking about
  await getApps(); const a = match(n); return a?.sure ? { do: 'window', path: a.app.name, to, content: '' } : null;
}
/* words he spelled out exactly, in quotes or after a colon, or the message he points at: typed as they are, with no thinking in between */
async function dictated(text, before = '') {
  let t = String(text).trim().replace(/^\W*(?:(?:hey|ok|okay|michael|guru|please|now|(?:can|could|will) you|i want you to)\b\W*)*/i, ''), enter = false; t = t.replace(/\s*,?\s*(?:and|then)(?: then)? (?:press|hit) enter\W*$/i, () => { enter = true; return ''; });
  const V = '(?:type|write|paste|put)(?: out| in(?= *[:"“]))?', open = new RegExp(`^(?:open|launch|start)(?: up)?\\s+(.{2,40}?)\\s*(?:,|\\band\\b|\\bthen\\b)[\\s,]*(?:then\\s+)?${V}\\s*([\\s\\S]+)$`, 'i').exec(t), into = !open && new RegExp(`^${V}\\s*([\\s\\S]+?)\\s+(?:in|into|inside|on)\\s+(?:the |my )?([^"“”:\\n]{2,40}?)(?: app)?\\W*$`, 'i').exec(t), first = !open && !into && new RegExp(`^(?:in|on)\\s+(.{2,40}?),?\\s+${V}\\s*([\\s\\S]+)$`, 'i').exec(t), colon = !open && !into && !first && /^(?:type|write|paste|put)(?: this| it| that)?\s+(?:in|into|on)\s+(?:the |my )?([^:"“\n]{2,40}?)\s*(:[\s\S]+)$/i.exec(t);
  const [name, rest] = open ? [open[1], open[2]] : into ? [into[2], into[1]] : first ? [first[1], first[2]] : colon ? [colon[1], colon[2]] : []; if (!name) return null;
  const said = rest.trim(), q = /^:?\s*(?:"([\s\S]+)"|“([\s\S]+)”)\W?$/.exec(said) || /^(?:this|the following)?\s*:\s*([\s\S]+)$/i.exec(said), words = q ? q[1] || q[2] : /^(?:it|this|that|(?:this|that|my last) (?:message|text|one)|what i (?:just )?(?:sent|said|typed))\W*$/i.test(said) ? before : ''; if (!words) return null;
  await getApps(); const n = name.replace(/^(?:the|my)\s+/i, '').replace(/\s+app$/i, ''), m = match(n); if (!SHELL.test(n) && !m?.sure) return null;
  return { do: 'type_text', path: m?.app.name || n, content: words, to: `${open && /\b(?:notepad|word|wordpad)\b/i.test(n) ? 'new' : ''} ${enter ? 'enter' : ''}` };
}
let place = () => [];
let board = {};
/* the open windows, named so Guru can reopen them, with where each one sits */
async function snapshot() {
  const wins = await life.layout().catch(() => []); await getApps(); const out = [], seen = new Set();
  for (const w of wins) {
    const proc = String(w.proc || ''); if (SHELL.test(proc) || /^(?:guru|lockapp)/i.test(proc)) continue;
    let name = ''; for (const c of [w.desc, w.title && w.title.replace(/\s*[-–—|·].*$/, '').trim(), w.proc]) { if (!c) continue; const mm = match(c); if (mm && mm.sure) { name = mm.app.name; break; } }
    if (!name) name = String(w.desc || w.proc || '').slice(0, 60); if (!name) continue; const key = name.toLowerCase(); if (seen.has(key)) continue; seen.add(key);
    out.push({ app: name, state: w.state === 'max' || w.state === 'min' ? w.state : 'normal', x: w.x | 0, y: w.y | 0, w: w.w | 0, h: w.h | 0 });
  }
  return out;
}
async function restore(list) {
  const done = [], missed = []; await getApps();
  for (const e of (Array.isArray(list) ? list : []).slice(0, 30)) {
    const a = match(e.app), verb = e.state === 'max' ? 'max' : e.state === 'min' ? 'min' : 'exact', spots = verb === 'exact' ? [{ x: e.x, y: e.y, width: e.w, height: e.h }] : [], go = () => life.arrange(e.app, verb, spots, false); let r = await go();
    if (r && r.why === 'notopen' && e.state !== 'min') { if (a && a.sure && !justOpened(a.app)) await launch(a.app); for (const end = Date.now() + 25000; r && r.why === 'notopen' && Date.now() < end;) { await new Promise((k) => setTimeout(k, 900)); r = await go(); } }
    if (!r || r.why) missed.push(e.app); else done.push(e.app);
  }
  return { done, missed };
}
module.exports = { snapshot, restore, onClip(write, send) { board = { write, send }; }, windowed, onPlace(f) { place = f; }, dictated, onSnap(f, away) { snap = Object.assign(f, { away }); }, onType(f) { ready = f; }, onWatch(f) { watch = f; }, MUSIC, windows, onSelf(f) { self = f; }, oops, itself, getApps, match, plan, perform, undo, quick, index, standard, allowed, OPENERS, CHANGES, CONTROL };
