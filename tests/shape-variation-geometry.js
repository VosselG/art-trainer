const assert = require('assert');
const h = require('./harness');
const SC = h.SC;

function classifyVertices(vertices, scale = 1, sourceScaleSummary = null) {
  const sampled = h.samplePath(vertices, { step: 4, jitter: 0 });
  const cloud = h.toCloud([sampled]);
  return SC.classifyShape(cloud, SC.createPrimitiveRecognizer(), false, {
    scale,
    sourceScaleSummary: sourceScaleSummary || { count: 1, min: scale, max: scale, median: scale }
  });
}

function angleDistanceModulo(a, b, period) {
  let d = Math.abs(a - b) % period;
  return Math.min(d, period - d);
}

// Size scales linearly while aspect ratio remains stable.
{
  const a = classifyVertices(h.rectVerts(200, 200, 160, 80, 23));
  const b = classifyVertices(h.rectVerts(200, 200, 320, 160, 23));
  assert(a && b && a.name === 'Square' && b.name === 'Square');
  assert(Math.abs(b.variation.sizeWorld / a.variation.sizeWorld - 2) < 0.03);
  assert(Math.abs(b.variation.aspectRatio - a.variation.aspectRatio) < 0.05);
}

// Equivalent apparent size at different camera scales should match in CSS space.
{
  // Same 120 CSS px square: at scale .5 it spans 240 world px; at scale 4 it spans 30 world px.
  const low = classifyVertices(h.rectVerts(300, 300, 240, 240, 10), 0.5);
  const high = classifyVertices(h.rectVerts(300, 300, 30, 30, 10), 4);
  assert(low && high);
  assert(Math.abs(low.variation.sizeCssPx - high.variation.sizeCssPx) < 3,
    `${low.variation.sizeCssPx} vs ${high.variation.sizeCssPx}`);
}

// Rectangle orientation respects 180-degree symmetry.
{
  const r20 = classifyVertices(h.rectVerts(200, 200, 240, 90, 20));
  const r200 = classifyVertices(h.rectVerts(200, 200, 240, 90, 200));
  const r110 = classifyVertices(h.rectVerts(200, 200, 240, 90, 110));
  assert(r20 && r200 && r110);
  assert.strictEqual(r20.variation.rotation.mode, 'rectangle-long-axis-180');
  assert(angleDistanceModulo(r20.variation.rotation.degrees, r200.variation.rotation.degrees, 180) < 3);
  assert(angleDistanceModulo(r20.variation.rotation.degrees, r110.variation.rotation.degrees, 180) > 70);
}

// Near-square orientation respects 90-degree symmetry.
{
  const s10 = classifyVertices(h.rectVerts(200, 200, 180, 180, 10));
  const s100 = classifyVertices(h.rectVerts(200, 200, 180, 180, 100));
  assert(s10 && s100);
  assert.strictEqual(s10.variation.rotation.mode, 'square-side-axis-90');
  assert(angleDistanceModulo(s10.variation.rotation.degrees, s100.variation.rotation.degrees, 90) < 3);
}

// Circle orientation is undefined; elongated ellipse has 180-degree orientation.
{
  const circle = classifyVertices(h.circleVerts(200, 200, 100, 100, 0, 96));
  const ellipse = classifyVertices(h.circleVerts(200, 200, 150, 75, 0, 96));
  assert(circle && ellipse && circle.name === 'Circle' && ellipse.name === 'Circle');
  assert.strictEqual(circle.variation.rotation.defined, false);
  assert.strictEqual(circle.variation.rotation.mode, 'round');
  assert.strictEqual(ellipse.variation.rotation.defined, true);
  assert.strictEqual(ellipse.variation.rotation.mode, 'ellipse-long-axis-180');
  assert(ellipse.variation.aspectRatio > 1.8);
}

// Triangle orientation and aspect metadata are defined without changing recognition.
{
  const tri = classifyVertices(h.triVerts(200, 200, 220, 180, 37));
  assert(tri && tri.name === 'Triangle');
  assert(tri.variation.rotation.defined);
  assert(['triangle-apex-360', 'triangle-equilateral-120'].includes(tri.variation.rotation.mode));
  assert(tri.variation.aspectRatio >= 1);
  assert(tri.variation.triangleSideRatio >= 1);
}

// Material scale spread makes only CSS size unavailable.
{
  const shape = classifyVertices(
    h.rectVerts(200, 200, 180, 100, 15),
    1,
    { count: 4, min: 1, max: 1.1, median: 1 }
  );
  assert(shape && shape.name === 'Square');
  assert.strictEqual(shape.variation.sizeMeasurable, false);
  assert.strictEqual(shape.variation.sizeCssPx, null);
  assert(shape.variation.aspectRatio >= 1);
  assert.strictEqual(shape.variation.rotation.defined, true);
}

console.log('shape-variation-geometry: PASS');

// Hand-noise sanity: noisy circles stay orientation-undefined and noisy squares
// stay in the 90-degree symmetry mode instead of flipping to arbitrary long axes.
{
  for (let seed = 1; seed <= 30; seed++) {
    h.setSeed(seed);
    const circlePts = h.samplePath(h.circleVerts(200, 200, 100, 100, 0, 96), { step: 4, jitter: 1.2 });
    const circle = SC.classifyShape(h.toCloud([circlePts]), SC.createPrimitiveRecognizer(), false, { scale: 1 });
    if (circle && circle.name === 'Circle') {
      assert.strictEqual(circle.variation.rotation.defined, false);
      assert.strictEqual(circle.variation.rotation.mode, 'round');
    }

    h.setSeed(1000 + seed);
    const squarePts = h.samplePath(h.rectVerts(200, 200, 180, 180, 17), { step: 4, jitter: 1.2 });
    const square = SC.classifyShape(h.toCloud([squarePts]), SC.createPrimitiveRecognizer(), false, { scale: 1 });
    if (square && square.name === 'Square') {
      assert.strictEqual(square.variation.rotation.mode, 'square-side-axis-90');
    }
  }
}

console.log('shape-variation-noise: PASS');
