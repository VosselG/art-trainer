# Art Trainer — notes box: deeper dim with a "NOTES" cutout title; two design-language additions

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added. No JavaScript and no HTML change in this plan.

## What the user asked for

1. Add to the design language file that panels now expand properly (by their real width, like the brush panel).
2. A new style, applied to the notes box only for now: the background dim goes from 50% to **75%**, and a **cutout** in that dim, dimmed only 50%, forms the title of the notes box. The title says **NOTES** in **Changa One, not italic**. The point is that it shows when the background is white: whenever the background dims, the dim itself reads as a title. The title is a little narrower than the notes box's maximum width, so when the user writes a lot the box covers ("hides") it.

## Design (decisions made; prototyped in a browser by the planner)

### How the cutout is made

- The existing dim layer (`.notes-overlay::before`) stays: black at `--opacity-dim` (0.5) over the whole screen. This is the "cutout" level.
- A second layer, `.notes-overlay::after`, adds a further black layer over the whole screen **except where the letters are**. Two black layers of 0.5 alpha make 0.75 total (1 − 0.5 × 0.5), and inside the letters only the first layer shows, so the letters are dimmed 50%.
- The hole is made with a CSS mask on `::after`: two mask layers, a solid layer and the glyph shape, combined with `mask-composite: exclude`. The glyph shape is the outline of the word NOTES taken from `fonts/changa-one-latin-400-normal.woff2`, embedded as an SVG path in a data URI. It is a path, not live text, on purpose: an SVG used as a mask image cannot load the page's web fonts, and a path also means the title never swaps fonts when the box opens. It works from `file://` (it uses no network).
- The path was generated with Python fontTools from that font file (no kerning), scaled so the ink is exactly 700 units wide, in a viewBox of `0 0 700 162.8`. It is given in full below. Haiku pastes it; it must not retype or alter it.
- A new variable `--opacity-dim-deep: 0.75` (total dimming outside the title) is added next to `--opacity-dim`. The extra layer's own alpha is derived: `calc(1 - (1 - var(--opacity-dim-deep)) / (1 - var(--opacity-dim)))` = 0.5. If either variable changes, the title keeps working.

### Size and place

