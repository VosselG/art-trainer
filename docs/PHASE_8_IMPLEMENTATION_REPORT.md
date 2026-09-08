# Phase 8 Implementation Report — Final Telemetry Systems

Date: 2026-09-08

Phase 8 implements the final three roadmap systems:

1. Settings + telemetry reset controls
2. Historical statistics
3. Shape relationship / combination tracking

The implementation preserves the project philosophy: observe factual practice, do not grade it.

## 1. Settings and Reset System

### UI

A Settings utility button was added to the existing HUD-attached drawer. It contains data/reset operations only; no unrelated theme/customization controls were added.

Available resets:

- Triangle count
- Square count
- Circle count
- Stroke count
- Stroke distance
- Corners + six angle buckets
- Stroke direction
- Triangle variation
- Square variation
- Circle variation
- Historical statistics
- Shape relationships
- Master reset all telemetry

There is intentionally no independent coverage reset because coverage is derived from source telemetry.

### Safety semantics

Each reset uses an inline two-step confirmation.

Master reset preserves the drawing. It does not call drawing clear/persistence clear and does not mutate `strokes[]`.

All resettable stores cancel pending debounced flush timers before writing reset state, preventing stale pre-reset data from being restored later.

Explicit reset is allowed to recover a corrupted/blocked telemetry key because it is an intentional user-requested discard operation. Normal recording continues to preserve the existing corruption-isolation behavior.

### History coordination

Partial telemetry resets clear only the matching historical field(s). Examples:

- Stroke count reset does not erase stroke-distance history.
- Corner reset clears corner count, angle-bin history, and angle-coverage snapshots only.
- Triangle count reset does not clear Triangle variation coverage.
- Triangle variation reset clears only Triangle historical variation snapshots.

A history-only reset creates a fresh history baseline from current lifetime values without changing lifetime telemetry.

A relationship reset clears both lifetime relationship aggregates and the current-canvas relationship registry/history while leaving visible drawing strokes intact.

## 2. Historical Statistics

### Storage

New key:

```text
art-trainer-history-stats
```

Schema version: 1.

History is sparse by active local calendar day. It does not store raw per-stroke/per-shape event logs.

### First-run baseline

On first Phase 8 load, current lifetime counts are captured as a baseline. No daily event bucket is fabricated from those totals.

Example semantics:

```text
pre-Phase-8 lifetime strokes: 12,000
Phase-8 first run: baseline = 12,000, today activity = 0
next 43 strokes: lifetime = 12,043, today history = 43
```

### Daily aggregate contents

Each active local day can contain:

- stroke count / distance
- corner count / six angle bins
- straight-run count / straight-run distance
- Triangle / Square / Circle recognition deltas
- relationship total / pair / relation deltas
- compact latest cumulative coverage snapshot for the day

### UI

History drawer subviews:

- Overview
- Shapes
- Coverage

Range selector:

- 7D
- 30D
- All

7D/30D render inactive calendar days as zero-value display objects without persisting them. Long `All` views aggregate daily values to weekly/monthly chart columns only for rendering; stored daily data is retained unchanged.

Coverage chart aggregation uses the **latest** snapshot in an aggregated period rather than incorrectly summing percentages.

## 3. Shape Relationship / Combination Tracking

### Recognition payload

Successful primitive results now additionally carry a compact `relationship` geometry descriptor after recognition succeeds.

It includes:

- convex polygon in world coordinates;
- polygon centroid;
- world AABB;
- area;
- diagonal;
- source stroke IDs (bounded).

Convex relation polygons are capped at 24 vertices. This metadata never participates in primitive classification.

The descriptor propagates through:

```text
classifyShape
→ classifyClusterEnsemble
→ classifyClusters
→ Worker or fallback
→ main.js
→ shapeRelationshipStats
```

Nested/multi-result clusters retain geometry belonging to each actual recognized result rather than inheriting whole-cluster bounds.

### Geometry classifier

New pure module:

```text
js/shape-relationship-analysis.js
```

Final constants:

```text
containmentRatio = 0.90
overlapRatio     = 0.08
touchGapRatio    = 0.035
nearbyGapRatio   = 0.35
```

Relationship precedence:

```text
contains → overlaps → touches → nearby → null
```

Containment uses convex intersection ratio plus centroid/location logic. Overlap uses intersection area. Touch/nearby use minimum polygon-boundary distance normalized by the smaller shape diagonal.

All geometry is world-space and therefore independent of camera zoom.

### Persistence

Lifetime aggregate key:

```text
art-trainer-shape-relationship-stats
```

Current-canvas registry key:

```text
art-trainer-shape-relationship-canvas
```

Lifetime data stores aggregate counts only:

- total relationship observations
- relation totals
- pair totals
- pair × relation totals
- directional containment totals

The current registry stores recognized instances and each evaluated relationship edge so pair observations are not double-counted after reload.

### Candidate performance

A dedicated current-canvas uniform grid limits exact pair tests to local candidates. A runtime `Map(instanceId → instance)` is rebuilt once at load and updated incrementally, avoiding an O(n) ID-map rebuild for every newly recognized shape.

Current Phase 8 performance sanity in the development container:

```text
5,000 sparse recognized instances: roughly 30–40 ms total insertion
20,000 same-day history events: roughly 10–15 ms total aggregation
```

These are regression sanity figures, not user-device guarantees.

### UI

Relationships drawer subviews:

- Overview
- Pairs
- Canvas

Pair view covers all six unordered primitive pair families and displays relation breakdown plus containment direction where applicable.

Current-canvas `Canvas` view computes connected components from pair edges and reports factual group composition such as:

```text
△ 2   □ 1   ○ 3
```

It does not create arbitrary motif scores.

Relationship hover text follows count-first language such as:

```text
12 observations · Triangle + Circle
7 observations · Square contains Circle
```

## 4. Clear Canvas Behavior

Clear Canvas now also clears the current-canvas relationship registry/index because those instances belong to the removed drawing.

It continues to preserve:

- primitive lifetime counts
- practice telemetry
- stroke direction
- shape variation
- lifetime relationship aggregates
- historical statistics

## 5. Corruption / Failure Isolation

New persistent modules follow the existing safe-storage philosophy:

- malformed existing bytes are not silently overwritten during normal operation;
- in-memory tracking can continue when safe;
- automatic writes are blocked after persistence failure;
- explicit reset is the deliberate recovery path;
- a relationship metadata failure does not affect primitive count or variation telemetry;
- a history persistence failure does not stop drawing/recognition.

Relationship storage validation additionally checks aggregate consistency, valid pair families, edge uniqueness, pair/shape agreement, valid containment endpoints, and monotonic `nextInstanceId`.

## 6. Regression Tests Added

Phase 8-specific tests include:

```text
tests/shape-counts.js
tests/phase8-resets.js
tests/history-stats.js
tests/shape-relationship-analysis.js
tests/shape-relationship-stats.js
tests/recognition-relationship-worker.js
tests/phase8-ui.js
tests/phase8-performance.js
```

`main-runtime-smoke.js` was extended to exercise:

- History / Relationships / Settings drawer entry points;
- master reset drawing preservation;
- current relationship registry reset;
- existing Clear Canvas preservation semantics.

The pre-existing recognition, storage, camera, telemetry, coverage and performance suites remain part of final release verification.

## 7. Packaging

The Phase 8 replacement ZIP must exclude:

```text
.git/
single_file_repo/
```

The final ZIP is extracted to a separate verification directory and the complete test suite is rerun against the extracted bytes before delivery.
