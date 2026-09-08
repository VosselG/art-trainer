(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PracticeStats = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STORAGE_KEY = 'art-trainer-practice-stats';
  const STORAGE_VERSION = 1;
  const DEFAULT_DEBOUNCE_MS = 1500;

  function freshStats() {
    return {
      version: STORAGE_VERSION,
      strokeCount: 0,
      strokeDistanceCssPx: 0
    };
  }

  function finiteNonNegative(value) {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0;
  }

  function normalizeParsed(parsed) {
    if (!parsed || typeof parsed !== 'object' || parsed.version !== STORAGE_VERSION) {
      return { ok: false, stats: freshStats(), error: 'Unsupported practice-stats format.' };
    }
    if (!Number.isInteger(parsed.strokeCount) || parsed.strokeCount < 0) {
      return { ok: false, stats: freshStats(), error: 'Invalid lifetime stroke count.' };
    }

    // Phase 4A count-only data is valid v1 input. Phase 4B extends the same
    // schema by treating a missing distance field as an honest zero baseline.
    const distance = parsed.strokeDistanceCssPx === undefined ? 0 : parsed.strokeDistanceCssPx;
    if (!finiteNonNegative(distance)) {
      return { ok: false, stats: freshStats(), error: 'Invalid lifetime stroke distance.' };
    }

    return {
      ok: true,
      stats: {
        version: STORAGE_VERSION,
        strokeCount: parsed.strokeCount,
        strokeDistanceCssPx: distance
      },
      error: null
    };
  }

  function create(storage, options = {}) {
    if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') {
      throw new Error('PracticeStats requires a localStorage-compatible object.');
    }

    const debounceMs = Number.isFinite(options.debounceMs) && options.debounceMs >= 0
      ? options.debounceMs
      : DEFAULT_DEBOUNCE_MS;
    const schedule = typeof options.setTimeout === 'function'
      ? options.setTimeout
      : (typeof setTimeout === 'function' ? setTimeout : null);
    const cancel = typeof options.clearTimeout === 'function'
      ? options.clearTimeout
      : (typeof clearTimeout === 'function' ? clearTimeout : null);
    const onError = typeof options.onError === 'function' ? options.onError : null;

    let stats = freshStats();
    let loaded = false;
    let dirty = false;
    let writeTimer = null;
    let persistenceBlocked = false;
    let lastError = null;

    function cancelScheduledFlush() {
      if (writeTimer !== null && cancel) cancel(writeTimer);
      writeTimer = null;
    }

    function load() {
      cancelScheduledFlush();
      dirty = false;
      persistenceBlocked = false;
      lastError = null;

      let raw;
      try {
        raw = storage.getItem(STORAGE_KEY);
      } catch (error) {
        loaded = true;
        persistenceBlocked = true;
        lastError = error;
        stats = freshStats();
        return { ok: false, stats: snapshot(), blocked: true, error };
      }

      if (typeof raw !== 'string' || raw.length === 0) {
        stats = freshStats();
        loaded = true;
        return { ok: true, stats: snapshot(), blocked: false, error: null };
      }

      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch (error) {
        loaded = true;
        persistenceBlocked = true;
        lastError = error;
        stats = freshStats();
        return { ok: false, stats: snapshot(), blocked: true, error };
      }

      const normalized = normalizeParsed(parsed);
      if (!normalized.ok) {
        loaded = true;
        persistenceBlocked = true;
        lastError = new Error(normalized.error);
        stats = freshStats();
        return { ok: false, stats: snapshot(), blocked: true, error: lastError };
      }

      stats = normalized.stats;
      loaded = true;
      return { ok: true, stats: snapshot(), blocked: false, error: null };
    }

    function snapshot() {
      return {
        version: STORAGE_VERSION,
        strokeCount: stats.strokeCount,
        strokeDistanceCssPx: stats.strokeDistanceCssPx
      };
    }

    function scheduleFlush() {
      if (!loaded || !dirty || persistenceBlocked || !schedule) return false;
      if (writeTimer !== null) return true;
      writeTimer = schedule(() => {
        writeTimer = null;
        flush();
      }, debounceMs);
      return true;
    }

    function flush() {
      cancelScheduledFlush();
      if (!loaded || !dirty) return true;
      if (persistenceBlocked) return false;

      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(snapshot()));
        dirty = false;
        lastError = null;
        return true;
      } catch (error) {
        persistenceBlocked = true;
        lastError = error;
        if (onError) onError(error);
        return false;
      }
    }

    function recordStroke(event = {}) {
      if (!loaded) throw new Error('PracticeStats.load() must run before recording telemetry.');
      const distanceCssPx = Number(event.distanceCssPx);
      if (!Number.isFinite(distanceCssPx) || distanceCssPx <= 0) return false;

      stats.strokeCount += 1;
      stats.strokeDistanceCssPx += distanceCssPx;
      dirty = true;
      scheduleFlush();
      return true;
    }

    function state() {
      return {
        loaded,
        dirty,
        persistenceBlocked,
        lastError,
        flushScheduled: writeTimer !== null
      };
    }

    return {
      load,
      recordStroke,
      flush,
      scheduleFlush,
      snapshot,
      state,
      getStrokeCount: () => stats.strokeCount,
      getStrokeDistanceCssPx: () => stats.strokeDistanceCssPx
    };
  }

  return {
    STORAGE_KEY,
    STORAGE_VERSION,
    DEFAULT_DEBOUNCE_MS,
    normalizeParsed,
    create
  };
});
