'use strict';
const assert=require('assert');
const Geometry=require('../js/prompt-geometry');
const Evaluator=require('../js/attempt-evaluator');
const Generator=require('../js/prompt-generator');
const Reference=require('../js/form-reference');
const Matcher=require('../js/form-attempt-matcher');
const Selector=require('../js/adaptive-selector');
const Adaptive=require('../js/adaptive-practice-stats');

function pathAlong(points,step=2.5){const out=[];for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],n=Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/step);for(let j=0;j<n;j++)out.push({x:a.x+(b.x-a.x)*j/n,y:a.y+(b.y-a.y)*j/n});}out.push(points[points.length-1]);return out;}
function screenStrokes(strokes,scale,anchor,dx=0,dy=0){return strokes.map((s,i)=>({id:s.id??i+1,sequence:s.sequence??i+1,endedAtMs:s.endedAtMs??(i+1)*100,coords:Array.from(s.coords||s).map((v,j)=>j%2===0?anchor.x+(v-110)*scale+dx:anchor.y+(v-90)*scale+dy)}));}

// R3: dense samples along the complete legs are measured, independent of the
// pointer's point spacing; scaling also keeps the two expected leg lengths in sync.
const corner=Generator.realizeStructure({mode:'2d',family:'corner',category:'angle',features:{angleBin:5,orientationBin:0,ratioBin:1,overallScaleCssPx:150}},{seed:3,mode:'2d',profile:'full'});
const denseCorner=pathAlong(Geometry.targetContours(corner)[0].points);
const denseResult=Evaluator.evaluate({target:corner,candidates:[{id:1,sourceStrokeIds:[1],points:denseCorner}]});
assert(denseResult.evidenceAvailable&&denseResult.accepted,'dense ideal corner legs should pass');
const scaledCorner=Geometry.scaleTarget(corner,1.5);
assert.deepStrictEqual(scaledCorner.match.legLengths,corner.match.legLengths.map(x=>x*1.5),'corner legLengths must scale with the rendered reference');
const scaledCornerResult=Evaluator.evaluate({target:scaledCorner,candidates:[{id:2,points:pathAlong(Geometry.targetContours(scaledCorner)[0].points)}]});
assert(scaledCornerResult.accepted,'scaled corner should use its scaled leg lengths');

// F2: exact traced corners keep their true endpoints at each display scale,
// while oversized freehand legs remain oversized in both score and gates.
const reproCorner=Generator.realizeStructure({mode:'2d',family:'corner',category:'angle',features:{orientationBin:0,angleBin:5,ratioBin:1,overallScaleCssPx:120}},{seed:5,mode:'2d',profile:'varied'});
const reproPoints=Geometry.targetContours(reproCorner)[0].points;
function unevenPath(points){const out=[points[0]],steps=[.7,7.5,1.2,4.3,9.1,2.1];let cycle=0;for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],length=Math.hypot(b.x-a.x,b.y-a.y);let at=steps[cycle++%steps.length];while(at<length){const t=at/length;out.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});at+=steps[cycle++%steps.length];}out.push(b);}return out;}
for(const displayScale of [1,320/220,2]){
  const tracedTarget=Geometry.scaleTarget(reproCorner,displayScale),center={x:500,y:400},tracePoints=pathAlong(Geometry.targetContours(tracedTarget)[0].points).map(p=>({x:center.x+p.x-110,y:center.y+p.y-90}));
  const exactTrace=Evaluator.evaluate({target:tracedTarget,candidates:[{id:100+displayScale,points:tracePoints}],assistance:'traced',anchor:center});
  assert(exactTrace.accepted,`exact traced corner at scale ${displayScale} should pass using its real endpoints (errors: ${JSON.stringify(exactTrace.metrics?.endpointErrors)})`);
  assert(Math.abs(exactTrace.metrics.totalSize-reproCorner.match.legLengths.reduce((a,b)=>a+b,0)*displayScale)<3,'exact traced corner score should use full displayed leg lengths');
  if(displayScale===320/220){
    const uneven=Geometry.targetContours(tracedTarget)[0].points.map(p=>({x:center.x+p.x-110,y:center.y+p.y-90}));
    const unevenTrace=Evaluator.evaluate({target:tracedTarget,candidates:[{id:211,points:unevenPath(uneven)}],assistance:'traced',anchor:center});
    assert(unevenTrace.accepted,'exact corner with dense uneven sampling should pass');
  }
}
const vertex=reproPoints[1],oversized=[];
for(const factor of [1,3,10]){
  const path=[{x:vertex.x+(reproPoints[0].x-vertex.x)*factor,y:vertex.y+(reproPoints[0].y-vertex.y)*factor},vertex,{x:vertex.x+(reproPoints[2].x-vertex.x)*factor,y:vertex.y+(reproPoints[2].y-vertex.y)*factor}];
  const measured=Evaluator.evaluate({target:reproCorner,candidates:[{id:300+factor,points:pathAlong(path)}]});
  const expectedSize=reproCorner.match.legLengths.reduce((a,b)=>a+b,0)*factor;
  assert(measured.evidenceAvailable,`oversized corner factor ${factor} should produce measurable evidence`);
  assert(Math.abs(measured.metrics.totalSize-expectedSize)<3,`factor ${factor} should report full leg length ${expectedSize}, got ${measured.metrics.totalSize}`);
  if(factor>1)assert(!measured.accepted,`oversized freehand corner factor ${factor} must not pass`);
  oversized.push(measured.metrics.totalSize);
}
assert(oversized[1]>oversized[0]*2.9&&oversized[2]>oversized[0]*9.9,'learning metrics should distinguish 120, 360, and 1,200 px corners');

