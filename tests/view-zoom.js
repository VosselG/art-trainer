const assert = require('assert');
const path = require('path');
const ViewZoom = require(path.join(__dirname, '..', 'js', 'view-zoom.js'));

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: key => (values.has(key) ? values.get(key) : null),
    setItem: (key, value) => { values.set(key, String(value)); }
  };
}

// Nothing saved yet: start at 100%.
assert.strictEqual(ViewZoom.load(memoryStorage()), 1, 'empty storage loads the default scale');
assert.strictEqual(ViewZoom.load(null), 1, 'a missing storage handle loads the default scale');

// A saved zoom round-trips exactly, including non-round values from wheel zoom.
const store = memoryStorage();
assert.strictEqual(ViewZoom.save(store, 1.21), true, 'a valid scale is saved');
assert.strictEqual(store.values.get(ViewZoom.KEY), '1.21', 'the scale is stored under its own key');
assert.strictEqual(ViewZoom.load(store), 1.21, 'the saved scale is restored');
const wheelScale = 1.1 ** 7 / 1.1 ** 2;
ViewZoom.save(store, wheelScale);
assert.strictEqual(ViewZoom.load(store), wheelScale, 'a non-round wheel-zoom scale survives a round trip');

// Corrupt or out-of-range saved values fall back to 100% instead of breaking the view.
for (const raw of ['', 'abc', 'NaN', 'Infinity', '-2', '0', '1e-30', '1e30']) {
  assert.strictEqual(ViewZoom.load(memoryStorage({ [ViewZoom.KEY]: raw })), 1, `saved value ${JSON.stringify(raw)} must fall back to the default`);
}

// Invalid scales are never written.
for (const bad of [NaN, Infinity, 0, -1, 1e-30, 1e30]) {
  const guarded = memoryStorage();
  assert.strictEqual(ViewZoom.save(guarded, bad), false, `scale ${bad} must not be saved`);
  assert.strictEqual(guarded.values.has(ViewZoom.KEY), false, `scale ${bad} must leave storage untouched`);
}

// A storage that throws on read or write must never break startup or zooming.
const throwing = {
  getItem() { throw new Error('denied'); },
  setItem() { throw new Error('quota'); }
};
assert.strictEqual(ViewZoom.load(throwing), 1, 'a throwing read falls back to the default');
assert.strictEqual(ViewZoom.save(throwing, 2), false, 'a throwing write reports failure without throwing');

console.log('View zoom persistence passed: restore, round trip, corrupt-value fallback, invalid writes and throwing storage.');
