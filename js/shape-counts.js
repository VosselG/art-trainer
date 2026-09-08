(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ShapeCounts = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STORAGE_KEY = 'art-trainer-shape-counts';
  const DEFAULT_DEBOUNCE_MS = 250;
  const SHAPES = Object.freeze(['Triangle', 'Square', 'Circle']);

  function freshCounts() { return { Triangle: 0, Square: 0, Circle: 0 }; }
  function cloneCounts(source) { return { Triangle: source.Triangle, Square: source.Square, Circle: source.Circle }; }

  function normalizeParsed(parsed) {
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, counts: freshCounts(), error: 'Unsupported shape-count format.' };
    }
    const counts = freshCounts();
    for (const shape of SHAPES) {
      if (!Number.isInteger(parsed[shape]) || parsed[shape] < 0) {
        return { ok: false, counts: freshCounts(), error: `Invalid ${shape} count.` };
      }
      counts[shape] = parsed[shape];
    }
    return { ok: true, counts, error: null };
  }

  function create(storage, options = {}) {
    if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') {
      throw new Error('ShapeCounts requires a localStorage-compatible object.');
    }
    const debounceMs = Number.isFinite(options.debounceMs) && options.debounceMs >= 0 ? options.debounceMs : DEFAULT_DEBOUNCE_MS;
    const schedule = typeof options.setTimeout === 'function' ? options.setTimeout : (typeof setTimeout === 'function' ? setTimeout : null);
    const cancel = typeof options.clearTimeout === 'function' ? options.clearTimeout : (typeof clearTimeout === 'function' ? clearTimeout : null);
    const onError = typeof options.onError === 'function' ? options.onError : null;

    let counts = freshCounts();
    let loaded = false;
    let dirty = false;
    let persistenceBlocked = false;
    let lastError = null;
    let writeTimer = null;

    function cancelScheduledFlush() {
      if (writeTimer !== null && cancel) cancel(writeTimer);
      writeTimer = null;
    }
    function snapshot() { return cloneCounts(counts); }

    function load() {
      cancelScheduledFlush();
      dirty = false;
      persistenceBlocked = false;
      lastError = null;
      let raw;
      try { raw = storage.getItem(STORAGE_KEY); }
      catch (error) {
        loaded = true; persistenceBlocked = true; lastError = error; counts = freshCounts();
        return { ok: false, counts: snapshot(), blocked: true, error };
      }
      if (typeof raw !== 'string' || raw.length === 0) {
        counts = freshCounts(); loaded = true;
        return { ok: true, counts: snapshot(), blocked: false, error: null };
      }
      let parsed;
      try { parsed = JSON.parse(raw); }
      catch (error) {
        loaded = true; persistenceBlocked = true; lastError = error; counts = freshCounts();
        return { ok: false, counts: snapshot(), blocked: true, error };
      }
      const normalized = normalizeParsed(parsed);
      if (!normalized.ok) {
        loaded = true; persistenceBlocked = true; lastError = new Error(normalized.error); counts = freshCounts();
        return { ok: false, counts: snapshot(), blocked: true, error: lastError };
      }
      counts = normalized.counts; loaded = true;
      return { ok: true, counts: snapshot(), blocked: false, error: null };
    }

    function scheduleFlush() {
      if (!loaded || !dirty || persistenceBlocked || !schedule) return false;
      if (writeTimer !== null) return true;
      writeTimer = schedule(() => { writeTimer = null; flush(); }, debounceMs);
      return true;
    }

    function flush() {
      cancelScheduledFlush();
      if (!loaded || !dirty) return true;
      if (persistenceBlocked) return false;
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(snapshot()));
        dirty = false; lastError = null; return true;
      } catch (error) {
        persistenceBlocked = true; lastError = error; if (onError) onError(error); return false;
      }
    }

    function explicitWrite() {
      cancelScheduledFlush();
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(snapshot()));
        dirty = false; persistenceBlocked = false; lastError = null;
        return { ok: true };
      } catch (error) {
        dirty = true; persistenceBlocked = true; lastError = error; if (onError) onError(error);
        return { ok: false, error };
      }
    }

    function record(shapeName) {
      if (!loaded) throw new Error('ShapeCounts.load() must run before recording.');
      if (!SHAPES.includes(shapeName)) return false;
      counts[shapeName] += 1;
      dirty = true;
      scheduleFlush();
      return true;
    }

    function resetShape(shapeName) {
      if (!loaded || !SHAPES.includes(shapeName)) return { ok: false, error: new Error('Unknown shape.') };
      cancelScheduledFlush();
      counts[shapeName] = 0;
      dirty = true;
      return explicitWrite();
    }

    function resetAll() {
      if (!loaded) return { ok: false, error: new Error('ShapeCounts is not loaded.') };
      cancelScheduledFlush();
      counts = freshCounts();
      dirty = true;
      return explicitWrite();
    }

    function state() { return { loaded, dirty, persistenceBlocked, lastError, flushScheduled: writeTimer !== null }; }
    return { load, record, get: shape => SHAPES.includes(shape) ? counts[shape] : 0, snapshot, resetShape, resetAll, flush, scheduleFlush, state };
  }

  return { STORAGE_KEY, DEFAULT_DEBOUNCE_MS, SHAPES, freshCounts, normalizeParsed, create };
});
