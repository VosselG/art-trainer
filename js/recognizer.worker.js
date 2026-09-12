// js/recognizer.worker.js
// Off-main-thread stroke clustering + classification.

importScripts('../lib/pdollar.js', './shape-classifier.js');

const recognizer = ShapeClassifier.createPrimitiveRecognizer();

const DEBOUNCE_MS = 700;
const MAX_EPS = 130;
const DBSCAN_MIN_PTS = 1;
const MAX_TIME_GAP_MS = 4000;
const MAX_BUFFER_SIZE = 50;

let strokeBuffer = [];
let debounceTimer = null;

function cloudFromFlat(stroke) {
  const coords = stroke && stroke.coords;
  if (!coords || typeof coords.length !== 'number') return [];
  const cloud = new Array(Math.floor(coords.length / 2));
  for (let i = 0, p = 0; i + 1 < coords.length; i += 2, p++) {
    cloud[p] = new Point(coords[i], coords[i + 1], stroke.id);
  }
  return cloud;
}

function resetDebounce() {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(processBuffer, DEBOUNCE_MS);
}

function processBuffer() {
  if (strokeBuffer.length === 0) return;

  const pendingStrokes = strokeBuffer;
  strokeBuffer = [];
  debounceTimer = null;

  const scale = pendingStrokes.reduce((m, s) => Math.max(m, s.scale || 1), 1);
  const results = ShapeClassifier.classifyClusters(pendingStrokes, {
    recognizer,
    maxEps: MAX_EPS,
    minPts: DBSCAN_MIN_PTS,
    maxTimeGapMs: MAX_TIME_GAP_MS,
    scale
  });

  if (results.length > 0) {
    self.postMessage({ type: 'recognition-result', results });
  }
}

self.onmessage = function (e) {
  const msg = e.data;
  if (msg.type === 'add-stroke') {
    const stroke = msg.stroke;

    // FAST PATH: successful strokes return immediately and are never inserted
    // into the slow buffer, so no lifetime "consumed id" bookkeeping is needed.
    const cloud = cloudFromFlat(stroke);
    const singleResult = ShapeClassifier.classifyShape(
      cloud,
      recognizer,
      false,
      {
        scale: stroke.scale || 1,
        sourceScaleSummary: ShapeClassifier.summarizeSourceScales([stroke], stroke.scale || 1)
      }
    );

    if (singleResult && singleResult.name) {
      self.postMessage({
        type: 'recognition-result',
        results: [{ name: singleResult.name, score: singleResult.score, variation: singleResult.variation || null, relationship: singleResult.relationship || null, sourceStrokeIds: [stroke.id] }]
      });
      return;
    }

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
    debounceTimer = null;
    processBuffer();
  } else if (msg.type === 'reset') {
    clearTimeout(debounceTimer);
    debounceTimer = null;
    strokeBuffer = [];
  }
};
