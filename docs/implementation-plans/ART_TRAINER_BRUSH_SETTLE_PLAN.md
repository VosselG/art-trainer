# Art Trainer — Settle variable-width strokes after release

Follow-up to `ART_TRAINER_BRUSH_SMOOTHING_PLAN.md` (already implemented: the width is smoothed while you draw, and it is not smooth enough).

## 1. What the owner asked for

Do not rely on smoothing while drawing. Draw the stroke as it comes, then smooth it after, and let it happen progressively. Agreed with the owner:

- **When:** on release, the line you drew eases into its smooth shape over about a quarter of a second (ease-out quart, the app's curve).
- **What:** both the **width** and the **path** of speed-brush and pen-pressure strokes. Ordinary strokes are never touched.

## 2. How it works

1. While drawing nothing changes (the live smoothing from the last task stays as it is).
2. In `finishStroke`, after recognition has been given the line exactly as drawn (and the practice, corner and direction numbers come from separate data that this does not touch), the dense line is smoothed by a new pure function, `StrokeOptimizer.smoothVariableStroke`. Each point becomes a weighted average of the points within a radius along the line (nearer points count more). The path uses a small radius (about 4 screen px each side, enough to remove the pixel jitter and not enough to round a corner), the width a big one (about 30 screen px each side). The radius shrinks to nothing toward each end, so the first and last point never move (a prompt's start dot stays where it was drawn).
3. The smooth line is then simplified as before and saved as the stroke. So the **saved stroke is final at once**: autosave, Save as PNG, bounds and the spatial grid all see the final line.
4. Only the screen shows the blend: for 250 ms, the stroke is drawn as a mix between the line as drawn and the smooth line (`startStrokeSettle`), one full redraw per animation frame. `drawStrokePath` swaps in the blended copy for that one stroke when drawing to the screen (not to a PNG). A new stroke, a pan, a zoom, Clear Canvas or a data operation stops the settle and the saved line is drawn.

## 3. Files this task may change

- `js/app/02-stores.js`
- `js/core/stroke-optimizer.js`
- `js/app/13-render-and-strokes.js`
- `docs/DESIGN_LANGUAGE.md` (one new Exceptions bullet: new motion drawn by JavaScript)
- `docs/PROJECT_OVERVIEW.md`

Do not change any other file. Do not commit. Do not add a setting, storage field or key.

## 4. Changes

### 4.1 `js/app/02-stores.js` — constants

Find (occurs once):

```
const VARIABLE_BRUSH_WIDTH_LAG_CSS_PX = 30;
```

Replace with:

```
const VARIABLE_BRUSH_WIDTH_LAG_CSS_PX = 30;
// Settling after release: the finished stroke is smoothed (each point is averaged with the line within SETTLE_PATH_CSS_PX for the path and
// SETTLE_WIDTH_CSS_PX for the width, each side, in screen pixels) and the screen eases from the line as drawn to the smooth one over
// SETTLE_MS. With more than SETTLE_MAX_STROKES strokes on the canvas the line is simply replaced, because every frame is a full redraw.
const VARIABLE_BRUSH_SETTLE_PATH_CSS_PX = 4;
const VARIABLE_BRUSH_SETTLE_WIDTH_CSS_PX = 30;
const VARIABLE_BRUSH_SETTLE_MS = 250;
const VARIABLE_BRUSH_SETTLE_MAX_STROKES = 1500;
```

### 4.2 `js/core/stroke-optimizer.js` — the smoothing function

Find (occurs once):

```
  return {
    distanceSquared,
```

Replace with:

```
  // Evens out a variable-width stroke (one width per point) after it is drawn. Each point becomes a weighted average of the points within
  // a radius along the line (triangular weights, nearer points count more): the path over pathRadius, the widths over widthRadius (both
  // in world units). The radius shrinks to 0 toward each end, so the first and last point do not move. Returns new arrays
  // { coords, widths }; the inputs are not changed and the number of points stays the same.
  function smoothVariableStroke(coords, widths, pathRadius, widthRadius) {
    if (!Array.isArray(coords) || coords.length % 2 !== 0 || !Array.isArray(widths) || widths.length !== coords.length / 2) {
      return { coords: Array.isArray(coords) ? coords.slice() : [], widths: Array.isArray(widths) ? widths.slice() : [] };
    }
    const n = coords.length / 2;
    const outCoords = coords.slice();
    const outWidths = widths.slice();
    if (n < 3) return { coords: outCoords, widths: outWidths };
    const pr = Math.max(0, Number(pathRadius) || 0);
    const wr = Math.max(0, Number(widthRadius) || 0);
    const along = new Float64Array(n);
    for (let i = 1; i < n; i++) {
      along[i] = along[i - 1] + Math.hypot(coords[i * 2] - coords[i * 2 - 2], coords[i * 2 + 1] - coords[i * 2 - 1]);
    }
    const total = along[n - 1];
    for (let i = 1; i < n - 1; i++) {
      const edge = Math.min(along[i], total - along[i]);
      const rp = Math.min(pr, edge);
      if (rp > 0) {
        let sx = 0;
        let sy = 0;
        let sw = 0;
        for (let j = i; j >= 0 && along[i] - along[j] < rp; j--) {
          const w = 1 - (along[i] - along[j]) / rp;
          sx += coords[j * 2] * w;
          sy += coords[j * 2 + 1] * w;
          sw += w;
        }
        for (let j = i + 1; j < n && along[j] - along[i] < rp; j++) {
          const w = 1 - (along[j] - along[i]) / rp;
          sx += coords[j * 2] * w;
          sy += coords[j * 2 + 1] * w;
          sw += w;
        }
        outCoords[i * 2] = sx / sw;
        outCoords[i * 2 + 1] = sy / sw;
      }
      const rw = Math.min(wr, edge);
      if (rw > 0) {
        let sv = 0;
        let sw = 0;
        for (let j = i; j >= 0 && along[i] - along[j] < rw; j--) {
          const w = 1 - (along[i] - along[j]) / rw;
          sv += widths[j] * w;
          sw += w;
        }
        for (let j = i + 1; j < n && along[j] - along[i] < rw; j++) {
          const w = 1 - (along[j] - along[i]) / rw;
          sv += widths[j] * w;
          sw += w;
        }
        outWidths[i] = Math.round((sv / sw) * 100) / 100;
      }
    }
    return { coords: outCoords, widths: outWidths };
  }

  return {
    distanceSquared,
```

### 4.3 `js/core/stroke-optimizer.js` — export it

Find (occurs once):

```
    simplifyRDPFlatWithWidths
  };
```

Replace with:

```
    simplifyRDPFlatWithWidths,
    smoothVariableStroke
  };
```

### 4.4 `js/app/13-render-and-strokes.js` — the settle, and drawing the blend

Find (occurs once):

```
function drawStrokePath(targetCtx, stroke) {
  if (!stroke || !Array.isArray(stroke.coords) || stroke.coords.length < 4) return;
```

Replace with:

```
// A finished speed or pressure stroke settles: for VARIABLE_BRUSH_SETTLE_MS the screen shows a blend from the line as it was drawn to the
// smooth line that was saved, on the app's ease-out quart curve (`zoomEase`, js/app/17-view-controls.js, the same curve as the zoom reset).
// Only the screen changes: the saved stroke is already final, so Save as PNG, autosave and the spatial grid never see the blend.
let strokeSettle = null; // { stroke, index, from, to, view, startMs, frame } while a stroke is settling

function startStrokeSettle(stroke, index, from, to) {
  endStrokeSettle(false);
  // Every frame is a full redraw, so a very full canvas just shows the saved line.
  if (strokes.length > VARIABLE_BRUSH_SETTLE_MAX_STROKES) {
    scheduleFullRedraw();
    return;
  }
  strokeSettle = {
    stroke,
    index,
    from,
    to,
    view: { ...stroke, coords: from.coords.slice(), widths: from.widths.slice() },
    startMs: performance.now(),
    frame: null
  };
  strokeSettle.frame = requestAnimationFrame(strokeSettleStep);
}

// Stops a settle; with redraw on, the saved line is drawn at once (on the next frame).
function endStrokeSettle(redraw) {
  if (!strokeSettle) return;
  if (strokeSettle.frame !== null) cancelAnimationFrame(strokeSettle.frame);
  strokeSettle = null;
  if (redraw) scheduleFullRedraw();
}

function strokeSettleStep(now) {
  const s = strokeSettle;
  if (!s) return;
  s.frame = null;
  // Anything else going on (a new stroke, a pan or zoom, a data operation, Clear Canvas): stop, and let the saved line be drawn.
  if (strokes[s.index] !== s.stroke || isDrawing || isPanning || dataOperationInProgress || cameraPreviewActive || !cameraStatesMatch() || !canvasViewIsValid) {
    endStrokeSettle(true);
    return;
  }
  const t = Math.min(1, Math.max(0, (now - s.startMs) / VARIABLE_BRUSH_SETTLE_MS));
  if (t >= 1) {
    strokeSettle = null;
    renderFullScene();
    return;
  }
  const e = zoomEase(t);
  for (let i = 0; i < s.from.coords.length; i++) s.view.coords[i] = s.from.coords[i] + (s.to.coords[i] - s.from.coords[i]) * e;
  for (let i = 0; i < s.from.widths.length; i++) s.view.widths[i] = s.from.widths[i] + (s.to.widths[i] - s.from.widths[i]) * e;
  renderFullScene();
  s.frame = requestAnimationFrame(strokeSettleStep);
}

function drawStrokePath(targetCtx, stroke) {
  if (strokeSettle && stroke === strokeSettle.stroke && targetCtx === ctx) stroke = strokeSettle.view;
  if (!stroke || !Array.isArray(stroke.coords) || stroke.coords.length < 4) return;
```

### 4.5 `js/app/13-render-and-strokes.js` — a new stroke ends a settle

Find (occurs once):

```
  if (isDrawing || isPanning) return;

  // Never paint incrementally into a temporarily transformed bitmap.
```

Replace with:

```
  if (isDrawing || isPanning) return;
  endStrokeSettle(true);

  // Never paint incrementally into a temporarily transformed bitmap.
```

### 4.6 `js/app/13-render-and-strokes.js` — smooth on finish

Find (occurs once):

```
  simplifyCurrentStroke(captureScale);
  // <=2-point strokes do not need simplification, but still need exact final bounds.
```

Replace with:

```
  // A speed or pressure stroke settles after release: smooth the dense line you drew (recognition above has already read it as drawn), then
  // simplify the smooth line. The line as drawn stays on screen and eases into the smooth one (startStrokeSettle, below).
  const settleStroke = currentStroke;
  const settleIndex = currentStrokeIndex;
  let settleFrom = null;
  let settleTo = null;
  if (Array.isArray(currentStroke.widths) && currentStroke.widths.length === currentStroke.coords.length / 2 && currentStroke.coords.length >= 8) {
    const settleScale = Number.isFinite(captureScale) && captureScale > 1e-9 ? captureScale : 1;
    settleFrom = { coords: currentStroke.coords, widths: currentStroke.widths };
    settleTo = StrokeOptimizer.smoothVariableStroke(
      currentStroke.coords, currentStroke.widths,
      VARIABLE_BRUSH_SETTLE_PATH_CSS_PX / settleScale, VARIABLE_BRUSH_SETTLE_WIDTH_CSS_PX / settleScale
    );
    currentStroke.coords = settleTo.coords;
    currentStroke.widths = settleTo.widths;
  }
  simplifyCurrentStroke(captureScale);
  // <=2-point strokes do not need simplification, but still need exact final bounds.
```

### 4.7 `js/app/13-render-and-strokes.js` — start the settle at the end of `finishStroke`

Find (occurs once):

```
  isDrawing = false;
  document.body.classList.remove('is-drawing');
  scheduleAutosaveAfterCompletedStroke();
}
```

Replace with:

```
  isDrawing = false;
  document.body.classList.remove('is-drawing');
  if (settleFrom && settleTo) startStrokeSettle(settleStroke, settleIndex, settleFrom, settleTo);
  scheduleAutosaveAfterCompletedStroke();
}
```

### 4.8 `docs/DESIGN_LANGUAGE.md` — Exceptions

Find (occurs once):

```
If the easing variable changes, change it there too.
```

Replace with:

```
If the easing variable changes, change it there too.
- **Stroke settle:** after a speed-brush or pen-pressure stroke is released, the screen eases from the line as drawn to its smoothed line (`startStrokeSettle`, `js/app/13-render-and-strokes.js`) over 250 ms (`VARIABLE_BRUSH_SETTLE_MS`, `js/app/02-stores.js`). It is drawn by JavaScript on the canvas and uses `zoomEase` (the numbers of `--ease-out-quart`), so the note above applies to it too.
```

### 4.9 `docs/PROJECT_OVERVIEW.md` — the Brush bullet

Find (occurs once):

```
the numbers are the `SPEED_BRUSH_*`, `PEN_PRESSURE_WINDOW_MS` and `VARIABLE_BRUSH_*` constants in `js/app/02-stores.js`.
```

Replace with:

```
the numbers are the `SPEED_BRUSH_*`, `PEN_PRESSURE_WINDOW_MS` and `VARIABLE_BRUSH_*` constants in `js/app/02-stores.js`. A finished stroke then settles: while you draw, the line stays as you draw it, and on release a smoothing pass (`StrokeOptimizer.smoothVariableStroke`, `js/core/stroke-optimizer.js`, called from `finishStroke`) averages each point with the line within about 30 screen pixels for the width and about 4 for the path, the first and last point never moving, and the screen eases from the drawn line to the smooth one over 250 ms (`startStrokeSettle`, `js/app/13-render-and-strokes.js`; the `VARIABLE_BRUSH_SETTLE_*` constants). The smooth line is what is saved. Recognition, prompts and statistics have already read the line as you drew it. A new stroke, a pan, a zoom or Clear Canvas ends the settle at once, and with more than 1500 strokes on the canvas the line is simply replaced with no easing.
```

### 4.10 `docs/PROJECT_OVERVIEW.md` — the hand-test row

Find (occurs once):

```
the thick and thin parts look the same right after finishing a stroke and after a reload (Ctrl+F5);
```

Replace with:

```
when you lift the mouse the stroke eases into its smooth shape over about a quarter of a second (clean edges, flowing width, the start and end in the same place), looks the same after that and after a reload (Ctrl+F5), and a new stroke started during the settle begins normally;
```

## 5. Do not

- Do not add a setting, a slider or a storage field.
- Do not change recognition, prompts, statistics, practice capture, `simplifyCurrentStroke`, `simplifyRDPFlatWithWidths`, the stroke store, persistence, or the live width code (`nextBrushWidth`).
- Do not smooth strokes that have no `widths`.
- Do not change any other CSS or HTML.
- Do not commit.

## 6. Checks Haiku can do

- Every Find in section 4 matched exactly once. If one did not, stop and report instead of guessing.
- `node --check js/core/stroke-optimizer.js` and `node --check js/app/02-stores.js` and `node --check js/app/13-render-and-strokes.js` pass.
- Search `js/` for `smoothVariableStroke` (defined once in `stroke-optimizer.js`, exported there, used once in `13-render-and-strokes.js`), `startStrokeSettle` (defined once, called once), `endStrokeSettle` (defined once, called from `beginStroke` and inside the settle code), `VARIABLE_BRUSH_SETTLE_` (four constants defined once in `02-stores.js`, used in `13-render-and-strokes.js`).
- In a Node one-liner, require `js/core/stroke-optimizer.js` and run `smoothVariableStroke` on a short jittery stroke (for example 300 points half a unit apart with alternating width 9 and 12): the first and last coordinates and widths come back unchanged, the arrays have the same length, and the widths stay between 9 and 12.

## 7. Hand test (owner)

1. Settings → Brush → Speed brush on, brush size about 30. Draw a few strokes, slow and fast, straight and curved, zoomed out (25% to 50%) and at 100%: as you draw the line looks as before; when you lift, it eases into a smooth shape over about a quarter of a second. Edges are clean and the width flows with no bumps or steps.
2. The start and end of the stroke do not move. With a prompt and Trace on, draw from the start dot: the stroke still completes as before, and a corner is not visibly rounded (at most about 1 px).
3. A quick flick still ends clearly thinner than a slow line; a slow line is still the full size.
4. Lift and start the next stroke at once (within the quarter second): nothing flickers, the new stroke draws normally and the first one is already smooth.
5. Pan, zoom with the wheel, or Clear Canvas during the settle: nothing breaks, the stroke just appears smooth.
6. Reload (Ctrl+F5): the stroke looks the same as after it settled. Save as PNG: it shows the smooth stroke.
7. Speed brush off and Pen pressure off: ordinary strokes, nothing eases, nothing changes.
8. Pen pressure with a pen (if you have one): the stroke settles the same way.
9. Draw about 20 settled strokes in a row on a busy canvas: no lag or stutter beyond the quarter second after each lift. Tell the planner if there is.
10. No error in the console. Prompts, HUD counts and the approximation percentage behave as before.

Knobs, if it needs tuning (all in `js/app/02-stores.js`): `VARIABLE_BRUSH_SETTLE_WIDTH_CSS_PX` (30; higher is smoother), `VARIABLE_BRUSH_SETTLE_PATH_CSS_PX` (4; higher smooths the path more and rounds corners more), `VARIABLE_BRUSH_SETTLE_MS` (250).

## 8. Report back

Haiku reports: each change made (section and file), the three `node --check` results, the search results and the Node check from section 6, and anything that did not match or that it left undone. It does not commit.
