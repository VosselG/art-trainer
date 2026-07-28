const H=require('./harness');
const {SC,setSeed,samplePath,circleVerts,rectVerts,triVerts,classify}=H;

function run(name, gen, expect, N=200, seed=1){
  setSeed(seed);
  const tally={Circle:0,Square:0,Triangle:0,null:0};
  for(let i=0;i<N;i++){
    const strokes=gen(i);
    const r=classify(strokes);
    tally[r?r.name:'null']++;
  }
  const acc=(tally[expect]/N*100).toFixed(1);
  const bad=Object.entries(tally).filter(([k,v])=>k!==expect&&v>0).map(([k,v])=>`${k}:${v}`).join(' ');
  console.log(`${acc.padStart(6)}%  ${name.padEnd(46)} ${bad}`);
  return +acc;
}
const R=(a,b)=>a+H.rnd()*(b-a);

console.log("=== BASELINE: clean, single stroke, closed ===");
run('circle r=120 clean', ()=>[samplePath(circleVerts(400,400,120,120),{step:4})],'Circle');
run('square 200 clean', ()=>[samplePath(rectVerts(400,400,200,200),{step:4})],'Square');
run('rect 300x120 clean', ()=>[samplePath(rectVerts(400,400,300,120),{step:4})],'Square');
run('triangle clean', ()=>[samplePath(triVerts(400,400,200,180),{step:4})],'Triangle');

console.log("\n=== HAND TREMOR (jitter px) ===");
for(const j of [0.5,1,1.5,2,3,5]){
  run(`circle jitter=${j}`, ()=>[samplePath(circleVerts(400,400,120,120),{step:4,jitter:j})],'Circle',200,7);
  run(`square jitter=${j}`, ()=>[samplePath(rectVerts(400,400,200,200),{step:4,jitter:j})],'Square',200,7);
  run(`rect   jitter=${j}`, ()=>[samplePath(rectVerts(400,400,300,120),{step:4,jitter:j})],'Square',200,7);
  run(`tri    jitter=${j}`, ()=>[samplePath(triVerts(400,400,200,180),{step:4,jitter:j})],'Triangle',200,7);
}

console.log("\n=== SLOW WOBBLE (tremor px) ===");
for(const t of [2,4,8]){
  run(`circle tremor=${t}`, ()=>[samplePath(circleVerts(400,400,120,120),{step:4,tremor:t})],'Circle',200,3);
  run(`square tremor=${t}`, ()=>[samplePath(rectVerts(400,400,200,200),{step:4,tremor:t})],'Square',200,3);
}

console.log("\n=== SIZE SWEEP (jitter 1.5px fixed = fixed device noise) ===");
for(const s of [20,40,80,160,320,640]){
  run(`circle r=${s/2}`, ()=>[samplePath(circleVerts(400,400,s/2,s/2),{step:3,jitter:1.5})],'Circle',150,11);
  run(`square w=${s}`, ()=>[samplePath(rectVerts(400,400,s,s),{step:3,jitter:1.5})],'Square',150,11);
}

console.log("\n=== ASPECT RATIO ===");
for(const ar of [1,1.5,2,3,5,8]){
  run(`rect ${ar}:1 jitter1`, ()=>[samplePath(rectVerts(400,400,150*ar,150),{step:3,jitter:1})],'Square',150,13);
  run(`ellipse ${ar}:1 jitter1`, ()=>[samplePath(circleVerts(400,400,75*ar,75),{step:3,jitter:1})],'Circle',150,13);
}

console.log("\n=== ROTATION (square/rect/triangle) ===");
for(const deg of [0,10,20,30,45]){
  run(`square rot=${deg}`, ()=>[samplePath(rectVerts(400,400,200,200,deg),{step:3,jitter:1})],'Square',150,17);
  run(`rect3:1 rot=${deg}`, ()=>[samplePath(rectVerts(400,400,300,100,deg),{step:3,jitter:1})],'Square',150,17);
  run(`tri rot=${deg}`, ()=>[samplePath(triVerts(400,400,200,180,deg),{step:3,jitter:1})],'Triangle',150,17);
}

console.log("\n=== IMPERFECT CLOSURE: gap / overshoot ===");
for(const gp of [0,0.02,0.05,0.10,0.20]){
  run(`circle open ${(gp*100)|0}%`, ()=>[samplePath(circleVerts(400,400,120,120,gp),{step:3,jitter:1})],'Circle',150,19);
}
for(const ov of [0,10,25,50]){
  run(`square overshoot ${ov}px`, ()=>[samplePath(rectVerts(400,400,200,200,0,ov),{step:3,jitter:1})],'Square',150,19);
}
for(const gpx of [10,30,60]){
  run(`square gap ${gpx}px`, ()=>[samplePath(rectVerts(400,400,200,200,0,0,gpx),{step:3,jitter:1})],'Square',150,19);
}

