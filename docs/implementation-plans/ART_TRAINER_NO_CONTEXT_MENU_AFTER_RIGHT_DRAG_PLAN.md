# Art Trainer — no context menu when a right-button drag ends over the UI

## Symptom (user)
Hold the right mouse button on the canvas and drag (pans the canvas). If the button is released while the pointer is over a UI
area (toolbar, HUD, drawer, ...), the browser's right-click context menu opens there. It must never do that.

## Cause
`js/app/13-render-and-strokes.js:571` only suppresses `contextmenu` on `inputSurface`
(`inputSurface.addEventListener('contextmenu', e => e.preventDefault());`). A drag keeps the pointer captured by the canvas,
but the browser still dispatches the `contextmenu` event (fired right after the button is released, on Windows) to
whatever element is under the pointer, which is a UI element, so it is not suppressed.

## Fix (only `js/app/16-input-pointer.js`)
Remember when a right-button pan gesture was last active and swallow `contextmenu` for a short time after, anywhere in the
window. Normal right-clicks that were never part of a canvas right-button gesture on UI/text inputs stay untouched.

1. Near the top of the file (after `abandonActiveDrag`, before the listeners) add:

       // Time (performance.now) a right-button pan gesture was last active. The browser fires `contextmenu` right after the
       // button is released, on whatever element is then under the pointer (often UI), so it is swallowed for a short while.
       let rightPanActiveAtMs = -1e9;
       const RIGHT_PAN_CONTEXT_MENU_GRACE_MS = 400;

2. In the `inputSurface` `pointerdown` handler, in the `PAN_BUTTONS.includes(e.button)` branch, add
   `if (e.button === 2) rightPanActiveAtMs = performance.now();` (at the start of that branch).
3. In the window `pointermove` handler, add (anywhere before the pan movement code, after the touch/acceptsPointerInput
   guards):

       if (panPress && panPress.button === 2 && e.pointerId === panPress.pointerId) rightPanActiveAtMs = performance.now();

4. In the window `pointerup` handler, inside the existing `if (panPress && e.button === panPress.button) {` branch, before
   `panPress = null;`, add `if (press.button === 2) rightPanActiveAtMs = performance.now();` (move or reuse `const press = panPress;`
   so it is declared first; do not change any other logic in that branch).
5. After the `pointerout` listener add:

       window.addEventListener('contextmenu', (e) => {
         if ((panPress && panPress.button === 2) || performance.now() - rightPanActiveAtMs < RIGHT_PAN_CONTEXT_MENU_GRACE_MS) {
           e.preventDefault();
         }
       }, true);

Keep the existing `inputSurface` contextmenu handler in file 13 as is. A quick right-click on the canvas still toggles glide
exactly as before. The pen's top button (a mouse-style button 2 pointer) gets the same protection.

## Rules
Only `js/app/16-input-pointer.js`. No tests, no commits, no unrelated changes. If the code does not match this description,
stop and report instead of guessing.

## Hand test (user)
1. Hold right button on the canvas, drag onto the toolbar/HUD/any UI, release there: no context menu appears.
2. Same with the pen's top button.
3. Hold right button, drag, release on the canvas: no menu (as before). Quick right-click on canvas still toggles glide.
4. Right-clicking directly on a UI element or text box (not starting from a canvas drag) still behaves as before.
5. Left drawing, Space/E pan, middle-button pan, wheel and key zoom unchanged.
