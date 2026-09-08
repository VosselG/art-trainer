# Art Trainer — Phase 7 Comprehensive Implementation Plan

## Stroke Direction Tracking + Coverage Percentages + Motor-Vocabulary Maps

**Status:** Planning only — no application code is to be changed until explicit approval.

**Plan basis:** Current Phase 6 build with the shape-variation hover/range-tooltip patch.

---

# 1. Approved implementation scope

Phase 7 is intentionally limited to the following three systems:

1. **Stroke direction tracker**
2. **Coverage percentages**
3. **Coverage heatmaps / motor-vocabulary maps**

The following item is added to the roadmap, but is **not** part of Phase 7 implementation:

4. **Settings menu**
   - only settings that correspond to features that actually exist;
   - first settings will be reset controls for each lifetime counter/telemetry family;
   - one master telemetry reset button;
   - no decorative or unnecessary customization settings.

The repository packaging process must also change:

- **Future ZIPs must not contain a `.git/` directory.**
- The current Phase 6 archive does contain `.git/`; Phase 7 packaging must explicitly remove/exclude it.
- `.gitignore` is not the Git database and may remain unless separately requested.

---

# 2. Product philosophy that must remain unchanged

The Art Trainer should continue to **observe practice rather than prescribe practice**.

Phase 7 must not introduce:

- XP;
- levels;
- milestones;
- achievements;
- streak pressure;
- goals;
- daily quotas;
- “completion” states;
- “good/bad” grading;
- skill scores;
- accuracy scores presented as ability;
- artificial targets designed to change effort merely to make a number rise.

The new percentages are therefore **descriptive coverage measurements**, not grades.

A percentage means:

> “How much of a specifically defined variation domain has appeared in the recorded practice data?”

It must never mean:

> “How good are you at drawing?”

Coverage is allowed to remain unchanged, rise, or even fall when a descriptive domain expands. That is acceptable because it is a measurement, not a progression mechanic.

---

# 3. Current telemetry baseline

Before Phase 7, the trainer already records:

## Primitive lifetime counts

- Triangle
- Square / Rectangle
- Circle / Ellipse

Storage:

`art-trainer-shape-counts`

## Practice telemetry

Storage:

`art-trainer-practice-stats`

Currently includes:

- lifetime stroke count;
- lifetime stroke distance;
- lifetime corner count;
- lifetime angle-bucket distribution.

## Shape variation telemetry

Storage:

`art-trainer-shape-variation-stats`

For Triangle / Square / Circle it currently records:

- recognized variation samples;
- apparent size histogram;
- symmetry-aware rotation histograms;
- proportion/aspect-ratio histogram;
- sparse size × rotation × proportion joint cells;
- aggregate ranges/sums used by the inspector.

The Phase 6 data is already structured specifically so Phase 7 can derive coverage from it without reconstructing past shapes.

---

# 4. Phase 7 architecture overview

The new flow should conceptually become:

```text
Finished drawing gesture
        |
        +--> existing stroke count
        +--> existing stroke distance
        +--> existing corner/angle analysis
        |
        +--> NEW straight-run direction analysis
                |
                +--> directed angle(s) 0–360°
                +--> run length(s)
                +--> direction histogram

Recognized primitive
        |
        +--> existing size / rotation / proportion telemetry
                |
                +--> DERIVED coverage calculations
                +--> DERIVED motor-vocabulary maps
```

Important separation:

- **Stroke direction telemetry** is newly persisted.
- **Coverage percentages are derived** from persisted telemetry.
- **Coverage maps are derived UI** from persisted telemetry.

Coverage itself should not need a separate lifetime event log.

---

# 5. Feature 1 — Stroke direction tracker

## 5.1 What the tracker is measuring

The tracker should measure **the directions in which meaningful straight-ish drawing runs were physically executed**.

This is deliberately different from shape orientation.

Shape orientation asks:

> “At what orientation did this rectangle/triangle/ellipse exist?”

Stroke direction asks:

> “In which direction did the hand/cursor actually travel while producing straight line-like motion?”

That distinction matters for motor vocabulary.

---

## 5.2 Directed movement, not undirected orientation

Stroke direction must use the full **0–360° directed domain**.

Therefore:

- left → right and right → left are different;
- up → down and down → up are different;
- ↗ and ↙ are different motor motions.

Example:

```text
0°      = right
90°     = down in screen coordinates, OR converted to mathematical up depending on display convention
180°    = left
270°    = up
```

For human-readable UI, choose a consistent visual convention and document it.

Recommended UI convention:

- 0° = right;
- 90° = down;
- 180° = left;
- 270° = up;

Reason: this directly matches Canvas/CSS screen coordinates and avoids a hidden Y-axis inversion in telemetry.

The compass visualization may label cardinal directions rather than emphasizing mathematical angle convention.

---

## 5.3 What counts as one direction sample

A direction sample should represent **one meaningful straight-ish run**.

Examples:

### Straight stroke

```text
────────────>
```

Contributes:

- 1 direction sample.

### L-shaped one-stroke gesture

```text
|
|____
```

Contributes:

- 2 direction samples;
- one for the vertical run;
- one for the horizontal run.

### Zigzag

```text
/\/\/\
```

Contributes one sample for each meaningful straight run.

### Smooth circle / arc

Contributes:

- 0 straight-run direction samples.

### Shaky straight line

Should normally contribute:

- 1 direction sample, not many tiny ones.

### Scribble

Should contribute only runs that pass the straightness criteria; ideally most scribble motion contributes no straight-run samples.

---

## 5.4 Why whole-stroke direction alone is insufficient

Using only the start-to-end vector would make an L-shape or zigzag misleading.

Example:

```text
start -> up -> right -> end
```

The overall start/end diagonal does not represent either actual practiced straight direction.

The direction tracker therefore needs to identify **straight runs inside a stroke**, not merely one vector per pen-down gesture.

---

# 6. Direction-analysis source data

## 6.1 Use input/CSS-space practice motion

Direction tracking should use the same conceptual coordinate space as lifetime stroke distance:

- cursor/input CSS pixels;
- before permanent RDP simplification;
- independent of camera zoom;
- camera pan motion excluded.

