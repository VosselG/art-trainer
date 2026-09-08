(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.StrokeDirectionAnalysis = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DEFAULT_OPTIONS = Object.freeze({
    simplifyToleranceCssPx: 2.75,
    minRunCssPx: 12,
    maxPathRatio: 1.09,
    maxRmsDeviationCssPx: 1.75,
    maxRmsDeviationRatio: 0.035,
    maxDeviationCssPx: 3.5,
    maxDeviationRatio: 0.07,
    maxDirectionDriftDeg: 11,
    mergeDirectionDeltaDeg: 8,
    curveSweepMinRuns: 3,
    curveSweepMaxTurnDeg: 45
  });

  function finite(value) { return typeof value === 'number' && Number.isFinite(value); }

  function normalizeAngle360(angleDeg) {
    if (!finite(angleDeg)) return null;
    let value = angleDeg % 360;
    if (value < 0) value += 360;
    if (Math.abs(value - 360) < 1e-9 || Math.abs(value) < 1e-9) value = 0;
    return value;
  }

  function signedAngleDeltaDeg(fromDeg, toDeg) {
    const from = normalizeAngle360(fromDeg);
    const to = normalizeAngle360(toDeg);
    if (from === null || to === null) return null;
    let delta = to - from;
    while (delta <= -180) delta += 360;
    while (delta > 180) delta -= 360;
    return delta;
  }

  function directionDeg(x0, y0, x1, y1) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    if (!finite(dx) || !finite(dy) || Math.hypot(dx, dy) <= 1e-9) return null;
    return normalizeAngle360(Math.atan2(dy, dx) * 180 / Math.PI);
  }

  function segmentLength(coords, indexA, indexB) {
    const a = indexA * 2;
    const b = indexB * 2;
    return Math.hypot(coords[b] - coords[a], coords[b + 1] - coords[a + 1]);
  }

  function subpathLength(coords, startIndex, endIndex) {
    if (startIndex === endIndex) return 0;
    const step = endIndex > startIndex ? 1 : -1;
    let total = 0;
    for (let i = startIndex; i !== endIndex; i += step) total += segmentLength(coords, i, i + step);
    return total;
  }

  function pointToSegmentDistanceSquared(coords, pointIndex, startIndex, endIndex) {
    const p = pointIndex * 2;
    const s = startIndex * 2;
    const e = endIndex * 2;
    const sx = coords[s], sy = coords[s + 1];
    const dx = coords[e] - sx, dy = coords[e + 1] - sy;
    const len2 = dx * dx + dy * dy;
    if (len2 <= 1e-20) {
      const ox = coords[p] - sx, oy = coords[p + 1] - sy;
      return ox * ox + oy * oy;
    }
    let t = ((coords[p] - sx) * dx + (coords[p + 1] - sy) * dy) / len2;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const ox = coords[p] - (sx + t * dx);
    const oy = coords[p + 1] - (sy + t * dy);
    return ox * ox + oy * oy;
  }

  function simplifyRDPIndices(coords, tolerance) {
    if (!Array.isArray(coords) || coords.length % 2 !== 0) return [];
    const pointCount = coords.length / 2;
    if (pointCount === 0) return [];
    if (pointCount <= 2) return pointCount === 1 ? [0] : [0, 1];
    const tol = Math.max(0, Number(tolerance) || 0);
    if (tol === 0) return Array.from({ length: pointCount }, (_, i) => i);

    const keep = new Uint8Array(pointCount);
    keep[0] = 1;
    keep[pointCount - 1] = 1;
    const tol2 = tol * tol;
    const stack = [[0, pointCount - 1]];
    while (stack.length) {
      const [start, end] = stack.pop();
      let farthest = -1;
      let farthest2 = tol2;
      for (let i = start + 1; i < end; i++) {
        const d2 = pointToSegmentDistanceSquared(coords, i, start, end);
        if (d2 > farthest2) {
          farthest2 = d2;
          farthest = i;
        }
      }
      if (farthest !== -1) {
        keep[farthest] = 1;
        stack.push([start, farthest], [farthest, end]);
      }
    }
    const out = [];
    for (let i = 0; i < pointCount; i++) if (keep[i]) out.push(i);
    return out;
  }

  function angleBetweenVectorsDeg(ax, ay, bx, by) {
    const lenA = Math.hypot(ax, ay), lenB = Math.hypot(bx, by);
    if (lenA <= 1e-9 || lenB <= 1e-9) return 180;
    let cosine = (ax * bx + ay * by) / (lenA * lenB);
    cosine = Math.max(-1, Math.min(1, cosine));
    return Math.acos(cosine) * 180 / Math.PI;
  }

  function lineFitStats(coords, startIndex, endIndex) {
    if (!Array.isArray(coords) || startIndex < 0 || endIndex <= startIndex) return null;
    const count = endIndex - startIndex + 1;
    if (count < 2) return null;

    let meanX = 0, meanY = 0;
    for (let i = startIndex; i <= endIndex; i++) {
      meanX += coords[i * 2];
      meanY += coords[i * 2 + 1];
    }
    meanX /= count;
    meanY /= count;

    let sxx = 0, syy = 0, sxy = 0;
    for (let i = startIndex; i <= endIndex; i++) {
      const dx = coords[i * 2] - meanX;
      const dy = coords[i * 2 + 1] - meanY;
      sxx += dx * dx;
      syy += dy * dy;
      sxy += dx * dy;
    }
    sxx /= count; syy /= count; sxy /= count;

    const trace = sxx + syy;
    const determinant = sxx * syy - sxy * sxy;
    const discriminant = Math.sqrt(Math.max(0, trace * trace * 0.25 - determinant));
    const lambdaMax = Math.max(0, trace * 0.5 + discriminant);
    let axisX = 1, axisY = 0;
    if (Math.abs(sxy) > 1e-12 || Math.abs(lambdaMax - sxx) > 1e-12) {
      axisX = sxy;
      axisY = lambdaMax - sxx;
      const len = Math.hypot(axisX, axisY);
      if (len > 1e-12) { axisX /= len; axisY /= len; }
      else { axisX = 1; axisY = 0; }
    } else if (syy > sxx) {
      axisX = 0; axisY = 1;
    }

    const normalX = -axisY, normalY = axisX;
    let sumPerp2 = 0, maxDeviation = 0, minProjection = Infinity, maxProjection = -Infinity;
    for (let i = startIndex; i <= endIndex; i++) {
      const dx = coords[i * 2] - meanX;
      const dy = coords[i * 2 + 1] - meanY;
      const projection = dx * axisX + dy * axisY;
      const deviation = Math.abs(dx * normalX + dy * normalY);
      sumPerp2 += deviation * deviation;
      maxDeviation = Math.max(maxDeviation, deviation);
      minProjection = Math.min(minProjection, projection);
      maxProjection = Math.max(maxProjection, projection);
    }

    const chord = segmentLength(coords, startIndex, endIndex);
    const path = subpathLength(coords, startIndex, endIndex);
    const span = Math.max(chord, maxProjection - minProjection);
    const rmsDeviation = Math.sqrt(sumPerp2 / count);

    const halfwayTarget = path * 0.5;
    let walked = 0, midpointIndex = startIndex + 1;
    for (let i = startIndex; i < endIndex; i++) {
      const seg = segmentLength(coords, i, i + 1);
      if (walked + seg >= halfwayTarget) { midpointIndex = i + 1; break; }
      walked += seg;
      midpointIndex = i + 1;
    }
    if (midpointIndex >= endIndex && endIndex - startIndex > 1) midpointIndex = endIndex - 1;
    const s = startIndex * 2, m = midpointIndex * 2, e = endIndex * 2;
    const driftDeg = endIndex - startIndex <= 1 ? 0 : angleBetweenVectorsDeg(
      coords[m] - coords[s], coords[m + 1] - coords[s + 1],
      coords[e] - coords[m], coords[e + 1] - coords[m + 1]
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

  function normalizeOptions(options) {
    const o = options && typeof options === 'object' ? options : {};
    const out = {};
    for (const [key, value] of Object.entries(DEFAULT_OPTIONS)) {
      out[key] = finite(o[key]) ? o[key] : value;
    }
    return out;
  }

  function runPasses(coords, startIndex, endIndex, options) {
    const stats = lineFitStats(coords, startIndex, endIndex);
    if (!stats || stats.chord < options.minRunCssPx) return null;
    if (stats.pathRatio > options.maxPathRatio) return null;
    const rmsLimit = Math.max(options.maxRmsDeviationCssPx, stats.span * options.maxRmsDeviationRatio);
    const maxLimit = Math.max(options.maxDeviationCssPx, stats.span * options.maxDeviationRatio);
    if (stats.rmsDeviation > rmsLimit || stats.maxDeviation > maxLimit) return null;
    if (stats.driftDeg > options.maxDirectionDriftDeg) return null;
    const s = startIndex * 2, e = endIndex * 2;
    const angleDeg = directionDeg(coords[s], coords[s + 1], coords[e], coords[e + 1]);
    if (angleDeg === null) return null;
    return {
      startIndex,
      endIndex,
      angleDeg,
      lengthCssPx: stats.path,
      chordCssPx: stats.chord,
      pathRatio: stats.pathRatio,
      rmsDeviationCssPx: stats.rmsDeviation,
      maxDeviationCssPx: stats.maxDeviation
    };
  }

  function mergeAlignedRuns(coords, runs, options) {
    if (runs.length <= 1) return runs.slice();
    const out = [];
    let current = runs[0];
    for (let i = 1; i < runs.length; i++) {
      const next = runs[i];
      if (current.endIndex === next.startIndex) {
        const delta = Math.abs(signedAngleDeltaDeg(current.angleDeg, next.angleDeg));
        if (delta <= options.mergeDirectionDeltaDeg) {
          const merged = runPasses(coords, current.startIndex, next.endIndex, options);
          if (merged) { current = merged; continue; }
        }
      }
      out.push(current);
      current = next;
    }
    out.push(current);
    return out;
  }

  function rejectSmoothSweeps(runs, options) {
    if (runs.length < options.curveSweepMinRuns) return runs.slice();
    const reject = new Uint8Array(runs.length);
    let groupStart = 0;
    while (groupStart < runs.length - 1) {
      let sign = 0;
      let groupEnd = groupStart;
      while (groupEnd + 1 < runs.length) {
        const a = runs[groupEnd], b = runs[groupEnd + 1];
        if (a.endIndex !== b.startIndex) break;
        const delta = signedAngleDeltaDeg(a.angleDeg, b.angleDeg);
        if (delta === null || Math.abs(delta) <= 1e-6 || Math.abs(delta) > options.curveSweepMaxTurnDeg) break;
        const deltaSign = delta > 0 ? 1 : -1;
        if (sign === 0) sign = deltaSign;
        else if (sign !== deltaSign) break;
        groupEnd++;
      }
      const runCount = groupEnd - groupStart + 1;
      if (runCount >= options.curveSweepMinRuns) {
        for (let i = groupStart; i <= groupEnd; i++) reject[i] = 1;
        groupStart = groupEnd + 1;
      } else {
        groupStart++;
      }
    }
    return runs.filter((_, i) => !reject[i]);
  }

  function simplifiedPathIsSmoothSweep(coords, indices, options) {
    if (!Array.isArray(indices) || indices.length < 4) return false;
    let sign = 0;
    let turnCount = 0;
    for (let i = 0; i < indices.length - 2; i++) {
      const a = indices[i] * 2;
      const b = indices[i + 1] * 2;
      const c = indices[i + 2] * 2;
      const angleA = directionDeg(coords[a], coords[a + 1], coords[b], coords[b + 1]);
      const angleB = directionDeg(coords[b], coords[b + 1], coords[c], coords[c + 1]);
      const delta = signedAngleDeltaDeg(angleA, angleB);
      if (delta === null || Math.abs(delta) <= 1e-6 || Math.abs(delta) > options.curveSweepMaxTurnDeg) return false;
      const currentSign = delta > 0 ? 1 : -1;
      if (sign === 0) sign = currentSign;
      else if (sign !== currentSign) return false;
      turnCount++;
    }
    return turnCount >= options.curveSweepMinRuns - 1;
  }

  function analyzeSubpath(coords, options) {
    if (!Array.isArray(coords) || coords.length < 4 || coords.length % 2 !== 0) return [];
    const indices = simplifyRDPIndices(coords, options.simplifyToleranceCssPx);
    if (indices.length < 2) return [];
    if (simplifiedPathIsSmoothSweep(coords, indices, options)) return [];
    const candidates = [];
    for (let i = 0; i < indices.length - 1; i++) {
      const run = runPasses(coords, indices[i], indices[i + 1], options);
      if (run) candidates.push(run);
    }
    if (candidates.length === 0 && coords.length >= 4) {
      const whole = runPasses(coords, 0, coords.length / 2 - 1, options);
      if (whole) candidates.push(whole);
    }
    return rejectSmoothSweeps(mergeAlignedRuns(coords, candidates, options), options);
  }

  function analyzeSubpaths(subpaths, options = {}) {
    const normalized = normalizeOptions(options);
    const runs = [];
    if (!Array.isArray(subpaths)) return { runs, runCount: 0, straightDistanceCssPx: 0 };
    for (const coords of subpaths) {
      const found = analyzeSubpath(coords, normalized);
      for (const run of found) runs.push(run);
    }
    const straightDistanceCssPx = runs.reduce((sum, run) => sum + (finite(run.lengthCssPx) ? run.lengthCssPx : 0), 0);
    return { runs, runCount: runs.length, straightDistanceCssPx };
  }

  function directionBin(angleDeg) {
    const angle = normalizeAngle360(angleDeg);
    return angle === null ? null : Math.min(71, Math.floor(angle / 5));
  }

  return {
    DEFAULT_OPTIONS,
    normalizeAngle360,
    signedAngleDeltaDeg,
    directionDeg,
    directionBin,
    analyzeSubpath,
    analyzeSubpaths
  };
});
