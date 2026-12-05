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

// Zoom readout button: a click zooms to 100%, the next click zooms back to the zoom that was set before.
// The zoom moves over ZOOM_RESET_MS on the app's ease-out quart curve, cubic-bezier(0.25, 1, 0.5, 1) (docs/DESIGN_LANGUAGE.md, section 6),
// around the centre of the window. Only the zoom is restored, not the pan position.
const ZOOM_RESET_MS = 400;
let zoomReturnScale = null;   // the zoom to go back to; null when there is nothing to go back to
let zoomAnimFrame = null;     // requestAnimationFrame id while the zoom is moving
let zoomAnimTarget = null;    // the zoom the animation is moving to; null when it is not moving
let zoomAnimLastSet = null;   // the scale this animation set last; a different scale means something else zoomed

function makeBezierEase(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sampleX = (t) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t) => ((ay * t + by) * t + cy) * t;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0, hi = 1, t = x;
    for (let i = 0; i < 30; i++) {
      const v = sampleX(t);
      if (Math.abs(v - x) < 1e-6) break;
      if (v < x) lo = t; else hi = t;
      t = (lo + hi) / 2;
    }
    return sampleY(t);
  };
}
const zoomEase = makeBezierEase(0.25, 1, 0.5, 1);

function zoomIsAtHundred() { return Math.round(scale * 100) === 100; }

// The zoom the next click goes to; null means a click does nothing.
function zoomClickTarget() {
  if (zoomAnimTarget !== null) return zoomAnimTarget === 1 ? zoomReturnScale : 1;
  if (!zoomIsAtHundred()) return 1;
  return zoomReturnScale;
}

function updateZoomReadout() {
  if (!zoomIndicator) return;
  zoomIndicator.textContent = `${Math.round(scale * 100)}%`;
  const target = zoomClickTarget();
  const label = target === null || target === 1 ? 'Reset zoom to 100%' : `Back to ${Math.round(target * 100)}%`;
  zoomIndicator.title = label;
  zoomIndicator.setAttribute('aria-label', label);
}

function stopZoomAnimation(forgetReturn) {
  if (zoomAnimFrame !== null) cancelAnimationFrame(zoomAnimFrame);
  zoomAnimFrame = null;
  zoomAnimTarget = null;
  zoomAnimLastSet = null;
  if (forgetReturn) zoomReturnScale = null;
  updateZoomReadout();
}

function animateZoomTo(target) {
  if (zoomAnimFrame !== null) cancelAnimationFrame(zoomAnimFrame);
  const logFrom = Math.log(scale);
  const logTo = Math.log(target);
  const startTime = performance.now();
  zoomAnimTarget = target;
  zoomAnimLastSet = scale;
  updateZoomReadout();
  const step = (now) => {
    zoomAnimFrame = null;
    // Something else changed the zoom, a stroke started or a data operation began: stop where we are.
    if (dataOperationInProgress || isDrawing || scale !== zoomAnimLastSet) { stopZoomAnimation(true); return; }
    const t = Math.min(1, (now - startTime) / ZOOM_RESET_MS);
    const next = t >= 1 ? target : Math.exp(logFrom + (logTo - logFrom) * zoomEase(t));
    zoomByFactorAt(next / scale, window.innerWidth / 2, window.innerHeight / 2);
    zoomAnimLastSet = scale;
    if (t >= 1) { stopZoomAnimation(target !== 1); return; }
    zoomAnimFrame = requestAnimationFrame(step);
  };
  zoomAnimFrame = requestAnimationFrame(step);
}

