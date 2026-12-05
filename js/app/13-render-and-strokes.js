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

// One piece of a variable-width line: a round dot at each end (radius half the width there) and the quad joining them.
// The dots and the quad are filled separately so the winding of one can never cancel the other.
function fillTaperedSegment(targetCtx, x0, y0, w0, x1, y1, w1) {
  const r0 = w0 / 2;
  const r1 = w1 / 2;
  targetCtx.beginPath();
  targetCtx.arc(x0, y0, r0, 0, Math.PI * 2);
  targetCtx.moveTo(x1 + r1, y1);
  targetCtx.arc(x1, y1, r1, 0, Math.PI * 2);
  targetCtx.fill();
  const dx = x1 - x0;
  const dy = y1 - y0;
  const length = Math.sqrt(dx * dx + dy * dy);
  if (length <= 1e-9) return;
  const nx = -dy / length;
  const ny = dx / length;
  targetCtx.beginPath();
  targetCtx.moveTo(x0 + nx * r0, y0 + ny * r0);
  targetCtx.lineTo(x1 + nx * r1, y1 + ny * r1);
  targetCtx.lineTo(x1 - nx * r1, y1 - ny * r1);
  targetCtx.lineTo(x0 - nx * r0, y0 - ny * r0);
  targetCtx.closePath();
  targetCtx.fill();
}

// A finished speed or pressure stroke settles: for VARIABLE_BRUSH_SETTLE_MS the screen shows a blend from the line as it was drawn to the
// smooth line that was saved, on the app's ease-out quart curve (`zoomEase`, js/app/17-view-controls.js, the same curve as the zoom reset).
// Only the screen changes: the saved stroke is already final, so Save as PNG, autosave and the spatial grid never see the blend.
let strokeSettle = null; // { stroke, index, from, to, view, startMs, frame, building } while a stroke is settling
// Every stroke but the settling one, painted once when a settle starts and copied in under the easing stroke on every frame. The settling stroke
// is the newest, so it is on top of everything else and this is exact. Kept between settles; resized only when the canvas size changes.
let strokeSettleBackdrop = null;

function startStrokeSettle(stroke, index, from, to) {
  endStrokeSettle(false);
  // The backdrop is exact only against a valid exact frame at the live camera; otherwise just show the saved line.
  if (!canvasViewIsValid || cameraPreviewActive || !cameraStatesMatch()) {
    scheduleFullRedraw();
    return;
  }
  strokeSettle = {
    stroke,
    index,
    from,
    to,
    view: { ...stroke, coords: from.coords.slice(), widths: from.widths.slice() },
    startMs: performance.now(),
    frame: null,
    building: true
  };
  // Paint everything but this stroke once (drawStrokePath skips it while building) and keep a copy, then show the stroke as drawn on top of it.
  cancelFullRedraw();
  renderFullScene();
  strokeSettle.building = false;
  if (!strokeSettleBackdrop) strokeSettleBackdrop = document.createElement('canvas');
  if (strokeSettleBackdrop.width !== canvas.width || strokeSettleBackdrop.height !== canvas.height) {
    strokeSettleBackdrop.width = canvas.width;
    strokeSettleBackdrop.height = canvas.height;
  }
  const backdropCtx = strokeSettleBackdrop.getContext('2d');
  backdropCtx.globalCompositeOperation = 'copy';
  backdropCtx.drawImage(canvas, 0, 0);
  paintStrokeSettleFrame(strokeSettle.view);
  strokeSettle.frame = requestAnimationFrame(strokeSettleStep);
}

// One frame of a settle: the backdrop copied in, then `stroke` drawn on top at the live camera.
function paintStrokeSettleFrame(stroke) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'copy';
  ctx.drawImage(strokeSettleBackdrop, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.setTransform(...cameraCanvasTransform(committedCameraX, committedCameraY, committedScale, committedCameraAngle, devicePixelRatioValue));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  drawStrokePath(ctx, stroke);
  ctx.restore();
}

// Stops a settle; with redraw on, the saved line is drawn at once (on the next frame).
function endStrokeSettle(redraw) {
  if (!strokeSettle) return;
  if (strokeSettle.frame !== null) cancelAnimationFrame(strokeSettle.frame);
  strokeSettle = null;
  if (redraw) scheduleFullRedraw();
}

