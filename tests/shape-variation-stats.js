const assert = require('assert');
const ShapeVariationStats = require('../js/shape-variation-stats.js');

function makeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem(key, value) { map.set(key, String(value)); },
    removeItem(key) { map.delete(key); }
  };
}

function makeTimers() {
  let next = 1;
  const pending = new Map();
  return {
    setTimeout(fn) { const id = next++; pending.set(id, fn); return id; },
    clearTimeout(id) { pending.delete(id); },
    runAll() { const jobs = [...pending.values()]; pending.clear(); for (const fn of jobs) fn(); },
    size() { return pending.size; }
  };
}

function sample(overrides = {}) {
  return Object.assign({
    sizeMeasurable: true,
    sizeCssPx: 100,
    aspectRatio: 2,
    triangleSideRatio: null,
    rotation: {
      defined: true,
      degrees: 20,
      periodDegrees: 180,
      mode: 'rectangle-long-axis-180',
      geometricUndefined: false
    }
  }, overrides);
}

// Fresh install is honest zero and load alone performs no write.
{
  const storage = makeStorage();
  const timers = makeTimers();
  const stats = ShapeVariationStats.create(storage, {
    setTimeout: timers.setTimeout,
    clearTimeout: timers.clearTimeout
  });
  const loaded = stats.load();
  assert(loaded.ok);
  assert.strictEqual(stats.getShape('Square').recognizedSamples, 0);
  assert.strictEqual(storage.getItem(ShapeVariationStats.STORAGE_KEY), null);

  assert(stats.record('Square', sample()));
  const square = stats.getShape('Square');
  assert.strictEqual(square.recognizedSamples, 1);
  assert.strictEqual(square.size.count, 1);
  assert.strictEqual(square.rotation.defined, 1);
  assert.strictEqual(square.proportion.count, 1);
  assert.strictEqual(Object.keys(square.jointCells).length, 1);
  assert.strictEqual(timers.size(), 1);

  // Repeating the same variation increments the same sparse cell instead of growing keys.
  stats.record('Square', sample());
  const repeated = stats.getShape('Square');
  assert.strictEqual(repeated.recognizedSamples, 2);
  assert.strictEqual(Object.keys(repeated.jointCells).length, 1);
  assert.strictEqual(Object.values(repeated.jointCells)[0], 2);
  assert.strictEqual(timers.size(), 1);
  timers.runAll();
  const persisted = JSON.parse(storage.getItem(ShapeVariationStats.STORAGE_KEY));
  assert.strictEqual(persisted.version, 1);
  assert.strictEqual(persisted.Square.recognizedSamples, 2);

  const reloaded = ShapeVariationStats.create(storage);
  assert(reloaded.load().ok, 'persisted variation schema should reload cleanly');
  assert.deepStrictEqual(reloaded.getShape('Square'), stats.getShape('Square'));
}

// A geometrically round circle records undefined rotation while still occupying a joint cell.
{
  const storage = makeStorage();
  const stats = ShapeVariationStats.create(storage);
  assert(stats.load().ok);
  stats.record('Circle', sample({
    sizeCssPx: 80,
    aspectRatio: 1.02,
    rotation: {
      defined: false,
      degrees: null,
      periodDegrees: null,
      mode: 'round',
      geometricUndefined: true
    }
  }));
  const circle = stats.getShape('Circle');
  assert.strictEqual(circle.rotation.defined, 0);
  assert.strictEqual(circle.rotation.undefined, 1);
  assert.strictEqual(Object.keys(circle.jointCells).length, 1);
  assert(Object.keys(circle.jointCells)[0].includes('undefined-round'));
}

// Untrustworthy multi-zoom size is skipped without discarding rotation/proportion.
{
  const storage = makeStorage();
  const stats = ShapeVariationStats.create(storage);
  assert(stats.load().ok);
  stats.record('Triangle', sample({
    sizeMeasurable: false,
    sizeCssPx: null,
    aspectRatio: 1.4,
    triangleSideRatio: 1.2,
    rotation: {
      defined: true,
      degrees: 35,
      periodDegrees: 360,
      mode: 'triangle-apex-360',
      geometricUndefined: false
    }
  }));
  const triangle = stats.getShape('Triangle');
  assert.strictEqual(triangle.recognizedSamples, 1);
  assert.strictEqual(triangle.size.count, 0);
  assert.strictEqual(triangle.size.unavailable, 1);
  assert.strictEqual(triangle.rotation.defined, 1);
  assert.strictEqual(triangle.proportion.count, 1);
  assert.strictEqual(triangle.triangleSideRatio.count, 1);
  assert.strictEqual(Object.keys(triangle.jointCells).length, 0);
}

// Corrupt prior bytes are never silently overwritten.
{
  const original = '{broken';
  const storage = makeStorage({ [ShapeVariationStats.STORAGE_KEY]: original });
  const stats = ShapeVariationStats.create(storage);
  const loaded = stats.load();
  assert.strictEqual(loaded.ok, false);
  assert.strictEqual(loaded.blocked, true);
  assert(stats.record('Square', sample()), 'session-memory stats should continue');
  assert.strictEqual(stats.flush(), false);
  assert.strictEqual(storage.getItem(ShapeVariationStats.STORAGE_KEY), original);
}

// Write failures block repeat writes while allowing in-memory accumulation.
{
  let writes = 0;
  const storage = {
    getItem() { return null; },
    setItem() { writes++; throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' }); }
  };
  const stats = ShapeVariationStats.create(storage, { debounceMs: 0 });
  assert(stats.load().ok);
  stats.record('Square', sample());
  assert.strictEqual(stats.flush(), false);
  assert.strictEqual(writes, 1);
  stats.record('Square', sample({ sizeCssPx: 120 }));
  assert.strictEqual(stats.flush(), false);
  assert.strictEqual(writes, 1);
  assert.strictEqual(stats.getShape('Square').recognizedSamples, 2);
}

console.log('shape-variation-stats: PASS');
