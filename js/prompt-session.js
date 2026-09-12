(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PromptSession = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const STORAGE_KEY = 'art-trainer-prompt-session';
  const STORAGE_VERSION = 2;
  const MODE_KEY = 'art-trainer-prompt-mode';
  const PROFILE_KEY = 'art-trainer-prompt-profile';
  const MODES = Object.freeze(['2d', 'mixed', '3d']);
  const PROFILES = Object.freeze(['simple', 'varied', 'full']);
  const clone = v => JSON.parse(JSON.stringify(v));
  const nowDefault = () => Date.now();
  const validMode = v => MODES.includes(v);
  const validProfile = v => PROFILES.includes(v);
  function fresh(mode, profile) {
    return { version: STORAGE_VERSION, mode: validMode(mode) ? mode : 'mixed', profile: validProfile(profile) ? profile : 'varied', state: 'idle', generation: 0, active: null };
  }
  function normalizeActive(a) {
    if (!a || typeof a !== 'object' || !a.target || typeof a.target.promptId !== 'string') return null;
    return {
      target: clone(a.target),
      shownAtMs: Number.isFinite(a.shownAtMs) ? a.shownAtMs : Date.now(),
      accumulatedVisibleMs: Math.max(0, Number(a.accumulatedVisibleMs) || 0),
      accumulatedDrawingMs: Math.max(0, Number(a.accumulatedDrawingMs) || 0),
      strokeCount: Math.max(0, Math.floor(Number(a.strokeCount) || 0)),
      recognitionBoundaryId: Math.max(0, Math.floor(Number(a.recognitionBoundaryId) || 0)),
      promptRelationshipInstanceIds: Array.isArray(a.promptRelationshipInstanceIds) ? a.promptRelationshipInstanceIds.map(String) : [],
      candidateRevision: Math.max(0, Math.floor(Number(a.candidateRevision) || 0))
    };
  }
  function create(storage, options = {}) {
    if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') throw new Error('PromptSession requires storage.');
    const now = typeof options.now === 'function' ? options.now : nowDefault;
    let data = fresh('mixed', 'varied');
    let visibleSince = null;
    let blocked = false;
    function persist() {
      if (blocked) return false;
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(data));
        storage.setItem(MODE_KEY, data.mode);
        storage.setItem(PROFILE_KEY, data.profile);
        return true;
      } catch (e) { blocked = true; return false; }
    }
    function load() {
      let mode = 'mixed', profile = 'varied';
      try { const m = storage.getItem(MODE_KEY); if (validMode(m)) mode = m; } catch (_) {}
      try { const p = storage.getItem(PROFILE_KEY); if (validProfile(p)) profile = p; } catch (_) {}
      let raw = null;
      try { raw = storage.getItem(STORAGE_KEY); } catch (e) { blocked = true; data = fresh(mode, profile); return { ok:false, error:e, snapshot:snapshot() }; }
      if (!raw) { data = fresh(mode, profile); return { ok:true, created:true, snapshot:snapshot() }; }
      try {
        const p = JSON.parse(raw);
        if (!p || ![1, 2].includes(p.version) || !validMode(p.mode) || !['idle','active','completing'].includes(p.state)) throw new Error('Unsupported prompt-session format.');
        const migrated = p.version === 1;
        data = {
          version: STORAGE_VERSION,
          mode: p.mode,
          profile: p.version === 2 && validProfile(p.profile) ? p.profile : profile,
          state: p.state,
          generation: Math.max(0, Math.floor(Number(p.generation) || 0)),
          active: normalizeActive(p.active)
        };
        if (data.state !== 'idle' && !data.active) throw new Error('Invalid active prompt state.');
        // A completing state cannot prove whether terminal accounting finished before a crash.
        // Normalize to idle to prevent duplicate completion logging.
        if (data.state === 'completing') { data.generation += 1; data.state = 'idle'; data.active = null; }
        else if (data.state === 'active') {
          data.generation += 1;
          data.active.recognitionBoundaryId = 0;
          data.active.promptRelationshipInstanceIds = [];
          data.active.candidateRevision += 1;
          visibleSince = (typeof document === 'undefined' || document.visibilityState !== 'hidden') ? now() : null;
        }
        persist();
        return { ok:true, created:false, migrated, restored:data.state === 'active', snapshot:snapshot() };
      } catch (e) {
        data = fresh(mode, profile);
        try { storage.removeItem(STORAGE_KEY); } catch (_) {}
        return { ok:false, recovered:true, error:e, snapshot:snapshot() };
      }
    }
    function snapshot() {
      const s = clone(data);
      if (s.state === 'active' && visibleSince !== null && typeof document !== 'undefined' && document.visibilityState !== 'hidden') {
        s.active.accumulatedVisibleMs += Math.max(0, now() - visibleSince);
      }
      return s;
    }
    function setMode(mode) { if (!validMode(mode)) return false; data.mode = mode; persist(); return true; }
    function setProfile(profile) { if (!validProfile(profile)) return false; data.profile = profile; persist(); return true; }
    function makeActive(target, recognitionBoundaryId) {
      return { target:clone(target), shownAtMs:now(), accumulatedVisibleMs:0, accumulatedDrawingMs:0, strokeCount:0, recognitionBoundaryId:Math.max(0,recognitionBoundaryId|0), promptRelationshipInstanceIds:[], candidateRevision:0 };
    }
    function start(target, recognitionBoundaryId = 0) {
      if (!target || typeof target.promptId !== 'string') return null;
      data.generation += 1; data.state = 'active'; data.active = makeActive(target, recognitionBoundaryId);
      visibleSince = (typeof document === 'undefined' || document.visibilityState !== 'hidden') ? now() : null;
      persist(); return snapshot();
    }
    // Atomic active/completing -> active transition used by Skip and completion auto-next.
    function replace(target, recognitionBoundaryId = 0) {
      if (!target || typeof target.promptId !== 'string' || !data.active) return null;
      commitVisible(); data.generation += 1; data.state = 'active'; data.active = makeActive(target, recognitionBoundaryId);
      visibleSince = (typeof document === 'undefined' || document.visibilityState !== 'hidden') ? now() : null;
      persist(); return snapshot();
    }
    function commitVisible() {
      if (data.state !== 'active' || !data.active || visibleSince === null) return;
      data.active.accumulatedVisibleMs += Math.max(0, now() - visibleSince); visibleSince = null; persist();
    }
    function resumeVisible() { if (data.state === 'active' && visibleSince === null) visibleSince = now(); }
    function recordStroke(drawingMs) { if (data.state !== 'active' || !data.active) return false; data.active.strokeCount++; if (Number.isFinite(drawingMs) && drawingMs > 0) data.active.accumulatedDrawingMs += drawingMs; persist(); return true; }
    function addRelationshipInstance(id) { if (data.state !== 'active' || !data.active || id == null) return; const s=String(id); if (!data.active.promptRelationshipInstanceIds.includes(s)) data.active.promptRelationshipInstanceIds.push(s); persist(); }
    function bumpCandidateRevision() { if (!data.active) return 0; data.active.candidateRevision++; persist(); return data.active.candidateRevision; }
    function rebase(recognitionBoundaryId = 0, resetAccounting = false) {
      if (data.state !== 'active' || !data.active) return false;
      commitVisible(); data.generation += 1; data.active.recognitionBoundaryId = Math.max(0,recognitionBoundaryId|0); data.active.promptRelationshipInstanceIds=[]; data.active.candidateRevision++;
      if (resetAccounting) { data.active.accumulatedVisibleMs=0; data.active.accumulatedDrawingMs=0; data.active.strokeCount=0; data.active.shownAtMs=now(); }
      visibleSince = (typeof document === 'undefined' || document.visibilityState !== 'hidden') ? now() : null; persist(); return true;
    }
    function beginComplete() { if (data.state !== 'active') return null; commitVisible(); data.state='completing'; persist(); return snapshot(); }
    function terminal(kind) {
      if (!['completed','skipped','stopped'].includes(kind) || !data.active) return null;
      commitVisible(); const finished=clone(data.active), generation=data.generation; data.generation++; data.state='idle'; data.active=null; visibleSince=null; persist();
      return { kind, generation, active:finished };
    }
    function clearActive() { if (data.state === 'idle') return; commitVisible(); data.generation++; data.state='idle'; data.active=null; visibleSince=null; persist(); }
    function state() { return { blocked, state:data.state, generation:data.generation, mode:data.mode, profile:data.profile }; }
    return { load, snapshot, state, setMode, setProfile, start, replace, recordStroke, addRelationshipInstance, bumpCandidateRevision, rebase, beginComplete, terminal, clearActive, commitVisible, resumeVisible, persist };
  }
  return { STORAGE_KEY, MODE_KEY, PROFILE_KEY, STORAGE_VERSION, MODES, PROFILES, create };
});
