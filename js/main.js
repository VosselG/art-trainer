const canvas = document.getElementById('infinite-canvas');
const inputSurface = document.getElementById('canvas-input-surface') || canvas;
const ctx = canvas.getContext('2d', { alpha: true });
if (!ctx) throw new Error('Canvas 2D context is unavailable.');
const appStorage = typeof ArtTrainerStorage !== 'undefined' ? ArtTrainerStorage.acquire(window) : (() => {
  const values = new Map();
  return { getItem:k=>values.has(String(k))?values.get(String(k)):null, setItem:(k,v)=>values.set(String(k),String(v)), removeItem:k=>values.delete(String(k)), keys:()=>Array.from(values.keys()), state:()=>({readAvailable:false,writeAvailable:false,status:'session-only'}) };
})();
const dataTransaction = typeof DataTransaction !== 'undefined' ? DataTransaction.create(appStorage) : null;
const startupDataRecovery = dataTransaction ? dataTransaction.recoverOnStartup() : {ok:true};
if (!startupDataRecovery.ok) {
  const message=document.createElement('div');message.className='storage-recovery-blocked';message.textContent=`Art Trainer paused before loading stored data because an interrupted restore needs recovery: ${startupDataRecovery.error?.message||'unknown error'}. Close other Art Trainer tabs, then reload to retry.`;
  document.body.replaceChildren(message);
  throw new Error(message.textContent);
}
let dataOperationInProgress=false,dataOperationKind=null,deferredRecognitionBatches=[],deferredFormResults=[];
const practicePreferences = typeof PracticePreferences !== 'undefined' ? PracticePreferences.create(appStorage) : null;
let practicePreferencesLoadResult = practicePreferences ? practicePreferences.load() : null;
const adaptivePracticeStats = typeof AdaptivePracticeStats !== 'undefined' ? AdaptivePracticeStats.create(appStorage) : null;
let adaptivePracticeLoadResult = adaptivePracticeStats ? adaptivePracticeStats.load() : null;
const brushSizeInput = document.getElementById('brush-size');
const sizeDisplay = document.getElementById('size-display');
const customCursor = document.getElementById('custom-cursor');
const traceWidthInput = document.getElementById('trace-width');
if (traceWidthInput && typeof PracticePreferences !== 'undefined') {
  traceWidthInput.max = String(PracticePreferences.MAX_TRACE_WIDTH_CSS_PX);
}

// Live camera state follows input immediately. Committed camera state describes
// the vector frame currently painted into the canvas backing store.
// The view (zoom and camera position) is restored from the last session.
// applyResize() copies it into the committed frame before the first paint.
const savedView = typeof ViewZoom !== 'undefined' ? ViewZoom.loadView(appStorage) : { scale: 1, cameraX: 0, cameraY: 0, angle: 0 };
let cameraX = savedView.cameraX;
let cameraY = savedView.cameraY;
let scale = savedView.scale;
// Camera angle in radians (screen = camera + scale * R(angle) * world). Always 0 until rotation is enabled.
let cameraAngle = savedView.angle || 0;
let committedCameraX = cameraX;
let committedCameraY = cameraY;
let committedScale = scale;
let committedCameraAngle = cameraAngle;

// Pan and glide move the camera many times a second, so settled commits schedule a
// single write. Page hide and wheel zoom write immediately.
let viewSaveTimer = null;
function saveViewNow() {
  if (viewSaveTimer !== null) {
    clearTimeout(viewSaveTimer);
    viewSaveTimer = null;
  }
  if (typeof ViewZoom !== 'undefined') ViewZoom.saveView(appStorage, { scale, cameraX, cameraY, angle: cameraAngle });
}
function saveViewSoon() {
  if (viewSaveTimer !== null) clearTimeout(viewSaveTimer);
  viewSaveTimer = setTimeout(saveViewNow, 300);
}
let devicePixelRatioValue = window.devicePixelRatio || 1;
let isPanning = false;
let isDrawing = false;
let lastMouseX = window.innerWidth / 2;
let lastMouseY = window.innerHeight / 2;
// Pointer that currently owns a canvas gesture (a stroke or a pan drag); null when idle.
let inputPointerId = null;
// Touch input (stage 1): see the touch section under "Canvas input".
const touchPoints = new Map();   // pointerId -> {x, y} for every finger on the surface
let penSeen = false;             // once a pen has been seen, a lone finger no longer draws
let pendingTouch = null;         // {id, downX, downY, timer} while one finger waits to move or time out
let touchStrokeId = null;        // pointerId that owns the open touch stroke, or null
let touchGesture = null;         // {lastCx, lastCy, lastDist, lastAngle, accumDelta, rotationUnlocked} while two or more fingers pan, zoom and twist
let touchGestureLatched = false; // set by a pinch; leftover fingers stay idle until all lift
let rotationFrame = null;        // requestAnimationFrame id for the exact render while the canvas turns, or null

let strokes = [];
let currentStroke = null;
let currentStrokeIndex = -1;
let hasUnsavedChanges = false;
let isStorageFull = false;
let persistenceLoadBlocked = false;

// Phase 3 persistence keeps the canonical top-level key but stores completed
// history in append-oriented v3 chunks. Legacy/v2 data is only migrated after
// the next legitimate save, so merely opening the app never rewrites it.
const strokePersistence = StrokePersistence.create(appStorage);
let initialLoadResult = strokePersistence.load();
if (initialLoadResult.ok) {
  strokes = initialLoadResult.strokes;
  if (initialLoadResult.skipped > 0) {
    console.warn(`Skipped ${initialLoadResult.skipped} malformed saved stroke(s) while loading.`);
  }
} else {
  persistenceLoadBlocked = true;
  console.error('Failed to load saved strokes. Existing localStorage was left untouched:', initialLoadResult.error);
}

// Primitive counts now use a tiny store module so Settings can reset one count
// without reaching into JSON internals. The legacy storage key remains exact.
const shapeCountsStore = ShapeCounts.create(appStorage, {
  debounceMs: 250,
  onError: (error) => console.warn('Primitive shape counts could not be persisted.', error)
});
let shapeCountsLoadResult = shapeCountsStore.load();
if (!shapeCountsLoadResult.ok) {
  console.warn(
    'Primitive shape counts could not be loaded safely. Existing storage was left untouched; ' +
    'new counts will remain in memory until an explicit reset recovers the store.',
    shapeCountsLoadResult.error
  );
}

// Practice telemetry is deliberately independent from drawable history and
// from the existing lifetime shape-count key. Clear Canvas never touches it.
const practiceStats = PracticeStats.create(appStorage, {
  debounceMs: 1500,
  onError: (error) => console.warn(
    'Practice telemetry could not be persisted. Drawing will continue and telemetry remains in memory for this session.',
    error
  )
});
let practiceLoadResult = practiceStats.load();
if (!practiceLoadResult.ok) {
  console.warn(
    'Practice telemetry could not be loaded safely. Existing practice-stat storage was left untouched; ' +
    'new telemetry will remain in memory for this page session.',
    practiceLoadResult.error
  );
}

// Straight-run direction telemetry is intentionally isolated from the older
// practice-stats schema. This keeps resets/corruption handling independent and
// allows Phase 7 direction history to begin honestly at zero.
const strokeDirectionStats = StrokeDirectionStats.create(appStorage, {
  debounceMs: 1500,
  onError: (error) => console.warn(
    'Stroke-direction telemetry could not be persisted. Existing counters will continue normally.',
    error
  )
});
let strokeDirectionLoadResult = strokeDirectionStats.load();
if (!strokeDirectionLoadResult.ok) {
  console.warn(
    'Stroke-direction telemetry could not be loaded safely. Existing direction storage was left untouched; ' +
    'new direction measurements will remain in memory for this page session.',
    strokeDirectionLoadResult.error
  );
}

// Shape-variation telemetry is isolated from primitive counts and practice
// telemetry. Existing lifetime counts are never backfilled or rewritten.
const shapeVariationStats = ShapeVariationStats.create(appStorage, {
  debounceMs: 1500,
  onError: (error) => console.warn(
    'Shape variation telemetry could not be persisted. Recognition and existing counters will continue normally.',
    error
  )
});
let shapeVariationLoadResult = shapeVariationStats.load();
if (!shapeVariationLoadResult.ok) {
  console.warn(
    'Shape variation telemetry could not be loaded safely. Existing variation storage was left untouched; ' +
    'new variation measurements will remain in memory for this page session.',
    shapeVariationLoadResult.error
  );
}

// Phase 8 relationship tracking is split into lifetime aggregate data and a
// lightweight current-canvas instance registry. Old canvas shapes are not
// backfilled; only shapes recognized by this build enter the registry.
const shapeRelationshipStats = ShapeRelationshipStats.create(appStorage, {
  debounceMs: 1500,
  onError: (error) => console.warn('Shape relationship telemetry could not be persisted.', error)
});
let relationshipLoadResult = shapeRelationshipStats.load();
if (!relationshipLoadResult.ok) {
  console.warn('Shape relationship data could not be loaded safely; unaffected telemetry will continue.', relationshipLoadResult.error);
} else if (!persistenceLoadBlocked && strokes.length === 0 && shapeRelationshipStats.canvasSnapshot().instances.length > 0) {
  // The relationship registry describes only the current visible drawing. If
  // drawing persistence legitimately loads as empty, a non-empty registry is
  // stale (for example after external storage cleanup). Repair that mismatch
  // without touching lifetime relationship aggregates.
  const repaired = shapeRelationshipStats.clearCanvas();
  if (!repaired.ok) console.warn('Could not reconcile stale current-canvas relationship data.', repaired.error);
}

// Phase 9 Prompt Randomizer lifetime aggregates are independent from drawing
// history. Active workflow state is persisted separately so a target can survive
// reload without turning pre-reload strokes into fresh completion evidence.
const promptStats = PromptStats.create(appStorage, {
  debounceMs: 1200,
  onError: (error) => console.warn('Prompt Randomizer statistics could not be persisted.', error)
});
let promptStatsLoadResult = promptStats.load();
if (!promptStatsLoadResult.ok) console.warn('Prompt Randomizer statistics could not be loaded safely.', promptStatsLoadResult.error);

const formPracticeStats = FormPracticeStats.create(appStorage, {
  debounceMs: 1200,
  onError: (error) => console.warn('3D form-practice statistics could not be persisted.', error)
});
let formPracticeLoadResult = formPracticeStats.load();
if (!formPracticeLoadResult.ok) console.warn('3D form-practice statistics could not be loaded safely.', formPracticeLoadResult.error);

const promptSession = PromptSession.create(appStorage);
let promptSessionLoadResult = promptSession.load();
if (!promptSessionLoadResult.ok && !promptSessionLoadResult.recovered) {
  console.warn('Prompt workflow state could not be loaded safely.', promptSessionLoadResult.error);
}

function currentTelemetrySnapshot() {
  return {
    shapeCounts: shapeCountsStore.snapshot(),
    practice: practiceStats.snapshot(),
    direction: strokeDirectionStats.snapshot(),
    prompts: promptStats.snapshot(),
    forms: formPracticeStats.snapshot().forms
  };
}

// Historical statistics begin at a factual baseline on first Phase 8 load.
// Existing lifetime totals are never assigned retroactively to today.
const historyStats = HistoryStats.create(appStorage, {
  debounceMs: 1500,
  onError: (error) => console.warn('Historical statistics could not be persisted.', error)
});
let historyLoadResult = historyStats.load(currentTelemetrySnapshot());
if (!historyLoadResult.ok) {
  console.warn('Historical statistics could not be loaded safely; lifetime telemetry will continue.', historyLoadResult.error);
}

let terminalAccountingMessage = '';
const volatileTerminalIds = new Set();
const sessionRecoverySnapshots = [];
function settleTerminalEvent(event, endPrompt = false) {
  if (!event || !event.terminalEventId) return { ok:false, durable:false, error:new Error('Pending terminal event is incomplete.') };
  const applied = [];
  try { applied.push(promptStats.applyTerminalEvent(event)); } catch (error) { applied.push({ ok:false, error }); }
  try { applied.push(historyStats.applyTerminalEvent(event)); } catch (error) { applied.push({ ok:false, error }); }
  const target = event.target || {};
  if (target.family === 'form' || target.family === 'formComposition') {
    try { applied.push(formPracticeStats.applyTerminalEvent(event)); } catch (error) { applied.push({ ok:false, error }); }
  }
  if (adaptivePracticeStats && event.adaptiveSummary) {
    try { applied.push(adaptivePracticeStats.recordTerminal(event.adaptiveSummary)); } catch (error) { applied.push({ ok:false, error }); }
  } else applied.push({ ok:false, error:new Error('Adaptive terminal summary is missing.') });
  const appliedOk = applied.every(result => result && result.ok !== false);
  const stores = [promptStats, historyStats];
  if (target.family === 'form' || target.family === 'formComposition') stores.push(formPracticeStats);
  if (adaptivePracticeStats) stores.push(adaptivePracticeStats);
  const storesDurable = appliedOk && stores.every(store => { try { return store.flush() === true; } catch (_) { return false; } });
  const status=appStorage.state?.()||{};
  const durable=storesDurable&&status.writeAvailable!==false&&!status.sessionOnlyMode;
  const durablyAcknowledged=durable&&promptSession.markTerminalAccounted(event.terminalEventId,endPrompt);
  let accounted=durablyAcknowledged;
  if(!accounted&&appliedOk){accounted=promptSession.markTerminalAccountedVolatile(event.terminalEventId,endPrompt);if(accounted)volatileTerminalIds.add(event.terminalEventId);}
  const saved=!!durablyAcknowledged;
  if(saved||accounted)terminalAccountingMessage='';
  else terminalAccountingMessage='This prompt outcome is held for recovery because its practice data could not be applied safely. Export recovery data before reloading.';
  return { ok:appliedOk&&!!accounted, durable:saved, volatile:!!(accounted&&!saved), applied, error:applied.find(result => result && result.ok === false)?.error || null };
}

const startupTerminalEvent = promptSession.snapshot().pendingTerminal;
if (startupTerminalEvent) {
  const recovery = settleTerminalEvent(startupTerminalEvent, true);
  if (!recovery.durable) console.warn('A pending prompt outcome remains available for recovery.', recovery.error || terminalAccountingMessage);
}

// Spatial point filtering is deliberately conservative. The world-space caps
// preserve fine detail even if a stroke is drawn while zoomed far out and is
// inspected later at a much higher zoom level.
const SAMPLE_MIN_DISTANCE_CSS_PX = 0.5;
const SAMPLE_MAX_WORLD_DISTANCE = 1.0;
const RDP_TOLERANCE_CSS_PX = 0.35;
const RDP_MAX_WORLD_TOLERANCE = 0.5;

// Camera-preview tuning. Intermediate exact commits are adaptive: cheap
// scenes refresh more often, while expensive scenes lean longer on the existing
// compositor preview instead of immediately rebuilding the same vectors again.
const PAN_MIN_EXACT_COMMIT_MS = 33;
const PAN_MAX_EXACT_COMMIT_MS = 180;
const PAN_RENDER_COST_MULTIPLIER = 3.5;
const PAN_EXPOSURE_FRACTION = 0.22;
const WHEEL_IDLE_COMMIT_MS = 70;
const WHEEL_MIN_MAX_PREVIEW_MS = 160;
const WHEEL_MAX_MAX_PREVIEW_MS = 360;
const ZOOM_PREVIEW_RATIO_MIN = 0.75;
const ZOOM_PREVIEW_RATIO_MAX = 4 / 3;
const VIEWPORT_QUERY_PADDING_CSS_PX = 2;
const RECOGNITION_TRANSFER_MIN_COORDS = 256;

// The grid is runtime-only and fully reconstructible from strokes.
const spatialGrid = new SpatialIndex.SpatialGrid({
  cellSize: 1024,
  maxCellsPerStroke: 256,
  maxQueryCells: 4096,
  denseCandidateRatio: 0.65
});
spatialGrid.rebuild(strokes);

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
    const worker = new Worker('js/recognizer.worker.js');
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
    worker = new Worker('js/form-detector.worker.js');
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

// --- Shape HUD Logic ---

function updateShapeHUD() {
  const tEl = document.getElementById('count-triangle');
  const sEl = document.getElementById('count-square');
  const cEl = document.getElementById('count-circle');
  const counts = shapeCountsStore.snapshot();
  if (tEl) tEl.innerText = counts.Triangle;
  if (sEl) sEl.innerText = counts.Square;
  if (cEl) cEl.innerText = counts.Circle;
}

const CSS_PX_PER_METER = 96 / 0.0254;

function formatLifetimeStrokeCount(value) {
  const safe = Number.isInteger(value) && value >= 0 ? value : 0;
  return safe.toLocaleString();
}

function trimFixed(value, decimals) {
  const rounded = Number(value.toFixed(decimals));
  return Number.isFinite(rounded) ? String(rounded) : '0';
}

function formatStrokeDistance(cssPx) {
  const safePx = Number.isFinite(cssPx) && cssPx > 0 ? cssPx : 0;
  const meters = safePx / CSS_PX_PER_METER;
  if (meters < 1) {
    const centimeters = meters * 100;
    return `${trimFixed(centimeters, centimeters < 10 ? 2 : 1)} cm`;
  }
  if (meters < 1000) {
    return `${trimFixed(meters, meters < 100 ? 2 : 1)} m`;
  }
  const kilometers = meters / 1000;
  return `${trimFixed(kilometers, kilometers < 100 ? 2 : 1)} km`;
}

function updatePracticeHUD() {
  const strokeEl = document.getElementById('count-strokes');
  const distanceEl = document.getElementById('count-distance');
  const cornerEl = document.getElementById('count-corners');
  if (strokeEl) strokeEl.innerText = formatLifetimeStrokeCount(practiceStats.getStrokeCount());
  if (distanceEl) distanceEl.innerText = formatStrokeDistance(practiceStats.getStrokeDistanceCssPx());
  if (cornerEl) cornerEl.innerText = formatLifetimeStrokeCount(practiceStats.getCornerCount());
}

const statsDrawerState = {
  mode: null,
  shape: null,
  shapeView: 'overview',
  mapModeByShape: Object.create(null),
  historyView: 'overview',
  historyRange: '30d',
  historyMetric: 'strokes',
  historyShape: 'Triangle',
  historyCoverageMetric: 'direction',
  relationshipView: 'overview',
  relationshipPair: null,
  pendingResetDomain: null,
  resetMessage: '',
  backupMessage: '',
  importPreview: null,
  importSelection: null
};

function buildCoverageSnapshot() {
  const direction = CoverageAnalysis.directionCoverage(strokeDirectionStats.snapshot());
  const angles = CoverageAnalysis.angleCoverage(practiceStats.snapshot());
  const shapes = {};
  for (const shape of ShapeVariationStats.SHAPES) {
    const stats = shapeVariationStats.getShape(shape);
    const axes = CoverageAnalysis.shapeAxisCoverage(stats);
    const rotation = aggregateRotationCoverage(CoverageAnalysis.shapeRotationCoverage(stats));
    const joint = CoverageAnalysis.shapeJointCoverage(stats);
    shapes[shape] = {
      recognizedSamples: Number(stats && stats.recognizedSamples || 0),
      sizeSpanPercent: Number(axes.size.percent || 0),
      proportionSpanPercent: Number(axes.proportion.percent || 0),
      rotationPercent: rotation.possible > 0 ? Number(rotation.percent || 0) : null,
      jointPercent: Number(joint.percent || 0)
    };
  }
  return {
    direction: { percent: Number(direction.percent || 0), occupied: direction.occupied, possible: direction.possible },
    angles: { percent: Number(angles.percent || 0), occupied: angles.occupied, possible: angles.possible },
    shapes
  };
}

// --- Phase 9.1 Prompt Randomizer -----------------------------------------------

const recentPromptDescriptors = [];
let promptCardOpen = false;

function promptTelemetryContext() {
  const relation = shapeRelationshipStats.snapshot();
  const forms = formPracticeStats.snapshot();
  return {
    shapeCounts: shapeCountsStore.snapshot(),
    practice: practiceStats.snapshot(),
    direction: strokeDirectionStats.snapshot(),
    variation: shapeVariationStats.snapshot(),
    relationships: relation,
    completed3D: forms.total || 0,
    formCounts: forms.forms || {}
  };
}

function rememberPromptDescriptor(target) {
  const descriptor = window.PromptDiversity && typeof window.PromptDiversity.describe === 'function'
    ? window.PromptDiversity.describe(target)
    : null;
  if (!descriptor) return;
  recentPromptDescriptors.push(descriptor);
  while (recentPromptDescriptors.length > 16) recentPromptDescriptors.shift();
}

function compactPromptNoveltyDescriptor(target){
  const d=window.PromptDiversity?.describe?.(target);if(!d)return null;
  return{family:d.family||'',targetType:d.targetType||null,itemCount:d.itemCount||0,relation:d.relation||null,relationTopology:(d.relationTopology||[]).slice(0,3),formPair:(d.formPair||[]).slice(0,2),items:(d.items||[]).slice(0,3).map(x=>({type:x.type||'',size:Number.isFinite(x.size)?x.size:null,proportion:Number.isFinite(x.proportion)?x.proportion:null,rotation:Number.isFinite(x.rotation)?x.rotation:null,rotationPeriod:Number.isFinite(x.rotationPeriod)?x.rotationPeriod:null,formAxis:Number.isFinite(x.formAxis)?x.formAxis:null,scale:Number.isFinite(x.scale)?x.scale:null})),layoutVectors:(d.layoutVectors||[]).slice(0,3).map(x=>({angle:x.angle,dist:x.dist}))};
}

function featureKeyNovelty(descriptor,recent){
  const keys=new Set(descriptor?.featureKeys||[]);if(!keys.size||!recent?.length)return 1;
  let nearest=1;for(const prior of recent){const old=new Set(prior?.featureKeys||[]);if(!old.size)continue;let overlap=0;for(const key of keys)if(old.has(key))overlap++;const distance=1-overlap/Math.max(1,new Set([...keys,...old]).size);nearest=Math.min(nearest,distance);}return nearest;
}

function promptSeed() { if (window.crypto?.getRandomValues) { const value=new Uint32Array(1); window.crypto.getRandomValues(value); return value[0]>>>0; } return (Math.random()*0xffffffff)>>>0; }

function adaptivePromptCells(category, mode, profile, seed, displayScale, recentDescriptors=[]) {
  const candidates=[];
  const recentNovelty=recentDescriptors.map(x=>x?.noveltyDescriptor).filter(Boolean);
  const cell=(target,descriptor,factory=null)=>{const visual=target?.match||target?.items?.length?compactPromptNoveltyDescriptor(target):null;const novelty=visual&&recentNovelty.length?PromptDiversity.minRecentDistance(visual,recentNovelty):featureKeyNovelty(descriptor,recentDescriptors);candidates.push({target,descriptor,leafKey:descriptor.leafKey,factory,novelty});};
  const effectiveMode=(category==='line'||category==='angle'||category==='arch')?'2d':mode;
  const archOnly=category==='arch',archAllowed=archOnly||(category==='mixed'&&effectiveMode!=='3d');
  const lineAllowed=category==='line'||(category==='mixed'&&effectiveMode!=='3d');
  const angleAllowed=category==='angle'||(category==='mixed'&&effectiveMode!=='3d');
  const shapeAllowed=category==='shape'||category==='mixed'||mode==='3d'||archOnly;
  if(lineAllowed){
    for(let o=0;o<24;o++)for(let l=0;l<3;l++){
      const descriptor={category:'line',family:'direction',orientationBin:o,lengthBin:l,featureKeys:[`line|orientation|${o}`,`line|length|${l}`],jointKey:`joint|line|orientation=${o}|length=${l}`,leafKey:`line|orientation|${o}|length|${l}`};
      cell({category:'line',family:'direction'},descriptor,{kind:'line',orientationBin:o,lengthBin:l});
    }
  }
  if(angleAllowed){
    const sizeBins=profile==='simple'?[1,2]:[0,1,2];
    const ratioBins=[0,1,2];
    for(let o=0;o<24;o++)for(let a=0;a<10;a++)for(const r of ratioBins)for(const z of sizeBins){
      const descriptor={category:'angle',family:'corner',orientationBin:o,angleBin:a,ratioBin:r,sizeBin:z,featureKeys:[`angle|interior|${a}`,`angle|orientation|${o}`,`angle|ratio|${r}`,`angle|size|${z}`],jointKey:`joint|angle|interior=${a}|orientation=${o}|ratio=${r}`,leafKey:`angle|interior|${a}|orientation|${o}|ratio|${r}|size|${z}`};
      cell({category:'angle',family:'corner'},descriptor,{kind:'angle',orientationBin:o,angleBin:a,ratioBin:r,sizeBin:z});
    }
  }
  if(shapeAllowed&&!archOnly&&mode!=='3d'){
    const sizeValues=[56,78,112];
    const typeData={
      Triangle:{proportions:[{key:'equilateral',subtype:'equilateral',period:120},{key:'narrow-tall',subtype:'narrow-tall',period:360},{key:'broad-flat',subtype:'broad-flat',period:360}]},
      Square:{proportions:[{key:0,aspect:1.1,period:90},{key:1,aspect:1.45,period:180},{key:2,aspect:2.1,period:180},{key:3,aspect:2.8,period:180}]},
      Circle:{proportions:[{key:0,aspect:1.1,period:null},{key:1,aspect:1.4,period:180},{key:2,aspect:2.1,period:180},{key:3,aspect:2.8,period:180}]}
    };
    for(const type of ['Triangle','Square','Circle'])for(let z=0;z<3;z++)for(const proportion of typeData[type].proportions){
      if(type!=='Triangle'&&proportion.aspect>({simple:type==='Square'?1.8:1.7,varied:type==='Square'?2.8:2.3,full:type==='Square'?3.6:3.1}[profile]))continue;
      const rotationBins=proportion.period?proportion.period/15:1;
      for(let rb=0;rb<rotationBins;rb++){
        const featureKeys=[`shape|${type}|size|${z}`];
        if(type==='Triangle')featureKeys.push(`shape|Triangle|subtype|${proportion.key}`);else featureKeys.push(`shape|${type}|proportion|${proportion.key}`);
        if(proportion.period)featureKeys.push(`shape|${type}|rotation|${proportion.period}|${rb}`);
        const jointKey=`joint|shape|${type}|size=${z}${proportion.period?`|rotation=${proportion.period}:${rb}`:''}${type==='Triangle'?`|subtype=${proportion.key}`:`|proportion=${proportion.key}`}`;
        const descriptor={category:'shape',family:'primitive',type,sizeBin:z,proportionBin:proportion.key,rotationPeriod:proportion.period,rotationBin:proportion.period?rb:null,featureKeys,jointKey,leafKey:featureKeys.slice().sort().join('|')};
        const goal=sizeValues[z], rotationDeg=proportion.period?rb*15+7.5:0;
        const features={sizeCssPx:goal,aspectRatio:proportion.aspect,rotationDeg,subtype:proportion.subtype,rotationPeriod:proportion.period,rotationBin:rb};
        cell({category:'shape',family:'primitive',targetType:type},descriptor,{kind:'primitive',type,features});
      }
    }
  }
  if(archAllowed){
    // Arch cells: size (span) x rise bin x apex direction. The tallest rise is held back from Simple.
    const archRise=[.18,.35,.5,.78],archSpan=[56,78,112];
    for(let z=0;z<3;z++)for(let rb=0;rb<(profile==='simple'?3:4);rb++)for(let rot=0;rot<24;rot++){
      const featureKeys=[`shape|Arch|size|${z}`,`shape|Arch|proportion|${rb}`,`shape|Arch|rotation|360|${rot}`];
      const descriptor={category:'shape',family:'primitive',type:'Arch',sizeBin:z,proportionBin:rb,rotationPeriod:360,rotationBin:rot,featureKeys,jointKey:`joint|shape|Arch|size=${z}|rotation=360:${rot}|proportion=${rb}`,leafKey:featureKeys.slice().sort().join('|')};
      cell({category:'shape',family:'primitive',targetType:'Arch'},descriptor,{kind:'primitive',type:'Arch',features:{sizeCssPx:archSpan[z],riseRatio:archRise[rb],rotationDeg:rot*15+7.5}});
    }
  }
  if(shapeAllowed&&!archOnly){
    const rng=PromptGenerator.mulberry32((seed^0xA5A5A5A5)>>>0);
    const count=mode==='3d'?96:48;
    for(let i=0;i<count;i++){
      const s=(seed+Math.imul(i+1,0x9e3779b1))>>>0;
      const structure=PromptGenerator.chooseStructure({seed:s,mode,profile,category:'shape',telemetry:promptTelemetryContext()});
      const target=PromptGenerator.realizeStructure(structure,{seed:s,rootSeed:seed,mode:structure.mode,profile});
      const descriptor=PromptGeometry.descriptor(target,displayScale);
      if(descriptor)cell(target,descriptor,{kind:'realized',target});
    }
    void rng;
  }
  return candidates;
}

