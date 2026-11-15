# Art Trainer — the NOTES cutout: invert at 100%, then fade the inverted result toward black

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added. No JavaScript change. Follow-up to `ART_TRAINER_NOTES_TITLE_INVERT_DIMMED_PLAN.md` (applied).

## What the user asked for (their words)

1. The word layer is there at 100% opacity.
2. It inverts every colour behind it, still at 100%.
3. Now that it has inverted everything, turn the opacity of that inverted result down.

Chosen look ("B"): the letters are the inverse of the dimmed picture, faded toward black by the opacity setting. The aim is that the letters over black and the letters over a stroke look as close in strength as possible.

## Design (decided)

Layers, bottom to top:

1. canvas and panels (unchanged);
2. `.notes-dim`: black at `--opacity-dim-deep` over the whole screen (exists; only its z-index changes, 198 → 197);
3. `.notes-title-invert`: white, `mix-blend-mode: difference`, masked to the letters, at **full opacity** (1) when open (z-index 198). The letters now show the full inverse of the dimmed picture: `1 − D`, where `D` is the dimmed picture;
4. **new** `.notes-title-fade`: `--bg-color` (black), same letter mask, normal blend, at opacity `calc(1 - var(--opacity-dim))` when open (z-index 199). It lays black over the inverted letters, so the result is `a × (1 − D)` where `a` is `--opacity-dim`;
5. `.notes-overlay` with the box (z-index 200, unchanged).

`--opacity-dim` now means "strength of the letters", where 1 is the full inverse and lower is dimmer, and the letters never go flat grey. With `--opacity-dim-deep` at 0.75 a white stroke is 25% bright when dimmed, so the letters over a stroke are always 75% as strong as over black:

| `--opacity-dim` | letters over black | letters over a white stroke |
|---|---|---|
| 0.5 | 50% | 37.5% |
| 0.7 | 70% | 52.5% |
| 1.0 | 100% | 75% |

The gap is `a × (1 − --opacity-dim-deep)`; a smaller gap comes from a lower `--opacity-dim` or a higher `--opacity-dim-deep`. Do not change either value (the user owns them; today `--opacity-dim` is `0.7`, `--opacity-dim-deep` is `0.75`).

Do not change the path, the width, the centring, the box, the durations or any JS. No `backdrop-filter`.

## Facts (verified 2026-11-15; if any is false, stop and report)

1. `index.html` lines 148 to 150: `#notes-overlay` (with the textarea), then `<div class="notes-dim" aria-hidden="true"></div>`, then `<div class="notes-title-invert" aria-hidden="true"></div>`.
2. `css/utility-views.css` lines 150 to 166: the block comment starting `/* Title cutout. .notes-dim darkens`, the variables rule `.notes-title-invert { --notes-title-width: ...; --notes-title-mask: ...; }` (one very long line), the three `.notes-dim` rules (z-index 198), the `.notes-title-invert` rule (five lines, z-index 199, `opacity:0`, difference blend), `.notes-overlay.is-open ~ .notes-title-invert { opacity:var(--opacity-dim); }` and `.notes-overlay[hidden] ~ .notes-title-invert { display:none; }`. Then `.notes-box`.
3. `css/base-and-toolbar.css` lines 28 and 29: `--opacity-dim: 0.7;` and `--opacity-dim-deep: 0.75;`.
4. `js/app/21-notes-modal.js` only toggles `is-open` and `hidden` on `#notes-overlay`.
5. `docs/DESIGN_LANGUAGE.md`: line 65 (`--opacity-dim` row), line 145 (section 8 "Notes title cutout"), lines 175 and 176 (section 10 bullets). `docs/PROJECT_OVERVIEW.md` has the phrase `showing the inverse of the dimmed picture behind it, at the strength `--opacity-dim` sets` twice (sections 2 and 3, lines 65 and 172) and `showing the inverse of the dimmed picture behind it at the strength `--opacity-dim` sets` once (section 8, line 525).

## Changes

### A. `index.html`

Add one line right after the `notes-title-invert` line: `  <div class="notes-title-fade" aria-hidden="true"></div>`. Order: overlay, dim, invert, fade. Nothing else changes.

### B. `css/utility-views.css`

Use a Python script (read the file, edit, write back) so the long path line is never retyped.

1. Replace the block comment (from `/* Title cutout.` to `if the word changes. */`) with:

```css
/* Title cutout. .notes-dim darkens the whole screen (--opacity-dim-deep). On top of it, .notes-title-invert is a white layer with
   mix-blend-mode: difference, masked to the letters NOTES, at full opacity: the letters are the complete inverse of the dimmed
   picture. .notes-title-fade is a black layer with the same mask on top of that, at 1 minus --opacity-dim: it fades the inverted
   letters toward black, so --opacity-dim is the strength of the letters (the result is --opacity-dim times the inverse).
   All of them are siblings of the overlay, not children: a blend mode only mixes inside its own stacking context, and the
   overlay is one. z-index: dim 197, invert 198, fade 199, overlay 200, so the box (z-index 1 in the overlay) is above all of
   them and a long note covers the title.
   The title is Fascinate drawn as a path (no font has to load); redraw it from fonts/fascinate-latin-400-normal.woff2 if the word changes. */
```

