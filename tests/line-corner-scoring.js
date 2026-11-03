'use strict';
const assert = require('assert');
const Geometry = require('../js/prompt-geometry');
const Evaluator = require('../js/attempt-evaluator');
const Generator = require('../js/prompt-generator');
const TraceReference = require('../js/trace-reference');

const report = { cornerExact:0, cornerWobble1:0, cornerWobble2:0, cornerTrace:0, cornerEndpoint:0, cornerRejected:0, lineExact:0, lineWobble1:0, lineWobble2:0, lineTrace:0, lineEndpoint:0, lineRejected:0 };
const minimumScores = {};
function recordScore(group, result) { minimumScores[group] = Math.min(minimumScores[group] ?? 100, result.percent); }
const diagnostics = result => JSON.stringify({ percent:result?.percent, accepted:result?.accepted, reasonCodes:result?.reasonCodes, components:result?.components, metrics:result?.metrics, gates:result?.gates });
function requireAccepted(result, minimum, label) {
  assert(result?.evidenceAvailable && result.accepted && result.percent >= minimum, `${label}: ${diagnostics(result)}`);
}
function requireRejected(result, label) {
  assert(result?.evidenceAvailable ? !result.accepted : true, `${label}: ${diagnostics(result)}`);
}
function pathAlong(points, step = 2.5) {
  if (!points?.length) return [];
  const out = [{ x:points[0].x, y:points[0].y }];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], length = Math.hypot(b.x - a.x, b.y - a.y);
    const segments = Math.max(1, Math.ceil(length / step));
    for (let j = 1; j <= segments; j++) out.push({ x:a.x + (b.x - a.x) * j / segments, y:a.y + (b.y - a.y) * j / segments });
  }
  return out;
}
function unevenPath(points) {
  const out = [{ x:points[0].x, y:points[0].y }], spacing = [.7, 7.5, 1.2, 4.3, 9.1, 2.1];
  let cursor = 0, ordinal = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], length = Math.hypot(b.x - a.x, b.y - a.y);
    while (cursor + spacing[ordinal % spacing.length] < length) {
      cursor += spacing[ordinal % spacing.length];
      const t = cursor / Math.max(1e-9, length);
      out.push({ x:a.x + (b.x - a.x) * t, y:a.y + (b.y - a.y) * t });
      ordinal++;
    }
    out.push({ x:b.x, y:b.y });
    cursor = 0; ordinal++;
  }
  return out;
}
function translated(points, dx, dy) { return points.map(point => ({ x:point.x + dx, y:point.y + dy })); }
function toScreen(points, anchor) { return points.map(point => ({ x:anchor.x + point.x - 110, y:anchor.y + point.y - 90 })); }
function noMarkerContour(target) { return Geometry.targetContours(target)?.find(contour => !contour.marker); }
function createCorner(angleBin, orientationBin, ratioBin, seed, total = 150) {
  return Generator.realizeStructure({ mode:'2d', family:'corner', category:'angle', features:{ angleBin, orientationBin, ratioBin, overallScaleCssPx:total } }, { seed, mode:'2d', profile:'full' });
}
function createLine(degrees, length = 100) {
  const r = degrees * Math.PI / 180;
  const a = { x:110 - Math.cos(r) * length / 2, y:90 - Math.sin(r) * length / 2 };
  const b = { x:110 + Math.cos(r) * length / 2, y:90 + Math.sin(r) * length / 2 };
  return { schemaVersion:3, promptId:`line-${degrees}-${length}`, category:'line', family:'direction', targetType:'StraightRun', match:{ angleDeg:degrees, lengthCssPx:length }, reference:{ stage:{ width:220, height:180 }, contours:[{ closed:false, points:[a,b] },{ closed:false, marker:true, points:[a] }] }, instruction:'Draw this line from the dot outward' };
}
function wobbleSegment(a, b, step, amplitude, phase = 0) {
  const points = pathAlong([a,b], step), length = Math.max(1e-9, Math.hypot(b.x - a.x, b.y - a.y));
  const nx = -(b.y - a.y) / length, ny = (b.x - a.x) / length;
  return points.map((point, i) => {
    if (i === 0 || i === points.length - 1) return point;
    const offset = amplitude * Math.sin((i + phase) * 1.7);
    return { x:point.x + nx * offset, y:point.y + ny * offset };
  });
}
function wobbleCorner(points, step, amplitude, anchor = null, reverse = false) {
  const [a, vertex, b] = points;
  const first = wobbleSegment(a, vertex, step, amplitude, 0), second = wobbleSegment(vertex, b, step, amplitude, 0);
  let result = first.concat(second.slice(1));
  if (anchor) result = toScreen(result, anchor);
  if (reverse) result.reverse();
  return result;
}
function scaleTarget(target, scale) { return Geometry.scaleTarget(target, scale); }
function cornerFromRef(target, step = 2.5, anchor = null, reverse = false) {
  let points = pathAlong(noMarkerContour(target).points, step);
  if (anchor) points = toScreen(points, anchor);
  if (reverse) points.reverse();
  return points;
}
function lineFromTarget(target, step = 2.5, anchor = null, reverse = false) {
  let points = pathAlong(noMarkerContour(target).points, step);
  if (anchor) points = toScreen(points, anchor);
  if (reverse) points.reverse();
  return points;
}
function rotateAbout(point, center, degrees) {
  const r = degrees * Math.PI / 180, x = point.x - center.x, y = point.y - center.y;
  return { x:center.x + x * Math.cos(r) - y * Math.sin(r), y:center.y + x * Math.sin(r) + y * Math.cos(r) };
}

