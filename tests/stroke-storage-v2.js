const assert = require('assert');
const Store = require('../js/stroke-store.js');

console.log('=== STROKE STORAGE V2 ===');

const legacy = [
  { width: 5, color: '#fff', points: [{ x: -10.5, y: 20 }, { x: 30.25, y: 40.75 }] },
  { width: 3, color: '#abc', points: [{ x: 1, y: 2 }] }
];
const loadedLegacy = Store.loadFromParsed(legacy);
assert(loadedLegacy.ok);
assert.strictEqual(loadedLegacy.sourceVersion, 1);
assert.strictEqual(loadedLegacy.strokes.length, 2);
assert.deepStrictEqual(loadedLegacy.strokes[0].coords, [-10.5, 20, 30.25, 40.75]);
assert.deepStrictEqual(
  [loadedLegacy.strokes[0].minX, loadedLegacy.strokes[0].minY, loadedLegacy.strokes[0].maxX, loadedLegacy.strokes[0].maxY],
  [-13, 17.5, 32.75, 43.25]
);
console.log('PASS legacy v1 -> compact runtime migration');

const serialized = Store.serialize(loadedLegacy.strokes);
assert.strictEqual(serialized.version, 2);
assert(Array.isArray(serialized.strokes[0].coords));
assert(!('points' in serialized.strokes[0]));
const roundTrip = Store.loadFromJSON(JSON.stringify(serialized));
assert(roundTrip.ok);
assert.strictEqual(roundTrip.sourceVersion, 2);
assert.deepStrictEqual(roundTrip.strokes[0].coords, loadedLegacy.strokes[0].coords);
console.log('PASS v2 serialize/reload round trip');

const missingBounds = Store.loadFromParsed({
  version: 2,
  strokes: [{ width: 10, color: '#fff', coords: [-1e9, -2e9, 1e9, 2e9] }]
});
assert(missingBounds.ok);
assert.deepStrictEqual(
  [missingBounds.strokes[0].minX, missingBounds.strokes[0].minY, missingBounds.strokes[0].maxX, missingBounds.strokes[0].maxY],
  [-1000000005, -2000000005, 1000000005, 2000000005]
);
console.log('PASS bounds recomputation + large/negative double coordinates');

const malformed = Store.loadFromParsed({
  version: 2,
  strokes: [
    { width: 5, color: '#fff', coords: [0, 0, 1, 1], bounds: [-2.5, -2.5, 3.5, 3.5] },
    { width: -1, color: '#fff', coords: [0, 0, 1, 1] },
    { width: 5, color: '#fff', coords: [0, NaN] },
    { width: 5, color: '#fff', coords: [0, 0, 1] }
  ]
});
assert(malformed.ok);
assert.strictEqual(malformed.strokes.length, 1);
assert.strictEqual(malformed.skipped, 3);
console.log('PASS malformed strokes skipped without poisoning valid history');

const unsupported = Store.loadFromParsed({ version: 999, strokes: [] });
assert.strictEqual(unsupported.ok, false);
assert.deepStrictEqual(unsupported.strokes, []);
console.log('PASS unsupported storage rejected explicitly');

console.log('All stroke storage v2 tests passed.');
