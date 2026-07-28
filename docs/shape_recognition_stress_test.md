# Shape Recognition Stress Test — Findings

**Scope:** `js/shape-classifier.js` (`classifyShape`, `clusterStrokes`), `js/recognizer.worker.js`, HUD counting in `js/main.js`.
**Method:** ~8,000 synthetic strokes replayed through the *real, unmodified* pure functions in Node (no DOM, no Worker). Strokes are generated as human-ish paths: per-sample gaussian jitter (pen noise), low-frequency tremor (wobble), variable sampling density, rotation, aspect ratio, imperfect closure, multi-stroke construction. Deterministic seeded RNG, so every number below is reproducible.

Harness: `tests/harness.js`. Suites: `tests/stress-accuracy.js`, `tests/stress-cluster.js`, `tests/stress-session.js`, `tests/stress-hud.js`, `tests/diagnose.js`. Fix prototypes: `tests/probe-fixes.js`, `tests/probe-gate.js`, `tests/probe-v3.js`.

---

## Verdict

**Recall is essentially perfect. Precision is the problem.**

If you draw a clean square, circle, or triangle, it is recognized ~100% of the time across rotation, scale, aspect ratio, tremor, open contours and multi-stroke construction. That part genuinely works well.

The failure is the opposite direction: **the classifier almost never says "no."** Over a mixed corpus of 1,400 samples (600 real primitives + 800 deliberate non-shapes — lines, letter L, X, squiggles, arcs):

| Metric | Value |
|---|---|
| Recall (real shapes caught) | **100.0%** |
| Precision (counted things that were real) | **54.3%** |
| False counts added to HUD | **505** |
| Effective HUD inflation | **1.84×** the true shape count |

For a *training* tool this is the worst possible bias: the counter rewards the user for scribbling. A straight line scores `Square @ 0.92`. A letter L scores `Triangle @ 0.92`. Two crossing lines score `Square @ 0.92`, 150/150 times.

---

## Detailed results

### 1. What already works (leave it alone)

| Test | Result |
|---|---|
| Rotation 0°–45° (square / rect / triangle) | 100% |
| Aspect ratio up to 5:1 (rectangles) | 100% |
| Size 80px – 640px | 100% |
| Hand tremor jitter ≤ 3px | ~100% |
| Open contour (circle with up to 20% gap) | 100% |
| Overshoot up to 50px past the corner | 100% |
| Gap-in-corner up to 60px | 100% |
| Multi-stroke square (4 separate sides) | 100% |
| Vertex noise ±20px (sketchy) | 100% |

Rotation invariance and multi-stroke handling are solid. No changes needed there.

### 2. False positives — the core defect

Every one of these is counted on the HUD as a real shape:

| Input drawn | What the HUD counts | Rate |
|---|---|---|
| A single straight line | Square (49/150), Triangle (36/150) | 100% counted |
| Letter "L" | Triangle | 150/150 |
| Two crossing lines (an X) | Square @ 0.92 | 150/150 |
| Squiggle / scribble | Square (71), Triangle (29) | 100% counted |
| Pentagon | Circle | 148/150 |
| Hexagon | Circle | 150/150 |
| 5-point star | Circle @ 0.86 | 150/150 |
| Random blob | Circle (67), Square (54) | 100% counted |
| Crescent | Square @ 0.92 | — |
| Arrow | Square @ 0.92 | — |

**Three independent root causes**, all in `classifyShape`:

**(a) No closure requirement.** Nothing checks that the stroke is a closed loop. A straight line with 1.5px of pen jitter produces an 11-vertex convex hull with area 1118px² and `majorSides === 4` → `Square`. The `circularity` is 0.022, which would flag it instantly, but circularity is only consulted on the circle branch — the triangle/square branches never look at it.

**(b) No "does the ink match the hull" check.** The classifier reasons purely about the *convex hull* and never compares it to the actual ink. An X, an L, and a crescent all have hulls that enclose large areas the pen never traced. Measured `hullPerimeter / inkPathLength`:
- Real closed shapes: **1.02 – 1.03** (ink traces the hull)
- Straight line: 0.52 · Letter L: 0.60 · X: 0.73 · half-arc: 0.62 · star: 1.24 · crescent: 1.26

This single ratio separates real shapes from junk almost perfectly and is ~5 lines of code.

**(c) `majorSides` counts hull edges, not corners, and is unbounded above.** It counts hull segments longer than 8% of the perimeter. Noise inflates hull vertex counts, and there's no rejection of 5/6/7-sided results — a hexagon just falls through to the `circularity > 0.86` branch and becomes a Circle.

