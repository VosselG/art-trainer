(function (root, factory) { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; if (root) root.FormPracticeStats = api; })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const STORAGE_KEY = 'art-trainer-form-practice-stats', STORAGE_VERSION = 3, FORMS = ['Box', 'TriangularPrism', 'Cylinder', 'Pyramid', 'Cone', 'Sphere'];
  const clone = v => JSON.parse(JSON.stringify(v)), safeInt = v => Number.isSafeInteger(v) && v >= 0, validId = v => typeof v === 'string' && v.length > 0 && v.length <= 180;
  function fresh() { return { version: 3, total: 0, forms: Object.fromEntries(FORMS.map(f => [f, 0])), pairCombinations: {}, sizeBins: {}, directionBins: {}, proportionBins: {}, capFlatteningBins: {}, poseCells: {}, sizeUnavailable: 0, appliedTerminalEventIds: [], recentTerminalEventId: null }; }
  function normalizeMap(value) {
    if (value === undefined) return {};
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length > 20000) return null;
    const out = {};
    for (const [key, count] of Object.entries(value)) { if (!key||key.length > 180||['__proto__','prototype','constructor'].includes(key)||!safeInt(count)) return null; out[key] = count; }
    return out;
  }
  function normalize(p) {
    if (!p || typeof p!=='object'||Array.isArray(p)||![1, 2, 3].includes(p.version) || !p.forms || typeof p.forms !== 'object' || Array.isArray(p.forms)) return null;
    if(p.version===3&&Object.keys(p).some(k=>!['version','total','forms','pairCombinations','sizeBins','directionBins','proportionBins','capFlatteningBins','poseCells','sizeUnavailable','appliedTerminalEventIds','recentTerminalEventId'].includes(k)))return null;
    if(Object.keys(p.forms).some(k=>!FORMS.includes(k)))return null;
    if (p.version === 3 && (!Array.isArray(p.appliedTerminalEventIds) || p.appliedTerminalEventIds.length > 128 || p.appliedTerminalEventIds.some(x => !validId(x)) || (p.recentTerminalEventId !== null && !validId(p.recentTerminalEventId)))) return null;
    const s = fresh();
    for (const key of ['total', 'sizeUnavailable']) { const value = p[key] === undefined ? 0 : p[key]; if (!safeInt(value)) return null; s[key] = value; }
    for (const form of FORMS) { const value = p.forms[form] === undefined ? 0 : p.forms[form]; if (!safeInt(value)) return null; s.forms[form] = value; }
    for (const key of ['pairCombinations', 'sizeBins', 'directionBins', 'proportionBins', 'capFlatteningBins', 'poseCells']) { const map = normalizeMap(p[key]); if (map === null) return null; s[key] = map; }
    if (p.version === 3) { s.appliedTerminalEventIds = p.appliedTerminalEventIds.slice(); s.recentTerminalEventId = p.recentTerminalEventId; }
    return s;
  }
  function normalizeParsed(parsed) { const value = normalize(parsed); return value ? { ok: true, stats: value, migrated: parsed.version !== 3 } : { ok: false, error: 'Unsupported form-practice format.' }; }
  function create(storage, options = {}) {
    let s = fresh(), blocked = false, dirty = false, timer = null, lastError = null, loaded = false;
    const delay = Number.isFinite(options.debounceMs) ? options.debounceMs : 1200, onError = typeof options.onError === 'function' ? options.onError : null;
    function cancel() { if (timer !== null && typeof clearTimeout === 'function') clearTimeout(timer); timer = null; }
    function persist() { if (blocked) return false; dirty=true; try { const result=storage.setItem(STORAGE_KEY, JSON.stringify(s));if(result===false||storage.state?.().writeAvailable===false){lastError=storage.state?.().writeError||new Error('Form statistics are in memory but not durably saved.');if(onError)onError(lastError);return false;}dirty=false;lastError=null;return true; } catch (e) { dirty=true; lastError=e;if(onError)onError(e);return false; } }
    function schedule() { dirty=true;if (timer !== null || blocked || typeof setTimeout !== 'function') return; timer = setTimeout(() => { timer = null; persist(); }, delay); }
    function load() {
      cancel(); blocked = false; dirty = false; lastError = null;
      let raw; try { raw = storage.getItem(STORAGE_KEY); } catch (e) { blocked = true; lastError = e; return { ok: false, error: e }; }
      loaded = true; if (!raw) return { ok: true, created: true, stats: clone(s) };
      try { const parsed = JSON.parse(raw), normalized = normalize(parsed); if (!normalized) throw new Error('Unsupported form-practice format.'); s = normalized; return { ok: true, created: false, migrated: parsed.version !== 3, stats: clone(s) }; }
      catch (e) { blocked = true; lastError = e; s = fresh(); return { ok: false, error: e, blocked: true }; }
    }
    function inc(map, key) { key = String(key); map[key] = (map[key] || 0) + 1; }
    function record(form, desc = {}) {
      if (!loaded || !FORMS.includes(form)) return false;
      s.total++; s.forms[form]++;
      if (Number.isFinite(desc.sizeCssPx) && desc.sizeCssPx > 0) inc(s.sizeBins, Math.floor(Math.log2(desc.sizeCssPx) * 4)); else s.sizeUnavailable++;
      if (Number.isFinite(desc.axisDeg)) inc(s.directionBins, Math.floor((((desc.axisDeg % 180) + 180) % 180) / 10));
      if (Number.isFinite(desc.proportion) && desc.proportion > 0) inc(s.proportionBins, Math.floor(Math.log2(Math.max(1, desc.proportion)) * 8));
      if (Number.isFinite(desc.capFlattening) && desc.capFlattening > 0) inc(s.capFlatteningBins, Math.floor(desc.capFlattening * 10));
      if (desc.poseCell) inc(s.poseCells, desc.poseCell); schedule(); return true;
    }
    function recordPair(a, b) { if (!loaded || !FORMS.includes(a) || !FORMS.includes(b)) return false; inc(s.pairCombinations, [a, b].sort().join('|')); schedule(); return true; }
    function applyTerminalEvent(event) {
      const id = event && event.terminalEventId;
      if (!validId(id) || !['completed', 'skipped', 'stopped'].includes(event.outcome)) return { ok: false, error: new Error('Invalid terminal event.') };
      if (s.appliedTerminalEventIds.includes(id)) return { ok: true, duplicate: true };
      if (!loaded) return { ok: false, error: new Error('Form statistics are not loaded.') };
      for (const item of event.formResults || []) if (item && FORMS.includes(item.form)) record(item.form, item.actual || {});
      for (const pair of event.formPairs || []) if (Array.isArray(pair) && pair.length === 2) recordPair(pair[0], pair[1]);
      s.appliedTerminalEventIds.push(id); if (s.appliedTerminalEventIds.length > 128) s.appliedTerminalEventIds.shift(); s.recentTerminalEventId = id; schedule();
      return { ok: true, duplicate: false };
    }
    function reset() { const ids = s.appliedTerminalEventIds.slice(), recent = s.recentTerminalEventId; cancel(); s = fresh(); s.appliedTerminalEventIds = ids; s.recentTerminalEventId = recent; blocked = false; lastError = null; return { ok: persist(), error: lastError }; }
    function flush() { cancel(); return persist(); }
    return { load, record, recordPair, applyTerminalEvent, reset, flush, snapshot: () => clone(s), getCompleted3D: () => s.total, state: () => ({ loaded, blocked, dirty, lastError }) };
  }
  return { STORAGE_KEY, STORAGE_VERSION, FORMS, create, fresh, normalize, normalizeParsed };
});