function materializeAdaptiveCells(candidates,seed,profile){
  const out=[];for(let index=0;index<candidates.length;index++){
    const cell=candidates[index],factory=cell.factory;if(factory?.kind!=='primitive'){out.push(cell);continue;}
    const type=factory.type,z=Number(cell.descriptor?.sizeBin)||0,targetSize=[56,78,112][z];let features=Object.assign({},factory.features||{});
    if(type==='Circle')features.sizeCssPx=targetSize/(Math.sqrt(Math.PI)/2*.999);
    else if(type==='Triangle')features.sizeCssPx=targetSize/({equilateral:.669,'narrow-tall':.47,'broad-flat':.53}[features.subtype]||.55);
    else features.sizeCssPx=targetSize;
    // Triangle target rotation describes its apex ray; local geometry starts
    // with that ray at -90 degrees, so account for the quarter turn here.
    features.rotationDeg=(Number(features.rotationDeg)||0)+(type==='Triangle'?90:0);
    const expected=new Set(cell.descriptor.featureKeys||[]);
    for(let attempt=0;attempt<16;attempt++){
      const realizationSeed=(seed^Math.imul(index+1,0x9e3779b1)^Math.imul(attempt+1,0x85ebca6b))>>>0;
      const target=PromptGenerator.realizeStructure({mode:'2d',family:'primitive',category:'shape',targetType:type,features},{seed:realizationSeed,rootSeed:realizationSeed,mode:'2d',profile});
      const descriptor=PromptGeometry.descriptor(target,1);
      if(descriptor&&descriptor.featureKeys.length===expected.size&&descriptor.featureKeys.every(key=>expected.has(key))){out.push({...cell,target,descriptor,leafKey:descriptor.leafKey,factory:{kind:'materialized',target}});break;}
    }
  }return out;
}

function generatePromptForCurrentMode() {
  const state=promptSession.state(),mode=state.mode,profile=state.profile,category=state.category||'mixed';
  const effectiveMode=(category==='line'||category==='angle'||category==='arch')?'2d':mode;
  const fallback=()=>{const fallbackSeed=promptSeed(),structure=PromptGenerator.chooseStructure({seed:fallbackSeed,mode:effectiveMode,profile,category,telemetry:promptTelemetryContext()});return PromptGenerator.realizeStructure(structure,{seed:fallbackSeed,rootSeed:fallbackSeed,mode:structure.mode,profile});};
  if(!adaptivePracticeStats||typeof AdaptiveSelector==='undefined'||typeof PromptGeometry==='undefined')return fallback();
  const preferences=practicePreferences?.snapshot(),traceExpected=!!(preferences?.trace.enabled&&preferences.trace.opacity>0),fit=traceExpected?TraceReference.fit(preferences.trace.widthCssPx,window.innerWidth,window.innerHeight):{displayScale:1};
  const seed=promptSeed(),model=adaptivePracticeStats.snapshot(),cells=materializeAdaptiveCells(adaptivePromptCells(category,effectiveMode,profile,seed,fit.displayScale,model.recentDescriptors),seed,profile);
  const selected=AdaptiveSelector.select({candidates:cells,model,assistance:traceExpected?'traced':'freehand',seed,category:category==='arch'?'shape':category,recent:model.recentDescriptors});
  if(!selected)return fallback();
  const selectedCell=cells.find(c=>c.leafKey===selected.reasonDetails.leafKey);
  let target;
  if(selectedCell?.factory?.kind==='realized'||selectedCell?.factory?.kind==='materialized')target=selectedCell.factory.target||selected.target;
  else if(selected.target.category==='line'){
    const chosen=selectedCell?.factory||{};
    const len=chosen.lengthBin===0?61:chosen.lengthBin===1?90:(profile==='simple'?110:profile==='varied'?118:129);
    target=PromptGenerator.realizeStructure({mode:'2d',family:'direction',category:'line',features:{orientationBin:chosen.orientationBin,lengthCssPx:len}},{seed,rootSeed:seed,mode:'2d',profile});
  } else if(selected.target.category==='angle'){
    const chosen=selectedCell?.factory||{};
    const targetSize=chosen.sizeBin===0?124:chosen.sizeBin===1?(profile==='simple'?147:145):(profile==='simple'?165:174);
    target=PromptGenerator.realizeStructure({mode:'2d',family:'corner',category:'angle',features:{orientationBin:chosen.orientationBin,angleBin:chosen.angleBin,ratioBin:chosen.ratioBin,overallScaleCssPx:targetSize}},{seed,rootSeed:seed,mode:'2d',profile});
  } else if(selected.target.family==='primitive'&&selected.target.targetType){
    const chosen=selectedCell?.factory||{};
    const feature=Object.assign({},chosen.features||{}),type=chosen.type||selected.target.targetType,z=selectedCell?.descriptor?.sizeBin??0;
    const targetSize=[56,78,112][z];
    if(type==='Circle')feature.sizeCssPx=targetSize/(Math.sqrt(Math.PI)/2*0.999);
    else if(type==='Triangle')feature.sizeCssPx=targetSize/({equilateral:.669,'narrow-tall':.47,'broad-flat':.53}[feature.subtype]||.55);
    else feature.sizeCssPx=targetSize;
    if(Number.isFinite(feature.aspectRatio))feature.aspectRatio=feature.aspectRatio;
    feature.rotationDeg=(Number.isFinite(feature.rotationDeg)?feature.rotationDeg:0)+(type==='Triangle'?90:0);
    target=PromptGenerator.realizeStructure({mode:'2d',family:'primitive',category:'shape',targetType:type,features:feature},{seed,rootSeed:seed,mode,profile});
  } else target=selected.target;
  if(!target)return null;
  if((category==='line'&&target.family!=='direction')||(category==='angle'&&target.family!=='corner')||(category==='arch'&&target.targetType!=='Arch'))return fallback();
  const actualCategory=target.category||selected.target.category||'shape',selectedFactoryKind=selectedCell?.factory?.kind,descriptorScale=['materialized','line','angle'].includes(selectedFactoryKind)?1:fit.displayScale,descriptor=PromptGeometry.descriptor(target,descriptorScale);
  const detail=Object.assign({},selected.reasonDetails,{category:actualCategory,leafKey:descriptor?.leafKey||selected.reasonDetails.leafKey,actualFeatureKeys:descriptor?.featureKeys||[]});
  const targetDisplayScale=traceExpected?TraceReference.fit(preferences.trace.widthCssPx,window.innerWidth,window.innerHeight,target).displayScale:fit.displayScale;
  target.configuredCategory=category;target.configuredMode=mode;target.learningDescriptor=descriptor;target.selection={learnerVersion:1,reasonCode:selected.reasonCode,reason:AdaptiveSelector.reasonText({reasonCode:selected.reasonCode,reasonDetails:detail}),reasonDetails:detail,targetedLeafKey:selected.reasonDetails.leafKey,seed,selectionMetadata:selected.selectionMetadata,displayScale:targetDisplayScale};
  if(traceExpected)target.referenceScale=targetDisplayScale;
  return target;
}

function setPromptCardOpen(open) {
  const snap = promptSession.snapshot();
  const sessionRunning = snap.state === 'active' || snap.state === 'completing';
  if (sessionRunning && !open) open = true;
  promptCardOpen = !!open;
  const card = document.getElementById('prompt-card');
  const button = document.getElementById('utility-randomizer');
  if (card) card.hidden = !promptCardOpen;
  if (button) {
    button.classList.toggle('is-selected', promptCardOpen);
    button.setAttribute('aria-pressed', promptCardOpen ? 'true' : 'false');
  }
  if (promptCardOpen) renderPromptCard();
  return promptCardOpen;
}

function promptTitleText(target) {
  if (!target) return 'What should I draw?';
  if (target.family === 'composition2d') return `${target.items?.length || 0} shapes`;
  if (target.family === 'formComposition') return '2 forms';
  if (target.targetType === 'TriangularPrism') return 'Triangular prism';
  return String(target.targetType || 'Prompt').replace(/\+/g, ' + ');
}

function promptInstructionText(target) {
  if (target?.family === 'corner') return 'Draw this corner in one continuous stroke, starting at either end.';
  if (target?.family === 'direction') return 'Draw this line from the dot outward.';
  return target?.instruction || 'Draw the reference.';
}


function renderPromptApproximation() {
  const el = document.getElementById('prompt-approximation');
  if (!el) return;
  const value = promptApproximationResult && promptApproximationResult.evidenceAvailable ? promptApproximationResult.percent : null;
  const hint = promptApproximationResult?.reasonCodes?.includes('arch-direction') ? ' · start at the dot' : '';
  el.textContent = `Approximation: ${Number.isInteger(value) ? `${value}%` : '—'}${hint}`;
}

function traceTransformChanged(a,b){if(!a||!b)return true;return Math.abs(a.displayScale-b.displayScale)>1e-6||Math.abs(a.screenAnchor?.x-b.screenAnchor?.x)>0.5||Math.abs(a.screenAnchor?.y-b.screenAnchor?.y)>0.5;}

function renderTraceReference(snapshot=promptSession.snapshot()){
  const layer=document.getElementById('trace-reference-layer'),actual=document.getElementById('trace-actual-width'),prefs=practicePreferences?.snapshot();
  if(!layer||!prefs||typeof TraceReference==='undefined')return null;
  const active=snapshot.state==='active'?snapshot.active:null;
  if(!active){layer.hidden=true;layer.replaceChildren();if(actual)actual.textContent='';return null;}
  const visible=!!(prefs.trace.enabled&&prefs.trace.opacity>0),fit=visible?TraceReference.fit(prefs.trace.widthCssPx,window.innerWidth,window.innerHeight,active?.target):null;
  let targetChanged=false;
  if(visible){targetChanged=traceTransformChanged(active.effectiveTransform,fit);const contextChanged=active.assessmentMode!=='fixed-screen'||targetChanged;const alreadyRebased=targetChanged&&!!active.effectiveTransform&&promptRawCandidates.length?interruptActivePromptAttempt(true):false;if(contextChanged)promptSession.setAssessmentContext({visibleTrace:true,effectiveTransform:{displayScale:fit.displayScale,screenAnchor:fit.screenAnchor,actualWidthCssPx:fit.actualWidthCssPx,preferredWidthCssPx:fit.preferredWidthCssPx},targetChanged:targetChanged&&!!active.effectiveTransform&&!alreadyRebased});}
  else if(active.assessmentMode==='fixed-screen')promptSession.setAssessmentContext({visibleTrace:false,effectiveTransform:active.effectiveTransform});
  const result=TraceReference.render(layer,active.target,prefs.trace,{width:window.innerWidth,height:window.innerHeight});
  if(actual){const size=result?Math.round(result.actualWidthCssPx):0;actual.textContent=result&&Math.abs(size-prefs.trace.widthCssPx)>1?`Preferred ${prefs.trace.widthCssPx}px · shown ${size}px`:result?`Shown at ${size}px`:`Preferred ${prefs.trace.widthCssPx}px`;}
  return result;
}

function interruptActivePromptAttempt(targetChanged=false){
  const snap=promptSession.snapshot();if(snap.state!=='active'||!snap.active)return false;
  const hasInk=promptRawCandidates.length>0||promptFormStrokes.length>0||!!(isDrawing&&currentStroke&&currentStroke.coords.length>2);
  promptSession.recordInterruptedAttempt(hasInk);
  if(hasInk)promptSession.beginAttempt(recognitionStrokeId,targetChanged);
  clearPromptCandidateEvidence();
  return hasInk;
}

function syncTracePreferenceControls(trace=practicePreferences?.snapshot().trace){
  if(!trace)return;
  for(const input of document.querySelectorAll?.('[data-trace-setting="opacity"]')||[]){input.value=String(trace.opacity);input.disabled=!!isDrawing;const output=input.parentElement?.querySelector?.('output');if(output)output.textContent=`${Math.round(trace.opacity*100)}%`;}
  for(const input of document.querySelectorAll?.('[data-trace-setting="widthCssPx"]')||[]){input.value=String(trace.widthCssPx);input.disabled=!!isDrawing;const output=input.parentElement?.querySelector?.('output');if(output)output.textContent=`${trace.widthCssPx} px`;}
}

function changeTracePreferences(patch){
  if(!practicePreferences||isDrawing||dataOperationInProgress)return false;
  const before=practicePreferences.snapshot().trace,wasVisible=before.enabled&&before.opacity>0;
  if(!practicePreferences.setTrace(patch))return false;
  const after=practicePreferences.snapshot().trace,isVisible=after.enabled&&after.opacity>0,snap=promptSession.snapshot();
  if(snap.state==='active'&&snap.active){
    const modeChanged=wasVisible!==isVisible,widthChanged=before.widthCssPx!==after.widthCssPx;
    const nextTransform=isVisible?TraceReference.fit(after.widthCssPx,window.innerWidth,window.innerHeight,snap.active.target):snap.active.effectiveTransform;
    const geometryChanged=widthChanged||(isVisible&&traceTransformChanged(snap.active.effectiveTransform,nextTransform));
    if(modeChanged||geometryChanged){const interrupted=interruptActivePromptAttempt(geometryChanged);promptSession.setAssessmentContext({visibleTrace:isVisible,effectiveTransform:nextTransform?{displayScale:nextTransform.displayScale,screenAnchor:nextTransform.screenAnchor,actualWidthCssPx:nextTransform.actualWidthCssPx,preferredWidthCssPx:nextTransform.preferredWidthCssPx}:snap.active.effectiveTransform,targetChanged:geometryChanged&&!interrupted});}
  }
  renderPromptCard();
  syncTracePreferenceControls(after);
  return true;
}

let tracePreferenceFrame=null;
let pendingTracePreferencePatch=null;
function queueTracePreferenceChange(patch){pendingTracePreferencePatch=Object.assign(pendingTracePreferencePatch||{},patch);if(tracePreferenceFrame!==null)return;tracePreferenceFrame=requestAnimationFrame(()=>{tracePreferenceFrame=null;const next=pendingTracePreferencePatch;pendingTracePreferencePatch=null;if(next)changeTracePreferences(next);});}
function drainPendingTracePreferenceChange(){
  if(tracePreferenceFrame!==null){cancelAnimationFrame(tracePreferenceFrame);tracePreferenceFrame=null;}
  const patch=pendingTracePreferencePatch;pendingTracePreferencePatch=null;
  if(!patch)return true;
  if(isDrawing||dataOperationInProgress){pendingTracePreferencePatch=Object.assign(pendingTracePreferencePatch||{},patch);return false;}
  return changeTracePreferences(patch);
}

const PROMPT_CATEGORY_LABELS = { line:'Line', shape:'Shape', angle:'Angle', arch:'Arch', mixed:'Mixed' };
function promptCategoryCounts(tally){return{line:tally.line,shape:tally.shape.triangle+tally.shape.rectangle+tally.shape.circle,angle:tally.angle,arch:tally.shape.arch,mixed:tally.total};}
function promptTallyRows(tally){return[['Line',tally.line],['Angle',tally.angle],['Triangle',tally.shape.triangle],['Rectangle',tally.shape.rectangle],['Circle',tally.shape.circle],['Arch',tally.shape.arch],['Relationship',tally.relationship],['Composition',tally.composition],['3D form',tally.form],['Total',tally.total]];}
function renderPromptCard() {
  const card = document.getElementById('prompt-card');
  if (!card) return;
  const snap = promptSession.snapshot();
  const idle = document.getElementById('prompt-idle');
  const active = document.getElementById('prompt-active');
  const complete = document.getElementById('prompt-complete');
  const close = document.getElementById('prompt-close');
  const title = document.getElementById('prompt-title');
  const reference = document.getElementById('prompt-reference');
  const instruction = document.getElementById('prompt-instruction');
  const categorySelector = document.getElementById('prompt-category-selector');
  const dimensionSelector = document.getElementById('prompt-mode-selector');
  const acknowledging = snap.state === 'completing' && !!promptCompletionAck;
  if (idle) idle.hidden = snap.state !== 'idle';
  if (active) active.hidden = snap.state !== 'active';
  if (complete) complete.hidden = !acknowledging;
  if (close) close.hidden = snap.state !== 'idle';
  const displayTarget = snap.active?.target || promptCompletionAck?.target || null;
  if (title) title.textContent = promptTitleText(displayTarget);
  if (snap.state === 'active' && snap.active) {
    if (reference) {
      reference.innerHTML = snap.active.target.reference?.svg || '';
      const svg=reference.querySelector?.('svg.prompt-reference-svg');
      if(svg&&typeof TraceReference?.targetViewBox==='function')svg.setAttribute('viewBox',TraceReference.targetViewBox(snap.active.target));
    }
    if (instruction) instruction.textContent = promptInstructionText(snap.active.target);
  } else {
    if (reference) reference.textContent = '';
    if (instruction) instruction.textContent = '';
  }
  if(categorySelector)for(const category of PromptSession.CATEGORIES||['line','shape','angle','arch','mixed']){const button=document.getElementById(`prompt-category-${category}`);if(button)button.setAttribute('aria-pressed',snap.category===category?'true':'false');}
  if(dimensionSelector)dimensionSelector.hidden=snap.category==='line'||snap.category==='angle'||snap.category==='arch';
  for (const mode of PromptSession.MODES) {
    const b = document.getElementById(`prompt-mode-${mode}`);
    if (b) b.setAttribute('aria-pressed', snap.mode === mode ? 'true' : 'false');
  }
  for (const profile of PromptSession.PROFILES) {
    const b = document.getElementById(`prompt-profile-${profile}`);
    if (b) b.setAttribute('aria-pressed', snap.profile === profile ? 'true' : 'false');
  }
  const tally=PromptStats.completedTally(promptStats.snapshot()),counts=promptCategoryCounts(tally);
  for(const category of Object.keys(counts)){const count=document.getElementById('prompt-count-'+category);if(count)count.textContent=String(counts[category]);}
  const tallyList=document.getElementById('prompt-tally');
  if(tallyList){tallyList.textContent='';for(const [label,value] of promptTallyRows(tally)){const row=document.createElement('div');row.className='prompt-tally-row';const name=document.createElement('span');name.textContent=label;const number=document.createElement('strong');number.textContent=String(value);row.appendChild(name);row.appendChild(number);tallyList.appendChild(row);}}
  const completeText=document.getElementById('prompt-complete-text');
  if(completeText&&acknowledging){const requested=promptCompletionAck?.target?.configuredCategory;const category=Object.prototype.hasOwnProperty.call(counts,requested)?requested:'mixed';completeText.textContent='Recognized - '+PROMPT_CATEGORY_LABELS[category]+' '+counts[category];}
  const prefs=practicePreferences?.snapshot();
  const traceButton=document.getElementById('prompt-trace-toggle');
  if(traceButton){traceButton.setAttribute('aria-pressed',prefs?.trace.enabled?'true':'false');traceButton.disabled=!!isDrawing;}
  const opacity=document.getElementById('trace-opacity'),width=document.getElementById('trace-width');
  const opacityValue=document.getElementById('trace-opacity-value'),widthValue=document.getElementById('trace-width-value');
  if(opacity&&prefs){opacity.value=String(prefs.trace.opacity);opacity.disabled=!!isDrawing;}
  if(width&&prefs){width.value=String(prefs.trace.widthCssPx);width.disabled=!!isDrawing;}
  if(opacityValue&&prefs)opacityValue.textContent=`${Math.round(prefs.trace.opacity*100)}%`;
  if(widthValue&&prefs)widthValue.textContent=`${prefs.trace.widthCssPx} px`;
  renderTraceReference(snap);
  renderPromptApproximation();
}

function promptEvidenceSnapshot() {
  return {
    shapes: promptShapeCandidates,
    directions: promptDirectionCandidates,
    corners: promptCornerCandidates,
    relationships: promptRelationshipEvents,
    formResult: promptBestFormResult || promptFormResult
  };
}

function updatePromptApproximation() {
  const snap = promptSession.snapshot();
  if (snap.state !== 'active' || !snap.active) {
    promptApproximationResult = null;
    renderPromptApproximation();
    return null;
  }
  const active=snap.active,scaleValue=active.effectiveTransform?.displayScale||active.target.referenceScale||1;
  const evaluatorTarget=typeof PromptGeometry!=='undefined'?PromptGeometry.scaleTarget(active.target,scaleValue):active.target;
  const isForm=['form','formComposition'].includes(active.target.family),formResult=promptFormResult;
  const rawResult=isForm&&typeof AttemptEvaluator!=='undefined'
    ?AttemptEvaluator.adaptFormResult(formResult)
    :typeof AttemptEvaluator!=='undefined'&&promptRawCandidates.length&&!promptAttemptTruncated
      ?AttemptEvaluator.evaluate({target:evaluatorTarget,candidates:promptRawCandidates,assistance:active.assessmentMode==='fixed-screen'?'traced':'freehand',anchor:{x:window.innerWidth/2,y:window.innerHeight/2}}):null;
  const rawEvaluatorSupported=isForm||['direction','corner','primitive','relationship','composition2d'].includes(active.target.family);
  promptApproximationResult=rawEvaluatorSupported?rawResult:(typeof PromptSimilarity!=='undefined'&&PromptSimilarity&&typeof PromptSimilarity.score==='function'?PromptSimilarity.score(active.target,promptEvidenceSnapshot()):null);
  renderPromptApproximation();
  return promptApproximationResult;
}

function activePromptRuntimeSnapshot() {
  const snap = promptSession.snapshot();
  if (!snap.active) return null;
  return { target:snap.active.target, visibleMs:snap.active.accumulatedVisibleMs || 0, drawingMs:snap.active.accumulatedDrawingMs || 0, strokeCount:snap.active.strokeCount || 0, generation:snap.generation };
}

function clearPromptCandidateEvidence() {
  promptFormStrokes = [];
  promptShapeCandidates = [];
  promptRawCandidates = [];
  promptRawCoordinatePairs = 0;
  promptAttemptTruncated = false;
  promptDirectionCandidates = [];
  promptCornerCandidates = [];
  promptRelationshipEvents = [];
  promptFormResult = null;
  promptBestFormResult = null;
  promptFormStrokeSequence = 0;
  promptApproximationResult = null;
  if (promptFormDebounceTimer !== null) clearTimeout(promptFormDebounceTimer);
  promptFormDebounceTimer = null;
  formRecognitionEngine.reset();
  renderPromptApproximation();
}

function capturePromptRawEvidence(meta,practiceStroke){
  const snap=promptSession.snapshot();if(snap.state!=='active'||!snap.active||!practiceStroke)return false;
  const id=meta?.id??recognitionStrokeId,paths=practiceStroke.directionSubpaths||[],start=Number.isInteger(practiceStroke.promptBoundarySubpathIndex)?practiceStroke.promptBoundarySubpathIndex:0;
  const usable=paths.slice(start).map(flat=>{const points=[];for(let i=0;i+1<flat.length;i+=2)if(Number.isFinite(flat[i])&&Number.isFinite(flat[i+1]))points.push({x:flat[i],y:flat[i+1]});return points;}).filter(points=>points.length>=2);
  if(!usable.length)return false;
  const pairCount=usable.reduce((n,p)=>n+p.length,0);
  if(promptRawCandidates.length+usable.length>96||promptRawCoordinatePairs+pairCount>12288){promptAttemptTruncated=true;return false;}
  for(const points of usable)promptRawCandidates.push({id:`${id}:${promptRawCandidates.length}`,sourceStrokeIds:[id],points});
  promptRawCoordinatePairs+=pairCount;
  return true;
}

function finalizeAdaptivePrompt(outcome,evaluation,terminalEventId,runtime={}){
  if(!adaptivePracticeStats)return null;
  const before=promptSession.snapshot();if(!before.active)return null;
  if(promptRawCandidates.length){const measured=evaluation||promptApproximationResult,quality=Number.isFinite(measured?.quality)?measured.quality:(measured?.evidenceAvailable&&Number.isFinite(measured?.percent)?measured.percent/100:null);promptSession.recordFinalizedAttempt({quality,percent:measured?.percent??null,components:measured?.components||{},metrics:measured?.metrics||{},candidateId:measured?.candidateId||null,evidenceAvailable:!!measured?.evidenceAvailable,finalizedAtMs:Date.now(),attemptSequence:before.active.attemptSequence||0});}
  const current=promptSession.snapshot(),active=current.active||before.active,first=active.firstFinalizedAttempt,best=active.bestFinalizedAttempt,measured=evaluation||promptApproximationResult,chosen=first||(measured?.evidenceAvailable?measured:null),occurredAtMs=Date.now(),now=new Date(occurredAtMs),eventDayKey=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  const quality=chosen?(Number.isFinite(chosen.quality)?chosen.quality:(Number.isFinite(chosen.percent)?chosen.percent/100:null)):null;
  const category=['line','angle','shape'].includes(active.target.category)?active.target.category:active.target.family==='direction'?'line':active.target.family==='corner'?'angle':'shape';
  const qualityAvailable=!!chosen&&!promptAttemptTruncated&&Number.isFinite(quality);
  return{terminalEventId,occurredAtMs,eventDayKey,eventUtcOffsetMinutes:-now.getTimezoneOffset(),promptId:active.target.promptId,category,family:active.target.family,dimension:['form','formComposition'].includes(active.target.family)?'3d':'2d',type:active.target.targetType||null,descriptor:active.target.learningDescriptor||PromptGeometry.descriptor(active.target,active.effectiveTransform?.displayScale||1),assistance:active.assistance||'freehand',mixedAssistance:!!active.mixedAssistance,outcome,quality,qualityAvailable,train:qualityAvailable&&!active.mixedAssistance,components:first?.components||chosen?.components||{},firstFinalizedAttempt:first||null,bestFinalizedAttempt:best||null,finalizedAttemptCount:active.attemptCount||0,interruptedAttemptCount:active.interruptedAttemptCount||0,totalStrokes:active.strokeCount||0,visibleMs:Math.max(0,Number(runtime.visibleMs)||0),drawingMs:Math.max(0,Number(runtime.drawingMs)||0),evaluatorVersion:1,learnerVersion:1,reasonCodes:measured?.reasonCodes||[]};
}

