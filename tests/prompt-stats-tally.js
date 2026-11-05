'use strict';
const assert = require('assert');
const PromptStats = require('../js/prompt-stats');

function store() { const m = new Map(); return { m, getItem: k => m.get(k) || null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; }
const ZERO = { line: 0, angle: 0, shape: { triangle: 0, rectangle: 0, circle: 0, arch: 0 }, relationship: 0, composition: 0, form: 0, total: 0 };

const LINE = { mode: '2d', family: 'direction', targetType: 'StraightRun', profile: 'varied' };
const CORNER = { mode: '2d', family: 'corner', targetType: 'Corner', profile: 'varied' };
const TRIANGLE = { mode: '2d', family: 'primitive', targetType: 'Triangle', profile: 'varied' };
const SQUARE = { mode: '2d', family: 'primitive', targetType: 'Square', profile: 'varied' };
const CIRCLE = { mode: '2d', family: 'primitive', targetType: 'Circle', profile: 'varied' };
const ARCH = { mode: '2d', family: 'primitive', targetType: 'Arch', profile: 'varied' };
const RELATION = { mode: '2d', family: 'relationship', targetType: 'Square|touches|Circle', profile: 'varied' };
const COMPOSITION = { mode: '2d', family: 'composition2d', targetType: 'Square+Circle', profile: 'varied' };
const FORM = { mode: '3d', family: 'form', targetType: 'Cylinder', profile: 'varied' };
const FORM_PAIR = { mode: '3d', family: 'formComposition', targetType: 'Cube+Cylinder', profile: 'varied' };

let eventCount = 0;
function outcome(target, kind) { eventCount += 1; return { terminalEventId: `tally-event-${eventCount}`, outcome: kind, target, runtime: {} }; }

const storage = store();
const stats = PromptStats.create(storage, { debounceMs: 999999 });
assert(stats.load().ok, 'prompt stats load');

// An empty history tallies to zero.
assert.strictEqual(JSON.stringify(PromptStats.completedTally(stats.snapshot())), JSON.stringify(ZERO), 'an empty history tallies to zero');

// Each family and target type lands in its own category; skipped, stopped and try-again outcomes do not count.
const events = [
  outcome(LINE, 'completed'), outcome(LINE, 'completed'), outcome(LINE, 'skipped'), outcome(LINE, 'stopped'),
  outcome(CORNER, 'completed'), outcome(CORNER, 'stopped'),
  outcome(TRIANGLE, 'completed'), outcome(TRIANGLE, 'completed'), outcome(TRIANGLE, 'completed'), outcome(TRIANGLE, 'skipped'),
  outcome(SQUARE, 'completed'), outcome(CIRCLE, 'completed'), outcome(CIRCLE, 'completed'),
  outcome(ARCH, 'completed'), outcome(ARCH, 'completed'), outcome(ARCH, 'skipped'),
  outcome(RELATION, 'completed'), outcome(COMPOSITION, 'completed'), outcome(FORM, 'completed'), outcome(FORM_PAIR, 'completed')
];
for (const event of events) assert.strictEqual(stats.applyTerminalEvent(event).ok, true, `${event.outcome} ${event.target.targetType} applies`);
const tally = PromptStats.completedTally(stats.snapshot());
assert.strictEqual(JSON.stringify(tally), JSON.stringify({ line: 2, angle: 1, shape: { triangle: 3, rectangle: 1, circle: 2, arch: 2 }, relationship: 1, composition: 1, form: 2, total: 15 }), 'completed outcomes are tallied per category, excluding skipped and stopped');

// A terminal event that is applied twice is counted once.
const repeated = outcome(LINE, 'completed');
assert.strictEqual(stats.applyTerminalEvent(repeated).duplicate, false, 'the first application is new');
assert.strictEqual(stats.applyTerminalEvent(repeated).duplicate, true, 'the second application is a duplicate');
assert.strictEqual(PromptStats.completedTally(stats.snapshot()).line, 3, 'a duplicate terminal event is counted once');

// Missing, empty and legacy snapshots tally safely. Legacy totals carry no per-family detail, so they are not guessed.
assert.strictEqual(JSON.stringify(PromptStats.completedTally(null)), JSON.stringify(ZERO), 'a missing snapshot tallies to zero');
assert.strictEqual(JSON.stringify(PromptStats.completedTally({})), JSON.stringify(ZERO), 'an empty snapshot tallies to zero');
const legacy = PromptStats.normalize({ version: 1, shown: 4, completed: 2, skipped: 1, stopped: 1 });
assert(legacy, 'a version 1 snapshot still normalizes');
assert.strictEqual(JSON.stringify(PromptStats.completedTally(legacy)), JSON.stringify(ZERO), 'a legacy snapshot without family detail tallies to zero');

// Clear the pending debounced save so the process can exit.
stats.flush();
console.log('prompt-stats-tally: PASS');
