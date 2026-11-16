# Art Trainer — zoom readout reset button, one Stats button, bigger and dimmer rail labels, brush size saved

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added to the repo. No new files. Four small changes (A, B, C, E), then the docs (D, which also covers E). Part E also touches `js/practice/practice-preferences.js` and `js/app/13-render-and-strokes.js`.

## Why (user)

"Make it so clicking this [the zoom readout] resets it back to 100%, then clicking it again resets it back to the percent the user was at before they clicked it. Use the ease out [curve] that is in the design language for the zoom in/out when the button is clicked." "No need to have 2 buttons send us to the stats modal. Remove the current ones (history, help, relationships) and replace them with a single 'stats' using an appropriate icon." "Make the section titles [the rail group labels SHAPES, PRACTICE, HELP] 2x bigger and dim their opacity by 2x."

Later addition (Part E): "If I do Ctrl+F5, it resets the brush size, it doesn't save my currently selected brush size. Fix it."

## Decisions (planner)

1. **Curve.** The user said "quint"; the design language uses **ease-out quart**, `cubic-bezier(0.25, 1, 0.5, 1)` (`docs/DESIGN_LANGUAGE.md` section 6). Use quart. (The prompt hand-over uses quint, but that is its own exception.) A JS animation cannot read a CSS easing, so the same four numbers are written once in JS.
2. **Duration 400ms**, the design language's "panel changes" duration. The zoom moves in log space (so 25% to 100% feels like 100% to 400%), around the **centre of the window**.
3. **Toggle.** Click when not at 100%: remember the current zoom, go to 100%. Click when at 100% and a zoom is remembered: go back to the remembered zoom. Click at 100% with nothing remembered: nothing. A click while the zoom is still moving turns it round (remembered zoom is kept). Only the **zoom** is restored, not the pan position (the view stays centred on the window centre).
4. **Anything else that changes the zoom** (wheel, keys, a stroke starting) stops the animation where it is and forgets the remembered zoom.
5. **The Stats button opens History** (the first PRACTICE view). Every other view stays reachable from the rail inside the modal, and Shortcuts also stays on the `?` key. The stats modal's own rail is not changed.
6. **Rail labels:** `calc(var(--font-xs) * 2)` (20px) and `calc(var(--opacity-faint) / 2)` (0.2). No new CSS variable (the design language asks to ask before adding one); the 0.2 is derived from the existing level.
7. The zoom readout becomes a real `<button>`. It keeps its look; it only gets a hover tint (a gradient laid over the dark fill, as on the rotation reset), a pointer cursor and a focus ring. Panels do not move on press.

## Facts (verified 2026-11-15; if any is false, stop and report)

1. `index.html` line 56: `  <div id="zoom-indicator" class="zoom-indicator ui-element" title="Zoom level">100%</div>`. Lines 112 to 118 are `.hud-utility-strip` with five `.hud-utility-button` buttons in this order: `utility-randomizer` (113), `utility-relationships` (114), `utility-history` (115), `utility-settings` (116), `utility-shortcuts` (117). Every one has an inline 18px SVG `viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"`.
2. `css/hud.css`: `.hud-utility-strip` has `grid-template-columns: repeat(5, 1fr);` (line 25). `.zoom-indicator { … pointer-events: none; z-index: 100; }` is at lines 172 to 187 and `.zoom-indicator[hidden] { display: none; }` is line 188.
3. `js/app/17-view-controls.js` lines 11 to 17 are exactly:
   ```js
   const zoomIndicator = document.getElementById('zoom-indicator');
   if (zoomIndicator) zoomIndicator.hidden = !DISPLAY_CONFIG.showZoomIndicator;

   function updateZoomReadout() {
     if (!zoomIndicator) return;
     zoomIndicator.textContent = `${Math.round(scale * 100)}%`;
   }
   ```
   `rotationResetButton?.addEventListener('click', resetRotation);` is at line 48.
