const { performance } = require('perf_hooks');
const { SpatialGrid } = require('../js/spatial-index.js');

console.log('=== PHASE 3 PERFORMANCE / BENCHMARK GATES ===');

function cloneBench(coordCount, reps) {
  const source = Array.from({ length: coordCount }, (_, i) => i * 0.125);
  let t0 = performance.now();
  for (let i = 0; i < reps; i++) structuredClone(source);
  const flatClone = (performance.now() - t0) / reps;
  t0 = performance.now();
  for (let i = 0; i < reps; i++) {
    const typed = new Float64Array(source);
    structuredClone(typed, { transfer: [typed.buffer] });
  }
  const transfer = (performance.now() - t0) / reps;
  console.log(`${coordCount} coords: JS clone ${flatClone.toFixed(4)} ms, Float64 copy+transfer ${transfer.toFixed(4)} ms`);
}
cloneBench(32, 3000);
cloneBench(256, 1500);
cloneBench(2048, 300);
cloneBench(20000, 40);

function makeStroke(x, y) {
  return { coords: [x,y,x+20,y+20], minX:x-2.5,minY:y-2.5,maxX:x+22.5,maxY:y+22.5 };
}
const strokes = [];
for (let i = 0; i < 50000; i++) {
  strokes.push(makeStroke((i % 500) * 40, Math.floor(i / 500) * 40));
}
for (const cellSize of [512, 1024, 2048]) {
  const grid = new SpatialGrid({ cellSize, maxCellsPerStroke:256, maxQueryCells:4096, denseCandidateRatio:.65 });
  let t0 = performance.now();
  grid.rebuild(strokes);
  const buildMs = performance.now() - t0;
  let cells = 0, refs = grid.oversized.length;
  for (const col of grid.grid.values()) {
    cells += col.size;
    for (const bucket of col.values()) refs += bucket.length;
  }
  t0 = performance.now();
  let q;
  for (let i = 0; i < 300; i++) q = grid.query([0,0,1200,800], strokes);
  const queryMs = (performance.now() - t0) / 300;
  console.log(`grid ${cellSize}: build ${buildMs.toFixed(1)} ms, cells ${cells}, refs ${refs}, query ${queryMs.toFixed(4)} ms, candidates ${q.candidateCount}`);
}

console.log('Gate decisions: keep 1024 grid; keep normal JS arrays for permanent stroke coords; use transferables only for longer recognition messages.');
