(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PracticeStats = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STORAGE_KEY = 'art-trainer-practice-stats';
  const STORAGE_VERSION = 2;
  const DEFAULT_DEBOUNCE_MS = 1500;

  function freshAngleBins() {
    if (typeof CornerAnalysis !== 'undefined' && CornerAnalysis && typeof CornerAnalysis.freshAngleBins === 'function') {
      return CornerAnalysis.freshAngleBins();
    }
    return {
      '0-30': 0,
      '30-60': 0,
      '60-90': 0,
      '90-120': 0,
      '120-150': 0,
      '150-180': 0
    };
  }

  function cloneAngleBins(source) {
    if (typeof CornerAnalysis !== 'undefined' && CornerAnalysis && typeof CornerAnalysis.cloneAngleBins === 'function') {
      return CornerAnalysis.cloneAngleBins(source);
    }
    const out = freshAngleBins();
    if (!source || typeof source !== 'object') return out;
    for (const key of Object.keys(out)) {
      const value = source[key];
      out[key] = Number.isInteger(value) && value >= 0 ? value : 0;
    }
    return out;
  }

  function freshStats() {
    return {
      version: STORAGE_VERSION,
      strokeCount: 0,
      strokeDistanceCssPx: 0,
      cornerCount: 0,
      angleBins: freshAngleBins()
    };
  }

  function finiteNonNegative(value) {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0;
  }

  function normalizeParsed(parsed) {
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, stats: freshStats(), error: 'Unsupported practice-stats format.' };
    }

    const version = parsed.version;
    if (version !== 1 && version !== STORAGE_VERSION) {
      return { ok: false, stats: freshStats(), error: 'Unsupported practice-stats format.' };
    }
    if (!Number.isInteger(parsed.strokeCount) || parsed.strokeCount < 0) {
      return { ok: false, stats: freshStats(), error: 'Invalid lifetime stroke count.' };
    }

    // Phase 4A count-only data is valid input. Missing telemetry fields are
    // preserved honestly as zero baselines because there is no safe way to
    // reconstruct untracked lifetime history.
    const distance = parsed.strokeDistanceCssPx === undefined ? 0 : parsed.strokeDistanceCssPx;
    if (!finiteNonNegative(distance)) {
      return { ok: false, stats: freshStats(), error: 'Invalid lifetime stroke distance.' };
    }

    const cornerCount = parsed.cornerCount === undefined ? 0 : parsed.cornerCount;
    if (!Number.isInteger(cornerCount) || cornerCount < 0) {
      return { ok: false, stats: freshStats(), error: 'Invalid lifetime corner count.' };
    }

    const angleBins = cloneAngleBins(parsed.angleBins);
    let derivedCornerTotal = 0;
    for (const value of Object.values(angleBins)) derivedCornerTotal += value;
    if (parsed.angleBins !== undefined && derivedCornerTotal !== cornerCount) {
      return { ok: false, stats: freshStats(), error: 'Lifetime angle bins do not match the stored corner total.' };
    }

    return {
      ok: true,
      stats: {
        version: STORAGE_VERSION,
        strokeCount: parsed.strokeCount,
        strokeDistanceCssPx: distance,
        cornerCount,
        angleBins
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
        strokeDistanceCssPx: stats.strokeDistanceCssPx,
        cornerCount: stats.cornerCount,
        angleBins: cloneAngleBins(stats.angleBins)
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

      const cornerAnglesDeg = Array.isArray(event.cornerAnglesDeg) ? event.cornerAnglesDeg : [];
      for (let i = 0; i < cornerAnglesDeg.length; i++) {
        const angleDeg = Number(cornerAnglesDeg[i]);
        if (!Number.isFinite(angleDeg) || angleDeg <= 0 || angleDeg > 180) continue;
        const bucket = (typeof CornerAnalysis !== 'undefined' && CornerAnalysis && typeof CornerAnalysis.bucketAngle === 'function')
          ? CornerAnalysis.bucketAngle(angleDeg)
          : (angleDeg < 30 ? '0-30'
            : angleDeg < 60 ? '30-60'
              : angleDeg < 90 ? '60-90'
                : angleDeg < 120 ? '90-120'
                  : angleDeg < 150 ? '120-150' : '150-180');
        if (stats.angleBins[bucket] === undefined) stats.angleBins[bucket] = 0;
        stats.angleBins[bucket] += 1;
        stats.cornerCount += 1;
      }

      dirty = true;
      scheduleFlush();
      return true;
    }

    function explicitReset(mutator) {
      if (!loaded) return { ok: false, error: new Error('PracticeStats is not loaded.') };
      cancelScheduledFlush();
      mutator();
      dirty = true;
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(snapshot()));
        dirty = false;
        persistenceBlocked = false;
        lastError = null;
        return { ok: true };
      } catch (error) {
        persistenceBlocked = true;
        lastError = error;
        if (onError) onError(error);
        return { ok: false, error };
      }
    }

    function resetStrokeCount() { return explicitReset(() => { stats.strokeCount = 0; }); }
    function resetStrokeDistance() { return explicitReset(() => { stats.strokeDistanceCssPx = 0; }); }
    function resetCorners() { return explicitReset(() => { stats.cornerCount = 0; stats.angleBins = freshAngleBins(); }); }
    function resetAll() { return explicitReset(() => { stats = freshStats(); }); }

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
      resetStrokeCount,
      resetStrokeDistance,
      resetCorners,
      resetAll,
      getStrokeCount: () => stats.strokeCount,
      getStrokeDistanceCssPx: () => stats.strokeDistanceCssPx,
      getCornerCount: () => stats.cornerCount,
      getAngleBins: () => cloneAngleBins(stats.angleBins)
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
