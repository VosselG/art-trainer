// js/recognizer.worker.js
// Off-main-thread stroke clustering + classification, so the render loop
// never drops a frame regardless of how messy the sketch gets.

importScripts('../lib/pdollar.js', './shape-classifier.js');

const recognizer = ShapeClassifier.createPrimitiveRecognizer();

const DEBOUNCE_MS      = 700;   // idle time before we evaluate what's pending
const DBSCAN_EPS_PX    = 130;   // max gap (px) between stroke bboxes to be "same shape"
const DBSCAN_MIN_PTS   = 1;     // a single stroke can already be a full shape
const MAX_TIME_GAP_MS  = 4000;  // never merge strokes drawn >4s apart

let strokeBuffer = [];
let debounceTimer = null;

function resetDebounce() {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(processBuffer, DEBOUNCE_MS);
}

function processBuffer() {
  if (strokeBuffer.length === 0) return;

  const clusters = ShapeClassifier.clusterStrokes(
    strokeBuffer, DBSCAN_EPS_PX, DBSCAN_MIN_PTS, MAX_TIME_GAP_MS
  );

  const results = [];
  for (const cluster of clusters) {
    const cloud = [];
    let sid = 1;
    for (const stroke of cluster) {
      for (const p of stroke.points) cloud.push(new Point(p.x, p.y, sid));
      sid++;
    }
    const classification = ShapeClassifier.classifyShape(cloud, recognizer);
    if (classification) {
      results.push({ name: classification.name, score: classification.score });
    }
  }

  strokeBuffer = [];
  if (results.length > 0) {
    self.postMessage({ type: 'recognition-result', results });
  }
}

self.onmessage = function (e) {
  const msg = e.data;
  if (msg.type === 'add-stroke') {
    strokeBuffer.push(msg.stroke);
    resetDebounce();
  } else if (msg.type === 'flush-now') {
    clearTimeout(debounceTimer);
    processBuffer();
  } else if (msg.type === 'reset') {
    clearTimeout(debounceTimer);
    strokeBuffer = [];
  }
};