This preserves the meaning:

> “What motor direction did I actually move in?”

rather than:

> “What world-space vector happened to result after camera transforms?”

---

## 6.2 Extend the active practice-stroke capture

Current `activePracticeStroke` tracks approximately:

- previous accepted client X/Y;
- accumulated lifetime distance.

Phase 7 should extend the temporary active-stroke state with a compact direction-analysis path.

Recommended temporary representation:

```text
directionCoordsCss = [x0, y0, x1, y1, ...]
breaks = [...]
```

This data exists **only while the current stroke is active**.

It is discarded immediately after direction analysis at stroke completion.

No permanent copy of the raw path should be kept.

---

## 6.3 Sampling

Reuse the existing fixed CSS-space accepted-motion gate where practical.

Current practice-distance logic already prevents extremely tiny input jitter from continuously accumulating sampling points.

Direction capture should use the same accepted movement events so:

- telemetry does not become event-rate dependent;
- high mouse polling rates do not create more “detail” than low polling rates;
- zoom does not alter sampling density.

---

## 6.4 Pan during an open stroke

The app already has explicit logic preventing middle-mouse pan distance from being counted as drawing distance.

Direction tracking must preserve this behavior.

When panning occurs while a stroke is technically open:

- do not add pan movement to direction data;
- terminate the current direction-analysis subpath;
- begin a fresh subpath when actual drawing movement resumes.

Do **not** connect the pre-pan point to the post-pan point as one giant fake line.

This is why `breaks` or equivalent subpath boundaries are needed.

---

# 7. Straight-run extraction

## 7.1 New module

Recommended file:

`js/stroke-direction-analysis.js`

Responsibilities:

- accept temporary CSS-space path coordinates;
- respect subpath breaks;
- simplify noise conservatively;
- identify meaningful straight-ish runs;
- return run direction + run length;
- never persist data itself.

This keeps geometry analysis separate from storage and UI.

---

## 7.2 Relationship to corner analysis

The corner detector and direction detector solve related but different problems.

Corner analysis asks:

> “Do two genuine line-like runs meet at a meaningful directional change?”

Direction analysis asks:

> “Which genuine line-like runs occurred?”

The new detector should reuse the **same conceptual straightness standards** introduced by the Phase 5 corner fix:

- meaningful span;
- line-fit deviation;
- directional drift;
- path-length vs chord-length straightness;
- no interpretation of a smooth curve as a sequence of tiny straight lines.

Do not duplicate the old bug where RDP alone turns curvature into many fake segments.

---

## 7.3 Do not destabilize working corner detection

The safest implementation order is:

1. leave `corner-analysis.js` behavior unchanged;
2. implement direction analysis independently using equivalent tested line-fit principles;
3. only factor common helpers later if tests prove exact equivalence.

Avoid refactoring the already-fixed corner detector merely for elegance during this feature phase.

Correctness is more important than code deduplication.

---

## 7.4 Candidate run extraction

Recommended pipeline per continuous subpath:

1. reject paths with fewer than the minimum useful number of points;
2. apply conservative CSS-space RDP simplification to expose major directional structure;
3. derive candidate intervals between simplified anchors;
4. extend/evaluate each interval against the original accepted input points;
5. fit a straight line / chord to the interval;
6. calculate straightness metrics;
7. reject intervals that behave like smooth curvature;
8. merge adjacent compatible intervals pointing in nearly the same direction;
9. reject runs shorter than the minimum meaningful CSS-space length;
10. emit final direction runs.

---

## 7.5 Suggested straightness tests

A run should pass multiple independent gates rather than one heuristic.

Candidate metrics:

- chord length;
- raw subpath length;
- path/chord ratio;
- RMS point-to-line deviation;
- maximum point-to-line deviation;
- local direction drift;
- end-to-end angular consistency.

Recommended philosophy:

> Better to miss a slightly curved “line” than to count a curve as ten straight directions.

The tracker is for factual motor exposure; false positives corrupt that history permanently.

---

## 7.6 Minimum run length

Use a CSS-space minimum length so zoom cannot change whether a run counts.

Initial test candidate:

- around 12 CSS px, aligned with the corner detector’s meaningful-span philosophy.

This value must be benchmarked against:

- tiny deliberate lines;
- shaky lines;
- accidental micro-jitter;
- fast short marks.

The final threshold should be chosen from regression behavior, not simply copied blindly.

---

# 8. Direction angle calculation

For every accepted run:

```text
dx = endX - startX
dy = endY - startY
angle = atan2(dy, dx)
normalize to [0, 360)
```

Store/derive direction from the actual executed start → end order.

Do not canonicalize modulo 180°.

---

# 9. Direction binning

## 9.1 Resolution

Use **5° bins**.

Reasons:

- already used by shape rotation telemetry;
- full 360° domain yields exactly 72 bins;
- fine enough to reveal direction habits;
- compact enough for lifetime histogram storage;
- ideal for a radial heatmap.

Bin index:

```text
floor(normalizedAngle / 5)
```

Valid bins:

```text
0..71
```

---

## 9.2 Persist both count and distance

Each direction bin should record two factual quantities:

1. **run count** — how many straight-ish runs occurred in that direction;
2. **straight-run distance** — how much CSS-space path length those runs represented.

Why both matter:

```text
100 tiny strokes east
```

and

```text
5 enormous strokes east
```

represent different types of exposure.

Coverage occupancy itself should use **presence**, not distance weighting.

The inspector can primarily visualize counts and expose distance in tooltips.

---

# 10. Direction telemetry storage

## 10.1 New isolated key

Recommended:

`art-trainer-stroke-direction-stats`

Schema version:

`1`

Suggested compact structure:

```text
{
  version: 1,
  runCount: N,
  straightDistanceCssPx: D,
  countBins: {
    "0": ...,
    "1": ...
  },
  distanceBins: {
    "0": ...,
    "1": ...
  }
}
```

Sparse maps are appropriate because empty bins need not be serialized.

---

## 10.2 Why not add it to `practice-stats`

Keeping the tracker isolated has several advantages:

- easier corruption isolation;
- easier future individual reset button;
- no need to bump/rewrite the existing practice-stats schema;
- direction history can fail to persist without blocking existing stroke/corner stats;
- simpler tests.

