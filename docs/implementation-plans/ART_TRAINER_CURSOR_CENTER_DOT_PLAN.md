# Art Trainer — Center dot in the cursor ring

## Goal
The ring cursor (`#custom-cursor`) now matches the stroke width. Add a small dot at its center so wide strokes
show their exact center. Hide the dot when the ring is too small for it to be useful.

Run after the rotation Phase B work is done (same files).

## Changes

### `css/style.css` (next to the `.custom-cursor` rules, ~line 411)
Add a pseudo-element, no HTML change:

    .custom-cursor::after {
      content: '';
      position: absolute;
      top: 50%;
      left: 50%;
      width: 3px;
      height: 3px;
      margin: -1.5px 0 0 -1.5px;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.9);
      box-shadow: 0 0 3px rgba(0, 0, 0, 0.8);
    }
    .custom-cursor.is-small::after { display: none; }

Match the ring's existing white + dark-shadow look so it stays visible on light and dark backgrounds.

### `js/main.js` — `updateCursorSize()` only
After setting width/height, add one line:

    customCursor.classList.toggle('is-small', outerSize < 14);

## Gotchas
- `body.glide-locked .custom-cursor { display: none }` already hides the whole cursor; leave it.
- Don't change the ring size formula (`Math.max(6, brushSize * scale + 2)`) or where `updateCursorSize()` is called.
- `.custom-cursor` is `position: fixed` and the ring's `border-box` sizing is global, so the pseudo-element's 50%/50% centering lands on the ring's center.

## Hand test
Brush size 1 at 100% zoom, or zoomed far out: ring only, no dot. Increase brush size or zoom in: once the ring is about 14px wide, a small dot appears dead center. Glide mode still hides the cursor.
