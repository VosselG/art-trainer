const assert = require('assert');
global.StrokeDirectionAnalysis = require('../js/stroke-direction-analysis.js');
const Stats = require('../js/stroke-direction-stats.js');
function storage(initial={}){ const map=new Map(Object.entries(initial)); return {map,getItem:k=>map.has(k)?map.get(k):null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k)}; }
{
  const s=storage(); const st=Stats.create(s,{debounceMs:0}); assert(st.load().ok);
  assert(st.recordRuns([{angleDeg:0,lengthCssPx:20},{angleDeg:92,lengthCssPx:30}]));
  assert.strictEqual(st.snapshot().runCount,2);
  assert.strictEqual(st.snapshot().countBins['0'],1);
  assert.strictEqual(st.snapshot().countBins['18'],1);
  assert(st.flush());
  const saved=JSON.parse(s.getItem(Stats.STORAGE_KEY));
  assert.strictEqual(saved.straightDistanceCssPx,50);
  const st2=Stats.create(s); assert(st2.load().ok); assert.deepStrictEqual(st2.snapshot(),saved);
}
{
  const raw=JSON.stringify({version:1,runCount:2,straightDistanceCssPx:20,countBins:{0:1},distanceBins:{0:20}});
  const s=storage({[Stats.STORAGE_KEY]:raw}); const st=Stats.create(s); const r=st.load(); assert.strictEqual(r.ok,false); assert.strictEqual(s.getItem(Stats.STORAGE_KEY),raw);
}
console.log('stroke-direction-stats: PASS');
