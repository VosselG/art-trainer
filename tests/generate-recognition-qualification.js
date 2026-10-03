'use strict';
// One-time fresh qualification corpus builder. Run only after classifier code
// and detector settings are frozen. Do not change or filter its output after
// scoring; any detector repair makes this corpus validation and needs a new
// seed space for qualification.
const fs=require('fs'),path=require('path'),crypto=require('crypto');
function rng(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
function gaussian(random){return(random()+random()+random()+random()+random()+random()-3)/1.5;}
function rotate(points,degrees,cx=400,cy=400){const r=degrees*Math.PI/180,c=Math.cos(r),s=Math.sin(r);return points.map(([x,y])=>[cx+(x-cx)*c-(y-cy)*s,cy+(x-cx)*s+(y-cy)*c]);}
function drawShape(family,size,random){
  const cx=400,cy=400,rotation=random()*360;let points;
  if(family==='Circle'){const radius=size/2,start=random()*Math.PI*2;points=[];for(let i=0;i<=80;i++){const a=start+i/80*Math.PI*2;points.push([cx+radius*Math.cos(a),cy+radius*Math.sin(a)]);}}
  else if(family==='Triangle'){const width=size*(.9+random()*.2),height=size*.82;points=[[cx,cy-height/2],[cx-width/2,cy+height/2],[cx+width/2,cy+height/2],[cx,cy-height/2]];}
  else{const width=family==='Rectangle'?size*(1.25+random()*.45):size,height=size;points=[[cx-width/2,cy-height/2],[cx+width/2,cy-height/2],[cx+width/2,cy+height/2],[cx-width/2,cy+height/2],[cx-width/2,cy-height/2]];}
  return rotate(points,rotation,cx,cy);
}
function sample(vertices,random,jitter,step){const out=[];for(let i=1;i<vertices.length;i++){const a=vertices[i-1],b=vertices[i],length=Math.hypot(b[0]-a[0],b[1]-a[1]),count=Math.max(1,Math.round(length/step));for(let j=0;j<count;j++){const t=j/count;out.push([+(a[0]+(b[0]-a[0])*t+jitter*gaussian(random)).toFixed(2),+(a[1]+(b[1]-a[1])*t+jitter*gaussian(random)).toFixed(2)]);}}out.push(vertices[vertices.length-1]);return out;}
const samples=[];
function add(seed,family,expected,condition,strokes){samples.push({seed,label:`${condition}-${family}-${samples.length}`,family,expected,condition,strokes:strokes.map(s=>s.map(([x,y])=>[+x.toFixed(2),+y.toFixed(2)]))});}
function normalSize(random){return 82+random()*36;}
const families=['Circle','Square','Rectangle','Triangle'];

// Generation order is part of the qualification record. Every family is
// measured separately; Rectangle's expected recognizer output is Square.
for(const [familyIndex,family] of families.entries())for(let i=0;i<250;i++){
  const seed=0x73500000+familyIndex*0x10000+i,random=rng(seed),vertices=drawShape(family,normalSize(random),random);
  add(seed,family,family==='Rectangle'?'Square':family,'qualification-clean',[sample(vertices,random,0,2.5+random()*3.5)]);
}
for(const [familyIndex,family] of families.entries())for(let i=0;i<500;i++){
  const seed=0x73600000+familyIndex*0x10000+i,random=rng(seed),vertices=drawShape(family,normalSize(random),random);
  add(seed,family,family==='Rectangle'?'Square':family,'qualification-jitter3',[sample(vertices,random,3,2.5+random()*3.5)]);
}
for(const [familyIndex,family] of ['Circle','Square','Rectangle'].entries())for(let i=0;i<300;i++){
  const seed=0x73700000+familyIndex*0x10000+i,random=rng(seed),size=[20,30,40][i%3],vertices=drawShape(family,size,random);
  add(seed,family,family==='Rectangle'?'Square':family,'qualification-small-jitter1',[sample(vertices,random,1,2.5+random()*1.5)]);
}
for(const [familyIndex,family] of ['Line','Corner'].entries())for(let i=0;i<200;i++){
  const seed=0x73800000+familyIndex*0x10000+i,random=rng(seed),cx=400,cy=400,rotation=random()*360,vertices=family==='Line'?[[cx-100,cy],[cx+100,cy]]:[[cx-78,cy],[cx,cy],[cx,cy+78]];
  add(seed,family,null,`qualification-negative-${family.toLowerCase()}`,[sample(rotate(vertices,rotation),random,1,2.5+random()*3.5)]);
}
for(let i=0;i<200;i++){
  const seed=0x73900000+i,random=rng(seed),strokes=[];
  for(let k=0;k<3;k++){const cx=360+k*40,cy=380+(k%2)*34,vertices=[];for(let j=0;j<8;j++){const a=j/7*(.65+random()*.5),radius=16+random()*35;vertices.push([cx+Math.cos(a+k)*radius,cy+Math.sin(a+k)*radius]);}strokes.push(sample(vertices,random,2,2.5+random()*4));}
  add(seed,'Sketch',null,'qualification-negative-sketch',strokes);
}
for(let i=0;i<500;i++){
  const seed=0x73A00000+i,random=rng(seed),vertices=[],count=8+(i%4);
  for(let j=0;j<=count;j++){const a=j/count*Math.PI*2,radius=34+random()*92;vertices.push([400+radius*Math.cos(a),400+radius*Math.sin(a)]);}
  add(seed,'Blob',null,'qualification-negative-blob',[sample(vertices,random,1,2.5+random()*3.5)]);
}

const root=path.join(__dirname,'..'),classifierBytes=fs.readFileSync(path.join(root,'js','shape-classifier.js')),generatorBytes=fs.readFileSync(__filename);
const output={
  version:1,
  frozenAt:'2026-10-02',
  qualificationRole:'first independent qualification run after the path-measurement and rectangle-fit repair; coordinates frozen before first scoring',
  generator:'generate-recognition-qualification.js',
  generatorSha256:crypto.createHash('sha256').update(generatorBytes).digest('hex'),
  classifierSha256:crypto.createHash('sha256').update(classifierBytes).digest('hex'),
  parameters:{MAX_ROUND_STRAIGHTNESS:.65,INK_LENGTH_SAMPLE_SPACING_CSS:2,INK_LENGTH_SMOOTHING_RADIUS_SAMPLES:2,MAX_INK_RATIO:1.45,MIN_OUTLINE_COVERAGE:.8,MIN_EDGE_COVERAGE:.65},
  seedPrefixes:{'qualification-clean':'0x73500000','qualification-jitter3':'0x73600000','qualification-small-jitter1':'0x73700000','qualification-negative-line/corner':'0x73800000','qualification-negative-sketch':'0x73900000','qualification-negative-blob':'0x73A00000'},
  generationOrder:[
    '250 each: Circle, Square, Rectangle, Triangle; 0 px jitter; sizes 82–118 px; rotation 0–360 degrees; sample spacing 2.5–6 px',
    '500 each: Circle, Square, Rectangle, Triangle; 3 px jitter; sizes 82–118 px; rotation 0–360 degrees; sample spacing 2.5–6 px',
    '300 each: Circle, Square, Rectangle; 1 px jitter; sizes 20/30/40 px evenly cycled; rotation 0–360 degrees; sample spacing 2.5–4 px',
    '200 each: Line and Corner negatives; rotated; 1 px jitter; sample spacing 2.5–6 px',
    '200 Sketch negatives, three sub-strokes each; 2 px jitter; variable sample spacing 2.5–6.5 px',
    '500 irregular radial Blob negatives; 1 px jitter; 8–11 vertices; sample spacing 2.5–6 px'
  ],
  samples
};
const file=path.join(__dirname,'fixtures','recognition-qualification-corpus.json');fs.writeFileSync(file,JSON.stringify(output));
console.log(`${samples.length} fresh qualification samples → ${file} (${fs.statSync(file).size} bytes)`);
console.log(`classifier SHA-256 ${output.classifierSha256}; generator SHA-256 ${output.generatorSha256}`);
