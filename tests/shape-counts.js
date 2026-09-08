const assert = require('assert');
const ShapeCounts = require('../js/shape-counts.js');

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
  let next = 1; const pending = new Map();
  return {
    setTimeout(fn) { const id = next++; pending.set(id, fn); return id; },
    clearTimeout(id) { pending.delete(id); },
    runAll() { const jobs = [...pending.values()]; pending.clear(); jobs.forEach(fn => fn()); },
    size() { return pending.size; }
  };
}

// Exact legacy key/shape values load unchanged.
{
  const storage = makeStorage({ [ShapeCounts.STORAGE_KEY]: JSON.stringify({ Triangle: 12, Square: 34, Circle: 56 }) });
  const timers = makeTimers();
  const store = ShapeCounts.create(storage, { setTimeout: timers.setTimeout, clearTimeout: timers.clearTimeout });
  assert(store.load().ok);
  assert.deepStrictEqual(store.snapshot(), { Triangle: 12, Square: 34, Circle: 56 });

  // A pending old write must be cancelled by explicit reset.
  store.record('Triangle');
  assert.strictEqual(timers.size(), 1);
  assert(store.resetShape('Triangle').ok);
  assert.strictEqual(timers.size(), 0);
  timers.runAll();
  assert.deepStrictEqual(JSON.parse(storage.getItem(ShapeCounts.STORAGE_KEY)), { Triangle: 0, Square: 34, Circle: 56 });
  assert.deepStrictEqual(store.snapshot(), { Triangle: 0, Square: 34, Circle: 56 });

  assert(store.resetShape('Square').ok);
  assert.deepStrictEqual(store.snapshot(), { Triangle: 0, Square: 0, Circle: 56 });
  assert(store.resetShape('Circle').ok);
  assert.deepStrictEqual(store.snapshot(), { Triangle: 0, Square: 0, Circle: 0 });
}

// Master reset clears all counters.
{
  const storage = makeStorage({ [ShapeCounts.STORAGE_KEY]: JSON.stringify({ Triangle: 8, Square: 9, Circle: 10 }) });
  const store = ShapeCounts.create(storage); store.load();
  assert(store.resetAll().ok);
  assert.deepStrictEqual(store.snapshot(), { Triangle: 0, Square: 0, Circle: 0 });
}

// Normal corruption is preserved; an explicit reset is an intentional recovery path.
{
  const original = '{broken';
  const storage = makeStorage({ [ShapeCounts.STORAGE_KEY]: original });
  const store = ShapeCounts.create(storage);
  const loaded = store.load();
  assert.strictEqual(loaded.ok, false);
  assert.strictEqual(store.flush(), true, 'no dirty automatic write should occur');
  assert.strictEqual(storage.getItem(ShapeCounts.STORAGE_KEY), original);
  assert(store.resetAll().ok);
  assert.deepStrictEqual(JSON.parse(storage.getItem(ShapeCounts.STORAGE_KEY)), { Triangle: 0, Square: 0, Circle: 0 });
  assert.strictEqual(store.state().persistenceBlocked, false);
}

console.log('shape-counts: PASS');
