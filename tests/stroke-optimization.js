const assert = require('assert');
const StrokeOptimizer = require('../js/stroke-optimizer.js');
const {
  SC,
  samplePath,
  circleVerts,
  rectVerts,
  triVerts,
  toCloud,
  setSeed
} = require('./harness.js');

const SAMPLE_MIN_DISTANCE_CSS_PX = 0.5;
const SAMPLE_MAX_WORLD_DISTANCE = 1.0;
const RDP_TOLERANCE_CSS_PX = 0.35;
const RDP_MAX_WORLD_TOLERANCE = 0.5;

function spatialFilter(points, scale) {
  if (points.length === 0) return [];
  const out = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    if (StrokeOptimizer.shouldAcceptPoint(
      out[out.length - 1],
      points[i],
      scale,
      SAMPLE_MIN_DISTANCE_CSS_PX,
      SAMPLE_MAX_WORLD_DISTANCE
    )) out.push(points[i]);
  }
  const last = points[points.length - 1];
  if (StrokeOptimizer.distanceSquared(out[out.length - 1], last) > 1e-20) out.push(last);
  return out;
}

function simplify(points, scale) {
  const tolerance = Math.min(RDP_TOLERANCE_CSS_PX / scale, RDP_MAX_WORLD_TOLERANCE);
  return StrokeOptimizer.simplifyRDP(points, tolerance);
}

function classify(points, scale) {
  const result = SC.classifyShape(
    toCloud([points]),
    SC.createPrimitiveRecognizer(),
    false,
    { scale }
  );
  return result && result.name;
}

function denseLine(length, step) {
  const points = [];
  for (let x = 0; x < length; x += step) points.push({ x, y: 0 });
  points.push({ x: length, y: 0 });
  return points;
}

console.log('=== STROKE OPTIMIZATION ===');

const line = denseLine(1000, 0.05);
const lineFiltered = spatialFilter(line, 1);
const lineSimplified = simplify(lineFiltered, 1);
assert(lineFiltered.length < line.length / 5, 'spatial sampling should remove dense redundant events');
assert.strictEqual(lineSimplified.length, 2, 'a perfectly straight stroke should simplify to its endpoints');
console.log(`PASS dense line: ${line.length} raw -> ${lineFiltered.length} sampled -> ${lineSimplified.length} stored`);

const corner = [{x:0,y:0},{x:50,y:0},{x:50,y:50}];
const cornerSimplified = StrokeOptimizer.simplifyRDP(corner, 0.35);
assert.strictEqual(cornerSimplified.length, 3, 'sharp corners must survive simplification');
console.log('PASS sharp corner retained');

setSeed(4242);
const cases = [
  ['Circle', samplePath(circleVerts(300, 300, 120, 120), { step: 0.25, jitter: 0.15 })],
  ['Square', samplePath(rectVerts(300, 300, 220, 220, 17), { step: 0.25, jitter: 0.15 })],
  ['Triangle', samplePath(triVerts(300, 300, 240, 220, 13), { step: 0.25, jitter: 0.15 })]
];

for (const scale of [0.25, 1, 4]) {
  for (const [expected, raw] of cases) {
    const sampled = spatialFilter(raw, scale);
    const got = classify(sampled, scale);
    assert.strictEqual(got, expected, `${expected} should still classify at scale ${scale}`);
    const stored = simplify(sampled, scale);
    assert(stored.length >= 2, 'simplification must preserve a usable polyline');
    console.log(`PASS ${expected} @${scale}x: ${raw.length} raw -> ${sampled.length} recognition -> ${stored.length} stored`);
  }
}

console.log('All stroke optimization tests passed.');

console.log('=== FLAT STROKE OPTIMIZATION ===');
const flatLine = [];
for (const p of lineFiltered) flatLine.push(p.x, p.y);
const flatSimplified = StrokeOptimizer.simplifyRDPFlat(flatLine, 0.35);
assert.deepStrictEqual(flatSimplified, [0, 0, 1000, 0], 'flat RDP should reduce straight line to endpoints');
assert.strictEqual(
  StrokeOptimizer.shouldAcceptFlatPoint([0, 0], 0.1, 0, 1, SAMPLE_MIN_DISTANCE_CSS_PX, SAMPLE_MAX_WORLD_DISTANCE),
  false,
  'flat sampler should reject too-close point'
);
assert.strictEqual(
  StrokeOptimizer.shouldAcceptFlatPoint([0, 0], 1, 0, 1, SAMPLE_MIN_DISTANCE_CSS_PX, SAMPLE_MAX_WORLD_DISTANCE),
  true,
  'flat sampler should accept sufficiently distant point'
);
console.log('Flat stroke optimization tests passed.');
