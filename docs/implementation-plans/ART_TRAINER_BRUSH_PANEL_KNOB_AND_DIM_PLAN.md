# Art Trainer — brush panel: really remove the knob (Firefox too), and dim the thin panel to 25%

Follows `ART_TRAINER_BRUSH_PANEL_PROXIMITY_PLAN.md` (implemented).

## Why (user)
1. A round knob is still visible on the brush panel.
2. When the mouse is away the panel should also dim to 25% (it shrinks, but does not dim).

## Facts (verified)
- I served the project and rendered it in a Chromium browser: the panel there has NO knob (collapsed, expanded, and after setting a value), and the brush cursor ring is hidden over the panel (`.custom-cursor.is-over-brush-panel`, `visibility:hidden`). So in Chromium the previous plan already works.
- The knob in the user's screenshot is a light grey circle with a darker rim, the look of Firefox's default range thumb. `css/hud.css` styles the slider thumb and track ONLY with `::-webkit-slider-thumb` and `::-webkit-slider-runnable-track`; Firefox ignores those and uses `::-moz-range-*`, so in Firefox the native thumb still shows. That is the most likely cause (the user's browser is probably Firefox, or another engine that ignores the webkit pseudo-elements). The earlier plan said "no Firefox rules"; that is reversed here.
- `css/hud.css` (slider block): `.slider-wrapper input[type=range] { -webkit-appearance:none; appearance:none; … }`, `::-webkit-slider-runnable-track { height:100%; background:transparent; border:none; }`, `::-webkit-slider-thumb { -webkit-appearance:none; width:0; height:0; border:none; box-shadow:none; background:transparent; }`, `:focus {outline:none}`.
- `css/hud.css` lines ~219–226: `body.ui-hidden .ui-element, … { opacity:0; visibility:hidden; pointer-events:none; }` (F12 hides the UI; that must keep working).
- `css/base-and-toolbar.css` `.toolbar` already has `transition: opacity 0.3s ease, transform 0.3s ease, width 0.2s ease !important;` and the class `.is-expanded` is set by `js/app/13-render-and-strokes.js` (`updateBrushPanelProximity`).

## Changes (only `css/hud.css`)
1. Firefox thumb and track, added right after the `::-webkit-slider-thumb` rule:
```css
.slider-wrapper input[type=range]::-moz-range-track { height:100%; background:transparent; border:none; }
.slider-wrapper input[type=range]::-moz-range-progress { background:transparent; }
.slider-wrapper input[type=range]::-moz-range-thumb { width:0; height:0; border:none; background:transparent; opacity:0; box-shadow:none; }
```
Also add `-moz-appearance:none;` to the `.slider-wrapper input[type=range]` rule (next to `-webkit-appearance:none; appearance:none;`). Also add `opacity:0;` to the `::-webkit-slider-thumb` rule (belt and braces, same look).
2. Dim when thin: replace the existing `@media (hover: hover) { .toolbar:not(.is-expanded) .size-display { opacity:0; } }` line by:
```css
@media (hover: hover) {
  .toolbar:not(.is-expanded) .size-display { opacity:0; }
  body:not(.ui-hidden) .toolbar:not(.is-expanded) { opacity:0.25; }
}
```
(The `body:not(.ui-hidden)` part is required so the F12 hide rule above still wins and the panel really disappears when the UI is hidden. Touch screens, `hover: none`, keep the panel fully visible as before.) The fade uses the opacity transition already on `.toolbar`.
3. Nothing else in the file, and no other file.

## docs/PROJECT_OVERVIEW.md
In the line-57 toolbar text and the brush-panel hand-test row (edited in the previous task): say the thin panel is also dimmed to 25% opacity and returns to full when the mouse is near. Report each edit.

## Do NOT change
Any other rule or file; no JS. No tests, no commits.

## Rules for Haiku
Allowed files: `css/hud.css`, `docs/PROJECT_OVERVIEW.md`. If the CSS does not match the Facts, stop and report.

## Hand test (user)
1. No knob anywhere on the panel, expanded or thin, with the mouse still, moving, clicking or dragging. If a knob still shows, tell me which browser you use (and its name/version) and send a screenshot with the mouse OFF the panel.
2. Mouse away: the panel is thin and dimmed to 25%; mouse near: it widens, becomes fully visible and the number fades in.
3. F12 still hides all the interface including this panel, and F12 again brings it back.
