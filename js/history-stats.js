(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.HistoryStats = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STORAGE_KEY = 'art-trainer-history-stats';
  const STORAGE_VERSION = 1;
  const DEFAULT_DEBOUNCE_MS = 1500;
  const SHAPES = Object.freeze(['Triangle', 'Square', 'Circle']);
  const ANGLE_KEYS = Object.freeze(['0-30', '30-60', '60-90', '90-120', '120-150', '150-180']);

  function isPlainObject(value) { return !!value && typeof value === 'object' && !Array.isArray(value); }
  function finiteNonNegative(value) { return typeof value === 'number' && Number.isFinite(value) && value >= 0; }
  function intNonNegative(value) { return Number.isInteger(value) && value >= 0; }
  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function freshAngleBins() { return Object.fromEntries(ANGLE_KEYS.map(key => [key, 0])); }
  function freshShapeCounts() { return { Triangle: 0, Square: 0, Circle: 0 }; }

  function dayKeyFromMs(ms) {
    const d = new Date(Number.isFinite(ms) ? ms : Date.now());
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function freshCoverageSnapshot() {
    return {
      direction: null,
      angles: null,
      shapes: { Triangle: null, Square: null, Circle: null }
    };
  }

  function freshDay(ms) {
    return {
      utcOffsetMinutes: -new Date(ms).getTimezoneOffset(),
      strokeCount: 0,
      strokeDistanceCssPx: 0,
      cornerCount: 0,
      angleBins: freshAngleBins(),
      directionRunCount: 0,
      straightDistanceCssPx: 0,
      shapeCounts: freshShapeCounts(),
      relationships: { total: 0, byPair: {}, byRelation: {} },
      coverageSnapshot: freshCoverageSnapshot()
    };
  }

  function normalizeCurrentSnapshot(source) {
    const s = isPlainObject(source) ? source : {};
    const shapeCounts = freshShapeCounts();
    for (const shape of SHAPES) {
      const v = s.shapeCounts && s.shapeCounts[shape];
      shapeCounts[shape] = intNonNegative(v) ? v : 0;
    }
    return {
      shapeCounts,
      practice: {
        strokeCount: intNonNegative(s.practice && s.practice.strokeCount) ? s.practice.strokeCount : 0,
        strokeDistanceCssPx: finiteNonNegative(s.practice && s.practice.strokeDistanceCssPx) ? s.practice.strokeDistanceCssPx : 0,
        cornerCount: intNonNegative(s.practice && s.practice.cornerCount) ? s.practice.cornerCount : 0
      },
      direction: {
        runCount: intNonNegative(s.direction && s.direction.runCount) ? s.direction.runCount : 0,
        straightDistanceCssPx: finiteNonNegative(s.direction && s.direction.straightDistanceCssPx) ? s.direction.straightDistanceCssPx : 0
      }
    };
  }

  function freshStats(nowMs, currentSnapshot) {
    const now = Number.isFinite(nowMs) ? nowMs : Date.now();
    return {
      version: STORAGE_VERSION,
      startedAtMs: now,
      startedDay: dayKeyFromMs(now),
      baseline: Object.assign({ capturedAtMs: now }, normalizeCurrentSnapshot(currentSnapshot)),
      days: {}
    };
  }

  function normalizeCounterMap(source) {
    if (!isPlainObject(source)) return null;
    const out = {};
    for (const [key, value] of Object.entries(source)) {
      if (!intNonNegative(value)) return null;
      if (value > 0) out[String(key)] = value;
    }
    return out;
  }

  function normalizeCoverageValue(source) {
    if (source === null || source === undefined) return null;
    if (!isPlainObject(source)) return null;
    const out = {};
    for (const [key, value] of Object.entries(source)) {
      if (value === null) out[key] = null;
      else if (typeof value === 'number' && Number.isFinite(value)) out[key] = value;
      else if (typeof value === 'string') out[key] = value;
      else if (isPlainObject(value)) out[key] = clone(value);
    }
    return out;
  }

  function normalizeDay(source) {
    if (!isPlainObject(source)) return null;
    const angleBins = freshAngleBins();
    if (!isPlainObject(source.angleBins)) return null;
    for (const key of ANGLE_KEYS) {
      if (!intNonNegative(source.angleBins[key])) return null;
      angleBins[key] = source.angleBins[key];
    }
    const shapeCounts = freshShapeCounts();
    if (!isPlainObject(source.shapeCounts)) return null;
    for (const shape of SHAPES) {
      if (!intNonNegative(source.shapeCounts[shape])) return null;
      shapeCounts[shape] = source.shapeCounts[shape];
    }
    const rel = isPlainObject(source.relationships) ? source.relationships : {};
    const byPair = normalizeCounterMap(rel.byPair || {}), byRelation = normalizeCounterMap(rel.byRelation || {});
    if (byPair === null || byRelation === null || !intNonNegative(rel.total || 0)) return null;
    if (!intNonNegative(source.strokeCount) || !finiteNonNegative(source.strokeDistanceCssPx) ||
        !intNonNegative(source.cornerCount) || !intNonNegative(source.directionRunCount) ||
        !finiteNonNegative(source.straightDistanceCssPx)) return null;
    const coverage = isPlainObject(source.coverageSnapshot) ? source.coverageSnapshot : freshCoverageSnapshot();
    const shapesCoverage = isPlainObject(coverage.shapes) ? coverage.shapes : {};
    return {
      utcOffsetMinutes: Number.isFinite(source.utcOffsetMinutes) ? source.utcOffsetMinutes : 0,
      strokeCount: source.strokeCount,
      strokeDistanceCssPx: source.strokeDistanceCssPx,
      cornerCount: source.cornerCount,
      angleBins,
      directionRunCount: source.directionRunCount,
      straightDistanceCssPx: source.straightDistanceCssPx,
      shapeCounts,
      relationships: { total: rel.total || 0, byPair, byRelation },
      coverageSnapshot: {
        direction: normalizeCoverageValue(coverage.direction),
        angles: normalizeCoverageValue(coverage.angles),
        shapes: {
          Triangle: normalizeCoverageValue(shapesCoverage.Triangle),
          Square: normalizeCoverageValue(shapesCoverage.Square),
          Circle: normalizeCoverageValue(shapesCoverage.Circle)
        }
      }
    };
  }

  function normalizeParsed(parsed) {
    if (!isPlainObject(parsed) || parsed.version !== STORAGE_VERSION || !Number.isFinite(parsed.startedAtMs) || typeof parsed.startedDay !== 'string') {
      return { ok: false, stats: null, error: 'Unsupported history-stats format.' };
    }
    const baseline = normalizeCurrentSnapshot(parsed.baseline);
    baseline.capturedAtMs = Number.isFinite(parsed.baseline && parsed.baseline.capturedAtMs) ? parsed.baseline.capturedAtMs : parsed.startedAtMs;
    if (!isPlainObject(parsed.days)) return { ok: false, stats: null, error: 'Invalid historical daily buckets.' };
    const days = {};
    for (const [key, value] of Object.entries(parsed.days)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return { ok: false, stats: null, error: 'Invalid history day key.' };
      const day = normalizeDay(value);
      if (!day) return { ok: false, stats: null, error: `Invalid history bucket ${key}.` };
      days[key] = day;
    }
    return { ok: true, stats: { version: STORAGE_VERSION, startedAtMs: parsed.startedAtMs, startedDay: parsed.startedDay, baseline, days }, error: null };
  }

  function create(storage, options = {}) {
    if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') throw new Error('HistoryStats requires storage.');
    const debounceMs = Number.isFinite(options.debounceMs) && options.debounceMs >= 0 ? options.debounceMs : DEFAULT_DEBOUNCE_MS;
    const schedule = typeof options.setTimeout === 'function' ? options.setTimeout : (typeof setTimeout === 'function' ? setTimeout : null);
    const cancel = typeof options.clearTimeout === 'function' ? options.clearTimeout : (typeof clearTimeout === 'function' ? clearTimeout : null);
    const nowFn = typeof options.now === 'function' ? options.now : () => Date.now();
    const onError = typeof options.onError === 'function' ? options.onError : null;

    let stats = freshStats(nowFn(), {});
    let loaded = false, dirty = false, persistenceBlocked = false, lastError = null, writeTimer = null;

    function cancelScheduledFlush() { if (writeTimer !== null && cancel) cancel(writeTimer); writeTimer = null; }
    function snapshot() { return clone(stats); }
    function writeNow(allowRecover) {
      cancelScheduledFlush();
      if (persistenceBlocked && !allowRecover) return false;
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(snapshot()));
        dirty = false; persistenceBlocked = false; lastError = null; return true;
      } catch (error) {
        persistenceBlocked = true; lastError = error; if (onError) onError(error); return false;
      }
    }

    function load(currentSnapshot) {
      cancelScheduledFlush(); dirty = false; persistenceBlocked = false; lastError = null;
      let raw;
      try { raw = storage.getItem(STORAGE_KEY); }
      catch (error) {
        loaded = true; persistenceBlocked = true; lastError = error; stats = freshStats(nowFn(), currentSnapshot);
        return { ok: false, created: false, blocked: true, stats: snapshot(), error };
      }
      if (typeof raw !== 'string' || raw.length === 0) {
        stats = freshStats(nowFn(), currentSnapshot); loaded = true; dirty = true;
        const ok = writeNow(true);
        return { ok, created: true, blocked: !ok, stats: snapshot(), error: ok ? null : lastError };
      }
      let parsed;
      try { parsed = JSON.parse(raw); }
      catch (error) {
        loaded = true; persistenceBlocked = true; lastError = error; stats = freshStats(nowFn(), currentSnapshot);
        return { ok: false, created: false, blocked: true, stats: snapshot(), error };
      }
      const normalized = normalizeParsed(parsed);
      if (!normalized.ok) {
        loaded = true; persistenceBlocked = true; lastError = new Error(normalized.error); stats = freshStats(nowFn(), currentSnapshot);
        return { ok: false, created: false, blocked: true, stats: snapshot(), error: lastError };
      }
      stats = normalized.stats; loaded = true;
      return { ok: true, created: false, blocked: false, stats: snapshot(), error: null };
    }

    function scheduleFlush() {
      if (!loaded || !dirty || persistenceBlocked || !schedule) return false;
      if (writeTimer !== null) return true;
      writeTimer = schedule(() => { writeTimer = null; flush(); }, debounceMs); return true;
    }
    function flush() { cancelScheduledFlush(); if (!loaded || !dirty) return true; return writeNow(false); }

    function today() {
      const now = nowFn();
      const key = dayKeyFromMs(now);
      if (!stats.days[key]) stats.days[key] = freshDay(now);
      return stats.days[key];
    }

    function recordStroke(event = {}) {
      if (!loaded) throw new Error('HistoryStats.load() must run first.');
      const distance = Number(event.distanceCssPx);
      if (!Number.isFinite(distance) || distance <= 0) return false;
      const day = today();
      day.strokeCount += 1;
      day.strokeDistanceCssPx += distance;
      const angles = Array.isArray(event.cornerAnglesDeg) ? event.cornerAnglesDeg : [];
      for (const raw of angles) {
        const a = Number(raw); if (!Number.isFinite(a) || a <= 0 || a > 180) continue;
        const key = a < 30 ? '0-30' : a < 60 ? '30-60' : a < 90 ? '60-90' : a < 120 ? '90-120' : a < 150 ? '120-150' : '150-180';
        day.angleBins[key] += 1; day.cornerCount += 1;
      }
      const runs = Array.isArray(event.directionRuns) ? event.directionRuns : [];
      for (const run of runs) {
        const len = Number(run && run.lengthCssPx); if (!Number.isFinite(len) || len <= 0) continue;
        day.directionRunCount += 1; day.straightDistanceCssPx += len;
      }
      dirty = true; scheduleFlush(); return true;
    }

    function recordShape(shapeName) {
      if (!loaded || !SHAPES.includes(shapeName)) return false;
      today().shapeCounts[shapeName] += 1; dirty = true; scheduleFlush(); return true;
    }

    function recordRelationship(event = {}) {
      if (!loaded || typeof event.pair !== 'string' || typeof event.relation !== 'string') return false;
      const day = today();
      day.relationships.total += 1;
      day.relationships.byPair[event.pair] = (day.relationships.byPair[event.pair] || 0) + 1;
      day.relationships.byRelation[event.relation] = (day.relationships.byRelation[event.relation] || 0) + 1;
      dirty = true; scheduleFlush(); return true;
    }

    function updateCoverage(coverage) {
      if (!loaded || !coverage || typeof coverage !== 'object') return false;
      const day = today();
      day.coverageSnapshot = clone({
        direction: coverage.direction || null,
        angles: coverage.angles || null,
        shapes: {
          Triangle: coverage.shapes && coverage.shapes.Triangle || null,
          Square: coverage.shapes && coverage.shapes.Square || null,
          Circle: coverage.shapes && coverage.shapes.Circle || null
        }
      });
      dirty = true; scheduleFlush(); return true;
    }

    function setBaselineDomain(domain, currentSnapshot) {
      const current = normalizeCurrentSnapshot(currentSnapshot);
      stats.baseline.capturedAtMs = nowFn();
      if (domain === 'stroke-count') stats.baseline.practice.strokeCount = current.practice.strokeCount;
      else if (domain === 'stroke-distance') stats.baseline.practice.strokeDistanceCssPx = current.practice.strokeDistanceCssPx;
      else if (domain === 'corners') stats.baseline.practice.cornerCount = current.practice.cornerCount;
      else if (domain === 'direction') stats.baseline.direction = clone(current.direction);
      else if (domain && domain.endsWith('-count')) {
        const name = domain[0].toUpperCase() + domain.slice(1, -6);
        if (SHAPES.includes(name)) stats.baseline.shapeCounts[name] = current.shapeCounts[name];
      }
    }

    function resetDomain(domain, currentSnapshot) {
      if (!loaded) return { ok: false, error: new Error('HistoryStats is not loaded.') };
      cancelScheduledFlush();
      if (domain === 'history' || domain === 'all-telemetry') return resetAll(currentSnapshot);
      for (const day of Object.values(stats.days)) {
        if (domain === 'stroke-count') day.strokeCount = 0;
        else if (domain === 'stroke-distance') day.strokeDistanceCssPx = 0;
        else if (domain === 'corners') { day.cornerCount = 0; day.angleBins = freshAngleBins(); day.coverageSnapshot.angles = null; }
        else if (domain === 'direction') { day.directionRunCount = 0; day.straightDistanceCssPx = 0; day.coverageSnapshot.direction = null; }
        else if (domain === 'relationships') day.relationships = { total: 0, byPair: {}, byRelation: {} };
        else if (domain.endsWith('-count')) {
          const name = domain[0].toUpperCase() + domain.slice(1, -6);
          if (SHAPES.includes(name)) day.shapeCounts[name] = 0;
        } else if (domain.endsWith('-variation')) {
          const name = domain[0].toUpperCase() + domain.slice(1, -10);
          if (SHAPES.includes(name)) day.coverageSnapshot.shapes[name] = null;
        }
      }
      setBaselineDomain(domain, currentSnapshot);
      dirty = true;
      return writeNow(true) ? { ok: true } : { ok: false, error: lastError };
    }

    function resetAll(currentSnapshot) {
      if (!loaded) return { ok: false, error: new Error('HistoryStats is not loaded.') };
      cancelScheduledFlush(); stats = freshStats(nowFn(), currentSnapshot); dirty = true;
      return writeNow(true) ? { ok: true } : { ok: false, error: lastError };
    }

    function state() { return { loaded, dirty, persistenceBlocked, lastError, flushScheduled: writeTimer !== null }; }
    return { load, recordStroke, recordShape, recordRelationship, updateCoverage, resetDomain, resetAll, flush, scheduleFlush, snapshot, state };
  }

  return { STORAGE_KEY, STORAGE_VERSION, DEFAULT_DEBOUNCE_MS, SHAPES, ANGLE_KEYS, dayKeyFromMs, freshDay, freshStats, normalizeParsed, create };
});
