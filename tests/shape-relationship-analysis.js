const assert = require('assert');
const A = require('../js/shape-relationship-analysis.js');

function rect(x0,y0,x1,y1) { return { polygonWorld:[x0,y0,x1,y0,x1,y1,x0,y1] }; }
function rotateGeom(g, angle, cx=0, cy=0) {
  const c=Math.cos(angle),s=Math.sin(angle),p=g.polygonWorld,out=[];
  for(let i=0;i<p.length;i+=2){const x=p[i]-cx,y=p[i+1]-cy;out.push(cx+x*c-y*s,cy+x*s+y*c);} return {polygonWorld:out};
}
function scaleGeom(g,k){return{polygonWorld:g.polygonWorld.map(v=>v*k)}};

// Containment is directional.
{
  let r=A.classifyPair(rect(0,0,100,100),rect(25,25,75,75)); assert(r); assert.strictEqual(r.relation,'contains'); assert.strictEqual(r.container,'a'); assert(r.smallerAreaRatio>=0.99);
  r=A.classifyPair(rect(25,25,75,75),rect(0,0,100,100)); assert.strictEqual(r.relation,'contains'); assert.strictEqual(r.container,'b');
}
// Meaningful interior intersection is overlap.
{
  const r=A.classifyPair(rect(0,0,100,100),rect(80,0,180,100)); assert(r); assert.strictEqual(r.relation,'overlaps'); assert(r.smallerAreaRatio>0.08 && r.smallerAreaRatio<0.9);
}
// Exact boundary contact is touch, a small separated gap can be touch, a larger local gap is nearby, far is null.
{
  assert.strictEqual(A.classifyPair(rect(0,0,100,100),rect(100,0,200,100)).relation,'touches');
  assert.strictEqual(A.classifyPair(rect(0,0,100,100),rect(103,0,203,100)).relation,'touches');
  assert.strictEqual(A.classifyPair(rect(0,0,100,100),rect(120,0,220,100)).relation,'nearby');
  assert.strictEqual(A.classifyPair(rect(0,0,100,100),rect(300,0,400,100)),null);
}
// Classification is invariant to uniform world scaling and rigid rotation.
{
  const a=rect(0,0,100,100), b=rect(120,0,220,100); const base=A.classifyPair(a,b).relation;
  assert.strictEqual(A.classifyPair(scaleGeom(a,4),scaleGeom(b,4)).relation,base);
  const ra=rotateGeom(a,Math.PI/4,50,50), rb=rotateGeom(b,Math.PI/4,50,50); assert.strictEqual(A.classifyPair(ra,rb).relation,base);
}
// Invalid/degenerate geometry cannot poison recognition telemetry.
assert.strictEqual(A.classifyPair({polygonWorld:[0,0,1,1]},rect(0,0,10,10)),null);

console.log('shape-relationship-analysis: PASS');
