# Art Trainer — Practice Telemetry Roadmap + Phase 4 Implementation Plan

## Status

**Planning only. No application code is to be changed until explicit approval.**

This document defines:

1. the long-term implementation order for the learning/telemetry system;
2. the exact semantics of the first two trackers;
3. a technical implementation plan for the **Lifetime Stroke Count Tracker**;
4. a technical implementation plan for the **Lifetime Stroke Distance Tracker**;
5. compatibility, persistence, migration, testing, and rollback requirements.

---

# 1. Core philosophy

The Art Trainer should **observe practice, not direct it**.

The system should record what actually happened:

- how many strokes were drawn;
- how much path distance was drawn;
- which angles/corners were used;
- which shape sizes, rotations, and aspect ratios were explored;
- which movement directions were used;
- where practice is dense or sparse.

It should **not** create artificial incentives such as:

- achievements;
- milestones;
- XP;
- levels;
- streak pressure;
- quests;
- daily goals;
- completion percentages presented as objectives;
- rewards for gaming the metric.

A number is useful because it is a factual record, not because the program tells the user to make it larger.

The long-term system should therefore behave more like an instrument panel than a game.

---

# 2. One system, many independent trackers

All future practice measurements should live under one conceptual system:

```text
Finished drawing gesture
        |
        v
Practice telemetry event
        |
        +--> Stroke count
        +--> Stroke path distance
        +--> Corner / angle analysis
        +--> Stroke direction analysis
        +--> Shape variation analysis
        +--> Future relationship analysis
```

However, the implementation should remain modular.

Each tracker must be able to be:

- added independently;
- tested independently;
- disabled independently if a regression appears;
- migrated independently;
- displayed independently.

This lets the trainer evolve slowly without turning one experimental feature into a dependency for every other feature.

---

# 3. Master implementation roadmap

This is the current ordered roadmap for the learning system.

Use this section as the checklist going forward.

## Already present

- [x] **Primitive lifetime counts** — Triangle / Square / Circle
- [x] **2D infinite drawing foundation**
- [x] **Geometric shape recognition**
- [x] **Viewport/spatial optimization foundation**
- [x] **Incremental drawing persistence foundation**

## Learning / practice telemetry roadmap

### 1. Lifetime stroke count

- [ ] **Stroke Count Tracker**

Records how many real drawing strokes have been completed since tracking began.

The number simply accumulates.

No target is attached to it.

---

### 2. Lifetime stroke distance

- [ ] **Stroke Distance Tracker**

Records the cumulative path length physically traversed by the drawing cursor while making accepted strokes.

This must be invariant to canvas zoom so changing zoom cannot manipulate the statistic.

---

### 3. One-stroke corner / angle tracker

- [ ] **Corner + Angle Tracker**

Detect meaningful directional corners inside a single continuous stroke.

Examples:

```text
L       -> 1 corner
V       -> 1 corner
/\/\/    -> several corners
circle  -> 0 corners
S curve -> 0 corners
```

Store the actual measured angle for each valid corner.

Future statistics can reveal which angle ranges naturally occur frequently or rarely.

---

### 4. Shape variation tracker

- [ ] **Shape Variation Tracker**

For every recognized primitive, record descriptive geometry rather than only its category.

Initial dimensions:

- size;
- rotation/orientation;
- aspect ratio;
- shape-specific proportions where useful.

Examples:

- narrow vs. wide rectangles;
- small vs. large triangles;
- circular vs. strongly elliptical circles;
- common vs. uncommon orientations.

This is the foundation of the motor-vocabulary idea.

---

### 5. Stroke direction tracker

- [ ] **Stroke Direction Tracker**

For sufficiently straight stroke segments, record drawing direction.

Examples:

- left -> right;
- right -> left;
- upper-left -> lower-right;
- lower-right -> upper-left;
- continuous angular distribution rather than only eight symbolic directions.

Direction should preserve travel direction, not merely line orientation.

A line drawn left-to-right and the same line drawn right-to-left are different motor actions.

