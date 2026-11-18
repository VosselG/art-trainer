# Art Trainer — Smoother strokes, and a "Thinnest line" slider

Follow-up to `ART_TRAINER_BRUSH_SETTLE_PLAN.md` (implemented). Two parts.

## 1. What the owner asked for

1. **Smoother strokes.** Use the stronger smoothing numbers to test by hand: settle path radius 4 to 10, settle width radius 30 to 80, speed window 80 to 150 ms, live width lag 30 to 60 px.
2. **A slider in Settings → Brush for how small the brush can get** (how thin the line gets when you draw fast or press lightly). The default is what the app does now: 25% of the brush size.

## 2. Files this task may change

- `js/app/02-stores.js`
- `js/practice/practice-preferences.js`
- `js/app/10-data-settings.js`
- `js/app/13-render-and-strokes.js`
- `docs/PROJECT_OVERVIEW.md`

Do not change any other file. In particular `docs/DESIGN_LANGUAGE.md` stays as it is (the slider is the existing mini slider; no design value changes). Do not commit. Do not change `config.js` or the version. Do not add a storage key. Do not add a reset row.

All five files use LF line endings, so the multi-line Find texts below match as written.

## 3. Design decisions (do not change)

- The setting is one whole number, `thinnestLine`, a **percent of the brush size**: 5 to 100, default **25**. It lives in the existing practice-preferences record (no new storage key), so Export all and Import all carry it with the existing validation.
- It is optional on load: saves and backups without it load as 25. Nothing about old saves or old backups changes.
- It applies to both Speed brush and Pen pressure (both use the same thinnest width). The 1 px floor stays: the thinnest width is `min(brushSize, max(1, brushSize × percent / 100))`.
- At 100% the line does not thin at all (an even width).
- It applies to strokes drawn after it is changed. Earlier strokes stay as they were. The slider is dimmed and does nothing while a stroke is being drawn (the same as the Tracing sliders).
- No reset row. No reset row touches it.
- The slider is `createMiniSlider` (design language section 11). No new CSS.

## 4. Changes

### 4.1 `js/app/02-stores.js`: the smoother numbers, and remove the fixed fraction

**(a)** Find (one line):

```js
const SPEED_BRUSH_WINDOW_MS = 80;
```

Replace with:

```js
const SPEED_BRUSH_WINDOW_MS = 150;
```

**(b)** Find:

```js
const VARIABLE_BRUSH_WIDTH_LAG_CSS_PX = 30;
```

Replace with:

```js
const VARIABLE_BRUSH_WIDTH_LAG_CSS_PX = 60;
```

**(c)** Find:

```js
const VARIABLE_BRUSH_SETTLE_PATH_CSS_PX = 4;
```

Replace with:

```js
const VARIABLE_BRUSH_SETTLE_PATH_CSS_PX = 10;
```

**(d)** Find:

```js
const VARIABLE_BRUSH_SETTLE_WIDTH_CSS_PX = 30;
```

Replace with:

```js
const VARIABLE_BRUSH_SETTLE_WIDTH_CSS_PX = 80;
```

**(e)** The fixed thinnest fraction is replaced by the setting. Find:

```js
const VARIABLE_BRUSH_MIN_FRACTION = 0.25;
const VARIABLE_BRUSH_WIDTH_TOLERANCE_FRACTION = 0.1;
```

Replace with:

```js
const VARIABLE_BRUSH_WIDTH_TOLERANCE_FRACTION = 0.1;
```

**(f)** The comment above it names the removed constant. Find:

```js
// VARIABLE_BRUSH_MIN_FRACTION of it (never below 1 px). WIDTH_TOLERANCE_FRACTION
```

Replace with:

```js
// the Settings → Brush "Thinnest line" setting of it (PracticePreferences.getThinnestLine, default 25%, never below 1 px). WIDTH_TOLERANCE_FRACTION
```

(`VARIABLE_BRUSH_MIN_FRACTION` is used only in `13-render-and-strokes.js` besides this file; 4.4 removes that use. After this task a search for `VARIABLE_BRUSH_MIN_FRACTION` in `js/` must find nothing.)

### 4.2 `js/practice/practice-preferences.js`: the stored field

All finds are single-line pieces; each is unique in the file.

**(a)** Constants. Find:

```js
  const MIN_BRUSH_SIZE = 1, MAX_BRUSH_SIZE = 100;
```

Replace with:

```js
  const MIN_BRUSH_SIZE = 1, MAX_BRUSH_SIZE = 100;
  const MIN_THINNEST_LINE = 5, MAX_THINNEST_LINE = 100, DEFAULT_THINNEST_LINE = 25;
```

**(b)** Default. Find:

```js
penPressure: false, brushSize: 1,
```

Replace with:

