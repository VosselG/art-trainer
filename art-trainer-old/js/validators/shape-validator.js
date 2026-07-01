/**
 * shape-validator.js — Validates rectangles and centered crosses.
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
 * Flood-fill to find a connected component (4-connectivity for shapes).
 */
function floodFill4(pixelGrid, startX, startY, resolution, visited) {
  const component = [];
  const stack = [{ x: startX, y: startY }];
  const dirs = [{ dx: 0, dy: -1 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }, { dx: 1, dy: 0 }];
  while (stack.length > 0) {
    const { x, y } = stack.pop();
    if (x < 0 || x >= resolution || y < 0 || y >= resolution) continue;
    if (visited[y][x] || pixelGrid[y][x] !== 1) continue;
    visited[y][x] = true;
    component.push({ x, y });
    for (const d of dirs) {
      stack.push({ x: x + d.dx, y: y + d.dy });
    }
  }
  return component;
}

/**
 * Find all connected components in the grid.
 */
function findComponents(pixelGrid, resolution) {
  const visited = Array.from({ length: resolution }, () => Array(resolution).fill(false));
  const components = [];
  for (let y = 0; y < resolution; y++) {
    for (let x = 0; x < resolution; x++) {
      if (pixelGrid[y][x] === 1 && !visited[y][x]) {
        const comp = floodFill4(pixelGrid, x, y, resolution, visited);
        if (comp.length > 0) components.push(comp);
      }
    }
  }
  return components;
}

/**
 * Check if a component forms a valid rectangle outline.
 */
