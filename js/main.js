const canvas = document.getElementById('infinite-canvas');
const inputSurface = document.getElementById('canvas-input-surface') || canvas;
const ctx = canvas.getContext('2d', { alpha: false });
if (!ctx) throw new Error('Canvas 2D context is unavailable.');
const brushSizeInput = document.getElementById('brush-size');
const sizeDisplay = document.getElementById('size-display');
const customCursor = document.getElementById('custom-cursor');

// Live camera state follows input immediately. Committed camera state describes
// the vector frame currently painted into the canvas backing store.
let cameraX = 0;
let cameraY = 0;
let scale = 1;
let committedCameraX = 0;
let committedCameraY = 0;
let committedScale = 1;
let devicePixelRatioValue = window.devicePixelRatio || 1;
let isPanning = false;
let isDrawing = false;
let lastMouseX = window.innerWidth / 2;
let lastMouseY = window.innerHeight / 2;

let strokes = [];
let currentStroke = null;
let currentStrokeIndex = -1;
let hasUnsavedChanges = false;
let isStorageFull = false;
let persistenceLoadBlocked = false;

// Phase 3 persistence keeps the canonical top-level key but stores completed
// history in append-oriented v3 chunks. Legacy/v2 data is only migrated after
// the next legitimate save, so merely opening the app never rewrites it.
const strokePersistence = StrokePersistence.create(localStorage);
const initialLoadResult = strokePersistence.load();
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
const shapeCountsStore = ShapeCounts.create(localStorage, {
  debounceMs: 250,
  onError: (error) => console.warn('Primitive shape counts could not be persisted.', error)
});
const shapeCountsLoadResult = shapeCountsStore.load();
if (!shapeCountsLoadResult.ok) {
  console.warn(
    'Primitive shape counts could not be loaded safely. Existing storage was left untouched; ' +
    'new counts will remain in memory until an explicit reset recovers the store.',
    shapeCountsLoadResult.error
  );
}

// Practice telemetry is deliberately independent from drawable history and
// from the existing lifetime shape-count key. Clear Canvas never touches it.
const practiceStats = PracticeStats.create(localStorage, {
  debounceMs: 1500,
  onError: (error) => console.warn(
    'Practice telemetry could not be persisted. Drawing will continue and telemetry remains in memory for this session.',
    error
  )
});
const practiceLoadResult = practiceStats.load();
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
const strokeDirectionStats = StrokeDirectionStats.create(localStorage, {
  debounceMs: 1500,
  onError: (error) => console.warn(
    'Stroke-direction telemetry could not be persisted. Existing counters will continue normally.',
    error
  )
});
const strokeDirectionLoadResult = strokeDirectionStats.load();
if (!strokeDirectionLoadResult.ok) {
  console.warn(
    'Stroke-direction telemetry could not be loaded safely. Existing direction storage was left untouched; ' +
    'new direction measurements will remain in memory for this page session.',
    strokeDirectionLoadResult.error
  );
}

// Shape-variation telemetry is isolated from primitive counts and practice
// telemetry. Existing lifetime counts are never backfilled or rewritten.
const shapeVariationStats = ShapeVariationStats.create(localStorage, {
  debounceMs: 1500,
  onError: (error) => console.warn(
    'Shape variation telemetry could not be persisted. Recognition and existing counters will continue normally.',
    error
  )
});
const shapeVariationLoadResult = shapeVariationStats.load();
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
const shapeRelationshipStats = ShapeRelationshipStats.create(localStorage, {
  debounceMs: 1500,
  onError: (error) => console.warn('Shape relationship telemetry could not be persisted.', error)
});
const relationshipLoadResult = shapeRelationshipStats.load();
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
const promptStats = PromptStats.create(localStorage, {
  debounceMs: 1200,
  onError: (error) => console.warn('Prompt Randomizer statistics could not be persisted.', error)
});
const promptStatsLoadResult = promptStats.load();
if (!promptStatsLoadResult.ok) console.warn('Prompt Randomizer statistics could not be loaded safely.', promptStatsLoadResult.error);

