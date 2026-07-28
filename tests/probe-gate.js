// Prototype: add closure + ink-ratio gate + reject n-gons, re-run same corpus.
const H=require('./harness');
const {SC,setSeed,samplePath,circleVerts,rectVerts,triVerts,toCloud}=H;
const HUD=new Set(['Triangle','Square','Circle']);

function classifyV2(strokes){
  const pts=toCloud(strokes);
  if(pts.length<6) return null;
  const hull=SC.convexHull(pts); if(hull.length<3) return null;
  const area=SC.polygonArea(hull), per=SC.polygonPerimeter(hull);
  if(per<1e-6||area<200) return null;
  let path=0; for(const s of strokes) for(let i=1;i<s.length;i++) path+=Math.hypot(s[i].x-s[i-1].x,s[i].y-s[i-1].y);
  const first=strokes[0][0], lastS=strokes[strokes.length-1], last=lastS[lastS.length-1];
  const closure=Math.hypot(last.x-first.x,last.y-first.y)/per;
  const inkRatio=path/per;
  // GATE 1: must be a closed-ish outline, and ink must roughly equal the hull it claims
  if(closure>0.12) return null;
  if(inkRatio<0.85||inkRatio>1.15) return null;
  const circ=(4*Math.PI*area)/(per*per);
  const corners=SC.simplifyHullByAngle(hull,25);
  let major=[];
  for(let i=0;i<corners.length;i++){const p1=corners[i],p2=corners[(i+1)%corners.length];
    const d=Math.hypot(p2.x-p1.x,p2.y-p1.y); if(d>0.08*per) major.push(d);}
  const m=major.length;
  // GATE 2: circle must be round AND have no dominant straight sides
  if(circ>0.86 && m===0) return {name:'Circle',score:circ};
  if(m===3) return {name:'Triangle',score:0.92};
  if(m===4) return {name:'Square',score:0.92};
  return null; // GATE 3: no $P fallback -> no builtin-template hijack
}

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
  const r=classifyV2(gen());
  const c=(r&&HUD.has(r.name))?r.name:null;
  if(exp){c===exp?tp++:miss++;} else if(c) fp++;
}
console.log('PROTOTYPE v2 on identical corpus:');
console.log(`  true counts ${tp} | false counts ${fp} | missed ${miss}`);
console.log(`  precision ${(tp/(tp+fp)*100).toFixed(1)}%  recall ${(tp/600*100).toFixed(1)}%`);
console.log('  (baseline was precision 54.3% / recall 100.0%)');

console.log('\nSpot checks:');
setSeed(42);
const t=(n,s)=>{const r=classifyV2(s);console.log('  ',n.padEnd(22),r?r.name:'(rejected)');};
t('circle',[samplePath(circleVerts(400,400,120,120),{step:4,jitter:1.5})]);
t('square',[samplePath(rectVerts(400,400,200,200),{step:4,jitter:1.5})]);
t('rect 3:1',[samplePath(rectVerts(400,400,360,120),{step:4,jitter:1.5})]);
t('triangle',[samplePath(triVerts(400,400,200,180),{step:4,jitter:1.5})]);
t('square 4 strokes',(()=>{const v=rectVerts(400,400,200,200);return[0,1,2,3].map(i=>samplePath([v[i],v[i+1]],{step:4,jitter:1.5}));})());
t('straight line',[samplePath([{x:200,y:400},{x:600,y:400}],{step:4,jitter:1.5})]);
t('letter L',[samplePath([{x:300,y:300},{x:300,y:500},{x:450,y:500}],{step:4,jitter:1.5})]);
t('X',[samplePath([{x:300,y:300},{x:500,y:500}],{step:4,jitter:1.5}),samplePath([{x:500,y:300},{x:300,y:500}],{step:4,jitter:1.5})]);
t('half-circle arc',[samplePath(circleVerts(400,400,120,120,0.5),{step:4,jitter:1.5})]);
t('hexagon',(()=>{const v=[];for(let i=0;i<=6;i++){const a=i/6*Math.PI*2;v.push({x:400+120*Math.cos(a),y:400+120*Math.sin(a)});}return[samplePath(v,{step:4,jitter:1.5})];})());
t('star5',(()=>{const v=[];for(let i=0;i<=10;i++){const a=i/10*Math.PI*2;const r=i%2?50:120;v.push({x:400+r*Math.cos(a),y:400+r*Math.sin(a)});}return[samplePath(v,{step:4,jitter:1.5})];})());
t('crescent',(()=>{const a=circleVerts(400,400,120,120,0.5);const b=circleVerts(430,400,110,110,0.5).reverse();return[samplePath(a.concat(b),{step:4,jitter:1.5})];})());

console.log('\nHARD CASES for prototype (honest check):');
function pct(name,gen,exp,N=150,seed=8){setSeed(seed);let ok=0;for(let i=0;i<N;i++){const r=classifyV2(gen());if(r&&r.name===exp)ok++;}console.log(`   ${(ok/N*100).toFixed(1).padStart(6)}%  ${name}`);}
pct('circle jitter=5 (sloppy)',()=>[samplePath(circleVerts(400,400,120,120),{step:4,jitter:5})],'Circle');
pct('square tremor=8',()=>[samplePath(rectVerts(400,400,200,200),{step:4,tremor:8})],'Square');
pct('small square w=32',()=>[samplePath(rectVerts(400,400,32,32),{step:3,jitter:1.5})],'Square');
pct('small circle d=32',()=>[samplePath(circleVerts(400,400,16,16),{step:3,jitter:1.5})],'Circle');
pct('ellipse 2:1',()=>[samplePath(circleVerts(400,400,150,75),{step:4,jitter:1.2})],'Circle');
pct('ellipse 3:1',()=>[samplePath(circleVerts(400,400,225,75),{step:4,jitter:1.2})],'Circle');
pct('rect 6:1',()=>[samplePath(rectVerts(400,400,720,120),{step:4,jitter:1.2})],'Square');
pct('rect 8:1',()=>[samplePath(rectVerts(400,400,800,100),{step:4,jitter:1.2})],'Square');
pct('square overshoot 25px',()=>[samplePath(rectVerts(400,400,200,200,0,25),{step:4,jitter:1.2})],'Square');
pct('circle open 10% (gap)',()=>[samplePath(circleVerts(400,400,120,120,0.10),{step:4,jitter:1.2})],'Circle');
pct('circle open 20% (gap)',()=>[samplePath(circleVerts(400,400,120,120,0.20),{step:4,jitter:1.2})],'Circle');
pct('square vtx-noise 20',()=>[samplePath(rectVerts(400,400,200,200).map(p=>({x:p.x+20*H.g(),y:p.y+20*H.g()})),{step:4,jitter:1.2})],'Square');
pct('tri rot=30',()=>[samplePath(triVerts(400,400,200,180,30),{step:4,jitter:1.2})],'Triangle');
