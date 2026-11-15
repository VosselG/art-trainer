# Art Trainer — the NOTES cutout shows the inverse of what is behind it (60%)

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added. No JavaScript change. One small HTML addition. Follow-up to `ART_TRAINER_NOTES_TITLE_CUTOUT_PLAN.md`, `ART_TRAINER_NOTES_TITLE_CENTER_PLAN.md` and `ART_TRAINER_NOTES_TITLE_FASCINATE_PLAN.md` (all applied).

## What the user asked for

"Make the cutout an inverse of what's behind it, while keeping the same current opacity, 60%."

## Reading of the request (planner; the user can correct it)

- The letters NOTES stop being a plain dimmed hole. Inside the letters you see the **inverse colours of whatever is behind** (canvas, strokes, panels), mixed in at **60%** (`--opacity-dim`, the number the cutout already uses).
- The result per colour channel is `0.4 × behind + 0.6 × (1 − behind)`. So over white the letters are a dark grey (about 40%), over black a light grey (about 60%), and a stroke under the letters flips light or dark. It is never a full black or white at 60%; if the user wants a full inverse later, `--opacity-dim` goes to `1` (its other uses are only this title).
- The dim outside the letters stays **75%** (`--opacity-dim-deep`). Font (Fascinate), width (700px max), centre position, box on top, 300ms fade: all unchanged.

## Design (decisions made)

1. **Technique.** A white layer with `mix-blend-mode: difference`, masked to the letters, is the standard way to invert without `backdrop-filter` (which the project forbids). The trace guide in front of strokes already uses `mix-blend-mode: difference`.
2. **It must be a sibling of the overlay, not a child.** A blend mode only mixes with what is inside its own stacking context, and `.notes-overlay` (`position: fixed; z-index: 200`) is one, so inside it the layer would invert only the dim, not the canvas. So `index.html` gets one new element right after the overlay: `<div class="notes-title-invert" aria-hidden="true"></div>`. It has no ID, no script and no children.
3. **Stack order.** `.notes-title-invert` is `position: fixed; inset: 0; z-index: 199`: above the canvas, panels (highest 112) and the trace layer, below the overlay (200). The overlay's dim has the letters masked out as a hole, so the inverted letters show through the hole, and the box (inside the overlay, `z-index: 1`) is still drawn above everything, so a long note covers the title.
4. **One dim layer instead of two.** Before, two black layers made 75% outside the letters and 60% inside. Now the only dim is `.notes-overlay::before` at `--opacity-dim-deep` (75%), with the letters masked out of it (the same `exclude` mask as before). The `::after` layer and its `calc` are deleted. Inside the letters there is no dim; the inverted layer is the whole title.
5. **The glyph path is kept once**, in a custom property `--notes-title-mask` (a `url("data:image/svg+xml,...")`), used by both layers, instead of pasted twice or four times. `--notes-title-width` moves to the same rule so both layers read it. The mask size and position rules (`50% 50%`) are the same for both layers, so the inverted letters sit exactly in the hole.
6. **Fade.** `.notes-title-invert` fades with opacity only, 300ms `var(--ease-out-quart)`, to `--opacity-dim` when `.notes-overlay.is-open` (sibling selector `~`, no JS). It is `display: none` while the overlay is `[hidden]` (the overlay is hidden 300ms after closing, so the fade-out finishes first).
7. No new colour or variable: the layer uses `var(--text-color)` (white), `var(--opacity-dim)` and `var(--opacity-dim-deep)`.

## Facts (verified 2026-11-15; if any is false, stop and report)

1. `index.html` line 148 is `  <div id="notes-overlay" class="notes-overlay" hidden><textarea id="notes-box" class="notes-box" maxlength="8000" spellcheck="false" aria-label="Note"></textarea></div>`.
2. `css/utility-views.css`, notes block, in this order: a line `.notes-overlay { position:fixed; inset:0; z-index:200; ... }`; `.notes-overlay[hidden] { display:none; }`; `.notes-overlay::before { content:''; position:absolute; inset:0; background:var(--bg-color); opacity:0; transition:opacity 0.3s var(--ease-out-quart); }`; `.notes-overlay.is-open::before { opacity:var(--opacity-dim); }`; a comment starting `/* Title cutout: a second dim layer ...`; `.notes-overlay { --notes-title-width: min(700px, calc(100vw - 96px)); }`; `.notes-overlay::after { ... }` spanning several lines with `-webkit-mask-image: ... url("data:image/svg+xml,...")` and `mask-image: ... url("data:image/svg+xml,...")`; and `.notes-overlay.is-open::after { opacity:calc(1 - (1 - var(--opacity-dim-deep)) / (1 - var(--opacity-dim))); }`. Directly after it comes `.notes-box { position:relative; z-index:1; ... }`.
3. `css/base-and-toolbar.css`: `--opacity-dim: 0.6;` and `--opacity-dim-deep: 0.75;` (do not change either).
4. `docs/DESIGN_LANGUAGE.md`:
   - Section 3 strength table rows for `--opacity-dim` ("the dim behind the notes box, and the strength of the cutout title (a `--bg-color` layer fading to this strength)") and `--opacity-dim-deep` ("the dim outside the notes title: a second `--bg-color` layer over the `--opacity-dim` layer ...").
   - Section 10 "Dim with a cutout title": five bullets (the modal-may-name-itself bullet; the dim-levels bullet starting "The dim outside the title is `--opacity-dim-deep` (75%)"; the font/path bullet starting "The title is the word (Fascinate, capitals ..."; the width bullet starting "It is narrower than the modal's maximum width"; the fade bullet starting "It fades with the rest of the modal").
