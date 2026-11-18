# Art Trainer — Smooth variable-width strokes (speed brush and pen pressure)

Follow-up to `ART_TRAINER_SPEED_BRUSH_PLAN.md` (already implemented).

## 1. What is wrong

With Speed brush on, the edges of a stroke are bumpy and the width changes in small steps instead of flowing. It is worst when zoomed out.

Cause: `nextBrushWidth` (`js/app/13-render-and-strokes.js`) works out the speed of **each single sample** as `segment length / time since the last sample`, then smooths it with a fixed per-sample factor (`SPEED_BRUSH_SMOOTHING = 0.2`).

- Mouse positions are whole screen pixels, so one segment is 1, 1.4, 2 px and so on, and mouse events arrive unevenly (1 ms, then 8 ms, then 2 ms). The speed of one sample is therefore very noisy.
- Smoothing "a bit per sample" does not help enough: the app takes a sample every 0.5 px, so how smooth the line is depends on how many samples there are. Zoomed out, the stroke is a few screen pixels wide and every wobble of width shows.
- Every sample is drawn with a round end, so a width that jumps from point to point shows as bumps along the edge.

## 2. The fix

Make the smoothing depend on **time** and **distance drawn**, not on how many samples there are. Three changes, all in `nextBrushWidth` and its constants:

1. **Speed is measured over a short window of time** (about 80 ms), not per sample. A decayed running total of distance divided by a decayed running total of time. A burst of events or one slow event no longer swings the speed.
2. **Pressure** is smoothed by time (an exponential average with a time constant), so it does not depend on how fast the pen reports.
3. **The width itself moves toward its target over a distance on screen** (about 30 screen px), not a fixed amount per sample. So the width always changes gradually along the line, however dense the samples are and at any zoom.

Nothing else changes: the same stroke data (`widths` per point), the same simplification, the same drawing, no new setting, no new storage, no new key. Strokes already drawn are not touched.

## 3. Files this task may change

- `js/app/02-stores.js`
- `js/app/13-render-and-strokes.js`
- `docs/PROJECT_OVERVIEW.md`

Do not change any other file. Do not change `docs/DESIGN_LANGUAGE.md` (no design value changes). Do not commit. Do not change `config.js`.

## 4. Changes

### 4.1 `js/app/02-stores.js` — comment

Find (occurs once):

```
// SPEED_BRUSH_SMOOTHING and PEN_PRESSURE_SMOOTHING (0 to 1) are how quickly the width follows the speed and the pressure; lower is smoother.
```

Replace with:

```
// Smoothing: the speed is measured over the last SPEED_BRUSH_WINDOW_MS of drawing, the pressure is averaged with a time constant of
// PEN_PRESSURE_WINDOW_MS, and the width moves toward its target over VARIABLE_BRUSH_WIDTH_LAG_CSS_PX of screen distance, so the line
// is equally smooth at any zoom and however many points the mouse reports. Higher numbers are smoother and slower to react.
```

### 4.2 `js/app/02-stores.js` — constants

Find (occurs once):

```
const SPEED_BRUSH_SMOOTHING = 0.2;
const PEN_PRESSURE_SMOOTHING = 0.3;
```

Replace with:

```
const SPEED_BRUSH_WINDOW_MS = 80;
const PEN_PRESSURE_WINDOW_MS = 40;
const VARIABLE_BRUSH_WIDTH_LAG_CSS_PX = 30;
```

### 4.3 `js/app/13-render-and-strokes.js` — state

Find (occurs once):

```
let brushSmoothedSpeed = 0;      // screen px per ms
let brushSmoothedPressure = 1;   // 0 to 1
let brushLastTimeMs = 0;
```

Replace with:

```
let brushSpeedDistance = 0;      // screen px, decayed total over the speed window
let brushSpeedTime = 0;          // ms, decayed total over the speed window
let brushSmoothedPressure = 1;   // 0 to 1
let brushSmoothedThickness = 1;  // 0 to 1, what the width has reached so far
let brushLastTimeMs = 0;
```

### 4.4 `js/app/13-render-and-strokes.js` — the width of the next point

