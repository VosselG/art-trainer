# Art Trainer — Perspective sandbox plan

## 1. Why

The owner (and their sister) want to practise perspective. The first phase is a **sandbox**: a horizon and 1, 2 or 3 vanishing points (VPs) drawn as a web of faint guide lines under the strokes, so you can draw boxes, streets and rooms against them. Nothing is judged. Guides never snap, never score and never fade with progress. Perspective prompts, rotating objects, a fisheye "4-point" and a "5-point" mode are later phases (see `docs/ideas/perspective_tools.txt`, which this plan adds a status note to).

This is a new feature, so the version goes up by a minor step (section 4.20).

## 2. The design (agreed with the owner)

- **Modes:** Off, 1, 2, 3 point. A mode is chosen on a small panel. The guides are a horizon plus VPs in canvas (world) space: they pan, zoom and rotate with the drawing.
- **Placement:** when a mode is first switched on, its points are placed around the middle of the view: 1-point at the middle; 2-point one on each side of the middle on a level horizon, about 0.9 of a screen-width out; 3-point reuses the 2-point pair (if it exists) and adds a third point below them.
- **Each mode keeps its own points.** Off hides the guides and keeps every position. Clear Canvas leaves guides alone.
- **Edit points** is a toggle (default key `G`, rebindable in Settings → Hotkeys, usable only while a mode is on). While on, a small round handle (X, Y, Z) shows on each point that is inside the window; drag it to move the point. Handles outside the window are not shown: zoom out or pan to reach them.
- **Randomize** moves only the current mode's points, by a small algorithm: a horizon inside the view most of the time (sometimes high or low), 2-point VPs on the horizon spread so the box corner is not extreme, a 3rd VP well above or below, and a distance from fairly close (about a screen) to very far (about six screens).
- **Web of lines.** Each VP gets lines on a fixed angular lattice (world fixed, so lines never swim while you pan). The lattice halves its step as more of the VP's directions are needed, so a VP far off screen still shows lines. Settings → Guides sets "about N lines from each point" for X, Y and Z (up to 2N are visible). One line per VP is stronger: the horizon (X and Y), and the line to the middle of the horizon (Z). 1-point's horizon is world-horizontal.
- **Guide strength** is a fixed setting (percent). It never changes with practice.
- **Counter.** A stroke is counted for the active mode (Off too) only when it also counts in the Strokes total. It is a plain count shown on the mode button, stored in the preferences record (so Export all carries it). No goals, no thresholds.
- **Saved with the view**, not in backups: the mode and every mode's points are written into `art-trainer-view` next to the zoom and camera.
- **The panel** is its own panel under the prompt card (same width, 10px radius), receding like the other panels. On windows 820px high or less it goes compact (one row, icon buttons with tooltips). On windows 600px high or less it always rests as a thin bar and opens when the mouse comes near.

## 3. Files that may change

New:

- `js/app/26-perspective-guides.js`

Edited (by the script in section 5, except `config.js`):

- `index.html`
- `css/base-and-toolbar.css`
- `css/prompt-card.css`
- `js/app/01-state.js`
- `js/app/10-data-settings.js` (one line, section 4.23)
- `js/app/11-stats-drawer.js`
- `js/app/13-render-and-strokes.js`
- `js/app/16-input-pointer.js`
- `js/app/17-view-controls.js`
- `js/core/hotkeys.js`
- `js/core/view-zoom.js`
- `js/practice/practice-preferences.js`
- `docs/PROJECT_OVERVIEW.md`
- `docs/DESIGN_LANGUAGE.md`
- `docs/ideas/perspective_tools.txt` (a status note at the end)
- `config.js` (by hand, section 4.20)

No other file.

## 4. Changes

All blocks are applied by the script in section 5, except 4.20. The Find text must occur exactly once in its file. If it does not, stop and report.

### 4.1 `index.html`: the two guide layers

Find:

```
  <canvas id="infinite-canvas"></canvas>
```

Replace with:

```
  <canvas id="perspective-guide-layer" aria-hidden="true" hidden></canvas>
  <div id="perspective-handle-layer" aria-hidden="true" hidden></div>
  <canvas id="infinite-canvas"></canvas>
```

### 4.2 `index.html`: the panel under the prompt card

Find:

```
    </aside>
  </div>

  <div id="stats-cluster" class="stats-cluster">
```

Replace with:

```
    </aside>
    <aside id="perspective-panel" class="perspective-panel ui-element" aria-label="Perspective guides">
      <div class="perspective-body">
        <div class="perspective-modes" role="group" aria-label="Perspective mode">
          <button class="prompt-mode-button perspective-mode-button" type="button" data-mode="0" aria-pressed="true" title="Guides off"><span class="perspective-mode-label">Off</span><span class="perspective-mode-count">0</span></button>
          <button class="prompt-mode-button perspective-mode-button" type="button" data-mode="1" aria-pressed="false" title="1-point perspective"><span class="perspective-mode-label">1</span><span class="perspective-mode-count">0</span></button>
          <button class="prompt-mode-button perspective-mode-button" type="button" data-mode="2" aria-pressed="false" title="2-point perspective"><span class="perspective-mode-label">2</span><span class="perspective-mode-count">0</span></button>
          <button class="prompt-mode-button perspective-mode-button" type="button" data-mode="3" aria-pressed="false" title="3-point perspective"><span class="perspective-mode-label">3</span><span class="perspective-mode-count">0</span></button>
        </div>
        <div class="perspective-actions">
          <button id="perspective-edit" class="prompt-secondary-button perspective-action" type="button" aria-pressed="false" disabled title="Edit points"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4"/></svg><span class="perspective-action-text">Edit points</span></button>
          <button id="perspective-randomize" class="prompt-secondary-button perspective-action" type="button" disabled title="Randomize points"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h3c4 0 6 10 10 10h5M3 17h3c1.5 0 2.6-.9 3.6-2.2M14.4 9.2C15.4 7.9 16.5 7 18 7h3"/><path d="M18 4l3 3-3 3M18 14l3 3-3 3"/></svg><span class="perspective-action-text">Randomize</span></button>
        </div>
      </div>
    </aside>
  </div>

  <div id="stats-cluster" class="stats-cluster">
```

### 4.3 `index.html`: the script

Find:

```
  <script src="js/app/25-hotkeys-settings.js"></script>
```

Replace with:

```
  <script src="js/app/25-hotkeys-settings.js"></script>
  <script src="js/app/26-perspective-guides.js"></script>
```

### 4.4 `css/base-and-toolbar.css`: the guide layer and the handles

Find:

```
#infinite-canvas.camera-preview-active {
  will-change: transform;
}
```

Replace with:

```
/* Perspective guides (js/app/26-perspective-guides.js): the guide layer sits under the strokes (same level as the trace guide, later in the page) and never receives input.
   The handle layer is above the drawing and takes input only on the handles, and only while Edit points is on. F12 hides the handles, not the guides. */
#perspective-guide-layer {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 1;
  pointer-events: none;
}
#perspective-guide-layer[hidden], #perspective-handle-layer[hidden] { display: none; }
#perspective-handle-layer {
  position: fixed;
  inset: 0;
  z-index: 5;
  pointer-events: none;
}
body.ui-hidden #perspective-handle-layer { display: none; }
.perspective-handle {
  position: absolute;
  left: 0;
  top: 0;
  width: 28px;
  height: 28px;
  margin: -14px 0 0 -14px;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--border-strong);
  border-radius: 50%;
  background-color: var(--panel-bg-solid);
  box-shadow: var(--shadow-panel);
  color: var(--text-color);
  font-size: var(--font-xs);
  font-weight: 600;
  cursor: grab;
  pointer-events: auto;
  touch-action: none;
}
.perspective-handle[hidden] { display: none; }
.perspective-handle:hover, .perspective-handle.is-dragging { background-image: linear-gradient(var(--surface-2), var(--surface-2)); }
.perspective-handle.is-dragging { cursor: grabbing; }

#infinite-canvas.camera-preview-active {
  will-change: transform;
}
```

### 4.5 `css/prompt-card.css`: the panel

Find:

```
  .prompt-card.has-active-prompt:not(.is-expanded) .prompt-reference { background-color: var(--panel-bg-solid); }
}
```

Replace with:

