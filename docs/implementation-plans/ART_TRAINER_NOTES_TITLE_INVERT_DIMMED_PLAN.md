# Art Trainer — the NOTES cutout inverts the picture you actually see (the dimmed one)

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added. No JavaScript change. Follow-up to `ART_TRAINER_NOTES_TITLE_INVERT_PLAN.md` (applied).

## What the user asked for

"I want it to inverse whatever is behind it, with the ability to adjust how strong its opacity is, of the inversed result." And earlier: both the part over black and the part over strokes should LOOK the same strength.

## What went wrong (planner's mistake)

The letters are a hole in the 75% dim, and the inverting layer sat under the dim, so it inverted the **undimmed** picture. The strokes you see are dim grey (25%), but inside the letters they were white, so their inverse was near-black while black canvas inverted to light grey. Two different looks for two things that appear nearly the same on screen.

## Fix (design, decided)

Invert what is on screen **after** the dim. Order from bottom to top:

1. canvas and panels (unchanged),
2. `.notes-dim`: the 75% black dim over the **whole screen**, no hole (new element),
3. `.notes-title-invert`: white, `mix-blend-mode: difference`, masked to the letters, at `--opacity-dim` (the adjustable strength of the inverted result),
4. `.notes-overlay` with the box on top (unchanged).

Per channel the letters become `(1 − a) × seen + a × (1 − seen)`, where `seen` is the dimmed picture and `a` is `--opacity-dim`. Because the dimmed picture only ranges from 0 (black) to 0.25 (a white stroke), the two cases land close together and both are real inverses (light where the picture is dark):

| `--opacity-dim` | letters over black canvas | letters over a white stroke |
|---|---|---|
| 0.5 | 50% | 50% (flat: 0.5 is always flat, avoid it) |
| 0.6 | 60% | 55% |
| 0.7 | 70% | 60% |
| 0.8 | 80% | 65% |
| 1.0 | 100% | 75% |

Higher number = stronger, lighter, more inverted letters; the number works the same way over everything.

Do not change the value of `--opacity-dim` (the user set it; today it is `0.5`, which is the flat case, so tell the user to try `0.7`). Do not change `--opacity-dim-deep` (0.75), the path, the width, the centring, the box, the durations, or any JS.

## Facts (verified 2026-11-15; if any is false, stop and report)

1. `index.html` line 148 is the `#notes-overlay` div (with the textarea inside) and line 149 is `  <div class="notes-title-invert" aria-hidden="true"></div>`.
2. `css/utility-views.css`, in the notes block:
   - `.notes-overlay { position:fixed; inset:0; z-index:200; ... }` and `.notes-overlay[hidden] { display:none; }`;
   - a block comment starting `/* Title cutout. The dim (::before, --opacity-dim-deep) has the letters NOTES masked out of it.` and ending `if the word changes. */`;
   - the rule `.notes-overlay, .notes-title-invert { --notes-title-width: ...; --notes-title-mask: url("data:image/svg+xml,..."); }` (one very long line);
   - the rule `.notes-overlay::before { ... mask ... mask-composite:exclude; }` over six lines, then `.notes-overlay.is-open::before { opacity:var(--opacity-dim-deep); }`;
   - `.notes-title-invert { position:fixed; inset:0; z-index:199; ... }` over five lines, then `.notes-overlay.is-open ~ .notes-title-invert { opacity:var(--opacity-dim); }` and `.notes-overlay[hidden] ~ .notes-title-invert { display:none; }`;
   - then `.notes-box { ... }`.
3. The highest panel z-index is 112 (`css/prompt-card.css`); `css/stats-views.css` line 13 has a `z-index: 200` on the storage warning and line 113 a `z-index: 10000` on the chart tooltip. Both are fine: the dim at 198 sits under the storage warning (it stays readable) and chart tooltips never show while the notes box is open. Do not change them.
4. `css/base-and-toolbar.css`: `--opacity-dim: 0.5;` and `--opacity-dim-deep: 0.75;` (line 28 and 29).
5. `js/app/21-notes-modal.js` only reads `#notes-overlay` (`notesOverlay`) and toggles `is-open` and `hidden` on it.
6. `docs/DESIGN_LANGUAGE.md` section 3 table currently says `--opacity-dim` is `0.7` (the CSS says `0.5`) and section 10 and the section 8 exception describe the old two-layer design. `docs/PROJECT_OVERVIEW.md` sections 2 and 3 and the section 8 "Notes box" row say "at 70% (`--opacity-dim`)".

## Changes

### A. `index.html`

Insert one new line between line 148 (`#notes-overlay`) and line 149 (the invert div): `  <div class="notes-dim" aria-hidden="true"></div>`. Nothing else in the file changes. Result order: overlay, dim, invert.

### B. `css/utility-views.css`

Use a Python script (read the file, edit, write back) so the long path line is never retyped.

1. Replace the block comment (from `/* Title cutout.` to `if the word changes. */`) with:

```css
/* Title cutout. .notes-dim darkens the whole screen (--opacity-dim-deep). On top of it, .notes-title-invert is a white layer with
   mix-blend-mode: difference, masked to the letters NOTES, at --opacity-dim: the letters show the inverse of what is on screen
   (the dimmed picture), mixed in at that strength. Both are siblings of the overlay, not children: a blend mode only mixes
   inside its own stacking context, and the overlay is one. z-index: dim 198, invert 199, overlay 200, so the box (z-index 1 in
   the overlay) is above both and a long note covers the title.
   The title is Fascinate drawn as a path (no font has to load); redraw it from fonts/fascinate-latin-400-normal.woff2 if the word changes. */
```

