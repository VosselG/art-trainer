const assert=require('assert');const {performance}=require('perf_hooks');
const PG=require('../js/prompt-generator'),PM=require('../js/prompt-matcher'),FR=require('../js/form-reference'),FD=require('../js/form-detector'),S=require('../js/prompt-similarity');
function centroid(poly){let x=0,y=0;for(const p of poly){x+=p.x;y+=p.y;}return{x:x/poly.length,y:y/poly.length};}
function candidate(item,id){const m=item.match||{},poly=m.referencePolygon||[],c=m.referenceCenter||centroid(poly);return{instanceId:id,name:item.targetType,sourceStrokeIds:[id],variation:{sizeCssPx:m.sizeCssPx,aspectRatio:m.aspectRatio,triangleSideRatio:m.triangleSideRatio,rotation:m.rotation},geometry:{polygonWorld:poly.flatMap(p=>[p.x,p.y]),centroidWorld:c}};}
let comp=null;for(let seed=0;seed<5000&&!comp;seed++){const t=PG.generate({mode:'2d',profile:'full',seed});if(t.family==='composition2d'&&t.items.length===3)comp=t;}assert(comp);
const candidates=comp.items.map((x,i)=>candidate(x,i+1));for(let i=0;i<6;i++)candidates.push({...candidates[i%3],instanceId:20+i,sourceStrokeIds:[20+i]});
let t0=performance.now();for(let i=0;i<5000;i++)PM.matchComposition2D(comp,candidates);const assignAvg=(performance.now()-t0)/5000;
let pair=null;for(let seed=0;seed<5000&&!pair;seed++){const t=PG.generate({mode:'3d',profile:'full',seed});if(t.family==='formComposition')pair=t;}assert(pair);
const strokes=pair.items.flatMap((it,ii)=>FR.templateStrokes(it.match.template).map((coords,j)=>({id:ii*100+j+1,coords})));
t0=performance.now();for(let i=0;i<750;i++)FD.analyze(pair,strokes);const pairAvg=(performance.now()-t0)/750;
t0=performance.now();for(let i=0;i<5000;i++)S.score(comp,{shapes:candidates});const simAvg=(performance.now()-t0)/5000;
assert(assignAvg<2,`3-shape assignment too slow: ${assignAvg.toFixed(3)}ms`);assert(pairAvg<15,`two-form segmentation too slow: ${pairAvg.toFixed(3)}ms`);assert(simAvg<2,`composition similarity too slow: ${simAvg.toFixed(3)}ms`);
console.log('Phase 9.1 performance passed',{assignAvgMs:+assignAvg.toFixed(3),pairAvgMs:+pairAvg.toFixed(3),similarityAvgMs:+simAvg.toFixed(3)});process.exit(0);
