'use strict';
const assert = require('assert');
const Geometry = require('../js/prompt-geometry');
const Evaluator = require('../js/attempt-evaluator');
const Generator = require('../js/prompt-generator');
const TraceReference = require('../js/trace-reference');

// Dense samples along each segment, as a pointer stroke would produce.
function pathAlong(points, step = 2.5) {
  const out = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step);
    for (let j = 0; j < n; j++) out.push({ x: a.x + (b.x - a.x) * j / n, y: a.y + (b.y - a.y) * j / n });
  }
  out.push(points[points.length - 1]);
  return out;
}
const solidContour = target => Geometry.targetContours(target).find(contour => !contour.marker).points;
const lineLength = target => { const [a, b] = solidContour(target); return Math.hypot(b.x - a.x, b.y - a.y); };
const STAGE_VIEWBOX = '0 0 220 180';
const anchor = { x: 500, y: 400 };

// A short and a long line keep their real proportions and both fit the stage without enlargement.
const shortLine = Generator.realizeStructure({ mode:'2d', family:'direction', category:'line', features:{ orientationBin:2, lengthCssPx:40 } }, { seed:7, mode:'2d', profile:'varied' });
const longLine = Generator.realizeStructure({ mode:'2d', family:'direction', category:'line', features:{ orientationBin:2, lengthCssPx:150 } }, { seed:7, mode:'2d', profile:'varied' });
assert.strictEqual(TraceReference.contentScale(shortLine), 1, 'a short line is not enlarged');
assert.strictEqual(TraceReference.contentScale(longLine), 1, 'a long line that fits is not shrunk');
assert.strictEqual(TraceReference.targetViewBox(shortLine), STAGE_VIEWBOX, 'a short line previews on the full stage');
assert.strictEqual(TraceReference.targetViewBox(longLine), STAGE_VIEWBOX, 'a long line previews on the same full stage');
assert(Math.abs(lineLength(shortLine) / lineLength(longLine) - 40 / 150) < 1e-6, 'short and long lines render at proportional sizes');

// Content that would overflow the stage shrinks, with padding, and its preview widens to show all of it.
const wideLine = Geometry.scaleTarget(longLine, 260 / 150);
const wideScale = TraceReference.contentScale(wideLine);
assert(wideScale < 1 && wideScale > 0.1, `an overflowing line shrinks (scale ${wideScale})`);
const widePoints = Geometry.targetContours(wideLine).flatMap(contour => contour.points);
const wideWidth = Math.max(1, Math.max(...widePoints.map(p => p.x)) - Math.min(...widePoints.map(p => p.x)));
const wideHeight = Math.max(1, Math.max(...widePoints.map(p => p.y)) - Math.min(...widePoints.map(p => p.y)));
assert(Math.abs(wideScale - Math.min(1, 0.9 * 220 / wideWidth, 0.9 * 180 / wideHeight)) < 1e-9, 'overflow shrink uses the stage padding of 0.9');
const wideViewBox = TraceReference.targetViewBox(wideLine).split(' ').map(Number);
assert(Math.abs(wideViewBox[2] - 220 / wideScale) < 1e-9, 'an overflowing preview widens its viewBox by the same factor');

// Nothing is ever enlarged, and the trace display scale equals the stage scale times the content fit.
const profiles = ['simple', 'varied', 'full'];
let checked = 0;
for (let seed = 1; seed <= 120; seed++) {
  const profile = profiles[seed % profiles.length];
  const target = Generator.realizeStructure(Generator.chooseStructure({ seed, mode:'2d', profile }), { seed, mode:'2d', profile });
  const scale = TraceReference.contentScale(target);
  assert(scale <= 1, `seed ${seed} (${profile}) must never be enlarged, got ${scale}`);
  assert(scale >= 0.1, `seed ${seed} keeps the minimum content scale`);
  const fit = TraceReference.fit(320, 1280, 720, target);
  assert(Math.abs(fit.displayScale - (320 / 220) * scale) < 1e-9, `seed ${seed} display scale must include the content fit`);
  checked += 1;
}
assert.strictEqual(checked, 120);

// Exact traces are accepted at the honest scale, for a short line, a long line and a corner.
const corner = Generator.realizeStructure({ mode:'2d', family:'corner', category:'angle', features:{ angleBin:5, orientationBin:0, ratioBin:1, overallScaleCssPx:120 } }, { seed:3, mode:'2d', profile:'varied' });
for (const [label, target] of [['short line', shortLine], ['long line', longLine], ['corner', corner]]) {
  const scale = TraceReference.fit(320, 1280, 720, target).displayScale;
  const shown = Geometry.scaleTarget(target, scale);
  const points = pathAlong(solidContour(shown)).map(p => ({ x: anchor.x + p.x - 110, y: anchor.y + p.y - 90 }));
  const result = Evaluator.evaluate({ target: shown, candidates: [{ id: 1, points }], assistance: 'traced', anchor });
  assert(result.accepted, `${label}: exact trace should be accepted at its displayed size (${JSON.stringify(result.reasonCodes)})`);
}

// Learning descriptors keep their existing bins at the new extremes: a short line stays in the shortest length bin, and a steep or flat corner stays in the nearest angle bin.
const shortDescriptor = Geometry.descriptor(shortLine, TraceReference.fit(320, 1280, 720, shortLine).displayScale);
assert.strictEqual(shortDescriptor.lengthBin, 0, 'a short line stays in the shortest length bin');
const cornerDescriptor = Geometry.descriptor(corner, TraceReference.fit(320, 1280, 720, corner).displayScale);
assert(cornerDescriptor.angleBin >= 0 && cornerDescriptor.angleBin <= 9, 'corner angle bins stay within the existing range');
assert([0, 1, 2].includes(cornerDescriptor.sizeBin), 'corner size bins stay within the existing range');

console.log('trace-reference-scale: PASS');
