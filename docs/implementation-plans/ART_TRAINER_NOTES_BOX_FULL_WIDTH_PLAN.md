# Art Trainer: the notes box starts at full width

Written 2026-12-05 by the planner (Sonnet). The implementer (Haiku) applies it and does not commit. Apply it after the Notes overhaul plan (it does not depend on the other queued plans).

## 1. Why

The notes box opens small (about three words wide) and grows with what you type. Open the list under it and the box jumps wide (at least 560px, and wider once cards are in the grid); close the list again and the box stays wide. The owner likes the wide look, so the box should simply start wide.

What changes:

1. The notes panel is always the full width: 772px, or the window minus 24px a side when the window is narrower. It no longer starts small and no longer grows sideways as you type. It still grows downward with the text (one line high when empty, up to 772px high and then scrolling), and the list still opens downward under it, exactly as now.
2. The "at least 560px wide while the list is open" rule is no longer needed (the box is already wider than that) and is removed, with the width transition that went with it.

Nothing else changes: the text size, padding, dashed border, dim, cutout title, strip, list, cards, search, Pin, Undo and the way the box closes.

Why the box stayed wide after the list closed (so nobody "fixes" the wrong thing): the list's cards stay in the page when it collapses (its height is only set to 0), and their width keeps the panel wide. With a fixed full width this no longer matters.

## 2. Version

By hand in `config.js`: raise the minor number by one and set the patch to 0 (a behaviour change), whatever it is when you apply this plan. Name the new version in the completion summary. Write the number nowhere else.

## 3. Files that may change

- `css/utility-views.css`
- `docs/DESIGN_LANGUAGE.md`
- `docs/PROJECT_OVERVIEW.md`
- `config.js` (by hand, section 2)

## 4. Edits

Apply in order. Every Find must match exactly once. Match each file's line endings (the repo uses CRLF in most files).

### 4.1 The panel is always full width `css/utility-views.css`

Find:
```
.notes-panel { position:relative; z-index:1; pointer-events:auto; display:flex; flex-direction:column; box-sizing:border-box; min-width:0;
```
Replace with:
```
.notes-panel { position:relative; z-index:1; pointer-events:auto; display:flex; flex-direction:column; box-sizing:border-box; width:min(772px, calc(100vw - 48px)); min-width:0;
```

Find:
```
transform 0.3s var(--ease-out-quart), min-width 0.3s var(--ease-out-quart); }
```
Replace with:
```
transform 0.3s var(--ease-out-quart); }
```

Find:
```
/* While the list is open the panel is wide enough for two or three cards across. */
.notes-panel.is-list-open { min-width:min(560px, calc(100vw - 48px)); }
```
Replace with:
```
/* The panel is always full width (772px, or the window minus 24px a side), wide enough for two or three cards across when the list is open. */
```

### 4.2 Design language `docs/DESIGN_LANGUAGE.md`

Find:
```
- The notes box is not a fixed size: it starts small (about three words wide) and grows with its text up to 772px square (or the window, minus 24px a side), then scrolls.
```
Replace with:
```
- The notes box is always 772px wide (or the window, minus 24px a side). Its height grows with its text, from one line up to 772px (or the window, minus 24px a side), then it scrolls.
```

Find:
```
While the list is open the panel is at least `min(560px, 100vw - 48px)` wide (its `min-width` changes over the same 300ms), so the cards have room. It always opens collapsed.
```
Replace with:
```
The panel is already full width, so two or three cards fit across. It always opens collapsed.
```

### 4.3 Overview, the screen map entry `docs/PROJECT_OVERVIEW.md`

Find:
```
The box starts small (about three words wide, one line high), grows outwards from the centre as you type, up to about 772 px square (shrunk to fit a small window), and then scrolls. It has a dashed outline and large Manrope text,
```
Replace with:
```
The box is always full width (772 px, shrunk to fit a small window) and starts one line high, growing downward as you type, up to about 772 px high, and then scrolls. It has a dashed outline and large Manrope text,
```

### 4.4 Overview, the notes description `docs/PROJECT_OVERVIEW.md`

Find:
```
The box starts small (about three words wide, one line high), grows outwards from the centre as you type, up to about 772 px square (shrunk to fit a small window), and then scrolls. It has large text,
```
Replace with:
```
The box is always full width (772 px, shrunk to fit a small window) and starts one line high, growing downward as you type, up to about 772 px high, and then scrolls. It has large text,
```

### 4.5 Overview, the notes list description `docs/PROJECT_OVERVIEW.md`

Find:
```
While it is open the box is at least 560 px wide (or the window minus 48 px) so two or three cards fit across.
```
Replace with:
```
The box is already full width, so two or three cards fit across.
```

### 4.6 Overview, the hand-test row `docs/PROJECT_OVERVIEW.md`

Find:
```
it is small when empty (about three words wide) and grows as you type, from the centre, to the maximum square and then scrolls;
```
Replace with:
```
it is full width from the first moment (772px, or the window minus 24px a side at a narrow window) and one line high when empty, grows downward as you type up to the maximum height and then scrolls, and its width never changes (not when typing, not when the list opens or closes);
```

## 5. What not to do

- Do not change the textarea's own rules (`.notes-box`, the `field-sizing` block), the padding, the font, the strip, the list, the cards, the title cutout layers or any script. This is a CSS width and the docs.
- Do not remove or change `max-width` or `max-height` on `.notes-panel`.
- Do not write the version number anywhere except `config.js`. Do not commit. Do not add tests.

## 6. Hand-test

After the edits, open `index.html` by double-click and check:

1. Hold the right button still for half a second: the box fades in already full width (772px at a normal window), one line high, with the cursor in it. The dashed border, dim and the word NOTES behind it look as before.
2. Type a few lines: the width does not change; the box grows downward and the top of the box does not jump more than the usual recentring. A very long note scrolls inside at the maximum height.
3. Press the strip: the list opens downward as before and the box does not get wider (it was already full width); the cards show two or three across. Collapse it: the box stays the same width.
4. Close and reopen the box: it is full width again right away, and the list is collapsed.
5. Make the window narrow (about 400px wide): the box is the window minus 24px a side and nothing overflows; the list and cards still fit.
6. Escape and a press outside still close it; no error in the console.
