const assert=require('assert');const {performance}=require('perf_hooks');
const FR=require('../js/form-reference'),PG=require('../js/prompt-generator'),FAM=require('../js/form-attempt-matcher');
function shift(c,dx,dy){const a=Array.from(c),o=[];for(let i=0;i<a.length;i+=2)o.push(a[i]+dx,a[i+1]+dy);return o;}
function historyFor(target,n=96){const templates=target.family==='form'?[target.match.template]:target.items.map(i=>i.match.template),base=templates.flatMap(FR.templateStrokes),out=[];for(let i=0;i<n;i++)out.push({id:i+1,coords:shift(base[i%base.length],(i%6)*240,Math.floor(i/18)*180),sequence:i+1,endedAtMs:i*80});return out;}
const singleT=FR.generate('Box',123),single={family:'form',targetType:'Box',match:{form:'Box',template:singleT}},singleHistory=historyFor(single);
let pair=null;for(let seed=0;seed<5000&&!pair;seed++){const t=PG.generate({mode:'3d',profile:'full',seed});if(t.family==='formComposition')pair=t;}assert(pair);const pairHistory=historyFor(pair);
let t0=performance.now();for(let i=0;i<300;i++)FAM.analyze(single,singleHistory);const singleAvg=(performance.now()-t0)/300;
t0=performance.now();for(let i=0;i<80;i++)FAM.analyze(pair,pairHistory);const pairAvg=(performance.now()-t0)/80;
assert(FAM.buildCandidates(singleHistory,{form:'Box'}).length<=36);assert(FAM.buildCandidates(pairHistory,{composition:true}).length<=40);
// Worker-side work can be materially heavier than one raw detector pass, but it
// must stay bounded and comfortably below a frame-scale backlog on ordinary inputs.
assert(singleAvg<20,`single best-attempt analysis too slow: ${singleAvg.toFixed(2)}ms`);
assert(pairAvg<60,`pair best-attempt analysis too slow: ${pairAvg.toFixed(2)}ms`);
console.log('Phase 9.1.1 best-attempt performance passed',{singleAvgMs:+singleAvg.toFixed(3),pairAvgMs:+pairAvg.toFixed(3)});