// Baseline exactness and traversal symmetry across the full angle, orientation,
// and leg-ratio grid. The same physical path is scored in both point orders.
const angleBins = [0,3,6,9], orientationBins = [0,3,6,11,15,20], ratioBins = [0,1,2];
let seed = 100;
for (const angleBin of angleBins) for (const orientationBin of orientationBins) for (const ratioBin of ratioBins) {
  const target = createCorner(angleBin, orientationBin, ratioBin, seed++), reference = noMarkerContour(target).points;
  const forwardPath = pathAlong(reference, 1), forward = Evaluator.evaluate({ target, candidates:[{ id:'f', sourceStrokeIds:['corner-forward'], points:forwardPath }] });
  const reverse = Evaluator.evaluate({ target, candidates:[{ id:'r', sourceStrokeIds:['corner-reverse'], points:forwardPath.slice().reverse() }] });
  requireAccepted(forward, 95, `exact corner angle=${target.match.angleDeg} orientation=${target.match.orientationDeg} ratio=${ratioBin} forward`);
  requireAccepted(reverse, 95, `exact corner angle=${target.match.angleDeg} orientation=${target.match.orientationDeg} ratio=${ratioBin} reverse`);
  recordScore('cornerExact', forward); recordScore('cornerExact', reverse);
  assert(Math.abs(forward.percent - reverse.percent) <= 1, `corner traversal scores should agree: f=${diagnostics(forward)} r=${diagnostics(reverse)}`);
  assert(['forward','reverse'].includes(reverse.metrics.traversal), 'selected corner metrics should identify the chosen traversal');
  assert.deepStrictEqual(reverse.sourceStrokeIds, ['corner-reverse'], 'reverse correspondence must report the selected candidate source IDs');
  report.cornerExact++;
}

