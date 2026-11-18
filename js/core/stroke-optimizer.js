(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.StrokeOptimizer = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function distanceSquared(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    return dx * dx + dy * dy;
  }

  function flatDistanceSquared(coords, pointIndexA, xB, yB) {
    const offset = pointIndexA * 2;
    const dx = xB - coords[offset];
    const dy = yB - coords[offset + 1];
    return dx * dx + dy * dy;
  }

  function pointThresholdWorld(scale, minCssPixels, maxWorldDistance) {
    const safeScale = Number.isFinite(scale) && Math.abs(scale) > 1e-9 ? Math.abs(scale) : 1;
    const cssThreshold = Math.max(0, Number(minCssPixels) || 0) / safeScale;
    const worldCap = Number.isFinite(maxWorldDistance) && maxWorldDistance > 0
      ? maxWorldDistance
      : Infinity;
    return Math.min(cssThreshold, worldCap);
  }

  function shouldAcceptPoint(lastPoint, nextPoint, scale, minCssPixels, maxWorldDistance) {
    if (!lastPoint) return true;
    const worldThreshold = pointThresholdWorld(scale, minCssPixels, maxWorldDistance);
    return distanceSquared(lastPoint, nextPoint) >= worldThreshold * worldThreshold;
  }

  function shouldAcceptFlatPoint(coords, x, y, scale, minCssPixels, maxWorldDistance) {
    if (!Array.isArray(coords) || coords.length < 2) return true;
    const worldThreshold = pointThresholdWorld(scale, minCssPixels, maxWorldDistance);
    const dx = x - coords[coords.length - 2];
    const dy = y - coords[coords.length - 1];
    return dx * dx + dy * dy >= worldThreshold * worldThreshold;
  }

  function pointToSegmentDistanceSquared(point, start, end) {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const lengthSquared = dx * dx + dy * dy;

    if (lengthSquared <= 1e-20) return distanceSquared(point, start);

    let t = ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;

    const closestX = start.x + t * dx;
    const closestY = start.y + t * dy;
    const ox = point.x - closestX;
    const oy = point.y - closestY;
    return ox * ox + oy * oy;
  }

  function flatPointToSegmentDistanceSquared(coords, pointIndex, startIndex, endIndex) {
    const p = pointIndex * 2;
    const s = startIndex * 2;
    const e = endIndex * 2;
    const startX = coords[s];
    const startY = coords[s + 1];
    const dx = coords[e] - startX;
    const dy = coords[e + 1] - startY;
    const lengthSquared = dx * dx + dy * dy;

    if (lengthSquared <= 1e-20) {
      const ox = coords[p] - startX;
      const oy = coords[p + 1] - startY;
      return ox * ox + oy * oy;
    }

    let t = ((coords[p] - startX) * dx + (coords[p + 1] - startY) * dy) / lengthSquared;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;

    const ox = coords[p] - (startX + t * dx);
    const oy = coords[p + 1] - (startY + t * dy);
    return ox * ox + oy * oy;
  }

  // Iterative Ramer-Douglas-Peucker simplification. Using an explicit stack
  // avoids recursion-depth failures on very large strokes.
  function simplifyRDP(points, tolerance) {
    if (!Array.isArray(points) || points.length <= 2) {
      return Array.isArray(points) ? points.slice() : [];
    }

    const tol = Math.max(0, Number(tolerance) || 0);
    if (tol === 0) return points.slice();

    const toleranceSquared = tol * tol;
    const keep = new Uint8Array(points.length);
    keep[0] = 1;
    keep[points.length - 1] = 1;

    const stack = [[0, points.length - 1]];
    while (stack.length > 0) {
      const [startIndex, endIndex] = stack.pop();
      const start = points[startIndex];
      const end = points[endIndex];
      let farthestIndex = -1;
      let farthestDistanceSquared = toleranceSquared;

      for (let i = startIndex + 1; i < endIndex; i++) {
        const d2 = pointToSegmentDistanceSquared(points[i], start, end);
        if (d2 > farthestDistanceSquared) {
          farthestDistanceSquared = d2;
          farthestIndex = i;
        }
      }

      if (farthestIndex !== -1) {
        keep[farthestIndex] = 1;
        stack.push([startIndex, farthestIndex], [farthestIndex, endIndex]);
      }
    }

    const simplified = [];
    for (let i = 0; i < points.length; i++) {
      if (keep[i]) simplified.push(points[i]);
    }
    return simplified;
  }

  function simplifyRDPFlat(coords, tolerance) {
    if (!Array.isArray(coords) || coords.length % 2 !== 0) return [];
    const pointCount = coords.length / 2;
    if (pointCount <= 2) return coords.slice();

    const tol = Math.max(0, Number(tolerance) || 0);
    if (tol === 0) return coords.slice();

    const toleranceSquared = tol * tol;
    const keep = new Uint8Array(pointCount);
    keep[0] = 1;
    keep[pointCount - 1] = 1;
    const stack = [[0, pointCount - 1]];

    while (stack.length > 0) {
      const [startIndex, endIndex] = stack.pop();
      let farthestIndex = -1;
      let farthestDistanceSquared = toleranceSquared;
      for (let i = startIndex + 1; i < endIndex; i++) {
        const d2 = flatPointToSegmentDistanceSquared(coords, i, startIndex, endIndex);
        if (d2 > farthestDistanceSquared) {
          farthestDistanceSquared = d2;
          farthestIndex = i;
        }
      }
      if (farthestIndex !== -1) {
        keep[farthestIndex] = 1;
        stack.push([startIndex, farthestIndex], [farthestIndex, endIndex]);
      }
    }

    const out = [];
    for (let i = 0; i < pointCount; i++) {
      if (keep[i]) out.push(coords[i * 2], coords[i * 2 + 1]);
    }
    return out;
  }

  // Same as simplifyRDPFlat, but for a stroke with one width per point. A point is also kept when the width a straight
  // run between its neighbours would give it (a straight ramp over the point index) is off by more than widthTolerance,
  // so the thick and thin parts of a stroke survive simplification. Returns { coords, widths }.
  function simplifyRDPFlatWithWidths(coords, widths, tolerance, widthTolerance) {
    if (!Array.isArray(coords) || coords.length % 2 !== 0 || !Array.isArray(widths) || widths.length !== coords.length / 2) {
      return { coords: Array.isArray(coords) ? coords.slice() : [], widths: Array.isArray(widths) ? widths.slice() : [] };
    }
    const pointCount = coords.length / 2;
    const tol = Math.max(0, Number(tolerance) || 0);
    const widthTol = Math.max(0, Number(widthTolerance) || 0);
    if (pointCount <= 2 || tol === 0 || widthTol === 0) return { coords: coords.slice(), widths: widths.slice() };

    const toleranceSquared = tol * tol;
    const widthToleranceSquared = widthTol * widthTol;
    const keep = new Uint8Array(pointCount);
    keep[0] = 1;
    keep[pointCount - 1] = 1;
    const stack = [[0, pointCount - 1]];

    while (stack.length > 0) {
      const [startIndex, endIndex] = stack.pop();
      const span = endIndex - startIndex;
      let farthestIndex = -1;
      let farthestScore = 1; // a score above 1 means the point is outside the position or the width tolerance
      for (let i = startIndex + 1; i < endIndex; i++) {
        const d2 = flatPointToSegmentDistanceSquared(coords, i, startIndex, endIndex);
        const t = (i - startIndex) / span;
        const dw = widths[i] - (widths[startIndex] + (widths[endIndex] - widths[startIndex]) * t);
        const score = Math.max(d2 / toleranceSquared, (dw * dw) / widthToleranceSquared);
        if (score > farthestScore) {
          farthestScore = score;
          farthestIndex = i;
        }
      }
      if (farthestIndex !== -1) {
        keep[farthestIndex] = 1;
        stack.push([startIndex, farthestIndex], [farthestIndex, endIndex]);
      }
    }

    const outCoords = [];
    const outWidths = [];
    for (let i = 0; i < pointCount; i++) {
      if (keep[i]) {
        outCoords.push(coords[i * 2], coords[i * 2 + 1]);
        outWidths.push(widths[i]);
      }
    }
    return { coords: outCoords, widths: outWidths };
  }

  // Evens out a variable-width stroke (one width per point) after it is drawn. Each point becomes a weighted average of the points within
  // a radius along the line (triangular weights, nearer points count more): the path over pathRadius, the widths over widthRadius (both
  // in world units). The radius shrinks to 0 toward each end, so the first and last point do not move. Returns new arrays
  // { coords, widths }; the inputs are not changed and the number of points stays the same.
  function smoothVariableStroke(coords, widths, pathRadius, widthRadius) {
    if (!Array.isArray(coords) || coords.length % 2 !== 0 || !Array.isArray(widths) || widths.length !== coords.length / 2) {
      return { coords: Array.isArray(coords) ? coords.slice() : [], widths: Array.isArray(widths) ? widths.slice() : [] };
    }
    const n = coords.length / 2;
    const outCoords = coords.slice();
    const outWidths = widths.slice();
    if (n < 3) return { coords: outCoords, widths: outWidths };
    const pr = Math.max(0, Number(pathRadius) || 0);
    const wr = Math.max(0, Number(widthRadius) || 0);
    const along = new Float64Array(n);
    for (let i = 1; i < n; i++) {
      along[i] = along[i - 1] + Math.hypot(coords[i * 2] - coords[i * 2 - 2], coords[i * 2 + 1] - coords[i * 2 - 1]);
    }
    const total = along[n - 1];
    for (let i = 1; i < n - 1; i++) {
      const edge = Math.min(along[i], total - along[i]);
      const rp = Math.min(pr, edge);
      if (rp > 0) {
        let sx = 0;
        let sy = 0;
        let sw = 0;
        for (let j = i; j >= 0 && along[i] - along[j] < rp; j--) {
          const w = 1 - (along[i] - along[j]) / rp;
          sx += coords[j * 2] * w;
          sy += coords[j * 2 + 1] * w;
          sw += w;
        }
        for (let j = i + 1; j < n && along[j] - along[i] < rp; j++) {
          const w = 1 - (along[j] - along[i]) / rp;
          sx += coords[j * 2] * w;
          sy += coords[j * 2 + 1] * w;
          sw += w;
        }
        outCoords[i * 2] = sx / sw;
        outCoords[i * 2 + 1] = sy / sw;
      }
      const rw = Math.min(wr, edge);
      if (rw > 0) {
        let sv = 0;
        let sw = 0;
        for (let j = i; j >= 0 && along[i] - along[j] < rw; j--) {
          const w = 1 - (along[i] - along[j]) / rw;
          sv += widths[j] * w;
          sw += w;
        }
        for (let j = i + 1; j < n && along[j] - along[i] < rw; j++) {
          const w = 1 - (along[j] - along[i]) / rw;
          sv += widths[j] * w;
          sw += w;
        }
        outWidths[i] = Math.round((sv / sw) * 100) / 100;
      }
    }
    return { coords: outCoords, widths: outWidths };
  }

  return {
    distanceSquared,
    flatDistanceSquared,
    shouldAcceptPoint,
    shouldAcceptFlatPoint,
    simplifyRDP,
    simplifyRDPFlat,
    simplifyRDPFlatWithWidths,
    smoothVariableStroke
  };
});
