# Art Trainer — Shapes stop being recognized when the canvas is zoomed in far

## Symptom (user)
Shapes don't count up / are very hard to get recognized. Same on the sister's tablet.

## Diagnosis (already confirmed, don't re-investigate)
The user ran the classifier on their last stroke with debug on: `reason: "ink-hull-mismatch"`, `inkRatio: 0.64`
(`rawInkRatio: 0.995`), and the app's `scale` was **66.26** (zoom 6626%). Zoom is saved with the view, and the new
`]` / `+` keys auto-repeat at 1.1x per press, so it is easy to end up at 50x+ and stay there after a reload.

Cause, in `js/recognition/shape-classifier.js`: strokes are stored in **world units** (screen px / zoom). The ink-length
estimate (`smoothPathForMeasurement`) resamples the path on a grid whose spacing is `TUNING.INK_LENGTH_SAMPLE_SPACING_CSS`
(2, a screen-pixel value) but it compares that against the path length in **world** units and never divides by zoom.
At zoom 66 a ~200 px shape is ~3 world units long, so `count = max(5, ceil(3/2)+1)` = 5 samples; a 5-sample resample of a
square/circle is much shorter than the real outline, `inkRatio` falls below `MIN_INK_RATIO` (0.78) and the shape is rejected
(`ink-hull-mismatch`). Reproduced in a Node harness: squares/rects fail 20/20 at zoom 66; circles and triangles fail at
higher zooms. Zoomed out (<1) was always fine.

## The fix (validated in a scratch copy; make exactly these edits, all in `js/recognition/shape-classifier.js`)
Thread a `zoom` value (screen px per world unit, same meaning as `opts.scale` / `zoom` already used in this file) into the
ink-length measurement, and use it to convert the sample spacing:

1. `function smoothPathForMeasurement(path)` -> `function smoothPathForMeasurement(path, zoom)`.
   In `count=...` replace `Math.ceil(rawLength/TUNING.INK_LENGTH_SAMPLE_SPACING_CSS)+1` with
   `Math.ceil(rawLength*(zoom>0?zoom:1)/TUNING.INK_LENGTH_SAMPLE_SPACING_CSS)+1`
   (i.e. path length in screen px divided by the px spacing). Leave the `Math.max(5, Math.min(4096, ...))` clamp.
2. `function measurementPoints(strokePaths)` -> `(strokePaths, zoom)`, and pass `zoom` to `smoothPathForMeasurement(path, zoom)`.
3. `function estimatedInkPathLength(strokePaths)` -> `(strokePaths, zoom)`, and pass `zoom` to
   `smoothPathForMeasurement(path, zoom)`.
4. Update the three call sites:
   - in `outlineFit` (Circle branch): `ellipseModel(measurementPoints(strokePaths, scale))` (the local `scale` there is the
     median source scale already computed on that line);
   - in `outlineFit` (the `inkPerimeterRatio=` expression): `estimatedInkPathLength(strokePaths, scale)`;
   - in `classifyShape`: `estimatedInkPathLength(strokePoints, zoom)` (the local `zoom` already defined at the top).
5. In `outlineFit`, the edge-support expression `Math.ceil(toleranceWorld/Math.max(1,len)*64)` uses a world-unit floor of 1;
   change `Math.max(1,len)` to `Math.max(1e-9,len)` so tiny world-unit edges (high zoom) are not treated as 1 unit long.
   (Only that one occurrence, in the Triangle/Rect branch.)

Nothing else changes. No threshold values change. Behaviour at zoom 1 must be identical (spacing is divided by 1).
Do not touch the worker, `recognition-core.js`, the app files, `index.html`, or tests.

## Known limit (mention in report, don't try to fix)
Beyond roughly zoom 1e5 other absolute `1e-6`/`1e-9` floors in the classifier (e.g. `Math.max(1e-6, mar.area)` fill ratio,
zero-perimeter check) still break recognition. The app allows zoom up to 1e12, but 1e5 (10,000,000%) is far beyond real use.

## Verified in scratch (so the result is expected)
Synthetic noisy circle/square/triangle at rotations 0/23/45 and zooms 0.001, 0.3, 1, 3, 66, 1000, 1e4, 1e5: all 20/20
recognized with this exact patch. Without it, squares fail at zoom 66.

## Rules
Only `js/recognition/shape-classifier.js`. No tests (they are known broken, user fixes later), no commits, no unrelated
changes. If the code does not match the description above, stop and report instead of guessing.

## Hand test (user)
1. Zoom in far (hold `]` until the readout shows several thousand %), draw a square, a circle, a triangle: each is
   recognized and its HUD count goes up after the usual short pause.
2. At 100% zoom and zoomed out: same as before (shapes counted; scribbles/lines/X still not counted).
3. Drawing the same square very small at high zoom is still rejected as "too small", as at 100%.
