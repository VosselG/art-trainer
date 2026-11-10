# Art Trainer — Zoom with keyboard keys (tablet buttons send `]` and `[`)

## Goal
Keyboard zoom, so a tablet's express/zoom buttons (mapped by the driver to keystrokes) can zoom the canvas.
Measured on the user's sister's Huion Kamvas 13: **zoom in sends `]`, zoom out sends `[`**.
Also add `+` and `-` as zoom keys. Wheel zoom already exists and must behave exactly as before.

## Keys
Zoom in : `]`  `+`  `=`  numpad `+`
Zoom out: `[`  `-`  `_`  numpad `-`

Match on `e.key` (`']' '+' '=' '[' '-' '_'`) **or** `e.code` (`BracketRight`, `NumpadAdd`, `BracketLeft`, `NumpadSubtract`),
so it works on non-US layouts and when a driver sends scancodes.
- Accept with or without Ctrl/Cmd held (drivers often add Ctrl). Ignore the press if `e.altKey` is held.
  Shift is ignored (do not special-case it).
- Auto-repeat is allowed (`e.repeat`): holding a button keeps zooming.
- When a press matches, call `e.preventDefault()` so the browser's own page zoom (Ctrl +/-) never fires.
- Do nothing (and do **not** preventDefault) when: `dataOperationInProgress`, `isInteractiveKeyboardTarget(e.target)`
  (typing in an input/button/select/textarea is unaffected), or `e.defaultPrevented`.

## Changes

### 1. `js/app/14-glide-and-pan.js` — extract the zoom step from the wheel handler
The `wheel` listener (near the end of the file) contains the zoom logic. Pull everything after the early-outs into a
function declared just above it:

    function zoomByFactorAt(zoomFactor, zoomX, zoomY) { ... }

It takes `zoomFactor` (>1 zooms in, <1 zooms out) and the screen point to zoom around. Body = the existing code, with
`proposedScale = oldScale * zoomFactor`: the `ViewportMath.zoomAroundPoint` call, the prompt-attempt interruption line,
setting `cameraX/cameraY/scale`, `updateZoomReadout()`, `saveViewNow()`, the `activeRecognitionMeta` scaleMin/scaleMax
update, `updateCursorSize()`, and the final exact-commit / preview block (`commitCameraExactNow(true)` or
`requestCameraPreview(); scheduleWheelExactCommit();`). Keep the `Number.isFinite` / `<= 1e-12` guards and the `if (!zoomed) return`.

The wheel handler becomes: `e.preventDefault(); if (dataOperationInProgress) return;` compute the factor as today
(`e.deltaY > 0 ? 1 / 1.1 : 1.1`), compute `zoomX/zoomY` exactly as today (centre when `glide.active && glide.mode === 'locked'`,
else `e.clientX/e.clientY`), then `zoomByFactorAt(...)`. **Wheel behaviour must be identical**: same factor, same pivot,
same side effects, same order. Keep `{ passive: false }`. No other changes in this file.

### 2. `js/app/17-view-controls.js` — the key listener
Add a second `window.addEventListener('keydown', ...)` after the existing keydown/keyup handlers (do not edit the
existing handlers):

    - skip per the "Do nothing" rules above
    - determine direction from the key tables above; if no match, return
    - e.preventDefault()
    - pivot: if (glide.active && glide.mode === 'locked') use (innerWidth/2, innerHeight/2), else (lastMouseX, lastMouseY)
      (`lastMouseX/Y` start at the viewport centre and follow the pointer/pen hover, so this is the pen position)
    - zoomByFactorAt(1.1 or 1 / 1.1, pivotX, pivotY)

`zoomByFactorAt` is declared in file 14 and used here only at event time, which is fine (no load-order change; do not edit
`index.html`).

### 3. Docs
In `docs/PROJECT_OVERVIEW.md`, next to the paragraph on wheel zoom/pan controls (~line 80), add one sentence: the
keys `]`/`[` (and `+`/`-`, `=`/`_`, numpad `+`/`-`) zoom in/out around the pointer; this lets tablet express keys
mapped to those keys zoom.

## Gotchas
- Keep the existing Space handler untouched (Space now pans; see the Space-pan plan).
- Do not zoom around the viewport centre unless glide-locked; the pen/mouse position is the intended pivot.
- Rotation: `ViewportMath.zoomAroundPoint` already works at any camera angle (that is what wheel/pinch rely on).
  Do not change it.
- Touch handling, stroke code, recognition, prompts: untouched. No tests. No commits.

## Hand test (user)
1. Press `]` repeatedly: zooms in around the pen/mouse position; `[` zooms out. Hold the key: keeps zooming.
2. `+`, `-`, `=`, numpad `+`/`-` do the same. `Ctrl` `+`/`-` zooms the canvas, and the browser page does not zoom.
3. Wheel zoom feels exactly as before (same step, same pivot), including while glide is locked (zooms about the centre).
4. Zoom keys do nothing while typing in an input or with a button focused, and nothing during backup/restore.
5. Zoom readout updates, reload keeps the zoom, rotation (if rotated) stays correct while key-zooming.
6. On the tablet: the zoom buttons zoom in/out around the pen.
