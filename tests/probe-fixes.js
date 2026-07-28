// Probe: would candidate discriminators actually separate real shapes from junk?
const H=require('./harness');
const {SC,setSeed,samplePath,circleVerts,rectVerts,triVerts,toCloud}=H;

function feats(strokes){
  const pts=toCloud(strokes);
  const hull=SC.convexHull(pts);
  if(hull.length<3) return null;
  const area=SC.polygonArea(hull), per=SC.polygonPerimeter(hull);
  let path=0; for(const s of strokes) for(let i=1;i<s.length;i++) path+=Math.hypot(s[i].x-s[i-1].x,s[i].y-s[i-1].y);
  // F1 hull-fill: does the ink actually trace the hull? (junk => path >> or << hull perim)
  const inkRatio = path/per;
  // F2 closure: distance between global first and last point, normalized by hull perimeter
  const first=strokes[0][0], last=strokes[strokes.length-1][strokes[strokes.length-1].length-1];
  const closure = Math.hypot(last.x-first.x,last.y-first.y)/per;
  // F3 thinness: hull area vs its own bbox / min-width proxy
  let minX=1e9,minY=1e9,maxX=-1e9,maxY=-1e9;
  for(const p of hull){minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y);}
  const fill = area/Math.max(1,(maxX-minX)*(maxY-minY));
  // F4 radial variance about centroid (circle test that survives ellipses is a separate matter)
  let cx=0,cy=0; for(const p of pts){cx+=p.X;cy+=p.Y;} cx/=pts.length; cy/=pts.length;
  let rs=pts.map(p=>Math.hypot(p.X-cx,p.Y-cy));
  const rm=rs.reduce((a,b)=>a+b)/rs.length;
  const rcv=Math.sqrt(rs.reduce((a,b)=>a+(b-rm)**2,0)/rs.length)/rm;
  return {inkRatio:+inkRatio.toFixed(2), closure:+closure.toFixed(3), fill:+fill.toFixed(2), radialCV:+rcv.toFixed(3)};
}
function row(n,s){console.log(n.padEnd(26),JSON.stringify(feats(s)));}
setSeed(42);
console.log("REAL SHAPES");
row('circle',[samplePath(circleVerts(400,400,120,120),{step:4,jitter:1.5})]);
row('ellipse 3:1',[samplePath(circleVerts(400,400,225,75),{step:4,jitter:1.5})]);
row('square',[samplePath(rectVerts(400,400,200,200),{step:4,jitter:1.5})]);
row('rect 3:1',[samplePath(rectVerts(400,400,360,120),{step:4,jitter:1.5})]);
row('rect 8:1',[samplePath(rectVerts(400,400,800,100),{step:4,jitter:1.5})]);
row('triangle',[samplePath(triVerts(400,400,200,180),{step:4,jitter:1.5})]);
row('square 4 strokes',(()=>{const v=rectVerts(400,400,200,200);return[0,1,2,3].map(i=>samplePath([v[i],v[i+1]],{step:4,jitter:1.5}));})());
console.log("\nJUNK");
row('straight line',[samplePath([{x:200,y:400},{x:600,y:400}],{step:4,jitter:1.5})]);
row('letter L',[samplePath([{x:300,y:300},{x:300,y:500},{x:450,y:500}],{step:4,jitter:1.5})]);
row('X (2 strokes)',[samplePath([{x:300,y:300},{x:500,y:500}],{step:4,jitter:1.5}),samplePath([{x:500,y:300},{x:300,y:500}],{step:4,jitter:1.5})]);
row('squiggle',(()=>{const v=[];for(let i=0;i<10;i++)v.push({x:200+i*40,y:400+90*Math.sin(i*1.3)});return[samplePath(v,{step:4,jitter:1.5})];})());
row('half-circle arc',[samplePath(circleVerts(400,400,120,120,0.5),{step:4,jitter:1.5})]);
row('star5',(()=>{const v=[];for(let i=0;i<=10;i++){const t=i/10*Math.PI*2;const r=i%2?50:120;v.push({x:400+r*Math.cos(t),y:400+r*Math.sin(t)});}return[samplePath(v,{step:4,jitter:1.5})];})());
row('hexagon',(()=>{const v=[];for(let i=0;i<=6;i++){const t=i/6*Math.PI*2;v.push({x:400+120*Math.cos(t),y:400+120*Math.sin(t)});}return[samplePath(v,{step:4,jitter:1.5})];})());
row('crescent',(()=>{const a=circleVerts(400,400,120,120,0.5);const b=circleVerts(430,400,110,110,0.5).reverse();return[samplePath(a.concat(b),{step:4,jitter:1.5})];})());
