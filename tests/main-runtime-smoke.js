const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.join(__dirname, '..');

function eventTarget(extra = {}) {
  const listeners = new Map();
  const classes = new Set();
  return Object.assign({
    style: {},
    classList: {
      add(...names) { for (const n of names) classes.add(n); },
      remove(...names) { for (const n of names) classes.delete(n); },
      toggle(name) { if (classes.has(name)) classes.delete(name); else classes.add(name); },
      contains(name) { return classes.has(name); }
    },
    parentElement: null,
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatch(type, event = {}) {
      if (!('preventDefault' in event)) event.preventDefault = () => {};
      for (const fn of listeners.get(type) || []) fn(event);
    },
    dispatchEvent(event) {
      this.dispatch(event.type, event);
      return true;
    }
  }, extra);
}

let strokeCalls = 0;
let contextOptions = null;
const ctx = {
  save() {}, restore() {}, setTransform() {}, fillRect() {}, beginPath() {},
  moveTo() {}, lineTo() {}, stroke() { strokeCalls++; }, translate() {}, scale() {}, clearRect() {},
  fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: '', lineJoin: ''
};

const canvas = eventTarget({
  width: 0, height: 0,
  getContext: (type, options) => { contextOptions = options || null; return ctx; },
  toDataURL: () => 'data:image/png;base64,',
  toBlob: fn => fn({})
});
const inputSurface = eventTarget();
const brush = eventTarget({ value: '5', min: '1', max: '100' });
const sizeDisplay = eventTarget({ textContent: '' });
const cursor = eventTarget();
const toolGroup = eventTarget();
const downloadBtn = eventTarget();
const clearBtn = eventTarget();
const storageWarning = eventTarget();

function hudCount() {
  const parent = eventTarget();
  return eventTarget({ innerText: '0', parentElement: parent, offsetWidth: 10 });
}
const triangle = hudCount();
const square = hudCount();
const circle = hudCount();
const strokeCountHud = hudCount();
const strokeDistanceHud = hudCount();

const elements = {
  'infinite-canvas': canvas,
  'canvas-input-surface': inputSurface,
  'brush-size': brush,
  'size-display': sizeDisplay,
  'custom-cursor': cursor,
  'download-btn': downloadBtn,
  'clear-btn': clearBtn,
  'storage-warning': storageWarning,
  'count-triangle': triangle,
  'count-square': square,
  'count-circle': circle,
  'count-strokes': strokeCountHud,
  'count-distance': strokeDistanceHud
};

const legacyStrokeJSON = JSON.stringify([
  { width: 5, color: '#ffffff', points: [{ x: 10, y: 10 }, { x: 20, y: 20 }] }
]);
const storage = new Map([
  ['art-trainer-shape-counts', JSON.stringify({ Triangle: 850, Square: 876, Circle: 1002 })],
  ['art-trainer-strokes', legacyStrokeJSON]
]);

const windowTarget = eventTarget();
let rafQueue = [];
let nextRaf = 1;
let now = 1000;
let nextTimer = 1;
let intervalCalls = 0;
const timers = new Map();

function setFakeTimeout(fn, delay = 0) {
  const id = nextTimer++;
  timers.set(id, { fn, at: now + Math.max(0, Number(delay) || 0) });
  return id;
}
function clearFakeTimeout(id) { timers.delete(id); }
function advanceTime(ms) {
  const target = now + ms;
  while (true) {
    let chosenId = null;
    let chosen = null;
    for (const [id, timer] of timers) {
      if (timer.at <= target && (!chosen || timer.at < chosen.at)) {
        chosenId = id;
        chosen = timer;
      }
    }
    if (!chosen) break;
    timers.delete(chosenId);
    now = chosen.at;
    chosen.fn();
  }
  now = target;
}

const body = eventTarget({
  appendChild() {}, removeChild() {}
});

