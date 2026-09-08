# Art Trainer — Phase 6 Shape Variation Telemetry Implementation Plan

## Status

**Implemented after explicit approval. See `PHASE_6_IMPLEMENTATION_REPORT.md` for the completed result.**

This phase covers the next three roadmap items:

- [ ] **Shape size tracker**
- [ ] **Shape rotation tracker**
- [ ] **Shape proportion / aspect-ratio tracker**

The implementation must preserve the project philosophy established so far:

> The app records factual exposure. It does not grade, reward, punish, assign XP, create milestones, or push the user toward arbitrary goals.

The three trackers are not three unrelated systems. They are the first three dimensions of a single **shape-variation telemetry system** that will later support coverage percentages and motor-vocabulary maps.

---

# 1. Executive Summary

The current recognizer already determines whether a completed drawing event is a:

- Triangle
- Square / rectangle
- Circle / ellipse

Phase 6 will extend each successful recognition result with a small set of **descriptive geometric measurements**.

For every successfully recognized primitive, the app will be able to record:

```text
Recognized shape
    |
    +-- size
    |
    +-- rotation / orientation
    |
    +-- proportion / aspect ratio
    |
    +-- sparse joint variation cell
```

These measurements will be accumulated as lifetime factual distributions.

The important architectural decision is:

> **Do not save every recognized shape as an ever-growing raw event log.**

Instead, save compact aggregate statistics and sparse histogram cells. This keeps storage bounded relative to explored variation rather than relative to lifetime shape count.

The data will be designed now so the future coverage system can use it without losing the Phase 6 history.

---

# 2. Roadmap State After Phase 6

Current / planned checklist:

- [x] Primitive lifetime counts — Triangle / Square / Circle
- [x] Lifetime stroke count
- [x] Lifetime stroke distance
- [x] One-stroke corner / angle tracker
- [ ] **Shape size tracker** ← Phase 6A
- [ ] **Shape rotation tracker** ← Phase 6B
- [ ] **Shape proportion / aspect-ratio tracker** ← Phase 6C
- [ ] Stroke direction tracker
- [ ] Coverage percentages
- [ ] Coverage heatmaps / motor-vocabulary maps
- [ ] Historical statistics
- [ ] Shape relationship / combination tracker

After the implementation is approved and verified, the first three unchecked items above become checked.

---

# 3. Goals

## 3.1 Functional goals

For each recognized primitive, record factual variation across:

1. **Size**
2. **Rotation / orientation**
3. **Proportion / aspect ratio**

The system must support:

- single-stroke primitives;
- multi-stroke primitives;
- rotated shapes;
- stretched rectangles and ellipses;
- arbitrary triangle proportions;
- zoom-independent measurement where appropriate;
- future multidimensional coverage maps.

## 3.2 Learning goal

The tracker should make it possible to discover facts such as:

- “Most of my triangles are medium-sized.”
- “I rarely make very large circles.”
- “My ellipses are usually only slightly stretched.”
- “My rectangles are usually horizontal.”
- “I almost never make narrow triangles.”

These are observations, not grades.

## 3.3 Non-goals

Phase 6 must **not** add:

- accuracy scores;
- shape-quality percentages;
- goals;
- milestones;
- streaks;
- rewards;
- achievements;
- coaching prompts;
- “you should draw more X” messages;
- coverage percentages yet;
- historical day/week/month trends yet;
- stroke direction tracking yet.

---

# 4. Critical Design Principle: Recognition and Measurement Must Be Separate

The current shape classifier decides whether something counts as a primitive.

Phase 6 must not make shape recognition more permissive or more restrictive merely to obtain telemetry.

The pipeline should conceptually become:

```text
stroke(s)
   |
   v
existing recognition logic
   |
   +-- rejected --------------------> no shape telemetry
   |
   v
recognized primitive
   |
   v
measurement extraction
   |
   v
variation telemetry accumulator
```

The classifier's existing decision gates remain authoritative.

Telemetry is descriptive metadata attached **after a shape has already qualified**.

This separation is important because:

- recognition regression accuracy is already strong;
- measurement bugs must not alter lifetime primitive counts;
- an unmeasurable orientation should not cause a recognized shape to be rejected;
- future measurement algorithms can improve without changing recognition semantics.

---

# 5. Current Architecture Constraints

The Phase 5 build currently has two recognition paths:

## 5.1 Worker path

```text
main.js
  -> recognizer.worker.js
      -> shape-classifier.js
      -> recognition-result
  -> main.js
```

## 5.2 Main-thread fallback

When Workers are unavailable under `file://`, the same classifier runs on the main thread.

Both paths must produce **identical telemetry payloads**.

No measurement feature may work only when the Worker is enabled.

---

# 6. New Internal Modules

Recommended new module:

```text
js/shape-variation-stats.js
```

Responsibilities:

- load variation telemetry;
- validate persisted data;
- accumulate recognized shape measurements;
- update marginal histograms;
- update sparse multidimensional cells;
- expose read-only snapshots;
- debounce persistence writes;
- preserve data if storage becomes corrupt or unavailable.

Optional helper module if measurement code becomes too large for `shape-classifier.js`:

```text
js/shape-measurement.js
```

However, because the classifier already computes the convex hull and minimum-area rectangle, the preferred first implementation is to calculate the measurements **inside the classifier while those values are already available**, then return the compact result.

This avoids recomputing geometry a second time.

---

# 7. New Persistence Key

Do **not** place the new distributions inside either existing lifetime key.

Keep these existing keys untouched:

```text
art-trainer-shape-counts
art-trainer-practice-stats
```

