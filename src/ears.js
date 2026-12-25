// Runs in its own process: hears speech, turns it into text. Nothing leaves the laptop and no audio is written to disk.
const path = require('path'), dir = process.argv[2], sherpa = require('sherpa-onnx-node');
const RATE = 16000, WIN = 512;
const vad = new sherpa.Vad({ sileroVad: { model: path.join(dir, 'silero_vad.onnx'), threshold: 0.45, minSpeechDuration: 0.15, minSilenceDuration: 0.25, windowSize: WIN }, sampleRate: RATE, numThreads: 1 }, 60);
let rec = null;
const brain = () => rec || (rec = new sherpa.OfflineRecognizer({ featConfig: { sampleRate: RATE, featureDim: 80 }, modelConfig: { whisper: { encoder: path.join(dir, 'base.en-encoder.int8.onnx'), decoder: path.join(dir, 'base.en-decoder.int8.onnx'), language: 'en', task: 'transcribe' }, tokens: path.join(dir, 'base.en-tokens.txt'), numThreads: Math.max(2, Math.min(4, require('os').cpus().length >> 1)) } }));
let bufs, rest, spoken, quiet, cuts, len, early = null, done = [], take = 0;
const reset = () => { vad.reset(); while (!vad.isEmpty()) vad.pop(); bufs = []; rest = new Float32Array(0); spoken = quiet = len = 0; cuts = [0]; early = null; done = []; take++; };
const say = (type, x) => process.parentPort.postMessage({ type, ...x });
const fix = (s) => s.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/\b(?:gol[bv]i[ae]r?|gulvia|gorvia|golf ?via|goal ?via|golvier)\b/gi, 'Golvia').replace(/\bfigma\b/gi, 'Figma').replace(/\s+/g, ' ').trim();
const words = async (samples) => { if (samples.length < .3 * RATE) return ''; const s = brain().createStream(); s.acceptWaveform({ samples, sampleRate: RATE }); await brain().decodeAsync(s); return brain().getResult(s).text; };
async function transcribe() {
  const all = new Float32Array(len), ends = [...cuts, len]; let o = 0; for (const b of bufs) { all.set(b, o); o += b.length; }
  const mine = take; let text = '';
  for (let k = 1; k < ends.length; k++) { if (k < cuts.length && done[k] != null) { text += ' ' + done[k]; continue; } const t = await words(all.slice(ends[k - 1], ends[k])); if (mine !== take) return ''; if (k < cuts.length) done[k] = t; text += ' ' + t; }
  return fix(text);
}
function hear(x) {
  bufs.push(x); len += x.length;
      const j = new Float32Array(rest.length + x.length); j.set(rest); j.set(x, rest.length); let i = 0;
      for (; i + WIN <= j.length; i += WIN) {
        vad.acceptWaveform(j.slice(i, i + WIN)); while (!vad.isEmpty()) vad.pop();
        if (vad.isDetected()) { spoken += WIN; quiet = 0; } else quiet += WIN;
      }
      rest = j.slice(i);
      const since = len - cuts[cuts.length - 1]; // whisper hears at most 30 s at once: cut in a pause
      if ((since > 18 * RATE && quiet > .3 * RATE) || since > 28 * RATE) cuts.push(len);
      if (spoken > .3 * RATE && quiet > .2 * RATE && (!early || spoken - early.at > .12 * RATE) && !(early && early.busy)) {
        const e = early = { at: spoken, busy: true, need: 2.4 }; e.text = transcribe().then((t) => { e.busy = false; e.need = patience(t); return t; }, (x) => { e.busy = false; early = null; throw x; }); e.text.catch(() => {});
      }
      say('level', { spoken: spoken / RATE, quiet: quiet / RATE, need: early && spoken - early.at <= .12 * RATE ? early.need : 2.4 });
}
/* seconds of quiet before it's taken as finished */
function patience(t) {
  const s = t.replace(/^\W*(?:hey|hay)\W+[\w']+\W*/i, '').replace(/^\W*(?:michael|guru)\W*$/i, '').trim(); if (!/[a-z0-9]{2}/i.test(s)) return 5; // only the name so far
  if (/(?:,|\b(?:and|also|then|to|the|a|an|at|by|on|in|for|with|my|of|or|about|that|because|so|is|remind me|um|uh))\W*$/i.test(s) && !/\b(?:turn|log|come|go)\b/i.test(s)) return 2.4; // mid-sentence
  return /^(?:open|launch|play|pause|mute|lock|turn|what(?:'s| is)? the time|what time|yes|no)\b/i.test(s) ? .55 : 1;
}
reset();
process.parentPort.on('message', ({ data: m }) => {
  try {
    if (m.type === 'ping') say('pong'); else if (m.type === 'start') { reset(); for (const x of m.before || []) hear(x); say('hearing'); setTimeout(brain, 60); } // what was said while waking up counts too
    else if (m.type === 'ready') setTimeout(brain, 60);
    else if (m.type === 'check') words(m.samples).then((text) => say('checked', { text }), () => say('checked', { text: '' }));
    else if (m.type === 'audio') {
      hear(m.samples);
    } else if (m.type === 'stop') {
      if (spoken < .2 * RATE) return say('text', { text: '' });
      const mine = take, t = early && spoken - early.at <= .12 * RATE ? early.text : transcribe();
      t.then((text) => { if (mine === take) { reset(); say('text', { text }); } }, (e) => say('error', { message: String(e && e.message || e) }));
    } else if (m.type === 'cancel') reset();
  } catch (e) { say('error', { message: String(e && e.message || e) }); }
});
say('ready');
