# Art Trainer — the NOTES cutout title in Fascinate (Passion One stays for the modal titles)

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added. No JavaScript and no HTML change. Follow-up to `ART_TRAINER_PASSION_ONE_PLAN.md` (already applied).

## What the user asked for

"Passion One Black doesn't really work that well. Use Fascinate instead of Passion One, but only for the background titles; keep Passion One for the modal titles."

## Reading of the request (planner; the user can correct it)

- "Background titles" = the NOTES cutout in the dim behind the notes box. It is now drawn from **Fascinate**.
- "Modal titles" = everything in `--font-title` (prompt card title, drawer title and eyebrow, drawer section heads, HUD group labels). They stay **Passion One Regular 400**. Nothing changes for them.
- Fascinate has one weight (400). The Black 900 idea is dropped.
- If a later cutout title is added elsewhere, it uses Fascinate too.

## Prerequisite (the user does this; Haiku must check it first)

`fonts/fascinate-latin-400-normal.woff2` must exist (Latin subset woff2, the fontsource name). If it is missing, stop and report; do not download anything. (Fascinate is under the SIL Open Font License.)

## Design (decisions made)

1. **Fascinate is only a source for a drawn path.** The cutout is an SVG path in a data-URI mask, which cannot load web fonts, so Fascinate gets **no `@font-face`** and no CSS variable. The woff2 file stays in `fonts/` only for redrawing the path. No new CSS rule, no network use.
2. **Only the path and its viewBox height change** in `css/utility-views.css`. Width stays 700 units, so `--notes-title-width`, the mask size and the `50% 50%` mask position do not change. Fascinate's letters have thin and thick strokes, so the cutout will look lighter and more decorative than before; that is the intent.
3. **Passion One Black file becomes unused.** Do not delete it (the user will). Docs stop mentioning it.

## Facts (verified 2026-11-15; if any is false, stop and report)

1. `css/utility-views.css`: the block comment line 152 reads `/* Title cutout: a second dim layer over everything except the letters NOTES (Passion One Black 900, drawn as a path so no font has to load; redraw it from fonts/passion-one-latin-900-normal.woff2 if the word changes).`; the two declarations `-webkit-mask-image: linear-gradient(#000, #000), url("data:image/svg+xml,...")` and `mask-image: ...` each contain `viewBox='0 0 700 159.7'` and `%3Cpath d='...'/%3E`; `mask-position` is `0 0, 50% 50%`.
2. `docs/DESIGN_LANGUAGE.md`:
   - line 39: `The Passion One Regular file is loaded by `@font-face`; the Black 900 file in `fonts/` is only the source for redrawing the notes title path.`
   - line 53 (weights exception) ends with `The cutout title (section 10) is the one place Black 900 is used, and it is a drawn path, not text. The 600 rule stays for everything else.`
   - line 176 (section 10): `- The title is the word in `--font-title` (Passion One Black 900, capitals), drawn as an SVG path ... redraw the path from the font file `fonts/passion-one-latin-900-normal.woff2` (Python fontTools: ...`.
3. `docs/PROJECT_OVERVIEW.md`: line 525 (the "Notes box" hand-test row) contains `in Passion One Black capitals`; line 527 (the "Fonts" row) contains `the notes title is Passion One Black (heavier than the other titles)`; line 573 reads `Manrope and Passion One (Regular and Black) as woff2 files, loaded by`.
4. Python 3 with fontTools and brotli is installed.
5. `--opacity-dim` in `css/base-and-toolbar.css` is currently `0.7` (the user changed it from 0.5). **Do not change it, and do not "fix" the text in the docs that says 50% or 70%** apart from what is listed below.

## Changes

### A. Redraw the NOTES path (`css/utility-views.css`)

1. Run this script from the repo root. First line printed is the viewBox height, second is the path.

