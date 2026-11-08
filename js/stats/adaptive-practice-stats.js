(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.AdaptivePracticeStats = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const STORAGE_KEY = 'art-trainer-adaptive-practice';
  const VERSION = 1, LEARNER_VERSION = 1, EVALUATOR_VERSION = 1;
  const ASSISTANCE = ['freehand', 'traced'];
  const CATEGORIES = ['line','shape','angle'];
  const SHAPES = ['Triangle', 'Square', 'Circle'];
  const FORMS = ['Box', 'TriangularPrism', 'Cylinder', 'Pyramid', 'Sphere', 'Cone'];
  const clone = x => JSON.parse(JSON.stringify(x));
  const safeInt = x => Number.isSafeInteger(x) && x >= 0;
  const finite = x => Number.isFinite(x);
  function fresh(now = Date.now()) {
    return { version: VERSION, learnerVersion: LEARNER_VERSION, evaluatorVersion: EVALUATOR_VERSION, startedAtMs: now, lastUpdatedAtMs: now, promptOrdinal: 0, qualityObservationCount: 0,
      totals: { shown: 0, completed: 0, skipped: 0, stopped: 0, eligibleQuality: 0, unavailableQuality: 0, interruptedAttempts: 0, mixedAssistancePrompts: 0, observationsByAssistance: { freehand: 0, traced: 0 }, qualityObservationsByCategoryAssistance:{freehand:{line:0,shape:0,angle:0},traced:{line:0,shape:0,angle:0}} },
      namespaces: { freehand: { rows: {} }, traced: { rows: {} } }, recentDescriptors: [], recentSummaries: [], summariesPruned: 0, earliestRetainedAtMs: null, appliedTerminalEventIds: [] };
  }
  function validFeatureKey(key) {
    if (typeof key !== 'string' || key.length > 180 || key.includes('__proto__') || key.includes('constructor') || key.includes('prototype')) return false;
    let m;
    if ((m = /^line\|orientation\|([0-9]|1[0-9]|2[0-3])$/.exec(key))) return true;
    if ((m = /^line\|length\|([0-2])$/.exec(key))) return true;
    if (/^angle\|(?:interior|orientation)\|(?:[0-9]|1[0-9]|2[0-3])$/.test(key)) return true;
    if (/^angle\|(?:ratio|size)\|[0-2]$/.test(key)) return true;
    if (/^shape\|(Triangle|Square|Circle|Arch)\|size\|[0-2]$/.test(key)) return true;
    if (/^shape\|(Triangle|Square|Circle|Arch)\|proportion\|[0-3]$/.test(key)) return true;
    if (/^shape\|(Square|Circle)\|rotation\|(90|180)\|(?:[0-5]|1[01])$/.test(key)) return true;
    if (/^shape\|Triangle\|rotation\|(120|360)\|(?:[0-7]|1[0-9]|2[0-3])$/.test(key)) return true;
    if (/^shape\|Arch\|rotation\|360\|(?:[0-9]|1[0-9]|2[0-3])$/.test(key)) return true;
    if (/^shape\|Triangle\|subtype\|(equilateral|narrow-tall|broad-flat)$/.test(key)) return true;
    if (/^form\|(Box|TriangularPrism|Cylinder|Pyramid|Sphere|Cone)\|size\|[0-2]$/.test(key)) return true;
    if (/^form\|(Box|TriangularPrism|Cylinder|Pyramid|Sphere|Cone)\|axis\|(?:[0-9]|1[01])$/.test(key)) return true;
    if (/^form\|(Box|TriangularPrism|Cylinder|Pyramid|Sphere|Cone)\|proportion\|[0-3]$/.test(key)) return true;
    if (/^relationship\|(?:Triangle|Square|Circle)\+(?:Triangle|Square|Circle)\|(contains|overlaps|touches)(?:\|(ab|ba))?$/.test(key)) return true;
    if (/^composition\|(2|3)\|(near|medium|far)$/.test(key)) return true;
    if (/^joint\|line\|orientation=(?:[0-9]|1[0-9]|2[0-3])\|length=[0-2]$/.test(key)) return true;
    if (/^joint\|angle\|interior=(?:[0-9])\|orientation=(?:[0-9]|1[0-9]|2[0-3])\|ratio=[0-2]$/.test(key)) return true;
    if (/^joint\|shape\|(Square|Circle)\|size=[0-2](?:\|rotation=90:[0-5]|\|rotation=180:(?:[0-9]|1[01]))?\|proportion=[0-3]$/.test(key)) return true;
    if (/^joint\|shape\|Arch\|size=[0-2]\|rotation=360:(?:[0-9]|1[0-9]|2[0-3])\|proportion=[0-3]$/.test(key)) return true;
    if (/^joint\|shape\|Triangle\|size=[0-2]\|rotation=120:[0-7]\|subtype=equilateral$/.test(key)) return true;
    if (/^joint\|shape\|Triangle\|size=[0-2]\|rotation=360:(?:[0-9]|1[0-9]|2[0-3])\|subtype=(narrow-tall|broad-flat)$/.test(key)) return true;
    if (/^joint\|form\|(Box|TriangularPrism|Cylinder|Pyramid|Sphere|Cone)\|size=[0-2]\|axis=(?:[0-9]|1[01])$/.test(key)) return true;
    return false;
  }
  function rowFresh() { return { observations: 0, exposureCount: 0, alpha: 2, beta: 2, qualitySum: 0, qualitySumSquares: 0, emaQuality: null, lastObservedAtMs: null, lastPresentedOrdinal: null, componentErrorSums: {}, componentObservationCounts: {} }; }
  function normalizeRow(r) {
    if (!r || typeof r !== 'object' || Array.isArray(r) || !safeInt(r.observations) || !safeInt(r.exposureCount) || !finite(r.alpha) || !finite(r.beta) || r.alpha < 2 || r.beta < 2 || !finite(r.qualitySum) || !finite(r.qualitySumSquares) || (r.emaQuality !== null && (!finite(r.emaQuality) || r.emaQuality < 0 || r.emaQuality > 1)) || (r.lastObservedAtMs !== null && (!finite(r.lastObservedAtMs) || r.lastObservedAtMs < 0)) || (r.lastPresentedOrdinal !== null && !safeInt(r.lastPresentedOrdinal))) return null;
    if (r.qualitySum > r.observations + 1e-8 || r.qualitySumSquares > r.observations + 1e-8 || Object.keys(r.componentErrorSums || {}).some(k => !finite(r.componentErrorSums[k]) || r.componentErrorSums[k] < 0) || Object.keys(r.componentObservationCounts || {}).some(k => !safeInt(r.componentObservationCounts[k]) || r.componentObservationCounts[k] > r.observations)) return null;
    return { observations:r.observations, exposureCount:r.exposureCount, alpha:r.alpha, beta:r.beta, qualitySum:r.qualitySum, qualitySumSquares:r.qualitySumSquares, emaQuality:r.emaQuality, lastObservedAtMs:r.lastObservedAtMs, lastPresentedOrdinal:r.lastPresentedOrdinal, componentErrorSums:clone(r.componentErrorSums || {}), componentObservationCounts:clone(r.componentObservationCounts || {}) };
  }
  function normalizeSummary(s) {
    if (!s || typeof s !== 'object' || typeof s.terminalEventId !== 'string' || s.terminalEventId.length > 180 || !finite(s.occurredAtMs) || !['completed','skipped','stopped'].includes(s.outcome) || !ASSISTANCE.includes(s.assistance) || !['line','shape','angle'].includes(s.category)) return null;
    try { const encoded = JSON.stringify(s); if (encoded.length > 12000) return null; } catch (_) { return null; }
    return clone(s);
  }
  function normalizeNoveltyDescriptor(d) {
    if(!d||typeof d!=='object'||Array.isArray(d)||typeof d.family!=='string'||d.family.length>32||!safeInt(d.itemCount)||d.itemCount>3||!Array.isArray(d.items)||d.items.length>3||!Array.isArray(d.layoutVectors)||d.layoutVectors.length>3||!Array.isArray(d.relationTopology)||d.relationTopology.length>3||!Array.isArray(d.formPair)||d.formPair.length>2)return null;
    const nullableNumber=(v,min,max)=>v===null||(finite(v)&&v>=min&&v<=max);
    if(!(d.targetType===null||typeof d.targetType==='string'&&d.targetType.length<=40)||!(d.relation===null||typeof d.relation==='string'&&d.relation.length<=24)||d.relationTopology.some(x=>typeof x!=='string'||x.length>80)||d.formPair.some(x=>typeof x!=='string'||x.length>40))return null;
    const items=[];for(const item of d.items){if(!item||typeof item!=='object'||typeof item.type!=='string'||item.type.length>40||!nullableNumber(item.size,0,1e6)||!nullableNumber(item.proportion,0,1e6)||!nullableNumber(item.rotation,0,360)||!nullableNumber(item.rotationPeriod,0,360)||!nullableNumber(item.formAxis,0,180)||!nullableNumber(item.scale,0,1e6))return null;items.push({type:item.type,size:item.size,proportion:item.proportion,rotation:item.rotation,rotationPeriod:item.rotationPeriod,formAxis:item.formAxis,scale:item.scale});}
    const layoutVectors=[];for(const v of d.layoutVectors){if(!v||!finite(v.angle)||v.angle<0||v.angle>360||!finite(v.dist)||v.dist<0||v.dist>1e6)return null;layoutVectors.push({angle:v.angle,dist:v.dist});}
    return{family:d.family,targetType:d.targetType,itemCount:d.itemCount,relation:d.relation,relationTopology:d.relationTopology.slice(),items,layoutVectors,formPair:d.formPair.slice()};
  }
  function normalizeRecentDescriptor(d) {
    if(!d||typeof d!=='object'||Array.isArray(d)||typeof d.leafKey!=='string'||d.leafKey.length>2048||!Array.isArray(d.featureKeys)||d.featureKeys.length>16||d.featureKeys.some(k=>!validFeatureKey(k)))return null;
    let noveltyDescriptor=null;if(d.noveltyDescriptor!=null){noveltyDescriptor=normalizeNoveltyDescriptor(d.noveltyDescriptor);if(!noveltyDescriptor)return null;}
    return{leafKey:d.leafKey,featureKeys:Array.from(new Set(d.featureKeys)),noveltyDescriptor};
  }
  function validateState(p) {
    if (!p || typeof p !== 'object' || Array.isArray(p) || p.version !== VERSION || p.learnerVersion !== LEARNER_VERSION || p.evaluatorVersion !== EVALUATOR_VERSION || !finite(p.startedAtMs) || !finite(p.lastUpdatedAtMs) || !safeInt(p.promptOrdinal) || !safeInt(p.qualityObservationCount) || !p.totals || !p.namespaces) return null;
    const totals = {};
    for (const k of ['shown','completed','skipped','stopped','eligibleQuality','unavailableQuality','interruptedAttempts','mixedAssistancePrompts']) { if (!safeInt(p.totals[k])) return null; totals[k] = p.totals[k]; }
    if (!p.totals.observationsByAssistance || !ASSISTANCE.every(k => safeInt(p.totals.observationsByAssistance[k]))) return null;
    totals.observationsByAssistance = { freehand:p.totals.observationsByAssistance.freehand, traced:p.totals.observationsByAssistance.traced };
    totals.qualityObservationsByCategoryAssistance={};
    for(const assistance of ASSISTANCE){totals.qualityObservationsByCategoryAssistance[assistance]={};for(const category of CATEGORIES){const value=p.totals.qualityObservationsByCategoryAssistance?.[assistance]?.[category];if(value!==undefined&&!safeInt(value))return null;totals.qualityObservationsByCategoryAssistance[assistance][category]=value===undefined?0:value;}}
    if (totals.eligibleQuality + totals.unavailableQuality !== totals.completed + totals.skipped + totals.stopped || p.qualityObservationCount !== totals.eligibleQuality || p.qualityObservationCount !== totals.observationsByAssistance.freehand + totals.observationsByAssistance.traced) return null;
    for(const assistance of ASSISTANCE){const sum=CATEGORIES.reduce((n,category)=>n+totals.qualityObservationsByCategoryAssistance[assistance][category],0);if(sum>totals.observationsByAssistance[assistance])return null;}
    if(CATEGORIES.reduce((n,category)=>n+totals.qualityObservationsByCategoryAssistance.freehand[category]+totals.qualityObservationsByCategoryAssistance.traced[category],0)>p.qualityObservationCount)return null;
    const namespaces = {};
    for (const a of ASSISTANCE) {
      const rows = p.namespaces[a] && p.namespaces[a].rows;
      if (!rows || typeof rows !== 'object' || Array.isArray(rows)) return null;
      const clean = Object.create(null);
      for (const [key, row] of Object.entries(rows)) { if (!validFeatureKey(key)) return null; const nr = normalizeRow(row); if (!nr) return null; clean[key] = nr; }
      namespaces[a] = { rows: clean };
    }
    if (!Array.isArray(p.recentDescriptors) || p.recentDescriptors.length > 24 || !Array.isArray(p.recentSummaries) || p.recentSummaries.length > 500 || !safeInt(p.summariesPruned) || (p.earliestRetainedAtMs !== null && (!finite(p.earliestRetainedAtMs) || p.earliestRetainedAtMs < 0)) || !Array.isArray(p.appliedTerminalEventIds) || p.appliedTerminalEventIds.length > 128 || p.appliedTerminalEventIds.some(x => typeof x !== 'string' || x.length > 180)) return null;
    const recentDescriptors=p.recentDescriptors.map(normalizeRecentDescriptor);if(recentDescriptors.some(x=>!x))return null;
    const summaries = p.recentSummaries.map(normalizeSummary); if (summaries.some(x => !x)) return null;
    let bytes = 0; try { bytes = JSON.stringify(summaries).length; } catch (_) { return null; }
    if (bytes > 512 * 1024) return null;
    return { version: VERSION, learnerVersion: LEARNER_VERSION, evaluatorVersion: EVALUATOR_VERSION, startedAtMs:p.startedAtMs, lastUpdatedAtMs:p.lastUpdatedAtMs, promptOrdinal:p.promptOrdinal, qualityObservationCount:p.qualityObservationCount, totals, namespaces, recentDescriptors, recentSummaries:summaries, summariesPruned:p.summariesPruned, earliestRetainedAtMs:p.earliestRetainedAtMs, appliedTerminalEventIds:p.appliedTerminalEventIds.slice() };
  }
  function descriptorKeys(d) {
    if (!d || typeof d !== 'object') return [];
    const keys = Array.isArray(d.featureKeys) ? d.featureKeys.slice() : [];
    if (typeof d.jointKey === 'string') keys.push(d.jointKey);
    return Array.from(new Set(keys.filter(validFeatureKey)));
  }
  function create(storage, options = {}) {
    if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') throw new Error('AdaptivePracticeStats requires storage.');
    const now = options.now || (() => Date.now()), schedule = options.setTimeout || setTimeout, cancel = options.clearTimeout || clearTimeout, debounce = Number.isFinite(options.debounceMs) ? options.debounceMs : 250;
    let data = fresh(now()), timer = null, dirty = false, blocked = false, error = null, corruptRaw = null;
    function cancelPendingWrites() { if (timer !== null) cancel(timer); timer = null; }
    function flush() { cancelPendingWrites(); if (!dirty || blocked) return !blocked; try { const result=storage.setItem(STORAGE_KEY, JSON.stringify(data));if(result===false||storage.state?.().writeAvailable===false){error=storage.state?.().writeError||new Error('Adaptive learning is in memory but not durably saved.');return false;}dirty = false; error = null; return true; } catch (e) { error = e; dirty=true; return false; } }
    function queue() { dirty = true; if (timer !== null || blocked) return; timer = schedule(() => { timer = null; flush(); }, debounce); }
    function load() {
      cancelPendingWrites(); blocked=false; dirty=false; error=null; corruptRaw=null;
      let raw; try { raw = storage.getItem(STORAGE_KEY); } catch (e) { blocked = true; error = e; return { ok:false, blocked:true, error:e, snapshot:snapshot() }; }
      if (raw == null) { data = fresh(now()); return { ok:true, created:true, snapshot:snapshot() }; }
      try { const parsed = JSON.parse(raw), clean = validateState(parsed); if (!clean) throw new Error('Invalid adaptive-practice state.'); data = clean; dirty = false; return { ok:true, created:false, snapshot:snapshot() }; }
      catch (e) { blocked = true; error = e; corruptRaw = raw; data = fresh(now()); return { ok:false, blocked:true, error:e, raw, snapshot:snapshot() }; }
    }
    function snapshot() { return clone(data); }
    function rowFor(namespace, key) { if (!validFeatureKey(key)) return null; return data.namespaces[namespace].rows[key] || (data.namespaces[namespace].rows[key] = rowFresh()); }
    function recordShown(metadata = {}) {
      const assistance = ASSISTANCE.includes(metadata.assistance) ? metadata.assistance : 'freehand';
      data.promptOrdinal++;
      data.totals.shown++;
      for (const key of descriptorKeys(metadata.descriptor)) { const row = rowFor(assistance, key); if (row) { row.exposureCount++; row.lastPresentedOrdinal = data.promptOrdinal; } }
      if (metadata.descriptor) { const featureKeys=descriptorKeys(metadata.descriptor).filter(key=>!key.startsWith('joint|'));const leafKey=String(metadata.descriptor.leafKey||featureKeys.slice().sort().join('|')).slice(0,2048);const noveltyDescriptor=metadata.noveltyDescriptor?normalizeNoveltyDescriptor(metadata.noveltyDescriptor):null;data.recentDescriptors.push({leafKey,featureKeys,noveltyDescriptor});if(data.recentDescriptors.length>24)data.recentDescriptors.shift(); }
      data.lastUpdatedAtMs = now(); queue(); return data.promptOrdinal;
    }
    function updateRow(row, q, timestamp, ordinal, componentValues) {
      row.alpha = 2 + 0.97 * (row.alpha - 2) + q;
      row.beta = 2 + 0.97 * (row.beta - 2) + (1 - q);
      row.emaQuality = row.emaQuality === null ? q : 0.80 * row.emaQuality + 0.20 * q;
      row.observations++; row.qualitySum += q; row.qualitySumSquares += q * q; row.lastObservedAtMs = timestamp; row.lastPresentedOrdinal = ordinal;
      for (const [name, value] of Object.entries(componentValues || {})) if (finite(value) && value >= 0 && value <= 1) { row.componentErrorSums[name] = (row.componentErrorSums[name] || 0) + (1 - value); row.componentObservationCounts[name] = (row.componentObservationCounts[name] || 0) + 1; }
    }
    function recordTerminal(summary = {}) {
      if (!['completed','skipped','stopped'].includes(summary.outcome)) return { ok:false, error:new Error('Invalid terminal summary.') };
      const id = String(summary.terminalEventId || ''); if (!id || id.length > 180) return { ok:false, error:new Error('A terminal event ID is required.') };
      if (data.appliedTerminalEventIds.includes(id)) return { ok:true, duplicate:true };
      const normalized = normalizeSummary({ ...summary, terminalEventId:id, occurredAtMs:finite(summary.occurredAtMs) ? summary.occurredAtMs : now() });
      if (!normalized) return { ok:false, error:new Error('Invalid terminal summary.') };
      data.totals[summary.outcome]++;
      const q = Number(summary.quality);
      const eligible = !summary.mixedAssistance && summary.qualityAvailable !== false && finite(q) && q >= 0 && q <= 1 && summary.train !== false;
      if (eligible) {
        data.totals.eligibleQuality++; data.qualityObservationCount++;
        data.totals.observationsByAssistance[summary.assistance]++;
        data.totals.qualityObservationsByCategoryAssistance[summary.assistance][summary.category]++;
        const ns = data.namespaces[summary.assistance], keys = descriptorKeys(summary.descriptor), componentValues = summary.components || {};
        for (const key of keys) { const row = rowFor(summary.assistance, key); if (row) updateRow(row, q, normalized.occurredAtMs, data.promptOrdinal, componentValues); }
        for (const [key, value] of Object.entries(componentValues)) if (finite(value) && value >= 0 && value <= 1) {
          const componentKey = summary.componentKeys && summary.componentKeys[key];
          if (componentKey && validFeatureKey(componentKey)) updateRow(rowFor(summary.assistance, componentKey), value, normalized.occurredAtMs, data.promptOrdinal, { [key]: value });
        }
      } else data.totals.unavailableQuality++;
      if (summary.mixedAssistance) data.totals.mixedAssistancePrompts++;
      if (safeInt(summary.interruptedAttemptCount)) data.totals.interruptedAttempts += summary.interruptedAttemptCount;
      data.recentSummaries.push(normalized);
      while (data.recentSummaries.length > 500 || JSON.stringify(data.recentSummaries).length > 512 * 1024) { const removed = data.recentSummaries.shift(); data.summariesPruned++; if (data.earliestRetainedAtMs === null || removed.occurredAtMs > data.earliestRetainedAtMs) data.earliestRetainedAtMs = removed.occurredAtMs; }
      data.appliedTerminalEventIds.push(id); if (data.appliedTerminalEventIds.length > 128) data.appliedTerminalEventIds.shift();
      data.lastUpdatedAtMs = now(); queue(); return { ok:true, trained:eligible };
    }
    function resetLearning() { cancelPendingWrites(); data = fresh(now()); dirty = true; return flush(); }
    function replaceValidated(value) { const clean = validateState(value); if (!clean) return false; cancelPendingWrites(); data = clean; blocked = false; corruptRaw = null; error = null; dirty = true; return flush(); }
    function state() { return { blocked, dirty, error:error ? String(error.message || error) : null, corruptRaw, status:blocked ? 'recovery-required' : dirty ? 'unsaved-changes' : 'saved-locally' }; }
    return { load, snapshot, recordShown, recordTerminal, flush, resetLearning, resetAll:resetLearning, replaceValidated, cancelPendingWrites, state, STORAGE_KEY };
  }
  return { STORAGE_KEY, VERSION, LEARNER_VERSION, EVALUATOR_VERSION, fresh, validateState, validFeatureKey, descriptorKeys, normalizeRecentDescriptor, create };
});