function finalizePrompt(outcome,detail={}){
  const snap=promptSession.snapshot();if(snap.pendingTerminal)return snap.pendingTerminal.outcome===outcome?settleTerminalEvent(snap.pendingTerminal):{ok:false,durable:false,error:new Error('Another prompt outcome is awaiting recovery.')};
  if(snap.state!=='active'||!snap.active)return{ok:false,durable:false,error:new Error('There is no active prompt to finalize.')};
  const target=snap.active.target,runtime=activePromptRuntimeSnapshot()||{},eventId=promptSession.nextTerminalEventId(),evaluation=detail.evaluatorResult||promptApproximationResult,adaptiveSummary=finalizeAdaptivePrompt(outcome,evaluation,eventId,runtime),nowMs=adaptiveSummary?.occurredAtMs||Date.now(),now=new Date(nowMs),eventDayKey=adaptiveSummary?.eventDayKey||`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  const formResults=[];
  if(outcome==='completed'&&target.family==='form')formResults.push({form:target.targetType,actual:detail.formResult?.actual||{}});
  else if(outcome==='completed'&&target.family==='formComposition')for(let i=0;i<(target.items||[]).length;i++){const item=target.items[i],form=item.form||item.targetType,result=(detail.formResult?.items||[])[i];if(form)formResults.push({form,actual:result?.actual||{}});}
  const formPairs=outcome==='completed'&&target.family==='formComposition'&&target.items?.length===2?[[target.items[0].form||target.items[0].targetType,target.items[1].form||target.items[1].targetType]]:[];
  const event={terminalEventId:eventId,outcome,target,active:snap.active,runtime:{visibleMs:Math.max(0,Number(runtime.visibleMs)||0),drawingMs:Math.max(0,Number(runtime.drawingMs)||0),strokeCount:Math.max(0,Number(runtime.strokeCount)||0)},dimension:['form','formComposition'].includes(target.family)?'3d':'2d',eventDayKey,eventUtcOffsetMinutes:-now.getTimezoneOffset(),occurredAtMs:nowMs,formResults,formPairs,adaptiveSummary,affectedDomains:['prompt-stats','history-stats','adaptive-practice'].concat(['form','formComposition'].includes(target.family)?['form-practice-stats']:[])};
  const prepared=promptSession.prepareTerminal(event);if(!prepared.ok){terminalAccountingMessage=prepared.error?.message||'The prompt outcome could not be prepared safely.';return{ok:false,durable:false,error:prepared.error||new Error(terminalAccountingMessage)};}
  return settleTerminalEvent(prepared.event);
}

function logPromptShown(target) {
  promptStats.shown(target);
  historyStats.recordPrompt({ kind:'shown', mode:target.mode, family:target.family });
  rememberPromptDescriptor(target);
  if(adaptivePracticeStats){const active=promptSession.snapshot().active;adaptivePracticeStats.recordShown({assistance:active?.assistance||'freehand',category:target.category||'shape',descriptor:target.learningDescriptor||PromptGeometry.descriptor(target,active?.effectiveTransform?.displayScale||1),noveltyDescriptor:compactPromptNoveltyDescriptor(target)});}
}

function activateGeneratedPrompt(replaceExisting) {
  if(dataOperationInProgress||promptSession.snapshot().pendingTerminal)return false;
  const target = generatePromptForCurrentMode();
  if (!target) return false;
  clearPromptCandidateEvidence();
  const hasCurrent=!!promptSession.snapshot().active;
  const next = replaceExisting&&hasCurrent ? promptSession.replace(target, recognitionStrokeId) : promptSession.start(target, recognitionStrokeId);
  if (!next) return false;
  const prefs=practicePreferences?.snapshot(),visibleTrace=!!(prefs?.trace.enabled&&prefs.trace.opacity>0),traceFit=visibleTrace?TraceReference.fit(prefs.trace.widthCssPx,window.innerWidth,window.innerHeight,target):null;
  promptSession.setAssessmentContext({visibleTrace,effectiveTransform:traceFit?{displayScale:traceFit.displayScale,screenAnchor:traceFit.screenAnchor,actualWidthCssPx:traceFit.actualWidthCssPx,preferredWidthCssPx:traceFit.preferredWidthCssPx}:null});
  logPromptShown(target);
  setPromptCardOpen(true);
  renderPromptCard();
  if (statsDrawerState.mode === 'history' && statsDrawerState.historyView === 'prompts') renderStatsDrawer();
  return true;
}

function startRandomPrompt() {
  if (isDrawing || isPanning || dataOperationInProgress) return false;
  if (promptSession.snapshot().state !== 'idle'||promptSession.snapshot().pendingTerminal) return false;
  if (promptCompletionTimer !== null) clearTimeout(promptCompletionTimer);
  promptCompletionTimer = null; promptCompletionAck = null;
  return activateGeneratedPrompt(false);
}

function completeActivePrompt(detail = {}) {
  if(dataOperationInProgress)return false;
  const before = promptSession.snapshot();
  let replayedCompletion=false;
  if (before.pendingTerminal) { if(before.pendingTerminal.outcome!=='completed')return false;const replay=settleTerminalEvent(before.pendingTerminal);if(!replay.ok)return false;replayedCompletion=true; }
  const ready=promptSession.snapshot();
  if ((!replayedCompletion&&ready.state !== 'active')||(replayedCompletion&&ready.state!=='completing')||!ready.active) return false;
  const target = ready.active.target;
  const accounting=replayedCompletion?{ok:true,durable:false,volatile:volatileTerminalIds.has(before.pendingTerminal.terminalEventId)}:finalizePrompt('completed',detail);
  if(!accounting.ok)return false;
  if (!promptSession.beginComplete()) return false;
  clearPromptCandidateEvidence();
  promptCompletionAck = { target, promptId:target.promptId };
  renderPromptCard();
  if (promptCompletionTimer !== null) clearTimeout(promptCompletionTimer);
  promptCompletionResumeCallback = () => {
    promptCompletionTimer = null;
    promptCompletionDueAt = null;
    promptCompletionResumeCallback = null;
    const current = promptSession.snapshot();
    if (current.state !== 'completing' || !current.active || current.active.target.promptId !== target.promptId) return;
    promptCompletionAck = null;
    activateGeneratedPrompt(true);
  };
  promptCompletionDueAt = Date.now()+550;promptCompletionTimer = setTimeout(promptCompletionResumeCallback, 550);
  if (statsDrawerState.mode === 'history') renderStatsDrawer();
  return true;
}

function skipActivePrompt() {
  if(dataOperationInProgress)return false;
  const snap = promptSession.snapshot();let alreadySkipped=false;
  if (snap.pendingTerminal) { if(snap.pendingTerminal.outcome!=='skipped')return false;const replay=settleTerminalEvent(snap.pendingTerminal);if(!replay.ok)return false;alreadySkipped=true; }
  const ready=promptSession.snapshot();if (ready.state !== 'active' || !ready.active) return false;
  const accounting=alreadySkipped?{ok:true}:finalizePrompt('skipped',{});if(!accounting.ok){renderPromptCard();return false;}
  if (promptCompletionTimer !== null) clearTimeout(promptCompletionTimer);
  promptCompletionTimer = null; promptCompletionAck = null;
  const ok = activateGeneratedPrompt(true);
  if (statsDrawerState.mode === 'history') renderStatsDrawer();
  return ok;
}

function stopActivePrompt() {
  if(dataOperationInProgress)return false;
  let snap = promptSession.snapshot();
  if (snap.state === 'idle') return false;
  if (promptCompletionTimer !== null) clearTimeout(promptCompletionTimer);
  promptCompletionTimer = null;
  let replayedOutcome=false;
  if(snap.pendingTerminal){const replay=settleTerminalEvent(snap.pendingTerminal);if(!replay.ok){renderPromptCard();return false;}replayedOutcome=true;snap=promptSession.snapshot();}
  if (snap.state === 'active' && snap.active) {
    if(replayedOutcome)promptSession.clearActive();
    else {const accounting=finalizePrompt('stopped',{});if(!accounting.ok){renderPromptCard();return false;}}
  } else {
    // A recognized prompt was already accounted as completed. Stop only cancels auto-next.
    promptSession.clearActive();
  }
  promptCompletionAck = null;
  clearPromptCandidateEvidence();
  setPromptCardOpen(true);
  renderPromptCard();
  if (statsDrawerState.mode === 'history') renderStatsDrawer();
  return true;
}

function tryAgainActivePrompt(){
  if(dataOperationInProgress)return false;
  const snap=promptSession.snapshot();if(snap.state!=='active'||!snap.active||isDrawing||isPanning)return false;
  const evaluation=updatePromptApproximation();
  if(promptRawCandidates.length){
    const quality=Number.isFinite(evaluation?.quality)?evaluation.quality:(Number.isFinite(evaluation?.percent)?evaluation.percent/100:null);
    promptSession.recordFinalizedAttempt({quality,percent:evaluation?.percent??null,components:evaluation?.components||{},metrics:evaluation?.metrics||{},candidateId:evaluation?.candidateId||null,finalizedAtMs:Date.now(),attemptSequence:snap.active.attemptSequence||0,evidenceAvailable:!!evaluation?.evidenceAvailable});
  }
  promptSession.beginAttempt(recognitionStrokeId,false);
  clearPromptCandidateEvidence();
  const note=document.getElementById('prompt-attempt-note');if(note)note.textContent='Attempt recorded. The next lines start a fresh attempt for this prompt.';
  renderPromptCard();return true;
}

function queueFormPromptAnalysis() {
  const snap = promptSession.snapshot();
  if (snap.state !== 'active' || !snap.active || !['form','formComposition'].includes(snap.active.target.family)) return;
  const target = snap.active.target;
  // Single-form approximation should become informative after the first
  // structural stroke (for example one cylinder cap or the sphere silhouette).
  // Two-form prompts need at least two strokes before a partition is meaningful.
  let minimum = target.family === 'formComposition' ? 2 : 1;
  if (promptFormStrokes.length < minimum) return;
  if (promptFormDebounceTimer !== null) clearTimeout(promptFormDebounceTimer);
  const revision = promptSession.bumpCandidateRevision();
  const fresh = promptSession.snapshot();
  promptFormDebounceTimer = setTimeout(() => {
    promptFormDebounceTimer = null;
    const latest = promptSession.snapshot();
    if (latest.state !== 'active' || !latest.active || latest.active.target.promptId !== fresh.active.target.promptId || latest.generation !== fresh.generation || latest.active.candidateRevision !== revision) return;
    const transform=latest.active.effectiveTransform||{},scale=Number(transform.displayScale)||1,anchor=transform.screenAnchor||{x:window.innerWidth/2,y:window.innerHeight/2};
    // Hiding the guide changes placement alignment, not the size the learner
    // has already seen. Keep the retained scale in translation-aligned mode;
    // only a visible guide fixes the target to its recorded screen anchor.
    const analyzedTarget=latest.active.assessmentMode==='fixed-screen'?PromptGeometry.transformTarget(latest.active.target,scale,anchor):PromptGeometry.scaleTarget(latest.active.target,scale);
    formRecognitionEngine.analyze({ promptId:latest.active.target.promptId, generation:latest.generation, revision, targetRevision:latest.active.targetRevision, assessmentMode:latest.active.assessmentMode, target:analyzedTarget, strokes:promptFormStrokes.slice(-96) });
  }, 120);
}

function rebaseActivePromptEvidence(resetAccounting, countAsShown) {
  const before = promptSession.snapshot();
  if (before.state !== 'active' || !before.active) return false;
  promptSession.rebase(recognitionStrokeId, !!resetAccounting);
  clearPromptCandidateEvidence();
  if (countAsShown) logPromptShown(promptSession.snapshot().active.target);
  renderPromptCard();
  return true;
}

function initializePromptRandomizerUI() {
  const restored = promptSession.snapshot();
  if (restored.state === 'active') {
    promptSession.rebase(recognitionStrokeId, false);
    clearPromptCandidateEvidence();
    promptCardOpen = true;
  }
  document.getElementById('utility-randomizer')?.addEventListener('click', () => {
    const state = promptSession.snapshot().state;
    if (state === 'active' || state === 'completing') setPromptCardOpen(true);
    else setPromptCardOpen(!promptCardOpen);
  });
  document.getElementById('prompt-close')?.addEventListener('click', () => { if (promptSession.snapshot().state === 'idle') setPromptCardOpen(false); });
  document.getElementById('prompt-randomize')?.addEventListener('click', startRandomPrompt);
  document.getElementById('prompt-try-again')?.addEventListener('click',tryAgainActivePrompt);
  document.getElementById('prompt-skip')?.addEventListener('click', skipActivePrompt);
  document.getElementById('prompt-stop')?.addEventListener('click', stopActivePrompt);
  document.getElementById('prompt-stop-ack')?.addEventListener('click', stopActivePrompt);
  for(const category of PromptSession.CATEGORIES||['line','shape','angle','arch','mixed'])document.getElementById(`prompt-category-${category}`)?.addEventListener('click',()=>{if(promptSession.snapshot().state!=='idle')return;promptSession.setCategory(category);renderPromptCard();});
  for (const mode of PromptSession.MODES) {
    document.getElementById(`prompt-mode-${mode}`)?.addEventListener('click', () => {
      if (promptSession.snapshot().state !== 'idle') return;
      promptSession.setMode(mode); renderPromptCard();
    });
  }
  for (const profile of PromptSession.PROFILES) {
    document.getElementById(`prompt-profile-${profile}`)?.addEventListener('click', () => {
      if (promptSession.snapshot().state !== 'idle') return;
      promptSession.setProfile(profile); renderPromptCard();
    });
  }
  document.getElementById('prompt-trace-toggle')?.addEventListener('click',()=>{if(isDrawing)return;const current=practicePreferences?.snapshot().trace;if(current)changeTracePreferences({enabled:!current.enabled});});
  document.getElementById('trace-opacity')?.addEventListener('input',e=>{const value=Math.max(0,Math.min(1,Number(e.target.value)));const label=document.getElementById('trace-opacity-value');if(label)label.textContent=`${Math.round(value*100)}%`;queueTracePreferenceChange({opacity:value});});
  document.getElementById('trace-width')?.addEventListener('input',e=>{const value=Math.max(64,Math.min(PracticePreferences.MAX_TRACE_WIDTH_CSS_PX,Math.round(Number(e.target.value))));const label=document.getElementById('trace-width-value');if(label)label.textContent=`${value} px`;queueTracePreferenceChange({widthCssPx:value});});
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') promptSession.commitVisible();
    else promptSession.resumeVisible();
  });
  setPromptCardOpen(promptCardOpen);
  renderPromptCard();
}

function formatVariationNumber(value, decimals = 1) {
  return Number.isFinite(value) ? Number(value.toFixed(decimals)).toLocaleString() : '—';
}

function rotationModeLabel(mode) {
  const labels = {
    'rectangle-long-axis-180': 'Rectangle direction · 0–180°',
    'square-side-axis-90': 'Square orientation · 0–90°',
    'ellipse-long-axis-180': 'Ellipse direction · 0–180°',
    'triangle-apex-360': 'Triangle direction · 0–360°',
    'triangle-equilateral-120': 'Equilateral orientation · 0–120°'
  };
  return labels[mode] || mode;
}

let variationBarTooltip = null;
let variationTooltipPinned = false;

function ensureVariationBarTooltip() {
  if (variationBarTooltip) return variationBarTooltip;
  const tooltip = document.createElement('div');
  tooltip.className = 'variation-bar-tooltip';
  tooltip.hidden = true;
  tooltip.setAttribute?.('role', 'tooltip');
  document.body.appendChild(tooltip);
  variationBarTooltip = tooltip;
  return tooltip;
}

function positionVariationBarTooltip(event) {
  if (!variationBarTooltip || variationBarTooltip.hidden) return;
  const x = Number.isFinite(event && event.clientX) ? event.clientX : window.innerWidth / 2;
  const y = Number.isFinite(event && event.clientY) ? event.clientY : window.innerHeight / 2;
  const tooltipWidth = Number(variationBarTooltip.offsetWidth) || 104;
  const tooltipHeight = Number(variationBarTooltip.offsetHeight) || 28;
  const margin = 8;
  const left = Math.max(margin, Math.min(window.innerWidth - tooltipWidth - margin, x + 12));
  const top = Math.max(margin, Math.min(window.innerHeight - tooltipHeight - margin, y - tooltipHeight - 10));
  variationBarTooltip.style.left = `${Math.round(left)}px`;
  variationBarTooltip.style.top = `${Math.round(top)}px`;
}

function showVariationBarTooltip(text, event, pin = false) {
  if (variationTooltipPinned && !pin) return;
  const tooltip = ensureVariationBarTooltip();
  if (pin) variationTooltipPinned = true;
  tooltip.textContent = text;
  tooltip.hidden = false;
  positionVariationBarTooltip(event);
}

function hideVariationBarTooltip(force = false) {
  if (variationTooltipPinned && !force) return;
  if (variationBarTooltip) variationBarTooltip.hidden = true;
}

function clearVariationTooltipPin() {
  variationTooltipPinned = false;
  hideVariationBarTooltip(true);
}

function formatVariationSampleCount(count) {
  const safeCount = Number.isFinite(count) && count >= 0 ? Math.floor(count) : 0;
  return `${safeCount.toLocaleString()} sample${safeCount === 1 ? '' : 's'}`;
}

function distributionColumnBinRange(minKey, maxKey, columnCount, columnIndex) {
  const span = Math.max(1, maxKey - minKey + 1);
  const startOffset = Math.ceil((columnIndex * span) / columnCount);
  const endOffsetExclusive = Math.ceil(((columnIndex + 1) * span) / columnCount);
  return [
    Math.min(maxKey, minKey + startOffset),
    Math.min(maxKey, minKey + Math.max(startOffset, endOffsetExclusive - 1))
  ];
}

function formatSizeDistributionRange(minBin, maxBin) {
  const low = Math.pow(2, minBin / 4);
  const high = Math.pow(2, (maxBin + 1) / 4);
  return `${formatVariationNumber(low, 1)}–${formatVariationNumber(high, 1)} px`;
}

function formatRotationDistributionRange(minBin, maxBin, periodDegrees) {
  const period = Number.isFinite(periodDegrees) && periodDegrees > 0 ? periodDegrees : 360;
  const low = Math.max(0, minBin * 5);
  const high = Math.min(period, (maxBin + 1) * 5);
  return `${formatVariationNumber(low, 0)}–${formatVariationNumber(high, 0)}°`;
}

function formatProportionDistributionRange(minBin, maxBin) {
  const low = Math.pow(2, minBin / 8);
  const high = Math.pow(2, (maxBin + 1) / 8);
  return `${formatVariationNumber(low, 2)}:1–${formatVariationNumber(high, 2)}:1`;
}

function renderDistributionBars(container, bins, maxColumns = 72, rangeFormatter = null) {
  if (!container) return;
  container.innerHTML = '';
  const entries = Object.entries(bins || {})
    .map(([key, value]) => [Number(key), Number(value)])
    .filter(([key, value]) => Number.isFinite(key) && Number.isFinite(value) && value > 0)
    .sort((a, b) => a[0] - b[0]);

  if (entries.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'variation-empty';
    empty.textContent = 'No samples yet';
    container.appendChild(empty);
    return;
  }

  const minKey = entries[0][0];
  const maxKey = entries[entries.length - 1][0];
  const span = Math.max(1, maxKey - minKey + 1);
  const columnCount = Math.min(maxColumns, span);
  const counts = new Array(columnCount).fill(0);

  for (const [key, count] of entries) {
    const t = Math.floor(((key - minKey) / span) * columnCount);
    counts[Math.max(0, Math.min(columnCount - 1, t))] += count;
  }

  const peak = Math.max(...counts, 1);
  for (let i = 0; i < counts.length; i++) {
    const count = counts[i];
    const [rangeMinBin, rangeMaxBin] = distributionColumnBinRange(minKey, maxKey, columnCount, i);
    const representedRange = typeof rangeFormatter === 'function'
      ? rangeFormatter(rangeMinBin, rangeMaxBin)
      : '';
    const tooltipText = representedRange
      ? `${formatVariationSampleCount(count)} · ${representedRange}`
      : formatVariationSampleCount(count);

    // The full-height slot is the hover target. This makes even a 1px/zero
    // column easy to inspect without changing the visual height of the bar.
    const slot = document.createElement('div');
    slot.className = 'variation-bar-slot';
    slot.setAttribute?.('aria-label', tooltipText);

    const bar = document.createElement('div');
    bar.className = 'variation-bar';
    const fraction = count / peak;
    bar.style.height = count > 0 ? `${Math.max(3, Math.round(36 * fraction))}px` : '1px';
    bar.style.opacity = count > 0 ? String(0.25 + 0.55 * fraction) : '0.08';
    slot.appendChild(bar);

    slot.addEventListener('mouseenter', (event) => showVariationBarTooltip(tooltipText, event));
    slot.addEventListener('mousemove', positionVariationBarTooltip);
    slot.addEventListener('mouseleave', hideVariationBarTooltip);

    container.appendChild(slot);
  }
}

function renderRotationModes(container, rotation) {
  if (!container) return;
  container.innerHTML = '';
  const modeEntries = Object.entries(rotation && rotation.modes ? rotation.modes : {});
  if (modeEntries.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'variation-empty';
    empty.textContent = rotation && rotation.undefined > 0
      ? 'No defined orientation samples yet'
      : 'No samples yet';
    container.appendChild(empty);
    return;
  }

  for (const [modeName, modeData] of modeEntries) {
    const wrapper = document.createElement('div');
    wrapper.className = 'variation-rotation-mode';
    const label = document.createElement('div');
    label.className = 'variation-rotation-mode-label';
    const left = document.createElement('span');
    left.textContent = rotationModeLabel(modeName);
    const right = document.createElement('span');
    right.textContent = Number(modeData.count || 0).toLocaleString();
    label.appendChild(left);
    label.appendChild(right);
    const bars = document.createElement('div');
    bars.className = 'variation-bars';
    renderDistributionBars(
      bars,
      modeData.bins,
      Math.max(1, Math.ceil((modeData.periodDegrees || 360) / 5)),
      (minBin, maxBin) => formatRotationDistributionRange(minBin, maxBin, modeData.periodDegrees || 360)
    );
    wrapper.appendChild(label);
    wrapper.appendChild(bars);
    container.appendChild(wrapper);
  }
}


function formatCoveragePercent(value) {
  const safe = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
  return `${Number(safe.toFixed(1))}%`;
}

function coverageText(summary, noun = 'bins') {
  if (!summary) return `0% · 0 / 0 ${noun}`;
  return `${formatCoveragePercent(summary.percent)} · ${Number(summary.occupied || 0).toLocaleString()} / ${Number(summary.possible || 0).toLocaleString()} ${noun}`;
}

function appendCoverageRow(container, labelText, valueText, fillPercent = null) {
  if (!container) return;
  const row = document.createElement('div');
  row.className = 'coverage-row';
  const label = document.createElement('span');
  label.className = 'coverage-row-label';
  label.textContent = labelText;
  const value = document.createElement('span');
  value.className = 'coverage-row-value';
  value.textContent = valueText;
  row.appendChild(label);
  row.appendChild(value);
  if (Number.isFinite(fillPercent)) {
    const meter = document.createElement('div');
    meter.className = 'coverage-meter';
    const fill = document.createElement('i');
    if (fill.style) fill.style.width = `${Math.max(0, Math.min(100, fillPercent))}%`;
    meter.appendChild(fill);
    row.appendChild(meter);
  }
  container.appendChild(row);
  return row;
}

function renderShapeCoverage(container, stats) {
  if (!container) return;
  container.innerHTML = '';
  const axes = CoverageAnalysis.shapeAxisCoverage(stats);
  const rotations = CoverageAnalysis.shapeRotationCoverage(stats);
  const joint = CoverageAnalysis.shapeJointCoverage(stats);

  appendCoverageRow(container, 'Size span fill', coverageText(axes.size, 'bins'));
  appendCoverageRow(container, 'Proportion span fill', coverageText(axes.proportion, 'bins'));

  const rotationEntries = Object.entries(rotations);
  if (rotationEntries.length === 0) {
    if (stats && stats.rotation && stats.rotation.undefined > 0) {
      appendCoverageRow(container, 'Rotation', 'Undefined for round samples');
    } else {
      appendCoverageRow(container, 'Rotation', 'No defined samples');
    }
  } else {
    for (const [modeName, summary] of rotationEntries) {
      appendCoverageRow(container, rotationModeLabel(modeName).split(' · ')[0], coverageText(summary, 'bins'));
    }
    if (stats && stats.rotation && stats.rotation.undefined > 0) {
      appendCoverageRow(container, 'Round orientation', `${Number(stats.rotation.undefined).toLocaleString()} undefined`);
    }
  }

  appendCoverageRow(
    container,
    'Joint variation space',
    `${formatCoveragePercent(joint.percent)} · ${joint.occupied.toLocaleString()} / ${joint.possible.toLocaleString()} cells`
  );
  appendCoverageRow(container, 'Joint-eligible samples', Number(joint.eligibleSamples || 0).toLocaleString());
}

function heatmapModeLabel(mode, undefinedRotation) {
  if (undefinedRotation) return 'Round · orientation undefined';
  return rotationModeLabel(mode);
}

function renderShapeHeatmaps(container, stats) {
  if (!container) return;
  container.innerHTML = '';
  const maps = CoverageAnalysis.buildSizeRotationMaps(stats);
  if (maps.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'variation-empty';
    empty.textContent = 'No joint variation samples yet';
    container.appendChild(empty);
    return;
  }

  for (const map of maps) {
    const group = document.createElement('div');
    group.className = 'heatmap-group';
    const label = document.createElement('div');
    label.className = 'heatmap-label';
    const left = document.createElement('span');
    left.textContent = heatmapModeLabel(map.mode, map.undefinedRotation);
    const right = document.createElement('span');
    right.textContent = `${map.rows.length} × ${map.columnCount}`;
    label.appendChild(left);
    label.appendChild(right);

    let peak = 1;
    for (const row of map.rows) for (const count of row.counts) peak = Math.max(peak, count);

    const scroll = document.createElement('div');
    scroll.className = 'heatmap-scroll';
    const grid = document.createElement('div');
    grid.className = 'heatmap-grid';
    grid.style.gridTemplateColumns = `repeat(${map.columnCount}, 7px)`;

    for (const row of map.rows) {
      for (let rotationBin = 0; rotationBin < map.columnCount; rotationBin++) {
        const count = Number(row.counts[rotationBin]) || 0;
        const cell = document.createElement('div');
        cell.className = `heatmap-cell${count > 0 ? ' has-data' : ''}`;
        cell.tabIndex = 0;
        if (count > 0) {
          const intensity = Math.sqrt(count / peak);
          cell.style.setProperty('--heat-opacity', String(0.14 + 0.72 * intensity));
        }
        const sizeRange = formatSizeDistributionRange(row.sizeBin, row.sizeBin);
        const rotationRange = map.undefinedRotation
          ? 'orientation undefined'
          : formatRotationDistributionRange(rotationBin, rotationBin, map.periodDegrees || 360);
        const tooltipText = `${formatVariationSampleCount(count)} · ${sizeRange} · ${rotationRange}`;
        cell.setAttribute?.('aria-label', tooltipText);
        cell.addEventListener('mouseenter', (event) => showVariationBarTooltip(tooltipText, event));
        cell.addEventListener('mousemove', positionVariationBarTooltip);
        cell.addEventListener('mouseleave', () => hideVariationBarTooltip());
        cell.addEventListener('focus', (event) => showVariationBarTooltip(tooltipText, event));
        cell.addEventListener('blur', () => hideVariationBarTooltip());
        cell.addEventListener('click', (event) => {
          for (const selected of grid.querySelectorAll?.('.is-selected') || []) selected.classList.remove('is-selected');
          cell.classList.add('is-selected');
          showVariationBarTooltip(tooltipText, event, true);
        });
        grid.appendChild(cell);
      }
    }
    scroll.appendChild(grid);
    group.appendChild(label);
    group.appendChild(scroll);
    container.appendChild(group);
  }
}

function formatDirectionRunCount(count) {
  const safe = Number.isFinite(count) && count >= 0 ? Math.floor(count) : 0;
  return `${safe.toLocaleString()} run${safe === 1 ? '' : 's'}`;
}

function renderDirectionRose(container, directionSnapshot) {
  if (!container) return;
  container.innerHTML = '';
  const NS = 'http://www.w3.org/2000/svg';
  if (typeof document.createElementNS !== 'function') {
    const fallback = document.createElement('div');
    fallback.className = 'variation-empty';
    fallback.textContent = 'Direction map unavailable in this environment';
    container.appendChild(fallback);
    return;
  }

  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', '72-bin stroke direction map');

  const baseline = document.createElementNS(NS, 'circle');
  baseline.setAttribute('cx', '50'); baseline.setAttribute('cy', '50'); baseline.setAttribute('r', '27');
  baseline.setAttribute('class', 'direction-rose-baseline');
  svg.appendChild(baseline);

  const counts = new Array(72).fill(0);
  const distances = new Array(72).fill(0);
  for (let i = 0; i < 72; i++) {
    counts[i] = Number(directionSnapshot && directionSnapshot.countBins ? directionSnapshot.countBins[String(i)] : 0) || 0;
    distances[i] = Number(directionSnapshot && directionSnapshot.distanceBins ? directionSnapshot.distanceBins[String(i)] : 0) || 0;
  }
  const peak = Math.max(...counts, 1);

  for (let bin = 0; bin < 72; bin++) {
    const count = counts[bin];
    const fraction = count > 0 ? Math.sqrt(count / peak) : 0;
    const angleDeg = bin * 5 + 2.5;
    const radians = angleDeg * Math.PI / 180;
    const inner = 28;
    const outer = count > 0 ? 31 + 15 * fraction : 29.5;
    const x1 = 50 + Math.cos(radians) * inner;
    const y1 = 50 + Math.sin(radians) * inner;
    const x2 = 50 + Math.cos(radians) * outer;
    const y2 = 50 + Math.sin(radians) * outer;
    const tooltipText = `${formatDirectionRunCount(count)} · ${bin * 5}–${(bin + 1) * 5}° · ${formatStrokeDistance(distances[bin])}`;

    const group = document.createElementNS(NS, 'g');
    group.setAttribute('class', 'direction-spoke-group');
    group.setAttribute('tabindex', '0');
    group.setAttribute('aria-label', tooltipText);

    const line = document.createElementNS(NS, 'line');
    line.setAttribute('x1', x1); line.setAttribute('y1', y1); line.setAttribute('x2', x2); line.setAttribute('y2', y2);
    line.setAttribute('class', `direction-spoke${count > 0 ? ' has-data' : ''}`);
    line.setAttribute('stroke-width', count > 0 ? '2.1' : '1.2');
    if (count > 0) line.style.setProperty('--direction-opacity', String(0.18 + 0.72 * fraction));

    const hit = document.createElementNS(NS, 'line');
    hit.setAttribute('x1', x1); hit.setAttribute('y1', y1); hit.setAttribute('x2', 50 + Math.cos(radians) * 47); hit.setAttribute('y2', 50 + Math.sin(radians) * 47);
    hit.setAttribute('class', 'direction-spoke-hit');

    group.appendChild(line); group.appendChild(hit);
    group.addEventListener('mouseenter', (event) => showVariationBarTooltip(tooltipText, event));
    group.addEventListener('mousemove', positionVariationBarTooltip);
    group.addEventListener('mouseleave', () => hideVariationBarTooltip());
    group.addEventListener('focus', (event) => showVariationBarTooltip(tooltipText, event));
    group.addEventListener('blur', () => hideVariationBarTooltip());
    group.addEventListener('click', (event) => {
      for (const selected of svg.querySelectorAll?.('.is-selected') || []) selected.classList.remove('is-selected');
      group.classList.add('is-selected');
      showVariationBarTooltip(tooltipText, event, true);
    });
    svg.appendChild(group);
  }

  for (const [labelText, x, y] of [['→', 92, 50], ['↓', 50, 92], ['←', 8, 50], ['↑', 50, 8]]) {
    const label = document.createElementNS(NS, 'text');
    label.textContent = labelText;
    label.setAttribute('x', x); label.setAttribute('y', y); label.setAttribute('class', 'direction-cardinal');
    svg.appendChild(label);
  }
  container.appendChild(svg);
}

function renderAngleCoverageBars(container, angleBins) {
  if (!container) return;
  container.innerHTML = '';
  const ranges = ['0-30', '30-60', '60-90', '90-120', '120-150', '150-180'];
  const counts = ranges.map(range => Number(angleBins && angleBins[range]) || 0);
  const peak = Math.max(...counts, 1);
  for (let i = 0; i < ranges.length; i++) {
    const range = ranges[i], count = counts[i];
    const row = document.createElement('div'); row.className = 'angle-coverage-row';
    const label = document.createElement('div'); label.className = 'angle-coverage-label'; label.textContent = `${range}°`;
    const track = document.createElement('div'); track.className = 'angle-coverage-track';
    const fill = document.createElement('div'); fill.className = 'angle-coverage-fill';
    fill.style.setProperty('--angle-width', `${count > 0 ? Math.max(4, Math.round(Math.sqrt(count / peak) * 100)) : 0}%`);
    track.appendChild(fill);
    const value = document.createElement('div'); value.className = 'angle-coverage-count'; value.textContent = count.toLocaleString();
    const tooltipText = `${count.toLocaleString()} corner${count === 1 ? '' : 's'} · ${range}°`;
    row.setAttribute?.('aria-label', tooltipText);
    row.addEventListener('mouseenter', (event) => showVariationBarTooltip(tooltipText, event));
    row.addEventListener('mousemove', positionVariationBarTooltip);
    row.addEventListener('mouseleave', () => hideVariationBarTooltip());
    row.appendChild(label); row.appendChild(track); row.appendChild(value);
    container.appendChild(row);
  }
}

function clearStatsElement(element) {
  if (!element) return;
  element.innerHTML = '';
  // The runtime test DOM uses an Array for children; real DOM uses an
  // HTMLCollection and is already cleared by innerHTML above.
  if (Array.isArray(element.children)) element.children.length = 0;
}

function createStatsElement(tag, className = '', text = null) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== null && text !== undefined) element.textContent = String(text);
  return element;
}

function appendStatsTotal(container, labelText, valueText) {
  const row = createStatsElement('div', 'stats-total-row');
  row.appendChild(createStatsElement('span', 'stats-total-label', labelText));
  row.appendChild(createStatsElement('strong', 'stats-total-value', valueText));
  container.appendChild(row);
  return row;
}

function createStatsSection(titleText, summaryText = '') {
  const section = createStatsElement('div', 'variation-section');
  const head = createStatsElement('div', 'variation-section-head');
  head.appendChild(createStatsElement('span', '', titleText));
  head.appendChild(createStatsElement('span', 'variation-range', summaryText));
  section.appendChild(head);
  return section;
}

function shapeObservedSizeText(stats) {
  return stats && stats.size && stats.size.count > 0
    ? `${formatVariationNumber(stats.size.min, 1)} – ${formatVariationNumber(stats.size.max, 1)} px`
    : 'No samples yet';
}

function shapeObservedProportionText(stats) {
  return stats && stats.proportion && stats.proportion.count > 0
    ? `${formatVariationNumber(stats.proportion.min, 2)}:1 – ${formatVariationNumber(stats.proportion.max, 2)}:1`
    : 'No samples yet';
}

function shapeRotationSummaryText(stats) {
  const defined = Number(stats && stats.rotation ? stats.rotation.defined : 0) || 0;
  const undefinedCount = Number(stats && stats.rotation ? stats.rotation.undefined : 0) || 0;
  if (defined + undefinedCount === 0) return 'No samples yet';
  return `${defined.toLocaleString()} defined · ${undefinedCount.toLocaleString()} undefined`;
}

function aggregateRotationCoverage(rotationCoverage) {
  let occupied = 0;
  let possible = 0;
  for (const summary of Object.values(rotationCoverage || {})) {
    occupied += Number(summary && summary.occupied) || 0;
    possible += Number(summary && summary.possible) || 0;
  }
  return {
    occupied,
    possible,
    percent: possible > 0 ? (occupied / possible) * 100 : 0
  };
}

function renderShapeOverviewView(container, stats) {
  appendStatsTotal(container, 'Recorded variation samples', Number(stats.recognizedSamples || 0).toLocaleString()).classList?.add('is-hero');

  const coverageSection = createStatsSection('Coverage', 'Recorded distribution');
  const coverageGrid = createStatsElement('div', 'coverage-summary stats-overview-grid');
  const axes = CoverageAnalysis.shapeAxisCoverage(stats);
  const rotations = CoverageAnalysis.shapeRotationCoverage(stats);
  const rotationAggregate = aggregateRotationCoverage(rotations);
  const joint = CoverageAnalysis.shapeJointCoverage(stats);

  appendCoverageRow(coverageGrid, 'Size span fill', coverageText(axes.size, 'bins'), Number(axes.size?.percent));
  appendCoverageRow(coverageGrid, 'Proportion span fill', coverageText(axes.proportion, 'bins'), Number(axes.proportion?.percent));
  if (rotationAggregate.possible > 0) {
    appendCoverageRow(coverageGrid, 'Rotation coverage', coverageText(rotationAggregate, 'bins'), Number(rotationAggregate.percent));
  } else if (stats.rotation && stats.rotation.undefined > 0) {
    appendCoverageRow(coverageGrid, 'Rotation coverage', 'Undefined for round samples');
  } else {
    appendCoverageRow(coverageGrid, 'Rotation coverage', 'No defined samples');
  }
  appendCoverageRow(
    coverageGrid,
    'Joint variation space',
    `${formatCoveragePercent(joint.percent)} · ${Number(joint.occupied || 0).toLocaleString()} / ${Number(joint.possible || 0).toLocaleString()} cells`,
    Number(joint.percent)
  );
  coverageSection.appendChild(coverageGrid);
  container.appendChild(coverageSection);

  const observedSection = createStatsSection('Observed', 'Recorded range');
  const observedGrid = createStatsElement('div', 'coverage-summary stats-overview-grid');
  appendCoverageRow(observedGrid, 'Apparent size', shapeObservedSizeText(stats));
  appendCoverageRow(observedGrid, 'Proportion', shapeObservedProportionText(stats));
  appendCoverageRow(observedGrid, 'Rotation', shapeRotationSummaryText(stats));
  observedSection.appendChild(observedGrid);
  container.appendChild(observedSection);

  const note = createStatsElement('div', 'stats-overview-note', 'Coverage describes recorded variation, not drawing quality. Span percentages can decrease when your observed range expands.');
  container.appendChild(note);
}

function renderShapeDistributionView(container, stats) {
  const sizeSection = createStatsSection('Apparent size', shapeObservedSizeText(stats));
  const sizeBars = createStatsElement('div', 'variation-bars');
  sizeBars.setAttribute?.('aria-label', 'Apparent size distribution');
  sizeSection.appendChild(sizeBars);
  renderDistributionBars(sizeBars, stats.size && stats.size.bins, 48, formatSizeDistributionRange);
  container.appendChild(sizeSection);

  const rotationSection = createStatsSection('Rotation', shapeRotationSummaryText(stats));
  const rotationModes = createStatsElement('div', 'variation-rotation-modes');
  rotationSection.appendChild(rotationModes);
  renderRotationModes(rotationModes, stats.rotation);
  container.appendChild(rotationSection);

  const proportionSection = createStatsSection('Proportion', shapeObservedProportionText(stats));
  const proportionBars = createStatsElement('div', 'variation-bars');
  proportionBars.setAttribute?.('aria-label', 'Shape proportion distribution');
  proportionSection.appendChild(proportionBars);
  renderDistributionBars(proportionBars, stats.proportion && stats.proportion.bins, 48, formatProportionDistributionRange);
  container.appendChild(proportionSection);
}

function heatmapMapKey(map) {
  return String(map && map.mode ? map.mode : (map && map.undefinedRotation ? 'undefined-rotation' : 'unknown'));
}

function heatmapMapButtonLabel(map) {
  if (map && map.undefinedRotation) return 'Round';
  return rotationModeLabel(map && map.mode ? map.mode : '').split(' · ')[0];
}

function renderSingleShapeHeatmap(container, map) {
  const header = createStatsElement('div', 'stats-map-header');
  header.appendChild(createStatsElement('span', '', heatmapModeLabel(map.mode, map.undefinedRotation)));
  header.appendChild(createStatsElement('span', '', `${map.rows.length} × ${map.columnCount}`));
  container.appendChild(header);

  let peak = 1;
  for (const row of map.rows) for (const count of row.counts) peak = Math.max(peak, Number(count) || 0);

  const scroll = createStatsElement('div', 'heatmap-scroll stats-map-scroll');
  const grid = createStatsElement('div', 'heatmap-grid');
  grid.style.gridTemplateColumns = `repeat(${map.columnCount}, 7px)`;
  grid.setAttribute?.('role', 'grid');
  grid.setAttribute?.('aria-label', `${heatmapModeLabel(map.mode, map.undefinedRotation)} size by rotation map`);

  for (const row of map.rows) {
    for (let rotationBin = 0; rotationBin < map.columnCount; rotationBin++) {
      const count = Number(row.counts[rotationBin]) || 0;
      const cell = createStatsElement('div', `heatmap-cell${count > 0 ? ' has-data' : ''}`);
      cell.tabIndex = 0;
      if (count > 0) {
        const intensity = Math.sqrt(count / peak);
        cell.style.setProperty('--heat-opacity', String(0.14 + 0.72 * intensity));
      }
      const sizeRange = formatSizeDistributionRange(row.sizeBin, row.sizeBin);
      const rotationRange = map.undefinedRotation
        ? 'orientation undefined'
        : formatRotationDistributionRange(rotationBin, rotationBin, map.periodDegrees || 360);
      const tooltipText = `${formatVariationSampleCount(count)} · ${sizeRange} · ${rotationRange}`;
      cell.setAttribute?.('aria-label', tooltipText);
      cell.addEventListener('mouseenter', (event) => showVariationBarTooltip(tooltipText, event));
      cell.addEventListener('mousemove', positionVariationBarTooltip);
      cell.addEventListener('mouseleave', () => hideVariationBarTooltip());
      cell.addEventListener('focus', (event) => showVariationBarTooltip(tooltipText, event));
      cell.addEventListener('blur', () => hideVariationBarTooltip());
      cell.addEventListener('click', (event) => {
        for (const selected of grid.querySelectorAll?.('.is-selected') || []) selected.classList.remove('is-selected');
        cell.classList.add('is-selected');
        showVariationBarTooltip(tooltipText, event, true);
      });
      grid.appendChild(cell);
    }
  }

  scroll.appendChild(grid);
  container.appendChild(scroll);
}

function renderShapeMapView(container, shapeName, stats) {
  const maps = CoverageAnalysis.buildSizeRotationMaps(stats);
  if (maps.length === 0) {
    container.appendChild(createStatsElement('div', 'variation-empty', 'No joint variation samples yet'));
    return;
  }

  const keys = maps.map(heatmapMapKey);
  let selectedKey = statsDrawerState.mapModeByShape[shapeName];
  if (!keys.includes(selectedKey)) selectedKey = keys[0];
  statsDrawerState.mapModeByShape[shapeName] = selectedKey;

  if (maps.length > 1) {
    const selector = createStatsElement('div', 'stats-map-modes');
    selector.setAttribute?.('aria-label', 'Heatmap orientation mode');
    for (const map of maps) {
      const key = heatmapMapKey(map);
      const button = createStatsElement('button', `stats-map-mode-button${key === selectedKey ? ' is-selected' : ''}`, heatmapMapButtonLabel(map));
      button.type = 'button';
      button.setAttribute?.('aria-pressed', key === selectedKey ? 'true' : 'false');
      button.addEventListener('click', () => {
        statsDrawerState.mapModeByShape[shapeName] = key;
        renderStatsDrawer();
      });
      selector.appendChild(button);
    }
    container.appendChild(selector);
  }

  const selectedMap = maps.find(map => heatmapMapKey(map) === selectedKey) || maps[0];
  const section = createStatsSection('Size × rotation', 'Motor-vocabulary map');
  renderSingleShapeHeatmap(section, selectedMap);
  container.appendChild(section);
}

function renderStrokeDirectionView(container) {
  container.classList.add('stats-direction-view');
  const direction = strokeDirectionStats.snapshot();
  const coverage = CoverageAnalysis.directionCoverage(direction);

  appendStatsTotal(container, 'Straight runs', Number(direction.runCount || 0).toLocaleString());
  appendStatsTotal(container, 'Straight-run distance', formatStrokeDistance(direction.straightDistanceCssPx || 0));

  const section = createStatsSection('Direction coverage', coverageText(coverage, 'bins'));
  const rose = createStatsElement('div', 'direction-rose');
  rose.setAttribute?.('aria-label', 'Stroke direction map');
  section.appendChild(rose);
  renderDirectionRose(rose, direction);
  section.appendChild(createStatsElement('div', 'coverage-note', '0° = right · 90° = down · 180° = left · 270° = up'));
  container.appendChild(section);
}

function renderCornerAngleView(container) {
  container.classList.add('stats-corner-view');
  const practice = practiceStats.snapshot();
  const coverage = CoverageAnalysis.angleCoverage(practice);

  appendStatsTotal(container, 'Lifetime corners', Number(practice.cornerCount || 0).toLocaleString());
  const section = createStatsSection('Angle coverage', coverageText(coverage, 'ranges'));
  const bars = createStatsElement('div', 'angle-coverage-bars');
  bars.setAttribute?.('aria-label', 'Corner angle distribution');
  section.appendChild(bars);
  renderAngleCoverageBars(bars, practice.angleBins);
  container.appendChild(section);
}


function renderThreeWaySubnav(nav, entries, selected, onSelect) {
  clearStatsElement(nav);
  nav.hidden = false;
  for (const [value, label] of entries) {
    const button = createStatsElement('button', `stats-subnav-button${selected === value ? ' is-selected' : ''}`, label);
    button.type = 'button';
    button.setAttribute?.('aria-pressed', selected === value ? 'true' : 'false');
    button.addEventListener('click', () => {
      if (selected === value) return;
      onSelect(value);
    });
    nav.appendChild(button);
  }
}

function renderHistorySubviewNavigation(nav) {
  renderThreeWaySubnav(nav, [['overview','Overview'],['shapes','Shapes'],['coverage','Coverage'],['prompts','Prompts']], statsDrawerState.historyView, value => {
    statsDrawerState.historyView = value;
    renderStatsDrawer();
  });
}

function renderRelationshipSubviewNavigation(nav) {
  renderThreeWaySubnav(nav, [['overview','Overview'],['pairs','Pairs'],['canvas','Canvas']], statsDrawerState.relationshipView, value => {
    statsDrawerState.relationshipView = value;
    renderStatsDrawer();
  });
}

function historyDayDate(dayKey) {
  const parts = String(dayKey).split('-').map(Number);
  return parts.length === 3 && parts.every(Number.isFinite) ? new Date(parts[0], parts[1] - 1, parts[2]) : null;
}

function freshHistoryDisplayDay() {
  return {
    strokeCount: 0,
    strokeDistanceCssPx: 0,
    cornerCount: 0,
    angleBins: {},
    directionRunCount: 0,
    straightDistanceCssPx: 0,
    shapeCounts: { Triangle: 0, Square: 0, Circle: 0 },
    relationships: { total: 0, byPair: {}, byRelation: {} },
    // Missing calendar days are display-only zeros, not recorded coverage
    // snapshots. Keeping this null lets the Coverage view find the latest
    // genuine snapshot rather than treating an inactive day as a reset.
    coverageSnapshot: null,
    prompts: { shown: 0, completed: 0, skipped: 0, stopped: 0, completed2D: 0, completed3D: 0, visibleMs: 0, drawingMs: 0 },
    forms: Object.fromEntries(FormPracticeStats.FORMS.map(form => [form, 0]))
  };
}

function historyEntriesForRange(range) {
  const snap = historyStats.snapshot();
  const byDay = snap.days || {};
  const entries = Object.entries(byDay).sort((a,b) => a[0].localeCompare(b[0]));
  if (range === 'all') return entries;

  // Fixed recent ranges are calendar ranges, not merely "last N active days".
  // Synthesize zero-valued inactive days for rendering only; they are never
  // written back into history storage.
  const count = range === '7d' ? 7 : 30;
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  start.setDate(start.getDate() - (count - 1));
  const out = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const key = HistoryStats.dayKeyFromMs(d.getTime());
    out.push([key, byDay[key] || freshHistoryDisplayDay()]);
  }
  return out;
}

function renderHistoryRangeSelector(container) {
  const row = createStatsElement('div', 'history-range-selector');
  for (const [value,label] of [['7d','7D'],['30d','30D'],['all','All']]) {
    const b = createStatsElement('button', `stats-map-mode-button${statsDrawerState.historyRange === value ? ' is-selected' : ''}`, label);
    b.type = 'button';
    b.setAttribute?.('aria-pressed', statsDrawerState.historyRange === value ? 'true' : 'false');
    b.addEventListener('click', () => { statsDrawerState.historyRange = value; renderStatsDrawer(); });
    row.appendChild(b);
  }
  container.appendChild(row);
}

function historyMetricValue(day, metric) {
  if (metric === 'distance') return Number(day.strokeDistanceCssPx) || 0;
  if (metric === 'corners') return Number(day.cornerCount) || 0;
  if (metric === 'straight-runs') return Number(day.directionRunCount) || 0;
  return Number(day.strokeCount) || 0;
}

function historyMetricLabel(metric) {
  return ({strokes:'Strokes',distance:'Distance',corners:'Corners','straight-runs':'Straight runs'})[metric] || 'Strokes';
}

function historyMonthKey(dayKey) {
  return String(dayKey).slice(0, 7);
}

function historyWeekKey(dayKey) {
  const d = historyDayDate(dayKey);
  if (!d) return dayKey;
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  start.setDate(start.getDate() - start.getDay());
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
  return `${HistoryStats.dayKeyFromMs(start.getTime())}–${HistoryStats.dayKeyFromMs(end.getTime())}`;
}

function aggregateHistoryChartRows(entries, valueFn, aggregationMode) {
  const raw = entries.map(([key, day]) => ({ key, value: Math.max(0, Number(valueFn(day)) || 0) }));
  if (raw.length <= 60) return raw;

  const useLatest = aggregationMode === 'latest';
  const groupBy = raw.length <= 365 ? historyWeekKey : historyMonthKey;
  const grouped = new Map();
  for (const row of raw) {
    const key = groupBy(row.key);
    if (!grouped.has(key)) grouped.set(key, { key, value: 0 });
    if (useLatest) grouped.get(key).value = row.value;
    else grouped.get(key).value += row.value;
  }
  let rows = [...grouped.values()];

  // Sparse activity spread over many years can still yield more than 90
  // weekly columns. Fall back to monthly grouping rather than silently
  // sampling/discarding observations.
  if (rows.length > 90 && groupBy !== historyMonthKey) {
    const monthly = new Map();
    for (const row of raw) {
      const key = historyMonthKey(row.key);
      if (!monthly.has(key)) monthly.set(key, { key, value: 0 });
      if (useLatest) monthly.get(key).value = row.value;
      else monthly.get(key).value += row.value;
    }
    rows = [...monthly.values()];
  }
  return rows;
}

function renderHistoryBars(container, entries, valueFn, formatter, aggregationMode = 'sum') {
  const chart = createStatsElement('div', 'history-chart');
  if (entries.length === 0) {
    chart.appendChild(createStatsElement('div', 'variation-empty', 'No recorded activity in this range'));
    container.appendChild(chart);
    return;
  }
  const visible = aggregateHistoryChartRows(entries, valueFn, aggregationMode);
  const visiblePeak = Math.max(...visible.map(row => row.value), 1);
  for (const row of visible) {
    const value = row.value;
    const slot = createStatsElement('div', 'history-bar-slot');
    const bar = createStatsElement('div', 'history-bar');
    const fraction = value / visiblePeak;
    bar.style.height = value > 0 ? `${Math.max(3, Math.round(68 * fraction))}px` : '1px';
    const text = `${formatter ? formatter(value) : value.toLocaleString()} · ${row.key}`;
    slot.setAttribute?.('aria-label', text);
    slot.addEventListener('mouseenter', e => showVariationBarTooltip(text, e));
    slot.addEventListener('mousemove', positionVariationBarTooltip);
    slot.addEventListener('mouseleave', () => hideVariationBarTooltip());
    slot.appendChild(bar); chart.appendChild(slot);
  }
  container.appendChild(chart);
}

function historyTotals(entries) {
  const total = {strokeCount:0,strokeDistanceCssPx:0,cornerCount:0,directionRunCount:0,straightDistanceCssPx:0,shapeCounts:{Triangle:0,Square:0,Circle:0},relationships:0};
  for (const [,day] of entries) {
    total.strokeCount += Number(day.strokeCount)||0;
    total.strokeDistanceCssPx += Number(day.strokeDistanceCssPx)||0;
    total.cornerCount += Number(day.cornerCount)||0;
    total.directionRunCount += Number(day.directionRunCount)||0;
    total.straightDistanceCssPx += Number(day.straightDistanceCssPx)||0;
    for (const shape of ShapeCounts.SHAPES) total.shapeCounts[shape] += Number(day.shapeCounts && day.shapeCounts[shape])||0;
    total.relationships += Number(day.relationships && day.relationships.total)||0;
  }
  return total;
}

function renderHistoryOverview(container) {
  renderHistoryRangeSelector(container);
  const entries = historyEntriesForRange(statsDrawerState.historyRange);
  const total = historyTotals(entries);
  appendStatsTotal(container, 'Strokes', total.strokeCount.toLocaleString());
  appendStatsTotal(container, 'Stroke distance', formatStrokeDistance(total.strokeDistanceCssPx));
  appendStatsTotal(container, 'Corners', total.cornerCount.toLocaleString());
  appendStatsTotal(container, 'Straight runs', total.directionRunCount.toLocaleString());
  appendStatsTotal(container, 'Straight-run distance', formatStrokeDistance(total.straightDistanceCssPx));

  const section = createStatsSection('Timeline', historyMetricLabel(statsDrawerState.historyMetric));
  const selector = createStatsElement('div', 'history-metric-selector');
  for (const [value,label] of [['strokes','Strokes'],['distance','Distance'],['corners','Corners'],['straight-runs','Runs']]) {
    const b = createStatsElement('button', `stats-map-mode-button${statsDrawerState.historyMetric===value?' is-selected':''}`, label);
    b.type='button'; b.addEventListener('click',()=>{statsDrawerState.historyMetric=value;renderStatsDrawer();}); selector.appendChild(b);
  }
  section.appendChild(selector);
  renderHistoryBars(section, entries, d => historyMetricValue(d, statsDrawerState.historyMetric), v => statsDrawerState.historyMetric==='distance' ? formatStrokeDistance(v) : Math.round(v).toLocaleString());
  container.appendChild(section);
  const snap = historyStats.snapshot();
  container.appendChild(createStatsElement('div','stats-overview-note',`History recorded since ${snap.startedDay}. Existing lifetime totals before that date were not backfilled.`));
}

function renderHistoryShapes(container) {
  renderHistoryRangeSelector(container);
  const entries = historyEntriesForRange(statsDrawerState.historyRange);
  const total = historyTotals(entries);
  for (const shape of ShapeCounts.SHAPES) {
    const section = createStatsSection(shape, `${total.shapeCounts[shape].toLocaleString()} recognitions`);
    renderHistoryBars(section, entries, d => Number(d.shapeCounts && d.shapeCounts[shape])||0, v => `${Math.round(v).toLocaleString()} ${shape.toLowerCase()}${v===1?'':'s'}`);
    container.appendChild(section);
  }
}

function latestHistoryCoverage(entries) {
  for (let i=entries.length-1;i>=0;i--) {
    const c = entries[i][1] && entries[i][1].coverageSnapshot;
    if (c) return c;
  }
  return null;
}

function renderHistoryCoverage(container) {
  renderHistoryRangeSelector(container);
  const entries = historyEntriesForRange(statsDrawerState.historyRange);
  const latest = latestHistoryCoverage(entries);
  const global = createStatsSection('Recorded coverage', 'Latest snapshot in range');
  const grid = createStatsElement('div','coverage-summary stats-overview-grid');
  appendCoverageRow(grid,'Stroke direction', latest && latest.direction ? formatCoveragePercent(latest.direction.percent) : 'No snapshot');
  appendCoverageRow(grid,'Corner angles', latest && latest.angles ? formatCoveragePercent(latest.angles.percent) : 'No snapshot');
  global.appendChild(grid); container.appendChild(global);

  const selector = createStatsElement('div','stats-map-modes');
  for (const shape of ShapeCounts.SHAPES) {
    const b=createStatsElement('button',`stats-map-mode-button${statsDrawerState.historyShape===shape?' is-selected':''}`,shape); b.type='button';
    b.addEventListener('click',()=>{statsDrawerState.historyShape=shape;renderStatsDrawer();}); selector.appendChild(b);
  }
  container.appendChild(selector);
  const shape = statsDrawerState.historyShape;
  const shapeCov = latest && latest.shapes ? latest.shapes[shape] : null;
  const section = createStatsSection(`${shape} variation`, 'Latest cumulative coverage');
  const sg=createStatsElement('div','coverage-summary stats-overview-grid');
  appendCoverageRow(sg,'Size span fill',shapeCov?formatCoveragePercent(shapeCov.sizeSpanPercent):'No snapshot');
  appendCoverageRow(sg,'Rotation',shapeCov&&shapeCov.rotationPercent!==null?formatCoveragePercent(shapeCov.rotationPercent):'No defined snapshot');
  appendCoverageRow(sg,'Proportion span fill',shapeCov?formatCoveragePercent(shapeCov.proportionSpanPercent):'No snapshot');
  appendCoverageRow(sg,'Joint variation',shapeCov?formatCoveragePercent(shapeCov.jointPercent):'No snapshot');
  section.appendChild(sg); container.appendChild(section);

  const metricSelector=createStatsElement('div','history-metric-selector');
  for(const [value,label] of [['direction','Direction'],['angles','Angles'],['size','Size'],['rotation','Rotation'],['proportion','Proportion'],['joint','Joint']]){
    const b=createStatsElement('button',`stats-map-mode-button${statsDrawerState.historyCoverageMetric===value?' is-selected':''}`,label);b.type='button';b.addEventListener('click',()=>{statsDrawerState.historyCoverageMetric=value;renderStatsDrawer();});metricSelector.appendChild(b);
  }
  container.appendChild(metricSelector);
  const metric=statsDrawerState.historyCoverageMetric;
  renderHistoryBars(container, entries, d=>{
    const c=d.coverageSnapshot||{};
    if(metric==='direction')return c.direction&&c.direction.percent||0;
    if(metric==='angles')return c.angles&&c.angles.percent||0;
    const sc=c.shapes&&c.shapes[shape]; if(!sc)return 0;
    if(metric==='size')return sc.sizeSpanPercent||0;
    if(metric==='rotation')return sc.rotationPercent||0;
    if(metric==='proportion')return sc.proportionSpanPercent||0;
    return sc.jointPercent||0;
  },v=>`${Number(v.toFixed(1))}%`,'latest');
}

function renderHistoryPrompts(container) {
  renderHistoryRangeSelector(container);
  const entries = historyEntriesForRange(statsDrawerState.historyRange);
  const total = { shown:0, completed:0, skipped:0, stopped:0, completed2D:0, completed3D:0, visibleMs:0, drawingMs:0, forms:Object.fromEntries(FormPracticeStats.FORMS.map(form => [form, 0])) };
  for (const [,day] of entries) {
    const p = day.prompts || {};
    for (const key of ['shown','completed','skipped','stopped','completed2D','completed3D','visibleMs','drawingMs']) total[key] += Number(p[key]) || 0;
    for (const form of FormPracticeStats.FORMS) total.forms[form] += Number(day.forms && day.forms[form]) || 0;
  }
  appendStatsTotal(container, 'Prompts shown', total.shown.toLocaleString());
  appendStatsTotal(container, 'Completed', total.completed.toLocaleString());
  appendStatsTotal(container, 'Skipped', total.skipped.toLocaleString());
  appendStatsTotal(container, 'Stopped', total.stopped.toLocaleString());
  appendStatsTotal(container, '2D completions', total.completed2D.toLocaleString());
  appendStatsTotal(container, '3D completions', total.completed3D.toLocaleString());
  appendStatsTotal(container, 'Drawing time', `${trimFixed(total.drawingMs / 60000, total.drawingMs < 600000 ? 1 : 0)} min`);
  const section = createStatsSection('Prompt activity', 'Shown per day');
  renderHistoryBars(section, entries, d => Number(d.prompts && d.prompts.shown) || 0, v => `${Math.round(v).toLocaleString()} shown`);
  container.appendChild(section);
  const forms = createStatsSection('Prompted 3D forms', 'Completed in selected range');
  const grid = createStatsElement('div','stats-overview-grid');
  appendCoverageRow(grid,'Boxes',total.forms.Box.toLocaleString());
  appendCoverageRow(grid,'Triangular prisms',total.forms.TriangularPrism.toLocaleString());
  appendCoverageRow(grid,'Cylinders',total.forms.Cylinder.toLocaleString());
  appendCoverageRow(grid,'Pyramids',total.forms.Pyramid.toLocaleString());
  appendCoverageRow(grid,'Cones',total.forms.Cone.toLocaleString());
  appendCoverageRow(grid,'Spheres',total.forms.Sphere.toLocaleString());
  forms.appendChild(grid); container.appendChild(forms);
}

function renderHistoryView(container) {
  if (statsDrawerState.historyView === 'shapes') renderHistoryShapes(container);
  else if (statsDrawerState.historyView === 'coverage') renderHistoryCoverage(container);
  else if (statsDrawerState.historyView === 'prompts') renderHistoryPrompts(container);
  else renderHistoryOverview(container);
}

function relationshipPairLabel(key) { return String(key).split('|').join(' + '); }
function attachRelationshipTooltip(element, text) {
  if (!element || !text) return element;
  element.setAttribute?.('aria-label', text);
  element.addEventListener('mouseenter', e => showVariationBarTooltip(text, e));
  element.addEventListener('mousemove', positionVariationBarTooltip);
  element.addEventListener('mouseleave', () => hideVariationBarTooltip());
  return element;
}
function renderRelationshipsOverview(container) {
  const stats = shapeRelationshipStats.snapshot();
  appendStatsTotal(container,'Relationship observations',Number(stats.totalRelationships||0).toLocaleString());
  for (const relation of ShapeRelationshipStats.RELATIONS) appendStatsTotal(container, relation[0].toUpperCase()+relation.slice(1), Number(stats.relationTotals[relation]||0).toLocaleString());
  const section=createStatsSection('Primitive pairs','Lifetime observations');
  const pairs=Object.entries(stats.pairTotals||{}).sort((a,b)=>b[1]-a[1]);
  if(!pairs.length)section.appendChild(createStatsElement('div','variation-empty','No tracked shape relationships yet'));
  for(const [pair,count] of pairs){const row=createStatsElement('button','relationship-pair-row');row.type='button';row.appendChild(createStatsElement('span','',relationshipPairLabel(pair)));row.appendChild(createStatsElement('span','',Number(count).toLocaleString()));attachRelationshipTooltip(row,`${Number(count).toLocaleString()} observation${count===1?'':'s'} · ${relationshipPairLabel(pair)}`);row.addEventListener('click',()=>{statsDrawerState.relationshipPair=pair;statsDrawerState.relationshipView='pairs';renderStatsDrawer();});section.appendChild(row);}container.appendChild(section);
}

function allRelationshipPairs() {
  const s=ShapeCounts.SHAPES, out=[]; for(let i=0;i<s.length;i++)for(let j=i;j<s.length;j++)out.push([s[i],s[j]].sort().join('|')); return [...new Set(out)].sort();
}
function renderRelationshipsPairs(container) {
  const stats=shapeRelationshipStats.snapshot(); const selector=createStatsElement('div','relationship-pair-list');
  const pairs=allRelationshipPairs(); if(!statsDrawerState.relationshipPair||!pairs.includes(statsDrawerState.relationshipPair))statsDrawerState.relationshipPair=pairs[0];
  for(const pair of pairs){const count=Number(stats.pairTotals[pair]||0);const b=createStatsElement('button',`relationship-pair-row${statsDrawerState.relationshipPair===pair?' is-selected':''}`);b.type='button';b.appendChild(createStatsElement('span','',relationshipPairLabel(pair)));b.appendChild(createStatsElement('span','',count.toLocaleString()));attachRelationshipTooltip(b,`${count.toLocaleString()} observation${count===1?'':'s'} · ${relationshipPairLabel(pair)}`);b.addEventListener('click',()=>{statsDrawerState.relationshipPair=pair;renderStatsDrawer();});selector.appendChild(b);}container.appendChild(selector);
  const pair=statsDrawerState.relationshipPair,row=stats.pairRelations[pair]||{};const section=createStatsSection(relationshipPairLabel(pair),'Relation breakdown');
  for(const rel of ShapeRelationshipStats.RELATIONS){const count=Number(row[rel]||0);const relRow=appendCoverageRow(section,rel[0].toUpperCase()+rel.slice(1),count.toLocaleString());attachRelationshipTooltip(relRow,`${count.toLocaleString()} observation${count===1?'':'s'} · ${rel}`);}
  if((row.contains||0)>0){const [a,b]=pair.split('|');for(const key of new Set([`${a}>${b}`,`${b}>${a}`])){const count=Number(stats.containmentDirections[key]||0);if(count>0){const containmentRow=appendCoverageRow(section,key.replace('>',' contains '),count.toLocaleString());attachRelationshipTooltip(containmentRow,`${count.toLocaleString()} observation${count===1?'':'s'} · ${key.replace('>',' contains ')}`);}}}
  container.appendChild(section);
}

function renderRelationshipsCanvas(container) {
  const groups=shapeRelationshipStats.connectedGroups();
  appendStatsTotal(container,'Tracked shapes on canvas',Number(shapeRelationshipStats.canvasSnapshot().instances.length||0).toLocaleString());
  appendStatsTotal(container,'Local groups',groups.length.toLocaleString());
  if(!groups.length){container.appendChild(createStatsElement('div','variation-empty','No tracked local shape groups on this canvas'));return;}
  groups.forEach((group,index)=>{const section=createStatsSection(`Group ${index+1}`,`${group.relationshipCount} relationship${group.relationshipCount===1?'':'s'}`);const line=createStatsElement('div','relationship-composition');for(const shape of ShapeCounts.SHAPES){const n=group.composition[shape]||0;if(n>0)line.appendChild(createStatsElement('span','',`${shape==='Triangle'?'△':shape==='Square'?'□':'○'} ${n}`));}section.appendChild(line);container.appendChild(section);});
}
function renderRelationshipsView(container){if(statsDrawerState.relationshipView==='pairs')renderRelationshipsPairs(container);else if(statsDrawerState.relationshipView==='canvas')renderRelationshipsCanvas(container);else renderRelationshipsOverview(container);}

function resetResultOk(result) { return result && result.ok === true; }
function beginDataOperation(kind){
  if(dataOperationInProgress)throw new Error('Another data operation is already running.');
  const status=appStorage.state?.();let locked=false;
  if(status?.readAvailable&&(status.writeAvailable||status.retryInProgress)){if(!appStorage.acquireLock?.(60000))throw new Error('Another Art Trainer tab is using the data store. Close it and retry.');locked=true;}
  const pausedNext=promptCompletionTimer!==null&&!!promptCompletionResumeCallback,remaining=pausedNext?Math.max(0,(promptCompletionDueAt||Date.now())-Date.now()):0;
  if(pausedNext){clearTimeout(promptCompletionTimer);promptCompletionTimer=null;}
  dataOperationInProgress=true;dataOperationKind=kind;document.body.classList.add('is-data-operation');
  let finished=false;
  return({discard=false}={})=>{
    if(finished)return;finished=true;dataOperationInProgress=false;dataOperationKind=null;document.body.classList.remove('is-data-operation');if(locked)appStorage.releaseLock?.();
    if(pausedNext&&promptCompletionResumeCallback&&!discard){promptCompletionDueAt=Date.now()+remaining;promptCompletionTimer=setTimeout(promptCompletionResumeCallback,remaining);}
    drainPendingTracePreferenceChange();
    if(discard){deferredRecognitionBatches=[];deferredFormResults=[];return;}
    const batches=deferredRecognitionBatches;deferredRecognitionBatches=[];for(const batch of batches)applyRecognitionResults(batch);
    const forms=deferredFormResults;deferredFormResults=[];for(const message of forms)applyFormRecognitionResult(message);
  };
}

function performResetDomain(domain) {
  if(dataOperationInProgress){statsDrawerState.resetMessage='Wait for the current data operation to finish.';renderStatsDrawer();return{ok:false,error:new Error('Data operation is active.')};}
  let result = {ok:true};
  if (domain === 'triangle-count') result = shapeCountsStore.resetShape('Triangle');
  else if (domain === 'square-count') result = shapeCountsStore.resetShape('Square');
  else if (domain === 'circle-count') result = shapeCountsStore.resetShape('Circle');
  else if (domain === 'stroke-count') result = practiceStats.resetStrokeCount();
  else if (domain === 'stroke-distance') result = practiceStats.resetStrokeDistance();
  else if (domain === 'corners') result = practiceStats.resetCorners();
  else if (domain === 'direction') result = strokeDirectionStats.resetAll();
  else if (domain === 'triangle-variation') result = shapeVariationStats.resetShape('Triangle');
  else if (domain === 'square-variation') result = shapeVariationStats.resetShape('Square');
  else if (domain === 'circle-variation') result = shapeVariationStats.resetShape('Circle');
  else if (domain === 'history') result = historyStats.resetAll(currentTelemetrySnapshot());
  else if (domain === 'relationships') {
    result = shapeRelationshipStats.resetAll();
    if (resetResultOk(result)) result = historyStats.resetDomain('relationships', currentTelemetrySnapshot());
  } else if (domain === 'prompts') {
    result = promptStats.reset();
    if (resetResultOk(result)) result = historyStats.resetDomain('prompts', currentTelemetrySnapshot());
    if (resetResultOk(result) && promptSession.snapshot().state === 'active') rebaseActivePromptEvidence(true, true);
  } else if (domain === 'forms') {
    result = formPracticeStats.reset();
    if (resetResultOk(result)) result = historyStats.resetDomain('forms', currentTelemetrySnapshot());
    if (resetResultOk(result) && ['form','formComposition'].includes(promptSession.snapshot().active?.target?.family)) rebaseActivePromptEvidence(false, false);
  } else if (domain === 'all-telemetry') {
    const sessionClean=promptSession.discardPendingTerminal();
    if(!sessionClean)result={ok:false,error:new Error('The pending prompt outcome could not be durably cleared; telemetry was not reset.')};
    else {
      adaptivePracticeStats?.cancelPendingWrites?.();
      const results = [shapeCountsStore.resetAll(), practiceStats.resetAll(), strokeDirectionStats.resetAll(), shapeVariationStats.resetAll(), shapeRelationshipStats.resetAll(), promptStats.reset(), formPracticeStats.reset()];
      if(adaptivePracticeStats)results.push({ok:adaptivePracticeStats.resetLearning()});
      result = results.find(r => !resetResultOk(r)) || {ok:true};
    }
    if (resetResultOk(result)) result = historyStats.resetAll(currentTelemetrySnapshot());
    if (resetResultOk(result) && promptSession.snapshot().state === 'active') rebaseActivePromptEvidence(true, true);
  } else if (domain === 'adaptive-learning') {
    result = adaptivePracticeStats ? { ok: adaptivePracticeStats.resetLearning() } : { ok:false, error:new Error('Adaptive practice is unavailable.') };
    if (resetResultOk(result) && promptSession.snapshot().state === 'active') {
      rebaseActivePromptEvidence(true, false);
      const active=promptSession.snapshot().active;
      adaptivePracticeStats.recordShown({assistance:active?.assistance||'freehand',category:active?.target?.category||'shape',descriptor:active?.target?.learningDescriptor||PromptGeometry.descriptor(active?.target,active?.effectiveTransform?.displayScale||1),noveltyDescriptor:compactPromptNoveltyDescriptor(active?.target)});
    }
  } else if (domain === 'trace-preferences') {
    const wasVisible=!!practicePreferences?.snapshot().trace.enabled;
    result = practicePreferences ? { ok: practicePreferences.resetTracePreferences() } : { ok:false, error:new Error('Tracing preferences are unavailable.') };
    if (resetResultOk(result)) {
      const active=promptSession.snapshot();
      if(active.state==='active'&&active.active&&wasVisible){interruptActivePromptAttempt(false);promptSession.setAssessmentContext({visibleTrace:false,effectiveTransform:active.active.effectiveTransform});}
      renderPromptCard();
    }
  }
  if (resetResultOk(result) && !['history','relationships','prompts','forms','all-telemetry','adaptive-learning','trace-preferences'].includes(domain)) {
    const historyResult = historyStats.resetDomain(domain, currentTelemetrySnapshot());
    if (!resetResultOk(historyResult)) result = historyResult;
  }
  if (resetResultOk(result)) {
    updateShapeHUD(); updatePracticeHUD();
    statsDrawerState.resetMessage = domain === 'all-telemetry' ? 'All counters and telemetry reset. Drawing preserved.' : domain==='adaptive-learning' ? 'Adaptive learning reset. Practice history and your drawing were preserved.' : domain==='trace-preferences' ? 'Tracing reset to off with the default opacity and size.' : 'Reset complete.';
  } else {
    statsDrawerState.resetMessage = 'Reset could not be fully saved. Check browser storage.';
    console.warn('Telemetry reset failed:', result && result.error);
  }
  statsDrawerState.pendingResetDomain = null;
  renderStatsDrawer();
  return result;
}

function appendResetRow(container,labelText,domain,description='') {
  const row=createStatsElement('div',`settings-reset-row${statsDrawerState.pendingResetDomain===domain?' is-confirming':''}`);
  const copy=createStatsElement('div','settings-reset-copy');copy.appendChild(createStatsElement('div','settings-reset-label',labelText));if(description)copy.appendChild(createStatsElement('div','settings-reset-description',description));row.appendChild(copy);
  if(statsDrawerState.pendingResetDomain===domain){
    const actions=createStatsElement('div','settings-reset-actions');const cancel=createStatsElement('button','settings-button','Cancel');cancel.type='button';cancel.addEventListener('click',()=>{statsDrawerState.pendingResetDomain=null;renderStatsDrawer();});
    const confirm=createStatsElement('button','settings-button is-danger',domain==='all-telemetry'?'Reset everything':'Reset');confirm.type='button';confirm.addEventListener('click',()=>performResetDomain(domain));actions.appendChild(cancel);actions.appendChild(confirm);row.appendChild(actions);
  }else{const button=createStatsElement('button','settings-button','Reset');button.type='button';button.addEventListener('click',()=>{statsDrawerState.pendingResetDomain=domain;statsDrawerState.resetMessage='';renderStatsDrawer();});row.appendChild(button);}container.appendChild(row);
}

function flushAppDataForBackup(){
  if(isDrawing||currentStroke)throw new Error('Finish the stroke to export or restore data.');
  promptSession.commitVisible();
  for(const store of [shapeCountsStore,practiceStats,strokeDirectionStats,shapeVariationStats,historyStats,shapeRelationshipStats,promptStats,formPracticeStats])if(store&&typeof store.flush==='function')try{store.flush();}catch(_){}
  if(practicePreferences)practicePreferences.flush();
  if(adaptivePracticeStats)adaptivePracticeStats.flush();
  promptSession.persist();
  try{window.saveSession();}catch(_){}
}

function currentBackupStores(){return{shapeCounts:shapeCountsStore.snapshot(),practice:practiceStats.snapshot(),direction:strokeDirectionStats.snapshot(),variation:shapeVariationStats.snapshot(),history:historyStats.snapshot(),relationships:shapeRelationshipStats.snapshot(),relationshipCanvas:shapeRelationshipStats.canvasSnapshot(),prompts:promptStats.snapshot(),forms:formPracticeStats.snapshot()};}
function backupDiagnostics(){const diagnostics=[];for(const[name,result]of Object.entries({shapeCounts:shapeCountsLoadResult,practice:practiceLoadResult,direction:strokeDirectionLoadResult,variation:shapeVariationLoadResult,history:historyLoadResult,relationships:relationshipLoadResult,prompts:promptStatsLoadResult,forms:formPracticeLoadResult,preferences:practicePreferencesLoadResult,adaptive:adaptivePracticeLoadResult,promptSession:promptSessionLoadResult}))if(result&&!result.ok)diagnostics.push({domain:name,key:'',code:'load-blocked',message:String(result.error?.message||result.error||'Stored data could not be loaded safely.')});return diagnostics;}
function makeLiveBackupSnapshot(includeDrawing){
  const unavailable=backupDiagnostics();if(unavailable.length)throw new Error(`A complete ordinary backup is unavailable because these domains could not be trusted: ${unavailable.map(x=>x.domain).join(', ')}. Export recovery data to preserve their raw stored values.`);
  if(includeDrawing&&persistenceLoadBlocked)throw new Error('The drawing store could not be loaded safely. Export recovery data instead of claiming a complete drawing backup.');
  const session=promptSession.snapshot();
  if(session.pendingTerminal){const id=session.pendingTerminal.terminalEventId;if(!volatileTerminalIds.has(id))throw new Error('A durable prompt outcome is still awaiting recovery. Resolve it before creating an ordinary backup; use Export recovery data to preserve current values.');session.pendingTerminal=null;}
  if(session.active&&volatileTerminalIds.has(session.active.terminalEventId)){session.active.terminalEventId=null;session.active.terminalOutcome=null;}
  return DataBackup.createSnapshot({stores:currentBackupStores(),adaptivePractice:adaptivePracticeStats.snapshot(),preferences:practicePreferences.snapshot(),session,strokes:includeDrawing?strokes.slice(0,completedStrokeCount()):[],includeDrawing});
}
function downloadJsonText(text,filename){const blob=new Blob([text],{type:'application/json;charset=utf-8'}),url=URL.createObjectURL(blob),anchor=document.createElement('a');anchor.href=url;anchor.download=filename;document.body.appendChild(anchor);anchor.click();document.body.removeChild(anchor);setTimeout(()=>URL.revokeObjectURL(url),60000);}

async function exportArtTrainerBackup(){
  let finishOperation=null;
  try{
    drainPendingTracePreferenceChange();
    finishOperation=beginDataOperation('export');
    flushAppDataForBackup();
    const includeDrawing=!!practicePreferences?.snapshot().includeDrawingInBackup;
    practicePreferences.setLastExportRequestedAt(Date.now());practicePreferences.flush();
    const snapshot=await makeLiveBackupSnapshot(includeDrawing),text=await DataBackup.exportText(snapshot),env=JSON.parse(text);
    downloadJsonText(text,DataBackup.filename('backup',env.createdAtMs,env.exportId));
    statsDrawerState.backupMessage=`Backup download requested. ${includeDrawing?'Drawing and a resumable prompt were included where available.':'Drawing and the active prompt were excluded.'} Check browser downloads; Art Trainer cannot verify the save location.`;
  }catch(error){statsDrawerState.backupMessage=`Backup could not be created: ${error.message||error}. Use Export recovery data to preserve readable raw values.`;}
  finally{finishOperation?.();}
  renderStatsDrawer();
}

function chooseAndRestoreBackup(){
  const input=document.createElement('input');input.type='file';input.accept='.json,application/json';input.hidden=true;
  input.addEventListener('change',async()=>{
    const file=input.files&&input.files[0];if(!file)return;
    try{
      if(file.size>DataBackup.MAX_BYTES)throw new Error('Backup is larger than the 64 MiB import limit.');
      const checked=await DataBackup.parse(await file.text(),{fileSize:file.size});
      statsDrawerState.importPreview=checked;const inc=checked.normalized.included,valid=checked.normalized.validSections;
      statsDrawerState.importSelection={telemetry:!!inc.telemetry&&valid.telemetry,learning:!!inc.learning&&valid.learning,preferences:!!inc.preferences&&valid.preferences,drawing:!!inc.drawing&&valid.drawing,activePrompt:!!inc.activePrompt&&valid.activePrompt&&valid.drawing&&valid.preferences};
      statsDrawerState.backupMessage=checked.errors.length?`Some sections are invalid and will need to be deselected: ${checked.errors.join(' ')}`:'';renderStatsDrawer();
    }catch(error){statsDrawerState.backupMessage=`Restore failed: ${error.message||error}`;renderStatsDrawer();}
    finally{input.remove?.();}
  });
  document.body.appendChild(input);input.click();
}

async function exportRecoveryData(){
  try{const text=await DataBackup.exportRecoveryText(appStorage,{diagnostics:backupDiagnostics(),liveSnapshots:{telemetry:currentBackupStores(),adaptivePractice:adaptivePracticeStats.snapshot(),preferences:practicePreferences.snapshot(),activePrompt:promptSession.snapshot(),sessionRecoverySnapshots}}),env=JSON.parse(text);downloadJsonText(text,DataBackup.filename('recovery',env.createdAtMs,env.exportId));statsDrawerState.backupMessage='Recovery data download requested. It preserves allowlisted raw values for diagnosis and cannot be imported as an ordinary backup.';}
  catch(error){statsDrawerState.backupMessage=`Recovery export failed: ${error.message||error}`;}
  renderStatsDrawer();
}

async function preserveSessionRecoverySnapshot(){
  const allow=new Set([...TelemetryCodecs.FIXED_KEYS,DataTransaction.JOURNAL]);
  for(const key of appStorage.keys?.()||[])if(TelemetryCodecs.chunkIndex(key)!==null)allow.add(key);
  const raw=Object.create(null);for(const key of allow)try{raw[key]=appStorage.getItem(key);}catch(error){raw[key]={readError:String(error?.message||error)};}
  const snapshot={capturedAtMs:Date.now(),storageStatus:appStorage.state?.()||{},raw,liveSnapshots:{telemetry:currentBackupStores(),adaptivePractice:adaptivePracticeStats.snapshot(),preferences:practicePreferences.snapshot(),promptSession:promptSession.snapshot(),strokes:strokes.slice(0,completedStrokeCount())},coherentBackup:null};
  let coherent=Promise.resolve(null);
  if(!backupDiagnostics().length)try{coherent=makeLiveBackupSnapshot(true).catch(()=>null);}catch(_){}
  appStorage.enableSessionOnlyMode();
  try{snapshot.coherentBackup=await coherent;}catch(_){}
  sessionRecoverySnapshots.push(snapshot);
}

function reloadSessionSectionsFromStorage(selection,promptSelection=null){
  if(selection.telemetry){
    shapeCountsLoadResult=shapeCountsStore.load();practiceLoadResult=practiceStats.load();strokeDirectionLoadResult=strokeDirectionStats.load();shapeVariationLoadResult=shapeVariationStats.load();
    promptStatsLoadResult=promptStats.load();formPracticeLoadResult=formPracticeStats.load();
    if(shapeCountsLoadResult.ok===false||practiceLoadResult.ok===false||strokeDirectionLoadResult.ok===false||shapeVariationLoadResult.ok===false||promptStatsLoadResult.ok===false||formPracticeLoadResult.ok===false)throw new Error('A selected telemetry section could not be loaded into the live stores.');
    historyLoadResult=historyStats.load(currentTelemetrySnapshot());
    if(!historyLoadResult.ok)throw new Error('The selected history section could not be loaded into the live store.');
  }
  if(selection.learning){adaptivePracticeLoadResult=adaptivePracticeStats.load();if(!adaptivePracticeLoadResult.ok)throw new Error('The selected learning section could not be loaded into the live store.');}
  if(selection.preferences){practicePreferencesLoadResult=practicePreferences.load();if(!practicePreferencesLoadResult.ok)throw new Error('The selected preferences section could not be loaded into the live store.');}
  if(selection.drawing||selection.telemetry&&!selection.drawing){
    relationshipLoadResult=shapeRelationshipStats.load();
    if(selection.drawing&&shapeRelationshipStats.state().blockedCanvas)throw new Error('The selected drawing relationship registry could not be loaded.');
    if(selection.telemetry&&shapeRelationshipStats.state().blockedStats)throw new Error('The selected relationship telemetry could not be loaded.');
  }
  if(selection.drawing){
    initialLoadResult=strokePersistence.load();if(!initialLoadResult.ok)throw new Error(`The selected drawing could not be loaded: ${initialLoadResult.error||'invalid drawing data'}`);
    strokes=initialLoadResult.strokes;persistenceLoadBlocked=false;hasUnsavedChanges=false;isStorageFull=false;hideStorageWarning();spatialGrid.rebuild(strokes);
  }
  if(selection.activePrompt){
    if(promptCompletionTimer!==null)clearTimeout(promptCompletionTimer);promptCompletionTimer=null;promptCompletionDueAt=null;promptCompletionResumeCallback=null;promptCompletionAck=null;
    promptSessionLoadResult=promptSession.load();if(!promptSessionLoadResult.ok)throw new Error('The selected active prompt could not be loaded into the live session.');
  }else if(selection.preferences&&promptSelection){
    const selected=promptSelection;
    promptSession.setMode(selected.mode);promptSession.setProfile(selected.profile);promptSession.setCategory(selected.category);
  }
  if(selection.drawing||selection.activePrompt){
    recognitionStrokeId++;recognitionEngine.reset();formRecognitionEngine.reset();clearPromptCandidateEvidence();
    if(promptSession.snapshot().state==='active')promptSession.rebase(recognitionStrokeId,false);
  }
  renderFullScene();renderTraceReference();renderPromptCard();
}

async function loadSelectedBackupForSession(){
  const preview=statsDrawerState.importPreview,selection=statsDrawerState.importSelection;if(!preview||!selection)return;
  let finishOperation=null;
  try{
    if(!Object.values(selection).some(Boolean))throw new Error('Select at least one valid section.');
    if(selection.activePrompt&&(!selection.drawing||!selection.preferences))throw new Error('Resuming an active prompt requires Drawing and Preferences & practice selection.');
    const next=TelemetryCodecs.encodeSelected(preview.normalized.payload,selection,{}, {includePromptSession:!!selection.activePrompt});
    const checked=TelemetryCodecs.validateEntries(next,{includeDrawing:!!selection.drawing});if(!checked.ok)throw new Error(`The selected data failed a final validation check: ${checked.error}`);
    const targets=new Set(Object.keys(next));
    if(selection.drawing)for(const key of appStorage.keys?.()||[])if(TelemetryCodecs.chunkIndex(key)!==null)targets.add(key);
    drainPendingTracePreferenceChange();
    if(!window.confirm('Load the selected sections for this session only? They will replace those sections in this tab. Export a backup before closing to keep them.'))return;
    finishOperation=beginDataOperation('session-import');
    await preserveSessionRecoverySnapshot();
    appStorage.enableSessionOnlyMode();
    for(const key of targets)appStorage.stageSessionItem(key,Object.prototype.hasOwnProperty.call(next,key)?next[key]:null);
    reloadSessionSectionsFromStorage(selection,preview.normalized.payload.promptSelection);
    statsDrawerState.importPreview=null;statsDrawerState.importSelection=null;
    statsDrawerState.backupMessage='Selected sections are loaded for this session only. Previous session data is retained in recovery snapshots; export a backup before closing.';
    finishOperation();finishOperation=null;
  }catch(error){statsDrawerState.backupMessage=`Session-only import did not complete: ${error.message||error}`;}
  finally{finishOperation?.();renderStatsDrawer();}
}

async function retryStoragePersistence(){
  let finishOperation=null,retryPrepared=false,retryCommitted=false;
  try{
    if(dataOperationInProgress)throw new Error('Another data operation is already running.');
    if(isDrawing||currentStroke)throw new Error('Finish the active stroke before retrying storage.');
    drainPendingTracePreferenceChange();
    const access=appStorage.prepareDurableRetry?.();if(!access?.ok)throw access?.error||new Error('Native browser storage is still unavailable.');
    retryPrepared=true;
    finishOperation=beginDataOperation('retry-storage');
    const snapshot=await makeLiveBackupSnapshot(true);
    const result=dataTransaction.persistCurrent(snapshot,{pause:()=>document.body.classList.add('is-restoring'),resume:()=>document.body.classList.remove('is-restoring')},promptSession.snapshot());
    if(!result.ok){if(result.status==='recovery-required')throw new Error('The durable journal needs recovery before retry can continue.');throw result.error||new Error('Current session data could not be saved durably.');}
    retryCommitted=true;
    reloadSessionSectionsFromStorage({telemetry:true,learning:true,preferences:true,drawing:true,activePrompt:false});
    statsDrawerState.backupMessage='Current session data was validated and saved to browser storage.';
  }catch(error){statsDrawerState.backupMessage=`Storage retry did not complete: ${error.message||error}`;}
  finally{try{finishOperation?.();}finally{if(retryPrepared&&!retryCommitted)appStorage.endDurableRetry?.();renderStatsDrawer();}}
}

async function replaceSelectedBackupData(){
  const preview=statsDrawerState.importPreview,selection=statsDrawerState.importSelection;if(!preview||!selection)return;
  let finishOperation=null;
  try{
    const storage=appStorage.state?.()||{};if(!storage.readAvailable||!storage.writeAvailable||storage.sessionOnlyMode)throw new Error('Durable import is unavailable until readable and writable browser storage is restored. Use Load for this session only to practice from the selected sections.');
    drainPendingTracePreferenceChange();
    if(!Object.values(selection).some(Boolean))throw new Error('Select at least one valid section.');
    if(selection.activePrompt&&(!selection.drawing||!selection.preferences))throw new Error('Resuming an active prompt requires Drawing and Preferences & practice selection.');
    finishOperation=beginDataOperation('restore');
    flushAppDataForBackup();
    try{const current=await makeLiveBackupSnapshot(selection.drawing),text=await DataBackup.exportText(current),env=JSON.parse(text);downloadJsonText(text,DataBackup.filename('recovery',env.createdAtMs,env.exportId));}
    catch(_){const recovery=await DataBackup.exportRecoveryText(appStorage,{diagnostics:backupDiagnostics(),liveSnapshots:{telemetry:currentBackupStores(),adaptivePractice:adaptivePracticeStats.snapshot(),preferences:practicePreferences.snapshot()}}),env=JSON.parse(recovery);downloadJsonText(recovery,DataBackup.filename('recovery',env.createdAtMs,env.exportId));}
    const yes=window.confirm('Replace the selected data with this backup? Existing selected counters and learning data will be replaced. Close other Art Trainer tabs before restoring. Current practice will end; selected data will be replaced.');if(!yes)return;
    const result=dataTransaction.restore(preview.normalized,selection,{pause:()=>document.body.classList.add('is-restoring'),resume:()=>document.body.classList.remove('is-restoring')});
    if(!result.ok){if(result.status==='recovery-required'){window.alert('Restore needs recovery. Art Trainer will reload and replay its restore journal.');finishOperation({discard:true});finishOperation=null;window.location.reload();return;}throw result.error||new Error('Restore failed.');}
    finishOperation({discard:true});finishOperation=null;promptCompletionTimer=null;promptCompletionDueAt=null;promptCompletionResumeCallback=null;recognitionEngine.reset();formRecognitionEngine.reset();clearPromptCandidateEvidence();
    window.alert('Backup restored. Art Trainer will reload now.');window.location.reload();
  }catch(error){statsDrawerState.backupMessage=`Restore did not complete: ${error.message||error}`;renderStatsDrawer();}
  finally{finishOperation?.();}
}

function renderImportPreview(section){
  const preview=statsDrawerState.importPreview,selected=statsDrawerState.importSelection;if(!preview||!selected)return;
  const env=preview.normalized,details=preview.preview,valid=env.validSections;
  section.appendChild(createStatsElement('div','settings-reset-description',`Backup from ${new Date(details.createdAtIso).toLocaleString()} (${details.timezone}) · format v${details.backupVersion}. Current practice will end; selected data will be replaced.`));
  const addChoice=(key,label,enabled,description)=>{const row=createStatsElement('label','settings-option-row'),box=createStatsElement('input','settings-option-checkbox');box.type='checkbox';box.checked=!!selected[key];box.disabled=!enabled;box.addEventListener('change',()=>{selected[key]=!!box.checked;if(key==='drawing'&&!box.checked)selected.activePrompt=false;if(key==='preferences'&&!box.checked)selected.activePrompt=false;renderStatsDrawer();});row.appendChild(box);row.appendChild(createStatsElement('span','',`${label}${description?` · ${description}`:''}`));section.appendChild(row);};
  const incoming=details.shapeCounts||{},current=shapeCountsStore.snapshot();
  addChoice('telemetry','Telemetry',valid.telemetry,`shapes T/S/C ${current.Triangle}/${current.Square}/${current.Circle} → ${incoming.Triangle}/${incoming.Square}/${incoming.Circle}; prompts ${promptStats.snapshot().shown} → ${details.promptTotals?.shown??'—'}`);
  addChoice('learning','Adaptive learning',valid.learning,`quality samples ${adaptivePracticeStats.snapshot().qualityObservationCount} → ${details.learning?.qualityObservationCount??'—'} (freehand ${details.learning?.freehand??'—'}, traced ${details.learning?.traced??'—'})`);
  addChoice('preferences','Preferences & practice selection',valid.preferences,`trace ${practicePreferences.snapshot().trace.enabled?'on':'off'} → ${details.tracePreferences?.enabled?'on':'off'}; mode/category are included`);
  addChoice('drawing','Drawing & matching canvas relationships',valid.drawing,`strokes ${strokes.length} → ${details.drawingStrokeCount??'—'}; registry restores with drawing`);
  addChoice('activePrompt','Active prompt',valid.activePrompt&&selected.drawing&&selected.preferences,details.activePromptCanResume?'Resumes with a fresh recognition boundary.':'No resumable active prompt is available.');
  for(const message of preview.errors.concat(preview.warnings))section.appendChild(createStatsElement('div','settings-message',message));
  const storage=appStorage.state?.()||{},durableImportAvailable=storage.readAvailable&&storage.writeAvailable&&!storage.sessionOnlyMode&&!storage.retryFence;
  const actions=createStatsElement('div','settings-backup-actions'),cancel=createStatsElement('button','settings-button','Cancel');cancel.type='button';cancel.addEventListener('click',()=>{statsDrawerState.importPreview=null;statsDrawerState.importSelection=null;statsDrawerState.backupMessage='Import canceled. No stored data was changed.';renderStatsDrawer();});const replace=createStatsElement('button','settings-button is-danger','Replace selected data');replace.type='button';replace.disabled=!Object.values(selected).some(Boolean)||!durableImportAvailable;replace.title=durableImportAvailable?'':'Durable import requires readable and writable browser storage.';replace.addEventListener('click',replaceSelectedBackupData);const sessionLoad=createStatsElement('button','settings-button','Load for this session only');sessionLoad.type='button';sessionLoad.disabled=!Object.values(selected).some(Boolean);sessionLoad.addEventListener('click',loadSelectedBackupForSession);actions.appendChild(cancel);actions.appendChild(replace);actions.appendChild(sessionLoad);section.appendChild(actions);
}

function renderSettingsView(container) {
  if(statsDrawerState.resetMessage)container.appendChild(createStatsElement('div','settings-message',statsDrawerState.resetMessage));
  if(statsDrawerState.backupMessage)container.appendChild(createStatsElement('div','settings-message',statsDrawerState.backupMessage));
  const status=appStorage.state?.()||{},storageLabel=!status.readAvailable||status.sessionOnlyMode?'Session-only: export a backup before closing':status.status==='unsaved-changes'?'Unsaved changes · export a backup before closing':status.readAvailable&&status.writeAvailable?'Saved locally':'Storage error';
  let section=createStatsSection('Backups & restore',storageLabel);
  const option=createStatsElement('label','settings-option-row');
  const checkbox=createStatsElement('input','settings-option-checkbox');checkbox.type='checkbox';checkbox.checked=!!practicePreferences?.snapshot().includeDrawingInBackup;
  checkbox.addEventListener('change',()=>{if(practicePreferences)practicePreferences.setBackupDefault(!!checkbox.checked);statsDrawerState.backupMessage=checkbox.checked?'Future backups will include your drawing and an active prompt when one is resumable.':'Future backups will exclude drawing and the active prompt.';renderStatsDrawer();});
  option.appendChild(checkbox);option.appendChild(createStatsElement('span','','Include drawing and resumable active prompt'));section.appendChild(option);
  section.appendChild(createStatsElement('div','settings-reset-description','Telemetry, lifetime learning aggregates, and preferences are included. Recent learning summaries are bounded. No raw attempt drawings are stored in the learning model. Drawing and prompt inclusion is off by default.'));
  appendStatsTotal(section,'Storage status',storageLabel);
  if(terminalAccountingMessage)section.appendChild(createStatsElement('div','settings-message',terminalAccountingMessage));
  const lastExport=practicePreferences?.snapshot().lastExportRequestedAtMs;appendStatsTotal(section,'Last export request',lastExport?`${new Date(lastExport).toLocaleString()} · request only`:'Not requested');
  const actions=createStatsElement('div','settings-backup-actions');const exportButton=createStatsElement('button','settings-button','Export backup');exportButton.type='button';exportButton.disabled=!!statsDrawerState.importPreview;exportButton.addEventListener('click',exportArtTrainerBackup);const importButton=createStatsElement('button','settings-button','Import backup');importButton.type='button';importButton.disabled=!!statsDrawerState.importPreview;importButton.addEventListener('click',chooseAndRestoreBackup);const recoveryButton=createStatsElement('button','settings-button','Export recovery data');recoveryButton.type='button';recoveryButton.disabled=!!statsDrawerState.importPreview;recoveryButton.addEventListener('click',exportRecoveryData);actions.appendChild(exportButton);actions.appendChild(importButton);if(!status.readAvailable||!status.writeAvailable||status.sessionOnlyMode||status.retryFence||status.dirtyKeyCount>0){const retry=createStatsElement('button','settings-button','Retry storage');retry.type='button';retry.disabled=!!statsDrawerState.importPreview;retry.addEventListener('click',retryStoragePersistence);actions.appendChild(retry);}actions.appendChild(recoveryButton);section.appendChild(actions);
  section.appendChild(createStatsElement('div','settings-reset-description','Repository copy: export a backup, review it, then manually save it under docs/telemetry/backups/. Keep another copy outside this repository. The browser does not save to Git automatically.'));
  if(statsDrawerState.importPreview)renderImportPreview(section);container.appendChild(section);
  section=createStatsSection('Tracing','Reference assistance');
  const trace=practicePreferences?.snapshot().trace||{enabled:false,opacity:0.25,widthCssPx:320};
  const traceOption=createStatsElement('label','settings-option-row');const traceToggle=createStatsElement('input','settings-option-checkbox');traceToggle.type='checkbox';traceToggle.checked=!!trace.enabled;traceToggle.addEventListener('change',()=>{changeTracePreferences({enabled:!!traceToggle.checked});statsDrawerState.backupMessage='Tracing preference updated. Storage status is shown above.';renderStatsDrawer();});traceOption.appendChild(traceToggle);traceOption.appendChild(createStatsElement('span','','Enable tracing by default'));section.appendChild(traceOption);
  const addTraceSlider=(key,title,min,max,step,value,text)=>{const row=createStatsElement('label','settings-trace-slider-row'),copy=createStatsElement('span','settings-trace-slider-copy',title),output=createStatsElement('output','',text),input=createStatsElement('input','settings-trace-slider');input.type='range';input.min=String(min);input.max=String(max);input.step=String(step);input.value=String(value);input.setAttribute('data-trace-setting',key);input.setAttribute('aria-label',title);input.disabled=!!isDrawing;input.addEventListener('input',()=>{const n=Number(input.value);output.textContent=key==='opacity'?`${Math.round(n*100)}%`:`${n} px`;queueTracePreferenceChange({[key]:n});});copy.appendChild(output);row.appendChild(copy);row.appendChild(input);section.appendChild(row);};
  addTraceSlider('opacity','Guide opacity',0,1,0.01,trace.opacity,`${Math.round(trace.opacity*100)}%`);addTraceSlider('widthCssPx','Preferred guide width',64,PracticePreferences.MAX_TRACE_WIDTH_CSS_PX,1,trace.widthCssPx,`${trace.widthCssPx} px`);
  appendResetRow(section,'Reset tracing preferences','trace-preferences','Returns tracing to off, 25% opacity, and 320 px.');container.appendChild(section);
  section=createStatsSection('Adaptive practice','Learning is separate for freehand and traced prompts');
  if(adaptivePracticeStats){const learner=adaptivePracticeStats.snapshot();appendStatsTotal(section,'Prompts shown',Number(learner.totals.shown||0).toLocaleString());appendStatsTotal(section,'Completed / skipped / stopped',`${learner.totals.completed||0} / ${learner.totals.skipped||0} / ${learner.totals.stopped||0}`);appendStatsTotal(section,'Freehand quality observations',Number(learner.totals.observationsByAssistance.freehand||0).toLocaleString());appendStatsTotal(section,'Traced quality observations',Number(learner.totals.observationsByAssistance.traced||0).toLocaleString());appendStatsTotal(section,'Quality unavailable',Number(learner.totals.unavailableQuality||0).toLocaleString());appendStatsTotal(section,'Interrupted attempts',Number(learner.totals.interruptedAttempts||0).toLocaleString());}
  appendResetRow(section,'Reset adaptive learning','adaptive-learning','Clears the adaptive model and summaries; keeps history, telemetry, settings, and drawing.');container.appendChild(section);
  section=createStatsSection('Primitive counts','Independent lifetime counters');
  appendResetRow(section,'Triangle count','triangle-count');appendResetRow(section,'Square count','square-count');appendResetRow(section,'Circle count','circle-count');container.appendChild(section);
  section=createStatsSection('Practice telemetry','Observed drawing gestures');appendResetRow(section,'Stroke count','stroke-count');appendResetRow(section,'Stroke distance','stroke-distance');appendResetRow(section,'Corners & angle distribution','corners');appendResetRow(section,'Stroke direction','direction');container.appendChild(section);
  section=createStatsSection('Shape variation','Size, rotation, proportion and maps');appendResetRow(section,'Triangle variation','triangle-variation');appendResetRow(section,'Square variation','square-variation');appendResetRow(section,'Circle variation','circle-variation');container.appendChild(section);
  section=createStatsSection('Phase 8 data','Historical and relationship tracking');appendResetRow(section,'Historical statistics','history','Keeps current lifetime totals as the new history baseline.');appendResetRow(section,'Shape relationships','relationships','Keeps the visible drawing, but clears the tracked relationship baseline.');container.appendChild(section);
  section=createStatsSection('Prompt Randomizer','Tracking added with randomized practice');appendResetRow(section,'Prompt Randomizer statistics','prompts','Keeps an active target visible and rebases its completion evidence.');appendResetRow(section,'3D Form Practice statistics','forms','Clears all six prompted form counts and form-pair practice.');container.appendChild(section);
  section=createStatsSection('All telemetry','Drawing strokes are not affected');appendResetRow(section,'Reset all counters and telemetry','all-telemetry','Your drawing and any active prompt remain visible.');container.appendChild(section);
  container.appendChild(createStatsElement('div','stats-overview-note','Coverage has no separate reset because it is calculated directly from the telemetry above.'));
}

function renderShapeSubviewNavigation(nav) {
  clearStatsElement(nav);
  nav.hidden = false;
  const views = [
    ['overview', 'Overview'],
    ['distribution', 'Distribution'],
    ['map', 'Map']
  ];
  for (const [view, label] of views) {
    const button = createStatsElement('button', `stats-subnav-button${statsDrawerState.shapeView === view ? ' is-selected' : ''}`, label);
    button.type = 'button';
    button.setAttribute?.('aria-pressed', statsDrawerState.shapeView === view ? 'true' : 'false');
    button.addEventListener('click', () => {
      if (statsDrawerState.shapeView === view) return;
      statsDrawerState.shapeView = view;
      renderStatsDrawer();
    });
    nav.appendChild(button);
  }
}

function updateStatsHudSelection() {
  for (const shape of ShapeVariationStats.SHAPES) {
    const row = document.getElementById(`shape-row-${shape.toLowerCase()}`);
    const selected = statsDrawerState.mode === 'shape' && statsDrawerState.shape === shape;
    if (row) {
      row.classList.toggle('is-selected', selected);
      row.setAttribute?.('aria-pressed', selected ? 'true' : 'false');
    }
  }
  const strokeRow = document.getElementById('practice-row-strokes');
  const cornerRow = document.getElementById('practice-row-corners');
  const strokeSelected = statsDrawerState.mode === 'stroke-direction';
  const cornerSelected = statsDrawerState.mode === 'corner-angles';
  if (strokeRow) {
    strokeRow.classList.toggle('is-selected', strokeSelected);
    strokeRow.setAttribute?.('aria-pressed', strokeSelected ? 'true' : 'false');
  }
  if (cornerRow) {
    cornerRow.classList.toggle('is-selected', cornerSelected);
    cornerRow.setAttribute?.('aria-pressed', cornerSelected ? 'true' : 'false');
  }
  for (const [id, mode] of [['utility-history','history'],['utility-relationships','relationships'],['utility-settings','settings']]) {
    const button = document.getElementById(id);
    const selected = statsDrawerState.mode === mode;
    if (button) {
      button.classList.toggle('is-selected', selected);
      button.setAttribute?.('aria-pressed', selected ? 'true' : 'false');
    }
  }
}

function renderStatsDrawer() {
  const panel = document.getElementById('stats-drawer');
  const eyebrow = document.getElementById('stats-eyebrow');
  const title = document.getElementById('stats-title');
  const subnav = document.getElementById('stats-subnav');
  const content = document.getElementById('stats-content');
  if (!panel || !title || !subnav || !content) return;

  clearVariationTooltipPin();
  updateStatsHudSelection();

  if (!statsDrawerState.mode) {
    panel.hidden = true;
    clearStatsElement(subnav);
    subnav.hidden = true;
    clearStatsElement(content);
    return;
  }

  panel.hidden = false;
  clearStatsElement(content);
  content.className = 'stats-drawer-content';

  if (statsDrawerState.mode === 'shape') {
    const shapeName = statsDrawerState.shape;
    const stats = shapeName ? shapeVariationStats.getShape(shapeName) : null;
    if (!shapeName || !stats) {
      closeStatsDrawer();
      return;
    }
    if (eyebrow) eyebrow.textContent = 'Variation';
    title.textContent = shapeName;
    panel.setAttribute?.('aria-label', `${shapeName} variation statistics`);
    renderShapeSubviewNavigation(subnav);
    if (statsDrawerState.shapeView === 'distribution') renderShapeDistributionView(content, stats);
    else if (statsDrawerState.shapeView === 'map') renderShapeMapView(content, shapeName, stats);
    else renderShapeOverviewView(content, stats);
    return;
  }

  clearStatsElement(subnav);
  subnav.hidden = true;
  if (eyebrow) eyebrow.textContent = 'Motor vocabulary';

  if (statsDrawerState.mode === 'stroke-direction') {
    title.textContent = 'Stroke directions';
    panel.setAttribute?.('aria-label', 'Stroke direction statistics');
    renderStrokeDirectionView(content);
  } else if (statsDrawerState.mode === 'corner-angles') {
    title.textContent = 'Corner angles';
    panel.setAttribute?.('aria-label', 'Corner angle statistics');
    renderCornerAngleView(content);
  } else if (statsDrawerState.mode === 'history') {
    if (eyebrow) eyebrow.textContent = 'Recorded over time';
    title.textContent = 'History';
    panel.setAttribute?.('aria-label', 'Historical practice statistics');
    renderHistorySubviewNavigation(subnav);
    renderHistoryView(content);
  } else if (statsDrawerState.mode === 'relationships') {
    if (eyebrow) eyebrow.textContent = 'Shape combinations';
    title.textContent = 'Relationships';
    panel.setAttribute?.('aria-label', 'Shape relationship statistics');
    renderRelationshipSubviewNavigation(subnav);
    renderRelationshipsView(content);
  } else if (statsDrawerState.mode === 'settings') {
    if (eyebrow) eyebrow.textContent = 'Data';
    title.textContent = 'Settings';
    panel.setAttribute?.('aria-label', 'Telemetry reset settings');
    renderSettingsView(content);
  }
}

function closeStatsDrawer() {
  clearVariationTooltipPin();
  statsDrawerState.mode = null;
  statsDrawerState.shape = null;
  statsDrawerState.pendingResetDomain = null;
  statsDrawerState.resetMessage = '';
  const panel = document.getElementById('stats-drawer');
  const subnav = document.getElementById('stats-subnav');
  const content = document.getElementById('stats-content');
  if (panel) panel.hidden = true;
  if (subnav) {
    clearStatsElement(subnav);
    subnav.hidden = true;
  }
  if (content) clearStatsElement(content);
  updateStatsHudSelection();
}

function openShapeStatsDrawer(shapeName) {
  if (!ShapeVariationStats.SHAPES.includes(shapeName)) return;
  if (statsDrawerState.mode === 'shape' && statsDrawerState.shape === shapeName) {
    closeStatsDrawer();
    return;
  }
  statsDrawerState.mode = 'shape';
  statsDrawerState.shape = shapeName;
  renderStatsDrawer();
}

function openPracticeStatsDrawer(mode) {
  if (mode !== 'stroke-direction' && mode !== 'corner-angles') return;
  if (statsDrawerState.mode === mode) {
    closeStatsDrawer();
    return;
  }
  statsDrawerState.mode = mode;
  statsDrawerState.shape = null;
  statsDrawerState.pendingResetDomain = null;
  renderStatsDrawer();
}

function openUtilityStatsDrawer(mode) {
  if (!['history','relationships','settings'].includes(mode)) return;
  if (statsDrawerState.mode === mode) {
    closeStatsDrawer();
    return;
  }
  statsDrawerState.mode = mode;
  statsDrawerState.shape = null;
  statsDrawerState.pendingResetDomain = null;
  statsDrawerState.resetMessage = '';
  renderStatsDrawer();
}

for (const shape of ShapeVariationStats.SHAPES) {
  document.getElementById(`shape-row-${shape.toLowerCase()}`)?.addEventListener('click', () => openShapeStatsDrawer(shape));
}
document.getElementById('practice-row-strokes')?.addEventListener('click', () => openPracticeStatsDrawer('stroke-direction'));
document.getElementById('practice-row-corners')?.addEventListener('click', () => openPracticeStatsDrawer('corner-angles'));
document.getElementById('utility-history')?.addEventListener('click', () => openUtilityStatsDrawer('history'));
document.getElementById('utility-relationships')?.addEventListener('click', () => openUtilityStatsDrawer('relationships'));
document.getElementById('utility-settings')?.addEventListener('click', () => openUtilityStatsDrawer('settings'));
document.getElementById('stats-close')?.addEventListener('click', closeStatsDrawer);

function flashHUDItem(shapeName) {
  const el = document.getElementById(`count-${shapeName.toLowerCase()}`);
  if (el && el.parentElement) {
    el.parentElement.classList.remove('hud-flash');
    void el.parentElement.offsetWidth;
    el.parentElement.classList.add('hud-flash');
  }
}

window.addEventListener('DOMContentLoaded', () => { updateShapeHUD(); updatePracticeHUD(); initializePromptRandomizerUI(); });
updateShapeHUD();
updatePracticeHUD();

// --- Coordinate + stroke capture helpers ---

// Canvas transform for a camera frame, in device pixels, as setTransform arguments:
// screen = camera + scale * R(angle) * world, so a = dpr*s*cos, b = dpr*s*sin, c = -dpr*s*sin, d = dpr*s*cos.
function cameraCanvasTransform(frameX, frameY, frameScale, frameAngle, dpr) {
  const c = Math.cos(frameAngle);
  const sn = Math.sin(frameAngle);
  const k = dpr * frameScale;
  return [k * c, k * sn, -k * sn, k * c, dpr * frameX, dpr * frameY];
}

// Inverse of the camera model above: client (screen) px to world units.
function toWorld(clientX, clientY) {
  const dx = clientX - cameraX;
  const dy = clientY - cameraY;
  const c = Math.cos(cameraAngle);
  const sn = Math.sin(cameraAngle);
  return {
    x: (dx * c + dy * sn) / scale,
    y: (-dx * sn + dy * c) / scale
  };
}

function viewportWorldBounds(cameraStateX, cameraStateY, cameraScale, paddingCss = VIEWPORT_QUERY_PADDING_CSS_PX, cameraStateAngle = 0) {
  return ViewportMath.worldBounds(
    cameraStateX, cameraStateY, cameraScale,
    window.innerWidth, window.innerHeight, paddingCss, cameraStateAngle
  );
}

let activeRecognitionMeta = null;
let activePracticeStroke = null;
let recognitionStrokeId = 0;

function createRecognitionMeta(x, y) {
  recognitionStrokeId++;
  const now = performance.now();
  return {
    id: recognitionStrokeId,
    startTime: now,
    endTime: now,
    scale,
    scaleMin: scale,
    scaleMax: scale,
    bbox: { minX: x, minY: y, maxX: x, maxY: y }
  };
}

function updateRecognitionBBox(x, y) {
  if (!activeRecognitionMeta) return;
  const b = activeRecognitionMeta.bbox;
  b.minX = Math.min(b.minX, x);
  b.minY = Math.min(b.minY, y);
  b.maxX = Math.max(b.maxX, x);
  b.maxY = Math.max(b.maxY, y);
}

function recognitionMetaSnapshot() {
  if (!activeRecognitionMeta || !currentStroke || currentStroke.coords.length < 4) return null;
  return {
    id: activeRecognitionMeta.id,
    startTime: activeRecognitionMeta.startTime,
    endTime: performance.now(),
    scale: activeRecognitionMeta.scale,
    scaleMin: activeRecognitionMeta.scaleMin,
    scaleMax: activeRecognitionMeta.scaleMax,
    bbox: { ...activeRecognitionMeta.bbox }
  };
}

function beginPracticeStroke(clientX, clientY) {
  const hasPoint = Number.isFinite(clientX) && Number.isFinite(clientY);
  activePracticeStroke = {
    previousClientX: hasPoint ? clientX : null,
    previousClientY: hasPoint ? clientY : null,
    pathDistanceCssPx: 0,
    directionSubpaths: hasPoint ? [[clientX, clientY]] : [],
    directionCurrentSubpath: hasPoint ? 0 : -1,
    gestureStartMs: performance.now(),
    promptBoundarySubpathIndex:0,
    promptCameraInterrupted:false
  };
}

function acceptedClientPoint(point, clientX, clientY) {
  if (Number.isFinite(clientX) && Number.isFinite(clientY)) return { x: clientX, y: clientY };
  // Future-safe fallback for internal callers that only supply world coords (forward camera model).
  const c = Math.cos(cameraAngle);
  const sn = Math.sin(cameraAngle);
  return {
    x: point.x * scale * c - point.y * scale * sn + cameraX,
    y: point.x * scale * sn + point.y * scale * c + cameraY
  };
}

function recordAcceptedPracticePoint(point, clientX, clientY, force = false) {
  if (!activePracticeStroke) return;
  const client = acceptedClientPoint(point, clientX, clientY);
  if (!Number.isFinite(client.x) || !Number.isFinite(client.y)) return;

  const previousX = activePracticeStroke.previousClientX;
  const previousY = activePracticeStroke.previousClientY;
  if (!Number.isFinite(previousX) || !Number.isFinite(previousY)) {
    activePracticeStroke.previousClientX = client.x;
    activePracticeStroke.previousClientY = client.y;
    return;
  }

  const segment = Math.hypot(client.x - previousX, client.y - previousY);
  if (!Number.isFinite(segment) || segment <= 0) return;

  // The drawing sampler has a world-space safety cap for fine detail at very
  // low zoom. Telemetry adds one fixed CSS-space gate so that cap cannot make
  // lifetime distance noisier merely because the camera is zoomed out.
  if (!force && segment < SAMPLE_MIN_DISTANCE_CSS_PX) return;

  activePracticeStroke.pathDistanceCssPx += segment;

  // Direction analysis uses the same accepted CSS-space motion as distance
  // telemetry. A pan deliberately breaks the temporary subpath, so the next
  // genuine drawing movement starts a fresh run instead of bridging the pan.
  let subpathIndex = activePracticeStroke.directionCurrentSubpath;
  if (!Number.isInteger(subpathIndex) || subpathIndex < 0 || !activePracticeStroke.directionSubpaths[subpathIndex]) {
    const newSubpath = [previousX, previousY];
    activePracticeStroke.directionSubpaths.push(newSubpath);
    subpathIndex = activePracticeStroke.directionSubpaths.length - 1;
    activePracticeStroke.directionCurrentSubpath = subpathIndex;
  }
  const subpath = activePracticeStroke.directionSubpaths[subpathIndex];
  const lastX = subpath.length >= 2 ? subpath[subpath.length - 2] : null;
  const lastY = subpath.length >= 2 ? subpath[subpath.length - 1] : null;
  if (lastX !== client.x || lastY !== client.y) subpath.push(client.x, client.y);

  activePracticeStroke.previousClientX = client.x;
  activePracticeStroke.previousClientY = client.y;
}

function syncPracticeInputPosition(clientX, clientY) {
  if (!activePracticeStroke || !Number.isFinite(clientX) || !Number.isFinite(clientY)) return;
  activePracticeStroke.previousClientX = clientX;
  activePracticeStroke.previousClientY = clientY;
  activePracticeStroke.directionCurrentSubpath = -1;
}

function simplifyCurrentStroke(captureScale) {
  if (!currentStroke || currentStroke.coords.length <= 4) return;
  const safeScale = Number.isFinite(captureScale) && captureScale > 1e-9 ? captureScale : 1;
  const toleranceWorld = Math.min(RDP_TOLERANCE_CSS_PX / safeScale, RDP_MAX_WORLD_TOLERANCE);
  currentStroke.coords = StrokeOptimizer.simplifyRDPFlat(currentStroke.coords, toleranceWorld);
}

// --- Event-driven Canvas 2D rendering + spatial culling ---

let fullRedrawFrame = null;
let previewFrame = null;
let canvasViewIsValid = false;
let cameraPreviewActive = false;
let panCommitTimer = null;
let wheelIdleTimer = null;
let wheelMaxTimer = null;
let lastExactCommitTime = 0;
let lastExactRenderMs = 0;
let recentExactRenderMsEMA = 0;
let cameraGeneration = 0;
let resizeFrame = null;

function canvasBackgroundColor() {
  return getComputedStyle(document.body).getPropertyValue('--bg-color').trim() || '#000000';
}

function drawStrokePath(targetCtx, stroke) {
  if (!stroke || !Array.isArray(stroke.coords) || stroke.coords.length < 4) return;
  const coords = stroke.coords;
  targetCtx.beginPath();
  targetCtx.lineWidth = stroke.width;
  targetCtx.strokeStyle = stroke.color;
  targetCtx.moveTo(coords[0], coords[1]);
  for (let i = 2; i < coords.length; i += 2) targetCtx.lineTo(coords[i], coords[i + 1]);
  targetCtx.stroke();
}

function strokeIntersects(stroke, bounds) {
  return !!stroke && stroke.minX <= bounds[2] && stroke.maxX >= bounds[0] &&
    stroke.minY <= bounds[3] && stroke.maxY >= bounds[1];
}

// Paints every stroke intersecting `worldBounds` with the context transform the
// caller has already set. `strictBounds` forces a per-stroke bounds test even
// when the spatial index reports that the whole drawing is inside the query,
// which partial (strip) repaints need so they do not replay the entire drawing.
function paintStrokesInBounds(worldBounds, strictBounds) {
  const query = spatialGrid.query(worldBounds, strokes);

  if (query.mode === 'all' && !strictBounds) {
    for (let i = 0; i < strokes.length; i++) {
      const stroke = strokes[i];
      if (stroke === currentStroke) continue;
      drawStrokePath(ctx, stroke);
    }
  } else if (query.mode === 'linear' || query.mode === 'all') {
    for (let i = 0; i < strokes.length; i++) {
      const stroke = strokes[i];
      if (stroke === currentStroke) continue;
      if (strokeIntersects(stroke, worldBounds)) drawStrokePath(ctx, stroke);
    }
  } else {
    const ids = query.ids;
    for (let i = 0; i < ids.length; i++) drawStrokePath(ctx, strokes[ids[i]]);
  }

  // Active strokes are intentionally not inserted into the spatial grid until
  // completion, so an exact redraw during capture paints it separately.
  if (currentStroke && strokeIntersects(currentStroke, worldBounds)) drawStrokePath(ctx, currentStroke);
}

function recordExactRender(renderStartedAt) {
  const renderEndedAt = performance.now();
  lastExactRenderMs = Math.max(0, renderEndedAt - renderStartedAt);
  recentExactRenderMsEMA = recentExactRenderMsEMA === 0
    ? lastExactRenderMs
    : recentExactRenderMsEMA * 0.8 + lastExactRenderMs * 0.2;
  lastExactCommitTime = renderEndedAt;
}

function renderFullScene() {
  fullRedrawFrame = null;
  const renderStartedAt = performance.now();

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.restore();

  const worldViewport = viewportWorldBounds(committedCameraX, committedCameraY, committedScale, VIEWPORT_QUERY_PADDING_CSS_PX, committedCameraAngle);

  ctx.save();
  ctx.setTransform(...cameraCanvasTransform(committedCameraX, committedCameraY, committedScale, committedCameraAngle, devicePixelRatioValue));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  paintStrokesInBounds(worldViewport, false);
  ctx.restore();

  canvasViewIsValid = true;
  recordExactRender(renderStartedAt);
}

// Pure-translation commit: shift the already-exact bitmap and repaint only the
// strips the pan exposed, so cost follows the exposed area rather than the
// total stroke count. Only valid when the shift is a whole number of device
// pixels (nothing is resampled); otherwise the caller falls back to a full
// redraw. Expects committedCamera* to already hold the new camera.
function renderPannedScene(previousCameraX, previousCameraY, previousScale, previousAngle = 0) {
  if (!canvasViewIsValid || previousScale !== committedScale || previousAngle !== committedCameraAngle) return false;

  const dpr = devicePixelRatioValue;
  const exactShiftX = (committedCameraX - previousCameraX) * dpr;
  const exactShiftY = (committedCameraY - previousCameraY) * dpr;
  const shiftX = Math.round(exactShiftX);
  const shiftY = Math.round(exactShiftY);
  if (Math.abs(exactShiftX - shiftX) > 1e-4 || Math.abs(exactShiftY - shiftY) > 1e-4) return false;

  const width = canvas.width;
  const height = canvas.height;
  if (Math.abs(shiftX) >= width || Math.abs(shiftY) >= height) return false;

  const renderStartedAt = performance.now();
  const exposed = [];
  if (shiftX > 0) exposed.push([0, 0, shiftX, height]);
  else if (shiftX < 0) exposed.push([width + shiftX, 0, -shiftX, height]);
  const columnStart = shiftX > 0 ? shiftX : 0;
  const columnWidth = width - Math.abs(shiftX);
  if (shiftY > 0) exposed.push([columnStart, 0, columnWidth, shiftY]);
  else if (shiftY < 0) exposed.push([columnStart, height + shiftY, columnWidth, -shiftY]);

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'copy';
  ctx.drawImage(canvas, shiftX, shiftY);
  ctx.globalCompositeOperation = 'source-over';

  for (let i = 0; i < exposed.length; i++) {
    const [rx, ry, rw, rh] = exposed[i];
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.beginPath();
    ctx.rect(rx, ry, rw, rh);
    ctx.clip();
    ctx.clearRect(rx, ry, rw, rh);
    ctx.setTransform(...cameraCanvasTransform(committedCameraX, committedCameraY, committedScale, committedCameraAngle, dpr));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Each exposed strip is converted through its four screen corners, so a rotated frame stays correct.
    paintStrokesInBounds(ViewportMath.screenRectWorldBounds(
      committedCameraX, committedCameraY, committedScale, committedCameraAngle,
      rx / dpr, ry / dpr, (rx + rw) / dpr, (ry + rh) / dpr, VIEWPORT_QUERY_PADDING_CSS_PX
    ), true);
    ctx.restore();
  }
  ctx.restore();

  recordExactRender(renderStartedAt);
  return true;
}

function scheduleFullRedraw() {
  canvasViewIsValid = false;
  if (fullRedrawFrame !== null) return;
  fullRedrawFrame = requestAnimationFrame(renderFullScene);
}

function cancelFullRedraw() {
  if (fullRedrawFrame !== null) {
    cancelAnimationFrame(fullRedrawFrame);
    fullRedrawFrame = null;
  }
}

function cameraStatesMatch() {
  return cameraX === committedCameraX && cameraY === committedCameraY && scale === committedScale && cameraAngle === committedCameraAngle;
}

function clearCameraPreviewStyle() {
  cameraPreviewActive = false;
  canvas.classList.remove('camera-preview-active');
  canvas.style.transform = '';
}

function applyCameraPreview() {
  previewFrame = null;
  if (cameraStatesMatch()) {
    clearCameraPreviewStyle();
    return;
  }

  const matrix = ViewportMath.previewMatrix(
    committedCameraX, committedCameraY, committedScale,
    cameraX, cameraY, scale,
    committedCameraAngle, cameraAngle
  );
  if (!matrix) return;

  cameraPreviewActive = true;
  canvas.classList.add('camera-preview-active');
  canvas.style.transform = `matrix(${matrix.ratio}, 0, 0, ${matrix.ratio}, ${matrix.tx}, ${matrix.ty})`;
}

function requestCameraPreview() {
  if (previewFrame !== null) return;
  previewFrame = requestAnimationFrame(applyCameraPreview);
}

function clearCameraTimers() {
  if (panCommitTimer !== null) clearTimeout(panCommitTimer);
  if (wheelIdleTimer !== null) clearTimeout(wheelIdleTimer);
  if (wheelMaxTimer !== null) clearTimeout(wheelMaxTimer);
  panCommitTimer = null;
  wheelIdleTimer = null;
  wheelMaxTimer = null;
}

function cancelCameraScheduling() {
  cameraGeneration++;
  clearCameraTimers();
  if (previewFrame !== null) {
    cancelAnimationFrame(previewFrame);
    previewFrame = null;
  }
}

function commitCameraExactNow(force = false) {
  cancelCameraScheduling();
  cancelFullRedraw();
  clearCameraPreviewStyle();

  const changed = !cameraStatesMatch();
  const previousCameraX = committedCameraX;
  const previousCameraY = committedCameraY;
  const previousScale = committedScale;
  const previousAngle = committedCameraAngle;
  committedCameraX = cameraX;
  committedCameraY = cameraY;
  committedScale = scale;
  committedCameraAngle = cameraAngle;
  saveViewSoon();

  if (force || changed || !canvasViewIsValid) {
    // A plain pan of a valid exact bitmap can reuse it; forced commits and
    // zooms always repaint from the vector model.
    const reused = !force && changed && renderPannedScene(previousCameraX, previousCameraY, previousScale, previousAngle);
    if (!reused) renderFullScene();
  }
}

function adaptiveExactCommitIntervalMs() {
  const costBased = recentExactRenderMsEMA * PAN_RENDER_COST_MULTIPLIER;
  return Math.max(PAN_MIN_EXACT_COMMIT_MS, Math.min(PAN_MAX_EXACT_COMMIT_MS, costBased || PAN_MIN_EXACT_COMMIT_MS));
}

function previewMetrics() {
  const matrix = ViewportMath.previewMatrix(
    committedCameraX, committedCameraY, committedScale,
    cameraX, cameraY, scale,
    committedCameraAngle, cameraAngle
  );
  if (!matrix) return null;
  return {
    matrix,
    exposureExceeded:
      Math.abs(matrix.tx) >= window.innerWidth * PAN_EXPOSURE_FRACTION ||
      Math.abs(matrix.ty) >= window.innerHeight * PAN_EXPOSURE_FRACTION,
    zoomRatioExceeded: matrix.ratio < ZOOM_PREVIEW_RATIO_MIN || matrix.ratio > ZOOM_PREVIEW_RATIO_MAX
  };
}

function schedulePanExactCommit() {
  const metrics = previewMetrics();
  const forceSoon = !!(metrics && metrics.exposureExceeded);

  if (panCommitTimer !== null) {
    if (!forceSoon) return;
    clearTimeout(panCommitTimer);
    panCommitTimer = null;
  }

  const generation = cameraGeneration;
  const elapsed = Math.max(0, performance.now() - lastExactCommitTime);
  const minimumInterval = adaptiveExactCommitIntervalMs();
  const delay = forceSoon ? 0 : Math.max(0, minimumInterval - elapsed);
  panCommitTimer = setTimeout(() => {
    panCommitTimer = null;
    if (generation !== cameraGeneration || !isPanning) return;
    commitCameraExactNow();
  }, delay);
}

function scheduleWheelExactCommit() {
  const generation = cameraGeneration;
  const metrics = previewMetrics();

  // Once a transformed bitmap has moved too far from its committed zoom,
  // refresh it before scaling artifacts become distracting.
  if (metrics && metrics.zoomRatioExceeded) {
    commitCameraExactNow();
    return;
  }

  if (wheelIdleTimer !== null) clearTimeout(wheelIdleTimer);
  wheelIdleTimer = setTimeout(() => {
    wheelIdleTimer = null;
    if (generation !== cameraGeneration) return;
    commitCameraExactNow();
  }, WHEEL_IDLE_COMMIT_MS);

  if (wheelMaxTimer === null) {
    const adaptiveMax = Math.max(
      WHEEL_MIN_MAX_PREVIEW_MS,
      Math.min(WHEEL_MAX_MAX_PREVIEW_MS, adaptiveExactCommitIntervalMs() * 2)
    );
    wheelMaxTimer = setTimeout(() => {
      wheelMaxTimer = null;
      if (generation !== cameraGeneration) return;
      commitCameraExactNow();
    }, adaptiveMax);
  }
}

function drawIncrementalSegment(stroke, startX, startY, endX, endY) {
  // Incremental painting is valid only against an exact frame at the live
  // camera. beginStroke() forces this condition after camera previews.
  if (!canvasViewIsValid || cameraPreviewActive || !cameraStatesMatch()) return;

  ctx.save();
  ctx.setTransform(...cameraCanvasTransform(cameraX, cameraY, scale, cameraAngle, devicePixelRatioValue));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.lineWidth = stroke.width;
  ctx.strokeStyle = stroke.color;
  ctx.moveTo(startX, startY);
  ctx.lineTo(endX, endY);
  ctx.stroke();
  ctx.restore();
}

function applyResize() {
  resizeFrame = null;
  cancelCameraScheduling();
  clearCameraPreviewStyle();

  const nextDpr = window.devicePixelRatio || 1;
  const cssWidth = Math.max(1, window.innerWidth);
  const cssHeight = Math.max(1, window.innerHeight);
  const targetWidth = Math.max(1, Math.round(cssWidth * nextDpr));
  const targetHeight = Math.max(1, Math.round(cssHeight * nextDpr));
  const backingChanged = canvas.width !== targetWidth || canvas.height !== targetHeight;
  const widthCss = `${cssWidth}px`;
  const heightCss = `${cssHeight}px`;
  const cssSizeChanged = canvas.style.width !== widthCss || canvas.style.height !== heightCss;

  devicePixelRatioValue = nextDpr;
  if (backingChanged) {
    canvas.width = targetWidth;
    canvas.height = targetHeight;
  }
  if (canvas.style.width !== widthCss) canvas.style.width = widthCss;
  if (canvas.style.height !== heightCss) canvas.style.height = heightCss;

  committedCameraX = cameraX;
  committedCameraY = cameraY;
  committedScale = scale;
  committedCameraAngle = cameraAngle;
  if (backingChanged || cssSizeChanged || !canvasViewIsValid) scheduleFullRedraw();
  renderTraceReference();
}

function scheduleResize() {
  if (resizeFrame !== null) return;
  resizeFrame = requestAnimationFrame(applyResize);
}

window.addEventListener('resize', scheduleResize);
applyResize();

function updateCursorSize() {
  if (!customCursor) return;
  const brushSize = parseInt(brushSizeInput.value, 10);
  if (!Number.isFinite(brushSize)) return;
  const strokeDiameter = brushSize * scale;
  const outerSize = Math.max(6, strokeDiameter + 2); // +2 = the 1px border on each side
  customCursor.style.width = `${outerSize}px`;
  customCursor.style.height = `${outerSize}px`;
  customCursor.classList.toggle('is-small', outerSize < 14);
}

function beginStroke(clientX, clientY) {
  if (isDrawing || isPanning) return;

  // Never paint incrementally into a temporarily transformed bitmap.
  if (cameraPreviewActive || !cameraStatesMatch() || !canvasViewIsValid) commitCameraExactNow(true);

  isDrawing = true;
  document.body.classList.add('is-drawing');
  hasUnsavedChanges = true;

  const brushSize = parseInt(brushSizeInput.value, 10);
  const color = getComputedStyle(document.body).getPropertyValue('--text-color').trim();
  const firstPoint = toWorld(clientX, clientY);
  const radius = brushSize / 2;

  currentStroke = {
    width: brushSize,
    color,
    coords: [firstPoint.x, firstPoint.y],
    minX: firstPoint.x - radius,
    minY: firstPoint.y - radius,
    maxX: firstPoint.x + radius,
    maxY: firstPoint.y + radius
  };
  strokes.push(currentStroke);
  currentStrokeIndex = strokes.length - 1;
  activeRecognitionMeta = createRecognitionMeta(firstPoint.x, firstPoint.y);
  beginPracticeStroke(clientX, clientY);
}

function appendStrokePoint(point, force = false, clientX = null, clientY = null) {
  if (!isDrawing || !currentStroke) return false;

  const coords = currentStroke.coords;
  const previousX = coords[coords.length - 2];
  const previousY = coords[coords.length - 1];
  const dx = point.x - previousX;
  const dy = point.y - previousY;
  if (dx * dx + dy * dy <= 1e-20) return false;

  if (!force && !StrokeOptimizer.shouldAcceptFlatPoint(
    coords,
    point.x,
    point.y,
    scale,
    SAMPLE_MIN_DISTANCE_CSS_PX,
    SAMPLE_MAX_WORLD_DISTANCE
  )) return false;

  coords.push(point.x, point.y);
  recordAcceptedPracticePoint(point, clientX, clientY, force);
  const radius = currentStroke.width / 2;
  currentStroke.minX = Math.min(currentStroke.minX, point.x - radius);
  currentStroke.minY = Math.min(currentStroke.minY, point.y - radius);
  currentStroke.maxX = Math.max(currentStroke.maxX, point.x + radius);
  currentStroke.maxY = Math.max(currentStroke.maxY, point.y + radius);
  updateRecognitionBBox(point.x, point.y);
  drawIncrementalSegment(currentStroke, previousX, previousY, point.x, point.y);
  hasUnsavedChanges = true;
  return true;
}

function finishStroke(clientX, clientY) {
  if (!isDrawing || !currentStroke) return;

  // Preserve the true release endpoint even when closer than the live sample threshold.
  if (Number.isFinite(clientX) && Number.isFinite(clientY)) appendStrokePoint(toWorld(clientX, clientY), true, clientX, clientY);

  const captureScale = activeRecognitionMeta ? activeRecognitionMeta.scale : scale;
  if (activeRecognitionMeta) activeRecognitionMeta.endTime = performance.now();

  const cornerAnalysis = CornerAnalysis.analyzeStroke(currentStroke.coords, captureScale);
  const directionAnalysis = StrokeDirectionAnalysis.analyzeSubpaths(
    activePracticeStroke ? activePracticeStroke.directionSubpaths : []
  );
  const recognitionMeta = recognitionMetaSnapshot();
  const promptStrokeRawCoords = currentStroke.coords.slice();
  const completedPracticeDistance = activePracticeStroke ? activePracticeStroke.pathDistanceCssPx : 0;
  // Account the finishing stroke before recognition can answer. This keeps the
  // synchronous fallback and asynchronous worker paths prompt-equivalent.
  if (Number.isFinite(completedPracticeDistance) && completedPracticeDistance > 0) {
    const promptBeforeRecognition = promptSession.snapshot();
    if (promptBeforeRecognition.state === 'active' && promptBeforeRecognition.active) {
      const drawingMs = activePracticeStroke && Number.isFinite(activePracticeStroke.gestureStartMs)
        ? Math.max(0, performance.now() - activePracticeStroke.gestureStartMs) : 0;
      promptSession.recordStroke(drawingMs);
      capturePromptRawEvidence(recognitionMeta,activePracticeStroke);
    }
  }
  if (recognitionMeta) recognitionEngine.addStroke(recognitionMeta, currentStroke.coords);

  simplifyCurrentStroke(captureScale);
  // <=2-point strokes do not need simplification, but still need exact final bounds.
  StrokeStore.recomputeBounds(currentStroke);

  if (currentStroke.coords.length >= 4) {
    spatialGrid.insert(currentStrokeIndex, [
      currentStroke.minX,
      currentStroke.minY,
      currentStroke.maxX,
      currentStroke.maxY
    ]);
  }

  // Record one coherent lifetime practice event only for a real, non-zero
  // drawing gesture. Recognition success/failure has no effect on telemetry.
  if (Number.isFinite(completedPracticeDistance) && completedPracticeDistance > 0) {
    if (practiceStats.recordStroke({
      distanceCssPx: completedPracticeDistance,
      cornerAnglesDeg: cornerAnalysis.anglesDeg
    })) updatePracticeHUD();
    historyStats.recordStroke({
      distanceCssPx: completedPracticeDistance,
      cornerAnglesDeg: cornerAnalysis.anglesDeg,
      directionRuns: directionAnalysis.runs
    });
  }
  if (directionAnalysis.runs.length > 0) {
    strokeDirectionStats.recordRuns(directionAnalysis.runs);
  }
  if (Number.isFinite(completedPracticeDistance) && completedPracticeDistance > 0) {
    historyStats.updateCoverage(buildCoverageSnapshot());

    const promptBeforeStroke = promptSession.snapshot();
    if (promptBeforeStroke.state === 'active' && promptBeforeStroke.active) {
      for (const run of directionAnalysis.runs || []) promptDirectionCandidates.push({ ...run });
      if (promptDirectionCandidates.length > 32) promptDirectionCandidates.splice(0, promptDirectionCandidates.length - 32);
      for (const corner of cornerAnalysis.corners || []) promptCornerCandidates.push({ angleDeg: Number(corner.angleDeg), legRatio: Number(corner.legRatio), leftLegCssPx: Number(corner.leftLegCssPx), rightLegCssPx: Number(corner.rightLegCssPx), overallScaleCssPx: Number(corner.overallScaleCssPx) });
      if (promptCornerCandidates.length > 32) promptCornerCandidates.splice(0, promptCornerCandidates.length - 32);
      const livePrompt = promptSession.snapshot();
      const target = livePrompt.active && livePrompt.active.target;
      if (target && ['form','formComposition'].includes(target.family)) {
        const practicePaths=activePracticeStroke?.directionSubpaths||[],boundary=Number.isInteger(activePracticeStroke?.promptBoundarySubpathIndex)?activePracticeStroke.promptBoundarySubpathIndex:0,endedAtMs=Date.now();
        for(const [pathIndex,path] of practicePaths.slice(boundary).entries()){
          const cssCoords=Array.from(path||[]);if(cssCoords.length<4)continue;
          const formStrokeBase={id:`${recognitionMeta?recognitionMeta.id:recognitionStrokeId}:${pathIndex}`,coords:cssCoords,scale:1,sequence:++promptFormStrokeSequence,endedAtMs};
          if(typeof FormAttemptMatcher!=='undefined'&&FormAttemptMatcher&&typeof FormAttemptMatcher.boundsOfStroke==='function')formStrokeBase.bounds=FormAttemptMatcher.boundsOfStroke(formStrokeBase);
          promptFormStrokes.push(formStrokeBase);
        }
        if (promptFormStrokes.length > 96) promptFormStrokes.splice(0, promptFormStrokes.length - 96);
        queueFormPromptAnalysis();
      }
      updatePromptApproximation();
      if(target&&['direction','corner','primitive'].includes(target.family)&&promptApproximationResult?.accepted)completeActivePrompt({source:'attempt-evaluator',evaluatorResult:promptApproximationResult});
    }
  }
  if (statsDrawerState.mode === 'stroke-direction' && directionAnalysis.runs.length > 0) {
    renderStatsDrawer();
  } else if (statsDrawerState.mode === 'corner-angles' && cornerAnalysis.anglesDeg.length > 0) {
    renderStatsDrawer();
  } else if (statsDrawerState.mode === 'history' && completedPracticeDistance > 0) {
    renderStatsDrawer();
  }

  currentStroke = null;
  currentStrokeIndex = -1;
  activeRecognitionMeta = null;
  activePracticeStroke = null;
  isDrawing = false;
  document.body.classList.remove('is-drawing');
  scheduleAutosaveAfterCompletedStroke();
}

brushSizeInput.addEventListener('input', (e) => {
  sizeDisplay.textContent = `${e.target.value}px`;
  updateCursorSize();
});

const toolGroup = document.querySelector('.tool-group');
toolGroup.addEventListener('wheel', (e) => {
  e.preventDefault();
  if(dataOperationInProgress)return;
  const step = e.deltaY < 0 ? 1 : -1;
  const currentValue = parseInt(brushSizeInput.value, 10);
  const min = parseInt(brushSizeInput.min, 10);
  const max = parseInt(brushSizeInput.max, 10);

  let newValue = currentValue + step;
  if (newValue < min) newValue = min;
  if (newValue > max) newValue = max;

  if (newValue !== currentValue) {
    brushSizeInput.value = newValue;
    brushSizeInput.dispatchEvent(new Event('input'));
  }
});

inputSurface.addEventListener('contextmenu', e => e.preventDefault());

// --- Glide navigation ---
// A middle or right click toggles a joystick-style camera mode. The pointer is locked, the
// mouse moves a virtual stick, and the stick position sets a smoothed view
// velocity. See docs/implementation-plans/ART_TRAINER_GLIDE_NAVIGATION_PLAN.md.

const glideIndicator = document.getElementById('glide-indicator');
const glideIndicatorDot = document.getElementById('glide-indicator-dot');
const GLIDE_MAX_FRAME_MS = 50;
const GLIDE_REST_SPEED_PX_PER_SECOND = 4;
const GLIDE_INDICATOR_TRAVEL_PX = 20;
const glide = {
  active: false,
  mode: 'pending', // 'pending' until pointer lock resolves, then 'locked' or 'anchor'
  anchorX: 0,
  anchorY: 0,
  stickX: 0,
  stickY: 0,
  vx: 0,
  vy: 0,
  virtualX: 0,
  virtualY: 0,
  lastCameraX: 0,
  lastCameraY: 0,
  frame: null,
  lastTime: 0
};

function placeGlideIndicator(x, y) {
  if (glideIndicator) glideIndicator.style.transform = `translate3d(${x}px, ${y}px, 0)`;
}

function updateGlideIndicatorDot() {
  if (!glideIndicatorDot) return;
  const ratio = GLIDE_INDICATOR_TRAVEL_PX / GlideMath.DEFAULTS.maxRadius;
  glideIndicatorDot.style.transform = `translate3d(${glide.stickX * ratio}px, ${glide.stickY * ratio}px, 0)`;
}

function setGlideMode(mode) {
  glide.mode = mode;
  glide.stickX = 0;
  glide.stickY = 0;
  if (mode === 'locked') {
    glide.anchorX = window.innerWidth / 2;
    glide.anchorY = window.innerHeight / 2;
    document.body.classList.add('glide-locked');
  } else {
    document.body.classList.remove('glide-locked');
  }
  placeGlideIndicator(glide.anchorX, glide.anchorY);
  updateGlideIndicatorDot();
}

function startGlideLoop() {
  if (glide.frame !== null || !glide.active) return;
  glide.lastTime = performance.now();
  glide.frame = requestAnimationFrame(glideFrame);
}

function applyGlideCameraMove() {
  if (!canvasViewIsValid) {
    commitCameraExactNow(true);
    return;
  }
  if (previewFrame !== null) {
    cancelAnimationFrame(previewFrame);
    previewFrame = null;
  }
  applyCameraPreview();
  schedulePanExactCommit();
}

function glideFrame() {
  glide.frame = null;
  if (!glide.active) return;

  const now = performance.now();
  const dtMs = Math.min(GLIDE_MAX_FRAME_MS, Math.max(0, now - glide.lastTime));
  glide.lastTime = now;

  // Zoom (or anything else) may have moved the camera since our last write.
  if (cameraX !== glide.lastCameraX || cameraY !== glide.lastCameraY) {
    glide.virtualX = cameraX;
    glide.virtualY = cameraY;
  }

  const cfg = GlideMath.DEFAULTS;
  const target = GlideMath.stickToTargetVelocity(
    glide.stickX, glide.stickY,
    GlideMath.maxSpeedPxPerSecond(window.innerWidth, window.innerHeight, cfg),
    cfg
  );
  glide.vx = GlideMath.smoothVelocity(glide.vx, target.x, dtMs, cfg.tauMs);
  glide.vy = GlideMath.smoothVelocity(glide.vy, target.y, dtMs, cfg.tauMs);
  const stickPushed = target.x !== 0 || target.y !== 0;
  const moving = Math.abs(glide.vx) > GLIDE_REST_SPEED_PX_PER_SECOND || Math.abs(glide.vy) > GLIDE_REST_SPEED_PX_PER_SECOND;

  if (moving) {
    // Stick right -> view moves right -> the canvas slides left.
    glide.virtualX -= glide.vx * dtMs / 1000;
    glide.virtualY -= glide.vy * dtMs / 1000;
    const nextX = GlideMath.quantizeCamera(glide.virtualX, committedCameraX, devicePixelRatioValue);
    const nextY = GlideMath.quantizeCamera(glide.virtualY, committedCameraY, devicePixelRatioValue);
    if (nextX !== cameraX || nextY !== cameraY) {
      cameraX = nextX;
      cameraY = nextY;
      applyGlideCameraMove();
    }
  } else if (!stickPushed) {
    glide.vx = 0;
    glide.vy = 0;
  }
  glide.lastCameraX = cameraX;
  glide.lastCameraY = cameraY;

  // The loop only lives while something is moving; mousemove restarts it.
  if (moving || stickPushed) glide.frame = requestAnimationFrame(glideFrame);
}

function glideHandleMove(e) {
  let stickX;
  let stickY;
  if (glide.mode === 'locked') {
    stickX = glide.stickX + (e.movementX || 0);
    stickY = glide.stickY + (e.movementY || 0);
  } else if (glide.mode === 'anchor') {
    stickX = e.clientX - glide.anchorX;
    stickY = e.clientY - glide.anchorY;
  } else {
    return;
  }
  const clamped = GlideMath.clampStick(stickX, stickY, GlideMath.DEFAULTS.maxRadius);
  glide.stickX = clamped.x;
  glide.stickY = clamped.y;
  updateGlideIndicatorDot();
  startGlideLoop();
}

function enterGlide(clientX, clientY) {
  if (glide.active || isDrawing || isPanning) return;
  if (promptRawCandidates.length) interruptActivePromptAttempt(false);

  glide.active = true;
  glide.mode = 'pending';
  glide.anchorX = clientX;
  glide.anchorY = clientY;
  glide.stickX = 0;
  glide.stickY = 0;
  glide.vx = 0;
  glide.vy = 0;
  glide.virtualX = cameraX;
  glide.virtualY = cameraY;
  glide.lastCameraX = cameraX;
  glide.lastCameraY = cameraY;
  isPanning = true;
  document.body.classList.add('is-panning', 'is-gliding');
  placeGlideIndicator(clientX, clientY);
  updateGlideIndicatorDot();

  // Pointer lock keeps the pointer from ever leaving the screen. If it is
  // unavailable or refused, the stick falls back to the pointer's offset from
  // the click point (classic autoscroll).
  let requested = false;
  try {
    if (typeof inputSurface.requestPointerLock === 'function') {
      const result = inputSurface.requestPointerLock();
      if (result && typeof result.catch === 'function') {
        result.catch(() => { if (glide.active && glide.mode === 'pending') setGlideMode('anchor'); });
      }
      requested = true;
    }
  } catch (_) {
    requested = false;
  }
  if (!requested) setGlideMode('anchor');
}

function exitGlide() {
  if (!glide.active) return;
  glide.active = false;
  if (glide.frame !== null) {
    cancelAnimationFrame(glide.frame);
    glide.frame = null;
  }
  glide.stickX = 0;
  glide.stickY = 0;
  glide.vx = 0;
  glide.vy = 0;
  isPanning = false;
  document.body.classList.remove('is-panning', 'is-gliding', 'glide-locked');
  try {
    if (document.pointerLockElement === inputSurface && typeof document.exitPointerLock === 'function') document.exitPointerLock();
  } catch (_) { /* nothing to release */ }
  if (cameraPreviewActive || !cameraStatesMatch()) commitCameraExactNow();
}

document.addEventListener('pointerlockchange', () => {
  if (!glide.active) {
    // A late grant after the user already toggled back out must not keep the lock.
    try {
      if (document.pointerLockElement === inputSurface && typeof document.exitPointerLock === 'function') document.exitPointerLock();
    } catch (_) { /* nothing to release */ }
    return;
  }
  if (document.pointerLockElement === inputSurface) {
    if (glide.mode === 'pending') setGlideMode('locked');
  } else if (glide.mode === 'locked') {
    exitGlide(); // the browser released the lock (Esc, focus loss)
  }
});
document.addEventListener('pointerlockerror', () => {
  if (glide.active && glide.mode === 'pending') setGlideMode('anchor');
});
window.addEventListener('blur', exitGlide);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    // A hidden page stops receiving the rest of the gesture, so close it first.
    abandonActiveDrag();
    exitGlide();
  }
});

// --- Middle/right-button press: click toggles glide, hold-and-drag pans directly ---
const PAN_CLICK_MAX_MS = 250;
const PAN_DRAG_THRESHOLD_PX = 5;
const PAN_BUTTONS = [1, 2]; // middle and right
let panPress = null; // { button, x, y, time, dragging } while a pan button is down

// Promotes a pending press to a drag once it has travelled far enough.
function beginPanDragIfMoved(e) {
  const press = panPress;
  if (!press || press.dragging) return !!press;
  if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < PAN_DRAG_THRESHOLD_PX) return false;
  press.dragging = true;
  if (promptRawCandidates.length || (isDrawing && !activePracticeStroke?.promptCameraInterrupted)) {
    interruptActivePromptAttempt(false);
    if (isDrawing && activePracticeStroke) {
      activePracticeStroke.promptBoundarySubpathIndex = activePracticeStroke.directionSubpaths.length;
      activePracticeStroke.promptCameraInterrupted = true;
    }
  }
  isPanning = true;
  document.body.classList.add('is-panning');
  // Pan by the whole distance since the press so the canvas does not lag the pointer.
  lastMouseX = press.x;
  lastMouseY = press.y;
  return true;
}

function endPanDrag() {
  if (!panPress || !panPress.dragging) return;
  panPress.dragging = false;
  isPanning = false;
  document.body.classList.remove('is-panning');
  if (cameraPreviewActive || !cameraStatesMatch()) commitCameraExactNow();
}

window.addEventListener('blur', () => {
  // A blurred window stops receiving pointerup, so close any live gesture here.
  abandonActiveDrag();
});

inputSurface.addEventListener('wheel', (e) => {
  e.preventDefault();
  if(dataOperationInProgress)return;
  const zoomFactor = 1.1;
  const oldScale = scale;
  const proposedScale = e.deltaY > 0 ? oldScale / zoomFactor : oldScale * zoomFactor;
  if (!Number.isFinite(proposedScale) || proposedScale <= 1e-12) return;

  // The locked pointer's coordinates are frozen, so zoom around the centre
  // where the glide indicator is drawn.
  const zoomX = glide.active && glide.mode === 'locked' ? window.innerWidth / 2 : e.clientX;
  const zoomY = glide.active && glide.mode === 'locked' ? window.innerHeight / 2 : e.clientY;
  const zoomed = ViewportMath.zoomAroundPoint(cameraX, cameraY, oldScale, proposedScale, zoomX, zoomY);
  if (!zoomed) return;
  if(promptRawCandidates.length||(isDrawing&&!activePracticeStroke?.promptCameraInterrupted)){interruptActivePromptAttempt(false);if(isDrawing&&activePracticeStroke){activePracticeStroke.promptBoundarySubpathIndex=activePracticeStroke.directionSubpaths.length;activePracticeStroke.promptCameraInterrupted=true;}}
  cameraX = zoomed.cameraX;
  cameraY = zoomed.cameraY;
  scale = zoomed.scale;
  updateZoomReadout();
  saveViewNow();
  if (activeRecognitionMeta) {
    activeRecognitionMeta.scaleMin = Math.min(activeRecognitionMeta.scaleMin, scale);
    activeRecognitionMeta.scaleMax = Math.max(activeRecognitionMeta.scaleMax, scale);
  }
  updateCursorSize();

  // Camera changes during an active stroke are rare, but exact commits avoid
  // painting future incremental segments into a transformed preview bitmap.
  if (isDrawing || !canvasViewIsValid) {
    commitCameraExactNow(true);
  } else {
    requestCameraPreview();
    scheduleWheelExactCommit();
  }
}, { passive: false });

// --- Canvas input ---
// Pointer Events carry mouse, pen and touch. Only mouse and pen are drawing inputs;
// touch is ignored so a palm or a finger cannot start a stroke. A gesture captures its
// pointer so a stroke survives the pointer leaving the surface, and any gesture that
// ends without a pointerup is finalised, so drawing can never latch off for the session.
// Plan: docs/implementation-plans/ART_TRAINER_PEN_INPUT_TIER1_IMPLEMENTATION_PLAN.md
const INPUT_POINTER_TYPES = new Set(['mouse', 'pen']);

function acceptsPointerInput(e) {
  // A missing pointerType is treated as a mouse (older fixtures and embeds omit it).
  return INPUT_POINTER_TYPES.has(e.pointerType || 'mouse');
}

function captureInputPointer(id) {
  if (id === null || id === undefined) return;
  if (typeof inputSurface.setPointerCapture !== 'function') return;
  try { inputSurface.setPointerCapture(id); } catch (_) { /* the pointer is already gone */ }
}

function releaseInputPointer(id) {
  if (id === null || id === undefined) return;
  if (typeof inputSurface.releasePointerCapture !== 'function') return;
  try {
    if (typeof inputSurface.hasPointerCapture !== 'function' || inputSurface.hasPointerCapture(id)) {
      inputSurface.releasePointerCapture(id);
    }
  } catch (_) { /* nothing was captured */ }
}

// --- Touch (stage 1) ---
// One finger draws like a mouse left-button stroke. Two fingers pan and pinch-zoom around
// their midpoint. Once a pen has been seen, a lone finger no longer draws (palm rejection).
// Touch never goes through inputPointerId, so mouse and pen handling is unchanged.
// Plan: docs/implementation-plans/ART_TRAINER_TOUCH_STAGE1_PLAN.md
const TOUCH_DRAW_DELAY_MS = 60; // a lone finger starts its stroke after this, or on a small move
const TOUCH_DRAW_MOVE_PX = 2;
// Two-finger twist (rotation). A twist must pass the dead zone before the canvas turns, so an
// ordinary pinch or pan does not wobble it. Releasing within the snap range returns it upright.
const ROTATION_DEAD_ZONE_RAD = 6 * Math.PI / 180;
const ROTATION_SNAP_RAD = 5 * Math.PI / 180;
const ROTATION_MIN_FINGER_DIST_PX = 30; // the finger angle is unstable when the fingers are this close

function touchMidpointAndSpread() {
  const [a, b] = touchPoints.values();
  return {
    cx: (a.x + b.x) / 2,
    cy: (a.y + b.y) / 2,
    dist: Math.hypot(b.x - a.x, b.y - a.y),
    angle: Math.atan2(b.y - a.y, b.x - a.x)
  };
}

function rebaseTouchGesture() {
  if (touchPoints.size < 2) return;
  const m = touchMidpointAndSpread();
  // A new gesture starts locked unless the canvas is already turned. Re-basing inside one
  // gesture (a third finger landing or lifting) keeps the current lock state.
  const rotationUnlocked = touchGesture ? touchGesture.rotationUnlocked : cameraAngle !== 0;
  touchGesture = {
    lastCx: m.cx,
    lastCy: m.cy,
    lastDist: m.dist,
    lastAngle: m.angle,
    accumDelta: 0,
    rotationUnlocked
  };
}

function clearPendingTouch() {
  if (pendingTouch === null) return;
  clearTimeout(pendingTouch.timer);
  pendingTouch = null;
}

// Starts the lone finger's stroke at its touch-down point, then catches up to where it is now.
function startPendingTouchStroke() {
  const pending = pendingTouch;
  clearPendingTouch();
  if (!pending || dataOperationInProgress || isDrawing || isPanning || touchGesture || touchGestureLatched) return;
  const current = touchPoints.get(pending.id);
  if (!current) return;
  beginStroke(pending.downX, pending.downY);
  if (!isDrawing) return;
  touchStrokeId = pending.id;
  lastMouseX = current.x;
  lastMouseY = current.y;
  appendStrokePoint(toWorld(current.x, current.y), false, current.x, current.y);
}

function endTouchGesture() {
  if (!touchGesture) return;
  if (rotationFrame !== null) {
    cancelAnimationFrame(rotationFrame);
    rotationFrame = null;
  }
  // Releasing within a few degrees of upright snaps the canvas exactly upright about the last midpoint.
  let snapped = false;
  if (cameraAngle !== 0 && Math.abs(cameraAngle) < ROTATION_SNAP_RAD) {
    const upright = ViewportMath.rotateAroundPoint(cameraX, cameraY, cameraAngle, touchGesture.lastCx, touchGesture.lastCy, -cameraAngle);
    if (upright) {
      cameraX = upright.cameraX;
      cameraY = upright.cameraY;
      cameraAngle = upright.angle;
      snapped = true;
    }
  }
  touchGesture = null;
  isPanning = false;
  document.body.classList.remove('is-panning');
  updateRotationUi();
  if (snapped) commitCameraExactNow(true);
  else if (cameraPreviewActive || !cameraStatesMatch()) commitCameraExactNow();
}

// Turns one frame's change in finger angle into a canvas rotation step (radians).
// Returns 0 while the fingers are too close, and holds back the first few degrees of a twist.
function twistDeltaForFrame(m) {
  const gesture = touchGesture;
  const step = ViewportMath.normalizeAngle(m.angle - gesture.lastAngle);
  gesture.lastAngle = m.angle;
  if (m.dist < ROTATION_MIN_FINGER_DIST_PX) return 0;
  if (gesture.rotationUnlocked) return step;
  gesture.accumDelta += step;
  if (Math.abs(gesture.accumDelta) < ROTATION_DEAD_ZONE_RAD) return 0;
  // Past the dead zone, turn by the excess only, so the canvas does not jump.
  const excess = gesture.accumDelta - Math.sign(gesture.accumDelta) * ROTATION_DEAD_ZONE_RAD;
  gesture.rotationUnlocked = true;
  gesture.accumDelta = 0;
  return excess;
}

// A turned frame cannot use the preview path, so it renders exact, at most once per animation frame.
function scheduleRotationRender() {
  if (rotationFrame !== null) return;
  rotationFrame = requestAnimationFrame(() => {
    rotationFrame = null;
    commitCameraExactNow(true);
  });
}

function applyTouchGestureMove() {
  if (touchPoints.size < 2) return;
  const m = touchMidpointAndSpread();
  const oldScale = scale;
  // Pan by the midpoint's movement first, then zoom around the midpoint's new position.
  cameraX += m.cx - touchGesture.lastCx;
  cameraY += m.cy - touchGesture.lastCy;
  const factor = touchGesture.lastDist > 0 ? m.dist / touchGesture.lastDist : 1;
  const proposedScale = oldScale * factor;
  let zoomed = false;
  if (factor !== 1 && Number.isFinite(proposedScale) && proposedScale > 1e-12) {
    const next = ViewportMath.zoomAroundPoint(cameraX, cameraY, oldScale, proposedScale, m.cx, m.cy);
    if (next) {
      cameraX = next.cameraX;
      cameraY = next.cameraY;
      scale = next.scale;
      zoomed = true;
    }
  }
  // Twist last, about the current midpoint.
  const delta = twistDeltaForFrame(m);
  let turned = false;
  if (delta !== 0) {
    const next = ViewportMath.rotateAroundPoint(cameraX, cameraY, cameraAngle, m.cx, m.cy, delta);
    if (next) {
      cameraX = next.cameraX;
      cameraY = next.cameraY;
      cameraAngle = next.angle;
      turned = true;
    }
  }

  touchGesture.lastCx = m.cx;
  touchGesture.lastCy = m.cy;
  touchGesture.lastDist = m.dist;

  if (zoomed) {
    updateZoomReadout();
    saveViewSoon();
  }
  if (turned) {
    saveViewSoon();
    updateRotationUi();
  }
  updateCursorSize();

  // The angle differs from the committed frame, so the preview cannot show it: render exact.
  if (cameraAngle !== committedCameraAngle) {
    scheduleRotationRender();
    return;
  }

  // No stroke can be open during a gesture, so there is no recognition scale to update.
  if (!canvasViewIsValid) {
    commitCameraExactNow(true);
  } else {
    requestCameraPreview();
    if (zoomed) scheduleWheelExactCommit();
    else schedulePanExactCommit();
  }
}

function handleTouchDown(e) {
  // A mouse or pen stroke, a mouse pan or glide already owns the canvas: this finger is not ours.
  if (dataOperationInProgress || glide.active || (isDrawing && touchStrokeId === null) || (isPanning && !touchGesture)) return;
  touchPoints.set(e.pointerId, { x: e.clientX, y: e.clientY });
  captureInputPointer(e.pointerId);

  if (touchPoints.size >= 2) {
    clearPendingTouch(); // a lone finger that has not moved yet has drawn nothing
    if (touchStrokeId !== null) {
      // The second finger closes the first finger's stroke cleanly instead of leaving it open.
      const owner = touchPoints.get(touchStrokeId);
      finishStroke(owner ? owner.x : lastMouseX, owner ? owner.y : lastMouseY);
      touchStrokeId = null;
    }
    if (!touchGesture) {
      if (promptRawCandidates.length) interruptActivePromptAttempt(false);
      isPanning = true;
      document.body.classList.add('is-panning');
    }
    touchGestureLatched = true;
    rebaseTouchGesture();
    return;
  }

  if (!penSeen && !touchGestureLatched) {
    pendingTouch = {
      id: e.pointerId,
      downX: e.clientX,
      downY: e.clientY,
      timer: setTimeout(startPendingTouchStroke, TOUCH_DRAW_DELAY_MS)
    };
  }
}

function handleTouchMove(e) {
  const point = touchPoints.get(e.pointerId);
  if (!point || dataOperationInProgress) return;
  point.x = e.clientX;
  point.y = e.clientY;

  if (touchGesture) {
    applyTouchGestureMove();
    return;
  }
  if (pendingTouch !== null && pendingTouch.id === e.pointerId) {
    if (Math.hypot(point.x - pendingTouch.downX, point.y - pendingTouch.downY) < TOUCH_DRAW_MOVE_PX) return;
    startPendingTouchStroke();
  }
  if (isDrawing && touchStrokeId === e.pointerId) {
    lastMouseX = point.x;
    lastMouseY = point.y;
    appendStrokePoint(toWorld(point.x, point.y), false, point.x, point.y);
  }
  if (customCursor) {
    customCursor.style.transform = `translate3d(${point.x}px, ${point.y}px, 0) translate3d(-50%, -50%, 0)`;
  }
}

function handleTouchEnd(e, cancelled) {
  const point = touchPoints.get(e.pointerId);
  if (!point) return;
  const x = cancelled ? point.x : e.clientX;
  const y = cancelled ? point.y : e.clientY;

  if (pendingTouch !== null && pendingTouch.id === e.pointerId) {
    // A quick tap that never moved far enough to start a stroke leaves a dot, like a mouse click.
    const down = pendingTouch;
    clearPendingTouch();
    if (!cancelled && !dataOperationInProgress && !isDrawing && !isPanning) {
      beginStroke(down.downX, down.downY);
      finishStroke(x, y);
    }
  } else if (touchStrokeId === e.pointerId) {
    // A cancelled finger still keeps the stroke it has drawn.
    touchStrokeId = null;
    finishStroke(x, y);
  }

  touchPoints.delete(e.pointerId);
  releaseInputPointer(e.pointerId);
  if (touchPoints.size < 2) endTouchGesture();
  else if (touchGesture) rebaseTouchGesture(); // lifting one of three fingers changes the first-two pair
  if (touchPoints.size === 0) {
    clearPendingTouch();
    touchGestureLatched = false;
    touchStrokeId = null;
  }
}

// Ends every touch stroke and gesture. Used when the gesture can no longer finish normally.
function resetTouchInput() {
  clearPendingTouch();
  endTouchGesture();
  for (const id of touchPoints.keys()) releaseInputPointer(id);
  touchPoints.clear();
  touchStrokeId = null;
  touchGestureLatched = false;
}

// A gesture can end without a pointerup: the window loses focus, the browser takes the
// gesture over, or a tablet drops pen contact. Closing the stroke here prevents a latched
// isDrawing flag, which would reject every later stroke until the page was reloaded.
function abandonActiveDrag() {
  if (isDrawing) finishStroke(lastMouseX, lastMouseY);
  if (isDrawing) {
    // finishStroke bails out when there is no stroke object; force a clean idle state.
    isDrawing = false;
    currentStroke = null;
    currentStrokeIndex = -1;
    activeRecognitionMeta = null;
    activePracticeStroke = null;
    document.body.classList.remove('is-drawing');
  }
  endPanDrag();
  panPress = null;
  inputPointerId = null;
  resetTouchInput();
}

inputSurface.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'pen') penSeen = true;
  if (e.pointerType === 'touch') { handleTouchDown(e); return; }
  if (!acceptsPointerInput(e)) return;
  if(dataOperationInProgress){e.preventDefault();return;}
  // A primary press while a stroke is still open means its pointerup never arrived.
  if (e.button === 0 && isDrawing) abandonActiveDrag();
  inputPointerId = e.pointerId;
  captureInputPointer(e.pointerId);
  if (PAN_BUTTONS.includes(e.button)) {
    // A quick middle or right click toggles glide mode; holding and moving drags the
    // canvas directly. Which one it is gets decided as the press unfolds.
    e.preventDefault();
    if (glide.active) exitGlide();
    else panPress = { button: e.button, x: e.clientX, y: e.clientY, time: performance.now(), dragging: false };
  } else if (e.button === 0 && !isDrawing && !glide.active) {
    beginStroke(e.clientX, e.clientY);
  }

  lastMouseX = e.clientX;
  lastMouseY = e.clientY;
});

window.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'pen') penSeen = true;
  if (e.pointerType === 'touch') { handleTouchMove(e); return; }
  if (!acceptsPointerInput(e)) return;
  const ownsGesture = inputPointerId === null || e.pointerId === inputPointerId;
  if (glide.active) {
    glideHandleMove(e);
  } else if (panPress && ownsGesture && (panPress.dragging || beginPanDragIfMoved(e))) {
    if (isDrawing) syncPracticeInputPosition(e.clientX, e.clientY);
    cameraX += e.clientX - lastMouseX;
    cameraY += e.clientY - lastMouseY;
    updateCursorSize();
    if (isDrawing || !canvasViewIsValid) {
      commitCameraExactNow(true);
    } else {
      requestCameraPreview();
      schedulePanExactCommit();
    }
  } else if (isDrawing && currentStroke && ownsGesture && touchStrokeId === null) {
    appendStrokePoint(toWorld(e.clientX, e.clientY), false, e.clientX, e.clientY);
  }

  if (customCursor) {
    customCursor.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate3d(-50%, -50%, 0)`;
  }

  lastMouseX = e.clientX;
  lastMouseY = e.clientY;
});