---

### 6. Coverage maps / motor-vocabulary views

- [ ] **Coverage Visualization System**

Turn accumulated distributions into factual maps showing dense and sparse practice regions.

Possible views:

- shape rotation x size heatmap;
- shape aspect-ratio distribution;
- stroke direction wheel;
- angle distribution;
- size distribution;
- multi-dimensional primitive coverage views.

Important:

These are **descriptive maps**, not completion bars.

The program should say, in effect:

> this region contains many observations; this other region contains few.

It should not say:

> fill this missing region to win.

---

### 7. Historical statistics

- [ ] **Historical Statistics System**

Once enough telemetry exists, record aggregates over time.

Potential factual statistics:

- strokes per session/day/week/month;
- distance per session/day/week/month;
- shapes drawn over time;
- average stroke length;
- angle-distribution changes;
- rotation-distribution changes;
- average primitive scale over time;
- aspect-ratio distribution over time;
- active drawing time;
- changes in variety over long periods.

This should answer questions such as:

> Has the way I naturally draw changed over six months?

without attaching judgment to that change.

---

### 8. Spatial relationship / combination tracker

- [ ] **Shape Relationship Tracker**

After individual primitives are well tracked, analyze relationships between them.

Possible factual relationships:

- one primitive inside another;
- overlapping primitives;
- touching primitives;
- repeated forms;
- parallel arrangements;
- radial arrangements;
- stacked forms;
- clusters of primitives.

This moves the system from primitive vocabulary toward composition vocabulary.

This should be implemented last because reliable relationship tracking depends on having mature primitive telemetry first.

---

# 4. Why stroke count comes before stroke distance

Both are simple from the user's perspective, but stroke count is the smallest useful telemetry feature.

Implementing it first lets us validate:

- the new practice-statistics persistence key;
- durability across reloads;
- Clear Canvas semantics;
- the HUD placement;
- save/restore behavior;
- interaction with existing shape counters;
- migration/versioning.

Once that foundation is proven, stroke distance can reuse it.

This follows the user's requirement to implement **one feature at a time**.

Recommended coding order:

```text
Phase 4A -> Lifetime Stroke Count only
          test + use it
          approval

Phase 4B -> Lifetime Stroke Distance only
          test + use it
          approval

Phase 5  -> Corner / Angle Tracker
```

The two trackers are planned together here, but they should not be activated in one unreviewed batch.

---

# 5. Shared telemetry foundation

The first tracker should introduce the smallest possible persistent telemetry container.

## Proposed storage key

```text
art-trainer-practice-stats
```

Do **not** reuse or modify:

```text
art-trainer-shape-counts
```

The existing shape-count key remains completely independent for compatibility.

## Initial schema

After Phase 4A:

```js
{
  version: 1,
  strokeCount: 12345
}
```

After Phase 4B:

```js
{
  version: 1,
  strokeCount: 12345,
  strokeDistanceCssPx: 9876543.21
}
```

Additional trackers can add their own structures later, preferably through schema-version upgrades rather than replacing this data blindly.

## Why use one practice-statistics key?

These values are:

- tiny;
- lifetime-oriented;
- conceptually related;
- inexpensive to parse;
- independent from the potentially huge drawing save.

The drawing persistence system should remain focused on drawable geometry.

The telemetry key should remain focused on lifetime factual totals.

---

# 6. Lifetime semantics

## Critical distinction

The drawing canvas is disposable.

Practice telemetry is not.

Therefore:

### Clear Canvas

Must clear:

- current drawing strokes;
- drawing spatial index;
- drawing persistence chunks.

Must **not** clear:

- Triangle count;
- Square count;
- Circle count;
- lifetime stroke count;
- lifetime stroke distance;
- future angle/coverage history.

This matches the existing lifetime-shape-count philosophy.

## Repo/file replacement

Replacing the repository files at the same browser origin/path should not clear telemetry because the values live in browser storage.

The key names must remain stable once released.

---

# 7. What counts as a stroke?

