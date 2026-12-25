// Listens only for the wake phrase. Audio is checked in memory, a moment at a time, and thrown away.
// Two listeners: a strict one that wakes at once, and an eager one whose hits are double-checked against the words actually said.
const path = require('path'), dir = process.argv[2], keen = process.argv[3] === 'keen', phrase = /^[a-z-]+$/.test(process.argv[4] || '') ? process.argv[4] : 'hey-michael', sherpa = require('sherpa-onnx-node'), f = (n) => path.join(dir, 'wake', n);
const RATE = 16000, KEEP = 2.3 * RATE;
const make = (threshold, score) => { const spot = new sherpa.KeywordSpotter({ featConfig: { sampleRate: RATE, featureDim: 80 }, modelConfig: { transducer: { encoder: f('encoder.onnx'), decoder: f('decoder.onnx'), joiner: f('joiner.onnx') }, tokens: f('tokens.txt'), numThreads: 1 }, keywordsFile: f(`${phrase}.txt`), keywordsThreshold: threshold, keywordsScore: score, maxActivePaths: 4, numTrailingBlanks: 1 });
  let st = spot.createStream(), n = 0; const fresh = () => { st = spot.createStream(); n = 0; };
  return { fresh, hear(x) { st.acceptWaveform({ samples: x, sampleRate: RATE }); n += x.length; while (spot.isReady(st)) { spot.decode(st); if (spot.getResult(st).keyword) { fresh(); return true; } } if (n > RATE * 600) fresh(); return false; } }; };
const strict = make(keen ? .04 : .1, keen ? 2.5 : 2), eager = make(.005, 5); let last = [], held = 0;
process.parentPort.on('message', ({ data: x }) => {
  if (x === 'ping') return process.parentPort.postMessage({ pong: true });
  if (x === 'reset') { strict.fresh(); eager.fresh(); last = []; held = 0; return; } // don't hear the same call twice
  last.push(x); held += x.length; while (held - last[0].length > KEEP) held -= last.shift().length;
  const sure = strict.hear(x), maybe = eager.hear(x);
  if (sure) { eager.fresh(); process.parentPort.postMessage({ sure: true }); }
  else if (maybe) { const all = new Float32Array(held); let o = 0; for (const b of last) { all.set(b, o); o += b.length; } process.parentPort.postMessage({ samples: all }); }
});