function strokeSettleStep(now) {
  const s = strokeSettle;
  if (!s) return;
  s.frame = null;
  // Anything else going on (a new stroke, a pan or zoom, a data operation, Clear Canvas): stop, and let the saved line be drawn.
  if (strokes[s.index] !== s.stroke || isDrawing || isPanning || dataOperationInProgress || cameraPreviewActive || !cameraStatesMatch() || !canvasViewIsValid) {
    endStrokeSettle(true);
    return;
  }
  const t = Math.min(1, Math.max(0, (now - s.startMs) / VARIABLE_BRUSH_SETTLE_MS));
  if (t >= 1) {
    // The last frame is the saved line itself, over the same backdrop.
    strokeSettle = null;
    paintStrokeSettleFrame(s.stroke);
    return;
  }
  const e = zoomEase(t);
  for (let i = 0; i < s.from.coords.length; i++) s.view.coords[i] = s.from.coords[i] + (s.to.coords[i] - s.from.coords[i]) * e;
  for (let i = 0; i < s.from.widths.length; i++) s.view.widths[i] = s.from.widths[i] + (s.to.widths[i] - s.from.widths[i]) * e;
  paintStrokeSettleFrame(s.view);
  s.frame = requestAnimationFrame(strokeSettleStep);
}

function drawStrokePath(targetCtx, stroke) {
  if (strokeSettle && stroke === strokeSettle.stroke && targetCtx === ctx) {
    if (strokeSettle.building) return; // the backdrop is every stroke but this one
    stroke = strokeSettle.view;
  }
  if (!stroke || !Array.isArray(stroke.coords) || stroke.coords.length < 4) return;
  const coords = stroke.coords;
  if (Array.isArray(stroke.widths) && stroke.widths.length === coords.length / 2) {
    targetCtx.fillStyle = stroke.color;
    for (let i = 0; i + 3 < coords.length; i += 2) {
      fillTaperedSegment(targetCtx, coords[i], coords[i + 1], stroke.widths[i / 2], coords[i + 2], coords[i + 3], stroke.widths[i / 2 + 1]);
    }
    return;
  }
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
  if (typeof schedulePerspectiveRedraw === 'function') schedulePerspectiveRedraw();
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
  if (typeof schedulePerspectiveRedraw === 'function') schedulePerspectiveRedraw();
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

function drawIncrementalSegment(stroke, startX, startY, endX, endY, startWidth, endWidth) {
  // Incremental painting is valid only against an exact frame at the live
  // camera. beginStroke() forces this condition after camera previews.
  if (!canvasViewIsValid || cameraPreviewActive || !cameraStatesMatch()) return;

  ctx.save();
  ctx.setTransform(...cameraCanvasTransform(cameraX, cameraY, scale, cameraAngle, devicePixelRatioValue));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (Number.isFinite(startWidth) && Number.isFinite(endWidth)) {
    ctx.fillStyle = stroke.color;
    fillTaperedSegment(ctx, startX, startY, startWidth, endX, endY, endWidth);
    ctx.restore();
    return;
  }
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
  if (typeof schedulePerspectiveRedraw === 'function') schedulePerspectiveRedraw();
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

// Variable-width brush state for the stroke being drawn.
// currentPenPressure is the pen's pressure (0 to 1) at the latest pen event while a stroke is being drawn, or null when the stroke is not a pen stroke;
// 16-input-pointer.js sets it, and finishStroke clears it.
let currentPenPressure = null;
let brushSpeedOn = false;
let brushPressureOn = false;
let brushSpeedDistance = 0;      // screen px, decayed total over the speed window
let brushSpeedTime = 0;          // ms, decayed total over the speed window
let brushSmoothedPressure = 1;   // 0 to 1
let brushSmoothedThickness = 1;  // 0 to 1, what the width has reached so far
let brushLastTimeMs = 0;

// The thinnest width of a variable-width line of this brush size.
function variableBrushMinWidth(brushSize) {
  const percent = typeof practicePreferences !== 'undefined' && practicePreferences ? practicePreferences.getThinnestLine() : 25;
  return Math.min(brushSize, Math.max(1, brushSize * percent / 100));
}

// The width of the next point of a variable-width stroke. `segmentCssPx` is the screen distance from the previous accepted point.
// The release point (force) keeps the width the line already had.
// `timeMs` (optional) is the time the pointer was at this point, in performance.now() terms (the event's own timeStamp); without it the time now is used.
// thickness runs from 0 (thinnest) to 1 (the selected size); speed and pressure each lower it, and they multiply.
function nextBrushWidth(stroke, segmentCssPx, force, timeMs) {
  const now = Math.max(brushLastTimeMs, Number.isFinite(timeMs) ? timeMs : performance.now());
  const elapsedMs = now - brushLastTimeMs;
  brushLastTimeMs = now;
  const previousWidth = stroke.widths[stroke.widths.length - 1];
  if (force) return previousWidth;
  let target = 1;
  if (brushSpeedOn) {
    // Speed over the last SPEED_BRUSH_WINDOW_MS: old distance and time fade out together, so one odd sample cannot swing it.
    const keep = Math.exp(-elapsedMs / SPEED_BRUSH_WINDOW_MS);
    brushSpeedDistance = brushSpeedDistance * keep + segmentCssPx;
    brushSpeedTime = brushSpeedTime * keep + elapsedMs;
    const speed = brushSpeedDistance / Math.max(1, brushSpeedTime);
    const t = Math.min(1, Math.max(0, (speed - SPEED_BRUSH_SLOW_CSS_PX_PER_MS) / (SPEED_BRUSH_FAST_CSS_PX_PER_MS - SPEED_BRUSH_SLOW_CSS_PX_PER_MS)));
    target *= 1 - t;
  }
  if (brushPressureOn && currentPenPressure !== null && currentPenPressure > 0) {
    brushSmoothedPressure += (Math.min(1, currentPenPressure) - brushSmoothedPressure) * (1 - Math.exp(-elapsedMs / PEN_PRESSURE_WINDOW_MS));
    target *= brushSmoothedPressure;
  }
  // The width follows its target over a distance on screen, not a step per sample.
  brushSmoothedThickness += (target - brushSmoothedThickness) * (1 - Math.exp(-segmentCssPx / VARIABLE_BRUSH_WIDTH_LAG_CSS_PX));
  const minWidth = variableBrushMinWidth(stroke.width);
  return Math.round((minWidth + (stroke.width - minWidth) * brushSmoothedThickness) * 100) / 100;
}

function beginStroke(clientX, clientY) {
  if (isDrawing || isPanning) return;
  endStrokeSettle(true);

  // Never paint incrementally into a temporarily transformed bitmap.
  if (cameraPreviewActive || !cameraStatesMatch() || !canvasViewIsValid) commitCameraExactNow(true);

  isDrawing = true;
  if (typeof cancelStrokeRipple === 'function') cancelStrokeRipple();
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
  const wantSpeed = typeof practicePreferences !== 'undefined' && !!practicePreferences && practicePreferences.getSpeedBrush();
  const wantPressure = typeof practicePreferences !== 'undefined' && !!practicePreferences && practicePreferences.getPenPressure() && currentPenPressure !== null;
  brushSpeedOn = wantSpeed;
  brushPressureOn = wantPressure;
  if (wantSpeed || wantPressure) {
    // The speed starts as if from rest (the window holds only time, no distance), so a stroke starts at the full size.
    brushSpeedDistance = 0;
    brushSpeedTime = SPEED_BRUSH_WINDOW_MS;
    brushSmoothedPressure = (wantPressure && currentPenPressure > 0) ? Math.min(1, currentPenPressure) : 1;
    brushSmoothedThickness = brushSmoothedPressure;
    brushLastTimeMs = performance.now();
    const minWidth = variableBrushMinWidth(brushSize);
    currentStroke.widths = [Math.round((minWidth + (brushSize - minWidth) * brushSmoothedPressure) * 100) / 100];
  }
  strokes.push(currentStroke);
  currentStrokeIndex = strokes.length - 1;
  activeRecognitionMeta = createRecognitionMeta(firstPoint.x, firstPoint.y);
  beginPracticeStroke(clientX, clientY);
}

function appendStrokePoint(point, force = false, clientX = null, clientY = null, timeMs = null) {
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
  let segmentStartWidth;
  let segmentEndWidth;
  if (currentStroke.widths) {
    segmentStartWidth = currentStroke.widths[currentStroke.widths.length - 1];
    segmentEndWidth = nextBrushWidth(currentStroke, Math.sqrt(dx * dx + dy * dy) * scale, force, timeMs);
    currentStroke.widths.push(segmentEndWidth);
  }
  recordAcceptedPracticePoint(point, clientX, clientY, force);
  const radius = currentStroke.width / 2;
  currentStroke.minX = Math.min(currentStroke.minX, point.x - radius);
  currentStroke.minY = Math.min(currentStroke.minY, point.y - radius);
  currentStroke.maxX = Math.max(currentStroke.maxX, point.x + radius);
  currentStroke.maxY = Math.max(currentStroke.maxY, point.y + radius);
  updateRecognitionBBox(point.x, point.y);
  drawIncrementalSegment(currentStroke, previousX, previousY, point.x, point.y, segmentStartWidth, segmentEndWidth);
  hasUnsavedChanges = true;
  return true;
}

function finishStroke(clientX, clientY) {
  if (!isDrawing || !currentStroke) return;
  lastStrokeReleasePoint = (Number.isFinite(clientX) && Number.isFinite(clientY)) ? { x: clientX, y: clientY } : null;

  // Preserve the true release endpoint even when closer than the live sample threshold.
  if (Number.isFinite(clientX) && Number.isFinite(clientY)) appendStrokePoint(toWorld(clientX, clientY), true, clientX, clientY);

  currentPenPressure = null;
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

  // A speed or pressure stroke settles after release: smooth the dense line you drew (recognition above has already read it as drawn), then
  // simplify the smooth line. The line as drawn stays on screen and eases into the smooth one (startStrokeSettle, below).
  const settleStroke = currentStroke;
  const settleIndex = currentStrokeIndex;
  let settleFrom = null;
  let settleTo = null;
  if (Array.isArray(currentStroke.widths) && currentStroke.widths.length === currentStroke.coords.length / 2 && currentStroke.coords.length >= 8) {
    const settleScale = Number.isFinite(captureScale) && captureScale > 1e-9 ? captureScale : 1;
    settleFrom = { coords: currentStroke.coords, widths: currentStroke.widths };
    settleTo = StrokeOptimizer.smoothVariableStroke(
      currentStroke.coords, currentStroke.widths,
      VARIABLE_BRUSH_SETTLE_PATH_CSS_PX / settleScale, VARIABLE_BRUSH_SETTLE_WIDTH_CSS_PX / settleScale
    );
    currentStroke.coords = settleTo.coords;
    currentStroke.widths = settleTo.widths;
  }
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
    })) {
      const lockedBefore = !!(practicePreferences && practicePreferences.getLock());
      if (practicePreferences && practicePreferences.addRuleStroke()) {
        updateRuleLine();
        // When this stroke reached the lock's goal, the lock has just lifted: unmark the frozen controls and show the goal notice.
        if (lockedBefore && !practicePreferences.getLock()) {
          if (typeof syncLockControls === 'function') syncLockControls();
          if (typeof announceRuleDone === 'function') announceRuleDone();
        }
      }
      if (typeof recordPerspectiveStroke === 'function') recordPerspectiveStroke();
    }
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
  if (settleFrom && settleTo) startStrokeSettle(settleStroke, settleIndex, settleFrom, settleTo);
  scheduleAutosaveAfterCompletedStroke();
}