Add a new isolated key:

```text
art-trainer-shape-variation-stats
```

Recommended schema version:

```text
version: 1
```

Why separate storage is preferred:

- corruption cannot destroy shape counts;
- variation telemetry can evolve independently;
- future coverage storage changes remain isolated;
- reset/debugging can target variation data only;
- easier migration and rollback.

---

# 8. Honest Starting Point

Existing Triangle / Square / Circle counts cannot be retroactively decomposed into size, rotation, and proportion.

Therefore:

> **Phase 6 variation statistics start at zero on the first Phase 6 run.**

Do not infer old lifetime variation from the current canvas.

Why:

- the current canvas is not the user's lifetime drawing history;
- many old shapes may have been cleared;
- saved strokes do not retain “this stroke was recognized as shape X” metadata;
- re-recognizing old canvas content could produce a different result from the historical recognizer state;
- that would create invented lifetime data.

Existing primitive counts remain exactly as they are.

---

# 9. Measurement Result Contract

Each successful recognition result should eventually carry something conceptually like:

```js
{
  name: "Triangle",
  score: 0.94,
  variation: {
    sizeWorld: ...,
    areaWorld: ...,
    aspectRatio: ...,
    rotation: {
      defined: true,
      degrees: ...,
      periodDegrees: ...,
      mode: ...
    },
    sourceScale: ...,
    sizeCssPx: ...,
    sizeMeasurable: true
  }
}
```

This example is conceptual, not prescribed syntax.

The persisted telemetry must **not** retain the whole hull, source point list, or full recognition result.

Only compact numeric aggregates are needed long-term.

---

# 10. Extend `minAreaRect()` Without Changing Classification

The existing `minAreaRect(hull)` returns approximately:

```text
area
long
short
```

Phase 6 needs orientation as well.

Extend the return structure to include:

```text
long-axis angle
short-axis angle / edge orientation if useful
```

The existing values used by classification must remain mathematically identical.

No recognition thresholds should be changed in this step.

## 10.1 Angle normalization helper

Add tested helpers for:

```text
normalize angle to [0, 360)
normalize angle modulo 180
normalize angle modulo 120
normalize angle modulo 90
```

Do not scatter ad-hoc `%` math around the app.

---

# 11. Phase 6A — Shape Size Tracker

## 11.1 What “size” should mean

Size should be:

- rotation invariant;
- as independent as possible from aspect ratio;
- linear with actual scaling;
- zoom invariant relative to the user's visible/input gesture.

Using bounding-box diagonal would couple size strongly to elongation.

Example:

```text
same area
wide ellipse -> larger diagonal
tall ellipse -> larger diagonal
round circle -> smaller diagonal
```

That makes “size” and “proportion” overlap too much.

## 11.2 Recommended canonical size metric

Use:

```text
linearSizeWorld = sqrt(convexHullAreaWorld)
```

Then, when screen/input scale is trustworthy:

```text
linearSizeCssPx = sqrt(areaWorld) * captureScale
```

This has useful properties:

- doubling every dimension doubles the size value;
- rotating a shape changes nothing;
- stretching a shape while preserving area changes size much less than diagonal-based metrics;
- it works for triangles, rectangles, circles, and ellipses with one definition.

Store the canonical runtime measurement in CSS pixels.

The app does not need to show “CSS pixels” to the user; this is an internal stable reference unit.

## 11.3 Why CSS/input size rather than world-space size

Suppose the user draws the same apparent 100 px circle at:

```text
zoom 0.5x
zoom 1x
zoom 4x
```

The world-space circle changes size dramatically, but the physical/motor drawing gesture is approximately the same apparent size.

The size tracker is intended to describe motor vocabulary, so all three should land in approximately the same size distribution.

## 11.4 Single-stroke size

For a single-stroke recognition:

```text
sizeCssPx = sqrt(areaWorld) * stroke.captureScale
```

This should be exact enough for the intended purpose.

## 11.5 Multi-stroke size

Multi-stroke shapes are more subtle.

All constituent strokes have their own recorded capture scale.

Normally they will be nearly identical.

Recommended rule:

1. collect constituent stroke scales;
2. compute minimum, maximum, and median;
3. if the scale spread is within a small tolerance, use the median;
4. if the scale changed materially while constructing the shape, mark **size measurement unavailable for this recognition**.

Important:

> Recognition still counts the primitive even if size telemetry is skipped.

Suggested initial consistency threshold:

```text
maxScale / minScale <= 1.05
```

This threshold must be stress-tested before finalizing.

A single wheel zoom step in the current app is ~10%, so deliberately zooming during construction will safely fall outside this limit.

## 11.6 Size histogram

Do not store arbitrary labels such as:

```text
small
medium
large
```

Those labels introduce arbitrary semantic boundaries.

Instead use stable logarithmic bins.

Recommended canonical bin function:

```text
sizeBin = floor(log2(sizeCssPx) * 4)
```

This gives four bins per doubling of linear size.

Benefits:

- naturally handles tiny through enormous shapes;
- no fixed maximum;
- no fixed minimum beyond recognizer minimum;
- same multiplicative resolution everywhere;
- sparse map remains compact;
- future UI can combine bins into whatever display granularity is useful.

The bin number itself does not need to be displayed to the user.

## 11.7 Size aggregates to keep

Per primitive type:

```text
size sample count
minimum size
maximum size
sum(size)
sum(size^2)          optional, for variance
logarithmic bin counts
```

Do not store every size sample.

## 11.8 Size invariance tests

Generate the same shape at different camera scales and verify:

```text
sizeCssPx approximately equal
sizeBin equal
```

Test:

- circles;
- ellipses;
- squares;
- rectangles;
- triangles;
- multi-stroke rectangles.

---

# 12. Phase 6B — Shape Rotation Tracker

Rotation is the most delicate of the three trackers because different primitives have different rotational symmetries.

A naive 0–360° orientation value would create false distinctions.

Examples:

- a perfect circle has no orientation at all;
- a square repeats after 90°;
- an elongated rectangle repeats after 180°;
- an ellipse repeats after 180°;
- an equilateral triangle repeats after 120°;
- a scalene triangle can have a meaningful full pointing direction.

The implementation must respect this.

---

# 13. Rotation Representation

Every measurable rotation sample should contain:

```text
angleDeg
periodDeg
mode
```

Examples:

```text
rectangle-long-axis, period 180
square-side-axis, period 90
ellipse-long-axis, period 180
triangle-apex, period 360
triangle-equilateral, period 120
```

Some recognized shapes should deliberately report:

```text
rotationDefined = false
```

That is not missing data due to failure. It can represent genuine geometric ambiguity.

---

# 14. Square / Rectangle Rotation

The current `Square` category intentionally includes rectangles.

Use the already-computed minimum-area rectangle.

## 14.1 Elongated rectangle

If:

```text
aspectRatio > squareSymmetryThreshold
```

then the long axis is meaningful.

Track:

```text
angle modulo 180°
```

Suggested initial threshold:

```text
aspect ratio > 1.12
```

This value must be validated with noisy hand-drawn squares.

## 14.2 Near-square

For shapes close enough to square:

- the “long axis” may flip by 90° because width and height are almost equal;
- this should not create noisy rotation statistics.

Instead track a side orientation modulo 90°.

So:

```text
near square -> rotation period 90°
elongated rectangle -> rotation period 180°
```

This preserves meaningful rectangle direction without pretending a square has four distinct equivalent rotations.

---

# 15. Circle / Ellipse Rotation

## 15.1 Near-circle

A true circle does not have an orientation.

If aspect ratio is sufficiently close to 1:

```text
rotationDefined = false
mode = round
```

Do not generate a random angle from tiny recognition noise.

Suggested initial ellipse-orientation threshold:

```text
aspectRatio >= 1.12
```

Again, benchmark against hand-drawn circles before locking it.

## 15.2 Ellipse

When the shape is sufficiently elongated:

- use the minimum-area rectangle long axis;
- normalize modulo 180°.

This measures ellipse direction cleanly.

## 15.3 Persist undefined rotation facts

Per primitive, keep:

```text
rotationDefinedCount
rotationUndefinedCount
```

For Circle, `rotationUndefinedCount` is a meaningful factual statistic.

---

# 16. Triangle Rotation

Triangle orientation needs a shape-specific method.

Using only the minimum-area rectangle would collapse some meaningful pointing direction.

Recommended method:

1. derive three dominant triangle vertices from the recognized hull;
2. calculate all three side lengths;
3. identify triangle symmetry/proportion mode;
4. choose a stable apex definition;
5. calculate orientation from a base midpoint toward that apex.

## 16.1 Robust triangle vertex extraction

Reuse the classifier's existing polygon simplification helpers:

```text
RDP simplification
+
collinear merge
```

Because the primitive has already passed:

```text
structure.sides === 3
```

we expect a valid 3-corner representation in most cases.

If a stable three-vertex representation cannot be produced:

```text
rotationDefined = false
```

Do not alter recognition success.

## 16.2 Scalene triangle

If all three side lengths are meaningfully different:

- choose the side opposite the distinctive apex using a deterministic rule;
- recommended default: longest side as base;
- orientation is base midpoint -> opposite vertex;
- normalize to 0–360°.

## 16.3 Isosceles triangle

If two sides are approximately equal and the third is distinct:

- the shared vertex of the equal sides is the natural apex;
- orientation is base midpoint -> apex;
- normalize to 0–360°.

This is more stable than blindly choosing the longest side.

## 16.4 Near-equilateral triangle

If all three sides are approximately equal:

no single vertex is geometrically privileged.

Rather than arbitrarily switching the apex as noise changes:

```text
orientation period = 120°
```

Any of the three equivalent apex choices collapses to the same canonical orientation family.

## 16.5 Triangle symmetry tolerance

Do not hard-code a tolerance without tests.

Start with a side-length coefficient-of-variation / pairwise-ratio threshold near 5–8% and tune from generated noisy triangles.

---

# 17. Rotation Histograms

Use five-degree canonical bins.

Examples:

```text
360° domain -> 72 bins
180° domain -> 36 bins
120° domain -> 24 bins
90° domain  -> 18 bins
```

Five degrees is fine-grained enough for future coverage maps while remaining tiny in storage.

Persist histogram groups by rotation mode/period rather than mixing incompatible domains.

Conceptually:

```text
rotation:
  modes:
    triangle-apex-360:
      bins: {...}
    triangle-equilateral-120:
      bins: {...}
```

This avoids mathematically invalid comparisons.

---

# 18. Rotation Property Tests

Generated synthetic primitives should verify:

## Rectangle

```text
20° rectangle -> approximately 20° modulo 180
200° rectangle -> same canonical result
110° rectangle -> distinct from 20°
```

## Square

```text
10° square
100° square
190° square
```

should canonicalize equivalently modulo 90°.

## Ellipse

```text
15° ellipse
195° ellipse
```

should canonicalize together.

## Circle

Rotation should be undefined across arbitrary sampled start positions and hand jitter.

## Triangle

