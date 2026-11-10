# Art Trainer — `E` key pans like Space, and fix the pen barrel-button pan properly

Two jobs in one pass. Do part 1 and part 2; touch nothing else.

## Part 1 — `E` works exactly like `Space` (pan modifier)
The tablet pen's lower button sends the `E` key (observed: `key=e`). Holding `E` + left click / pen tip must drag the
canvas, identical to the existing Space behaviour (see `ART_TRAINER_SPACE_PAN_PLAN.md`).

Current code: `isSpacePressed` (declared in `js/app/17-view-controls.js`) is set by the Space keydown/keyup/blur handlers
and read once in `js/app/16-input-pointer.js` (`pointerdown`, the `e.button === 0 && isSpacePressed && ...` branch that starts a `spaceDrag` pan).

Change:
- In `17-view-controls.js` replace the boolean with a small set of held pan keys, e.g. `const panKeysDown = new Set();`
  plus `function isPanKeyHeld() { return panKeysDown.size > 0; }`. Keep the declaration in file 17 (same as `isSpacePressed` now).
- keydown: Space behaves as today (same guards: `dataOperationInProgress`, `isInteractiveKeyboardTarget`, `preventDefault`),
  but does `panKeysDown.add('space')`. Add the same for `E`: match `e.code === 'KeyE'` **or** `e.key === 'e'` / `'E'`, only
  when **no Ctrl/Meta/Alt** is held, with the same guards, then `e.preventDefault(); panKeysDown.add('e')`. (Shift is
  ignored.) Nothing is drawn on keydown, as with Space.
- keyup: Space and E each `panKeysDown.delete(...)` with the same guards as today. Releasing a key mid-drag does not stop
  the drag (the drag ends when the button/pen lifts), same as Space.
- `blur` handler: `panKeysDown.clear()` (replaces `isSpacePressed = false`).
- `16-input-pointer.js`: replace `isSpacePressed` in that one condition with `isPanKeyHeld()`. The `spaceDrag: true` flag
  name can stay as is (it now means "key-modified drag"; don't rename it).
- Typing `e` in an input/select/textarea/button focus must still work (that is what `isInteractiveKeyboardTarget` guards).
- Docs: in `docs/PROJECT_OVERVIEW.md`, wherever the Space + drag pan sentence is, say `Space` or `E`.

## Part 2 — Fix the stuck pen-button pan (replaces the earlier `ART_TRAINER_PEN_PAN_STUCK_PLAN.md` guards)

### What the user's console log showed (this is the real cause)
The pen's top button is **not** a pen button. The driver sends it as a **separate mouse pointer** (`pointerType: mouse`,
`id=1`, `button=2`, `buttons=2`), while the pen itself is its own pointer (`pointerType: pen`, `id=8`, `button=0`,
`buttons=1` while the tip touches, `buttons=0` while hovering). Two pointers are active at once.

Why it got stuck: in `pointerdown` the handler does `inputPointerId = e.pointerId` for **every** press. If the user holds
the top button (mouse id 1 starts the pan, `panPress` set), then touches the tip down (pen id 8), `inputPointerId` is
stolen by the pen (8). The pan then stops following the mouse (`ownsGesture` false) and the mouse's `pointerup` (id 1) is
discarded by `if (inputPointerId !== null && e.pointerId !== inputPointerId) return;`, so `panPress` is never cleared.
Mouse moves with `buttons=0` then keep arriving while the pan state is still set.

Why the first fix broke the button: the `pointermove` guard compared `e.buttons` of **any** pointer against the press's
button. The hovering pen (id 8, `buttons=0`) fires moves constantly and instantly cancelled the pan that the mouse
pointer (id 1, `buttons=2`) had started. The `pointerdown` guard (`if (panPress) dropPanPress();`) also cancelled the pan
when the pen tip touched down. Every pan-ending check must be **per pointer**.

### Target state (edit the current code in `16-input-pointer.js` and `14-glide-and-pan.js`; keep `dropPanPress()`/`buttonMask()`)
1. **Record the owner.** Wherever `panPress = { ... }` is created (both the PAN_BUTTONS branch and the `spaceDrag`
   branch in `pointerdown`), add `pointerId: e.pointerId` to the object.
2. **`pointerdown`:** replace `if (panPress) dropPanPress();` with:

       if (panPress) {
         // A different pointer (e.g. the pen tip while the top button, a separate mouse pointer, holds a pan)
         // must neither draw nor steal ownership of the gesture.
         if (e.pointerId !== panPress.pointerId) return;
         dropPanPress(); // same pointer pressed again: the earlier pointerup was lost
       }

   (This must run before `inputPointerId = e.pointerId` / `captureInputPointer`.)
3. **`pointermove`:** make the held-button check per pointer:

       if (panPress && e.pointerId === panPress.pointerId && typeof e.buttons === 'number'
           && (e.buttons & buttonMask(panPress.button)) === 0) dropPanPress();

   Pen hover moves (id 8) must not be able to cancel a pan owned by the mouse pointer (id 1).
4. **`pointerup`:** remove the `|| e.pointerType === 'pen'` clause so the condition is again
   `if (panPress && e.button === panPress.button) {` (the early return on a non-owning `pointerId` already protects it,
   now that the pen can no longer steal `inputPointerId`). Keep the rest of the branch unchanged.
5. **Pen leaves the screen (best effort):** add one window listener in `16-input-pointer.js`:

       window.addEventListener('pointerout', (e) => {
         if (panPress && e.relatedTarget === null && (e.pointerType === 'pen' || e.pointerId === panPress.pointerId)) dropPanPress();
       });

   `relatedTarget === null` means the pointer left the window/detection range, not just moved between page elements.
   If you doubt this is safe, still add it but mention it in your report.
6. Everything else stays: glide, mouse right/middle pan (a quick click still toggles glide; a pen/mouse-emulated barrel
   click behaves as it did before this whole saga), `abandonActiveDrag`, Space/E pan, key zoom, wheel zoom.

## Rules
Only these files: `js/app/16-input-pointer.js`, `js/app/14-glide-and-pan.js`, `js/app/17-view-controls.js`,
`docs/PROJECT_OVERVIEW.md`. No tests, no commits, no unrelated changes. If the code doesn't match this description, stop
and report instead of guessing.

## Hand test (user)
1. Hold `E`, left-drag (mouse) or drag with the pen tip: canvas pans, no ink. Same as Space. `E` alone draws nothing.
2. Typing `e` in a text box still types `e`. `Ctrl+E` does nothing special.
3. Pen top button, hold and move the pen while hovering: canvas pans (as before).
4. Hold the top button, touch the tip down and drag: pan continues, **no ink is drawn**, and it does not get stuck.
5. Hold the top button, lift the pen away from the screen, release the button: pan ends; coming back, drawing works right
   away and moving the pen does not pan.
6. Quick top-button taps don't latch anything. Space + drag, `]`/`[` zoom, wheel zoom, mouse right/middle pan: unchanged.