const sandbox = {
  console,
  Math,
  JSON,
  Date,
  Map,
  Set,
  Array,
  Number,
  Infinity,
  Uint8Array,
  Uint32Array,
  Float64Array,
  Blob: class {},
  performance: { now: () => now },
  localStorage: {
    get length() { return storage.size; },
    key(index) { return Array.from(storage.keys())[index] ?? null; },
    getItem: key => storage.has(key) ? storage.get(key) : null,
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: key => storage.delete(key)
  },
  document: {
    body,
    getElementById: id => elements[id] || null,
    querySelector: selector => selector === '.tool-group' ? toolGroup : null,
    createElement(tag) {
      if (tag === 'canvas') return eventTarget({ width: 0, height: 0, getContext: () => ctx, toDataURL: () => 'data:', toBlob: fn => fn({}) });
      return eventTarget({ click() {} });
    }
  },
  getComputedStyle: () => ({
    getPropertyValue(name) {
      if (name === '--text-color') return '#ffffff';
      if (name === '--bg-color') return '#000000';
      return '';
    }
  }),
  requestAnimationFrame(fn) {
    const id = nextRaf++;
    rafQueue.push({ id, fn, cancelled: false });
    return id;
  },
  cancelAnimationFrame(id) {
    for (const item of rafQueue) if (item.id === id) item.cancelled = true;
  },
  requestIdleCallback(fn) { fn(); return 1; },
  setInterval() { intervalCalls++; return 1; },
  clearInterval() {},
  setTimeout: setFakeTimeout,
  clearTimeout: clearFakeTimeout,
  alert() {},
  Event: function Event(type) { this.type = type; },
  Worker: class Worker { constructor() { throw new Error('file:// worker blocked'); } },
  innerWidth: 1280,
  innerHeight: 720,
  devicePixelRatio: 2,
  showDirectoryPicker: undefined
};
Object.assign(sandbox, windowTarget);
sandbox.addEventListener = windowTarget.addEventListener.bind(windowTarget);
sandbox.dispatchWindow = windowTarget.dispatch.bind(windowTarget);
sandbox.window = sandbox;
sandbox.self = sandbox;
sandbox.global = sandbox;

vm.createContext(sandbox);
for (const file of [
  'lib/pdollar.js',
  'js/shape-classifier.js',
  'js/stroke-optimizer.js',
  'js/stroke-store.js',
  'js/stroke-persistence.js',
  'js/spatial-index.js',
  'js/viewport-math.js',
  'js/practice-stats.js',
  'js/main.js'
]) {
  vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), sandbox, { filename: file });
}

function flushRaf() {
  const queue = rafQueue;
  rafQueue = [];
  for (const item of queue) if (!item.cancelled) item.fn(now);
}
function activeRafCount() { return rafQueue.filter(x => !x.cancelled).length; }

assert(contextOptions && contextOptions.alpha === false, 'main canvas should request an opaque 2D context');
assert.strictEqual(activeRafCount(), 1, 'startup should schedule exactly one full redraw');
flushRaf();
assert.strictEqual(activeRafCount(), 0, 'renderer must go idle after startup redraw');
assert.strictEqual(intervalCalls, 0, 'autosave should not use a permanent polling interval');

assert.strictEqual(String(triangle.innerText), '850');
assert.strictEqual(String(square.innerText), '876');
assert.strictEqual(String(circle.innerText), '1002');
assert.strictEqual(String(strokeCountHud.innerText), '0');
assert.strictEqual(String(strokeDistanceHud.innerText), '0 cm');
assert.strictEqual(storage.get('art-trainer-practice-stats'), undefined, 'loading telemetry must not create storage eagerly');
assert.strictEqual(storage.get('art-trainer-shape-counts'), JSON.stringify({ Triangle: 850, Square: 876, Circle: 1002 }));
assert.deepStrictEqual(vm.runInContext('strokes[0].coords', sandbox), [10, 10, 20, 20], 'legacy v1 drawing should migrate in memory');
assert.strictEqual(storage.get('art-trainer-strokes'), legacyStrokeJSON, 'load-only migration must not rewrite localStorage');