function isRectangleOutline(component, targetWidth, targetHeight, tolerance) {
  const xs = component.map(p => p.x);
  const ys = component.map(p => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const width = maxX - minX + 1;
  const height = maxY - minY + 1;

  // Check dimensions
  const wOk = Math.abs(width - targetWidth) <= tolerance;
  const hOk = Math.abs(height - targetHeight) <= tolerance;
  if (!wOk || !hOk) {
    return { valid: false, reason: `size ${width}×${height}, need ${targetWidth}×${targetHeight}` };
  }

  // Check that every pixel lies on an edge
  const pixelSet = new Set(component.map(p => `${p.x},${p.y}`));
  let edgePixelCount = 0;
  let strayPixels = 0;

  for (const p of component) {
    const onTop = p.y === minY;
    const onBottom = p.y === maxY;
    const onLeft = p.x === minX;
    const onRight = p.x === maxX;
    if (onTop || onBottom || onLeft || onRight) {
      edgePixelCount++;
    } else {
      strayPixels++;
    }
  }

  if (strayPixels > tolerance) {
    return { valid: false, reason: `${strayPixels} interior pixels found (should be outline only)` };
  }

  // Check for gaps on edges
  for (let x = minX; x <= maxX; x++) {
    if (!pixelSet.has(`${x},${minY}`)) return { valid: false, reason: 'gap on top edge' };
    if (!pixelSet.has(`${x},${maxY}`)) return { valid: false, reason: 'gap on bottom edge' };
  }
  for (let y = minY; y <= maxY; y++) {
    if (!pixelSet.has(`${minX},${y}`)) return { valid: false, reason: 'gap on left edge' };
    if (!pixelSet.has(`${maxX},${y}`)) return { valid: false, reason: 'gap on right edge' };
  }

  return { valid: true, reason: null };
}

/**
 * Validate Rectangles challenge.
 */
function validateRectangles(pixelGrid, strokes, settings, resolution) {
  const tolerance = settings.tolerance ?? 1;
  const requiredCount = settings.requiredCount || 5;
  const targetSize = Math.floor(resolution / 4);

  if (countFilled(pixelGrid, resolution) === 0) {
    return { passed: false, score: 0, summary: 'No drawing detected. Draw on the canvas before submitting!', details: [], highlights: [] };
  }

  const components = findComponents(pixelGrid, resolution);
  const details = [];
  const highlights = [];
  let validCount = 0;

  for (let i = 0; i < components.length; i++) {
    const comp = components[i];
    const result = isRectangleOutline(comp, targetSize, targetSize, tolerance);
    if (result.valid) {
      validCount++;
      details.push({ index: i, status: 'valid', reason: null });
    } else {
      details.push({ index: i, status: 'invalid', reason: result.reason });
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
      ? `✅ ${validCount}/${requiredCount} valid rectangles!`
      : `❌ ${validCount}/${requiredCount} rectangles valid (need ${threshold})`,
    details,
    highlights
  };
}

/**
 * Validate Centered Cross challenge.
 * A cross (+) centered on the canvas with arms of length resolution/2.
 */
function validateCenteredCross(pixelGrid, strokes, settings, resolution) {
  const tolerance = settings.tolerance ?? 0;
  const armLength = Math.floor(resolution / 2);
  const centerX = Math.floor(resolution / 2);
  const centerY = Math.floor(resolution / 2);

  if (countFilled(pixelGrid, resolution) === 0) {
    return { passed: false, score: 0, summary: 'No drawing detected. Draw on the canvas before submitting!', details: [], highlights: [] };
  }

  const details = [];
  const highlights = [];

  // Expected cross pixels
  const expectedPixels = new Set();
  const halfArm = Math.floor(armLength / 2);

  // Horizontal arm
  for (let x = centerX - halfArm; x <= centerX + halfArm; x++) {
    if (x >= 0 && x < resolution) expectedPixels.add(`${x},${centerY}`);
  }
  // Vertical arm
  for (let y = centerY - halfArm; y <= centerY + halfArm; y++) {
    if (y >= 0 && y < resolution) expectedPixels.add(`${centerX},${y}`);
  }

  // Check for missing pixels (false negatives)
  let missingCount = 0;
  for (const key of expectedPixels) {
    const [x, y] = key.split(',').map(Number);
    if (pixelGrid[y][x] !== 1) {
      missingCount++;
      if (missingCount <= tolerance * 2 + 2) continue; // Within tolerance
      highlights.push({ x, y, type: 'missing' });
    }
  }

  // Check for stray pixels (false positives)
  let strayCount = 0;
  for (let y = 0; y < resolution; y++) {
    for (let x = 0; x < resolution; x++) {
      if (pixelGrid[y][x] === 1 && !expectedPixels.has(`${x},${y}`)) {
        // Check if within tolerance distance of expected
        const nearExpected = [...expectedPixels].some(key => {
          const [ex, ey] = key.split(',').map(Number);
          return Math.abs(x - ex) <= tolerance && Math.abs(y - ey) <= tolerance;
        });
        if (!nearExpected) {
          strayCount++;
          highlights.push({ x, y, type: 'error' });
        }
      }
    }
  }

  if (missingCount > 0) {
    details.push({ index: 0, status: missingCount <= tolerance * 3 ? 'valid' : 'invalid', reason: `${missingCount} pixels missing from cross` });
  }
  if (strayCount > 0) {
    details.push({ index: 1, status: strayCount <= tolerance * 3 ? 'valid' : 'invalid', reason: `${strayCount} stray pixels outside cross` });
  }

  const totalExpected = expectedPixels.size;
  const matchedPixels = totalExpected - missingCount;
  const score = Math.round((matchedPixels / totalExpected) * 100);
  const passed = missingCount <= tolerance * 3 && strayCount <= tolerance * 3;

  if (missingCount === 0 && strayCount === 0) {
    details.push({ index: 0, status: 'valid', reason: 'Perfect cross!' });
  }

  return {
    passed,
    score: Math.min(Math.max(score, 0), 100),
    summary: passed
      ? `✅ Centered cross is correct!`
      : `❌ Cross has issues: ${missingCount} missing, ${strayCount} stray pixels`,
    details,
    highlights
  };
}

/**
 * Validate Perfect Circles.
 * Checks if strokes form a circle by computing the bounding box center,
 * average radius, and verifying all pixels are roughly equidistant.
 */
function validateCircles(pixelGrid, strokes, settings, resolution) {
  const minRadius = Math.max(2, Math.floor(resolution * 0.15));
  const tolerancePct = (settings.tolerance || 20) / 100;
  const requiredCount = settings.requiredCount || 5;

  const validStrokes = strokes
    .map(s => Array.isArray(s) ? { pixels: s, isEraser: false } : s)
    .filter(s => !s.isEraser)
    .map(s => s.pixels);

  if (validStrokes.length === 0) {
    return { passed: false, score: 0, summary: 'No drawing detected. Draw on the canvas!', details: [], highlights: [] };
  }

  const details = [];
  const highlights = [];
  let validCount = 0;

  for (let i = 0; i < validStrokes.length; i++) {
    const comp = validStrokes[i];
    if (comp.length < 8) {
      details.push({ index: i, status: 'invalid', reason: 'Too small to be a circle' });
      continue;
    }

    const xs = comp.map(p => p.x);
    const ys = comp.map(p => p.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    
    const width = maxX - minX;
    const height = maxY - minY;
    
    if (Math.abs(width - height) > Math.max(width, height) * 0.3) {
      details.push({ index: i, status: 'invalid', reason: 'Not perfectly round (width != height)' });
      comp.forEach(p => highlights.push({ x: p.x, y: p.y, type: 'error' }));
      continue;
    }

    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const r = (width + height) / 4;

    if (r < minRadius) {
      details.push({ index: i, status: 'invalid', reason: `Radius is ${Math.round(r)}px, need >= ${minRadius}px` });
      comp.forEach(p => highlights.push({ x: p.x, y: p.y, type: 'error' }));
      continue;
    }

    const tolerance = Math.max(1, r * tolerancePct);

    let validPixels = 0;
    for (const p of comp) {
      const dist = Math.hypot(p.x - cx, p.y - cy);
      if (Math.abs(dist - r) <= tolerance) {
        validPixels++;
      } else {
        highlights.push({ x: p.x, y: p.y, type: 'error' });
      }
    }

    const expectedPixels = 2 * Math.PI * r;
    const isClosed = comp.length >= expectedPixels * 0.75; 
    const circleValid = (validPixels / comp.length >= 0.8) && isClosed;

    if (circleValid) {
      validCount++;
      details.push({ index: i, status: 'valid', reason: `Perfect circle! (r=${Math.round(r)}px)` });
    } else {
      details.push({ index: i, status: 'invalid', reason: isClosed ? 'Too wobbly' : 'Not a closed loop' });
      if (!isClosed && validPixels / comp.length >= 0.8) {
        comp.forEach(p => highlights.push({ x: p.x, y: p.y, type: 'error' }));
      }
    }
  }

  const threshold = settings.strictMode !== false ? requiredCount : Math.ceil(requiredCount * 0.8);
  const passed = validCount >= threshold;
  const score = validStrokes.length === 0 ? 0 : Math.round((validCount / requiredCount) * 100);

  return {
    passed,
    score: Math.min(score, 100),
    summary: passed
      ? `✅ ${validCount}/${requiredCount} perfect circles!`
      : `❌ ${validCount}/${requiredCount} circles valid (need ${threshold})`,
    details,
    highlights
  };
}

export { validateRectangles, validateCenteredCross, validateCircles };
