const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

console.log('=== RECOGNITION MAIN/WORKER BOUNDARY ===');
const main = fs.readFileSync(path.join(__dirname, '../js/main.js'), 'utf8');
const start = main.indexOf('function createRecognitionEngine(onResults) {');
const end = main.indexOf('\nconst recognitionEngine = createRecognitionEngine', start);
assert(start >= 0 && end > start);
const fnSource = main.slice(start, end);

const posts = [];
class MockWorker {
  constructor(url) { this.url = url; this.onmessage = null; this.onerror = null; }
  postMessage(message, transfer) { posts.push({ message, transfer: transfer || [] }); }
}

const sandbox = {
  console,
  Worker: MockWorker,
  RecognitionCore: require('../js/recognition-core.js'),
  Float64Array,
  Point: function Point(x,y,id){this.X=x;this.Y=y;this.ID=id;},
  ShapeClassifier: {
    createPrimitiveRecognizer(){ return {}; },
    classifyShape(){ return null; },
    classifyClusters(){ return []; }
  },
  setTimeout, clearTimeout,
  requestIdleCallback: undefined,
  RECOGNITION_TRANSFER_MIN_COORDS: 256
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(fnSource, sandbox);
vm.runInContext('globalThis.engine = createRecognitionEngine(() => {})', sandbox);

const meta = { id: 7, startTime: 1, endTime: 2, scale: 1, bbox: {minX:0,minY:0,maxX:10,maxY:10} };
sandbox.meta = meta;
sandbox.longCoords = Array.from({length: 300}, (_,i) => i * 0.25);
vm.runInContext('engine.addStroke(meta, longCoords)', sandbox);
assert.strictEqual(posts.length, 1);
assert(posts[0].message.stroke.coords instanceof Float64Array);
assert.strictEqual(posts[0].transfer.length, 1);
assert.strictEqual(posts[0].transfer[0], posts[0].message.stroke.coords.buffer);
assert.strictEqual(sandbox.longCoords.length, 300, 'persistent source geometry must stay owned by main thread');
console.log('PASS long recognition payload uses one transferable Float64Array copy');

posts.length = 0;
sandbox.shortCoords = [0,0,1,1,2,2,3,3];
vm.runInContext('engine.addStroke(meta, shortCoords)', sandbox);
assert.strictEqual(posts.length, 1);
assert(Array.isArray(posts[0].message.stroke.coords));
assert.strictEqual(posts[0].transfer.length, 0);
assert.notStrictEqual(posts[0].message.stroke.coords, sandbox.shortCoords);
console.log('PASS tiny payload avoids transferable setup overhead');

console.log('All recognition boundary tests passed.');
