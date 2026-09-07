const assert = require('assert');
const Store = require('../js/stroke-store.js');
const Persistence = require('../js/stroke-persistence.js');

console.log('=== STROKE PERSISTENCE V3 ===');

class MemoryStorage {
  constructor(entries = []) {
    this.map = new Map(entries);
    this.failPredicate = null;
    this.writes = [];
  }
  get length() { return this.map.size; }
  key(i) { return Array.from(this.map.keys())[i] ?? null; }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) {
    if (this.failPredicate && this.failPredicate(k, String(v))) {
      const err = new Error('quota');
      err.name = 'QuotaExceededError';
      throw err;
    }
    this.map.set(k, String(v));
    this.writes.push(k);
  }
  removeItem(k) { this.map.delete(k); }
}

function stroke(i) {
  const x = i * 10;
  return {
    width: 5,
    color: '#fff',
    coords: [x, 0, x + 5, 5],
    minX: x - 2.5,
    minY: -2.5,
    maxX: x + 7.5,
    maxY: 7.5
  };
}

function legacyJSON(count) {
  return JSON.stringify(Array.from({ length: count }, (_, i) => ({
    width: 5,
    color: '#fff',
    points: [{ x: i * 10, y: 0 }, { x: i * 10 + 5, y: 5 }]
  })));
}

// Load-only legacy compatibility: opening must not rewrite storage.
{
  const raw = legacyJSON(3);
  const storage = new MemoryStorage([[Persistence.ROOT_KEY, raw]]);
  const p = Persistence.create(storage, { chunkSize: 32 });
  const loaded = p.load();
  assert(loaded.ok);
  assert.strictEqual(loaded.sourceVersion, 1);
  assert.strictEqual(loaded.strokes.length, 3);
  assert.strictEqual(storage.getItem(Persistence.ROOT_KEY), raw);
  console.log('PASS legacy load is read-only');
}

// Compact v2 also remains read-compatible and migrates safely after a real change.
{
  const v2Strokes = Array.from({ length: 4 }, (_, i) => Store.serializeStroke(stroke(i)));
  const raw = JSON.stringify({ version: 2, strokes: v2Strokes });
  const storage = new MemoryStorage([[Persistence.ROOT_KEY, raw]]);
  const p = Persistence.create(storage, { chunkSize: 32 });
  const loaded = p.load();
  assert(loaded.ok);
  assert.strictEqual(loaded.sourceVersion, 2);
  assert.strictEqual(storage.getItem(Persistence.ROOT_KEY), raw);
  loaded.strokes.push(stroke(4));
  assert(p.save(loaded.strokes, 5).ok);
  assert.strictEqual(JSON.parse(storage.getItem(Persistence.ROOT_KEY)).version, 3);
  assert.strictEqual(Persistence.create(storage).load().strokes.length, 5);
  console.log('PASS v2 -> v3 safe migration');
}

// Safe migration: chunks first, manifest last, round-trip exact geometry.
{
  const raw = legacyJSON(40);
  const storage = new MemoryStorage([[Persistence.ROOT_KEY, raw]]);
  const p = Persistence.create(storage, { chunkSize: 32 });
  const loaded = p.load();
  loaded.strokes.push(stroke(40));
  const result = p.save(loaded.strokes, 41);
  assert(result.ok && result.migrated);
  const manifest = JSON.parse(storage.getItem(Persistence.ROOT_KEY));
  assert.strictEqual(manifest.version, 3);
  assert.strictEqual(manifest.strokeCount, 41);
  assert.strictEqual(manifest.chunkCount, 2);
  assert.strictEqual(JSON.parse(storage.getItem(`${Persistence.CHUNK_PREFIX}0`)).strokes.length, 32);
  assert.strictEqual(JSON.parse(storage.getItem(`${Persistence.CHUNK_PREFIX}1`)).strokes.length, 9);

  const p2 = Persistence.create(storage);
  const loaded2 = p2.load();
  assert(loaded2.ok);
  assert.strictEqual(loaded2.sourceVersion, 3);
  assert.strictEqual(loaded2.strokes.length, 41);
  assert.deepStrictEqual(loaded2.strokes[40].coords, stroke(40).coords);
  console.log('PASS v1 -> v3 migration + reload');
}

// Incremental append rewrites only the tail/new chunk plus the tiny manifest.
{
  const storage = new MemoryStorage();
  const p = Persistence.create(storage, { chunkSize: 32 });
  let loaded = p.load();
  const strokes = Array.from({ length: 40 }, (_, i) => stroke(i));
  assert(p.save(strokes, 40).ok);

  const chunk0Before = storage.getItem(`${Persistence.CHUNK_PREFIX}0`);
  const chunk1Before = storage.getItem(`${Persistence.CHUNK_PREFIX}1`);
  storage.writes.length = 0;
  strokes.push(stroke(40));
  assert(p.save(strokes, 41).ok);
  assert.deepStrictEqual(storage.writes, [`${Persistence.CHUNK_PREFIX}1`, Persistence.ROOT_KEY], 'one-stroke append should write only tail chunk + manifest');
  assert.strictEqual(storage.getItem(`${Persistence.CHUNK_PREFIX}0`), chunk0Before, 'sealed chunk must remain byte-identical');
  assert.notStrictEqual(storage.getItem(`${Persistence.CHUNK_PREFIX}1`), chunk1Before, 'tail chunk should be updated');
  assert.strictEqual(JSON.parse(storage.getItem(Persistence.ROOT_KEY)).strokeCount, 41);
  console.log('PASS append updates only tail + manifest');
}

