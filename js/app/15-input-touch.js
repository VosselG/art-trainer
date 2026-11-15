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
  const proposedScale = ViewZoom.clampScale(oldScale * factor);
  let zoomed = false;
  if (factor !== 1 && Number.isFinite(proposedScale) && proposedScale > 1e-12 && proposedScale !== oldScale) {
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

