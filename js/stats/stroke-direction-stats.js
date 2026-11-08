(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.StrokeDirectionStats = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STORAGE_KEY = 'art-trainer-stroke-direction-stats';
  const STORAGE_VERSION = 1;
  const DEFAULT_DEBOUNCE_MS = 1500;

  function freshStats() {
    return { version: STORAGE_VERSION, runCount: 0, straightDistanceCssPx: 0, countBins: {}, distanceBins: {} };
  }

  function isPlainObject(value) { return !!value && typeof value === 'object' && !Array.isArray(value); }
  function finiteNonNegative(value) { return typeof value === 'number' && Number.isFinite(value) && value >= 0; }

  function cloneCountBins(source) {
    if (!isPlainObject(source)) return null;
    const out = {};
    for (const [key, value] of Object.entries(source)) {
      const bin = Number(key);
      if (!Number.isInteger(bin) || bin < 0 || bin > 71 || !Number.isInteger(value) || value < 0) return null;
      if (value > 0) out[String(bin)] = value;
    }
    return out;
  }

  function cloneDistanceBins(source) {
    if (!isPlainObject(source)) return null;
    const out = {};
    for (const [key, value] of Object.entries(source)) {
      const bin = Number(key);
      if (!Number.isInteger(bin) || bin < 0 || bin > 71 || !finiteNonNegative(value)) return null;
      if (value > 0) out[String(bin)] = value;
    }
    return out;
  }

  function normalizeParsed(parsed) {
    if (!isPlainObject(parsed) || parsed.version !== STORAGE_VERSION) {
      return { ok: false, stats: freshStats(), error: 'Unsupported stroke-direction format.' };
    }
    if (!Number.isInteger(parsed.runCount) || parsed.runCount < 0 || !finiteNonNegative(parsed.straightDistanceCssPx)) {
      return { ok: false, stats: freshStats(), error: 'Invalid stroke-direction totals.' };
    }
    const countBins = cloneCountBins(parsed.countBins);
    const distanceBins = cloneDistanceBins(parsed.distanceBins);
    if (countBins === null || distanceBins === null) {
      return { ok: false, stats: freshStats(), error: 'Invalid stroke-direction histogram.' };
    }
    const countTotal = Object.values(countBins).reduce((sum, value) => sum + value, 0);
    const distanceTotal = Object.values(distanceBins).reduce((sum, value) => sum + value, 0);
    const tolerance = Math.max(1e-6, parsed.straightDistanceCssPx * 1e-9);
    if (countTotal !== parsed.runCount || Math.abs(distanceTotal - parsed.straightDistanceCssPx) > tolerance) {
      return { ok: false, stats: freshStats(), error: 'Stroke-direction bins do not match totals.' };
    }
    return {
      ok: true,
      stats: {
        version: STORAGE_VERSION,
        runCount: parsed.runCount,
        straightDistanceCssPx: parsed.straightDistanceCssPx,
        countBins,
        distanceBins
      },
      error: null
    };
  }

  function cloneStats(stats) { return JSON.parse(JSON.stringify(stats)); }

  function create(storage, options = {}) {
    if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') {
      throw new Error('StrokeDirectionStats requires a localStorage-compatible object.');
    }
    const debounceMs = Number.isFinite(options.debounceMs) && options.debounceMs >= 0 ? options.debounceMs : DEFAULT_DEBOUNCE_MS;
    const schedule = typeof options.setTimeout === 'function' ? options.setTimeout : (typeof setTimeout === 'function' ? setTimeout : null);
    const cancel = typeof options.clearTimeout === 'function' ? options.clearTimeout : (typeof clearTimeout === 'function' ? clearTimeout : null);
    const onError = typeof options.onError === 'function' ? options.onError : null;

    let stats = freshStats();
    let loaded = false, dirty = false, persistenceBlocked = false, lastError = null, writeTimer = null;

    function cancelScheduledFlush() {
      if (writeTimer !== null && cancel) cancel(writeTimer);
      writeTimer = null;
    }
    function snapshot() { return cloneStats(stats); }

    function load() {
      cancelScheduledFlush(); dirty = false; persistenceBlocked = false; lastError = null;
      let raw;
      try { raw = storage.getItem(STORAGE_KEY); }
      catch (error) {
        loaded = true; persistenceBlocked = true; lastError = error; stats = freshStats();
        return { ok: false, stats: snapshot(), blocked: true, error };
      }
      if (typeof raw !== 'string' || raw.length === 0) {
        stats = freshStats(); loaded = true;
        return { ok: true, stats: snapshot(), blocked: false, error: null };
      }
      let parsed;
      try { parsed = JSON.parse(raw); }
      catch (error) {
        loaded = true; persistenceBlocked = true; lastError = error; stats = freshStats();
        return { ok: false, stats: snapshot(), blocked: true, error };
      }
      const normalized = normalizeParsed(parsed);
      if (!normalized.ok) {
        loaded = true; persistenceBlocked = true; lastError = new Error(normalized.error); stats = freshStats();
        return { ok: false, stats: snapshot(), blocked: true, error: lastError };
      }
      stats = normalized.stats; loaded = true;
      return { ok: true, stats: snapshot(), blocked: false, error: null };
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
        persistenceBlocked = true; lastError = error;
        if (onError) onError(error);
        return false;
      }
    }

    function recordRuns(runs) {
      if (!loaded) throw new Error('StrokeDirectionStats.load() must run before recording telemetry.');
      if (!Array.isArray(runs) || runs.length === 0) return false;
      let accepted = 0;
      for (const run of runs) {
        if (!run || !Number.isFinite(run.angleDeg) || !Number.isFinite(run.lengthCssPx) || run.lengthCssPx <= 0) continue;
        const bin = typeof StrokeDirectionAnalysis !== 'undefined' && StrokeDirectionAnalysis
          ? StrokeDirectionAnalysis.directionBin(run.angleDeg)
          : Math.min(71, Math.floor((((run.angleDeg % 360) + 360) % 360) / 5));
        if (!Number.isInteger(bin) || bin < 0 || bin > 71) continue;
        const key = String(bin);
        stats.countBins[key] = (stats.countBins[key] || 0) + 1;
        stats.distanceBins[key] = (stats.distanceBins[key] || 0) + run.lengthCssPx;
        stats.runCount += 1;
        stats.straightDistanceCssPx += run.lengthCssPx;
        accepted++;
      }
      if (accepted === 0) return false;
      dirty = true; scheduleFlush(); return true;
    }

    function resetAll() {
      if (!loaded) return { ok: false, error: new Error('StrokeDirectionStats is not loaded.') };
      cancelScheduledFlush();
      stats = freshStats();
      dirty = true;
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(snapshot()));
        dirty = false; persistenceBlocked = false; lastError = null;
        return { ok: true };
      } catch (error) {
        persistenceBlocked = true; lastError = error;
        if (onError) onError(error);
        return { ok: false, error };
      }
    }

    function state() { return { loaded, dirty, persistenceBlocked, lastError, flushScheduled: writeTimer !== null }; }
    return { load, recordRuns, resetAll, flush, scheduleFlush, snapshot, state };
  }

  return { STORAGE_KEY, STORAGE_VERSION, DEFAULT_DEBOUNCE_MS, freshStats, normalizeParsed, create };
});
