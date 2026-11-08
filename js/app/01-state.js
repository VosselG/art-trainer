const canvas = document.getElementById('infinite-canvas');
const inputSurface = document.getElementById('canvas-input-surface') || canvas;
const ctx = canvas.getContext('2d', { alpha: true });
if (!ctx) throw new Error('Canvas 2D context is unavailable.');
const appStorage = typeof ArtTrainerStorage !== 'undefined' ? ArtTrainerStorage.acquire(window) : (() => {
  const values = new Map();
  return { getItem:k=>values.has(String(k))?values.get(String(k)):null, setItem:(k,v)=>values.set(String(k),String(v)), removeItem:k=>values.delete(String(k)), keys:()=>Array.from(values.keys()), state:()=>({readAvailable:false,writeAvailable:false,status:'session-only'}) };
})();
const dataTransaction = typeof DataTransaction !== 'undefined' ? DataTransaction.create(appStorage) : null;
const startupDataRecovery = dataTransaction ? dataTransaction.recoverOnStartup() : {ok:true};
if (!startupDataRecovery.ok) {
  const message=document.createElement('div');message.className='storage-recovery-blocked';message.textContent=`Art Trainer paused before loading stored data because an interrupted restore needs recovery: ${startupDataRecovery.error?.message||'unknown error'}. Close other Art Trainer tabs, then reload to retry.`;
  document.body.replaceChildren(message);
  throw new Error(message.textContent);
}
let dataOperationInProgress=false,dataOperationKind=null,deferredRecognitionBatches=[],deferredFormResults=[];
const practicePreferences = typeof PracticePreferences !== 'undefined' ? PracticePreferences.create(appStorage) : null;
let practicePreferencesLoadResult = practicePreferences ? practicePreferences.load() : null;
const adaptivePracticeStats = typeof AdaptivePracticeStats !== 'undefined' ? AdaptivePracticeStats.create(appStorage) : null;
let adaptivePracticeLoadResult = adaptivePracticeStats ? adaptivePracticeStats.load() : null;
const brushSizeInput = document.getElementById('brush-size');
const sizeDisplay = document.getElementById('size-display');
const customCursor = document.getElementById('custom-cursor');
const traceWidthInput = document.getElementById('trace-width');
if (traceWidthInput && typeof PracticePreferences !== 'undefined') {
  traceWidthInput.max = String(PracticePreferences.MAX_TRACE_WIDTH_CSS_PX);
}

// Live camera state follows input immediately. Committed camera state describes
// the vector frame currently painted into the canvas backing store.
// The view (zoom and camera position) is restored from the last session.
// applyResize() copies it into the committed frame before the first paint.
const savedView = typeof ViewZoom !== 'undefined' ? ViewZoom.loadView(appStorage) : { scale: 1, cameraX: 0, cameraY: 0, angle: 0 };
let cameraX = savedView.cameraX;
let cameraY = savedView.cameraY;
let scale = savedView.scale;
// Camera angle in radians (screen = camera + scale * R(angle) * world). Always 0 until rotation is enabled.
let cameraAngle = savedView.angle || 0;
let committedCameraX = cameraX;
let committedCameraY = cameraY;
let committedScale = scale;
let committedCameraAngle = cameraAngle;

// Pan and glide move the camera many times a second, so settled commits schedule a
// single write. Page hide and wheel zoom write immediately.
let viewSaveTimer = null;
function saveViewNow() {
  if (viewSaveTimer !== null) {
    clearTimeout(viewSaveTimer);
    viewSaveTimer = null;
  }
  if (typeof ViewZoom !== 'undefined') ViewZoom.saveView(appStorage, { scale, cameraX, cameraY, angle: cameraAngle });
}
function saveViewSoon() {
  if (viewSaveTimer !== null) clearTimeout(viewSaveTimer);
  viewSaveTimer = setTimeout(saveViewNow, 300);
}
let devicePixelRatioValue = window.devicePixelRatio || 1;
let isPanning = false;
let isDrawing = false;
let lastMouseX = window.innerWidth / 2;
let lastMouseY = window.innerHeight / 2;
// Pointer that currently owns a canvas gesture (a stroke or a pan drag); null when idle.
let inputPointerId = null;
// Touch input (stage 1): see the touch section under "Canvas input".
const touchPoints = new Map();   // pointerId -> {x, y} for every finger on the surface
let penSeen = false;             // once a pen has been seen, a lone finger no longer draws
let pendingTouch = null;         // {id, downX, downY, timer} while one finger waits to move or time out
let touchStrokeId = null;        // pointerId that owns the open touch stroke, or null
let touchGesture = null;         // {lastCx, lastCy, lastDist, lastAngle, accumDelta, rotationUnlocked} while two or more fingers pan, zoom and twist
let touchGestureLatched = false; // set by a pinch; leftover fingers stay idle until all lift
let rotationFrame = null;        // requestAnimationFrame id for the exact render while the canvas turns, or null

let strokes = [];
let currentStroke = null;
let currentStrokeIndex = -1;
let hasUnsavedChanges = false;
let isStorageFull = false;
let persistenceLoadBlocked = false;