brushSizeInput.addEventListener('input', () => {
  updateBrushSizeReadout();
  updateCursorSize();
  if (practicePreferences) practicePreferences.setBrushSize(parseInt(brushSizeInput.value, 10));
});

const toolGroup = document.querySelector('.tool-group');
function updateBrushSizeReadout() {
  const v = parseInt(brushSizeInput.value, 10);
  const min = Number(brushSizeInput.min);
  const max = Number(brushSizeInput.max);
  toolGroup.querySelectorAll('.size-number').forEach((el) => { el.textContent = String(v); });
  toolGroup.style.setProperty('--size-fill', `${((v - min) / (max - min)) * 100}%`);
}
// Restore the brush size from the last session (saved in the practice preferences). Setting .value does not fire 'input', so nothing is written back.
if (practicePreferences) {
  const savedBrushSize = practicePreferences.getBrushSize();
  if (savedBrushSize >= Number(brushSizeInput.min) && savedBrushSize <= Number(brushSizeInput.max)) brushSizeInput.value = String(savedBrushSize);
}
updateBrushSizeReadout();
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

// Receding panels: a panel rests thin or dimmed while the mouse is away and opens when the mouse is near it.
// Nothing opens during a stroke or a pan. The look of each panel at rest is in the CSS (search for "Receding");
// the rules are written down in docs/DESIGN_LANGUAGE.md, "Panels at rest".
const PANEL_NEAR_CSS_PX = 48;
const brushPanel = document.querySelector('.toolbar');
const promptCardPanel = document.getElementById('prompt-card');
const commandBarPanel = document.getElementById('command-bar'); // the slim bar at top centre; it grows in height (css/hud.css)
// The bottom box (#shape-hud) holds the perspective section (js/app/26-perspective-guides.js). On a window 679px high or less
// it rests even with the Interface setting off, so it cannot cover the prompt card (the same height as in docs/DESIGN_LANGUAGE.md, section 9).
const shapeHudPanel = document.getElementById('shape-hud');
const perspectivePanel = document.getElementById('perspective-panel'); // a section of the box; js/app/26-perspective-guides.js reads it
const boxShortQuery = window.matchMedia('(max-height: 679px)');
const recedingPanels = [brushPanel, document.getElementById('download-btn'), document.getElementById('clear-btn'),
  shapeHudPanel, promptCardPanel, commandBarPanel,
  document.getElementById('zoom-indicator'), document.getElementById('rotation-reset-btn')].filter(Boolean);
