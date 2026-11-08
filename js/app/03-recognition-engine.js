// --- Recognition Engine (Worker-backed, with main-thread fallback) ---

function createRecognitionEngine(onResults) {
  const state = { impl: null, mode: 'fallback' };
  let engineEpoch = 0;
  let mirror = null;

  function cloneRecognitionMeta(meta) {
    return {
      id: meta.id,
      startTime: meta.startTime,
      endTime: meta.endTime,
      scale: meta.scale,
      scaleMin: meta.scaleMin,
      scaleMax: meta.scaleMax,
      bbox: { ...meta.bbox }
    };
  }

  function cloudFromFlat(stroke) {
    const coords = stroke.coords;
    const cloud = new Array(Math.floor(coords.length / 2));
    for (let i = 0, p = 0; i + 1 < coords.length; i += 2, p++) {
      cloud[p] = new Point(coords[i], coords[i + 1], stroke.id);
    }
    return cloud;
  }

  function buildFallbackEngine(initialPending = []) {
    const recognizer = ShapeClassifier.createPrimitiveRecognizer();
    let localGeneration = 0;
    let timer = null;
    const DEBOUNCE_MS = 700;
    const MAX_EPS = 130;
    const MAX_TIME_GAP_MS = 30000;
    const core = RecognitionCore.create({
      classifySingle(stroke) {
        const result = ShapeClassifier.classifyShape(cloudFromFlat(stroke), recognizer, false, {
          scale: stroke.scale || 1,
          sourceScaleSummary: ShapeClassifier.summarizeSourceScales([stroke], stroke.scale || 1)
        });
        return result && result.name ? result : null;
      },
      classifyClusters(pending) {
        const recognitionScale = pending.reduce((m, s) => Math.max(m, s.scale || 1), 1);
        return ShapeClassifier.classifyClusters(pending, {
          recognizer, maxEps: MAX_EPS, minPts: 1, maxTimeGapMs: MAX_TIME_GAP_MS, scale: recognitionScale
        });
      }
    });
    if (initialPending.length) core.restorePending(initialPending);

    function process(generation) {
      timer = null;
      const run = () => {
        if (generation !== localGeneration) return;
        const out = core.analyze();
        if (out.results.length) deliver(out.results, engineEpoch);
      };
      if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 500 });
      else setTimeout(run, 0);
    }
    function schedule() {
      clearTimeout(timer);
      const generation = localGeneration;
      timer = setTimeout(() => process(generation), DEBOUNCE_MS);
    }

    return {
      addStroke(meta, sourceCoords) {
        const stroke = cloneRecognitionMeta(meta);
        stroke.coords = sourceCoords.slice();
        const added = core.addStroke(stroke);
        if (added.results.length) deliver(added.results, engineEpoch);
        if (!added.fastPath) schedule();
      },
      flushNow() {
        clearTimeout(timer);
        timer = null;
        process(localGeneration);
      },
      reset() {
        clearTimeout(timer);
        timer = null;
        localGeneration++;
        core.clear();
      }
    };
  }

  mirror = RecognitionCore.create({ classifySingle: () => null, classifyClusters: () => [] });

  function deliver(results, epoch) {
    if (epoch !== engineEpoch) return;
    for (const result of results || []) mirror.removePendingIds(result.sourceStrokeIds || []);
    onResults(results || [], epoch);
  }

  try {
    const worker = new Worker('js/recognition/recognizer.worker.js');
    worker.onmessage = (e) => {
      const d = e.data || {};
      if (d.type !== 'recognition-result' || d.epoch !== engineEpoch) return;
      deliver(d.results || [], engineEpoch);
    };
    worker.onerror = (err) => {
      console.warn('Recognition worker crashed — switching to main-thread fallback.', err);
      const recover = mirror.snapshotPending();
      engineEpoch++;
      mirror.clear();
      try { worker.terminate(); } catch (_) {}
      state.mode = 'fallback';
      state.impl = buildFallbackEngine(recover);
    };
    state.mode = 'worker';
    state.impl = {
      addStroke(meta, sourceCoords) {
        const stroke = cloneRecognitionMeta(meta);
        const recoveryStroke = Object.assign({}, stroke, { coords: sourceCoords.slice() });
        mirror.addStroke(recoveryStroke);
        if (sourceCoords.length >= RECOGNITION_TRANSFER_MIN_COORDS && typeof Float64Array !== 'undefined') {
          // Long strokes benefit from one contiguous copy whose buffer can be
          // transferred instead of structured-cloning hundreds of JS numbers.
          const coords = new Float64Array(sourceCoords);
          stroke.coords = coords;
          worker.postMessage({ type: 'add-stroke', stroke, epoch: engineEpoch }, [coords.buffer]);
        } else {
          stroke.coords = sourceCoords.slice();
          worker.postMessage({ type: 'add-stroke', stroke, epoch: engineEpoch });
        }
      },
      flushNow: () => worker.postMessage({ type: 'flush-now', epoch: engineEpoch }),
      reset() {
        engineEpoch++;
        mirror.clear();
        worker.postMessage({ type: 'reset', epoch: engineEpoch });
      }
    };
  } catch (err) {
    console.warn(
      'Web Workers unavailable in this browser context. Using the offline main-thread recognizer.', err
    );
    state.mode = 'fallback';
    state.impl = buildFallbackEngine();
  }

  return {
    addStroke(meta, coords) {
      if (!state.impl) return;
      if (state.mode === 'fallback') mirror.addStroke(Object.assign({}, cloneRecognitionMeta(meta), { coords: coords.slice() }));
      state.impl.addStroke(meta, coords);
    },
    flushNow: () => state.impl.flushNow(),
    reset() {
      engineEpoch++;
      mirror.clear();
      state.impl.reset();
    },
    mode: () => state.mode
  };
}

