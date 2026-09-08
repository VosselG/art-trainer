const assert = require('assert');
const R = require('../js/shape-relationship-stats.js');

function makeStorage(initial={}) { const map=new Map(Object.entries(initial)); return {map,getItem(k){return map.has(k)?map.get(k):null;},setItem(k,v){map.set(k,String(v));}}; }
function geom(x0,y0,x1,y1){return{polygonWorld:[x0,y0,x1,y0,x1,y1,x0,y1],centroidWorld:{x:(x0+x1)/2,y:(y0+y1)/2},bboxWorld:{minX:x0,minY:y0,maxX:x1,maxY:y1},areaWorld:(x1-x0)*(y1-y0),diagonalWorld:Math.hypot(x1-x0,y1-y0),sourceStrokeIds:[]};}

// Each immutable pair is evaluated once; aggregate + directional containment are recorded.
{
  const storage=makeStorage(); const s=R.create(storage,{debounceMs:999999}); assert(s.load().ok);
  let result=s.recordRecognizedShape('Square',geom(0,0,100,100)); assert(result.ok); assert.strictEqual(result.events.length,0);
  result=s.recordRecognizedShape('Circle',geom(25,25,75,75)); assert.strictEqual(result.events.length,1); assert.strictEqual(result.events[0].relation,'contains'); assert.strictEqual(result.events[0].containmentDirection,'Square>Circle');
  let snap=s.snapshot(); assert.strictEqual(snap.totalRelationships,1); assert.strictEqual(snap.pairTotals['Circle|Square'],1); assert.strictEqual(snap.containmentDirections['Square>Circle'],1); assert.strictEqual(s.canvasSnapshot().edges.length,1);
  // A third far shape does not re-count the old pair.
  result=s.recordRecognizedShape('Triangle',geom(1000,1000,1050,1050)); assert.strictEqual(result.events.length,0); assert.strictEqual(s.snapshot().totalRelationships,1);
  assert(s.flush());

  // Registry survives reload and new shapes can relate to old ones without rescanning recognition history.
  const reloaded=R.create(storage,{debounceMs:999999}); assert(reloaded.load().ok); assert.strictEqual(reloaded.canvasSnapshot().instances.length,3);
  result=reloaded.recordRecognizedShape('Triangle',geom(110,0,160,50)); assert(result.ok); assert(result.events.length>=1,'new nearby shape should relate to at least the stored square');
  const after=reloaded.snapshot(); assert(after.totalRelationships>1);
  const groups=reloaded.connectedGroups(); assert(groups.length>=1); assert(groups.some(g=>g.composition.Square>=1));

  // Clear Canvas drops only current instances/edges; lifetime stats survive.
  const lifetimeBefore=reloaded.snapshot(); assert(reloaded.clearCanvas().ok); assert.strictEqual(reloaded.canvasSnapshot().instances.length,0); assert.deepStrictEqual(reloaded.snapshot(),lifetimeBefore);
  // Relationship Settings reset clears both lifetimes and registry.
  reloaded.recordRecognizedShape('Square',geom(0,0,100,100)); reloaded.recordRecognizedShape('Circle',geom(20,20,80,80)); assert(reloaded.snapshot().totalRelationships>0);
  assert(reloaded.resetAll().ok); assert.strictEqual(reloaded.snapshot().totalRelationships,0); assert.strictEqual(reloaded.canvasSnapshot().instances.length,0); assert.strictEqual(reloaded.canvasSnapshot().edges.length,0);
}

// Corrupted keys are not automatically overwritten; explicit reset recovers both stores.
{
  const storage=makeStorage({[R.STORAGE_KEY]:'{bad',[R.CANVAS_STORAGE_KEY]:'{bad'}); const s=R.create(storage); const load=s.load(); assert.strictEqual(load.ok,false); assert.strictEqual(s.flush(),true); assert.strictEqual(storage.getItem(R.STORAGE_KEY),'{bad'); assert(s.resetAll().ok); assert.doesNotThrow(()=>JSON.parse(storage.getItem(R.STORAGE_KEY))); assert.doesNotThrow(()=>JSON.parse(storage.getItem(R.CANVAS_STORAGE_KEY)));
}

// Structurally valid-looking but internally inconsistent aggregate data is rejected.
{
  const bad = R.freshStats();
  bad.totalRelationships = 1;
  // relation/pair sums still zero: impossible state.
  const storage = makeStorage({ [R.STORAGE_KEY]: JSON.stringify(bad) });
  const s = R.create(storage);
  const loaded = s.load();
  assert.strictEqual(loaded.statsOk, false);
  assert.strictEqual(storage.getItem(R.STORAGE_KEY), JSON.stringify(bad));
}

console.log('shape-relationship-stats: PASS');
