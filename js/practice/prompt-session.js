(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PromptSession = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const STORAGE_KEY = 'art-trainer-prompt-session';
  const STORAGE_VERSION = 3;
  const MODE_KEY = 'art-trainer-prompt-mode';
  const PROFILE_KEY = 'art-trainer-prompt-profile';
  const MODES = Object.freeze(['2d', 'mixed', '3d']);
  const PROFILES = Object.freeze(['simple', 'varied', 'full']);
  const CATEGORIES = Object.freeze(['line', 'shape', 'angle', 'arch', 'mixed']);
  const clone = v => JSON.parse(JSON.stringify(v));
  const nowDefault = () => Date.now();
  const validMode = v => MODES.includes(v);
  const validProfile = v => PROFILES.includes(v);
  const validCategory = v => CATEGORIES.includes(v);
  function fresh(mode, profile) {
    return { version: STORAGE_VERSION, mode: validMode(mode) ? mode : 'mixed', profile: validProfile(profile) ? profile : 'varied', category:'mixed', state: 'idle', generation: 0, active: null, pendingTerminal:null, terminalSequence:0, recentTerminalEventId:null };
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
      ,attemptSequence: Math.max(0, Math.floor(Number(a.attemptSequence) || 0))
      ,targetRevision: Math.max(0, Math.floor(Number(a.targetRevision) || 0))
      ,assistance: a.assistance === 'traced' ? 'traced' : 'freehand'
      ,mixedAssistance: !!a.mixedAssistance
      ,assessmentMode: a.assessmentMode === 'fixed-screen' ? 'fixed-screen' : 'translation-aligned'
      ,effectiveTransform: a.effectiveTransform && Number.isFinite(a.effectiveTransform.displayScale) && a.effectiveTransform.displayScale > 0 ? clone(a.effectiveTransform) : null
      ,firstFinalizedAttempt: a.firstFinalizedAttempt && typeof a.firstFinalizedAttempt === 'object' ? clone(a.firstFinalizedAttempt) : null
      ,bestFinalizedAttempt: a.bestFinalizedAttempt && typeof a.bestFinalizedAttempt === 'object' ? clone(a.bestFinalizedAttempt) : null
      ,attemptCount: Math.max(0, Math.floor(Number(a.attemptCount) || 0))
      ,interruptedAttemptCount: Math.max(0, Math.floor(Number(a.interruptedAttemptCount) || 0))
      ,terminalEventId: typeof a.terminalEventId === 'string' ? a.terminalEventId : null
      ,terminalOutcome: ['completed','skipped','stopped'].includes(a.terminalOutcome) ? a.terminalOutcome : null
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
        let durable = true;
        for (const [key,value] of [[STORAGE_KEY,JSON.stringify(data)],[MODE_KEY,data.mode],[PROFILE_KEY,data.profile]]) {
          const result=storage.setItem(key,value);
          if(result===false||storage.state?.().writeAvailable===false)durable=false;
        }
        return durable;
      } catch (e) { return false; }
    }
    function load() {
      blocked = false;
      let mode = 'mixed', profile = 'varied';
      try { const m = storage.getItem(MODE_KEY); if (validMode(m)) mode = m; } catch (_) {}
      try { const p = storage.getItem(PROFILE_KEY); if (validProfile(p)) profile = p; } catch (_) {}
      let raw = null;
      try { raw = storage.getItem(STORAGE_KEY); } catch (e) { blocked = true; data = fresh(mode, profile); return { ok:false, error:e, snapshot:snapshot() }; }
      if (!raw) { data = fresh(mode, profile); return { ok:true, created:true, snapshot:snapshot() }; }
      try {
        const p = JSON.parse(raw);
        if (!p || ![1, 2, 3].includes(p.version) || !validMode(p.mode) || !['idle','active','completing'].includes(p.state)) throw new Error('Unsupported prompt-session format.');
        const migrated = p.version === 1;
        data = {
          version: STORAGE_VERSION,
          mode: p.mode,
          profile: p.version >= 2 && validProfile(p.profile) ? p.profile : profile,
          category: p.version === 3 && validCategory(p.category) ? p.category : 'mixed',
          state: p.state,
          generation: Math.max(0, Math.floor(Number(p.generation) || 0)),
          active: normalizeActive(p.active),
          pendingTerminal: p.version === 3 && p.pendingTerminal && typeof p.pendingTerminal === 'object' ? clone(p.pendingTerminal) : null,
          terminalSequence: p.version === 3 && Number.isSafeInteger(p.terminalSequence) && p.terminalSequence >= 0 ? p.terminalSequence : 0,
          recentTerminalEventId: p.version === 3 && typeof p.recentTerminalEventId === 'string' ? p.recentTerminalEventId : null
        };
        if (data.state !== 'idle' && !data.active) throw new Error('Invalid active prompt state.');
        if (data.pendingTerminal && (typeof data.pendingTerminal.terminalEventId !== 'string' || !['completed','skipped','stopped'].includes(data.pendingTerminal.outcome) || !data.pendingTerminal.target)) throw new Error('Invalid pending terminal event.');
        // Replay pending outcomes after the stores are initialized. A completed
        // acknowledgement without a pending outcome was already accounted.
        if (data.state === 'completing' && !data.pendingTerminal) { data.generation += 1; data.state = 'idle'; data.active = null; }
        else if (data.state === 'active' && data.active.terminalEventId && !data.pendingTerminal) { data.generation += 1; data.state = 'idle'; data.active = null; }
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
    function setCategory(category) { if (!validCategory(category)) return false; data.category = category; persist(); return true; }
    function makeActive(target, recognitionBoundaryId) {
      return { target:clone(target), shownAtMs:now(), accumulatedVisibleMs:0, accumulatedDrawingMs:0, strokeCount:0, recognitionBoundaryId:Math.max(0,recognitionBoundaryId|0), promptRelationshipInstanceIds:[], candidateRevision:0, attemptSequence:0, targetRevision:0, assistance:'freehand', mixedAssistance:false, assessmentMode:'translation-aligned', effectiveTransform:null, firstFinalizedAttempt:null, bestFinalizedAttempt:null, attemptCount:0, interruptedAttemptCount:0, terminalEventId:null, terminalOutcome:null };
    }
    function start(target, recognitionBoundaryId = 0) {
      if (!target || typeof target.promptId !== 'string' || data.pendingTerminal) return null;
      data.generation += 1; data.state = 'active'; data.active = makeActive(target, recognitionBoundaryId);
      visibleSince = (typeof document === 'undefined' || document.visibilityState !== 'hidden') ? now() : null;
      persist(); return snapshot();
    }
    // Atomic active/completing -> active transition used by Skip and completion auto-next.
    function replace(target, recognitionBoundaryId = 0) {
      if (!target || typeof target.promptId !== 'string' || !data.active || data.pendingTerminal) return null;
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
    function beginAttempt(recognitionBoundaryId = 0, targetChanged = false) { if(data.state!=='active'||!data.active)return null;data.active.attemptSequence++;data.active.candidateRevision++;data.active.recognitionBoundaryId=Math.max(0,recognitionBoundaryId);if(targetChanged)data.active.targetRevision++;persist();return data.active.attemptSequence; }
    function recordFinalizedAttempt(metrics) { if(data.state!=='active'||!data.active||!metrics||typeof metrics!=='object')return false;const value=clone(metrics);data.active.attemptCount++;if(Number.isFinite(value.quality)){if(!data.active.firstFinalizedAttempt)data.active.firstFinalizedAttempt=value;if(!data.active.bestFinalizedAttempt||value.quality>data.active.bestFinalizedAttempt.quality)data.active.bestFinalizedAttempt=value;}persist();return true; }
    function recordInterruptedAttempt(hadInk) { if(data.state!=='active'||!data.active)return false;if(hadInk)data.active.interruptedAttemptCount++;data.active.candidateRevision++;persist();return true; }
    function setAssessmentContext(context={}) { if(data.state!=='active'||!data.active)return false;const a=data.active;const nextAssistance=context.visibleTrace?'traced':a.assistance;const nextMode=context.visibleTrace?'fixed-screen':'translation-aligned';if(nextAssistance!==a.assistance){if(a.firstFinalizedAttempt||a.bestFinalizedAttempt)a.mixedAssistance=true;else a.assistance=nextAssistance;}if(context.effectiveTransform)a.effectiveTransform=clone(context.effectiveTransform);a.assessmentMode=nextMode;if(context.targetChanged){a.targetRevision++;a.candidateRevision++;}persist();return true; }
    function rebase(recognitionBoundaryId = 0, resetAccounting = false) {
      if (data.state !== 'active' || !data.active) return false;
      commitVisible(); data.generation += 1; data.active.recognitionBoundaryId = Math.max(0,recognitionBoundaryId|0); data.active.promptRelationshipInstanceIds=[]; data.active.candidateRevision++;
      if (resetAccounting) { data.active.accumulatedVisibleMs=0; data.active.accumulatedDrawingMs=0; data.active.strokeCount=0; data.active.shownAtMs=now(); data.active.firstFinalizedAttempt=null; data.active.bestFinalizedAttempt=null; data.active.attemptCount=0; data.active.interruptedAttemptCount=0; data.active.mixedAssistance=false; }
      visibleSince = (typeof document === 'undefined' || document.visibilityState !== 'hidden') ? now() : null; persist(); return true;
    }
    function nextTerminalEventId() { if (data.pendingTerminal) return data.pendingTerminal.terminalEventId; if (data.active && data.active.terminalEventId) return data.active.terminalEventId; return data.active ? `${data.active.target.promptId}:terminal:${data.terminalSequence + 1}` : null; }
    function prepareTerminal(event) {
      if (data.pendingTerminal) return data.pendingTerminal.outcome === event?.outcome ? { ok:true, duplicate:true, persisted:!blocked, event:clone(data.pendingTerminal) } : { ok:false, error:new Error('A different terminal event is awaiting recovery.') };
      if (data.state !== 'active' || !data.active || !event || !['completed','skipped','stopped'].includes(event.outcome)) return { ok:false, error:new Error('No active prompt can be finalized.') };
      commitVisible();
      const terminalEventId = event.terminalEventId || nextTerminalEventId();
      if (terminalEventId !== nextTerminalEventId()) return { ok:false, error:new Error('Terminal event sequence changed before it could be saved.') };
      data.terminalSequence++;
      data.active.terminalEventId = terminalEventId;
      data.active.terminalOutcome = event.outcome;
      data.pendingTerminal = clone(Object.assign({}, event, { terminalEventId, target:event.target || data.active.target }));
      const persisted = persist();
      return { ok:true, duplicate:false, persisted, event:clone(data.pendingTerminal) };
    }
    function applyTerminalAccountedState(pending,endPrompt=false){
      data.pendingTerminal = null;
      data.recentTerminalEventId = pending.terminalEventId;
      if (endPrompt || pending.outcome === 'stopped') { data.generation++; data.state='idle'; data.active=null; visibleSince=null; }
      else if (pending.outcome === 'completed') { data.state = 'completing'; if (data.active) { data.active.terminalEventId=pending.terminalEventId; data.active.terminalOutcome='completed'; } }
      else if (data.active) { data.state='active'; data.active.terminalEventId=pending.terminalEventId; data.active.terminalOutcome='skipped'; }
      return true;
    }
    function markTerminalAccounted(terminalEventId, endPrompt = false) {
      const pending = data.pendingTerminal;
      if (!pending || pending.terminalEventId !== terminalEventId) return false;
      const before = clone(data);
      applyTerminalAccountedState(pending,endPrompt);
      if (persist()) return true;
      data = before;
      return false;
    }
    function markTerminalAccountedVolatile(terminalEventId,endPrompt=false){
      const pending=data.pendingTerminal;if(!pending||pending.terminalEventId!==terminalEventId)return false;
      applyTerminalAccountedState(pending,endPrompt);return true;
    }
    function discardPendingTerminal() {
      const pending=data.pendingTerminal,hasStaleActive=!!(data.active&&(data.active.terminalEventId||data.active.terminalOutcome));
      if(!pending&&!hasStaleActive)return true;
      const before=clone(data);
      data.pendingTerminal=null;if(pending)data.recentTerminalEventId=pending.terminalEventId;
      if(data.active){data.active.terminalEventId=null;data.active.terminalOutcome=null;data.state='active';}
      if(persist())return true;
      data=before;return false;
    }
    function beginComplete() { if (data.pendingTerminal && data.pendingTerminal.outcome !== 'completed') return null; if (data.state === 'completing') return snapshot(); if (data.state !== 'active') return null; commitVisible(); data.state='completing'; persist(); return snapshot(); }
    function terminal(kind) {
      if (!['completed','skipped','stopped'].includes(kind) || !data.active || data.pendingTerminal) return null;
      commitVisible(); const finished=clone(data.active), generation=data.generation; data.generation++; data.state='idle'; data.active=null; visibleSince=null; persist();
      return { kind, generation, active:finished };
    }
    function clearActive() { if (data.state === 'idle' || data.pendingTerminal) return false; commitVisible(); data.generation++; data.state='idle'; data.active=null; visibleSince=null; persist(); return true; }
    function state() { return { blocked, state:data.state, generation:data.generation, mode:data.mode, profile:data.profile, category:data.category, pendingTerminal:!!data.pendingTerminal }; }
    return { load, snapshot, state, setMode, setProfile, setCategory, start, replace, recordStroke, addRelationshipInstance, bumpCandidateRevision, beginAttempt, recordFinalizedAttempt, recordInterruptedAttempt, setAssessmentContext, rebase, nextTerminalEventId, prepareTerminal, markTerminalAccounted, markTerminalAccountedVolatile, discardPendingTerminal, beginComplete, terminal, clearActive, commitVisible, resumeVisible, persist };
  }
  return { STORAGE_KEY, MODE_KEY, PROFILE_KEY, STORAGE_VERSION, MODES, PROFILES, CATEGORIES, create };
});