// Exercise every other display scale with all sizes/angles and both traversal
// directions, translated freehand paths, plus traced corners at both anchors.
for (const scale of [.5, 320/220, 2, 2400/220]) {
  for (const angleBin of angleBins) for (const ratioBin of ratioBins) {
    const target = createCorner(angleBin, 0, ratioBin, seed++), scaled = scaleTarget(target, scale);
    const exact = cornerFromRef(scaled, scale > 4 ? 5 : 2.5);
    const freeForward = Evaluator.evaluate({ target:scaled, candidates:[{ id:'translated', points:translated(exact, 37, -22) }] });
    const freeReverse = Evaluator.evaluate({ target:scaled, candidates:[{ id:'translated-reverse', points:translated(exact, -19, 41).reverse() }] });
    requireAccepted(freeForward, 95, `scaled freehand corner ${scale} forward`);
    requireAccepted(freeReverse, 95, `scaled freehand corner ${scale} reverse`);
    recordScore('cornerScaled', freeForward); recordScore('cornerScaled', freeReverse);
    const anchor = scale === .5 ? { x:110, y:90 } : { x:500, y:400 };
    const traced = Evaluator.evaluate({ target:scaled, candidates:[{ id:'trace', sourceStrokeIds:['trace'], points:cornerFromRef(scaled, scale > 4 ? 5 : 2.5, anchor) }], assistance:'traced', anchor });
    requireAccepted(traced, 95, `scaled traced corner ${scale} at ${anchor.x},${anchor.y}`);
    recordScore('cornerTrace', traced);
    report.cornerTrace++;
  }
}
// Additional hard orientations at maximum zoom exercise fit conditioning.
for (const angleBin of angleBins) for (const orientationBin of [3,6,20]) for (const ratioBin of ratioBins) {
  const target = scaleTarget(createCorner(angleBin, orientationBin, ratioBin, seed++), 2400/220);
  const points = cornerFromRef(target, 5);
  for (const [traversal, candidate] of [['forward',points],['reverse',points.slice().reverse()]]) {
    const result = Evaluator.evaluate({ target, candidates:[{ id:traversal, points:candidate }] });
    requireAccepted(result, 95, `max-zoom corner angle=${target.match.angleDeg} orientation=${target.match.orientationDeg} ratio=${ratioBin} ${traversal}`);
    recordScore('cornerMaxZoom', result);
  }
}

// Sampling density and an existing deliberately uneven event sampler must not
// alter an exact score. The production scorer resamples both at 2.5 CSS px.
{
  const target = createCorner(6, 11, 2, 450), reference = noMarkerContour(target).points;
  const scores = [1,5].map(step => Evaluator.evaluate({ target, candidates:[{ points:pathAlong(reference, step) }] }).percent);
  const uneven = Evaluator.evaluate({ target, candidates:[{ points:unevenPath(reference) }] });
  assert(Math.abs(scores[0] - scores[1]) <= 3, `corner point spacings 1 and 5 px diverged: ${scores}`);
  assert(Math.abs(scores[0] - uneven.percent) <= 3, `uneven corner sampling diverged from uniform sampling: ${scores[0]}/${uneven.percent}`);
  requireAccepted(uneven, 95, 'unevenly sampled exact corner');
  recordScore('cornerUneven', uneven);
}

// Wobble is perpendicular, deterministic, and does not perturb the endpoint
// or vertex samples. Every angle and leg-ratio group is covered at both scales.
for (const scale of [1,2]) for (const amplitude of [1,2]) for (const angleBin of angleBins) for (const ratioBin of ratioBins) {
  const target = createCorner(angleBin, 0, ratioBin, seed++), scaled = scaleTarget(target, scale), ref = noMarkerContour(scaled).points;
  for (const reverse of [false,true]) {
    const points = wobbleCorner(ref, 1, amplitude, { x:500, y:400 }, reverse);
    const result = Evaluator.evaluate({ target:scaled, candidates:[{ id:`w${amplitude}`, points }], assistance:'traced', anchor:{ x:500, y:400 } });
    requireAccepted(result, amplitude === 1 ? 90 : 85, `${amplitude}px corner wobble angle=${scaled.match.angleDeg} ratio=${ratioBin} scale=${scale} reverse=${reverse}`);
    recordScore(amplitude === 1 ? 'cornerWobble1' : 'cornerWobble2', result);
    report[amplitude === 1 ? 'cornerWobble1' : 'cornerWobble2']++;
  }
}