// Draw a dense straight stroke. Runtime history should use flat coords and RDP
// should compress the persistent version to its endpoints.
inputSurface.dispatch('mousedown', { button: 0, clientX: 100, clientY: 100 });
assert(body.classList.contains('is-drawing'), 'drawing should disable live backdrop blur');
vm.runInContext('window.saveSession()', sandbox);
assert.strictEqual(storage.get('art-trainer-strokes'), legacyStrokeJSON, 'unfinished stroke must not trigger legacy migration/autosave');
for (let i = 1; i <= 500; i++) {
  sandbox.dispatchWindow('mousemove', { clientX: 100 + i * 0.05, clientY: 100 });
}
sandbox.dispatchWindow('mouseup', { button: 0, clientX: 125, clientY: 100 });
assert(!body.classList.contains('is-drawing'), 'drawing interaction class should clear at stroke end');
assert.strictEqual(vm.runInContext('practiceStats.getStrokeCount()', sandbox), 1, 'one real drawing gesture should count once');
const firstDistance = vm.runInContext('practiceStats.getStrokeDistanceCssPx()', sandbox);
assert(Math.abs(firstDistance - 25) < 1e-9, `accepted client-space path should total 25 CSS px, got ${firstDistance}`);
assert.strictEqual(String(strokeCountHud.innerText), '1');
assert.strictEqual(String(strokeDistanceHud.innerText), '0.66 cm');

const storedCoordCount = vm.runInContext('strokes[1].coords.length', sandbox);
assert.strictEqual(storedCoordCount, 4, 'straight stroke should RDP-compress to two flat-coordinate endpoints');
assert.strictEqual(vm.runInContext('strokes[1].points', sandbox), undefined, 'permanent stroke must not retain point objects');
assert.strictEqual(activeRafCount(), 0, 'normal drawing must not schedule full-history redraw frames');

// First legitimate save safely migrates legacy drawing data to v3 chunks while
// leaving the lifetime shape-count key byte-for-byte intact.
vm.runInContext('window.saveSession()', sandbox);
const savedManifest = JSON.parse(storage.get('art-trainer-strokes'));
assert.strictEqual(savedManifest.version, 3);
assert.strictEqual(savedManifest.format, 'chunked');
assert.strictEqual(savedManifest.strokeCount, 2);
assert.strictEqual(savedManifest.chunkCount, 1);
const savedChunk = JSON.parse(storage.get('art-trainer-strokes:v3:chunk:0'));
assert.strictEqual(savedChunk.version, 3);
assert.strictEqual(savedChunk.strokes.length, 2);
assert(Array.isArray(savedChunk.strokes[0].coords));
assert(Array.isArray(savedChunk.strokes[1].coords));
assert(!('points' in savedChunk.strokes[0]));
assert(!('points' in savedChunk.strokes[1]));
assert.strictEqual(storage.get('art-trainer-shape-counts'), JSON.stringify({ Triangle: 850, Square: 876, Circle: 1002 }));
const savedPracticeAfterFirstStroke = JSON.parse(storage.get('art-trainer-practice-stats'));
assert.strictEqual(savedPracticeAfterFirstStroke.strokeCount, 1);
assert(Math.abs(savedPracticeAfterFirstStroke.strokeDistanceCssPx - 25) < 1e-9);