function onZoomReadoutClick() {
  if (dataOperationInProgress || isDrawing || isPanning) return;
  const target = zoomClickTarget();
  if (target === null) return;
  if (zoomAnimTarget === null && target === 1) zoomReturnScale = scale;
  animateZoomTo(target);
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
zoomIndicator?.addEventListener('click', onZoomReadoutClick);

window.addEventListener('pagehide', saveViewNow);

// Hides the chrome only. The tracing ghost (#trace-reference-layer) is never touched here.
function setUiHidden(hidden) {
  if (hidden) document.body.classList.add('ui-hidden');
  else document.body.classList.remove('ui-hidden');
}

setUiHidden(DISPLAY_CONFIG.startUiHidden);
updateZoomReadout();
updateRotationUi();

// Keys that act as a pan modifier while held (by default Space and E). Drawing is never started by them.
// panKeysDown holds the key codes of the pan keys that are down.
const panKeysDown = new Set();
function isPanKeyHeld() { return panKeysDown.size > 0; }

// The keys in force: the defaults, with the owner's changes (Settings -> Hotkeys) on top. See js/core/hotkeys.js.
function currentHotkeys() {
  return Hotkeys.effective(practicePreferences ? practicePreferences.getHotkeys() : {});
}

// One handler for every key action that can be rebound. Each action keeps the guards it had before.
window.addEventListener('keydown', (e) => {
  if ((e.key === 'Escape' || e.code === 'Escape') && glide.active) {
    exitGlide();
    return;
  }
  const hit = Hotkeys.match(e, currentHotkeys());
  if (!hit) return;
  const action = hit.action;
  if (action === 'hideInterface') {
    e.preventDefault();
    if (!e.repeat) setUiHidden(!document.body.classList.contains('ui-hidden'));
    return;
  }
  if (action === 'shortcuts') {
    if (dataOperationInProgress || isInteractiveKeyboardTarget(e.target)) return;
    e.preventDefault();
    if (!e.repeat) openUtilityStatsDrawer('shortcuts');
    return;
  }
  if (action === 'pan') {
    if (panKeysDown.has(hit.code)) return;
    if (dataOperationInProgress) return;
    if (isInteractiveKeyboardTarget(e.target)) return;
    e.preventDefault();
    panKeysDown.add(hit.code);
    return;
  }
  if (action === 'zoomIn' || action === 'zoomOut') {
    // A tablet's express keys send ] and [. Zooms around the pen or pointer.
    if (e.defaultPrevented || dataOperationInProgress) return;
    if (isInteractiveKeyboardTarget(e.target)) return;
    e.preventDefault();
    const pivotX = glide.active && glide.mode === 'locked' ? window.innerWidth / 2 : lastMouseX;
    const pivotY = glide.active && glide.mode === 'locked' ? window.innerHeight / 2 : lastMouseY;
    zoomByFactorAt(action === 'zoomIn' ? 1.1 : 1 / 1.1, pivotX, pivotY);
    return;
  }
  if (action === 'clearCanvas') {
    // Clears the canvas exactly like the Clear Canvas button. No undo.
    if (e.repeat) return;                                                   // holding the key must not re-fire
    if (dataOperationInProgress || isDrawing || isPanning) return;          // never wipe mid-stroke / mid-drag
    if (isInteractiveKeyboardTarget(e.target)) return;                      // typing in an input keeps its own undo
    e.preventDefault();
    clearCanvasNow();
    return;
  }
  if (action === 'editPerspective') {
    // Edit points: shows or hides the handles of the perspective guides (js/app/26-perspective-guides.js). Does nothing while the guides are off.
    if (e.repeat) return;
    if (dataOperationInProgress || isDrawing || isPanning) return;
    if (isInteractiveKeyboardTarget(e.target)) return;
    if (typeof togglePerspectiveEditing === 'function' && togglePerspectiveEditing()) e.preventDefault();
    return;
  }
  if (action === 'traceToggle') {
    // The same as the Trace button on the prompt card (it presses that button, so its guards apply); does nothing when no prompt is running.
    if (e.repeat) return;
    if (dataOperationInProgress || isDrawing || isPanning) return;
    if (isInteractiveKeyboardTarget(e.target)) return;
    const traceCard = document.getElementById('prompt-card');
    const traceButton = document.getElementById('prompt-trace-toggle');
    if (!traceCard || !traceButton || !traceCard.classList.contains('has-active-prompt')) return;
    e.preventDefault();
    traceButton.click();
    return;
  }
  if (action === 'nextPrompt' || action === 'stopPrompt') {
    // The same as the Skip and Stop buttons on the prompt card; both do nothing when no prompt is running.
    if (e.repeat) return;
    if (dataOperationInProgress || isDrawing || isPanning) return;
    if (isInteractiveKeyboardTarget(e.target)) return;
    const done = action === 'nextPrompt' ? skipActivePrompt() : stopActivePrompt();
    if (done) e.preventDefault();
  }
});

window.addEventListener('keyup', (e) => {
  if (!panKeysDown.size) return;
  const held = Hotkeys.eventCodes(e).filter(code => panKeysDown.has(code));
  if (!held.length) return;
  for (const code of held) panKeysDown.delete(code);
  if (!isInteractiveKeyboardTarget(e.target)) e.preventDefault();
});

// A key released while the window was unfocused never reaches keyup, so clear them here.
window.addEventListener('blur', () => {
  panKeysDown.clear();
});


// Mouse/pen clicks on a button leave it focused; drop that focus so later keys don't show a focus ring
// on it or count as "typing". Keyboard-activated clicks (detail 0) keep focus for Tab users.
document.addEventListener('click', (e) => {
  if (e.detail === 0) return;
  const el = e.target && e.target.closest ? e.target.closest('button') : null;
  if (el && typeof el.blur === 'function') el.blur();
}, true);

// After a pointer drags a range slider (brush size, trace opacity/width), drop its focus so the zoom and
// tool keys work again. Text fields, textareas and selects keep focus: they need it.
document.addEventListener('pointerup', (e) => {
  if (e.target && e.target.matches && e.target.matches('input[type="range"]')) {
    setTimeout(() => e.target.blur(), 0);
  }
});

updateCursorSize();

