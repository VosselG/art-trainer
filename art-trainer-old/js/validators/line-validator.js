/**
 * line-validator.js — Validates straight, parallel, and diagonal lines.
 */

/**
 * Normalize and filter strokes for validation.
 */
function getStrokeComponents(strokes) {
  return strokes
    .map(s => Array.isArray(s) ? { pixels: s, isEraser: false } : s)
    .filter(s => !s.isEraser)
    .map(s => s.pixels);
}

/**
 * Validate Straight Horizontal Lines.
 * Each line must be at least 10% of the canvas resolution wide.
 */
function validateStraightLines(pixelGrid, strokes, settings, resolution) {
  const minLength = Math.max(2, Math.floor(resolution * 0.1));
  const tolerance = settings.tolerance || 0;
  const requiredCount = settings.requiredCount || 20;

  const components = getStrokeComponents(strokes);
  if (components.length === 0) {
    return {
      passed: false,
      score: 0,
      summary: 'No drawing detected. Draw on the canvas!',
      details: [],
      highlights: []
    };
  }
  const details = [];
  const highlights = [];
  let validCount = 0;

  // Check each component as a bounding box
  for (const comp of components) {
    const xs = comp.map(p => p.x);
    const ys = comp.map(p => p.y);
    const width = Math.max(...xs) - Math.min(...xs) + 1;
    const height = Math.max(...ys) - Math.min(...ys) + 1;
    const midY = Math.round((Math.max(...ys) + Math.min(...ys)) / 2);

    const isHorizontal = height <= 1 + tolerance;
    const isLongEnough = width >= minLength;

    if (isLongEnough && isHorizontal) {
      details.push({
        index: details.length,
        status: 'valid',
        row: midY,
        actual: width,
        expected: `>= ${minLength}`,
        reason: null
      });
      validCount++;
    } else {
      let reason = '';
      if (!isHorizontal) {
        reason = `too wavy (height is ${height}px, allowed ${1 + tolerance}px)`;
      } else if (!isLongEnough) {
        reason = `too short (${width}px, need >= ${minLength}px)`;
      }
      details.push({
        index: details.length,
        status: 'invalid',
        row: midY,
        actual: width,
        expected: `>= ${minLength}`,
        reason
      });
      for (const p of comp) {
        highlights.push({ x: p.x, y: p.y, type: 'error' });
      }
    }
  }

  // Check against required count
  const threshold = settings.strictMode !== false ? requiredCount : Math.ceil(requiredCount * 0.8);
  const passed = validCount >= threshold;
  const score = components.length === 0 ? 0 : Math.round((validCount / requiredCount) * 100);

  return {
    passed,
    score: Math.min(score, 100),
    summary: passed
      ? `✅ ${validCount}/${requiredCount} lines valid — Great job!`
      : `❌ ${validCount}/${requiredCount} lines valid (need ${threshold})`,
    details,
    highlights
  };
}

/**
 * Validate Straight Vertical Lines.
 * Each line must be at least 10% of the canvas resolution high.
 */
function validateVerticalLines(pixelGrid, strokes, settings, resolution) {
  const minLength = Math.max(2, Math.floor(resolution * 0.1));
  const tolerance = settings.tolerance || 0;
  const requiredCount = settings.requiredCount || 20;

  const components = getStrokeComponents(strokes);
  if (components.length === 0) {
    return {
      passed: false,
      score: 0,
      summary: 'No drawing detected. Draw on the canvas!',
      details: [],
      highlights: []
    };
  }

  const details = [];
  const highlights = [];
  let validCount = 0;

  // Check each component as a bounding box
  for (const comp of components) {
    const xs = comp.map(p => p.x);
    const ys = comp.map(p => p.y);
    const width = Math.max(...xs) - Math.min(...xs) + 1;
    const height = Math.max(...ys) - Math.min(...ys) + 1;
    const midX = Math.round((Math.max(...xs) + Math.min(...xs)) / 2);

    const isVertical = width <= 1 + tolerance;
    const isLongEnough = height >= minLength;

    if (isLongEnough && isVertical) {
      details.push({
        index: details.length,
        status: 'valid',
        row: midX,
        actual: height,
        expected: `>= ${minLength}`,
        reason: null
      });
      validCount++;
    } else {
      let reason = '';
      if (!isVertical) {
        reason = `too wavy (width is ${width}px, allowed ${1 + tolerance}px)`;
      } else if (!isLongEnough) {
        reason = `too short (${height}px, need >= ${minLength}px)`;
      }
      details.push({
        index: details.length,
        status: 'invalid',
        row: midX,
        actual: height,
        expected: `>= ${minLength}`,
        reason
      });
      for (const p of comp) {
        highlights.push({ x: p.x, y: p.y, type: 'error' });
      }
    }
  }

  const threshold = settings.strictMode !== false ? requiredCount : Math.ceil(requiredCount * 0.8);
  const passed = validCount >= threshold;
  const score = components.length === 0 ? 0 : Math.round((validCount / requiredCount) * 100);

  return {
    passed,
    score: Math.min(score, 100),
    summary: passed
      ? `✅ ${validCount}/${requiredCount} vertical lines valid!`
      : `❌ ${validCount}/${requiredCount} vertical lines valid (need ${threshold})`,
    details,
    highlights
  };
}

/**
 * Validate Parallel Lines.
 * Lines must be evenly spaced (equal vertical distance) and at least 10% of resolution in length.
 */
