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
      // Canvas input is modelled as Pointer Events. Unless a scenario says otherwise it
      // describes a primary mouse, so existing gestures keep their original meaning.
      if (/^pointer(down|move|up|cancel)$/.test(type)) {
        if (event.pointerId === undefined) event.pointerId = 1;
        if (event.pointerType === undefined) event.pointerType = 'mouse';
        if (event.isPrimary === undefined) event.isPrimary = true;
      }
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
let clearRectCalls = 0;
let drawImageCalls = 0;
let clipCalls = 0;
let contextOptions = null;
const ctx = {
  save() {}, restore() {}, setTransform() {}, fillRect() {}, beginPath() {},
  moveTo() {}, lineTo() {}, stroke() { strokeCalls++; }, translate() {}, scale() {}, clearRect() { clearRectCalls++; },
  drawImage() { drawImageCalls++; }, rect() {}, clip() { clipCalls++; },
  fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: '', lineJoin: '', globalCompositeOperation: 'source-over'
};

const canvas = eventTarget({
  width: 0, height: 0,
  getContext: (type, options) => { contextOptions = options || null; return ctx; },
  toDataURL: () => 'data:image/png;base64,',
  toBlob: fn => fn({})
});
const inputSurface = eventTarget();
// Pointer capture is part of the canvas input contract. Record calls so the smoke
// test can assert that a gesture owns its pointer and releases it again.
const capturedPointers = new Set();
inputSurface.setPointerCapture = id => { capturedPointers.add(id); };
inputSurface.releasePointerCapture = id => { capturedPointers.delete(id); };
inputSurface.hasPointerCapture = id => capturedPointers.has(id);
const brush = eventTarget({ value: '1', min: '1', max: '100' });
const sizeDisplay = eventTarget({ textContent: '' });
const cursor = eventTarget();
const glideIndicatorEl = eventTarget();
const glideIndicatorDotEl = eventTarget();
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
const promptReferenceSvg = eventTarget({ viewBox: '0 0 220 180' });
promptReference.querySelector = selector => selector === 'svg.prompt-reference-svg' ? promptReferenceSvg : null;
const promptInstruction = eventTarget({ textContent: '' });
const promptApproximation = eventTarget({ textContent: '' });
const promptCountElements = { line: eventTarget({ textContent: '' }), shape: eventTarget({ textContent: '' }), angle: eventTarget({ textContent: '' }), mixed: eventTarget({ textContent: '' }) };
const promptTally = eventTarget({ textContent: '' });
const promptCompleteText = eventTarget({ textContent: '' });
const traceReferenceLayer = eventTarget({ hidden: true, ownerDocument: null, replaceChildren(...children) { this.children = children; for (const child of children) child.parentElement = this; } });
const traceActualWidth = eventTarget({ textContent: '' });
const zoomIndicatorEl = eventTarget({ textContent: '100%', hidden: false });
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
  'glide-indicator': glideIndicatorEl,
  'glide-indicator-dot': glideIndicatorDotEl,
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
  'prompt-approximation': promptApproximation,
  'prompt-count-line': promptCountElements.line,
  'prompt-count-shape': promptCountElements.shape,
  'prompt-count-angle': promptCountElements.angle,
  'prompt-count-mixed': promptCountElements.mixed,
  'prompt-tally': promptTally,
  'prompt-complete-text': promptCompleteText,
  'trace-reference-layer': traceReferenceLayer,
  'trace-actual-width': traceActualWidth,
  'zoom-indicator': zoomIndicatorEl,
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
let failNativeWriteKey=null;
let nativeWriteFault=null;
let nativeRemoveFault=null;
let nativeOperations=null;