---

## 10.3 Persistence behavior

Follow existing telemetry-module conventions:

- validate loaded JSON strictly;
- never silently overwrite malformed prior data;
- keep session-memory counting alive if persistence is blocked;
- debounce writes;
- flush on pagehide / beforeunload;
- Clear Canvas must not clear lifetime direction telemetry.

---

## 10.4 Historical baseline

Direction tracking must begin at **zero** when Phase 7 is first installed.

Do not infer lifetime direction history from the current saved drawing because:

- Clear Canvas may have removed older practice;
- historical strokes were simplified;
- older world-space strokes do not preserve the exact CSS/input-space execution path;
- camera state at creation is not retained reliably for all old history.

Any reconstruction would be incomplete and misleading.

---

# 11. Feature 2 — Coverage percentages

## 11.1 Coverage is derived data

Coverage values should be calculated from existing histograms/cells at render time.

Do **not** store a separate lifetime percentage.

Benefits:

- reset behavior remains coherent;
- bug fixes to calculation automatically update the displayed percentage;
- no stale cached percentage can disagree with source telemetry;
- historical Phase 6 shape data immediately becomes usable.

---

# 12. Avoid one fake universal “art score”

Phase 7 should **not** show one giant percentage such as:

```text
Art coverage: 63%
```

That would collapse unrelated dimensions and risk becoming an arbitrary progress score.

Instead, expose precise factual percentages such as:

- Stroke direction coverage
- Corner-angle coverage
- Triangle rotation coverage
- Triangle size-span fill
- Triangle proportion-span fill
- Triangle joint variation occupancy

Each percentage must state what its denominator means.

---

# 13. Coverage type A — mathematically bounded domains

Some dimensions have a natural finite universe.

These can use direct occupancy percentages.

---

## 13.1 Stroke direction coverage

Domain:

```text
0–360°
```

Resolution:

```text
5°
```

Total possible bins:

```text
72
```

Calculation:

```text
occupied direction bins / 72 * 100
```

Example:

```text
23 occupied bins / 72 = 31.9%
```

This is a straightforward factual coverage percentage.

---

## 13.2 Shape rotation coverage

Use the symmetry-correct rotation mode already stored by Phase 6.

Examples:

### Square orientation

Period:

```text
90°
```

5° bins:

```text
18 total
```

### Rectangle long-axis direction

Period:

```text
180°
```

Total:

```text
36 bins
```

### Ellipse long-axis direction

Period:

```text
180°
```

Total:

```text
36 bins
```

### Triangle apex direction

Period:

```text
360°
```

Total:

```text
72 bins
```

### Near-equilateral triangle orientation

Period:

```text
120°
```

Total:

```text
24 bins
```

Coverage must be calculated **per rotation mode**.

Do not merge 90°, 180°, 120°, and 360° domains into one meaningless denominator.

---

## 13.3 Round-circle orientation

Near-round circles have geometrically undefined orientation.

Therefore:

- do not invent a rotation percentage;
- show “Orientation undefined for round samples” or equivalent;
- ellipse samples can still have 180° rotation coverage.

---

## 13.4 Corner-angle coverage

Current lifetime angle telemetry has six factual bins:

- 0–30°
- 30–60°
- 60–90°
- 90–120°
- 120–150°
- 150–180°

Coverage calculation:

```text
occupied angle ranges / 6 * 100
```

This is intentionally coarse because historical Phase 5 data only exists at this granularity.

Do not pretend past angle history has 5° resolution when it does not.

---

# 14. Coverage type B — unbounded dimensions

Size and aspect ratio do not have natural finite upper limits.

A fixed arbitrary denominator such as:

```text
size 1–1000 px
```

would turn the system into an arbitrary goal.

Do not do that.

Instead use **observed-span fill**.

---

## 14.1 Size-span fill

Phase 6 size bins use logarithmic bins:

```text
floor(log2(sizeCssPx) * 4)
```

For a shape with observed size bins from `minBin` through `maxBin`:

```text
possible bins in observed span = maxBin - minBin + 1
occupied bins = count of non-zero bins
size span fill = occupied / possible * 100
```

Example:

```text
observed span: bins 24..35 = 12 possible
occupied: 8
span fill: 66.7%
```

UI must label this as something like:

**Size span coverage**

or preferably:

**Size span fill**

with a short explanation:

> “How continuously the sizes between your smallest and largest recorded samples have been explored.”

Important consequence:

- drawing a new extreme size can expand the observed span;
- the percentage may therefore **decrease**;
- this is correct and must not be treated as lost progress.

---

## 14.2 Proportion-span fill

Use the same principle on Phase 6 aspect-ratio bins:

```text
floor(log2(aspectRatio) * 8)
```

Calculation:

```text
occupied proportion bins / bins between observed min and max * 100
```

Again, this is descriptive span density, not mastery.

---

# 15. Joint variation-space occupancy

The Phase 6 sparse `jointCells` data enables a combined measurement.

Each cell represents an actually encountered combination of:

- size bin;
- rotation mode + rotation bin (or genuine undefined-round state);
- proportion bin.

---

## 15.1 Why joint occupancy matters

Independent axis coverage can hide correlations.

Example:

A user may have:

- many sizes;
- many rotations;
- many proportions;

but only draw:

- large shapes upright;
- small shapes tilted.

The individual axes look broad, but the combinations are sparse.

Joint occupancy reveals this.

---

## 15.2 Denominator definition

For each shape and each rotation mode:

### Size axis

Use the current observed size-bin span.

### Proportion axis

Use the current observed proportion-bin span.

### Rotation axis

Use the full mathematically valid rotation domain for that mode.

Thus:

```text
possible cells = sizeSpanBins * proportionSpanBins * rotationBinsForMode
```

For round-circle undefined orientation:

```text
rotation domain size = 1
```

because “undefined round orientation” is a genuine categorical state, not a missing value.

---

## 15.3 Overall shape occupancy

If a shape has multiple rotation modes, e.g. Square samples split between:

- square-side-axis-90;
- rectangle-long-axis-180;

calculate:

```text
sum(occupied cells across modes)
--------------------------------
sum(possible cells across modes)
```

Do not average mode percentages equally unless explicitly desired later.

This keeps the denominator proportional to each mode’s actual variation grid.

---

## 15.4 Eligibility

Some recognized samples may not enter `jointCells` because:

- size was unavailable due to multi-zoom capture;
- another variation field could not be measured safely.

The inspector should distinguish:

- total recognized variation samples;
- samples eligible for joint occupancy.

Never silently imply all samples entered the joint map.

---

## 15.5 Non-monotonicity is expected

Joint occupancy may decrease when:

- a new extreme size expands the size span;
- a new extreme aspect ratio expands the proportion span;
- a newly encountered rotation mode introduces a larger legitimate domain.

This is not a bug.

The UI/help copy should state:

> “Coverage describes the current recorded distribution; it is not a progression score and may change when the observed range expands.”

---

# 16. Coverage calculation module

Recommended new pure module:

`js/coverage-analysis.js`

Responsibilities:

- no localStorage access;
- no DOM access;
- receive normalized telemetry snapshots;
- return deterministic coverage summaries;
- decode joint-cell keys;
- aggregate heatmap matrices;
- provide bin/range metadata for UI tooltips.

This module should be extensively unit-tested because coverage denominators are easy to get subtly wrong.

---

# 17. Suggested coverage-analysis API

Conceptual functions:

```text
directionCoverage(directionStats)
angleCoverage(practiceStats)
shapeAxisCoverage(shapeStats)
shapeRotationCoverage(shapeStats)
shapeJointCoverage(shapeStats)
buildSizeRotationMap(shapeStats, mode)
buildSizeProportionMap(shapeStats)
```

The exact names may differ, but derivation should stay centralized.

---

# 18. Feature 3 — Coverage heatmaps / motor-vocabulary maps

The goal is to make blind spots visible **without telling the user what to practice**.

The map should answer:

> “What have I naturally done a lot of, a little of, or not at all?”

It should not say:

> “Do these missing cells next.”

---

# 19. UI strategy — reuse existing HUD and inspector patterns

Avoid adding a large dashboard button or unrelated navigation system.

Use the UI elements that already represent the telemetry.

Recommended interactions:

## Shape rows

Existing clickable rows remain:

- Triangle
- Square
- Circle

Their current Variation Inspector is extended with coverage data and joint maps.

## Stroke row

Convert the existing lifetime stroke-count HUD row into a button with identical visual styling.

Clicking it opens a **Stroke Vocabulary Inspector**.

## Corner row

Convert the corner-count HUD row into a button with identical visual styling.

Clicking it opens the same practice inspector focused on angle data, or a dedicated angle section.

## Distance row

Remain non-clickable for now unless a future feature needs a distance inspector.

No extra settings controls are added in Phase 7.

---

# 20. Stroke Vocabulary Inspector

Recommended contents:

```text
Stroke direction

Straight runs             12,482
Straight-run distance     1.82 km
Direction coverage        43.1% · 31 / 72 bins

[radial direction map]
```

Optionally below it:

```text
Corner angles

Corners                   8,912
Angle coverage            83.3% · 5 / 6 ranges

[6-range angle distribution]
```

This makes the motor-vocabulary concept tangible without adding scores.

---

# 21. Direction motor-vocabulary map

## 21.1 Preferred visualization

Use a **radial direction rose / circular heatmap**.

72 bins correspond naturally to 72 5° directions around the circle.

Each bin can be represented by one short radial bar/wedge.

Visual encoding:

- angle = movement direction;
- radial length and/or opacity = sample count;
- empty bins remain faint/empty;
- cardinal labels: → ↓ ← ↑ or N/E/S/W-style depending final UI convention.

Because count distributions can be extremely skewed, consider logarithmic or square-root display scaling **for bar length only**.

Raw counts remain unchanged and appear in tooltips.

---

## 21.2 Tooltip format

Follow the user-approved convention:

**count first, represented range second**.

Example:

```text
84 runs · 45–50° · 12.4 m
```

If straight-run distance is included, it comes after the directional range.

Never show only:

```text
84 samples
```

without saying what the sample represents.

---

## 21.3 Touch/click behavior

Hover is useful on desktop, but the visualization should also work by click/tap.

Recommended:

- pointer hover shows transient tooltip;
- clicking a bin pins its details until another bin is selected or the panel closes.

This is more robust and accessible than hover-only behavior.

---

# 22. Angle distribution map

Existing angle bins are coarse and should remain honest.

Visualization options:

- six horizontal bars;
- six arc sectors across a 180° semicircle.

Recommendation for this phase:

**six compact bars**.

Reason:

- existing data is already categorical ranges;
- exact comparison is easier;
- no need to create a fancy semicircle that implies finer resolution than exists.

Tooltip examples:

```text
1,284 corners · 60–90°
```

Coverage:

```text
5 / 6 ranges · 83.3%
```

---

# 23. Shape inspector — coverage additions

The current Shape Variation Inspector should remain familiar.

Add a new section rather than replacing the existing distributions.

Recommended summary:

```text
Coverage
Rotation       38.9% · 7 / 18 bins
Size span      66.7% · 8 / 12 bins
Proportion     50.0% · 4 / 8 bins
Joint space     4.2% · 29 / 684 cells
```

For shapes with multiple rotation modes, rotation lines should be mode-specific.

Example Square:

```text
Square orientation       44.4% · 8 / 18 bins
Rectangle direction      19.4% · 7 / 36 bins
```

Do not collapse them into one ambiguous number.

---

# 24. Shape size × rotation heatmap

## 24.1 Data source

Use Phase 6 `jointCells`.

Aggregate away proportion while retaining:

- size bin;
- rotation mode;
- rotation bin;
- count.

---

## 24.2 Layout

For each rotation mode:

- X axis = rotation bins;
- Y axis = observed size bins;
- cell intensity = number of samples.

Each mode gets a separate compact grid because mode periods differ.

Examples:

- Square 0–90° grid;
- Rectangle 0–180° grid;
- Ellipse 0–180° grid;
- Triangle 0–360° or 0–120° grid.

---

## 24.3 Tooltip

