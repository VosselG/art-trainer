# Art Trainer — Phase 4 Practice Telemetry Implementation Report

Implemented from `ART_TRAINER_PRACTICE_TELEMETRY_ROADMAP_AND_PHASE_4_PLAN.md`.

## Shipped in this phase

1. **Lifetime Stroke Count Tracker**
2. **Lifetime Stroke Distance Tracker**
3. Small reusable `js/practice-stats.js` persistence module
4. HUD rows for the two factual lifetime totals
5. Regression coverage for telemetry semantics and persistence

No milestones, achievements, XP, goals, streaks, or reward mechanics were added.

## Storage

New key:

```text
art-trainer-practice-stats
```

Schema:

```js
{
  version: 1,
  strokeCount: Number,
  strokeDistanceCssPx: Number
}
```

The existing key remains exactly unchanged:

```text
art-trainer-shape-counts
```

Drawing history remains under the Phase 3 chunked persistence system and is not mixed with practice telemetry.

## Stroke count semantics

One completed drawing gesture counts when its accepted path distance is greater than zero.

- normal line: +1
- scribble: +1
- one-stroke circle: +1
- four separately drawn sides: +4
- bare click with no movement: +0
- Space-key drawing: same behavior as mouse drawing

Recognition does not control this total.

## Distance semantics

Canonical distance is recorded in CSS/input-space pixels, not world coordinates.

Properties:

- camera zoom does not scale the statistic
- panning does not count
- zooming does not count
- inactive cursor movement does not count
- distance is captured before finalized geometry is simplified by RDP
- a fixed CSS-space sampling gate prevents the low-zoom world-detail safety cap from adding extra telemetry noise
- a forced release endpoint preserves the final real segment

HUD conversion uses the CSS reference relationship of 96 CSS px per inch and automatically displays cm, m, or km. Stored history remains high-precision CSS pixels so display policy can change later without rewriting telemetry.

## Persistence behavior

- telemetry updates in memory immediately
- tiny writes are debounced (~1.5 seconds)
- rapid strokes share a single pending write
- `saveSession()`, `pagehide`, `beforeunload`, and Clear Canvas provide additional flush points
- malformed existing practice telemetry is not silently overwritten
- if telemetry persistence fails, drawing continues and the current page session keeps accumulating in memory

## Clear Canvas

Clear Canvas now explicitly flushes lifetime telemetry before deleting disposable drawing history.

It does **not** clear:

- `art-trainer-shape-counts`
- `art-trainer-practice-stats`

## Historical baseline

The new counters begin at zero the first time this Phase 4 build runs unless a valid `art-trainer-practice-stats` key already exists.

No attempt is made to fabricate a historical total from the current saved canvas because previously cleared practice cannot be reconstructed honestly.

## Tests added/extended

New:

- `tests/practice-stats.js`

Extended:

- `tests/main-runtime-smoke.js`

Coverage includes:

- zero-length click does not count
- real stroke increments once
- distance persists atomically with count
- count-only v1 telemetry loads with distance zero
- corrupted telemetry is not overwritten
- storage failures do not break drawing/session telemetry
- same client-space path at scales 0.25, 0.5, 1, 2, and 4 records identical distance
- pre-simplification path distance survives RDP geometry simplification
- pan movement during an open drawing gesture is excluded
- Space-key drawing uses the same tracker
- Clear Canvas preserves practice telemetry
- existing shape counts remain unchanged

Existing Phase 2/3 persistence, spatial-index, viewport, camera, recognition-boundary, optimization, and performance regression tests remain green.