const windowTarget = eventTarget();
const documentListeners = new Map();
function dispatchDocument(type, event = {}) { for (const fn of documentListeners.get(type) || []) fn(event); }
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
    setItem: (key, value) => { key=String(key);value=String(value);if(key===failNativeWriteKey||nativeWriteFault?.(key,value))throw new Error('injected storage failure');storage.set(key,value);nativeOperations?.push({op:'set',key,value}); },
    removeItem: key => {key=String(key);if(nativeRemoveFault?.(key))throw new Error('injected storage removal failure');storage.delete(key);nativeOperations?.push({op:'remove',key});}
  },
  document: {
    body,
    visibilityState: 'visible',
    pointerLockElement: null,
    addEventListener(type, fn) { if (!documentListeners.has(type)) documentListeners.set(type, []); documentListeners.get(type).push(fn); },
    exitPointerLock() { if (sandbox.document.pointerLockElement) { sandbox.document.pointerLockElement = null; dispatchDocument('pointerlockchange'); } },
    getElementById: id => elements[id] || null,
    querySelector: selector => selector === '.tool-group' ? toolGroup : null,
    createElement(tag) {
      if (tag === 'canvas') return eventTarget({ width: 0, height: 0, getContext: () => ctx, toDataURL: () => 'data:', toBlob: fn => fn({}) });
      return eventTarget({ click() {}, textContent: '', tabIndex: -1 });
    },
    createElementNS(_namespace, tagName) {
      const el = eventTarget({ textContent: '', tabIndex: -1, tagName, ownerDocument: sandbox.document });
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
  confirm() { return true; },
  Event: function Event(type) { this.type = type; },
  Worker: class Worker { constructor() { throw new Error('file:// worker blocked'); } },
  innerWidth: 1280,
  innerHeight: 720,
  devicePixelRatio: 2,
  showDirectoryPicker: undefined
};
traceReferenceLayer.ownerDocument = sandbox.document;
Object.assign(sandbox, windowTarget);
sandbox.addEventListener = windowTarget.addEventListener.bind(windowTarget);
sandbox.dispatchWindow = windowTarget.dispatch.bind(windowTarget);
sandbox.window = sandbox;
sandbox.self = sandbox;
sandbox.global = sandbox;

vm.createContext(sandbox);
for (const file of [
  'lib/pdollar.js',
  'js/storage-adapter.js',
  'js/practice-preferences.js',
  'js/adaptive-practice-stats.js',
  'js/adaptive-selector.js',
  'js/prompt-geometry.js',
  'js/attempt-evaluator.js',
  'js/shape-classifier.js',
  'js/recognition-core.js',
  'js/stroke-optimizer.js',
  'js/stroke-store.js',
  'js/stroke-persistence.js',
  'js/spatial-index.js',
  'js/viewport-math.js',
  'js/view-zoom.js',
  'js/glide-math.js',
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
  'js/prompt-similarity.js',
  'js/trace-reference.js',
  'js/telemetry-codecs.js',
  'js/data-backup.js',
  'js/data-transaction.js',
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

assert(contextOptions && contextOptions.alpha === true, 'ink canvas should use an alpha channel above its independent background layer');
assert.strictEqual(activeRafCount(), 1, 'startup should schedule exactly one full redraw');
flushRaf();
assert(clearRectCalls > 0, 'transparent canvas rendering clears ink without painting the viewport background');
assert.strictEqual(activeRafCount(), 0, 'renderer must go idle after startup redraw');
assert.strictEqual(intervalCalls, 0, 'autosave should not use a permanent polling interval');

assert.strictEqual(String(triangle.innerText), '850');
assert.strictEqual(String(square.innerText), '876');
assert.strictEqual(String(circle.innerText), '1002');
assert.strictEqual(brush.value, '1', 'the default brush control should start at 1px');
assert.strictEqual(String(strokeCountHud.innerText), '0');
assert.strictEqual(String(strokeDistanceHud.innerText), '0 cm');
assert.strictEqual(String(cornerCountHud.innerText), '0');
assert.strictEqual(storage.get('art-trainer-practice-stats'), undefined, 'loading telemetry must not create storage eagerly');
assert.strictEqual(storage.get('art-trainer-shape-variation-stats'), undefined, 'loading variation telemetry must not create storage eagerly');
assert.strictEqual(storage.get('art-trainer-shape-counts'), JSON.stringify({ Triangle: 850, Square: 876, Circle: 1002 }));

// Category locks remain effective when a saved mode is 3D, including the
// adaptive selector's empty-candidate fallback.
vm.runInContext(`
  globalThis.__savedPromptPrefs=promptSession.state();
  promptSession.setMode('3d');promptSession.setCategory('line');
  globalThis.__lockedLine=generatePromptForCurrentMode();
  promptSession.setCategory('angle');globalThis.__lockedAngle=generatePromptForCurrentMode();
  promptSession.setMode(__savedPromptPrefs.mode);promptSession.setCategory(__savedPromptPrefs.category);
`, sandbox);
assert.strictEqual(vm.runInContext('__lockedLine.family', sandbox), 'direction');
assert.strictEqual(vm.runInContext('__lockedLine.category', sandbox), 'line');
assert.strictEqual(vm.runInContext('__lockedLine.mode', sandbox), '2d');
assert.strictEqual(vm.runInContext('__lockedAngle.family', sandbox), 'corner');
assert.strictEqual(vm.runInContext('__lockedAngle.category', sandbox), 'angle');
assert.strictEqual(vm.runInContext('__lockedAngle.mode', sandbox), '2d');

// Primitive candidate leaves are backed by realized geometry whose actual
// descriptor matches the leaf the adaptive selector is allowed to select.
vm.runInContext(`
  globalThis.__materialized=materializeAdaptiveCells(adaptivePromptCells('shape','2d','full',901,1,[]),901,'full',1);
`, sandbox);
const materializedTriangles=vm.runInContext('__materialized.filter(x=>x.target.targetType===\'Triangle\')',sandbox);
assert(materializedTriangles.some(x=>x.descriptor.subtype==='narrow-tall'),'adaptive shape candidates must include a realizable narrow triangle leaf');
assert(vm.runInContext(`__materialized.filter(x=>x.target.targetType==='Triangle').every(x=>PromptGeometry.descriptor(x.target,1).leafKey===x.leafKey)`,sandbox),'candidate key must describe its realized target');
assert(materializedTriangles.every(x=>x.descriptor.featureKeys.includes(`shape|Triangle|subtype|${x.descriptor.subtype}`)),'triangle candidate subtype comes from side geometry');

// A selected single shape keeps its native size descriptor when tracing is
// zoomed to the 2400px control limit. The guide scale is applied at render time.
vm.runInContext(`(()=>{
  const originalSelect=AdaptiveSelector.select,oldTrace=practicePreferences.snapshot().trace;
  promptSession.setMode('2d');promptSession.setCategory('shape');
  practicePreferences.setTrace({enabled:true,opacity:.25,widthCssPx:2400});
  const selectSize=sizeBin=>({candidates})=>{const cell=candidates.find(c=>c.factory?.kind==='materialized'&&c.target.targetType==='Triangle'&&c.descriptor.sizeBin===sizeBin&&c.descriptor.subtype==='equilateral');if(!cell)throw new Error('materialized triangle size candidate is missing');return{target:cell.target,reasonCode:'collecting-sample',reasonDetails:{leafKey:cell.leafKey},selectionMetadata:{}};};
  AdaptiveSelector.select=selectSize(0);globalThis.__zoomSmallShape=generatePromptForCurrentMode();
  AdaptiveSelector.select=selectSize(2);globalThis.__zoomLargeShape=generatePromptForCurrentMode();
  AdaptiveSelector.select=originalSelect;practicePreferences.setTrace(oldTrace);
})()`,sandbox);
assert.strictEqual(vm.runInContext('__zoomSmallShape.targetType',sandbox),'Triangle');
assert.strictEqual(vm.runInContext('__zoomSmallShape.learningDescriptor.sizeBin',sandbox),0,'fitting a single target to its view must preserve its selected small learning size');
assert.strictEqual(vm.runInContext('TraceReference.contentScale(__zoomSmallShape)',sandbox),1,'a small single target keeps its real size and is never enlarged');
assert.strictEqual(vm.runInContext('TraceReference.targetViewBox(__zoomSmallShape)',sandbox),'0 0 220 180','a small single target that fits keeps the full reference stage');
assert(Math.abs(vm.runInContext('__zoomSmallShape.referenceScale/(2400/220)-TraceReference.contentScale(__zoomSmallShape)',sandbox))<1e-9,'trace scoring scale should include the same content-fit transform as the overlay');
assert.strictEqual(vm.runInContext('PromptGeometry.descriptor(__zoomSmallShape,1).sizeBin',sandbox),0,'display fitting must not inflate the learned feature size');
assert.strictEqual(vm.runInContext('__zoomLargeShape.learningDescriptor.sizeBin',sandbox),2,'large single-shape geometry must retain its selected large learning size at maximum trace zoom');

// Exercise generated line and angle prompts through the runtime path. Reverse
// lines get directional coaching while remaining active; reversed corners are
// accepted and produce one completion and one adaptive-quality observation.
vm.runInContext(`(()=>{
  const originalSelect=AdaptiveSelector.select,oldTrace=practicePreferences.snapshot().trace;
  const force=(category,predicate)=>{AdaptiveSelector.select=({candidates})=>{const cell=candidates.find(c=>c.target.category===category&&predicate(c));if(!cell)throw new Error('missing '+category+' prompt candidate');return{target:cell.target,reasonCode:'collecting-sample',reasonDetails:{leafKey:cell.leafKey},selectionMetadata:{}};};};
  promptSession.clearActive();promptSession.setMode('2d');promptSession.setCategory('line');
  practicePreferences.setTrace({enabled:true,opacity:.25,widthCssPx:320});force('line',c=>c.factory?.kind==='line'&&c.factory.orientationBin===6&&c.factory.lengthBin===1);
  if(!startRandomPrompt())throw new Error('could not activate generated line prompt');
  globalThis.__runtimeLine=promptSession.snapshot().active;
  if(__runtimeLine.target.family!=='direction'||__runtimeLine.assessmentMode!=='fixed-screen')throw new Error('line prompt did not activate with the visible trace transform');
  if(document.getElementById('prompt-instruction').textContent!=='Draw this line from the dot outward.')throw new Error('line instruction did not identify the dot direction');
  if(document.getElementById('prompt-reference').querySelector('svg.prompt-reference-svg').viewBox!==TraceReference.targetViewBox(__runtimeLine.target))throw new Error('line preview did not fit its target bounds');
  const scaledLine=PromptGeometry.scaleTarget(__runtimeLine.target,__runtimeLine.effectiveTransform.displayScale),line=PromptGeometry.targetContours(scaledLine).find(c=>!c.marker).points.slice().reverse();
  const screenLine=line.map(p=>({x:innerWidth/2+p.x-110,y:innerHeight/2+p.y-90})),flatLine=screenLine.flatMap(p=>[p.x,p.y]);
  if(!capturePromptRawEvidence({id:'runtime-reversed-line'},{directionSubpaths:[flatLine],promptBoundarySubpathIndex:0}))throw new Error('line trace evidence was not captured');
  globalThis.__runtimeLineResult=updatePromptApproximation();
  if(!__runtimeLineResult.reasonCodes.includes('line-direction'))throw new Error('reversed line was not rejected by its direction gate');
  if(document.getElementById('prompt-why')!==null)throw new Error('the prompt card no longer shows a coaching line');
  if(document.getElementById('prompt-approximation').textContent!==('Approximation: '+__runtimeLineResult.percent+'%'))throw new Error('live approximation does not show the evaluator percent');
  if(promptSession.snapshot().state!=='active')throw new Error('a reversed line must remain active');
  const guideLayer=document.getElementById('trace-reference-layer');
  if(!guideLayer.children.length||!guideLayer.children[0].querySelectorAll)throw new Error('the line guide was not rendered');
  globalThis.__runtimeLineGuide=guideLayer.children[0];
  if(!__runtimeLineGuide.children.some(node=>node.tagName==='g'&&node.children.some(child=>child.tagName==='circle')))throw new Error('the rendered line guide must show its start dot');

  promptSession.clearActive();promptSession.setCategory('angle');practicePreferences.setTrace({enabled:false,opacity:.25,widthCssPx:320});
  force('angle',c=>c.factory?.kind==='angle'&&c.factory.orientationBin===5&&c.factory.angleBin===3&&c.factory.ratioBin===1&&c.factory.sizeBin===1);
  if(!startRandomPrompt())throw new Error('could not activate generated corner prompt');
  const corner=promptSession.snapshot().active;globalThis.__runtimeCornerTarget=corner.target;
  corner.target.instruction='Draw the old restored wording';renderPromptCard();
  if(document.getElementById('prompt-instruction').textContent!=='Draw this corner in one continuous stroke, starting at either end.')throw new Error('legacy corner instruction was not normalized to either-end guidance');
  const reverseCorner=PromptGeometry.targetContours(corner.target).find(c=>!c.marker).points.slice().reverse().map(p=>({x:p.x+31,y:p.y-17}));
  if(!capturePromptRawEvidence({id:'runtime-reversed-corner'},{directionSubpaths:[reverseCorner.flatMap(p=>[p.x,p.y])],promptBoundarySubpathIndex:0}))throw new Error('corner evidence was not captured');
  globalThis.__runtimeCornerResult=updatePromptApproximation();
  if(!__runtimeCornerResult.accepted)throw new Error('the runtime rejected a reversed exact corner');
  globalThis.__runtimeQualityBefore=adaptivePracticeStats.snapshot().qualityObservationCount;
  globalThis.__runtimeCompletedBefore=promptStats.snapshot().completed;
  if(!completeActivePrompt({source:'runtime-corner-evaluator',evaluatorResult:__runtimeCornerResult}))throw new Error('accepted reversed corner did not complete');
  globalThis.__runtimeQualityAfter=adaptivePracticeStats.snapshot().qualityObservationCount;
  globalThis.__runtimeCompletedAfter=promptStats.snapshot().completed;
  if(completeActivePrompt({source:'duplicate-runtime-completion',evaluatorResult:__runtimeCornerResult}))throw new Error('duplicate completion should not emit a second terminal event');
  globalThis.__runtimeQualityAfterDuplicate=adaptivePracticeStats.snapshot().qualityObservationCount;
  globalThis.__runtimeCompletedAfterDuplicate=promptStats.snapshot().completed;
  AdaptiveSelector.select=originalSelect;practicePreferences.setTrace(oldTrace);
})()`,sandbox);
assert.strictEqual(vm.runInContext('__runtimeLine.assessmentMode',sandbox),'fixed-screen');
assert.strictEqual(vm.runInContext('__runtimeLineResult.accepted',sandbox),false);
assert.strictEqual(vm.runInContext('__runtimeCornerResult.accepted',sandbox),true);
assert.strictEqual(vm.runInContext('__runtimeCompletedAfter-__runtimeCompletedBefore',sandbox),1,'accepted reverse corner must record one terminal completion');
assert.strictEqual(vm.runInContext('__runtimeQualityAfter-__runtimeQualityBefore',sandbox),1,'accepted reverse corner must emit one adaptive quality observation');
assert.strictEqual(vm.runInContext('__runtimeQualityAfterDuplicate',sandbox),vm.runInContext('__runtimeQualityAfter',sandbox),'duplicate completion must not retrain adaptive quality');
assert.strictEqual(vm.runInContext('__runtimeCompletedAfterDuplicate',sandbox),vm.runInContext('__runtimeCompletedAfter',sandbox),'duplicate completion must not double-count terminal telemetry');
vm.runInContext(`(()=>{if(promptCompletionTimer!==null){clearTimeout(promptCompletionTimer);promptCompletionTimer=null;}promptCompletionAck=null;promptSession.clearActive();renderPromptCard();})()`,sandbox);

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
vm.runInContext(`formRecognitionEngine.analyze({ promptId:__promptFormTarget.promptId, generation:__promptFormSnap.generation, revision:0, targetRevision:__promptFormSnap.active.targetRevision+1, target:__promptFormTarget, strokes:__promptFormStrokes })`, sandbox);
assert.strictEqual(vm.runInContext('promptSession.snapshot().state', sandbox), 'active', 'a result from a prior trace-target revision must be rejected');
vm.runInContext(`formRecognitionEngine.analyze({ promptId:__promptFormTarget.promptId, generation:__promptFormSnap.generation, revision:0, targetRevision:__promptFormSnap.active.targetRevision, target:__promptFormTarget, strokes:__promptFormStrokes })`, sandbox);
assert.strictEqual(vm.runInContext('promptSession.snapshot().state', sandbox), 'completing', 'matching current form result should enter the recognition acknowledgement state');
assert.strictEqual(promptComplete.hidden, false, 'completed prompt should visibly acknowledge recognition');
advanceTime(650);
assert.strictEqual(promptComplete.hidden, true, 'completion acknowledgement should clear without leaving a timer loop');
assert.strictEqual(vm.runInContext('promptSession.snapshot().state', sandbox), 'active', 'recognized prompt should automatically advance to another active prompt');
assert.strictEqual(vm.runInContext('formPracticeStats.snapshot().total', sandbox), 1, 'accepted 3D prompt should record one form-practice sample');

// F3: queueFormPromptAnalysis must retain the scale from the persisted visible
// guide after either hiding the guide or setting its opacity to zero. Hidden
// analysis allows translation, and a viewport change must not reset that scale.
const f3Cases=[['Box'],['TriangularPrism'],['Cylinder'],['Pyramid'],['Sphere'],['Cone'],['Box','Cylinder']];
let f3Seed=700;
for(const forms of f3Cases){
  for(const hideMode of ['trace-off','opacity-zero']){
    const formsJson=JSON.stringify(forms),modeJson=JSON.stringify(hideMode);
    vm.runInContext(`(()=>{
      globalThis.__f3Forms=${formsJson};globalThis.__f3HideMode=${modeJson};
      globalThis.__f3OriginalTarget=__f3Forms.length===1
        ?PromptGenerator.realizeStructure({mode:'3d',family:'form',category:'shape',form:__f3Forms[0]},{seed:${f3Seed},mode:'3d',profile:'varied'})
        :PromptGenerator.realizeStructure({mode:'3d',family:'formComposition',category:'shape',forms:__f3Forms,count:2},{seed:${f3Seed},mode:'3d',profile:'varied'});
      promptSession.clearActive();promptSession.start(__f3OriginalTarget,recognitionStrokeId);clearPromptCandidateEvidence();
      changeTracePreferences({enabled:true,opacity:.25,widthCssPx:320});
      promptSession.persist();
      globalThis.__f3ReloadedSession=PromptSession.create(appStorage);globalThis.__f3ReloadResult=__f3ReloadedSession.load();
      globalThis.__f3PersistedActive=__f3ReloadedSession.snapshot().active;
      if(!__f3PersistedActive||__f3PersistedActive.assessmentMode!=='fixed-screen'||!__f3PersistedActive.effectiveTransform)throw new Error('visible guide transform was not persisted with the active prompt');
      promptSession.clearActive();promptSession.start(__f3PersistedActive.target,recognitionStrokeId);
      promptSession.setAssessmentContext({visibleTrace:true,effectiveTransform:__f3PersistedActive.effectiveTransform});
      if(__f3HideMode==='trace-off')changeTracePreferences({enabled:false});else changeTracePreferences({opacity:0});
      if(promptSession.snapshot().active.assessmentMode!=='translation-aligned')throw new Error('hiding the guide did not switch to translation alignment');
      globalThis.__f3RetainedScale=promptSession.snapshot().active.effectiveTransform.displayScale;
      globalThis.__f3RetainedAnchor=promptSession.snapshot().active.effectiveTransform.screenAnchor;
      globalThis.__f3ViewportBefore={width:innerWidth,height:innerHeight};innerWidth=900;innerHeight=600;renderTraceReference();
      if(promptSession.snapshot().active.effectiveTransform.displayScale!==__f3RetainedScale)throw new Error('viewport resize changed hidden-guide scale');
      globalThis.__f3SourceStrokes=[];
      const formItems=__f3OriginalTarget.family==='formComposition'?__f3OriginalTarget.items:[__f3OriginalTarget];
      let strokeId=1,sequence=1;
      for(const item of formItems){const template=item.match?.template||__f3OriginalTarget.match?.template;for(const coords of FormReference.templateStrokes(template)){
        const screenCoords=coords.map((v,i)=>i%2===0?450+(v-110)*__f3RetainedScale+55:300+(v-90)*__f3RetainedScale-25);
        __f3SourceStrokes.push({id:strokeId,sequence,endedAtMs:sequence*100,coords:screenCoords});strokeId++;sequence++;
      }}
      promptFormStrokes=__f3SourceStrokes.slice();
      globalThis.__f3QueuedPayload=null;formRecognitionEngine.analyze=payload=>{globalThis.__f3QueuedPayload=payload;};
      queueFormPromptAnalysis();
    })()`,sandbox);
    advanceTime(120);
    const data=vm.runInContext(`(()=>{
      const p=__f3QueuedPayload,t=__f3OriginalTarget,s=__f3RetainedScale,strokes=__f3SourceStrokes;
      const actualMatcher=FormAttemptMatcher.analyze(p.target,strokes,p);
      const contours=PromptGeometry.targetContours(p.target),originalContours=PromptGeometry.targetContours(t);
      const actualBounds=PromptGeometry.bounds(contours),sourceBounds=PromptGeometry.bounds(originalContours);
      return{payload:p,matcher:actualMatcher,scale:s,assessmentMode:promptSession.snapshot().active.assessmentMode,
        actualWidth:actualBounds.maxX-actualBounds.minX,sourceWidth:sourceBounds.maxX-sourceBounds.minX,
        forms:__f3Forms,hideMode:__f3HideMode,viewportBefore:__f3ViewportBefore};
    })()`,sandbox);
    assert(data.payload,`${forms.join('+')} ${hideMode} should enqueue form analysis`);
    assert.strictEqual(data.assessmentMode,'translation-aligned');
    assert.strictEqual(data.payload.assessmentMode,'translation-aligned');
    assert(Math.abs(data.actualWidth/data.sourceWidth-data.scale)<.03,`${forms.join('+')} ${hideMode} queued geometry should retain ${data.scale} scale`);
    assert(data.matcher.accepted,`${forms.join('+')} ${hideMode} correct-size translated ink should pass against the queued retained-scale target (got ${data.matcher.similarity}%)`);
    f3Seed++;
  }
}
sandbox.innerWidth=1280;sandbox.innerHeight=720;

assert.deepStrictEqual(vm.runInContext('strokes[0].coords', sandbox), [10, 10, 20, 20], 'legacy v1 drawing should migrate in memory');
assert.strictEqual(storage.get('art-trainer-strokes'), legacyStrokeJSON, 'load-only migration must not rewrite localStorage');

// Draw a dense straight stroke. Runtime history should use flat coords and RDP
// should compress the persistent version to its endpoints.
inputSurface.dispatch('pointerdown', { button: 0, clientX: 100, clientY: 100 });
assert(body.classList.contains('is-drawing'), 'drawing should mark the body as drawing');
vm.runInContext('window.saveSession()', sandbox);
assert.strictEqual(storage.get('art-trainer-strokes'), legacyStrokeJSON, 'unfinished stroke must not trigger legacy migration/autosave');
for (let i = 1; i <= 500; i++) {
  sandbox.dispatchWindow('pointermove', { clientX: 100 + i * 0.05, clientY: 100 });
}
sandbox.dispatchWindow('pointerup', { button: 0, clientX: 125, clientY: 100 });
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
  inputSurface.dispatch('pointerdown', { button: 0, clientX: 100, clientY: 100 });
  sandbox.dispatchWindow('pointermove', { clientX: 200, clientY: 100 });
  sandbox.dispatchWindow('pointermove', { clientX: 300, clientY: 150 });
  sandbox.dispatchWindow('pointerup', { button: 0, clientX: 300, clientY: 150 });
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

// A middle click mid-stroke must not start glide mode: the stroke simply keeps drawing.
const beforeMiddleDuringStroke = vm.runInContext('practiceStats.getStrokeDistanceCssPx()', sandbox);
const cameraBeforeMiddleClick = vm.runInContext('[cameraX, cameraY]', sandbox);
inputSurface.dispatch('pointerdown', { button: 0, clientX: 700, clientY: 300 });
sandbox.dispatchWindow('pointermove', { clientX: 710, clientY: 300 });
inputSurface.dispatch('pointerdown', { button: 1, clientX: 710, clientY: 300 });
sandbox.dispatchWindow('pointerup', { button: 1, clientX: 710, clientY: 300 });
assert.strictEqual(vm.runInContext('glide.active', sandbox), false, 'middle click mid-stroke must not enter glide mode');
sandbox.dispatchWindow('pointermove', { clientX: 810, clientY: 300 });
sandbox.dispatchWindow('pointermove', { clientX: 820, clientY: 300 });
sandbox.dispatchWindow('pointerup', { button: 0, clientX: 820, clientY: 300 });
const middleDuringStrokeContribution = vm.runInContext('practiceStats.getStrokeDistanceCssPx()', sandbox) - beforeMiddleDuringStroke;
assert(Math.abs(middleDuringStrokeContribution - 120) < 1e-9, `the whole stroke should count as drawing distance, got ${middleDuringStrokeContribution}`);
assert.deepStrictEqual(vm.runInContext('[cameraX, cameraY]', sandbox), cameraBeforeMiddleClick, 'middle click mid-stroke must not move the camera');

// Space-key drawing routes through the same lifetime tracker.
const countBeforeSpace = vm.runInContext('practiceStats.getStrokeCount()', sandbox);
sandbox.dispatchWindow('pointermove', { clientX: 900, clientY: 400 });
sandbox.dispatchWindow('keydown', { code: 'Space' });
sandbox.dispatchWindow('pointermove', { clientX: 915, clientY: 400 });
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

// --- Glide navigation (middle click toggles a joystick-style camera mode) ---
const readCamera = () => vm.runInContext('({ x: cameraX, y: cameraY, scale })', sandbox);
const glideState = () => vm.runInContext('({ active: glide.active, mode: glide.mode, vx: glide.vx, vy: glide.vy, sx: glide.stickX, sy: glide.stickY })', sandbox);
const runFrames = (count, ms = 16) => { for (let i = 0; i < count; i++) { advanceTime(ms); flushRaf(); } };
const middleClick = (x = 300, y = 200) => {
  inputSurface.dispatch('pointerdown', { button: 1, clientX: x, clientY: y });
  sandbox.dispatchWindow('pointerup', { button: 1, clientX: x, clientY: y });
};
const glideIsOff = () => !body.classList.contains('is-gliding') && !body.classList.contains('is-panning') &&
  !body.classList.contains('glide-locked') && !glideState().active && !vm.runInContext('isPanning', sandbox);
vm.runInContext('commitCameraExactNow(true)', sandbox);
assert.strictEqual(activeRafCount(), 0, 'glide tests start from an idle renderer');

// Enter. The harness has no pointer lock, so the anchored-stick fallback is used.
middleClick();
assert(body.classList.contains('is-gliding') && body.classList.contains('is-panning'), 'middle click enters glide mode');
assert.strictEqual(glideState().mode, 'anchor', 'without pointer lock the stick is anchored at the click point');
assert.strictEqual(activeRafCount(), 0, 'entering glide must not start a render loop until the stick moves');

// Drawing is disabled while gliding (mouse and Space).
const strokesBeforeGlideDraw = vm.runInContext('strokes.length', sandbox);
inputSurface.dispatch('pointerdown', { button: 0, clientX: 310, clientY: 210 });
sandbox.dispatchWindow('keydown', { code: 'Space' });
assert.strictEqual(vm.runInContext('isDrawing', sandbox), false, 'drawing must be refused while gliding');
sandbox.dispatchWindow('keyup', { code: 'Space' });
assert.strictEqual(vm.runInContext('strokes.length', sandbox), strokesBeforeGlideDraw, 'no stroke may be created while gliding');

// Dead zone: a small push does nothing and the loop idles by itself.
const cameraAtGlideStart = readCamera();
sandbox.dispatchWindow('pointermove', { clientX: 305, clientY: 200 });
runFrames(5);
assert.deepStrictEqual(readCamera(), cameraAtGlideStart, 'a push inside the dead zone must not move the camera');
assert.strictEqual(activeRafCount(), 0, 'the glide loop must go idle inside the dead zone');

// Push right: the view eases up to speed (lerp) and moves right (camera x decreases).
const blitsBeforeGlide = drawImageCalls;
const maxSpeedFor = stick => vm.runInContext(`GlideMath.stickToTargetVelocity(${stick}, 0, GlideMath.maxSpeedPxPerSecond(innerWidth, innerHeight)).x`, sandbox);
sandbox.dispatchWindow('pointermove', { clientX: 400, clientY: 200 });
runFrames(1);
const firstFrame = glideState();
assert(firstFrame.vx > 0 && firstFrame.vx < maxSpeedFor(100) * 0.3, 'speed must ramp up smoothly, not jump to the target');
runFrames(10);
assert(glideState().vx > firstFrame.vx, 'speed keeps rising toward the target');
runFrames(60);
const afterRight = readCamera();
assert(afterRight.x < cameraAtGlideStart.x, 'pushing right moves the view right (canvas slides left)');
assert.strictEqual(afterRight.y, cameraAtGlideStart.y, 'a horizontal push must not move vertically');
assert(Math.abs(glideState().vx - maxSpeedFor(100)) / maxSpeedFor(100) < 0.01, 'speed converges to the stick-determined target');
assert(drawImageCalls > blitsBeforeGlide, 'glide pan commits should reuse the bitmap via scroll-blit');
// Camera shifts are whole device pixels, which is what keeps the blit path valid.
const pendingShiftDevicePx = vm.runInContext('(cameraX - committedCameraX) * devicePixelRatioValue', sandbox);
assert(Math.abs(pendingShiftDevicePx - Math.round(pendingShiftDevicePx)) < 1e-6, 'glide camera moves in whole device pixels');

// Pushing further goes faster.
sandbox.dispatchWindow('pointermove', { clientX: 360, clientY: 200 });
runFrames(80);
const slowSpeed = glideState().vx;
sandbox.dispatchWindow('pointermove', { clientX: 440, clientY: 200 });
runFrames(80);
const fastSpeed = glideState().vx;
assert(slowSpeed > 0 && fastSpeed > slowSpeed, 'a deeper push must glide faster');

// Left, down and up.
const beforeLeft = readCamera();
sandbox.dispatchWindow('pointermove', { clientX: 200, clientY: 200 });
runFrames(80);
assert(readCamera().x > beforeLeft.x, 'pushing left moves the view left');
sandbox.dispatchWindow('pointermove', { clientX: 300, clientY: 300 });
const beforeDown = readCamera();
runFrames(80);
assert(readCamera().y < beforeDown.y, 'pushing down moves the view down');
sandbox.dispatchWindow('pointermove', { clientX: 300, clientY: 100 });
const beforeUp = readCamera();
runFrames(80);
assert(readCamera().y > beforeUp.y, 'pushing up moves the view up');

// Releasing the stick decays the glide and the loop stops itself (no idle render loop).
sandbox.dispatchWindow('pointermove', { clientX: 300, clientY: 200 });
let settleFrames = 0;
while (activeRafCount() > 0 && settleFrames < 400) { runFrames(1); settleFrames++; }
assert(settleFrames < 400, 'glide loop must stop once the stick is released');
assert.strictEqual(glideState().vx, 0);
assert.strictEqual(glideState().vy, 0);

// Middle click again exits and leaves an exact idle frame.
middleClick();
assert(glideIsOff(), 'second middle click exits glide mode');
assert.strictEqual(canvas.style.transform, '', 'exiting glide must commit an exact frame');
assert(vm.runInContext('cameraStatesMatch()', sandbox));
assert.strictEqual(activeRafCount(), 0, 'exiting glide must return to idle');

// Escape and window blur also exit, even mid-glide.
for (const exitInput of [() => sandbox.dispatchWindow('keydown', { key: 'Escape', code: 'Escape', target: {} }), () => sandbox.dispatchWindow('blur', {})]) {
  middleClick();
  sandbox.dispatchWindow('pointermove', { clientX: 420, clientY: 230 });
  runFrames(3);
  assert(canvas.style.transform.includes('matrix'), 'mid-glide there is a pending compositor preview');
  exitInput();
  assert(glideIsOff(), 'Escape/blur exits glide mode');
  assert.strictEqual(canvas.style.transform, '');
  assert.strictEqual(activeRafCount(), 0, 'exit must cancel the glide frame');
}

// Locked-pointer mode: movement deltas drive the stick, the crosshair is replaced by the indicator.
inputSurface.requestPointerLock = () => { sandbox.document.pointerLockElement = inputSurface; dispatchDocument('pointerlockchange'); };
middleClick();
assert.strictEqual(glideState().mode, 'locked', 'granted pointer lock switches to locked mode');
assert(body.classList.contains('glide-locked'), 'locked mode hides the crosshair via CSS');
assert(String(glideIndicatorEl.style.transform).includes('translate3d(640px, 360px'), 'indicator sits at the screen centre while locked');
// Wheel zoom anchors on the centre even though the locked pointer's coordinates are frozen.
const centreWorldBefore = vm.runInContext('toWorld(innerWidth / 2, innerHeight / 2)', sandbox);
inputSurface.dispatch('wheel', { deltaY: -1, clientX: 10, clientY: 10 });
const centreWorldAfter = vm.runInContext('toWorld(innerWidth / 2, innerHeight / 2)', sandbox);
assert(Math.abs(centreWorldBefore.x - centreWorldAfter.x) < 1e-6 && Math.abs(centreWorldBefore.y - centreWorldAfter.y) < 1e-6, 'zoom while locked is centred');
advanceTime(400); flushRaf();
// Movement deltas accumulate into the stick and clamp at the max radius.
sandbox.dispatchWindow('pointermove', { clientX: 300, clientY: 200, movementX: 60, movementY: 0 });
sandbox.dispatchWindow('pointermove', { clientX: 300, clientY: 200, movementX: 60, movementY: 0 });
assert.strictEqual(glideState().sx, 120, 'locked stick accumulates movement deltas');
sandbox.dispatchWindow('pointermove', { clientX: 300, clientY: 200, movementX: 1000, movementY: 0 });
assert.strictEqual(glideState().sx, vm.runInContext('GlideMath.DEFAULTS.maxRadius', sandbox), 'locked stick clamps at the maximum radius');
assert(String(glideIndicatorDotEl.style.transform).includes('translate3d(20px'), 'indicator dot shows the deflection');
// A zoom mid-glide must not snap the camera back: the loop re-syncs to the zoomed camera.
runFrames(30);
inputSurface.dispatch('wheel', { deltaY: 1, clientX: 10, clientY: 10 });
const zoomedCamera = readCamera();
runFrames(1);
assert(Math.abs(readCamera().x - zoomedCamera.x) < 60, 'glide continues from the zoomed camera instead of jumping back');
// The browser releasing the lock (Esc, focus loss) leaves glide mode.
sandbox.document.pointerLockElement = null;
dispatchDocument('pointerlockchange');
assert(glideIsOff(), 'losing pointer lock exits glide mode');
assert.strictEqual(activeRafCount(), 0);

// Pointer lock that never resolves ignores the stick until the browser reports an error, then falls back.
inputSurface.requestPointerLock = () => {};
middleClick();
assert.strictEqual(glideState().mode, 'pending');
sandbox.dispatchWindow('pointermove', { clientX: 400, clientY: 200 });
assert.strictEqual(glideState().sx, 0, 'stick input is ignored while pointer lock is pending');
dispatchDocument('pointerlockerror');
assert.strictEqual(glideState().mode, 'anchor', 'pointer lock errors fall back to the anchored stick');
sandbox.dispatchWindow('pointermove', { clientX: 340, clientY: 200 });
assert.strictEqual(glideState().sx, 40);
middleClick();
assert(glideIsOff());
// A lock granted after the user already toggled out must be released again.
sandbox.document.pointerLockElement = inputSurface;
dispatchDocument('pointerlockchange');
assert.strictEqual(sandbox.document.pointerLockElement, null, 'a late pointer lock grant must not stay locked');

// A throwing pointer lock API also falls back instead of leaving glide half-started.
inputSurface.requestPointerLock = () => { throw new Error('not allowed'); };
middleClick();
assert.strictEqual(glideState().mode, 'anchor');
middleClick();
assert(glideIsOff());
delete inputSurface.requestPointerLock;

// Expensive scenes back off intermediate exact pan commits beyond the old fixed 33ms cadence.
vm.runInContext('recentExactRenderMsEMA = 40; lastExactCommitTime = performance.now();', sandbox);
middleClick(500, 300);
sandbox.dispatchWindow('pointermove', { clientX: 800, clientY: 300 });
advanceTime(16); flushRaf();
assert(canvas.style.transform.includes('matrix'), 'a glide frame applies a compositor preview');
advanceTime(34);
assert(canvas.style.transform.includes('matrix'), 'adaptive scheduler should hold preview when recent redraws are expensive');
middleClick();
assert.strictEqual(canvas.style.transform, '');

// Large exposed regions force an exact refresh quickly instead of showing blank edges.
vm.runInContext('recentExactRenderMsEMA = 40; lastExactCommitTime = performance.now();', sandbox);
middleClick(500, 300);
vm.runInContext('cameraX -= 400; applyGlideCameraMove();', sandbox);
advanceTime(0);
assert(vm.runInContext('cameraStatesMatch()', sandbox), 'large pan exposure should force an immediate exact commit');
middleClick();
assert(glideIsOff());

// Holding the middle button and moving drags the canvas directly (no glide mode).
vm.runInContext('commitCameraExactNow(true)', sandbox);
const dragStartCamera = readCamera();
inputSurface.dispatch('pointerdown', { button: 1, clientX: 400, clientY: 300 });
sandbox.dispatchWindow('pointermove', { clientX: 402, clientY: 301 });
assert.deepStrictEqual(readCamera(), dragStartCamera, 'jitter below the drag threshold must not pan');
sandbox.dispatchWindow('pointermove', { clientX: 450, clientY: 320 });
assert.strictEqual(glideState().active, false, 'a held drag must not enter glide mode');
assert(vm.runInContext('isPanning', sandbox) && body.classList.contains('is-panning'), 'holding and moving starts a direct drag');
assert.strictEqual(readCamera().x, dragStartCamera.x + 50, 'drag pans by the full distance since the press (x)');
assert.strictEqual(readCamera().y, dragStartCamera.y + 20, 'drag pans by the full distance since the press (y)');
sandbox.dispatchWindow('pointerup', { button: 1, clientX: 450, clientY: 320 });
assert(glideIsOff(), 'releasing a drag ends panning without entering glide');
assert(vm.runInContext('cameraStatesMatch()', sandbox), 'releasing a drag commits an exact frame');

// A slow press-and-release without movement is a hold, not a click: nothing happens.
inputSurface.dispatch('pointerdown', { button: 1, clientX: 400, clientY: 300 });
advanceTime(600);
sandbox.dispatchWindow('pointerup', { button: 1, clientX: 400, clientY: 300 });
assert(glideIsOff(), 'a long still hold must not toggle glide mode');

// A quick click still toggles glide on, and the next click toggles it off.
middleClick(400, 300);
assert.strictEqual(glideState().active, true, 'a quick click enters glide mode');
middleClick(400, 300);
assert(glideIsOff(), 'a second click leaves glide mode');

// The right button pans and toggles glide exactly like the middle button.
vm.runInContext('commitCameraExactNow(true)', sandbox);
const rightDragStartCamera = readCamera();
inputSurface.dispatch('pointerdown', { button: 2, clientX: 400, clientY: 300 });
sandbox.dispatchWindow('pointermove', { clientX: 402, clientY: 301 });
assert.deepStrictEqual(readCamera(), rightDragStartCamera, 'right-button jitter below the drag threshold must not pan');
sandbox.dispatchWindow('pointermove', { clientX: 450, clientY: 320 });
assert.strictEqual(glideState().active, false, 'a held right-button drag must not enter glide mode');
assert(vm.runInContext('isPanning', sandbox) && body.classList.contains('is-panning'), 'holding and moving the right button starts a direct drag');
assert.strictEqual(readCamera().x, rightDragStartCamera.x + 50, 'right drag pans by the full distance since the press (x)');
assert.strictEqual(readCamera().y, rightDragStartCamera.y + 20, 'right drag pans by the full distance since the press (y)');
sandbox.dispatchWindow('pointerup', { button: 2, clientX: 450, clientY: 320 });
assert(glideIsOff(), 'releasing a right-button drag ends panning without entering glide');
assert(vm.runInContext('cameraStatesMatch()', sandbox), 'releasing a right-button drag commits an exact frame');

const rightClick = (x = 400, y = 300) => {
  inputSurface.dispatch('pointerdown', { button: 2, clientX: x, clientY: y });
  sandbox.dispatchWindow('pointerup', { button: 2, clientX: x, clientY: y });
};
rightClick(400, 300);
assert.strictEqual(glideState().active, true, 'a quick right click enters glide mode');
rightClick(400, 300);
assert(glideIsOff(), 'a second quick right click leaves glide mode');

// A middle-button release must not end a right-button press, and vice versa.
inputSurface.dispatch('pointerdown', { button: 2, clientX: 400, clientY: 300 });
sandbox.dispatchWindow('pointerup', { button: 1, clientX: 400, clientY: 300 });
advanceTime(600);
sandbox.dispatchWindow('pointerup', { button: 2, clientX: 400, clientY: 300 });
assert(glideIsOff(), 'a held right button is not ended by a middle release, and a slow hold does not toggle glide');

// Camera commit rules shared with the scroll-blit pan path.
// A whole-pixel pan reuses the existing bitmap: one self-copy plus clipped repaints of the exposed strips only.
const panClearsBefore = clearRectCalls;
const panBlitsBefore = drawImageCalls;
const panClipsBefore = clipCalls;
vm.runInContext('cameraX += 50; cameraY += 30; commitCameraExactNow();', sandbox);
assert.strictEqual(drawImageCalls - panBlitsBefore, 1, 'whole-pixel pan commit should scroll-blit the existing bitmap');
assert.strictEqual(clipCalls - panClipsBefore, 2, 'diagonal pan should repaint exactly the two exposed strips');
assert.strictEqual(clearRectCalls - panClearsBefore, 2, 'pan blit should clear only the exposed strips');
// Fractional device-pixel shifts cannot be blitted without resampling, so they must fall back to a full redraw.
const fractionalBlitsBefore = drawImageCalls;
vm.runInContext('cameraX += 0.25; commitCameraExactNow();', sandbox);
assert.strictEqual(drawImageCalls, fractionalBlitsBefore, 'fractional pan must not scroll-blit');
// Zoom changes also always repaint from the vector model.
vm.runInContext('scale *= 1.1; commitCameraExactNow();', sandbox);
assert.strictEqual(drawImageCalls, fractionalBlitsBefore, 'zoom commit must not scroll-blit');
// A forced commit (used while drawing) always does a full redraw.
vm.runInContext('cameraX += 10; commitCameraExactNow(true);', sandbox);
assert.strictEqual(drawImageCalls, fractionalBlitsBefore, 'forced commit must not scroll-blit');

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
inputSurface.dispatch('pointerdown', { button: 0, clientX: 410, clientY: 260 });
assert.strictEqual(canvas.style.transform, '', 'beginStroke should force exact camera synchronization');
sandbox.dispatchWindow('pointerup', { button: 0, clientX: 420, clientY: 260 });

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
inputSurface.dispatch('pointerdown', { button: 0, clientX: 500, clientY: 500 });
sandbox.dispatchWindow('pointerup', { button: 0, clientX: 500, clientY: 500 });
assert.strictEqual(vm.runInContext('practiceStats.getStrokeCount()', sandbox), countBeforeZeroClick);
assert.strictEqual(vm.runInContext('practiceStats.getStrokeDistanceCssPx()', sandbox), distanceBeforeZeroClick);

// One-stroke corner telemetry should count meaningful corners and bucket their angles.
const cornersBeforeL = vm.runInContext('practiceStats.getCornerCount()', sandbox);
const binsBeforeL = vm.runInContext('practiceStats.getAngleBins()', sandbox);
vm.runInContext('cameraX = 0; cameraY = 0; committedCameraX = 0; committedCameraY = 0; scale = 1; committedScale = 1; canvasViewIsValid = true;', sandbox);
inputSurface.dispatch('pointerdown', { button: 0, clientX: 100, clientY: 600 });
sandbox.dispatchWindow('pointermove', { clientX: 100, clientY: 680 });
sandbox.dispatchWindow('pointermove', { clientX: 180, clientY: 680 });
sandbox.dispatchWindow('pointerup', { button: 0, clientX: 180, clientY: 680 });
assert.strictEqual(vm.runInContext('practiceStats.getCornerCount()', sandbox), cornersBeforeL + 1, 'L stroke should count one corner');
assert.strictEqual(String(cornerCountHud.innerText), String(cornersBeforeL + 1));
assert.strictEqual(vm.runInContext('practiceStats.getAngleBins()["90-120"]', sandbox), binsBeforeL['90-120'] + 1, 'right angle should land in the 90-120 bucket');

const cornersBeforeZig = vm.runInContext('practiceStats.getCornerCount()', sandbox);
const binsBeforeZig = vm.runInContext('practiceStats.getAngleBins()', sandbox);
inputSurface.dispatch('pointerdown', { button: 0, clientX: 250, clientY: 600 });
sandbox.dispatchWindow('pointermove', { clientX: 290, clientY: 560 });
sandbox.dispatchWindow('pointermove', { clientX: 330, clientY: 600 });
sandbox.dispatchWindow('pointermove', { clientX: 370, clientY: 560 });
sandbox.dispatchWindow('pointermove', { clientX: 410, clientY: 600 });
sandbox.dispatchWindow('pointerup', { button: 0, clientX: 410, clientY: 600 });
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
let tracePreferencesBeforeMasterReset=vm.runInContext('practicePreferences.snapshot().trace',sandbox);
const skippedBeforeStorageFault=vm.runInContext('promptStats.snapshot().skipped',sandbox);
const historySkippedBeforeStorageFault=vm.runInContext('Object.values(historyStats.snapshot().days).reduce((n,d)=>n+d.prompts.skipped,0)',sandbox);
failNativeWriteKey='art-trainer-prompt-session';
assert.strictEqual(drawingCountBeforeMasterReset, 1);
assert.strictEqual(persistedDrawingCountBeforeMasterReset, 1);
vm.runInContext('for(let i=0;i<3;i++)if(!skipActivePrompt())throw new Error("volatile Skip did not advance practice");',sandbox);
assert.strictEqual(vm.runInContext('promptStats.snapshot().skipped',sandbox),skippedBeforeStorageFault+3,'session-only skips should each be accounted once in live aggregates');
assert.strictEqual(vm.runInContext('Object.values(historyStats.snapshot().days).reduce((n,d)=>n+d.prompts.skipped,0)',sandbox),historySkippedBeforeStorageFault+3,'session-only outcomes should reach live history aggregates');
assert.strictEqual(vm.runInContext('promptSession.snapshot().pendingTerminal',sandbox),null,'volatile outcomes should not wedge the active prompt');
assert.strictEqual(vm.runInContext('volatileTerminalIds.size',sandbox),3,'each volatile terminal event should have one in-session id');
assert.strictEqual(vm.runInContext('appStorage.state().writeAvailable',sandbox),false,'fault injection should leave storage marked unsaved');
failNativeWriteKey=null;

(async()=>{
const volatileBackup=await vm.runInContext('makeLiveBackupSnapshot(true)',sandbox);
assert.strictEqual(volatileBackup.included.drawing,true,'ordinary backup should include current drawing when requested');
assert.strictEqual(volatileBackup.payload.telemetry.prompts.skipped,skippedBeforeStorageFault+3,'ordinary backup should contain volatile terminal aggregates');
sandbox.__volatileBackup=volatileBackup;
const roundTrip=await vm.runInContext('DataBackup.parse(JSON.stringify(__volatileBackup),{fileSize:JSON.stringify(__volatileBackup).length})',sandbox);
assert.strictEqual(roundTrip.normalized.payload.drawing.strokes.length,1,'ordinary backup should round-trip the live drawing');
assert.strictEqual(roundTrip.normalized.payload.telemetry.prompts.skipped,skippedBeforeStorageFault+3,'ordinary backup should round-trip volatile outcomes');

const promptCountBeforeImport=vm.runInContext('promptStats.snapshot().skipped',sandbox);
const importStartedAt=Date.now()+5000;
const importPreview=await vm.runInContext(`(async()=>{const live=await makeLiveBackupSnapshot(false);live.payload.adaptivePractice=AdaptivePracticeStats.fresh(${importStartedAt});return{normalized:{payload:live.payload}}})()`,sandbox);
sandbox.__sessionImportPreview=importPreview;
vm.runInContext(`statsDrawerState.importPreview=__sessionImportPreview;statsDrawerState.importSelection={telemetry:false,learning:true,preferences:false,drawing:false,activePrompt:false};`,sandbox);
vm.runInContext('queueTracePreferenceChange({opacity:.42,widthCssPx:777})',sandbox);
await vm.runInContext('loadSelectedBackupForSession()',sandbox);
assert.strictEqual(vm.runInContext('adaptivePracticeStats.snapshot().startedAtMs',sandbox),importStartedAt,'session-only learning import should load into the live learner');
assert.strictEqual(vm.runInContext('promptStats.snapshot().skipped',sandbox),promptCountBeforeImport,'unselected telemetry must remain in memory unchanged');
assert.strictEqual(vm.runInContext('strokes.length',sandbox),1,'unselected drawing must remain immediately usable');
assert.strictEqual(vm.runInContext('practicePreferences.snapshot().trace.opacity',sandbox),.42,'import boundary should drain an already accepted trace preference patch');
tracePreferencesBeforeMasterReset=vm.runInContext('practicePreferences.snapshot().trace',sandbox);
assert.strictEqual(vm.runInContext('appStorage.state().sessionOnlyMode',sandbox),true,'session-only import must not claim durable storage');
assert.strictEqual(vm.runInContext('sessionRecoverySnapshots.length',sandbox),1,'pre-import recovery snapshot should remain in memory');

await vm.runInContext('retryStoragePersistence()',sandbox);
assert.strictEqual(vm.runInContext('appStorage.state().status',sandbox),'saved-locally','journaled storage retry should save the current coherent session');
assert.strictEqual(JSON.parse(storage.get('art-trainer-adaptive-practice')).startedAtMs,importStartedAt,'journaled retry should persist the imported live learning section');
assert.strictEqual(JSON.parse(storage.get('art-trainer-strokes')).strokeCount,1,'journaled retry should persist current drawing data');

vm.runInContext(`
  globalThis.__resetActiveBefore=promptSession.snapshot().active;
  globalThis.__resetPendingId=promptSession.snapshot().pendingTerminal?.terminalEventId||promptSession.nextTerminalEventId();
  if(!promptSession.snapshot().pendingTerminal&&!promptSession.prepareTerminal({terminalEventId:__resetPendingId,outcome:'completed',target:__resetActiveBefore.target}).persisted)throw new Error('could not prepare reset fixture terminal');
  adaptivePracticeStats.recordShown({category:'shape',descriptor:PromptGeometry.descriptor(__resetActiveBefore.target)});
`, sandbox);
assert(vm.runInContext('!!promptSession.snapshot().pendingTerminal',sandbox),'fixture should include an old pending terminal event');
const masterResetResult = vm.runInContext("performResetDomain('all-telemetry')", sandbox);
assert.strictEqual(masterResetResult.ok, true);
assert.strictEqual(vm.runInContext('strokes.length', sandbox), drawingCountBeforeMasterReset, 'master telemetry reset must preserve in-memory drawing');
assert.strictEqual(JSON.parse(storage.get('art-trainer-strokes')).strokeCount, persistedDrawingCountBeforeMasterReset, 'master telemetry reset must preserve persisted drawing');
assert.strictEqual(JSON.stringify(vm.runInContext('shapeCountsStore.snapshot()', sandbox)), JSON.stringify({Triangle:0,Square:0,Circle:0}));
assert.strictEqual(vm.runInContext('practiceStats.getStrokeCount()', sandbox), 0);
assert.strictEqual(vm.runInContext('shapeRelationshipStats.canvasSnapshot().instances.length', sandbox), 0);
assert.strictEqual(vm.runInContext('promptSession.snapshot().pendingTerminal',sandbox),null,'master reset must discard a stale terminal event before clearing its stores');
assert.strictEqual(vm.runInContext('promptSession.snapshot().state',sandbox),'active','master telemetry reset must preserve the active prompt');
assert.strictEqual(vm.runInContext('promptSession.snapshot().active.target.promptId',sandbox),vm.runInContext('__resetActiveBefore.target.promptId',sandbox));
assert.strictEqual(vm.runInContext('promptStats.snapshot().shown',sandbox),1,'the preserved active prompt receives one fresh shown baseline');
assert.strictEqual(vm.runInContext('adaptivePracticeStats.snapshot().promptOrdinal',sandbox),1,'adaptive history resets and records one fresh active-prompt baseline');
assert.strictEqual(vm.runInContext('adaptivePracticeStats.snapshot().qualityObservationCount',sandbox),0,'adaptive quality observations are cleared');
assert.deepStrictEqual(vm.runInContext('practicePreferences.snapshot().trace',sandbox),tracePreferencesBeforeMasterReset,'master telemetry reset preserves tracing preferences');
vm.runInContext('globalThis.__reloadedSession=PromptSession.create(appStorage);__reloadedSession.load()',sandbox);
assert.strictEqual(vm.runInContext('__reloadedSession.snapshot().pendingTerminal',sandbox),null,'a fresh session load must not replay the pre-reset terminal event');
assert.strictEqual(vm.runInContext('__reloadedSession.snapshot().active.target.promptId',sandbox),vm.runInContext('__resetActiveBefore.target.promptId',sandbox));

vm.runInContext('changeTracePreferences({opacity:.61,widthCssPx:777});queueTracePreferenceChange({opacity:.61,widthCssPx:777});',sandbox);
sandbox.dispatchWindow('pagehide');
const latestTrace=JSON.parse(storage.get('art-trainer-practice-preferences')).trace;
assert.strictEqual(latestTrace.opacity,.61,'pagehide should drain the queued opacity patch');
assert.strictEqual(latestTrace.widthCssPx,777,'pagehide should persist the latest trace width immediately');
assert.strictEqual(vm.runInContext('__latestPreferenceLoad=PracticePreferences.create(appStorage).load();__latestPreferenceLoad.snapshot.trace.widthCssPx',sandbox),777,'a reloaded preference store should see the pagehide flush');

// F7: ordinary debounce and lifecycle flushes stay overlaid until the retry's
// prepared journal exists, then only the journaled transaction writes native data.
const shapeKey='art-trainer-shape-counts',preferenceKey='art-trainer-practice-preferences',retryLockKey='art-trainer-data-operation-lock',retryJournalKey='art-trainer-import-journal';
const nativeShapeBeforeRetry=storage.get(shapeKey),nativeBeforeHeldRetry=new Map(storage);
failNativeWriteKey=shapeKey;
vm.runInContext("shapeCountsStore.record('Circle');shapeCountsStore.flush();shapeCountsStore.record('Circle');practicePreferences.setTrace({opacity:.88});",sandbox);
assert.strictEqual(vm.runInContext('appStorage.state().writeAvailable',sandbox),false,'fault injection should put the adapter into its ordinary write-failure state');
assert.strictEqual(vm.runInContext('practicePreferences.state().dirty',sandbox),true,'held retry fixture should include a pending preference debounce');
failNativeWriteKey=null;
let releaseHeldRetrySnapshot=null;
const createSnapshotBeforeHold=sandbox.DataBackup.createSnapshot;
sandbox.DataBackup.createSnapshot=input=>new Promise((resolve,reject)=>{releaseHeldRetrySnapshot=()=>createSnapshotBeforeHold(input).then(resolve,reject);});
nativeOperations=[];
const heldRetry=vm.runInContext('retryStoragePersistence()',sandbox);
assert.strictEqual(vm.runInContext('appStorage.state().retryFence',sandbox),true,'retry must fence ordinary writes before awaiting snapshot validation');
assert.strictEqual(vm.runInContext('appStorage.state().retryInProgress',sandbox),true,'retry should expose its active transaction phase');
assert.strictEqual(vm.runInContext('appStorage.state().writeAvailable',sandbox),false,'preparing a retry must not announce writable storage before a durable transaction write');
advanceTime(2500);
sandbox.dispatchWindow('pagehide');
sandbox.dispatchWindow('beforeunload');
assert(releaseHeldRetrySnapshot,'retry should be held at asynchronous backup snapshot creation');
assert.deepStrictEqual(nativeOperations.filter(op=>op.key!==retryLockKey).map(op=>op.key),[],'debounce and lifecycle flushes must not write native data before the prepared journal');
assert.strictEqual(storage.get(shapeKey),nativeShapeBeforeRetry,'held retry must preserve native before-values');
assert.strictEqual(storage.get(retryJournalKey),undefined,'held snapshot must not publish a journal before validation completes');
await releaseHeldRetrySnapshot();
await heldRetry;
sandbox.DataBackup.createSnapshot=createSnapshotBeforeHold;
const heldRetryOps=nativeOperations.slice();nativeOperations=null;
const preparedIndex=heldRetryOps.findIndex(op=>op.key===retryJournalKey&&op.op==='set'&&JSON.parse(op.value).phase==='prepared');
const firstSelectedIndex=heldRetryOps.findIndex(op=>op.key!==retryLockKey&&op.key!==retryJournalKey);
assert(preparedIndex>=0&&firstSelectedIndex>preparedIndex,'the prepared journal must precede every selected native data write');
assert.strictEqual(JSON.parse(storage.get(shapeKey)).Circle,vm.runInContext('shapeCountsStore.get("Circle")',sandbox),'successful retry should persist the full live shape-count total');
assert.strictEqual(JSON.parse(storage.get(preferenceKey)).trace.opacity,.88,'successful retry should persist the current preference snapshot');
assert.strictEqual(vm.runInContext('appStorage.state().retryFence',sandbox),false,'a verified commit should release the ordinary-writer fence');

function nativeDataSnapshot(){return Array.from(storage.entries()).filter(([key])=>key!==retryLockKey).sort(([a],[b])=>a.localeCompare(b));}
function assertNativeSnapshotEqual(expected,label){assert.deepStrictEqual(nativeDataSnapshot(),expected,label);}
let retryFaultObserved=false;
async function retryFailureCase(name,configureFault,expectJournal){
  if(name.startsWith('selected-key'))vm.runInContext('practicePreferences.setTrace({opacity:.73})',sandbox);
  const before=nativeDataSnapshot();nativeOperations=[];retryFaultObserved=false;configureFault();
  await vm.runInContext('retryStoragePersistence()',sandbox);
  assert.strictEqual(retryFaultObserved,true,`${name} must reach its injected durable fault point`);
  nativeWriteFault=null;nativeRemoveFault=null;
  assert.strictEqual(vm.runInContext('appStorage.state().retryFence',sandbox),true,`${name} must keep ordinary writes fenced after failure`);
  assert.strictEqual(vm.runInContext('appStorage.state().retryInProgress',sandbox),false,`${name} must end its transaction permit after failure`);
  if(expectJournal===false)assert.strictEqual(storage.get(retryJournalKey),undefined,`${name} must leave no journal after a clean rollback`);
  assertNativeSnapshotEqual(before,`${name} must preserve every native before-value`);
  nativeOperations=[];advanceTime(2500);sandbox.dispatchWindow('pagehide');sandbox.dispatchWindow('beforeunload');
  assert.deepStrictEqual(nativeOperations.filter(op=>op.key!==retryLockKey).map(op=>op.key),[],`${name} must not let timer/unload writes escape after a failed retry`);
  assertNativeSnapshotEqual(before,`${name} lifecycle flush must leave native before-values unchanged`);
  nativeOperations=null;
}

await retryFailureCase('prepared-marker failure',()=>{nativeWriteFault=(key,value)=>{const fail=key===retryJournalKey&&JSON.parse(value).phase==='prepared';if(fail)retryFaultObserved=true;return fail;};},false);
await retryFailureCase('selected-key failure with rollback',()=>{let injected=false;nativeWriteFault=key=>{if(!injected&&key===preferenceKey){injected=true;retryFaultObserved=true;return true;}return false;};},false);
await retryFailureCase('commit-acknowledgement failure with rollback',()=>{nativeWriteFault=(key,value)=>{const fail=key===retryJournalKey&&JSON.parse(value).phase==='committed';if(fail)retryFaultObserved=true;return fail;};},false);

const cleanupBefore=nativeDataSnapshot();
let cleanupFaultObserved=false;
nativeRemoveFault=key=>{const fail=key===retryJournalKey;if(fail)cleanupFaultObserved=true;return fail;};
nativeOperations=[];
await vm.runInContext('retryStoragePersistence()',sandbox);
nativeRemoveFault=null;
nativeOperations=null;
assert.strictEqual(vm.runInContext('appStorage.state().retryFence',sandbox),false,'a durable committed marker releases the retry fence even when cleanup is pending');
assert.strictEqual(cleanupFaultObserved,true,'cleanup fault injection should reach committed-journal removal');
assert.strictEqual(JSON.parse(storage.get(retryJournalKey)).phase,'committed','cleanup failure must retain the verified committed journal for roll-forward');
assert.notDeepStrictEqual(nativeDataSnapshot(),cleanupBefore,'cleanup-pending retry should retain its already committed live snapshot');
assert.strictEqual(vm.runInContext('dataTransaction.recoverOnStartup().ok',sandbox),true,'a later recovery should clean up the committed journal');
assert.strictEqual(storage.get(retryJournalKey),undefined,'successful roll-forward should remove the committed journal');

// F6: failure only at the terminal acknowledgement must never be reported as
// durable; a fresh adapter still sees the pending event and replay deduplicates.
vm.runInContext("promptSession.clearActive();promptSession.setCategory('line');if(!startRandomPrompt())throw new Error('could not start ACK fault prompt');",sandbox);
const nativePromptSkippedBeforeAck=JSON.parse(storage.get('art-trainer-prompt-stats')||'{"skipped":0}').skipped||0;
let ackFaultArmed=false,ackFaultEventId=null;
const originalLocalSetItem=sandbox.localStorage.setItem;
sandbox.localStorage.setItem=(key,value)=>{
  if(key==='art-trainer-prompt-session'){
    const data=JSON.parse(value);
    if(data.pendingTerminal){ackFaultArmed=true;ackFaultEventId=data.pendingTerminal.terminalEventId;}
    else if(ackFaultArmed&&data.recentTerminalEventId===ackFaultEventId){ackFaultArmed=false;throw new Error('injected terminal acknowledgement failure');}
  }
  return originalLocalSetItem(key,value);
};
const ackResult=vm.runInContext("finalizePrompt('skipped',{})",sandbox);
sandbox.localStorage.setItem=originalLocalSetItem;
assert(ackFaultEventId,'ACK fault injection must observe the durably prepared terminal event');
assert.strictEqual(ackResult.ok,true,'volatile ACK fallback should still advance practice');
assert.strictEqual(ackResult.durable,false,'a failed durable ACK must not reuse pre-ACK durability');
assert.strictEqual(ackResult.volatile,true,'failed durable ACK should be explicitly marked volatile');
assert.strictEqual(vm.runInContext('volatileTerminalIds.has('+JSON.stringify(ackFaultEventId)+')',sandbox),true,'ACK failure should retain the volatile once-accounted id');
assert.strictEqual(vm.runInContext('terminalAccountingMessage',sandbox),'','a volatile-accounted outcome leaves no message on the prompt card');
assert.strictEqual(JSON.parse(storage.get('art-trainer-prompt-session')).pendingTerminal.terminalEventId,ackFaultEventId,'native pending event must remain available for reload replay');
assert.strictEqual(JSON.parse(storage.get('art-trainer-prompt-stats')).skipped,nativePromptSkippedBeforeAck+1,'aggregate writes before the ACK fault should have succeeded once');
const replayAdapter=vm.runInContext("ArtTrainerStorage.create({localStorage},{tabId:'ack-fault-replay'})",sandbox);
const replaySession=vm.runInContext('PromptSession.create(__replayAdapter)',Object.assign(sandbox,{__replayAdapter:replayAdapter}));
assert.strictEqual(replaySession.load().ok,true,'fresh session adapter should load the native pending event');
const replayPending=replaySession.snapshot().pendingTerminal;
assert.strictEqual(replayPending.terminalEventId,ackFaultEventId,'reload recovery must retain the pending terminal id');
const replayPromptStats=vm.runInContext('PromptStats.create(__replayAdapter)',sandbox);
assert.strictEqual(replayPromptStats.load().ok,true);
assert.strictEqual(replayPromptStats.applyTerminalEvent(replayPending).duplicate,true,'replay must deduplicate aggregate data already committed before ACK failure');
assert.strictEqual(replayPromptStats.snapshot().skipped,nativePromptSkippedBeforeAck+1,'native replay must not double-count the outcome');
const replayHistoryStats=vm.runInContext('HistoryStats.create(__replayAdapter)',sandbox);
assert.strictEqual(replayHistoryStats.load({}).ok,true);
const replayHistoryBefore=JSON.stringify(replayHistoryStats.snapshot());
assert.strictEqual(replayHistoryStats.applyTerminalEvent(replayPending).duplicate,true,'history replay must deduplicate the same pending event');
assert.strictEqual(JSON.stringify(replayHistoryStats.snapshot()),replayHistoryBefore,'history replay must not increment the outcome twice');
const replayAdaptiveStats=vm.runInContext('AdaptivePracticeStats.create(__replayAdapter)',sandbox);
assert.strictEqual(replayAdaptiveStats.load().ok,true);
const replayAdaptiveBefore=JSON.stringify(replayAdaptiveStats.snapshot());
assert.strictEqual(replayAdaptiveStats.recordTerminal(replayPending.adaptiveSummary).duplicate,true,'learning replay must deduplicate the same pending event');
assert.strictEqual(JSON.stringify(replayAdaptiveStats.snapshot()),replayAdaptiveBefore,'learning replay must not train the same outcome twice');

// --- Display: zoom readout and F12 interface toggle (last, because wheel zoom changes the camera) ---
assert.strictEqual(vm.runInContext('DISPLAY_CONFIG.showZoomIndicator', sandbox), true, 'zoom readout is shown by default');
assert.strictEqual(vm.runInContext('DISPLAY_CONFIG.startUiHidden', sandbox), false, 'interface starts visible by default');
assert.strictEqual(zoomIndicatorEl.hidden, false, 'zoom readout element is not hidden by default');
const zoomReadoutBefore = zoomIndicatorEl.textContent;
inputSurface.dispatch('wheel', { deltaY: -1, clientX: 400, clientY: 300 });
assert.notStrictEqual(zoomIndicatorEl.textContent, zoomReadoutBefore, 'zoom readout updates after wheel zoom');
assert.strictEqual(zoomIndicatorEl.textContent, `${Math.round(vm.runInContext('scale', sandbox) * 100)}%`, 'zoom readout tracks the scale after wheel zoom');
// Read back through the app's storage handle: earlier injected storage faults leave it in session-only mode.
assert.strictEqual(vm.runInContext('ViewZoom.loadView(appStorage).scale', sandbox), vm.runInContext('scale', sandbox), 'a wheel zoom saves the current scale for the next page load');
// A settled pan is saved once the commit timer fires, with the camera position.
vm.runInContext('cameraX = 37; cameraY = -21; commitCameraExactNow();', sandbox);
advanceTime(400); flushRaf();
// Compared as JSON: objects built inside the VM context have a different prototype than this realm's.
assert.strictEqual(vm.runInContext('JSON.stringify(ViewZoom.loadView(appStorage))', sandbox), JSON.stringify({ scale: vm.runInContext('scale', sandbox), cameraX: 37, cameraY: -21 }), 'a settled camera move saves the position for the next page load');

// The category chips show completed counts, and the Completed breakdown lists each category.
promptTally.children = [];
vm.runInContext('renderPromptCard()', sandbox);
const expectedTally = JSON.parse(vm.runInContext('JSON.stringify(PromptStats.completedTally(promptStats.snapshot()))', sandbox));
assert.strictEqual(promptCountElements.line.textContent, String(expectedTally.line), 'the Line chip shows its completed count');
assert.strictEqual(promptCountElements.shape.textContent, String(expectedTally.shape.triangle + expectedTally.shape.rectangle + expectedTally.shape.circle), 'the Shape chip sums triangle, rectangle and circle completions');
assert.strictEqual(promptCountElements.angle.textContent, String(expectedTally.angle), 'the Angle chip shows its completed count');
assert.strictEqual(promptCountElements.mixed.textContent, String(expectedTally.total), 'the Mixed chip shows the total completed count');
assert.strictEqual(promptTally.children.length, 10, 'the Completed breakdown lists ten rows (arches included)');

// The held-for-recovery notice lives in Settings; the prompt card has no notice element.
assert.strictEqual(sandbox.document.getElementById('prompt-terminal-notice'), null,'the prompt card has no terminal notice element');
const collectText = node => [node.textContent || '', ...(node.children || []).map(collectText)].join('\n');
vm.runInContext("terminalAccountingMessage='This prompt outcome is held for recovery (test).';", sandbox);
const settingsHost = sandbox.document.createElement('div');
vm.runInContext('renderSettingsView(__settingsHost)', Object.assign(sandbox, { __settingsHost: settingsHost }));
assert(collectText(settingsHost).includes('held for recovery (test)'), 'the held-for-recovery notice appears in the Settings storage section');
vm.runInContext("terminalAccountingMessage='';", sandbox);

const pressF12 = () => sandbox.dispatchWindow('keydown', { key: 'F12', code: 'F12' });
traceReferenceLayer.hidden = false; // tracing ghost visible
pressF12();
assert(body.classList.contains('ui-hidden'), 'F12 hides the interface');
assert.strictEqual(traceReferenceLayer.hidden, false, 'F12 must not hide a visible tracing ghost');
pressF12();
assert(!body.classList.contains('ui-hidden'), 'F12 again shows the interface');
assert.strictEqual(traceReferenceLayer.hidden, false, 'F12 leaves the tracing ghost alone when showing the interface');
traceReferenceLayer.hidden = true;
// An auto-repeated F12 keydown must not flicker the interface.
sandbox.dispatchWindow('keydown', { key: 'F12', code: 'F12', repeat: true });
assert(!body.classList.contains('ui-hidden'), 'an auto-repeated F12 keydown does not toggle the interface');

// --- Pen input (Pointer Events) ---
// A pen draws exactly like a mouse, touch is not a drawing input, a gesture always
// releases its pointer, and no gesture can latch drawing off for the session.
// Plan: docs/implementation-plans/ART_TRAINER_PEN_INPUT_TIER1_IMPLEMENTATION_PLAN.md
const pen = { pointerId: 7, pointerType: 'pen' };
const penStrokeCountBefore = vm.runInContext('practiceStats.getStrokeCount()', sandbox);
const penStrokeTotalBefore = vm.runInContext('strokes.length', sandbox);

inputSurface.dispatch('pointerdown', { ...pen, button: 0, buttons: 1, clientX: 600, clientY: 400 });
assert(body.classList.contains('is-drawing'), 'a pen pointerdown starts a stroke');
assert(capturedPointers.has(7), 'a pen stroke captures its pointer');
sandbox.dispatchWindow('pointermove', { ...pen, buttons: 1, clientX: 640, clientY: 400 });
sandbox.dispatchWindow('pointermove', { ...pen, buttons: 1, clientX: 680, clientY: 400 });
sandbox.dispatchWindow('pointerup', { ...pen, button: 0, clientX: 680, clientY: 400 });
assert(!body.classList.contains('is-drawing'), 'a pen pointerup ends the stroke');
assert.strictEqual(vm.runInContext('practiceStats.getStrokeCount()', sandbox), penStrokeCountBefore + 1, 'a pen stroke is counted once');
assert.strictEqual(vm.runInContext('strokes.length', sandbox), penStrokeTotalBefore + 1, 'a pen stroke stores exactly one stroke');
assert(!capturedPointers.has(7), 'a finished pen stroke releases its pointer');

// Pen hover still drives the custom cursor but must never draw.
const hoverTransformBefore = cursor.style.transform;
sandbox.dispatchWindow('pointermove', { ...pen, buttons: 0, clientX: 700, clientY: 420 });
assert.notStrictEqual(cursor.style.transform, hoverTransformBefore, 'pen hover moves the custom cursor');
assert.strictEqual(vm.runInContext('strokes.length', sandbox), penStrokeTotalBefore + 1, 'pen hover does not start a stroke');

// Touch is deliberately not a drawing input.
const touchStrokeTotalBefore = vm.runInContext('strokes.length', sandbox);
inputSurface.dispatch('pointerdown', { pointerId: 9, pointerType: 'touch', button: 0, buttons: 1, clientX: 200, clientY: 200 });
sandbox.dispatchWindow('pointermove', { pointerId: 9, pointerType: 'touch', buttons: 1, clientX: 260, clientY: 260 });
sandbox.dispatchWindow('pointerup', { pointerId: 9, pointerType: 'touch', button: 0, clientX: 260, clientY: 260 });
assert(!body.classList.contains('is-drawing'), 'a touch pointerdown does not start a stroke');
assert.strictEqual(vm.runInContext('strokes.length', sandbox), touchStrokeTotalBefore, 'touch input leaves the drawing untouched');

// A cancelled gesture keeps its ink but must leave the app able to draw.
const cancelCountBefore = vm.runInContext('practiceStats.getStrokeCount()', sandbox);
inputSurface.dispatch('pointerdown', { pointerId: 11, pointerType: 'pen', button: 0, buttons: 1, clientX: 300, clientY: 500 });
sandbox.dispatchWindow('pointermove', { pointerId: 11, pointerType: 'pen', buttons: 1, clientX: 380, clientY: 500 });
sandbox.dispatchWindow('pointercancel', { pointerId: 11, pointerType: 'pen' });
assert(!body.classList.contains('is-drawing'), 'a cancelled pen gesture stops drawing');
assert.strictEqual(vm.runInContext('practiceStats.getStrokeCount()', sandbox), cancelCountBefore + 1, 'a cancelled pen gesture keeps the ink it drew');

// Losing the window mid-stroke must not latch drawing off.
inputSurface.dispatch('pointerdown', { pointerId: 12, pointerType: 'pen', button: 0, buttons: 1, clientX: 320, clientY: 520 });
sandbox.dispatchWindow('pointermove', { pointerId: 12, pointerType: 'pen', buttons: 1, clientX: 400, clientY: 520 });
sandbox.dispatchWindow('blur', {});
assert(!body.classList.contains('is-drawing'), 'blurring mid-stroke closes the stroke instead of latching');

// A primary press whose pointerup never arrived is recovered on the next press.
const orphanCountBefore = vm.runInContext('practiceStats.getStrokeCount()', sandbox);
inputSurface.dispatch('pointerdown', { pointerId: 13, pointerType: 'pen', button: 0, buttons: 1, clientX: 500, clientY: 500 });
sandbox.dispatchWindow('pointermove', { pointerId: 13, pointerType: 'pen', buttons: 1, clientX: 560, clientY: 500 });
inputSurface.dispatch('pointerdown', { pointerId: 14, pointerType: 'pen', button: 0, buttons: 1, clientX: 600, clientY: 550 });
assert(body.classList.contains('is-drawing'), 'a new pen press recovers from a missing pointerup');
assert.strictEqual(vm.runInContext('practiceStats.getStrokeCount()', sandbox), orphanCountBefore + 1, 'the orphaned stroke is closed and counted');
sandbox.dispatchWindow('pointermove', { pointerId: 14, pointerType: 'pen', buttons: 1, clientX: 640, clientY: 550 });
sandbox.dispatchWindow('pointerup', { pointerId: 14, pointerType: 'pen', button: 0, clientX: 640, clientY: 550 });
assert(!body.classList.contains('is-drawing'), 'drawing works normally after orphan recovery');

// A pen barrel click pans but must not latch glide mode; a mouse right click still toggles it.
inputSurface.dispatch('pointerdown', { pointerId: 15, pointerType: 'pen', button: 2, buttons: 2, clientX: 700, clientY: 300 });
sandbox.dispatchWindow('pointerup', { pointerId: 15, pointerType: 'pen', button: 2, clientX: 700, clientY: 300 });
assert.strictEqual(vm.runInContext('glide.active', sandbox), false, 'a quick pen barrel click does not toggle glide mode');
inputSurface.dispatch('pointerdown', { pointerId: 1, pointerType: 'mouse', button: 2, buttons: 2, clientX: 700, clientY: 300 });
sandbox.dispatchWindow('pointerup', { pointerId: 1, pointerType: 'mouse', button: 2, clientX: 700, clientY: 300 });
assert.strictEqual(vm.runInContext('glide.active', sandbox), true, 'a quick mouse right click still toggles glide mode');
sandbox.dispatchWindow('keydown', { key: 'Escape', code: 'Escape', target: {} });
assert.strictEqual(vm.runInContext('glide.active', sandbox), false, 'Escape still exits glide mode');

console.log('Main runtime smoke passed: counts preserved, v3 chunk storage, camera preview/commit, Phase 9 prompt integration, idle rendering, safe clear, zoom readout, pen pointer input and F12 toggle.');
})().catch(error=>{console.error(error);process.exitCode=1;});
