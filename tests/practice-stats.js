const assert = require('assert');
const PracticeStats = require('../js/practice-stats.js');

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

function freshBins() {
  return {
    '0-30': 0,
    '30-60': 0,
    '60-90': 0,
    '90-120': 0,
    '120-150': 0,
    '150-180': 0
  };
}

// Fresh install starts honestly at zero and does not write just by loading.
{
  const storage = makeStorage();
  const timers = makeTimers();
  const stats = PracticeStats.create(storage, {
    setTimeout: timers.setTimeout,
    clearTimeout: timers.clearTimeout
  });
  const loaded = stats.load();
  assert(loaded.ok);
  assert.deepStrictEqual(stats.snapshot(), {
    version: 2,
    strokeCount: 0,
    strokeDistanceCssPx: 0,
    cornerCount: 0,
    angleBins: freshBins()
  });
  assert.strictEqual(storage.getItem(PracticeStats.STORAGE_KEY), null);

  assert.strictEqual(stats.recordStroke({ distanceCssPx: 0 }), false, 'zero-length gesture must not count');
  assert.strictEqual(stats.recordStroke({ distanceCssPx: -5 }), false, 'negative distance must not count');
  assert.strictEqual(stats.recordStroke({ distanceCssPx: 125.5, cornerAnglesDeg: [90, 45] }), true);
  assert.strictEqual(stats.getStrokeCount(), 1);
  assert.strictEqual(stats.getStrokeDistanceCssPx(), 125.5);
  assert.strictEqual(stats.getCornerCount(), 2);
  assert.deepStrictEqual(stats.getAngleBins(), {
    '0-30': 0,
    '30-60': 1,
    '60-90': 0,
    '90-120': 1,
    '120-150': 0,
    '150-180': 0
  });
  assert.strictEqual(timers.size(), 1, 'rapid updates should share one debounced write');
  assert.strictEqual(stats.recordStroke({ distanceCssPx: 74.5, cornerAnglesDeg: [150] }), true);
  assert.strictEqual(stats.getStrokeCount(), 2);
  assert.strictEqual(stats.getStrokeDistanceCssPx(), 200);
  assert.strictEqual(stats.getCornerCount(), 3);
  assert.strictEqual(timers.size(), 1);
  timers.runAll();
  assert.deepStrictEqual(JSON.parse(storage.getItem(PracticeStats.STORAGE_KEY)), {
    version: 2,
    strokeCount: 2,
    strokeDistanceCssPx: 200,
    cornerCount: 3,
    angleBins: {
      '0-30': 0,
      '30-60': 1,
      '60-90': 0,
      '90-120': 1,
      '120-150': 0,
      '150-180': 1
    }
  });
}

// Phase 4 count/distance-only data remains load-compatible after adding corners.
{
  const storage = makeStorage({
    [PracticeStats.STORAGE_KEY]: JSON.stringify({ version: 1, strokeCount: 4321, strokeDistanceCssPx: 9876.5 })
  });
  const stats = PracticeStats.create(storage);
  assert(stats.load().ok);
  assert.strictEqual(stats.getStrokeCount(), 4321);
  assert.strictEqual(stats.getStrokeDistanceCssPx(), 9876.5);
  assert.strictEqual(stats.getCornerCount(), 0);
  assert.deepStrictEqual(stats.getAngleBins(), freshBins());
}

// Corrupted prior telemetry is never silently overwritten.
{
  const original = '{not valid json';
  const storage = makeStorage({ [PracticeStats.STORAGE_KEY]: original });
  const stats = PracticeStats.create(storage);
  const loaded = stats.load();
  assert.strictEqual(loaded.ok, false);
  assert.strictEqual(loaded.blocked, true);
  assert.strictEqual(stats.recordStroke({ distanceCssPx: 50, cornerAnglesDeg: [120] }), true, 'session-memory stats can still advance');
  assert.strictEqual(stats.flush(), false, 'blocked storage must not overwrite corrupt history');
  assert.strictEqual(storage.getItem(PracticeStats.STORAGE_KEY), original);
}

// A storage write failure blocks repeated writes but never prevents in-memory use.
{
  let writes = 0;
  const storage = {
    getItem() { return null; },
    setItem() { writes++; throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' }); }
  };
  const stats = PracticeStats.create(storage, { debounceMs: 0 });
  assert(stats.load().ok);
  stats.recordStroke({ distanceCssPx: 10, cornerAnglesDeg: [30] });
  assert.strictEqual(stats.flush(), false);
  assert.strictEqual(writes, 1);
  stats.recordStroke({ distanceCssPx: 20, cornerAnglesDeg: [90, 150] });
  assert.strictEqual(stats.flush(), false);
  assert.strictEqual(writes, 1, 'persistence failure should not throw repeatedly on every stroke');
  assert.strictEqual(stats.getStrokeCount(), 2);
  assert.strictEqual(stats.getStrokeDistanceCssPx(), 30);
  assert.strictEqual(stats.getCornerCount(), 3);
}

// Stored corner totals and angle bins must agree.
{
  const storage = makeStorage({
    [PracticeStats.STORAGE_KEY]: JSON.stringify({
      version: 2,
      strokeCount: 1,
      strokeDistanceCssPx: 10,
      cornerCount: 2,
      angleBins: {
        '0-30': 0,
        '30-60': 0,
        '60-90': 0,
        '90-120': 1,
        '120-150': 0,
        '150-180': 0
      }
    })
  });
  const stats = PracticeStats.create(storage);
  const loaded = stats.load();
  assert.strictEqual(loaded.ok, false);
  assert.strictEqual(loaded.blocked, true);
}

console.log('practice-stats: PASS');