// The same multi-segment client-space gesture must contribute exactly the
// same practice distance at very different canvas zoom levels.
const expectedZoomPathDistance = 100 + Math.hypot(100, 50);
for (const testScale of [0.25, 0.5, 1, 2, 4]) {
  const before = vm.runInContext('practiceStats.getStrokeDistanceCssPx()', sandbox);
  vm.runInContext(`cameraX = 0; cameraY = 0; committedCameraX = 0; committedCameraY = 0; scale = ${testScale}; committedScale = ${testScale}; canvasViewIsValid = true;`, sandbox);
  inputSurface.dispatch('mousedown', { button: 0, clientX: 100, clientY: 100 });
  sandbox.dispatchWindow('mousemove', { clientX: 200, clientY: 100 });
  sandbox.dispatchWindow('mousemove', { clientX: 300, clientY: 150 });
  sandbox.dispatchWindow('mouseup', { button: 0, clientX: 300, clientY: 150 });
  const contribution = vm.runInContext('practiceStats.getStrokeDistanceCssPx()', sandbox) - before;
  assert(Math.abs(contribution - expectedZoomPathDistance) < 1e-9, `distance must be zoom-invariant at scale ${testScale}, got ${contribution}`);
}

// Telemetry is measured before RDP simplification: tiny accepted bends may be
// removed from stored geometry without erasing the motor path already recorded.
vm.runInContext('cameraX = 0; cameraY = 0; committedCameraX = 0; committedCameraY = 0; scale = 1; committedScale = 1; canvasViewIsValid = true;', sandbox);
const beforeWiggleDistance = vm.runInContext('practiceStats.getStrokeDistanceCssPx()', sandbox);
vm.runInContext(`
  beginStroke(600, 300);
  appendStrokePoint(toWorld(610, 300.1), true, 610, 300.1);
  appendStrokePoint(toWorld(620, 299.9), true, 620, 299.9);
  finishStroke(630, 300);
`, sandbox);
const wiggleStrokeCoords = vm.runInContext('strokes[strokes.length - 1].coords.slice()', sandbox);
const wiggleContribution = vm.runInContext('practiceStats.getStrokeDistanceCssPx()', sandbox) - beforeWiggleDistance;
assert.strictEqual(wiggleStrokeCoords.length, 4, 'tiny bends should simplify to endpoint geometry');
assert(wiggleContribution > 30, 'pre-simplification accepted path should remain slightly longer than the simplified chord');

// Panning while a drawing gesture is technically open must never count the pan travel.
const beforePanDuringStroke = vm.runInContext('practiceStats.getStrokeDistanceCssPx()', sandbox);
inputSurface.dispatch('mousedown', { button: 0, clientX: 700, clientY: 300 });
sandbox.dispatchWindow('mousemove', { clientX: 710, clientY: 300 });
inputSurface.dispatch('mousedown', { button: 1, clientX: 710, clientY: 300 });
sandbox.dispatchWindow('mousemove', { clientX: 810, clientY: 300 });
sandbox.dispatchWindow('mouseup', { button: 1, clientX: 810, clientY: 300 });
sandbox.dispatchWindow('mousemove', { clientX: 820, clientY: 300 });
sandbox.dispatchWindow('mouseup', { button: 0, clientX: 820, clientY: 300 });
const panDuringStrokeContribution = vm.runInContext('practiceStats.getStrokeDistanceCssPx()', sandbox) - beforePanDuringStroke;
assert(Math.abs(panDuringStrokeContribution - 20) < 1e-9, `pan movement must be excluded from drawing distance, got ${panDuringStrokeContribution}`);

// Space-key drawing routes through the same lifetime tracker.
const countBeforeSpace = vm.runInContext('practiceStats.getStrokeCount()', sandbox);
sandbox.dispatchWindow('mousemove', { clientX: 900, clientY: 400 });
sandbox.dispatchWindow('keydown', { code: 'Space' });
sandbox.dispatchWindow('mousemove', { clientX: 915, clientY: 400 });
sandbox.dispatchWindow('keyup', { code: 'Space' });
assert.strictEqual(vm.runInContext('practiceStats.getStrokeCount()', sandbox), countBeforeSpace + 1, 'Space drawing should count as one stroke');

