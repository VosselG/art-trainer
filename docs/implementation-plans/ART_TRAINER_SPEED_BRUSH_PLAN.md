# Art Trainer — speed brush and pen pressure (a line whose width varies)

## Goal

A new Settings card, **Brush**, with two checkboxes, both off by default:

1. **Speed brush: thinner the faster you draw.** A new stroke's width follows how fast the pointer moves. Slow (or just starting): the full **selected brush size** (the maximum). Fast: down to a fixed **minimum**, a quarter of the selected size (never below 1 px, never above the size). In between: smoothly in between. Works for mouse, pen and touch.
2. **Pen pressure: press harder for a thicker line.** With a pen, the width follows the pen's pressure: a full-pressure press gives the selected brush size, a light press gives the same minimum as above. It does nothing for a mouse or a finger (those draw as usual).

With both on, the two multiply: a slow, hard press is the full size; a fast, light press is the thinnest.

It changes only how a stroke is drawn. It never judges a stroke (see `docs/PROJECT_OVERVIEW.md` section 1: no feedback, no scores). Recognition, prompts and all stats read only the coordinates, so they do not change.

## Decisions (already made, do not change)

- **Names:** "Speed brush" and "Pen pressure". Card title `Brush`, group note `Visual only`. Texts: `Speed brush: thinner the faster you draw` and `Pen pressure: press harder for a thicker line (pen only)`.
- **Max = the selected brush size** (`brushSizeInput`, the number on the brush panel). The cursor ring keeps showing that size.
- **Min = a fixed fraction** of the selected size, in constants (no sliders; the owner wants it simple). The constants are in `js/app/02-stores.js` so the owner can tune the feel by editing numbers.
- **Pressure** comes from `PointerEvent.pressure` and only when `pointerType === 'pen'`. A reported pressure of 0 (some drivers) counts as "not available" and gives full width. Pressure maps straight (linear) from 0..1 to thinnest..full, lightly smoothed.
- **Data model:** a stroke gets an optional array `widths`, one number per point, same order as `coords` (`widths.length === coords.length / 2`). `stroke.width` stays the **maximum** (the selected size at the time), so the stroke's bounds, the spatial grid and culling need no change. A stroke without `widths` is drawn exactly as today.
- A stroke gets `widths` only when it will vary: speed brush on, or pen pressure on and the stroke started with a pen. So a mouse stroke with only Pen pressure on is an ordinary stroke. The setting is read when the stroke begins; turning a setting on or off does not change strokes already drawn.
- **Storage:** `widths` is written next to `coords` in the same chunk records (`StrokeStore.serializeStroke` / `normalizeV2Stroke`). No new storage key, no version bump. Old saves have no `widths` and load as before. A saved `widths` that is malformed is dropped and the stroke loads with one even width.
- **Preferences:** `speedBrush` and `penPressure` (booleans) in the practice-preferences record. Optional on load, default `false`. No reset row changes them.
- No new design value. No change to `docs/DESIGN_LANGUAGE.md`.

## Files you may change

- `js/practice/practice-preferences.js`
- `js/core/stroke-store.js`
- `js/core/stroke-optimizer.js`
- `js/app/02-stores.js`
- `js/app/12-stroke-capture.js`
- `js/app/13-render-and-strokes.js`
- `js/app/16-input-pointer.js`
- `js/app/10-data-settings.js`
- `docs/PROJECT_OVERVIEW.md`
- `docs/WORDING_GLOSSARY.md`

Do not change anything else. Do not commit. Do not change `config.js` (the version).

## Edits

Every "Find" text occurs exactly once in its file. Replace exactly that text. Where a Find is a whole line, keep the line's own line break unless it says otherwise.

### 1. `js/practice/practice-preferences.js`: the `speedBrush` and `penPressure` preferences

a. Find: `strokeRipple: false, panelsRecede: false, brushSize: 1,`
   Replace: `strokeRipple: false, panelsRecede: false, speedBrush: false, penPressure: false, brushSize: 1,`

