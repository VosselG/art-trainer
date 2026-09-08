const assert = require('assert');
const PracticeStats = require('../js/practice-stats.js');
const StrokeDirectionStats = require('../js/stroke-direction-stats.js');
const ShapeVariationStats = require('../js/shape-variation-stats.js');

function makeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return { map, getItem(k){return map.has(k)?map.get(k):null;}, setItem(k,v){map.set(k,String(v));} };
}
function makeTimers() {
  let next=1; const pending=new Map();
  return { setTimeout(fn){const id=next++;pending.set(id,fn);return id;}, clearTimeout(id){pending.delete(id);}, runAll(){const jobs=[...pending.values()];pending.clear();jobs.forEach(fn=>fn());}, size(){return pending.size;} };
}
function variationSample(size=100) {
  return { sizeMeasurable:true,sizeCssPx:size,aspectRatio:1.5,triangleSideRatio:null,rotation:{defined:true,degrees:20,periodDegrees:180,mode:'rectangle-long-axis-180',geometricUndefined:false} };
}

// Practice domains remain independent and reset writes cannot be resurrected by a stale timer.
{
  const storage=makeStorage(), timers=makeTimers();
  const stats=PracticeStats.create(storage,{setTimeout:timers.setTimeout,clearTimeout:timers.clearTimeout});stats.load();
  stats.recordStroke({distanceCssPx:100,cornerAnglesDeg:[45,90]});
  assert.strictEqual(timers.size(),1);
  assert(stats.resetStrokeCount().ok); assert.strictEqual(timers.size(),0); timers.runAll();
  assert.strictEqual(stats.getStrokeCount(),0); assert.strictEqual(stats.getStrokeDistanceCssPx(),100); assert.strictEqual(stats.getCornerCount(),2);
  assert(stats.resetStrokeDistance().ok); assert.strictEqual(stats.getStrokeDistanceCssPx(),0); assert.strictEqual(stats.getCornerCount(),2);
  assert(stats.resetCorners().ok); assert.strictEqual(stats.getCornerCount(),0); assert(Object.values(stats.getAngleBins()).every(v=>v===0));
}

// Explicit practice reset recovers a blocked/corrupt key.
{
  const storage=makeStorage({[PracticeStats.STORAGE_KEY]:'{broken'}); const stats=PracticeStats.create(storage); assert.strictEqual(stats.load().ok,false);
  assert(stats.resetAll().ok); assert.strictEqual(stats.state().persistenceBlocked,false); assert.doesNotThrow(()=>JSON.parse(storage.getItem(PracticeStats.STORAGE_KEY)));
}

// Direction reset clears total + both sparse histograms and cancels pending flush.
{
  const storage=makeStorage(), timers=makeTimers(); const stats=StrokeDirectionStats.create(storage,{setTimeout:timers.setTimeout,clearTimeout:timers.clearTimeout});stats.load();
  stats.recordRuns([{angleDeg:10,lengthCssPx:50},{angleDeg:190,lengthCssPx:75}]); assert.strictEqual(timers.size(),1);
  assert(stats.resetAll().ok); assert.strictEqual(timers.size(),0); timers.runAll();
  const snap=stats.snapshot(); assert.strictEqual(snap.runCount,0); assert.strictEqual(snap.straightDistanceCssPx,0); assert.deepStrictEqual(snap.countBins,{}); assert.deepStrictEqual(snap.distanceBins,{});
}

// Variation reset of one primitive leaves other primitives byte-equivalent.
{
  const storage=makeStorage(), timers=makeTimers(); const stats=ShapeVariationStats.create(storage,{setTimeout:timers.setTimeout,clearTimeout:timers.clearTimeout});stats.load();
  stats.record('Triangle',{...variationSample(80),triangleSideRatio:1.2,rotation:{defined:true,degrees:30,periodDegrees:360,mode:'triangle-apex-360',geometricUndefined:false}});
  stats.record('Square',variationSample(100)); stats.record('Circle',{...variationSample(120),rotation:{defined:false,degrees:null,periodDegrees:null,mode:'round',geometricUndefined:true}});
  const before=stats.snapshot(); assert.strictEqual(timers.size(),1);
  assert(stats.resetShape('Triangle').ok); assert.strictEqual(timers.size(),0); timers.runAll();
  const after=stats.snapshot(); assert.deepStrictEqual(after.Square,before.Square); assert.deepStrictEqual(after.Circle,before.Circle); assert.deepStrictEqual(after.Triangle,ShapeVariationStats.freshShapeStats());
  assert(stats.resetAll().ok); for(const shape of ShapeVariationStats.SHAPES) assert.deepStrictEqual(stats.getShape(shape),ShapeVariationStats.freshShapeStats());
}

console.log('phase8-resets: PASS');
