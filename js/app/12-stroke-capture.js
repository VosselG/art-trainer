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
  if (Array.isArray(currentStroke.widths) && currentStroke.widths.length === currentStroke.coords.length / 2) {
    const simplified = StrokeOptimizer.simplifyRDPFlatWithWidths(
      currentStroke.coords, currentStroke.widths, toleranceWorld, currentStroke.width * VARIABLE_BRUSH_WIDTH_TOLERANCE_FRACTION
    );
    currentStroke.coords = simplified.coords;
    currentStroke.widths = simplified.widths;
    return;
  }
  currentStroke.coords = StrokeOptimizer.simplifyRDPFlat(currentStroke.coords, toleranceWorld);
}