4. `zoomByFactorAt(zoomFactor, zoomX, zoomY)` is in `js/app/14-glide-and-pan.js` (line 276). It clamps with `ViewZoom.clampScale`, returns without doing anything when the clamped scale equals the old one, sets `scale`, calls `updateZoomReadout()`, `saveViewNow()` and `updateCursorSize()`, then requests a camera preview. It is the function the wheel and the zoom keys use. Globals `scale`, `isDrawing`, `isPanning` and `dataOperationInProgress` exist and are readable from `17-view-controls.js` (`resetRotation` already reads the last three).
5. `js/app/11-stats-drawer.js`: line 43 is `for (const [id, mode] of [['utility-history','history'],['utility-relationships','relationships'],['utility-shortcuts','shortcuts']]) {` (the loop is lines 43 to 50); lines 187 to 189 are the three `getElementById('utility-history' | 'utility-relationships' | 'utility-shortcuts')?.addEventListener('click', …)` lines; `renderShortcutsView` has the row `['Zoom', 'Wheel / [ ] / - +'],` in "Move around". `openUtilityStatsDrawer` accepts `history`, `relationships`, `shortcuts`, `rules`.
6. `css/stats-modal.css` line 63 is `.stats-rail-label { padding: 0 8px 6px; font-family: var(--font-title); font-size: var(--font-xs); font-weight: 400; letter-spacing: 0.1em; text-transform: uppercase; opacity: var(--opacity-faint); }` (spacing may differ; the properties are these). Line 77 hides the labels at narrow widths; do not touch that.
7. Nothing else in `js/` or `css/` reads the ids `utility-history`, `utility-relationships` or `utility-shortcuts` (check with `rg "utility-(history|relationships|shortcuts)" js css index.html`: only the places named in this plan).
8. `zoomIndicator` is also looked up by id in `js/app/13-render-and-strokes.js` (line 592, the receding-panel list). That code is not changed.

## A. Zoom readout reset button

### A1. `index.html` — line 56

Replace the whole line with:

```html
  <button id="zoom-indicator" class="zoom-indicator ui-element" type="button" title="Reset zoom to 100%" aria-label="Reset zoom to 100%">100%</button>
```

### A2. `css/hud.css` — `.zoom-indicator` rule (lines 172 to 188)

Inside the `.zoom-indicator { … }` rule:
- add these lines after `position: absolute;`: `appearance: none;`, `margin: 0;`, `font-family: inherit;`, `line-height: inherit;`, `cursor: pointer;`
- change `pointer-events: none;` to `pointer-events: auto;`

Then, directly after the `.zoom-indicator[hidden] { display: none; }` line, add:

```css
.zoom-indicator:hover { background-image: linear-gradient(var(--surface-2), var(--surface-2)); }
.zoom-indicator:focus-visible { outline: 1px solid var(--text-color); outline-offset: 1px; }
```

Do not add a transform, a `:active` rule, a new colour, or a new transition. The receding rules further down (lines 243 and 246) stay as they are.

### A3. `js/app/17-view-controls.js` — lines 11 to 17

Replace the exact block in Fact 3 with:

```js
const zoomIndicator = document.getElementById('zoom-indicator');
if (zoomIndicator) zoomIndicator.hidden = !DISPLAY_CONFIG.showZoomIndicator;

// Zoom readout button: a click zooms to 100%, the next click zooms back to the zoom that was set before.
// The zoom moves over ZOOM_RESET_MS on the app's ease-out quart curve, cubic-bezier(0.25, 1, 0.5, 1) (docs/DESIGN_LANGUAGE.md, section 6),
// around the centre of the window. Only the zoom is restored, not the pan position.
const ZOOM_RESET_MS = 400;
let zoomReturnScale = null;   // the zoom to go back to; null when there is nothing to go back to
let zoomAnimFrame = null;     // requestAnimationFrame id while the zoom is moving
let zoomAnimTarget = null;    // the zoom the animation is moving to; null when it is not moving
let zoomAnimLastSet = null;   // the scale this animation set last; a different scale means something else zoomed

function makeBezierEase(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sampleX = (t) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t) => ((ay * t + by) * t + cy) * t;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0, hi = 1, t = x;
    for (let i = 0; i < 30; i++) {
      const v = sampleX(t);
      if (Math.abs(v - x) < 1e-6) break;
      if (v < x) lo = t; else hi = t;
      t = (lo + hi) / 2;
    }
    return sampleY(t);
  };
}
const zoomEase = makeBezierEase(0.25, 1, 0.5, 1);

function zoomIsAtHundred() { return Math.round(scale * 100) === 100; }

// The zoom the next click goes to; null means a click does nothing.
function zoomClickTarget() {
  if (zoomAnimTarget !== null) return zoomAnimTarget === 1 ? zoomReturnScale : 1;
  if (!zoomIsAtHundred()) return 1;
  return zoomReturnScale;
}

function updateZoomReadout() {
  if (!zoomIndicator) return;
  zoomIndicator.textContent = `${Math.round(scale * 100)}%`;
  const target = zoomClickTarget();
  const label = target === null || target === 1 ? 'Reset zoom to 100%' : `Back to ${Math.round(target * 100)}%`;
  zoomIndicator.title = label;
  zoomIndicator.setAttribute('aria-label', label);
}

function stopZoomAnimation(forgetReturn) {
  if (zoomAnimFrame !== null) cancelAnimationFrame(zoomAnimFrame);
  zoomAnimFrame = null;
  zoomAnimTarget = null;
  zoomAnimLastSet = null;
  if (forgetReturn) zoomReturnScale = null;
  updateZoomReadout();
}

function animateZoomTo(target) {
  if (zoomAnimFrame !== null) cancelAnimationFrame(zoomAnimFrame);
  const logFrom = Math.log(scale);
  const logTo = Math.log(target);
  const startTime = performance.now();
  zoomAnimTarget = target;
  zoomAnimLastSet = scale;
  updateZoomReadout();
  const step = (now) => {
    zoomAnimFrame = null;
    // Something else changed the zoom, a stroke started or a data operation began: stop where we are.
    if (dataOperationInProgress || isDrawing || scale !== zoomAnimLastSet) { stopZoomAnimation(true); return; }
    const t = Math.min(1, (now - startTime) / ZOOM_RESET_MS);
    const next = t >= 1 ? target : Math.exp(logFrom + (logTo - logFrom) * zoomEase(t));
    zoomByFactorAt(next / scale, window.innerWidth / 2, window.innerHeight / 2);
    zoomAnimLastSet = scale;
    if (t >= 1) { stopZoomAnimation(target !== 1); return; }
    zoomAnimFrame = requestAnimationFrame(step);
  };
  zoomAnimFrame = requestAnimationFrame(step);
}

function onZoomReadoutClick() {
  if (dataOperationInProgress || isDrawing || isPanning) return;
  const target = zoomClickTarget();
  if (target === null) return;
  if (zoomAnimTarget === null && target === 1) zoomReturnScale = scale;
  animateZoomTo(target);
}
```

### A4. `js/app/17-view-controls.js` — the click listener

Directly after the existing line `rotationResetButton?.addEventListener('click', resetRotation);` add:

```js
zoomIndicator?.addEventListener('click', onZoomReadoutClick);
```

### A5. Do NOT change (part A)

`zoomByFactorAt`, the wheel and key handlers, `saveViewNow`, `view-zoom.js`, `13-render-and-strokes.js`, the receding rules, the rotation reset, the `showZoomIndicator` config logic.

## B. One Stats button in the HUD

### B1. `index.html`

1. Delete the three buttons with ids `utility-relationships`, `utility-history` and `utility-shortcuts` (whole `<button …>…</button>` lines).
2. Between the `utility-randomizer` button and the `utility-settings` button add this line (same indentation as its neighbours):

```html
        <button id="utility-stats" class="hud-utility-button" type="button" aria-label="Open statistics" aria-pressed="false" title="Stats"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 20v-6M12 20V6M17 20v-10"/></svg></button>
```

The strip then holds three buttons in this order: Prompts, Stats, Settings.