// R4: coverage follows the complete outline, not just its four vertices.
const square={family:'primitive',targetType:'Square',match:{sizeCssPx:100,referencePolygon:[{x:60,y:50},{x:160,y:50},{x:160,y:150},{x:60,y:150}]}};
const tinyMarks=[[{x:60,y:50},{x:65,y:50}],[{x:160,y:50},{x:160,y:55}],[{x:160,y:150},{x:155,y:150}],[{x:60,y:150},{x:60,y:145}]].map((points,i)=>({id:i,points}));
const markResult=Evaluator.evaluate({target:square,candidates:tinyMarks});
assert(markResult.evidenceAvailable&&!markResult.accepted&&markResult.percent<60,'four tiny corner marks must not approximate a complete square');
const fullSquare=Evaluator.evaluate({target:square,candidates:[{id:9,points:pathAlong([...square.match.referencePolygon,square.match.referencePolygon[0]])}]});
assert(fullSquare.accepted,'complete square outline should pass');

// R5: fixed-screen tracing uses the displayed size and screen placement.
const scale=320/220,anchor={x:500,y:400};
for(const form of ['Box','TriangularPrism','Cylinder','Pyramid','Sphere','Cone']){
  const target=Generator.realizeStructure({mode:'3d',family:'form',category:'shape',form},{seed:41,mode:'3d',profile:'full'}),transformed=Geometry.transformTarget(target,scale,anchor);
  const local=Reference.templateStrokes(target.match.template).map((coords,i)=>({id:i+1,coords,sequence:i+1,endedAtMs:(i+1)*100}));
  const exact=Matcher.analyze(transformed,screenStrokes(local,scale,anchor),{assessmentMode:'fixed-screen'});
  assert(exact.accepted&&exact.similarity>=80,`${form} exact trace at a scaled screen anchor should pass`);
  const moved=Matcher.analyze(transformed,screenStrokes(local,scale,anchor,80,0),{assessmentMode:'fixed-screen'});
  assert(!moved.accepted&&moved.similarity<exact.similarity,`${form} trace displaced from the reference must fail`);
}
const pair=Generator.realizeStructure({mode:'3d',family:'formComposition',category:'shape',forms:['Box','Cylinder'],count:2},{seed:123,mode:'3d',profile:'full'}),screenPair=Geometry.transformTarget(pair,scale,anchor);
const pairStrokes=pair.items.flatMap((item,ii)=>Reference.templateStrokes(item.match.template).map((coords,j)=>({id:ii*100+j+1,coords,sequence:ii*20+j,endedAtMs:(ii*20+j+1)*100})));
assert(Matcher.analyze(screenPair,screenStrokes(pairStrokes,scale,anchor),{assessmentMode:'fixed-screen'}).accepted,'both traced forms in a pair should pass in their screen positions');
assert(!Matcher.analyze(screenPair,screenStrokes(pairStrokes,scale,anchor,80,0),{assessmentMode:'fixed-screen'}).accepted,'a displaced traced pair must not pass through the scene fallback');

