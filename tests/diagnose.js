const H=require('./harness');
const {SC,setSeed,samplePath,circleVerts,rectVerts,triVerts,toCloud}=H;
const rec=SC.createPrimitiveRecognizer();

function metrics(strokes){
  const pts=toCloud(strokes);
  const hull=SC.convexHull(pts);
  const area=SC.polygonArea(hull), per=SC.polygonPerimeter(hull);
  const circ=(4*Math.PI*area)/(per*per);
  const corners=SC.simplifyHullByAngle(hull,25);
  let major=0;
  for(let i=0;i<corners.length;i++){const p1=corners[i],p2=corners[(i+1)%corners.length];
    if(Math.hypot(p2.x-p1.x,p2.y-p1.y)>0.08*per) major++;}
  // path length of raw strokes
  let pathLen=0; for(const s of strokes) for(let i=1;i<s.length;i++) pathLen+=Math.hypot(s[i].x-s[i-1].x,s[i].y-s[i-1].y);
  const r=SC.classifyShape(pts,rec);
  return {hull:hull.length,corners:corners.length,major,circ:+circ.toFixed(3),
    area:Math.round(area),per:Math.round(per),hullPerOverPath:+(per/pathLen).toFixed(2),
    result:r?`${r.name}@${r.score.toFixed(2)}`:'null'};
}
function show(name,strokes){console.log(name.padEnd(30),JSON.stringify(metrics(strokes)));}

setSeed(99);
console.log("--- FALSE POSITIVES ---");
show('straight line',[samplePath([{x:200,y:400},{x:600,y:400}],{step:3,jitter:1.5})]);
show('straight line jitter=0',[samplePath([{x:200,y:400},{x:600,y:400}],{step:3})]);
show('letter L',[samplePath([{x:300,y:300},{x:300,y:500},{x:450,y:500}],{step:3,jitter:1})]);
show('X (2 strokes)',[samplePath([{x:300,y:300},{x:500,y:500}],{step:3,jitter:1}),samplePath([{x:500,y:300},{x:300,y:500}],{step:3,jitter:1})]);
show('hexagon',[samplePath((()=>{const v=[];for(let i=0;i<=6;i++){const t=i/6*Math.PI*2;v.push({x:400+120*Math.cos(t),y:400+120*Math.sin(t)});}return v;})(),{step:3,jitter:1})]);
show('star5',[samplePath((()=>{const v=[];for(let i=0;i<=10;i++){const t=i/10*Math.PI*2;const r=i%2?50:120;v.push({x:400+r*Math.cos(t),y:400+r*Math.sin(t)});}return v;})(),{step:3,jitter:1})]);
show('half-circle arc',[samplePath(circleVerts(400,400,120,120,0.5),{step:3,jitter:1})]);
show('C shape (270deg)',[samplePath(circleVerts(400,400,120,120,0.25),{step:3,jitter:1})]);

console.log("\n--- ELLIPSES (aspect) ---");
for(const ar of [1,1.5,1.8,2,2.5,3,5])
  show(`ellipse ${ar}:1`,[samplePath(circleVerts(400,400,75*ar,75),{step:3,jitter:1})]);

console.log("\n--- RECT (aspect) ---");
for(const ar of [1,3,6,8,12])
  show(`rect ${ar}:1`,[samplePath(rectVerts(400,400,120*ar,120),{step:3,jitter:1})]);

console.log("\n--- SMALL SHAPES (fixed 1.5px noise) ---");
for(const s of [16,24,32,48,64])
  show(`square w=${s}`,[samplePath(rectVerts(400,400,s,s),{step:3,jitter:1.5})]);
for(const s of [16,24,32,48,64])
  show(`circle d=${s}`,[samplePath(circleVerts(400,400,s/2,s/2),{step:3,jitter:1.5})]);

console.log("\n--- CONCAVITY BLINDNESS ---");
show('L-block (concave poly)',[samplePath([{x:300,y:300},{x:500,y:300},{x:500,y:400},{x:400,y:400},{x:400,y:500},{x:300,y:500},{x:300,y:300}],{step:3,jitter:1})]);
show('crescent',[samplePath((()=>{const v=circleVerts(400,400,120,120,0.5);const w=circleVerts(430,400,110,110,0.5).reverse();return v.concat(w);})(),{step:3,jitter:1})]);
show('arrow',[samplePath([{x:300,y:400},{x:450,y:400},{x:450,y:350},{x:520,y:420},{x:450,y:490},{x:450,y:440},{x:300,y:440},{x:300,y:400}],{step:3,jitter:1})]);
