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

// Variable-width brush (Settings → Brush: Speed brush, Pen pressure). The widest line is the selected brush size; the thinnest is
// the Settings → Brush "Thinnest line" setting of it (PracticePreferences.getThinnestLine, default 25%, never below 1 px). WIDTH_TOLERANCE_FRACTION is how far a point's width may be from a straight
// ramp, as a fraction of the brush size, before simplification keeps the point.
// Speed brush: speeds are in screen pixels per millisecond; at or below SLOW the line is full size, at or above FAST it is thinnest.
// Smoothing: the speed is measured over the last SPEED_BRUSH_WINDOW_MS of drawing, the pressure is averaged with a time constant of
// PEN_PRESSURE_WINDOW_MS, and the width moves toward its target over VARIABLE_BRUSH_WIDTH_LAG_CSS_PX of screen distance, so the line
// is equally smooth at any zoom and however many points the mouse reports. Higher numbers are smoother and slower to react.
const VARIABLE_BRUSH_WIDTH_TOLERANCE_FRACTION = 0.1;
const SPEED_BRUSH_SLOW_CSS_PX_PER_MS = 0.15;
const SPEED_BRUSH_FAST_CSS_PX_PER_MS = 2.0;
const SPEED_BRUSH_WINDOW_MS = 150;
const PEN_PRESSURE_WINDOW_MS = 40;
const VARIABLE_BRUSH_WIDTH_LAG_CSS_PX = 60;
// Settling after release: the finished stroke is smoothed (each point is averaged with the line within SETTLE_PATH_CSS_PX for the path and
// SETTLE_WIDTH_CSS_PX for the width, each side, in screen pixels) and the screen eases from the line as drawn to the smooth one over
// SETTLE_MS. With more than SETTLE_MAX_STROKES strokes on the canvas the line is simply replaced, because every frame is a full redraw.
const VARIABLE_BRUSH_SETTLE_PATH_CSS_PX = 10;
const VARIABLE_BRUSH_SETTLE_WIDTH_CSS_PX = 80;
const VARIABLE_BRUSH_SETTLE_MS = 250;
const VARIABLE_BRUSH_SETTLE_MAX_STROKES = 1500;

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

