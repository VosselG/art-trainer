const assert = require('assert');
const { performance } = require('perf_hooks');
const { SpatialGrid } = require('../js/spatial-index.js');

function makeStroke(x, y) {
  return { coords: [x, y, x + 20, y + 20], minX: x - 2.5, minY: y - 2.5, maxX: x + 22.5, maxY: y + 22.5 };
}

function build(total, visible) {
  const strokes = [];
  for (let i = 0; i < visible; i++) {
    const x = (i % 25) * 30;
    const y = Math.floor(i / 25) * 30;
    strokes.push(makeStroke(x, y));
  }
  for (let i = visible; i < total; i++) {
    const x = 100000 + (i % 500) * 40;
    const y = 100000 + Math.floor(i / 500) * 40;
    strokes.push(makeStroke(x, y));
  }
  return strokes;
}

console.log('=== PHASE 2 PERFORMANCE SANITY ===');
for (const total of [5000, 50000, 100000]) {
  const strokes = build(total, 500);
  const grid = new SpatialGrid({ cellSize: 1024 });
  let t0 = performance.now();
  grid.rebuild(strokes);
  const buildMs = performance.now() - t0;
  t0 = performance.now();
  let q;
  for (let i = 0; i < 100; i++) q = grid.query([-20, -20, 800, 650], strokes);
  const queryMs = (performance.now() - t0) / 100;
  assert.strictEqual(q.mode, 'indexed');
  assert(q.ids.length <= 500, `expected <=500 visible, got ${q.ids.length}`);
  console.log(`${total.toLocaleString()} strokes: build ${buildMs.toFixed(1)} ms, query avg ${queryMs.toFixed(3)} ms, visible ${q.ids.length}, candidates ${q.candidateCount}`);
}
console.log('Phase 2 performance sanity passed.');