// A 3px physical trace displacement is tolerated and remains visible in the
// measured endpoint errors rather than being snapped onto the reference.
for (const scale of [1,2]) {
  const target = scaleTarget(createCorner(3, 6, 0, seed++), scale), anchor = { x:500, y:400 };
  const points = translated(cornerFromRef(target, 1, anchor), 3, 0);
  const result = Evaluator.evaluate({ target, candidates:[{ id:'offset3', points }], assistance:'traced', anchor });
  requireAccepted(result, 85, `corner trace shifted 3px at scale ${scale}`);
  recordScore('cornerEndpoint', result); report.cornerEndpoint++;
  assert(result.metrics.endpointErrors.some(error => error >= 2.9), '3px corner displacement must stay measurable');
}

// Negative corner cases exercise independent physical gates.
{
  const target = createCorner(3, 5, 0, 800), [a, vertex, b] = noMarkerContour(target).points;
  const oneLeg = pathAlong([a,vertex], 1);
  const missing = Evaluator.evaluate({ target, candidates:[{ id:'one-leg', sourceStrokeIds:['one-leg'], points:oneLeg }] });
  requireRejected(missing, 'one corner leg must not pass');
  assert(missing.reasonCodes.includes('corner-leg-support'), `missing corner leg should explain absent support: ${diagnostics(missing)}`);
  report.cornerRejected++;
  const twoStrokes = Evaluator.evaluate({ target, candidates:[{ id:'leg-a', points:pathAlong([a,vertex],1) },{ id:'leg-b', points:pathAlong([vertex,b],1) }] });
  requireRejected(twoStrokes, 'separate strokes must not be combined into a corner');
  report.cornerRejected++;

  for (const factor of [3,10]) {
    const oversizedPoints = [
      { x:vertex.x + (a.x - vertex.x) * factor, y:vertex.y + (a.y - vertex.y) * factor },
      vertex,
      { x:vertex.x + (b.x - vertex.x) * factor, y:vertex.y + (b.y - vertex.y) * factor }
    ];
    const oversized = Evaluator.evaluate({ target, candidates:[{ id:`oversize-${factor}`, points:pathAlong(oversizedPoints,2.5) }] });
    requireRejected(oversized, `corner scaled ${factor}x must fail size gates`);
    assert(oversized.evidenceAvailable && oversized.metrics.totalSize > factor * 140, `oversized corner length must remain measured: ${diagnostics(oversized)}`);
    report.cornerRejected++;
  }

  const wrongB = rotateAbout(b, vertex, 30), wrongAngle = Evaluator.evaluate({ target, candidates:[{ id:'wrong-angle', points:pathAlong([a,vertex,wrongB],1) }] });
  requireRejected(wrongAngle, '30-degree wrong corner angle must fail');
  assert(wrongAngle.reasonCodes.includes('corner-angle'), `wrong corner angle should expose its gate: ${diagnostics(wrongAngle)}`);
  report.cornerRejected++;

  const equal = createCorner(3, 5, 1, 801), [ea, ev, eb] = noMarkerContour(equal).points;
  const ua = { x:ev.x + (ea.x - ev.x) / Math.hypot(ea.x - ev.x, ea.y - ev.y) * 37.5, y:ev.y + (ea.y - ev.y) / Math.hypot(ea.x - ev.x, ea.y - ev.y) * 37.5 };
  const ub = { x:ev.x + (eb.x - ev.x) / Math.hypot(eb.x - ev.x, eb.y - ev.y) * 112.5, y:ev.y + (eb.y - ev.y) / Math.hypot(eb.x - ev.x, eb.y - ev.y) * 112.5 };
  const wrongRatio = Evaluator.evaluate({ target:equal, candidates:[{ id:'wrong-ratio', points:pathAlong([ua,ev,ub],1) }] });
  requireRejected(wrongRatio, 'equal expected legs versus observed 1:3 legs must fail');
  assert(wrongRatio.reasonCodes.includes('corner-leg-ratio'), `wrong ratio should expose its gate: ${diagnostics(wrongRatio)}`);
  report.cornerRejected++;

  const semicircle = Array.from({ length:161 }, (_,i) => { const r = Math.PI * i / 160; return { x:110 + (150 / Math.PI) * Math.cos(r), y:90 + (150 / Math.PI) * Math.sin(r) }; });
  const smooth = Evaluator.evaluate({ target, candidates:[{ id:'semicircle', points:semicircle }] });
  requireRejected(smooth, 'smooth semicircle must not count as a corner'); report.cornerRejected++;
  const scribble = [{ x:-120,y:-80 }, ...pathAlong([a,vertex,b],2), { x:260,y:-100 }, { x:-140,y:140 }, { x:280,y:130 }];
  const scribbled = Evaluator.evaluate({ target, candidates:[{ id:'scribble', points:scribble }] });
  requireRejected(scribbled, 'scribble containing a small correct bend must fail'); report.cornerRejected++;

  const anchor = { x:500,y:400 }, scaled = scaleTarget(target,2), shifted = translated(cornerFromRef(scaled,2.5,anchor),80,0);
  const displaced = Evaluator.evaluate({ target:scaled, candidates:[{ id:'shift80', points:shifted }], assistance:'traced', anchor });
  requireRejected(displaced, '80px displaced trace must fail');
  assert(displaced.reasonCodes.includes('corner-traced-placement'), `displaced trace should identify placement failure: ${diagnostics(displaced)}`);
  report.cornerRejected++;
}