function validateParallelLines(pixelGrid, strokes, settings, resolution) {
  const minLength = Math.max(2, Math.floor(resolution * 0.1));
  const tolerance = settings.tolerance ?? 1;
  const requiredCount = settings.requiredCount || 10;

  const components = getStrokeComponents(strokes);
  if (components.length === 0) {
    return {
      passed: false, score: 0,
      summary: 'No drawing detected. Draw on the canvas!',
      details: [], highlights: []
    };
  }
  const details = [];
  const highlights = [];

  // First validate individual lines
  const validLines = [];
  for (const comp of components) {
    const xs = comp.map(p => p.x);
    const ys = comp.map(p => p.y);
    const width = Math.max(...xs) - Math.min(...xs) + 1;
    const height = Math.max(...ys) - Math.min(...ys) + 1;
    const midY = (Math.max(...ys) + Math.min(...ys)) / 2;

    const lengthOk = width >= minLength;
    const isHorizontal = height <= 1 + tolerance;

    if (lengthOk && isHorizontal) {
      validLines.push({ y: midY, comp });
    } else {
      for (const p of comp) {
        highlights.push({ x: p.x, y: p.y, type: 'error' });
      }
    }
  }

  if (validLines.length < 2) {
    return {
      passed: false,
      score: Math.round((validLines.length / requiredCount) * 100),
      summary: `❌ Need at least 2 valid lines to check spacing. Found ${validLines.length}.`,
      details: [{ index: 0, status: 'invalid', reason: 'Not enough lines' }],
      highlights
    };
  }

  // Sort by Y position
  validLines.sort((a, b) => a.y - b.y);

  // Calculate spacings
  const spacings = [];
  for (let i = 1; i < validLines.length; i++) {
    spacings.push(validLines[i].y - validLines[i - 1].y);
  }

  // Check if spacings are consistent
  const avgSpacing = spacings.reduce((a, b) => a + b, 0) / spacings.length;
  
  if (avgSpacing <= 2) {
    return {
      passed: false,
      score: 0,
      summary: `❌ Lines are overlapping! Space them out evenly.`,
      details: [{ index: 0, status: 'invalid', reason: `Spacing is ${avgSpacing.toFixed(1)}px (need > 2px)` }],
      highlights
    };
  }
  let spacingValid = true;
  for (let i = 0; i < spacings.length; i++) {
    if (Math.abs(spacings[i] - avgSpacing) > tolerance) {
      spacingValid = false;
      details.push({
        index: i,
        status: 'invalid',
        reason: `Spacing between line ${i + 1} and ${i + 2}: ${spacings[i]}px (avg: ${avgSpacing.toFixed(1)}px)`,
        actual: spacings[i],
        expected: Math.round(avgSpacing)
      });
    } else {
      details.push({
        index: i,
        status: 'valid',
        actual: spacings[i],
        expected: Math.round(avgSpacing),
        reason: null
      });
    }
  }

  const countValid = validLines.length >= requiredCount;
  const passed = countValid && spacingValid;
  const score = Math.round((validLines.length / requiredCount) * (spacingValid ? 100 : 50));

  return {
    passed,
    score: Math.min(score, 100),
    summary: passed
      ? `✅ ${validLines.length} evenly spaced lines — Perfect!`
      : `❌ ${validLines.length}/${requiredCount} lines, spacing ${spacingValid ? 'OK' : 'uneven'}`,
    details,
    highlights
  };
}

/**
 * Validate Diagonal Lines (45°).
 * Uses connected component analysis and slope checking.
 */
function validateDiagonalLines(pixelGrid, strokes, settings, resolution) {
  const tolerance = settings.tolerance ?? 1;
  const requiredCount = settings.requiredCount || 10;
  const minLength = Math.max(2, Math.floor(resolution * 0.1));

  const components = getStrokeComponents(strokes);
  if (components.length === 0) {
    return {
      passed: false, score: 0,
      summary: 'No drawing detected. Draw on the canvas!',
      details: [], highlights: []
    };
  }

  const details = [];
  const highlights = [];
  let validCount = 0;

  for (let i = 0; i < components.length; i++) {
    const comp = components[i];
    
    // Linear regression to find slope
    const n = comp.length;
    let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
    for (const p of comp) {
      sumX += p.x;
      sumY += p.y;
      sumXY += p.x * p.y;
      sumXX += p.x * p.x;
    }
    const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
    
    // Check bounding box for length
    const xs = comp.map(p => p.x);
    const ys = comp.map(p => p.y);
    const width = Math.max(...xs) - Math.min(...xs) + 1;
    const height = Math.max(...ys) - Math.min(...ys) + 1;
    const diagLength = Math.max(width, height);

    const slopeOk = Math.abs(Math.abs(slope) - 1.0) <= tolerance * 0.15;
    const lengthOk = diagLength >= minLength;

    if (slopeOk && lengthOk) {
      validCount++;
      details.push({ index: i, status: 'valid', actual: slope.toFixed(2), expected: '1.0', reason: null });
    } else {
      let reason = '';
      if (!slopeOk) reason = `slope is ${slope.toFixed(2)} (need ~1.0)`;
      if (!lengthOk) reason += `${reason ? ', ' : ''}too short (${diagLength}px, need >= ${minLength}px)`;
      details.push({ index: i, status: 'invalid', actual: slope.toFixed(2), expected: '1.0', reason });
      for (const p of comp) {
        highlights.push({ x: p.x, y: p.y, type: 'error' });
      }
    }
  }

  const threshold = settings.strictMode !== false ? requiredCount : Math.ceil(requiredCount * 0.8);
  const passed = validCount >= threshold;
  const score = components.length === 0 ? 0 : Math.round((validCount / requiredCount) * 100);

  return {
    passed,
    score: Math.min(score, 100),
    summary: passed
      ? `✅ ${validCount}/${requiredCount} diagonal lines valid!`
      : `❌ ${validCount}/${requiredCount} diagonal lines valid (need ${threshold})`,
    details,
    highlights
  };
}

export { validateStraightLines, validateVerticalLines, validateParallelLines, validateDiagonalLines };
