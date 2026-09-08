const assert = require('assert');
const h = require('./harness');
const SC = h.SC;

function benchmarkVariation(name, vertices, iterations = 5000) {
  const points = h.samplePath(vertices, { step: 2, jitter: 1 });
  const cloud = h.toCloud([points]);
  const hull = SC.convexHull(cloud);
  const area = SC.polygonArea(hull);
  const mar = SC.minAreaRect(hull);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of hull) {
    minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
  }
  const diagonal = Math.hypot(maxX - minX, maxY - minY);
  const opts = { scale: 1, sourceScaleSummary: { count: 1, min: 1, max: 1, median: 1 } };
  const start = process.hrtime.bigint();
  for (let i = 0; i < iterations; i++) SC.shapeVariation(name, hull, area, mar, diagonal, opts);
  const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;
  return { avgMs: elapsedMs / iterations, hullPoints: hull.length };
}

const cases = [
  ['Square', h.rectVerts(200, 200, 300, 150, 23)],
  ['Circle', h.circleVerts(200, 200, 150, 80, 0, 128)],
  ['Triangle', h.triVerts(200, 200, 300, 240, 37)]
];

for (const [name, vertices] of cases) {
  const result = benchmarkVariation(name, vertices);
  console.log(`${name}: variation ${result.avgMs.toFixed(4)} ms avg, hull ${result.hullPoints}`);
  assert(result.avgMs < 0.5, `${name} variation telemetry exceeded 0.5ms typical budget: ${result.avgMs}ms`);
}

console.log('phase6-performance: PASS');
