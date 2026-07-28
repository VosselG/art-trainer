const H=require('./harness');
const {SC,setSeed,samplePath,circleVerts,rectVerts,triVerts,toCloud}=H;
const HUD=new Set(['Triangle','Square','Circle']);

// v3: closure measured against SHAPE SIZE not perimeter; ellipse-aware roundness;
// side detection by merging collinear hull runs; convexity defect check.
function classifyV3(strokes){
  const pts=toCloud(strokes);
  if(pts.length<8) return null;
  const hull=SC.convexHull(pts); if(hull.length<3) return null;
  const area=SC.polygonArea(hull), per=SC.polygonPerimeter(hull);
  if(per<1e-6||area<150) return null;
  let minX=1e9,minY=1e9,maxX=-1e9,maxY=-1e9;
  for(const p of hull){minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y);}
  const diag=Math.hypot(maxX-minX,maxY-minY);

  let path=0; for(const s of strokes) for(let i=1;i<s.length;i++) path+=Math.hypot(s[i].x-s[i-1].x,s[i].y-s[i-1].y);
  const first=strokes[0][0], lastS=strokes[strokes.length-1], last=lastS[lastS.length-1];
  // closure normalized by DIAGONAL (scale-fair), tolerant of a 25% gap
  const closure=Math.hypot(last.x-first.x,last.y-first.y)/diag;
  if(strokes.length===1 && closure>0.35) return null;   // open curve -> arc/line/letter
  // ink must cover the hull it claims (rejects L, X, line: they enclose air)
  const inkRatio=path/per;
  if(inkRatio<0.80 || inkRatio>1.45) return null;
  // hull fill: rejects star/scribble whose hull is much bigger than the ink loop
  const mar=minAreaRect(hull);
  const fillRatio=area/Math.max(1,mar.area);      // rotation-invariant rectangularity
  const elong=mar.long/Math.max(1e-6,mar.short);

  // side extraction: RDP-style, tolerance relative to size, then merge near-parallel runs
  const tol=Math.max(2, 0.045*diag);
  const poly=rdp(hull.concat([hull[0]]), tol);
  poly.pop();
  const sides=[];
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length];
    const d=Math.hypot(b.x-a.x,b.y-a.y);
    if(d>0.10*per) sides.push({a,b,d,ang:Math.atan2(b.y-a.y,b.x-a.x)});
  }
  // roundness that is ellipse-aware: max deviation of hull from best-fit ellipse
  const ell=ellipseFit(hull);
  // sharp corners = big turn concentrated at few hull vertices
  const sharp=countSharpCorners(hull, 0.05*per);
  if(fillRatio>0.86 && sharp<=5 && sharp>=3) return {name:'Square',score:0.9};
  if(fillRatio<0.68 && sharp===3) return {name:'Triangle',score:0.9};
  if(ell.rms<0.11 && fillRatio>0.68 && fillRatio<0.86 && sharp===0)
    return {name:'Circle',score:1-ell.rms};
  return null;
}
function countSharpCorners(hull, minRun){
  // accumulate turning angle over hull vertices; a "corner" is >=45deg of turn
  // accumulated within a short arc-length window.
  const n=hull.length; let corners=0; let acc=0, run=0;
  for(let i=0;i<n;i++){
    const p0=hull[(i-1+n)%n],p1=hull[i],p2=hull[(i+1)%n];
    let t=Math.atan2(p2.y-p1.y,p2.x-p1.x)-Math.atan2(p1.y-p0.y,p1.x-p0.x);
    while(t>Math.PI)t-=2*Math.PI; while(t<-Math.PI)t+=2*Math.PI;
    const seg=Math.hypot(p2.x-p1.x,p2.y-p1.y);
    acc+=t; run+=seg;
    if(run>minRun){ if(Math.abs(acc)>45*Math.PI/180) corners++; acc=0; run=0; }
  }
  if(Math.abs(acc)>45*Math.PI/180) corners++;
  return corners;
}
function minAreaRect(hull){
  let best={area:Infinity,long:0,short:0};
  for(let i=0;i<hull.length;i++){
    const a=hull[i],b=hull[(i+1)%hull.length];
    const th=Math.atan2(b.y-a.y,b.x-a.x),c=Math.cos(-th),s=Math.sin(-th);
    let x0=1e18,x1=-1e18,y0=1e18,y1=-1e18;
    for(const p of hull){const u=p.x*c-p.y*s,v=p.x*s+p.y*c;
      x0=Math.min(x0,u);x1=Math.max(x1,u);y0=Math.min(y0,v);y1=Math.max(y1,v);}
    const w=x1-x0,h=y1-y0,ar=w*h;
    if(ar<best.area) best={area:ar,long:Math.max(w,h),short:Math.min(w,h)};
  }
  return best;
}
function rdp(pts,eps){
  if(pts.length<3) return pts.slice();
  let dmax=0,idx=0;const a=pts[0],b=pts[pts.length-1];
  for(let i=1;i<pts.length-1;i++){const d=perpDist(pts[i],a,b);if(d>dmax){dmax=d;idx=i;}}
  if(dmax>eps){const l=rdp(pts.slice(0,idx+1),eps),r=rdp(pts.slice(idx),eps);return l.slice(0,-1).concat(r);}
  return [a,b];
}
function perpDist(p,a,b){const dx=b.x-a.x,dy=b.y-a.y;const n=Math.hypot(dx,dy);
  if(n===0)return Math.hypot(p.x-a.x,p.y-a.y);return Math.abs(dy*p.x-dx*p.y+b.x*a.y-b.y*a.x)/n;}