// R8: subtype is rotation invariant, and selection/learning retain the actual
// narrow-triangle cell descriptor.
for(const [subtype,seed] of [['equilateral',5],['narrow-tall',6],['broad-flat',7]]){
  const target=Generator.realizeStructure({mode:'2d',family:'primitive',category:'shape',targetType:'Triangle',features:{sizeCssPx:90,rotationDeg:0,subtype}},{seed,mode:'2d',profile:'full'}),expected=Geometry.descriptor(target).subtype,points=target.match.referencePolygon;
  for(const rotation of [0,15,45,90,135,180,225,270,315]){
    const theta=rotation*Math.PI/180,c=Math.cos(theta),s=Math.sin(theta),rotated=points.map(p=>({x:110+(p.x-110)*c-(p.y-90)*s,y:90+(p.x-110)*s+(p.y-90)*c}));
    assert.strictEqual(Geometry.descriptor({...target,match:{...target.match,referencePolygon:rotated}}).subtype,expected,`${subtype} classification at ${rotation}°`);
  }
  if(subtype==='narrow-tall')assert.strictEqual(expected,'narrow-tall');
}
const triangleCandidates=[];
for(const subtype of ['equilateral','broad-flat','narrow-tall']){
  const target=Generator.realizeStructure({mode:'2d',family:'primitive',category:'shape',targetType:'Triangle',features:{sizeCssPx:90,rotationDeg:115,subtype}},{seed:32,mode:'2d',profile:'full'}),descriptor=Geometry.descriptor(target);
  triangleCandidates.push({target,descriptor,leafKey:descriptor.leafKey});
}
const model=Adaptive.fresh();model.promptOrdinal=100;model.totals.qualityObservationsByCategoryAssistance.freehand.shape=50;
for(const c of triangleCandidates)for(const key of [...c.descriptor.featureKeys,c.descriptor.jointKey])model.namespaces.freehand.rows[key]={alpha:10000,beta:1,observations:20,exposureCount:20,lastPresentedOrdinal:99};
const narrow=triangleCandidates.find(c=>c.descriptor.subtype==='narrow-tall');
for(const key of [`shape|Triangle|subtype|narrow-tall`,narrow.descriptor.jointKey])model.namespaces.freehand.rows[key]={alpha:2,beta:10000,observations:20,exposureCount:20,lastPresentedOrdinal:50};
const selected=Selector.select({candidates:triangleCandidates,model,assistance:'freehand',seed:1,category:'shape',forceExploit:true});
const selectedDescriptor=Geometry.descriptor(selected.target);
assert.strictEqual(selectedDescriptor.subtype,'narrow-tall','weak narrow-triangle evidence should select the narrow cell');
const memory=new Map(),storage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>{memory.set(k,String(v));return true;},removeItem:k=>memory.delete(k)};
const learner=Adaptive.create(storage);assert(learner.load().ok);learner.recordShown({category:'shape',descriptor:selectedDescriptor});
assert(learner.recordTerminal({terminalEventId:'r8-narrow',outcome:'completed',occurredAtMs:1000,category:'shape',family:'primitive',dimension:'2d',promptId:'r8-narrow',assistance:'freehand',quality:.25,qualityAvailable:true,train:true,descriptor:selectedDescriptor,components:{}}).ok);
assert.strictEqual(learner.snapshot().namespaces.freehand.rows['shape|Triangle|subtype|narrow-tall'].observations,1,'the selected narrow cell should receive its quality observation');

console.log('review-r2-r8-regressions: PASS');