// Directed line positives cover wraparound, diagonal, vertical, and reverse
// cases. The exercise has a start dot and deliberately does not accept reversal.
for (const degrees of [0,7.5,45,90,135,179,225,270,315,359]) for (const length of [60,100,140]) {
  const target = createLine(degrees,length), points = pathAlong(noMarkerContour(target).points,2.5);
  const exact = Evaluator.evaluate({ target, candidates:[{ id:'line-forward', sourceStrokeIds:['line-forward'], points:translated(points,31,-17) }] });
  requireAccepted(exact,99,`exact directed line ${degrees}°/${length}px`);
  recordScore('lineExact', exact);
  const reverse = Evaluator.evaluate({ target, candidates:[{ id:'line-reverse', points:points.slice().reverse() }] });
  requireRejected(reverse,`reverse directed line ${degrees}°/${length}px`);
  assert(reverse.reasonCodes.includes('line-direction'),`reverse directed line should expose direction failure: ${diagnostics(reverse)}`);
  report.lineExact++; report.lineRejected++;
}

// Traced line scales exercise horizontal, vertical, and diagonal geometry.
for (const scale of [.5,320/220,2,2400/220]) for (const degrees of [0,90,225]) {
  const target = scaleTarget(createLine(degrees,100),scale), anchor = scale === .5 ? { x:110,y:90 } : { x:500,y:400 };
  const result = Evaluator.evaluate({ target, candidates:[{ id:'line-trace', points:lineFromTarget(target,scale>4?5:2.5,anchor) }], assistance:'traced', anchor });
  requireAccepted(result,99,`traced line ${degrees}° at scale ${scale}`); report.lineTrace++;
  recordScore('lineTrace', result);
}

// Both sampling intervals and 1/2px perpendicular sine wobble are measured in
// displayed CSS pixels. Dense raw event density cannot inflate the path gate.
for (const length of [100,140]) for (const scale of [1,2]) for (const amplitude of [1,2]) {
  const target = scaleTarget(createLine(45,length),scale), anchor = { x:500,y:400 }, ref = noMarkerContour(target).points;
  const points = wobbleSegment(toScreen([ref[0]],anchor)[0],toScreen([ref[1]],anchor)[0],1,amplitude);
  const result = Evaluator.evaluate({ target, candidates:[{ id:`line-wobble-${amplitude}`, points }], assistance:'traced', anchor });
  requireAccepted(result,amplitude===1?90:85,`${amplitude}px line wobble length=${length} scale=${scale}`);
  recordScore(amplitude===1?'lineWobble1':'lineWobble2', result);
  assert(result.metrics.pathChordRatio <= 1.15, `smoothed line efficiency should pass dense jitter: ${diagnostics(result)}`);
  report[amplitude===1?'lineWobble1':'lineWobble2']++;
}
for (const degrees of [0,45,90]) {
  const target = createLine(degrees,100), exact1 = Evaluator.evaluate({ target, candidates:[{ points:pathAlong(noMarkerContour(target).points,1) }] });
  const exact5 = Evaluator.evaluate({ target, candidates:[{ points:pathAlong(noMarkerContour(target).points,5) }] });
  assert(Math.abs(exact1.percent - exact5.percent) <= 3, `line point spacings 1 and 5 px diverged for ${degrees}°: ${exact1.percent}/${exact5.percent}`);
}

