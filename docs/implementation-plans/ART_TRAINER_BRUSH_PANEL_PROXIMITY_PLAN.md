# Art Trainer — brush panel: hide the "knob", and collapse to a thin bar when the mouse is away

Follows `ART_TRAINER_BRUSH_SIZE_FILL_BAR_PLAN.md` (already implemented).

## Why (user)
1. There is a round "knob" visible on the panel at the fill edge. Remove it.
2. When the mouse is near the panel it is as it is now (48 px wide). When the mouse is not near, it shrinks to 25% of that width (12 px) and the number fades out.

## Facts (verified)
- The slider's own thumb is already `width:0; height:0; background:transparent` (`css/hud.css`, `.slider-wrapper input[type=range]::-webkit-slider-thumb`), so it cannot be what is showing. The round thing in the user's screenshot sits exactly where the mouse was (the fill edge, where they had just clicked). It is the brush-size cursor ring: `#custom-cursor` (`css/cursor-and-glide.css`: `position:fixed; z-index:9999; border-radius:50%; border:1px solid rgba(255,255,255,.9); box-shadow:0 0 4px rgba(0,0,0,.8)`), moved to the mouse by the window `pointermove` handler in `js/app/16-input-pointer.js` (line ~85) and sized by `updateCursorSize()` in `js/app/13-render-and-strokes.js`. Over the white fill it looks like a grey-rimmed knob. Nothing hides it over UI today.
- `css/base-and-toolbar.css`: `.ui-element { transition: opacity .3s ease, transform .3s ease !important; }` (line 64) and `.toolbar` (line 108) which now has `--brush-panel-height:280px; width:48px; height:var(--brush-panel-height); overflow:hidden; border-radius:12px; position:absolute; left:24px; top:50%; transform:translateY(-50%)`. Because of the `!important`, a plain `transition` on `.toolbar` would be ignored, and `.toolbar` comes later in the file than `.ui-element` (equal specificity), so a `.toolbar { transition: … !important }` that lists all three properties wins.
- `css/hud.css` lines ~154–167: `.slider-wrapper`, `.size-fill`, `.size-display` (the light copy of number + "px", `id="size-display"`), `.size-display-inverted` (dark copy, clipped), `.size-number`, `.size-unit`, and the transparent range input (`width:var(--brush-panel-height); height:48px; rotate(-90deg)`).
- `js/app/13-render-and-strokes.js` (lines ~552–578): the `input` listener, `const toolGroup = document.querySelector('.tool-group')`, `updateBrushSizeReadout()`, one call to it, and the wheel handler. `isDrawing` and `isPanning` are global flags (`js/app/01-state.js`).
- Nothing else touches the toolbar width.

## Design
- Collapsed (default, mouse away): panel 12 px wide (25% of 48), same height and left edge, the white fill still visible inside it, number and "px" faded out (opacity 0).
- Expanded (mouse near, or while dragging the slider): 48 px wide as now, number visible. Width and number change with a short smooth transition (200 ms ease).
- "Near" = the pointer is within `BRUSH_PANEL_NEAR_CSS_PX` (48 px, a named constant at the top of the new JS block) of the panel's expanded area (48 px wide, full height). It is measured against the expanded size, so the panel does not flicker at its own edge. Mouse and pen only; a touch screen cannot hover, so with `@media (hover: none)` the panel stays expanded.
- Not expanded by hover while a stroke is being drawn or the canvas panned (`isDrawing || isPanning`), so it does not pop open while the user draws near the left edge. While the slider itself is being dragged it stays expanded even if the pointer leaves the panel.
- The brush cursor ring is hidden while the pointer is over the panel (expanded area) or while the slider is being dragged; the normal system pointer shows there (the range input has `cursor:pointer`).
- Same behaviour every time; it never depends on anything but pointer position.

## Changes

### 1. `css/base-and-toolbar.css` (`.toolbar` rule only)
- Add `--brush-panel-width:48px; --brush-panel-collapsed-width:12px;` next to `--brush-panel-height`.
- `width:48px;` becomes `width:var(--brush-panel-collapsed-width);`.
- Add `transition: opacity 0.3s ease, transform 0.3s ease, width 0.2s ease !important;` to the rule (all three properties, so the existing fade and transform behaviour stays as it is).
- Add a new rule right after it: `.toolbar.is-expanded { width:var(--brush-panel-width); }`
- Add right after that: `@media (hover: none) { .toolbar { width:var(--brush-panel-width); } }`

