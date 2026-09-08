const assert = require('assert');
const HistoryStats = require('../js/history-stats.js');
const fakeTimers = { setTimeout(){ return 1; }, clearTimeout(){} };

function makeStorage(initial={}) { const map=new Map(Object.entries(initial)); return {map,getItem(k){return map.has(k)?map.get(k):null;},setItem(k,v){map.set(k,String(v));}}; }
function current() { return { shapeCounts:{Triangle:10,Square:20,Circle:30}, practice:{strokeCount:100,strokeDistanceCssPx:5000,cornerCount:40}, direction:{runCount:50,straightDistanceCssPx:2500} }; }
function localMs(y,m,d,h=12){return new Date(y,m-1,d,h,0,0,0).getTime();}

// First run captures a factual baseline but creates no daily activity bucket.
{
  let now=localMs(2026,9,8); const storage=makeStorage(); const history=HistoryStats.create(storage,{now:()=>now,...fakeTimers});
  const loaded=history.load(current()); assert(loaded.ok); assert(loaded.created);
  const snap=history.snapshot(); assert.strictEqual(snap.startedDay,'2026-09-08'); assert.deepStrictEqual(snap.days,{}); assert.strictEqual(snap.baseline.practice.strokeCount,100); assert.strictEqual(snap.baseline.shapeCounts.Circle,30);
  assert(storage.getItem(HistoryStats.STORAGE_KEY), 'baseline should be persisted immediately');
}

// Events aggregate into local days and midnight creates a new bucket.
{
  let now=localMs(2026,9,8,23); const storage=makeStorage(); const history=HistoryStats.create(storage,{now:()=>now,...fakeTimers}); history.load(current());
  history.recordStroke({distanceCssPx:100,cornerAnglesDeg:[20,45,90,155],directionRuns:[{lengthCssPx:40},{lengthCssPx:60}]});
  history.recordShape('Triangle'); history.recordShape('Circle');
  history.recordRelationship({pair:'Circle|Square',relation:'contains'});
  history.updateCoverage({direction:{percent:25},angles:{percent:50},shapes:{Triangle:{sizeSpanPercent:20},Square:null,Circle:null}});
  let d=history.snapshot().days['2026-09-08']; assert.strictEqual(d.strokeCount,1); assert.strictEqual(d.strokeDistanceCssPx,100); assert.strictEqual(d.cornerCount,4); assert.strictEqual(d.angleBins['0-30'],1); assert.strictEqual(d.angleBins['30-60'],1); assert.strictEqual(d.angleBins['90-120'],1); assert.strictEqual(d.angleBins['150-180'],1); assert.strictEqual(d.directionRunCount,2); assert.strictEqual(d.straightDistanceCssPx,100); assert.strictEqual(d.shapeCounts.Triangle,1); assert.strictEqual(d.relationships.total,1); assert.strictEqual(d.coverageSnapshot.direction.percent,25);
  now=localMs(2026,9,9,1); history.recordStroke({distanceCssPx:25,cornerAnglesDeg:[],directionRuns:[]});
  assert.strictEqual(history.snapshot().days['2026-09-09'].strokeCount,1); assert.strictEqual(history.snapshot().days['2026-09-08'].strokeCount,1);
}

// Partial resets remove only their matching historical series and update the baseline domain.
{
  let now=localMs(2026,9,8); const storage=makeStorage(); const history=HistoryStats.create(storage,{now:()=>now,...fakeTimers}); history.load(current());
  history.recordStroke({distanceCssPx:100,cornerAnglesDeg:[45],directionRuns:[{lengthCssPx:80}]}); history.recordShape('Triangle'); history.recordRelationship({pair:'Circle|Square',relation:'nearby'}); history.updateCoverage({direction:{percent:10},angles:{percent:20},shapes:{Triangle:{sizeSpanPercent:30},Square:null,Circle:null}});
  const afterLifetimeReset={...current(),practice:{...current().practice,strokeCount:0}};
  assert(history.resetDomain('stroke-count',afterLifetimeReset).ok); let d=history.snapshot().days['2026-09-08']; assert.strictEqual(d.strokeCount,0); assert.strictEqual(d.strokeDistanceCssPx,100); assert.strictEqual(d.cornerCount,1); assert.strictEqual(d.shapeCounts.Triangle,1); assert.strictEqual(history.snapshot().baseline.practice.strokeCount,0);
  assert(history.resetDomain('corners',{...afterLifetimeReset,practice:{...afterLifetimeReset.practice,cornerCount:0}}).ok); d=history.snapshot().days['2026-09-08']; assert.strictEqual(d.cornerCount,0); assert(Object.values(d.angleBins).every(v=>v===0)); assert.strictEqual(d.coverageSnapshot.angles,null); assert.strictEqual(d.strokeDistanceCssPx,100);
  assert(history.resetDomain('triangle-variation',afterLifetimeReset).ok); assert.strictEqual(history.snapshot().days['2026-09-08'].coverageSnapshot.shapes.Triangle,null);
  assert(history.resetDomain('relationships',afterLifetimeReset).ok); assert.strictEqual(history.snapshot().days['2026-09-08'].relationships.total,0); assert.strictEqual(history.snapshot().days['2026-09-08'].shapeCounts.Triangle,1);
}

// History-only reset keeps current lifetime totals as a new baseline and starts at zero activity.
{
  let now=localMs(2026,9,8); const storage=makeStorage(); const history=HistoryStats.create(storage,{now:()=>now,...fakeTimers}); history.load(current()); history.recordStroke({distanceCssPx:12}); history.recordShape('Square');
  const newer={shapeCounts:{Triangle:11,Square:25,Circle:31},practice:{strokeCount:123,strokeDistanceCssPx:6000,cornerCount:41},direction:{runCount:55,straightDistanceCssPx:2800}};
  now=localMs(2026,9,9); assert(history.resetAll(newer).ok); const snap=history.snapshot(); assert.deepStrictEqual(snap.days,{}); assert.strictEqual(snap.startedDay,'2026-09-09'); assert.strictEqual(snap.baseline.practice.strokeCount,123); assert.strictEqual(snap.baseline.shapeCounts.Square,25);
}

// Corruption is protected during normal operation but explicit history reset recovers it.
{
  const original='{bad'; const storage=makeStorage({[HistoryStats.STORAGE_KEY]:original}); const history=HistoryStats.create(storage,{now:()=>localMs(2026,9,8),...fakeTimers}); const loaded=history.load(current()); assert.strictEqual(loaded.ok,false); history.recordStroke({distanceCssPx:10}); assert.strictEqual(history.flush(),false); assert.strictEqual(storage.getItem(HistoryStats.STORAGE_KEY),original); assert(history.resetAll(current()).ok); assert.doesNotThrow(()=>JSON.parse(storage.getItem(HistoryStats.STORAGE_KEY)));
}

console.log('history-stats: PASS');