Find (occurs once; this is the body of `nextBrushWidth` from the `force` line to its `return`):

```
  if (force) return previousWidth;
  let thickness = 1;
  if (brushSpeedOn) {
    brushSmoothedSpeed += (segmentCssPx / elapsedMs - brushSmoothedSpeed) * SPEED_BRUSH_SMOOTHING;
    const t = Math.min(1, Math.max(0, (brushSmoothedSpeed - SPEED_BRUSH_SLOW_CSS_PX_PER_MS) / (SPEED_BRUSH_FAST_CSS_PX_PER_MS - SPEED_BRUSH_SLOW_CSS_PX_PER_MS)));
    thickness *= 1 - t;
  }
  if (brushPressureOn && currentPenPressure !== null && currentPenPressure > 0) {
    brushSmoothedPressure += (Math.min(1, currentPenPressure) - brushSmoothedPressure) * PEN_PRESSURE_SMOOTHING;
    thickness *= brushSmoothedPressure;
  }
  const minWidth = variableBrushMinWidth(stroke.width);
  return Math.round((minWidth + (stroke.width - minWidth) * thickness) * 100) / 100;
```

Replace with:

```
  if (force) return previousWidth;
  let target = 1;
  if (brushSpeedOn) {
    // Speed over the last SPEED_BRUSH_WINDOW_MS: old distance and time fade out together, so one odd sample cannot swing it.
    const keep = Math.exp(-elapsedMs / SPEED_BRUSH_WINDOW_MS);
    brushSpeedDistance = brushSpeedDistance * keep + segmentCssPx;
    brushSpeedTime = brushSpeedTime * keep + elapsedMs;
    const speed = brushSpeedDistance / Math.max(1, brushSpeedTime);
    const t = Math.min(1, Math.max(0, (speed - SPEED_BRUSH_SLOW_CSS_PX_PER_MS) / (SPEED_BRUSH_FAST_CSS_PX_PER_MS - SPEED_BRUSH_SLOW_CSS_PX_PER_MS)));
    target *= 1 - t;
  }
  if (brushPressureOn && currentPenPressure !== null && currentPenPressure > 0) {
    brushSmoothedPressure += (Math.min(1, currentPenPressure) - brushSmoothedPressure) * (1 - Math.exp(-elapsedMs / PEN_PRESSURE_WINDOW_MS));
    target *= brushSmoothedPressure;
  }
  // The width follows its target over a distance on screen, not a step per sample.
  brushSmoothedThickness += (target - brushSmoothedThickness) * (1 - Math.exp(-segmentCssPx / VARIABLE_BRUSH_WIDTH_LAG_CSS_PX));
  const minWidth = variableBrushMinWidth(stroke.width);
  return Math.round((minWidth + (stroke.width - minWidth) * brushSmoothedThickness) * 100) / 100;
```

Also, in the same function, the line

```
  const elapsedMs = Math.max(1, now - brushLastTimeMs);
```

must become (find it; it occurs once):

```
  const elapsedMs = Math.max(0, now - brushLastTimeMs);
```

(Time can now be 0 between two events in the same millisecond; the code above divides only by `Math.max(1, brushSpeedTime)`.)

### 4.5 `js/app/13-render-and-strokes.js` — start of a stroke

Find (occurs once):

```
    brushSmoothedSpeed = 0;
    brushSmoothedPressure = (wantPressure && currentPenPressure > 0) ? Math.min(1, currentPenPressure) : 1;
    brushLastTimeMs = performance.now();
```

Replace with:

```
    // The speed starts as if from rest (the window holds only time, no distance), so a stroke starts at the full size.
    brushSpeedDistance = 0;
    brushSpeedTime = SPEED_BRUSH_WINDOW_MS;
    brushSmoothedPressure = (wantPressure && currentPenPressure > 0) ? Math.min(1, currentPenPressure) : 1;
    brushSmoothedThickness = brushSmoothedPressure;
    brushLastTimeMs = performance.now();
```

The next line of that block (`const minWidth = variableBrushMinWidth(brushSize);`) and the `currentStroke.widths = [...]` line stay as they are (they already use `brushSmoothedPressure`).