const formPracticeStats = FormPracticeStats.create(localStorage, {
  debounceMs: 1200,
  onError: (error) => console.warn('3D form-practice statistics could not be persisted.', error)
});
const formPracticeLoadResult = formPracticeStats.load();
if (!formPracticeLoadResult.ok) console.warn('3D form-practice statistics could not be loaded safely.', formPracticeLoadResult.error);

const promptSession = PromptSession.create(localStorage);
const promptSessionLoadResult = promptSession.load();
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
const historyStats = HistoryStats.create(localStorage, {
  debounceMs: 1500,
  onError: (error) => console.warn('Historical statistics could not be persisted.', error)
});
const historyLoadResult = historyStats.load(currentTelemetrySnapshot());
if (!historyLoadResult.ok) {
  console.warn('Historical statistics could not be loaded safely; lifetime telemetry will continue.', historyLoadResult.error);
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

  function buildFallbackEngine() {
    const recognizer = ShapeClassifier.createPrimitiveRecognizer();
    let buffer = [];
    let timer = null;
    const DEBOUNCE_MS = 700;
    const MAX_EPS = 130;
    const MAX_TIME_GAP_MS = 4000;

    function process() {
      if (buffer.length === 0) return;

      const pending = buffer;
      buffer = [];
      timer = null;

      const recognitionScale = pending.reduce((m, s) => Math.max(m, s.scale || 1), 1);
      const run = () => {
        const results = ShapeClassifier.classifyClusters(pending, {
          recognizer,
          maxEps: MAX_EPS,
          minPts: 1,
          maxTimeGapMs: MAX_TIME_GAP_MS,
          scale: recognitionScale
        });
        if (results.length > 0) onResults(results);
      };

      if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 500 });
      else setTimeout(run, 0);
    }

    return {
      addStroke(meta, sourceCoords) {
        const stroke = cloneRecognitionMeta(meta);
        // The fallback keeps one flat numeric copy and only creates Point
        // objects when classification actually runs.
        stroke.coords = sourceCoords.slice();
        const cloud = cloudFromFlat(stroke);
        const singleResult = ShapeClassifier.classifyShape(
          cloud,
          recognizer,
          false,
          {
            scale: stroke.scale || 1,
            sourceScaleSummary: ShapeClassifier.summarizeSourceScales([stroke], stroke.scale || 1)
          }
        );

        if (singleResult && singleResult.name) {
          onResults([{
            name: singleResult.name,
            score: singleResult.score,
            variation: singleResult.variation || null,
            relationship: singleResult.relationship || null,
            sourceStrokeIds: [stroke.id]
          }]);
          return;
        }

        buffer.push(stroke);
        clearTimeout(timer);
        timer = setTimeout(process, DEBOUNCE_MS);
      },
      flushNow() {
        clearTimeout(timer);
        timer = null;
        process();
      },
      reset() {
        clearTimeout(timer);
        timer = null;
        buffer = [];
      }
    };
  }

  try {
    const worker = new Worker('js/recognizer.worker.js');
    worker.onmessage = (e) => {
      if (e.data.type === 'recognition-result') onResults(e.data.results);
    };
    worker.onerror = (err) => {
      console.warn('Recognition worker crashed — switching to main-thread fallback.', err);
      state.mode = 'fallback';
      state.impl = buildFallbackEngine();
    };
    state.mode = 'worker';
    state.impl = {
      addStroke(meta, sourceCoords) {
        const stroke = cloneRecognitionMeta(meta);
        if (sourceCoords.length >= RECOGNITION_TRANSFER_MIN_COORDS && typeof Float64Array !== 'undefined') {
          // Long strokes benefit from one contiguous copy whose buffer can be
          // transferred instead of structured-cloning hundreds of JS numbers.
          const coords = new Float64Array(sourceCoords);
          stroke.coords = coords;
          worker.postMessage({ type: 'add-stroke', stroke }, [coords.buffer]);
        } else {
          stroke.coords = sourceCoords.slice();
          worker.postMessage({ type: 'add-stroke', stroke });
        }
      },
      flushNow: () => worker.postMessage({ type: 'flush-now' }),
      reset: () => worker.postMessage({ type: 'reset' })
    };
  } catch (err) {
    console.warn(
      'Web Workers unavailable (running via file://?). Using main-thread fallback. ' +
      'Run "node server.js" to enable full off-thread recognition.', err
    );
    state.mode = 'fallback';
    state.impl = buildFallbackEngine();
  }

  return {
    addStroke: (meta, coords) => state.impl.addStroke(meta, coords),
    flushNow: () => state.impl.flushNow(),
    reset: () => state.impl.reset(),
    mode: () => state.mode
  };
}