let brushPanelDragging = false, recedingPointer = null;
// A bar's full width is --panel-open-width, which can be a min() that JavaScript cannot read as pixels.
// So a hidden probe (one per panel, made on first use) is measured instead.
const panelOpenWidthProbes = new Map();
function panelOpenWidth(panel) {
  let probe = panelOpenWidthProbes.get(panel);
  if (!probe) {
    probe = document.createElement('span');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:absolute; visibility:hidden; pointer-events:none; height:0;';
    probe.style.setProperty('width', 'var(--panel-open-width)', 'important');
    panel.appendChild(probe);
    panelOpenWidthProbes.set(panel, probe);
  }
  return probe.offsetWidth;
}
function panelOpenRect(panel) {
  const rect = panel.getBoundingClientRect();
  // At rest the bars are 12px wide, so the near zone uses each panel's full open width. The brush panel reads its own variable.
  // Save and Clear grow to the right (left edge fixed); the HUD and the prompt card grow to the left (right edge fixed).
  // The zoom readout and the rotation reset keep their own box.
  if (panel === brushPanel) {
    const right = rect.left + (parseFloat(getComputedStyle(panel).getPropertyValue('--brush-panel-width')) || 48);
    return { left: rect.left, top: rect.top, right, bottom: rect.bottom };
  }
  if (panel.id === 'download-btn' || panel.id === 'clear-btn') {
    return { left: rect.left, top: rect.top, right: rect.left + panelOpenWidth(panel), bottom: rect.bottom };
  }
  if (panel === commandBarPanel) {
    // The command bar grows downward: its near zone is the open height, not the 12px bar.
    const openHeight = parseFloat(getComputedStyle(panel).getPropertyValue('--cmd-bar-height')) || 48;
    return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.top + openHeight };
  }
  if (panel === shapeHudPanel || panel === promptCardPanel) {
    return { left: rect.right - panelOpenWidth(panel), top: rect.top, right: rect.right, bottom: rect.bottom };
  }
  return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
}
function pointerWithin(rect, margin) {
  const p = recedingPointer;
  return !!p && p.x >= rect.left - margin && p.x <= rect.right + margin && p.y >= rect.top - margin && p.y <= rect.bottom + margin;
}
function updateRecedingPanels() {
  const busy = isDrawing || isPanning;
  // With the Settings → Interface setting off (the default), every panel counts as open.
  const recede = typeof practicePreferences !== 'undefined' && !!practicePreferences && practicePreferences.getPanelsRecede();
  for (const panel of recedingPanels) {
    const dragging = panel === brushPanel && brushPanelDragging;
    const boxRests = panel === shapeHudPanel && boxShortQuery.matches;
    // A prompt that is running with the Trace guide off keeps its card fully open (renderPromptCard sets has-active-prompt and trace-guide-on).
    const cardStaysOpen = panel === promptCardPanel && panel.classList.contains('has-active-prompt') && !panel.classList.contains('trace-guide-on');
    let near = false, inside = false;
    // With the setting off only the brush panel needs its rect (to hide the cursor ring over it); the others are always open.
    if (!busy && !panel.hidden && recedingPointer && (recede || boxRests || panel === brushPanel)) {
      const rect = panelOpenRect(panel);
      near = pointerWithin(rect, PANEL_NEAR_CSS_PX);
      inside = near && pointerWithin(rect, 0);
    }
    panel.classList.toggle('is-expanded', !(recede || boxRests) || dragging || near || cardStaysOpen);
    if (panel === brushPanel) customCursor?.classList.toggle('is-over-brush-panel', dragging || inside);
  }
}
window.addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') recedingPointer = { x:e.clientX, y:e.clientY }; updateRecedingPanels(); });
document.documentElement.addEventListener('mouseleave', () => { recedingPointer = null; updateRecedingPanels(); });
brushSizeInput.addEventListener('pointerdown', () => { brushPanelDragging = true; updateRecedingPanels(); });
// A stroke or a pan starts and ends without the mouse moving, so look again once the other handlers have run.
window.addEventListener('pointerdown', () => { setTimeout(updateRecedingPanels, 0); });
window.addEventListener('pointerup', () => { brushPanelDragging = false; setTimeout(updateRecedingPanels, 0); });
window.addEventListener('pointercancel', () => { brushPanelDragging = false; setTimeout(updateRecedingPanels, 0); });
boxShortQuery.addEventListener('change', updateRecedingPanels);
updateRecedingPanels();

inputSurface.addEventListener('contextmenu', e => e.preventDefault());