```js
penPressure: false, thinnestLine: DEFAULT_THINNEST_LINE, brushSize: 1,
```

**(c)** Validation (reject a bad value; a missing one is fine). Find:

```js
    if (value.penPressure !== undefined && typeof value.penPressure !== 'boolean') return null;
```

Replace with:

```js
    if (value.penPressure !== undefined && typeof value.penPressure !== 'boolean') return null;
    if (value.thinnestLine !== undefined && (!Number.isInteger(value.thinnestLine) || value.thinnestLine < MIN_THINNEST_LINE || value.thinnestLine > MAX_THINNEST_LINE)) return null;
```

**(d)** The cleaned record. Find:

```js
penPressure: value.penPressure === true, brushSize:
```

Replace with:

```js
penPressure: value.penPressure === true, thinnestLine: value.thinnestLine === undefined ? DEFAULTS.thinnestLine : value.thinnestLine, brushSize:
```

**(e)** Setter and getter. Find:

```js
    function getPenPressure() { return data.penPressure === true; }
```

Replace with:

```js
    function getPenPressure() { return data.penPressure === true; }
    function setThinnestLine(percent) {
      if (!Number.isInteger(percent) || percent < MIN_THINNEST_LINE || percent > MAX_THINNEST_LINE) return false;
      if (data.thinnestLine === percent) return true;
      const checked = validate({ ...data, thinnestLine: percent }); if (!checked) return false;
      data = checked; dirty = true; queue(); return true;
    }
    function getThinnestLine() { return Number.isInteger(data.thinnestLine) ? data.thinnestLine : DEFAULTS.thinnestLine; }
```

**(f)** The object `create` returns. Find:

```js
setPenPressure, getPenPressure, setBrushSize,
```

Replace with:

```js
setPenPressure, getPenPressure, setThinnestLine, getThinnestLine, setBrushSize,
```

**(g)** The module's exports (the Settings slider reads the bounds). Find:

```js
  return { STORAGE_KEY, VERSION, MAX_TRACE_WIDTH_CSS_PX, DEFAULTS: clone(DEFAULTS), validate, create };
```

Replace with:

```js
  return { STORAGE_KEY, VERSION, MAX_TRACE_WIDTH_CSS_PX, MIN_THINNEST_LINE, MAX_THINNEST_LINE, DEFAULTS: clone(DEFAULTS), validate, create };
```

### 4.3 `js/app/10-data-settings.js`: the slider in the Brush card

Find (it is the last line of the two checkboxes, inside the Brush card):

```js
  section.appendChild(pressureOption);
```

Replace with:

```js
  section.appendChild(pressureOption);
  const thinnestRow = createStatsElement('div', 'settings-slider-row');
  thinnestRow.appendChild(createStatsElement('span', 'settings-slider-label', 'Thinnest line'));
  thinnestRow.appendChild(createMiniSlider({
    label: 'Thinnest line',
    min: PracticePreferences.MIN_THINNEST_LINE, max: PracticePreferences.MAX_THINNEST_LINE, step: 1,
    value: practicePreferences ? practicePreferences.getThinnestLine() : PracticePreferences.DEFAULTS.thinnestLine,
    format: (n) => `${n}%`, disabled: !!isDrawing,
    onInput: (n) => { if (practicePreferences) practicePreferences.setThinnestLine(n); }
  }));
  section.appendChild(thinnestRow);
```

Notes: do not pass `dataKey` (the `data-trace-setting` attribute is for the Tracing sliders only). Do not call `refreshSettingsView()` from `onInput` (it would rebuild the slider under the pointer mid-drag; the Tracing sliders do not either). The preferences record is flushed when the Settings modal closes, as for the other settings.

### 4.4 `js/app/13-render-and-strokes.js`: read the setting

Find:

```js
  return Math.min(brushSize, Math.max(1, brushSize * VARIABLE_BRUSH_MIN_FRACTION));
```

Replace with:

```js
  const percent = typeof practicePreferences !== 'undefined' && practicePreferences ? practicePreferences.getThinnestLine() : 25;
  return Math.min(brushSize, Math.max(1, brushSize * percent / 100));
```

### 4.5 `docs/PROJECT_OVERVIEW.md`

Do each as its own Edit. Each Find is unique.

**(a)** The preferences record. Find the line:

```text
  penPressure: false,    // optional on load: saves and backups without it load as false (off)
```

Replace with:

```text
  penPressure: false,    // optional on load: saves and backups without it load as false (off)
  thinnestLine: 25,      // how thin a fast or light stroke gets, as a percent of the brush size (5 to 100); optional on load: saves and backups without it load as 25
```

**(b)** The methods list. Find `` `setBrushSize`, `getBrushSize` `` and replace with `` `setThinnestLine`, `getThinnestLine`, `setBrushSize`, `getBrushSize` ``.

