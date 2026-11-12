# Art Trainer — brush size slider becomes a full-panel fill bar

## Why (user)
- The brush-size panel (left middle) should be exactly as wide as the Save / Clear buttons above it.
- A press anywhere on the panel sets the size and starts a drag (the "knob" is the whole panel width, so it behaves as it looks).
- Look: the "knob" is now a white fill that goes from the very bottom of the panel up to the current value. The number sits at the vertical centre of the whole panel with "px" under it. The number and the "px" invert wherever the white fill is behind them (dark on white, light on dark).
- After a click anywhere, the fill edge jumps to the click point and dragging continues from there.

## Facts (verified)
- `index.html` lines 45–52: `<div class="toolbar ui-element"><div class="tool-group"><div class="slider-wrapper"><input type="range" id="brush-size" min="1" max="100" value="1"></div><div class="size-display" id="size-display">1px</div></div></div>`.
- `css/base-and-toolbar.css` lines 108–130: `.toolbar { position:absolute; top:50%; left:24px; transform:translateY(-50%); background:var(--panel-bg); border:1px solid var(--panel-border); border-radius:16px; padding:16px 12px; box-shadow:0 8px 32px rgba(0,0,0,.1); display:flex; flex-direction:column; gap:16px; align-items:center; z-index:10; }` and `.tool-group { display:flex; flex-direction:column; align-items:center; gap:12px; }`. The Save and Clear buttons (`.top-left-save`, `.top-left-clear`, same file) are `left:24px; width:48px; height:48px; border-radius:12px`. Global `* { box-sizing:border-box }`. `--text-color:#ffffff`, `--panel-bg: rgba(20,20,20,.88)`.
- `css/hud.css` lines 154–201: `.slider-wrapper` (24×200, margin 10px 0), `.slider-wrapper input[type=range]` (200×24, absolutely centred, `transform: translate(-50%,-50%) rotate(-90deg)` so minimum is at the bottom), its `::-webkit-slider-thumb` (16 px round) and `::-webkit-slider-runnable-track` (4 px), `:focus {outline:none}`, and `.size-display` (14 px, opacity .7, width 40 px).
- `js/app/01-state.js` line 22: `const sizeDisplay = document.getElementById('size-display');`. `js/app/13-render-and-strokes.js` line 552: `brushSizeInput.addEventListener('input', e => { sizeDisplay.textContent = \`${e.target.value}px\`; updateCursorSize(); });` and line 557 `const toolGroup = document.querySelector('.tool-group');` with a wheel handler that changes the value by 1 and dispatches an `input` event (this keeps working unchanged). `sizeDisplay` is used nowhere else (grep).
- `js/app/17-view-controls.js` line 154: a `pointerup` handler blurs any `input[type="range"]` after a drag (keeps working unchanged).
- No other stylesheet, script or media query touches the toolbar, slider or readout.

## Design
Keep the native `<input type="range">` (so drag, click-to-set, keyboard, the `input` event and the wheel handler all keep working), but make it a transparent hit area covering the whole panel, and draw the visuals in layers beneath it:
1. the panel (the `.toolbar` itself) is 48 px wide (same as the buttons) and 280 px tall with 12 px corners (same as the buttons), `overflow:hidden`, no padding;
2. a white fill (`.size-fill`) anchored at the bottom whose height is the value as a percentage, driven by a CSS variable `--size-fill`;
3. the number + "px" centred in the panel, drawn twice: a light copy (visible on the dark part) and a dark copy that is clipped to only the part over the white fill. The text therefore flips colour exactly at the fill edge, even mid-glyph;
4. the invisible range input on top, rotated like today, sized 280 × 48 before rotation so that after the -90° turn it covers the full 48 × 280 panel. Its thumb is 0 px and its track is transparent and 100 % tall, so a press anywhere on the panel counts, and the value maps linearly over the full height (bottom = 1, top = 100).
The fill is `(value - min) / (max - min)`, so the fill edge sits exactly under the pointer; at the minimum (1 px) it is empty.

## Changes

### 1. `index.html` (lines 45–52 only)
Replace the toolbar's inner markup by:
```html
<div class="toolbar ui-element">
  <div class="tool-group">
    <div class="slider-wrapper">
      <div class="size-fill" aria-hidden="true"></div>
      <div class="size-display" id="size-display"><span class="size-number">1</span><span class="size-unit">px</span></div>
      <div class="size-display size-display-inverted" aria-hidden="true"><span class="size-number">1</span><span class="size-unit">px</span></div>
      <input type="range" id="brush-size" min="1" max="100" value="1" aria-label="Brush size">
    </div>
  </div>
</div>
```
(the input stays LAST so it is on top and receives every press). Change nothing else in the file.

### 2. `css/base-and-toolbar.css`
- `.toolbar`: keep `position:absolute; top:50%; left:24px; transform:translateY(-50%); background; border; box-shadow; z-index:10`. Change `border-radius:16px` to `12px`; remove `padding`, `display:flex`, `flex-direction`, `gap` and `align-items`; add `--brush-panel-height:280px; width:48px; height:var(--brush-panel-height); overflow:hidden;`.
- `.tool-group`: replace its declarations with `width:100%; height:100%;`.
- Leave `.tool-label`, Save and Clear rules untouched.

