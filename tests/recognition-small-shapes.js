const assert = require('assert');
const H = require('./harness');
const { setSeed, samplePath, circleVerts, rectVerts, classify } = H;

console.log('=== FIXED-SEED SMALL-SHAPE AND RANDOM-BLOB QUALIFICATION ===');
for (const size of [20, 30, 40]) {
  for (const shape of ['circle', 'square']) {
    setSeed(20261002 + size);
    let correct = 0;
    for (let i = 0; i < 200; i++) {
      const vertices = shape === 'circle'
        ? circleVerts(400, 400, size / 2, size / 2)
        : rectVerts(400, 400, size, size);
      const result = classify([samplePath(vertices, { step: 3, jitter: 1 })]);
      if (result?.name === (shape === 'circle' ? 'Circle' : 'Square')) correct++;
    }
    const rate = correct / 200;
    console.log(`${shape} ${size}px: ${correct}/200 (${(rate * 100).toFixed(1)}%)`);
    assert(rate >= 0.85, `${shape} ${size}px recall fell below 85%`);
  }
}

setSeed(20261031);
let falsePositives = 0;
for (let i = 0; i < 500; i++) {
  const vertices = [];
  for (let j = 0; j <= 8; j++) {
    const angle = j / 8 * Math.PI * 2;
    const radius = 60 + 80 * H.rnd();
    vertices.push({ x: 400 + radius * Math.cos(angle), y: 400 + radius * Math.sin(angle) });
  }
  if (classify([samplePath(vertices, { step: 3, jitter: 1 })])) falsePositives++;
}
const falsePositiveRate = falsePositives / 500;
console.log(`random irregular blobs: ${falsePositives}/500 false positives (${(falsePositiveRate * 100).toFixed(1)}%)`);
assert(falsePositiveRate <= 0.05, 'random-blob false-positive rate exceeded 5%');
console.log('Fixed-seed recognition gates passed.');
