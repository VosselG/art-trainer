const assert = require('assert');
const { SpatialGrid } = require('../js/spatial-index.js');

function stroke(minX, minY, maxX, maxY) {
  return { coords: [minX, minY, maxX, maxY], minX, minY, maxX, maxY };
}

console.log('=== SPATIAL INDEX ===');

const strokes = [
  stroke(-20, -20, 20, 20),       // 0
  stroke(100, 100, 150, 150),     // 1
  stroke(-130, -10, -90, 10),     // 2 negative cell
  stroke(1000, 1000, 1100, 1100), // 3 offscreen
  stroke(-300, -300, 300, 300)    // 4 giant for small configured threshold
];
const grid = new SpatialGrid({ cellSize: 64, maxCellsPerStroke: 16, maxQueryCells: 1024, denseCandidateRatio: 1 });
for (let i = 0; i < strokes.length; i++) grid.insert(i, [strokes[i].minX, strokes[i].minY, strokes[i].maxX, strokes[i].maxY]);

let q = grid.query([-40, -40, 40, 40], strokes);
assert.strictEqual(q.mode, 'indexed');
assert.deepStrictEqual(q.ids.slice(), [0, 4]);
console.log('PASS visible query + oversized fallback');

q = grid.query([-140, -20, -80, 20], strokes);
assert.deepStrictEqual(q.ids.slice(), [2, 4]);
console.log('PASS negative world/cell coordinates');

q = grid.query([90, 90, 160, 160], strokes);
assert.deepStrictEqual(q.ids.slice(), [1, 4]);
console.log('PASS exact bbox filtering');

q = grid.query([900, 900, 1200, 1200], strokes);
assert.deepStrictEqual(q.ids.slice(), [3]);
console.log('PASS distant cell lookup');

const ordered = [
  stroke(0, 0, 20, 20),
  stroke(10, 10, 30, 30),
  stroke(5, 5, 25, 25)
];
const orderGrid = new SpatialGrid({ cellSize: 8, maxCellsPerStroke: 64, denseCandidateRatio: 1 });
orderGrid.rebuild(ordered);
q = orderGrid.query([0, 0, 15, 15], ordered);
assert.deepStrictEqual(q.ids.slice(), [0, 1, 2]);
console.log('PASS deduplication preserves original paint order');

const boundary = [stroke(0, 0, 64, 64)];
const boundaryGrid = new SpatialGrid({ cellSize: 64, denseCandidateRatio: 1 });
boundaryGrid.rebuild(boundary);
q = boundaryGrid.query([64, 64, 65, 65], boundary);
assert(q.mode === 'all' || q.ids.includes(0));
console.log('PASS exact cell boundary retained');

const rebuilt = new SpatialGrid();
rebuilt.rebuild(strokes);
assert(rebuilt.getGlobalBounds());
rebuilt.clear();
assert.strictEqual(rebuilt.getGlobalBounds(), null);
assert.strictEqual(rebuilt.query([0, 0, 10, 10], []).ids.length, 0);
console.log('PASS rebuild/clear');

const extreme = [stroke(1e20, 1e20, 1e20 + 100000, 1e20 + 100000)];
const extremeGrid = new SpatialGrid({ cellSize: 1024 });
extremeGrid.rebuild(extreme);
assert.strictEqual(extremeGrid.oversized.length, 1, 'unsafe cell coordinates must use oversized fallback instead of looping');
console.log('PASS extreme coordinates cannot create unsafe grid loops');


const markGrid = new SpatialGrid({ cellSize: 64, denseCandidateRatio: 1, initialMarkCapacity: 32 });
const sparseStrokes = new Array(5001);
sparseStrokes[5000] = stroke(0, 0, 10, 10);
sparseStrokes[4999] = stroke(1000, 1000, 1010, 1010);
markGrid.insert(5000, [0, 0, 10, 10]);
markGrid.insert(4999, [1000, 1000, 1010, 1010]);
q = markGrid.query([-1, -1, 11, 11], sparseStrokes);
assert(markGrid.queryMarks instanceof Uint32Array, 'query marks should use a compact Uint32Array');
assert(markGrid.queryMarks.length > 5000, 'query mark buffer should grow geometrically for high ids');
assert(q.mode === 'indexed' && q.ids[0] === 5000);
console.log('PASS typed query marks + geometric growth');

markGrid.queryEpoch = 0xffffffff;
q = markGrid.query([-1, -1, 11, 11], sparseStrokes);
assert.strictEqual(markGrid.queryEpoch, 1, 'epoch wrap should clear marks and restart at 1');
assert(q.ids.includes(5000));
console.log('PASS Uint32 epoch wrap/reset');

markGrid.clear();
assert(markGrid.queryMarks instanceof Uint32Array);
assert.strictEqual(markGrid.queryMarks.length, 32, 'clear should release large marker buffers back to initial capacity');
console.log('PASS clear releases expanded query-marker buffer');

console.log('All spatial-index tests passed.');