```
  .prompt-card.has-active-prompt:not(.is-expanded) .prompt-reference { background-color: var(--panel-bg-solid); }
}

/* Perspective panel ------------------------------------------------------- */
/* Its own panel under the prompt card, the same width as the card. Mode strip (Off, 1, 2, 3 with a stroke count each), Edit points and Randomize.
   Windows 820px high or less: one row, icon buttons (the text is in the tooltips). Windows 600px high or less: it rests as a bar even with the
   Interface setting off (perspectivePanelRests in js/app/13-render-and-strokes.js); change the two heights here and there together. */
.perspective-panel {
  --perspective-padding: 12px;
  --panel-open-width: min(244px, calc(100vw - 32px));
  width: var(--panel-open-width);
  box-sizing: border-box;
  margin-left: auto;
  display: grid;
  padding: var(--perspective-padding);
  border: 1px solid var(--panel-border);
  border-radius: 10px;
  background: var(--panel-bg);
  box-shadow: var(--shadow-panel);
  pointer-events: auto;
  overflow: hidden;
}
.prompt-card:not([hidden]) + .perspective-panel { margin-top: 8px; }
.perspective-body { display: grid; gap: 6px; }
.perspective-modes { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; }
.perspective-mode-button { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; min-height: 38px; padding: 2px 0; }
.perspective-mode-label { font-size: var(--font-sm); line-height: 1.2; }
.perspective-mode-count { font-size: var(--font-xs); font-weight: 600; line-height: 1.2; font-variant-numeric: tabular-nums; opacity: var(--opacity-muted); }
.perspective-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; }
.perspective-action { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 4px 6px; white-space: nowrap; }
.perspective-action svg { display: block; flex: none; }
.perspective-action[aria-pressed="true"] { opacity: 1; background: var(--surface-2); }
@media (max-width: 720px) {
  .perspective-panel { --perspective-padding: 10px; --panel-open-width: min(240px, calc(100vw - 32px)); }
}
@media (max-height: 430px) {
  .perspective-panel { --panel-open-width: min(244px, calc(100vw - 32px)); }
}
@media (max-height: 820px) {
  .perspective-body { display: flex; align-items: stretch; gap: 4px; }
  .perspective-modes { flex: 1; min-width: 0; }
  .perspective-actions { display: flex; gap: 4px; }
  .perspective-action { min-width: 34px; padding: 4px 9px; }
  .perspective-action-text { display: none; }
}

/* Receding (mouse and pen only): the same as the prompt card with no prompt running, see the block above. */
@media (hover: hover) {
  .perspective-panel {
    padding-left: 0;
    padding-right: 0;
    justify-content: end;
    transition: opacity 0.4s var(--ease-out-quart), transform 0.3s var(--ease-out-quart), width 0.4s var(--ease-out-quart), background-color 0.4s var(--ease-out-quart), border-color 0.4s var(--ease-out-quart), box-shadow 0.4s var(--ease-out-quart), padding-top 0.4s var(--ease-out-quart), padding-bottom 0.4s var(--ease-out-quart) !important;
    border-image-slice: 0 1 0 0;
    border-image-width: 0 1px 0 0;
  }
  .perspective-panel > * { flex: none; width: calc(var(--panel-open-width) - 2 * var(--perspective-padding) - 2px); margin-right: var(--perspective-padding); transition: opacity 0.4s var(--ease-out-quart), visibility 0.4s var(--ease-out-quart); }
  .perspective-panel:not(.is-expanded) {
    width: 12px;
    border-color: transparent;
    --edge-line: var(--text-color);
    border-image-source: linear-gradient(to bottom, transparent 0, transparent 6px, var(--edge-line) 6px, var(--edge-line) calc(100% - 6px), transparent calc(100% - 6px));
    transition: opacity 0.4s var(--ease-out-quart), transform 0.3s var(--ease-out-quart), width 0.4s var(--ease-out-quart), background-color 0.4s var(--ease-out-quart), border-color 0.4s var(--ease-out-quart), box-shadow 0.4s var(--ease-out-quart), padding-top 0.4s var(--ease-out-quart), padding-bottom 0.4s var(--ease-out-quart), --edge-line 0.2s var(--ease-out-quart) 0.2s, border-image-source 0s var(--ease-out-quart) 0.2s allow-discrete !important;
  }
  body:not(.ui-hidden) .perspective-panel:not(.is-expanded) { opacity: var(--opacity-rest); }
  .perspective-panel:not(.is-expanded) > * { opacity: 0; visibility: hidden; }
}
```

### 4.6 `js/core/view-zoom.js`: the guides are saved with the view

Find:

```
  // Returns the saved view, or the default view when nothing valid is saved.
  function loadView(storage) {
```

Replace with:

```
  // The perspective guides saved with the view: { mode: 0 to 3, sets: { 1: [point], 2: [point, point], 3: [point, point, point] } }, points in world space.
  // Anything that is not a whole, finite set is dropped, so a damaged value gives guides that are off and not placed.
  const MAX_GUIDE_COORD = 1e9;
  function cleanGuidePoint(p) {
    return p && typeof p === 'object' && Number.isFinite(p.x) && Number.isFinite(p.y) && Math.abs(p.x) <= MAX_GUIDE_COORD && Math.abs(p.y) <= MAX_GUIDE_COORD
      ? { x: p.x, y: p.y } : null;
  }
  function cleanPerspective(value) {
    const out = { mode: 0, sets: {} };
    if (!value || typeof value !== 'object') return out;
    for (const n of [1, 2, 3]) {
      const list = value.sets && value.sets[n];
      if (!Array.isArray(list) || list.length !== n) continue;
      const points = list.map(cleanGuidePoint);
      if (points.every(Boolean)) out.sets[n] = points;
    }
    out.mode = (value.mode === 1 || value.mode === 2 || value.mode === 3) && out.sets[value.mode] ? value.mode : 0;
    return out;
  }

  // Returns the saved view, or the default view when nothing valid is saved.
  function loadView(storage) {
```

### 4.7 `js/core/view-zoom.js`: load and save the field

Find:

```
          return { scale: clampScale(parsed.scale), cameraX: parsed.cameraX, cameraY: parsed.cameraY, angle: angleOf(parsed.angle) };
```

Replace with:

```
          return { scale: clampScale(parsed.scale), cameraX: parsed.cameraX, cameraY: parsed.cameraY, angle: angleOf(parsed.angle), perspective: cleanPerspective(parsed.perspective) };
```

### 4.8 `js/core/view-zoom.js`: save

Find:

```
    if (angle !== 0) data.angle = angle;
```

Replace with:

```
    if (angle !== 0) data.angle = angle;
    const perspective = cleanPerspective(view.perspective);
    if (perspective.mode !== 0 || Object.keys(perspective.sets).length) data.perspective = perspective;
```

### 4.9 `js/core/view-zoom.js`: export

Find:

```
  return { KEY, LEGACY_ZOOM_KEY, DEFAULT_VIEW, MIN_ZOOM, MAX_ZOOM, clampScale, loadView, saveView };
```

Replace with:

```
  return { KEY, LEGACY_ZOOM_KEY, DEFAULT_VIEW, MIN_ZOOM, MAX_ZOOM, clampScale, cleanPerspective, loadView, saveView };
```

### 4.10 `js/app/01-state.js`: write the guides with the view

Find:

```
  if (typeof ViewZoom !== 'undefined') ViewZoom.saveView(appStorage, { scale, cameraX, cameraY, angle: cameraAngle });
```

Replace with:

```
  // Until js/app/26-perspective-guides.js has loaded, keep what was saved.
  const perspective = typeof getPerspectiveState === 'function' ? getPerspectiveState() : savedView.perspective;
  if (typeof ViewZoom !== 'undefined') ViewZoom.saveView(appStorage, { scale, cameraX, cameraY, angle: cameraAngle, perspective });
```

### 4.11 `js/practice/practice-preferences.js`: constants and default

Find:

```
  const MIN_THINNEST_LINE = 5, MAX_THINNEST_LINE = 100, DEFAULT_THINNEST_LINE = 25;
```

Replace with:

```
  const MIN_THINNEST_LINE = 5, MAX_THINNEST_LINE = 100, DEFAULT_THINNEST_LINE = 25;
  // Perspective guides: lines shown from each vanishing point (about this many; up to twice as many are visible) and the guide strength in percent.
  const MIN_PERSPECTIVE_LINES = 2, MAX_PERSPECTIVE_LINES = 40, MIN_PERSPECTIVE_STRENGTH = 5, MAX_PERSPECTIVE_STRENGTH = 100;
  const PERSPECTIVE_STROKE_KEYS = ['off', 'one', 'two', 'three'];
  const PERSPECTIVE_AXES = ['x', 'y', 'z'];
```

### 4.12 `js/practice/practice-preferences.js`: the default record

Find:

```
hotkeys: Object.freeze({}), lastExportRequestedAtMs: null,
```

Replace with:

```
hotkeys: Object.freeze({}), perspective: Object.freeze({ strokes: Object.freeze({ off: 0, one: 0, two: 0, three: 0 }), lines: Object.freeze({ x: 8, y: 8, z: 8 }), strength: 25 }), lastExportRequestedAtMs: null,
```

### 4.13 `js/practice/practice-preferences.js`: validation

Find:

```
  function validate(value) {
```

Replace with:

```
  // perspective: { strokes: { off, one, two, three }, lines: { x, y, z }, strength }. A missing field loads as the default.
  function validatePerspective(value) {
    if (value === undefined) return clone(DEFAULTS.perspective);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const s = value.strokes, l = value.lines;
    if (!s || typeof s !== 'object' || !l || typeof l !== 'object') return null;
    const strokes = {}, lines = {};
    for (const key of PERSPECTIVE_STROKE_KEYS) {
      if (!Number.isSafeInteger(s[key]) || s[key] < 0) return null;
      strokes[key] = s[key];
    }
    for (const axis of PERSPECTIVE_AXES) {
      if (!Number.isInteger(l[axis]) || l[axis] < MIN_PERSPECTIVE_LINES || l[axis] > MAX_PERSPECTIVE_LINES) return null;
      lines[axis] = l[axis];
    }
    if (!Number.isInteger(value.strength) || value.strength < MIN_PERSPECTIVE_STRENGTH || value.strength > MAX_PERSPECTIVE_STRENGTH) return null;
    return { strokes, lines, strength: value.strength };
  }
  function validate(value) {
```

### 4.14 `js/practice/practice-preferences.js`: validate the field

Find:

```
    const hotkeys = validateHotkeys(value.hotkeys);
    if (!hotkeys) return null;
```

Replace with:

```
    const hotkeys = validateHotkeys(value.hotkeys);
    if (!hotkeys) return null;
    const perspective = validatePerspective(value.perspective);
    if (!perspective) return null;
```

### 4.15 `js/practice/practice-preferences.js`: keep the field

Find:

```
lastExportRequestedAtMs: last, rules, insights, hotkeys };
```

Replace with:

```
lastExportRequestedAtMs: last, rules, insights, hotkeys, perspective };
```

### 4.16 `js/practice/practice-preferences.js`: methods

Find:

```
    function setLastExportRequestedAt(ms) {
```

Replace with:

```
    function commitPerspective(next) {
      const checked = validate({ ...data, perspective: next }); if (!checked) return false;
      data = checked; dirty = true; queue(); return true;
    }
    function getPerspective() { return clone(data.perspective || DEFAULTS.perspective); }
    function setPerspectiveLines(axis, count) {
      if (!PERSPECTIVE_AXES.includes(axis) || !Number.isInteger(count) || count < MIN_PERSPECTIVE_LINES || count > MAX_PERSPECTIVE_LINES) return false;
      if (data.perspective.lines[axis] === count) return true;
      return commitPerspective({ ...data.perspective, lines: { ...data.perspective.lines, [axis]: count } });
    }
    function setPerspectiveStrength(percent) {
      if (!Number.isInteger(percent) || percent < MIN_PERSPECTIVE_STRENGTH || percent > MAX_PERSPECTIVE_STRENGTH) return false;
      if (data.perspective.strength === percent) return true;
      return commitPerspective({ ...data.perspective, strength: percent });
    }
    // One more stroke drawn with the given mode (0 = off, 1 to 3 points). The caller counts a stroke only when it also counts in the Strokes total.
    function addPerspectiveStroke(mode) {
      const key = PERSPECTIVE_STROKE_KEYS[mode];
      if (!key) return false;
      data.perspective.strokes[key] += 1; dirty = true; queue(); return true;
    }
    function setLastExportRequestedAt(ms) {
```

### 4.17 `js/practice/practice-preferences.js`: the API and the module

Find:

```
getBrushSize, setHotkeys, getHotkeys, resetHotkeys,
```

Replace with:

```
getBrushSize, setHotkeys, getHotkeys, resetHotkeys, getPerspective, setPerspectiveLines, setPerspectiveStrength, addPerspectiveStroke,
```

### 4.18 `js/practice/practice-preferences.js`: the module constants

Find:

```
MIN_THINNEST_LINE, MAX_THINNEST_LINE, DEFAULTS: clone(DEFAULTS)
```

Replace with:

```
MIN_THINNEST_LINE, MAX_THINNEST_LINE, MIN_PERSPECTIVE_LINES, MAX_PERSPECTIVE_LINES, MIN_PERSPECTIVE_STRENGTH, MAX_PERSPECTIVE_STRENGTH, DEFAULTS: clone(DEFAULTS)
```

### 4.19 `js/core/hotkeys.js`: the key

Find:

```
    Object.freeze({ id: 'shortcuts', label: 'Shortcuts list', defaults: Object.freeze(['KeyM', null]) })
  ]);
```

Replace with:

```
    Object.freeze({ id: 'shortcuts', label: 'Shortcuts list', defaults: Object.freeze(['KeyM', null]) }),
    Object.freeze({ id: 'editPerspective', label: 'Edit guide points', defaults: Object.freeze(['KeyG', null]) })
  ]);
```

### 4.20 `config.js`: the version (by hand)

Change `version: '0.12.1'` to `version: '0.13.0'`. The script does not touch this file. Name 0.13.0 in the completion summary.

### 4.21 `js/app/17-view-controls.js`: the key handler

Find:

```
  if (action === 'nextPrompt' || action === 'stopPrompt') {
```

Replace with:

```
  if (action === 'editPerspective') {
    // Edit points: shows or hides the handles of the perspective guides (js/app/26-perspective-guides.js). Does nothing while the guides are off.
    if (e.repeat) return;
    if (dataOperationInProgress || isDrawing || isPanning) return;
    if (isInteractiveKeyboardTarget(e.target)) return;
    if (typeof togglePerspectiveEditing === 'function' && togglePerspectiveEditing()) e.preventDefault();
    return;
  }
  if (action === 'nextPrompt' || action === 'stopPrompt') {
```

### 4.22 `js/app/11-stats-drawer.js`: the Shortcuts list

Find:

```
      ['Hide or show interface', shortcutKeys('hideInterface')],
```

Replace with:

```
      ['Hide or show interface', shortcutKeys('hideInterface')],
      ['Edit guide points', shortcutKeys('editPerspective')],
```

### 4.23 `js/app/10-data-settings.js`: the Guides card

Find:

```
  if (typeof appendHotkeysCard === 'function') appendHotkeysCard(container);
```

Replace with:

```
  if (typeof appendGuidesCard === 'function') appendGuidesCard(container);
  if (typeof appendHotkeysCard === 'function') appendHotkeysCard(container);
```

### 4.24 `js/app/16-input-pointer.js`: no brush ring over a handle

Find:

```
.ui-element, #storage-warning, .notes-overlay, .settings-overlay, .stats-overlay
```

Replace with:

```
.ui-element, #storage-warning, .notes-overlay, .settings-overlay, .stats-overlay, .perspective-handle
```

### 4.25 `js/app/13-render-and-strokes.js`: redraw the guides when the view moves

Find:

```
function requestCameraPreview() {
  if (previewFrame !== null) return;
```

Replace with:

```
function requestCameraPreview() {
  if (typeof schedulePerspectiveRedraw === 'function') schedulePerspectiveRedraw();
  if (previewFrame !== null) return;
```

### 4.26 `js/app/13-render-and-strokes.js`: redraw the guides on a settled camera

Find:

```
  committedCameraAngle = cameraAngle;
  saveViewSoon();
```

Replace with:

```
  committedCameraAngle = cameraAngle;
  if (typeof schedulePerspectiveRedraw === 'function') schedulePerspectiveRedraw();
  saveViewSoon();
```

### 4.27 `js/app/13-render-and-strokes.js`: redraw the guides on resize

Find:

```
  if (backingChanged || cssSizeChanged || !canvasViewIsValid) scheduleFullRedraw();
  renderTraceReference();
```

Replace with:

```
  if (backingChanged || cssSizeChanged || !canvasViewIsValid) scheduleFullRedraw();
  renderTraceReference();
  if (typeof schedulePerspectiveRedraw === 'function') schedulePerspectiveRedraw();
```

### 4.28 `js/app/13-render-and-strokes.js`: count the stroke

Find:

```
      if (practicePreferences && practicePreferences.addRuleStroke()) updateRuleLine();
```

Replace with:

