'use strict';
// Provenance generator for the separate-seed validation corpus. This set has
// been inspected during the detector repair and is no longer independent
// qualification evidence; the checked-in coordinates remain regression data.
const fs=require('fs'),path=require('path');
function rng(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
function gaussian(random){return(random()+random()+random()+random()+random()+random()-3)/1.5;}
function rotate(points,degrees,cx=400,cy=400){const r=degrees*Math.PI/180,c=Math.cos(r),s=Math.sin(r);return points.map(([x,y])=>[cx+(x-cx)*c-(y-cy)*s,cy+(x-cx)*s+(y-cy)*c]);}
function shape(type,size,random){const cx=400,cy=400,turn=Math.floor(random()*360);let points;if(type==='Circle'){const r=size/2,start=random()*Math.PI*2;points=[];for(let i=0;i<=72;i++){const a=start+i/72*Math.PI*2;points.push([cx+r*Math.cos(a),cy+r*Math.sin(a)]);}}else if(type==='Triangle'){const w=size*(.9+random()*.2),h=size*.82;points=[[cx,cy-h/2],[cx-w/2,cy+h/2],[cx+w/2,cy+h/2],[cx,cy-h/2]];}else{const w=type==='Rectangle'?size*(1.3+random()*.4):size,h=size;points=[[cx-w/2,cy-h/2],[cx+w/2,cy-h/2],[cx+w/2,cy+h/2],[cx-w/2,cy+h/2],[cx-w/2,cy-h/2]];}return rotate(points,turn,cx,cy);}
function sample(vertices,random,jitter,step){const out=[];for(let i=1;i<vertices.length;i++){const a=vertices[i-1],b=vertices[i],length=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.round(length/step));for(let j=0;j<n;j++){const t=j/n;out.push([+(a[0]+(b[0]-a[0])*t+jitter*gaussian(random)).toFixed(2),+(a[1]+(b[1]-a[1])*t+jitter*gaussian(random)).toFixed(2)]);}}out.push(vertices[vertices.length-1]);return out;}
const samples=[];
function add(seed,family,expected,condition,strokes){samples.push({seed,label:`${condition}-${family}-${samples.length}`,family,expected,condition,strokes:strokes.map(s=>s.map(([x,y])=>[+x.toFixed(2),+y.toFixed(2)]))});}
function normalSize(random){return 82+random()*26;}
let ordinal=0;
for(const family of ['Circle','Square','Rectangle','Triangle'])for(let i=0;i<200;i++){
  const seed=0x65000000+ordinal++,random=rng(seed),verts=shape(family,normalSize(random),random);
  add(seed,family,family==='Rectangle'?'Square':family,'independent-clean',[sample(verts,random,0,2.5+random()*3.5)]);
}
for(const family of ['Circle','Square','Rectangle','Triangle'])for(let i=0;i<300;i++){
  const seed=0x66000000+ordinal++,random=rng(seed),verts=shape(family,normalSize(random),random);
  add(seed,family,family==='Rectangle'?'Square':family,'independent-jitter3',[sample(verts,random,3,2.5+random()*3.5)]);
}
for(const family of ['Circle','Square','Rectangle'])for(let i=0;i<200;i++){
  const seed=0x67000000+ordinal++,random=rng(seed),size=[20,30,40][i%3],verts=shape(family,size,random);
  add(seed,family,family==='Rectangle'?'Square':family,'independent-small-jitter1',[sample(verts,random,1,2.5+random()*1.5)]);
}
for(const family of ['Line','Corner'])for(let i=0;i<200;i++){
  const seed=0x68000000+ordinal++,random=rng(seed),cx=400,cy=400,turn=random()*360,verts=family==='Line'?[[cx-100,cy],[cx+100,cy]]:[[cx-78,cy],[cx,cy],[cx,cy+78]];
  add(seed,family,null,`independent-negative-${family.toLowerCase()}`,[sample(rotate(verts,turn),random,1,2.5+random()*3.5)]);
}
for(let i=0;i<200;i++){
  const seed=0x69000000+ordinal++,random=rng(seed),strokes=[];
  for(let k=0;k<3;k++){const cx=360+k*40,cy=380+(k%2)*34,verts=[];for(let j=0;j<8;j++){const a=j/7*(.65+random()*.5),r=16+random()*35;verts.push([cx+Math.cos(a+k)*r,cy+Math.sin(a+k)*r]);}strokes.push(sample(verts,random,2,3+random()*4));}
  add(seed,'Sketch',null,'independent-negative-sketch',strokes);
}
for(let i=0;i<500;i++){
  const seed=0x6A000000+i,random=rng(seed),verts=[],vertices=8+(i%3);
  for(let j=0;j<=vertices;j++){const a=j/vertices*Math.PI*2,r=34+random()*92;verts.push([400+r*Math.cos(a),400+r*Math.sin(a)]);}
  add(seed,'Blob',null,'independent-negative-blob',[sample(verts,random,1,2.5+random()*3.5)]);
}
const output={version:1,frozenAt:'2026-10-02',generator:'generate-recognition-independent.js',qualificationRole:'regression/validation corpus; prior independent set inspected during the repair, no longer qualification evidence',seedScheme:'separate seed prefixes and randomized size/sample spacing; checked-in coordinates are the validation input',samples};
const file=path.join(__dirname,'fixtures','recognition-independent-corpus.json');fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,JSON.stringify(output));console.log(`${samples.length} independent qualification samples → ${file} (${fs.statSync(file).size} bytes)`);