This needs a precise definition before implementation.

## Recommended definition

A counted stroke is:

> one completed drawing gesture containing at least one non-zero accepted path segment.

In practical terms:

1. drawing begins via left mouse input or the existing Space drawing mechanism;
2. at least one distinct endpoint is accepted;
3. the gesture ends normally;
4. its accepted path distance is greater than zero;
5. then `strokeCount += 1`.

## Why not count bare clicks?

The current application can technically create a one-point stroke when the mouse is pressed and released without moving.

That point:

- contains no path;
- is not a visible line path;
- contributes zero motor travel;
- may be accidental.

Counting it would make the statistic partly reflect clicking behavior rather than drawing behavior.

Therefore the proposed rule is:

```text
zero-length click -> not a counted stroke
non-zero drawing gesture -> counted stroke
```

A tiny but real movement still counts.

## Cancellation / abnormal input

A stroke should only count once.

The implementation must guard against:

- duplicate mouseup events;
- Space key release plus mouse release overlap;
- losing window focus;
- pointer cancellation if pointer events are introduced later;
- double-finalization bugs.

The existing `finishStroke()` path should remain the single authoritative place where a completed stroke becomes eligible for telemetry.

---

# 8. Phase 4A — Lifetime Stroke Count Tracker

## Goal

Add a factual lifetime count of completed non-zero drawing strokes.

Example HUD concept:

```text
48,294  ✎
```

or another minimal stroke/line icon chosen to fit the existing HUD.

Number on the left, icon on the right.

No label such as “goal,” “level,” or “progress.”

---

## 8.1 Data source

Use the existing stroke finalization path:

```text
beginStroke()
    |
appendStrokePoint()
    |
finishStroke()
```

Do not count strokes:

- at mousedown;
- at every appended point;
- from shape recognition;
- during autosave;
- during drawing load.

Count exactly once when `finishStroke()` confirms a genuine non-zero path.

---

## 8.2 Need a per-active-stroke telemetry accumulator

When a stroke begins, initialize lightweight transient state such as:

```js
activePracticeStroke = {
  pathDistanceCssPx: 0
};
```

Even in Phase 4A, tracking whether path distance is non-zero is useful for deciding whether the gesture counts.

This object is temporary and should be discarded when the stroke ends.

It is **not** added to the persistent stroke geometry.

---

## 8.3 Increment logic

At finalization:

```text
if activePracticeStroke.pathDistanceCssPx > 0:
    lifetime stroke count += 1
else:
    do not increment
```

Increment occurs only after the stroke has reached the normal finalization path.

The count is independent from whether the shape recognizer succeeds.

Examples:

```text
scribble          -> +1 stroke
straight line     -> +1 stroke
circle            -> +1 stroke
four-line square  -> +4 strokes
one-stroke square -> +1 stroke
bare click        -> +0 strokes
```

This is intentional.

The tracker measures drawing gestures, not shapes.

---

## 8.4 Persistence strategy

### Recommended approach

Update the in-memory telemetry immediately when the stroke finishes.

Persist the small stats object with a lightweight debounced flush.

Suggested behavior:

- mark telemetry dirty after a qualifying stroke;
- debounce storage write for ~1–2 seconds;
- flush on `pagehide` / `beforeunload` where possible;
- flush if an existing drawing autosave occurs first.

### Why not write localStorage on every mouse event?

Never do this.

Only stroke completion changes lifetime stroke count.

### Why not necessarily write on every finished stroke immediately?

A tiny JSON write is inexpensive, but rapid repeated stroke practice could generate many synchronous `localStorage` calls.

A very short debounce preserves durability while batching bursts.

Example:

```text
20 rapid strokes in 1 second
        |
20 in-memory increments
        |
1 tiny localStorage write
```

---

## 8.5 Data safety

Storage update must be defensive.

On startup:

1. read `art-trainer-practice-stats`;
2. JSON parse in `try/catch`;
3. validate version;
4. validate `strokeCount` is finite, integer, and >= 0;
5. if invalid, do not overwrite the corrupted value automatically until recovery behavior is explicitly determined.

