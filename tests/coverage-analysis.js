const assert = require('assert');
const Coverage = require('../js/coverage-analysis.js');
{
  const c=Coverage.directionCoverage({countBins:{0:5,1:1,71:2}});
  assert.strictEqual(c.occupied,3); assert.strictEqual(c.possible,72); assert(Math.abs(c.percent-100*3/72)<1e-9);
}
{
  const c=Coverage.angleCoverage({angleBins:{'0-30':1,'30-60':0,'60-90':2,'90-120':0,'120-150':0,'150-180':5}});
  assert.strictEqual(c.occupied,3); assert.strictEqual(c.possible,6); assert.strictEqual(c.percent,50);
}
{
  const s=Coverage.spanFill({10:2,12:1,13:4});
  assert.deepStrictEqual({occupied:s.occupied,possible:s.possible,minBin:s.minBin,maxBin:s.maxBin},{occupied:3,possible:4,minBin:10,maxBin:13});
}
{
  const shape={
    size:{bins:{20:2,21:1}},
    proportion:{bins:{0:2,1:1}},
    rotation:{modes:{'square-side-axis-90':{periodDegrees:90,count:3,bins:{0:1,2:2}}}},
    jointCells:{'20|square-side-axis-90:0|0':1,'21|square-side-axis-90:2|1':2}
  };
  const r=Coverage.shapeRotationCoverage(shape)['square-side-axis-90'];
  assert.strictEqual(r.possible,18); assert.strictEqual(r.occupied,2);
  const j=Coverage.shapeJointCoverage(shape);
  assert.strictEqual(j.occupied,2); assert.strictEqual(j.possible,2*2*18); assert.strictEqual(j.eligibleSamples,3);
  const maps=Coverage.buildSizeRotationMaps(shape); assert.strictEqual(maps.length,1); assert.strictEqual(maps[0].rows.length,2); assert.strictEqual(maps[0].columnCount,18);
}
{
  const p=Coverage.parseJointKey('30|undefined-round|2'); assert(p&&p.undefinedRotation&&p.rotationBin===null);
}
console.log('coverage-analysis: PASS');
