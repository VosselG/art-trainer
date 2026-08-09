// js/recognizer.worker.js
// Off-main-thread stroke clustering + classification, so the render loop
// never drops a frame regardless of how messy the sketch gets.

importScripts('../lib/pdollar.js', './shape-classifier.js');

const recognizer = ShapeClassifier.createPrimitiveRecognizer();

const DEBOUNCE_MS      = 700;   // idle time before we evaluate what's pending
const MAX_EPS          = 130;   // upper bound on the merge radius (world units)
const DBSCAN_MIN_PTS   = 1;     // a single stroke can already be a full shape
const MAX_TIME_GAP_MS  = 4000;  // never merge strokes drawn >4s apart

let strokeBuffer = [];
let debounceTimer = null;
const MAX_BUFFER_SIZE = 50;
// Ids of strokes already counted by the FAST PATH. Tracked as a set so a
// fast-pathed stroke is skipped by a later batch flush WITHOUT evicting
// unrelated in-progress strokes that happen to have lower ids.
const consumedIds = new Set();

function resetDebounce() {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(processBuffer, DEBOUNCE_MS);
}

function processBuffer() {
  if (strokeBuffer.length === 0) return;

  const pendingStrokes = strokeBuffer.filter(s => !consumedIds.has(s.id));
  strokeBuffer = [];
  
  if (pendingStrokes.length === 0) return;

  // Every stroke in a flush was drawn at roughly the user's current zoom;
  // use the most zoomed-in one so the world-space size floor in
  // classifyShape tracks on-screen size instead of rejecting deep-zoom shapes.
  const scale = pendingStrokes.reduce((m, s) => Math.max(m, s.scale || 1), 1);

  // Adaptive eps + per-stroke ensemble lives in the shared classifier so the
  // worker and the main-thread fallback stay behaviourally identical.
  const results = ShapeClassifier.classifyClusters(pendingStrokes, {
    recognizer,
    maxEps: MAX_EPS,
    minPts: DBSCAN_MIN_PTS,
    maxTimeGapMs: MAX_TIME_GAP_MS,
    scale
  });

  strokeBuffer = [];
  if (results.length > 0) {
    self.postMessage({ type: 'recognition-result', results });
  }
}

self.onmessage = function (e) {
  const msg = e.data;
  if (msg.type === 'add-stroke') {
    const stroke = msg.stroke;
    
    // --- FAST PATH: Immediate Single-Stroke Evaluation ---
    const cloud = stroke.points.map(p => new Point(p.x, p.y, stroke.id));
    const singleResult = ShapeClassifier.classifyShape(cloud, recognizer, false, { scale: stroke.scale || 1 });
    
    if (singleResult && singleResult.name) {
      consumedIds.add(stroke.id);
      self.postMessage({ type: 'recognition-result', results: [{ name: singleResult.name, score: singleResult.score }] });
      return;
    }

    // --- SLOW PATH ---
    strokeBuffer.push(stroke);
    if (strokeBuffer.length >= MAX_BUFFER_SIZE) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
      processBuffer();
    } else {
      resetDebounce();
    }
  } else if (msg.type === 'flush-now') {
    clearTimeout(debounceTimer);
    processBuffer();
  } else if (msg.type === 'reset') {
    clearTimeout(debounceTimer);
    strokeBuffer = [];
    consumedIds.clear();
  }
};