console.log("\n=== MULTI-STROKE (4 separate sides) ===");
run('square 4 strokes', ()=>{
  const v=rectVerts(400,400,200,200);
  return [0,1,2,3].map(i=>samplePath([v[i],v[i+1]],{step:3,jitter:1}));
},'Square',150,23);
run('rect3:1 4 strokes', ()=>{
  const v=rectVerts(400,400,300,100);
  return [0,1,2,3].map(i=>samplePath([v[i],v[i+1]],{step:3,jitter:1}));
},'Square',150,23);
run('circle 2 arcs', ()=>{
  const v=circleVerts(400,400,120,120);
  return [samplePath(v.slice(0,34),{step:3,jitter:1}), samplePath(v.slice(32),{step:3,jitter:1})];
},'Circle',150,23);

console.log("\n=== SLOPPY / SKETCHY (random vertex perturbation) ===");
function jitterVerts(v,amt){return v.map(p=>({x:p.x+amt*H.g(),y:p.y+amt*H.g()}));}
for(const a of [5,10,20,35]){
  run(`square vtx-noise ${a}`, ()=>[samplePath(jitterVerts(rectVerts(400,400,200,200),a),{step:3,jitter:1})],'Square',150,29);
  run(`tri vtx-noise ${a}`, ()=>[samplePath(jitterVerts(triVerts(400,400,200,180),a),{step:3,jitter:1})],'Triangle',150,29);
}

console.log("\n=== FALSE POSITIVES: things that are NOT shapes ===");
function runFP(name,gen,N=150,seed=31){
  setSeed(seed);const t={Circle:0,Square:0,Triangle:0,null:0};
  for(let i=0;i<N;i++){const r=classify(gen(i));t[r?r.name:'null']++;}
  const fp=((N-t.null)/N*100).toFixed(1);
  console.log(`${fp.padStart(6)}%  FP ${name.padEnd(43)} C:${t.Circle} S:${t.Square} T:${t.Triangle}`);
}
runFP('straight line', ()=>[samplePath([{x:200,y:400},{x:600,y:400}],{step:3,jitter:1.5})]);
runFP('squiggle / scribble', ()=>{
  const v=[];for(let i=0;i<12;i++)v.push({x:200+i*30,y:400+80*Math.sin(i)+40*H.g()});
  return [samplePath(v,{step:3,jitter:1})];
});
runFP('letter L', ()=>[samplePath([{x:300,y:300},{x:300,y:500},{x:450,y:500}],{step:3,jitter:1})]);
runFP('letter S', ()=>{const v=[];for(let i=0;i<=40;i++){const t=i/40;v.push({x:400+60*Math.sin(t*Math.PI*2),y:300+200*t});}return[samplePath(v,{step:3,jitter:1})];});
runFP('arc (half circle)', ()=>[samplePath(circleVerts(400,400,120,120,0.5),{step:3,jitter:1})]);
runFP('pentagon', ()=>{const v=[];for(let i=0;i<=5;i++){const th=i/5*Math.PI*2;v.push({x:400+120*Math.cos(th),y:400+120*Math.sin(th)});}return[samplePath(v,{step:3,jitter:1})];});
runFP('hexagon', ()=>{const v=[];for(let i=0;i<=6;i++){const th=i/6*Math.PI*2;v.push({x:400+120*Math.cos(th),y:400+120*Math.sin(th)});}return[samplePath(v,{step:3,jitter:1})];});
runFP('star 5pt', ()=>{const v=[];for(let i=0;i<=10;i++){const th=i/10*Math.PI*2;const r=i%2?50:120;v.push({x:400+r*Math.cos(th),y:400+r*Math.sin(th)});}return[samplePath(v,{step:3,jitter:1})];});
runFP('random blob', ()=>{const v=[];const n=8;for(let i=0;i<=n;i++){const th=i/n*Math.PI*2;const r=60+80*H.rnd();v.push({x:400+r*Math.cos(th),y:400+r*Math.sin(th)});}return[samplePath(v,{step:3,jitter:1})];});
runFP('two crossing lines (X)', ()=>[samplePath([{x:300,y:300},{x:500,y:500}],{step:3,jitter:1}),samplePath([{x:500,y:300},{x:300,y:500}],{step:3,jitter:1})]);
