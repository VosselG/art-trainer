// Stress-test harness for the shape recognizer (pure Node, no DOM).
const fs = require('fs'), path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
const sandbox = { self: {}, console };
sandbox.global = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root,'lib/pdollar.js'),'utf8'), sandbox, {filename:'pdollar.js'});
vm.runInContext(fs.readFileSync(path.join(root,'js/shape-classifier.js'),'utf8'), sandbox, {filename:'shape-classifier.js'});
const SC = sandbox.self.ShapeClassifier;
const Point = sandbox.Point;

// ---- deterministic RNG ----
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}}
let rnd = mulberry32(12345);
function setSeed(s){rnd = mulberry32(s);}
function g(){ // approx gaussian
  return (rnd()+rnd()+rnd()+rnd()+rnd()+rnd()-3)/1.5;
}

// ---- human-ish stroke synthesis ----
// Interpolate a polyline with per-sample jitter + low-freq tremor.
function samplePath(verts, opts={}) {
  const step = opts.step || 4;          // px between samples (mouse move density)
  const jitter = opts.jitter || 0;      // per-sample high-freq noise (px)
  const tremor = opts.tremor || 0;      // low-freq wobble amplitude (px)
  const pts = [];
  let phase = rnd()*Math.PI*2, phase2 = rnd()*Math.PI*2;
  let t = 0;
  for (let i=0;i<verts.length-1;i++){
    const a=verts[i], b=verts[i+1];
    const len=Math.hypot(b.x-a.x,b.y-a.y);
    const n=Math.max(1,Math.round(len/step));
    for(let k=0;k<n;k++){
      const u=k/n;
      let x=a.x+(b.x-a.x)*u, y=a.y+(b.y-a.y)*u;
      t+=len/n;
      x += tremor*Math.sin(t*0.05+phase) + jitter*g();
      y += tremor*Math.sin(t*0.043+phase2) + jitter*g();
      pts.push({x,y});
    }
  }
  pts.push({...verts[verts.length-1]});
  return pts;
}

function rotate(verts,deg,cx,cy){const r=deg*Math.PI/180,c=Math.cos(r),s=Math.sin(r);
  return verts.map(p=>({x:cx+(p.x-cx)*c-(p.y-cy)*s, y:cy+(p.x-cx)*s+(p.y-cy)*c}));}

// ---- shape generators (returns array of vertex-lists = strokes) ----
function circleVerts(cx,cy,rx,ry,closeGap=0,segs=64){
  const v=[];const total=Math.PI*2*(1-closeGap);
  const start=rnd()*Math.PI*2;
  for(let i=0;i<=segs;i++){const th=start+total*(i/segs);v.push({x:cx+rx*Math.cos(th),y:cy+ry*Math.sin(th)});}
  return v;
}
function rectVerts(cx,cy,w,h,rot=0,overshoot=0,gap=0){
  const x0=cx-w/2,x1=cx+w/2,y0=cy-h/2,y1=cy+h/2;
  let v=[{x:x0,y:y0},{x:x1,y:y0},{x:x1,y:y1},{x:x0,y:y1}];
  // close the loop with optional gap / overshoot
  let last={x:x0,y:y0+gap};
  if(overshoot>0) last={x:x0,y:y0-overshoot};
  v.push(last);
  if(rot) v=rotate(v,rot,cx,cy);
  return v;
}
function triVerts(cx,cy,w,h,rot=0){
  let v=[{x:cx,y:cy-h/2},{x:cx-w/2,y:cy+h/2},{x:cx+w/2,y:cy+h/2},{x:cx,y:cy-h/2}];
  if(rot)v=rotate(v,rot,cx,cy);
  return v;
}

function toCloud(strokes){
  const cloud=[];let sid=1;
  for(const s of strokes){for(const p of s) cloud.push(new Point(p.x,p.y,sid));sid++;}
  return cloud;
}
function classify(strokes){
  return SC.classifyShape(toCloud(strokes), SC.createPrimitiveRecognizer());
}
function mkStroke(points, t0, dur){
  let minX=1e9,minY=1e9,maxX=-1e9,maxY=-1e9;
  for(const p of points){minX=Math.min(minX,p.x);minY=Math.min(minY,p.y);maxX=Math.max(maxX,p.x);maxY=Math.max(maxY,p.y);}
  return {points,startTime:t0,endTime:t0+dur,bbox:{minX,minY,maxX,maxY}};
}
module.exports={SC,Point,setSeed,rnd:()=>rnd(),g,samplePath,rotate,circleVerts,rectVerts,triVerts,classify,toCloud,mkStroke};