```
      if (practicePreferences && practicePreferences.addRuleStroke()) updateRuleLine();
      if (typeof recordPerspectiveStroke === 'function') recordPerspectiveStroke();
```

### 4.29 `js/app/13-render-and-strokes.js`: the panel joins the receding panels

Find:

```
const recedingPanels = [brushPanel, document.getElementById('download-btn'), document.getElementById('clear-btn'),
  document.getElementById('shape-hud'), promptCardPanel,
```

Replace with:

```
// The perspective panel (js/app/26-perspective-guides.js) sits under the prompt card. On a window 600px high or less it rests even with the
// Interface setting off (the same height as the media query in css/prompt-card.css).
const perspectivePanel = document.getElementById('perspective-panel');
const perspectiveTinyQuery = window.matchMedia('(max-height: 600px)');
const recedingPanels = [brushPanel, document.getElementById('download-btn'), document.getElementById('clear-btn'),
  document.getElementById('shape-hud'), promptCardPanel, perspectivePanel,
```

### 4.30 `js/app/13-render-and-strokes.js`: its open rect

Find:

```
  if (panel.id === 'shape-hud' || panel === promptCardPanel) {
```

Replace with:

```
  if (panel.id === 'shape-hud' || panel === promptCardPanel || panel === perspectivePanel) {
```

### 4.31 `js/app/13-render-and-strokes.js`: the rest rule

Find:

```
    let near = false, inside = false;
```

Replace with:

```
    const perspectivePanelRests = panel === perspectivePanel && perspectiveTinyQuery.matches;
    let near = false, inside = false;
```

### 4.32 `js/app/13-render-and-strokes.js`: near check

Find:

```
(recede || panel === brushPanel)) {
```

Replace with:

```
(recede || perspectivePanelRests || panel === brushPanel)) {
```

### 4.33 `js/app/13-render-and-strokes.js`: expanded class

Find:

```
    panel.classList.toggle('is-expanded', !recede || dragging
```

Replace with:

```
    panel.classList.toggle('is-expanded', !(recede || perspectivePanelRests) || dragging
```

### 4.34 `js/app/13-render-and-strokes.js`: window height changes

Find:

```
updateRecedingPanels();

inputSurface.addEventListener('contextmenu', e => e.preventDefault());
```

Replace with:

```
perspectiveTinyQuery.addEventListener('change', updateRecedingPanels);
updateRecedingPanels();

inputSurface.addEventListener('contextmenu', e => e.preventDefault());
```

### 4.35 Create `js/app/26-perspective-guides.js`

Create with:

```js
// --- Perspective guides: a horizon and 1, 2 or 3 vanishing points (VPs), drawn as a web of faint lines under the strokes ---
// A sandbox for practising perspective. The guides never snap, never score and never change with practice.
// - perspectiveState.mode is 0 (off) to 3. Each mode keeps its own points (sets[1], sets[2], sets[3]), in world space, so the guides
//   pan, zoom and rotate with the drawing. They are saved with the view (art-trainer-view, see saveViewNow in 01-state.js and js/core/view-zoom.js).
// - The guides are drawn on #perspective-guide-layer, under the strokes, and redrawn in a frame after any camera change.
// - Edit points shows a round handle on each point that is inside the window; dragging a handle moves the point.
// - The per-mode stroke counts are in the preferences record (practicePreferences.getPerspective), and the line counts and strength are
//   set in Settings -> Guides (appendGuidesCard, called by renderSettingsView in 10-data-settings.js).
// The panel element (perspectivePanel) and its rest rule are in js/app/13-render-and-strokes.js.

const PERSPECTIVE_STROKE_KEYS = ['off', 'one', 'two', 'three'];
const PERSPECTIVE_AXES = ['x', 'y', 'z'];
const PERSPECTIVE_MAX_COORD = 1e9;
const PERSPECTIVE_MAX_LATTICE_POWER = 24;

const perspectiveGuideCanvas = document.getElementById('perspective-guide-layer');
const perspectiveHandleLayer = document.getElementById('perspective-handle-layer');
const perspectiveGuideCtx = perspectiveGuideCanvas ? perspectiveGuideCanvas.getContext('2d') : null;
const perspectiveGuideColor = (getComputedStyle(document.documentElement).getPropertyValue('--text-color') || '').trim() || '#ffffff';
const perspectiveHandles = [];
let perspectiveRedrawFrame = null;

const perspectiveState = (() => {
  const saved = typeof ViewZoom !== 'undefined' ? ViewZoom.cleanPerspective(savedView.perspective) : { mode: 0, sets: {} };
  return { mode: saved.mode, sets: saved.sets, editing: false };
})();

// A copy of the mode and the points, for saveViewNow.
function getPerspectiveState() {
  const sets = {};
  for (const n of [1, 2, 3]) {
    if (perspectiveState.sets[n]) sets[n] = perspectiveState.sets[n].map(p => ({ x: p.x, y: p.y }));
  }
  return { mode: perspectiveState.mode, sets };
}

function currentPerspectivePoints() {
  return perspectiveState.mode ? perspectiveState.sets[perspectiveState.mode] || null : null;
}

// screen = camera + scale * R(angle) * world
function perspectiveWorldToScreen(p) {
  const c = Math.cos(cameraAngle), s = Math.sin(cameraAngle);
  return { x: cameraX + scale * (p.x * c - p.y * s), y: cameraY + scale * (p.x * s + p.y * c) };
}

// Screen-right and screen-down as unit vectors in world space, and the size of a screen pixel in world units.
function perspectiveFrame() {
  const c = Math.cos(cameraAngle), s = Math.sin(cameraAngle);
  return { ux: c, uy: -s, wx: s, wy: c, unit: 1 / scale };
}

// --- Placing and randomizing the points ---

function perspectiveViewCentre() {
  return toWorld(window.innerWidth / 2, window.innerHeight / 2);
}

// The first placement of a mode: around the middle of the view, about 0.9 of a screen-width out.
function placePerspectiveSet(mode) {
  const f = perspectiveFrame(), c = perspectiveViewCentre();
  const d = Math.max(window.innerWidth, 400) * f.unit;
  const at = (a, b) => ({ x: c.x + f.ux * a + f.wx * b, y: c.y + f.uy * a + f.wy * b });
  if (mode === 1) return [at(0, 0)];
  if (mode === 2) return [at(-0.9 * d, 0), at(0.9 * d, 0)];
  const two = perspectiveState.sets[2];
  if (two) {
    const mid = { x: (two[0].x + two[1].x) / 2, y: (two[0].y + two[1].y) / 2 };
    return [{ x: two[0].x, y: two[0].y }, { x: two[1].x, y: two[1].y }, { x: mid.x + f.wx * 0.8 * d, y: mid.y + f.wy * 0.8 * d }];
  }
  return [at(-0.9 * d, 0), at(0.9 * d, 0), at(0, 0.8 * d)];
}

// New points for a mode. 1-point: inside the view. 2-point: two points on a horizon that is usually inside the view (sometimes high or low),
// the box between them nearer the middle than an end, from fairly close (about a screen apart) to very far (about six screens).
// 3-point: the same pair, and a third point well above or below the horizon.
function randomPerspectiveSet(mode) {
  const f = perspectiveFrame(), c = perspectiveViewCentre();
  const W = window.innerWidth * f.unit, H = window.innerHeight * f.unit;
  const rand = (a, b) => a + Math.random() * (b - a);
  const at = (a, b) => ({ x: c.x + f.ux * a + f.wx * b, y: c.y + f.uy * a + f.wy * b });
  if (mode === 1) return [at(rand(-0.35, 0.35) * W, rand(-0.3, 0.3) * H)];
  let horizon = rand(-0.35, 0.35) * H;
  if (Math.random() < 0.25) horizon = (Math.random() < 0.5 ? -1 : 1) * rand(0.6, 1.4) * H;
  const span = W * Math.exp(rand(Math.log(0.9), Math.log(6)));
  const split = rand(0.3, 0.7);
  const mid = rand(-0.25, 0.25) * W;
  const pair = [at(mid - split * span, horizon), at(mid + (1 - split) * span, horizon)];
  if (mode === 2) return pair;
  const height = H * Math.exp(rand(Math.log(0.8), Math.log(5)));
  return [...pair, at(mid + rand(-0.1, 0.1) * span, horizon + (Math.random() < 0.5 ? -height : height))];
}

// --- The web of lines ---

// The world angle each VP's lattice is anchored at. 1-point: level. 2 and 3 points: along the horizon (through the first two points).
// The third point: toward the middle of the horizon.
function perspectiveBaseAngles(points) {
  if (points.length === 1) return [0];
  const a = Math.atan2(points[1].y - points[0].y, points[1].x - points[0].x);
  if (points.length === 2) return [a, a];
  const mid = { x: (points[0].x + points[1].x) / 2, y: (points[0].y + points[1].y) / 2 };
  return [a, a, Math.atan2(mid.y - points[2].y, mid.x - points[2].x)];
}

// One line, clipped to the window. From the point out (full = false) or the whole line (full = true).
function addPerspectiveLine(path, x0, y0, theta, full, w, h) {
  const dx = Math.cos(theta), dy = Math.sin(theta);
  let t0 = full ? -Infinity : 0, t1 = Infinity;
  if (Math.abs(dx) < 1e-12) {
    if (x0 < 0 || x0 > w) return;
  } else {
    let a = -x0 / dx, b = (w - x0) / dx;
    if (a > b) { const t = a; a = b; b = t; }
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
  }
  if (Math.abs(dy) < 1e-12) {
    if (y0 < 0 || y0 > h) return;
  } else {
    let a = -y0 / dy, b = (h - y0) / dy;
    if (a > b) { const t = a; a = b; b = t; }
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
  }
  if (!(t1 > t0) || !Number.isFinite(t0) || !Number.isFinite(t1)) return;
  path.moveTo(x0 + dx * t0, y0 + dy * t0);
  path.lineTo(x0 + dx * t1, y0 + dy * t1);
}

// The lines of one VP. They sit on a lattice fixed to the world: step = PI / 2^m, anchored at base (a screen angle), so they never swim while the
// view moves. m is the smallest power for which at least `count` of them cross the window, so there are between count and 2 * count visible.
// Line number k = 0 (and every 2^m-th after it) is the strong one: the horizon, or the line to the middle of it.
function addPerspectiveWeb(soft, strong, vp, base, count, w, h) {
  const inside = vp.x >= 0 && vp.x <= w && vp.y >= 0 && vp.y <= h;
  let lo = 0, hi = 0, omega = Math.PI;
  if (!inside) {
    const centre = Math.atan2(h / 2 - vp.y, w / 2 - vp.x);
    lo = Infinity; hi = -Infinity;
    for (const [px, py] of [[0, 0], [w, 0], [w, h], [0, h]]) {
      let d = Math.atan2(py - vp.y, px - vp.x) - centre;
      d -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
      lo = Math.min(lo, d); hi = Math.max(hi, d);
    }
    omega = hi - lo;
    lo += centre; hi += centre;
  }
  const power = Math.min(PERSPECTIVE_MAX_LATTICE_POWER, Math.max(0, Math.ceil(Math.log2(Math.PI * count / Math.max(omega, 1e-9)))));
  const period = Math.pow(2, power);
  const step = Math.PI / period;
  if (inside) {
    for (let k = 0; k < period; k++) addPerspectiveLine(k === 0 ? strong : soft, vp.x, vp.y, base + k * step, true, w, h);
    return;
  }
  const kMin = Math.ceil((lo - base) / step);
  const kMax = Math.min(Math.floor((hi - base) / step), kMin + 4 * count + 16);
  for (let k = kMin; k <= kMax; k++) {
    const isStrong = ((k % period) + period) % period === 0;
    addPerspectiveLine(isStrong ? strong : soft, vp.x, vp.y, base + k * step, false, w, h);
  }
}

function drawPerspectiveGuides(ctx, points, w, h) {
  const prefs = practicePreferences ? practicePreferences.getPerspective() : PracticePreferences.DEFAULTS.perspective;
  const strength = prefs.strength / 100;
  const bases = perspectiveBaseAngles(points);
  const soft = new Path2D(), strong = new Path2D();
  for (let i = 0; i < points.length; i++) {
    addPerspectiveWeb(soft, strong, perspectiveWorldToScreen(points[i]), bases[i] + cameraAngle, prefs.lines[PERSPECTIVE_AXES[i]], w, h);
  }
  ctx.lineWidth = 1;
  ctx.strokeStyle = perspectiveGuideColor;
  ctx.globalAlpha = strength;
  ctx.stroke(soft);
  ctx.globalAlpha = Math.min(1, strength * 2);
  ctx.stroke(strong);
  ctx.globalAlpha = 1;
}

// --- Drawing and the handles ---

function schedulePerspectiveRedraw() {
  if (perspectiveRedrawFrame !== null) return;
  perspectiveRedrawFrame = requestAnimationFrame(() => {
    perspectiveRedrawFrame = null;
    renderPerspective();
  });
}

function renderPerspective() {
  if (!perspectiveGuideCanvas || !perspectiveGuideCtx) return;
  const points = currentPerspectivePoints();
  perspectiveGuideCanvas.hidden = !points;
  if (perspectiveHandleLayer) perspectiveHandleLayer.hidden = !(points && perspectiveState.editing);
  if (!points) return;
  const w = window.innerWidth, h = window.innerHeight;
  const dpr = window.devicePixelRatio || 1;
  const bw = Math.max(1, Math.round(w * dpr)), bh = Math.max(1, Math.round(h * dpr));
  if (perspectiveGuideCanvas.width !== bw || perspectiveGuideCanvas.height !== bh) {
    perspectiveGuideCanvas.width = bw;
    perspectiveGuideCanvas.height = bh;
  }
  perspectiveGuideCtx.setTransform(bw / w, 0, 0, bh / h, 0, 0);
  perspectiveGuideCtx.clearRect(0, 0, w, h);
  drawPerspectiveGuides(perspectiveGuideCtx, points, w, h);
  positionPerspectiveHandles(points, w, h);
}

function perspectiveHandleFor(index) {
  if (perspectiveHandles[index]) return perspectiveHandles[index];
  const el = document.createElement('div');
  el.className = 'perspective-handle';
  el.textContent = PERSPECTIVE_AXES[index].toUpperCase();
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  attachPerspectiveHandleDrag(el, index);
  perspectiveHandleLayer.appendChild(el);
  perspectiveHandles[index] = el;
  return el;
}

// A handle shows only while Edit points is on and its point is inside the window (zoom out or pan to reach the others).
function positionPerspectiveHandles(points, w, h) {
  if (!perspectiveHandleLayer) return;
  for (let i = 0; i < 3; i++) {
    const show = perspectiveState.editing && i < points.length;
    const s = show ? perspectiveWorldToScreen(points[i]) : null;
    const visible = !!s && s.x >= -14 && s.x <= w + 14 && s.y >= -14 && s.y <= h + 14;
    if (!visible) {
      if (perspectiveHandles[i]) perspectiveHandles[i].hidden = true;
      continue;
    }
    const el = perspectiveHandleFor(i);
    el.hidden = false;
    el.style.transform = `translate(${s.x}px, ${s.y}px)`;
  }
}

function attachPerspectiveHandleDrag(el, index) {
  let dragging = false;
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !perspectiveState.editing) return;
    if (dataOperationInProgress || isDrawing || isPanning) return;
    e.preventDefault();
    dragging = true;
    el.classList.add('is-dragging');
    try { el.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ }
  });
  el.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const points = currentPerspectivePoints();
    if (!points || !points[index]) return;
    const next = toWorld(e.clientX, e.clientY);
    if (!(Math.abs(next.x) <= PERSPECTIVE_MAX_COORD && Math.abs(next.y) <= PERSPECTIVE_MAX_COORD)) return;
    points[index].x = next.x;
    points[index].y = next.y;
    renderPerspective();
  });
  const end = (e) => {
    if (!dragging) return;
    dragging = false;
    el.classList.remove('is-dragging');
    try { el.releasePointerCapture(e.pointerId); } catch (err) { /* already released */ }
    saveViewNow();
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}

// --- Changing the mode ---

function afterPerspectiveChange() {
  saveViewNow();
  updatePerspectivePanel();
  renderPerspective();
}

// mode 0 hides the guides and keeps every point. A mode that has no points yet gets them placed around the middle of the view.
function setPerspectiveMode(mode) {
  if (!Number.isInteger(mode) || mode < 0 || mode > 3 || dataOperationInProgress) return false;
  if (mode > 0 && !perspectiveState.sets[mode]) perspectiveState.sets[mode] = placePerspectiveSet(mode);
  perspectiveState.mode = mode;
  if (mode === 0) perspectiveState.editing = false;
  afterPerspectiveChange();
  return true;
}

function setPerspectiveEditing(on) {
  const next = !!on && perspectiveState.mode !== 0;
  if (perspectiveState.editing === next) return false;
  perspectiveState.editing = next;
  updatePerspectivePanel();
  renderPerspective();
  return true;
}

// Returns true when a mode is on (so the key press is used up), false when there is nothing to edit.
function togglePerspectiveEditing() {
  if (perspectiveState.mode === 0) return false;
  setPerspectiveEditing(!perspectiveState.editing);
  return true;
}

// New points for the current mode only. The other modes keep theirs.
function randomizePerspective() {
  const mode = perspectiveState.mode;
  if (!mode || dataOperationInProgress || isDrawing || isPanning) return false;
  perspectiveState.sets[mode] = randomPerspectiveSet(mode);
  afterPerspectiveChange();
  return true;
}

// Called by finishStroke for a stroke that also counts in the Strokes total.
function recordPerspectiveStroke() {
  if (practicePreferences && practicePreferences.addPerspectiveStroke(perspectiveState.mode)) updatePerspectivePanel();
}

// --- The panel ---

function updatePerspectivePanel() {
  if (!perspectivePanel) return;
  const prefs = practicePreferences ? practicePreferences.getPerspective() : PracticePreferences.DEFAULTS.perspective;
  const keys = currentHotkeys().editPerspective || [];
  const keyText = keys[0] ? ` (${Hotkeys.label(keys[0])})` : '';
  for (const button of perspectivePanel.querySelectorAll('.perspective-mode-button')) {
    const mode = Number(button.dataset.mode);
    const count = prefs.strokes[PERSPECTIVE_STROKE_KEYS[mode]];
    const name = mode === 0 ? 'Guides off' : `${mode}-point perspective`;
    button.setAttribute('aria-pressed', String(mode === perspectiveState.mode));
    button.querySelector('.perspective-mode-count').textContent = String(count);
    button.title = `${name}: ${count} ${count === 1 ? 'stroke' : 'strokes'}`;
    button.setAttribute('aria-label', button.title);
  }
  const edit = document.getElementById('perspective-edit');
  const randomize = document.getElementById('perspective-randomize');
  if (edit) {
    edit.disabled = perspectiveState.mode === 0;
    edit.setAttribute('aria-pressed', String(perspectiveState.editing));
    edit.title = `Edit points${keyText}`;
    edit.setAttribute('aria-label', edit.title);
  }
  if (randomize) {
    randomize.disabled = perspectiveState.mode === 0;
    randomize.title = 'Randomize points';
    randomize.setAttribute('aria-label', randomize.title);
  }
}

if (perspectivePanel) {
  perspectivePanel.addEventListener('click', (e) => {
    const button = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!button || button.disabled) return;
    if (button.classList.contains('perspective-mode-button')) setPerspectiveMode(Number(button.dataset.mode));
    else if (button.id === 'perspective-edit') togglePerspectiveEditing();
    else if (button.id === 'perspective-randomize') randomizePerspective();
  });
  // The tooltips name the key, which can be changed in Settings -> Hotkeys.
  perspectivePanel.addEventListener('pointerenter', updatePerspectivePanel);
}

// --- Settings -> Guides ---

// Called by renderSettingsView (10-data-settings.js) after the Brush card.
function appendGuidesCard(container) {
  const section = createStatsSection('Guides', 'Perspective, visual only');
  const prefs = practicePreferences ? practicePreferences.getPerspective() : PracticePreferences.DEFAULTS.perspective;
  section.appendChild(createStatsElement('div', 'settings-reset-description',
      'About this many lines show from each point; up to twice as many show as you zoom and pan. The strength is fixed: it never changes with practice.'));
  PERSPECTIVE_AXES.forEach((axis) => {
    const label = `${axis.toUpperCase()} point lines`;
    const row = createStatsElement('div', 'settings-slider-row');
    row.appendChild(createStatsElement('span', 'settings-slider-label', label));
    row.appendChild(createMiniSlider({
      label,
      min: PracticePreferences.MIN_PERSPECTIVE_LINES, max: PracticePreferences.MAX_PERSPECTIVE_LINES, step: 1,
      value: prefs.lines[axis],
      format: (n) => String(n),
      onInput: (n) => { if (practicePreferences) practicePreferences.setPerspectiveLines(axis, n); schedulePerspectiveRedraw(); }
    }));
    section.appendChild(row);
  });
  const strengthRow = createStatsElement('div', 'settings-slider-row');
  strengthRow.appendChild(createStatsElement('span', 'settings-slider-label', 'Guide strength'));
  strengthRow.appendChild(createMiniSlider({
    label: 'Guide strength',
    min: PracticePreferences.MIN_PERSPECTIVE_STRENGTH, max: PracticePreferences.MAX_PERSPECTIVE_STRENGTH, step: 1,
    value: prefs.strength,
    format: (n) => `${n}%`,
    onInput: (n) => { if (practicePreferences) practicePreferences.setPerspectiveStrength(n); schedulePerspectiveRedraw(); }
  }));
  section.appendChild(strengthRow);
  container.appendChild(section);
}

updatePerspectivePanel();
renderPerspective();
```

