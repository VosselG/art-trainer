# Art Trainer — Remove the "+" from the pointer

## What's wrong
The custom cursor (`#custom-cursor`) is a brush-size ring with two thin lines through it forming a "+".
The lines extend 12px past the ring. You want the ring only.

## Change
- `index.html` (~line 16-19): delete the two child divs `.cursor-crosshair-h` and `.cursor-crosshair-v`
  from `#custom-cursor`. Keep `#custom-cursor` itself and its class.
- `css/style.css` (~lines 423-441): delete the `.cursor-crosshair-h, .cursor-crosshair-v`,
  `.cursor-crosshair-h` and `.cursor-crosshair-v` rules.

Nothing in `js/` references those two classes (JS only uses `#custom-cursor`), so no JS change.

## Gotchas
- Leave `body.glide-locked .custom-cursor { display: none; }` and the glide indicator alone.
- Don't touch the ring styling (size comes from `updateCursorSize()` in `js/main.js`).
- The ring is now the only cursor marker. Its minimum outer size is 12px, so it stays visible at small brush sizes.
- Tests and docs only mention "crosshair" in message text/comments; don't edit them. Optional: reword the
  one line in `docs/PROJECT_OVERVIEW.md:76` ("indicator replaces the crosshair") to "replaces the ring cursor".

## Out of scope
Hiding the ring on touch devices (stage 2 of the touch work).

## Hand test
Move the mouse over the canvas: only a circle follows it, no "+". Brush size changes still resize the circle. Right-click glide still swaps in the glide indicator.