- scalene rotations should follow 360°;
- equilateral rotations should be stable modulo 120°;
- small vertex noise must not make the orientation jump erratically.

---

# 19. Phase 6C — Shape Proportion / Aspect-Ratio Tracker

The third dimension describes how compressed, stretched, narrow, broad, or elongated the recognized shape is.

This must be:

- scale invariant;
- rotation invariant;
- always positive;
- normalized so `1` means the least elongated state.

---

# 20. Canonical Proportion Metric

Use the current minimum-area rectangle dimensions:

```text
aspectRatio = mar.long / mar.short
```

Therefore:

```text
aspectRatio >= 1
```

This is already computed by the classifier as `elongation`.

## Why use this as the primary metric

It works consistently across all current primitive classes:

### Square / rectangle

```text
1.0 -> square-like
2.0 -> 2:1 rectangle
5.0 -> very elongated rectangle
```

### Circle / ellipse

```text
1.0 -> circle-like
2.0 -> ellipse approximately twice as long as wide
```

### Triangle

It captures overall narrow-vs-broad silhouette without depending on rotation.

It is not a complete mathematical description of triangle proportions, but it is a useful first scalar dimension for motor-vocabulary coverage.

---

# 21. Triangle-Specific Extra Descriptor

Although Phase 6's primary proportion dimension should remain one scalar, triangle geometry can be richer.

When stable triangle vertices are available, also calculate but do not necessarily expose yet:

```text
longestSide / shortestSide
```

This can be saved as a secondary aggregate for future deeper triangle statistics.

Do **not** make future coverage dependent on this extra field yet.

The primary Phase 6 proportion dimension remains MAR aspect ratio so all three primitive classes have one consistent concept.

---

# 22. Proportion Histogram

Aspect ratios are multiplicative, so use logarithmic bins.

Recommended:

```text
proportionBin = floor(log2(aspectRatio) * 8)
```

This gives eight bins per doubling.

Examples are approximately grouped around multiplicative differences rather than arbitrary absolute steps.

Advantages:

- dense detail near 1:1 where subtle proportion changes matter;
- scales naturally for 2:1, 4:1, 8:1, etc.;
- no upper-bound assumption;
- sparse and compact.

---

# 23. Proportion Aggregates

Per primitive type record:

```text
sample count
minimum ratio
maximum ratio
sum(log aspect ratio)
optional sum(log aspect ratio ^ 2)
histogram bins
```

Using log-domain moments is more useful than raw linear averages for multiplicative ratios.

Do not store every individual ratio.

---

# 24. Future Coverage Compatibility — Important

The user specifically wants coverage percentages later.

If Phase 6 stores only three separate marginal histograms, future code would know:

```text
sizes used
rotations used
proportions used
```

but would **not** know which combinations were actually explored.

Example:

```text
small + horizontal + roundish
large + vertical + elongated
```

A real motor-vocabulary map needs joint occupancy.

Therefore Phase 6 should also create a **sparse joint histogram**.

---

# 25. Sparse Joint Variation Cells

For each recognized shape with measurable values, generate a stable cell key.

Conceptually:

```text
sizeBin | rotationMode | rotationBin | proportionBin
```

Example:

```text
s31|r180:7|p4
```

The exact serialized format can be numeric/compact.

Increment the cell count:

```text
jointCells[cellKey] += 1
```

This is not yet a coverage score.

It simply records:

> “This combination has been encountered N times.”

That is factual telemetry.

---

# 26. Samples With Undefined Rotation

A round Circle may have:

```text
size = defined
proportion = defined
rotation = geometrically undefined
```

Do not throw away the sample.

Use a dedicated joint-cell rotation state such as:

```text
rotationMode = undefined-round
```

This preserves size/proportion exposure without inventing orientation.

---

# 27. Samples With Unmeasurable CSS Size

A multi-stroke shape made across materially different zoom levels may have:

```text
sizeCssPx = unavailable
rotation = valid
proportion = valid
```

The tracker should:

- increment the shape variation sample count;
- increment rotation/proportion statistics;
- skip size histogram;
- skip fully joint size/rotation/proportion cell;
- optionally increment a `sizeUnavailableCount` diagnostic.

Never fabricate a size.

---

# 28. Proposed Persistence Schema

Conceptual example:

```json
{
  "version": 1,
  "Triangle": {
    "recognizedSamples": 0,
    "size": {
      "count": 0,
      "unavailable": 0,
      "min": null,
      "max": null,
      "sum": 0,
      "sumSquares": 0,
      "bins": {}
    },
    "rotation": {
      "defined": 0,
      "undefined": 0,
      "modes": {}
    },
    "proportion": {
      "count": 0,
      "min": null,
      "max": null,
      "sumLog": 0,
      "sumLogSquares": 0,
      "bins": {}
    },
    "jointCells": {}
  },
  "Square": { "...": "..." },
  "Circle": { "...": "..." }
}
```

This is illustrative.

Implementation may use shorter property names if useful, but readability is preferred unless storage profiling demonstrates a real need.

---

# 29. Storage Growth Characteristics

This design should grow primarily when the user explores **new bins**, not every time a shape is repeated.

If the user draws 100,000 nearly identical circles:

```text
recognizedSamples increases to 100,000
existing histogram cell counters increase
number of stored keys stays nearly constant
```

This is desirable.

Contrast with a raw event log:

```text
100,000 shapes -> 100,000 persisted records
```

which would eventually become unnecessary storage overhead.

---

# 30. Persistence Behavior

Mirror the safety model of `practice-stats.js`:

- load once;
- validate schema;
- do not overwrite corrupt prior data;
- update stats in memory immediately;
- debounce localStorage writes;
- flush on `pagehide` / `beforeunload`;
- persistence failure does not stop drawing;
- one failed write should not generate endless errors every shape.

Recommended write debounce:

```text
~1.5 seconds
```

This allows bursts of recognized shapes to collapse into one tiny write.

---

# 31. Recognition Result Propagation

Current slow-cluster code intentionally strips classification results down to:

```text
name
score
```

Phase 6 must preserve the new variation descriptor.

Required propagation path:

```text
classifyShape()
  -> classifyClusterEnsemble()
  -> classifyClusters()
  -> recognizer.worker.js
  -> main.js
  -> shapeVariationStats.record(...)
```

And equivalent fallback path:

```text
classifyShape()
  -> main-thread fallback
  -> main.js
  -> shapeVariationStats.record(...)
```

The two outputs must be regression-tested for deep equality of telemetry fields.

---

# 32. Source Stroke Metadata

For size measurement, the classifier needs enough information to know which scales were used to construct the recognized shape.

Do not send the full stroke geometry back to `main.js`.

Instead, recognition result construction should have access to compact source metadata such as:

```text
source stroke count
minimum capture scale
maximum capture scale
median capture scale
```

This can be calculated in the Worker/fallback from the existing cluster stroke objects.

No persistent per-result source IDs are necessary unless debugging proves they are useful.

---

# 33. Avoid Double Counting

The current recognition architecture has:

- a fast path for a complete single stroke;
- a slow cluster path for failed fast-path strokes.

A shape successfully recognized on the fast path does not enter the slow buffer.

Phase 6 must preserve that behavior.

Every primitive count increment should correspond to exactly one variation sample event.

Add explicit regression tests:

```text
1 recognized circle
-> shape count +1
-> variation recognizedSamples +1
-> size sample +1
-> proportion sample +1
-> rotation sample either +1 or undefined +1
```

Never +2.

---

# 34. Multi-Shape Cluster Behavior

Current cluster ensemble can return multiple individually recognized shapes when that interpretation explains the cluster better.

For example:

```text
square + circle inside it
```

may produce two results.

Each emitted result must carry **its own geometry measurement**, not the geometry of the whole original cluster.

This is especially important for nested shapes.

Test:

```text
large square around small circle
```

Expected telemetry:

```text
Square size = large
Circle size = small
```

not both large.

---

# 35. UI Strategy for Phase 6

The main HUD should remain compact.

Do **not** add twelve permanent numbers to the lower-right HUD.

Recommended Phase 6 UI:

## 35.1 Keep current main HUD unchanged

Continue showing:

- Triangle count
- Square count
- Circle count
- stroke count
- stroke distance
- corner count

## 35.2 Add a read-only Variation Inspector

Add one small unobtrusive stats/details affordance associated with the existing shape HUD.

Preferred interaction:

```text
click Triangle / Square / Circle HUD row
-> open small read-only variation panel for that shape
```

This requires making only the shape rows pointer-interactive rather than the entire canvas HUD.

Alternative if this interferes with canvas interaction:

```text
small stats icon button next to HUD
```

The panel is informational only.

---

# 36. Variation Inspector Content

The Phase 6 inspector should be simple and factual.

For selected shape show:

```text
Variation samples: N

Size
  observed range: X -> Y
  small histogram / distribution bars

Rotation
  rotation samples: N
  undefined: N (where relevant)
  simple angular distribution

Proportion
  observed ratio range: 1.00 -> 3.42
  simple histogram / distribution bars
```

No percentages claiming mastery.

No “weak” labels.

No “practice this” prompts.

No highlighted target bins.

---

# 37. Why Include the Inspector Now

Without a read-only view, Phase 6 would collect useful data but the user could not inspect it until the later coverage-map phase.

A minimal inspector lets the user:

- verify the system behaves correctly;
- observe their natural distributions immediately;
- catch measurement bugs before coverage is built on top;
- use the tracker as factual feedback without turning it into a goal system.

Later coverage maps can reuse or replace this panel.

---

# 38. Inspector Rendering Rules

The inspector itself must remain cheap.

- no permanent animation loop;
- render only when opened or stats change while open;
- no heavy chart library;
- use DOM/CSS/SVG only;
- no canvas repaint coupling;
- no backdrop blur if profiling shows it matters;
- closed panel costs effectively zero CPU.

---

# 39. Size Display Units in Inspector

Do not call the shape-size metric meters or centimeters.

Unlike stroke path distance, shape size here is an abstract linear measure derived from hull area.

Recommended display:

```text
px-equivalent size
```

or simply show relative distribution bars and observed numeric range without emphasizing physical units.

Possible label:

```text
Apparent size
```

with values such as:

```text
84 px – 312 px
```

This is honest: it refers to CSS/input-space scale, not calibrated physical centimeters.

---

# 40. Rotation Inspector Visualization

Use a small circular/radial distribution only if it can represent the symmetry mode correctly.

Otherwise start with a simple linear histogram grouped by canonical angle domain.

Examples:

```text
Square-like: 0–90°
Rectangle-like: 0–180°
Ellipse: 0–180°
Triangle scalene/isosceles: 0–360°
Triangle near-equilateral: 0–120°
```

Do not mix all these into one misleading 0–360 histogram.

---

# 41. Proportion Inspector Visualization

Use a one-dimensional histogram from 1:1 toward increasing elongation.

Display exact observed min/max:

```text
1.03:1 -> 4.72:1
```

For Circle this naturally means:

```text
circle-like -> increasingly elliptical
```