### 4.36 `docs/ideas/perspective_tools.txt`: what the sandbox covers

This file already exists (a starting list of ideas). Keep it and add a status note at the end.

Find:

```
- Fisheye or curvilinear perspective: leave out until the straight kind works.
```

Replace with:

```
- Fisheye or curvilinear perspective: leave out until the straight kind works.

Built so far (the perspective sandbox, js/app/26-perspective-guides.js; see docs/PROJECT_OVERVIEW.md, Perspective guides)
- Guides: Off / 1 / 2 / 3 point, a horizon and vanishing points drawn as a web of faint lines under the strokes. They only guide, never snap. They pan, zoom and rotate with the canvas and are saved with the view (art-trainer-view), not in backups.
- Edit points (key G) drags the points; Randomize moves only the current mode's points. Each mode keeps its own points.
- A plain stroke count for each mode, in the preferences record. No "degrees off" number and no score.
- Settings -> Guides: lines from each point and the guide strength.

Still open from the list above
- Perspective prompts, the perspective grid, stacked boxes and cylinders, the descriptive stats (lines toward each point, "where your lines would meet"), perspective rule wording, 4-point (fisheye) and 5-point guides, and rotating objects (a form prompt that turns after every completed trace until all its views have been drawn).
```

## 5. Apply the edits with the script (do not hand-edit sections 4.1 to 4.19 and 4.21 to 4.36)

Line endings are CRLF in every file, and a multi-line Find typed into an editing tool misses in a CRLF file. So the edits are applied by a script that reads every Find, Replace with and Create with block of section 4 from this plan, matches each Find against the file with its own line endings, and writes the file back with the same line endings. New files are written with CRLF. Section 4.20 (`config.js`) is done by hand.

The documentation edits (`docs/PROJECT_OVERVIEW.md` and `docs/DESIGN_LANGUAGE.md`) are in section 8 and are applied by the same script.

Save the Python below outside the repo (for example in your scratchpad folder) as `apply_perspective_plan.py`. Run it twice: first `check`, then `apply`. Use forward slashes in the path.

```
python -I apply_perspective_plan.py check C:/Users/taifalbadri/Desktop/art-trainer
python -I apply_perspective_plan.py apply C:/Users/taifalbadri/Desktop/art-trainer
```

`check` prints one line per Find with a count of `1` and one line per new file, then `all finds match once`. If any count is not 1, or it raises an error, stop and report: do not guess and do not edit by hand. `apply` checks everything first and writes nothing unless every Find matches exactly once and no new file exists yet.

```python
import io, os, re, sys

sys.stdout.reconfigure(encoding='utf-8')
mode, root = sys.argv[1], sys.argv[2]
plan_path = root + '/docs/implementation-plans/ART_TRAINER_PERSPECTIVE_SANDBOX_PLAN.md'
plan = io.open(plan_path, encoding='utf-8', newline='').read().replace('\r\n', '\n').split('\n')

def grab(i):
    while not plan[i].startswith('```'):
        i += 1
    j = i + 1
    buf = []
    while not plan[j].startswith('```'):
        buf.append(plan[j])
        j += 1
    return '\n'.join(buf), j + 1

pairs = []
creates = []
cur = None
i = 0
while i < len(plan):
    line = plan[i]
    if line.startswith('## '):
        cur = None
    if line.startswith('### '):
        m = re.match(r'### (?:4|8)\.\d+ .*?`([^`]+)`', line)
        cur = m.group(1) if m else None
    if cur and line.rstrip() == 'Find:':
        find, i = grab(i)
        while plan[i].rstrip() != 'Replace with:':
            i += 1
        repl, i = grab(i)
        pairs.append((cur, find, repl))
        continue
    if cur and line.rstrip() == 'Create with:':
        body, i = grab(i)
        creates.append((cur, body))
        continue
    i += 1

