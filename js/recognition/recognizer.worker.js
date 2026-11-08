// js/recognition/recognizer.worker.js
// Off-main-thread stroke clustering + classification.

importScripts('../../lib/pdollar.js', './shape-classifier.js', './recognition-core.js');

const recognizer = ShapeClassifier.createPrimitiveRecognizer();

const DEBOUNCE_MS = 700;
const MAX_EPS = 130;
const DBSCAN_MIN_PTS = 1;
const MAX_TIME_GAP_MS = 30000;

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

let engineEpoch = 0;
const core = RecognitionCore.create({
  classifySingle(stroke) {
    const result = ShapeClassifier.classifyShape(cloudFromFlat(stroke), recognizer, false, {
      scale: stroke.scale || 1,
      sourceScaleSummary: ShapeClassifier.summarizeSourceScales([stroke], stroke.scale || 1)
    });
    return result && result.name ? result : null;
  },
  classifyClusters(strokes, context) {
    return ShapeClassifier.classifyClusters(strokes, {
      recognizer,
      maxEps: MAX_EPS,
      minPts: DBSCAN_MIN_PTS,
      maxTimeGapMs: MAX_TIME_GAP_MS,
      scale: context.scale
    });
  }
});

function scheduleAnalysis() {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(processBuffer, DEBOUNCE_MS);
}

function processBuffer() {
  debounceTimer = null;
  const result = core.analyze();
  if (result.results.length > 0) {
    self.postMessage({ type: 'recognition-result', results: result.results, epoch: engineEpoch });
  }
}

self.onmessage = function (e) {
  const msg = e.data;
  if (msg.type === 'add-stroke') {
    const added = core.addStroke(msg.stroke);
    if (added.results.length) self.postMessage({ type: 'recognition-result', results: added.results, epoch: engineEpoch });
    if (!added.fastPath) scheduleAnalysis();
  } else if (msg.type === 'flush-now') {
    clearTimeout(debounceTimer);
    debounceTimer = null;
    processBuffer();
  } else if (msg.type === 'reset') {
    clearTimeout(debounceTimer);
    debounceTimer = null;
    core.clear();
    engineEpoch = Number.isSafeInteger(msg.epoch) ? msg.epoch : engineEpoch + 1;
  }
};