// Small traced line endpoint error passes with a nonzero measurement; large
// displacement and clear geometry mismatches remain rejected.
{
  const target = createLine(90,100), anchor = { x:500,y:400 }, points = translated(lineFromTarget(target,1,anchor),3,0);
  const near = Evaluator.evaluate({ target, candidates:[{ id:'offset3', points }], assistance:'traced', anchor });
  requireAccepted(near,85,'line trace shifted 3px');
  recordScore('lineEndpoint', near); report.lineEndpoint++;
  assert(near.metrics.endpointErrors.some(error => error >= 2.9),'3px line displacement must remain measurable');
  const far = Evaluator.evaluate({ target, candidates:[{ id:'offset80', points:translated(lineFromTarget(target,2.5,anchor),80,0) }], assistance:'traced', anchor });
  requireRejected(far,'line trace shifted 80px');
  assert(far.reasonCodes.includes('line-traced-placement'),'large trace shift should expose placement failure'); report.lineRejected++;
}
{
  const target = createLine(0,100), forward = noMarkerContour(target).points;
  const wrongDirection = Evaluator.evaluate({ target, candidates:[{ points:pathAlong(forward.map(point => rotateAbout(point,{x:110,y:90},30)),1) }] });
  requireRejected(wrongDirection,'line 30-degree direction error');
  assert(wrongDirection.reasonCodes.includes('line-direction'),'wrong line direction should expose its gate'); report.lineRejected++;
  for (const factor of [.5,2]) {
    const resized = forward.map(point => ({ x:110 + (point.x - 110) * factor, y:90 + (point.y - 90) * factor }));
    const result = Evaluator.evaluate({ target, candidates:[{ points:pathAlong(resized,1) }] });
    requireRejected(result,`line ${factor}x length`);
    assert(result.reasonCodes.includes('line-length'),`line size mismatch should expose length gate: ${diagnostics(result)}`); report.lineRejected++;
  }
  const bowed = Array.from({ length:101 }, (_,i) => { const t=i/100; return { x:110-50+100*t, y:90+35*Math.sin(Math.PI*t) }; });
  requireRejected(Evaluator.evaluate({ target, candidates:[{ points:bowed }] }),'obviously bowed line'); report.lineRejected++;
  const loop = [{x:60,y:90},{x:110,y:40},{x:160,y:90},{x:110,y:140},{x:60,y:90}];
  requireRejected(Evaluator.evaluate({ target, candidates:[{ points:pathAlong(loop,1) }] }),'loop with coincident endpoints'); report.lineRejected++;
  const repeated = Evaluator.evaluate({ target, candidates:[{ points:[{x:60,y:90},{x:60,y:90}] }] });
  assert(!repeated.evidenceAvailable && repeated.reasonCodes.includes('insufficient-evidence'),`repeated point must stay unavailable: ${diagnostics(repeated)}`);
  report.lineRejected++;
}

