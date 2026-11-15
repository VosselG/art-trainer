(function (root, factory) {
  let geometry = root.PromptGeometry;
  if (typeof module === 'object' && module.exports) {
    try { geometry = geometry || require('./prompt-geometry'); } catch (_) {}
  }
  const api = factory(geometry);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.AttemptEvaluator = api;
})(typeof self !== 'undefined' ? self : this, function (PromptGeometry) {
  'use strict';

  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const angle = (a, b) => Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
  const norm = (x, p = 360) => ((x % p) + p) % p;
  const angular = (a, b, p) => {
    const d = Math.abs(norm(a, p) - norm(b, p));
    return Math.min(d, p - d);
  };
  const exp = (error, scale) => Math.exp(-Math.max(0, error) / Math.max(1e-8, scale));
  const deadband = (error, allowance) => Math.max(0, error - allowance);
  const LINE_SAMPLE_STEP = 2.5;
  const CORNER_SAMPLE_STEP = 2.5;
  const CORNER_SPLIT_GAP = 2.75;
  // Outline thresholds. OUTLINE_CLOSED is the historical set (closed shapes, relationships, compositions);
  // OUTLINE_ARCH is the more forgiving set for arches. See docs/implementation-plans/ART_TRAINER_ARCH_SCORING_FORGIVENESS_PLAN.md.
  const OUTLINE_CLOSED = Object.freeze({ tolMin:3, tolFrac:.035, boundaryScale:.035, targetCov:.82, userCov:.78, minContourCov:.72, rmsFrac:.045, quality:.78 });
  const OUTLINE_ARCH = Object.freeze({ tolMin:5, tolFrac:.06, boundaryScale:.065, targetCov:.76, userCov:.73, minContourCov:.62, rmsFrac:.075, quality:.69 });
  // Pattern prompts (S-curve, spiral, figure-8, parallel lines) start with the arch numbers, kept separate so they can be tuned alone.
  const OUTLINE_CURVE = Object.freeze({ tolMin:5, tolFrac:.06, boundaryScale:.065, targetCov:.76, userCov:.73, minContourCov:.62, rmsFrac:.075, quality:.69 });

  function pointsOf(candidate) {
    if (Array.isArray(candidate?.points)) return candidate.points;
    if (Array.isArray(candidate)) return candidate;
    return [];
  }

  function flatten(candidates) {
    const out = [];
    for (let i = 0; i < (candidates || []).length; i++) {
      const candidate = candidates[i], points = pointsOf(candidate)
        .filter(point => point && Number.isFinite(point.x) && Number.isFinite(point.y))
        .map(point => ({ x:point.x, y:point.y }));
      if (points.length >= 2) out.push({ id:candidate?.id ?? i, points, sourceStrokeIds:candidate?.sourceStrokeIds || [] });
    }
    return out;
  }

  function pathMetrics(strokes) {
    const points = strokes.flatMap(stroke => stroke.points);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, pathLength = 0;
    for (const point of points) {
      minX = Math.min(minX, point.x); minY = Math.min(minY, point.y);
      maxX = Math.max(maxX, point.x); maxY = Math.max(maxY, point.y);
    }
    for (const stroke of strokes) for (let i = 1; i < stroke.points.length; i++) pathLength += dist(stroke.points[i - 1], stroke.points[i]);
    const span = points.length ? Math.hypot(maxX - minX, maxY - minY) : 0;
    return { points, span, path:pathLength };
  }

  function pointSegmentDistance(point, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, lengthSquared = dx * dx + dy * dy;
    if (!lengthSquared) return dist(point, a);
    const t = clamp(((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared);
    return dist(point, { x:a.x + t * dx, y:a.y + t * dy });
  }

  function segmentsOf(strokes) {
    const out = [];
    for (const stroke of strokes) for (let i = 1; i < stroke.points.length; i++) out.push([stroke.points[i - 1], stroke.points[i]]);
    return out;
  }

  function nearestDistance(point, segments) {
    let best = Infinity;
    for (const segment of segments) best = Math.min(best, pointSegmentDistance(point, segment[0], segment[1]));
    return best;
  }

  function appendDistinct(points, point) {
    if (!points.length || dist(points[points.length - 1], point) > 1e-8) points.push({ x:point.x, y:point.y });
  }

  // Samples at uniform arc-length intervals while retaining both physical ends.
  // Zero-length input segments are harmless and never become fabricated distance.
  function samplePolyline(points, step = 4, closed = false) {
    if (!points?.length) return [];
    const source = points.slice();
    if (closed && dist(source[0], source[source.length - 1]) > 1e-8) source.push(source[0]);
    if (source.length === 1) return [{ x:source[0].x, y:source[0].y }];
    const spacing = Math.max(1e-6, Number(step) || 4), out = [{ x:source[0].x, y:source[0].y }];
    let walked = 0, nextAt = spacing;
    for (let i = 1; i < source.length; i++) {
      const a = source[i - 1], b = source[i], segmentLength = dist(a, b);
      if (segmentLength <= 1e-8) continue;
      const segmentEnd = walked + segmentLength;
      while (nextAt < segmentEnd - 1e-8) {
        const t = (nextAt - walked) / segmentLength;
        appendDistinct(out, { x:a.x + (b.x - a.x) * t, y:a.y + (b.y - a.y) * t });
        nextAt += spacing;
      }
      if (Math.abs(nextAt - segmentEnd) <= 1e-8) {
        appendDistinct(out, b);
        nextAt += spacing;
      }
      walked = segmentEnd;
    }
    appendDistinct(out, source[source.length - 1]);
    return out;
  }

  function polylineLength(points) {
    let length = 0;
    for (let i = 1; i < points.length; i++) length += dist(points[i - 1], points[i]);
    return length;
  }

  function smoothForEfficiency(points, radius = 2) {
    if (points.length <= 2) return points.map(point => ({ x:point.x, y:point.y }));
    const smoothed = points.map((point, i) => {
      if (i === 0 || i === points.length - 1) return { x:point.x, y:point.y };
      let x = 0, y = 0, weightSum = 0;
      for (let j = Math.max(0, i - radius); j <= Math.min(points.length - 1, i + radius); j++) {
        const weight = radius + 1 - Math.abs(j - i);
        x += points[j].x * weight; y += points[j].y * weight; weightSum += weight;
      }
      return { x:x / weightSum, y:y / weightSum };
    });
    smoothed[0] = { x:points[0].x, y:points[0].y };
    smoothed[smoothed.length - 1] = { x:points[points.length - 1].x, y:points[points.length - 1].y };
    return smoothed;
  }

  function lineRms(points, first, last, chord) {
    if (!(chord > 1e-8) || !points.length) return Infinity;
    const dx = last.x - first.x, dy = last.y - first.y;
    let sum = 0;
    for (const point of points) {
      const deviation = Math.abs(dy * point.x - dx * point.y + last.x * first.y - last.y * first.x) / chord;
      sum += deviation * deviation;
    }
    return Math.sqrt(sum / points.length);
  }

  function translateContours(contours, dx, dy) {
    return contours.map(contour => ({ closed:contour.closed, marker:contour.marker, points:contour.points.map(point => ({ x:point.x + dx, y:point.y + dy })) }));
  }

  function bestMeasured(candidate, current) {
    if (!current) return true;
    if (!!candidate.accepted !== !!current.accepted) return candidate.accepted;
    return candidate.quality > current.quality + 1e-12;
  }

  function bestLine(target, strokes, assistance, anchor) {
    const match = target.match || {}, length = Number(match.lengthCssPx) || 0, orientation = Number(match.angleDeg) || 0;
    if (!(length > 0)) return null;
    const radians = orientation * Math.PI / 180;
    const targetA = { x:110 - Math.cos(radians) * length / 2, y:90 - Math.sin(radians) * length / 2 };
    const targetB = { x:110 + Math.cos(radians) * length / 2, y:90 + Math.sin(radians) * length / 2 };
    let best = null;

    for (const stroke of strokes) {
      const points = samplePolyline(stroke.points, LINE_SAMPLE_STEP), first = stroke.points[0], last = stroke.points[stroke.points.length - 1];
      if (points.length < 2) continue;
      const chord = dist(first, last), angleError = chord > 1e-8 ? angular(angle(first, last), orientation, 360) : 180;
      const rms = lineRms(points, first, last, chord), rawPathLength = polylineLength(points);
      const efficientPathLength = polylineLength(smoothForEfficiency(points, 2));
      const pathChordRatio = chord > 1e-8 ? efficientPathLength / chord : Infinity;
      let endpointErrors = [], endpointError;
      if (assistance === 'fixed-screen') {
        const expectedA = { x:anchor.x + targetA.x - 110, y:anchor.y + targetA.y - 90 };
        const expectedB = { x:anchor.x + targetB.x - 110, y:anchor.y + targetB.y - 90 };
        endpointErrors = [dist(first, expectedA), dist(last, expectedB)];
        endpointError = (endpointErrors[0] + endpointErrors[1]) / 2;
      } else {
        const actualDx = last.x - first.x, actualDy = last.y - first.y;
        endpointError = Math.hypot(actualDx - (targetB.x - targetA.x), actualDy - (targetB.y - targetA.y));
      }

      const lengthRatio = chord / length;
      const directionQuality = exp(deadband(angleError, 2), 24);
      const lengthQuality = exp(Math.abs(Math.log(Math.max(1e-8, lengthRatio))), .30);
      const straightnessQuality = exp(deadband(rms, 1), Math.max(1.5, .025 * length));
      const endpointQuality = exp(deadband(endpointError, 2), Math.max(6, .10 * length));
      const quality = .35 * directionQuality + .25 * lengthQuality + .30 * straightnessQuality + .10 * endpointQuality;
      const directionGate = angleError <= 12;
      const lengthGate = lengthRatio >= .75 && lengthRatio <= 1.25;
      const rmsGate = rms <= Math.max(3, .04 * length);
      const pathEfficiencyGate = pathChordRatio <= 1.15;
      const endpointTolerance = clamp(.08 * length, 6, 24);
      const tracedPlacementGate = assistance !== 'fixed-screen' || endpointErrors.every(error => error <= endpointTolerance);
      const qualityGate = quality >= .80;
      const gates = { direction:directionGate, length:lengthGate, straightness:rmsGate, pathEfficiency:pathEfficiencyGate, tracedPlacement:tracedPlacementGate, quality:qualityGate };
      const reasonCodes = [];
      if (!directionGate) reasonCodes.push('line-direction');
      if (!lengthGate) reasonCodes.push('line-length');
      if (!rmsGate) reasonCodes.push('line-straightness');
      if (!pathEfficiencyGate) reasonCodes.push('line-path-efficiency');
      if (!tracedPlacementGate) reasonCodes.push('line-traced-placement');
      if (!qualityGate) reasonCodes.push('quality-below-gate');
      const measured = {
        quality,
        accepted:directionGate && lengthGate && rmsGate && pathEfficiencyGate && tracedPlacementGate && qualityGate,
        candidateId:stroke.id,
        sourceStrokeIds:stroke.sourceStrokeIds,
        components:{ direction:directionQuality, length:lengthQuality, straightness:straightnessQuality, endpoints:endpointQuality },
        metrics:{ angleError, chordLength:chord, targetLength:length, lengthRatio, rmsDeviation:rms, pathLength:rawPathLength, smoothedPathLength:efficientPathLength, pathChordRatio, endpointError, endpointErrors },
        gates,
        reasonCodes
      };
      if (bestMeasured(measured, best)) best = measured;
    }
    return best;
  }

  function fitLine(points) {
    if (points.length < 2) return null;
    let mx = 0, my = 0;
    for (const point of points) { mx += point.x; my += point.y; }
    mx /= points.length; my /= points.length;
    let xx = 0, yy = 0, xy = 0;
    for (const point of points) { const x = point.x - mx, y = point.y - my; xx += x * x; yy += y * y; xy += x * y; }
    const theta = .5 * Math.atan2(2 * xy, xx - yy), vx = Math.cos(theta), vy = Math.sin(theta);
    let squared = 0;
    for (const point of points) { const d = (point.x - mx) * -vy + (point.y - my) * vx; squared += d * d; }
    return { mx, my, vx, vy, rms:Math.sqrt(squared / points.length) };
  }

  function orientFit(fit, from, to) {
    let vx = fit.vx, vy = fit.vy;
    if (vx * (to.x - from.x) + vy * (to.y - from.y) < 0) { vx = -vx; vy = -vy; }
    return norm(Math.atan2(vy, vx) * 180 / Math.PI);
  }

  function lineIntersection(a, b) {
    const denominator = a.vx * b.vy - a.vy * b.vx;
    if (Math.abs(denominator) < .12) return null;
    const dx = b.mx - a.mx, dy = b.my - a.my;
    const t = (dx * b.vy - dy * b.vx) / denominator;
    const point = { x:a.mx + t * a.vx, y:a.my + t * a.vy };
    return Number.isFinite(point.x) && Number.isFinite(point.y) ? point : null;
  }

  function rangePoints(points, cumulative, from, to) {
    const selected = [];
    for (let i = 0; i < points.length; i++) if (cumulative[i] >= from - 1e-8 && cumulative[i] <= to + 1e-8) selected.push(points[i]);
    return selected;
  }

  function arcSample(points, step = CORNER_SAMPLE_STEP) {
    const samples = samplePolyline(points, step, false);
    if (samples.length <= 2048) return samples;
    const stride = Math.ceil(samples.length / 2048), bounded = samples.filter((_, i) => i % stride === 0);
    appendDistinct(bounded, samples[samples.length - 1]);
    return bounded;
  }

  function cornerCorrespondence(target, stroke, points, traversal, assistance, anchor, leftTarget, rightTarget, expectedSum, reference) {
    const samples = arcSample(points);
    if (samples.length < 5) return null;
    const cumulative = [0];
    for (let i = 1; i < samples.length; i++) cumulative.push(cumulative[i - 1] + dist(samples[i - 1], samples[i]));
    const totalPath = cumulative[cumulative.length - 1], minExpected = Math.min(leftTarget, rightTarget);
    const minSupport = Math.max(6, Math.min(16, .30 * minExpected));
    const gap = Math.min(4, Math.max(CORNER_SPLIT_GAP, .06 * minExpected));
    const intersectionSupport = Math.max(6, .22 * minExpected);
    const actualA = points[0], actualB = points[points.length - 1];
    let best = null;

    for (let split = 2; split < samples.length - 2; split++) {
      const at = cumulative[split], before = at, after = totalPath - at;
      const supportA = Math.min(.55 * leftTarget, before - gap);
      const supportB = Math.min(.55 * rightTarget, after - gap);
      if (supportA < minSupport || supportB < minSupport) continue;
      const localA = rangePoints(samples, cumulative, at - supportA, at - gap);
      const localB = rangePoints(samples, cumulative, at + gap, at + supportB);
      if (localA.length < 3 || localB.length < 3) continue;
      const localFitA = fitLine(localA), localFitB = fitLine(localB);
      if (!localFitA || !localFitB) continue;
      const splitPoint = samples[split], vertex = lineIntersection(localFitA, localFitB);
      if (!vertex || dist(vertex, splitPoint) > intersectionSupport) continue;

      const fullA = rangePoints(samples, cumulative, 0, Math.max(0, at - gap));
      const fullB = rangePoints(samples, cumulative, Math.min(totalPath, at + gap), totalPath);
      if (fullA.length < 3 || fullB.length < 3) continue;
      const fitA = fitLine(fullA), fitB = fitLine(fullB);
      if (!fitA || !fitB) continue;
      const inAngle = orientFit(localFitA, localA[0], vertex);
      const outAngle = orientFit(localFitB, vertex, localB[localB.length - 1]);
      const interiorAngle = angular(inAngle + 180, outAngle, 360);
      const actualLeftLength = dist(actualA, vertex), actualRightLength = dist(vertex, actualB);
      const actualRatio = Math.min(actualLeftLength, actualRightLength) / Math.max(1e-8, Math.max(actualLeftLength, actualRightLength));
      const expectedRatio = Math.min(leftTarget, rightTarget) / Math.max(leftTarget, rightTarget);
      const totalSize = actualLeftLength + actualRightLength;
      const angleError = Math.abs(interiorAngle - (Number(target.match?.angleDeg) || 90));
      const orientationError = angular(inAngle, Number(target.match?.orientationDeg) || 0, 360);
      const meanLegRms = (fitA.rms + fitB.rms) / 2;
      const angleQuality = exp(deadband(angleError, 2), 26);
      const orientationQuality = exp(deadband(orientationError, 2), 26);
      const ratioQuality = exp(Math.abs(Math.log(Math.max(1e-8, actualRatio / expectedRatio))), .34);
      const sizeQuality = exp(Math.abs(Math.log(Math.max(1e-8, totalSize / expectedSum))), .30);
      const straightnessQuality = exp(deadband(meanLegRms, 1), Math.max(1.5, .025 * minExpected));
      let endpointErrors = [];
      if (assistance === 'fixed-screen' && reference?.length === 3) {
        const expectedPoints = reference.map(point => ({ x:anchor.x + point.x - 110, y:anchor.y + point.y - 90 }));
        endpointErrors = [dist(actualA, expectedPoints[0]), dist(vertex, expectedPoints[1]), dist(actualB, expectedPoints[2])];
      }
      const tracedEndpointQuality = endpointErrors.length ? exp(deadband(Math.max(...endpointErrors), 2), Math.max(8, .06 * minExpected)) : 1;
      const quality = .30 * angleQuality + .20 * orientationQuality + .17 * ratioQuality + .15 * sizeQuality + .12 * straightnessQuality + .06 * tracedEndpointQuality;
      const endpointTolerance = clamp(.08 * minExpected, 6, 24);
      const endpointGate = !endpointErrors.length || endpointErrors.every(error => error <= endpointTolerance);
      const legSupportGate = actualLeftLength >= 12 && actualRightLength >= 12;
      const angleGate = angleError <= 12;
      const orientationGate = orientationError <= 15;
      const ratioFactor = actualRatio / Math.max(1e-8, expectedRatio);
      const ratioGate = ratioFactor >= 1 / 1.35 && ratioFactor <= 1.35;
      const sizeRatio = totalSize / expectedSum;
      const sizeGate = sizeRatio >= .70 && sizeRatio <= 1.30;
      const straightnessGate = meanLegRms <= Math.max(2, .04 * expectedSum);
      const qualityGate = quality >= .78;
      const gates = { legSupport:legSupportGate, angle:angleGate, orientation:orientationGate, legRatio:ratioGate, size:sizeGate, straightness:straightnessGate, tracedPlacement:endpointGate, quality:qualityGate };
      const reasonCodes = [];
      if (!legSupportGate) reasonCodes.push('corner-leg-support');
      if (!angleGate) reasonCodes.push('corner-angle');
      if (!orientationGate) reasonCodes.push('corner-orientation');
      if (!ratioGate) reasonCodes.push('corner-leg-ratio');
      if (!sizeGate) reasonCodes.push('corner-size');
      if (!straightnessGate) reasonCodes.push('corner-straightness');
      if (!endpointGate) reasonCodes.push('corner-traced-placement');
      if (!qualityGate) reasonCodes.push('quality-below-gate');
      const measured = {
        quality,
        accepted:legSupportGate && angleGate && orientationGate && ratioGate && sizeGate && straightnessGate && endpointGate && qualityGate,
        candidateId:stroke.id,
        sourceStrokeIds:stroke.sourceStrokeIds,
        traversal,
        components:{ interiorAngle:angleQuality, orientation:orientationQuality, legRatio:ratioQuality, size:sizeQuality, straightness:straightnessQuality, ...(endpointErrors.length ? { tracedEndpoints:tracedEndpointQuality } : {}) },
        metrics:{ interiorAngle, angleError, orientationError, legRatio:actualRatio, totalSize, legLengths:[actualLeftLength, actualRightLength], actualEndpoints:[actualA, actualB], actualVertex:vertex, fitRms:meanLegRms, endpointErrors, traversal, splitArcLength:at },
        gates,
        reasonCodes
      };
      if (bestMeasured(measured, best)) best = measured;
    }
    return best;
  }

  function bestCorner(target, strokes, assistance, anchor) {
    const match = target.match || {}, lengths = Array.isArray(match.legLengths) ? match.legLengths : [match.leftLegCssPx, match.rightLegCssPx];
    const leftTarget = Number(lengths[0]) || 0, rightTarget = Number(lengths[1]) || 0, expectedSum = leftTarget + rightTarget;
    if (!(leftTarget > 0 && rightTarget > 0)) return null;
    const reference = PromptGeometry?.targetContours(target)?.find(contour => !contour.marker)?.points;
    let best = null;
    for (const stroke of strokes) {
      const traversal = 'forward';
      const measured = cornerCorrespondence(target, stroke, stroke.points, traversal, assistance, anchor, leftTarget, rightTarget, expectedSum, reference);
      if (measured && bestMeasured(measured, best)) best = measured;
    }
    return best;
  }

  function outlineMetrics(target, strokes, assistance, anchor) {
    // An arch is a single stroke with a start dot: grade each stroke on its own so an earlier miss cannot sink a good retry.
    if (strokes.length > 1 && PromptGeometry?.targetContours(target)?.some(contour => contour.marker)) {
      let best = null;
      for (const stroke of strokes) {
        const measured = outlineMetrics(target, [stroke], assistance, anchor);
        if (measured && bestMeasured(measured, best)) best = measured;
      }
      if (best) return best;
    }
    const allContours = PromptGeometry?.targetContours(target) || [];
    const source = allContours.filter(contour => !contour.marker), startMarker = allContours.find(contour => contour.marker)?.points?.[0] || null;
    if (!source.length) return null;
    const userStrokes = strokes.filter(stroke => stroke.points.length >= 2), userPoints = userStrokes.flatMap(stroke => stroke.points);
    if (userPoints.length < 3) return null;
    const sourcePoints = source.flatMap(contour => contour.points);
    let dx = 0, dy = 0;
    if (assistance !== 'fixed-screen') {
      // Open curves (arches) align on evenly spaced samples so uneven point density cannot shift the match.
      const openOnly = source.every(contour => !contour.closed && !contour.marker);
      const alignUser = openOnly ? userStrokes.flatMap(stroke => samplePolyline(stroke.points, 3, false)) : userPoints;
      const alignTarget = openOnly ? source.flatMap(contour => samplePolyline(contour.points, 3, false)) : sourcePoints;
      const ux = alignUser.reduce((sum, point) => sum + point.x, 0) / alignUser.length;
      const uy = alignUser.reduce((sum, point) => sum + point.y, 0) / alignUser.length;
      const tx = alignTarget.reduce((sum, point) => sum + point.x, 0) / alignTarget.length;
      const ty = alignTarget.reduce((sum, point) => sum + point.y, 0) / alignTarget.length;
      dx = ux - tx; dy = uy - ty;
    } else { dx = anchor.x - 110; dy = anchor.y - 90; }
    const contours = translateContours(source, dx, dy);
    const targetSamples = contours.map(contour => samplePolyline(contour.points, 4, contour.closed));
    const targetSegments = segmentsOf(targetSamples.map((points, i) => ({ points:targetSamples[i], id:i, sourceStrokeIds:[] })));
    const userSamples = userStrokes.flatMap(stroke => samplePolyline(stroke.points, 3, false));
    const userSegments = segmentsOf(userStrokes);
    if (!targetSegments.length || !userSegments.length) return null;
    const targetFlat = targetSamples.flat(), targetBounds = PromptGeometry.bounds(contours);
    const diagonal = Math.max(1, Math.hypot(targetBounds.maxX - targetBounds.minX, targetBounds.maxY - targetBounds.minY));
    const profile = target?.targetType === 'Arch' ? OUTLINE_ARCH : ['SCurve','Spiral','Figure8','ParallelLines'].includes(target?.targetType) ? OUTLINE_CURVE : OUTLINE_CLOSED;
    const tolerance = Math.max(profile.tolMin, profile.tolFrac * diagonal);
    const targetCoverage = targetFlat.filter(point => nearestDistance(point, userSegments) <= tolerance).length / Math.max(1, targetFlat.length);
    const userCoverage = userSamples.filter(point => nearestDistance(point, targetSegments) <= tolerance).length / Math.max(1, userSamples.length);
    const eachCoverage = targetSamples.map(samples => samples.filter(point => nearestDistance(point, userSegments) <= tolerance).length / Math.max(1, samples.length));
    const minContourCoverage = Math.min(...eachCoverage);
    const distances = targetFlat.map(point => nearestDistance(point, userSegments)).concat(userSamples.map(point => nearestDistance(point, targetSegments)));
    const rms = Math.sqrt(distances.reduce((sum, value) => sum + value * value, 0) / Math.max(1, distances.length));
    let targetLength = 0;
    for (const contour of contours) {
      targetLength += polylineLength(contour.points);
      if (contour.closed) targetLength += dist(contour.points[contour.points.length - 1], contour.points[0]);
    }
    const userLength = pathMetrics(userStrokes).path, lengthRatio = userLength / Math.max(1, targetLength);
    const coverage = .58 * targetCoverage + .42 * userCoverage;
    const boundaryQuality = exp(rms / diagonal, profile.boundaryScale), coverageQuality = clamp(coverage), lengthQuality = exp(Math.abs(Math.log(Math.max(.01, lengthRatio))), .34);
    const quality = .45 * boundaryQuality + .35 * coverageQuality + .20 * lengthQuality;
    // A start dot (arches) means the stroke must begin at that foot, not the other one.
    let startsAtDot = true;
    if (startMarker && source.length === 1) {
      const first = userStrokes[0].points[0], ends = contours[0].points, dotAt = { x:startMarker.x + dx, y:startMarker.y + dy };
      const otherEnd = dist(ends[0], dotAt) <= dist(ends[ends.length - 1], dotAt) ? ends[ends.length - 1] : ends[0];
      startsAtDot = dist(first, dotAt) <= dist(first, otherEnd);
    }
    const accepted = startsAtDot && targetCoverage >= profile.targetCov && userCoverage >= profile.userCov && minContourCoverage >= profile.minContourCov && lengthRatio >= .70 && lengthRatio <= 1.35 && rms <= profile.rmsFrac * diagonal && quality >= profile.quality;
    return { quality, accepted, reasonCodes:startsAtDot ? undefined : ['arch-direction'], candidateId:strokes[0]?.id ?? null, components:{ boundary:boundaryQuality, coverage:coverageQuality, targetCoverage, userCoverage, perContourCoverage:eachCoverage, length:lengthQuality }, metrics:{ boundaryRms:rms, targetCoverage, userCoverage, minContourCoverage, lengthRatio, targetLength, userLength, span:pathMetrics(userStrokes).span }, gates:{ accepted, startsAtDot } };
  }

  function unavailable(sourceStrokeIds, error) {
    return { evidenceAvailable:false, candidateId:null, sourceStrokeIds, percent:null, quality:null, components:{}, errors:[error], gates:{ accepted:false }, accepted:false, reasonCodes:[error] };
  }

  function evaluate({ target, candidates, assistance = 'freehand', anchor = { x:typeof innerWidth === 'number' ? innerWidth / 2 : 0, y:typeof innerHeight === 'number' ? innerHeight / 2 : 0 } } = {}) {
    const strokes = flatten(candidates), metrics = pathMetrics(strokes);
    const allSourceStrokeIds = Array.from(new Set(strokes.flatMap(stroke => stroke.sourceStrokeIds || [])));
    if (metrics.span < 12) return unavailable(allSourceStrokeIds, 'insufficient-evidence');
    let best = null;
    if (target?.family === 'direction') best = bestLine(target, strokes, assistance === 'traced' ? 'fixed-screen' : 'translation-aligned', anchor);
    else if (target?.family === 'corner') best = bestCorner(target, strokes, assistance === 'traced' ? 'fixed-screen' : 'translation-aligned', anchor);
    else if (['primitive', 'relationship', 'composition2d'].includes(target?.family)) best = outlineMetrics(target, strokes, assistance === 'traced' ? 'fixed-screen' : 'translation-aligned', anchor);
    if (!best) return unavailable(allSourceStrokeIds, target?.family === 'corner' ? 'corner-leg-support' : 'unsupported-or-unavailable');
    const selectedSourceStrokeIds = best.sourceStrokeIds || allSourceStrokeIds;
    return {
      evidenceAvailable:true,
      candidateId:best.candidateId ?? strokes[0]?.id ?? null,
      sourceStrokeIds:selectedSourceStrokeIds,
      percent:Math.round(clamp(best.quality) * 100),
      quality:clamp(best.quality),
      components:best.components,
      metrics:best.metrics,
      errors:[],
      gates:Object.assign({}, best.gates || {}, { accepted:best.accepted }),
      accepted:best.accepted,
      reasonCodes:best.accepted ? [] : (best.reasonCodes?.length ? best.reasonCodes : ['correspondence-below-gate'])
    };
  }

  function adaptFormResult(result) {
    const groups = Array.isArray(result?.groups) ? result.groups : [];
    const sourceStrokeIds = Array.from(new Set([...(result?.strokeIds || []), ...groups.flat()].filter(value => typeof value === 'number' || typeof value === 'string')));
    const hasEvidence = !!result && Number.isFinite(result.similarity) && !(result.candidateCount === 0 && sourceStrokeIds.length === 0);
    if (!hasEvidence) return unavailable(sourceStrokeIds, 'unavailable-form-measurement');
    const quality = clamp(result.similarity / 100), accepted = !!result.accepted;
    return { evidenceAvailable:true, candidateId:sourceStrokeIds.join(',') || null, sourceStrokeIds, percent:Math.round(quality * 100), quality, components:result.components || {}, metrics:result.metrics || null, errors:[], gates:{ accepted }, accepted, reasonCodes:accepted ? [] : ['form-matcher-gate'] };
  }

  return { VERSION:2, evaluate, adaptFormResult, pointSegmentDistance };
});
