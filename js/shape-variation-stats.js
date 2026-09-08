(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ShapeVariationStats = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STORAGE_KEY = 'art-trainer-shape-variation-stats';
  const STORAGE_VERSION = 1;
  const DEFAULT_DEBOUNCE_MS = 1500;
  const SHAPES = Object.freeze(['Triangle', 'Square', 'Circle']);

  function freshHistogram() { return {}; }

  function freshShapeStats() {
    return {
      recognizedSamples: 0,
      size: {
        count: 0,
        unavailable: 0,
        min: null,
        max: null,
        sum: 0,
        sumSquares: 0,
        bins: freshHistogram()
      },
      rotation: {
        defined: 0,
        undefined: 0,
        modes: {}
      },
      proportion: {
        count: 0,
        min: null,
        max: null,
        sumLog: 0,
        sumLogSquares: 0,
        bins: freshHistogram()
      },
      triangleSideRatio: {
        count: 0,
        min: null,
        max: null,
        sumLog: 0
      },
      jointCells: {}
    };
  }

  function freshStats() {
    return {
      version: STORAGE_VERSION,
      Triangle: freshShapeStats(),
      Square: freshShapeStats(),
      Circle: freshShapeStats()
    };
  }

  function isPlainObject(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }

  function finiteNonNegative(value) {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0;
  }

  function finitePositive(value) {
    return typeof value === 'number' && Number.isFinite(value) && value > 0;
  }

  function validNullablePositive(value) {
    return value === null || finitePositive(value);
  }

  function cloneCounterMap(source) {
    const out = {};
    if (!isPlainObject(source)) return out;
    for (const [key, value] of Object.entries(source)) {
      if (!Number.isInteger(value) || value < 0) return null;
      out[String(key)] = value;
    }
    return out;
  }

  function cloneRotationModes(source) {
    if (!isPlainObject(source)) return null;
    const out = {};
    for (const [mode, data] of Object.entries(source)) {
      if (!isPlainObject(data)) return null;
      const periodDegrees = Number(data.periodDegrees);
      const count = data.count;
      const bins = cloneCounterMap(data.bins);
      if (!Number.isFinite(periodDegrees) || periodDegrees <= 0 || !Number.isInteger(count) || count < 0 || bins === null) return null;
      const binTotal = Object.values(bins).reduce((sum, value) => sum + value, 0);
      if (binTotal !== count) return null;
      out[mode] = { periodDegrees, count, bins };
    }
    return out;
  }

  function normalizeShapeStats(source) {
    if (!isPlainObject(source)) return null;
    if (!Number.isInteger(source.recognizedSamples) || source.recognizedSamples < 0) return null;
    if (!isPlainObject(source.size) || !isPlainObject(source.rotation) || !isPlainObject(source.proportion)) return null;

    const sizeBins = cloneCounterMap(source.size.bins);
    const propBins = cloneCounterMap(source.proportion.bins);
    const jointCells = cloneCounterMap(source.jointCells);
    const rotationModes = cloneRotationModes(source.rotation.modes);
    if (sizeBins === null || propBins === null || jointCells === null || rotationModes === null) return null;

    const size = source.size;
    if (!Number.isInteger(size.count) || size.count < 0 ||
        !Number.isInteger(size.unavailable) || size.unavailable < 0 ||
        !validNullablePositive(size.min) || !validNullablePositive(size.max) ||
        !finiteNonNegative(size.sum) || !finiteNonNegative(size.sumSquares)) return null;
    if (Object.values(sizeBins).reduce((sum, v) => sum + v, 0) !== size.count) return null;
    if (size.count + size.unavailable > source.recognizedSamples) return null;

    const rotation = source.rotation;
    if (!Number.isInteger(rotation.defined) || rotation.defined < 0 ||
        !Number.isInteger(rotation.undefined) || rotation.undefined < 0) return null;
    const modeTotal = Object.values(rotationModes).reduce((sum, mode) => sum + mode.count, 0);
    if (modeTotal !== rotation.defined) return null;
    if (rotation.defined + rotation.undefined > source.recognizedSamples) return null;

    const proportion = source.proportion;
    if (!Number.isInteger(proportion.count) || proportion.count < 0 ||
        !validNullablePositive(proportion.min) || !validNullablePositive(proportion.max) ||
        !finiteNonNegative(proportion.sumLogSquares) ||
        typeof proportion.sumLog !== 'number' || !Number.isFinite(proportion.sumLog)) return null;
    if (Object.values(propBins).reduce((sum, v) => sum + v, 0) !== proportion.count) return null;
    if (proportion.count > source.recognizedSamples) return null;

    const side = isPlainObject(source.triangleSideRatio) ? source.triangleSideRatio : freshShapeStats().triangleSideRatio;
    if (!Number.isInteger(side.count) || side.count < 0 ||
        !validNullablePositive(side.min) || !validNullablePositive(side.max) ||
        typeof side.sumLog !== 'number' || !Number.isFinite(side.sumLog)) return null;

    return {
      recognizedSamples: source.recognizedSamples,
      size: {
        count: size.count,
        unavailable: size.unavailable,
        min: size.min,
        max: size.max,
        sum: size.sum,
        sumSquares: size.sumSquares,
        bins: sizeBins
      },
      rotation: {
        defined: rotation.defined,
        undefined: rotation.undefined,
        modes: rotationModes
      },
      proportion: {
        count: proportion.count,
        min: proportion.min,
        max: proportion.max,
        sumLog: proportion.sumLog,
        sumLogSquares: proportion.sumLogSquares,
        bins: propBins
      },
      triangleSideRatio: {
        count: side.count,
        min: side.min,
        max: side.max,
        sumLog: side.sumLog
      },
      jointCells
    };
  }

  function normalizeParsed(parsed) {
    if (!isPlainObject(parsed) || parsed.version !== STORAGE_VERSION) {
      return { ok: false, stats: freshStats(), error: 'Unsupported shape-variation format.' };
    }
    const stats = { version: STORAGE_VERSION };
    for (const shape of SHAPES) {
      const normalized = normalizeShapeStats(parsed[shape]);
      if (!normalized) return { ok: false, stats: freshStats(), error: `Invalid ${shape} variation telemetry.` };
      stats[shape] = normalized;
    }
    return { ok: true, stats, error: null };
  }

  function sizeBin(sizeCssPx) {
    const value = Number(sizeCssPx);
    if (!finitePositive(value)) return null;
    return Math.floor(Math.log2(value) * 4);
  }

  function proportionBin(aspectRatio) {
    const value = Number(aspectRatio);
    if (!finitePositive(value) || value < 1) return null;
    return Math.floor(Math.log2(value) * 8);
  }

  function normalizeAngle(angleDeg, periodDeg) {
    const angle = Number(angleDeg), period = Number(periodDeg);
    if (!Number.isFinite(angle) || !Number.isFinite(period) || period <= 0) return null;
    let value = angle % period;
    if (value < 0) value += period;
    if (Math.abs(value - period) < 1e-9 || Math.abs(value) < 1e-9) value = 0;
    return value;
  }

  function rotationBin(angleDeg, periodDeg) {
    const normalized = normalizeAngle(angleDeg, periodDeg);
    if (normalized === null) return null;
    const maxBin = Math.max(0, Math.ceil(periodDeg / 5) - 1);
    return Math.min(maxBin, Math.floor(normalized / 5));
  }

  function incrementMap(map, key) {
    const normalized = String(key);
    map[normalized] = (map[normalized] || 0) + 1;
  }

  function updateRange(target, value) {
    if (!finitePositive(value)) return;
    target.min = target.min === null ? value : Math.min(target.min, value);
    target.max = target.max === null ? value : Math.max(target.max, value);
  }

  function cloneStats(stats) {
    return JSON.parse(JSON.stringify(stats));
  }

  function create(storage, options = {}) {
    if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') {
      throw new Error('ShapeVariationStats requires a localStorage-compatible object.');
    }

    const debounceMs = Number.isFinite(options.debounceMs) && options.debounceMs >= 0
      ? options.debounceMs : DEFAULT_DEBOUNCE_MS;
    const schedule = typeof options.setTimeout === 'function' ? options.setTimeout : (typeof setTimeout === 'function' ? setTimeout : null);
    const cancel = typeof options.clearTimeout === 'function' ? options.clearTimeout : (typeof clearTimeout === 'function' ? clearTimeout : null);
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

    function snapshot() { return cloneStats(stats); }

    function load() {
      cancelScheduledFlush();
      dirty = false;
      persistenceBlocked = false;
      lastError = null;
      let raw;
      try { raw = storage.getItem(STORAGE_KEY); }
      catch (error) {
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
      try { parsed = JSON.parse(raw); }
      catch (error) {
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

    function record(shapeName, variation) {
      if (!loaded) throw new Error('ShapeVariationStats.load() must run before recording telemetry.');
      if (!SHAPES.includes(shapeName)) return false;
      const shape = stats[shapeName];
      shape.recognizedSamples += 1;

      const data = variation && typeof variation === 'object' ? variation : null;
      let sBin = null, pBin = null, rBin = null, rotationKey = null;

      if (data && data.sizeMeasurable && finitePositive(data.sizeCssPx)) {
        const value = data.sizeCssPx;
        sBin = sizeBin(value);
        shape.size.count += 1;
        updateRange(shape.size, value);
        shape.size.sum += value;
        shape.size.sumSquares += value * value;
        if (sBin !== null) incrementMap(shape.size.bins, sBin);
      } else {
        shape.size.unavailable += 1;
      }

      const rotation = data && data.rotation && typeof data.rotation === 'object' ? data.rotation : null;
      if (rotation && rotation.defined === true && finitePositive(rotation.periodDegrees) && Number.isFinite(rotation.degrees) && typeof rotation.mode === 'string') {
        rBin = rotationBin(rotation.degrees, rotation.periodDegrees);
        if (rBin !== null) {
          shape.rotation.defined += 1;
          if (!shape.rotation.modes[rotation.mode]) {
            shape.rotation.modes[rotation.mode] = { periodDegrees: rotation.periodDegrees, count: 0, bins: {} };
          }
          const mode = shape.rotation.modes[rotation.mode];
          // If an existing mode unexpectedly changes mathematical period, do
          // not fabricate a mixed histogram; count the sample as unavailable.
          if (Math.abs(mode.periodDegrees - rotation.periodDegrees) <= 1e-9) {
            mode.count += 1;
            incrementMap(mode.bins, rBin);
            rotationKey = `${rotation.mode}:${rBin}`;
          } else {
            shape.rotation.defined -= 1;
            shape.rotation.undefined += 1;
            rBin = null;
          }
        } else {
          shape.rotation.undefined += 1;
        }
      } else {
        shape.rotation.undefined += 1;
        if (rotation && rotation.geometricUndefined === true && typeof rotation.mode === 'string') {
          rotationKey = `undefined-${rotation.mode}`;
        }
      }

      if (data && finitePositive(data.aspectRatio) && data.aspectRatio >= 1) {
        const ratio = data.aspectRatio;
        pBin = proportionBin(ratio);
        shape.proportion.count += 1;
        updateRange(shape.proportion, ratio);
        const logRatio = Math.log(ratio);
        shape.proportion.sumLog += logRatio;
        shape.proportion.sumLogSquares += logRatio * logRatio;
        if (pBin !== null) incrementMap(shape.proportion.bins, pBin);
      }

      if (shapeName === 'Triangle' && data && finitePositive(data.triangleSideRatio) && data.triangleSideRatio >= 1) {
        const ratio = data.triangleSideRatio;
        shape.triangleSideRatio.count += 1;
        updateRange(shape.triangleSideRatio, ratio);
        shape.triangleSideRatio.sumLog += Math.log(ratio);
      }

      if (sBin !== null && pBin !== null && rotationKey !== null) {
        incrementMap(shape.jointCells, `${sBin}|${rotationKey}|${pBin}`);
      }

      dirty = true;
      scheduleFlush();
      return true;
    }

    function explicitReset(mutator) {
      if (!loaded) return { ok: false, error: new Error('ShapeVariationStats is not loaded.') };
      cancelScheduledFlush();
      mutator();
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

    function resetShape(shapeName) {
      if (!SHAPES.includes(shapeName)) return { ok: false, error: new Error('Unknown shape.') };
      return explicitReset(() => { stats[shapeName] = freshShapeStats(); });
    }

    function resetAll() { return explicitReset(() => { stats = freshStats(); }); }

    function state() {
      return { loaded, dirty, persistenceBlocked, lastError, flushScheduled: writeTimer !== null };
    }

    function getShape(shapeName) {
      return SHAPES.includes(shapeName) ? cloneStats(stats[shapeName]) : null;
    }

    return { load, record, resetShape, resetAll, flush, scheduleFlush, snapshot, state, getShape };
  }

  return {
    STORAGE_KEY,
    STORAGE_VERSION,
    DEFAULT_DEBOUNCE_MS,
    SHAPES,
    freshStats,
    freshShapeStats,
    normalizeParsed,
    sizeBin,
    proportionBin,
    rotationBin,
    normalizeAngle,
    create
  };
});