// Exact runtime redraw must route through viewport culling rather than replay
// thousands of distant strokes. One ctx.stroke() call equals one reconstructed path.
const originalStrokeLength = vm.runInContext('strokes.length', sandbox);
vm.runInContext(`
  for (let i = 0; i < 2000; i++) {
    const x = 100000 + (i % 100) * 40;
    const y = 100000 + Math.floor(i / 100) * 40;
    strokes.push({ width: 5, color: '#fff', coords: [x,y,x+10,y+10], minX:x-2.5,minY:y-2.5,maxX:x+12.5,maxY:y+12.5 });
  }
  spatialGrid.rebuild(strokes);
`, sandbox);
const strokesBeforeCullRedraw = strokeCalls;
vm.runInContext('renderFullScene()', sandbox);
const cullDrawCalls = strokeCalls - strokesBeforeCullRedraw;
assert(cullDrawCalls <= originalStrokeLength, `offscreen history should not be reconstructed; got ${cullDrawCalls} paths`);
vm.runInContext(`strokes.length = ${originalStrokeLength}; spatialGrid.rebuild(strokes);`, sandbox);

// Pan should use a compositor preview and return to an exact idle frame at mouseup.
inputSurface.dispatch('mousedown', { button: 1, clientX: 300, clientY: 200 });
assert(body.classList.contains('is-panning'), 'panning should disable live backdrop blur');
for (let i = 1; i <= 100; i++) sandbox.dispatchWindow('mousemove', { clientX: 300 + i * 0.5, clientY: 200 + i * 0.3 });
assert.strictEqual(activeRafCount(), 1, 'pan should coalesce preview styling to one RAF');
flushRaf();
assert(canvas.style.transform && canvas.style.transform.includes('matrix'), 'pan should apply a temporary canvas transform');
sandbox.dispatchWindow('mouseup', { button: 1, clientX: 350, clientY: 230 });
assert(!body.classList.contains('is-panning'), 'panning interaction class should clear at mouseup');
assert.strictEqual(canvas.style.transform, '', 'mouseup exact commit should clear preview transform');
assert.strictEqual(activeRafCount(), 0, 'pan exact commit must return to idle');

// Expensive scenes back off intermediate exact pan commits beyond the old fixed 33ms cadence.
vm.runInContext('recentExactRenderMsEMA = 40; lastExactCommitTime = performance.now();', sandbox);
inputSurface.dispatch('mousedown', { button: 1, clientX: 500, clientY: 300 });
sandbox.dispatchWindow('mousemove', { clientX: 510, clientY: 305 });
flushRaf();
assert(canvas.style.transform.includes('matrix'));
advanceTime(34);
assert(canvas.style.transform.includes('matrix'), 'adaptive scheduler should hold preview when recent redraws are expensive');
sandbox.dispatchWindow('mouseup', { button: 1, clientX: 510, clientY: 305 });
assert.strictEqual(canvas.style.transform, '');

// Large exposed pan regions force an exact refresh quickly instead of showing blank edges.
vm.runInContext('recentExactRenderMsEMA = 40; lastExactCommitTime = performance.now();', sandbox);
inputSurface.dispatch('mousedown', { button: 1, clientX: 500, clientY: 300 });
sandbox.dispatchWindow('mousemove', { clientX: 900, clientY: 300 });
advanceTime(0);
assert(vm.runInContext('cameraStatesMatch()', sandbox), 'large pan exposure should force an immediate exact commit');
sandbox.dispatchWindow('mouseup', { button: 1, clientX: 900, clientY: 300 });

// Wheel bursts use one preview RAF and a short-lived timer, then exact commit.
inputSurface.dispatch('wheel', { deltaY: -1, clientX: 300, clientY: 200 });
inputSurface.dispatch('wheel', { deltaY: -1, clientX: 300, clientY: 200 });
assert.strictEqual(activeRafCount(), 1, 'multiple wheel events should coalesce to one preview RAF');
flushRaf();
assert(canvas.style.transform.includes('matrix'), 'wheel should preview via compositor transform');
advanceTime(71);
assert.strictEqual(canvas.style.transform, '', 'wheel idle timer should exact-commit and clear preview');
assert.strictEqual(activeRafCount(), 0, 'wheel camera work must return to idle');