b. Find:
```
    if (value.panelsRecede !== undefined && typeof value.panelsRecede !== 'boolean') return null;
```
   Replace:
```
    if (value.panelsRecede !== undefined && typeof value.panelsRecede !== 'boolean') return null;
    if (value.speedBrush !== undefined && typeof value.speedBrush !== 'boolean') return null;
    if (value.penPressure !== undefined && typeof value.penPressure !== 'boolean') return null;
```

c. Find: `panelsRecede: value.panelsRecede === true, brushSize:`
   Replace: `panelsRecede: value.panelsRecede === true, speedBrush: value.speedBrush === true, penPressure: value.penPressure === true, brushSize:`

d. Find:
```
    function getPanelsRecede() { return data.panelsRecede === true; }
```
   Replace:
```
    function getPanelsRecede() { return data.panelsRecede === true; }
    function setSpeedBrush(enabled) {
      if (typeof enabled !== 'boolean') return false;
      const checked = validate({ ...data, speedBrush: enabled }); if (!checked) return false;
      data = checked; dirty = true; queue(); return true;
    }
    function getSpeedBrush() { return data.speedBrush === true; }
    function setPenPressure(enabled) {
      if (typeof enabled !== 'boolean') return false;
      const checked = validate({ ...data, penPressure: enabled }); if (!checked) return false;
      data = checked; dirty = true; queue(); return true;
    }
    function getPenPressure() { return data.penPressure === true; }
```

e. Find: `setPanelsRecede, getPanelsRecede, setBrushSize,`
   Replace: `setPanelsRecede, getPanelsRecede, setSpeedBrush, getSpeedBrush, setPenPressure, getPenPressure, setBrushSize,`

### 2. `js/core/stroke-store.js`: carry `widths` through load and save

a. Add a validator right after `normalizeWidth`. Find:
```
  function normalizeColor(value) {
```
   Replace:
```
  // Optional per-point widths (speed brush, pen pressure): one number per point of `coords`, each above 0 and not above the stroke's `width`.
  // Anything else gives null, and the stroke is then drawn with one even width, as every older save is.
  function normalizeWidths(value, coords, maxWidth) {
    if (!Array.isArray(value) || !Array.isArray(coords) || value.length !== coords.length / 2) return null;
    const out = new Array(value.length);
    for (let i = 0; i < value.length; i++) {
      const w = value[i];
      if (!isFiniteNumber(w) || w <= 0 || w > maxWidth) return null;
      out[i] = w;
    }
    return out;
  }

  function normalizeColor(value) {
```

b. `runtimeStroke` takes the widths. Find:
```
  function runtimeStroke(width, color, coords, bounds) {
    const finalBounds = validBounds(bounds) ? bounds : computeVisualBounds(coords, width);
    if (!finalBounds) return null;
    return {
      width,
      color,
      coords,
      minX: finalBounds[0],
      minY: finalBounds[1],
      maxX: finalBounds[2],
      maxY: finalBounds[3]
    };
  }
```
   Replace:
```
  function runtimeStroke(width, color, coords, bounds, widths) {
    const finalBounds = validBounds(bounds) ? bounds : computeVisualBounds(coords, width);
    if (!finalBounds) return null;
    const stroke = {
      width,
      color,
      coords,
      minX: finalBounds[0],
      minY: finalBounds[1],
      maxX: finalBounds[2],
      maxY: finalBounds[3]
    };
    if (widths) stroke.widths = widths;
    return stroke;
  }
```

c. `normalizeV2Stroke` reads the widths. Find:
```
    return runtimeStroke(width, color, coords, bounds);
  }

  function normalizeLegacyStroke(raw) {
```
   Replace:
```
    return runtimeStroke(width, color, coords, bounds, normalizeWidths(raw.widths, coords, width));
  }

  function normalizeLegacyStroke(raw) {
```
   (The legacy loader keeps its own `runtimeStroke(width, color, coords, bounds)` call with four arguments. Do not touch it.)

d. `serializeStroke` writes the widths. Find:
```
    return {
      width: stroke.width,
      color: stroke.color,
      coords: stroke.coords,
      bounds
    };
  }
```
   Replace:
```
    const serialized = {
      width: stroke.width,
      color: stroke.color,
      coords: stroke.coords,
      bounds
    };
    const widths = normalizeWidths(stroke.widths, stroke.coords, stroke.width);
    if (widths) serialized.widths = widths;
    return serialized;
  }
```

Do not change `STORAGE_VERSION`, `computeVisualBounds` or `recomputeBounds`: the stroke's `width` is the maximum, so the visual bounds stay correct.

### 3. `js/core/stroke-optimizer.js`: a simplifier that keeps the widths

a. Add the new function after `simplifyRDPFlat`. Find:
```
  return {
    distanceSquared,
```
   Replace:
```
  // Same as simplifyRDPFlat, but for a stroke with one width per point. A point is also kept when the width a straight
  // run between its neighbours would give it (a straight ramp over the point index) is off by more than widthTolerance,
  // so the thick and thin parts of a stroke survive simplification. Returns { coords, widths }.
  function simplifyRDPFlatWithWidths(coords, widths, tolerance, widthTolerance) {
    if (!Array.isArray(coords) || coords.length % 2 !== 0 || !Array.isArray(widths) || widths.length !== coords.length / 2) {
      return { coords: Array.isArray(coords) ? coords.slice() : [], widths: Array.isArray(widths) ? widths.slice() : [] };
    }
    const pointCount = coords.length / 2;
    const tol = Math.max(0, Number(tolerance) || 0);
    const widthTol = Math.max(0, Number(widthTolerance) || 0);
    if (pointCount <= 2 || tol === 0 || widthTol === 0) return { coords: coords.slice(), widths: widths.slice() };

    const toleranceSquared = tol * tol;
    const widthToleranceSquared = widthTol * widthTol;
    const keep = new Uint8Array(pointCount);
    keep[0] = 1;
    keep[pointCount - 1] = 1;
    const stack = [[0, pointCount - 1]];

    while (stack.length > 0) {
      const [startIndex, endIndex] = stack.pop();
      const span = endIndex - startIndex;
      let farthestIndex = -1;
      let farthestScore = 1; // a score above 1 means the point is outside the position or the width tolerance
      for (let i = startIndex + 1; i < endIndex; i++) {
        const d2 = flatPointToSegmentDistanceSquared(coords, i, startIndex, endIndex);
        const t = (i - startIndex) / span;
        const dw = widths[i] - (widths[startIndex] + (widths[endIndex] - widths[startIndex]) * t);
        const score = Math.max(d2 / toleranceSquared, (dw * dw) / widthToleranceSquared);
        if (score > farthestScore) {
          farthestScore = score;
          farthestIndex = i;
        }
      }
      if (farthestIndex !== -1) {
        keep[farthestIndex] = 1;
        stack.push([startIndex, farthestIndex], [farthestIndex, endIndex]);
      }
    }

    const outCoords = [];
    const outWidths = [];
    for (let i = 0; i < pointCount; i++) {
      if (keep[i]) {
        outCoords.push(coords[i * 2], coords[i * 2 + 1]);
        outWidths.push(widths[i]);
      }
    }
    return { coords: outCoords, widths: outWidths };
  }

  return {
    distanceSquared,
```

b. Export it. Find:
```
    simplifyRDPFlat
  };
```
   Replace:
```
    simplifyRDPFlat,
    simplifyRDPFlatWithWidths
  };
```

### 4. `js/app/02-stores.js`: the feel constants