### 3. `$P` fallback actively hurts

`createPrimitiveRecognizer()` calls `DeleteUserGestures()`, which resets to `NumPointClouds = 16` — meaning **the 16 built-in $P templates ("T", "N", "D", "P", "X", "H", "I", "line", "arrowhead", "five-point star", "asterisk", "half-note"…) stay loaded** and compete with Triangle/Square/Circle.

Two consequences, both confirmed:
- **Legit shapes get hijacked and silently dropped.** Elongated ellipses (2:1 to 3.5:1) resolve to `"P"`, `"arrowhead"` or `"line"` in **200/200** samples. `main.js` skips any name not in `shapeCounts`, so the user draws a perfectly good ellipse and gets nothing.
- **Rectangles beyond ~6:1 resolve to `"line"`** (6:1 → `line@0.72`, 8:1 → `line@0.95`, 12:1 → `line@1.00`) and are dropped.

On the mixed corpus, 263 of 1,400 samples resolved to a built-in template name. Those are wasted work at best, silent misses at worst.

### 4. Circle branch is too narrow AND too loose at the same time

The rule is `circularity > 0.86 && corners.length >= 5`.

- **Too loose:** circularity is a *regular-polygon* measure, not a roundness measure. A hexagon scores 0.917 and a 5-point star 0.865, both with ≥5 hull corners → both counted as Circle.
- **Too narrow:** circularity is not ellipse-invariant. It drops below 0.86 at roughly a **1.9:1 aspect ratio**, so ellipses at 2:1 and beyond fail the circle test entirely (0% detection at 2:1, 3:1, 5:1). Art students draw ellipses constantly — this is a real gap, not a corner case.

### 5. Small shapes degrade badly

At a fixed 1.5px of pen noise (realistic for a mouse), noise dominates geometry below ~40px:

| Size | Accuracy |
|---|---|
| circle r=20 (40px) | **56.0%** (46/150 → Square, 20/150 → Triangle) |
| square w=20 | **78.7%** (32/150 → Circle) |
| circle r=10 | 94.0% |
| circle r=40 | 84.0% |
| ≥80px | 100% |

`simplifyHullByAngle(hull, 25)` uses an absolute 25° threshold with no relation to shape size, so at small scale, jitter creates phantom corners. There is also no minimum-size rejection, so a 3px accidental click-drag is a candidate shape.

### 6. Clustering issues

`clusterStrokes` is called with `minPts = 1`, which **disables DBSCAN's noise concept entirely** — every stray mark becomes its own cluster and gets classified. That's the amplifier that turns issue (2) into HUD spam.

Confirmed problems:
- **Transitive over-merge.** A row of 5 squares each 60px apart chains into **one** cluster of 5 strokes → classified as a single `line`. Five shapes drawn, zero counted. `EPS = 130px` is a flat pixel constant, so this gets worse the more densely you sketch.
- **`EPS` is in screen pixels but shapes are stored in world space.** Recognition strokes are captured in `e.clientX/clientY`, so the effective merge radius changes with zoom level. Zoomed out, distinct shapes merge; zoomed in, one shape splits.
- **Adjacent shapes merge.** Two squares with a 100px gap → one cluster → one count instead of two.
- **Nested shapes are lost.** A circle drawn inside a square (a extremely common construction exercise) → one cluster → `Square` only. The circle is never counted.
- **Shading kills the shape.** A square plus 6 hatching strokes 50px away → one 7-stroke cluster → still `Square@0.92` here, but the hull is now wrong and the result is luck.
- **The temporal gate splits slow drawers.** `MAX_TIME_GAP_MS = 4000` combined with `DEBOUNCE_MS = 700`: pause 5s mid-square and the last side becomes its own cluster (`exclamation@1.00`). Worse, **each side of a square drawn >700ms apart is flushed alone**, and each one alone classifies as `Square@0.92` — so a carefully, slowly drawn square can score **4 squares**.

### 7. Performance is fine

| Operation | Time |
|---|---|
| `classifyShape` on a 2,049-point stroke | **0.74 ms** |
| `clusterStrokes` with 60 strokes | **3.2 ms** |

No optimization needed. The Worker architecture is more than adequate. `clusterStrokes` is O(n²) with a `seeds.includes()` inside the loop (O(n³) worst case), but at realistic n it's irrelevant.

---

## Can it be improved? Yes — substantially, and cheaply.

I built and validated a prototype (`tests/probe-v3.js`) that runs against the identical corpus. Results:

| | Current | Prototype |
|---|---|---|
| Precision | 54.3% | **100.0%** |
| Recall | 100.0% | **98.8%** |
| False counts (1,400 samples) | 505 | **0** |

Junk rejection went to 0% counted for lines, letter L, half-arcs, hexagons and stars, while clean squares, rects (up to 8:1), rotated squares, overshoot squares, 4-stroke squares, triangles and rotated triangles all held at **100%**, and sloppy circles (5px jitter) at 89%.

### What changed, and where

All of it lives in `classifyShape` in **`js/shape-classifier.js`** — one pure function, no DOM, no Worker changes, no new files, no dependencies. Fully in line with the offline-first constraints in `.agents/AGENTS.md`.

1. **Add a closure gate.** Distance from the first point to the last point, normalized by the shape's bounding diagonal. Reject single-stroke shapes above ~0.35. Kills lines, Ls, arcs. *(~5 lines)*

2. **Add an ink-coverage gate.** `inkPathLength / hullPerimeter` must sit in ~[0.80, 1.45]. Kills X, crescent, scribbles, star. This is the highest-value single change. *(~6 lines)*

3. **Replace `circularity` with min-area-rect fill ratio as the primary discriminator.** Rotation-invariant rotating-calipers rectangle; then `hullArea / minRectArea` cleanly separates the three classes regardless of rotation or aspect ratio:
   - rectangle → **0.99**, circle/ellipse → **0.79**, triangle → **0.52**, hexagon → 0.76

   This is what makes ellipses work at any aspect ratio — the thing circularity fundamentally cannot do. *(~20 lines)*

4. **Replace `majorSides` with accumulated-turn corner counting.** Count sharp corners by accumulating turn angle over an arc-length window (≥45° of turn inside a window ≥5% of the perimeter) instead of counting hull edges. Gives: square → 4, rect → 4, triangle → 3, circle → 0, hexagon → 6. Then **reject anything with 5+ corners** instead of letting it fall into the circle branch. *(~15 lines)*

5. **Drop the `$P` fallback, or clear the built-in templates.** It currently causes more misses than it fixes. Either delete the fallback branch, or replace `DeleteUserGestures()` with `recognizer.PointClouds.length = 0` before adding the three primitives, so the 16 built-ins can't win. *(1 line either way)*

6. **Add a minimum-size floor** (~150px² hull area or ~40px diagonal) and make `simplifyHullByAngle`'s tolerance relative to shape size rather than a fixed 25°. Fixes the small-shape collapse. *(~3 lines)*

### Clustering fixes (separate, also worth doing)

7. **Convert recognition strokes to world space** before clustering, so `EPS` stops depending on zoom. This is a change in `main.js`'s `startRecognitionStroke` / `appendRecognitionPoint` — divide by `scale`, subtract camera offset, exactly like `currentStroke` already does. *(~4 lines)*

8. **Make `EPS` relative to stroke size** (e.g. `0.35 × mean stroke diagonal`, clamped) instead of a flat 130px, to stop dense-sketch chaining.

9. **Try the whole cluster AND each stroke individually**, keeping whichever classifies with higher confidence. This directly fixes nested shapes (circle-in-square) and shape-plus-shading, which are common exercises.

10. **Only flush on idle, and don't classify single sides in isolation.** Requiring either a closed contour or ≥2 strokes before counting prevents the "slow square = 4 squares" bug. Item 1 (closure gate) already fixes most of this for free.

### Effort estimate

- Items 1–6 (classifier): **~60 lines in one file**, half a day including tuning. This is where ~95% of the benefit is, and the suites in `tests/` already exist to validate it.
- Items 7–10 (clustering): a further half day, touching `main.js` and `shape-classifier.js`.
- Zero new dependencies, zero binary assets, no architecture change, `file://` compatible.

### Residual gaps the prototype does *not* fix

Being honest about limits — these remain open after items 1–6 and would need explicit decisions:

- **Ellipses (2:1, 3:1) still score 0%** in the prototype. The fill-ratio test recognizes them as round, but the corner counter finds 3 "sharp" corners on a 2:1 ellipse because turn rate concentrates at the ends of the major axis. Fixable by making the corner window adaptive to local curvature, but it needs its own tuning pass — **and you first need to decide whether an ellipse should count as a Circle at all.** For a perspective-drawing trainer, it probably should.
- **Small circles (d=32) sit at ~41%.** Below ~40px, pen noise genuinely exceeds the signal. I'd recommend the size floor (item 6) rejecting these outright rather than guessing.
- **Open contours (circle with a 20% gap) now get rejected** by the closure gate. Current code accepts them at 100%. This is a deliberate precision/recall trade — the 0.35 threshold is the knob, and it's worth tuning against your own drawing style.