window.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'touch') { handleTouchEnd(e, false); return; }
  if (!acceptsPointerInput(e)) return;
  if (inputPointerId !== null && e.pointerId !== inputPointerId) return;
  if (panPress && e.button === panPress.button) {
    const press = panPress;
    const wasDragging = press.dragging;
    endPanDrag();
    panPress = null;
    const quick = performance.now() - press.time <= PAN_CLICK_MAX_MS;
    // A pen presses its barrel button to pan; a quick pen click must not latch glide
    // mode, which would silently disable drawing until Esc or a middle click exits it.
    const mayToggleGlide = (e.pointerType || 'mouse') !== 'pen';
    if (!wasDragging && quick && mayToggleGlide && !isDrawing && !glide.active) enterGlide(press.x, press.y);
  } else if (e.button === 0 && isDrawing && touchStrokeId === null) {
    finishStroke(e.clientX, e.clientY);
  }
  releaseInputPointer(e.pointerId);
  if (!isDrawing && !panPress) inputPointerId = null;
});

window.addEventListener('pointercancel', (e) => {
  if (e.pointerType === 'touch') { handleTouchEnd(e, true); return; }
  if (!acceptsPointerInput(e)) return;
  if (inputPointerId !== null && e.pointerId !== inputPointerId) return;
  abandonActiveDrag();
});

