# Art Trainer — Passion One replaces Changa One; the NOTES cutout title in Black 900

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added. No JavaScript and no HTML change.

## What the user asked for

"Replace Changa One with Passion One. On the modals let's use Regular, but for those kinda titles let's do Black." (The user's screenshot shows Passion One in Regular 400, Bold 700 and Black 900.)

## Reading of the request (planner; the user can correct it)

- All the normal titles (`--font-title`: prompt card title, drawer title and eyebrow, drawer section heads, HUD group labels) use **Passion One Regular 400**.
- "Those kinda titles" = the big cutout title in the notes box (the word NOTES in the dim): **Passion One Black 900**.
- Bold 700 is not used anywhere.

## Prerequisite (the user does this; Haiku must check it first)

The two font files must exist in `fonts/` before Haiku starts, under these exact names (Latin subset woff2, the fontsource names):

- `fonts/passion-one-latin-400-normal.woff2`
- `fonts/passion-one-latin-900-normal.woff2`

If either is missing, stop and report; do not download anything and do not invent files. (Passion One is under the SIL Open Font License, like the other fonts.)

## Design (decisions made)

1. **Live titles (400).** Rename the font family everywhere it is named: `@font-face { font-family: "Passion One"; src: url("../fonts/passion-one-latin-400-normal.woff2") format("woff2"); font-weight: 400; font-style: normal; font-display: swap; }` replaces the Changa One rule, and `--font-title` becomes `"Passion One", Manrope, ui-sans-serif, system-ui, sans-serif`.
2. **Only the 400 face is loaded by CSS.** The 900 file is used only to redraw the NOTES path (the cutout is a path in a data-URI mask, which cannot load web fonts). It stays in `fonts/` for future redraws and has no `@font-face`.
3. **Weight trap, already safe, must stay safe.** Only the 400 face is loaded, so any title rule with `font-weight: 600` would be drawn from the same 400 file (the browser fakes a bold). Every `--font-title` rule already has `font-weight: 400`; do not change that. (Checked 2026-11-15: `hud.css` `.hud-group-label`, `prompt-card.css` `.prompt-title`, `stats-drawer.css` `.variation-section-head > :first-child`, `stats-views.css` `.variation-eyebrow` and `.variation-title`.)
4. **NOTES path redrawn from the Black 900 file.** The letters get wider and heavier, so the glyph path and its viewBox height change. The width stays 700 units, so `--notes-title-width` and the mask size rules do not change. The mask is positioned with `50% 50%` (the centring plan), so no hard-coded glyph height is used anywhere; only the viewBox in the data URI changes.

## Facts (verified 2026-11-15; if any is false, stop and report)

1. `css/base-and-toolbar.css` line 3 is the Changa One `@font-face` (`font-family: "Changa One"; src: url("../fonts/changa-one-latin-400-normal.woff2") ...`) and line 38 is `  --font-title: "Changa One", Manrope, ui-sans-serif, system-ui, sans-serif;`.
2. `css/utility-views.css`, in the notes block: a comment line starting `/* Title cutout: a second dim layer over everything except the letters NOTES (Changa One, drawn as a path ...`, and the two declarations `-webkit-mask-image: linear-gradient(#000, #000), url("data:image/svg+xml,...")` and `mask-image: linear-gradient(#000, #000), url("data:image/svg+xml,...")`. Each data URI has `viewBox='0 0 700 162.8'` and a `<path d='...'/>` (written `%3Cpath d='...'/%3E`).
3. `docs/DESIGN_LANGUAGE.md`: line 37 (`--font-title` row, "Changa One, always uppercase"); line 51 ("Exception: Changa One has a single weight, so titles set in it use `400`, never `600` ..."); line 174 (section 10: "The title is the word in `--font-title` (Changa One, capitals), drawn as an SVG path ...").
4. `docs/PROJECT_OVERVIEW.md`: line 525 (the "Notes box" hand-test row mentions "Changa One capitals"), line 527 (the "Fonts" row mentions Changa One), line 573 (folder map: "Manrope and Changa One as woff2 files").
5. `fonts/` holds `manrope-latin-wght-normal.woff2` and the two Passion One files from the prerequisite. The Changa One file may be present or already deleted by the user: either is fine, do not treat its absence as a problem, and never delete it yourself.
6. Python 3 with fontTools and brotli is installed (`python -c "import fontTools, brotli"` works).
7. The centring plan (`ART_TRAINER_NOTES_TITLE_CENTER_PLAN.md`) may or may not have been run: match on text, and do not touch the `mask-position` lines.

## Changes

### A. `css/base-and-toolbar.css`

- Replace the Changa One `@font-face` line (line 3) with the Passion One rule from Design 1.
- Replace the `--font-title` value as in Design 1.

### B. Redraw the NOTES path (`css/utility-views.css`)

1. Run this script from the repo root. It prints the new `viewBox` height on its first line and the path on its second.

```python
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
f = TTFont('fonts/passion-one-latin-900-normal.woff2')
cmap, gs, hmtx = f.getBestCmap(), f.getGlyphSet(), f['hmtx']
x, items = 0, []
for ch in 'NOTES':
    g = cmap[ord(ch)]; items.append((g, x)); x += hmtx[g][0]
bp = BoundsPen(gs)
for g, ox in items: gs[g].draw(TransformPen(bp, (1, 0, 0, 1, ox, 0)))
xmin, ymin, xmax, ymax = bp.bounds
s = 700.0 / (xmax - xmin)
fmt = lambda v: ('%.1f' % v).rstrip('0').rstrip('.')
pen = SVGPathPen(gs, ntos=fmt)
for g, ox in items: gs[g].draw(TransformPen(pen, (s, 0, 0, -s, (ox - xmin) * s, ymax * s)))
print(fmt((ymax - ymin) * s))
print(pen.getCommands())
```

   Save the output to a file in the scratchpad or a temp folder, not in the repo. Do not retype the path: write a second small Python script that reads that output and does the replacement in `css/utility-views.css` (both declarations), so no path is typed by hand.
2. In both `-webkit-mask-image` and `mask-image` declarations, replace the whole old path (between `%3Cpath d='` and `'/%3E`) by the new path, and replace `viewBox='0 0 700 162.8'` by `viewBox='0 0 700 <printed height>'`. Nothing else in those two lines changes.
3. In the block comment, replace "(Changa One, drawn as a path so no font has to load)" by "(Passion One Black 900, drawn as a path so no font has to load; redraw it from fonts/passion-one-latin-900-normal.woff2 if the word changes)".
4. Verify: run a Python check that extracts the path from each of the two declarations and confirms both are identical to the freshly generated path, and that the viewBox height equals the printed height. Report the result.

### C. Docs (same task)

- `docs/DESIGN_LANGUAGE.md`:
  - Line 37: `--font-title` row: "Passion One, always uppercase" (keep the rest of the row).
  - Line 51: replace with: "Exception: titles set in Passion One use `400` (Regular), never `600`: only the Regular file is loaded, so a heavier weight would be a faked bold. The cutout title (section 10) is the one place Black 900 is used, and it is a drawn path, not text. The 600 rule stays for everything else."
  - Section 3 font table or the line after it: add one sentence "The Passion One Regular file is loaded by `@font-face`; the Black 900 file in `fonts/` is only the source for redrawing the notes title path."
  - Line 174 (section 10): replace "(Changa One, capitals)" by "(Passion One Black 900, capitals)" and keep the rest, including the redraw instructions, but make the font file name `fonts/passion-one-latin-900-normal.woff2`.
  - Section 8: the "Notes title cutout" exception stays; no other mention is needed.
- `docs/PROJECT_OVERVIEW.md`:
  - Line 525: "Changa One capitals" becomes "Passion One Black capitals".
  - Line 527 (Fonts row): replace "Changa One" by "Passion One" and "the two woff2 files" by "the woff2 files" if it says two; add: "the notes title is Passion One Black (heavier than the other titles)". Do not change other text.
  - Line 573: "Manrope and Changa One as woff2 files" becomes "Manrope and Passion One (Regular and Black) as woff2 files".

## Do NOT change

Any JS, `index.html`, other CSS, the `mask-position`, `mask-size` and `--notes-title-width` lines, durations, easing, dim levels, other docs, older plan files. Do not delete the Changa One file. No tests, no commits.

## Rules for Haiku

Allowed files: `css/base-and-toolbar.css`, `css/utility-views.css`, `docs/DESIGN_LANGUAGE.md`, `docs/PROJECT_OVERVIEW.md` (plus temp scripts outside the repo). Check the prerequisite and Facts first (match on text if line numbers moved); stop and report if a file is missing or quoted text is not found. Use exact string replacement for text and a script for the path. Afterwards run `rg -n -i "changa" css js index.html docs/DESIGN_LANGUAGE.md docs/PROJECT_OVERVIEW.md | cut -c1-160` (it must find nothing), `rg -n "font-title|Passion" css | cut -c1-200`, and report both outputs, the printed viewBox height, the verification result, and every line changed. Old plan files may still say Changa One; leave them.

## Hand test (user)

1. Titles: the prompt card title, the drawer title and eyebrow, the drawer section heads and the HUD labels "Shapes" and "Practice" are Passion One Regular in capitals (like the Regular 400 row of your screenshot), with no faked bold and no overlap with the close button at full width and about 400 px wide; a long prompt name still ends with an ellipsis.
2. Notes box (hold right 0.5 s): the cutout NOTES is Passion One Black (like the Black 900 row of your screenshot), heavier than the other titles, centred, 700 px wide (or smaller in a narrow window), crisp edges; everything else about the box is as before. It also fades with the box.
3. The browser's network or fonts panel shows only the Manrope and Passion One Regular files loading (no Changa One, no Black file).
4. If `fonts/changa-one-latin-400-normal.woff2` is still there, you can delete it once the titles look right (nothing loads it any more).