Preferred philosophy:

> corrupted telemetry should not silently destroy previously recorded telemetry.

If the key does not exist, initialize normally.

---

## 8.6 Existing drawings and initial baseline

There is no reliable way to reconstruct the user's **true historical lifetime stroke count** because old canvases may already have been cleared in the past.

Therefore we should **not pretend we know it**.

### Recommended rule

When the tracker is first installed:

```text
strokeCount = 0
```

and it counts from that moment forward.

Do **not** automatically use `strokes.length` as “lifetime count.”

Why:

- current drawing may contain only part of historical practice;
- cleared strokes are gone;
- imported/legacy saved strokes may not represent gestures exactly;
- silently backfilling would make the statistic internally inconsistent.

The number should represent:

> strokes recorded since stroke tracking was introduced.

The UI does not need to display that sentence constantly; it is simply the semantic truth of the data.

---

## 8.7 HUD integration

The tracker should live visually beside the existing primitive counts without overwhelming the HUD.

Potential layout:

```text
850 △   876 □   1002 ○   48,294 ✎
```

Alternative icon can be chosen after visual inspection.

Requirements:

- number remains readable at large values;
- no animation that suggests achievement;
- no celebratory flash;
- no milestone state;
- update immediately after stroke finalization;
- no layout thrash during drawing.

### Number formatting

Use locale-aware grouping for large integer counts if it fits the visual design:

```text
48294 -> 48,294
```

The underlying stored value remains numeric.

---

## 8.8 Resource impact

Expected impact is effectively negligible.

Per active stroke:

- one tiny accumulator;
- one comparison on completion;
- one integer increment;
- occasional tiny persistence write;
- one HUD text update.

It must not introduce:

- animation loops;
- per-frame telemetry work;
- new canvas redraws;
- recognition work;
- new spatial-index entries.

---

## 8.9 Tests for Phase 4A

### Functional

- one line -> +1;
- one circle -> +1;
- one scribble -> +1;
- four independent line gestures -> +4;
- zero-motion click -> +0;
- Space-drawn stroke -> +1;
- shape recognition result does not double-count stroke;
- multi-stroke recognized square still counts its constituent drawing gestures individually.

### Persistence

- reload keeps count;
- Clear Canvas keeps count;
- drawing autosave keeps count;
- replacing drawing storage does not affect count;
- shape count key remains untouched.

### Regression

- existing shape recognition tests still pass;
- existing persistence tests still pass;
- idle CPU/GPU remains zero;
- stroke drawing feel remains unchanged.

---

# 9. Phase 4B — Lifetime Stroke Distance Tracker

## Goal

Record cumulative distance traversed by actual drawing motion.

Example HUD concept:

```text
12.48 m  〰
```

The number is on the left and the line/string-like icon is on the right.

No target or progression state is attached.

---

# 10. Most important distance-design decision

## Do NOT measure world-space path length

Current drawing geometry is stored in world coordinates.

If lifetime distance were calculated directly from those coordinates, zoom would manipulate the statistic.

Example:

```text
same 500-pixel hand/cursor movement

at scale 2.0 -> ~250 world units
at scale 1.0 -> ~500 world units
at scale 0.5 -> ~1000 world units
```

That would be wrong for the intended learning statistic.

The user's physical drawing action was essentially the same.

The telemetry system should therefore measure **screen/input path distance**, not world-space object size.

---

# 11. Canonical distance unit

## Store CSS-pixel path length internally

Canonical lifetime field:

```js
strokeDistanceCssPx
```

This is the cumulative accepted drawing path in CSS-pixel coordinate space.

Benefits:

- independent from canvas zoom;
- independent from world-space scale;
- does not depend on how geometry is later simplified;
- easy to accumulate accurately;
- display unit can be changed later without migrating historical data.

Never store only a rounded `meters` value.

Store the high-precision canonical distance.

---

# 12. Why distance must be measured before RDP simplification