function isInteractiveKeyboardTarget(target) {
  if (!target || typeof target !== 'object') return false;
  const tag = typeof target.tagName === 'string' ? target.tagName.toUpperCase() : '';
  return tag === 'BUTTON' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || target.isContentEditable === true;
}

// --- Display: zoom readout and F12 interface toggle ---
// Defaults live in config.js (window.ArtTrainerConfig). Missing or invalid values fall back here.
const DISPLAY_CONFIG = (() => {
  const user = window.ArtTrainerConfig || {};
  const flag = (value, fallback) => (typeof value === 'boolean' ? value : fallback);
  return {
    showZoomIndicator: flag(user.showZoomIndicator, true),
    startUiHidden: flag(user.startUiHidden, false)
  };
})();
const zoomIndicator = document.getElementById('zoom-indicator');
if (zoomIndicator) zoomIndicator.hidden = !DISPLAY_CONFIG.showZoomIndicator;

function updateZoomReadout() {
  if (!zoomIndicator) return;
  zoomIndicator.textContent = `${Math.round(scale * 100)}%`;
}

// --- Rotation reset: shown only while the canvas is turned ---
const rotationResetButton = document.getElementById('rotation-reset-btn');

function updateRotationUi() {
  if (!rotationResetButton) return;
  rotationResetButton.hidden = Math.abs(cameraAngle) < 1e-6;
}

