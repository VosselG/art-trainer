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
    showStorageWarning('Browser storage is full. Drawing autosave is paused. Use Settings → Export all to save practice data, or Clear Canvas to free drawing storage.');
  }
  console.error('Failed to auto-save session locally:', err);
  return false;
};

function flushSessionDataForLifecycle(){
  drainPendingTracePreferenceChange();
  promptSession.commitVisible();
  for(const store of [shapeCountsStore,practiceStats,strokeDirectionStats,shapeVariationStats,historyStats,shapeRelationshipStats,promptStats,formPracticeStats,adaptivePracticeStats,practicePreferences])try{store?.flush?.();}catch(_){}
  promptSession.persist();
  window.saveSession();
}
window.addEventListener('pagehide', flushSessionDataForLifecycle);
window.addEventListener('beforeunload', flushSessionDataForLifecycle);
// Active time on the app (History): any input counts, anywhere in the window. The window is the target so a modal, a panel and the canvas are all covered; capture and passive so nothing can stop it and it never delays scrolling.
['pointerdown', 'pointermove', 'wheel', 'keydown'].forEach((type) => {
  window.addEventListener(type, () => { historyStats.recordActivity(); }, { capture: true, passive: true });
});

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

document.getElementById('download-btn')?.addEventListener('click', () => {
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

  const a = document.createElement('a');
  a.href = offscreen.toDataURL('image/png');
  a.download = `art-trainer-${Date.now()}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
});

// --- Clear Canvas Logic ---

// Shared by the Clear Canvas button and Ctrl/Cmd+Z (see 17-view-controls.js).
function clearCanvasNow() {
  if(dataOperationInProgress)return;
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
  exitGlide();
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
    committedCameraAngle = cameraAngle;
    scheduleFullRedraw();
  }
  renderPromptCard();
}

document.getElementById('clear-btn')?.addEventListener('click', () => clearCanvasNow());