Phase 2/3 deliberately simplify finalized stroke geometry to reduce RAM/render cost.

Example raw accepted path:

```text
A -- slight bend -- slight bend -- B
```

RDP may later simplify it toward:

```text
A ----------------------------- B
```

If distance were computed from persisted simplified geometry, total distance would be systematically underestimated.

Therefore:

> distance must accumulate live from accepted input segments before final stroke simplification.

The simplifier must never be allowed to alter already-recorded practice distance.

---

# 13. Why distance should not use every raw mousemove event

At the opposite extreme, using absolutely every raw browser movement event would make the statistic hardware-dependent and noisy.

Different devices/browser event rates can produce different amounts of tiny jitter.

The current drawing engine already applies conservative spatial point filtering.

Therefore the recommended definition is:

> path length of the accepted stroke samples that the drawing engine considers meaningful, before final RDP simplification.

This gives us a useful middle ground:

- microscopic mouse noise is rejected;
- genuine movement is counted;
- distance follows the actual drawn path;
- results are aligned with the geometry the user generated.

---

# 14. Segment accumulation

During `appendStrokePoint()` the code already knows:

```text
previous world point
new world point
current scale
```

For a camera that has not changed during the segment, the corresponding CSS-pixel distance is:

```text
sqrt(dxWorld^2 + dyWorld^2) * scale
```

However, a more robust future-safe implementation is to keep the previous accepted **input-space point** directly.

Recommended active state:

```js
activePracticeStroke = {
  previousClientX: ...,
  previousClientY: ...,
  pathDistanceCssPx: 0
};
```

When an accepted point is appended:

```text
dx = acceptedClientX - previousAcceptedClientX
dy = acceptedClientY - previousAcceptedClientY
segmentDistance = hypot(dx, dy)
pathDistanceCssPx += segmentDistance
```

Then update the previous accepted client position.

This is naturally zoom-invariant.

---

# 15. Important interaction with point filtering

The app currently decides whether a world point should be accepted inside `appendStrokePoint()`.

Distance must increase **only when the corresponding point is accepted**.

Do not do this:

```text
mousemove -> add distance -> point rejected
```

Do this:

```text
mousemove
    |
point passes stroke sampling filter?
    |
   yes
    |
append point + add segment distance
```

The forced release endpoint should also contribute its final segment distance if it differs from the last accepted point.

---

# 16. Panning and zooming must not count

Only active drawing movement contributes.

Never count:

- middle-mouse pan movement;
- wheel zoom;
- cursor motion while not drawing;
- custom cursor animation;
- camera preview movement;
- loading strokes;
- exporting PNG;
- recognition calculations.

The statistic is specifically **drawing path distance**.

---

# 17. Space-key drawing

The existing Space mechanism begins a drawing stroke at the current cursor position.

Distance behavior must be identical to left-mouse drawing.

The input mechanism should not affect telemetry semantics.

```text
mouse stroke -> same tracker
Space stroke -> same tracker
```

---

# 18. Camera changes during an active stroke

The current code permits unusual cases where zoom/pan may occur while drawing, even though they are rare.

Using accepted client-space positions protects the distance statistic from camera transform changes.

World-space geometry may transform differently, but cursor-path distance still reflects the drawing motion.

This is another reason to prefer client-space accumulation over reconstructing distance later from stored geometry.

---

# 19. Converting canonical distance to a display unit

The stored statistic should remain CSS pixels.

The HUD can convert it for readability.

There are two defensible choices.

## Option A — CSS reference meters

CSS defines a reference relationship of 96 CSS px per inch.

Therefore:

```text
1 meter ~= 3779.527559 CSS px
```

Display conversion:

```text
meters = strokeDistanceCssPx / 3779.527559
```

Advantages:

- principled fixed conversion;
- naturally yields cm/m/km-style values;
- no arbitrary “game meter” scale;
- historical values remain stable.

Caveat:

This is a **CSS reference distance**, not a calibrated measurement of the physical distance travelled by the user's hand across the desk.

