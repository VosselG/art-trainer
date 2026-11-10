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
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') {
    if (isInteractiveKeyboardTarget(e.target)) return;
    e.preventDefault();
    isSpacePressed = false;
  }
});

// A Space released while the window was unfocused never reaches keyup, so clear it here.
window.addEventListener('blur', () => {
  isSpacePressed = false;
});

// Zoom keys (a tablet's express keys send ] and [). Zooms around the pen or pointer.
window.addEventListener('keydown', (e) => {
  const zoomIn = e.key === ']' || e.key === '+' || e.key === '=' || e.code === 'BracketRight' || e.code === 'NumpadAdd';
  const zoomOut = e.key === '[' || e.key === '-' || e.key === '_' || e.code === 'BracketLeft' || e.code === 'NumpadSubtract';
  if (!zoomIn && !zoomOut) return;
  if (e.altKey || e.defaultPrevented) return;
  if (dataOperationInProgress) return;
  if (isInteractiveKeyboardTarget(e.target)) return;
  e.preventDefault();
  const pivotX = glide.active && glide.mode === 'locked' ? window.innerWidth / 2 : lastMouseX;
  const pivotY = glide.active && glide.mode === 'locked' ? window.innerHeight / 2 : lastMouseY;
  zoomByFactorAt(zoomIn ? 1.1 : 1 / 1.1, pivotX, pivotY);
});

updateCursorSize();