Find: `const RDP_MAX_WORLD_TOLERANCE = 0.5;`
Replace:
```
const RDP_MAX_WORLD_TOLERANCE = 0.5;

// Variable-width brush (Settings → Brush: Speed brush, Pen pressure). The widest line is the selected brush size; the thinnest is
// VARIABLE_BRUSH_MIN_FRACTION of it (never below 1 px). WIDTH_TOLERANCE_FRACTION is how far a point's width may be from a straight
// ramp, as a fraction of the brush size, before simplification keeps the point.
// Speed brush: speeds are in screen pixels per millisecond; at or below SLOW the line is full size, at or above FAST it is thinnest.
// SPEED_BRUSH_SMOOTHING and PEN_PRESSURE_SMOOTHING (0 to 1) are how quickly the width follows the speed and the pressure; lower is smoother.
const VARIABLE_BRUSH_MIN_FRACTION = 0.25;
const VARIABLE_BRUSH_WIDTH_TOLERANCE_FRACTION = 0.1;
const SPEED_BRUSH_SLOW_CSS_PX_PER_MS = 0.15;
const SPEED_BRUSH_FAST_CSS_PX_PER_MS = 2.0;
const SPEED_BRUSH_SMOOTHING = 0.2;
const PEN_PRESSURE_SMOOTHING = 0.3;
```

### 5. `js/app/12-stroke-capture.js`: simplify without losing the widths

Find:
```
  currentStroke.coords = StrokeOptimizer.simplifyRDPFlat(currentStroke.coords, toleranceWorld);
}
```
Replace:
```
  if (Array.isArray(currentStroke.widths) && currentStroke.widths.length === currentStroke.coords.length / 2) {
    const simplified = StrokeOptimizer.simplifyRDPFlatWithWidths(
      currentStroke.coords, currentStroke.widths, toleranceWorld, currentStroke.width * VARIABLE_BRUSH_WIDTH_TOLERANCE_FRACTION
    );
    currentStroke.coords = simplified.coords;
    currentStroke.widths = simplified.widths;
    return;
  }
  currentStroke.coords = StrokeOptimizer.simplifyRDPFlat(currentStroke.coords, toleranceWorld);
}
```

### 6. `js/app/13-render-and-strokes.js`: draw tapered strokes, and give new strokes their widths

a. A helper, and `drawStrokePath` handles `widths`. Find:
```
function drawStrokePath(targetCtx, stroke) {
  if (!stroke || !Array.isArray(stroke.coords) || stroke.coords.length < 4) return;
  const coords = stroke.coords;
  targetCtx.beginPath();
```
   Replace:
```
// One piece of a variable-width line: a round dot at each end (radius half the width there) and the quad joining them.
// The dots and the quad are filled separately so the winding of one can never cancel the other.
function fillTaperedSegment(targetCtx, x0, y0, w0, x1, y1, w1) {
  const r0 = w0 / 2;
  const r1 = w1 / 2;
  targetCtx.beginPath();
  targetCtx.arc(x0, y0, r0, 0, Math.PI * 2);
  targetCtx.moveTo(x1 + r1, y1);
  targetCtx.arc(x1, y1, r1, 0, Math.PI * 2);
  targetCtx.fill();
  const dx = x1 - x0;
  const dy = y1 - y0;
  const length = Math.sqrt(dx * dx + dy * dy);
  if (length <= 1e-9) return;
  const nx = -dy / length;
  const ny = dx / length;
  targetCtx.beginPath();
  targetCtx.moveTo(x0 + nx * r0, y0 + ny * r0);
  targetCtx.lineTo(x1 + nx * r1, y1 + ny * r1);
  targetCtx.lineTo(x1 - nx * r1, y1 - ny * r1);
  targetCtx.lineTo(x0 - nx * r0, y0 - ny * r0);
  targetCtx.closePath();
  targetCtx.fill();
}

function drawStrokePath(targetCtx, stroke) {
  if (!stroke || !Array.isArray(stroke.coords) || stroke.coords.length < 4) return;
  const coords = stroke.coords;
  if (Array.isArray(stroke.widths) && stroke.widths.length === coords.length / 2) {
    targetCtx.fillStyle = stroke.color;
    for (let i = 0; i + 3 < coords.length; i += 2) {
      fillTaperedSegment(targetCtx, coords[i], coords[i + 1], stroke.widths[i / 2], coords[i + 2], coords[i + 3], stroke.widths[i / 2 + 1]);
    }
    return;
  }
  targetCtx.beginPath();
```

b. The live segment can be tapered. Find:
```
function drawIncrementalSegment(stroke, startX, startY, endX, endY) {
```
   Replace:
```
function drawIncrementalSegment(stroke, startX, startY, endX, endY, startWidth, endWidth) {
```

   Then find:
```
  ctx.beginPath();
  ctx.lineWidth = stroke.width;
  ctx.strokeStyle = stroke.color;
  ctx.moveTo(startX, startY);
  ctx.lineTo(endX, endY);
  ctx.stroke();
  ctx.restore();
}
```
   Replace:
```
  if (Number.isFinite(startWidth) && Number.isFinite(endWidth)) {
    ctx.fillStyle = stroke.color;
    fillTaperedSegment(ctx, startX, startY, startWidth, endX, endY, endWidth);
    ctx.restore();
    return;
  }
  ctx.beginPath();
  ctx.lineWidth = stroke.width;
  ctx.strokeStyle = stroke.color;
  ctx.moveTo(startX, startY);
  ctx.lineTo(endX, endY);
  ctx.stroke();
  ctx.restore();
}
```

c. The brush state, and the width function. Find:
```
function beginStroke(clientX, clientY) {
```
   Replace:
```
// Variable-width brush state for the stroke being drawn.
// currentPenPressure is the pen's pressure (0 to 1) at the latest pen event while a stroke is being drawn, or null when the stroke is not a pen stroke;
// 16-input-pointer.js sets it, and finishStroke clears it.
let currentPenPressure = null;
let brushSpeedOn = false;
let brushPressureOn = false;
let brushSmoothedSpeed = 0;      // screen px per ms
let brushSmoothedPressure = 1;   // 0 to 1
let brushLastTimeMs = 0;

// The thinnest width of a variable-width line of this brush size.
function variableBrushMinWidth(brushSize) {
  return Math.min(brushSize, Math.max(1, brushSize * VARIABLE_BRUSH_MIN_FRACTION));
}

// The width of the next point of a variable-width stroke. `segmentCssPx` is the screen distance from the previous accepted point.
// The release point (force) keeps the width the line already had.
// thickness runs from 0 (thinnest) to 1 (the selected size); speed and pressure each lower it, and they multiply.
function nextBrushWidth(stroke, segmentCssPx, force) {
  const now = performance.now();
  const elapsedMs = Math.max(1, now - brushLastTimeMs);
  brushLastTimeMs = now;
  const previousWidth = stroke.widths[stroke.widths.length - 1];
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
}

function beginStroke(clientX, clientY) {
```

d. A new stroke gets `widths` when it will vary. Find:
```
  strokes.push(currentStroke);
  currentStrokeIndex = strokes.length - 1;
```
   Replace:
```
  const wantSpeed = typeof practicePreferences !== 'undefined' && !!practicePreferences && practicePreferences.getSpeedBrush();
  const wantPressure = typeof practicePreferences !== 'undefined' && !!practicePreferences && practicePreferences.getPenPressure() && currentPenPressure !== null;
  brushSpeedOn = wantSpeed;
  brushPressureOn = wantPressure;
  if (wantSpeed || wantPressure) {
    brushSmoothedSpeed = 0;
    brushSmoothedPressure = (wantPressure && currentPenPressure > 0) ? Math.min(1, currentPenPressure) : 1;
    brushLastTimeMs = performance.now();
    const minWidth = variableBrushMinWidth(brushSize);
    currentStroke.widths = [Math.round((minWidth + (brushSize - minWidth) * brushSmoothedPressure) * 100) / 100];
  }
  strokes.push(currentStroke);
  currentStrokeIndex = strokes.length - 1;
```

e. Each accepted point gets a width, and the live segment is tapered. Find:
```
  coords.push(point.x, point.y);
  recordAcceptedPracticePoint(point, clientX, clientY, force);
```
   Replace:
```
  coords.push(point.x, point.y);
  let segmentStartWidth;
  let segmentEndWidth;
  if (currentStroke.widths) {
    segmentStartWidth = currentStroke.widths[currentStroke.widths.length - 1];
    segmentEndWidth = nextBrushWidth(currentStroke, Math.sqrt(dx * dx + dy * dy) * scale, force);
    currentStroke.widths.push(segmentEndWidth);
  }
  recordAcceptedPracticePoint(point, clientX, clientY, force);
```

   Then find:
```
  drawIncrementalSegment(currentStroke, previousX, previousY, point.x, point.y);
```
   Replace:
```
  drawIncrementalSegment(currentStroke, previousX, previousY, point.x, point.y, segmentStartWidth, segmentEndWidth);
```

(`dx` and `dy` are the world-space differences already computed at the top of `appendStrokePoint`; `scale` is the global zoom, so the product is screen pixels. Do not change the bounds code in `appendStrokePoint`: `currentStroke.width` is the maximum, so the existing bounds are already large enough.)

f. `finishStroke` clears the pen pressure once the release point is in, so a later mouse or touch stroke never sees an old pen value. Find:
```
  const captureScale = activeRecognitionMeta ? activeRecognitionMeta.scale : scale;
```
   Replace:
```
  currentPenPressure = null;
  const captureScale = activeRecognitionMeta ? activeRecognitionMeta.scale : scale;
```

### 7. `js/app/16-input-pointer.js`: read the pen pressure

a. Find:
```
    beginStroke(e.clientX, e.clientY);
```
   Replace:
```
    currentPenPressure = e.pointerType === 'pen' ? e.pressure : null;
    beginStroke(e.clientX, e.clientY);
```

b. Find:
```
    appendStrokePoint(toWorld(e.clientX, e.clientY), false, e.clientX, e.clientY);
```
   Replace:
```
    currentPenPressure = e.pointerType === 'pen' ? e.pressure : null;
    appendStrokePoint(toWorld(e.clientX, e.clientY), false, e.clientX, e.clientY);
```

Do not read pressure in `pointerup` (the pen reports 0 at release). Touch strokes go through `15-input-touch.js`, which never sets the pressure, so a finger stroke is never a pressure stroke. Do not change `15-input-touch.js`.

### 8. `js/app/10-data-settings.js`: the Brush card

Find:
```
  container.appendChild(section);
  const resetGroup = createStatsElement('details', 'settings-reset-group');
```
Replace:
```
  container.appendChild(section);
  section = createStatsSection('Brush', 'Visual only');
  const speedOption = createStatsElement('label', 'settings-option-row');
  const speedToggle = createStatsElement('input', 'settings-option-checkbox');
  speedToggle.type = 'checkbox';
  speedToggle.checked = practicePreferences ? practicePreferences.getSpeedBrush() : false;
  speedToggle.addEventListener('change', () => {
    if (practicePreferences) practicePreferences.setSpeedBrush(!!speedToggle.checked);
    statsDrawerState.backupMessage = 'Brush preference updated. Storage status is shown above.';
    refreshSettingsView();
  });
  speedOption.appendChild(speedToggle);
  speedOption.appendChild(createStatsElement('span', '', 'Speed brush: thinner the faster you draw'));
  section.appendChild(speedOption);
  const pressureOption = createStatsElement('label', 'settings-option-row');
  const pressureToggle = createStatsElement('input', 'settings-option-checkbox');
  pressureToggle.type = 'checkbox';
  pressureToggle.checked = practicePreferences ? practicePreferences.getPenPressure() : false;
  pressureToggle.addEventListener('change', () => {
    if (practicePreferences) practicePreferences.setPenPressure(!!pressureToggle.checked);
    statsDrawerState.backupMessage = 'Brush preference updated. Storage status is shown above.';
    refreshSettingsView();
  });
  pressureOption.appendChild(pressureToggle);
  pressureOption.appendChild(createStatsElement('span', '', 'Pen pressure: press harder for a thicker line (pen only)'));
  section.appendChild(pressureOption);
  container.appendChild(section);
  const resetGroup = createStatsElement('details', 'settings-reset-group');
```

### 9. `docs/PROJECT_OVERVIEW.md`

a. Find: `Cards for Backups & restore, Tracing, Interface, Canvas and Reset data (expandable)`
   Replace: `Cards for Backups & restore, Tracing, Interface, Canvas, Brush and Reset data (expandable)`