5. `docs/PROJECT_OVERVIEW.md`: sections 2 and 3 (the notes bullets) contain `with the word NOTES cut out of it at 60% (`--opacity-dim`) centred behind the box; a long note covers the title`; the section 8 "Notes box" row contains `cut out at 60% dead centre behind the box, the same centre as the box (over a white area it shows clearly)`.
6. No JavaScript refers to the overlay's siblings; `21-notes-modal.js` is not changed.

## Changes

### A. `index.html`

Directly after line 148 (the `#notes-overlay` div), add a new line: `  <div class="notes-title-invert" aria-hidden="true"></div>`. Nothing else in the file changes.

### B. `css/utility-views.css`

Replace everything from the line `.notes-overlay::before { ... }` (the first one) through the line `.notes-overlay.is-open::after { ... }` with the block below. Do not touch the `.notes-overlay { position:fixed; ... }` and `.notes-overlay[hidden]` lines above it, or `.notes-box` and the rules after it.

In the block, `PATHURL` stands for the exact `url("data:image/svg+xml,...")` text that is now in the unprefixed `mask-image:` declaration of the old `::after` rule (from `url("` to the closing `")`). Do not retype it: a small Python script reads it out of the file and builds the new block.

```css
/* Title cutout. The dim (::before, --opacity-dim-deep) has the letters NOTES masked out of it. Under the hole,
   .notes-title-invert shows the inverse of whatever is behind: a white layer with mix-blend-mode: difference at --opacity-dim.
   It is a sibling of the overlay, not a child: a blend mode only mixes inside its own stacking context, and the overlay is one.
   It sits at z-index 199, just under the overlay (200), so the box (z-index 1) is above it and a long note covers the title.
   The title is Fascinate drawn as a path (no font has to load); redraw it from fonts/fascinate-latin-400-normal.woff2 if the word changes. */
.notes-overlay, .notes-title-invert { --notes-title-width: min(700px, calc(100vw - 96px)); --notes-title-mask: PATHURL; }
.notes-overlay::before { content:''; position:absolute; inset:0; background:var(--bg-color); opacity:0; transition:opacity 0.3s var(--ease-out-quart);
  -webkit-mask-image: linear-gradient(#000, #000), var(--notes-title-mask); mask-image: linear-gradient(#000, #000), var(--notes-title-mask);
  -webkit-mask-repeat:no-repeat; mask-repeat:no-repeat;
  -webkit-mask-size:100% 100%, var(--notes-title-width) auto; mask-size:100% 100%, var(--notes-title-width) auto;
  -webkit-mask-position:0 0, 50% 50%; mask-position:0 0, 50% 50%;
  -webkit-mask-composite:xor; mask-composite:exclude; }
.notes-overlay.is-open::before { opacity:var(--opacity-dim-deep); }
.notes-title-invert { position:fixed; inset:0; z-index:199; pointer-events:none; background:var(--text-color); mix-blend-mode:difference; opacity:0; transition:opacity 0.3s var(--ease-out-quart);
  -webkit-mask-image: var(--notes-title-mask); mask-image: var(--notes-title-mask);
  -webkit-mask-repeat:no-repeat; mask-repeat:no-repeat;
  -webkit-mask-size:var(--notes-title-width) auto; mask-size:var(--notes-title-width) auto;
  -webkit-mask-position:50% 50%; mask-position:50% 50%; }
.notes-overlay.is-open ~ .notes-title-invert { opacity:var(--opacity-dim); }
.notes-overlay[hidden] ~ .notes-title-invert { display:none; }
```

Verify with Python afterwards: the file contains exactly one `data:image/svg+xml` and it is character-for-character the old path URL (compare with the text read before replacing); there is no `::after` rule left for `.notes-overlay`; `.notes-box` is unchanged.

### C. Docs (same task)

