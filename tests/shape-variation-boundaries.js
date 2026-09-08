const assert = require('assert');
const Stats = require('../js/shape-variation-stats.js');

// Size: four bins per doubling. Powers of two land on every fourth bin.
for (const exp of [-2, -1, 0, 1, 2, 3, 4, 5, 6, 7]) {
  const value = 2 ** exp;
  assert.strictEqual(Stats.sizeBin(value), exp * 4);
  assert(Stats.sizeBin(value * (1 - 1e-8)) <= exp * 4);
  assert(Stats.sizeBin(value * (1 + 1e-8)) >= exp * 4);
}

// Proportion: eight bins per doubling and 1:1 starts at bin zero.
assert.strictEqual(Stats.proportionBin(1), 0);
assert.strictEqual(Stats.proportionBin(2), 8);
assert.strictEqual(Stats.proportionBin(4), 16);
assert.strictEqual(Stats.proportionBin(8), 24);

// Rotation: exact period wraps to zero and 5-degree boundaries are stable.
assert.strictEqual(Stats.rotationBin(0, 180), 0);
assert.strictEqual(Stats.rotationBin(180, 180), 0);
assert.strictEqual(Stats.rotationBin(5, 180), 1);
assert.strictEqual(Stats.rotationBin(179.999, 180), 35);
assert.strictEqual(Stats.rotationBin(-5, 180), 35);
assert.strictEqual(Stats.rotationBin(90, 90), 0);

console.log('shape-variation-boundaries: PASS');
