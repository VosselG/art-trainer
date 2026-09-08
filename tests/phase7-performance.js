const assert = require('assert');
const { performance } = require('perf_hooks');
const Direction = require('../js/stroke-direction-analysis.js');
const Coverage = require('../js/coverage-analysis.js');

function straightPoints(n=2000){ const a=[]; for(let i=0;i<n;i++) a.push(i*0.5, Math.sin(i*0.03)*0.25); return a; }
function circlePoints(n=720){ const a=[]; for(let i=0;i<=n;i++){const t=Math.PI*2*i/n;a.push(200*Math.cos(t),200*Math.sin(t));}return a; }

for (const [name, path] of [['straight-2k', straightPoints()], ['circle-720', circlePoints()]]) {
  const loops = 100;
  const t0 = performance.now();
  let last;
  for(let i=0;i<loops;i++) last = Direction.analyzeSubpaths([path]);
  const avg=(performance.now()-t0)/loops;
  console.log(`${name}: ${avg.toFixed(4)} ms avg, runs ${last.runCount}`);
  assert(avg < 10, `${name} direction analysis unexpectedly slow: ${avg} ms`);
}

const shape={
  size:{bins:{}}, proportion:{bins:{}}, rotation:{modes:{'triangle-apex-360':{periodDegrees:360,count:0,bins:{}}}}, jointCells:{}
};
for(let s=20;s<40;s++){shape.size.bins[s]=1; for(let p=0;p<12;p++){shape.proportion.bins[p]=(shape.proportion.bins[p]||0)+1; for(let r=0;r<72;r+=3){shape.jointCells[`${s}|triangle-apex-360:${r}|${p}`]=1;shape.rotation.modes['triangle-apex-360'].bins[r]=(shape.rotation.modes['triangle-apex-360'].bins[r]||0)+1;shape.rotation.modes['triangle-apex-360'].count++;}}}
const t0=performance.now();
for(let i=0;i<500;i++){Coverage.shapeJointCoverage(shape);Coverage.buildSizeRotationMaps(shape);}
const avg=(performance.now()-t0)/500;
console.log(`coverage-large-synthetic: ${avg.toFixed(4)} ms avg`);
assert(avg < 50, `coverage derivation unexpectedly slow: ${avg} ms`);
console.log('phase7-performance: PASS');
