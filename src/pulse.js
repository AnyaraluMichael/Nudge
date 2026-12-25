// Guru's heartbeat. Every 3 seconds, out of sight, each part of him is asked "still there?". One that stops answering is restarted on its own; the rest never notice.
const EVERY = 3000;
module.exports = function pulse(parts, each, every = EVERY) { // parts: { name: { on, ask, allow, heal } }
  const st = {}; for (const n of Object.keys(parts)) st[n] = { missed: 0, waiting: false, healed: [] };
  let last = Date.now(), healed = 0;
  function beat() {
    const now = Date.now(), slept = now - last > every * 2.5; last = now; // the laptop slept, or everything was held up: nobody is to blame
    try { each(slept); } catch (e) { console.error('pulse', e); }
    for (const [n, p] of Object.entries(parts)) { const s = st[n]; try {
      if (slept || !p.on()) { s.missed = 0; s.waiting = false; if (!p.on()) continue; }
      if (s.waiting && ++s.missed >= p.allow) { s.missed = 0; s.waiting = false; s.healed = s.healed.filter((t) => now - t < 3e5); if (s.healed.length < 4) { s.healed.push(now); healed++; console.error('pulse: restarting', n); p.heal(); } continue; }
      s.waiting = true; p.ask();
    } catch (e) { console.error('pulse', n, e); } }
  }
  const t = setInterval(beat, every);
  return { beat, heard(n) { const s = st[n]; if (s) { s.missed = 0; s.waiting = false; } }, count: () => healed, stop: () => clearInterval(t) };
};
