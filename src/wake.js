// Listens only for the wake phrase. Audio is checked in memory, a third of a second at a time, and thrown away.
const path = require('path'), dir = process.argv[2], keen = process.argv[3] === 'keen', phrase = /^[a-z-]+$/.test(process.argv[4] || '') ? process.argv[4] : 'hey-michael', sherpa = require('sherpa-onnx-node'), f = (n) => path.join(dir, 'wake', n);
const spot = new sherpa.KeywordSpotter({ featConfig: { sampleRate: 16000, featureDim: 80 }, modelConfig: { transducer: { encoder: f('encoder.onnx'), decoder: f('decoder.onnx'), joiner: f('joiner.onnx') }, tokens: f('tokens.txt'), numThreads: 1 }, keywordsFile: f(`${phrase}.txt`), keywordsThreshold: keen ? 0.04 : 0.1, keywordsScore: keen ? 2.5 : 2, maxActivePaths: 4, numTrailingBlanks: 1 });
let st = spot.createStream(), n = 0;
process.parentPort.on('message', ({ data: x }) => {
  if (x === 'reset') { st = spot.createStream(); n = 0; return; }
  st.acceptWaveform({ samples: x, sampleRate: 16000 }); n += x.length;
  while (spot.isReady(st)) { spot.decode(st); if (spot.getResult(st).keyword) { process.parentPort.postMessage('wake'); st = spot.createStream(); n = 0; return; } }
  if (n > 16000 * 600) { st = spot.createStream(); n = 0; } // keep memory flat over a long day
});