2. In the rule `.notes-overlay, .notes-title-invert { --notes-title-width: ...; --notes-title-mask: ...; }` change only the selector to `.notes-title-invert` (the overlay no longer needs the variables). The values, including the path, stay character for character.
3. Delete the whole `.notes-overlay::before { ... }` rule (six lines) and the `.notes-overlay.is-open::before { ... }` line.
4. Add, right after the variables rule:

```css
.notes-dim { position:fixed; inset:0; z-index:198; pointer-events:none; background:var(--bg-color); opacity:0; transition:opacity 0.3s var(--ease-out-quart); }
.notes-overlay.is-open ~ .notes-dim { opacity:var(--opacity-dim-deep); }
.notes-overlay[hidden] ~ .notes-dim { display:none; }
```

5. The `.notes-title-invert` rules (five lines, the `is-open ~` opacity rule and the `[hidden] ~` rule) stay unchanged.
6. Verify with Python: exactly one `data:image/svg+xml` in the file and it is identical to the one before the edit; no `.notes-overlay::before` or `.notes-overlay::after` remains; `.notes-box` rules unchanged; the three `.notes-dim` rules exist.

### C. Docs (same task; use the real CSS value, never type a percentage for `--opacity-dim`)

- `docs/DESIGN_LANGUAGE.md`:
  - Section 3 table: `--opacity-dim` value becomes the value in `css/base-and-toolbar.css` (`0.5` today), use: "the strength of the inverted title in the notes box: the white `mix-blend-mode: difference` layer fades to this strength; higher is stronger (0.5 is flat grey, avoid it)". `--opacity-dim-deep` use: "the dim over the whole screen behind the notes box (`.notes-dim`)".
  - Replace the section 10 bullets about the dim and the sibling (the second and third bullets) with: "The screen is dimmed to `--opacity-dim-deep` by `.notes-dim` (a `--bg-color` layer over everything, with no hole). On top of it, `.notes-title-invert` shows the inverse of what is on screen: white with `mix-blend-mode: difference`, masked to the letters, at `--opacity-dim`. The title therefore inverts the dimmed picture, not the raw one, so it reads the same over black and over strokes. No `backdrop-filter`." and "`.notes-dim` and `.notes-title-invert` are siblings placed right after `.notes-overlay`, not children, because a blend mode only mixes inside its own stacking context and the overlay is one. They sit at `z-index: 198` and `199`, just under the overlay (200), so the modal's box is still drawn above them."
  - Section 10, the "Both layers fade" bullet: "Both layers fade" stays true; change "`.notes-title-invert` is not shown while the overlay is hidden" to "Neither is shown while the overlay is hidden".
  - Section 8 "Notes title cutout": replace the last sentence by "The dim and inverted layers (`.notes-dim`, `.notes-title-invert`) are extra elements in `index.html` for the reason in section 10."
- `docs/PROJECT_OVERVIEW.md`: in sections 2 and 3 replace `showing the inverse of what is behind it at 70% (`--opacity-dim`)` by `showing the inverse of the dimmed picture behind it, at the strength `--opacity-dim` sets`. In the section 8 "Notes box" row replace `showing the inverse of what is behind it at 70% (over a white area the letters are dark grey, over black they are light grey, and a stroke under them flips)` by `showing the inverse of the dimmed picture behind it at the strength `--opacity-dim` sets (light letters over black and over strokes alike, a little lighter over black)`. Also replace `the page behind the dim is not inverted anywhere else` by `the page outside the letters is only dimmed, not inverted`. If a quoted phrase is not found, report it and change nothing for it.

## Do NOT change

Any JS; `--opacity-dim` and `--opacity-dim-deep` values; `.notes-box` and its rules; the path; `--notes-title-width`; durations; easing; other CSS and docs; older plan files. No `backdrop-filter`. No tests, no commits.

## Rules for Haiku

Allowed files: `index.html`, `css/utility-views.css`, `docs/DESIGN_LANGUAGE.md`, `docs/PROJECT_OVERVIEW.md` (plus a temp script outside the repo). Check the Facts first (match on text if line numbers moved); stop and report if quoted text is not found. Afterwards run `rg -n "notes-dim|notes-title-invert|notes-overlay::|opacity-dim" index.html css docs/DESIGN_LANGUAGE.md docs/PROJECT_OVERVIEW.md | cut -c1-170` and report the output, the verification result, and every line changed.

## Hand test (user)

1. In `css/base-and-toolbar.css` set `--opacity-dim` to `0.7` (0.5 is flat grey; that is the maths, not a bug). Make a black canvas with some white strokes, hold the right button still for half a second: the whole screen dims to 75% including inside the letters; the letters NOTES are light grey over the black and almost the same light grey over the strokes.
2. Try `0.6` and `0.9`: the letters get weaker and stronger together; they never go dark over strokes.
3. Draw a big white mark and put the letters over it: still light. Letter edges are crisp with no fringe.
4. The box sits in front of the letters; a long note covers them.
5. Close the box (click outside, Escape): dim and letters fade out together over 300ms with nothing left behind; open again: fades in.
6. Narrow (about 400 px) and short windows: the title shrinks and stays centred.
7. Drawing, panning, glide and the hold still work; the new layers never block a click; the HUD, drawer and prompt card are dimmed under the dim like everything else.
8. Section 10 of `docs/DESIGN_LANGUAGE.md` matches what you see.