b. Find: `Cards for Backups & restore, Tracing, Interface, Canvas and Reset data; no Adaptive`
   Replace: `Cards for Backups & restore, Tracing, Interface, Canvas, Brush and Reset data; no Adaptive`

c. Find (one whole line):
```
- **Settings → Canvas** (in the Settings modal; heading "Visual only") has the checkbox **Ripple when a prompt is completed** (off by default). It is stored in the practice-preferences record.
```
   Replace with that same line, then a new line:
```
- **Settings → Brush** (in the Settings modal; heading "Visual only") has two checkboxes, both off by default and both stored in the practice-preferences record: **Speed brush: thinner the faster you draw** (`speedBrush`) and **Pen pressure: press harder for a thicker line (pen only)** (`penPressure`). With Speed brush on, a new stroke's width follows the pointer speed: the selected brush size when slow, down to a quarter of it (never below 1 px) when fast. With Pen pressure on, a stroke drawn with a pen follows `PointerEvent.pressure` the same way (full pressure is the selected size, light pressure a quarter of it); a mouse or finger stroke ignores it, and a pressure of 0 counts as not available. With both on the two multiply. Speed and pressure are smoothed (`nextBrushWidth`, `js/app/13-render-and-strokes.js`); the numbers are the `SPEED_BRUSH_*`, `PEN_PRESSURE_SMOOTHING` and `VARIABLE_BRUSH_*` constants in `js/app/02-stores.js`. The stroke keeps an optional `widths` array, one number per point, saved next to `coords` in the same drawing chunks (no new key; old saves have none and load as before), kept through simplification (`StrokeOptimizer.simplifyRDPFlatWithWidths`) and drawn as joined round-ended pieces (`fillTaperedSegment`), also in Save as PNG. `stroke.width` stays the maximum, so bounds and culling are unchanged. The settings apply to strokes drawn after they are switched on; earlier strokes stay as they were. They change no recognition, prompt or statistic: those read only the coordinates.
```

d. Find: `  panelsRecede: false,   // optional on load: saves and backups without it load as false (off)`
   Replace with that line, then two new lines:
```
  speedBrush: false,     // optional on load: saves and backups without it load as false (off)
  penPressure: false,    // optional on load: saves and backups without it load as false (off)
```

e. Find: `` `setPanelsRecede`, `getPanelsRecede`, `setBrushSize` ``
   Replace: `` `setPanelsRecede`, `getPanelsRecede`, `setSpeedBrush`, `getSpeedBrush`, `setPenPressure`, `getPenPressure`, `setBrushSize` ``

f. Find: `` `panelsRecede` is not changed by any reset row either. ``
   Replace: `` `panelsRecede` is not changed by any reset row either. `speedBrush` and `penPressure` are not changed by any reset row either. ``

g. Find: `| Interface setting | off by default on a fresh start`
   Replace with a new hand-test row, a line break, then the original text:
```
| Speed brush and pen pressure (`13-render-and-strokes.js`, `16-input-pointer.js`, `stroke-store.js`, `stroke-optimizer.js`, Settings → Brush) | Settings → Brush shows two checkboxes, both off by default (and after a fresh start or importing an old backup); both off: strokes are drawn as always. Speed brush on, brush size 30: a slow stroke is about 30 wide, a fast flick is clearly thinner (about 8), a stroke that speeds up and slows down swells and thins smoothly with no steps and no gaps or holes in the line; a stroke that starts slow starts thick; the brush ring still shows the full selected size; brush size 1 looks the same on and off; mouse, pen and touch all work; zoomed in and zoomed out the feel is the same. Pen pressure on, with a pen: light pressure gives a thin line (about a quarter of the size), full pressure the full size, and pressing harder part-way along a stroke thickens it smoothly; with a mouse or a finger and only Pen pressure on, strokes are ordinary even-width strokes; a pen that reports no pressure (constant, or 0) must still draw a usable line, report what it does; both on: a fast light stroke is the thinnest and a slow hard one the thickest. Strokes drawn before turning a setting on stay as they were, and turning it off does not change strokes already drawn; the thick and thin parts look the same right after finishing a stroke and after a reload (Ctrl+F5); the drawing from an older save still loads; Save as PNG shows the tapered strokes; draw 50 or more long strokes with a setting on, then zoom and pan: it stays smooth; prompts still complete, the HUD counts and the approximation percentage behave as with it off; Export all then Import all keeps both choices; no reset row changes them; no error in the console. |
```