by_file = {}
for path, find, repl in pairs:
    by_file.setdefault(path, []).append((find, repl))

out = {}
for path, items in by_file.items():
    raw = io.open(root + '/' + path, encoding='utf-8', newline='').read()
    crlf = '\r\n' in raw
    if crlf:
        assert raw.count('\r\n') == raw.count('\n'), path + ': mixed line endings'
    else:
        assert '\r' not in raw, path + ': stray carriage return'
    text = raw.replace('\r\n', '\n')
    for find, repl in items:
        n = text.count(find)
        print(path, n, find[:50].replace('\n', ' | '))
        assert n == 1, 'expected exactly one match'
        text = text.replace(find, repl)
    out[path] = text.replace('\n', '\r\n') if crlf else text

for path, body in creates:
    exists = os.path.exists(root + '/' + path)
    print('create', path, 'exists' if exists else 'new')
    assert not exists, path + ' already exists'
    out[path] = body.replace('\n', '\r\n') + '\r\n'

print('all finds match once' if mode == 'check' else 'writing')
if mode == 'apply':
    for path, text in out.items():
        io.open(root + '/' + path, 'w', encoding='utf-8', newline='').write(text)
        print('wrote', path)
```

After `apply`:

- Edit `config.js` by hand (section 4.20).
- Run `node --check js/app/26-perspective-guides.js`, `node --check js/core/view-zoom.js`, `node --check js/practice/practice-preferences.js` and `node --check js/core/hotkeys.js`: all must print nothing.
- `git diff --stat` should list only the files in section 3 as changed, and `git status` should show `js/app/26-perspective-guides.js` as new.

## 6. Do not

- Do not commit.
- Do not make the guides snap, score, count "degrees off" or change with progress. The counts are plain numbers.
- Do not add a new storage key. The guide points go in `art-trainer-view`, the counts and settings in the preferences record.
- Do not add a new design value. Use the variables in `docs/DESIGN_LANGUAGE.md`.
- Do not use `backdrop-filter`, ES modules, `fetch` or any network call.
- Do not change recognition, prompts, statistics, `fillTaperedSegment`, the stroke data or Clear Canvas.
- Do not edit any file not listed in section 3.

## 7. Hand tests

Turn "Panels thin out when the mouse is away" off and on for the panel tests.

- **Panel.** A panel with Off, 1, 2, 3 (a count under each, all 0) and Edit points and Randomize sits under the prompt card (or at the top right when the card is closed), the same width as the card. Edit points and Randomize are dimmed and do nothing while Off is chosen.
- **1-point.** Press 1: faint lines fan out from a point in the middle of the window, with one stronger level line (the horizon) through it. Pan, zoom with the wheel and rotate the canvas: the guides move with the drawing and the lines do not slide or shimmer as you pan. At high zoom the fan is still full, and zoomed out far it does not become a solid white blur at the default strength.
- **2-point.** Press 2: two points, one on each side of the middle, on a level horizon, with a stronger horizon line through both. Pan until a point is far off screen: lines from it still cross the window (about N to 2N of them), spread evenly, and more lines appear (and none vanish) as you zoom in.
- **3-point.** Press 3 after 2: the two points stay where they were and a third appears below them with a stronger line toward the middle of the horizon. Press 3 with no earlier 2-point: three points are placed.
- **Each mode keeps its points.** In 2-point, drag a point somewhere else (Edit points), press 1, then 2 again: the dragged point is where you left it. Press Off: the guides disappear. Press 2: they come back where they were. Reload (Ctrl+F5): the mode and every mode's points are back.
- **Edit points.** With a mode on, press Edit points (or `G`): a round handle (X, Y, Z) shows on each point inside the window and the button is lit. Drag a handle: the point and its lines follow the pointer and the other points stay. No stroke starts when a handle is pressed, the brush ring is hidden over a handle and the pointer shows a grab hand. Press `G` again: the handles go. Off turns Edit points off. A point outside the window has no handle; zoom out to reach it. F12 hides the handles but not the guides. `G` does nothing while Off, while a button has focus or while a stroke is being drawn.
- **Randomize.** In 1, 2 and 3-point press Randomize several times: the horizon is mostly inside the view, sometimes high or low; two points are on the horizon and not both on the same side; the distance varies from close to very far; the third point is above or below. Only the current mode changes (check by switching to another mode that was already placed). Reload: it stays.
- **Counts.** Draw 5 strokes in 2-point and 3 in Off: the counts under 2 and Off show 5 and 3 and the Strokes total in the HUD went up by 8. A dot or a zero-length click counts for neither. The counts stay after a reload and come back after Export all then Import all. Nothing else in the app changes with them.
- **Clear Canvas.** The guides stay and the counts stay.
- **Settings → Guides.** After Brush: a card with three line sliders (X, Y, Z point lines, 2 to 40) and Guide strength (5% to 100%). Moving a slider changes the guides at once, and the values are kept after a reload. Guide strength 100%: the guides are bright but still under the strokes. Strokes are always drawn over the guides. A fresh start or an old backup gives 8 lines and 25%.
- **Hotkeys.** Settings → Hotkeys has a ninth row, "Edit guide points", with `G` and an empty box. Rebind it: the new key works and the panel tooltip names it. The Shortcuts list (`M`) has "Edit guide points". Reset hotkeys brings `G` back.
- **Receding.** With the setting on: the panel rests as a 12px dimmed bar on the right edge under the card's bar, opens when the mouse comes near, closes when it leaves, at the same speed as the prompt card. With it off the panel is always open. While the panel is open its buttons work. A window 600px high or less: the panel rests as a bar even with the setting off and opens when the mouse is near.
- **Compact.** Make the window 780px high: the panel is one row (four mode buttons with counts, then two icon buttons with tooltips naming Edit points and the key). At 900px high it is two rows with text buttons.
- **Narrow and short.** At about 400px wide and at 400px high: no overflow, the panel stays inside the window and does not overlap the HUD badly (report any overlap rather than fixing it).
- **Backups.** Export all: the preferences contain `perspective` with the counts, lines and strength, and the file does not contain the points. Import an older backup (no `perspective`): it imports and the counts are 0.
- **No regressions.** Drawing, panning, zoom, rotation, glide, prompts, tracing (the trace guide still shows behind the strokes), the notes box and Settings behave as before. No error in the console.

## 8. Documentation edits

These are applied by the same script (their headings name the file).

### 8.1 `docs/DESIGN_LANGUAGE.md`: radii

Find:

```
| 10px | cards and the HUD: prompt card, HUD, rotation reset |
```

Replace with:

```
| 10px | cards and the HUD: prompt card, perspective panel, HUD, rotation reset |
```

### 8.2 `docs/DESIGN_LANGUAGE.md`: circles

Find:

```
| 50% | circles (cursor, close button) |
```

Replace with:

```
| 50% | circles (cursor, close button, the handles of the perspective guide points) |
```

### 8.3 `docs/DESIGN_LANGUAGE.md`: exception for the guides

Find:

```
- **Notes box:** dashed border.
```

Replace with:

```
- **Notes box:** dashed border.
- **Perspective guides:** the lines are drawn by JavaScript on `#perspective-guide-layer` (`js/app/26-perspective-guides.js`) in `--text-color`, 1px wide, at the strength set in Settings → Guides (a plain percent, never changed by practice); the strong line (horizon) is twice that strength. The handles of the points (`.perspective-handle`, 28px circles) use `--panel-bg-solid`, `--border-strong`, `--shadow-panel` and a `--surface-2` tint laid on top on hover, and do not use `.ui-element`, so they follow the pointer without the 0.3s transform transition.
```

### 8.4 `docs/DESIGN_LANGUAGE.md`: the panel at rest

Find:

```
| Rule line, storage warning, notes box | do not recede |
```

Replace with:

```
| Perspective panel | the same as the prompt card with no prompt running: a 12px bar on the right edge under the card, with the same line, dim and 400ms. On a window 600px high or less it rests even while the Interface setting is off |
| Rule line, storage warning, notes box | do not recede |
```

### 8.5 `docs/PROJECT_OVERVIEW.md`: the screen map

Find:

```
When the mouse is away the card rests as a thin bar on its right edge (when Settings → Interface → Panels thin out is on); while a prompt is running, only its preview stays.
```

Replace with:

```
When the mouse is away the card rests as a thin bar on its right edge (when Settings → Interface → Panels thin out is on); while a prompt is running, only its preview stays. Under the card sits the **perspective panel** (`#perspective-panel`, see Perspective guides in section 3).
```

### 8.6 `docs/PROJECT_OVERVIEW.md`: the hotkeys list

Find:

```
Hide or show interface (F12) and the Shortcuts list (`M`).
```

Replace with:

```
Hide or show interface (F12), the Shortcuts list (`M`) and Edit guide points (`G`).
```

### 8.7 `docs/PROJECT_OVERVIEW.md`: the new section

Find:

```
### Stats modal
```

Replace with:

```
### Perspective guides

