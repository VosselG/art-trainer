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

// Keep this key EXACTLY unchanged. Existing lifetime Triangle / Square / Circle
// counts live in browser storage and survive replacing the application files.
let shapeCounts;
try {
  shapeCounts = JSON.parse(localStorage.getItem('art-trainer-shape-counts'));
} catch (e) {
  console.warn('Failed to parse saved shape counts; starting HUD at zero.', e);
}
if (!shapeCounts || typeof shapeCounts !== 'object') {
  shapeCounts = { Triangle: 0, Square: 0, Circle: 0 };
}
for (const name of ['Triangle', 'Square', 'Circle']) {
  if (!Number.isFinite(shapeCounts[name])) shapeCounts[name] = 0;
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
          { scale: stroke.scale || 1 }
        );

        if (singleResult && singleResult.name) {
          onResults([{ name: singleResult.name, score: singleResult.score }]);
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

const recognitionEngine = createRecognitionEngine((results) => {
  for (const result of results) {
    if (shapeCounts[result.name] === undefined) continue;
    shapeCounts[result.name]++;
    try {
      localStorage.setItem('art-trainer-shape-counts', JSON.stringify(shapeCounts));
    } catch (e) {
      console.warn('LocalStorage quota exceeded for shape counts.', e);
    }
    updateShapeHUD();
    flashHUDItem(result.name);
  }
});

// --- Shape HUD Logic ---

function updateShapeHUD() {
  const tEl = document.getElementById('count-triangle');
  const sEl = document.getElementById('count-square');
  const cEl = document.getElementById('count-circle');
  if (tEl) tEl.innerText = shapeCounts.Triangle;
  if (sEl) sEl.innerText = shapeCounts.Square;
  if (cEl) cEl.innerText = shapeCounts.Circle;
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
  if (strokeEl) strokeEl.innerText = formatLifetimeStrokeCount(practiceStats.getStrokeCount());
  if (distanceEl) distanceEl.innerText = formatStrokeDistance(practiceStats.getStrokeDistanceCssPx());
}

function flashHUDItem(shapeName) {
  const el = document.getElementById(`count-${shapeName.toLowerCase()}`);
  if (el && el.parentElement) {
    el.parentElement.classList.remove('hud-flash');
    void el.parentElement.offsetWidth;
    el.parentElement.classList.add('hud-flash');
  }
}

window.addEventListener('DOMContentLoaded', () => { updateShapeHUD(); updatePracticeHUD(); });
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
    bbox: { ...activeRecognitionMeta.bbox }
  };
}

function beginPracticeStroke(clientX, clientY) {
  activePracticeStroke = {
    previousClientX: Number.isFinite(clientX) ? clientX : null,
    previousClientY: Number.isFinite(clientY) ? clientY : null,
    pathDistanceCssPx: 0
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
  activePracticeStroke.previousClientX = client.x;
  activePracticeStroke.previousClientY = client.y;
}

function syncPracticeInputPosition(clientX, clientY) {
  if (!activePracticeStroke || !Number.isFinite(clientX) || !Number.isFinite(clientY)) return;
  activePracticeStroke.previousClientX = clientX;
  activePracticeStroke.previousClientY = clientY;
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

  const recognitionMeta = recognitionMetaSnapshot();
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
  const completedPracticeDistance = activePracticeStroke ? activePracticeStroke.pathDistanceCssPx : 0;
  if (Number.isFinite(completedPracticeDistance) && completedPracticeDistance > 0) {
    if (practiceStats.recordStroke({ distanceCssPx: completedPracticeDistance })) updatePracticeHUD();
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

let isSpacePressed = false;
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !isSpacePressed) {
    e.preventDefault();
    isSpacePressed = true;
    if (!isPanning && !isDrawing) beginStroke(lastMouseX, lastMouseY);
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') {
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
  practiceStats.flush();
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

window.addEventListener('pagehide', () => { practiceStats.flush(); window.saveSession(); });
window.addEventListener('beforeunload', () => { practiceStats.flush(); window.saveSession(); });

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
  practiceStats.flush();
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
});