### 10. `docs/WORDING_GLOSSARY.md`

Find: `| Built-in rules, Presets |`
Replace with that, a line break, then:
```
| **Speed brush** | The Settings → Brush option: the line gets thinner the faster it is drawn, from the selected brush size down to a quarter of it | Velocity brush |
| **Pen pressure** | The Settings → Brush option: with a pen, the line gets thicker the harder you press, up to the selected brush size | Pressure brush |
```

## Do NOT

- Do not add a slider, a third toggle or any other setting. Two checkboxes only.
- Do not use pen tilt, pen buttons or any pointer property other than position, time, pointer type and `pressure`. Do not read pressure from a mouse or a finger.
- Do not change `coords`, the sampling (`SAMPLE_*`), the RDP tolerances, recognition, the corner or direction analysis, prompts, telemetry or any statistic.
- Do not change `STORAGE_VERSION`, the chunk format, the manifest, `js/core/stroke-persistence.js`, `js/core/data-backup.js` or `js/core/telemetry-codecs.js`. No new storage key.
- Do not change the brush panel, the brush cursor ring, `updateCursorSize` or `js/app/15-input-touch.js`.
- Do not add a reset row for either setting.
- Do not add scores, goals, thresholds or any feedback about the speed or the pressure.
- Do not change `docs/DESIGN_LANGUAGE.md` (no design value changed) or `config.js`.
- Do not commit.

## Hand test

The owner has no pen to hand today, so steps 6 to 8 wait until a pen is available. Steps 1 to 5 and 9 to 12 work with a mouse.

1. Settings → Brush: one card with two checkboxes, both unchecked. Other cards unchanged.
2. Check Speed brush. Brush size 30: draw slowly: about 30 wide. Draw a quick flick: clearly thinner, down to about 8. Draw a stroke that speeds up and slows down: the width swells and thins smoothly, no steps, no holes or gaps in the line, no dark seams.
3. A stroke that starts slowly starts at full width. The ring cursor still shows the selected size.
4. Brush size 1 and 4: size 1 looks the same as with it off; size 4 thins to about 1.
5. Draw a stroke, release, and look at it: the thick and thin parts are as they were while drawing. Reload (Ctrl+F5): same. Save as PNG: same.
6. (Pen) Uncheck Speed brush, check Pen pressure. A light press gives a thin line, full pressure the full size; pressing harder part-way thickens smoothly; the start of a stroke is not strangely thin or thick for long.
7. (Pen) Both checked: a fast light stroke is the thinnest, a slow hard one the thickest.
8. (Pen) If the pen reports no pressure (the line is always half width, or does not draw), tell me exactly what you saw.
9. Mouse with only Pen pressure checked: strokes are ordinary even-width strokes.
10. Uncheck both: new strokes are even width again; strokes drawn with a setting on keep their shape. An older saved drawing (made before this change) still loads.
11. Touch if you have it, and zoom in to 800% and out to 30% and draw: the speed feel is the same.
12. Draw 50 or more long strokes with Speed brush on, then zoom and pan: it stays smooth. Prompts: complete a few Line or Mixed prompts with it on; the HUD counts and the approximation percentage behave as usual. Settings → Export all, change a setting, Import all: the settings are the ones in the file; a backup from before this change imports and shows both off. No error in the console at any point.

## Report back

- Whether all find texts matched exactly once.
- Whether anything feels slow with many strokes (point counts or redraw time), and anything about the thin or thick parts that looks wrong (holes, seams, steps after finishing a stroke).
- Anything you did that this plan did not say.