function createFormRecognitionEngine(onResult) {
  let worker = null;
  let mode = 'fallback';
  function runFallback(payload) {
    const run = () => {
      let result;
      try { result = FormAttemptMatcher.analyze(payload.target, payload.strokes || [], payload); }
      catch (error) { result = { accepted: false, error: String(error && error.message || error) }; }
      onResult({ promptId: payload.promptId, generation: payload.generation, revision: payload.revision, targetRevision:payload.targetRevision, result });
    };
    if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 240 });
    else setTimeout(run, 0);
  }
  try {
    worker = new Worker('js/recognition/form-detector.worker.js');
    worker.onmessage = (e) => {
      const d = e.data || {};
      if (d.type === 'form-result') onResult(d);
    };
    worker.onerror = (error) => {
      console.warn('3D form worker crashed — switching to main-thread fallback.', error);
      try { worker.terminate(); } catch (_) {}
      worker = null;
      mode = 'fallback';
    };
    mode = 'worker';
  } catch (error) {
    console.warn('3D form worker unavailable; using idle main-thread analysis.', error);
  }
  return {
    analyze(payload) {
      payload=Object.assign({targetRevision:0,assessmentMode:'translation-aligned'},payload||{});
      if (worker) worker.postMessage(Object.assign({ type: 'analyze-form' }, payload));
      else runFallback(payload);
    },
    reset() { /* stale results are rejected by prompt/generation/revision tokens */ },
    mode: () => mode
  };
}

let promptFormStrokes = [];
let promptShapeCandidates = [];
let promptRawCandidates = [];
let promptRawCoordinatePairs = 0;
let promptAttemptTruncated = false;
let promptDirectionCandidates = [];
let promptCornerCandidates = [];
let promptRelationshipEvents = [];
let promptFormResult = null;
let promptBestFormResult = null;
let promptFormStrokeSequence = 0;
let promptApproximationResult = null;
let promptFormDebounceTimer = null;
let promptCompletionTimer = null;
let promptCompletionAck = null;
let promptCompletionDueAt = null;
let promptCompletionResumeCallback = null;

function applyFormRecognitionResult(message) {
  const snap = promptSession.snapshot();
  if (snap.state !== 'active' || !snap.active) return;
  const target = snap.active.target;
  if (!['form','formComposition'].includes(target.family)) return;
  if (message.promptId !== target.promptId || message.generation !== snap.generation || message.revision !== snap.active.candidateRevision || message.targetRevision !== snap.active.targetRevision) return;
  promptFormResult = message.result || null;
  if (promptFormResult) {
    promptBestFormResult = (typeof FormAttemptMatcher !== 'undefined' && FormAttemptMatcher && typeof FormAttemptMatcher.retainBest === 'function')
      ? FormAttemptMatcher.retainBest(promptBestFormResult, promptFormResult)
      : ((!promptBestFormResult || Number(promptFormResult.similarity || 0) >= Number(promptBestFormResult.similarity || 0)) ? promptFormResult : promptBestFormResult);
  }
  updatePromptApproximation();
  if (message.result && message.result.accepted) completeActivePrompt({ source: target.family, formResult: message.result });
}
const formRecognitionEngine = createFormRecognitionEngine((message) => {
  if(dataOperationInProgress){if(dataOperationKind==='export')deferredFormResults.push(message);return;}
  applyFormRecognitionResult(message);
});