### 4.6 `docs/PROJECT_OVERVIEW.md`

Find (occurs once, inside the Settings → Brush bullet):

```
Speed and pressure are smoothed (`nextBrushWidth`, `js/app/13-render-and-strokes.js`); the numbers are the `SPEED_BRUSH_*`, `PEN_PRESSURE_SMOOTHING` and `VARIABLE_BRUSH_*` constants in `js/app/02-stores.js`.
```

Replace with:

```
Speed and pressure are smoothed by time and distance, not per point, so the line is equally smooth at any zoom (`nextBrushWidth`, `js/app/13-render-and-strokes.js`): the speed is measured over the last 80 ms, the pressure is averaged over about 40 ms, and the width moves toward its target over about 30 screen pixels of line; the numbers are the `SPEED_BRUSH_*`, `PEN_PRESSURE_WINDOW_MS` and `VARIABLE_BRUSH_*` constants in `js/app/02-stores.js`.
```

## 5. Do not

- Do not add a setting, a slider or a new storage field for smoothing.
- Do not change `finishStroke`, `simplifyCurrentStroke`, `fillTaperedSegment`, `drawIncrementalSegment`, the stroke store, or the stroke optimizer.
- Do not smooth the path (`coords`); only the width.
- Do not rename other constants. After the change, `SPEED_BRUSH_SMOOTHING`, `PEN_PRESSURE_SMOOTHING` and `brushSmoothedSpeed` must not appear anywhere in `js/` (search to confirm; the old plan file in `docs/implementation-plans/` may still mention them, leave it).
- Do not commit.

## 6. Checks Haiku can do

- `node --check js/app/02-stores.js` and `node --check js/app/13-render-and-strokes.js` pass.
- Search `js/` for `SPEED_BRUSH_SMOOTHING`, `PEN_PRESSURE_SMOOTHING`, `brushSmoothedSpeed`: no match. Search for `SPEED_BRUSH_WINDOW_MS`, `PEN_PRESSURE_WINDOW_MS`, `VARIABLE_BRUSH_WIDTH_LAG_CSS_PX`, `brushSpeedDistance`, `brushSpeedTime`, `brushSmoothedThickness`: each is defined once and used where this plan says.
- Every Find in section 4 matched exactly once. If one did not, stop and report instead of guessing.

## 7. Hand test (owner)

1. Settings → Brush → Speed brush on, brush size about 30. Zoom out to about 25% to 50% and draw slow and fast lines and curves: the edges are smooth, with no scalloped bumps and no small steps in width.
2. Draw a stroke that speeds up and slows down: the width swells and thins gradually. A quick flick still ends clearly thinner than a slow line (the thinnest is still a quarter of the brush size), and a slow line is still the full size.
3. Repeat at 100% and zoomed in (300%): equally smooth; the change in width happens over about the same length of line on screen.
4. A stroke starts at the full size, even when you start moving at once.
5. The stroke looks the same just before and just after you lift the mouse, and after a reload (Ctrl+F5).
6. Brush size 1: unchanged. Speed brush off: ordinary strokes, unchanged.
7. If you have a pen: Pen pressure on, light and hard pressure still give thin and thick lines, and changing pressure part-way along a stroke thickens it smoothly. A mouse with only Pen pressure on draws ordinary even strokes.
8. Both on together still multiply (fast and light is the thinnest).
9. Prompts still complete, HUD counts and the approximation percentage behave as before. No error in the console.

If the line now feels too slow to react, or still a little lumpy, the three numbers in `js/app/02-stores.js` are the knobs: `SPEED_BRUSH_WINDOW_MS` (80; higher is smoother), `VARIABLE_BRUSH_WIDTH_LAG_CSS_PX` (30; higher is smoother and the width changes over a longer stretch), `PEN_PRESSURE_WINDOW_MS` (40). Tell the planner what you see and the numbers get tuned.

## 8. Report back

Haiku reports: each change made (section and file), the result of `node --check` for both files, the search results from section 6, and anything that did not match or that it left undone. It does not commit.