// Turns the canvas back to upright about the centre of the viewport.
function resetRotation() {
  if (dataOperationInProgress || isDrawing || isPanning || cameraAngle === 0) return;
  const turned = ViewportMath.rotateAroundPoint(
    cameraX, cameraY, cameraAngle,
    window.innerWidth / 2, window.innerHeight / 2, -cameraAngle
  );
  if (!turned) return;
  if (promptRawCandidates.length) interruptActivePromptAttempt(false);
  cameraX = turned.cameraX;
  cameraY = turned.cameraY;
  cameraAngle = turned.angle;
  if (rotationFrame !== null) {
    cancelAnimationFrame(rotationFrame);
    rotationFrame = null;
  }
  commitCameraExactNow(true);
  saveViewNow();
  updateRotationUi();
}

rotationResetButton?.addEventListener('click', resetRotation);

window.addEventListener('pagehide', saveViewNow);

// Hides the chrome only. The tracing ghost (#trace-reference-layer) is never touched here.
function setUiHidden(hidden) {
  if (hidden) document.body.classList.add('ui-hidden');
  else document.body.classList.remove('ui-hidden');
}

setUiHidden(DISPLAY_CONFIG.startUiHidden);
updateZoomReadout();
updateRotationUi();

let isSpacePressed = false;
window.addEventListener('keydown', (e) => {
  if (e.key === 'F12' || e.code === 'F12') {
    e.preventDefault();
    if (!e.repeat) setUiHidden(!document.body.classList.contains('ui-hidden'));
    return;
  }
  if ((e.key === 'Escape' || e.code === 'Escape') && glide.active) {
    exitGlide();
    return;
  }
  if ((e.key === 'Escape' || e.code === 'Escape') && statsDrawerState.mode) {
    closeStatsDrawer();
    return;
  }
  if (e.code === 'Space' && !isSpacePressed) {
    if(dataOperationInProgress)return;
    if (isInteractiveKeyboardTarget(e.target)) return;
    e.preventDefault();
    isSpacePressed = true;
    if (!isPanning && !isDrawing) beginStroke(lastMouseX, lastMouseY);
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') {
    if (isInteractiveKeyboardTarget(e.target)) return;
    e.preventDefault();
    isSpacePressed = false;
    if (isDrawing) finishStroke(lastMouseX, lastMouseY);
  }
});

