// Runs in its own process: hears speech, turns it into text. Nothing leaves the laptop and no audio is written to disk.
const path = require('path'), dir = process.argv[2], sherpa = require('sherpa-onnx-node');
const RATE = 16000, WIN = 512;
const vad = new sherpa.Vad({ sileroVad: { model: path.join(dir, 'silero_vad.onnx'), threshold: 0.45, minSpeechDuration: 0.15, minSilenceDuration: 0.25, windowSize: WIN }, sampleRate: RATE, numThreads: 1 }, 60);
let rec = null;
const brain = () => rec || (rec = new sherpa.OfflineRecognizer({ featConfig: { sampleRate: RATE, featureDim: 80 }, modelConfig: { whisper: { encoder: path.join(dir, 'base.en-encoder.int8.onnx'), decoder: path.join(dir, 'base.en-decoder.int8.onnx'), language: 'en', task: 'transcribe' }, tokens: path.join(dir, 'base.en-tokens.txt'), numThreads: Math.max(2, Math.min(4, require('os').cpus().length >> 1)) } }));
let bufs, rest, spoken, quiet, cuts, len;
const reset = () => { vad.reset(); while (!vad.isEmpty()) vad.pop(); bufs = []; rest = new Float32Array(0); spoken = quiet = len = 0; cuts = [0]; };
const say = (type, x) => process.parentPort.postMessage({ type, ...x });
const fix = (s) => s.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/\b(?:gol[bv]i[ae]r?|gulvia|gorvia|golf ?via|goal ?via|golvier)\b/gi, 'Golvia').replace(/\bfigma\b/gi, 'Figma').replace(/\s+/g, ' ').trim();
reset();
process.parentPort.on('message', ({ data: m }) => {
  try {
    if (m.type === 'start') { reset(); for (const x of m.before || []) { bufs.push(x); len += x.length; } say('hearing'); setTimeout(brain, 60); }
    else if (m.type === 'audio') {
      const x = m.samples; bufs.push(x); len += x.length;
      const j = new Float32Array(rest.length + x.length); j.set(rest); j.set(x, rest.length); let i = 0;
      for (; i + WIN <= j.length; i += WIN) {
        vad.acceptWaveform(j.slice(i, i + WIN)); while (!vad.isEmpty()) vad.pop();
        if (vad.isDetected()) { spoken += WIN; quiet = 0; } else quiet += WIN;
      }
      rest = j.slice(i);
      const since = len - cuts[cuts.length - 1]; // whisper hears at most 30 s at once: cut in a pause
      if ((since > 18 * RATE && quiet > .3 * RATE) || since > 28 * RATE) cuts.push(len);
      say('level', { spoken: spoken / RATE, quiet: quiet / RATE });
    } else if (m.type === 'stop') {
      if (spoken < .2 * RATE) return say('text', { text: '' });
      const all = new Float32Array(len); let o = 0; for (const b of bufs) { all.set(b, o); o += b.length; }
      let text = '';
      [...cuts, len].forEach((c, k, a) => { if (!k) return; const part = all.slice(a[k - 1], c); if (part.length < .3 * RATE) return;
        const s = brain().createStream(); s.acceptWaveform({ samples: part, sampleRate: RATE }); brain().decode(s); text += ' ' + brain().getResult(s).text; });
      reset(); say('text', { text: fix(text) });
    } else if (m.type === 'cancel') reset();
  } catch (e) { say('error', { message: String(e && e.message || e) }); }
});
say('ready');