// Crash simulation: tail contains extra uncommitted strokes, old manifest wins.
{
  const storage = new MemoryStorage();
  const p = Persistence.create(storage, { chunkSize: 32 });
  p.load();
  const strokes = Array.from({ length: 5 }, (_, i) => stroke(i));
  assert(p.save(strokes, 5).ok);
  const oldManifest = storage.getItem(Persistence.ROOT_KEY);
  const tail = JSON.parse(storage.getItem(`${Persistence.CHUNK_PREFIX}0`));
  tail.strokes.push(Store.serializeStroke(stroke(99)));
  storage.setItem(`${Persistence.CHUNK_PREFIX}0`, JSON.stringify(tail));
  storage.setItem(Persistence.ROOT_KEY, oldManifest);

  const reloaded = Persistence.create(storage).load();
  assert(reloaded.ok);
  assert.strictEqual(reloaded.strokes.length, 5, 'manifest committed count must ignore extra tail records');
  console.log('PASS manifest-last crash recovery ignores uncommitted tail');
}

// Missing committed chunk is rejected instead of silently overwriting data.
{
  const storage = new MemoryStorage();
  const p = Persistence.create(storage, { chunkSize: 32 });
  p.load();
  const strokes = Array.from({ length: 40 }, (_, i) => stroke(i));
  assert(p.save(strokes, 40).ok);
  storage.removeItem(`${Persistence.CHUNK_PREFIX}1`);
  const loaded = Persistence.create(storage).load();
  assert.strictEqual(loaded.ok, false);
  assert(/Missing saved drawing chunk/.test(loaded.error));
  console.log('PASS missing committed chunk rejected safely');
}

// Quota failure during legacy migration must leave the original root untouched.
{
  const raw = legacyJSON(40);
  const storage = new MemoryStorage([[Persistence.ROOT_KEY, raw]]);
  const p = Persistence.create(storage, { chunkSize: 32 });
  const loaded = p.load();
  loaded.strokes.push(stroke(40));
  storage.failPredicate = key => key === `${Persistence.CHUNK_PREFIX}1`;
  const result = p.save(loaded.strokes, 41);
  assert.strictEqual(result.ok, false);
  assert.strictEqual(storage.getItem(Persistence.ROOT_KEY), raw, 'legacy root must remain the only committed copy');
  assert.strictEqual(storage.getItem(`${Persistence.CHUNK_PREFIX}0`), null, 'partial migration chunks should be cleaned');
  console.log('PASS migration quota failure preserves legacy root');
}

// Quota failure on manifest after an updated tail is safe: old manifest count wins.
{
  const storage = new MemoryStorage();
  const p = Persistence.create(storage, { chunkSize: 32 });
  p.load();
  const strokes = Array.from({ length: 5 }, (_, i) => stroke(i));
  assert(p.save(strokes, 5).ok);
  const oldManifest = storage.getItem(Persistence.ROOT_KEY);
  strokes.push(stroke(5));
  storage.failPredicate = key => key === Persistence.ROOT_KEY;
  const failed = p.save(strokes, 6);
  assert.strictEqual(failed.ok, false);
  assert.strictEqual(storage.getItem(Persistence.ROOT_KEY), oldManifest);
  storage.failPredicate = null;
  const loaded = Persistence.create(storage).load();
  assert(loaded.ok);
  assert.strictEqual(loaded.strokes.length, 5);
  console.log('PASS manifest quota failure leaves prior commit readable');
}

// Clear removes every v3 chunk and writes an empty manifest even after errors.
{
  const storage = new MemoryStorage();
  const p = Persistence.create(storage, { chunkSize: 32 });
  p.load();
  const strokes = Array.from({ length: 70 }, (_, i) => stroke(i));
  assert(p.save(strokes, 70).ok);
  storage.setItem(`${Persistence.CHUNK_PREFIX}999`, '{}'); // abandoned partial key
  const cleared = p.clear();
  assert(cleared.ok);
  const manifest = JSON.parse(storage.getItem(Persistence.ROOT_KEY));
  assert.strictEqual(manifest.strokeCount, 0);
  assert.strictEqual(manifest.chunkCount, 0);
  assert.strictEqual(Array.from(storage.map.keys()).filter(k => k.startsWith(Persistence.CHUNK_PREFIX)).length, 0);
  console.log('PASS clear removes referenced + abandoned v3 chunks');
}

console.log('All stroke persistence v3 tests passed.');