updateCursorSize();

// --- Incremental Auto-Save Logic (Local Storage v3) ---

const AUTOSAVE_IDLE_MS = 10 * 1000;
const AUTOSAVE_MAX_DIRTY_MS = 2 * 60 * 1000;
let autosaveIdleTimer = null;
let autosaveMaxTimer = null;
let firstDirtyCompletedAt = null;

function storageWarningElement() {
  return document.getElementById('storage-warning');
}

function showStorageWarning(message) {
  const warning = storageWarningElement();
  if (!warning) return;
  if (message) warning.textContent = message;
  warning.style.display = 'block';
}

function hideStorageWarning() {
  const warning = storageWarningElement();
  if (warning) warning.style.display = 'none';
}

if (persistenceLoadBlocked) {
  showStorageWarning('Saved drawing data could not be loaded safely. Autosave is paused; Clear Canvas can reset drawing storage without touching lifetime shape counts.');
}

function completedStrokeCount() {
  return currentStroke ? Math.max(0, strokes.length - 1) : strokes.length;
}

function clearAutosaveTimers() {
  if (autosaveIdleTimer !== null) clearTimeout(autosaveIdleTimer);
  if (autosaveMaxTimer !== null) clearTimeout(autosaveMaxTimer);
  autosaveIdleTimer = null;
  autosaveMaxTimer = null;
}

