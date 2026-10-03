'use strict';
// One-time deterministic fixture builder. Qualification tests consume the
// checked-in JSON directly; they never regenerate inputs from this source.
const fs=require('fs'),path=require('path');
function rng(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
function gaussian(random){return(random()+random()+random()+random()+random()+random()-3)/1.5;}
function rotate(points,deg,cx=400,cy=400){const r=deg*Math.PI/180,c=Math.cos(r),s=Math.sin(r);return points.map(p=>[cx+(p[0]-cx)*c-(p[1]-cy)*s,cy+(p[0]-cx)*s+(p[1]-cy)*c]);}
function sample(vertices,random,jitter=0,step=4){const out=[];for(let i=1;i<vertices.length;i++){const a=vertices[i-1],b=vertices[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.round(len/step));for(let j=0;j<n;j++){const t=j/n;out.push([+(a[0]+(b[0]-a[0])*t+jitter*gaussian(random)).toFixed(2),+(a[1]+(b[1]-a[1])*t+jitter*gaussian(random)).toFixed(2)]);}}out.push(vertices[vertices.length-1]);return out;}
function vertices(type,size,random){const cx=400,cy=400,rot=Math.floor(random()*360);let p;if(type==='Circle'){const start=random()*Math.PI*2;p=[];for(let i=0;i<=64;i++){const a=start+i/64*Math.PI*2;p.push([cx+size/2*Math.cos(a),cy+size/2*Math.sin(a)]);}}else if(type==='Triangle'){const h=size*.82,w=size*.96;p=[[cx,cy-h/2],[cx-w/2,cy+h/2],[cx+w/2,cy+h/2],[cx,cy-h/2]];}else{const w=type==='Rectangle'?size*(1.25+random()*.45):size,h=size;p=[[cx-w/2,cy-h/2],[cx+w/2,cy-h/2],[cx+w/2,cy+h/2],[cx-w/2,cy+h/2],[cx-w/2,cy-h/2]];}return rotate(p,rot,cx,cy);}
function record(seed,label,expected,condition,strokes){return{seed,label,expected,condition,strokes:strokes.map(s=>s.map(([x,y])=>[+x.toFixed(2),+y.toFixed(2)]))};}
const samples=[];
for(const condition of ['clean','jitter1','jitter3'])for(const type of ['Circle','Square','Rectangle','Triangle'])for(let i=0;i<200;i++){
  const seed=0x4f8c0000+samples.length,random=rng(seed),size=condition==='clean'||condition.startsWith('jitter')?90:90,noise=condition==='clean'?0:Number(condition.slice(6));
  samples.push(record(seed,`${condition}-${type}-${i}`,type==='Rectangle'?'Square':type,condition,[sample(vertices(type,size,random),random,noise,4)]));
}
for(const type of ['Circle','Square','Rectangle'])for(let i=0;i<200;i++){
  const seed=0x51000000+samples.length,random=rng(seed),size=[20,30,40][i%3],shape=vertices(type,size,random);
  samples.push(record(seed,`small-${type}-${size}-${i}`,type==='Rectangle'?'Square':type,'small-jitter1',[sample(shape,random,1,3)]));
}
for(const label of ['Line','Corner'])for(let i=0;i<200;i++){
  const seed=0x52000000+samples.length,random=rng(seed),turn=(random()-.5)*8,cx=400,cy=400;
  const verts=label==='Line'?[[cx-90,cy],[cx+90,cy]]:[[cx-75,cy],[cx,cy],[cx,cy+75]];
  samples.push(record(seed,`negative-${label}-${i}`,null,`negative-${label.toLowerCase()}`,[sample(rotate(verts,turn),random,1,4)]));
}
for(let i=0;i<200;i++){
  const seed=0x53000000+samples.length,random=rng(seed),strokes=[];
  for(let k=0;k<3;k++){const cx=365+k*35,cy=380+(k%2)*35,verts=[];for(let j=0;j<8;j++){const a=j/7*(.65+random()*.5),r=16+random()*35;verts.push([cx+Math.cos(a+k)*r,cy+Math.sin(a+k)*r]);}strokes.push(sample(verts,random,2,5));}
  samples.push(record(seed,`negative-sketch-${i}`,null,'negative-sketch',strokes));
}
for(let i=0;i<500;i++){
  const seed=0x54000000+i,random=rng(seed),verts=[];for(let j=0;j<=8;j++){const a=j/8*Math.PI*2,r=34+random()*92;verts.push([400+r*Math.cos(a),400+r*Math.sin(a)]);}
  samples.push(record(seed,`negative-blob-${i}`,null,'negative-blob',[sample(verts,random,1,4)]));
}
const output={version:1,frozenAt:'2026-10-02',generator:'generate-recognition-holdout.js',seedScheme:'fixed per-condition prefixes plus deterministic sample ordinals; the checked-in coordinates are the qualification input',samples};
const file=path.join(__dirname,'fixtures','recognition-holdout-corpus.json');fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,JSON.stringify(output));console.log(`${samples.length} frozen samples → ${file} (${fs.statSync(file).size} bytes)`);
