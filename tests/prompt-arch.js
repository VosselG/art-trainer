'use strict';
const assert = require('assert');
const PromptGenerator = require('../js/prompt-generator');
const PromptGeometry = require('../js/prompt-geometry');
const AttemptEvaluator = require('../js/attempt-evaluator');
const AdaptivePracticeStats = require('../js/adaptive-practice-stats');
const PromptStats = require('../js/prompt-stats');

const arch = (span, rise, rotation, profile = 'varied') => PromptGenerator.archTarget(PromptGenerator.mulberry32(11), profile, { sizeCssPx: span, riseRatio: rise, rotationDeg: rotation });
const extent = points => { const xs = points.map(p => p.x), ys = points.map(p => p.y); return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }; };

// Geometry: span and rise are honoured, the contour is a single open curve, and it sits on the stage centre.
for (const rise of [0.15, 0.35, 0.5, 0.8, 0.95]) {
  const t = arch(100, rise, 0), pts = t.reference.contours[0].points, e = extent(pts);
  assert.strictEqual(t.family, 'primitive'); assert.strictEqual(t.targetType, 'Arch');
  assert.strictEqual(t.reference.contours.filter(c => !c.marker).length, 1, 'an arch is a single curve');
  assert.strictEqual(t.reference.contours.filter(c => c.marker).length, 1, 'an arch has one start dot');
  assert.deepStrictEqual(t.reference.contours[1].points[0], t.reference.contours[0].points[0], 'the dot sits on the first point of the curve');
  assert(t.reference.svg.includes('<circle'), 'the preview draws the start dot');
  assert.strictEqual(t.reference.contours[0].closed, false, 'an arch is an open curve');
  assert(Math.abs(e.w - 100) < 0.5 && Math.abs(e.h - 100 * rise) < 0.5, `span 100 rise ${rise} gives ${e.w.toFixed(1)}x${e.h.toFixed(1)}`);
  assert(t.match.aspectRatio >= 1, 'elongation is never below one');
  assert.strictEqual(PromptGeometry.targetContours(t).length, 2, 'geometry reads the curve and its start dot');
  assert(t.reference.svg.includes('<path') && !/ Z"/.test(t.reference.svg), 'svg path is not closed');
}
// Apex points up at rotation 0 and follows the rotation.
{ const up = arch(100, 0.5, 0).reference.contours[0].points, mid = up[Math.floor(up.length / 2)], end = up[0];
  assert(mid.y < end.y - 20, 'rotation 0 has the apex above the ends'); }
{ const down = arch(100, 0.5, 180).reference.contours[0].points, mid = down[Math.floor(down.length / 2)], end = down[0];
  assert(mid.y > end.y + 20, 'rotation 180 turns the arch upside down'); }
// The start side varies between prompts and can be forced.
{ const sides = new Set(); for (let seed = 1; seed <= 40; seed++) { const t = PromptGenerator.archTarget(PromptGenerator.mulberry32(seed), 'varied', { sizeCssPx: 100, riseRatio: 0.5, rotationDeg: 0 }); sides.add(t.reference.contours[0].points[0].x < 110 ? 'left' : 'right'); }
  assert(sides.has('left') && sides.has('right'), 'arches start from either foot');
  const left = PromptGenerator.archTarget(PromptGenerator.mulberry32(1), 'varied', { sizeCssPx: 100, riseRatio: 0.5, rotationDeg: 0, reverse: false }).reference.contours[0].points;
  const right = PromptGenerator.archTarget(PromptGenerator.mulberry32(1), 'varied', { sizeCssPx: 100, riseRatio: 0.5, rotationDeg: 0, reverse: true }).reference.contours[0].points;
  assert(left[0].x < 110 && right[0].x > 110, 'reverse flips the start foot'); }
// Determinism and clamping.
assert.deepStrictEqual(arch(90, 0.4, 33), arch(90, 0.4, 33), 'seeded arches are deterministic');
assert(arch(140, 0.95, 0).match.riseRatio * 140 <= 125 + 1e-9, 'very tall arches are capped to fit the stage');

// Every profile stays inside its size and rise bands.
for (const profile of ['simple', 'varied', 'full']) for (let seed = 1; seed <= 60; seed++) {
  const t = PromptGenerator.archTarget(PromptGenerator.mulberry32(seed), profile, {});
  assert(t.match.sizeCssPx >= 34 && t.match.sizeCssPx <= 142, `${profile} span in range`);
  assert(t.match.riseRatio >= 0.08 && t.match.riseRatio <= 0.95 + 1e-9, `${profile} rise in range`);
  assert(t.match.rotation.degrees >= 0 && t.match.rotation.degrees < 360);
}
// Simple stays gentler than full.
{ let simpleMax = 0; for (let seed = 1; seed <= 200; seed++) simpleMax = Math.max(simpleMax, PromptGenerator.archTarget(PromptGenerator.mulberry32(seed), 'simple', {}).match.riseRatio);
  assert(simpleMax <= 0.55 + 1e-9, 'simple arches never reach the tall doorway shape'); }

// Arches have their own category, appear in Mixed, and are kept out of Shape.
{ const typesFor = category => { const seen = new Set(); for (let seed = 1; seed <= 300; seed++) { const s = PromptGenerator.chooseStructure({ seed, category, mode: '2d', profile: 'varied' }); if (s.family === 'primitive') seen.add(s.targetType); } return seen; };
  const archCategory = typesFor('arch'), mixed = typesFor('mixed'), shape = typesFor('shape');
  assert.deepStrictEqual([...archCategory], ['Arch'], 'the Arch category only ever yields arches');
  for (let seed = 1; seed <= 50; seed++) { const s = PromptGenerator.chooseStructure({ seed, category: 'arch', mode: 'mixed', profile: 'full' }); assert.strictEqual(s.mode, '2d'); assert.strictEqual(s.category, 'shape', 'learning data still files arches under shape'); }
  assert(mixed.has('Arch') && mixed.has('Triangle'), 'mixed prompts include arches alongside the other primitives');
  assert(!shape.has('Arch') && shape.has('Triangle') && shape.has('Square') && shape.has('Circle'), 'the Shape category keeps to closed shapes'); }
{ const full = PromptGenerator.generate({ seed: 5, mode: '2d', profile: 'varied', structure: { mode: '2d', family: 'primitive', category: 'shape', targetType: 'Arch', features: {} } });
  assert.strictEqual(full.targetType, 'Arch'); assert.strictEqual(full.category, 'shape'); assert.strictEqual(full.instruction, 'Draw this arch from the dot'); }
// Relationships and compositions never contain arches.
for (let seed = 1; seed <= 120; seed++) {
  const rel = PromptGenerator.chooseStructure({ seed, category: 'shape', mode: '2d', profile: 'full' });
  if (rel.family === 'relationship') assert(rel.aType !== 'Arch' && rel.bType !== 'Arch');
}

// Descriptor bins use the shared shape|Type|... format and are accepted by the learning store.
{ const t = arch(78, 0.5, 100), d = PromptGeometry.descriptor(t, 1);
  assert.deepStrictEqual(d.featureKeys.slice().sort(), ['shape|Arch|proportion|2', 'shape|Arch|rotation|360|6', 'shape|Arch|size|1'].sort());
  assert.strictEqual(d.jointKey, 'joint|shape|Arch|size=1|rotation=360:6|proportion=2');
  for (const key of [...d.featureKeys, d.jointKey]) assert(AdaptivePracticeStats.validFeatureKey(key), `${key} must be a valid learning key`);
  for (const [span, rise, bin] of [[50, 0.18, 0], [80, 0.35, 1], [110, 0.5, 2], [110, 0.8, 3]]) assert.strictEqual(PromptGeometry.descriptor(arch(span, rise, 0), 1).proportionBin, bin, `rise ${rise} bin`); }
assert(!AdaptivePracticeStats.validFeatureKey('shape|Arch|proportion|4') && !AdaptivePracticeStats.validFeatureKey('shape|Arch|rotation|180|2'), 'out-of-range arch keys are still rejected');
// Scaling keeps the arch geometry consistent.
{ const t = arch(100, 0.5, 0), scaled = PromptGeometry.scaleTarget(t, 2); assert.strictEqual(scaled.match.sizeCssPx, 200); const e = extent(scaled.reference.contours[0].points); assert(Math.abs(e.w - 200) < 1); }

// Scoring: freehand attempts are graded on the outline with the shared evaluator.
let seed = 3; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const stroke = (points, dx, dy, noise, step, transform = p => p) => { const out = []; for (let i = 0; i < points.length; i += step) { const p = transform(points[i]); out.push({ x: p.x + dx + (rnd() - 0.5) * 2 * noise, y: p.y + dy + (rnd() - 0.5) * 2 * noise }); } const l = transform(points[points.length - 1]); out.push({ x: l.x + dx, y: l.y + dy }); return out; };
for (const [span, rise, rotation] of [[100, 0.35, 0], [100, 0.5, 30], [80, 0.8, 200], [110, 0.18, 90]]) {
  const t = arch(span, rise, rotation), pts = t.reference.contours[0].points;
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length, cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  const grade = points => AttemptEvaluator.evaluate({ target: t, candidates: [{ id: 1, points }], assistance: 'freehand' });
  assert(grade(stroke(pts, 300, 200, 0, 1)).accepted, 'a clean arch anywhere on the canvas is accepted');
  assert(grade(stroke(pts, -40, 15, 1.2, 2)).accepted, 'a slightly wobbly arch is accepted');
  const backwards = grade(stroke(pts.slice().reverse(), 300, 200, 1, 2));
  assert(!backwards.accepted && backwards.reasonCodes.includes('arch-direction'), 'starting at the wrong foot is rejected with a direction reason');
  const retry = AttemptEvaluator.evaluate({ target: t, candidates: [{ id: 1, points: stroke(pts.slice().reverse(), 40, 40, 1, 2) }, { id: 2, points: stroke(pts, 300, 200, 1, 2) }], assistance: 'freehand' });
  assert(retry.accepted, 'a good retry is accepted even after a wrong-way attempt');
  assert(!grade(stroke(pts, 300, 200, 1, 2, p => ({ x: 2 * cx - p.x, y: 2 * cy - p.y }))).accepted, 'an upside-down arch is rejected');
  assert(!grade(stroke(pts, 300, 200, 1, 2, p => ({ x: cx + (p.x - cx) * 1.6, y: cy + (p.y - cy) * 1.6 }))).accepted, 'a much larger arch is rejected');
  assert(!grade(stroke(pts, 300, 200, 1, 2, p => ({ x: cx + (p.x - cx) * 0.6, y: cy + (p.y - cy) * 0.6 }))).accepted, 'a much smaller arch is rejected');
  assert(!grade(stroke(pts, 300, 200, 1, 2, p => ({ x: p.x, y: cy + (p.y - cy) * 1.6 }))).accepted, 'the wrong rise is rejected');
}

// Realistic hand noise must not turn a wrong arch into a pass: each wrong stroke also gets uneven spacing,
// 1.5 px tremor and an end overshoot. Realistic correct strokes are not asserted here; see the notes in the report.
{
  let state = 97;
  const next = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
  const hand = (points, scale = 1, overshoot = 0.1) => {
    const cx = points.reduce((s, p) => s + p.x, 0) / points.length, cy = points.reduce((s, p) => s + p.y, 0) / points.length;
    const scaled = points.map(p => ({ x: cx + (p.x - cx) * scale, y: cy + (p.y - cy) * scale }));
    const span = Math.hypot(scaled[scaled.length - 1].x - scaled[0].x, scaled[scaled.length - 1].y - scaled[0].y);
    const beyond = (from, toward) => { const d = Math.hypot(from.x - toward.x, from.y - toward.y) || 1; return { x: from.x + (from.x - toward.x) / d * overshoot * span, y: from.y + (from.y - toward.y) / d * overshoot * span }; };
    const path = [beyond(scaled[0], scaled[1]), ...scaled, beyond(scaled[scaled.length - 1], scaled[scaled.length - 2])];
    const out = [];
    for (let i = 0; i < path.length; i += 1 + Math.floor(next() * 2)) { const t = i / path.length; out.push({ x: path[i].x + 1.5 * Math.sin(2 * Math.PI * 2 * t), y: path[i].y + 1.5 * Math.sin(2 * Math.PI * 3 * t + 1) }); }
    return out;
  };
  for (const profile of ['simple', 'varied', 'full']) for (let seedValue = 1; seedValue <= 8; seedValue++) {
    const t = PromptGenerator.archTarget(PromptGenerator.mulberry32(seedValue), profile, { sizeCssPx: 100, riseRatio: 0.4, rotationDeg: 0 });
    const pts = t.reference.contours[0].points, cx = pts.reduce((s, p) => s + p.x, 0) / pts.length, cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
    const line = [], a = pts[0], b = pts[pts.length - 1];
    for (let k = 0; k <= 60; k++) line.push({ x: a.x + (b.x - a.x) * k / 60, y: a.y + (b.y - a.y) * k / 60 });
    const grade = points => AttemptEvaluator.evaluate({ target: t, candidates: [{ id: 1, points }], assistance: 'freehand' });
    const label = `${profile} seed ${seedValue}`;
    assert(!grade(hand(pts.map(p => ({ x: 2 * cx - p.x, y: 2 * cy - p.y })))).accepted, `${label}: noisy upside-down arch is rejected`);
    assert(!grade(hand(pts, 1.5)).accepted, `${label}: noisy 1.5x arch is rejected`);
    assert(!grade(hand(pts, 0.65)).accepted, `${label}: noisy 0.65x arch is rejected`);
    assert(!grade(hand(pts.map(p => ({ x: p.x, y: cy + (p.y - cy) * 1.6 })))).accepted, `${label}: noisy rise changed 1.6x is rejected`);
    assert(!grade(hand(line, 1, 0)).accepted, `${label}: noisy straight line is rejected`);
  }
}

// Completed arches are tallied and counted with the shapes.
{ const stats = PromptStats.create({ getItem: () => null, setItem: () => true, removeItem: () => {} }, { debounceMs: 999999 }); stats.load();
  stats.applyTerminalEvent({ terminalEventId: 'arch-1', outcome: 'completed', target: { mode: '2d', family: 'primitive', targetType: 'Arch', profile: 'varied' }, runtime: {} });
  stats.applyTerminalEvent({ terminalEventId: 'arch-2', outcome: 'skipped', target: { mode: '2d', family: 'primitive', targetType: 'Arch', profile: 'varied' }, runtime: {} });
  stats.flush();
  const tally = PromptStats.completedTally(stats.snapshot());
  assert.strictEqual(tally.shape.arch, 1, 'only the completed arch counts'); assert.strictEqual(tally.total, 1); }

console.log('prompt-arch: PASS');
