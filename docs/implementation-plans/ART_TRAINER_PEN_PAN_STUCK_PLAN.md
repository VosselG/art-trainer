# Art Trainer — Pen barrel-button pan gets stuck when the pen leaves the screen

## Symptom (from the user)
Holding the pen button and moving the pen drags the canvas (correct). But if the button is held and the pen is lifted
away from the screen, the app stays in pan mode: letting go of the button does nothing, and pen movement keeps panning
(or drawing is blocked). Expected: pan ends as soon as the pen stops being detected / the button is no longer down.

## Likely cause (in `js/app/16-input-pointer.js`; verify by reading, don't just trust this)
The pan state is `panPress = { button, x, y, time, dragging }` (see `js/app/14-glide-and-pan.js`). It is only cleared in
`pointerup` when `e.button === panPress.button` (barrel = 2). When the pen tip lifts or leaves range, the browser's
`pointerup` can carry `button: 0` (the tip), or no `pointerup` arrives at all, and releasing the barrel button while the
pen hovers produces only a `pointermove` with `buttons` updated, no `pointerup`. So `panPress` and `isPanning` stay set,
the next hover `pointermove` (same pen pointerId, `inputPointerId` still set) keeps panning, and `beginStroke` bails
because `isPanning` is true. Nothing anywhere reads `e.buttons`.

## Fix (defensive: three small guards, all about ending a stale pan)

### 1. Helper in `js/app/14-glide-and-pan.js`, next to `endPanDrag()`
    function dropPanPress() {
      if (!panPress) return;
      endPanDrag();            // clears isPanning/is-panning and does the exact commit (it is a no-op unless dragging)
      panPress = null;
      releaseInputPointer(inputPointerId);
      if (!isDrawing) inputPointerId = null;
    }
Also a tiny mask helper: `function buttonMask(button) { return button === 0 ? 1 : button === 2 ? 2 : button === 1 ? 4 : 0; }`
(`PointerEvent.buttons` bits: 1 = primary/tip, 2 = secondary/barrel, 4 = middle).

### 2. `pointermove` in `16-input-pointer.js` — end a pan when its button is no longer held
At the top of the handler, after the touch branch and `acceptsPointerInput` check, before `ownsGesture` is used:

    if (panPress && typeof e.buttons === 'number' && (e.buttons & buttonMask(panPress.button)) === 0) dropPanPress();

This covers: barrel button released while hovering, pen moved back into range with nothing pressed, mouse button released
outside the window. Guard `typeof e.buttons === 'number'` keeps old fixtures/embeds working. Do not apply it to the glide
code path (`glide.active` uses pointer lock; leave it untouched; `panPress` is not used by glide once it started).

### 3. `pointerup` / `pointercancel` — any end of the pen contact ends the pan
- `pointerup`: in the existing `if (panPress && e.button === panPress.button)` condition, also take that branch for a pen
  whose pointerId owns the press: `(panPress && (e.button === panPress.button || e.pointerType === 'pen'))`. Keep the rest of
  the branch (the `mayToggleGlide`/`spaceDrag` logic) as is. A pen must still not toggle glide on a quick click.
- `pointercancel`: it already calls `abandonActiveDrag()`, which calls `endPanDrag()` and `panPress = null`; leave as is.

### 4. `pointerdown` — a fresh press never inherits a stale pan
At the start of the mouse/pen branch (after the touch early-return, `acceptsPointerInput` and `dataOperationInProgress`
checks), add `if (panPress) dropPanPress();` before the existing `abandonActiveDrag` / `inputPointerId = e.pointerId` lines.
(A second button on the same pointer arrives as a `pointermove`, not a `pointerdown`, so this does not break chorded buttons.)

## Gotchas
- Same machinery is used by the new Space+left/pen drag (`spaceDrag`, button 0, mask 1): the same guards make it end
  correctly too. Don't change the Space code beyond what is above.
- Middle/right mouse pan and glide (quick right/middle click toggles glide) must behave exactly as before.
- Don't touch touch handling, stroke code, recognition or prompts. No tests. No commits.
- Before editing, add nothing else; if reading the code shows the cause differs from the above (e.g. `pointerup` is
  already handled for the pen), stop and report what you found instead of guessing.

## Hand test (user, with the pen)
1. Hold the pen button, drag across the screen: canvas pans. Release the button while still touching or hovering: panning stops immediately.
2. Hold the button, drag, then lift the pen away from the screen while still holding the button, then release: no stuck pan; moving the pen back over the screen does not pan; drawing works right away.
3. Hold Space + pen tip drag: pans; lifting the pen ends it.
4. Mouse: right/middle hold-drag pan, quick right-click glide toggle, left-click drawing, wheel zoom: unchanged. Quick pen-button click still doesn't enter glide.
