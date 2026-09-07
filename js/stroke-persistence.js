(function (root, factory) {
  const dependency = root && root.StrokeStore
    ? root.StrokeStore
    : (typeof module === 'object' && module.exports ? require('./stroke-store.js') : null);
  const api = factory(dependency);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.StrokePersistence = api;
})(typeof self !== 'undefined' ? self : this, function (StrokeStore) {
  'use strict';

  if (!StrokeStore) throw new Error('StrokePersistence requires StrokeStore.');

  const ROOT_KEY = 'art-trainer-strokes';
  const CHUNK_PREFIX = 'art-trainer-strokes:v3:chunk:';
  const STORAGE_VERSION = 3;
  const DEFAULT_CHUNK_SIZE = 256;
  const MIN_CHUNK_SIZE = 32;
  const MAX_CHUNK_SIZE = 2048;

  function chunkKey(index) {
    return `${CHUNK_PREFIX}${index}`;
  }

  function isInt(value) {
    return Number.isInteger(value) && value >= 0;
  }

  function validManifest(value) {
    if (!value || typeof value !== 'object' || value.version !== STORAGE_VERSION) return false;
    if (value.format !== 'chunked') return false;
    if (!isInt(value.strokeCount) || !isInt(value.chunkCount) || !isInt(value.tailCount)) return false;
    if (!Number.isInteger(value.chunkSize) || value.chunkSize < MIN_CHUNK_SIZE || value.chunkSize > MAX_CHUNK_SIZE) return false;
    const expectedChunks = value.strokeCount === 0 ? 0 : Math.ceil(value.strokeCount / value.chunkSize);
    if (value.chunkCount !== expectedChunks) return false;
    const expectedTail = value.strokeCount === 0 ? 0 : ((value.strokeCount - 1) % value.chunkSize) + 1;
    return value.tailCount === expectedTail;
  }

  function makeManifest(strokeCount, chunkSize) {
    const chunkCount = strokeCount === 0 ? 0 : Math.ceil(strokeCount / chunkSize);
    const tailCount = strokeCount === 0 ? 0 : ((strokeCount - 1) % chunkSize) + 1;
    return {
      version: STORAGE_VERSION,
      format: 'chunked',
      strokeCount,
      chunkCount,
      chunkSize,
      tailCount
    };
  }

  function serializeChunk(index, strokes, start, end) {
    const out = [];
    for (let i = start; i < end; i++) {
      const serialized = StrokeStore.serializeStroke(strokes[i]);
      if (!serialized) throw new Error(`Cannot serialize stroke ${i}.`);
      out.push(serialized);
    }
    return { version: STORAGE_VERSION, index, strokes: out };
  }

  function parseChunk(text, expectedIndex) {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (error) {
      return { ok: false, error: `Chunk ${expectedIndex} is not valid JSON.` };
    }
    if (!parsed || typeof parsed !== 'object' || parsed.version !== STORAGE_VERSION || parsed.index !== expectedIndex || !Array.isArray(parsed.strokes)) {
      return { ok: false, error: `Chunk ${expectedIndex} has an unsupported format.` };
    }
    return { ok: true, parsed };
  }

  function listChunkKeys(storage) {
    const keys = [];
    if (!storage || typeof storage.length !== 'number' || typeof storage.key !== 'function') return keys;
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (typeof key === 'string' && key.startsWith(CHUNK_PREFIX)) keys.push(key);
    }
    return keys;
  }

  function removeKeys(storage, keys) {
    if (!storage || typeof storage.removeItem !== 'function') return;
    for (const key of keys) {
      try { storage.removeItem(key); } catch (_) {}
    }
  }

  function loadV3(storage, manifest) {
    const strokes = [];
    let remaining = manifest.strokeCount;

    for (let index = 0; index < manifest.chunkCount; index++) {
      const raw = storage.getItem(chunkKey(index));
      if (typeof raw !== 'string') {
        return { ok: false, sourceVersion: STORAGE_VERSION, strokes: [], skipped: 0, error: `Missing saved drawing chunk ${index}.` };
      }
      const chunkResult = parseChunk(raw, index);
      if (!chunkResult.ok) {
        return { ok: false, sourceVersion: STORAGE_VERSION, strokes: [], skipped: 0, error: chunkResult.error };
      }

      const take = Math.min(remaining, manifest.chunkSize);
      if (chunkResult.parsed.strokes.length < take) {
        return { ok: false, sourceVersion: STORAGE_VERSION, strokes: [], skipped: 0, error: `Saved drawing chunk ${index} is incomplete.` };
      }

      for (let i = 0; i < take; i++) {
        const stroke = StrokeStore.normalizeV2Stroke(chunkResult.parsed.strokes[i]);
        if (!stroke) {
          return { ok: false, sourceVersion: STORAGE_VERSION, strokes: [], skipped: 0, error: `Saved drawing chunk ${index} contains malformed stroke data.` };
        }
        strokes.push(stroke);
      }
      remaining -= take;
    }

    if (remaining !== 0 || strokes.length !== manifest.strokeCount) {
      return { ok: false, sourceVersion: STORAGE_VERSION, strokes: [], skipped: 0, error: 'Saved drawing manifest does not match its chunks.' };
    }

    return { ok: true, sourceVersion: STORAGE_VERSION, strokes, skipped: 0, error: null };
  }

  function create(storage, options = {}) {
    if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') {
      throw new Error('StrokePersistence requires a localStorage-compatible object.');
    }

    const configuredChunkSize = Number.isInteger(options.chunkSize) ? options.chunkSize : DEFAULT_CHUNK_SIZE;
    const chunkSize = Math.max(MIN_CHUNK_SIZE, Math.min(MAX_CHUNK_SIZE, configuredChunkSize));
    let sourceVersion = null;
    let savedStrokeCount = 0;
    let activeChunkSize = chunkSize;
    let loaded = false;

    function load() {
      const raw = storage.getItem(ROOT_KEY);
      if (typeof raw !== 'string' || raw.length === 0) {
        sourceVersion = null;
        savedStrokeCount = 0;
        activeChunkSize = chunkSize;
        loaded = true;
        return { ok: true, sourceVersion: null, strokes: [], skipped: 0, error: null };
      }

      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch (error) {
        return { ok: false, sourceVersion: null, strokes: [], skipped: 0, error: error && error.message ? error.message : String(error) };
      }

      if (parsed && parsed.version === STORAGE_VERSION) {
        if (!validManifest(parsed)) {
          return { ok: false, sourceVersion: STORAGE_VERSION, strokes: [], skipped: 0, error: 'Invalid v3 drawing manifest.' };
        }
        const result = loadV3(storage, parsed);
        if (!result.ok) return result;
        sourceVersion = STORAGE_VERSION;
        savedStrokeCount = parsed.strokeCount;
        activeChunkSize = parsed.chunkSize;
        loaded = true;
        return result;
      }

      const result = StrokeStore.loadFromParsed(parsed);
      if (!result.ok) return result;
      sourceVersion = result.sourceVersion;
      savedStrokeCount = result.strokes.length;
      activeChunkSize = chunkSize;
      loaded = true;
      return result;
    }

    function validateWrittenChunk(index, expectedCount) {
      const raw = storage.getItem(chunkKey(index));
      if (typeof raw !== 'string') return false;
      const parsed = parseChunk(raw, index);
      return parsed.ok && parsed.parsed.strokes.length === expectedCount;
    }

    function migrateToV3(strokes, completedCount) {
      // The root legacy value remains untouched until every chunk has been
      // successfully written and minimally validated. Abandoned v3 chunks are
      // safe to delete because a legacy/v2 root never references them.
      const staleKeys = listChunkKeys(storage);
      removeKeys(storage, staleKeys);
      const written = [];
      try {
        const manifest = makeManifest(completedCount, activeChunkSize);
        for (let index = 0; index < manifest.chunkCount; index++) {
          const start = index * activeChunkSize;
          const end = Math.min(completedCount, start + activeChunkSize);
          const payload = serializeChunk(index, strokes, start, end);
          storage.setItem(chunkKey(index), JSON.stringify(payload));
          written.push(chunkKey(index));
          if (!validateWrittenChunk(index, end - start)) throw new Error(`Failed to validate migrated chunk ${index}.`);
        }
        storage.setItem(ROOT_KEY, JSON.stringify(manifest));
        sourceVersion = STORAGE_VERSION;
        savedStrokeCount = completedCount;
        return { ok: true, migrated: true, savedStrokeCount, manifest };
      } catch (error) {
        removeKeys(storage, written);
        return { ok: false, migrated: false, savedStrokeCount, error };
      }
    }

    function appendV3(strokes, completedCount) {
      if (completedCount < savedStrokeCount) {
        return { ok: false, savedStrokeCount, error: new Error('Drawing history shrank unexpectedly; use clear() for destructive changes.') };
      }
      if (completedCount === savedStrokeCount) {
        return { ok: true, migrated: false, savedStrokeCount, manifest: makeManifest(savedStrokeCount, activeChunkSize), wroteNothing: true };
      }

      const previousManifestRaw = storage.getItem(ROOT_KEY);
      let previousManifest;
      try { previousManifest = JSON.parse(previousManifestRaw); } catch (_) { previousManifest = null; }
      if (!validManifest(previousManifest)) {
        return { ok: false, savedStrokeCount, error: new Error('Current v3 manifest is missing or invalid.') };
      }

      const firstChangedIndex = Math.floor(savedStrokeCount / activeChunkSize);
      const startChunk = savedStrokeCount % activeChunkSize === 0 ? firstChangedIndex : Math.max(0, firstChangedIndex);
      const newManifest = makeManifest(completedCount, activeChunkSize);

      try {
        for (let index = startChunk; index < newManifest.chunkCount; index++) {
          const start = index * activeChunkSize;
          const end = Math.min(completedCount, start + activeChunkSize);
          const payload = serializeChunk(index, strokes, start, end);
          storage.setItem(chunkKey(index), JSON.stringify(payload));
        }
        // Manifest last = commit point. If this write fails, the old manifest
        // still exposes only the previously committed stroke count.
        storage.setItem(ROOT_KEY, JSON.stringify(newManifest));
        savedStrokeCount = completedCount;
        return { ok: true, migrated: false, savedStrokeCount, manifest: newManifest };
      } catch (error) {
        return { ok: false, migrated: false, savedStrokeCount, error };
      }
    }

    function save(strokes, completedCount) {
      if (!loaded) throw new Error('StrokePersistence.load() must be called before save().');
      if (!Array.isArray(strokes)) return { ok: false, savedStrokeCount, error: new Error('Invalid stroke list.') };
      const count = Math.max(0, Math.min(strokes.length, Number.isInteger(completedCount) ? completedCount : strokes.length));
      if (sourceVersion !== STORAGE_VERSION) return migrateToV3(strokes, count);
      return appendV3(strokes, count);
    }

    function clear() {
      // Clear is allowed even after a quota failure because removals free quota.
      const keys = listChunkKeys(storage);
      removeKeys(storage, keys);
      const emptyManifest = makeManifest(0, activeChunkSize);
      try {
        storage.setItem(ROOT_KEY, JSON.stringify(emptyManifest));
      } catch (error) {
        // If even the tiny empty manifest cannot be committed, removing the root
        // still makes the next load safely empty rather than reviving old data.
        if (typeof storage.removeItem === 'function') {
          try { storage.removeItem(ROOT_KEY); } catch (_) {}
        }
        sourceVersion = STORAGE_VERSION;
        savedStrokeCount = 0;
        loaded = true;
        return { ok: false, error };
      }
      sourceVersion = STORAGE_VERSION;
      savedStrokeCount = 0;
      loaded = true;
      return { ok: true, manifest: emptyManifest };
    }

    function state() {
      return { sourceVersion, savedStrokeCount, chunkSize: activeChunkSize };
    }

    return { load, save, clear, state };
  }

  return {
    ROOT_KEY,
    CHUNK_PREFIX,
    STORAGE_VERSION,
    DEFAULT_CHUNK_SIZE,
    validManifest,
    makeManifest,
    parseChunk,
    create
  };
});
