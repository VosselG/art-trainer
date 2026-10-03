'use strict';
const assert=require('assert');
const H=require('./harness');
const SC=H.SC;

function detailed(strokes){return SC.classifyShape(H.toCloud(strokes),SC.createPrimitiveRecognizer(),true);}
function rotate(points,degrees,cx=400,cy=400){const r=degrees*Math.PI/180,c=Math.cos(r),s=Math.sin(r);return points.map(p=>({x:cx+(p.x-cx)*c-(p.y-cy)*s,y:cy+(p.x-cx)*s+(p.y-cy)*c}));}
function noisy(points,seed,step=3,jitter=3){H.setSeed(seed);return H.samplePath(points.map(({x,y})=>({x,y})),{step,jitter});}
function rectangle(width,height,angle,start=0,reverse=false){
  let ring=[{x:400-width/2,y:400-height/2},{x:400+width/2,y:400-height/2},{x:400+width/2,y:400+height/2},{x:400-width/2,y:400+height/2}];
  ring=rotate(ring,angle);if(reverse)ring.reverse();ring=ring.slice(start).concat(ring.slice(0,start));return ring.concat([ring[0]]);
}

// Input density must not dominate the measured ink/perimeter ratio. The same
// noisy circle family is sampled at sparse, medium, and dense pointer rates.
const circleMeasurements=[];
for(const [i,step] of [2.5,3.5,6].entries()){
  H.setSeed(8100+i);const vertices=H.circleVerts(400,400,45,45),stroke=H.samplePath(vertices,{step,jitter:3}),result=detailed([stroke]);
  assert.strictEqual(result.name,'Circle',`3 px jitter circle at ${step} px sample spacing: ${result.reason||'unclassified'}`);
  assert(result.rawInkRatio>1.05,'fixture should retain visible raw sampling inflation');
  assert(result.inkRatio<1.3,`smoothed path estimate should remove high-frequency inflation, got ${result.inkRatio}`);
  circleMeasurements.push(result.inkRatio);
}
assert(Math.max(...circleMeasurements)-Math.min(...circleMeasurements)<.12,`circle path-length estimate should be sampling-density invariant: ${circleMeasurements.join(', ')}`);

// Closed RDP seam and rotation must not turn a supported four-edge rectangle
// into a fifth-side topology. Exercise all start corners, both directions, and
// several screen rotations under ordinary 3 px pointer jitter.
let rectSeed=9200;
for(const [width,height] of [[88,88],[132,88]])for(const angle of [0,17,43,89,137])for(let start=0;start<4;start++)for(const reverse of [false,true]){
  const result=detailed([noisy(rectangle(width,height,angle,start,reverse),rectSeed++,3,3)]);
  assert.strictEqual(result.name,'Square',`rectangle ${width}x${height}, rotation ${angle}, seam ${start}, reverse ${reverse}: ${result.reason||JSON.stringify(result.outlineFit)}`);
  assert(result.outlineFit?.accepted,'rectangle must pass the fitted four-edge outline and coverage checks');
}

// Precision controls: smoothing is limited to path-length accounting. It must
// not turn incomplete, multiply traced, or non-supported outlines into shapes.
const circle=H.circleVerts(400,400,48,48),pentagon=[],hexagon=[],star=[];
for(let i=0;i<=5;i++){const a=i/5*Math.PI*2;pentagon.push({x:400+58*Math.cos(a),y:400+58*Math.sin(a)});}
for(let i=0;i<=6;i++){const a=i/6*Math.PI*2;hexagon.push({x:400+58*Math.cos(a),y:400+58*Math.sin(a)});}
for(let i=0;i<=10;i++){const a=i/10*Math.PI*2,r=i%2?26:62;star.push({x:400+r*Math.cos(a),y:400+r*Math.sin(a)});}
const completeCircle=circle.map(p=>({x:p.x,y:p.y})),retrace=completeCircle.concat(completeCircle.slice(0,-1).reverse()),oversketch=completeCircle.concat(completeCircle.slice(1),completeCircle.slice(1));
const negatives=[
  ['pentagon',[pentagon]],['hexagon',[hexagon]],['star',[star]],
  ['retraced circle',[retrace]],['oversketched circle',[oversketch]],
  ['open half circle',[completeCircle.slice(0,Math.floor(completeCircle.length/2))]],
  ['tiny square',[rectangle(8,8,0)]],
  ['four tiny corner marks',[[{x:352,y:352},{x:357,y:352}],[{x:448,y:352},{x:448,y:357}],[{x:448,y:448},{x:443,y:448}],[{x:352,y:448},{x:352,y:443}]]]
];
for(const [name,strokes] of negatives)assert.strictEqual(H.classify(strokes),null,`${name} must remain rejected`);

console.log('recognition-outline-regressions: PASS');
