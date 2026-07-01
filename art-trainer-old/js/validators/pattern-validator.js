/**
 * pattern-validator.js — Validates repeating patterns like checkerboard.
 */

/**
 * Count total filled pixels.
 */
function countFilled(pixelGrid, resolution) {
  let count = 0;
  for (let y = 0; y < resolution; y++)
    for (let x = 0; x < resolution; x++)
      if (pixelGrid[y][x] === 1) count++;
  return count;
}

/**
 * Validate Checkerboard pattern.
 * Every pixel should alternate: filled if (x+y)%2===0, empty otherwise (or inverse).
 */
function validateCheckerboard(pixelGrid, strokes, settings, resolution) {
  const tolerance = settings.tolerance ?? 0;

  if (countFilled(pixelGrid, resolution) === 0) {
    return {
      passed: false, score: 0,
      summary: 'No drawing detected. Draw on the canvas before submitting!',
      details: [], highlights: []
    };
  }

  const totalPixels = resolution * resolution;

  // Try both patterns and pick the one with fewer mismatches
  let mismatchesA = 0; // Pattern A: filled when (x+y)%2===0
  let mismatchesB = 0; // Pattern B: filled when (x+y)%2===1
  const badPixelsA = [];
  const badPixelsB = [];

  for (let y = 0; y < resolution; y++) {
    for (let x = 0; x < resolution; x++) {
      const actual = pixelGrid[y][x];
      const expectedA = (x + y) % 2 === 0 ? 1 : 0;
      const expectedB = (x + y) % 2 === 1 ? 1 : 0;
      if (actual !== expectedA) {
        mismatchesA++;
        badPixelsA.push({ x, y });
      }
      if (actual !== expectedB) {
        mismatchesB++;
        badPixelsB.push({ x, y });
      }
    }
  }

  // Use whichever pattern the user was closer to
  const mismatches = Math.min(mismatchesA, mismatchesB);
  const badPixels = mismatchesA <= mismatchesB ? badPixelsA : badPixelsB;
  const patternName = mismatchesA <= mismatchesB ? 'A (even = filled)' : 'B (odd = filled)';

  const mismatchPercent = (mismatches / totalPixels) * 100;
  const tolerancePercent = tolerance === 0 ? 0 : tolerance * 1; // Each tolerance level = 1%

  const passed = mismatchPercent <= tolerancePercent;
  const score = Math.round(((totalPixels - mismatches) / totalPixels) * 100);

  const highlights = badPixels.slice(0, 200).map(p => ({ x: p.x, y: p.y, type: 'error' }));

  const details = [];
  if (mismatches === 0) {
    details.push({ index: 0, status: 'valid', reason: `Perfect checkerboard (pattern ${patternName})` });
  } else {
    details.push({
      index: 0,
      status: passed ? 'valid' : 'invalid',
      reason: `${mismatches} pixels wrong out of ${totalPixels} (${mismatchPercent.toFixed(1)}%)`,
      actual: mismatches,
      expected: 0
    });
  }

  return {
    passed,
    score,
    summary: passed
      ? `✅ Checkerboard is ${score}% correct — ${mismatches === 0 ? 'Perfect!' : 'Close enough!'}`
      : `❌ ${mismatches} pixels are wrong (${mismatchPercent.toFixed(1)}% error rate)`,
    details,
    highlights
  };
}

export { validateCheckerboard };