// The chosen result must retain the actual accepted candidate identity when
// an earlier, poorer candidate was observed first.
{
  const line = createLine(45,100), points = noMarkerContour(line).points;
  const selectedLine = Evaluator.evaluate({ target:line, candidates:[
    { id:'wrong-first', sourceStrokeIds:['wrong-first'], points:pathAlong(points.slice().reverse(),2.5) },
    { id:'right-second', sourceStrokeIds:['right-second'], points:pathAlong(points,2.5) }
  ] });
  requireAccepted(selectedLine,99,'selected directed line candidate');
  assert.strictEqual(selectedLine.candidateId,'right-second');
  assert.deepStrictEqual(selectedLine.sourceStrokeIds,['right-second']);

  const corner = createCorner(6,11,2,991), cornerPoints = noMarkerContour(corner).points;
  const selectedCorner = Evaluator.evaluate({ target:corner, candidates:[
    { id:'short-first', sourceStrokeIds:['short-first'], points:pathAlong([cornerPoints[0],cornerPoints[1]],2.5) },
    { id:'reverse-second', sourceStrokeIds:['reverse-second'], points:pathAlong(cornerPoints,1).reverse() }
  ] });
  requireAccepted(selectedCorner,95,'selected reversed corner candidate');
  assert.strictEqual(selectedCorner.candidateId,'reverse-second');
  assert.deepStrictEqual(selectedCorner.sourceStrokeIds,['reverse-second']);
  assert.strictEqual(selectedCorner.metrics.traversal,'reverse');
}

// A generated line has a one-point marker contour. The reference model accepts
// it and keeps it distinct from the line path so it contributes no path length.
{
  const generated = Generator.realizeStructure({ mode:'2d', family:'direction', category:'line', features:{ orientationBin:6, lengthCssPx:100 } }, { seed:812, mode:'2d', profile:'varied' });
  const contours = Geometry.targetContours(generated);
  assert(contours?.some(contour => contour.marker && contour.points.length === 1),'generated line should preserve its single-point start marker');
  const renderedLine = noMarkerContour(generated);
  assert(renderedLine.points.length === 2,'the marker must not be merged into the line path');
  assert(generated.instruction.toLowerCase().includes('dot') && generated.reference.svg.includes('<circle'),'generated line card must show and explain its start dot');
  const baseScale=320/220,contentFit=TraceReference.contentScale(generated),targetFit=TraceReference.fit(320,1280,720,generated);
  assert.strictEqual(contentFit,1,'a line shorter than the stage must not be enlarged to fill the trace view');
  assert(Math.abs(targetFit.displayScale-baseScale*contentFit)<1e-9,'the trace evaluator transform must use the same content fit as its SVG viewBox');
  assert.strictEqual(TraceReference.targetViewBox(generated),'0 0 220 180','a line that fits keeps the full stage so its real length shows');
  const makeNode = tag => ({ tag, attrs:{}, children:[], style:{}, setAttribute(name,value){this.attrs[name]=String(value);}, appendChild(node){this.children.push(node);return node;}, replaceChildren(...nodes){this.children=nodes;} });
  const layer = makeNode('layer');
  layer.ownerDocument = { createElementNS(_ns,tag){return makeNode(tag);} };
  const rendered = TraceReference.render(layer,generated,{ enabled:true, opacity:1, widthCssPx:320 },{ width:1280, height:720 });
  const svgChildren = layer.children[0]?.children || [], groupChildren = svgChildren[0]?.children || [];
  assert(!layer.hidden && rendered && groupChildren.some(node => node.tag === 'circle'),'fixed-screen trace render should draw the line start marker');
  assert.strictEqual(layer.children[0].attrs.viewBox,TraceReference.targetViewBox(generated),'rendered trace should use the same content-fit viewBox as the preview');

  const small=Generator.realizeStructure({mode:'2d',family:'primitive',category:'shape',targetType:'Triangle',features:{sizeCssPx:56/.669,subtype:'equilateral',rotationDeg:0}},{seed:901,mode:'2d',profile:'full'});
  assert.strictEqual(TraceReference.contentScale(small),1,'small single shapes keep their real size and are never enlarged');
}

for (const [group,count] of Object.entries(report)) console.log(`${group}: ${count}`);
for (const [group,score] of Object.entries(minimumScores)) console.log(`${group} minimum: ${score}%`);
console.log('line-corner-scoring: PASS');