function createFormRecognitionEngine(onResult) {
  let worker = null;
  let mode = 'fallback';
  function runFallback(payload) {
    const run = () => {
      let result;
      try { result = FormAttemptMatcher.analyze(payload.target, payload.strokes || []); }
      catch (error) { result = { accepted: false, error: String(error && error.message || error) }; }
      onResult({ promptId: payload.promptId, generation: payload.generation, revision: payload.revision, result });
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
      if (worker) worker.postMessage(Object.assign({ type: 'analyze-form' }, payload));
      else runFallback(payload);
    },
    reset() { /* stale results are rejected by prompt/generation/revision tokens */ },
    mode: () => mode
  };
}

let promptFormStrokes = [];
let promptShapeCandidates = [];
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

const formRecognitionEngine = createFormRecognitionEngine((message) => {
  const snap = promptSession.snapshot();
  if (snap.state !== 'active' || !snap.active) return;
  const target = snap.active.target;
  if (!['form','formComposition'].includes(target.family)) return;
  if (message.promptId !== target.promptId || message.generation !== snap.generation || message.revision !== snap.active.candidateRevision) return;
  promptFormResult = message.result || null;
  if (promptFormResult) {
    promptBestFormResult = (typeof FormAttemptMatcher !== 'undefined' && FormAttemptMatcher && typeof FormAttemptMatcher.retainBest === 'function')
      ? FormAttemptMatcher.retainBest(promptBestFormResult, promptFormResult)
      : ((!promptBestFormResult || Number(promptFormResult.similarity || 0) >= Number(promptBestFormResult.similarity || 0)) ? promptFormResult : promptBestFormResult);
  }
  updatePromptApproximation();
  if (message.result && message.result.accepted) completeActivePrompt({ source: target.family, formResult: message.result });
});