For Square:

```text
square-like -> increasingly rectangular
```

For Triangle:

```text
broad -> increasingly elongated silhouette
```

---

# 42. No Coverage Percentage Yet

Although Phase 6 creates the sparse cells necessary for coverage, do **not** calculate or display a coverage percentage yet.

Reason:

The coverage denominator and display-space policy deserve a separate design pass.

We should not accidentally turn:

```text
visited variation cells
```

into an arbitrary “skill score.”

Phase 6 only gathers the factual substrate.

---

# 43. Performance Requirements

The new trackers should have no meaningful idle cost.

Expected behavior:

```text
idle app
CPU ~0
GPU ~0
```

must remain true.

Measurement occurs only after a shape is already recognized.

Most required geometry is already computed by the classifier, so extra cost should be tiny.

---

# 44. Performance Budget

Recommended acceptance gate:

For a typical successful primitive classification, additional telemetry processing should add approximately:

```text
< 0.5 ms typical
< 2 ms on large/noisy shapes
```

These are implementation targets, not user-facing promises.

If triangle orientation extraction exceeds this materially, optimize only that helper rather than changing the broader architecture.

---

# 45. Memory Budget

Variation telemetry storage should remain small compared with drawing history.

Expected order of magnitude after extensive use:

```text
kilobytes to low hundreds of kilobytes
```

not tens of megabytes.

Sparse bins should only exist once explored.

---

# 46. Failure Isolation

If shape-variation persistence fails:

- drawing continues;
- primitive counts continue;
- stroke telemetry continues;
- variation telemetry can continue in session memory;
- the app logs one concise warning;
- do not corrupt or overwrite old variation storage.

If measurement extraction fails for one recognized shape:

- primitive count still increments;
- telemetry records a diagnostic skip if needed;
- no app crash.

---

# 47. Corruption Policy

If `art-trainer-shape-variation-stats` contains malformed or unsupported data:

- do not silently replace it;
- block writes to that key for the current session;
- use an in-memory zero baseline for new measurements;
- log a warning;
- leave the stored bytes untouched.

This mirrors the existing safe practice-stats behavior.

---

# 48. Reset Policy

Do not add a reset button unless explicitly requested.

Clear Canvas must **not** reset variation telemetry.

The variation key should be independent enough that a developer-console reset can later target only:

```text
art-trainer-shape-variation-stats
```

without touching:

- shape counts;
- stroke count;
- stroke distance;
- corners;
- drawing history.

---

# 49. Testing Strategy Overview

Phase 6 needs stronger tests than simple persistence checks because rotation/proportion semantics can fail subtly.

Testing layers:

1. pure geometry measurement tests;
2. classifier result propagation tests;
3. Worker/fallback equivalence;
4. synthetic shape property tests;
5. persistence tests;
6. runtime UI smoke tests;
7. existing recognition regression suite;
8. performance sanity tests.

---

# 50. Pure Geometry Tests — Size

Generate exact shapes and verify scaling law.

Example:

```text
shape scale factor 1
shape scale factor 2
```

Expected:

```text
size metric x2
area metric x4
aspect ratio unchanged
rotation unchanged
```

Test each primitive family.

---

# 51. Size Zoom-Invariance Tests

Draw equivalent apparent shapes at:

```text
0.25x
0.5x
1x
2x
4x
```

Expected:

```text
same / near-same CSS-space size
same size histogram bin
```

Allow tiny tolerance for sampling differences.

---

# 52. Pure Geometry Tests — Proportion

Test known ratios:

```text
square 1:1
rectangle 2:1
rectangle 5:1
circle 1:1
ellipse 2:1
ellipse 4:1
```

Expected MAR aspect ratio should closely match source geometry.

Triangle generated cases should be monotonic:

```text
broad triangle -> lower elongation
narrow triangle -> higher elongation
```

---

# 53. Pure Geometry Tests — Rotation

Test every primitive across systematic sweeps.

Recommended generated angles:

```text
0, 5, 10, 15 ... 355
```

Add jitter variants.

Validate canonical symmetry rules rather than naive exact raw angles.

---

# 54. Hand-Noise Rotation Tests

For each nominal angle, create 100+ noisy variants.

Record measurement spread.

Acceptance criterion should focus on stability:

- no 90° flips for near-square canonical mode;
- no random orientation for circles;
- no 120° apex jumps for near-equilateral triangle canonical mode;
- elongated shapes retain stable long-axis direction.

---

# 55. Multi-Stroke Tests

Test:

- four-stroke square;
- four-stroke rectangle;
- two-arc ellipse;
- three-stroke triangle;
- nested square + circle;
- two nearby independent shapes.

Ensure each emitted recognition result receives the correct geometry.

---

# 56. Multi-Zoom Construction Test

Construct a shape using multiple strokes at different zoom levels.

Expected:

```text
primitive recognition = unchanged
rotation = measured if geometry permits
proportion = measured
size = skipped if scale inconsistency threshold exceeded
```

This tests the “do not fabricate size” rule.

---

# 57. Worker / Fallback Equivalence Test

Feed the same recognition payload into:

- Worker-equivalent classifier path;
- main-thread fallback path.

Expected result objects must match for:

```text
name
score
size geometry
rotation mode/value
proportion
source scale summary
```

within floating-point tolerance.

---

# 58. Existing Recognition Regression Gate

All existing shape recognition tests must still pass.

Especially:

- clustering regression;
- HUD corpus;
- false-positive rejection;
- jitter/tremor cases;
- size sweep;
- rotation sweep;
- aspect-ratio sweep.