A sandbox for practising perspective (`js/app/26-perspective-guides.js`, the panel in `index.html` under the prompt card, styles at the end of `css/prompt-card.css`, the guide layer and handles in `css/base-and-toolbar.css`). It is a guide, never a judge: the lines never snap, nothing is scored, and the strength never changes with practice.

- **Modes.** The panel's mode strip is **Off**, **1**, **2**, **3** (points). The guides are a horizon and vanishing points (VPs) in world space, drawn on `#perspective-guide-layer` under the strokes, so they pan, zoom and rotate with the drawing. Each mode keeps its own points; Off hides the guides and keeps every point; Clear Canvas leaves them alone. When a mode is first switched on its points are placed around the middle of the view (1-point in the middle, 2-point about 0.9 of a screen-width out on each side, 3-point the 2-point pair plus a third below).
- **The web.** Each VP shows lines on a lattice fixed to the world (a step of PI / 2^m, anchored at the horizon, or for the third point at the line to the middle of the horizon), so lines do not swim while panning. m is the smallest power for which at least N lines cross the window, so between N and 2N are visible even for a VP far off screen. One line per VP is stronger: the horizon (the line through the first two points; in 1-point a world-level line), and for the third point the line to the middle of the horizon.
- **Edit points** (a toggle, default key `G`, the action `editPerspective`, only while a mode is on) shows a round handle (X, Y, Z) on each point that is inside the window; dragging moves the point. **Randomize** gives the current mode new points: a horizon mostly inside the view (sometimes high or low), two points on it spread so the box between them is not extreme, a third well above or below, at a distance from about one to about six screens.
- **Counts.** Under each mode button is a plain count of the strokes drawn in that mode (Off too). A stroke counts only when it also counts in the Strokes total (`recordPerspectiveStroke`, called by `finishStroke`). It is descriptive: no goals or thresholds.
- **Settings → Guides** (after Brush): mini sliders for the lines from the X, Y and Z points (2 to 40, default 8) and the guide strength (5% to 100%, default 25%).
- **Storage.** The mode and every mode's points are saved in `art-trainer-view` (`ViewZoom`, written by `saveViewNow`) and are not in backups. The counts, line counts and strength are in the `perspective` field of the preferences record and are carried by Export all and Import all.
- **The panel** recedes like the prompt card. Windows 820px high or less show it compact (one row, icon buttons, tooltips with the key); windows 600px high or less always rest it as a bar (`perspectivePanelRests` in `js/app/13-render-and-strokes.js`).
- **Not built yet:** 4-point (fisheye), 5-point, perspective prompts and rotating objects; see `docs/ideas/perspective_tools.txt`.

### Stats modal
```

### 8.8 `docs/PROJECT_OVERVIEW.md`: the preferences record

Find:

```
  lastExportRequestedAtMs: null,
  rules: { nextId: 1, items: [
```

Replace with:

```
  perspective: { strokes: { off: 0, one: 0, two: 0, three: 0 }, lines: { x: 8, y: 8, z: 8 }, strength: 25 },   // perspective guides: strokes drawn in each mode, lines from each point, strength in percent; optional on load: saves and backups without it load as these defaults
  lastExportRequestedAtMs: null,
  rules: { nextId: 1, items: [
```

### 8.9 `docs/PROJECT_OVERVIEW.md`: the methods

Find:

```
`setHotkeys`, `getHotkeys`, `resetHotkeys`,
```

Replace with:

```
`setHotkeys`, `getHotkeys`, `resetHotkeys`, `getPerspective`, `setPerspectiveLines`, `setPerspectiveStrength`, `addPerspectiveStroke`,
```

### 8.10 `docs/PROJECT_OVERVIEW.md`: no reset row

Find:

```
`thinnestLine` is not changed by any reset row either.
```

Replace with:

```
`thinnestLine` is not changed by any reset row either. `perspective` is not changed by any reset row either.
```

### 8.11 `docs/PROJECT_OVERVIEW.md`: the view key

Find:

```
art-trainer-view                       zoom and camera (a viewing preference)
```

Replace with:

```
art-trainer-view                       zoom, camera and perspective guide points (a viewing preference)
```

### 8.12 `docs/PROJECT_OVERVIEW.md`: the script list

Find:

```
(`appendHotkeysCard`, `assignHotkey`, `cancelHotkeyRecording`).
```

Replace with:

```
(`appendHotkeysCard`, `assignHotkey`, `cancelHotkeyRecording`).
- `26-perspective-guides.js` — the perspective guides: the web of lines, the points, Edit points, Randomize, the panel and the Settings → Guides card (`setPerspectiveMode`, `renderPerspective`, `togglePerspectiveEditing`, `randomizePerspective`, `recordPerspectiveStroke`, `appendGuidesCard`).
```

### 8.13 `docs/PROJECT_OVERVIEW.md`: the hand-test map

Find:

```
| Hotkeys (`js/core/hotkeys.js`, `17-view-controls.js`, `25-hotkeys-settings.js`, Settings → Hotkeys, Shortcuts list) |
```

Replace with:

```
| Perspective guides (`26-perspective-guides.js`, the panel in `index.html`, `css/prompt-card.css`, `view-zoom.js`, `practice-preferences.js`) | Off, 1, 2 and 3 point give a horizon and points with a web of faint lines under the strokes; the guides move with the drawing and the lines do not shimmer while panning; far-off points still show about N lines; each mode keeps its points and they survive a reload; Edit points (`G`) shows handles you can drag, none start a stroke; Randomize changes only the current mode; the counts under the buttons count only strokes that also count in Strokes and survive Export all and Import all; Clear Canvas leaves the guides; Settings → Guides sliders work; the panel recedes like the prompt card, is one row at 780px high and a bar at 560px high; no error in the console (section 7 of `docs/implementation-plans/ART_TRAINER_PERSPECTIVE_SANDBOX_PLAN.md` has the full list). |
| Hotkeys (`js/core/hotkeys.js`, `17-view-controls.js`, `25-hotkeys-settings.js`, Settings → Hotkeys, Shortcuts list) |
```

### 8.14 `docs/PROJECT_OVERVIEW.md`: eight rows

Find:

```
Settings → Hotkeys has a card with eight rows
```

Replace with:

```
Settings → Hotkeys has a card with nine rows
```

### 8.15 `docs/PROJECT_OVERVIEW.md`: script counts

Find:

```
**App scripts 01 to 25**
```

Replace with:

```
**App scripts 01 to 26**
```

### 8.16 `docs/PROJECT_OVERVIEW.md`: the folder map

Find:

```
app scripts 01–25, loaded in order (below)
```

Replace with:

```
app scripts 01–26, loaded in order (below)
```

### 8.17 `docs/PROJECT_OVERVIEW.md`: the script section

Find:

```
The app script is split into 25 plain scripts.
```

Replace with:

```
The app script is split into 26 plain scripts.
```

### 8.18 `docs/PROJECT_OVERVIEW.md`: known limits

Find:

```
- **Notes are stored but not shown anywhere yet, and cannot be deleted in the app.**
```

Replace with:

```
- **Notes are stored but not shown anywhere yet, and cannot be deleted in the app.**
- **Perspective guide points are not in backups.** They are saved with the view (`art-trainer-view`), like the zoom. The counts and settings are in backups.
- **Perspective guide handles outside the window are not shown.** Zoom out or pan to reach a far point, or press Randomize. The 1-point horizon is world-level, so it looks tilted while the canvas is rotated.
```

## 9. If something goes wrong

- A Find that does not match once: stop and report the file and the first 50 characters; the plan was written against the files at version 0.12.1.
- If the panel overlaps the HUD on a short window, report the window size and the panel height rather than changing the thresholds (820px and 600px in `css/prompt-card.css` and `js/app/13-render-and-strokes.js`).
- If the guides look too strong or too faint at the default, report what you saw; the defaults (8 lines, 25%) are in `js/practice/practice-preferences.js` (`DEFAULTS`).
