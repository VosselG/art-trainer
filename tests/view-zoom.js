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

const view = { scale: 1.771561000000001, cameraX: -412.5, cameraY: 96.25 };

// Nothing saved yet: start at 100% and the origin.
assert.deepStrictEqual(ViewZoom.loadView(memoryStorage()), ViewZoom.DEFAULT_VIEW, 'empty storage loads the default view');
assert.deepStrictEqual(ViewZoom.loadView(null), ViewZoom.DEFAULT_VIEW, 'a missing storage handle loads the default view');

// Zoom and position round-trip exactly, including non-round wheel-zoom values.
const store = memoryStorage();
assert.strictEqual(ViewZoom.saveView(store, view), true, 'a valid view is saved');
assert.strictEqual(store.values.get(ViewZoom.KEY), JSON.stringify(view), 'the view is stored under its own key as JSON');
assert.deepStrictEqual(ViewZoom.loadView(store), view, 'the saved view is restored exactly');

// Zoom-only value written by the previous version: keep the zoom, start at the origin.
const legacy = memoryStorage({ [ViewZoom.LEGACY_ZOOM_KEY]: '1.21' });
assert.deepStrictEqual(ViewZoom.loadView(legacy), { scale: 1.21, cameraX: 0, cameraY: 0 }, 'a legacy zoom value is migrated');

// The new key takes precedence over the legacy one.
const both = memoryStorage({ [ViewZoom.KEY]: JSON.stringify(view), [ViewZoom.LEGACY_ZOOM_KEY]: '3' });
assert.deepStrictEqual(ViewZoom.loadView(both), view, 'the current view wins over a legacy zoom value');

// Corrupt or out-of-range saved views fall back to the default instead of breaking the view.
const badViews = [
  '', 'abc', 'NaN', '{', '1.5',
  '{"scale":0,"cameraX":0,"cameraY":0}',
  '{"scale":1e-30,"cameraX":0,"cameraY":0}',
  '{"scale":1,"cameraX":"10","cameraY":0}',
  '{"scale":1,"cameraX":0,"cameraY":1e10}',
  '{"scale":1}',
  'null'
];
for (const raw of badViews) {
  assert.deepStrictEqual(ViewZoom.loadView(memoryStorage({ [ViewZoom.KEY]: raw })), ViewZoom.DEFAULT_VIEW, `saved view ${JSON.stringify(raw)} must fall back to the default`);
}
assert.deepStrictEqual(ViewZoom.loadView(memoryStorage({ [ViewZoom.LEGACY_ZOOM_KEY]: '1e30' })), ViewZoom.DEFAULT_VIEW, 'an out-of-range legacy zoom falls back to the default');

// Invalid views are never written.
const invalid = [
  { scale: NaN, cameraX: 0, cameraY: 0 },
  { scale: Infinity, cameraX: 0, cameraY: 0 },
  { scale: 0, cameraX: 0, cameraY: 0 },
  { scale: 1, cameraX: NaN, cameraY: 0 },
  { scale: 1, cameraX: 0, cameraY: 2e9 },
  null
];
for (const bad of invalid) {
  const guarded = memoryStorage();
  assert.strictEqual(ViewZoom.saveView(guarded, bad), false, `view ${JSON.stringify(bad)} must not be saved`);
  assert.strictEqual(guarded.values.has(ViewZoom.KEY), false, `view ${JSON.stringify(bad)} must leave storage untouched`);
}

// A storage that throws on read or write must never break startup or the camera.
const throwing = {
  getItem() { throw new Error('denied'); },
  setItem() { throw new Error('quota'); }
};
assert.deepStrictEqual(ViewZoom.loadView(throwing), ViewZoom.DEFAULT_VIEW, 'a throwing read falls back to the default view');
assert.strictEqual(ViewZoom.saveView(throwing, view), false, 'a throwing write reports failure without throwing');

console.log('View persistence passed: restore, round trip, legacy migration, corrupt-value fallback, invalid writes and throwing storage.');
