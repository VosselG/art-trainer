(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PracticePreferences = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const STORAGE_KEY = 'art-trainer-practice-preferences';
  const VERSION = 1;
  const MAX_TRACE_WIDTH_CSS_PX = 2400;
  const MAX_RULE_TEXT = 400;
  const MAX_RULES = 1000;
  const MAX_INSIGHT_TEXT = 8000;
  const MAX_INSIGHTS = 5000;
  const MIN_BRUSH_SIZE = 1, MAX_BRUSH_SIZE = 100;
  const MIN_THINNEST_LINE = 5, MAX_THINNEST_LINE = 100, DEFAULT_THINNEST_LINE = 25;
  const DEFAULTS = Object.freeze({ version: VERSION, trace: Object.freeze({ enabled: false, opacity: 0.15, widthCssPx: 320, inFront: false }), includeDrawingInBackup: false, strokeRipple: false, panelsRecede: false, speedBrush: false, penPressure: false, thinnestLine: DEFAULT_THINNEST_LINE, brushSize: 1, hotkeys: Object.freeze({}), lastExportRequestedAtMs: null, rules: Object.freeze({ nextId: 1, items: Object.freeze([]) }), insights: Object.freeze({ nextId: 1, items: Object.freeze([]) }) });
  const clone = value => JSON.parse(JSON.stringify(value));
  function validateRules(value) {
    if (value === undefined) return { nextId: 1, items: [] };
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const { nextId, items } = value;
    if (!Number.isSafeInteger(nextId) || nextId < 1 || !Array.isArray(items) || items.length > MAX_RULES) return null;
    const seen = new Set();
    const clean = [];
    let openCount = 0;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
      const { id, text, startedAtMs, endedAtMs, strokes } = item;
      if (!Number.isSafeInteger(id) || id < 1 || id >= nextId || seen.has(id)) return null;
      if (typeof text !== 'string' || text.trim().length < 1 || text.trim().length > MAX_RULE_TEXT) return null;
      if (!Number.isFinite(startedAtMs) || startedAtMs < 0) return null;
      if (endedAtMs !== null && (!Number.isFinite(endedAtMs) || endedAtMs < startedAtMs)) return null;
      if (!Number.isSafeInteger(strokes) || strokes < 0) return null;
      if (endedAtMs === null) {
        openCount += 1;
        if (i !== items.length - 1) return null;
      }
      seen.add(id);
      clean.push({ id, text, startedAtMs, endedAtMs, strokes });
    }
    if (openCount > 1) return null;
    return { nextId, items: clean };
  }
  function validateInsights(value, rules) {
    if (value === undefined) return { nextId: 1, items: [] };
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const { nextId, items } = value;
    if (!Number.isSafeInteger(nextId) || nextId < 1 || !Array.isArray(items) || items.length > MAX_INSIGHTS) return null;
    const ruleIds = new Set(rules.items.map(rule => rule.id));
    const seen = new Set();
    const clean = [];
    for (const item of items) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
      const { id, text, atMs, ruleId, ruleStrokes } = item;
      if (!Number.isSafeInteger(id) || id < 1 || id >= nextId || seen.has(id)) return null;
      if (typeof text !== 'string' || text.trim().length < 1 || text.trim().length > MAX_INSIGHT_TEXT) return null;
      if (!Number.isFinite(atMs) || atMs < 0) return null;
      if (!(ruleId === null && ruleStrokes === null)) {
        if (!Number.isSafeInteger(ruleId) || !ruleIds.has(ruleId)) return null;
        if (!Number.isSafeInteger(ruleStrokes) || ruleStrokes < 0) return null;
      }
      seen.add(id);
      clean.push({ id, text, atMs, ruleId, ruleStrokes });
    }
    return { nextId, items: clean };
  }
  const HOTKEY_BINDING_RE = /^(Ctrl\+)?(Alt\+)?(Shift\+)?[A-Za-z][A-Za-z0-9]{0,23}$/;
  // hotkeys: { actionId: [slot1, slot2] }, each slot a binding such as "KeyN" or "Ctrl+KeyZ", or null. Only actions the owner changed are stored.
  function validateHotkeys(value) {
    if (value === undefined) return {};
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const ids = Object.keys(value);
    if (ids.length > 64) return null;
    const clean = {};
    for (const id of ids) {
      if (!/^[a-z][A-Za-z0-9]{0,31}$/.test(id)) return null;
      const slots = value[id];
      if (!Array.isArray(slots) || slots.length !== 2) return null;
      const pair = [];
      for (const slot of slots) {
        if (slot === null) pair.push(null);
        else if (typeof slot === 'string' && HOTKEY_BINDING_RE.test(slot)) pair.push(slot);
        else return null;
      }
      clean[id] = pair;
    }
    return clean;
  }
  function validate(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value) || value.version !== VERSION) return null;
    const t = value.trace;
    if (!t || typeof t !== 'object' || typeof t.enabled !== 'boolean' || !Number.isFinite(t.opacity) || t.opacity < 0 || t.opacity > 1 || !Number.isInteger(t.widthCssPx) || t.widthCssPx < 64 || t.widthCssPx > MAX_TRACE_WIDTH_CSS_PX || typeof value.includeDrawingInBackup !== 'boolean') return null;
    if (t.inFront !== undefined && typeof t.inFront !== 'boolean') return null;
    if (value.strokeRipple !== undefined && typeof value.strokeRipple !== 'boolean') return null;
    if (value.panelsRecede !== undefined && typeof value.panelsRecede !== 'boolean') return null;
    if (value.speedBrush !== undefined && typeof value.speedBrush !== 'boolean') return null;
    if (value.penPressure !== undefined && typeof value.penPressure !== 'boolean') return null;
    if (value.thinnestLine !== undefined && (!Number.isInteger(value.thinnestLine) || value.thinnestLine < MIN_THINNEST_LINE || value.thinnestLine > MAX_THINNEST_LINE)) return null;
    if (value.brushSize !== undefined && (!Number.isInteger(value.brushSize) || value.brushSize < MIN_BRUSH_SIZE || value.brushSize > MAX_BRUSH_SIZE)) return null;
    const last = value.lastExportRequestedAtMs == null ? null : value.lastExportRequestedAtMs;
    if (last !== null && (!Number.isFinite(last) || last < 0)) return null;
    const rules = validateRules(value.rules);
    if (!rules) return null;
    const insights = validateInsights(value.insights, rules);
    if (!insights) return null;
    const hotkeys = validateHotkeys(value.hotkeys);
    if (!hotkeys) return null;
    return { version: VERSION, trace: { enabled: t.enabled, opacity: t.opacity, widthCssPx: t.widthCssPx, inFront: t.inFront === true }, includeDrawingInBackup: value.includeDrawingInBackup, strokeRipple: value.strokeRipple === true, panelsRecede: value.panelsRecede === true, speedBrush: value.speedBrush === true, penPressure: value.penPressure === true, thinnestLine: value.thinnestLine === undefined ? DEFAULTS.thinnestLine : value.thinnestLine, brushSize: value.brushSize === undefined ? DEFAULTS.brushSize : value.brushSize, lastExportRequestedAtMs: last, rules, insights, hotkeys };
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
    function setStrokeRipple(enabled) {
      if (typeof enabled !== 'boolean') return false;
      const checked = validate({ ...data, strokeRipple: enabled }); if (!checked) return false;
      data = checked; dirty = true; queue(); return true;
    }
    function getStrokeRipple() { return data.strokeRipple === true; }
    function setPanelsRecede(enabled) {
      if (typeof enabled !== 'boolean') return false;
      const checked = validate({ ...data, panelsRecede: enabled }); if (!checked) return false;
      data = checked; dirty = true; queue(); return true;
    }
    function getPanelsRecede() { return data.panelsRecede === true; }
    function setSpeedBrush(enabled) {
      if (typeof enabled !== 'boolean') return false;
      const checked = validate({ ...data, speedBrush: enabled }); if (!checked) return false;
      data = checked; dirty = true; queue(); return true;
    }
    function getSpeedBrush() { return data.speedBrush === true; }
    function setPenPressure(enabled) {
      if (typeof enabled !== 'boolean') return false;
      const checked = validate({ ...data, penPressure: enabled }); if (!checked) return false;
      data = checked; dirty = true; queue(); return true;
    }
    function getPenPressure() { return data.penPressure === true; }
    function setThinnestLine(percent) {
      if (!Number.isInteger(percent) || percent < MIN_THINNEST_LINE || percent > MAX_THINNEST_LINE) return false;
      if (data.thinnestLine === percent) return true;
      const checked = validate({ ...data, thinnestLine: percent }); if (!checked) return false;
      data = checked; dirty = true; queue(); return true;
    }
    function getThinnestLine() { return Number.isInteger(data.thinnestLine) ? data.thinnestLine : DEFAULTS.thinnestLine; }
    function setBrushSize(size) {
      if (!Number.isInteger(size) || size < MIN_BRUSH_SIZE || size > MAX_BRUSH_SIZE) return false;
      if (data.brushSize === size) return true;
      const checked = validate({ ...data, brushSize: size }); if (!checked) return false;
      data = checked; dirty = true; queue(); return true;
    }
    function getBrushSize() { return Number.isInteger(data.brushSize) ? data.brushSize : DEFAULTS.brushSize; }
    function setHotkeys(overrides) {
      const checked = validate({ ...data, hotkeys: overrides }); if (!checked) return false;
      data = checked; dirty = true; queue(); return true;
    }
    function getHotkeys() { return clone(data.hotkeys || {}); }
    function resetHotkeys() { return setHotkeys({}); }
    function setLastExportRequestedAt(ms) {
      if (!Number.isFinite(ms) || ms < 0) return false;
      data.lastExportRequestedAtMs = ms; dirty = true; queue(); return true;
    }
    function normalizeRuleText(text) {
      const clean = String(text).replace(/\s+/g, ' ').trim();
      return clean && clean.length <= MAX_RULE_TEXT ? clean : null;
    }
    function currentRuleIndex() {
      const items = data.rules.items;
      return items.length && items[items.length - 1].endedAtMs === null ? items.length - 1 : -1;
    }
    function commitRules(rules) {
      const checked = validate({ ...data, rules });
      if (!checked) return false;
      data = checked; dirty = true; queue(); return true;
    }
    function startRule(text, nowMs = Date.now()) {
      const clean = normalizeRuleText(text);
      if (!clean) return false;
      const items = data.rules.items.map(item => ({ ...item }));
      const open = currentRuleIndex();
      if (open !== -1) items[open].endedAtMs = Math.max(nowMs, items[open].startedAtMs);
      items.push({ id: data.rules.nextId, text: clean, startedAtMs: nowMs, endedAtMs: null, strokes: 0 });
      return commitRules({ nextId: data.rules.nextId + 1, items });
    }
    function setCurrentRuleText(text) {
      const open = currentRuleIndex();
      const clean = normalizeRuleText(text);
      if (open === -1 || !clean) return false;
      const items = data.rules.items.map(item => ({ ...item }));
      items[open].text = clean;
      return commitRules({ nextId: data.rules.nextId, items });
    }
    function endRule(nowMs = Date.now()) {
      const open = currentRuleIndex();
      if (open === -1) return false;
      const items = data.rules.items.map(item => ({ ...item }));
      items[open].endedAtMs = Math.max(nowMs, items[open].startedAtMs);
      return commitRules({ nextId: data.rules.nextId, items });
    }
    function addRuleStroke() {
      const open = currentRuleIndex();
      if (open === -1) return false;
      data.rules.items[open].strokes += 1; dirty = true; queue(); return true;
    }
    function commitInsights(insights) {
      const checked = validate({ ...data, insights });
      if (!checked) return false;
      data = checked; dirty = true; queue(); return true;
    }
    function addInsight(text, nowMs = Date.now()) {
      const clean = String(text).trim();
      if (!clean || clean.length > MAX_INSIGHT_TEXT) return false;
      const open = currentRuleIndex();
      const rule = open === -1 ? null : data.rules.items[open];
      const items = data.insights.items.map(item => ({ ...item }));
      items.push({ id: data.insights.nextId, text: clean, atMs: nowMs, ruleId: rule ? rule.id : null, ruleStrokes: rule ? rule.strokes : null });
      return commitInsights({ nextId: data.insights.nextId + 1, items });
    }
    function deleteInsight(id) {
      const items = data.insights.items.map(item => ({ ...item }));
      const index = items.findIndex(item => item.id === id);
      if (index === -1) return false;
      items.splice(index, 1);
      return commitInsights({ nextId: data.insights.nextId, items });
    }
    function updateInsight(id, text) {
      const clean = String(text).trim();
      if (!clean || clean.length > MAX_INSIGHT_TEXT) return false;
      const items = data.insights.items.map(item => ({ ...item }));
      const index = items.findIndex(item => item.id === id);
      if (index === -1) return false;
      items[index].text = clean;
      return commitInsights({ nextId: data.insights.nextId, items });
    }
    function replaceValidated(value) {
      const checked = validate(value); if (!checked) return false;
      cancelPendingWrites(); data = checked; blocked = false; rawCorrupt = null; error = null; dirty = true; return persist();
    }
    function resetTracePreferences() { cancelPendingWrites(); const oldBlocked=blocked; blocked=false; data.trace=clone(DEFAULTS.trace); dirty=true; const ok=persist(); if(!ok)blocked=oldBlocked; return ok; }
    function state() { return { blocked, dirty, error: error ? String(error.message || error) : null, rawCorrupt }; }
    return { load, snapshot, setTrace, setStrokeRipple, getStrokeRipple, setPanelsRecede, getPanelsRecede, setSpeedBrush, getSpeedBrush, setPenPressure, getPenPressure, setThinnestLine, getThinnestLine, setBrushSize, getBrushSize, setHotkeys, getHotkeys, resetHotkeys, setLastExportRequestedAt, startRule, setCurrentRuleText, endRule, addRuleStroke, addInsight, deleteInsight, updateInsight, flush: persist, resetTracePreferences, replaceValidated, cancelPendingWrites, state, STORAGE_KEY };
  }
  return { STORAGE_KEY, VERSION, MAX_TRACE_WIDTH_CSS_PX, MIN_THINNEST_LINE, MAX_THINNEST_LINE, DEFAULTS: clone(DEFAULTS), validate, create };
});
