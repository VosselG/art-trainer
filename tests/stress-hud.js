// HUD-level truth: main.js ignores any result whose name isn't Triangle/Square/Circle.
const H=require('./harness');
const {SC,setSeed,samplePath,circleVerts,rectVerts,triVerts,toCloud}=H;
const rec=SC.createPrimitiveRecognizer();
const HUD=new Set(['Triangle','Square','Circle']);
setSeed(555);
const gens=[
 ['Circle',()=>[samplePath(circleVerts(400,400,90+H.rnd()*60,90+H.rnd()*60),{step:4,jitter:1.5})]],
 ['Square',()=>[samplePath(rectVerts(400,400,150+H.rnd()*150,150+H.rnd()*150,H.rnd()*45),{step:4,jitter:1.5})]],
 ['Triangle',()=>[samplePath(triVerts(400,400,150+H.rnd()*150,150+H.rnd()*150,H.rnd()*90),{step:4,jitter:1.5})]],
 [null,()=>[samplePath([{x:200+H.rnd()*100,y:300},{x:500+H.rnd()*200,y:300+H.rnd()*200}],{step:4,jitter:1.5})]],
 [null,()=>[samplePath([{x:300,y:300},{x:300,y:500},{x:450,y:500}],{step:4,jitter:1.5})]],
 [null,()=>{const v=[];for(let i=0;i<10;i++)v.push({x:200+i*40,y:400+90*Math.sin(i*1.3)});return[samplePath(v,{step:4,jitter:1.5})];}],
 [null,()=>[samplePath(circleVerts(400,400,120,120,0.5),{step:4,jitter:1.5})]],
];
let tp=0,fp=0,miss=0;
for(let i=0;i<1400;i++){
  const [exp,gen]=gens[i%gens.length];
  const r=SC.classifyShape(toCloud(gen()),rec);
  const counted=(r&&HUD.has(r.name))?r.name:null;
  if(exp){ counted===exp?tp++:miss++; } else if(counted) fp++;
}
console.log(`HUD-level over 1400 samples (600 real primitives, 800 non-shapes):`);
console.log(`  true counts     : ${tp}`);
console.log(`  false counts    : ${fp}   <-- HUD inflation`);
console.log(`  missed real     : ${miss}`);
console.log(`  precision       : ${(tp/(tp+fp)*100).toFixed(1)}%`);
console.log(`  recall          : ${(tp/600*100).toFixed(1)}%`);
console.log(`  HUD inflation   : counter reads ${((tp+fp)/600).toFixed(2)}x the true number of shapes drawn`);

// $P hijack: legit shapes stolen by builtin templates
console.log('\nBuilt-in $P templates ($P ships 16 letters/symbols) that can win over Triangle/Square/Circle:');
setSeed(9); let hijack=0,n=0;
for(let ar of [2,2.2,2.5,3,3.5]) for(let i=0;i<40;i++){
  const r=SC.classifyShape(toCloud([samplePath(circleVerts(400,400,75*ar,75),{step:4,jitter:1.2})]),rec);
  n++; if(r&&!HUD.has(r.name)) hijack++;
}
console.log(`  elongated ellipses (2:1..3.5:1): ${hijack}/${n} resolved to a non-shape builtin ("P","arrowhead","line"...) => silently dropped`);
