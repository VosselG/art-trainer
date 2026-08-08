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
let lastConsumedId = -1;

function resetDebounce() {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(processBuffer, DEBOUNCE_MS);
}

function processBuffer() {
  if (strokeBuffer.length === 0) return;

  const pendingStrokes = strokeBuffer.filter(s => s.id > lastConsumedId);
  strokeBuffer = [];
  
  if (pendingStrokes.length === 0) return;

  // Adaptive eps + per-stroke ensemble lives in the shared classifier so the
  // worker and the main-thread fallback stay behaviourally identical.
  const results = ShapeClassifier.classifyClusters(pendingStrokes, {
    recognizer,
    maxEps: MAX_EPS,
    minPts: DBSCAN_MIN_PTS,
    maxTimeGapMs: MAX_TIME_GAP_MS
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
    const singleResult = ShapeClassifier.classifyShape(cloud, recognizer);
    
    if (singleResult && singleResult.name) {
      lastConsumedId = Math.max(lastConsumedId, stroke.id);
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
    lastConsumedId = -1;
  }
};