That distinction should be documented.

## Option B — keep display in px initially

Example:

```text
47,821 px  〰
```

This is technically the most literal representation, but far less intuitive as a lifetime number.

## Recommendation

Use **Option A for display**, while keeping CSS px as the canonical stored measurement.

This gives the user the desired intuitive `m` / `km` readout without corrupting the underlying factual measurement.

---

# 20. Automatic distance formatting

Do not show excessive decimal noise.

Suggested display rules:

```text
< 1 m        -> cm
1 m–999.99 m -> m
>= 1000 m    -> km
```

Examples:

```text
42.7 cm  〰
12.48 m  〰
3.72 km  〰
```

At very large lifetime values:

```text
412.7 km  〰
```

Underlying precision is never thrown away.

Formatting is presentation only.

---

# 21. Distance persistence

At completion of a qualifying stroke:

```text
lifetime.strokeDistanceCssPx += activePracticeStroke.pathDistanceCssPx
```

Then use the same tiny practice-telemetry persistence scheduler introduced in Phase 4A.

This means count and distance commit together atomically inside one JSON value.

Example:

```js
{
  version: 1,
  strokeCount: 48294,
  strokeDistanceCssPx: 46912.337...
}
```

This keeps the two statistics synchronized.

---

# 22. Numerical precision and longevity

JavaScript's `Number` type has more than enough precision for this lifetime measurement.

Even extremely large totals remain safe for realistic use.

Avoid rounding on every stroke.

Bad:

```text
round stroke to 0.01 m
add rounded value forever
```

Good:

```text
accumulate high-precision CSS-pixel distance
round only when rendering HUD text
```

This prevents cumulative rounding error.

---

# 23. Existing history and distance baseline

True historical lifetime distance cannot be reconstructed.

Persisted stroke geometry is:

- only the current retained canvas history;
- potentially simplified;
- world-space rather than accepted input-space distance;
- missing any work cleared in earlier sessions.

Therefore Phase 4B should **not back-calculate “lifetime distance” from existing saved strokes**.

Initial value:

```text
strokeDistanceCssPx = 0
```

when distance tracking first becomes available.

This is honest and consistent.

From then onward it records actual accepted drawing travel.

---

# 24. HUD layout with both trackers eventually active

Possible compact arrangement:

```text
850 △   876 □   1002 ○   48,294 ✎   12.48 m 〰
```

or, depending on width:

```text
850 △   876 □   1002 ○
48,294 ✎   12.48 m 〰
```

Responsive rules should avoid forcing the canvas into a smaller usable area.

The tracker HUD remains informational, not interactive.

---

# 25. No celebration / flash behavior

Existing primitive recognition uses a brief HUD flash when a shape is recognized.

For lifetime stroke count and distance, recommended behavior is **no flash**.

Reason:

Every stroke would trigger it, turning ordinary drawing into a constant reward signal.

That conflicts with the intended passive measurement philosophy.

The numbers should simply change.

---

# 26. Resource-performance requirements

The telemetry system must maintain the optimization work already completed.

## Strict requirements

While idle:

```text
no new requestAnimationFrame loop
no polling interval
no statistics recalculation loop
```

During drawing:

Per accepted point, distance tracking adds only:

```text
two subtractions
hypot calculation
one addition
small state update
```

At stroke completion:

```text
one counter increment
one lifetime distance addition
one HUD update
one debounced tiny persistence update
```

This is negligible relative to Canvas2D rendering and recognition.

---

# 27. Practice stats persistence module design

Rather than scattering localStorage calls through `main.js`, create a small dedicated module when Phase 4A is implemented.

Possible file:

```text
js/practice-stats.js
```

Responsibilities:

- define storage key;
- define schema version;
- validate loaded data;
- expose getters;
- record completed stroke;
- record distance once Phase 4B exists;
- schedule/flush persistence;
- preserve data across Clear Canvas;
- migrate future schema versions.

It should **not** know anything about:

- Canvas2D rendering;
- spatial indexing;
- recognition;
- camera coordinates;
- autosave chunks.