function resetDirtySaveWindowIfClean() {
  if (!hasUnsavedChanges) {
    clearAutosaveTimers();
    firstDirtyCompletedAt = null;
  }
}

function scheduleAutosaveAfterCompletedStroke() {
  hasUnsavedChanges = true;
  if (isStorageFull || persistenceLoadBlocked) return;

  const now = performance.now();
  if (firstDirtyCompletedAt === null) {
    firstDirtyCompletedAt = now;
    autosaveMaxTimer = setTimeout(() => {
      autosaveMaxTimer = null;
      window.saveSession();
    }, AUTOSAVE_MAX_DIRTY_MS);
  }

  if (autosaveIdleTimer !== null) clearTimeout(autosaveIdleTimer);
  autosaveIdleTimer = setTimeout(() => {
    autosaveIdleTimer = null;
    window.saveSession();
  }, AUTOSAVE_IDLE_MS);
}

window.saveSession = function () {
  shapeCountsStore.flush();
  practiceStats.flush();
  strokeDirectionStats.flush();
  shapeVariationStats.flush();
  historyStats.flush();
  shapeRelationshipStats.flush();
  if (!hasUnsavedChanges || isStorageFull || persistenceLoadBlocked) return false;

  const completedCount = completedStrokeCount();
  const persistenceState = strokePersistence.state();

  // Active stroke geometry is deliberately never sealed into storage. If all
  // completed strokes are already committed, there is nothing safe to write.
  if (completedCount === persistenceState.savedStrokeCount && persistenceState.sourceVersion === StrokePersistence.STORAGE_VERSION) {
    hasUnsavedChanges = !!currentStroke;
    resetDirtySaveWindowIfClean();
    return true;
  }

  // Legacy/v2 is migrated only after a real completed-history change. This
  // prevents an unfinished gesture or a load-only session from rewriting data.
  if (persistenceState.sourceVersion !== StrokePersistence.STORAGE_VERSION && completedCount <= persistenceState.savedStrokeCount) {
    return false;
  }

  const result = strokePersistence.save(strokes, completedCount);
  if (result.ok) {
    hasUnsavedChanges = !!currentStroke || strokePersistence.state().savedStrokeCount < completedStrokeCount();
    isStorageFull = false;
    hideStorageWarning();
    resetDirtySaveWindowIfClean();
    return true;
  }

  const err = result.error || new Error('Unknown persistence failure.');
  if (err && err.name === 'QuotaExceededError') {
    isStorageFull = true;
    clearAutosaveTimers();
    showStorageWarning('Browser storage is full. Drawing autosave is paused. Use Settings → Export backup to save practice data, or Clear Canvas to free drawing storage.');
  }
  console.error('Failed to auto-save session locally:', err);
  return false;
};

function flushSessionDataForLifecycle(){
  drainPendingTracePreferenceChange();
  promptSession.commitVisible();
  for(const store of [shapeCountsStore,practiceStats,strokeDirectionStats,shapeVariationStats,historyStats,shapeRelationshipStats,promptStats,formPracticeStats,adaptivePracticeStats,practicePreferences])try{store?.flush?.();}catch(_){}
  promptSession.persist();
  window.saveSession();
}
window.addEventListener('pagehide', flushSessionDataForLifecycle);
window.addEventListener('beforeunload', flushSessionDataForLifecycle);

// --- Download PNG Logic ---

function currentDrawingBounds() {
  let bounds = spatialGrid.getGlobalBounds();
  if (currentStroke) {
    bounds = StrokeStore.unionBounds(bounds, [
      currentStroke.minX,
      currentStroke.minY,
      currentStroke.maxX,
      currentStroke.maxY
    ]);
  }
  return bounds;
}

document.getElementById('download-btn')?.addEventListener('click', () => {
  const drawingBounds = currentDrawingBounds();
  if (!drawingBounds || strokes.length === 0) {
    alert('Nothing to download yet!');
    return;
  }

  const [minX, minY, maxX, maxY] = drawingBounds;
  const padding = 50;
  const width = Math.ceil(maxX - minX + padding * 2);
  const height = Math.ceil(maxY - minY + padding * 2);

  if (width <= 0 || height <= 0 || width > 10000 || height > 10000) {
    alert('Drawing is too large to safely generate a PNG.');
    return;
  }

  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;
  const octx = offscreen.getContext('2d');

  octx.fillStyle = canvasBackgroundColor();
  octx.fillRect(0, 0, width, height);
  octx.translate(-minX + padding, -minY + padding);
  octx.lineCap = 'round';
  octx.lineJoin = 'round';
  for (const stroke of strokes) drawStrokePath(octx, stroke);

  const a = document.createElement('a');
  a.href = offscreen.toDataURL('image/png');
  a.download = `art-trainer-${Date.now()}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
});

// --- Clear Canvas Logic ---

document.getElementById('clear-btn')?.addEventListener('click', () => {
  if(dataOperationInProgress)return;
  // Persist lifetime telemetry before deleting disposable canvas history.
  shapeCountsStore.flush();
  practiceStats.flush();
  strokeDirectionStats.flush();
  shapeVariationStats.flush();
  historyStats.flush();
  shapeRelationshipStats.flush();
  promptStats.flush();
  formPracticeStats.flush();
  recognitionEngine.reset();
  exitGlide();
  cancelCameraScheduling();
  clearCameraPreviewStyle();
  clearAutosaveTimers();
  document.body.classList.remove('is-drawing');
  document.body.classList.remove('is-panning');

  const hadRuntimeDrawing = strokes.length > 0 || !!currentStroke;
  strokes = [];
  spatialGrid.clear();
  currentStroke = null;
  currentStrokeIndex = -1;
  activeRecognitionMeta = null;
  activePracticeStroke = null;
  isDrawing = false;
  hasUnsavedChanges = false;
  firstDirtyCompletedAt = null;

  // Clear is intentionally allowed even after quota/load errors because
  // removing drawing chunks frees storage. Lifetime shape counts are separate.
  const clearResult = strokePersistence.clear();
  const relationshipClearResult = shapeRelationshipStats.clearCanvas();
  if (!relationshipClearResult.ok) console.warn('Could not clear current-canvas relationship registry.', relationshipClearResult.error);
  if (promptSession.snapshot().state === 'active') rebaseActivePromptEvidence(false, false);
  persistenceLoadBlocked = false;
  if (clearResult.ok) {
    isStorageFull = false;
    hideStorageWarning();
  } else {
    console.error('Failed to fully reset saved drawing storage:', clearResult.error);
  }

  if (hadRuntimeDrawing || !canvasViewIsValid) {
    committedCameraX = cameraX;
    committedCameraY = cameraY;
    committedScale = scale;
    committedCameraAngle = cameraAngle;
    scheduleFullRedraw();
  }
  if (statsDrawerState.mode === 'relationships') renderStatsDrawer();
  if (promptCardOpen) renderPromptCard();
});