function applyRecognitionResults(results) {
  for (const result of results) {
    if (!ShapeCounts.SHAPES.includes(result.name)) continue;
    shapeCountsStore.record(result.name);
    shapeVariationStats.record(result.name, result.variation || null);

    const relationshipResult = shapeRelationshipStats.recordRecognizedShape(result.name, result.relationship || null);
    historyStats.recordShape(result.name);
    if (relationshipResult && relationshipResult.ok && relationshipResult.events.length > 0) {
      for (const event of relationshipResult.events) historyStats.recordRelationship(event);
    }
    historyStats.updateCoverage(buildCoverageSnapshot());

    // Prompt completion observes normal recognition without writing extra lifetime
    // practice events. Prompt-local candidates are bounded to the active generation.
    const promptSnap = promptSession.snapshot();
    if (promptSnap.state === 'active' && promptSnap.active) {
      const target = promptSnap.active.target;
      const boundary = promptSnap.active.recognitionBoundaryId || 0;
      const eligible = PromptMatcher.isRecognitionEligible(result, boundary);
      if (eligible) {
        if (relationshipResult && relationshipResult.ok && relationshipResult.instanceId != null) {
          promptSession.addRelationshipInstance(relationshipResult.instanceId);
        }
        const sourceStrokeIds = Array.isArray(result.sourceStrokeIds) ? result.sourceStrokeIds.slice() : [];
        const sourceKey = sourceStrokeIds.join(',');
        if (!promptShapeCandidates.some(c => c.sourceKey === sourceKey && c.name === result.name)) {
          promptShapeCandidates.push({
            instanceId: relationshipResult && relationshipResult.ok ? relationshipResult.instanceId : `prompt-${sourceKey}-${result.name}`,
            sourceKey,
            sourceStrokeIds,
            name: result.name,
            variation: result.variation || {},
            geometry: result.relationship || null
          });
          if (promptShapeCandidates.length > 24) promptShapeCandidates.splice(0, promptShapeCandidates.length - 24);
        }
        if (relationshipResult && relationshipResult.ok) {
          for (const event of relationshipResult.events || []) promptRelationshipEvents.push(event);
          if (promptRelationshipEvents.length > 48) promptRelationshipEvents.splice(0, promptRelationshipEvents.length - 48);
        }
        updatePromptApproximation();
        if (target.family === 'primitive' && promptApproximationResult?.accepted) {
          completeActivePrompt({ source: 'primitive-evaluator', recognition: result, evaluatorResult:promptApproximationResult });
        } else if (target.family === 'relationship' && relationshipResult && relationshipResult.ok) {
          const ids = new Set(promptSession.snapshot().active?.promptRelationshipInstanceIds || []);
          for (const event of relationshipResult.events || []) {
            if (PromptMatcher.matchRelationship(target, event, ids)) { completeActivePrompt({ source: 'relationship', event }); break; }
          }
        } else if (target.family === 'composition2d') {
          const matched = PromptMatcher.matchComposition2D(target, promptShapeCandidates);
          if (matched.matched) completeActivePrompt({ source: 'composition2d', assignment: matched.assignment });
        }
      }
    }

    updateShapeHUD();
    if (statsDrawerState.mode === 'shape' && statsDrawerState.shape === result.name) renderStatsDrawer();
    else if (statsDrawerState.mode === 'relationships' && relationshipResult && relationshipResult.events.length > 0) renderStatsDrawer();
    else if (statsDrawerState.mode === 'history') renderStatsDrawer();
    flashHUDItem(result.name);
  }
}
const recognitionEngine = createRecognitionEngine((results) => {
  if(dataOperationInProgress){if(dataOperationKind==='export')deferredRecognitionBatches.push(results);return;}
  applyRecognitionResults(results);
});

