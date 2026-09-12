const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.join(__dirname, '..');

function eventTarget(extra = {}) {
  const listeners = new Map();
  const classes = new Set();
  const attributes = new Map();
  const target = Object.assign({
    style: { setProperty(name, value) { this[name] = value; } },
    classList: {
      add(...names) { for (const n of names) classes.add(n); },
      remove(...names) { for (const n of names) classes.delete(n); },
      toggle(name, force) { if (force === true) classes.add(name); else if (force === false) classes.delete(name); else if (classes.has(name)) classes.delete(name); else classes.add(name); },
      contains(name) { return classes.has(name); }
    },
    parentElement: null,
    children: [],
    appendChild(child) { this.children.push(child); child.parentElement = this; return child; },
    removeChild(child) { const i = this.children.indexOf(child); if (i >= 0) this.children.splice(i, 1); },
    setAttribute(name, value) { attributes.set(name, String(value)); this[name] = String(value); },
    getAttribute(name) { return attributes.has(name) ? attributes.get(name) : null; },
    querySelectorAll(selector) {
      const out = [];
      const className = typeof selector === 'string' && selector.startsWith('.') ? selector.slice(1) : null;
      const visit = node => {
        for (const child of node.children || []) {
          const named = String(child.className || '').split(/\s+/).includes(className);
          if (className && (named || child.classList?.contains(className))) out.push(child);
          visit(child);
        }
      };
      if (className) visit(this);
      return out;
    },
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
  return target;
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
const cornerCountHud = hudCount();
const shapeRowTriangle = eventTarget();
const shapeRowSquare = eventTarget();
const shapeRowCircle = eventTarget();
const practiceRowStrokes = eventTarget();
const practiceRowCorners = eventTarget();
const statsDrawer = eventTarget({ hidden: true });
const statsClose = eventTarget();
const statsEyebrow = eventTarget({ textContent: '' });
const statsTitle = eventTarget({ textContent: '' });
const statsSubnav = eventTarget({ hidden: true });
const statsContent = eventTarget({ className: 'stats-drawer-content' });
const utilityHistory = eventTarget();
const utilityRelationships = eventTarget();
const utilitySettings = eventTarget();
const utilityRandomizer = eventTarget();
const promptCard = eventTarget({ hidden: true });
const promptClose = eventTarget();
const promptIdle = eventTarget();
const promptActive = eventTarget({ hidden: true });
const promptComplete = eventTarget({ hidden: true });
const promptTitle = eventTarget({ textContent: '' });
const promptReference = eventTarget({ innerHTML: '', textContent: '' });
const promptInstruction = eventTarget({ textContent: '' });
const promptRandomize = eventTarget();
const promptSkip = eventTarget();
const promptMode2d = eventTarget();
const promptModeMixed = eventTarget();
const promptMode3d = eventTarget();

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
  'count-distance': strokeDistanceHud,
  'count-corners': cornerCountHud,
  'shape-row-triangle': shapeRowTriangle,
  'shape-row-square': shapeRowSquare,
  'shape-row-circle': shapeRowCircle,
  'practice-row-strokes': practiceRowStrokes,
  'practice-row-corners': practiceRowCorners,
  'stats-drawer': statsDrawer,
  'stats-close': statsClose,
  'stats-eyebrow': statsEyebrow,
  'stats-title': statsTitle,
  'stats-subnav': statsSubnav,
  'stats-content': statsContent,
  'utility-history': utilityHistory,
  'utility-relationships': utilityRelationships,
  'utility-settings': utilitySettings,
  'utility-randomizer': utilityRandomizer,
  'prompt-card': promptCard,
  'prompt-close': promptClose,
  'prompt-idle': promptIdle,
  'prompt-active': promptActive,
  'prompt-complete': promptComplete,
  'prompt-title': promptTitle,
  'prompt-reference': promptReference,
  'prompt-instruction': promptInstruction,
  'prompt-randomize': promptRandomize,
  'prompt-skip': promptSkip,
  'prompt-mode-2d': promptMode2d,
  'prompt-mode-mixed': promptModeMixed,
  'prompt-mode-3d': promptMode3d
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
    visibilityState: 'visible',
    addEventListener() {},
    getElementById: id => elements[id] || null,
    querySelector: selector => selector === '.tool-group' ? toolGroup : null,
    createElement(tag) {
      if (tag === 'canvas') return eventTarget({ width: 0, height: 0, getContext: () => ctx, toDataURL: () => 'data:', toBlob: fn => fn({}) });
      return eventTarget({ click() {}, textContent: '', tabIndex: -1 });
    },
    createElementNS() {
      const el = eventTarget({ textContent: '', tabIndex: -1 });
      el.setAttribute = function(name, value) { this[name] = String(value); };
      el.querySelectorAll = () => [];
      return el;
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
  'js/corner-analysis.js',
  'js/stroke-direction-analysis.js',
  'js/shape-counts.js',
  'js/practice-stats.js',
  'js/stroke-direction-stats.js',
  'js/shape-variation-stats.js',
  'js/coverage-analysis.js',
  'js/history-stats.js',
  'js/shape-relationship-analysis.js',
  'js/shape-relationship-stats.js',
  'js/prompt-session.js',
  'js/prompt-stats.js',
  'js/form-practice-stats.js',
  'js/form-reference.js',
  'js/prompt-generator.js',
  'js/prompt-matcher.js',
  'js/form-detector.js',
  'js/form-attempt-matcher.js',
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
function findByClass(root, className) {
  if (!root) return null;
  const own = String(root.className || '').split(/\s+/).includes(className) || root.classList?.contains(className);
  if (own) return root;
  for (const child of root.children || []) {
    const found = findByClass(child, className);
    if (found) return found;
  }
  return null;
}
function descendantText(root) {
  if (!root) return '';
  return [root.textContent || '', ...(root.children || []).map(descendantText)].join(' ');
}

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
assert.strictEqual(String(cornerCountHud.innerText), '0');
assert.strictEqual(storage.get('art-trainer-practice-stats'), undefined, 'loading telemetry must not create storage eagerly');
assert.strictEqual(storage.get('art-trainer-shape-variation-stats'), undefined, 'loading variation telemetry must not create storage eagerly');
assert.strictEqual(storage.get('art-trainer-shape-counts'), JSON.stringify({ Triangle: 850, Square: 876, Circle: 1002 }));

// Phase 9 form completion must reject stale async tokens and briefly show a
// completion acknowledgement before automatically advancing to the next prompt.
vm.runInContext(`
  globalThis.__promptFormTarget = PromptGenerator.generate({ mode:'3d', seed:1234, telemetry:{} });
  promptSession.start(globalThis.__promptFormTarget, recognitionStrokeId);
  globalThis.__promptFormSnap = promptSession.snapshot();
  globalThis.__promptFormStrokes = FormReference.templateStrokes(globalThis.__promptFormTarget.match.template).map((coords, i) => ({ id:i+1, coords }));
  renderPromptCard();
`, sandbox);
assert.strictEqual(vm.runInContext('promptSession.snapshot().state', sandbox), 'active');
vm.runInContext(`formRecognitionEngine.analyze({ promptId:__promptFormTarget.promptId, generation:__promptFormSnap.generation + 1, revision:0, target:__promptFormTarget, strokes:__promptFormStrokes })`, sandbox);
assert.strictEqual(vm.runInContext('promptSession.snapshot().state', sandbox), 'active', 'stale form result must not complete the prompt');
vm.runInContext(`formRecognitionEngine.analyze({ promptId:__promptFormTarget.promptId, generation:__promptFormSnap.generation, revision:0, target:__promptFormTarget, strokes:__promptFormStrokes })`, sandbox);
assert.strictEqual(vm.runInContext('promptSession.snapshot().state', sandbox), 'completing', 'matching current form result should enter the recognition acknowledgement state');
assert.strictEqual(promptComplete.hidden, false, 'completed prompt should visibly acknowledge recognition');
advanceTime(650);
assert.strictEqual(promptComplete.hidden, true, 'completion acknowledgement should clear without leaving a timer loop');
assert.strictEqual(vm.runInContext('promptSession.snapshot().state', sandbox), 'active', 'recognized prompt should automatically advance to another active prompt');
assert.strictEqual(vm.runInContext('formPracticeStats.snapshot().total', sandbox), 1, 'accepted 3D prompt should record one form-practice sample');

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
assert.strictEqual(vm.runInContext('strokeDirectionStats.snapshot().runCount', sandbox), 1, 'straight gesture should contribute one direction run');
assert.strictEqual(vm.runInContext('strokeDirectionStats.snapshot().countBins["0"]', sandbox), 1, 'left-to-right gesture should occupy the 0-5 degree bin');
const firstDistance = vm.runInContext('practiceStats.getStrokeDistanceCssPx()', sandbox);
assert(Math.abs(firstDistance - 25) < 1e-9, `accepted client-space path should total 25 CSS px, got ${firstDistance}`);
assert.strictEqual(String(strokeCountHud.innerText), '1');
assert.strictEqual(String(strokeDistanceHud.innerText), '0.66 cm');
assert.strictEqual(String(cornerCountHud.innerText), '0');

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
assert.strictEqual(savedPracticeAfterFirstStroke.cornerCount, 0);
assert(Math.abs(savedPracticeAfterFirstStroke.strokeDistanceCssPx - 25) < 1e-9);
const savedDirectionAfterFirstStroke = JSON.parse(storage.get('art-trainer-stroke-direction-stats'));
assert.strictEqual(savedDirectionAfterFirstStroke.runCount, 1);
assert.strictEqual(savedDirectionAfterFirstStroke.countBins['0'], 1);
assert(Math.abs(savedDirectionAfterFirstStroke.straightDistanceCssPx - 25) < 1e-9);

practiceRowStrokes.dispatch('click', {});
assert.strictEqual(statsDrawer.hidden, false, 'stroke HUD row should open the shared stats drawer');
assert.strictEqual(String(statsTitle.textContent), 'Stroke directions');
assert(descendantText(statsContent).includes('Straight runs'), 'stroke drawer should contain straight-run totals');
assert(descendantText(statsContent).includes('1 / 72 bins'), 'stroke drawer should contain direction coverage');
assert(findByClass(statsContent, 'direction-rose'), 'stroke drawer should contain the direction map');
assert(!findByClass(statsContent, 'angle-coverage-bars'), 'stroke drawer must not contain corner-angle bars');

practiceRowCorners.dispatch('click', {});
assert.strictEqual(statsDrawer.hidden, false, 'corner HUD row should switch the existing drawer instead of opening another inspector');
assert.strictEqual(String(statsTitle.textContent), 'Corner angles');
assert(findByClass(statsContent, 'angle-coverage-bars'), 'corner drawer should contain angle bars');
assert(!findByClass(statsContent, 'direction-rose'), 'corner drawer must not contain the direction map');
statsClose.dispatch('click', {});
assert.strictEqual(statsDrawer.hidden, true, 'shared stats drawer should close cleanly');
practiceRowStrokes.dispatch('click', {});
sandbox.dispatchWindow('keydown', { key: 'Escape', code: 'Escape', target: {} });
assert.strictEqual(statsDrawer.hidden, true, 'Escape should close the shared stats drawer');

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

// One-stroke corner telemetry should count meaningful corners and bucket their angles.
const cornersBeforeL = vm.runInContext('practiceStats.getCornerCount()', sandbox);
const binsBeforeL = vm.runInContext('practiceStats.getAngleBins()', sandbox);
vm.runInContext('cameraX = 0; cameraY = 0; committedCameraX = 0; committedCameraY = 0; scale = 1; committedScale = 1; canvasViewIsValid = true;', sandbox);
inputSurface.dispatch('mousedown', { button: 0, clientX: 100, clientY: 600 });
sandbox.dispatchWindow('mousemove', { clientX: 100, clientY: 680 });
sandbox.dispatchWindow('mousemove', { clientX: 180, clientY: 680 });
sandbox.dispatchWindow('mouseup', { button: 0, clientX: 180, clientY: 680 });
assert.strictEqual(vm.runInContext('practiceStats.getCornerCount()', sandbox), cornersBeforeL + 1, 'L stroke should count one corner');
assert.strictEqual(String(cornerCountHud.innerText), String(cornersBeforeL + 1));
assert.strictEqual(vm.runInContext('practiceStats.getAngleBins()["90-120"]', sandbox), binsBeforeL['90-120'] + 1, 'right angle should land in the 90-120 bucket');

const cornersBeforeZig = vm.runInContext('practiceStats.getCornerCount()', sandbox);
const binsBeforeZig = vm.runInContext('practiceStats.getAngleBins()', sandbox);
inputSurface.dispatch('mousedown', { button: 0, clientX: 250, clientY: 600 });
sandbox.dispatchWindow('mousemove', { clientX: 290, clientY: 560 });
sandbox.dispatchWindow('mousemove', { clientX: 330, clientY: 600 });
sandbox.dispatchWindow('mousemove', { clientX: 370, clientY: 560 });
sandbox.dispatchWindow('mousemove', { clientX: 410, clientY: 600 });
sandbox.dispatchWindow('mouseup', { button: 0, clientX: 410, clientY: 600 });
assert.strictEqual(vm.runInContext('practiceStats.getCornerCount()', sandbox), cornersBeforeZig + 3, 'zigzag should contribute multiple corners');
assert.strictEqual(vm.runInContext('practiceStats.getAngleBins()["90-120"]', sandbox), binsBeforeZig['90-120'] + 3, 'zigzag corners should land in the right-angle bucket');

// Successful recognition should increment primitive count and exactly one variation sample.
const circleCountBeforeVariation = vm.runInContext("shapeCountsStore.get('Circle')", sandbox);
vm.runInContext(`
  globalThis.__variationCircle = [];
  for (let i = 0; i <= 96; i++) {
    const t = Math.PI * 2 * i / 96;
    globalThis.__variationCircle.push(500 + 80 * Math.cos(t), 300 + 80 * Math.sin(t));
  }
  recognitionEngine.addStroke({
    id: 777001,
    startTime: 0,
    endTime: 120,
    scale: 1,
    scaleMin: 1,
    scaleMax: 1,
    bbox: { minX: 420, minY: 220, maxX: 580, maxY: 380 }
  }, globalThis.__variationCircle);
`, sandbox);
assert.strictEqual(vm.runInContext("shapeCountsStore.get('Circle')", sandbox), circleCountBeforeVariation + 1);
assert.strictEqual(vm.runInContext('shapeVariationStats.getShape("Circle").recognizedSamples', sandbox), 1);
assert.strictEqual(vm.runInContext('shapeVariationStats.getShape("Circle").size.count', sandbox), 1);
assert.strictEqual(vm.runInContext('shapeVariationStats.getShape("Circle").rotation.undefined', sandbox), 1, 'round circle rotation should be factually undefined');
shapeRowCircle.dispatch('click', {});
assert.strictEqual(statsDrawer.hidden, false, 'shape HUD row should open the shared stats drawer');
assert.strictEqual(String(statsTitle.textContent), 'Circle');
assert.strictEqual(statsSubnav.hidden, false, 'shape drawer should expose Overview / Distribution / Map subviews');
assert.strictEqual(statsSubnav.children.length, 3);
assert(descendantText(statsContent).includes('Recorded variation samples'), 'shape drawer should default to Overview');
assert(descendantText(statsContent).includes('1'), 'shape overview should show the recorded sample');

// Open Distribution explicitly; the tall Phase 7 stack is now split into a
// compact subview while preserving the exact histogram hover tooltips.
statsSubnav.children[1].dispatch('click', {});
assert.strictEqual(vm.runInContext('statsDrawerState.shapeView', sandbox), 'distribution');
const hoverSlot = findByClass(statsContent, 'variation-bar-slot');
assert(hoverSlot, 'shape Distribution view should render full-height hover slots');
hoverSlot.dispatch('mouseenter', { clientX: 500, clientY: 300 });
assert.strictEqual(vm.runInContext('variationBarTooltip.hidden', sandbox), false, 'hovering a bar should show an immediate count tooltip');
const hoverTooltipText = vm.runInContext('variationBarTooltip.textContent', sandbox);
assert(/^1 sample · /.test(hoverTooltipText), `tooltip should put sample count first, got: ${hoverTooltipText}`);
assert(/ px$/.test(hoverTooltipText), `size tooltip should identify the represented size range, got: ${hoverTooltipText}`);
assert.strictEqual(vm.runInContext('formatRotationDistributionRange(17, 17, 180)', sandbox), '85–90°');
assert.strictEqual(vm.runInContext('formatProportionDistributionRange(1, 1)', sandbox), '1.09:1–1.19:1');
hoverSlot.dispatch('mouseleave', { clientX: 500, clientY: 300 });
assert.strictEqual(vm.runInContext('variationBarTooltip.hidden', sandbox), true, 'leaving a bar should hide the tooltip');

shapeRowSquare.dispatch('click', {});
assert.strictEqual(String(statsTitle.textContent), 'Square');
assert.strictEqual(vm.runInContext('statsDrawerState.shapeView', sandbox), 'distribution', 'shape switching should preserve the selected subview');
statsClose.dispatch('click', {});
assert.strictEqual(statsDrawer.hidden, true, 'shape drawer should close cleanly');

// Phase 8 utility buttons share the same drawer without introducing separate panels.
utilityHistory.dispatch('click', {});
assert.strictEqual(String(statsTitle.textContent), 'History');
assert.strictEqual(statsSubnav.hidden, false);
assert.strictEqual(statsSubnav.children.length, 4, 'History should expose Overview / Shapes / Coverage / Prompts');
assert(descendantText(statsContent).includes('History recorded since'), 'History should disclose its factual start date');
utilityRelationships.dispatch('click', {});
assert.strictEqual(String(statsTitle.textContent), 'Relationships');
assert.strictEqual(statsSubnav.children.length, 3, 'Relationships should expose Overview / Pairs / Canvas');
utilitySettings.dispatch('click', {});
assert.strictEqual(String(statsTitle.textContent), 'Settings');
assert(descendantText(statsContent).includes('Reset all counters and telemetry'), 'Settings should expose the master telemetry reset');
assert(descendantText(statsContent).includes('Coverage has no separate reset'), 'Coverage must remain derived instead of independently resettable');
assert(descendantText(statsContent).includes('Prompt Randomizer statistics'), 'Settings should expose prompt reset');
assert(descendantText(statsContent).includes('3D Form Practice statistics'), 'Settings should expose 3D form reset');
statsClose.dispatch('click', {});
vm.runInContext('shapeVariationStats.flush()', sandbox);
assert.strictEqual(JSON.parse(storage.get('art-trainer-shape-variation-stats')).Circle.recognizedSamples, 1);

// Clear removes spatial/history state and all v3 chunks without touching any lifetime counters.
const practiceBeforeClear = vm.runInContext('practiceStats.snapshot()', sandbox);
clearBtn.dispatch('click', {});
flushRaf();
const cleared = JSON.parse(storage.get('art-trainer-strokes'));
assert.strictEqual(cleared.version, 3);
assert.strictEqual(cleared.strokeCount, 0);
assert.strictEqual(cleared.chunkCount, 0);
assert.strictEqual(storage.get('art-trainer-strokes:v3:chunk:0'), undefined);
assert.strictEqual(storage.get('art-trainer-shape-counts'), JSON.stringify({ Triangle: 850, Square: 876, Circle: circleCountBeforeVariation + 1 }));
assert.strictEqual(vm.runInContext('shapeVariationStats.getShape("Circle").recognizedSamples', sandbox), 1, 'Clear Canvas must preserve variation telemetry');
assert.deepStrictEqual(vm.runInContext('practiceStats.snapshot()', sandbox), practiceBeforeClear, 'Clear Canvas must preserve lifetime stroke count and distance');
assert.strictEqual(activeRafCount(), 0, 'clear redraw must return to idle');

// Master telemetry reset must not touch the drawing store or the in-memory drawing.
vm.runInContext(`
  strokes.push({ width: 5, color: '#fff', coords: [10,10,20,20], minX:7.5,minY:7.5,maxX:22.5,maxY:22.5 });
  spatialGrid.rebuild(strokes);
  hasUnsavedChanges = true;
  window.saveSession();
`, sandbox);
const drawingCountBeforeMasterReset = vm.runInContext('strokes.length', sandbox);
const persistedDrawingCountBeforeMasterReset = JSON.parse(storage.get('art-trainer-strokes')).strokeCount;
assert.strictEqual(drawingCountBeforeMasterReset, 1);
assert.strictEqual(persistedDrawingCountBeforeMasterReset, 1);
const masterResetResult = vm.runInContext("performResetDomain('all-telemetry')", sandbox);
assert.strictEqual(masterResetResult.ok, true);
assert.strictEqual(vm.runInContext('strokes.length', sandbox), drawingCountBeforeMasterReset, 'master telemetry reset must preserve in-memory drawing');
assert.strictEqual(JSON.parse(storage.get('art-trainer-strokes')).strokeCount, persistedDrawingCountBeforeMasterReset, 'master telemetry reset must preserve persisted drawing');
assert.strictEqual(JSON.stringify(vm.runInContext('shapeCountsStore.snapshot()', sandbox)), JSON.stringify({Triangle:0,Square:0,Circle:0}));
assert.strictEqual(vm.runInContext('practiceStats.getStrokeCount()', sandbox), 0);
assert.strictEqual(vm.runInContext('shapeRelationshipStats.canvasSnapshot().instances.length', sandbox), 0);

console.log('Main runtime smoke passed: counts preserved, v3 chunk storage, camera preview/commit, Phase 9 prompt integration, idle rendering, safe clear.');
