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
  // Stroke lock: the owner picks the goal, from 1 up to this many strokes.
  const MIN_LOCK_GOAL = 1, MAX_LOCK_GOAL = 2000;
  const MIN_THINNEST_LINE = 5, MAX_THINNEST_LINE = 100, DEFAULT_THINNEST_LINE = 25;
  // Perspective guides: lines shown from each vanishing point (about this many; up to twice as many are visible) and the guide strength in percent.
  const MIN_PERSPECTIVE_LINES = 2, MAX_PERSPECTIVE_LINES = 40, MIN_PERSPECTIVE_STRENGTH = 5, MAX_PERSPECTIVE_STRENGTH = 100;
  const PERSPECTIVE_STROKE_KEYS = ['off', 'one', 'two', 'three'];
  const PERSPECTIVE_AXES = ['x', 'y', 'z'];
  const DEFAULTS = Object.freeze({ version: VERSION, trace: Object.freeze({ enabled: false, opacity: 0.15, widthCssPx: 320, inFront: false }), includeDrawingInBackup: false, strokeRipple: false, panelsRecede: true, speedBrush: false, penPressure: false, thinnestLine: DEFAULT_THINNEST_LINE, brushSize: 1, hotkeys: Object.freeze({}), perspective: Object.freeze({ strokes: Object.freeze({ off: 0, one: 0, two: 0, three: 0 }), lines: Object.freeze({ x: 8, y: 8, z: 8 }), strength: 25 }), lastExportRequestedAtMs: null, rules: Object.freeze({ nextId: 1, items: Object.freeze([]) }), insights: Object.freeze({ nextId: 1, items: Object.freeze([]) }) });
  const clone = value => JSON.parse(JSON.stringify(value));
  // rules: items { id, text, startedAtMs, endedAtMs, strokes, goal, released }. A rule is a locked rule: goal (1 to 2000) is the stroke goal it was locked for, strokes counts from the press.
  // goal is null on rules made before the rule and the lock became one step. released is true when the owner ended the lock early (Release lock): the rule keeps its strokes and goal and is tagged as not counted.
  // legacyLock is the old separate lock record ({ ruleId, goal, done }) of a save made before: it is folded into its open rule (goal = the lock goal, strokes = what was drawn under the lock).
  // An open rule must have a goal and fewer strokes than it; an old open rule without a lock, or one at its goal, is closed at nowMs.
  function validateRules(value, legacyLock, nowMs) {
    if (value === undefined) return legacyLock ? null : { nextId: 1, items: [] };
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
      const goal = item.goal === undefined ? null : item.goal;
      const released = item.released === undefined ? false : item.released;
      if (!Number.isSafeInteger(id) || id < 1 || id >= nextId || seen.has(id)) return null;
      if (typeof text !== 'string' || text.trim().length < 1 || text.trim().length > MAX_RULE_TEXT) return null;
      if (!Number.isFinite(startedAtMs) || startedAtMs < 0) return null;
      if (endedAtMs !== null && (!Number.isFinite(endedAtMs) || endedAtMs < startedAtMs)) return null;
      if (!Number.isSafeInteger(strokes) || strokes < 0) return null;
      if (goal !== null && (!Number.isInteger(goal) || goal < MIN_LOCK_GOAL || goal > MAX_LOCK_GOAL)) return null;
      if (typeof released !== 'boolean' || (released && (goal === null || endedAtMs === null))) return null;
      if (endedAtMs === null) {
        openCount += 1;
        if (i !== items.length - 1) return null;
      }
      seen.add(id);
      clean.push({ id, text, startedAtMs, endedAtMs, strokes, goal, released });
    }
    if (openCount > 1) return null;
    const last = clean[clean.length - 1];
    const open = last && last.endedAtMs === null ? last : null;
    if (legacyLock && (!open || open.goal !== null || open.id !== legacyLock.ruleId)) return null;
    if (open) {
      if (legacyLock) { open.goal = legacyLock.goal; open.strokes = legacyLock.done; }
      else if (open.goal === null || open.strokes >= open.goal) open.endedAtMs = Math.max(nowMs, open.startedAtMs);
    }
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
      const pinned = item.pinned === undefined ? false : item.pinned; // optional: a save made before pinning loads as not pinned
      if (typeof pinned !== 'boolean') return null;
      if (!Number.isSafeInteger(id) || id < 1 || id >= nextId || seen.has(id)) return null;
      if (typeof text !== 'string' || text.trim().length < 1 || text.trim().length > MAX_INSIGHT_TEXT) return null;
      if (!Number.isFinite(atMs) || atMs < 0) return null;
      if (!(ruleId === null && ruleStrokes === null)) {
        if (!Number.isSafeInteger(ruleId) || !ruleIds.has(ruleId)) return null;
        if (!Number.isSafeInteger(ruleStrokes) || ruleStrokes < 0) return null;
      }
      seen.add(id);
      clean.push({ id, text, atMs, ruleId, ruleStrokes, pinned });
    }
    return { nextId, items: clean };
  }
  // The old lock record of a save made before the rule and the lock became one step: null (none), false (invalid) or { ruleId, goal, done }. validateRules folds it into the open rule; it is never written again.
  function validateLegacyLock(value) {
    if (value === undefined || value === null) return null;
    if (typeof value !== 'object' || Array.isArray(value)) return false;
    const { ruleId, goal, done } = value;
    if (!Number.isSafeInteger(ruleId) || !Number.isInteger(goal) || goal < MIN_LOCK_GOAL || goal > MAX_LOCK_GOAL) return false;
    if (!Number.isInteger(done) || done < 0 || done >= goal) return false;
    return { ruleId, goal, done };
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
  // perspective: { strokes: { off, one, two, three }, lines: { x, y, z }, strength }. A missing field loads as the default.
  function validatePerspective(value) {
    if (value === undefined) return clone(DEFAULTS.perspective);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const s = value.strokes, l = value.lines;
    if (!s || typeof s !== 'object' || !l || typeof l !== 'object') return null;
    const strokes = {}, lines = {};
    for (const key of PERSPECTIVE_STROKE_KEYS) {
      if (!Number.isSafeInteger(s[key]) || s[key] < 0) return null;
      strokes[key] = s[key];
    }
    for (const axis of PERSPECTIVE_AXES) {
      if (!Number.isInteger(l[axis]) || l[axis] < MIN_PERSPECTIVE_LINES || l[axis] > MAX_PERSPECTIVE_LINES) return null;
      lines[axis] = l[axis];
    }
    if (!Number.isInteger(value.strength) || value.strength < MIN_PERSPECTIVE_STRENGTH || value.strength > MAX_PERSPECTIVE_STRENGTH) return null;
    return { strokes, lines, strength: value.strength };
  }
  function validate(value, nowMs = Date.now()) {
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
    const legacyLock = validateLegacyLock(value.lock);
    if (legacyLock === false) return null;
    const rules = validateRules(value.rules, legacyLock, nowMs);
    if (!rules) return null;
    const insights = validateInsights(value.insights, rules);
    if (!insights) return null;
    const hotkeys = validateHotkeys(value.hotkeys);
    if (!hotkeys) return null;
    const perspective = validatePerspective(value.perspective);
    if (!perspective) return null;
    return { version: VERSION, trace: { enabled: t.enabled, opacity: t.opacity, widthCssPx: t.widthCssPx, inFront: t.inFront === true }, includeDrawingInBackup: value.includeDrawingInBackup, strokeRipple: value.strokeRipple === true, panelsRecede: value.panelsRecede === true, speedBrush: value.speedBrush === true, penPressure: value.penPressure === true, thinnestLine: value.thinnestLine === undefined ? DEFAULTS.thinnestLine : value.thinnestLine, brushSize: value.brushSize === undefined ? DEFAULTS.brushSize : value.brushSize, lastExportRequestedAtMs: last, rules, insights, hotkeys, perspective };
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
      // While the stroke lock runs, Trace stays as it is (the other trace settings, opacity and width, stay free).
      if (lockedNow() && patch.enabled !== undefined && patch.enabled !== data.trace.enabled) return false;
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
    function commitPerspective(next) {
      const checked = validate({ ...data, perspective: next }); if (!checked) return false;
      data = checked; dirty = true; queue(); return true;
    }
    function getPerspective() { return clone(data.perspective || DEFAULTS.perspective); }
    function setPerspectiveLines(axis, count) {
      if (!PERSPECTIVE_AXES.includes(axis) || !Number.isInteger(count) || count < MIN_PERSPECTIVE_LINES || count > MAX_PERSPECTIVE_LINES) return false;
      if (data.perspective.lines[axis] === count) return true;
      return commitPerspective({ ...data.perspective, lines: { ...data.perspective.lines, [axis]: count } });
    }
    function setPerspectiveStrength(percent) {
      if (!Number.isInteger(percent) || percent < MIN_PERSPECTIVE_STRENGTH || percent > MAX_PERSPECTIVE_STRENGTH) return false;
      if (data.perspective.strength === percent) return true;
      return commitPerspective({ ...data.perspective, strength: percent });
    }
    // One more stroke drawn with the given mode (0 = off, 1 to 3 points). The caller counts a stroke only when it also counts in the Strokes total.
    function addPerspectiveStroke(mode) {
      const key = PERSPECTIVE_STROKE_KEYS[mode];
      if (!key) return false;
      data.perspective.strokes[key] += 1; dirty = true; queue(); return true;
    }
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
    // A rule is always a locked rule: lockRule makes it, it closes by itself at its goal (addRuleStroke), and Release lock ends it early. So the open rule is the lock.
    function lockedNow() { return currentRuleIndex() !== -1; }
    // Makes a rule and locks it in one step. The goal is the owner's: the app never picks one.
    function lockRule(text, goal, nowMs = Date.now()) {
      if (lockedNow()) return false;
      const clean = normalizeRuleText(text);
      if (!clean || !Number.isInteger(goal) || goal < MIN_LOCK_GOAL || goal > MAX_LOCK_GOAL) return false;
      const items = data.rules.items.map(item => ({ ...item }));
      items.push({ id: data.rules.nextId, text: clean, startedAtMs: nowMs, endedAtMs: null, strokes: 0, goal, released: false });
      return commitRules({ nextId: data.rules.nextId + 1, items });
    }
    function addRuleStroke(nowMs = Date.now()) {
      const open = currentRuleIndex();
      if (open === -1) return false;
      const rule = data.rules.items[open];
      rule.strokes += 1;
      // At the goal the rule closes into Past rules by itself (no message, no mark).
      if (rule.strokes >= rule.goal) rule.endedAtMs = Math.max(nowMs, rule.startedAtMs);
      dirty = true; queue(); return true;
    }
    // The lock is the open rule: { ruleId, goal, done } while it runs (done is the strokes drawn since the press), null otherwise.
    function getLock() {
      const open = currentRuleIndex();
      if (open === -1) return null;
      const rule = data.rules.items[open];
      return { ruleId: rule.id, goal: rule.goal, done: rule.strokes };
    }
    // Ends the lock early. The rule stays in Past rules with its wording and the strokes drawn so far, tagged as released (not counted).
    function releaseLock(nowMs = Date.now()) {
      const open = currentRuleIndex();
      if (open === -1) return false;
      const items = data.rules.items.map(item => ({ ...item }));
      items[open].endedAtMs = Math.max(nowMs, items[open].startedAtMs);
      items[open].released = true;
      return commitRules({ nextId: data.rules.nextId, items });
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
      items.push({ id: data.insights.nextId, text: clean, atMs: nowMs, ruleId: rule ? rule.id : null, ruleStrokes: rule ? rule.strokes : null, pinned: false });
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
    function setInsightPinned(id, pinned) {
      if (typeof pinned !== 'boolean') return false;
      const items = data.insights.items.map(item => ({ ...item }));
      const index = items.findIndex(item => item.id === id);
      if (index === -1) return false;
      items[index].pinned = pinned;
      return commitInsights({ nextId: data.insights.nextId, items });
    }
    function replaceValidated(value) {
      const checked = validate(value); if (!checked) return false;
      cancelPendingWrites(); data = checked; blocked = false; rawCorrupt = null; error = null; dirty = true; return persist();
    }
    function resetTracePreferences() { cancelPendingWrites(); const oldBlocked=blocked; blocked=false; const keepTraceOn=lockedNow()?data.trace.enabled:DEFAULTS.trace.enabled;data.trace=clone(DEFAULTS.trace);data.trace.enabled=keepTraceOn; dirty=true; const ok=persist(); if(!ok)blocked=oldBlocked; return ok; }
    function state() { return { blocked, dirty, error: error ? String(error.message || error) : null, rawCorrupt }; }
    return { load, snapshot, setTrace, setStrokeRipple, getStrokeRipple, setPanelsRecede, getPanelsRecede, setSpeedBrush, getSpeedBrush, setPenPressure, getPenPressure, setThinnestLine, getThinnestLine, setBrushSize, getBrushSize, setHotkeys, getHotkeys, resetHotkeys, getPerspective, setPerspectiveLines, setPerspectiveStrength, addPerspectiveStroke, setLastExportRequestedAt, lockRule, addRuleStroke, getLock, releaseLock, addInsight, deleteInsight, updateInsight, setInsightPinned, flush: persist, resetTracePreferences, replaceValidated, cancelPendingWrites, state, STORAGE_KEY };
  }
  return { STORAGE_KEY, VERSION, MAX_TRACE_WIDTH_CSS_PX, MIN_THINNEST_LINE, MAX_THINNEST_LINE, MIN_LOCK_GOAL, MAX_LOCK_GOAL, MIN_PERSPECTIVE_LINES, MAX_PERSPECTIVE_LINES, MIN_PERSPECTIVE_STRENGTH, MAX_PERSPECTIVE_STRENGTH, DEFAULTS: clone(DEFAULTS), validate, create };
});
