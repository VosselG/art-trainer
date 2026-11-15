# Art Trainer — Settings title: really big, centred on the screen

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added. Apply after `ART_TRAINER_SETTINGS_TITLE_MOVE_PLAN.md` (already applied); this replaces its position and size.

## What the user asked for (their words)

"nvm make it really big, and center it vertically and horizontally" (their red box, on a 1920 px wide window, was about 1465 px wide and sat on the middle of the screen).

## Design (decided)

- The SETTINGS cutout is **much bigger**: its width is `min(76vw, 400vh)` (about 1460 px on a 1920 px window; the `400vh` limit keeps its height under 76% of the window height on a very wide, short window). Height keeps the glyph ratio (0.1895 of the width).
- It is **centred** on the screen, both ways: the same centre as the modal. The modal is drawn above it, so the middle of the word is hidden behind the modal and the two ends show out to the left and right.
- Strength stays at `--opacity-dim-faint` (25%). Nothing else about it changes.

## Facts (verified 2026-11-15; if any is false, stop and report)

1. `css/utility-views.css` lines 219 to 222 are:
   - `--settings-title-width: calc(var(--settings-w) + 24px);`
   - `--settings-title-height: calc(var(--settings-title-width) * 0.1895);`
   - `--settings-title-left: max(0px, calc(50vw - var(--settings-w) / 2 - 252px));`
   - `--settings-title-top: calc(50vh - var(--settings-h) / 2 - var(--settings-title-height) * 0.5);`
2. `docs/DESIGN_LANGUAGE.md`: the exceptions bullet "Settings title cutout" (about line 147) contains "252px left of the modal's left edge"; section 10 (about line 176) and section 12 (about line 200) each contain "to the upper left of the modal, its right end behind it". `docs/PROJECT_OVERVIEW.md` line 66 contains "cut out to the upper left of it (its right end tucked behind the modal)".

## Changes

### A. `css/utility-views.css`

Replace the first, third and fourth lines of fact 1 with:

- `--settings-title-width: min(76vw, 400vh);`
- `--settings-title-left: calc(50vw - var(--settings-title-width) / 2);`
- `--settings-title-top: calc(50vh - var(--settings-title-height) / 2);`

Keep the `--settings-title-height` line as it is. Nothing else in that file.

### B. Docs (same task)

- `docs/DESIGN_LANGUAGE.md`:
  - Exceptions bullet "Settings title cutout": replace "its width (the modal's width plus 24px) and its place (252px left of the modal's left edge, never less than 0 from the screen edge, and its top edge half the title's height above the modal's top edge, so the right end of the word tucks behind the modal's top-left corner)" with "its width (76% of the window width, at most 400% of its height) and its place (centred on the screen, the same centre as the modal, which hides the middle of the word)". If the exact wording differs, rewrite the same clause so it says that, and report it.
  - Section 10 and section 12: replace "to the upper left of the modal, its right end behind it" with "very big and centred on the screen behind the modal".
- `docs/PROJECT_OVERVIEW.md`: section 2 Settings modal bullet: replace "cut out to the upper left of it (its right end tucked behind the modal)" with "cut out very big and centred on the screen behind it (the modal hides its middle)". In the section 8 hand-test map, if the Settings title's position is described, change it the same way and add: at a window about 400 px wide it stays inside the screen. If no such text exists, add nothing and report it.
- If a quoted text is not found, report it and change nothing for it.

## Do NOT change

The mask path, `--opacity-dim-faint`, `--opacity-dim`, z-indexes, the modal, the dim layer, any JS or HTML, the notes title, other docs, older plan files. No `backdrop-filter`. No tests, no commits.

## Rules for Haiku

Allowed files: `css/utility-views.css`, `docs/DESIGN_LANGUAGE.md`, `docs/PROJECT_OVERVIEW.md`. Check the Facts first (match on text if line numbers moved); stop and report if quoted text is not found. Afterwards run `rg -n "settings-title-(width|left|top)|upper left|252px" css docs/DESIGN_LANGUAGE.md docs/PROJECT_OVERVIEW.md | cut -c1-200` and report the output and every line changed. No "252px" or Settings-related "upper left" may remain.

## Hand test (user)

1. Open Settings: the word SETTINGS is huge (about three quarters of the window width) and centred on the screen, the same centre as the modal. Its middle is hidden behind the modal; the left and right ends show.
2. It is still very faint (25%), over black and over strokes.
3. Make the window about 400 px wide, then very wide and short: the word stays on screen and centred.
4. It fades in and out with the modal. The NOTES title is unchanged.
