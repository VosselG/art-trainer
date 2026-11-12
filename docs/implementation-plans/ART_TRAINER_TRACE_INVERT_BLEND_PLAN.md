# Art Trainer — the tracing guide inverts against whatever it is drawn over

## Goal (user)
The trace prompt ghost is light on the black background. Where it overlaps a white stroke it should show dark instead, like an
inverted mouse cursor: always the opposite colour of what is underneath it.

## How it works now
- `#trace-reference-layer` (index.html:13, styled at `css/style.css:42-52`) is an SVG ghost drawn with `currentColor`
  (`color: var(--text-color)`, white) at the user's opacity (default 25%). It has `z-index: 1`, so it sits **under** the drawing
  canvas (`#infinite-canvas`, `z-index: 2`): strokes simply cover the ghost, nothing is inverted.
- The black background is `#canvas-background` (z-index 0); strokes are white pixels on the transparent canvas.
- `js/practice/trace-reference.js` builds the SVG; it needs no change.

## Fix: CSS only, `css/style.css` rule `#trace-reference-layer` (~lines 42-50)
Use a `difference` blend over the canvas. A white layer with `mix-blend-mode: difference` yields the exact inverse of whatever
is beneath it: white on a black background, black on a white stroke.

1. Change `z-index: 1;` to `z-index: 3;` so the ghost is above the canvas (z-index 2). It stays under all UI (UI is z-index 10+)
   and it is `pointer-events: none` so input is unaffected (the transparent input surface is also z-index 3; it comes later in
   the DOM, that is fine because it is transparent and does not take part in the blend).
2. Change `color: var(--text-color);` to `color: #ffffff;` (must be white for the inversion to work, independent of theme).
3. Add `mix-blend-mode: difference;`.

Do not change anything else: not the opacity handling, the SVG, `trace-reference.js`, the `[hidden]` rule, or the F12 comment
(the ghost still is not hidden by F12). Keep the comment style short; add one line above the rule explaining the blend.

## Notes for the report (don't act on them)
- The darkness of the inverted part follows the Trace controls opacity slider: at 25% a white stroke under the ghost becomes a dim
  gray notch, at 100% it becomes fully black. That is expected.
- Check whether anything else sets `isolation`, `will-change`, `opacity` or a `transform` on `body`/a wrapper that would stop the
  blend from seeing the canvas (it should not; the layer, canvas and background are siblings directly under body).

## Rules
Only `css/style.css`. No JS, no tests, no commits, no unrelated changes. If the CSS does not match this description, stop and report.

## Hand test (user)
1. Start a trace prompt: the ghost looks the same as before over the empty black background.
2. Draw a white stroke across the ghost: where they overlap the ghost shows dark (inverted), outside the overlap it is light.
3. Raise the Trace opacity: the inverted part gets darker. Lower it: both fade.
4. Pan, zoom and rotate the canvas: strokes move, the ghost stays fixed on screen, inversion keeps following whatever is under it.
5. Toggle the trace off/on, F12 hide UI (ghost stays), drawing/input and the UI panels render and behave as before.
