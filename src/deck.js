// The island's living parts: the pill that changes with what's going on, and the wide panel behind it.
export function makeDeck({ nudge, icon, $, esc, at, time, dayDiff, soon, state, layout, draw, isOpen, setOpen, startVoice, busy, pop, mirrorOut }) {
  let media = null, job = null, timer = null, weather = null, tray = [], stats = null, battery = null, flash = null, flashT, tab = 'home', month = null, picked = null, kind = '', placing = false, tint = '#fff';
  const set = (el, html) => { if (el._h !== html) { el.innerHTML = el._h = html; return true; } };
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const clock = (s) => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
  const left = () => (!timer ? 0 : timer.paused ? timer.left : Math.max(0, timer.end - Date.now())), count = () => clock(Math.ceil(left() / 1000));
  const pos = () => (!media ? 0 : Math.min(media.dur || 1e9, media.pos + (media.playing ? (Date.now() - media.at) / 1000 : 0)));
  const sky = (c, day = true) => (c === 0 ? (day ? 'sun' : 'moon') : c <= 2 ? (day ? 'partly' : 'partlyNight') : c === 3 ? 'cloudy' : c <= 48 ? 'fog' : c <= 57 ? 'drizzle' : c <= 67 || (c >= 80 && c <= 82) ? 'rain' : c <= 86 ? 'snow' : 'storm');
  const skyIcon = (c, day) => { const n = sky(c, day); return `<i class="sky ${n}">${icon(n)}</i>`; };
  const ringSvg = (p, size = 26, w = 3) => { const r = (size - w) / 2, L = 2 * Math.PI * r; return `<svg class="dial" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${w}"/><circle class="go" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${w}" stroke-dasharray="${L}" stroke-dashoffset="${L * (1 - Math.max(0, Math.min(1, p)))}"/></svg>`; };
  const cell = (b) => `<span class="batt ${b.charging ? 'up' : b.level <= .2 ? 'low' : ''}"><i style="width:${Math.max(8, b.level * 100)}%"></i></span>`;
  const art = (cls) => (media?.art ? `<img class="art ${cls}" src="${media.art}" alt="">` : `<span class="art ${cls} blank">${icon('music')}</span>`);
  const EQ = '<i></i><i></i><i></i><i></i><i></i>'; $('pEq').innerHTML = EQ;

  /* ---------- the pill: one thing at a time, the most pressing first ---------- */
  function now() {
    const S = state(), next = S.tasks.filter((t) => at(t) && !t.ringing).sort((a, b) => at(a) - at(b))[0];
    if (flash) return 'flash'; if (job) return 'job'; if (timer) return 'timer'; if (next && at(next) - Date.now() < 6e5) return 'soon'; if (media?.playing) return 'music'; return S.tasks.length ? 'task' : 'idle';
  }
  function pill() {
    const S = state(), k = now(), timed = S.tasks.filter(at).sort((a, b) => at(a) - at(b)), loose = S.tasks.filter((t) => !at(t)); let lead = '', text = '', side = '', mini = '', more = '';
    if (k === 'flash') { lead = flash.lead || ''; text = flash.text; side = flash.side || ''; }
    else if (k === 'job') { lead = '<i class="spin"></i>'; text = job.text; side = `<em>Step ${job.n}</em>`; }
    else if (k === 'timer') { lead = ringSvg(left() / timer.total); text = timer.label || (timer.paused ? 'Paused' : 'Timer'); side = `<b class="big">${count()}</b>`; }
    else if (k === 'music') { lead = art('s'); text = media.title; }
    else if (k === 'idle') { const d = new Date(); text = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }); side = `<b class="big">${time(d)}</b>`; if (weather) mini = `${skyIcon(weather.code, weather.day)}<em>${weather.t}°</em>`; }
    else { const t = k === 'soon' || (timed[0] && at(timed[0]) - Date.now() < 36e5) ? timed[0] : loose[0] || timed[0]; text = t.title; side = at(t) ? esc(soon(at(t))) : ''; if (S.tasks.length > 1) more = `+${S.tasks.length - 1}`; }
    if (media?.playing && (k === 'timer' || k === 'soon' || k === 'task')) mini = art('t');
    set($('pLead'), lead); if ($('pillText').textContent !== text) $('pillText').textContent = text; set($('pillTime'), side); set($('pMini'), mini); $('pillMore').textContent = more;
    const p = $('pill'); p.classList.toggle('marked', showsMark(k)); $('pEq').classList.toggle('on', k === 'music'); p.dataset.kind = k;
    if (k !== kind) { kind = k; if (!isOpen()) p.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'cubic-bezier(.23,1,.32,1)' }); }
  }
  const showsMark = (k = now()) => k === 'idle' || k === 'task' || k === 'soon' || (k === 'flash' && !flash.lead);
  function say(f, ms = 3600) { clearTimeout(flashT); flash = f; draw(); flashT = setTimeout(() => { flash = null; draw(); }, ms); }

  /* ---------- battery ---------- */
  let warned = false;
  function gotBattery(b, first) {
    const was = battery; battery = { level: b.level, charging: b.charging }; nudge.send('battery', battery); if (b.level > .25 || b.charging) warned = false;
    if (!first && was && was.charging !== b.charging) say({ text: b.charging ? 'Charging' : 'Unplugged', side: `<b class="${b.charging ? 'up' : ''}">${Math.round(b.level * 100)}%</b>${cell(battery)}` });
    else if (!b.charging && b.level <= .2 && !warned) { warned = true; say({ text: 'Battery low', side: `<b class="low">${Math.round(b.level * 100)}%</b>${cell(battery)}` }, 6000); }
    if (isOpen()) chips();
  }
  navigator.getBattery?.().then((b) => { const f = (first) => gotBattery(b, first === true); f(true); b.onchargingchange = f; b.onlevelchange = f; }).catch(() => {});

  /* ---------- home ---------- */
  const occurs = (t, d) => { // does this reminder fall on that day?
    const x = t.snooze || t.due; if (!x) return false; const a = new Date(x); a.setHours(0, 0, 0, 0); const n = Math.round((d - a) / 864e5), r = t.repeat; if (n === 0) return true; if (n < 0 || !r) return false;
    return r.unit === 'day' ? n % r.n === 0 : r.unit === 'week' ? (r.days ? r.days.includes(d.getDay()) : n % (7 * r.n) === 0) : r.unit === 'month' ? d.getDate() === (r.dom || a.getDate()) : false;
  };
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }, on = (d) => state().tasks.filter((t) => occurs(t, d)).sort((a, b) => at(a) % 864e5 - at(b) % 864e5);
  function music() {
    if (!media) return set($('hMusic'), `<span class="art l blank">${icon('music')}</span><div class="mt"><strong>Nothing playing</strong><span>Play music or a video and you can control it from here.</span></div>`);
    set($('hMusic'), `${art('l')}<div class="mt"><strong title="${esc(media.title)}">${esc(media.title)}</strong><span>${esc(media.artist || media.from || '')}</span><div class="keys"><button class="icon solid" data-m="previous" aria-label="Previous"${media.previous ? '' : ' disabled'}>${icon('previous')}</button><button class="icon solid play" data-m="toggle" aria-label="${media.playing ? 'Pause' : 'Play'}">${icon(media.playing ? 'pause' : 'play')}</button><button class="icon solid" data-m="next" aria-label="Next"${media.next ? '' : ' disabled'}>${icon('next')}</button><span class="eq on${media.playing ? '' : ' still'}" aria-hidden="true">${EQ}</span></div></div>${media.dur > 1 ? `<div class="line"><em id="mPos"></em><div class="bar${media.seek ? ' seek' : ''}" id="mBar"><i></i></div><em id="mLeft"></em></div>` : ''}`);
    progress();
  }
  function progress() { const b = $('mBar'); if (!b || !media) return; const p = pos(); b.firstElementChild.style.transform = `scaleX(${media.dur ? p / media.dur : 0})`; $('mPos').textContent = clock(p); $('mLeft').textContent = '-' + clock(media.dur - p); }
  function strip() {
    const t = today(), sel = picked || t, s = new Date(sel); s.setDate(s.getDate() - 3); let h = '';
    for (let i = 0; i < 7; i++) { const d = new Date(s); d.setDate(s.getDate() + i); h += `<button data-d="${iso(d)}" class="${iso(d) === iso(sel) ? 'sel' : ''} ${iso(d) === iso(t) ? 'today' : ''}"><small>${'SMTWTFS'[d.getDay()]}</small>${d.getDate()}${on(d).length ? '<u></u>' : ''}</button>`; }
    const l = on(sel), n = l.length, w = iso(sel) === iso(t) ? 'today' : sel.toLocaleDateString('en-GB', { weekday: 'long' });
    set($('hCal'), `<div class="ch"><strong>${sel.toLocaleDateString('en-GB', { month: 'short' })}</strong><div class="strip">${h}</div></div><p>${n ? `${n} reminder${n > 1 ? 's' : ''} ${iso(sel) === iso(t) ? 'today' : 'on ' + w}` : `Nothing for ${w}`}</p>`);
  }
  function chips() {
    const b = battery, c = [];
    c.push(weather ? `<button class="chip" data-go="weather">${skyIcon(weather.code, weather.day)}<b>${weather.t}°</b><span>${esc(weather.sky)}</span></button>` : `<button class="chip" data-go="weather">${icon('weather')}<span>Weather</span></button>`);
    c.push(`<button class="chip" data-go="timer">${timer ? ringSvg(left() / timer.total, 18, 2.5) : icon('timer')}${timer ? `<b class="tn">${count()}</b>` : '<span>Timer</span>'}</button>`);
    if (b) c.push(`<span class="chip flat" title="Battery">${cell(b)}<b>${Math.round(b.level * 100)}%</b></span>`);
    if (stats) c.push(`<span class="chip flat" title="Memory in use">${ringSvg(stats.mem / 100, 18, 2.5)}<span>Memory</span><b>${stats.mem}%</b></span>`);
    c.push(`<button class="chip end" id="stepOut" aria-label="Step out" title="Your avatar steps out onto the screen">${icon('walk')}</button><button class="chip" data-go="mirror" aria-label="Mirror" title="Mirror">${icon('mirror')}</button><button class="chip" data-go="power" aria-label="Power" title="Lock, sleep, restart, shut down">${icon('power')}</button>`); set($('chips'), c.join(''));
  }
  function home(list) {
    const l = list.slice(0, 3); set($('hNext'), l.map((t) => `<li><button data-go="tasks"><span>${t.ringing ? 'Now' : at(t) ? esc(soon(at(t))) : 'Any time'}</span><b>${esc(t.title)}</b></button></li>`).join('') || '<li class="none">Nothing to remember</li>'); all();
  }
  function all() { if (!isOpen()) return; if (tab === 'home') { music(); strip(); chips(); } else if (tab === 'calendar') calendar(); else if (tab === 'weather') sheet(); else if (tab === 'timer') timing(); }

  /* ---------- calendar ---------- */
  function calendar() {
    const t = today(), sel = picked || t, m = month || new Date(sel.getFullYear(), sel.getMonth(), 1), s = new Date(m); s.setDate(1 - m.getDay()); let g = 'SMTWTFS'.split('').map((x) => `<small>${x}</small>`).join('');
    const rows = Math.ceil((m.getDay() + new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate()) / 7);
    for (let i = 0; i < rows * 7; i++) { const d = new Date(s); d.setDate(s.getDate() + i); g += `<button data-d="${iso(d)}" class="${d.getMonth() !== m.getMonth() ? 'off' : ''} ${iso(d) === iso(t) ? 'today' : ''} ${iso(d) === iso(sel) ? 'sel' : ''}">${d.getDate()}${on(d).length ? '<u></u>' : ''}</button>`; }
    const l = on(sel);
    set($('b-calendar'), `<div class="date"><span>${sel.toLocaleDateString('en-GB', { month: 'long' })}</span><strong>${sel.toLocaleDateString('en-GB', { weekday: 'long' })}</strong><em>${sel.getDate()}</em></div>
      <div class="month"><div class="mh"><button class="icon" data-mv="-1" aria-label="Previous month">${icon('left')}</button><strong>${m.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</strong><button class="icon" data-mv="1" aria-label="Next month">${icon('right')}</button></div><div class="grid">${g}</div></div>
      <div class="ag"><h3>${iso(sel) === iso(t) ? 'Today' : sel.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</h3><ul>${l.map((x) => `<li><span>${time(at(x))}</span><b>${esc(x.title)}</b></li>`).join('') || '<li class="none">Nothing planned</li>'}</ul><button class="btn" data-new="${iso(sel)}">${icon('plus')}Add here</button></div>`);
    layout();
  }
  /* ---------- weather ---------- */
  function sheet(msg = '') {
    const w = weather, f = placing || (!w && msg) ? `<form id="wForm"><input id="wPlace" placeholder="Your town or city" aria-label="Your town or city" maxlength="60" autocomplete="off" spellcheck="false"><button class="btn main">Save</button></form><p class="msg">${esc(msg)}</p>` : '';
    if (placing && $('wForm') && !msg) return;
    set($('b-weather'), !w ? `<div class="wait">${f || '<p>Getting the weather. This needs the internet.</p><button class="btn" data-place>Set my city</button>'}</div>` : `<div class="wn"><button class="loc" data-place title="Change city">${icon('place')}${esc(w.place)}</button><div class="deg">${skyIcon(w.code, w.day)}<em>${w.t}°</em></div><strong>${esc(w.sky)}</strong><span>Feels like ${w.feels}°</span><span>Wind ${w.wind} km/h · Humidity ${w.wet}%</span></div>
      <div class="wd">${f || `<ul>${w.days.slice(0, 5).map((d, i) => `<li><b>${i ? new Date(d.d + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long' }) : 'Today'}</b>${skyIcon(d.code)}<span>${d.rain >= 10 ? d.rain + '% rain' : ''}</span><b>${d.hi}°</b><em>${d.lo}°</em></li>`).join('')}</ul><small>Updated ${time(w.at)} · Open-Meteo</small>`}</div>`); layout();
  }
  /* ---------- timer ---------- */
  let dial = 10;
  function timing() {
    if (!timer) set($('b-timer'), `<div class="tw"><button class="icon step" data-step="-1" aria-label="Less">−</button><div class="tset"><em id="tMin">${dial}</em><span>min</span></div><button class="icon step" data-step="1" aria-label="More">+</button></div><div class="pre">${[5, 10, 15, 25, 45, 60].map((n) => `<button class="chip${n === dial ? ' sel' : ''}" data-n="${n}">${n === 60 ? '1 hour' : n + ' min'}</button>`).join('')}</div><form id="tForm"><input id="tLabel" placeholder="What’s it for? (optional)" aria-label="Timer label" maxlength="40" autocomplete="off" spellcheck="false" value="${esc($('tLabel')?.value || '')}"><button class="btn main">Start</button></form>`);
    else { if (!$('tBig')) set($('b-timer'), `<div class="run"><div class="big">${ringSvg(1, 148, 8)}<div><em id="tBig"></em><span id="tEnds"></span></div></div><div class="ctl"><strong id="tName"></strong><div><button class="btn main" data-t="toggle"></button><button class="btn" data-t="add">+1 min</button><button class="btn" data-t="cancel">Cancel</button></div></div></div>`);
      const go = $('b-timer').querySelector('.go'), L = 2 * Math.PI * 70; go.style.strokeDashoffset = L * (1 - left() / timer.total); $('tBig').textContent = count(); $('tEnds').textContent = timer.paused ? 'Paused' : `Ends ${time(timer.end)}`; $('tName').textContent = timer.label || 'Timer'; $('b-timer').querySelector('[data-t=toggle]').textContent = timer.paused ? 'Resume' : 'Pause'; }
    layout();
  }
  /* ---------- tray ---------- */
  function shelf() {
    set($('b-tray'), tray.length ? `<ul class="shelf">${tray.map((f) => `<li draggable="true" data-p="${esc(f.p)}" title="${esc(f.link || f.name)}">${f.pic ? `<img src="${f.pic}" alt="" draggable="false">` : icon(f.kind || 'tray')}<span>${esc(f.name)}</span><button class="icon" aria-label="Take ${esc(f.name)} off the tray">${icon('close')}</button></li>`).join('')}</ul><div class="tf"><span>Drag a file out to use it. Your files stay where they are.</span><button class="btn" id="tClear">Clear tray</button></div>` : `<div class="hole">${icon('drop')}<strong>Drop files here</strong><span>Keep things handy, then drag them into any app. Your files stay where they are.</span></div>`); layout();
  }
  /* ---------- mirror: the camera is only on while you can see it ---------- */
  let cam = null;
  async function mirror(yes) {
    if (!yes) { cam?.getTracks().forEach((t) => t.stop()); cam = null; $('cam').srcObject = null; return; } $('camMsg').textContent = '';
    try { const s = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 } }); if (!isOpen() || tab !== 'mirror') return s.getTracks().forEach((t) => t.stop()); mirror(false); cam = s; $('cam').srcObject = s; } catch (e) { $('camMsg').textContent = e.name === 'NotFoundError' ? 'No camera found.' : 'Windows is blocking the camera, or another app is using it.'; }
  }
  /* ---------- power ---------- */
  function powers() {
    const n = stats?.user || 'You'; set($('b-power'), `<div class="who"><span class="face">${esc(n.slice(0, 1).toUpperCase())}</span><div><span>${esc(stats?.host || 'This laptop')}</span><strong>${esc(n)}</strong></div></div><div class="pw"><button class="pb" data-pw="lock">${icon('lock')}<span>Lock</span></button><button class="pb" data-pw="sleep">${icon('sleep')}<span>Sleep</span></button><button class="pb hold green" data-hold="restart">${icon('restart')}<span>Hold to restart</span></button><button class="pb hold red" data-hold="off">${icon('power')}<span>Hold to shut down</span></button></div>`); layout();
  }
  let holdT; const letGo = () => { clearTimeout(holdT); document.querySelectorAll('.holding').forEach((b) => b.classList.remove('holding')); };
  $('b-power').addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-hold]'); if (!b || e.button) return; b.classList.add('holding'); holdT = setTimeout(() => { nudge.send('power', b.dataset.hold); letGo(); setOpen(false); }, 1500); });
  for (const t of ['pointerup', 'pointercancel', 'blur']) addEventListener(t, letGo); $('b-power').addEventListener('pointerleave', letGo);

  /* ---------- moving between tabs ---------- */
  function go(t, quiet) {
    if (tab === 'mirror' && t !== 'mirror') mirror(false); const was = tab; tab = t; placing = false; if (t !== 'calendar') month = null;
    for (const b of document.querySelectorAll('.body')) b.classList.toggle('on', b.id === 'b-' + t); for (const b of $('tabs').children) b.setAttribute('aria-selected', String(b.dataset.tab === t));
    if (t === 'tray') shelf(); if (t === 'power') powers(); if (t === 'home' || t === 'power') nudge.send('stats'); all(); if (!quiet) { layout(); if (t === 'tasks') $('input').focus({ preventScroll: true }); } if (t === 'mirror' && isOpen()) mirror(true);
    if (was !== t && !quiet) $('b-' + t).animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'cubic-bezier(.23,1,.32,1)' });
  }
  $('tabs').onclick = (e) => { const b = e.target.closest('button'); if (b) go(b.dataset.tab); };
  $('tabs').onkeydown = (e) => { const i = [...$('tabs').children].indexOf(document.activeElement), n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : -1; if (i >= 0 && $('tabs').children[n]) { $('tabs').children[n].focus(); go($('tabs').children[n].dataset.tab); } };
  $('hSpeak').onclick = () => startVoice();
  $('panel').addEventListener('click', (e) => {
    const q = (s) => e.target.closest(s); let b;
    if (q('#stepOut')) { setOpen(false); nudge.send('avOut'); } else if ((b = q('[data-go]'))) go(b.dataset.go); else if ((b = q('[data-m]'))) { nudge.send('media', { do: b.dataset.m }); if (b.dataset.m === 'toggle' && media) { media = { ...media, pos: pos(), at: Date.now(), playing: !media.playing }; music(); } }
    else if (q('#mBar.seek')) { const r = $('mBar').getBoundingClientRect(), x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * media.dur; media = { ...media, pos: x, at: Date.now() }; nudge.send('media', { do: 'seek', x }); progress(); }
    else if ((b = q('[data-d]'))) { const [y, m, d] = b.dataset.d.split('-').map(Number); picked = new Date(y, m - 1, d); if (tab === 'calendar') { month = new Date(y, m - 1, 1); calendar(); } else strip(); }
    else if ((b = q('[data-mv]'))) { const m = month || new Date((picked || today()).getFullYear(), (picked || today()).getMonth(), 1); month = new Date(m.getFullYear(), m.getMonth() + +b.dataset.mv, 1); calendar(); }
    else if ((b = q('[data-new]'))) { const d = picked || today(); go('tasks'); $('input').value = iso(d) === iso(today()) ? ' today at ' : ` on ${d.getDate()} ${d.toLocaleDateString('en-GB', { month: 'long' })} at `; $('input').setSelectionRange(0, 0); $('input').dispatchEvent(new Event('input')); }
    else if (q('[data-place]')) { placing = true; $('b-weather')._h = ''; if ($('wForm')) $('wForm').remove(); sheet(); $('wPlace')?.focus(); }
    else if ((b = q('[data-step]'))) { dial = Math.max(1, Math.min(240, dial + +b.dataset.step * (dial >= 60 ? 15 : dial >= 15 && !(dial === 15 && b.dataset.step < 0) ? 5 : 1))); timing(); } else if ((b = q('[data-n]'))) { dial = +b.dataset.n; timing(); }
    else if ((b = q('[data-t]'))) nudge.send('timer', { do: b.dataset.t === 'toggle' ? (timer?.paused ? 'resume' : 'pause') : b.dataset.t, x: 6e4 });
    else if (q('#tClear')) nudge.send('trayDrop', null); else if ((b = q('.shelf .icon'))) nudge.send('trayDrop', b.closest('li').dataset.p); else if ((b = q('[data-pw]'))) { nudge.send('power', b.dataset.pw); setOpen(false); }
  });
  $('panel').addEventListener('dblclick', (e) => { const l = e.target.closest('.shelf li'); if (l) nudge.send('trayOpen', l.dataset.p); });
  $('panel').addEventListener('submit', (e) => { if (e.target.id === 'tForm') { e.preventDefault(); nudge.send('timer', { do: 'start', x: { ms: dial * 6e4, label: $('tLabel').value.trim() } }); } else if (e.target.id === 'wForm') { e.preventDefault(); const v = $('wPlace').value.trim(); if (v) { nudge.send('place', v); e.target.querySelector('button').disabled = true; } } });

  /* ---------- dropping files in, dragging them out ---------- */
  let over = 0, tidyT; const files = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  let dragging = false; addEventListener('dragstart', (e) => { const l = e.target.closest?.('.shelf li'); e.preventDefault(); if (l) { dragging = true; nudge.send('trayDrag', l.dataset.p); setTimeout(() => { dragging = false; }, 1500); } });
  addEventListener('dragenter', (e) => { if (!files(e) || dragging) return; e.preventDefault(); over++; clearTimeout(tidyT); if (!busy()) setOpen(true, false, 'tray'); document.body.classList.add('dropping'); });
  addEventListener('dragover', (e) => { if (files(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
  const tidy = () => { clearTimeout(tidyT); tidyT = setTimeout(() => { if (tab === 'tray' && isOpen() && !$('panel').matches(':hover')) setOpen(false); }, 2500); };
  addEventListener('dragleave', (e) => { if (files(e) && --over <= 0) { over = 0; document.body.classList.remove('dropping'); tidy(); } });
  addEventListener('drop', (e) => { e.preventDefault(); over = 0; document.body.classList.remove('dropping'); if (dragging) return; const l = [...e.dataTransfer.files].map((f) => nudge.pathOf(f)).filter(Boolean); if (l.length) { nudge.send('trayAdd', l); pop(); } tidy(); });

  /* ---------- the music's own colour, for the bars ---------- */
  function colour(src) {
    if (!src) { tint = '#fff'; return document.documentElement.style.setProperty('--tint', tint); }
    const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 24; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0, 24, 24); const d = x.getImageData(0, 0, 24, 24).data; let best = [255, 255, 255], top = 0; for (let k = 0; k < d.length; k += 4) { const mx = Math.max(d[k], d[k + 1], d[k + 2]), mn = Math.min(d[k], d[k + 1], d[k + 2]), s = (mx - mn) * (mx / 255); if (s > top) { top = s; best = [d[k], d[k + 1], d[k + 2]]; } } if (top < 40) best = [255, 255, 255]; const l = Math.max(...best), f = l < 215 ? 215 / Math.max(1, l) : 1; tint = `rgb(${best.map((v) => Math.min(255, Math.round(v * f + (255 - v * f) * .12))).join()})`; document.documentElement.style.setProperty('--tint', tint); }; i.src = src;
  }

  setInterval(() => { if (timer && !timer.paused) { if (!isOpen()) { pill(); layout(); mirrorOut(); } else if (tab === 'timer') timing(); else if (tab === 'home') chips(); } if (isOpen() && tab === 'home') progress(); }, 250);
  setInterval(() => { if (!isOpen() && now() === 'idle') { pill(); layout(); } if (isOpen() && (tab === 'home')) nudge.send('stats'); }, 5000);
  go('home', true);
  return {
    job(x) { job = x; draw(); mirrorOut(); },
    brief() { const k = now(), m = !!media?.playing; return k === 'flash' ? { k: 'flash', head: flash.text, side: battery && /plug|charg|batter/i.test(flash.text) ? `${Math.round(battery.level * 100)}%` : '', music: m } : k === 'job' ? { k: 'job', head: job.text, side: `Step ${job.n}`, btns: [{ id: 'jobStop', label: 'Stop' }], music: m } : k === 'timer' ? { k: 'timer', head: count(), say: '', music: m } : { music: m }; },
    pill, showsMark: () => showsMark(), home, go, tab: () => tab, startTab: () => (timer ? 'timer' : 'home'),
    opened(v) { if (v) { picked = null; if (tab === 'mirror') mirror(true); if (tab === 'tray') shelf(); all(); nudge.send('stats'); } else { mirror(false); if (tab === 'mirror' || tab === 'power') go('home', true); } },
    on(type, x) {
      if (type === 'media') { const was = media; media = x; if (was?.art !== x?.art) colour(x?.art); }
      else if (type === 'timer') timer = x; else if (type === 'weather') weather = x;
      else if (type === 'place') { placing = !!x; $('b-weather')._h = ''; if (x) { $('wForm')?.remove(); if (tab === 'weather') sheet(x); return true; } }
      else if (type === 'tray') { tray = x; if (tab === 'tray') shelf(); return true; } else if (type === 'stats') { stats = x; if (tab === 'power') powers(); }
      else if (type === 'battery') { gotBattery(x); return true; } else return false;
      draw(); all(); return true;
    },
  };
}
