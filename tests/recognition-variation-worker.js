const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.join(__dirname, '..');
const messages = [];
const sandbox = {
  console,
  Math,
  JSON,
  Array,
  Number,
  Infinity,
  Float64Array,
  Uint8Array,
  Uint32Array,
  RecognitionCore: require('../js/recognition-core'),
  setTimeout,
  clearTimeout,
  postMessage(msg) { messages.push(msg); },
  importScripts() {}
};
sandbox.self = sandbox;
sandbox.global = sandbox;
vm.createContext(sandbox);
for (const file of ['lib/pdollar.js', 'js/shape-classifier.js', 'js/recognizer.worker.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), sandbox, { filename: file });
}

const coords = [];
for (let i = 0; i <= 96; i++) {
  const t = Math.PI * 2 * i / 96;
  coords.push(200 + 120 * Math.cos(t), 200 + 60 * Math.sin(t));
}
const stroke = {
  id: 99,
  startTime: 0,
  endTime: 100,
  scale: 2,
  scaleMin: 2,
  scaleMax: 2,
  bbox: { minX: 80, minY: 140, maxX: 320, maxY: 260 },
  coords
};

sandbox.onmessage({ data: { type: 'add-stroke', stroke } });
assert.strictEqual(messages.length, 1);
const workerResult = messages[0].results[0];
assert(workerResult && workerResult.name === 'Circle');
assert(workerResult.variation);
assert.strictEqual(workerResult.variation.rotation.mode, 'ellipse-long-axis-180');
assert.strictEqual(workerResult.variation.sizeMeasurable, true);
assert(workerResult.variation.sizeCssPx > 0);

// Compare to the classifier path directly with the same metadata.
const cloud = [];
for (let i = 0; i + 1 < coords.length; i += 2) cloud.push(new sandbox.Point(coords[i], coords[i + 1], stroke.id));
const direct = sandbox.ShapeClassifier.classifyShape(
  cloud,
  sandbox.ShapeClassifier.createPrimitiveRecognizer(),
  false,
  {
    scale: stroke.scale,
    sourceScaleSummary: sandbox.ShapeClassifier.summarizeSourceScales([stroke], stroke.scale)
  }
);
assert.strictEqual(workerResult.name, direct.name);
assert.strictEqual(workerResult.variation.rotation.mode, direct.variation.rotation.mode);
assert(Math.abs(workerResult.variation.sizeCssPx - direct.variation.sizeCssPx) < 1e-9);
assert(Math.abs(workerResult.variation.aspectRatio - direct.variation.aspectRatio) < 1e-9);
assert(Math.abs(workerResult.variation.rotation.degrees - direct.variation.rotation.degrees) < 1e-9);

console.log('recognition-variation-worker: PASS');
