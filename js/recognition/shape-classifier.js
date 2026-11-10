// js/recognition/shape-classifier.js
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

  // Rotating-calipers minimum-area bounding rectangle. Rotation-invariant, which
  // is what makes the "fill ratio" discriminator below work at any orientation.
  function normalizeAngleDeg(angleDeg, periodDeg) {
    const period = Number.isFinite(periodDeg) && periodDeg > 0 ? periodDeg : 360;
    const angle = Number(angleDeg);
    if (!Number.isFinite(angle)) return null;
    let normalized = angle % period;
    if (normalized < 0) normalized += period;
    if (Math.abs(normalized - period) < 1e-9 || Math.abs(normalized) < 1e-9) normalized = 0;
    return normalized;
  }

  function minAreaRect(hull) {
    let best = {
      area: Infinity,
      long: 0,
      short: 0,
      edgeAngleDeg: 0,
      longAxisAngleDeg: 0,
      shortAxisAngleDeg: 90
    };
    for (let i = 0; i < hull.length; i++) {
      const a = hull[i], b = hull[(i + 1) % hull.length];
      const th = Math.atan2(b.y - a.y, b.x - a.x);
      const c = Math.cos(-th), s = Math.sin(-th);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const p of hull) {
        const u = p.x * c - p.y * s, v = p.x * s + p.y * c;
        if (u < x0) x0 = u; if (u > x1) x1 = u;
        if (v < y0) y0 = v; if (v > y1) y1 = v;
      }
      const w = x1 - x0, h = y1 - y0, area = w * h;
      if (area < best.area) {
        const edgeAngleDeg = th * 180 / Math.PI;
        const widthIsLong = w >= h;
        const longAxisAngleDeg = normalizeAngleDeg(edgeAngleDeg + (widthIsLong ? 0 : 90), 180);
        const shortAxisAngleDeg = normalizeAngleDeg(longAxisAngleDeg + 90, 180);
        const ux=Math.cos(th),uy=Math.sin(th),vx=-uy,vy=ux;
        const corners=[[x0,y0],[x1,y0],[x1,y1],[x0,y1]].map(([u,v])=>({x:u*ux+v*vx,y:u*uy+v*vy}));
        best = {
          area,
          long: Math.max(w, h),
          short: Math.min(w, h),
          edgeAngleDeg: normalizeAngleDeg(edgeAngleDeg, 180),
          longAxisAngleDeg,
          shortAxisAngleDeg,
          corners
        };
      }
    }
    return best;
  }

  // Uniform arc-length resampling of a CLOSED polygon. Decouples the corner
  // detector from hull vertex density, which is what made the old absolute
  // 25-degree threshold collapse on small shapes.
  function resampleClosed(poly, n) {
    const segs = [];
    let perimeter = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      segs.push(d);
      perimeter += d;
    }
    if (perimeter <= 0) return poly.slice();

    const step = perimeter / n;
    const out = [{ x: poly[0].x, y: poly[0].y }];
    let seg = 0, walked = 0, target = step;
    while (out.length < n && seg < poly.length) {
      const a = poly[seg], b = poly[(seg + 1) % poly.length];
      const d = segs[seg];
      if (d > 0 && walked + d >= target) {
        const t = (target - walked) / d;
        out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
        target += step;
      } else {
        walked += d;
        seg++;
      }
    }
    while (out.length < n) out.push({ x: poly[0].x, y: poly[0].y });
    return out;
  }

  // Chaikin-style smoothing pass over a closed contour. Removes pen tremor so
  // the corner detector measures intended direction changes, not wobble.
  function smoothClosed(pts, passes) {
    let cur = pts;
    for (let k = 0; k < passes; k++) {
      const n = cur.length;
      const out = new Array(n);
      for (let i = 0; i < n; i++) {
        const a = cur[(i - 1 + n) % n], b = cur[i], c = cur[(i + 1) % n];
        out[i] = { x: (a.x + 2 * b.x + c.x) / 4, y: (a.y + 2 * b.y + c.y) / 4 };
      }
      cur = out;
    }
    return cur;
  }

  function perpendicularDistance(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const n = Math.hypot(dx, dy);
    if (n === 0) return Math.hypot(p.x - a.x, p.y - a.y);
    return Math.abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x) / n;
  }

  // Ramer-Douglas-Peucker polyline simplification.
  function simplifyRDP(pts, epsilon) {
    if (pts.length < 3) return pts.slice();
    let maxDist = 0, index = 0;
    const first = pts[0], last = pts[pts.length - 1];
    for (let i = 1; i < pts.length - 1; i++) {
      const d = perpendicularDistance(pts[i], first, last);
      if (d > maxDist) { maxDist = d; index = i; }
    }
    if (maxDist > epsilon) {
      const left = simplifyRDP(pts.slice(0, index + 1), epsilon);
      const right = simplifyRDP(pts.slice(index), epsilon);
      return left.slice(0, -1).concat(right);
    }
    return [first, last];
  }

  // RMS radial error of the hull against its best-fit ellipse (via the second
  // moment / covariance of the hull vertices). Near 0 for a true ellipse at any
  // aspect ratio or rotation; large for irregular blobs. This is what keeps a
  // lumpy closed scribble from passing as a circle.
  function ellipseResidual(hull) {
    const n = hull.length;
    let cx = 0, cy = 0;
    for (const p of hull) { cx += p.x; cy += p.y; }
    cx /= n; cy /= n;

    let sxx = 0, syy = 0, sxy = 0;
    for (const p of hull) {
      const dx = p.x - cx, dy = p.y - cy;
      sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
    }
    sxx /= n; syy /= n; sxy /= n;

    const trace = sxx + syy;
    const det = sxx * syy - sxy * sxy;
    const disc = Math.sqrt(Math.max(0, trace * trace / 4 - det));
    const major = Math.sqrt(Math.max(1e-9, trace / 2 + disc)) * Math.SQRT2;
    const minor = Math.sqrt(Math.max(1e-9, trace / 2 - disc)) * Math.SQRT2;
    const theta = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    const cos = Math.cos(theta), sin = Math.sin(theta);

    let err = 0;
    for (const p of hull) {
      const dx = p.x - cx, dy = p.y - cy;
      const u = dx * cos + dy * sin;
      const v = -dx * sin + dy * cos;
      const r = Math.sqrt((u / major) * (u / major) + (v / minor) * (v / minor));
      err += (r - 1) * (r - 1);
    }
    return Math.sqrt(err / n);
  }

  // Merges consecutive near-collinear vertices of a closed polygon, so one
  // conceptual edge broken into several RDP segments counts as a single side.
  function mergeCollinear(poly, maxTurnDeg) {
    const out = poly.slice();
    let changed = true;
    while (changed && out.length > 3) {
      changed = false;
      for (let i = 0; i < out.length; i++) {
        const a = out[(i - 1 + out.length) % out.length];
        const b = out[i];
        const c = out[(i + 1) % out.length];
        let t = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x);
        while (t > Math.PI) t -= 2 * Math.PI;
        while (t < -Math.PI) t += 2 * Math.PI;
        if (Math.abs(t) * 180 / Math.PI < maxTurnDeg) {
          out.splice(i, 1);
          changed = true;
          break;
        }
      }
    }
    return out;
  }

  // Two independent measurements of the outline:
  //
  //  straightFraction - how much of the perimeter sits on long straight runs.
  //    This is the round-vs-polygonal test. A wobbly hand-drawn circle still
  //    has no long straight runs (< 0.70), while every polygon is dominated
  //    by them (> 0.87). Uses a tight RDP tolerance and a perimeter-relative
  //    side length so it stays scale- and rotation-invariant.
  //
  //  sides - the dominant edge count, used only once we know it IS polygonal.
  //    Uses a looser RDP tolerance plus collinear merging, which makes the
  //    count stable: triangle 3, square/rect 4, pentagon 5, hexagon 6, and a
  //    very elongated rectangle 2 (its short ends fall below the threshold).
  function outlineStructure(hull, diagonal, perimeter) {
    const fine = simplifyRDP(hull.concat([hull[0]]), 0.02 * diagonal);
    fine.pop();
    let straightLength = 0;
    for (let i = 0; i < fine.length; i++) {
      const a = fine[i], b = fine[(i + 1) % fine.length];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      if (d > 0.12 * perimeter) straightLength += d;
    }

    const coarse = mergeCollinear(
      (function () { const c = simplifyRDP(hull.concat([hull[0]]), 0.05 * diagonal); c.pop(); return c; })(),
      30
    );
    let sides = 0;
    for (let i = 0; i < coarse.length; i++) {
      const a = coarse[i], b = coarse[(i + 1) % coarse.length];
      if (Math.hypot(b.x - a.x, b.y - a.y) > 0.15 * diagonal) sides++;
    }

    return { straightFraction: straightLength / Math.max(1e-6, perimeter), sides };
  }

  // Counts genuine corners via turn angle over an arc-length window plus
  // non-maximum suppression, on a smoothed, uniformly resampled contour.
  // Replaces the old `majorSides` hull-edge count, which mistook
  // noise-induced hull vertices for real direction changes.
  function countCorners(hull, opts) {
    const N = (opts && opts.samples) || 64;
    const win = (opts && opts.window) || 4;
    const minTurnDeg = (opts && opts.minTurnDeg) || 30;
    const suppress = (opts && opts.suppress) || 4;
    const passes = (opts && opts.smoothing != null) ? opts.smoothing : 3;

    const rs = smoothClosed(resampleClosed(hull, N), passes);
    const turn = new Array(N);
    for (let i = 0; i < N; i++) {
      const a = rs[(i - win + N) % N], b = rs[i], c = rs[(i + win) % N];
      let t = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x);
      while (t > Math.PI) t -= 2 * Math.PI;
      while (t < -Math.PI) t += 2 * Math.PI;
      turn[i] = Math.abs(t);
    }

    const minTurn = minTurnDeg * Math.PI / 180;
    let corners = 0;
    for (let i = 0; i < N; i++) {
      if (turn[i] < minTurn) continue;
      let isPeak = true;
      for (let k = -suppress; k <= suppress; k++) {
        if (turn[(i + k + N) % N] > turn[i]) { isPeak = false; break; }
      }
      if (isPeak) corners++;
    }
    return corners;
  }

  // Total length of ink actually laid down, across every stroke in the cluster.
  function inkPathLength(strokePoints) {
    let total = 0;
    for (const stroke of strokePoints) {
      for (let i = 1; i < stroke.length; i++) {
        total += Math.hypot(stroke[i].x - stroke[i - 1].x, stroke[i].y - stroke[i - 1].y);
      }
    }
    return total;
  }

  // Estimate intended pen-path length after removing high-frequency pointer
  // noise. Samples are first placed on a fixed CSS arc-length grid, then a
  // short triangular moving average suppresses jitter whose spatial scale is
  // below the grid window. Unlike a permissive raw-length threshold, this
  // leaves real retracing and oversketch loops in the measured path.
  function smoothPathForMeasurement(path, zoom) {
    if(!Array.isArray(path)||path.length<4)return path||[];
    const rawLength=inkPathLength([path]);if(!(rawLength>0))return path;
    const count=Math.max(5,Math.min(4096,Math.ceil(rawLength*(zoom>0?zoom:1)/TUNING.INK_LENGTH_SAMPLE_SPACING_CSS)+1));
    const sampled=resampleOpenPath(path,count),radius=TUNING.INK_LENGTH_SMOOTHING_RADIUS_SAMPLES;
    if(sampled.length<radius*2+3)return sampled;
    const smoothed=sampled.map((_,i)=>{let x=0,y=0,wSum=0;for(let k=-radius;k<=radius;k++){const at=Math.max(0,Math.min(sampled.length-1,i+k)),w=radius+1-Math.abs(k);x+=sampled[at].x*w;y+=sampled[at].y*w;wSum+=w;}return{x:x/wSum,y:y/wSum};});
    // Preserve actual start/end positions for closure and path accounting.
    smoothed[0]=sampled[0];smoothed[smoothed.length-1]=sampled[sampled.length-1];
    return smoothed;
  }

  function measurementPoints(strokePaths, zoom) {
    return (strokePaths||[]).flatMap(path=>smoothPathForMeasurement(path, zoom));
  }

  function estimatedInkPathLength(strokePaths, zoom) {
    return (strokePaths||[]).reduce((total,path)=>total+inkPathLength([smoothPathForMeasurement(path, zoom)]),0);
  }

  // Splits a merged $P-style point cloud back into per-stroke arrays by ID.
  function splitByStrokeId(points) {
    const out = [];
    let current = null, lastId = null;
    for (const p of points) {
      if (p.ID !== lastId) {
        current = [];
        out.push(current);
        lastId = p.ID;
      }
      current.push({ x: p.X, y: p.Y });
    }
    return out;
  }

  function resampleOpenPath(path, count) {
    if (path.length <= 2 || count <= 2) return path.length ? [path[0], path[path.length - 1]] : [];
    const cumulative=[0];for(let i=1;i<path.length;i++)cumulative.push(cumulative[i-1]+Math.hypot(path[i].x-path[i-1].x,path[i].y-path[i-1].y));
    const total=cumulative[cumulative.length-1];if(!(total>0))return[path[0],path[path.length-1]];
    const out=[];let segment=1;for(let i=0;i<count;i++){const target=total*i/(count-1);while(segment<cumulative.length-1&&cumulative[segment]<target)segment++;const a=path[Math.max(0,segment-1)],b=path[segment],span=cumulative[segment]-cumulative[segment-1],t=span>0?(target-cumulative[segment-1])/span:0;out.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});}return out;
  }

  function resampleInkPaths(paths,maxPoints=256){
    const lengths=paths.map(path=>path.reduce((sum,p,i)=>i?sum+Math.hypot(p.x-path[i-1].x,p.y-path[i-1].y):0,0)),total=lengths.reduce((a,b)=>a+b,0);
    if(!paths.length||!total)return[];
    const minTotal=Math.min(maxPoints,paths.reduce((n,p)=>n+(p.length>1?2:1),0));
    const remaining=Math.max(0,maxPoints-minTotal),counts=paths.map((path,i)=>path.length>1?2:1);
    if(remaining){for(let i=0;i<paths.length;i++)counts[i]+=Math.floor(remaining*lengths[i]/total);let left=maxPoints-counts.reduce((a,b)=>a+b,0);for(let i=0;left>0&&i<paths.length;i=(i+1)%paths.length)if(lengths[i]>0){counts[i]++;left--;}}
    while(counts.reduce((a,b)=>a+b,0)>maxPoints){let longest=-1;for(let i=0;i<counts.length;i++)if(counts[i]>2&&(longest<0||counts[i]>counts[longest]))longest=i;if(longest<0)break;counts[longest]--;}
    return paths.flatMap((path,i)=>resampleOpenPath(path,counts[i]));
  }

  function ellipseModel(hull){
    const n=hull.length;if(n<3)return null;let cx=0,cy=0;for(const p of hull){cx+=p.x;cy+=p.y;}cx/=n;cy/=n;
    let sxx=0,syy=0,sxy=0;for(const p of hull){const x=p.x-cx,y=p.y-cy;sxx+=x*x;syy+=y*y;sxy+=x*y;}sxx/=n;syy/=n;sxy/=n;
    const trace=sxx+syy,det=sxx*syy-sxy*sxy,disc=Math.sqrt(Math.max(0,trace*trace/4-det)),a=Math.sqrt(Math.max(1e-9,trace/2+disc))*Math.SQRT2,b=Math.sqrt(Math.max(1e-9,trace/2-disc))*Math.SQRT2;
    return{cx,cy,a,b,theta:.5*Math.atan2(2*sxy,sxx-syy)};
  }

  function outlineFit(name,hull,strokePaths,diagonal,scaleSummary){
    const points=resampleInkPaths(strokePaths,TUNING.MAX_FIT_POINTS);if(points.length<8)return{accepted:false,reason:'too-few-fit-points',pointCount:points.length};
    const scale=Number.isFinite(scaleSummary&&scaleSummary.median)&&scaleSummary.median>0?scaleSummary.median:1,diagonalCss=diagonal*scale,small=diagonalCss<TUNING.SMALL_SHAPE_DIAGONAL_CSS,rmsRatio=small?TUNING.SMALL_MAX_BOUNDARY_RMS_DIAGONAL:name==='Circle'?TUNING.CIRCLE_MAX_BOUNDARY_RMS_DIAGONAL:TUNING.MAX_BOUNDARY_RMS_DIAGONAL,p90Ratio=small?TUNING.SMALL_MAX_BOUNDARY_P90_DIAGONAL:name==='Circle'?TUNING.CIRCLE_MAX_BOUNDARY_P90_DIAGONAL:TUNING.MAX_BOUNDARY_P90_DIAGONAL,toleranceCss=Math.max(1.5,rmsRatio*diagonalCss),toleranceWorld=toleranceCss/scale,p90LimitCss=Math.max(3,p90Ratio*diagonalCss),distances=[],coveredBins=new Set();let edgeCovered=[],boundaryLength=0;
    if(name==='Circle'){
      const model=ellipseModel(measurementPoints(strokePaths, scale));if(!model)return{accepted:false,reason:'incompatible-topology'};
      const c=Math.cos(model.theta),s=Math.sin(model.theta),bins=64;
      boundaryLength=2*Math.PI*Math.sqrt((model.a*model.a+model.b*model.b)/2);
      const supportRadius=Math.max(1,Math.ceil(toleranceWorld/boundaryLength*bins));
      for(const p of points){const dx=p.x-model.cx,dy=p.y-model.cy,u=dx*c+dy*s,v=-dx*s+dy*c,q=Math.sqrt((u/model.a)**2+(v/model.b)**2),nx=u/(model.a*model.a),ny=v/(model.b*model.b),gradient=Math.hypot(nx,ny),distance=gradient>1e-9?Math.abs(q-1)/gradient:Infinity;distances.push(distance);if(distance<=toleranceWorld){const angle=Math.atan2(v/model.b,u/model.a),idx=Math.floor((((angle/(2*Math.PI))+1)%1)*bins);for(let delta=-supportRadius;delta<=supportRadius;delta++)coveredBins.add((idx+delta+bins)%bins);}}
    }else{
      let vertices;
      if(name==='Triangle')vertices=triangleVerticesFromHull(hull,diagonal);
      else vertices=minAreaRect(hull).corners;
      if(!vertices||vertices.length!==(name==='Triangle'?3:4))return{accepted:false,reason:'incompatible-topology',vertexCount:vertices&&vertices.length};
      const segments=vertices.map((a,i)=>({a,b:vertices[(i+1)%vertices.length],bins:new Set()}));boundaryLength=segments.reduce((sum,e)=>sum+Math.hypot(e.b.x-e.a.x,e.b.y-e.a.y),0);
      for(const p of points){let best=Infinity,bestSegment=-1,bestT=0;for(let i=0;i<segments.length;i++){const e=segments[i],dx=e.b.x-e.a.x,dy=e.b.y-e.a.y,len2=dx*dx+dy*dy,t=len2>0?Math.max(0,Math.min(1,((p.x-e.a.x)*dx+(p.y-e.a.y)*dy)/len2)):0,d=Math.hypot(p.x-(e.a.x+t*dx),p.y-(e.a.y+t*dy));if(d<best){best=d;bestSegment=i;bestT=t;}}distances.push(best);if(best<=toleranceWorld&&bestSegment>=0){const bins=segments[bestSegment].bins,len=Math.sqrt((segments[bestSegment].b.x-segments[bestSegment].a.x)**2+(segments[bestSegment].b.y-segments[bestSegment].a.y)**2),idx=Math.min(63,Math.floor(bestT*64)),support=Math.max(1,Math.ceil(toleranceWorld/Math.max(1e-9,len)*64));for(let delta=-support;delta<=support;delta++)bins.add(Math.max(0,Math.min(63,idx+delta)));}}
      edgeCovered=segments.map(e=>e.bins.size/64);for(let i=0;i<segments.length;i++)for(const bin of segments[i].bins)coveredBins.add(i*64+bin);
    }
    const sorted=distances.slice().sort((a,b)=>a-b),rmsCss=Math.sqrt(distances.reduce((sum,d)=>sum+d*d,0)/Math.max(1,distances.length))*scale,p90Css=(sorted[Math.min(sorted.length-1,Math.floor(.9*sorted.length))]||0)*scale,coverage=name==='Circle'?coveredBins.size/64:coveredBins.size/(edgeCovered.length*64),minEdgeCoverage=edgeCovered.length?Math.min(...edgeCovered):coverage,inkPerimeterRatio=estimatedInkPathLength(strokePaths, scale)/Math.max(1e-9,boundaryLength),rawInkPerimeterRatio=inkPathLength(strokePaths)/Math.max(1e-9,boundaryLength);
    const reason=rmsCss>toleranceCss?'excessive-boundary-error':p90Css>p90LimitCss?'excessive-boundary-error':coverage<TUNING.MIN_OUTLINE_COVERAGE?'insufficient-outline-coverage':minEdgeCoverage<TUNING.MIN_EDGE_COVERAGE?'insufficient-edge-coverage':inkPerimeterRatio<TUNING.MIN_INK_RATIO||inkPerimeterRatio>TUNING.MAX_INK_RATIO?'incompatible-topology':null;
    return{accepted:!reason,reason,pointCount:points.length,boundaryRmsCss:rmsCss,boundaryP90Css:p90Css,coverage,minEdgeCoverage,inkPerimeterRatio,rawInkPerimeterRatio,toleranceCss,p90LimitCss};
  }

  // ---------------- $P ensemble (fallback only) ----------------

  function createPrimitiveRecognizer() {
    const recognizer = new PDollarRecognizer();
    // NOTE: DeleteUserGestures() only truncates back to the 16 BUILT-IN $P
    // templates ("line", "arrowhead", "P", "X"...), which then compete with -
    // and frequently beat - our three primitives, causing legitimate shapes to
    // resolve to a name the HUD ignores. Clear the array outright instead.
    recognizer.PointClouds.length = 0;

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

  // ---------------- Variation measurement helpers ----------------

  const VARIATION_TUNING = {
    SIZE_SCALE_SPREAD_MAX_RATIO: 1.05,
    ORIENTATION_ASPECT_THRESHOLD: 1.12,
    TRIANGLE_EQUAL_SIDE_REL_TOLERANCE: 0.08
  };

  function median(values) {
    if (!Array.isArray(values) || values.length === 0) return null;
    const sorted = values.filter(v => Number.isFinite(v) && v > 0).slice().sort((a, b) => a - b);
    if (sorted.length === 0) return null;
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }

  function summarizeSourceScales(strokes, fallbackScale) {
    const nominal = [];
    let min = Infinity, max = -Infinity;
    if (Array.isArray(strokes)) {
      for (const stroke of strokes) {
        if (!stroke) continue;
        const scale = Number(stroke.scale);
        if (Number.isFinite(scale) && scale > 0) nominal.push(scale);
        const localMin = Number(stroke.scaleMin);
        const localMax = Number(stroke.scaleMax);
        const lo = Number.isFinite(localMin) && localMin > 0 ? localMin : scale;
        const hi = Number.isFinite(localMax) && localMax > 0 ? localMax : scale;
        if (Number.isFinite(lo) && lo > 0) min = Math.min(min, lo);
        if (Number.isFinite(hi) && hi > 0) max = Math.max(max, hi);
      }
    }
    const fallback = Number.isFinite(fallbackScale) && fallbackScale > 0 ? fallbackScale : 1;
    if (nominal.length === 0) nominal.push(fallback);
    if (!Number.isFinite(min)) min = Math.min(...nominal);
    if (!Number.isFinite(max)) max = Math.max(...nominal);
    const med = median(nominal) || fallback;
    const ratio = min > 0 ? max / min : Infinity;
    return {
      count: nominal.length,
      min,
      max,
      median: med,
      ratio,
      consistent: Number.isFinite(ratio) && ratio <= VARIATION_TUNING.SIZE_SCALE_SPREAD_MAX_RATIO
    };
  }

  function normalizeScaleSummary(summary, fallbackScale) {
    if (summary && typeof summary === 'object') {
      const min = Number(summary.min), max = Number(summary.max), med = Number(summary.median);
      if (Number.isFinite(min) && min > 0 && Number.isFinite(max) && max > 0 && Number.isFinite(med) && med > 0) {
        const ratio = max / min;
        return {
          count: Number.isInteger(summary.count) && summary.count > 0 ? summary.count : 1,
          min,
          max,
          median: med,
          ratio,
          consistent: ratio <= VARIATION_TUNING.SIZE_SCALE_SPREAD_MAX_RATIO
        };
      }
    }
    return summarizeSourceScales(null, fallbackScale);
  }

  function triangleVerticesFromHull(hull, diagonal) {
    if (!Array.isArray(hull) || hull.length < 3) return null;
    let candidates = hull.slice();
    if (hull.length > 3) {
      const closed = simplifyRDP(hull.concat([hull[0]]), Math.max(1e-9, 0.05 * diagonal));
      if (closed.length > 1) closed.pop();
      candidates = mergeCollinear(closed.length >= 3 ? closed : hull, 30);
      if (candidates.length < 3) candidates = hull.slice();
    }

    if (candidates.length === 3) return candidates.map(p => ({ x: p.x, y: p.y }));

    // The shape already passed the three-side gate. If tremor leaves extra
    // hull vertices, the maximum-area triple recovers the dominant corners
    // without changing recognition itself.
    let best = null;
    let bestArea = -Infinity;
    const n = candidates.length;
    for (let i = 0; i < n - 2; i++) {
      for (let j = i + 1; j < n - 1; j++) {
        for (let k = j + 1; k < n; k++) {
          const a = candidates[i], b = candidates[j], c = candidates[k];
          const area2 = Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
          if (area2 > bestArea) {
            bestArea = area2;
            best = [a, b, c];
          }
        }
      }
    }
    return best ? best.map(p => ({ x: p.x, y: p.y })) : null;
  }

  function pointAngleFromBaseMidpoint(apex, baseA, baseB, periodDeg) {
    const midX = (baseA.x + baseB.x) / 2;
    const midY = (baseA.y + baseB.y) / 2;
    return normalizeAngleDeg(Math.atan2(apex.y - midY, apex.x - midX) * 180 / Math.PI, periodDeg);
  }

  function relativeDifference(a, b) {
    const mean = (Math.abs(a) + Math.abs(b)) / 2;
    return mean > 1e-9 ? Math.abs(a - b) / mean : 0;
  }

  function triangleRotationAndRatio(vertices) {
    if (!vertices || vertices.length !== 3) {
      return {
        rotation: { defined: false, degrees: null, periodDegrees: null, mode: 'triangle-unavailable', geometricUndefined: false },
        sideRatio: null
      };
    }

    const [a, b, c] = vertices;
    const ab = Math.hypot(b.x - a.x, b.y - a.y);
    const bc = Math.hypot(c.x - b.x, c.y - b.y);
    const ca = Math.hypot(a.x - c.x, a.y - c.y);
    const lengths = [ab, bc, ca];
    const minSide = Math.min(...lengths);
    const maxSide = Math.max(...lengths);
    if (!(minSide > 1e-9) || !Number.isFinite(maxSide)) {
      return {
        rotation: { defined: false, degrees: null, periodDegrees: null, mode: 'triangle-unavailable', geometricUndefined: false },
        sideRatio: null
      };
    }

    const sideRatio = maxSide / minSide;
    const tol = VARIATION_TUNING.TRIANGLE_EQUAL_SIDE_REL_TOLERANCE;
    const equilateral = sideRatio <= 1 + tol;

    let apex, baseA, baseB, mode, period;
    if (equilateral) {
      const longest = lengths.indexOf(maxSide);
      if (longest === 0) { baseA = a; baseB = b; apex = c; }
      else if (longest === 1) { baseA = b; baseB = c; apex = a; }
      else { baseA = c; baseB = a; apex = b; }
      mode = 'triangle-equilateral-120';
      period = 120;
    } else if (relativeDifference(ab, ca) <= tol) {
      apex = a; baseA = b; baseB = c; mode = 'triangle-apex-360'; period = 360;
    } else if (relativeDifference(ab, bc) <= tol) {
      apex = b; baseA = a; baseB = c; mode = 'triangle-apex-360'; period = 360;
    } else if (relativeDifference(bc, ca) <= tol) {
      apex = c; baseA = a; baseB = b; mode = 'triangle-apex-360'; period = 360;
    } else {
      const longest = lengths.indexOf(maxSide);
      if (longest === 0) { baseA = a; baseB = b; apex = c; }
      else if (longest === 1) { baseA = b; baseB = c; apex = a; }
      else { baseA = c; baseB = a; apex = b; }
      mode = 'triangle-apex-360';
      period = 360;
    }

    return {
      rotation: {
        defined: true,
        degrees: pointAngleFromBaseMidpoint(apex, baseA, baseB, period),
        periodDegrees: period,
        mode,
        geometricUndefined: false
      },
      sideRatio
    };
  }

  function shapeVariation(name, hull, area, mar, diagonal, opts) {
    const o = opts || {};
    const fallbackScale = Number.isFinite(o.scale) && o.scale > 0 ? o.scale : 1;
    const scaleSummary = normalizeScaleSummary(o.sourceScaleSummary, fallbackScale);
    const sizeWorld = Math.sqrt(Math.max(0, area));
    const sizeMeasurable = scaleSummary.consistent && Number.isFinite(sizeWorld) && sizeWorld > 0;
    const sizeCssPx = sizeMeasurable ? sizeWorld * scaleSummary.median : null;
    const aspectRatio = mar.long / Math.max(1e-9, mar.short);

    let rotation;
    let triangleSideRatio = null;

    if (name === 'Square') {
      if (aspectRatio > VARIATION_TUNING.ORIENTATION_ASPECT_THRESHOLD) {
        rotation = {
          defined: true,
          degrees: normalizeAngleDeg(mar.longAxisAngleDeg, 180),
          periodDegrees: 180,
          mode: 'rectangle-long-axis-180',
          geometricUndefined: false
        };
      } else {
        rotation = {
          defined: true,
          degrees: normalizeAngleDeg(mar.edgeAngleDeg, 90),
          periodDegrees: 90,
          mode: 'square-side-axis-90',
          geometricUndefined: false
        };
      }
    } else if (name === 'Circle') {
      if (aspectRatio >= VARIATION_TUNING.ORIENTATION_ASPECT_THRESHOLD) {
        rotation = {
          defined: true,
          degrees: normalizeAngleDeg(mar.longAxisAngleDeg, 180),
          periodDegrees: 180,
          mode: 'ellipse-long-axis-180',
          geometricUndefined: false
        };
      } else {
        rotation = {
          defined: false,
          degrees: null,
          periodDegrees: null,
          mode: 'round',
          geometricUndefined: true
        };
      }
    } else if (name === 'Triangle') {
      const tri = triangleRotationAndRatio(triangleVerticesFromHull(hull, diagonal));
      rotation = tri.rotation;
      triangleSideRatio = tri.sideRatio;
    } else {
      rotation = { defined: false, degrees: null, periodDegrees: null, mode: 'unknown', geometricUndefined: false };
    }

    return {
      areaWorld: area,
      sizeWorld,
      sizeCssPx,
      sizeMeasurable,
      sizeUnavailableReason: sizeMeasurable ? null : 'scale-spread',
      aspectRatio,
      triangleSideRatio,
      rotation,
      sourceScale: scaleSummary
    };
  }


  // Phase 8 relationship metadata is derived only after recognition succeeds.
  // It never participates in primitive classification.
  function compactConvexPolygon(hull, maxVertices) {
    const limit = Number.isInteger(maxVertices) && maxVertices >= 3 ? maxVertices : 24;
    if (!Array.isArray(hull) || hull.length <= limit) return (hull || []).map(p => ({ x: p.x, y: p.y }));
    const out = [];
    for (let i = 0; i < limit; i++) {
      const index = Math.floor(i * hull.length / limit);
      const p = hull[Math.min(hull.length - 1, index)];
      out.push({ x: p.x, y: p.y });
    }
    return out;
  }

  function polygonCentroid(poly) {
    let twiceArea = 0, cx = 0, cy = 0;
    for (let i = 0; i < poly.length; i++) {
      const j = (i + 1) % poly.length;
      const cross = poly[i].x * poly[j].y - poly[j].x * poly[i].y;
      twiceArea += cross;
      cx += (poly[i].x + poly[j].x) * cross;
      cy += (poly[i].y + poly[j].y) * cross;
    }
    if (Math.abs(twiceArea) < 1e-12) {
      let sx = 0, sy = 0;
      for (const p of poly) { sx += p.x; sy += p.y; }
      return { x: sx / Math.max(1, poly.length), y: sy / Math.max(1, poly.length) };
    }
    return { x: cx / (3 * twiceArea), y: cy / (3 * twiceArea) };
  }

  function relationshipGeometry(hull, points) {
    const polygon = compactConvexPolygon(hull, 24);
    if (polygon.length < 3) return null;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const flat = [];
    for (const p of polygon) {
      minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
      flat.push(p.x, p.y);
    }
    const areaWorld = polygonArea(polygon);
    const diagonalWorld = Math.hypot(maxX - minX, maxY - minY);
    if (!(areaWorld > 0) || !(diagonalWorld > 0)) return null;
    const sourceStrokeIds = [];
    const seen = new Set();
    for (const p of points || []) {
      const id = Number(p && p.ID);
      if (Number.isFinite(id) && !seen.has(id)) { seen.add(id); sourceStrokeIds.push(id); }
      if (sourceStrokeIds.length >= 16) break;
    }
    return {
      centroidWorld: polygonCentroid(polygon),
      bboxWorld: { minX, minY, maxX, maxY },
      areaWorld,
      diagonalWorld,
      polygonWorld: flat,
      sourceStrokeIds
    };
  }

  // ---------------- Tunable thresholds ----------------

  const TUNING = {
    MIN_POINTS: 8,
    MIN_AREA: 60,
    MIN_DIAGONAL: 24,
    TINY_MARK_DIAGONAL: 8,
    MAX_FIT_POINTS: 256,
    INK_LENGTH_SAMPLE_SPACING_CSS: 2,
    INK_LENGTH_SMOOTHING_RADIUS_SAMPLES: 2,
    POLYGON_SIMPLIFY_DIAGONAL: .07,
    SMALL_SHAPE_DIAGONAL_CSS: 64,
    SMALL_POLYGON_SIMPLIFY_DIAGONAL: .055,
    MAX_BOUNDARY_RMS_DIAGONAL: .035,
    CIRCLE_MAX_BOUNDARY_RMS_DIAGONAL: .06,
    SMALL_MAX_BOUNDARY_RMS_DIAGONAL: .055,
    MAX_BOUNDARY_P90_DIAGONAL: .07,
    CIRCLE_MAX_BOUNDARY_P90_DIAGONAL: .14,
    SMALL_MAX_BOUNDARY_P90_DIAGONAL: .10,
    MIN_OUTLINE_COVERAGE: .80,
    MIN_EDGE_COVERAGE: .65,
    MIN_FIT_MARGIN: .08,
    MAX_CLOSURE: 0.50,      // gap between first/last point / bbox diagonal
    MIN_INK_RATIO: 0.78,    // ink length / hull perimeter
    MAX_INK_RATIO: 1.45,
    // pi/4 ~= 0.785 is the exact fill of any ellipse in its min-area rect.
    // The window is tight enough to exclude a hexagon (~0.756) and a
    // pentagon (~0.70), which the old circularity test counted as circles.
    CIRCLE_FILL_MIN: 0.77,
    CIRCLE_FILL_MAX: 0.83,
    CIRCLE_MAX_ELLIPSE_RMS: 0.18, // allows ordinary jitter while the full-boundary fit rejects lumpy loops
    SMALL_CIRCLE_MAX_ELLIPSE_RMS: 0.18,
    MAX_ROUND_STRAIGHTNESS: 0.65, // Rejects lumpy round-fill blobs while retaining jittered true circles.
    TRIANGLE_FILL_MAX: 0.70,
    RECT_FILL_MIN: 0.84,
    RECT_MIN_ELONGATION: 4  // a very long rect resolves to 2 dominant sides
  };

  // points: array of pdollar Point({X,Y,ID}) merged from every stroke in a cluster.
  // opts.scale: zoom factor the points were captured at (world = screen / scale).
  // The absolute size floor is in world units, so scale it down when zoomed in
  // to keep "reject accidental small marks" tracking on-screen size.
  function classifyShape(points, recognizer, debug, opts) {
    const o = opts || {};
    const zoom = o.scale != null && o.scale > 0 ? o.scale : 1;
    const T = TUNING;
    const minArea = T.MIN_AREA / (zoom * zoom);
    const minDiagonal = T.MIN_DIAGONAL / zoom;
    const reject = (reason, extra) =>
      debug ? Object.assign({ name: null, reason }, extra || {}) : null;

    if (!points || points.length < T.MIN_POINTS) return reject('too-few-points');

    const hull = convexHull(points);
    if (hull.length < 3) return reject('degenerate-hull');

    const area = polygonArea(hull);
    const perimeter = polygonPerimeter(hull);
    if (perimeter < 1e-6) return reject('zero-perimeter');

    // --- Size floor: below this, jitter dominates geometry (was ~56% accurate) ---
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of hull) {
      if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
    }
    const diagonal = Math.hypot(maxX - minX, maxY - minY);
    if (area < minArea || diagonal < minDiagonal) return reject('too-small', { area, diagonal });
    if (diagonal * zoom < T.TINY_MARK_DIAGONAL) return reject('too-small', { area, diagonal, tinyMark:true });

    const strokePoints = splitByStrokeId(points);

    // --- Gate 1: closure. A shape is a closed loop; a line/arc/letter is not. ---
    // Only applied to single-stroke input: a shape built from several strokes
    // legitimately starts and ends in different places.
    if (strokePoints.length === 1) {
      const first = strokePoints[0][0];
      const last = strokePoints[0][strokePoints[0].length - 1];
      const closure = Math.hypot(last.x - first.x, last.y - first.y) / diagonal;
      if (closure > T.MAX_CLOSURE) return reject('open-contour', { closure });
    }

    // --- Gate 2: ink coverage. Does the ink actually trace the hull it claims? ---
    // An X or an L encloses a large hull the pen never travelled around.
    const rawInkLength=inkPathLength(strokePoints),inkLength=estimatedInkPathLength(strokePoints, zoom);
    const inkRatio = inkLength / perimeter;
    if (inkRatio < T.MIN_INK_RATIO || inkRatio > T.MAX_INK_RATIO) {
      return reject('ink-hull-mismatch', { inkRatio,rawInkRatio:rawInkLength/perimeter });
    }

    // --- Discriminate on rotation-invariant fill ratio + outline structure ---
    const mar = minAreaRect(hull);
    const fillRatio = area / Math.max(1e-6, mar.area);
    const elongation = mar.long / Math.max(1e-6, mar.short);
    const structure = outlineStructure(hull, diagonal, perimeter);
    const corners = countCorners(hull);
    const ellipseRms = ellipseResidual(hull);

    const metrics = {
      fillRatio, corners, inkRatio, rawInkRatio:rawInkLength/perimeter, area, diagonal, elongation, ellipseRms,
      straightFraction: structure.straightFraction, sides: structure.sides
    };

    // Fill ratio is the primary discriminator and is decisive on its own:
    // every ellipse fills exactly pi/4 (~0.785) of its minimum-area rectangle,
    // every rectangle fills ~1.0, and every triangle ~0.5 - all three
    // independent of rotation and aspect ratio. The outline measurements are
    // then used only to confirm, and to reject look-alikes (hexagons and
    // lumpy scribbles both land near the circle's fill band).
    let name = null, score = 0;

    if (fillRatio > T.RECT_FILL_MIN &&
        (structure.sides === 4 ||
         (structure.sides === 2 && elongation > T.RECT_MIN_ELONGATION))) {
      name = 'Square';
      score = Math.max(0.5, fillRatio);

    } else if (fillRatio < T.TRIANGLE_FILL_MAX && structure.sides === 3) {
      name = 'Triangle';                                  // ideal fill 0.5
      score = Math.max(0.5, 1 - Math.abs(fillRatio - 0.5) * 2);

    } else if (fillRatio > T.CIRCLE_FILL_MIN && fillRatio < T.CIRCLE_FILL_MAX &&
               ellipseRms < (diagonal * zoom < T.SMALL_SHAPE_DIAGONAL_CSS ? T.SMALL_CIRCLE_MAX_ELLIPSE_RMS : T.CIRCLE_MAX_ELLIPSE_RMS) &&
               structure.straightFraction < T.MAX_ROUND_STRAIGHTNESS) {
      name = 'Circle';
      score = Math.max(0.5, 1 - Math.abs(fillRatio - Math.PI / 4) * 4);

    } else {
      // Pentagons, hexagons, stars, lumpy scribbles, and anything whose fill
      // contradicts its outline are deliberately NOT forced into one of the
      // three buckets. This rejection stage is the core precision fix.
      return reject('no-primitive-match', metrics);
    }

    const scaleSummary=normalizeScaleSummary(o.sourceScaleSummary,zoom),fit=outlineFit(name,hull,strokePoints,diagonal,scaleSummary);
    metrics.outlineFit=fit;
    if(!fit.accepted)return reject(fit.reason||'incompatible-topology',metrics);

    const variation = shapeVariation(name, hull, area, mar, diagonal, o);
    const relationship = relationshipGeometry(hull, points);
    return debug ? Object.assign({ name, score, variation, relationship }, metrics) : { name, score, variation, relationship };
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

  // Derives a merge radius from how big the strokes actually are, instead of a
  // flat 130px. A flat constant chained dense sketches into one giant cluster
  // (a row of 5 squares became a single "line") while splitting large shapes.
  function adaptiveEps(strokes, fallbackEps) {
    if (!strokes.length) return fallbackEps;
    let total = 0;
    for (const s of strokes) {
      const b = s.bbox;
      total += Math.hypot(b.maxX - b.minX, b.maxY - b.minY);
    }
    const mean = total / strokes.length;
    return Math.max(25, Math.min(fallbackEps, 0.35 * mean));
  }

  // Classifies a cluster, but also considers each stroke on its own and any
  // single stroke that is itself a complete shape. This is what recovers
  // nested constructions (a circle drawn inside a square) and shapes sitting
  // next to hatching/shading, which the whole-cluster-only path merged away.
  function classifyClusterEnsemble(cluster, recognizer, opts) {
    const toCloud = (strokes) => {
      const cloud = [];
      let sid = 1;
      for (const stroke of strokes) {
        // Phase 3 recognition messages keep geometry flat so the main thread
        // does not allocate one {x,y} object per sample. Legacy/tests that
        // still provide .points remain supported.
        if (stroke && stroke.coords && typeof stroke.coords.length === 'number') {
          for (let i = 0; i + 1 < stroke.coords.length; i += 2) {
            cloud.push(new Point(stroke.coords[i], stroke.coords[i + 1], sid));
          }
        } else if (stroke && Array.isArray(stroke.points)) {
          for (const p of stroke.points) cloud.push(new Point(p.x, p.y, sid));
        }
        sid++;
      }
      return cloud;
    };

    const scopedOpts = (subset) => Object.assign({}, opts || {}, {
      sourceScaleSummary: summarizeSourceScales(subset, opts && opts.scale)
    });

    const wholeRaw = classifyShape(toCloud(cluster), recognizer, false, scopedOpts(cluster));
    const whole = wholeRaw && wholeRaw.name ? Object.assign({}, wholeRaw, { sourceStrokeIds: cluster.map(s => s.id).filter(Number.isFinite) }) : wholeRaw;

    // Each stroke that independently forms a valid closed shape.
    const solo = [];
    if (cluster.length > 1) {
      for (const stroke of cluster) {
        const subset = [stroke];
        const r = classifyShape(toCloud(subset), recognizer, false, scopedOpts(subset));
        if (r && r.name) solo.push(Object.assign({}, r, { sourceStrokeIds: [stroke.id].filter(Number.isFinite) }));
      }
    }

    // Prefer the interpretation that explains more of the drawing: if two or
    // more individual strokes are each a clean shape, count them individually
    // rather than reporting the single shape their union happens to resemble.
    if (solo.length >= 2) return solo;
    if (whole && whole.name) return [whole];
    if (solo.length === 1) return solo;
    return [];
  }

  // End-to-end: strokes in, recognized shapes out.
  function classifyClusters(strokes, opts) {
    const o = opts || {};
    const eps = o.eps != null ? o.eps : adaptiveEps(strokes, o.maxEps != null ? o.maxEps : 130);
    const minPts = o.minPts != null ? o.minPts : 1;
    const maxTimeGapMs = o.maxTimeGapMs != null ? o.maxTimeGapMs : 4000;
    const clusters = clusterStrokes(strokes, eps, minPts, maxTimeGapMs);

    const results = [];
    for (const cluster of clusters) {
      for (const r of classifyClusterEnsemble(cluster, o.recognizer, o)) {
        results.push({ name: r.name, score: r.score, variation: r.variation || null, relationship: r.relationship || null, sourceStrokeIds: Array.isArray(r.sourceStrokeIds) ? r.sourceStrokeIds.slice() : [] });
      }
    }
    return results;
  }

  global.ShapeClassifier = {
    convexHull, polygonArea, polygonPerimeter, simplifyHullByAngle,
    computeInteriorAngles, createPrimitiveRecognizer, classifyShape,
    clusterStrokes, bboxDistance,
    minAreaRect, resampleClosed, smoothClosed, simplifyRDP, outlineStructure,
    mergeCollinear, ellipseResidual, countCorners, inkPathLength, splitByStrokeId, outlineFit, resampleInkPaths,
    adaptiveEps, classifyClusterEnsemble, classifyClusters, TUNING,
    VARIATION_TUNING, normalizeAngleDeg, summarizeSourceScales,
    triangleVerticesFromHull, triangleRotationAndRatio, shapeVariation,
    compactConvexPolygon, polygonCentroid, relationshipGeometry
  };

})(typeof self !== 'undefined' ? self : this);