Count first.

Example:

```text
3 samples · 64–76 px · 35–40°
```

If a rendered display cell aggregates multiple source bins due to panel width, tooltip must state the true combined range.

Do not pretend a coalesced column is one exact 5° bin.

---

# 25. Round-circle handling

Near-round circles have undefined orientation.

Do not show a fake size × rotation matrix for those samples.

Options:

1. show a one-column row labelled `Round · orientation undefined`;
2. or show size × proportion instead for the round subset.

Recommended:

- use a one-column `Round / undefined orientation` lane in the joint-map coverage calculation;
- visually label it clearly rather than assigning 0°.

Ellipse samples remain in a normal 0–180° rotation heatmap.

---

# 26. Proportion visualization

Keep the current one-dimensional proportion histogram.

Enhance it with:

- observed-span coverage percentage;
- count/range tooltip already implemented;
- occupancy indication for empty bins within the current observed span.

A full additional 2D size × proportion matrix is optional.

Recommendation:

Do **not** add it in the first Phase 7 implementation unless the size × rotation map proves insufficient.

Reason:

- avoid overcrowding the inspector;
- the existing proportion histogram already answers most proportion questions;
- the 3D joint occupancy percentage still uses proportion internally.

This keeps the phase focused.

---

# 27. Coverage map visual scaling

Raw lifetime distributions may become extremely skewed.

Example:

```text
one direction bin: 12,000 samples
rare bin: 3 samples
```

If visual intensity is linear, low-frequency bins become invisible.

Use a visual-only transform such as:

```text
sqrt(count / peak)
```

or

```text
log1p(count) / log1p(peak)
```

The stored data and tooltip numbers remain raw factual counts.

No normalization should alter coverage occupancy; any count > 0 means occupied.

---

# 28. Empty-state behavior

Coverage UI must be useful immediately even with no samples.

Examples:

```text
Direction coverage: 0% · 0 / 72 bins
No straight-run samples yet
```

Shape coverage after upgrading from Phase 6 can populate immediately from existing Phase 6 variation data.

Direction coverage begins at zero because direction tracking is new.

---

# 29. Exact meaning of “sample” in each UI

Avoid ambiguous tooltips.

Use domain-specific nouns where possible:

- direction: `runs`
- corners: `corners`
- shape variation: `samples`

Examples:

```text
12 runs · 45–50°
84 corners · 60–90°
3 samples · 64–76 px · 35–40°
```

This makes the visualization self-explanatory.

---

# 30. Performance requirements

Phase 7 must not undo the resource optimizations from earlier phases.

## Idle state

When no drawing, camera movement, tooltip, or panel interaction is occurring:

- CPU should return to effectively zero;
- GPU should return to effectively zero;
- no animation loop should run.

## Direction analysis

Only run at stroke completion.

Do not continuously classify direction on every mousemove beyond simple temporary point capture.

## Coverage calculations

Compute when:

- relevant inspector opens;
- relevant telemetry changes while that inspector is open.

Do not recalculate all heatmaps every animation frame.

## SVG / DOM

The radial map and heatmaps should be rebuilt only when necessary.

Do not create hundreds of persistent event listeners repeatedly without cleanup.

---

# 31. Memory requirements

## Active stroke

Temporary CSS-space direction path is allowed while drawing.

It must be released at stroke completion.

## Lifetime direction telemetry

Persist only compact histograms/aggregates.

Do not store every historical run as an object.

## Coverage

Do not store duplicated map matrices in localStorage.

Maps should be derived from source histograms/cells.

---

# 32. Backward compatibility

The following existing data must remain untouched:

- `art-trainer-shape-counts`
- `art-trainer-practice-stats`
- `art-trainer-shape-variation-stats`
- drawing persistence keys

Phase 7 adds only the new direction key.

Coverage reads the existing shape/practice telemetry but does not rewrite it just to calculate percentages.

---

# 33. Corruption isolation

If direction storage is corrupt:

- direction persistence becomes blocked;
- existing direction storage is not silently overwritten;
- drawing continues;
- shape recognition continues;
- primitive counters continue;
- corner telemetry continues;
- shape variation telemetry continues;
- coverage derived from unaffected telemetry still works.

If variation storage is corrupt:

- direction tracking still works;
- shape coverage panel shows unavailable/no valid data rather than crashing.

---

# 34. Clear Canvas behavior

Clear Canvas must continue to delete only disposable drawing history.

It must preserve:

- primitive counts;
- stroke count;
- stroke distance;
- corner/angle telemetry;
- shape variation telemetry;
- new stroke direction telemetry;
- all derived coverage views.

Coverage naturally persists because its source telemetry persists.

---

# 35. Future settings menu — roadmap only

The settings menu is **not implemented in Phase 7**.

Add it to the roadmap after coverage maps.

Recommended future order:

1. Stroke direction tracker
2. Coverage percentages
3. Coverage maps / motor-vocabulary maps
4. **Settings menu + telemetry reset controls**
5. Historical statistics
6. Shape relationship / combination tracker

---

# 36. Settings-menu design constraints for the later phase

When implemented later, the settings menu should contain only controls that correspond to real existing systems.

Initial purpose:

**Data reset / telemetry maintenance.**

No unnecessary theme/customization options should be added merely to fill the menu.

---

# 37. Planned individual reset controls

The later settings phase should provide reset actions for existing lifetime data families.

Recommended reset targets:

## Primitive counts

- Reset Triangle count
- Reset Square count
- Reset Circle count

## Practice telemetry

- Reset lifetime stroke count
- Reset lifetime stroke distance
- Reset corner + angle telemetry

Important:

Corner count and angle bins should reset together because the bins are the factual breakdown of the corner total.

## Shape variation telemetry

- Reset Triangle variation data
- Reset Square variation data
- Reset Circle variation data

## Direction telemetry

- Reset stroke direction data

Coverage values should **not** get separate reset buttons because coverage is derived from those source datasets.

Resetting the source automatically resets the corresponding coverage.

---

# 38. Future master reset

Add one clearly separated destructive action:

**Reset all lifetime counters & telemetry**

It should reset:

- Triangle / Square / Circle counts;
- stroke count;
- stroke distance;
- corner/angle telemetry;
- all shape variation data;
- stroke direction telemetry;
- therefore all derived coverage values.

It should **not** clear the current canvas/drawing unless explicitly stated otherwise.

Reason:

The master action is about lifetime statistical history, not drawable content.

The existing Clear Canvas button remains the drawing-history control.

---

# 39. Future reset confirmation safety

Because these are lifetime counters, accidental reset would be costly.

The later settings implementation should require explicit confirmation.

Recommended pattern:

- click reset;
- show inline confirmation with exact dataset name;
- second confirm action performs reset.

Avoid browser `confirm()` if a small native app panel can do it cleanly.

Master reset should be visually separated from individual resets.

---

# 40. Coverage after resets

Because coverage is derived:

- reset Triangle variation → Triangle coverage becomes 0 / no samples;
- reset stroke direction → direction coverage becomes 0%;
- reset corners → angle coverage becomes 0%;
- reset primitive count only → variation history remains unless the user separately resets variation.

This distinction should be explicit in the settings UI.

A primitive lifetime count and its variation telemetry are related but not the same dataset.

---

# 41. `.git/` removal requirement

The current Phase 6 archive contains a complete `.git/` directory.

That is undesirable for replacement ZIPs because extracting the new app over an existing working repository could overwrite repository metadata.

Phase 7 packaging must therefore operate on a staging directory and remove:

```text
.git/
```

before creating the ZIP.

---

# 42. `.git/` verification gate

Before delivering any Phase 7 ZIP:

Run checks equivalent to:

```text
find staging -type d -name .git
```

Expected:

```text
(no results)
```

Then inspect the final ZIP file list and ensure no path begins with:

```text
.git/
```

This becomes a permanent packaging rule for future releases.

---

# 43. Do not delete the user’s own Git metadata

The implementation process should only remove `.git/` from the **generated replacement archive/staging copy**.

It must never attempt to delete or modify the `.git/` directory in the user’s actual existing repository.

The desired behavior is:

```text
user repo .git/ stays untouched
new ZIP has no .git/
```

---

# 44. Test plan — stroke direction geometry

Add a dedicated test file:

`tests/stroke-direction-analysis.js`

Required cases:

## Basic cardinal directions

- right
- down
- left
- up

Verify correct directed bins.

## Diagonals

- ↘
- ↙
- ↖
- ↗

## Reversed gesture

Same line drawn opposite direction must land in the opposite 180° bin.

## L-shaped stroke

Expected:

- two runs;
- two direction bins.

## Zigzag

Expected:

- one run per meaningful segment;
- no extra micro-runs.

## Shaky straight line

Expected:

- one run.

## Smooth arc

Expected:

- zero runs.

## Circle

Expected:

- zero runs.

## Rounded triangle-like shape

Expected:

- no explosion into many false straight directions.

This specifically guards against the failure mode discovered in Phase 5 corners.

## Scribble

Should not produce dozens of short false runs.

---

# 45. Test plan — direction invariance

## Zoom invariance

Draw the same input-space line at multiple camera scales.

Expected:

- same direction bin;
- same CSS-space run length within tolerance.

## Pan exclusion

Pan during an open stroke.

Expected:

- pan movement is absent;
- no fake giant direction run bridges the pan.

## Input sampling density

Generate the same line with sparse and dense mouse samples.

Expected:

- same final run direction;
- approximately same run length;
- same run count.

---

# 46. Test plan — direction persistence

New tests for the storage module:

- fresh install starts at zero;
- recording one run increments total and one bin;
- reversed line increments opposite bin;
- multiple runs update multiple bins;
- distance-bin totals match straight-run distance total;
- malformed JSON is blocked safely;
- invalid bin indices rejected;
- negative counts/distances rejected;
- quota failure blocks repeated persistence attempts but preserves session-memory data;
- reload restores exact histogram;
- Clear Canvas does not reset data.

---

# 47. Test plan — coverage math

New pure tests:

`tests/coverage-analysis.js`

Required cases:

## Direction

- 0 occupied bins → 0%
- 36 / 72 → 50%
- 72 / 72 → 100%

## Rotation mode

- Square mode 9 / 18 → 50%
- Rectangle 18 / 36 → 50%
- Triangle 12 / 24 equilateral mode → 50%

## Size span

Observed bins:

```text
10, 11, 13
```

Span:

```text
10..13 = 4 bins
```

Coverage:

```text
3 / 4 = 75%
```

## Span expansion

Add bin `20`.

Ensure denominator expands and percentage may decrease.

This validates non-monotonic factual semantics.

## Proportion span

Same occupancy logic.

## Angle coverage

- 3 / 6 = 50%

## Joint occupancy

Construct known sparse joint cells and verify exact numerator/denominator.

## Multiple rotation modes

Verify denominators are summed correctly, not averaged incorrectly.

## Undefined round orientation

Verify round state contributes one categorical rotation state rather than a fake angular domain.

---

# 48. Test plan — heatmap aggregation

Tests must validate that joint-cell aggregation preserves counts.

For each source fixture:

```text
sum(all heatmap cells) == sum(relevant joint cell counts)
```

Test:

- size × rotation aggregation;
- multiple proportion bins collapsed into same display cell;
- multiple rotation modes remain separated;
- display-column coalescing preserves totals;
- tooltip range covers all represented source bins.

---

# 49. Tooltip regression tests

The user specifically wants tooltips to be self-describing.

Test exact formatting principles:

## Direction

```text
1 run · 85–90°
2 runs · 85–90°
```

Optional distance suffix:

```text
2 runs · 85–90° · 1.42 m
```

## Corner

```text
12 corners · 60–90°
```

## Shape heatmap

```text
3 samples · 64–76 px · 35–40°
```

Count must appear first.

Range must always identify what the cell/bar represents.

---

# 50. Runtime smoke-test additions

Extend main runtime smoke coverage to verify:

- stroke HUD row opens direction inspector;
- corner HUD row opens angle inspector;
- no new inspector opens automatically;
- no idle RAF loop appears;
- a straight line adds one direction run;
- an L adds two runs;
- a circle adds zero runs;
- coverage text updates after new telemetry;
- shape inspector coverage is derived from Phase 6 data;
- shape counts remain byte-for-byte untouched;
- practice stats remain preserved;
- Clear Canvas preserves direction + coverage source telemetry.