---

## Recommendation

The recognizer's geometry pipeline is sound; what's missing is a **rejection stage**. Right now every cluster of ink is forced into one of three buckets. Adding the two cheap gates (closure + ink coverage) plus the fill-ratio discriminator takes precision from 54% to 100% on my corpus while keeping recall at ~99%, in about 60 lines of one pure, already-testable file.

I'd sequence it as: **items 1, 2, 5 first** (biggest win, ~15 lines, very low risk), then 3, 4, 6, then revisit the ellipse question, then the clustering items.

---

# IMPLEMENTATION RESULTS (follow-up)

All recommended fixes are implemented in `js/shape-classifier.js`, with the
worker (`js/recognizer.worker.js`) and main-thread fallback (`js/main.js`)
rewired to the shared `ShapeClassifier.classifyClusters()` entry point.

## Measured outcome, identical 1,400-sample corpus

| Metric | Before | After |
|---|---|---|
| Precision | 54.3% | **100.0%** |
| Recall | 100.0% | **100.0%** |
| False HUD counts | 505 | **0** |
| HUD inflation | 1.84x | **1.00x** |
| Realistic sketch w/ zero primitives | 1 false count | **0** |

Every previously-failing false positive is now rejected: straight line, letter
L, letter S, squiggle, half-arc, pentagon, hexagon, 5-point star, crossing
lines - all **0%**.

## What was implemented

1. **Closure gate** - first-to-last point distance over bbox diagonal, applied
   only to single-stroke input.
2. **Ink-coverage gate** - ink path length vs hull perimeter must be ~[0.78, 1.45].
3. **Min-area-rect fill ratio** as the primary, rotation-invariant discriminator
   (rect ~1.0, ellipse ~pi/4, triangle ~0.5). Replaces `circularity`.
4. **Ellipse-fit residual** - rejects lumpy closed scribbles that land in the
   circle's fill band.
5. **Outline structure** - RDP + collinear merging gives a stable side count;
   a separate straightness measure decides round vs polygonal. Replaces
   `majorSides`; 5+ sided shapes are now explicitly rejected.
6. **$P template pollution fixed** - `PointClouds.length = 0` instead of
   `DeleteUserGestures()`, so only Triangle/Square/Circle are loaded.
7. **Size floor** - `MIN_AREA` / `MIN_DIAGONAL` reject sub-40px noise.
8. **World-space capture** - recognition strokes are converted via `toWorld()`,
   so clustering no longer depends on zoom level (verified 0.25x - 4x).
9. **Adaptive eps** - merge radius derived from stroke size, fixing the
   "row of 5 squares chains into one line" bug.
10. **Per-stroke ensemble** - recovers nested constructions (circle inside a
    square) and shapes drawn next to hatching.

## Regression status (see `tests/`)

- Rotation 0-45 degrees, all shapes: **100%**
- Aspect ratio 1:1 - 8:1, rects AND ellipses: **97-100%** (ellipses at 2:1+
  previously scored **0%**)
- Multi-stroke shapes, overshoot, corner gaps: **100%**
- Size 40px - 640px: **98-100%**
- Clustering scenarios (`tests/stress-cluster2.js`): **13/13 pass**
- Perf: `classifyShape` ~2.1ms on a 2,049-point stroke (was 0.74ms; still far
  inside budget and off the main thread)

## Known remaining limits

- **Circle with a >20% gap: ~67%.** The closure gate is deliberately strict;
  `MAX_CLOSURE` is the knob if you want more tolerance for open circles.
- **Very wobbly circles (8px tremor): 85%.**
- **Shapes under ~40px are rejected outright** by the size floor, by design -
  at that scale pen noise genuinely exceeds the signal.
- **Random closed blobs still register as Circle ~11% of the time.** A blob
  that happens to be convex and near-elliptical is legitimately hard to
  distinguish from a sloppy circle; tightening further starts costing real
  circle recall.
- **Ellipses count as `Circle`.** This was flagged as an open question and
  implemented as "yes" - appropriate for a perspective-drawing trainer, but
  easy to split into its own HUD category later.

All thresholds live in one `TUNING` object at the top of the classifier, and
`classifyShape(points, recognizer, true)` returns the full metric set plus a
rejection `reason` for debugging.
