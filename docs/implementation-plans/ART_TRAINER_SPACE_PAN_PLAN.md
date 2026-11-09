# Art Trainer — Hold Space + left click / pen to drag the canvas

## Goal
Holding **Space** and pressing the left mouse button (or pen tip) drags the canvas, same as the existing
hold-right/middle-drag pan. Decision (from the user): **Space no longer draws.** Space-to-draw (keyboard stroke at the
pointer) is removed; Space is now a pan modifier only.

Touch is untouched (it has its own branch at the top of the pointer handlers and two-finger pan already).
Existing right/middle-button pan and glide must behave exactly as before.

## Current code (so you can find things)
- `js/app/17-view-controls.js` ~lines 62-93: `isSpacePressed`, keydown/keyup handlers. keydown calls
  `beginStroke(lastMouseX, lastMouseY)`; keyup calls `finishStroke(...)`. This is the Space-draw to remove.
- `js/app/14-glide-and-pan.js` ~lines 222-255: `PAN_BUTTONS`, `panPress`, `beginPanDragIfMoved(e)`, `endPanDrag()`.
- `js/app/16-input-pointer.js`: `pointerdown` (sets `panPress` for buttons 1/2, else `beginStroke` for button 0),
  `pointermove` (pans when `panPress` is dragging), `pointerup` (ends pan; quick non-pen click toggles glide).

## Changes

### 1. `17-view-controls.js` — Space is a modifier, not a drawing key
- keydown: keep the guards (`!isSpacePressed`, `dataOperationInProgress`, `isInteractiveKeyboardTarget`, `preventDefault`),
  set `isSpacePressed = true`, and **delete the `beginStroke` call**. If the cursor should show it is armed, add
  `document.body.classList.add('space-pan')` here (optional; only if a CSS rule is also added, see 4).
- keyup: set `isSpacePressed = false` (keep the guards/`preventDefault`), and **delete the `finishStroke` call**.
  Releasing Space mid-drag does **not** stop the drag; the drag ends when the button/pen lifts.
- Add `isSpacePressed = false` (and remove the `space-pan` class if you added it) to a `window` `blur` listener, so a
  Space released while the window was unfocused cannot stay latched.

### 2. `16-input-pointer.js` — pointerdown
In the mouse/pen branch, before the existing `else if (e.button === 0 && !isDrawing && !glide.active)` stroke-start:

    } else if (e.button === 0 && isSpacePressed && !isDrawing && !glide.active) {
      // Space + primary press pans instead of drawing.
      e.preventDefault();
      panPress = { button: 0, x: e.clientX, y: e.clientY, time: performance.now(), dragging: false, spaceDrag: true };
    }

Place it so Space-held presses never reach `beginStroke`. Do not change the `abandonActiveDrag()` line above it or the
`PAN_BUTTONS` branch. If a stroke is already in progress (`isDrawing`), Space does nothing for that press.

### 3. `14-glide-and-pan.js` + `16-input-pointer.js` — pan behaviour for a Space drag
- `beginPanDragIfMoved`: for a press with `spaceDrag: true`, skip the 5px threshold (start dragging on the first move,
  so the canvas follows the pen/mouse immediately). Right/middle presses keep the threshold.
- `pointerup`: a Space press must never toggle glide. Add `&& !press.spaceDrag` to the `mayToggleGlide` condition
  (or to the `enterGlide` condition) so a quick Space+click does nothing.
- Everything else (prompt-attempt interruption, camera preview, `endPanDrag`, exact commit) is reused unchanged. The
  existing `pointerup` branch `panPress && e.button === panPress.button` already handles button 0.

### 4. Cursor feedback (small)
Check what `body.is-panning` does to the ring cursor / `cursor` CSS today. If a Space drag looks the same as a
right-drag pan, that is enough. Optionally add `body.space-pan #canvas-input-surface { cursor: grab }` and
`body.is-panning ... grab/grabbing` only if a matching rule already exists for panning; do not invent new visual
design. Report what you did.

### 5. Docs
In `docs/PROJECT_OVERVIEW.md`, next to the paragraph describing right/middle-button pan and glide (~line 80), add one
sentence: holding Space and dragging with the left mouse button or pen pans the canvas; Space no longer draws.

## Gotchas
- `isSpacePressed` is declared in file 17 but read in file 16's handlers at event time; this is fine (classic scripts
  share globals and handlers run after all scripts load). Do not move files or change `index.html` order.
- Keyboard focus: `isInteractiveKeyboardTarget` still makes Space do nothing while a button/input/select has focus.
  Known and accepted (was already true). Do not change it.
- `glide.active`: Space is ignored while gliding.
- Pen: a pen tip down is `button === 0`, so it takes this path; the barrel-button pan (buttons 1/2) is unchanged.
- Don't touch touch handling, stroke storage, recognition or prompt code. No tests. No commits.

## Hand test (user)
1. Hold Space, left-drag with the mouse: the canvas follows the pointer, no ink. Release: view stays, nothing drawn.
2. Same with the pen tip (hold Space on the keyboard, drag with the pen).
3. Press Space alone and move the mouse: nothing is drawn (Space-draw is gone). Normal left-drag still draws.
4. Release Space mid-drag: the drag continues until you lift. Quick Space+click does not enter glide mode.
5. Right/middle drag pan, right-click glide, wheel zoom, touch pan/pinch/twist: unchanged.
6. Alt-tab away while holding Space, come back: no stuck Space state.
