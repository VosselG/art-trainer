// js/shape-classifier.js
// Shared, dependency-free geometry + ensemble shape classification engine.
// Runs identically inside a Web Worker or on the main thread (fallback mode).
// Requires lib/pdollar.js to be loaded first (for Point / PDollarRecognizer).

(function (global) {

  // ---------------- Geometry primitives ----------------

  function convexHull(points) {
    const pts = points
      .map(p => ({ x: p.X, y: p.Y }))
      .sort((a, b) => (a.x - b.x) || (a.y - b.y));

    const unique = [];
    for (const p of pts) {
      const last = unique[unique.length - 1];
      if (!last || last.x !== p.x || last.y !== p.y) unique.push(p);
    }
    if (unique.length < 3) return unique;

    const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

    const lower = [];
    for (const p of unique) {
      while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
      lower.push(p);
    }
    const upper = [];
    for (let i = unique.length - 1; i >= 0; i--) {
      const p = unique[i];
      while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
      upper.push(p);
    }
    upper.pop();
    lower.pop();
    return lower.concat(upper);
  }

  function polygonArea(poly) {
    let a = 0;
    for (let i = 0; i < poly.length; i++) {
      const j = (i + 1) % poly.length;
      a += poly[i].x * poly[j].y - poly[j].x * poly[i].y;
    }
    return Math.abs(a / 2);
  }

  function polygonPerimeter(poly) {
    let p = 0;
    for (let i = 0; i < poly.length; i++) {
      const j = (i + 1) % poly.length;
      p += Math.hypot(poly[j].x - poly[i].x, poly[j].y - poly[i].y);
    }
    return p;
  }

  // Strips near-collinear vertices from a CLOSED hull so only real corners
  // remain — this is what makes the classifier tolerant of hand tremor
  // and heavily distorted proportions (a "square" doesn't need square pixels,
  // it just needs 4 real direction changes).
  function simplifyHullByAngle(hull, angleThresholdDeg) {
    const n = hull.length;
    if (n < 3) return hull.slice();
    const keep = [];
    for (let i = 0; i < n; i++) {
      const prev = hull[(i - 1 + n) % n];
      const curr = hull[i];
      const next = hull[(i + 1) % n];
      const v1x = curr.x - prev.x, v1y = curr.y - prev.y;
      const v2x = next.x - curr.x, v2y = next.y - curr.y;
      let turn = (Math.atan2(v2y, v2x) - Math.atan2(v1y, v1x)) * 180 / Math.PI;
      while (turn > 180) turn -= 360;
      while (turn < -180) turn += 360;
      if (Math.abs(turn) > angleThresholdDeg) keep.push(curr);
    }
    return keep.length >= 3 ? keep : hull.slice();
  }

  function computeInteriorAngles(poly) {
    const n = poly.length;
    const angles = [];
    for (let i = 0; i < n; i++) {
      const prev = poly[(i - 1 + n) % n];
      const curr = poly[i];
      const next = poly[(i + 1) % n];
      const v1x = prev.x - curr.x, v1y = prev.y - curr.y;
      const v2x = next.x - curr.x, v2y = next.y - curr.y;
      const mag1 = Math.hypot(v1x, v1y), mag2 = Math.hypot(v2x, v2y);
      if (mag1 === 0 || mag2 === 0) { angles.push(180); continue; }
      const dot = (v1x * v2x + v1y * v2y) / (mag1 * mag2);
      angles.push(Math.acos(Math.max(-1, Math.min(1, dot))) * 180 / Math.PI);
    }
    return angles;
  }

  // ---------------- $P ensemble (fallback only) ----------------

  function createPrimitiveRecognizer() {
    const recognizer = new PDollarRecognizer();
    recognizer.DeleteUserGestures();

    recognizer.AddGesture("Triangle", [
      new Point(50, 10, 1), new Point(10, 90, 1), new Point(90, 90, 1), new Point(50, 10, 1)
    ]);
    recognizer.AddGesture("Square", [
      new Point(10, 10, 1), new Point(90, 10, 1), new Point(90, 90, 1),
      new Point(10, 90, 1), new Point(10, 10, 1)
    ]);
    const circlePts = [];
    for (let i = 0; i <= 32; i++) {
      const theta = (i / 32) * Math.PI * 2;
      circlePts.push(new Point(50 + 40 * Math.cos(theta), 50 + 40 * Math.sin(theta), 1));
    }
    recognizer.AddGesture("Circle", circlePts);

    return recognizer;
  }

  // points: array of pdollar Point({X,Y,ID}) merged from every stroke in a cluster.
  function classifyShape(points, recognizer) {
    if (!points || points.length < 6) return null;

    const hull = convexHull(points);
    if (hull.length < 3) return null;

    const area = polygonArea(hull);
    const perimeter = polygonPerimeter(hull);
    if (perimeter < 1e-6) return null;

    const circularity = (4 * Math.PI * area) / (perimeter * perimeter); // 1.0 == perfect circle
    const corners = simplifyHullByAngle(hull, 25);
    
    let majorSides = 0;
    for (let i = 0; i < corners.length; i++) {
      const p1 = corners[i];
      const p2 = corners[(i + 1) % corners.length];
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      if (dist > 0.08 * perimeter) {
        majorSides++;
      }
    }

    let name = null;
    let score = 0;

    if (circularity > 0.86 && corners.length >= 5) {
      name = 'Circle';
      score = Math.min(1, circularity);
    } else if (majorSides === 3) {
      name = 'Triangle';
      score = 0.92;
    } else if (majorSides === 4) {
      name = 'Square';
      score = 0.92;
    }

    // Only consult $P when geometry is inconclusive
    if ((!name || score < 0.55) && recognizer) {
      const pResult = recognizer.Recognize(points);
      if (pResult.Name !== 'No match.' && pResult.Score > 0.4 && pResult.Score > score) {
        name = pResult.Name;
        score = pResult.Score;
      }
    }

    return (name && score > 0.4) ? { name, score } : null;
  }

  // ---------------- Spatio-temporal DBSCAN over strokes ----------------

  function bboxDistance(a, b) {
    const dx = Math.max(a.minX - b.maxX, b.minX - a.maxX, 0);
    const dy = Math.max(a.minY - b.maxY, b.minY - a.maxY, 0);
    return Math.sqrt(dx * dx + dy * dy);
  }

  function withinReach(a, b, eps, maxTimeGapMs) {
    if (bboxDistance(a.bbox, b.bbox) > eps) return false;
    const timeGap = Math.max(a.startTime, b.startTime) - Math.min(a.endTime, b.endTime);
    return timeGap <= maxTimeGapMs;
  }

  // Groups strokes that likely form one shape, transitively, using real
  // spatial proximity + a temporal gate (so two shapes drawn in the same
  // spot minutes apart never get merged).
  function clusterStrokes(strokes, eps, minPts, maxTimeGapMs) {
    const n = strokes.length;
    const labels = new Array(n).fill(0);
    let clusterId = 0;

    function regionQuery(idx) {
      const out = [];
      for (let j = 0; j < n; j++) {
        if (j !== idx && withinReach(strokes[idx], strokes[j], eps, maxTimeGapMs)) out.push(j);
      }
      return out;
    }

    for (let i = 0; i < n; i++) {
      if (labels[i] !== 0) continue;
      clusterId++;
      labels[i] = clusterId;
      const seeds = regionQuery(i);
      for (let k = 0; k < seeds.length; k++) {
        const j = seeds[k];
        if (labels[j] !== 0) continue;
        labels[j] = clusterId;
        const jNeighbors = regionQuery(j);
        if (jNeighbors.length + 1 >= minPts) {
          for (const nn of jNeighbors) if (!seeds.includes(nn)) seeds.push(nn);
        }
      }
    }

    const map = {};
    for (let i = 0; i < n; i++) (map[labels[i]] = map[labels[i]] || []).push(strokes[i]);
    return Object.values(map);
  }

  global.ShapeClassifier = {
    convexHull, polygonArea, polygonPerimeter, simplifyHullByAngle,
    computeInteriorAngles, createPrimitiveRecognizer, classifyShape,
    clusterStrokes, bboxDistance
  };

})(typeof self !== 'undefined' ? self : this);
