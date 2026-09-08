const assert = require('assert');
const { performance } = require('perf_hooks');
const R = require('../js/shape-relationship-stats.js');
const H = require('../js/history-stats.js');

function memoryStorage(){const map=new Map();return{getItem(k){return map.has(k)?map.get(k):null;},setItem(k,v){map.set(k,String(v));}};}
const fakeTimers={setTimeout(){return 1;},clearTimeout(){}};
function geom(x,y,size=50){return{polygonWorld:[x,y,x+size,y,x+size,y+size,x,y+size],centroidWorld:{x:x+size/2,y:y+size/2},bboxWorld:{minX:x,minY:y,maxX:x+size,maxY:y+size},areaWorld:size*size,diagonalWorld:Math.hypot(size,size),sourceStrokeIds:[]};}

// Thousands of far-apart recognized shapes should remain local-candidate dominated.
{
  const s=R.create(memoryStorage(),{...fakeTimers,debounceMs:999999});s.load();
  const n=5000; const t0=performance.now();
  for(let i=0;i<n;i++){
    // 800 world units keeps each square outside the nearby threshold and mostly
    // in separate grid neighborhoods while still exercising the runtime index.
    const result=s.recordRecognizedShape(i%3===0?'Triangle':i%3===1?'Square':'Circle',geom(i*800,0));
    assert(result.ok);
  }
  const elapsed=performance.now()-t0;
  assert.strictEqual(s.canvasSnapshot().instances.length,n);
  assert.strictEqual(s.snapshot().totalRelationships,0);
  assert(elapsed < 2500,`relationship insertion unexpectedly slow: ${elapsed.toFixed(1)} ms`);
  console.log(`phase8 relationships: ${n} sparse shapes in ${elapsed.toFixed(1)} ms`);
}

// History storage grows by active day rather than events; many same-day events remain one bucket.
{
  const storage=memoryStorage(); let now=new Date(2026,8,8,12).getTime(); const h=H.create(storage,{now:()=>now,...fakeTimers});
  h.load({shapeCounts:{Triangle:0,Square:0,Circle:0},practice:{strokeCount:0,strokeDistanceCssPx:0,cornerCount:0},direction:{runCount:0,straightDistanceCssPx:0}});
  const t0=performance.now(); for(let i=0;i<20000;i++)h.recordStroke({distanceCssPx:10,cornerAnglesDeg:[],directionRuns:[]}); const elapsed=performance.now()-t0;
  const snap=h.snapshot(); assert.strictEqual(Object.keys(snap.days).length,1); assert.strictEqual(snap.days['2026-09-08'].strokeCount,20000); assert(elapsed<1500,`history event aggregation unexpectedly slow: ${elapsed.toFixed(1)} ms`);
  console.log(`phase8 history: 20,000 events in ${elapsed.toFixed(1)} ms, 1 daily bucket`);
}

console.log('phase8-performance: PASS');