### 2. `css/hud.css` (next to the slider block)
- `.size-display`: add `opacity:1; transition:opacity 0.2s ease;`
- Add: `.toolbar:not(.is-expanded) .size-display { opacity:0; }` and, inside the same `@media (hover: none)` idea, `@media (hover: none) { .toolbar .size-display { opacity:1; } }`
- Add: `.custom-cursor.is-over-brush-panel { visibility:hidden; }`
- Nothing else changes in the slider rules (the thumb stays `0 × 0`).

### 3. `js/app/13-render-and-strokes.js` (new block right after the wheel handler, before `inputSurface.addEventListener('contextmenu', …)`)
```js
// Brush panel: thin when the mouse is away, full width when it is near (or while dragging it).
const BRUSH_PANEL_NEAR_CSS_PX = 48;
const brushPanel = document.querySelector('.toolbar');
let brushPanelDragging = false, brushPanelPointer = null;
function updateBrushPanelProximity() {
  if (!brushPanel) return;
  const rect = brushPanel.getBoundingClientRect();
  const fullWidth = parseFloat(getComputedStyle(brushPanel).getPropertyValue('--brush-panel-width')) || 48;
  const p = brushPanelPointer;
  const inside = !!p && p.x >= rect.left && p.x <= rect.left + fullWidth && p.y >= rect.top && p.y <= rect.bottom;
  const near = !!p && p.x >= rect.left - BRUSH_PANEL_NEAR_CSS_PX && p.x <= rect.left + fullWidth + BRUSH_PANEL_NEAR_CSS_PX
    && p.y >= rect.top - BRUSH_PANEL_NEAR_CSS_PX && p.y <= rect.bottom + BRUSH_PANEL_NEAR_CSS_PX;
  const busy = isDrawing || isPanning;
  brushPanel.classList.toggle('is-expanded', brushPanelDragging || inside || (near && !busy));
  customCursor?.classList.toggle('is-over-brush-panel', brushPanelDragging || inside);
}
window.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; brushPanelPointer = { x:e.clientX, y:e.clientY }; updateBrushPanelProximity(); });
document.documentElement.addEventListener('mouseleave', () => { brushPanelPointer = null; updateBrushPanelProximity(); });
brushSizeInput.addEventListener('pointerdown', () => { brushPanelDragging = true; updateBrushPanelProximity(); });
window.addEventListener('pointerup', () => { if (brushPanelDragging) { brushPanelDragging = false; updateBrushPanelProximity(); } });
window.addEventListener('pointercancel', () => { if (brushPanelDragging) { brushPanelDragging = false; updateBrushPanelProximity(); } });
updateBrushPanelProximity();
```
Notes for Haiku: the `inside` test uses `rect.top/bottom` of the toolbar, which stays the same while it grows sideways; `rect.left` is fixed (24 px). Keep this as its own listener; do NOT edit `js/app/16-input-pointer.js`. The existing `pointerup` blur handler in `js/app/17-view-controls.js` stays. If `isDrawing` or `isPanning` is not defined as a global at that point (it is declared in `01-state.js`, loaded earlier), stop and report.

### 4. `docs/PROJECT_OVERVIEW.md`
- Line 57 (Left middle: the toolbar): add that the panel is thin (12 px, a quarter of its width) with the number faded out while the mouse is away, grows to 48 px with the number when the mouse is within about 48 px of it or while it is dragged (it does not open by itself while drawing or panning, and stays full width on touch-only screens), and that the brush cursor ring is hidden while over it.
- Update the brush-size panel hand-test row (added earlier) with: move the mouse away, the panel thins to a quarter width and the number fades out; move near, it widens and the number fades in; drag from the panel and leave it, it stays wide until release; while drawing near it, it stays thin; no round knob or ring shows on the panel.
- Report each edit.

## Do NOT change
Any other file or rule. Do not change the slider range, wheel behaviour, the cursor ring elsewhere, drawing or panning. No tests, no commits.

## Rules for Haiku
Allowed files: `css/base-and-toolbar.css`, `css/hud.css`, `js/app/13-render-and-strokes.js`, `docs/PROJECT_OVERVIEW.md`. If the code does not match the Facts, stop and report. Run `node --check js/app/13-render-and-strokes.js` and report it.

## Hand test (user)
1. Mouse far from the panel: it is a thin bar (about a quarter of its usual width), the white fill still shows, no number.
2. Move the mouse toward it: when you get within about 48 px it widens smoothly and the number fades in.
3. Over the panel: no round ring anywhere on it, only the normal pointer; click and drag works as before, also past the panel edge until you release, and it stays wide while you drag.
4. Draw or pan near the left edge: the panel does not pop open by itself.
5. Wheel over the panel still changes the size by 1.
6. Tune: the trigger distance is `BRUSH_PANEL_NEAR_CSS_PX`; the widths are `--brush-panel-width` and `--brush-panel-collapsed-width`; the speed is the `width 0.2s` in `.toolbar`.