### B2. `css/hud.css`

In `.hud-utility-strip` change `grid-template-columns: repeat(5, 1fr);` to `grid-template-columns: repeat(3, 1fr);`.

### B3. `js/app/11-stats-drawer.js`

1. Replace the loop in `updateStatsHudSelection` (lines 43 to 50, from `for (const [id, mode] of …` to its closing `}`) with:

```js
  const statsButton = document.getElementById('utility-stats');
  if (statsButton) {
    const statsOpen = !!statsDrawerState.mode;
    statsButton.classList.toggle('is-selected', statsOpen);
    statsButton.setAttribute?.('aria-pressed', statsOpen ? 'true' : 'false');
  }
```

2. Replace the three `utility-history` / `utility-relationships` / `utility-shortcuts` listener lines (187 to 189) with this one:

```js
document.getElementById('utility-stats')?.addEventListener('click', () => openUtilityStatsDrawer('history'));
```

3. In `renderShortcutsView`, in the "Move around" group, directly after `['Zoom', 'Wheel / [ ] / - +'],` add:

```js
      ['Zoom to 100% and back', 'Click the zoom readout'],
```

(no ` / `, ` + ` or ` · ` separators in that text, so the row renders as plain text).

### B4. Do NOT change (part B)

`openUtilityStatsDrawer`, `renderStatsDrawer`, `js/app/24-stats-modal.js` (the rail keeps History, Relationships and Shortcuts), the `?` key handler, the Prompts and Settings buttons, their listeners.

## C. Rail group labels: 2x bigger, 2x dimmer

`css/stats-modal.css`, the `.stats-rail-label` rule (line 63): change `font-size: var(--font-xs);` to `font-size: calc(var(--font-xs) * 2);` and `opacity: var(--opacity-faint);` to `opacity: calc(var(--opacity-faint) / 2);`. Nothing else in the rule or the file changes (the narrow-width `display: none` stays).

## E. Brush size is saved and restored

**Cause (planner):** the brush size is only the value of `<input id="brush-size" value="1">`; nothing saves it, so every hard reload (Ctrl+F5) starts at 1.

**Where it is saved:** in the practice-preferences record (`art-trainer-practice-preferences`), as the documented way to add a persisted setting (`docs/PROJECT_OVERVIEW.md`, "Adding a persisted setting safely"): no new storage key, old saves and backups without the field load as size 1, and Export all / Import all carry it with the same validation. That record is already flushed on `pagehide` and `beforeunload` (`flushSessionDataForLifecycle`, `js/app/18-autosave-export.js`), so a Ctrl+F5 right after a change still saves it.

**Facts (verified 2026-11-15; if any is false, stop and report):**
- `js/practice/practice-preferences.js`: line 14 is `const DEFAULTS = Object.freeze({ … panelsRecede: false, lastExportRequestedAtMs: null, … });`. In `validate`, line 72 is `if (value.panelsRecede !== undefined && typeof value.panelsRecede !== 'boolean') return null;` and line 79 is the `return { version: VERSION, trace: {…}, includeDrawingInBackup: …, strokeRipple: …, panelsRecede: value.panelsRecede === true, lastExportRequestedAtMs: last, rules, insights };`. `setPanelsRecede` and `getPanelsRecede` are at lines 119 to 124. The final `return { load, snapshot, setTrace, … getPanelsRecede, … STORAGE_KEY };` is at line 207.
- `js/app/13-render-and-strokes.js`: the `brushSizeInput.addEventListener('input', () => { updateBrushSizeReadout(); updateCursorSize(); });` block is at lines 552 to 555; `updateBrushSizeReadout();` is called once at line 565, right after the function's closing brace. `practicePreferences` (from `01-state.js`) exists before this file loads and can be `null`.
- `index.html` line 51: `<input type="range" id="brush-size" min="1" max="100" value="1" aria-label="Brush size">`. `updateCursorSize()` runs at the end of `js/app/17-view-controls.js`, after the restore below.
- Nothing outside `practice-preferences.js` lists the preference field names (`rg "strokeRipple" js` outside that file finds only `20-stroke-ripple.js` layer variables), so the backup code needs no change.

