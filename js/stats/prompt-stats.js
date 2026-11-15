(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PromptStats = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const STORAGE_KEY = 'art-trainer-prompt-stats', STORAGE_VERSION = 3;
  const MODES = ['2d', 'mixed', '3d'], PROFILES = ['simple', 'varied', 'full'];
  const clone = v => JSON.parse(JSON.stringify(v));
  const validCount = v => Number.isSafeInteger(v) && v >= 0;
  const validEventId = v => typeof v === 'string' && v.length > 0 && v.length <= 180;
  function counter() { return { shown: 0, completed: 0, skipped: 0, stopped: 0 }; }
  function fresh() {
    return { version: 3, shown: 0, completed: 0, skipped: 0, stopped: 0, byMode: {}, byProfile: {}, byFamily: {}, byTargetType: {}, completedVisibleMs: 0, skippedVisibleMs: 0, stoppedVisibleMs: 0, completedDrawingMs: 0, skippedDrawingMs: 0, stoppedDrawingMs: 0, completedStrokes: 0, skippedStrokes: 0, stoppedStrokes: 0, targetExposure: { primitive: {}, form: {}, relationship: {}, composition2d: {}, formComposition: {}, direction: {}, corner: {}, sizeBins: {}, rotationBins: {}, proportionBins: {}, directionBins: {}, cornerBins: {}, relationBins: {}, formPoseBins: {} }, appliedTerminalEventIds: [], recentTerminalEventId: null };
  }
  function normalizeCounterMap(o) {
    if (o == null) return {};
    if (typeof o !== 'object' || Array.isArray(o) || Object.keys(o).length>20000) return null;
    const r = {};
    for (const [k, v] of Object.entries(o)) {
      if (!k||k.length>180||['__proto__','prototype','constructor'].includes(k)||!v||typeof v !== 'object'||Array.isArray(v)) return null;
      const row = counter();
      for (const f of Object.keys(row)) {if(v[f]!==undefined&&!validCount(v[f]))return null;if(v[f]!==undefined)row[f]=v[f];}
      r[k] = row;
    }
    return r;
  }
  function normalize(p) {
    if (!p || typeof p!=='object'||Array.isArray(p)||![1, 2, 3].includes(p.version)) return null;
    if(p.version===3&&Object.keys(p).some(k=>!['version','shown','completed','skipped','stopped','byMode','byProfile','byFamily','byTargetType','completedVisibleMs','skippedVisibleMs','stoppedVisibleMs','completedDrawingMs','skippedDrawingMs','stoppedDrawingMs','completedStrokes','skippedStrokes','stoppedStrokes','targetExposure','appliedTerminalEventIds','recentTerminalEventId'].includes(k)))return null;
    if (p.version === 3 && (!Array.isArray(p.appliedTerminalEventIds) || p.appliedTerminalEventIds.length > 128 || p.appliedTerminalEventIds.some(x => !validEventId(x)) || (p.recentTerminalEventId !== null && !validEventId(p.recentTerminalEventId)))) return null;
    const s = fresh();
    for (const k of ['shown', 'completed', 'skipped', 'stopped', 'completedStrokes', 'skippedStrokes', 'stoppedStrokes']) {if(p[k]!==undefined&&!validCount(p[k]))return null;if(p[k]!==undefined)s[k]=p[k];}
    for (const k of ['completedVisibleMs', 'skippedVisibleMs', 'stoppedVisibleMs', 'completedDrawingMs', 'skippedDrawingMs', 'stoppedDrawingMs']) {if(p[k]!==undefined&&(!Number.isFinite(p[k])||p[k]<0))return null;if(p[k]!==undefined)s[k]=p[k];}
    for(const [field,source] of [['byMode','byMode'],['byProfile','byProfile'],['byFamily','byFamily'],['byTargetType','byTargetType']]){const value=normalizeCounterMap(p[source]);if(value===null)return null;s[field]=value;}
    if(p.targetExposure!==undefined){if(!p.targetExposure||typeof p.targetExposure!=='object'||Array.isArray(p.targetExposure))return null;for(const[k,v]of Object.entries(p.targetExposure)){if(!Object.prototype.hasOwnProperty.call(s.targetExposure,k)||!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length>20000)return null;const out={};for(const[key,n]of Object.entries(v)){if(!key||key.length>180||['__proto__','prototype','constructor'].includes(key)||!validCount(n))return null;out[key]=n;}s.targetExposure[k]=out;}}
    if (p.version === 3) { s.appliedTerminalEventIds = p.appliedTerminalEventIds.slice(); s.recentTerminalEventId = p.recentTerminalEventId; }
    return s;
  }
  function create(storage, options = {}) {
    let s = fresh(), timer = null, blocked = false, dirty = false, lastError = null, loaded = false;
    const debounce = Number.isFinite(options.debounceMs) ? options.debounceMs : 1200, onError = typeof options.onError === 'function' ? options.onError : null;
    const cancel = () => { if (timer !== null && typeof clearTimeout === 'function') clearTimeout(timer); timer = null; };
    const persist = () => { if (blocked) return false; dirty = true; try { const result=storage.setItem(STORAGE_KEY, JSON.stringify(s));if(result===false||storage.state?.().writeAvailable===false){lastError=storage.state?.().writeError||new Error('Prompt statistics are in memory but not durably saved.');if(onError)onError(lastError);return false;}dirty=false;lastError=null;return true; } catch (e) { dirty=true; lastError = e; if (onError) onError(e); return false; } };
    const schedule = () => { dirty=true;if (timer !== null || blocked || typeof setTimeout !== 'function') return; timer = setTimeout(() => { timer = null; persist(); }, debounce); };
    function load() {
      cancel(); blocked=false; dirty=false; lastError=null;
      let raw; try { raw = storage.getItem(STORAGE_KEY); } catch (e) { blocked = true; lastError = e; return { ok: false, error: e }; }
      loaded = true;
      if (!raw) { s = fresh(); return { ok: true, created: true, stats: clone(s) }; }
      try { const p = JSON.parse(raw), normalized = normalize(p); if (!normalized) throw new Error('Unsupported prompt-stats format.'); s = normalized; return { ok: true, created: false, migrated: p.version !== 3, stats: clone(s) }; }
      catch (e) { blocked = true; lastError = e; s = fresh(); return { ok: false, blocked: true, error: e, stats: clone(s) }; }
    }
    function incBucket(group, key, field) { key = String(key || 'unknown'); group[key] = group[key] || counter(); group[key][field]++; }
    function exposure(target) {
      const family = String(target.family || 'other'), ex = s.targetExposure[family] || (s.targetExposure[family] = {}), key = String(target.targetType || target.match && target.match.relation || 'unknown');
      ex[key] = (Number(ex[key]) || 0) + 1;
      const m = target.match || {}, inc = (map, k) => { if (k !== null && k !== undefined) map[String(k)] = (Number(map[String(k)]) || 0) + 1; };
      if (Number.isFinite(m.sizeCssPx) && m.sizeCssPx > 0) inc(s.targetExposure.sizeBins, Math.floor(Math.log2(m.sizeCssPx) * 4));
      if (Number.isFinite(m.aspectRatio) && m.aspectRatio > 0) inc(s.targetExposure.proportionBins, Math.floor(Math.log2(Math.max(1, m.aspectRatio)) * 8));
      if (m.rotation && m.rotation.defined && Number.isFinite(m.rotation.degrees)) inc(s.targetExposure.rotationBins, `${m.rotation.periodDegrees || 360}:${Math.floor(m.rotation.degrees / 5)}`);
      if (family === 'direction' && Number.isFinite(m.angleDeg)) inc(s.targetExposure.directionBins, Math.floor((((m.angleDeg % 360) + 360) % 360) / 5));
      if (family === 'corner' && Number.isFinite(m.angleDeg)) inc(s.targetExposure.cornerBins, Math.floor(m.angleDeg / 15));
      if (family === 'relationship') inc(s.targetExposure.relationBins, `${m.aType}|${m.relation}|${m.bType}`);
      if (family === 'composition2d') for (const c of target.constraints || []) if (c.type === 'relation') inc(s.targetExposure.relationBins, `${c.a}|${c.relation}|${c.b}`);
      if (family === 'form' || family === 'formComposition') { const items = family === 'form' ? [target] : (target.items || []); for (const item of items) { const t = item.match && item.match.template || item.template || {}, form = item.targetType || item.form, axis = Number.isFinite(t.axisDeg) ? t.axisDeg : Number.isFinite(t.extrusionAxisDeg) ? t.extrusionAxisDeg : (t.families && t.families[0] && t.families[0].angleDeg); if (Number.isFinite(axis)) inc(s.targetExposure.formPoseBins, `${form}:${Math.floor((((axis % 180) + 180) % 180) / 15)}`); if (Number.isFinite(t.hullSize) && t.hullSize > 0) inc(s.targetExposure.sizeBins, Math.floor(Math.log2(t.hullSize) * 4)); } }
    }
    function shown(target) { if (!loaded || !target) return false; s.shown++; incBucket(s.byMode, target.mode, 'shown'); incBucket(s.byProfile, target.profile || 'varied', 'shown'); incBucket(s.byFamily, target.family, 'shown'); incBucket(s.byTargetType, target.targetType, 'shown'); exposure(target); schedule(); return true; }
    function terminal(kind, target, runtime = {}) { if (!loaded || !['completed', 'skipped', 'stopped'].includes(kind) || !target) return false; s[kind]++; incBucket(s.byMode, target.mode, kind); incBucket(s.byProfile, target.profile || 'varied', kind); incBucket(s.byFamily, target.family, kind); incBucket(s.byTargetType, target.targetType, kind); s[kind + 'VisibleMs'] += Math.max(0, Number(runtime.visibleMs) || 0); s[kind + 'DrawingMs'] += Math.max(0, Number(runtime.drawingMs) || 0); s[kind + 'Strokes'] += Math.max(0, Math.floor(Number(runtime.strokeCount) || 0)); schedule(); return true; }
    function rememberEvent(id) { s.appliedTerminalEventIds.push(id); if (s.appliedTerminalEventIds.length > 128) s.appliedTerminalEventIds.shift(); s.recentTerminalEventId = id; }
    function applyTerminalEvent(event) {
      const id = event && event.terminalEventId;
      if (!validEventId(id) || !['completed', 'skipped', 'stopped'].includes(event.outcome) || !event.target) return { ok: false, error: new Error('Invalid terminal event.') };
      if (s.appliedTerminalEventIds.includes(id)) return { ok: true, duplicate: true };
      if (!terminal(event.outcome, event.target, event.runtime || {})) return { ok: false, error: new Error('Prompt statistics are not loaded.') };
      rememberEvent(id); schedule(); return { ok: true, duplicate: false };
    }
    function reset() { const ids = s.appliedTerminalEventIds.slice(), recent = s.recentTerminalEventId; cancel(); s = fresh(); s.appliedTerminalEventIds = ids; s.recentTerminalEventId = recent; blocked = false; lastError = null; return { ok: persist(), error: lastError }; }
    function flush() { cancel(); return persist(); }
    return { load, shown, terminal, applyTerminalEvent, reset, flush, snapshot: () => clone(s), state: () => ({ blocked, dirty, lastError, loaded }) };
  }
  // Completed outcomes only, grouped the way the prompt card shows them. Pure: reads a snapshot and never writes.
  function completedTally(snapshot) {
    const families = snapshot && snapshot.byFamily || {}, types = snapshot && snapshot.byTargetType || {};
    const done = bucket => Math.max(0, Number(bucket && bucket.completed) || 0);
    const shape = { triangle: done(types.Triangle), rectangle: done(types.Square), circle: done(types.Circle), arch: done(types.Arch) };
    const pattern = { scurve: done(types.SCurve), spiral: done(types.Spiral), figure8: done(types.Figure8), parallel: done(types.ParallelLines) };
    const tally = { line: done(families.direction), angle: done(families.corner), shape, pattern, relationship: done(families.relationship), composition: done(families.composition2d), form: done(families.form) + done(families.formComposition) };
    tally.total = tally.line + tally.angle + shape.triangle + shape.rectangle + shape.circle + shape.arch + pattern.scurve + pattern.spiral + pattern.figure8 + pattern.parallel + tally.relationship + tally.composition + tally.form;
    return tally;
  }
  return { STORAGE_KEY, STORAGE_VERSION, MODES, PROFILES, create, fresh, normalize, completedTally };
});
