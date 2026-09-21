(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.CornerAnalysis = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const ANGLE_BUCKETS = Object.freeze([
    '0-30',
    '30-60',
    '60-90',
    '90-120',
    '120-150',
    '150-180'
  ]);

  const DEFAULT_OPTIONS = Object.freeze({
    simplifyToleranceCssPx: 2.75,
    pruneStraightAngleDeg: 172,
    minSegmentCssPx: 12,
    minInteriorAngleDeg: 15,
    maxInteriorAngleDeg: 175,
    maxStraightnessRatio: 1.08,
    mergeSpacingCssPx: 14,
    curveSweepDropMinCorners: 2,
    curveSweepMaxTurnMagnitudeDeg: 30,
    lineFitWindowCssPx: 48,
    maxLinePathRatio: 1.045,
    maxLineRmsDeviationCssPx: 1.75,
    maxLineRmsDeviationRatio: 0.035,
    maxLineDeviationCssPx: 3.5,
    maxLineDeviationRatio: 0.07,
    maxLineDirectionDriftDeg: 11
  });

  function freshAngleBins() {
    return {
      '0-30': 0,
      '30-60': 0,
      '60-90': 0,
      '90-120': 0,
      '120-150': 0,
      '150-180': 0
    };
  }

  function cloneAngleBins(source) {
    const out = freshAngleBins();
    if (!source || typeof source !== 'object') return out;
    for (const key of ANGLE_BUCKETS) {
      const value = source[key];
      out[key] = Number.isInteger(value) && value >= 0 ? value : 0;
    }
    return out;
  }

  function bucketAngle(angleDeg) {
    const angle = Number(angleDeg);
    if (!Number.isFinite(angle) || angle < 0) return '0-30';
    if (angle < 30) return '0-30';
    if (angle < 60) return '30-60';
    if (angle < 90) return '60-90';
    if (angle < 120) return '90-120';
    if (angle < 150) return '120-150';
    return '150-180';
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

  function simplifyRDPIndices(coords, tolerance) {
    if (!Array.isArray(coords) || coords.length % 2 !== 0) return [];
    const pointCount = coords.length / 2;
    if (pointCount === 0) return [];
    if (pointCount <= 2) return pointCount === 1 ? [0] : [0, 1];

    const tol = Math.max(0, Number(tolerance) || 0);
    if (tol === 0) {
      const all = new Array(pointCount);
      for (let i = 0; i < pointCount; i++) all[i] = i;
      return all;
    }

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
      if (keep[i]) out.push(i);
    }
    return out;
  }

  function segmentLength(coords, indexA, indexB) {
    if (indexA === indexB) return 0;
    const a = indexA * 2;
    const b = indexB * 2;
    return Math.hypot(coords[b] - coords[a], coords[b + 1] - coords[a + 1]);
  }

  function subpathLength(coords, startIndex, endIndex) {
    const dir = endIndex >= startIndex ? 1 : -1;
    let total = 0;
    for (let i = startIndex; i !== endIndex; i += dir) {
      total += segmentLength(coords, i, i + dir);
    }
    return total;
  }

  function findWindowIndex(coords, cornerIndex, direction, targetDistance) {
    const pointCount = coords.length / 2;
    const dir = direction < 0 ? -1 : 1;
    let index = cornerIndex;
    let distance = 0;
    while (true) {
      const next = index + dir;
      if (next < 0 || next >= pointCount) break;
      distance += segmentLength(coords, index, next);
      index = next;
      if (distance >= targetDistance) break;
    }
    return { index, distance };
  }

  function angleBetweenVectorsDeg(ax, ay, bx, by) {
    const lenA = Math.hypot(ax, ay);
    const lenB = Math.hypot(bx, by);
    if (lenA <= 1e-9 || lenB <= 1e-9) return 180;
    let cosine = (ax * bx + ay * by) / (lenA * lenB);
    if (cosine > 1) cosine = 1;
    else if (cosine < -1) cosine = -1;
    return Math.acos(cosine) * 180 / Math.PI;
  }

  function lineFitStats(coords, startIndex, endIndex) {
    const dir = endIndex >= startIndex ? 1 : -1;
    const indices = [];
    for (let i = startIndex; ; i += dir) {
      indices.push(i);
      if (i === endIndex) break;
    }
    if (indices.length < 2) return null;

    let meanX = 0;
    let meanY = 0;
    for (const index of indices) {
      meanX += coords[index * 2];
      meanY += coords[index * 2 + 1];
    }
    meanX /= indices.length;
    meanY /= indices.length;

    let sxx = 0;
    let syy = 0;
    let sxy = 0;
    for (const index of indices) {
      const dx = coords[index * 2] - meanX;
      const dy = coords[index * 2 + 1] - meanY;
      sxx += dx * dx;
      syy += dy * dy;
      sxy += dx * dy;
    }
    sxx /= indices.length;
    syy /= indices.length;
    sxy /= indices.length;

    const trace = sxx + syy;
    const determinant = sxx * syy - sxy * sxy;
    const discriminant = Math.sqrt(Math.max(0, trace * trace * 0.25 - determinant));
    const lambdaMax = Math.max(0, trace * 0.5 + discriminant);
    let axisX = 1;
    let axisY = 0;
    if (Math.abs(sxy) > 1e-12 || Math.abs(lambdaMax - sxx) > 1e-12) {
      axisX = sxy;
      axisY = lambdaMax - sxx;
      const axisLen = Math.hypot(axisX, axisY);
      if (axisLen > 1e-12) {
        axisX /= axisLen;
        axisY /= axisLen;
      } else {
        axisX = 1;
        axisY = 0;
      }
    } else if (syy > sxx) {
      axisX = 0;
      axisY = 1;
    }

    const normalX = -axisY;
    const normalY = axisX;
    let sumPerpSquared = 0;
    let maxDeviation = 0;
    let minProjection = Infinity;
    let maxProjection = -Infinity;
    for (const index of indices) {
      const dx = coords[index * 2] - meanX;
      const dy = coords[index * 2 + 1] - meanY;
      const projection = dx * axisX + dy * axisY;
      const deviation = Math.abs(dx * normalX + dy * normalY);
      sumPerpSquared += deviation * deviation;
      if (deviation > maxDeviation) maxDeviation = deviation;
      if (projection < minProjection) minProjection = projection;
      if (projection > maxProjection) maxProjection = projection;
    }

    const firstIndex = indices[0];
    const lastIndex = indices[indices.length - 1];
    const chord = segmentLength(coords, firstIndex, lastIndex);
    const path = subpathLength(coords, firstIndex, lastIndex);
    const span = Math.max(chord, maxProjection - minProjection);
    const rmsDeviation = Math.sqrt(sumPerpSquared / indices.length);

    const halfwayTarget = path * 0.5;
    let walked = 0;
    let midpointIndex = firstIndex;
    for (let i = 0; i < indices.length - 1; i++) {
      const a = indices[i];
      const b = indices[i + 1];
      const seg = segmentLength(coords, a, b);
      if (walked + seg >= halfwayTarget) {
        midpointIndex = b;
        break;
      }
      walked += seg;
      midpointIndex = b;
    }
    if (midpointIndex === firstIndex && indices.length > 1) midpointIndex = indices[1];
    if (midpointIndex === lastIndex && indices.length > 2) midpointIndex = indices[indices.length - 2];

    const f = firstIndex * 2;
    const m = midpointIndex * 2;
    const l = lastIndex * 2;
    const driftDeg = indices.length <= 2 ? 0 : angleBetweenVectorsDeg(
      coords[m] - coords[f],
      coords[m + 1] - coords[f + 1],
      coords[l] - coords[m],
      coords[l + 1] - coords[m + 1]
    );

    return {
      chord,
      path,
      span,
      pathRatio: chord > 1e-9 ? path / chord : Infinity,
      rmsDeviation,
      maxDeviation,
      driftDeg
    };
  }

  function straightRunPasses(coords, cornerIndex, direction, options) {
    const window = findWindowIndex(coords, cornerIndex, direction, options.lineFitWindowCssPx);
    if (window.index === cornerIndex || window.distance < options.minSegmentCssPx) return false;

    const startIndex = direction < 0 ? window.index : cornerIndex;
    const endIndex = direction < 0 ? cornerIndex : window.index;
    const stats = lineFitStats(coords, startIndex, endIndex);
    if (!stats || stats.chord < options.minSegmentCssPx) return false;
    if (stats.pathRatio > options.maxLinePathRatio) return false;

    const rmsLimit = Math.max(options.maxLineRmsDeviationCssPx, stats.span * options.maxLineRmsDeviationRatio);
    const maxLimit = Math.max(options.maxLineDeviationCssPx, stats.span * options.maxLineDeviationRatio);
    if (stats.rmsDeviation > rmsLimit || stats.maxDeviation > maxLimit) return false;
    if (stats.driftDeg > options.maxLineDirectionDriftDeg) return false;
    return true;
  }

  function interiorAngleDeg(coords, prevIndex, currIndex, nextIndex) {
    const p = prevIndex * 2;
    const c = currIndex * 2;
    const n = nextIndex * 2;
    const ax = coords[p] - coords[c];
    const ay = coords[p + 1] - coords[c + 1];
    const bx = coords[n] - coords[c];
    const by = coords[n + 1] - coords[c + 1];
    const lenA = Math.hypot(ax, ay);
    const lenB = Math.hypot(bx, by);
    if (lenA <= 1e-9 || lenB <= 1e-9) return null;
    let cosTheta = (ax * bx + ay * by) / (lenA * lenB);
    if (cosTheta > 1) cosTheta = 1;
    else if (cosTheta < -1) cosTheta = -1;
    return Math.acos(cosTheta) * 180 / Math.PI;
  }

  function pruneNearStraightVertices(coords, indices, pruneStraightAngleDeg) {
    let current = indices.slice();
    let changed = true;
    while (changed && current.length >= 3) {
      changed = false;
      const next = [current[0]];
      for (let i = 1; i < current.length - 1; i++) {
        const prev = current[i - 1];
        const curr = current[i];
        const nextIndex = current[i + 1];
        const angle = interiorAngleDeg(coords, prev, curr, nextIndex);
        const leftLen = segmentLength(coords, prev, curr);
        const rightLen = segmentLength(coords, curr, nextIndex);
        if (leftLen <= 1e-9 || rightLen <= 1e-9) {
          changed = true;
          continue;
        }
        if (angle !== null && angle >= pruneStraightAngleDeg) {
          changed = true;
          continue;
        }
        next.push(curr);
      }
      next.push(current[current.length - 1]);
      current = next;
    }
    return current;
  }

  function mergeCloseCandidates(coords, candidates, mergeSpacingCssPx) {
    if (!Array.isArray(candidates) || candidates.length <= 1) return candidates ? candidates.slice() : [];

    const groups = [];
    let currentGroup = [candidates[0]];

    for (let i = 1; i < candidates.length; i++) {
      const previous = currentGroup[currentGroup.length - 1];
      const next = candidates[i];
      const spacing = subpathLength(coords, previous.rawIndex, next.rawIndex);
      if (spacing <= mergeSpacingCssPx) currentGroup.push(next);
      else {
        groups.push(currentGroup);
        currentGroup = [next];
      }
    }
    groups.push(currentGroup);

    return groups.map((group) => {
      let best = group[0];
      for (let i = 1; i < group.length; i++) {
        const candidate = group[i];
        if (candidate.turnMagnitudeDeg > best.turnMagnitudeDeg) best = candidate;
      }
      return best;
    });
  }


  function rejectSmoothSweep(corners, options) {
    if (!Array.isArray(corners) || corners.length < options.curveSweepDropMinCorners) return corners ? corners.slice() : [];
    let sign = 0;
    let maxTurnMagnitude = 0;
    for (let i = 0; i < corners.length; i++) {
      const corner = corners[i];
      if (!corner || !Number.isFinite(corner.turnMagnitudeDeg)) return corners.slice();
      if (corner.turnMagnitudeDeg > maxTurnMagnitude) maxTurnMagnitude = corner.turnMagnitudeDeg;
      const s = corner.turnSign || 0;
      if (s === 0) return corners.slice();
      if (sign === 0) sign = s;
      else if (sign !== s) return corners.slice();
    }
    if (maxTurnMagnitude <= options.curveSweepMaxTurnMagnitudeDeg) return [];
    return corners.slice();
  }

  function normalizeOptions(options) {
    const source = options && typeof options === 'object' ? options : {};
    return {
      simplifyToleranceCssPx: Number.isFinite(source.simplifyToleranceCssPx) && source.simplifyToleranceCssPx > 0
        ? source.simplifyToleranceCssPx
        : DEFAULT_OPTIONS.simplifyToleranceCssPx,
      pruneStraightAngleDeg: Number.isFinite(source.pruneStraightAngleDeg)
        ? source.pruneStraightAngleDeg
        : DEFAULT_OPTIONS.pruneStraightAngleDeg,
      minSegmentCssPx: Number.isFinite(source.minSegmentCssPx) && source.minSegmentCssPx > 0
        ? source.minSegmentCssPx
        : DEFAULT_OPTIONS.minSegmentCssPx,
      minInteriorAngleDeg: Number.isFinite(source.minInteriorAngleDeg)
        ? source.minInteriorAngleDeg
        : DEFAULT_OPTIONS.minInteriorAngleDeg,
      maxInteriorAngleDeg: Number.isFinite(source.maxInteriorAngleDeg)
        ? source.maxInteriorAngleDeg
        : DEFAULT_OPTIONS.maxInteriorAngleDeg,
      maxStraightnessRatio: Number.isFinite(source.maxStraightnessRatio) && source.maxStraightnessRatio >= 1
        ? source.maxStraightnessRatio
        : DEFAULT_OPTIONS.maxStraightnessRatio,
      mergeSpacingCssPx: Number.isFinite(source.mergeSpacingCssPx) && source.mergeSpacingCssPx >= 0
        ? source.mergeSpacingCssPx
        : DEFAULT_OPTIONS.mergeSpacingCssPx,
      curveSweepDropMinCorners: Number.isFinite(source.curveSweepDropMinCorners) && source.curveSweepDropMinCorners >= 2
        ? source.curveSweepDropMinCorners
        : DEFAULT_OPTIONS.curveSweepDropMinCorners,
      curveSweepMaxTurnMagnitudeDeg: Number.isFinite(source.curveSweepMaxTurnMagnitudeDeg) && source.curveSweepMaxTurnMagnitudeDeg > 0
        ? source.curveSweepMaxTurnMagnitudeDeg
        : DEFAULT_OPTIONS.curveSweepMaxTurnMagnitudeDeg,
      lineFitWindowCssPx: Number.isFinite(source.lineFitWindowCssPx) && source.lineFitWindowCssPx > 0
        ? source.lineFitWindowCssPx
        : DEFAULT_OPTIONS.lineFitWindowCssPx,
      maxLinePathRatio: Number.isFinite(source.maxLinePathRatio) && source.maxLinePathRatio >= 1
        ? source.maxLinePathRatio
        : DEFAULT_OPTIONS.maxLinePathRatio,
      maxLineRmsDeviationCssPx: Number.isFinite(source.maxLineRmsDeviationCssPx) && source.maxLineRmsDeviationCssPx >= 0
        ? source.maxLineRmsDeviationCssPx
        : DEFAULT_OPTIONS.maxLineRmsDeviationCssPx,
      maxLineRmsDeviationRatio: Number.isFinite(source.maxLineRmsDeviationRatio) && source.maxLineRmsDeviationRatio >= 0
        ? source.maxLineRmsDeviationRatio
        : DEFAULT_OPTIONS.maxLineRmsDeviationRatio,
      maxLineDeviationCssPx: Number.isFinite(source.maxLineDeviationCssPx) && source.maxLineDeviationCssPx >= 0
        ? source.maxLineDeviationCssPx
        : DEFAULT_OPTIONS.maxLineDeviationCssPx,
      maxLineDeviationRatio: Number.isFinite(source.maxLineDeviationRatio) && source.maxLineDeviationRatio >= 0
        ? source.maxLineDeviationRatio
        : DEFAULT_OPTIONS.maxLineDeviationRatio,
      maxLineDirectionDriftDeg: Number.isFinite(source.maxLineDirectionDriftDeg) && source.maxLineDirectionDriftDeg >= 0
        ? source.maxLineDirectionDriftDeg
        : DEFAULT_OPTIONS.maxLineDirectionDriftDeg
    };
  }

  function analyzeStroke(coords, captureScale = 1, options = {}) {
    const empty = { cornerCount: 0, anglesDeg: [], angleBins: freshAngleBins(), corners: [] };
    if (!Array.isArray(coords) || coords.length < 6 || coords.length % 2 !== 0) return empty;

    const safeScale = Number.isFinite(captureScale) && Math.abs(captureScale) > 1e-9 ? Math.abs(captureScale) : 1;
    const normalized = normalizeOptions(options);
    const cssCoords = new Array(coords.length);
    for (let i = 0; i < coords.length; i++) cssCoords[i] = coords[i] * safeScale;

    let indices = simplifyRDPIndices(cssCoords, normalized.simplifyToleranceCssPx);
    if (indices.length < 3) return empty;
    indices = pruneNearStraightVertices(cssCoords, indices, normalized.pruneStraightAngleDeg);
    if (indices.length < 3) return empty;

    const candidates = [];
    for (let i = 1; i < indices.length - 1; i++) {
      const prevIndex = indices[i - 1];
      const currIndex = indices[i];
      const nextIndex = indices[i + 1];

      const leftLen = segmentLength(cssCoords, prevIndex, currIndex);
      const rightLen = segmentLength(cssCoords, currIndex, nextIndex);
      if (leftLen < normalized.minSegmentCssPx || rightLen < normalized.minSegmentCssPx) continue;

      // A corner is only a corner for this trainer when BOTH sides are actual
      // line-like runs over a meaningful raw span. This prevents a curved side
      // from being chopped by RDP into several tiny pseudo-lines and counted as
      // a string of fake angles.
      if (!straightRunPasses(cssCoords, currIndex, -1, normalized)) continue;
      if (!straightRunPasses(cssCoords, currIndex, 1, normalized)) continue;

      const angleDeg = interiorAngleDeg(cssCoords, prevIndex, currIndex, nextIndex);
      if (!Number.isFinite(angleDeg)) continue;
      if (angleDeg < normalized.minInteriorAngleDeg || angleDeg > normalized.maxInteriorAngleDeg) continue;

      const leftPath = subpathLength(cssCoords, prevIndex, currIndex);
      const rightPath = subpathLength(cssCoords, currIndex, nextIndex);
      const leftStraightness = leftLen > 1e-9 ? leftPath / leftLen : Infinity;
      const rightStraightness = rightLen > 1e-9 ? rightPath / rightLen : Infinity;
      if (leftStraightness > normalized.maxStraightnessRatio || rightStraightness > normalized.maxStraightnessRatio) continue;

      const prevOffset = prevIndex * 2;
      const currOffset = currIndex * 2;
      const nextOffset = nextIndex * 2;
      const incomingX = cssCoords[currOffset] - cssCoords[prevOffset];
      const incomingY = cssCoords[currOffset + 1] - cssCoords[prevOffset + 1];
      const outgoingX = cssCoords[nextOffset] - cssCoords[currOffset];
      const outgoingY = cssCoords[nextOffset + 1] - cssCoords[currOffset + 1];
      const cross = incomingX * outgoingY - incomingY * outgoingX;
      const turnSign = cross > 1e-9 ? 1 : cross < -1e-9 ? -1 : 0;

      const overallScaleCssPx = leftLen + rightLen;
      const legRatio = rightLen > 1e-9 ? leftLen / rightLen : null;
      candidates.push({
        rawIndex: currIndex,
        angleDeg,
        bucket: bucketAngle(angleDeg),
        turnMagnitudeDeg: 180 - angleDeg,
        turnSign,
        leftLegCssPx: leftLen,
        rightLegCssPx: rightLen,
        legRatio,
        overallScaleCssPx
      });
    }

    if (candidates.length === 0) return empty;

    const mergedCorners = mergeCloseCandidates(cssCoords, candidates, normalized.mergeSpacingCssPx);
    const corners = rejectSmoothSweep(mergedCorners, normalized);
    const angleBins = freshAngleBins();
    const anglesDeg = [];
    for (let i = 0; i < corners.length; i++) {
      const angleDeg = corners[i].angleDeg;
      anglesDeg.push(angleDeg);
      angleBins[corners[i].bucket]++;
    }

    return {
      cornerCount: corners.length,
      anglesDeg,
      angleBins,
      corners
    };
  }

  return {
    ANGLE_BUCKETS,
    DEFAULT_OPTIONS,
    freshAngleBins,
    cloneAngleBins,
    bucketAngle,
    analyzeStroke
  };
});
