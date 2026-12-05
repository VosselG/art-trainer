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

// Time (performance.now) a right-button pan gesture was last active. The browser fires `contextmenu` right after the
// button is released, on whatever element is then under the pointer (often UI), so it is swallowed for a short while.
let rightPanActiveAtMs = -1e9;
const RIGHT_PAN_CONTEXT_MENU_GRACE_MS = 400;

// A second middle or right click of the same button within PAN_DOUBLE_CLICK_MS of the click that entered glide is a double click:
// it leaves glide and does what clicking the zoom readout does (onZoomReadoutClick in 17-view-controls.js).
const PAN_DOUBLE_CLICK_MS = 400;
let lastGlideEntry = null; // { button, time } of the click that last entered glide; null when there is none

inputSurface.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'pen') penSeen = true;
  if (e.pointerType === 'touch') { handleTouchDown(e); return; }
  if (!acceptsPointerInput(e)) return;
  if(dataOperationInProgress){e.preventDefault();return;}
  if (panPress) {
    // A different pointer (e.g. the pen tip while the top button, a separate mouse pointer, holds a pan)
    // must neither draw nor steal ownership of the gesture.
    if (e.pointerId !== panPress.pointerId) return;
    dropPanPress(); // same pointer pressed again: the earlier pointerup was lost
  }
  // A primary press while a stroke is still open means its pointerup never arrived.
  if (e.button === 0 && isDrawing) abandonActiveDrag();
  inputPointerId = e.pointerId;
  captureInputPointer(e.pointerId);
  if (PAN_BUTTONS.includes(e.button)) {
    if (e.button === 2) rightPanActiveAtMs = performance.now();
    // A quick middle or right click toggles glide mode; holding and moving drags the
    // canvas directly. Which one it is gets decided as the press unfolds.
    e.preventDefault();
    if (glide.active) {
      const doubleClick = lastGlideEntry !== null && lastGlideEntry.button === e.button
        && performance.now() - lastGlideEntry.time <= PAN_DOUBLE_CLICK_MS;
      lastGlideEntry = null;
      exitGlide(); // first: glide holds isPanning, which would make the zoom click do nothing
      if (doubleClick) onZoomReadoutClick();
    }
    else panPress = { button: e.button, x: e.clientX, y: e.clientY, time: performance.now(), dragging: false, pointerId: e.pointerId };
  } else if (e.button === 0 && isPanKeyHeld() && !isDrawing && !glide.active) {
    // Space or E + primary press pans instead of drawing.
    e.preventDefault();
    panPress = { button: 0, x: e.clientX, y: e.clientY, time: performance.now(), dragging: false, spaceDrag: true, pointerId: e.pointerId };
  } else if (e.button === 0 && !isDrawing && !glide.active) {
    currentPenPressure = e.pointerType === 'pen' ? e.pressure : null;
    beginStroke(e.clientX, e.clientY);
  }

  lastMouseX = e.clientX;
  lastMouseY = e.clientY;
});

window.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'pen') penSeen = true;
  if (e.pointerType === 'touch') { handleTouchMove(e); return; }
  if (!acceptsPointerInput(e)) return;
  if (panPress && panPress.button === 2 && e.pointerId === panPress.pointerId) rightPanActiveAtMs = performance.now();
  if (panPress && e.pointerId === panPress.pointerId && typeof e.buttons === 'number'
      && (e.buttons & buttonMask(panPress.button)) === 0) dropPanPress();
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
    // The browser sends one pointermove per frame, but the mouse or pen reported more positions in between. Draw through all of them,
    // oldest first, each with its own pressure and time, so a fast curve is made of many short pieces and not a few long straight ones.
    const samples = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
    for (const sample of (samples.length ? samples : [e])) {
      if (!isDrawing || !currentStroke) break;
      currentPenPressure = e.pointerType === 'pen' ? sample.pressure : null;
      appendStrokePoint(toWorld(sample.clientX, sample.clientY), false, sample.clientX, sample.clientY, sample.timeStamp > 0 ? sample.timeStamp : null);
    }
  }

  if (customCursor) {
    customCursor.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate3d(-50%, -50%, 0)`;
    // Hide the ring over any panel: the system cursor takes over there. While a stroke or a pan holds the pointer, the target is the input surface, so the ring stays.
    // A target a script has already removed from the page (the History graph redraws its hover marks on every move) can no longer be matched to a panel, so the ring keeps the state it had for that event.
    if (!e.target || e.target.isConnected !== false) {
      customCursor.classList.toggle('is-over-ui', !!(e.target && e.target.closest && e.target.closest('.ui-element, #storage-warning, .notes-overlay, .settings-overlay, .stats-overlay, .perspective-handle')));
    }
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
    if (press.button === 2) rightPanActiveAtMs = performance.now();
    panPress = null;
    const quick = performance.now() - press.time <= PAN_CLICK_MAX_MS;
    // A pen presses its barrel button to pan; a quick pen click must not latch glide
    // mode, which would silently disable drawing until Esc or a middle click exits it.
    const mayToggleGlide = (e.pointerType || 'mouse') !== 'pen' && !press.spaceDrag && !press.noGlide;
    if (!wasDragging && quick && mayToggleGlide && !isDrawing && !glide.active) {
      enterGlide(press.x, press.y);
      lastGlideEntry = glide.active ? { button: press.button, time: performance.now() } : null;
    }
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

// Best effort: a pen leaving detection range (or the owning pointer leaving the window) ends a pan.
window.addEventListener('pointerout', (e) => {
  if (panPress && e.relatedTarget === null && (e.pointerType === 'pen' || e.pointerId === panPress.pointerId)) dropPanPress();
});

// A right or middle press that closed a modal (notes box, Settings) still pans when dragged, but a quick click must only close it:
// the modals call this from a bubble-phase pointerdown, after the input surface has made its panPress.
function markPanPressNoGlide() { if (panPress) panPress.noGlide = true; }

// Swallows the context menu a right-button pan would otherwise open when released over UI (see the constants above).
window.addEventListener('contextmenu', (e) => {
  if ((panPress && panPress.button === 2) || performance.now() - rightPanActiveAtMs < RIGHT_PAN_CONTEXT_MENU_GRACE_MS) {
    e.preventDefault();
  }
}, true);

function isInteractiveKeyboardTarget(target) {
  if (!target || typeof target !== 'object') return false;
  const tag = typeof target.tagName === 'string' ? target.tagName.toUpperCase() : '';
  const role = typeof target.getAttribute === 'function' ? target.getAttribute('role') : null;
  return tag === 'BUTTON' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || role === 'slider' || target.isContentEditable === true;
}

