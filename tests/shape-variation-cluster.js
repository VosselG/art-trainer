const assert = require('assert');
const h = require('./harness');
const SC = h.SC;

function bbox(points) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
  }
  return { minX, minY, maxX, maxY };
}
function stroke(points, id, scale = 1) {
  const sampled = h.samplePath(points, { step: 4, jitter: 0 });
  const coords = [];
  for (const p of sampled) coords.push(p.x, p.y);
  return { id, startTime: id * 10, endTime: id * 10 + 100, scale, scaleMin: scale, scaleMax: scale, bbox: bbox(sampled), coords };
}

// Nested independently complete shapes must retain their own geometry.
{
  const outer = stroke(h.rectVerts(300, 300, 360, 260, 18), 1);
  const inner = stroke(h.circleVerts(300, 300, 60, 60, 0, 64), 2);
  const results = SC.classifyClusters([outer, inner], {
    recognizer: SC.createPrimitiveRecognizer(),
    maxEps: 130,
    minPts: 1,
    maxTimeGapMs: 4000,
    scale: 1
  });
  assert.strictEqual(results.length, 2);
  const square = results.find(r => r.name === 'Square');
  const circle = results.find(r => r.name === 'Circle');
  assert(square && circle);
  assert(square.variation.sizeCssPx > circle.variation.sizeCssPx * 2,
    `${square.variation.sizeCssPx} should be much larger than ${circle.variation.sizeCssPx}`);
}

// Multi-stroke construction with a material scale change keeps recognition but skips CSS size.
{
  const verts = h.rectVerts(300, 300, 240, 160, 0);
  const sides = [];
  for (let i = 0; i < 4; i++) {
    const scale = i === 3 ? 1.1 : 1;
    sides.push(stroke([verts[i], verts[i + 1]], i + 10, scale));
  }
  const results = SC.classifyClusters(sides, {
    recognizer: SC.createPrimitiveRecognizer(),
    maxEps: 130,
    minPts: 1,
    maxTimeGapMs: 4000,
    scale: 1.1
  });
  const square = results.find(r => r.name === 'Square');
  assert(square, 'multi-stroke rectangle should remain recognized');
  assert.strictEqual(square.variation.sizeMeasurable, false);
  assert(square.variation.aspectRatio >= 1);
}

console.log('shape-variation-cluster: PASS');