- `docs/DESIGN_LANGUAGE.md`:
  - Section 3 strength table: the `--opacity-dim` row's use becomes "the strength of the inverted cutout title in the notes box (a white `mix-blend-mode: difference` layer fading to this strength)". The `--opacity-dim-deep` row's use becomes "the dim behind the notes box: a `--bg-color` layer with the title letters masked out of it".
  - Replace the whole section 10 body (the five bullets, keep the heading) with:
    - "A modal that dims the screen may name itself with a title that is a cutout in the dim instead of text on top of it. Used only by the notes box for now."
    - "The dim is `--opacity-dim-deep` (75%): a `--bg-color` layer (`.notes-overlay::before`) with the letters masked out of it. Under the hole, a second layer (`.notes-title-invert`) shows the inverse of whatever is behind: white with `mix-blend-mode: difference` at `--opacity-dim` (60%), so over a white canvas the letters are dark grey, over black they are light grey, and a stroke under them flips. No `backdrop-filter`."
    - "`.notes-title-invert` is a sibling placed right after `.notes-overlay`, not a child, because a blend mode only mixes inside its own stacking context and the overlay is one. It sits at `z-index: 199`, just under the overlay (200), so the modal's box is still drawn above it."
    - "The title is the word (Fascinate, capitals; the cutout is the one place Fascinate is used, the modal titles stay Passion One), drawn as an SVG path in a data-URI mask kept once in `--notes-title-mask` and used by both layers, not as text, because a mask image cannot load web fonts. If the word or the font changes, redraw the path from the font file `fonts/fascinate-latin-400-normal.woff2` (Python fontTools: outline the glyphs, scale the ink to 700 units wide, flip the y axis)."
    - "It is narrower than the modal's maximum width (700px against 772px), centred on the screen, in the same centre as the modal, behind it. The box is drawn above it, so a long text covers it."
    - "Both layers fade with the rest of the modal: opacity only, 300ms, ease-out quart. `.notes-title-invert` is not shown while the overlay is hidden."
  - Section 8, "Notes title cutout" exception: append " The inverted layer (`.notes-title-invert`) is an extra element in `index.html` for the reason in section 10."
- `docs/PROJECT_OVERVIEW.md`:
  - Sections 2 and 3: replace `with the word NOTES cut out of it at 60% (`--opacity-dim`) centred behind the box; a long note covers the title` by `with the word NOTES cut out of it, centred behind the box, showing the inverse of what is behind it at 60% (`--opacity-dim`); a long note covers the title`.
  - Section 8 "Notes box" row: replace `cut out at 60% dead centre behind the box, the same centre as the box (over a white area it shows clearly)` by `cut out dead centre behind the box, the same centre as the box, showing the inverse of what is behind it at 60% (over a white area the letters are dark grey, over black they are light grey, and a stroke under them flips); the letters line up exactly with the hole in the dim, with no light or dark fringe at their edges; the page behind the dim is not inverted anywhere else`.
  - Section 4 or folder text: no change. If a quoted text is not found, report it and change nothing for it.

## Do NOT change

Any JS (including `21-notes-modal.js`), other CSS, `--opacity-dim`, `--opacity-dim-deep`, `.notes-box` and its rules, `@font-face`, fonts, durations, easing, the path itself, other docs, older plan files. No `backdrop-filter`. No tests, no commits.

## Rules for Haiku

Allowed files: `index.html`, `css/utility-views.css`, `docs/DESIGN_LANGUAGE.md`, `docs/PROJECT_OVERVIEW.md` (plus a temp script outside the repo). Check the Facts first (match on text if line numbers moved); stop and report if quoted text is not found. Use exact string replacement for text and a script for the CSS block and the path. Afterwards run `rg -n "notes-title-invert|notes-title-mask|opacity-dim" index.html css docs/DESIGN_LANGUAGE.md docs/PROJECT_OVERVIEW.md | cut -c1-170`, report the output, the verification result, and every line changed.

## Hand test (user)

1. Put a big white brush mark and a black area behind the middle of the screen, then hold the right button still for half a second: outside the letters the screen dims to 75% as before; the letters NOTES (Fascinate, centred) show the inverse colours of what is behind them: dark grey over white, light grey over black, and any stroke running under them flips.
2. Letter edges are crisp and the inverted letters fit the dim's hole exactly: no thin white or black fringe around them.
3. Empty box: it sits in front of the title's middle. Type a long note: the box grows over the title and covers it; delete the text and it shows again.
4. Close the box (click outside or Escape): the title and the dim fade out together over 300ms, no pop, and nothing is left on screen afterwards. Open it again: it fades in the same way.
5. With the HUD, drawer or prompt card open under the letters: the panel colours invert there too (expected); panels elsewhere are dimmed, not inverted.
6. About 400 px wide and about 400 px high: the title shrinks and stays centred; everything else about the notes box is as before.
7. Drawing, panning (middle/right drag), glide and the hold still work as before; the new layer never blocks a click.
8. Read section 10 of `docs/DESIGN_LANGUAGE.md` and check it matches what you see.