No Phase 6 measurement change should alter recognition labels.

---

# 59. Primitive Count Preservation Test

Start storage with known counts such as:

```text
Triangle: 850
Square: 876
Circle: 1002
```

Load Phase 6.

Expected:

- exact existing values remain;
- variation stats begin at zero;
- recognizing one Circle makes:

```text
Circle count: 1003
Circle variation recognizedSamples: 1
```

---

# 60. Existing Practice Telemetry Preservation

Start with known:

```text
strokeCount
strokeDistance
cornerCount
angleBins
```

Perform shape recognition.

Expected:

- existing values only change according to normal drawing behavior;
- shape-variation storage is independent;
- no migration destroys Phase 4/5 telemetry.

---

# 61. Clear Canvas Test

Before clear:

```text
shape variation samples > 0
```

After Clear Canvas:

```text
drawing history = empty
shape variation stats = unchanged
shape counts = unchanged
practice stats = unchanged
```

---

# 62. Persistence Tests

Test:

- fresh install;
- first write;
- reload;
- many rapid shapes share one debounce write;
- malformed JSON;
- unsupported version;
- quota error;
- pagehide flush;
- repeated shape in existing bin does not create unnecessary new map keys.

---

# 63. Sparse Cell Correctness Test

Recognize the exact same generated primitive repeatedly.

Expected:

```text
joint cell count increments
number of joint cells remains 1
```

Then vary only rotation enough to cross a bin.

Expected:

```text
number of joint cells becomes 2
```

Repeat for size and proportion.

---

# 64. Boundary Tests

Bin boundaries can create off-by-one bugs.

Explicitly test values immediately below, exactly at, and immediately above:

- size logarithmic boundaries;
- 5° rotation boundaries;
- aspect-ratio logarithmic boundaries;
- symmetry threshold for square vs rectangle;
- circle vs ellipse orientation-defined threshold;
- triangle symmetry classification threshold.

---

# 65. UI Tests

If the Variation Inspector is implemented in Phase 6:

Test:

- opens from each primitive row;
- does not begin drawing accidentally;
- closes cleanly;
- no permanent RAF/timer;
- updates when a new selected primitive is recognized;
- displays zero-state correctly;
- handles undefined circle rotation correctly;
- no `NaN`, `Infinity`, or blank histogram values.

---

# 66. Accessibility / Interaction

If HUD rows become clickable:

- use actual `<button>` semantics or equivalent accessible control;
- do not rely on hover;
- preserve keyboard focus;
- ensure clicks do not leak through to canvas drawing;
- keep touch target reasonable;
- provide visible selected shape state in inspector.

Do not turn the entire noninteractive HUD into a pointer-blocking rectangle over the canvas.

---

# 67. Implementation Order

The user asked for the next three trackers together, but they should still be implemented as internal checkpoints.

Recommended order:

## Checkpoint 6A — Shared measurement plumbing + Size

Implement:

- measurement descriptor propagation;
- source scale summary;
- size metric;
- size histogram;
- new storage module;
- size tests.

Then run full regressions.

## Checkpoint 6B — Rotation

Implement:

- MAR orientation metadata;
- symmetry-aware rectangle/square rotation;
- circle/ellipse orientation policy;
- triangle orientation helper;
- rotation histograms;
- rotation tests.

Then run full regressions.

## Checkpoint 6C — Proportion + Joint Cells

Implement:

- canonical aspect ratio;
- proportion histogram;
- optional triangle side-ratio aggregate;
- sparse size×rotation×proportion cells;
- persistence tests.

Then run full regressions.

## Checkpoint 6D — Read-only inspector

Once all measurements are trustworthy:

- add UI panel;
- add interaction tests;
- no coverage percentage yet.

---

# 68. Why Size First

Size is the lowest ambiguity measurement.

It lets us validate:

- recognition metadata propagation;
- Worker/fallback telemetry path;
- persistence architecture;
- sparse histograms;
- zoom invariance;

before introducing rotation symmetry complexity.

---

# 69. Why Rotation Second

Rotation is the hardest geometry problem in this phase.

Implement it after the telemetry pipeline is already stable so debugging can focus only on orientation semantics.

---

# 70. Why Proportion Third

Aspect ratio already exists internally as classifier elongation, so it is low risk.

Doing it after rotation allows the final step to build the **joint sparse cells** using all three dimensions at once.

---

# 71. Rollback Boundaries

Keep commits/checkpoints logically separable:

```text
A. variation stats storage + size
B. rotation
C. proportion + joint cells
D. inspector UI
```

If rotation logic proves unstable, size/proportion telemetry should still be recoverable without reverting the entire phase.

---

# 72. Instrumentation During Development

Development-only diagnostics should print compact measurement objects for generated test shapes.

Example:

```text
Triangle
size 84.2px
rotation 37.1° / 360 mode
aspect 1.42
sizeBin 25
rotationBin 7
proportionBin 4
```

Do not ship verbose console logs in the final build.

---

# 73. Measurement Confidence vs Recognition Score

Do not interpret recognition score as measurement quality.

A shape can be confidently classified but have ambiguous orientation.

Example:

```text
perfect circle
recognition confidence: high
rotation confidence: undefined by geometry
```

If needed internally, measurement helpers may expose flags such as:

```text
rotationDefined
sizeDefined
triangleVerticesStable
```

Avoid inventing a user-facing “measurement confidence score” in Phase 6.

---

# 74. Data Integrity Invariants

The persistence module should validate invariants such as:

```text
recognizedSamples >= each marginal sample count
all bin counts are non-negative integers
sum(size bins) == size.count
sum(proportion bins) == proportion.count
sum(rotation mode bins) == rotation.defined
joint cell counts are non-negative integers
min <= max when count > 0
```

If persisted data violates invariants, treat it as corrupt and do not overwrite it automatically.

---

# 75. Floating-Point Handling

Raw accumulated sums may eventually become large.

JavaScript Number is sufficient for expected scale, but implementation should:

- reject non-finite values;
- clamp impossible ratios;
- normalize `-0` angles to `0`;
- avoid serializing `NaN`/`Infinity`;
- calculate bins before persistence rather than persisting fragile floating-point keys.

---

# 76. Future Historical Statistics Compatibility

Phase 6 intentionally does not attach timestamps to every shape event.

When historical statistics are implemented later, add **time-bucketed aggregates** at that time.

Do not begin an unlimited raw event log now merely to future-proof historical charts.

Lifetime distributions and future daily distributions can coexist.

---

# 77. Future Coverage Percentage Compatibility

Phase 6 should expose enough read-only state for the later coverage system to calculate:

```text
occupied variation cells
cell repetition counts
marginal distributions
rotation modes
```

The later coverage design can then decide:

- which practical size range belongs in the denominator;
- how much bin granularity to display;
- how symmetry modes combine;
- whether exposure is shown as occupancy only or count-weighted density.

Phase 6 must **not** hard-code those later semantics prematurely.

---

# 78. Future Heatmap Compatibility

The sparse cell coordinates should be stable enough to build views such as:

```text
size × rotation
size × proportion
rotation × proportion
```

and potentially a 3D logical cube reduced into 2D slices.

This is why joint telemetry should be stored now.

---

# 79. Future Shape-Direction Tracker Separation

Do not confuse shape rotation with stroke direction.

Example:

The user can draw the same horizontal rectangle:

- clockwise;
- counterclockwise;
- starting at any corner;
- using multiple strokes in different directions.

Shape rotation describes the **resulting geometry**.

The future stroke-direction tracker describes **hand motion**.

Keep these separate.

---

# 80. Future Clockwise / Counterclockwise Circle Tracking

Likewise, do not add clockwise/counterclockwise loop direction in Phase 6.

It belongs to stroke-movement telemetry, not geometric rotation.

The Circle rotation tracker concerns ellipse major-axis orientation only.

---

# 81. What Must Remain Byte-Compatible / Behavior-Compatible

The implementation must not rename or clear:

```text
art-trainer-shape-counts
art-trainer-practice-stats
```

Existing drawing persistence behavior remains unchanged.

Existing input behavior remains unchanged.

Existing primitive recognition thresholds remain unchanged unless a separate bug is discovered and explicitly approved.

---

# 82. Expected User-Facing Result

After Phase 6, the user continues drawing exactly as before.

No exercises are imposed.

No prompts interrupt drawing.

Successful primitives silently contribute to richer factual statistics.

The user can inspect something conceptually like:

```text
TRIANGLE
Variation samples: 1,284

Apparent size
  observed: 31 px – 604 px
  [distribution]

Rotation
  [distribution]

Proportion
  observed: 1.02:1 – 4.38:1
  [distribution]
```

The app does not say whether any of these values are good or bad.

---

# 83. Acceptance Criteria

Phase 6 is complete only if all of the following are true:

## Core

- size is tracked for recognized primitives;
- rotation is tracked using symmetry-aware semantics;
- proportion is tracked;
- sparse joint cells are accumulated;
- new data persists across reloads.

## Safety

- old primitive counts are unchanged;
- old stroke/corner telemetry is unchanged;
- Clear Canvas preserves variation telemetry;
- corrupt variation storage is not silently overwritten.

## Accuracy

- same apparent size at different zoom levels lands in same size distribution;
- rotation is stable under hand jitter;
- circles do not receive random orientations;
- near-square orientation does not randomly flip 90°;
- triangle symmetry cases are stable;
- aspect ratio behaves correctly under rotation.

## Performance

- idle CPU/GPU remains effectively zero;
- no permanent animation loop is added;
- no raw lifetime event log is stored;
- no significant shape-recognition regression.

## Testing

- all existing tests pass;
- new size tests pass;
- new rotation tests pass;
- new proportion tests pass;
- Worker/fallback equivalence passes;
- packaged ZIP is extracted and re-tested before delivery.

---

# 84. Recommended Implementation Deliverables After Approval

When implementation is approved, final replacement ZIP should include:

```text
updated app source
new shape-variation stats module
new geometry/measurement helpers as needed
updated tests
updated practice telemetry roadmap
Phase 6 implementation report
```

The implementation report should document:

- exact measurement formulas;
- finalized thresholds;
- finalized bin resolutions;
- any deviations from this plan and why;
- benchmark/test results.

---

# 85. Final Recommendation

Implement these three trackers in this phase, but treat them as one coherent **shape-variation telemetry layer**.

The most important technical decisions are:

1. **Size:** use `sqrt(area)` converted into input/CSS space, not bbox diagonal.
2. **Rotation:** use shape-specific symmetry-aware orientation; never invent rotation for a round circle.
3. **Proportion:** use minimum-area-rectangle long/short ratio as the common primary dimension.
4. **Persistence:** store compact histograms and sparse joint cells, not a lifetime raw event list.
5. **Future-proofing:** record the joint cells now so later coverage percentages can include all Phase 6 practice history.
6. **UX:** keep the HUD clean and use a read-only variation inspector rather than adding goals or scores.

This gives the future coverage system a solid factual foundation without turning the Art Trainer into a conventional lesson or gamification system.
