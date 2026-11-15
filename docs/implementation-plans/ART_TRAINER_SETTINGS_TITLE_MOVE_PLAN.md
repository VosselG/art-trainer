# Art Trainer — Settings title: move it left and make it much dimmer

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added. Apply after `ART_TRAINER_SETTINGS_MODAL_PLAN.md` (already applied).

## What the user asked for (their words)

"move the settings title there. Also make it very dim, like 25%" (with a screenshot where they drew a red box around the area to the upper left of the modal: left edge about 250px left of the modal's left edge, top edge about 55px above the modal's top edge, as wide as the title).

## Design (decided)

- The SETTINGS cutout keeps its size (the modal's width plus 24px). It moves **left**, so its left edge is 252px left of the modal's left edge (was 24px), and **up/down** so its top edge is half the title's height above the modal's top edge (was 70% of its height above). So the right part of the word still tucks behind the modal's top-left corner, and the left part sits out in the open at the upper left.
- It must never start off the screen on a narrow window: the left position is never less than 0.
- Strength: the letters are 25% of the inverse (was 50%). A new variable `--opacity-dim-faint: 0.25` holds it. (The user asked for 25% for this title; `--opacity-dim` stays 0.5 for the notes title and is not touched.)

## Facts (verified 2026-11-15; if any is false, stop and report)

1. `css/utility-views.css` lines 216 to 222 are a rule `.settings-overlay, .settings-title-invert, .settings-title-fade { --settings-w: ...; --settings-h: ...; --settings-title-width: calc(var(--settings-w) + 24px); --settings-title-height: calc(var(--settings-title-width) * 0.1895); --settings-title-left: calc(50vw - var(--settings-w) / 2 - 24px); --settings-title-top: calc(50vh - var(--settings-h) / 2 - var(--settings-title-height) * 0.7); ... }`.
2. Line 242 is `.settings-overlay.is-open ~ .settings-title-fade { opacity:calc(1 - var(--opacity-dim)); }`.
3. `css/base-and-toolbar.css` `:root` has `--opacity-dim: 0.5;` and `--opacity-dim-deep: 0.75;` under `/* Opacity levels */`.
4. `docs/DESIGN_LANGUAGE.md`: the table row for `--opacity-dim-deep` is on line 66; the exceptions bullet "Settings title cutout" is on line 146; section 10 mentions the Settings title on line 175; section 12 has the bullet "The title SETTINGS is a cutout in the dim, Passion One capitals, at the modal's top left, behind it (section 10)." (line 199).
5. `docs/PROJECT_OVERVIEW.md` line 66 (section 2, Settings modal bullet) says "the word SETTINGS cut out behind its top-left corner". The section 8 hand-test map may also describe the Settings title position; find it with `rg -n "SETTINGS" docs/PROJECT_OVERVIEW.md | cut -c1-220`.

## Changes

### A. `css/base-and-toolbar.css`

After the line `--opacity-dim-deep: 0.75;` add `  --opacity-dim-faint: 0.25;`. Nothing else.

### B. `css/utility-views.css`

1. In the rule of fact 1, replace the two lines:
   - `--settings-title-left: calc(50vw - var(--settings-w) / 2 - 24px);` with `--settings-title-left: max(0px, calc(50vw - var(--settings-w) / 2 - 252px));`
   - `--settings-title-top: calc(50vh - var(--settings-h) / 2 - var(--settings-title-height) * 0.7);` with `--settings-title-top: calc(50vh - var(--settings-h) / 2 - var(--settings-title-height) * 0.5);`
2. Replace line 242 with `.settings-overlay.is-open ~ .settings-title-fade { opacity:calc(1 - var(--opacity-dim-faint)); }`.
3. Nothing else in that file (the mask, sizes and z-indexes stay).

### C. Docs (same task)

- `docs/DESIGN_LANGUAGE.md`:
  - Add a table row right after the `--opacity-dim-deep` row: `| `--opacity-dim-faint` | `0.25` | the strength of the title in the Settings modal (same method as `--opacity-dim`, but fainter) |`
  - Exceptions bullet "Settings title cutout": replace "its place (24px left of the modal's left edge, bottom 30% behind the modal's top edge)" with "its place (252px left of the modal's left edge, never less than 0 from the screen edge, and its top edge half the title's height above the modal's top edge, so the right end of the word tucks behind the modal's top-left corner)".
  - Section 10, the sentence naming the Settings title: replace "at the modal's top left, behind it" with "to the upper left of the modal, its right end behind it, at the fainter strength `--opacity-dim-faint`".
  - Section 12 bullet about the title: replace "at the modal's top left, behind it (section 10)" with "to the upper left of the modal, its right end behind it, at `--opacity-dim-faint` strength (section 10)".
- `docs/PROJECT_OVERVIEW.md`:
  - Section 2 Settings modal bullet: replace "the word SETTINGS cut out behind its top-left corner" with "the word SETTINGS cut out to the upper left of it (its right end tucked behind the modal), very faint (25% strength, `--opacity-dim-faint`)".
  - Wherever the hand-test map (section 8) describes the SETTINGS title position or strength, change it the same way and add: the word is much fainter than the NOTES title and does not start off the screen at a narrow window. If no such text exists, add nothing and report it.
- If a quoted text is not found, report it and change nothing for it.

## Do NOT change

`--opacity-dim` or any notes rule; the mask path; sizes, z-indexes, the modal, the dim layer; any JS or HTML; other docs; older plan files. No `backdrop-filter`. No tests, no commits.

## Rules for Haiku

Allowed files: `css/base-and-toolbar.css`, `css/utility-views.css`, `docs/DESIGN_LANGUAGE.md`, `docs/PROJECT_OVERVIEW.md`. Check the Facts first (match on text if line numbers moved); stop and report if quoted text is not found. Afterwards run `rg -n "opacity-dim-faint|settings-title-left|settings-title-top" css docs/DESIGN_LANGUAGE.md docs/PROJECT_OVERVIEW.md | cut -c1-200` and report the output and every line changed.

## Hand test (user)

1. Open Settings: the word SETTINGS sits at the upper left, its left end about 250px left of the modal and its top about level with the red box you drew; its right end tucks behind the modal's top-left corner.
2. The letters are very faint (about a quarter strength), clearly fainter than the NOTES title, over black and over strokes.
3. Narrow the window to about 400px wide: the title stays on screen (starts at the left edge) and does not overflow.
4. It fades in and out with the modal, and the NOTES title is unchanged.