### 3. `css/hud.css` (lines 154–201: replace the slider and readout block with this; leave the rest of the file alone)
```css
.slider-wrapper { position:relative; width:100%; height:100%; }
.size-fill { position:absolute; left:0; right:0; bottom:0; height:var(--size-fill, 0%); background:#ffffff; pointer-events:none; }
.size-display { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:2px; color:var(--text-color); font-variant-numeric:tabular-nums; pointer-events:none; }
.size-display-inverted { color:#000000; clip-path:inset(calc(100% - var(--size-fill, 0%)) 0 0 0); }
.size-number { font-size:18px; font-weight:600; line-height:1; }
.size-unit { font-size:11px; font-weight:500; line-height:1; opacity:.75; }
.slider-wrapper input[type=range] {
  -webkit-appearance:none; appearance:none; margin:0; background:transparent; cursor:pointer;
  width:var(--brush-panel-height); height:48px;
  position:absolute; top:50%; left:50%; transform:translate(-50%, -50%) rotate(-90deg);
}
.slider-wrapper input[type=range]::-webkit-slider-runnable-track { height:100%; background:transparent; border:none; }
.slider-wrapper input[type=range]::-webkit-slider-thumb { -webkit-appearance:none; width:0; height:0; border:none; box-shadow:none; background:transparent; }
.slider-wrapper input[type=range]:focus { outline:none; }
```
The old `.slider-wrapper`, thumb, track and `.size-display` rules are removed (they are replaced, not kept alongside).

### 4. `js/app/13-render-and-strokes.js` (the `input` listener near line 552 and the `toolGroup` line)
- Add (after the `const toolGroup = ...` line, as a function declaration) a function `updateBrushSizeReadout()` that:
  - reads `v = parseInt(brushSizeInput.value, 10)`, `min` and `max` from the input;
  - sets the text of every `.size-number` inside `toolGroup` to `String(v)`;
  - sets `toolGroup.style.setProperty('--size-fill', \`${((v - min) / (max - min)) * 100}%\`)`.
- The `input` listener becomes: `brushSizeInput.addEventListener('input', () => { updateBrushSizeReadout(); updateCursorSize(); });` (it only calls the function now; it is fine for the listener to sit above the `const toolGroup` line because it runs later).
- Call `updateBrushSizeReadout();` once right after its definition so the fill and number are correct on load.
- The wheel handler stays exactly as it is.

### 5. `js/app/01-state.js`
Delete the line `const sizeDisplay = document.getElementById('size-display');` (no longer used). Before deleting, run `grep -rn "sizeDisplay" js` and report; if anything else uses it, stop and report instead of deleting.

### 6. `docs/PROJECT_OVERVIEW.md`
- Line 57 (Left middle: the toolbar): rewrite to say the toolbar is a 48 px wide, 280 px tall panel (as wide as the Save / Clear buttons) that is the brush-size slider: a white fill rises from the bottom with the value (`#brush-size`, 1 to 100), pressing or dragging anywhere on the panel sets the size, and the number with "px" under it is centred in the panel and inverts where the fill is behind it (`.size-display`, `.size-display-inverted`, `--size-fill`). Mouse wheel over the panel still changes the size by 1.
- `docs/PROJECT_OVERVIEW.md` hand-test table: add a row "Brush size panel (`13-render-and-strokes.js`, `css/hud.css`)": the panel is as wide as the Save / Clear buttons; click near the bottom, middle and top: the fill jumps to the click and the brush size changes; drag from any point; the wheel changes it by 1; the number is centred and flips colour where the fill covers it; the brush cursor size follows.
- `grep -n "size-display\|slider-wrapper\|brush" docs/PROJECT_OVERVIEW.md` and fix any other statement that is now wrong. Report each edit.

## Do NOT change
Any other file or rule. Do not change the brush size range (1 to 100), the default (1), the wheel behaviour, the cursor sizing (`updateCursorSize`), how strokes are drawn, or any other panel. No tests, no commits, no Firefox-specific rules (the app already styles this slider for Chromium only).

## Rules for Haiku
Allowed files: `index.html`, `css/base-and-toolbar.css`, `css/hud.css`, `js/app/13-render-and-strokes.js`, `js/app/01-state.js`, `docs/PROJECT_OVERVIEW.md`. If the code does not match the Facts, stop and report. Run `node --check` on the two JS files and report it. After the edits `grep -rn "sizeDisplay\|size-display" index.html css js` should show only the new markup, CSS and the `.size-number` JS; report the output.

## Hand test (user)
1. The brush panel is exactly as wide as the Save and Clear buttons above it, with the same left edge.
2. Click near the bottom, the middle and the top of the panel: the white fill jumps to that point, the number changes, and the brush cursor size follows. Click at the very bottom: size 1 and an empty fill; at the very top: size 100 and a full white panel.
3. Press anywhere and drag up and down (also outside the panel while dragging): the fill follows, and the page does not select or scroll.
4. The number and "px" are at the vertical centre of the panel and are light on the dark part and dark on the white fill, flipping exactly at the fill edge.
5. The mouse wheel over the panel changes the size by 1.
6. Drawing, zoom and the other panels are unaffected. If the number looks too big or small, or the panel too tall or short, tell me: the sizes are `.size-number` (18 px), `.size-unit` (11 px) and `--brush-panel-height` (280 px).