- The title is `--notes-title-width: min(700px, calc(100vw - 96px))` wide (the box's maximum width is `min(772px, calc(100vw - 48px))`, so the title is 72px narrower, "a bit smaller"). Its height follows from the glyph aspect ratio: width × 162.8 / 700, that is width × 0.2326.
- Horizontally centred. Vertically it sits just above where the empty box's top edge is, with a 24px gap: the empty box is about 78.5px tall (24px padding twice, one 28.5px line, 2px border) and centred, so its top is at `50% − 39px`; the title's bottom edge is therefore at `50% − 63px`, giving a mask top at `calc(50% - 64px - var(--notes-title-width) * 0.2326)`. Never above the top of the screen: wrap it in `max(24px, ...)`.
- As the user writes, the box grows from the centre in all directions and covers the title (the box is drawn above both dim layers). That is the intended "hides behind it".
- In a browser without `field-sizing` (the `@supports` block in the CSS), the box is always full size and covers the title; that is acceptable.

### Stacking

`.notes-box` is `position: relative` and the two pseudo-elements are absolutely positioned, so by default the later `::after` would paint over the box. Give `.notes-box` `z-index: 1` so the box is above both dim layers. The pseudo-elements stay `z-index: auto`. The overlay already has `pointer-events: none` (the pseudo-elements inherit it).

### Motion

`::after` fades in and out together with `::before` and the box: opacity only, 0.3s, `var(--ease-out-quart)`, as for the existing layer. No new duration.

## The glyph path (viewBox `0 0 700 162.8`; paste exactly)

```
M91.2 159 53.2 103.9Q51.2 101.1 50.7 91.9H49.7V159H0V3.7H46.7L84.7 58.9Q86.7 61.6 87.2 70.8H88.2V3.7H137.9V159ZM155.3 81.5Q155.3 39 171.2 19.5Q187.1 0 228.6 0Q270.1 0 286 19.5Q301.9 39 301.9 81.5Q301.9 102.6 298.6 117Q295.2 131.5 287 142.1Q278.8 152.8 264.4 157.8Q250 162.8 228.6 162.8Q207.2 162.8 192.8 157.8Q178.4 152.8 170.2 142.1Q162 131.5 158.7 117Q155.3 102.6 155.3 81.5ZM208.7 55.7V120.3H229.4Q239.5 120.3 244.1 117.9Q248.7 115.5 248.7 107.1V42.5H227.9Q217.9 42.5 213.3 44.9Q208.7 47.2 208.7 55.7ZM429.9 43.5H393.9V159H344.2V43.5H308.1V3.7H429.9ZM543 100.4H493.3V119.3H554.1V159H443.6V3.7H552.9L546.7 43.5H493.3V64.4H543ZM569 156.3 576 115.3Q598.9 121 617.1 121Q635.4 121 646.6 119.5V107.1L624.2 105.1Q593.9 102.4 582.6 90.6Q571.3 78.8 571.3 55.7Q571.3 23.9 585.1 11.9Q598.9 0 631.9 0Q665 0 691.6 6.2L685.3 46Q662.2 42.2 648.3 42.2Q634.4 42.2 624.7 43.5V55.7L642.6 57.4Q675.2 60.6 687.6 72.9Q700 85.2 700 107.1Q700 122.8 695.8 133.6Q691.6 144.4 685.7 150Q679.9 155.6 669.2 158.5Q658.5 161.5 650.4 162.1Q642.4 162.8 628.9 162.8Q596.6 162.8 569 156.3Z
```

## Facts (verified 2026-11-15; if any is false, stop and report)

1. `css/base-and-toolbar.css` line 28 is `  --opacity-dim: 0.5;` inside `:root`.
2. `css/utility-views.css` lines 146-157 contain, exactly: the comment `/* Notes box */`; the rules `.notes-overlay { ... }`, `.notes-overlay[hidden] { display:none; }`, `.notes-overlay::before { content:''; position:absolute; inset:0; background:var(--bg-color); opacity:0; transition:opacity 0.3s var(--ease-out-quart); }`, `.notes-overlay.is-open::before { opacity:var(--opacity-dim); }`; and `.notes-box { position:relative; pointer-events:auto; ... outline:none; opacity:0; transition:opacity 0.3s var(--ease-out-quart); }` (line 152, beginning `position:relative; pointer-events:auto;`).
3. `docs/DESIGN_LANGUAGE.md`: line 63 is the `--opacity-dim` row of the strength table; line 119 is "The notes box and the dim behind it fade in and out over 300ms, ..."; section 8 (Exceptions) ends with "- **Notes box:** dashed border."; section 6 is "Motion"; section 9 ends with the line starting "- Every panel that is open (`is-expanded`) is at full opacity".
4. `docs/PROJECT_OVERVIEW.md`: section 2 and section 3 each have a "Notes box" / "Notes (the notes box)" bullet that says "a black dim fades in behind it to 50% (`--opacity-dim`)"; section 8 has the row "Notes box (`21-notes-modal.js`, ...)".

## Changes

### A. `css/base-and-toolbar.css`

After the `--opacity-dim: 0.5;` line add: `  --opacity-dim-deep: 0.75;`

### B. `css/utility-views.css` (replace only these rules; leave the rest of the file alone)

1. Keep `.notes-overlay::before` and `.notes-overlay.is-open::before` as they are.
2. Directly after `.notes-overlay.is-open::before`, add (the `url(...)` is one line; paste the path from above where `PATH` is):

```css
/* Title cutout: a second dim layer over everything except the letters NOTES (Changa One, drawn as a path so no font has to load).
   0.5 + 0.5 black layers make the 75% dim outside the title; inside the letters only the first layer shows, so they are dimmed 50%.
   The box (z-index 1) sits above both layers, so a long note covers the title. */
.notes-overlay { --notes-title-width: min(700px, calc(100vw - 96px)); }
.notes-overlay::after { content:''; position:absolute; inset:0; background:var(--bg-color); opacity:0; transition:opacity 0.3s var(--ease-out-quart);
  -webkit-mask-image: linear-gradient(#000, #000), url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 700 162.8'%3E%3Cpath d='PATH'/%3E%3C/svg%3E");
  mask-image: linear-gradient(#000, #000), url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 700 162.8'%3E%3Cpath d='PATH'/%3E%3C/svg%3E");
  -webkit-mask-repeat:no-repeat; mask-repeat:no-repeat;
  -webkit-mask-size:100% 100%, var(--notes-title-width) auto; mask-size:100% 100%, var(--notes-title-width) auto;
  -webkit-mask-position:0 0, 50% max(24px, calc(50% - 64px - var(--notes-title-width) * 0.2326)); mask-position:0 0, 50% max(24px, calc(50% - 64px - var(--notes-title-width) * 0.2326));
  -webkit-mask-composite:xor; mask-composite:exclude; }
.notes-overlay.is-open::after { opacity:calc(1 - (1 - var(--opacity-dim-deep)) / (1 - var(--opacity-dim))); }
```

   Check the pasted path is identical to the one above (copy from the plan, do not retype).
3. In the `.notes-box` rule add `z-index:1;` (for example right after `position:relative;`). Change nothing else in that rule.

### C. Docs (same task)

- `docs/DESIGN_LANGUAGE.md`:
  - Section 3 strength table: after the `--opacity-dim` row add `| `--opacity-dim-deep` | `0.75` | the dim outside the notes title: a second `--bg-color` layer over the `--opacity-dim` layer (about 0.5 alpha, worked out with `calc`) |`. Change the `--opacity-dim` row's use text to "the dim behind the notes box, and the strength of the cutout title (a `--bg-color` layer fading to this strength)".
  - Section 6 (Motion), line 119: after "the box is hidden 300ms after it closes." add "The title layer fades with them." 
  - Section 6, add a new rule paragraph before the "Animations are the same every time" paragraph: "**Things that change size really change size.** A panel opens or closes by animating its real `width` or `height` (constant corner radius, `overflow: hidden`), never by sliding a mask (`clip-path`) over a box that is already full size. A mask hides the border, shadow and corners until it reaches them and reads as a cutout; a real box edge carries them along. The brush panel, Save, Clear, the HUD and the prompt card all work this way (section 9)."
  - Add a new section at the end of the file, "## 10. Dim with a cutout title", containing:
    - "A modal that dims the screen may name itself with a title that is a cutout in the dim instead of text on top of it. Used only by the notes box for now."
    - "The dim outside the title is `--opacity-dim-deep` (75%); the letters are dimmed only `--opacity-dim` (50%), so over a white canvas they read as a lighter title. The title is built from two `--bg-color` layers (`::before` and `::after` of `.notes-overlay`); the second has a mask that leaves the letters out."
    - "The title is the word in `--font-title` (Changa One, capitals), drawn as an SVG path in a data-URI mask, not as text, because a mask image cannot load web fonts. If the word or the font changes, redraw the path from the font file (Python fontTools: outline the glyphs, scale the ink to 700 units wide, flip the y axis)."
    - "It is narrower than the modal's maximum width (700px against 772px), centred, and sits just above the empty box. The box is drawn above it, so a long text covers it."
    - "It fades with the rest of the modal: opacity only, 300ms, ease-out quart."
  - Section 8 (Exceptions): add "- **Notes title cutout:** the glyph path and its size and place (700px, 24px above the empty box) are set in `css/utility-views.css`, not by variables."
- `docs/PROJECT_OVERVIEW.md`:
  - In the section 2 and section 3 notes bullets, replace "a black dim fades in behind it to 50% (`--opacity-dim`)" by "a black dim fades in behind it to 75% (`--opacity-dim-deep`), with the word NOTES cut out of it at 50% (`--opacity-dim`) above where the box starts; a long note covers the title". Keep everything else in those bullets.
  - Section 8 "Notes box" row: add at the end: "the screen behind it dims to 75% with the word NOTES, in Changa One capitals, cut out at 50% just above the box (over a white area it shows clearly); the title is centred and a little narrower than the box's maximum width; as you type the box grows over the title and hides it; the title fades in and out with the box; at about 400 px wide the title shrinks and stays inside the screen; with a very short window the title stays at least 24px from the top."
  - Section 7 stylesheet table row for `css/utility-views.css`: no change needed unless it lists "the notes box"; keep.

## Do NOT change

Any JS, `index.html`, other CSS, the `.notes-box` properties other than adding `z-index:1`, the existing `::before` rules, durations, easing, other colours, other docs, older plan files. No `backdrop-filter`. No tests, no commits.

## Rules for Haiku

Allowed files: `css/base-and-toolbar.css`, `css/utility-views.css`, `docs/DESIGN_LANGUAGE.md`, `docs/PROJECT_OVERVIEW.md`. Check the Facts first (match on text if line numbers moved); stop and report if a quoted text is not found. Use exact string replacement and paste the path exactly. Afterwards run `rg -c "M91.2 159 53.2 103.9Q51.2" css/utility-views.css` (it must report 2 matching lines), `rg -n "opacity-dim|notes-overlay::after|notes-title-width" css docs/DESIGN_LANGUAGE.md docs/PROJECT_OVERVIEW.md | cut -c1-160`, and report the output. Report every line changed and every deviation.

## Hand test (user)

1. Put something white behind the canvas (a big white brush mark, or a white canvas area) and hold the right button still for half a second: the screen fades to a deeper dim (about 75%) with the word NOTES, in Changa One capitals, showing as a lighter shape (dimmed 50%) above the box. The edges of the letters are crisp.
2. The word is centred and a little narrower than the box's maximum width (about 70px narrower in total). The box is small and sits just below the title.
3. Type a long note: as the box grows it covers the title (the box is solid, the title is behind it). Delete the text: the title shows again.
4. Close the box: the title and the dim fade out with it, over 300ms, no pop. On a black canvas the title is a barely visible lighter shape (expected).
5. Narrow window (about 400 px wide): the title shrinks and stays on screen. Short window (about 400 px high): the title stays at least 24px from the top and the box still covers it as it grows.
6. Everything else about the notes box (dashed outline, Manrope text, grow, fade, holding right, closing) is as before.
7. Read section 6 and the new section 10 of `docs/DESIGN_LANGUAGE.md` and check the panel-expansion rule reads right.

## Appendix: how the path was made (for a future redraw)

```python
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
f = TTFont('fonts/changa-one-latin-400-normal.woff2')
cmap, gs, hmtx = f.getBestCmap(), f.getGlyphSet(), f['hmtx']
x, items = 0, []
for ch in 'NOTES':
    g = cmap[ord(ch)]; items.append((g, x)); x += hmtx[g][0]
bp = BoundsPen(gs)
for g, ox in items: gs[g].draw(TransformPen(bp, (1, 0, 0, 1, ox, 0)))
xmin, ymin, xmax, ymax = bp.bounds
s = 700.0 / (xmax - xmin)
pen = SVGPathPen(gs, ntos=lambda v: ('%.1f' % v).rstrip('0').rstrip('.'))
for g, ox in items: gs[g].draw(TransformPen(pen, (s, 0, 0, -s, (ox - xmin) * s, ymax * s)))
print(pen.getCommands())   # viewBox: 0 0 700 (ymax - ymin) * s
```
