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
  // A Space press starts dragging at once; right and middle presses wait for the threshold.
  if (!press.spaceDrag && Math.hypot(e.clientX - press.x, e.clientY - press.y) < PAN_DRAG_THRESHOLD_PX) return false;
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

// Ends the pan press completely, even when no pointerup told us the button was released.
function dropPanPress() {
  if (!panPress) return;
  endPanDrag();            // clears isPanning/is-panning and does the exact commit (it is a no-op unless dragging)
  panPress = null;
  releaseInputPointer(inputPointerId);
  if (!isDrawing) inputPointerId = null;
}

// PointerEvent.buttons bits: 1 = primary/tip, 2 = secondary/barrel, 4 = middle.
function buttonMask(button) { return button === 0 ? 1 : button === 2 ? 2 : button === 1 ? 4 : 0; }

window.addEventListener('blur', () => {
  // A blurred window stops receiving pointerup, so close any live gesture here.
  abandonActiveDrag();
});

// Zooms by zoomFactor (>1 zooms in, <1 zooms out) around the screen point (zoomX, zoomY).
function zoomByFactorAt(zoomFactor, zoomX, zoomY) {
  const oldScale = scale;
  const proposedScale = ViewZoom.clampScale(oldScale * zoomFactor);
  if (!Number.isFinite(proposedScale) || proposedScale <= 1e-12 || proposedScale === oldScale) return;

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
}

inputSurface.addEventListener('wheel', (e) => {
  e.preventDefault();
  if(dataOperationInProgress)return;
  const zoomFactor = e.deltaY > 0 ? 1 / 1.1 : 1.1;

  // The locked pointer's coordinates are frozen, so zoom around the centre
  // where the glide indicator is drawn.
  const zoomX = glide.active && glide.mode === 'locked' ? window.innerWidth / 2 : e.clientX;
  const zoomY = glide.active && glide.mode === 'locked' ? window.innerHeight / 2 : e.clientY;
  zoomByFactorAt(zoomFactor, zoomX, zoomY);
}, { passive: false });