```python
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
f = TTFont('fonts/fascinate-latin-400-normal.woff2')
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

   Save the output outside the repo. Do not retype the path: use a second small Python script that reads it and replaces it in `css/utility-views.css` (both declarations).
2. In both declarations, replace the whole old path (between `%3Cpath d='` and `'/%3E`) by the new one, and `viewBox='0 0 700 159.7'` by `viewBox='0 0 700 <printed height>'`. Nothing else in those two lines changes.
3. Replace the block comment text `(Passion One Black 900, drawn as a path so no font has to load; redraw it from fonts/passion-one-latin-900-normal.woff2 if the word changes)` by `(Fascinate, drawn as a path so no font has to load; redraw it from fonts/fascinate-latin-400-normal.woff2 if the word changes)`.
4. Verify with Python: both declarations hold the identical path, equal to the freshly generated one, and the viewBox height equals the printed height. Report the result.

### B. Docs (same task)

- `docs/DESIGN_LANGUAGE.md`:
  - Line 39: replace with `The Passion One Regular file is loaded by `@font-face`. The cutout title in the notes box (section 10) is set in Fascinate, but only as a drawn path: Fascinate has no `@font-face`, and its file in `fonts/` is only the source for redrawing that path.`
  - Line 53: replace the sentence `The cutout title (section 10) is the one place Black 900 is used, and it is a drawn path, not text.` by `Cutout titles (section 10) use Fascinate instead, as a drawn path, not text.`
  - Line 176: replace `(Passion One Black 900, capitals)` by `(Fascinate, capitals; the cutout is the one place Fascinate is used, the modal titles stay Passion One)`; replace `` `fonts/passion-one-latin-900-normal.woff2` `` by `` `fonts/fascinate-latin-400-normal.woff2` ``. Also change `the word in `--font-title`` to `the word`, since it no longer uses `--font-title`.
- `docs/PROJECT_OVERVIEW.md`:
  - Line 525: `Passion One Black capitals` becomes `Fascinate capitals`.
  - Line 527: `the notes title is Passion One Black (heavier than the other titles)` becomes `the notes title is Fascinate (a different, more decorative face than the other titles)`.
  - Line 573: `Manrope and Passion One (Regular and Black) as woff2 files` becomes `Manrope and Passion One as woff2 files, plus Fascinate (only the source for the notes title path)`; keep the rest of the line.

## Do NOT change

Any JS, `index.html`, other CSS, `@font-face` rules, `--font-title`, `--opacity-dim*` values, `mask-position`, `mask-size`, `--notes-title-width`, durations, easing, other docs, older plan files. Do not delete any font file. No tests, no commits.

## Rules for Haiku

Allowed files: `css/utility-views.css`, `docs/DESIGN_LANGUAGE.md`, `docs/PROJECT_OVERVIEW.md` (plus temp scripts outside the repo). Check the prerequisite and Facts first (match on text if line numbers moved); stop and report if the font file is missing or quoted text is not found. Use exact string replacement for text and a script for the path. Afterwards run `rg -n -i "Black 900|passion-one-latin-900|Passion One Black|Regular and Black" css docs/DESIGN_LANGUAGE.md docs/PROJECT_OVERVIEW.md | cut -c1-160` (it must find nothing) and `rg -n -i "fascinate" css docs/DESIGN_LANGUAGE.md docs/PROJECT_OVERVIEW.md | cut -c1-200`, and report both outputs, the printed viewBox height, the verification result, and every line changed.

## Hand test (user)

1. Hold the right button still: the cutout NOTES is in Fascinate (decorative, high-contrast letters), centred, 700 px wide or narrower in a small window, crisp edges, dimmed less than the surroundings as before.
2. All other titles (prompt card, drawer title and eyebrow, section heads, HUD labels) are still Passion One Regular in capitals.
3. The network or fonts panel shows no Fascinate file loading (it is only a path); only Manrope and Passion One Regular load.
4. If you want, delete `fonts/passion-one-latin-900-normal.woff2` (nothing uses it now).
