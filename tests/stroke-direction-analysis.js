const assert = require('assert');
const Direction = require('../js/stroke-direction-analysis.js');

function line(x0,y0,x1,y1,n=20,jitter=0){
  const out=[];
  for(let i=0;i<=n;i++){
    const t=i/n;
    out.push(x0+(x1-x0)*t, y0+(y1-y0)*t + (i>0&&i<n ? Math.sin(i*1.7)*jitter : 0));
  }
  return out;
}
function path(points){ const out=[]; for(const [x,y] of points) out.push(x,y); return out; }

{
  const r=Direction.analyzeSubpaths([line(0,0,120,0)]);
  assert.strictEqual(r.runCount,1);
  assert(Math.abs(r.runs[0].angleDeg-0)<1e-6);
}
{
  const r=Direction.analyzeSubpaths([line(120,0,0,0)]);
  assert.strictEqual(r.runCount,1);
  assert(Math.abs(r.runs[0].angleDeg-180)<1e-6);
}
{
  const r=Direction.analyzeSubpaths([path([[0,0],[0,80],[80,80]])]);
  assert.strictEqual(r.runCount,2,'L should expose two straight runs');
  assert(r.runs.some(x=>Math.abs(x.angleDeg-90)<1e-6));
  assert(r.runs.some(x=>Math.abs(x.angleDeg-0)<1e-6));
}
{
  const r=Direction.analyzeSubpaths([path([[0,40],[30,0],[60,40],[90,0],[120,40]])]);
  assert.strictEqual(r.runCount,4,'zigzag should expose four runs');
}
{
  const r=Direction.analyzeSubpaths([line(0,0,160,0,80,0.8)]);
  assert.strictEqual(r.runCount,1,'small hand wobble should remain one direction');
}
{
  const pts=[];
  for(let i=0;i<=32;i++){ const t=Math.PI/2*i/32; pts.push(100*Math.cos(t),100*Math.sin(t)); }
  const r=Direction.analyzeSubpaths([pts]);
  assert.strictEqual(r.runCount,0,'smooth quarter arc must not become pseudo-lines');
}
{
  const pts=[];
  for(let i=0;i<=72;i++){ const t=Math.PI*2*i/72; pts.push(100*Math.cos(t),100*Math.sin(t)); }
  const r=Direction.analyzeSubpaths([pts]);
  assert.strictEqual(r.runCount,0,'circle must not generate straight-run direction samples');
}
{
  const r=Direction.analyzeSubpaths([line(0,0,50,0), line(100,100,100,160)]);
  assert.strictEqual(r.runCount,2,'subpath breaks must keep pan-separated runs independent');
}
assert.strictEqual(Direction.directionBin(0),0);
assert.strictEqual(Direction.directionBin(359.9),71);
assert.strictEqual(Direction.directionBin(90),18);
console.log('stroke-direction-analysis: PASS');
