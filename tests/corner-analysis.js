const assert = require('assert');
const CornerAnalysis = require('../js/corner-analysis.js');

function analyzeCss(points, scale = 1) {
  const coords = [];
  for (const [x, y] of points) coords.push(x / scale, y / scale);
  return CornerAnalysis.analyzeStroke(coords, scale);
}

// Straight line -> no corners.
{
  const result = analyzeCss([[0, 0], [40, 0], [80, 0], [120, 0]]);
  assert.strictEqual(result.cornerCount, 0);
}

// Jittery straight line should still be rejected.
{
  const result = analyzeCss([[0, 0], [20, 0.5], [40, -0.4], [60, 0.3], [80, -0.2], [100, 0]]);
  assert.strictEqual(result.cornerCount, 0);
}

// A simple L should count once around 90 degrees.
{
  const result = analyzeCss([[0, 0], [0, 30], [0, 60], [40, 60], [80, 60]]);
  assert.strictEqual(result.cornerCount, 1);
  assert(result.anglesDeg[0] >= 89 && result.anglesDeg[0] <= 91, `expected ~90°, got ${result.anglesDeg[0]}`);
  assert.strictEqual(result.angleBins['90-120'], 1);
}

// A V shape should count one acute corner.
{
  const result = analyzeCss([[0, 60], [30, 10], [60, 60]]);
  assert.strictEqual(result.cornerCount, 1);
  assert(result.anglesDeg[0] > 50 && result.anglesDeg[0] < 80, `expected acute angle, got ${result.anglesDeg[0]}`);
  assert.strictEqual(result.angleBins['60-90'] + result.angleBins['30-60'], 1);
}

// Zigzag contributes multiple corners.
{
  const result = analyzeCss([[0, 40], [30, 0], [60, 40], [90, 0], [120, 40]]);
  assert.strictEqual(result.cornerCount, 3);
}

// A quarter circle should not be treated as a corner.
{
  const pts = [];
  for (let i = 0; i <= 16; i++) {
    const t = (Math.PI / 2) * (i / 16);
    pts.push([100 * Math.cos(t), 100 * Math.sin(t)]);
  }
  const result = analyzeCss(pts);
  assert.strictEqual(result.cornerCount, 0);
}


// A mildly shaky hand-drawn L is still one corner.
{
  const result = analyzeCss([
    [0, 0], [0.6, 15], [-0.8, 30], [0.5, 45], [0, 60],
    [20, 60.6], [40, 59.2], [60, 60.5], [80, 60]
  ]);
  assert.strictEqual(result.cornerCount, 1);
}

// If either side is genuinely curved, the junction is not counted as an
// angle made from two lines. This is the bug reported after Phase 5.
{
  const result = analyzeCss([
    [-100, 0], [-80, 1], [-60, 4], [-40, 10], [-20, 22], [0, 40],
    [40, 40], [80, 40]
  ]);
  assert.strictEqual(result.cornerCount, 0);
}

// Rounded / curved triangle-like loops previously produced many fake corners
// because RDP approximated each curved side with short straight segments.
{
  const pts = [];
  const samples = 180;
  for (let i = 0; i <= samples; i++) {
    const t = Math.PI * 2 * i / samples;
    const x = 100 * (Math.cos(t) + 0.25 * Math.cos(2 * t));
    const y = 100 * (Math.sin(t) - 0.25 * Math.sin(2 * t));
    pts.push([x, y]);
  }
  const result = analyzeCss(pts);
  assert.strictEqual(result.cornerCount, 0);
}

// Same visible gesture at different zooms should produce the same result.
{
  const cssPoints = [[0, 0], [0, 80], [80, 80]];
  const a = analyzeCss(cssPoints, 1);
  const b = analyzeCss(cssPoints, 4);
  assert.strictEqual(a.cornerCount, 1);
  assert.strictEqual(b.cornerCount, 1);
  assert(Math.abs(a.anglesDeg[0] - b.anglesDeg[0]) < 1e-9);
}

console.log('corner-analysis: PASS');