### E1. `js/practice/practice-preferences.js`

1. On the line directly above `const DEFAULTS` add: `const MIN_BRUSH_SIZE = 1, MAX_BRUSH_SIZE = 100;` (same indentation as the neighbouring `const`s).
2. In `DEFAULTS`, add `brushSize: 1,` directly after `panelsRecede: false,`.
3. In `validate`, directly after the `panelsRecede` check line, add:
   `    if (value.brushSize !== undefined && (!Number.isInteger(value.brushSize) || value.brushSize < MIN_BRUSH_SIZE || value.brushSize > MAX_BRUSH_SIZE)) return null;`
   and in the final `return { … }` add `brushSize: value.brushSize === undefined ? DEFAULTS.brushSize : value.brushSize,` directly after `panelsRecede: value.panelsRecede === true,`.
4. After `function getPanelsRecede() { … }` add:
   ```js
       function setBrushSize(size) {
         if (!Number.isInteger(size) || size < MIN_BRUSH_SIZE || size > MAX_BRUSH_SIZE) return false;
         if (data.brushSize === size) return true;
         const checked = validate({ ...data, brushSize: size }); if (!checked) return false;
         data = checked; dirty = true; queue(); return true;
       }
       function getBrushSize() { return Number.isInteger(data.brushSize) ? data.brushSize : DEFAULTS.brushSize; }
   ```
5. In the final exported object add `setBrushSize, getBrushSize,` directly after `getPanelsRecede,`.

### E2. `js/app/13-render-and-strokes.js`

1. Replace the input listener (lines 552 to 555) with:
   ```js
   brushSizeInput.addEventListener('input', () => {
     updateBrushSizeReadout();
     updateCursorSize();
     if (practicePreferences) practicePreferences.setBrushSize(parseInt(brushSizeInput.value, 10));
   });
   ```
2. Replace the single line `updateBrushSizeReadout();` (line 565, the call after the function) with:
   ```js
   // Restore the brush size from the last session (saved in the practice preferences). Setting .value does not fire 'input', so nothing is written back.
   if (practicePreferences) {
     const savedBrushSize = practicePreferences.getBrushSize();
     if (savedBrushSize >= Number(brushSizeInput.min) && savedBrushSize <= Number(brushSizeInput.max)) brushSizeInput.value = String(savedBrushSize);
   }
   updateBrushSizeReadout();
   ```

### E3. Do NOT change (part E)

`index.html` (keep `value="1"` as the fallback), the slider's pointer, wheel and keyboard code, `updateCursorSize`, `data-backup.js`, `data-transaction.js`, `telemetry-codecs.js`, Settings, any reset row (no reset row touches the brush size). Do not add a new storage key.

## D. Docs (re-read each file right before editing; both files have other uncommitted changes, so make only the string-matched edits below and nothing else)

### D1. `docs/DESIGN_LANGUAGE.md`

1. Section 3, the paragraph starting `**Uppercase labels**` (line 55): replace the whole paragraph with: `**Uppercase labels** and section heads (the stats rail group labels, and the section heads in the stats modal and in Settings) use twice `--font-xs` (`calc(var(--font-xs) * 2)`, 20px) with `letter-spacing: 0.1em`. The rail group labels are dimmer than the section heads: half of `--opacity-faint` (`calc(var(--opacity-faint) / 2)`, 0.2), a level derived from the named one, not a variable of its own.`
2. Section 3 opacity table, the `--opacity-faint` row: change `hints, notes, group labels, disabled buttons` to `hints, notes, disabled buttons`.
3. Section 6 duration table, the `400ms` row: change `panels at rest: shrinking, opening, dimming (every panel the same)` to `panels at rest: shrinking, opening, dimming (every panel the same); the zoom readout's jump to 100% and back (drawn by JS, same curve)`.
4. Section 8 (Exceptions), add a bullet after the "Drawn by JavaScript" bullet: `- **Zoom reset curve:** the zoom readout button animates the zoom in JavaScript (`animateZoomTo`, `js/app/17-view-controls.js`), which cannot read a CSS easing, so the numbers of `--ease-out-quart` (0.25, 1, 0.5, 1) are written once there as `zoomEase`. If the easing variable changes, change it there too.`
5. Section 13, the rail bullet: change `group labels (SHAPES, PRACTICE, HELP) in Passion One, `--font-xs`, uppercase, 0.1em, `--opacity-faint`;` to `group labels (SHAPES, PRACTICE, HELP) in Passion One, twice `--font-xs` (20px), uppercase, 0.1em, half of `--opacity-faint` (0.2);`.
6. Section 5 or 9: nothing else. (The zoom readout keeps its panel look; its hover tint follows the existing "hover tint is a `linear-gradient` over the dark fill" rule.)

