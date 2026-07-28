const H=require('./harness');
const {SC,setSeed,samplePath,circleVerts,rectVerts,triVerts,mkStroke,toCloud}=H;
const rec=SC.createPrimitiveRecognizer();
function evalStrokes(strokes){
  const clusters=SC.clusterStrokes(strokes,130,1,4000);
  const out=[];
  for(const c of clusters){const r=SC.classifyShape(toCloud(c.map(s=>s.points)),rec);if(r)out.push(r.name);}
  return out;
}
setSeed(2024);
let t=0; const S=(v)=>{const s=mkStroke(samplePath(v,{step:4,jitter:1.2}),t,300);t+=900;return s;};

// A realistic "sketch a house + person" session containing ZERO intended primitives
const strokes=[];
strokes.push(S([{x:200,y:500},{x:200,y:300}]));            // wall
strokes.push(S([{x:200,y:300},{x:320,y:220}]));            // roof left
strokes.push(S([{x:320,y:220},{x:440,y:300}]));            // roof right
strokes.push(S([{x:440,y:300},{x:440,y:500}]));            // wall
strokes.push(S([{x:200,y:500},{x:440,y:500}]));            // floor
strokes.push(S([{x:260,y:500},{x:260,y:420},{x:310,y:420},{x:310,y:500}])); // door
strokes.push(S([{x:600,y:300},{x:600,y:420}]));            // torso
strokes.push(S([{x:560,y:340},{x:640,y:340}]));            // arms
strokes.push(S([{x:600,y:420},{x:570,y:490}]));            // leg
strokes.push(S([{x:600,y:420},{x:630,y:490}]));            // leg
strokes.push(S([{x:750,y:250},{x:900,y:400}]));            // hatching
strokes.push(S([{x:760,y:250},{x:910,y:400}]));
strokes.push(S([{x:770,y:250},{x:920,y:400}]));

const res=evalStrokes(strokes);
console.log('Realistic sketch with ZERO intended primitives ->', res.length, 'shapes counted:', res.join(', ')||'(none)');

// Intended: 3 primitives drawn deliberately, far apart
setSeed(77); t=0;
const good=[S(circleVerts(200,200,90,90)), S(rectVerts(600,200,180,180)), S(triVerts(1000,200,180,160))];
console.log('3 deliberate primitives ->', evalStrokes(good).join(', '));

// PRECISION on a mixed corpus
setSeed(555);
let tp=0,fp=0,fn=0,total=0;
const gens=[
 ['Circle',()=>[samplePath(circleVerts(400,400,90+H.rnd()*60,90+H.rnd()*60),{step:4,jitter:1.5})]],
 ['Square',()=>[samplePath(rectVerts(400,400,150+H.rnd()*150,150+H.rnd()*150,H.rnd()*45),{step:4,jitter:1.5})]],
 ['Triangle',()=>[samplePath(triVerts(400,400,150+H.rnd()*150,150+H.rnd()*150,H.rnd()*90),{step:4,jitter:1.5})]],
 [null,()=>[samplePath([{x:200+H.rnd()*100,y:300},{x:500+H.rnd()*200,y:300+H.rnd()*200}],{step:4,jitter:1.5})]],
 [null,()=>[samplePath([{x:300,y:300},{x:300,y:500},{x:450,y:500}],{step:4,jitter:1.5})]],
 [null,()=>{const v=[];for(let i=0;i<10;i++)v.push({x:200+i*40,y:400+90*Math.sin(i*1.3)});return[samplePath(v,{step:4,jitter:1.5})];}],
 [null,()=>[samplePath(circleVerts(400,400,120,120,0.5),{step:4,jitter:1.5})]],
];
const conf={};
for(let i=0;i<1400;i++){
  const [exp,gen]=gens[i%gens.length];
  const r=SC.classifyShape(toCloud(gen()),rec);
  const got=r?r.name:null;
  const key=`${exp||'NOT-A-SHAPE'} -> ${got||'(no match)'}`;
  conf[key]=(conf[key]||0)+1;
  total++;
  if(exp&&got===exp)tp++; else if(!exp&&got)fp++; else if(exp&&got!==exp)fn++;
}
console.log('\n=== Mixed corpus (1400 samples, 3/7 are real primitives, 4/7 are not) ===');
Object.entries(conf).sort().forEach(([k,v])=>console.log('  ',k.padEnd(34),v));
console.log(`\n  correct primitive detections: ${tp}`);
console.log(`  false positives (non-shape counted): ${fp}`);
console.log(`  precision = ${(tp/(tp+fp)*100).toFixed(1)}%   (of everything the HUD counted, this % was real)`);

// PERF
console.log('\n=== PERF ===');
const big=[samplePath(circleVerts(400,400,300,300,0,512),{step:1,jitter:1})];
console.log('  points in one large detailed stroke:', big[0].length);
let t0=process.hrtime.bigint();
for(let i=0;i<50;i++) SC.classifyShape(toCloud(big),rec);
console.log('  classifyShape avg:', Number(process.hrtime.bigint()-t0)/50/1e6, 'ms');
const many=[];for(let i=0;i<60;i++)many.push(mkStroke(samplePath([{x:H.rnd()*900,y:H.rnd()*900},{x:H.rnd()*900,y:H.rnd()*900}],{step:6}),i*50,40));
t0=process.hrtime.bigint();
for(let i=0;i<50;i++) SC.clusterStrokes(many,130,1,4000);
console.log('  clusterStrokes(60 strokes) avg:', Number(process.hrtime.bigint()-t0)/50/1e6, 'ms');
