# Art Trainer — Ctrl+Z clears the canvas, and stop UI highlighting/focus from getting in the way

Two small jobs. Touch only the files named.

## Part 1 — `Ctrl+Z` (and `Cmd+Z`) clears the whole canvas
The user asked for this explicitly. It does exactly what the **Clear Canvas** button does (that button has no confirmation
dialog and there is no undo). Same result, so reuse the same code rather than copying it.

### `js/app/18-autosave-export.js`
The Clear Canvas logic is an inline arrow function in `document.getElementById('clear-btn')?.addEventListener('click', () => { ... })`
(~lines 176-229). Turn it into a named top-level function with the **identical body**:

    function clearCanvasNow() { /* unchanged body, including the leading `if(dataOperationInProgress)return;` */ }
    document.getElementById('clear-btn')?.addEventListener('click', () => clearCanvasNow());

No other change to the body. The button must behave exactly as before.

### `js/app/17-view-controls.js`
Add a separate `window.addEventListener('keydown', ...)` after the existing keydown/keyup handlers (don't edit those):

    if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;        // Shift+Ctrl+Z (redo) is not ours
    if (e.code !== 'KeyZ' && e.key !== 'z') return;
    if (e.repeat) return;                                                   // holding the key must not re-fire
    if (dataOperationInProgress || isDrawing || isPanning) return;          // never wipe mid-stroke / mid-drag
    if (isInteractiveKeyboardTarget(e.target)) return;                      // typing in an input keeps its own undo
    e.preventDefault();
    clearCanvasNow();

`clearCanvasNow` is declared in file 18 and used here only at event time (no load-order problem; don't edit `index.html`).
`isInteractiveKeyboardTarget` exists in `16-input-pointer.js`.

### Docs
One sentence in `docs/PROJECT_OVERVIEW.md` (near the Clear Canvas / controls description): `Ctrl/Cmd+Z` clears the canvas
like the Clear Canvas button, with no undo.

## Part 2 — "Highlighting the UI" when the tablet's zoom/pen keys are pressed
Reported: sometimes pressing the tablet zoom buttons makes the UI look highlighted. We don't know which of two things the
user sees, so fix both (neither changes behaviour for normal use):

1. **Text selection.** Only `#canvas-input-surface` has `user-select: none` (`css/style.css` ~line 77). Make the whole page
   unselectable and keep text inputs selectable. Add near the top of `css/style.css`:

       html, body { -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent; }
       input, textarea, [contenteditable="true"] { -webkit-user-select: text; user-select: text; }

   Make sure nothing that needs selecting (backup text areas, number inputs) loses it, and report anything that did.
2. **Leftover keyboard focus on a clicked control.** After clicking a toolbar button or using a slider, that control keeps
   focus. Then any key shows a focus ring on it ("highlight"), and `isInteractiveKeyboardTarget` makes our Space/E/`[`/`]`
   shortcuts do nothing (a focused `BUTTON`/`INPUT` is treated as "typing"). Fix by dropping focus after pointer use.
   In `js/app/17-view-controls.js` add:

       document.addEventListener('click', (e) => {
         if (e.detail === 0) return;                                   // keyboard-activated: keep focus for Tab users
         const el = e.target && e.target.closest ? e.target.closest('button') : null;
         if (el && typeof el.blur === 'function') el.blur();
       }, true);

   and for range sliders (brush size etc.): on `change`, if `e.target` is `input[type="range"]` or `input[type="checkbox"]`
   (and it was a pointer interaction, i.e. the page's `document.activeElement === e.target` right after a `pointerup` on it),
   call `e.target.blur()`. Keep it simple: a `pointerup` listener on `document` that, when `e.target` is an
   `input[type="range"]`, schedules `setTimeout(() => e.target.blur(), 0)`. Do not blur text/number inputs, textareas or
   `select`s (they need focus to work). Do not remove `:focus-visible` styling, keyboard users still get focus rings.

## Rules
Only: `js/app/17-view-controls.js`, `js/app/18-autosave-export.js`, `css/style.css`, `docs/PROJECT_OVERVIEW.md`. No tests, no
commits, no unrelated changes. If the code doesn't match what this describes, stop and report instead of guessing.

## Hand test (user)
1. Draw something, press `Ctrl+Z`: the canvas clears exactly like the Clear Canvas button (view/zoom stay, lifetime stats untouched).
   `Ctrl+Shift+Z` does nothing. Holding `Ctrl+Z` doesn't spam. Mid-stroke or mid-pan `Ctrl+Z` does nothing.
2. `Ctrl+Z` while typing in a text box (backup/settings): the box's own undo works, the canvas is not cleared.
3. Clear Canvas button still works as before.
4. Click a toolbar button, then press `]`/`[`/Space/`E`: they work (no need to click the canvas first), and no button looks highlighted/focused.
5. Use the brush-size slider with the mouse, then the zoom keys: they work. Triple-click / drag over UI labels: nothing gets highlighted.
6. Tab through the UI with the keyboard: a focus ring still shows on the focused control.