// Beginning a stroke during a pending preview must synchronize first.
inputSurface.dispatch('wheel', { deltaY: 1, clientX: 400, clientY: 250 });
flushRaf();
assert(canvas.style.transform.includes('matrix'));
inputSurface.dispatch('mousedown', { button: 0, clientX: 410, clientY: 260 });
assert.strictEqual(canvas.style.transform, '', 'beginStroke should force exact camera synchronization');
sandbox.dispatchWindow('mouseup', { button: 0, clientX: 420, clientY: 260 });

// Resize events coalesce and a same-size resize does not queue a second full redraw.
sandbox.dispatchWindow('resize', {});
sandbox.dispatchWindow('resize', {});
assert.strictEqual(activeRafCount(), 1, 'resize bursts should coalesce into one RAF');
flushRaf();
assert.strictEqual(activeRafCount(), 0, 'no-op resize should not trigger a redundant backing-store redraw');

// Main-thread fallback accepts the same flat-coordinate payload as the worker.
vm.runInContext(`
  globalThis.__fallbackResults = [];
  globalThis.__fallbackEngine = createRecognitionEngine(r => globalThis.__fallbackResults.push(...r));
  globalThis.__circleCoords = [];
  for (let i = 0; i <= 80; i++) {
    const t = Math.PI * 2 * i / 80;
    globalThis.__circleCoords.push(100 + 60 * Math.cos(t), 100 + 60 * Math.sin(t));
  }
  globalThis.__fallbackEngine.addStroke({
    id: 99999, startTime: 0, endTime: 100, scale: 1,
    bbox: { minX: 40, minY: 40, maxX: 160, maxY: 160 }
  }, globalThis.__circleCoords);
`, sandbox);
assert(vm.runInContext('__fallbackResults.some(r => r.name === "Circle")', sandbox), 'fallback should classify flat-coordinate payloads');

// A bare click creates no accepted path and must not count as practice.
const countBeforeZeroClick = vm.runInContext('practiceStats.getStrokeCount()', sandbox);
const distanceBeforeZeroClick = vm.runInContext('practiceStats.getStrokeDistanceCssPx()', sandbox);
inputSurface.dispatch('mousedown', { button: 0, clientX: 500, clientY: 500 });
sandbox.dispatchWindow('mouseup', { button: 0, clientX: 500, clientY: 500 });
assert.strictEqual(vm.runInContext('practiceStats.getStrokeCount()', sandbox), countBeforeZeroClick);
assert.strictEqual(vm.runInContext('practiceStats.getStrokeDistanceCssPx()', sandbox), distanceBeforeZeroClick);

// Clear removes spatial/history state and all v3 chunks without touching any lifetime counters.
const practiceBeforeClear = vm.runInContext('practiceStats.snapshot()', sandbox);
clearBtn.dispatch('click', {});
flushRaf();
const cleared = JSON.parse(storage.get('art-trainer-strokes'));
assert.strictEqual(cleared.version, 3);
assert.strictEqual(cleared.strokeCount, 0);
assert.strictEqual(cleared.chunkCount, 0);
assert.strictEqual(storage.get('art-trainer-strokes:v3:chunk:0'), undefined);
assert.strictEqual(storage.get('art-trainer-shape-counts'), JSON.stringify({ Triangle: 850, Square: 876, Circle: 1002 }));
assert.deepStrictEqual(vm.runInContext('practiceStats.snapshot()', sandbox), practiceBeforeClear, 'Clear Canvas must preserve lifetime stroke count and distance');
assert.strictEqual(activeRafCount(), 0, 'clear redraw must return to idle');

console.log('Main runtime smoke passed: counts preserved, v3 chunk storage, camera preview/commit, idle rendering, safe clear.');