const recognitionEngine = createRecognitionEngine((results) => {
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
        if (target.family === 'primitive' && PromptMatcher.matchPrimitive(target, result, { recognitionBoundaryId: boundary }).matched) {
          completeActivePrompt({ source: 'primitive', recognition: result });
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
  resetMessage: ''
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

const recentPromptSignatures = [];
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

function promptSignature(target) {
  if (!target) return '';
  const profile = target.profile || promptSession.state().profile || 'varied';
  if (target.family === 'relationship') return `${profile}|relationship|${target.match?.relation}|${target.match?.aType}|${target.match?.bType}`;
  if (target.family === 'composition2d') {
    const types = (target.items || []).map(i => i.targetType).join('+');
    const rel = (target.constraints || []).filter(c => c.type === 'relation').map(c => c.relation).join('+') || 'layout';
    return `${profile}|composition2d|${types}|${rel}|n${target.items?.length || 0}`;
  }
  if (target.family === 'formComposition') return `${profile}|formComposition|${(target.items || []).map(i => i.form).join('+')}|${target.layout?.name || 'layout'}`;
  if (target.family === 'primitive') {
    const m = target.match || {}, size = Number(m.sizeCssPx) || 0, sizeBin = size < 65 ? 's' : size < 95 ? 'm' : 'l';
    const prop = Number(m.aspectRatio || m.triangleSideRatio || 1), propBin = prop < 1.25 ? 'regular' : prop < 1.8 ? 'mid' : 'long';
    const rot = m.rotation && m.rotation.defined ? Math.floor(Number(m.rotation.degrees || 0) / 30) : 'round';
    return `${profile}|primitive|${target.targetType}|${sizeBin}|${propBin}|r${rot}`;
  }
  if (target.family === 'form') {
    const t = target.match?.template || {}, axis = Number.isFinite(t.axisDeg) ? t.axisDeg : Number.isFinite(t.extrusionAxisDeg) ? t.extrusionAxisDeg : 0;
    return `${profile}|form|${target.targetType}|a${Math.floor(axis / 30)}`;
  }
  return `${profile}|${target.family}|${target.targetType}`;
}

function generatePromptForCurrentMode() {
  const state = promptSession.state(), mode = state.mode, profile = state.profile;
  let target = null;
  for (let attempt = 0; attempt < 14; attempt++) {
    const candidate = PromptGenerator.generate({ mode, profile, telemetry: promptTelemetryContext() });
    const sig = promptSignature(candidate);
    if (attempt >= 11 || !recentPromptSignatures.includes(sig)) { target = candidate; break; }
  }
  return target || PromptGenerator.generate({ mode, profile, telemetry: promptTelemetryContext() });
}

function rememberPromptSignature(target) {
  recentPromptSignatures.push(promptSignature(target));
  while (recentPromptSignatures.length > 8) recentPromptSignatures.shift();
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

function renderPromptApproximation() {
  const el = document.getElementById('prompt-approximation');
  if (!el) return;
  const value = promptApproximationResult && promptApproximationResult.evidenceAvailable ? promptApproximationResult.percent : null;
  el.textContent = `Approximation: ${Number.isInteger(value) ? `${value}%` : '—'}`;
}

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
  const acknowledging = snap.state === 'completing' && !!promptCompletionAck;
  if (idle) idle.hidden = snap.state !== 'idle';
  if (active) active.hidden = snap.state !== 'active';
  if (complete) complete.hidden = !acknowledging;
  if (close) close.hidden = snap.state !== 'idle';
  const displayTarget = snap.active?.target || promptCompletionAck?.target || null;
  if (title) title.textContent = promptTitleText(displayTarget);
  if (snap.state === 'active' && snap.active) {
    if (reference) reference.innerHTML = snap.active.target.reference?.svg || '';
    if (instruction) instruction.textContent = snap.active.target.instruction || 'Draw the reference.';
  } else {
    if (reference) reference.textContent = '';
    if (instruction) instruction.textContent = '';
  }
  for (const mode of PromptSession.MODES) {
    const b = document.getElementById(`prompt-mode-${mode}`);
    if (b) b.setAttribute('aria-pressed', snap.mode === mode ? 'true' : 'false');
  }
  for (const profile of PromptSession.PROFILES) {
    const b = document.getElementById(`prompt-profile-${profile}`);
    if (b) b.setAttribute('aria-pressed', snap.profile === profile ? 'true' : 'false');
  }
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
  promptApproximationResult = (typeof PromptSimilarity !== 'undefined' && PromptSimilarity && typeof PromptSimilarity.score === 'function')
    ? PromptSimilarity.score(snap.active.target, promptEvidenceSnapshot())
    : null;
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

function logPromptShown(target) {
  promptStats.shown(target);
  historyStats.recordPrompt({ kind:'shown', mode:target.mode, family:target.family });
  rememberPromptSignature(target);
}

function activateGeneratedPrompt(replaceExisting) {
  const target = generatePromptForCurrentMode();
  if (!target) return false;
  clearPromptCandidateEvidence();
  const next = replaceExisting ? promptSession.replace(target, recognitionStrokeId) : promptSession.start(target, recognitionStrokeId);
  if (!next) return false;
  logPromptShown(target);
  setPromptCardOpen(true);
  renderPromptCard();
  if (statsDrawerState.mode === 'history' && statsDrawerState.historyView === 'prompts') renderStatsDrawer();
  return true;
}

function startRandomPrompt() {
  if (isDrawing || isPanning) return false;
  if (promptSession.snapshot().state !== 'idle') return false;
  if (promptCompletionTimer !== null) clearTimeout(promptCompletionTimer);
  promptCompletionTimer = null; promptCompletionAck = null;
  return activateGeneratedPrompt(false);
}

function completeActivePrompt(detail = {}) {
  const before = promptSession.snapshot();
  if (before.state !== 'active' || !before.active) return false;
  const target = before.active.target, runtime = activePromptRuntimeSnapshot();
  if (!promptSession.beginComplete()) return false;
  promptStats.terminal('completed', target, runtime || {});
  historyStats.recordPrompt({ kind:'completed', mode:target.mode, family:target.family, visibleMs:runtime?.visibleMs || 0, drawingMs:runtime?.drawingMs || 0 });
  if (target.family === 'form') {
    const actual = detail.formResult && detail.formResult.actual || {};
    formPracticeStats.record(target.targetType, actual);
    historyStats.recordForm(target.targetType);
  } else if (target.family === 'formComposition') {
    const results = detail.formResult && detail.formResult.items || [];
    for (let i = 0; i < (target.items || []).length; i++) {
      const form = target.items[i].form || target.items[i].targetType;
      formPracticeStats.record(form, results[i] && results[i].actual || {});
      historyStats.recordForm(form);
    }
    if (target.items?.length === 2) formPracticeStats.recordPair(target.items[0].form, target.items[1].form);
  }
  clearPromptCandidateEvidence();
  promptCompletionAck = { target, promptId:target.promptId };
  renderPromptCard();
  if (promptCompletionTimer !== null) clearTimeout(promptCompletionTimer);
  promptCompletionTimer = setTimeout(() => {
    promptCompletionTimer = null;
    const current = promptSession.snapshot();
    if (current.state !== 'completing' || !current.active || current.active.target.promptId !== target.promptId) return;
    promptCompletionAck = null;
    activateGeneratedPrompt(true);
  }, 550);
  if (statsDrawerState.mode === 'history') renderStatsDrawer();
  return true;
}

function skipActivePrompt() {
  const snap = promptSession.snapshot();
  if (snap.state !== 'active' || !snap.active) return false;
  const target = snap.active.target, runtime = activePromptRuntimeSnapshot();
  promptStats.terminal('skipped', target, runtime || {});
  historyStats.recordPrompt({ kind:'skipped', mode:target.mode, family:target.family, visibleMs:runtime?.visibleMs || 0, drawingMs:runtime?.drawingMs || 0 });
  if (promptCompletionTimer !== null) clearTimeout(promptCompletionTimer);
  promptCompletionTimer = null; promptCompletionAck = null;
  const ok = activateGeneratedPrompt(true);
  if (statsDrawerState.mode === 'history') renderStatsDrawer();
  return ok;
}

function stopActivePrompt() {
  const snap = promptSession.snapshot();
  if (snap.state === 'idle') return false;
  if (promptCompletionTimer !== null) clearTimeout(promptCompletionTimer);
  promptCompletionTimer = null;
  if (snap.state === 'active' && snap.active) {
    const target = snap.active.target, runtime = activePromptRuntimeSnapshot();
    promptStats.terminal('stopped', target, runtime || {});
    historyStats.recordPrompt({ kind:'stopped', mode:target.mode, family:target.family, visibleMs:runtime?.visibleMs || 0, drawingMs:runtime?.drawingMs || 0 });
    promptSession.terminal('stopped');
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
    formRecognitionEngine.analyze({ promptId:latest.active.target.promptId, generation:latest.generation, revision, target:latest.active.target, strokes:promptFormStrokes.slice(-96) });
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
  document.getElementById('prompt-skip')?.addEventListener('click', skipActivePrompt);
  document.getElementById('prompt-stop')?.addEventListener('click', stopActivePrompt);
  document.getElementById('prompt-stop-ack')?.addEventListener('click', stopActivePrompt);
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

function appendCoverageRow(container, labelText, valueText) {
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
  appendStatsTotal(container, 'Recorded variation samples', Number(stats.recognizedSamples || 0).toLocaleString());

  const coverageSection = createStatsSection('Coverage', 'Recorded distribution');
  const coverageGrid = createStatsElement('div', 'coverage-summary stats-overview-grid');
  const axes = CoverageAnalysis.shapeAxisCoverage(stats);
  const rotations = CoverageAnalysis.shapeRotationCoverage(stats);
  const rotationAggregate = aggregateRotationCoverage(rotations);
  const joint = CoverageAnalysis.shapeJointCoverage(stats);

  appendCoverageRow(coverageGrid, 'Size span fill', coverageText(axes.size, 'bins'));
  appendCoverageRow(coverageGrid, 'Proportion span fill', coverageText(axes.proportion, 'bins'));
  if (rotationAggregate.possible > 0) {
    appendCoverageRow(coverageGrid, 'Rotation coverage', coverageText(rotationAggregate, 'bins'));
  } else if (stats.rotation && stats.rotation.undefined > 0) {
    appendCoverageRow(coverageGrid, 'Rotation coverage', 'Undefined for round samples');
  } else {
    appendCoverageRow(coverageGrid, 'Rotation coverage', 'No defined samples');
  }
  appendCoverageRow(
    coverageGrid,
    'Joint variation space',
    `${formatCoveragePercent(joint.percent)} · ${Number(joint.occupied || 0).toLocaleString()} / ${Number(joint.possible || 0).toLocaleString()} cells`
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
function performResetDomain(domain) {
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
    const results = [shapeCountsStore.resetAll(), practiceStats.resetAll(), strokeDirectionStats.resetAll(), shapeVariationStats.resetAll(), shapeRelationshipStats.resetAll(), promptStats.reset(), formPracticeStats.reset()];
    result = results.find(r => !resetResultOk(r)) || {ok:true};
    if (resetResultOk(result)) result = historyStats.resetAll(currentTelemetrySnapshot());
    if (resetResultOk(result) && promptSession.snapshot().state === 'active') rebaseActivePromptEvidence(true, true);
  }
  if (resetResultOk(result) && !['history','relationships','prompts','forms','all-telemetry'].includes(domain)) {
    const historyResult = historyStats.resetDomain(domain, currentTelemetrySnapshot());
    if (!resetResultOk(historyResult)) result = historyResult;
  }
  if (resetResultOk(result)) {
    updateShapeHUD(); updatePracticeHUD();
    statsDrawerState.resetMessage = domain === 'all-telemetry' ? 'All counters and telemetry reset. Drawing preserved.' : 'Reset complete.';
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

function renderSettingsView(container) {
  if(statsDrawerState.resetMessage)container.appendChild(createStatsElement('div','settings-message',statsDrawerState.resetMessage));
  let section=createStatsSection('Primitive counts','Independent lifetime counters');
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

function toWorld(clientX, clientY) {
  return {
    x: (clientX - cameraX) / scale,
    y: (clientY - cameraY) / scale
  };
}

function viewportWorldBounds(cameraStateX, cameraStateY, cameraScale, paddingCss = VIEWPORT_QUERY_PADDING_CSS_PX) {
  return ViewportMath.worldBounds(
    cameraStateX, cameraStateY, cameraScale,
    window.innerWidth, window.innerHeight, paddingCss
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
    gestureStartMs: performance.now()
  };
}

function acceptedClientPoint(point, clientX, clientY) {
  if (Number.isFinite(clientX) && Number.isFinite(clientY)) return { x: clientX, y: clientY };
  // Future-safe fallback for internal callers that only supply world coords.
  return { x: point.x * scale + cameraX, y: point.y * scale + cameraY };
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

function renderFullScene() {
  fullRedrawFrame = null;
  const renderStartedAt = performance.now();

  ctx.save();
  ctx.setTransform(devicePixelRatioValue, 0, 0, devicePixelRatioValue, 0, 0);
  ctx.fillStyle = canvasBackgroundColor();
  ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
  ctx.restore();

  const worldViewport = viewportWorldBounds(committedCameraX, committedCameraY, committedScale);
  const query = spatialGrid.query(worldViewport, strokes);

  ctx.save();
  ctx.setTransform(
    devicePixelRatioValue * committedScale,
    0,
    0,
    devicePixelRatioValue * committedScale,
    devicePixelRatioValue * committedCameraX,
    devicePixelRatioValue * committedCameraY
  );
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (query.mode === 'all') {
    for (let i = 0; i < strokes.length; i++) {
      const stroke = strokes[i];
      if (stroke === currentStroke) continue;
      drawStrokePath(ctx, stroke);
    }
  } else if (query.mode === 'linear') {
    for (let i = 0; i < strokes.length; i++) {
      const stroke = strokes[i];
      if (stroke === currentStroke) continue;
      if (strokeIntersects(stroke, worldViewport)) drawStrokePath(ctx, stroke);
    }
  } else {
    const ids = query.ids;
    for (let i = 0; i < ids.length; i++) drawStrokePath(ctx, strokes[ids[i]]);
  }

  // Active strokes are intentionally not inserted into the spatial grid until
  // completion, so an exact redraw during capture paints it separately.
  if (currentStroke && strokeIntersects(currentStroke, worldViewport)) drawStrokePath(ctx, currentStroke);
  ctx.restore();

  canvasViewIsValid = true;
  const renderEndedAt = performance.now();
  lastExactRenderMs = Math.max(0, renderEndedAt - renderStartedAt);
  recentExactRenderMsEMA = recentExactRenderMsEMA === 0
    ? lastExactRenderMs
    : recentExactRenderMsEMA * 0.8 + lastExactRenderMs * 0.2;
  lastExactCommitTime = renderEndedAt;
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
  return cameraX === committedCameraX && cameraY === committedCameraY && scale === committedScale;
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
    cameraX, cameraY, scale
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
  committedCameraX = cameraX;
  committedCameraY = cameraY;
  committedScale = scale;

  if (force || changed || !canvasViewIsValid) renderFullScene();
}

function adaptiveExactCommitIntervalMs() {
  const costBased = recentExactRenderMsEMA * PAN_RENDER_COST_MULTIPLIER;
  return Math.max(PAN_MIN_EXACT_COMMIT_MS, Math.min(PAN_MAX_EXACT_COMMIT_MS, costBased || PAN_MIN_EXACT_COMMIT_MS));
}

function previewMetrics() {
  const matrix = ViewportMath.previewMatrix(
    committedCameraX, committedCameraY, committedScale,
    cameraX, cameraY, scale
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
  ctx.setTransform(
    devicePixelRatioValue * scale,
    0,
    0,
    devicePixelRatioValue * scale,
    devicePixelRatioValue * cameraX,
    devicePixelRatioValue * cameraY
  );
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
  if (backingChanged || cssSizeChanged || !canvasViewIsValid) scheduleFullRedraw();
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
  const radius = (brushSize / 2) * scale;
  const outerSize = Math.max(12, radius + 6) * 2;
  customCursor.style.width = `${outerSize}px`;
  customCursor.style.height = `${outerSize}px`;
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
      for (const angleDeg of cornerAnalysis.anglesDeg || []) promptCornerCandidates.push({ angleDeg });
      if (promptCornerCandidates.length > 32) promptCornerCandidates.splice(0, promptCornerCandidates.length - 32);
      const livePrompt = promptSession.snapshot();
      const target = livePrompt.active && livePrompt.active.target;
      if (target && ['form','formComposition'].includes(target.family)) {
        const cssCoords = promptStrokeRawCoords.map(value => value * captureScale);
        const formStrokeBase = { id: recognitionMeta ? recognitionMeta.id : recognitionStrokeId, coords: cssCoords, scale: captureScale, sequence: ++promptFormStrokeSequence, endedAtMs: Date.now() };
        if (typeof FormAttemptMatcher !== 'undefined' && FormAttemptMatcher && typeof FormAttemptMatcher.boundsOfStroke === 'function') formStrokeBase.bounds = FormAttemptMatcher.boundsOfStroke(formStrokeBase);
        promptFormStrokes.push(formStrokeBase);
        if (promptFormStrokes.length > 96) promptFormStrokes.splice(0, promptFormStrokes.length - 96);
        queueFormPromptAnalysis();
      }
      updatePromptApproximation();
      if (target && target.family === 'direction' && PromptMatcher.matchDirection(target, directionAnalysis.runs)) {
        completeActivePrompt({ source: 'direction' });
      } else if (target && target.family === 'corner' && PromptMatcher.matchCorner(target, cornerAnalysis.anglesDeg)) {
        completeActivePrompt({ source: 'corner' });
      }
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

inputSurface.addEventListener('wheel', (e) => {
  e.preventDefault();
  const zoomFactor = 1.1;
  const oldScale = scale;
  const proposedScale = e.deltaY > 0 ? oldScale / zoomFactor : oldScale * zoomFactor;
  if (!Number.isFinite(proposedScale) || proposedScale <= 1e-12) return;

  const zoomed = ViewportMath.zoomAroundPoint(cameraX, cameraY, oldScale, proposedScale, e.clientX, e.clientY);
  if (!zoomed) return;
  cameraX = zoomed.cameraX;
  cameraY = zoomed.cameraY;
  scale = zoomed.scale;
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

inputSurface.addEventListener('mousedown', (e) => {
  if (e.button === 1) {
    isPanning = true;
    document.body.classList.add('is-panning');
    e.preventDefault();
  } else if (e.button === 0 && !isDrawing) {
    beginStroke(e.clientX, e.clientY);
  }

  lastMouseX = e.clientX;
  lastMouseY = e.clientY;
});

window.addEventListener('mousemove', (e) => {
  if (isPanning) {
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
  } else if (isDrawing && currentStroke) {
    appendStrokePoint(toWorld(e.clientX, e.clientY), false, e.clientX, e.clientY);
  }

  if (customCursor) {
    customCursor.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate3d(-50%, -50%, 0)`;
  }

  lastMouseX = e.clientX;
  lastMouseY = e.clientY;
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 1) {
    isPanning = false;
    document.body.classList.remove('is-panning');
    if (cameraPreviewActive || !cameraStatesMatch()) commitCameraExactNow();
  } else if (e.button === 0 && isDrawing) {
    finishStroke(e.clientX, e.clientY);
  }
});

function isInteractiveKeyboardTarget(target) {
  if (!target || typeof target !== 'object') return false;
  const tag = typeof target.tagName === 'string' ? target.tagName.toUpperCase() : '';
  return tag === 'BUTTON' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || target.isContentEditable === true;
}

let isSpacePressed = false;
window.addEventListener('keydown', (e) => {
  if ((e.key === 'Escape' || e.code === 'Escape') && statsDrawerState.mode) {
    closeStatsDrawer();
    return;
  }
  if (e.code === 'Space' && !isSpacePressed) {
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
    showStorageWarning('Local storage full. Session will not auto-save. Use the Download button to export your work, or Clear Canvas to free drawing storage.');
  }
  console.error('Failed to auto-save session locally:', err);
  return false;
};

window.addEventListener('pagehide', () => { promptSession.commitVisible(); shapeCountsStore.flush(); practiceStats.flush(); strokeDirectionStats.flush(); shapeVariationStats.flush(); historyStats.flush(); shapeRelationshipStats.flush(); promptStats.flush(); formPracticeStats.flush(); promptSession.persist(); window.saveSession(); });
window.addEventListener('beforeunload', () => { promptSession.commitVisible(); shapeCountsStore.flush(); practiceStats.flush(); strokeDirectionStats.flush(); shapeVariationStats.flush(); historyStats.flush(); shapeRelationshipStats.flush(); promptStats.flush(); formPracticeStats.flush(); promptSession.persist(); window.saveSession(); });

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

document.getElementById('download-btn')?.addEventListener('click', (e) => {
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

  const dataUrl = offscreen.toDataURL('image/png');
  if (!e.ctrlKey) {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `art-trainer-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } else {
    offscreen.toBlob(async (blob) => {
      try {
        if (typeof window.showDirectoryPicker !== 'function') {
          alert(
            'Direct folder access is blocked by your browser when running offline (file://).\n\n' +
            'To save files:\n- Use a normal Click for standard downloads.\n' +
            '- OR run "node server.js" to unlock direct folder saving.'
          );
          return;
        }
        if (!window.dirHandle) window.dirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
        const filename = `art-trainer-${Date.now()}.png`;
        const fileHandle = await window.dirHandle.getFileHandle(filename, { create: true });
        const writable = await fileHandle.createWritable();
        await writable.write(blob);
        await writable.close();

        const btn = document.getElementById('download-btn');
        const originalColor = btn.style.color;
        btn.style.color = '#4ade80';
        setTimeout(() => { btn.style.color = originalColor; }, 1000);
      } catch (err) {
        console.error('Save failed or cancelled:', err);
      }
    });
  }
});

// --- Clear Canvas Logic ---

document.getElementById('clear-btn')?.addEventListener('click', () => {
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
    scheduleFullRedraw();
  }
  if (statsDrawerState.mode === 'relationships') renderStatsDrawer();
  if (promptCardOpen) renderPromptCard();
});
