(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ShapeRelationshipAnalysis = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const THRESHOLDS = Object.freeze({
    containmentRatio: 0.90,
    overlapRatio: 0.08,
    touchGapRatio: 0.035,
    nearbyGapRatio: 0.35
  });

  function finitePoint(p) { return p && Number.isFinite(p.x) && Number.isFinite(p.y); }
  function flatToPoints(flat) {
    if (!flat || typeof flat.length !== 'number' || flat.length < 6 || flat.length % 2 !== 0) return null;
    const out = [];
    for (let i = 0; i < flat.length; i += 2) {
      const p = { x: Number(flat[i]), y: Number(flat[i + 1]) };
      if (!finitePoint(p)) return null;
      out.push(p);
    }
    return out;
  }
  function pointsToFlat(points) { const out = []; for (const p of points) out.push(p.x, p.y); return out; }

  function signedArea(poly) {
    let a = 0;
    for (let i = 0; i < poly.length; i++) {
      const j = (i + 1) % poly.length;
      a += poly[i].x * poly[j].y - poly[j].x * poly[i].y;
    }
    return a / 2;
  }
  function polygonArea(poly) { return Math.abs(signedArea(poly)); }

  function polygonCentroid(poly) {
    const a2 = signedArea(poly) * 2;
    if (Math.abs(a2) < 1e-12) {
      let sx = 0, sy = 0;
      for (const p of poly) { sx += p.x; sy += p.y; }
      return { x: sx / Math.max(1, poly.length), y: sy / Math.max(1, poly.length) };
    }
    let cx = 0, cy = 0;
    for (let i = 0; i < poly.length; i++) {
      const j = (i + 1) % poly.length;
      const cross = poly[i].x * poly[j].y - poly[j].x * poly[i].y;
      cx += (poly[i].x + poly[j].x) * cross;
      cy += (poly[i].y + poly[j].y) * cross;
    }
    return { x: cx / (3 * a2), y: cy / (3 * a2) };
  }

  function bboxOf(poly) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of poly) { minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y); }
    return { minX, minY, maxX, maxY };
  }
  function bboxGap(a, b) {
    const dx = Math.max(a.minX - b.maxX, b.minX - a.maxX, 0);
    const dy = Math.max(a.minY - b.maxY, b.minY - a.maxY, 0);
    return Math.hypot(dx, dy);
  }

  function pointInConvex(point, poly, epsilon = 1e-9) {
    let sign = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const cross = (b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x);
      if (Math.abs(cross) <= epsilon) continue;
      const s = cross > 0 ? 1 : -1;
      if (sign && s !== sign) return false;
      sign = s;
    }
    return true;
  }

  function ensureCCW(poly) { return signedArea(poly) >= 0 ? poly.slice() : poly.slice().reverse(); }
  function lineIntersection(s, e, a, b) {
    const x1=s.x,y1=s.y,x2=e.x,y2=e.y,x3=a.x,y3=a.y,x4=b.x,y4=b.y;
    const den=(x1-x2)*(y3-y4)-(y1-y2)*(x3-x4);
    if (Math.abs(den)<1e-12) return { x:e.x, y:e.y };
    const t=((x1-x3)*(y3-y4)-(y1-y3)*(x3-x4))/den;
    return { x:x1+t*(x2-x1), y:y1+t*(y2-y1) };
  }
  function clipConvex(subject, clipper) {
    let output = ensureCCW(subject);
    const clip = ensureCCW(clipper);
    for (let i=0;i<clip.length && output.length;i++) {
      const a=clip[i], b=clip[(i+1)%clip.length];
      const input=output; output=[];
      const inside=p => ((b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x)) >= -1e-9;
      for (let j=0;j<input.length;j++) {
        const s=input[j], e=input[(j+1)%input.length];
        const sin=inside(s), ein=inside(e);
        if (sin && ein) output.push(e);
        else if (sin && !ein) output.push(lineIntersection(s,e,a,b));
        else if (!sin && ein) { output.push(lineIntersection(s,e,a,b)); output.push(e); }
      }
    }
    return output;
  }

  function pointSegmentDistance(p, a, b) {
    const dx=b.x-a.x, dy=b.y-a.y, denom=dx*dx+dy*dy;
    if (denom<=1e-20) return Math.hypot(p.x-a.x,p.y-a.y);
    const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/denom));
    return Math.hypot(p.x-(a.x+t*dx),p.y-(a.y+t*dy));
  }
  function orient(a,b,c) { return (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x); }
  function segmentsIntersect(a,b,c,d) {
    const o1=orient(a,b,c), o2=orient(a,b,d), o3=orient(c,d,a), o4=orient(c,d,b);
    if (((o1>0&&o2<0)||(o1<0&&o2>0)) && ((o3>0&&o4<0)||(o3<0&&o4>0))) return true;
    const eps=1e-9;
    const on=(p,q,r)=>Math.min(p.x,r.x)-eps<=q.x&&q.x<=Math.max(p.x,r.x)+eps&&Math.min(p.y,r.y)-eps<=q.y&&q.y<=Math.max(p.y,r.y)+eps;
    if (Math.abs(o1)<=eps&&on(a,c,b)) return true;
    if (Math.abs(o2)<=eps&&on(a,d,b)) return true;
    if (Math.abs(o3)<=eps&&on(c,a,d)) return true;
    if (Math.abs(o4)<=eps&&on(c,b,d)) return true;
    return false;
  }
  function segmentDistance(a,b,c,d) {
    if (segmentsIntersect(a,b,c,d)) return 0;
    return Math.min(pointSegmentDistance(a,c,d),pointSegmentDistance(b,c,d),pointSegmentDistance(c,a,b),pointSegmentDistance(d,a,b));
  }
  function boundaryDistance(a,b) {
    let min=Infinity;
    for(let i=0;i<a.length;i++) for(let j=0;j<b.length;j++) {
      min=Math.min(min,segmentDistance(a[i],a[(i+1)%a.length],b[j],b[(j+1)%b.length]));
      if(min<=1e-9) return 0;
    }
    return min;
  }

  function validateGeometry(g) {
    if (!g || typeof g !== 'object') return null;
    const poly=flatToPoints(g.polygonWorld); if(!poly) return null;
    const area=polygonArea(poly); if(!(area>0)) return null;
    const bbox=bboxOf(poly), centroid=polygonCentroid(poly);
    const diagonal=Math.hypot(bbox.maxX-bbox.minX,bbox.maxY-bbox.minY);
    if (!(diagonal>0)) return null;
    return { polygon:poly, area, bbox, centroid, diagonal };
  }

  function classifyPair(ga, gb, thresholds = THRESHOLDS) {
    const a=validateGeometry(ga), b=validateGeometry(gb); if(!a||!b) return null;
    const smaller=Math.min(a.area,b.area); if(!(smaller>0)) return null;
    const gapBox=bboxGap(a.bbox,b.bbox);
    const scale=Math.max(1e-9,Math.min(a.diagonal,b.diagonal));
    if (gapBox > thresholds.nearbyGapRatio * scale) return null;

    const intersection=clipConvex(a.polygon,b.polygon);
    const intersectionArea=intersection.length>=3?polygonArea(intersection):0;
    const ratio=intersectionArea/smaller;
    if (ratio>=thresholds.containmentRatio) {
      const aInB=pointInConvex(a.centroid,b.polygon);
      const bInA=pointInConvex(b.centroid,a.polygon);
      if (aInB && !bInA) return { relation:'contains', container:'b', intersectionArea, smallerAreaRatio:ratio, boundaryGap:0 };
      if (bInA && !aInB) return { relation:'contains', container:'a', intersectionArea, smallerAreaRatio:ratio, boundaryGap:0 };
      if (a.area < b.area) return { relation:'contains', container:'b', intersectionArea, smallerAreaRatio:ratio, boundaryGap:0 };
      if (b.area < a.area) return { relation:'contains', container:'a', intersectionArea, smallerAreaRatio:ratio, boundaryGap:0 };
    }
    if (ratio>=thresholds.overlapRatio) return { relation:'overlaps', container:null, intersectionArea, smallerAreaRatio:ratio, boundaryGap:0 };

    const gap=boundaryDistance(a.polygon,b.polygon);
    if (gap<=thresholds.touchGapRatio*scale) return { relation:'touches', container:null, intersectionArea, smallerAreaRatio:ratio, boundaryGap:gap };
    if (gap<=thresholds.nearbyGapRatio*scale) return { relation:'nearby', container:null, intersectionArea, smallerAreaRatio:ratio, boundaryGap:gap };
    return null;
  }

  return { THRESHOLDS, flatToPoints, pointsToFlat, signedArea, polygonArea, polygonCentroid, bboxOf, bboxGap, pointInConvex, clipConvex, boundaryDistance, validateGeometry, classifyPair };
});