**(c)** The reset note. Find `The brush size (`brushSize`) is not changed by any reset row either.` and replace with `The brush size (`brushSize`) is not changed by any reset row either. `thinnestLine` is not changed by any reset row either.`

**(d)** The Brush bullet (one long line; five Edits inside it):

1. Find `(`penPressure`). With Speed brush on,` → replace with `(`penPressure`). Under them is a mini slider, **Thinnest line** (`thinnestLine`, 5% to 100% of the brush size in whole numbers, default 25%), which sets how thin a line gets at its thinnest, for speed and pressure alike; it applies to strokes drawn after it is changed and is dimmed while a stroke is being drawn. With Speed brush on,`
2. Find `down to a quarter of it (never below 1 px) when fast.` → replace with `down to the Thinnest line setting (a quarter of it by default, never below 1 px) when fast.`
3. Find `light pressure a quarter of it);` → replace with `light pressure the Thinnest line setting);`
4. Find `the speed is measured over the last 80 ms, the pressure is averaged over about 40 ms, and the width moves toward its target over about 30 screen pixels of line;` → replace with `the speed is measured over the last 150 ms, the pressure is averaged over about 40 ms, and the width moves toward its target over about 60 screen pixels of line;`
5. Find `within about 30 screen pixels for the width and about 4 for the path` → replace with `within about 80 screen pixels for the width and about 10 for the path`

**(e)** The hand-test row "Speed brush and pen pressure" (one long line; four Edits inside it):

1. Find `Settings → Brush shows two checkboxes, both off by default (and after a fresh start or importing an old backup);` → replace with `Settings → Brush shows two checkboxes, both off by default, and a Thinnest line slider at 25% (all of them so after a fresh start or importing an old backup);`
2. Find `(about a quarter of the size)` → replace with `(the Thinnest line size, a quarter of the brush size at 25%)`
3. Find `Strokes drawn before turning a setting on stay as they were,` → replace with `Thinnest line: with brush size 30 and Speed brush on, a fast flick is about 18 wide at 60%, about 1.5 wide at 5% (never below 1 px) and an even line at 100%; the slider shows the value as a percent, cannot be moved while a stroke is being drawn, keeps its value after a reload (Ctrl+F5) and after Export all then Import all, is 25% after a fresh start or an old backup, and no reset row changes it. Strokes drawn before turning a setting on stay as they were,`
4. Find `(clean edges, flowing width, the start and end in the same place)` → replace with `(clean edges, flowing width, the start and end in the same place; a sharp corner comes out a little rounded, within about 10 screen pixels)`

## 5. What not to do

- Do not touch `docs/DESIGN_LANGUAGE.md`, `config.js`, any CSS, `index.html`, `stroke-optimizer.js` or any other file.
- Do not add a new storage key, a reset row, a checkbox or any other setting.
- Do not rename or remove `VARIABLE_BRUSH_SETTLE_*`, `SPEED_BRUSH_*` or `PEN_PRESSURE_WINDOW_MS` (only the four numbers in 4.1 change).
- Do not commit.

## 6. Hand test

1. Reload (Ctrl+F5). Settings → Brush: two checkboxes and, under them, a mini slider "Thinnest line" showing 25%. The slider looks like the Tracing sliders (same size, fill from the left, number inside).
2. Turn Speed brush on, brush size 30. At 25% a fast flick is about 8 wide (as before this task). Set the slider to 60%: a fast flick is about 18 wide. Set 5%: about 1.5 wide. Set 100%: no thinning, an even line. Set the brush size to 1: the line is 1 px at any setting.
3. Arrow keys, PageUp/PageDown, Home and End work on the slider; Home gives 5%, End gives 100%.
4. Press Ctrl+F5: the slider and the thinnest width come back as set. Export all, change the slider, Import all: the value is the one in the file. A fresh start (clear site data) or an old backup gives 25%.
5. Move the slider, close Settings, and draw: the new thinnest width is used at once for the next stroke. Strokes drawn before stay as they were.
6. Smoother: with Speed brush on, draw long slow curves and fast flicks at 100% zoom and zoomed out to 25%. The released line should be clearly smoother than before this task, with no stair-steps from the mouse, and the width should change gradually along the line. Draw a sharp corner (a "V") fast: it is rounded a little at the tip (this is expected with the larger path smoothing; report how much). The start and end of every stroke stay where you drew them.
7. Prompts still complete (a line or corner prompt traced with Speed brush on) and the HUD counts behave as before.
8. Console: no errors.

If the line is still not smooth enough, or the corners are rounded too much, the four numbers in 4.1 are the knobs: `VARIABLE_BRUSH_SETTLE_PATH_CSS_PX` (more smooth, rounder corners) and `VARIABLE_BRUSH_SETTLE_WIDTH_CSS_PX` (more gradual width).