function ellipseFit(hull){
  let cx=0,cy=0;for(const p of hull){cx+=p.x;cy+=p.y;}cx/=hull.length;cy/=hull.length;
  let sxx=0,syy=0,sxy=0;
  for(const p of hull){const dx=p.x-cx,dy=p.y-cy;sxx+=dx*dx;syy+=dy*dy;sxy+=dx*dy;}
  sxx/=hull.length;syy/=hull.length;sxy/=hull.length;
  const tr=sxx+syy, det=sxx*syy-sxy*sxy;
  const l1=tr/2+Math.sqrt(Math.max(0,tr*tr/4-det)), l2=tr/2-Math.sqrt(Math.max(0,tr*tr/4-det));
  const th=0.5*Math.atan2(2*sxy,sxx-syy);
  const A=Math.sqrt(Math.max(1e-9,l1))*Math.SQRT2, B=Math.sqrt(Math.max(1e-9,l2))*Math.SQRT2;
  let err=0;
  for(const p of hull){
    const dx=p.x-cx,dy=p.y-cy;
    const u=dx*Math.cos(th)+dy*Math.sin(th), v=-dx*Math.sin(th)+dy*Math.cos(th);
    const r=Math.sqrt((u/A)**2+(v/B)**2);
    err+=(r-1)**2;
  }
  return {rms:Math.sqrt(err/hull.length)};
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
for(let i=0;i<1400;i++){const [exp,gen]=gens[i%gens.length];const r=classifyV3(gen());
  const c=(r&&HUD.has(r.name))?r.name:null;
  if(exp){c===exp?tp++:miss++;}else if(c)fp++;}
console.log(`v3 corpus: true ${tp} | false ${fp} | missed ${miss} | precision ${(tp/(tp+fp)*100).toFixed(1)}% recall ${(tp/600*100).toFixed(1)}%`);

console.log('\nHARD CASES:');
function pct(n,gen,exp,N=150,seed=8){setSeed(seed);let ok=0;for(let i=0;i<N;i++){const r=classifyV3(gen());if(r&&r.name===exp)ok++;}console.log(`   ${(ok/N*100).toFixed(1).padStart(6)}%  ${n}`);}
pct('circle clean',()=>[samplePath(circleVerts(400,400,120,120),{step:4,jitter:1.2})],'Circle');
pct('circle jitter=5',()=>[samplePath(circleVerts(400,400,120,120),{step:4,jitter:5})],'Circle');
pct('circle open 20%',()=>[samplePath(circleVerts(400,400,120,120,0.20),{step:4,jitter:1.2})],'Circle');
pct('small circle d=32',()=>[samplePath(circleVerts(400,400,16,16),{step:3,jitter:1.5})],'Circle');
pct('ellipse 2:1',()=>[samplePath(circleVerts(400,400,150,75),{step:4,jitter:1.2})],'Circle');
pct('ellipse 3:1',()=>[samplePath(circleVerts(400,400,225,75),{step:4,jitter:1.2})],'Circle');
pct('square clean',()=>[samplePath(rectVerts(400,400,200,200),{step:4,jitter:1.2})],'Square');
pct('square tremor=8',()=>[samplePath(rectVerts(400,400,200,200),{step:4,tremor:8})],'Square');
pct('rect 3:1',()=>[samplePath(rectVerts(400,400,360,120),{step:4,jitter:1.2})],'Square');
pct('rect 6:1',()=>[samplePath(rectVerts(400,400,720,120),{step:4,jitter:1.2})],'Square');
pct('rect 8:1',()=>[samplePath(rectVerts(400,400,800,100),{step:4,jitter:1.2})],'Square');
pct('square rot=30',()=>[samplePath(rectVerts(400,400,200,200,30),{step:4,jitter:1.2})],'Square');
pct('square overshoot 25',()=>[samplePath(rectVerts(400,400,200,200,0,25),{step:4,jitter:1.2})],'Square');
pct('square 4 strokes',()=>{const v=rectVerts(400,400,200,200);return[0,1,2,3].map(i=>samplePath([v[i],v[i+1]],{step:4,jitter:1.2}));},'Square');
pct('triangle clean',()=>[samplePath(triVerts(400,400,200,180),{step:4,jitter:1.2})],'Triangle');
pct('tri rot=30',()=>[samplePath(triVerts(400,400,200,180,30),{step:4,jitter:1.2})],'Triangle');
console.log('\nJUNK REJECTION (want 0%):');
pct('line',()=>[samplePath([{x:200,y:400},{x:600,y:400}],{step:4,jitter:1.5})],'Square');
pct('letter L',()=>[samplePath([{x:300,y:300},{x:300,y:500},{x:450,y:500}],{step:4,jitter:1.5})],'Triangle');
pct('half-arc',()=>[samplePath(circleVerts(400,400,120,120,0.5),{step:4,jitter:1.5})],'Circle');
pct('hexagon',()=>{const v=[];for(let i=0;i<=6;i++){const a=i/6*Math.PI*2;v.push({x:400+120*Math.cos(a),y:400+120*Math.sin(a)});}return[samplePath(v,{step:4,jitter:1.5})];},'Circle');
pct('star5',()=>{const v=[];for(let i=0;i<=10;i++){const a=i/10*Math.PI*2;const r=i%2?50:120;v.push({x:400+r*Math.cos(a),y:400+r*Math.sin(a)});}return[samplePath(v,{step:4,jitter:1.5})];},'Circle');

console.log('\nDEBUG internals:');
function dbg2(n,strokes){
  const pts=toCloud(strokes);const hull=SC.convexHull(pts);
  const area=SC.polygonArea(hull),per=SC.polygonPerimeter(hull);
  const mar=minAreaRect(hull);
  const tol=Math.max(2,0.045*Math.hypot(mar.long,mar.short));
  const poly=rdp(hull.concat([hull[0]]),tol);poly.pop();
  let sides=0;for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];if(Math.hypot(b.x-a.x,b.y-a.y)>0.10*per)sides++;}
  console.log('  ',n.padEnd(18),{rms:+ellipseFit(hull).rms.toFixed(3),fill:+(area/mar.area).toFixed(3),sharp:countSharpCorners(hull,0.05*per),elong:+(mar.long/mar.short).toFixed(2)});
}
setSeed(8);
dbg2('circle',[samplePath(circleVerts(400,400,120,120),{step:4,jitter:1.2})]);
dbg2('ellipse 2:1',[samplePath(circleVerts(400,400,150,75),{step:4,jitter:1.2})]);
dbg2('square',[samplePath(rectVerts(400,400,200,200),{step:4,jitter:1.2})]);
dbg2('rect 3:1',[samplePath(rectVerts(400,400,360,120),{step:4,jitter:1.2})]);
dbg2('triangle',[samplePath(triVerts(400,400,200,180),{step:4,jitter:1.2})]);
dbg2('hexagon',[samplePath((()=>{const v=[];for(let i=0;i<=6;i++){const a=i/6*Math.PI*2;v.push({x:400+120*Math.cos(a),y:400+120*Math.sin(a)});}return v;})(),{step:4,jitter:1.2})]);