2. The variables rule: change only the selector from `.notes-title-invert` to `.notes-title-invert, .notes-title-fade`. Values, including the path, stay character for character.
3. `.notes-dim`: change `z-index:198` to `z-index:197`. Nothing else in those three rules.
4. `.notes-title-invert` rule: change `z-index:199` to `z-index:198`. Everything else in the five lines stays. Change the open rule to `.notes-overlay.is-open ~ .notes-title-invert { opacity:1; }`. The `[hidden] ~` rule stays.
5. Add right after the `.notes-title-invert` hidden rule:

```css
.notes-title-fade { position:fixed; inset:0; z-index:199; pointer-events:none; background:var(--bg-color); opacity:0; transition:opacity 0.3s var(--ease-out-quart);
  -webkit-mask-image: var(--notes-title-mask); mask-image: var(--notes-title-mask);
  -webkit-mask-repeat:no-repeat; mask-repeat:no-repeat;
  -webkit-mask-size:var(--notes-title-width) auto; mask-size:var(--notes-title-width) auto;
  -webkit-mask-position:50% 50%; mask-position:50% 50%; }
.notes-overlay.is-open ~ .notes-title-fade { opacity:calc(1 - var(--opacity-dim)); }
.notes-overlay[hidden] ~ .notes-title-fade { display:none; }
```

6. Verify with Python: exactly one `data:image/svg+xml` in the file and it is identical to the one before the edit; the variables rule's selector lists both layers; no `.notes-overlay::before` or `::after`; the `.notes-box` rules are unchanged.

### C. Docs (same task; never type a percentage for `--opacity-dim`, it is a variable)

- `docs/DESIGN_LANGUAGE.md`:
  - Section 3 table, `--opacity-dim` row: value stays as the CSS says (`0.7`); use becomes "the strength of the title in the notes box: the letters are the inverse of the dimmed picture, faded toward black to this strength; 1 is the full inverse, lower is dimmer".
  - Section 10, the bullet at line 175: replace with "The screen is dimmed to `--opacity-dim-deep` by `.notes-dim` (a `--bg-color` layer over everything, with no hole). On top of it, `.notes-title-invert` shows the full inverse of what is on screen: white with `mix-blend-mode: difference`, masked to the letters, at full opacity. `.notes-title-fade` then lays the same letters in `--bg-color` over it at `1 - --opacity-dim`, so the letters are `--opacity-dim` times the inverse of the dimmed picture. It reads about the same over black and over strokes (the stroke is as strong as the dim lets it be). No `backdrop-filter`."
  - Line 176: replace with "`.notes-dim`, `.notes-title-invert` and `.notes-title-fade` are siblings placed right after `.notes-overlay`, not children, because a blend mode only mixes inside its own stacking context and the overlay is one. They sit at `z-index: 197`, `198` and `199`, just under the overlay (200), so the modal's box is still drawn above them."
  - Section 8 line 145: replace `The dim and inverted layers (`.notes-dim`, `.notes-title-invert`)` with `The dim, inverted and fade layers (`.notes-dim`, `.notes-title-invert`, `.notes-title-fade`)`.
  - Section 10, the "Both layers fade" bullet: say "All three layers fade with the rest of the modal" instead of "Both layers", and "None is shown while the overlay is hidden".
- `docs/PROJECT_OVERVIEW.md`: in sections 2 and 3 replace `showing the inverse of the dimmed picture behind it, at the strength `--opacity-dim` sets` by `showing the inverse of the dimmed picture behind it, faded toward black to the strength `--opacity-dim` sets`. In the section 8 "Notes box" row replace `showing the inverse of the dimmed picture behind it at the strength `--opacity-dim` sets (light letters over black and over strokes alike, a little lighter over black)` by `showing the inverse of the dimmed picture behind it, faded toward black to the strength `--opacity-dim` sets (light letters over black and over strokes, a little lighter over black; the letters over a stroke are always a fixed fraction of the strength over black)`. Also add to that row's list: `; no second inverted or dark fringe at the letter edges`. If a quoted phrase is not found, report it and change nothing for it.

## Do NOT change

Any JS; `--opacity-dim` and `--opacity-dim-deep` values; `.notes-box` and its rules; the path; `--notes-title-width`; durations; easing; other CSS and docs; older plan files. No `backdrop-filter`. No tests, no commits.

## Rules for Haiku

Allowed files: `index.html`, `css/utility-views.css`, `docs/DESIGN_LANGUAGE.md`, `docs/PROJECT_OVERVIEW.md` (plus a temp script outside the repo). Check the Facts first (match on text if line numbers moved); stop and report if quoted text is not found. Afterwards run `rg -n "notes-dim|notes-title-invert|notes-title-fade|notes-overlay::|opacity-dim" index.html css docs/DESIGN_LANGUAGE.md docs/PROJECT_OVERVIEW.md | cut -c1-170` and report the output, the verification result, and every line changed.

## Hand test (user)

1. Black canvas with white strokes; hold the right button still for half a second: the screen dims to 75% and the letters NOTES show in light grey over black and in a slightly dimmer light grey over the strokes (about three quarters as strong).
2. In `css/base-and-toolbar.css` try `--opacity-dim` at `0.5` and `1`: the letters get dimmer and stronger together; they never go flat grey and never disappear (flat grey was the old 0.5 behaviour).
3. Letter edges are crisp, with no light or dark fringe.
4. The box sits in front of the letters; a long note covers them.
5. Close the box (click outside, Escape): dim and letters fade out together over 300ms with nothing left behind; open again: fades in.
6. Narrow (about 400 px) and short windows: the title shrinks and stays centred.
7. Drawing, panning, glide and the hold still work; no new layer blocks a click.
8. Section 10 of `docs/DESIGN_LANGUAGE.md` matches what you see.