### D2. `docs/PROJECT_OVERVIEW.md`

1. Section 2, HUD bullet: change `The utility buttons are Prompts, Relationships, History, Settings and **Shortcuts** (`?`).` to `The utility buttons are Prompts, **Stats** (a bar-chart icon; it opens the stats modal on History, and the modal's rail reaches every other view) and Settings. Shortcuts opens with the `?` key or from the rail.`
2. Section 2, the zoom readout bullet (`- **Bottom left:** the zoom readout (`#zoom-indicator`).`): after that first sentence add ` It is a button: a click zooms to 100% and a second click zooms back to the zoom it was at before (400 ms, ease-out quart, around the centre of the window; the pan position is not restored).`
3. Section 2, the Stats modal bullet: change `from the HUD rows and buttons, the rule line and `?`` to `from the HUD rows, the HUD Stats button, the rule line and `?``.
4. Section 3, Navigation, the `**Zoom:**` bullet: at the end add ` Clicking the zoom readout zooms to 100% and back (`animateZoomTo`, `js/app/17-view-controls.js`); anything else that zooms in between (wheel, keys, a stroke) stops it and forgets the zoom to go back to.`
5. Section 3, the stats-modal mode table: `history` row, "Opened from" `History button` → `Stats button, or the rail`; `relationships` row `Relationships button` → `the rail`; `shortcuts` row `` `?` button or `?` key `` → `` `?` key or the rail ``.
6. Section 6 flow E step 1: change `a utility button` to `the Stats button`.
7. Section 7 / folder map / `js/app/` list: change the `17-view-controls.js` description `zoom readout, F12 interface toggle, zoom and pan keys, `?` shortcuts key, Ctrl/Cmd+Z.` to `zoom readout (and its click to 100% and back), F12 interface toggle, zoom and pan keys, `?` shortcuts key, Ctrl/Cmd+Z.`
8. Wherever else the file names the removed buttons as buttons (`rg -n "Relationships, History|History button|Relationships button|Shortcuts. button|utility strip" docs/PROJECT_OVERVIEW.md`; check lines near 51, 459 and 475), update only the words that name the removed buttons, and report each change.
9. Section 8, hand-test map: add one new row directly after the row that begins `| Stats modal (`24-stats-modal.js``:

```
| Zoom readout button and HUD Stats button (`17-view-controls.js`, `11-stats-drawer.js`, `css/hud.css`, `css/stats-modal.css`) | the HUD strip shows three buttons (Prompts, Stats, Settings); Stats opens the modal on History, shows as selected while any stats view is open, and Escape or an outside press closes it; the rail still lists History, Relationships and Shortcuts; `?` still opens Shortcuts; the rail labels SHAPES, PRACTICE and HELP are 20px and much dimmer than the buttons; zoom to about 250% with the wheel and click the zoom readout: the zoom eases to 100% over about 0.4 seconds around the centre of the window, the text tracks it, the tooltip says `Back to 250%`; click again: it eases back to 250%; click once more: it goes to 100% again; click during the move: it turns round; wheel while it moves: it stops and the next click starts afresh; at 100% with nothing remembered a click does nothing; the readout hovers with a faint tint, shows a pointer cursor and a focus ring on Tab; it cannot be clicked while a stroke is being drawn; F12 hides it; with panels-thin-out on it still dims to 60% when the mouse is away; a reload keeps the zoom it ended on. |
```

### D2b. `docs/PROJECT_OVERVIEW.md` — brush size (part E)

1. Section 5, the record sketch: after the line `  panelsRecede: false,   // optional on load: saves and backups without it load as false (off)` add the line `  brushSize: 1,          // the brush size (1 to 100); optional on load: saves and backups without it load as 1`.
2. Section 5, "Methods used by the app": after `` `getPanelsRecede`, `` insert `` `setBrushSize`, `getBrushSize`, ``.
3. Section 5, the paragraph beginning `` `resetTracePreferences` changes only the `trace` field.``: at its end add ` The brush size (`brushSize`) is not changed by any reset row either.`
4. Section 2, the "Left middle" toolbar bullet: at its end add ` The chosen size is saved as you change it and comes back after a reload.`
5. Section 8, hand-test map: add one new row directly after the row that begins `| Brush size panel (`:

```
| Brush size saved (`practice-preferences.js`, `13-render-and-strokes.js`) | set the brush to something like 37 (drag, or the wheel over the panel), then press Ctrl+F5 straight away: the panel and the brush cursor come back at 37; do it again with a different size; set it to 1 and to 100 and reload; Export all, change the size, Import all: the size is the one in the file; an old backup or a fresh start without the field gives 1; no reset row changes the size. |
```

### D3. Do NOT change in the docs

`config.js` and its version, `docs/WORDING_GLOSSARY.md`, any other plan, any other line of the two files.

## Do NOT change (whole plan)

Any file not named above. No new CSS variable, no new colour, no `prefers-reduced-motion` handling (the owner ignores it on purpose, `ART_TRAINER_IGNORE_SYSTEM_REDUCED_MOTION_PLAN.md`), no `backdrop-filter`, no second button for the stats modal. No score, streak or feedback of any kind.

## Hand test (owner)

1. Zoom with the wheel to something like 250%. Click the zoom readout: it eases to 100% in about 0.4s, centred on the middle of the window. Hover it first: faint lighter tint, pointer cursor.
2. Click again: it eases back to 250%. Click again: to 100%. Click mid-move: it turns round.
3. Wheel during the move: it stops; the next click starts afresh from wherever you are.
4. At 100% with nothing remembered: a click does nothing. While drawing a stroke: it does nothing.
5. HUD: three utility buttons. Stats opens History; the button stays highlighted while the modal is open; Escape closes it. The rail still has History, Relationships and Shortcuts; `?` opens Shortcuts. Shortcuts list shows "Zoom to 100% and back".
6. The rail labels SHAPES, PRACTICE, HELP are twice the size and half as bright. At a narrow window (under 640px) the labels are still hidden.
7. Settings button still opens Settings. With Settings → Interface → Panels thin out on, the zoom readout still dims to 60% when the mouse is away and goes to full when near.
8. Brush size: set it to 37, press Ctrl+F5 at once: it is still 37 (panel number, fill and cursor ring). Try 1 and 100. A fresh browser profile or cleared storage starts at 1.

## Report back

1. `rg -n "utility-(history|relationships|shortcuts|stats)" index.html js css` output.
2. `rg -n "zoomReturnScale|onZoomReadoutClick|zoomEase" js` output.
3. Every changed line (before and after) in `index.html`, `css/hud.css`, `css/stats-modal.css`, `js/app/11-stats-drawer.js` and `js/app/17-view-controls.js`, and the full text of each changed doc line.
4. `node --check js/app/17-view-controls.js`, `node --check js/app/11-stats-drawer.js`, `node --check js/app/13-render-and-strokes.js` and `node --check js/practice/practice-preferences.js` output (this only checks syntax; it is not a test and nothing is added to the repo).
5. Which line numbers in `docs/PROJECT_OVERVIEW.md` item D2.8 changed.
6. Whether any Fact was false.