This separation is important because many future trackers will depend on the same telemetry foundation.

---

# 28. Suggested module interface after Phase 4B

Conceptual only:

```js
const practiceStats = PracticeStats.create(localStorage);
practiceStats.load();

practiceStats.recordStroke({
  distanceCssPx
});

practiceStats.getStrokeCount();
practiceStats.getStrokeDistanceCssPx();
practiceStats.flush();
```

Future trackers can expand `recordStroke()` with optional analysis data without forcing current callers to know about persistence internals.

---

# 29. Transaction semantics

Count and distance for one gesture should be recorded together.

Avoid this failure mode:

```text
stroke count persisted
browser closes
stroke distance not persisted
```

Once Phase 4B exists, one completed stroke telemetry event should update both values in memory before any persistence flush.

The serialized stats object then captures a coherent snapshot.

---

# 30. Interaction with drawing autosave

Practice stats should not depend on drawing chunks to survive Clear Canvas.

However, the app can opportunistically call:

```text
practiceStats.flush()
```

when a normal drawing autosave already occurs.

This lets existing save activity act as an additional durability point without coupling data formats.

---

# 31. Page lifecycle durability

Use appropriate low-cost lifecycle hooks:

- `pagehide` preferred where useful;
- `beforeunload` as existing fallback;
- possibly `visibilitychange` when the document becomes hidden if testing shows value.

Do not introduce aggressive repeated storage writes.

---

# 32. Failure handling

If stats persistence fails due to quota or storage exceptions:

- drawing must continue normally;
- shape recognition must continue;
- no crash;
- telemetry remains in memory for the current page session;
- warn in console;
- avoid repeatedly throwing on every stroke if storage remains unavailable.

Because the stats payload is tiny, quota failure would probably indicate a broader browser-storage problem rather than telemetry itself.

---

# 33. Clear Canvas behavior test

This deserves an explicit regression test because it is central to the philosophy.

Before clear:

```text
Triangle = 1000
Stroke Count = 5000
Distance = 250 m
Canvas strokes = 800
```

After Clear Canvas:

```text
Triangle = 1000
Stroke Count = 5000
Distance = 250 m
Canvas strokes = 0
```

Then draw one valid stroke:

```text
Stroke Count = 5001
Distance > 250 m
```

---

# 34. Recognition independence test

Telemetry must not derive count or distance from recognition.

Examples:

## Unrecognized scribble

```text
shape count    -> unchanged
stroke count   -> +1
stroke distance -> increases
```

## Recognized one-stroke circle

```text
Circle         -> +1
stroke count   -> +1
stroke distance -> increases
```

## Four-stroke rectangle

```text
Square         -> eventually +1 if recognized
stroke count   -> +4
stroke distance -> sum of all four drawing gestures
```

These represent different factual layers and should remain separate.

---

# 35. Zoom-invariance tests for distance

A synthetic test should simulate the same client-space path at several canvas zoom levels.

Example path:

```text
(100,100)
(200,100)
(300,150)
```

Run at:

```text
scale = 0.25
scale = 0.5
scale = 1
scale = 2
scale = 4
```

Expected:

```text
lifetime distance contribution is equal within floating-point tolerance
```

World-space coordinate paths will differ.

Telemetry distance must not.

---

# 36. Simplification-invariance tests

Construct a stroke whose finalized geometry is strongly simplified by RDP.

Record the pre-simplification accepted path distance.

After simplification:

```text
stored stroke coordinates may shrink dramatically
```

Expected telemetry:

```text
distance remains the original accepted input path distance
```

This confirms RAM optimization cannot silently rewrite learning statistics.

---

# 37. Input filtering tests

Test many sub-threshold jitter events between two meaningful points.

Expected:

- rejected jitter events do not increase path distance;
- accepted endpoint movement does;
- hardware noise does not inflate totals substantially.

---

# 38. Large-session tests

Simulate large counts:

```text
1,000 strokes
100,000 strokes
1,000,000 strokes
```

