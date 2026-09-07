const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

console.log('=== RECOGNITION FLAT PAYLOAD ===');
const root = path.join(__dirname, '..');
const messages = [];
let nextTimer = 1;
const timers = new Map();

const sandbox = {
  console,
  Math,
  Array,
  Number,
  Map,
  Set,
  Float64Array,
  Uint32Array,
  setTimeout(fn) { const id = nextTimer++; timers.set(id, fn); return id; },
  clearTimeout(id) { timers.delete(id); },
  postMessage(msg) { messages.push(msg); }
};
sandbox.self = sandbox;
sandbox.global = sandbox;
vm.createContext(sandbox);
sandbox.importScripts = (...urls) => {
  for (const url of urls) {
    const normalized = path.normalize(path.join(root, 'js', url));
    vm.runInContext(fs.readFileSync(normalized, 'utf8'), sandbox, { filename: normalized });
  }
};
vm.runInContext(fs.readFileSync(path.join(root, 'js/recognizer.worker.js'), 'utf8'), sandbox, { filename: 'recognizer.worker.js' });

function bbox(coords) {
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  for(let i=0;i<coords.length;i+=2){minX=Math.min(minX,coords[i]);minY=Math.min(minY,coords[i+1]);maxX=Math.max(maxX,coords[i]);maxY=Math.max(maxY,coords[i+1]);}
  return {minX,minY,maxX,maxY};
}
function circle(cx,cy,r,n=80){const a=[];for(let i=0;i<=n;i++){const t=Math.PI*2*i/n;a.push(cx+r*Math.cos(t),cy+r*Math.sin(t));}return a;}
function line(x1,y1,x2,y2,n=20){const a=[];for(let i=0;i<=n;i++){const t=i/n;a.push(x1+(x2-x1)*t,y1+(y2-y1)*t);}return a;}
function add(id, coords, start=0, end=100) {
  sandbox.self.onmessage({data:{type:'add-stroke',stroke:{id,startTime:start,endTime:end,scale:1,bbox:bbox(coords),coords}}});
}

add(1, new Float64Array(circle(100,100,60)));
assert(messages.some(m => m.type === 'recognition-result' && m.results.some(r => r.name === 'Circle')));
assert.strictEqual(vm.runInContext('strokeBuffer.length', sandbox), 0, 'fast-path shape must never enter slow buffer');
console.log('PASS worker fast path accepts Float64Array flat coordinates');

messages.length = 0;
add(2, line(0,0,100,0), 0, 100);
add(3, line(100,0,100,100), 110, 210);
add(4, line(100,100,0,100), 220, 320);
add(5, line(0,100,0,0), 330, 430);
sandbox.self.onmessage({data:{type:'flush-now'}});
assert(messages.some(m => m.type === 'recognition-result' && m.results.some(r => r.name === 'Square')));
console.log('PASS slow-path cluster classifies flat-coordinate multi-stroke square');

messages.length = 0;
for (let i = 0; i < 1000; i++) add(1000 + i, circle(i * 200, 0, 50, 40), i * 10, i * 10 + 5);
assert.strictEqual(vm.runInContext('strokeBuffer.length', sandbox), 0);
assert.strictEqual(vm.runInContext('typeof consumedIds', sandbox), 'undefined', 'worker must not retain lifetime consumed-id bookkeeping');
console.log('PASS 1000 fast-path primitives leave no lifetime ID set/buffer growth');

console.log('All flat recognition payload tests passed.');