---

# 51. Existing regression suites that must still pass

Phase 7 may not ship unless the existing suite still passes, including:

- primitive recognition clustering;
- HUD accuracy corpus;
- shape-recognition stress tests;
- Phase 5 corner regression tests;
- Phase 6 variation geometry tests;
- Worker/fallback variation propagation;
- spatial index tests;
- camera preview tests;
- stroke persistence tests;
- practice stats tests;
- shape variation persistence tests;
- runtime smoke test;
- Phase 2/3/6 performance sanity tests.

---

# 52. Performance benchmark additions

Add a Phase 7 performance sanity test.

## Direction analysis benchmark

Fixtures:

- 100-point straight line;
- 2,000-point shaky line;
- 2,000-point smooth curve;
- 2,000-point zigzag/scribble.

Goal:

- direction analysis should be a short stroke-end burst;
- it must not materially affect active drawing responsiveness.

## Coverage calculation benchmark

Synthetic long-lifetime telemetry:

- all 72 direction bins;
- thousands of joint cells;
- large size/proportion observed spans.

Goal:

- inspector calculation/render setup remains comfortably interactive;
- no continuous CPU usage after render.

---

# 53. Accessibility requirements

## Clickable HUD rows

Convert only genuinely interactive rows to `<button>` elements or equivalent native controls.

Do not make a clickable `<div>` without keyboard support.

## Coverage map cells

For dense heatmaps, not every tiny cell must be tab-focusable if that creates unusable keyboard navigation.

Provide:

- accessible summary text;
- pointer hover/click details;
- keyboard-accessible inspector sections and close control.

## Tooltips

Tooltip content should not be the only way to understand the map.

Summary percentages and range labels must remain visible.

---

# 54. Responsive behavior

The current inspector is compact and should remain so.

Heatmaps must not create page-level horizontal scrolling.

If a rotation domain contains 72 columns:

- scale cells to available panel width;
- or aggregate source bins visually while preserving true tooltip ranges;
- do not silently omit bins.

On narrower windows:

- inspector may become wider/taller within safe viewport bounds;
- use local internal wrapping/scaling;
- never cover the entire drawing area unnecessarily.

---

# 55. Inspector interaction conflicts

The inspector is UI and must not accidentally draw through itself.

Ensure:

- pointer events on inspector remain captured by UI;
- closing/hovering/selecting cells never starts a canvas stroke;
- middle mouse on inspector does not pan the canvas unless intentionally supported;
- tooltips remain `pointer-events: none`.

---

# 56. No continuous animation

Direction roses and heatmaps are static snapshots of lifetime data.

Do not animate them continuously.

A short CSS transition on panel opening/selection is optional but unnecessary.

Prefer zero background work.

---

# 57. Data naming

Use language that reinforces factual measurement.

Preferred:

- Coverage
- Occupied bins
- Observed span
- Samples
- Runs
- Corners
- Distribution
- Variation space

Avoid:

- Progress
- Mastery
- Level
- Completion
- Goal
- Target
- Score
- XP

---

# 58. Roadmap update to include settings

After Phase 7 implementation, the visible roadmap should become:

- [x] Primitive lifetime counts — Triangle / Square / Circle
- [x] Lifetime stroke count
- [x] Lifetime stroke distance
- [x] One-stroke corner / angle tracker
- [x] Shape size tracker
- [x] Shape rotation tracker
- [x] Shape proportion / aspect-ratio tracker
- [x] Stroke direction tracker
- [x] Coverage percentages
- [x] Coverage heatmaps / motor-vocabulary maps
- [ ] **Settings menu + telemetry reset controls**
  - [ ] reset Triangle count
  - [ ] reset Square count
  - [ ] reset Circle count
  - [ ] reset stroke count
  - [ ] reset stroke distance
  - [ ] reset corner/angle telemetry
  - [ ] reset Triangle variation telemetry
  - [ ] reset Square variation telemetry
  - [ ] reset Circle variation telemetry
  - [ ] reset stroke-direction telemetry
  - [ ] master reset all counters/telemetry
- [ ] Historical statistics
- [ ] Shape relationship / combination tracker

No coverage reset button is needed because coverage is derived.

---

# 59. Implementation order

Implement in checkpoints so regressions are easy to isolate.

## Checkpoint A — Direction geometry only

Add:

- temporary CSS-space path capture;
- `stroke-direction-analysis.js`;
- pure tests.

Do not persist or show UI yet.

Gate:

- direction geometry tests pass;
- old corner tests pass.

---

## Checkpoint B — Direction persistence

Add:

- `stroke-direction-stats.js`;
- storage safety;
- integration at stroke completion.

Gate:

- reload persistence;
- Clear Canvas preservation;
- no existing key changes.

---

## Checkpoint C — Direction inspector

Make stroke/corner telemetry inspectable.

Add:

- direction rose;
- direction summary;
- angle coverage section;
- tooltips.

Gate:

- no idle CPU/GPU work;
- input does not leak to canvas.

---

## Checkpoint D — Coverage analysis module

Add pure coverage calculations for:

- direction;
- angles;
- size span;
- proportion span;
- rotation modes;
- joint occupancy.

Gate:

- exact math fixtures pass.

---

## Checkpoint E — Shape coverage UI

Extend existing Variation Inspector with:

- descriptive percentages;
- size × rotation joint map;
- mode-aware summaries.

Gate:

- existing Phase 6 inspector still works;
- existing tooltip behavior retained;
- count-first tooltip convention retained.

---

## Checkpoint F — Full regression/performance pass

Run all existing and new tests.

No packaging until all required gates pass.

---

## Checkpoint G — Documentation / roadmap

Update:

- `docs/PRACTICE_TELEMETRY_ROADMAP.md`
- add Phase 7 implementation report;
- document exact coverage semantics and non-monotonicity;
- add Settings menu/reset controls to future roadmap only.

---

## Checkpoint H — Packaging without Git metadata

Create a clean staging copy.

Remove:

```text
.git/
```