Validate:

- integer display formatting;
- JSON persistence;
- no precision issues;
- HUD does not overflow badly;
- load time remains effectively constant because stats object is tiny.

Distance should also be tested at very large accumulated values.

---

# 39. Existing regression suites that must remain green

After each individual implementation phase, run:

- recognition clustering suite;
- HUD recognition corpus;
- stroke optimization tests;
- spatial index tests;
- viewport/camera tests;
- persistence migration tests;
- Phase 3 performance tests;
- runtime smoke tests.

New telemetry tests should be additive.

---

# 40. Phase 4A implementation sequence

When approved to code **Stroke Count only**:

1. create `practice-stats.js` with v1 schema containing stroke count;
2. load stats at startup;
3. introduce per-active-stroke non-zero-path state;
4. update accepted point path state;
5. increment count exactly once in `finishStroke()`;
6. add HUD element;
7. add debounced persistence;
8. protect Clear Canvas semantics;
9. add count-specific tests;
10. run all old regression tests;
11. package replacement ZIP;
12. user tests the tracker in normal use before Phase 4B begins.

---

# 41. Phase 4B implementation sequence

Only after Stroke Count has been used and approved:

1. extend practice-stats schema with `strokeDistanceCssPx`;
2. preserve Phase 4A counts during schema extension;
3. retain accepted client-space points for active telemetry;
4. accumulate accepted path segments before simplification;
5. add distance exactly once at stroke completion;
6. add meter/km formatting helper;
7. add minimal distance HUD element;
8. add zoom-invariance tests;
9. add simplification-invariance tests;
10. run all prior tests;
11. package replacement ZIP;
12. user tests it before angle tracking begins.

---

# 42. Rollback boundaries

The two features should be separate checkpoints.

## Checkpoint 4A

Contains only:

- practice-stats foundation;
- stroke count;
- count HUD;
- associated persistence/tests.

If it has a problem, Phase 4A can be reverted without touching Phase 3 drawing optimizations.

## Checkpoint 4B

Contains only:

- distance field;
- accepted-path accumulation;
- distance display;
- associated tests.

If distance semantics feel wrong, Phase 4B can be reverted while keeping stroke count.

---

# 43. Future data-design note

The first two trackers are totals and require almost no storage.

Later trackers such as angles and shape variation will need distributions or event aggregates.

Do **not** prematurely build a giant generic analytics database now.

Implement only what the current tracker needs.

The practice stats module should be extensible, but minimal.

This prevents architecture from becoming more complicated than the learning experiment requires.

---

# 44. Roadmap checklist copy

This compact version can be maintained as the project evolves.

```text
LEARNING / PRACTICE TELEMETRY

[x] Primitive lifetime counts (Triangle / Square / Circle)
[ ] 1. Lifetime stroke count
[ ] 2. Lifetime stroke distance
[ ] 3. One-stroke corner / angle tracker
[ ] 4. Shape variation tracker
       - size
       - rotation
       - aspect ratio / proportions
[ ] 5. Stroke direction tracker
[ ] 6. Coverage maps / motor-vocabulary visualizations
       - angle distribution
       - direction distribution
       - shape size x rotation
       - aspect-ratio distribution
[ ] 7. Historical statistics
       - session/day/week/month factual aggregates
       - long-term distribution changes
       - active drawing time
[ ] 8. Shape spatial-relationship / combination tracker
       - nesting
       - overlap
       - touching
       - repeated arrangements
       - clusters / compositions
```

---

# 45. Final recommendation

Implement **Lifetime Stroke Count first**.

Use it normally for a while.

If the semantics feel right and the persistence behaves correctly, then implement **Lifetime Stroke Distance**.

That order gives us the smallest possible change at each step while establishing the telemetry foundation needed for everything that follows.

The most important distance rule is already settled:

> measure accepted drawing motion in input/CSS space before simplification, not world-space geometry.

That keeps the statistic aligned with actual engagement rather than allowing zoom level to distort it.
