(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PracticePreferences = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const STORAGE_KEY = 'art-trainer-practice-preferences';
  const VERSION = 1;
  const MAX_TRACE_WIDTH_CSS_PX = 2400;
  const DEFAULTS = Object.freeze({ version: VERSION, trace: Object.freeze({ enabled: false, opacity: 0.15, widthCssPx: 320 }), includeDrawingInBackup: false, lastExportRequestedAtMs: null });
  const clone = value => JSON.parse(JSON.stringify(value));
  function validate(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value) || value.version !== VERSION) return null;
    const t = value.trace;
    if (!t || typeof t !== 'object' || typeof t.enabled !== 'boolean' || !Number.isFinite(t.opacity) || t.opacity < 0 || t.opacity > 1 || !Number.isInteger(t.widthCssPx) || t.widthCssPx < 64 || t.widthCssPx > MAX_TRACE_WIDTH_CSS_PX || typeof value.includeDrawingInBackup !== 'boolean') return null;
    const last = value.lastExportRequestedAtMs == null ? null : value.lastExportRequestedAtMs;
    if (last !== null && (!Number.isFinite(last) || last < 0)) return null;
    return { version: VERSION, trace: { enabled: t.enabled, opacity: t.opacity, widthCssPx: t.widthCssPx }, includeDrawingInBackup: value.includeDrawingInBackup, lastExportRequestedAtMs: last };
  }
  function create(storage, options = {}) {
    if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') throw new Error('PracticePreferences requires storage.');
    const debounceMs = Number.isFinite(options.debounceMs) ? Math.max(0, options.debounceMs) : 250;
    const schedule = options.setTimeout || setTimeout;
    const cancel = options.clearTimeout || clearTimeout;
    let data = clone(DEFAULTS), timer = null, blocked = false, dirty = false, error = null, rawCorrupt = null;
    function cancelPendingWrites() { if (timer !== null) cancel(timer); timer = null; }
    function persist() {
      cancelPendingWrites();
      if (blocked || !dirty) return !blocked;
      try { const result=storage.setItem(STORAGE_KEY, JSON.stringify(data));if(result===false||storage.state?.().writeAvailable===false){dirty=true;error=storage.state?.().writeError||new Error('Preferences are in memory but not durably saved.');return false;}dirty = false; error = null; return true; }
      catch (e) { error = e; return false; }
    }
    function queue() { if (timer !== null || blocked) return; timer = schedule(() => { timer = null; persist(); }, debounceMs); }
    function load() {
      cancelPendingWrites(); blocked=false; dirty=false; error=null; rawCorrupt=null;
      let raw;
      try { raw = storage.getItem(STORAGE_KEY); } catch (e) { blocked = true; error = e; return { ok: false, blocked: true, error: e, snapshot: snapshot() }; }
      if (raw == null) { data = clone(DEFAULTS); dirty = false; return { ok: true, created: true, snapshot: snapshot() }; }
      try {
        const parsed = JSON.parse(raw), normalized = validate(parsed);
        if (!normalized) throw new Error('Invalid tracing preference record.');
        data = normalized; dirty = false; return { ok: true, created: false, snapshot: snapshot() };
      } catch (e) { blocked = true; error = e; rawCorrupt = raw; data = clone(DEFAULTS); return { ok: false, blocked: true, error: e, raw: rawCorrupt, snapshot: snapshot() }; }
    }
    function snapshot() { return clone(data); }
    function setTrace(patch) {
      if (!patch || typeof patch !== 'object') return false;
      const candidate = { ...data, trace: { ...data.trace, ...patch } };
      const checked = validate(candidate); if (!checked) return false;
      data = checked; dirty = true; queue(); return true;
    }
    function setBackupDefault(value) {
      if (typeof value !== 'boolean') return false;
      data.includeDrawingInBackup = value; dirty = true; queue(); return true;
    }
    function setLastExportRequestedAt(ms) {
      if (!Number.isFinite(ms) || ms < 0) return false;
      data.lastExportRequestedAtMs = ms; dirty = true; queue(); return true;
    }
    function replaceValidated(value) {
      const checked = validate(value); if (!checked) return false;
      cancelPendingWrites(); data = checked; blocked = false; rawCorrupt = null; error = null; dirty = true; return persist();
    }
    function resetTracePreferences() { cancelPendingWrites(); const oldBlocked=blocked; blocked=false; data.trace=clone(DEFAULTS.trace); dirty=true; const ok=persist(); if(!ok)blocked=oldBlocked; return ok; }
    function state() { return { blocked, dirty, error: error ? String(error.message || error) : null, rawCorrupt }; }
    return { load, snapshot, setTrace, setBackupDefault, setLastExportRequestedAt, flush: persist, resetTracePreferences, replaceValidated, cancelPendingWrites, state, STORAGE_KEY };
  }
  return { STORAGE_KEY, VERSION, MAX_TRACE_WIDTH_CSS_PX, DEFAULTS: clone(DEFAULTS), validate, create };
});