Verify absence.

Create ZIP.

Extract ZIP into a fresh verification directory.

Re-run critical tests from the extracted ZIP.

Verify again:

```text
no .git/ directory exists
```

Only then deliver the replacement archive.

---

# 60. Expected new files

Likely additions:

```text
js/stroke-direction-analysis.js
js/stroke-direction-stats.js
js/coverage-analysis.js

tests/stroke-direction-analysis.js
tests/stroke-direction-stats.js
tests/coverage-analysis.js
tests/phase7-performance.js

docs/PHASE_7_IMPLEMENTATION_REPORT.md
```

Existing files likely modified:

```text
index.html
css/style.css
js/main.js
docs/PRACTICE_TELEMETRY_ROADMAP.md
tests/main-runtime-smoke.js
```

Potential helper changes:

```text
js/shape-variation-stats.js
```

Only if pure helper/export additions are necessary; avoid persisted-schema changes unless absolutely required.

---

# 61. Storage keys after Phase 7

Expected lifetime/statistical keys:

```text
art-trainer-shape-counts
art-trainer-practice-stats
art-trainer-shape-variation-stats
art-trainer-stroke-direction-stats   <-- new
```

Coverage is derived and receives **no separate storage key**.

Drawing persistence remains separate as before.

---

# 62. Failure isolation matrix

## Direction tracker failure

Must not stop:

- drawing;
- shape recognition;
- primitive counters;
- stroke count/distance;
- corner analysis;
- shape variation.

## Coverage-render failure

Must not stop telemetry recording.

Inspector may show an error/empty state while underlying lifetime data remains safe.

## Shape variation failure

Must not stop direction tracker.

## localStorage quota

New direction persistence may become blocked, but active drawing continues.

---

# 63. Important semantic examples

## Example A — directional blind spot

Recorded straight-run bins:

```text
mostly 0–90°
few 180–270°
```

The radial map visually reveals the asymmetry.

The app does not tell the user to fill the missing side.

---

## Example B — broad rotation but narrow size

Triangle stats:

```text
rotation coverage: high
size span: narrow
```

The inspector shows exactly that distribution.

No judgment attached.

---

## Example C — size extremes expand the domain

Before:

```text
size bins 10..14
4 occupied / 5 = 80%
```

User draws one extremely large shape:

```text
new max bin 20
5 occupied / 11 = 45.5%
```

The percentage falls.

This is correct because the observed size territory just expanded.

The UI must not frame it as losing progress.

---

## Example D — dense axes, sparse combinations

A user has:

```text
rotation: broad
size: broad
proportion: broad
```

but joint occupancy is low.

This fact indicates they use many values independently but fewer combinations of them.

That is precisely the type of motor-vocabulary blind spot the trainer is intended to reveal.

---

# 64. Implementation decisions that should NOT be made in Phase 7

Do not add:

- goals for achieving 100% coverage;
- highlighted “recommended next bins”;
- rewards for filling empty cells;
- badges for complete direction circles;
- adaptive exercises;
- daily coverage targets;
- comparison against other users;
- percentile ranking;
- cloud sync;
- an account system;
- settings unrelated to existing features;
- historical timeline data yet;
- shape relationship detection yet.

These either conflict with the philosophy or belong to later roadmap phases.

---

# 65. Acceptance criteria

Phase 7 is complete only when all of the following are true.

## Stroke direction

- straight-ish runs are detected without curve explosions;
- direction is directed 0–360°;
- 5° bins are used;
- counts and straight-run distance persist;
- pan is excluded;
- zoom does not alter the recorded motor direction;
- Clear Canvas preserves direction history.

## Coverage percentages

- direction coverage has a natural 72-bin denominator;
- angle coverage uses the honest six historical ranges;
- rotation coverage respects each symmetry mode;
- round circles do not get fake rotation coverage;
- size/proportion use observed-span fill rather than arbitrary fixed targets;
- joint occupancy is derived from sparse Phase 6 cells;
- percentages are clearly descriptive and may be non-monotonic.

## Maps

- direction rose exposes directional usage;
- angle distribution exposes corner-angle usage;
- shape size × rotation map exposes joint variation;
- tooltips put count first and represented range second;
- no continuous render loop exists;
- UI remains usable with mouse and keyboard.

## Compatibility

- all existing counters preserved;
- all existing telemetry preserved;
- all existing saved drawings preserved;
- current recognition behavior preserved;
- corner fix preserved;
- Phase 6 inspector behavior preserved.

## Packaging

- final ZIP contains **no `.git/` directory**;
- extracted ZIP passes critical tests;
- the archive can be copied over the user’s existing repo without replacing its Git database.

---

# 66. Final recommended Phase 7 deliverable

After implementation approval, the deliverable should be one replacement ZIP containing:

- the updated Art Trainer;
- updated tests;
- updated roadmap;
- Phase 7 implementation report;
- **no `.git/` directory**.

The user’s existing repository’s `.git/` folder remains their own and is not touched.

---

# 67. Roadmap after this plan

## Complete

- [x] Primitive lifetime counts
- [x] Lifetime stroke count
- [x] Lifetime stroke distance
- [x] One-stroke corner / angle tracker
- [x] Shape size tracker
- [x] Shape rotation tracker
- [x] Shape proportion / aspect-ratio tracker

## Phase 7 — planned, awaiting approval to code

- [ ] Stroke direction tracker
- [ ] Coverage percentages
- [ ] Coverage heatmaps / motor-vocabulary maps

## Later

- [ ] Settings menu + per-telemetry reset controls + master telemetry reset
- [ ] Historical statistics
- [ ] Shape relationship / combination tracker

---

# 68. Summary

Phase 7 should turn the telemetry collected so far into the first real **motor-vocabulary map** of the user’s drawing behavior.

It adds one new factual input stream — straight-run direction — and then derives coverage from data that already exists.

The key product principle is:

> **Reveal practiced territory without turning the territory into a goal.**

The percentage is a description of observed occupancy, not a score.

The heatmaps make blind spots visible, but the trainer never orders the user to fill them.

Finally, all future replacement archives must omit `.git/`, allowing the user to keep their own repository history intact while replacing the application files.
