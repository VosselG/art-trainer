'use strict';
const assert = require('assert');
const Generator = require('../js/prompt-generator');

const PROFILES = ['simple', 'varied', 'full'];
const SAMPLES = 300;

// Exact ranges per profile. Simple must stay narrower than Full on every axis.
const LIMITS = {
  simple: { line:[34,112], angle:[30,150], ratio:[0.72,1.35], overall:[128,166], square:2, circle:1.8, size:[44,116] },
  varied: { line:[28,134], angle:[20,160], ratio:[0.6,1.75], overall:[104,184], square:3, circle:2.5, size:[34,128] },
  full:   { line:[22,156], angle:[12,168], ratio:[0.5,2.1], overall:[90,196], square:4, circle:3.3, size:[24,150] }
};

function sample(family, category, extra, profile, count = SAMPLES) {
  const out = [];
  for (let seed = 1; seed <= count; seed++) {
    out.push(Generator.realizeStructure({ mode:'2d', family, category, ...extra }, { seed, mode:'2d', profile }));
  }
  return out;
}
const spanOf = values => Math.max(...values) - Math.min(...values);
const inRange = ([lo, hi], value) => value >= lo - 1e-9 && value <= hi + 1e-9;

const lineLengths = {}, angles = {}, sizes = {};
for (const profile of PROFILES) {
  const limits = LIMITS[profile];

  const lines = sample('direction', 'line', {}, profile).map(target => target.match.lengthCssPx);
  assert(lines.every(length => inRange(limits.line, length)), `${profile} line lengths must stay within ${limits.line}`);
  lineLengths[profile] = spanOf(lines);

  const corners = sample('corner', 'angle', {}, profile).map(target => target.match);
  assert(corners.every(m => inRange(limits.angle, m.angleDeg)), `${profile} corner angles must stay within ${limits.angle}`);
  assert(corners.every(m => inRange(limits.ratio, m.legRatio)), `${profile} leg ratios must stay within ${limits.ratio}`);
  assert(corners.every(m => inRange(limits.overall, m.overallScaleCssPx)), `${profile} corner overall scale must stay within ${limits.overall}`);
  angles[profile] = spanOf(corners.map(m => m.angleDeg));

  const squares = sample('primitive', 'shape', { targetType:'Square' }, profile).map(target => target.match.aspectRatio);
  assert(squares.every(aspect => aspect >= 1 && aspect <= limits.square + 1e-9), `${profile} square aspect must stay within 1..${limits.square}`);
  const circles = sample('primitive', 'shape', { targetType:'Circle' }, profile).map(target => target.match.aspectRatio);
  assert(circles.every(aspect => aspect >= 1 && aspect <= limits.circle + 1e-9), `${profile} circle aspect must stay within 1..${limits.circle}`);
  // A square's reported size is its exact side length, so it is checked against the band directly.
  const squareSizes = sample('primitive', 'shape', { targetType:'Square' }, profile).map(target => target.match.sizeCssPx);
  assert(squareSizes.every(size => inRange(limits.size, size)), `${profile} square sizes must stay within ${limits.size}`);
  sizes[profile] = spanOf(squareSizes);
}

// Seeded geometry is deterministic: the same seed and profile always produce the same prompt, apart from its unique id and creation time.
const withoutMetadata = target => JSON.stringify({ ...target, promptId: undefined, generatedAtMs: undefined });
for (const profile of PROFILES) {
  const realize = () => Generator.realizeStructure({ mode:'2d', family:'corner', category:'angle' }, { seed:42, mode:'2d', profile });
  assert.strictEqual(withoutMetadata(realize()), withoutMetadata(realize()), `${profile} seeded corner must be deterministic`);
}

// Simple is narrower than Full on every axis that the profiles vary.
assert(lineLengths.simple < lineLengths.full, `simple lines (${lineLengths.simple}) must span less than full (${lineLengths.full})`);
assert(angles.simple < angles.full, `simple corner angles (${angles.simple}) must span less than full (${angles.full})`);
assert(sizes.simple < sizes.full, `simple shape sizes (${sizes.simple}) must span less than full (${sizes.full})`);

console.log('prompt-generator-ranges: PASS');
