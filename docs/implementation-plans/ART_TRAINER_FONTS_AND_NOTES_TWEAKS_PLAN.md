# Art Trainer — fonts (Manrope, Gasoek One, Changa One), dashed notes box, 4x note limit

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added to the repo. Run this plan first; `ART_TRAINER_PANEL_MOTION_PLAN.md` runs after it.

## What the user asked for

1. The notes box outline is **dashed**.
2. The note character limit is **quadrupled**: 2000 -> 8000 characters.
3. Fonts:
   - regular (non-title) text of the whole app: **Manrope**;
   - title text of the app: **Gasoek One, in all caps**;
   - the notes box: **Changa One, italic**.

## Decisions (planner)

- **The "limit"** is read as the note character limit (`MAX_INSIGHT_TEXT`, 2000). New value 8000. The limit of 5000 notes (`MAX_INSIGHTS`) stays. Eight thousand characters per note could in theory exceed browser storage; storage failures are already handled by the existing storage warning, so no new code.
- **Font files are local.** The app runs from `file://`, so no CDN link. The user downloads three `.woff2` files into a new `fonts/` folder at the repo root before the hand test (Haiku does not download anything). The CSS refers to them by relative URL. Latin subset only.
  - `fonts/manrope-latin-wght-normal.woff2` (variable weight, 200 to 800)
  - `fonts/gasoek-one-latin-400-normal.woff2` (one weight, 400)
  - `fonts/changa-one-latin-400-italic.woff2` (one weight, 400, real italic)
- **Gasoek One has one weight (400).** Titles must be `font-weight: 400`, otherwise the browser fakes a bold. This is a deliberate exception to "600 for titles" in the design language; document it.
- **What counts as a title** (Gasoek One, uppercase, weight 400):
  1. `.prompt-title` (the prompt card title, `css/prompt-card.css`)
  2. `.variation-title` (the stats drawer title, `css/stats-views.css`)
  3. `.variation-eyebrow` (the drawer eyebrow, `css/stats-views.css`)
  4. `.hud-group-label` (the HUD group labels "Shapes" and "Practice", `css/hud.css`)
  5. The first child of `.stats-drawer .variation-section-head` (drawer section heads, `css/stats-drawer.css`; already uppercase)
  Everything else (buttons, rows, numbers, tooltips, the rule line, chips, text boxes, the zoom readout) is regular text in Manrope.
- **Variables.** The user's request authorises three new variables, defined on `:root` in `css/base-and-toolbar.css` and listed in `docs/DESIGN_LANGUAGE.md` section 3: `--font-body`, `--font-title`, `--font-notes`. The body `font-family` becomes `var(--font-body)`. All other `font-family`/`font:` uses are `font: inherit` and need no change.
- Gasoek One is wide and heavy. Text may be wider than before; the hand test checks overflow. Letter-spacing of the existing uppercase labels (0.1em) stays.

## Facts (verified 2026-11-15; if any is false, stop and report)

1. `css/base-and-toolbar.css` line 44 is `  font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;` inside `body`. Line 31-32 are the `/* Shadows */` comment and `--shadow-panel`; `:root` closes on line 35.
2. `css/utility-views.css` line 152 is the long `.notes-box` rule. It contains `border:1px solid var(--panel-border);` and `font:inherit; font-size:var(--font-lg); font-weight:400;`.
3. `js/practice/practice-preferences.js` line 12 is `const MAX_INSIGHT_TEXT = 2000;` and the constant is used on lines 55, 171 and 187 (no other literal 2000 relates to notes).
4. `index.html` line 148 has `maxlength="2000"` on `#notes-box`.
5. `css/prompt-card.css` line 31: `.prompt-title { margin-top:2px; font-size:var(--font-md); font-weight:600; ...`. `css/stats-views.css` lines 25-37: `.variation-eyebrow` (uppercase, `--font-xs`) and `.variation-title` (`font-weight: 600; letter-spacing: -0.01em;`). `css/hud.css` line 61: `.hud-group-label` (uppercase, `--font-xs`). `css/stats-drawer.css` lines 184-188: `.stats-drawer .variation-section-head` (uppercase, `--font-xs`, `letter-spacing: 0.1em`).

## Changes

### A. `css/base-and-toolbar.css`

1. At the very top of the file, before `:root`, add:
```css
/* Fonts: local files so the app works from file://. Latin subset only. */
@font-face { font-family: "Manrope"; src: url("../fonts/manrope-latin-wght-normal.woff2") format("woff2"); font-weight: 200 800; font-style: normal; font-display: swap; }
@font-face { font-family: "Gasoek One"; src: url("../fonts/gasoek-one-latin-400-normal.woff2") format("woff2"); font-weight: 400; font-style: normal; font-display: swap; }
@font-face { font-family: "Changa One"; src: url("../fonts/changa-one-latin-400-italic.woff2") format("woff2"); font-weight: 400; font-style: italic; font-display: swap; }
```
2. In `:root`, after the `--font-xl: 30px;` line, add:
```css
  /* Font families */
  --font-body: Manrope, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  --font-title: "Gasoek One", Manrope, ui-sans-serif, system-ui, sans-serif;
  --font-notes: "Changa One", Manrope, ui-sans-serif, system-ui, sans-serif;
```
3. In `body`, replace the `font-family: Inter, ...` line with `font-family: var(--font-body);`.

### B. Titles (add `font-family: var(--font-title); font-weight: 400; text-transform: uppercase;` to each)

- `css/prompt-card.css` `.prompt-title`: change `font-weight:600;` to `font-weight:400;`, and add `font-family:var(--font-title); text-transform:uppercase;` in the same rule.
- `css/stats-views.css` `.variation-eyebrow`: add `font-family: var(--font-title); font-weight: 400;` (it is already uppercase). `.variation-title`: change `font-weight: 600;` to `font-weight: 400;`, change `letter-spacing: -0.01em;` to `letter-spacing: 0;`, add `font-family: var(--font-title); text-transform: uppercase;`.
- `css/hud.css` `.hud-group-label`: add `font-family: var(--font-title); font-weight: 400;` (already uppercase). Read the rule first; if it sets another weight, replace it with 400.
- `css/stats-drawer.css`: after the `.stats-drawer .variation-section-head { ... }` rule add:
```css
.stats-drawer .variation-section-head > :first-child { font-family: var(--font-title); font-weight: 400; }
```
  (the head is already uppercase, and the existing `> :first-child { opacity: ... }` rule keeps working).
- Do not add Gasoek One anywhere else. If a title is truncated or overlaps something while you work, do not fix it; report it.

### C. Notes box and dashed border (`css/utility-views.css`, line 152 `.notes-box` rule)

- Replace `border:1px solid var(--panel-border);` with `border:1px dashed var(--panel-border);`.
- Replace `font:inherit; font-size:var(--font-lg); font-weight:400;` with `font:inherit; font-family:var(--font-notes); font-style:italic; font-size:var(--font-lg); font-weight:400;`.
- Do not touch anything else in the rule. The `.notes-box:focus` rule (border colour only) stays; the focused border stays dashed.

### D. Note limit 2000 -> 8000

- `js/practice/practice-preferences.js` line 12: `const MAX_INSIGHT_TEXT = 8000;`
- `index.html` line 148: `maxlength="8000"`.
- Run `rg -n "2000" docs/ js/practice js/app index.html` and fix every sentence that states the note or insight length limit (for example `PROJECT_OVERVIEW.md`: "A note is 2000 characters at most", "Insight text: 1 to 2000 characters", and in `docs/WORDING_GLOSSARY.md` if it appears). Do not change unrelated 2000 values (for example `MAX_TRACE_WIDTH_CSS_PX` = 2400 is not one; telemetry codec limits are not one).
- Old saves and backups with notes up to 2000 characters stay valid (the new limit is larger).

### E. Docs (same task)

- `docs/DESIGN_LANGUAGE.md`:
  - Section 3 "Text": replace the font stack line with a table of the three variables (`--font-body` Manrope: all regular text; `--font-title` Gasoek One: titles, always uppercase, weight 400; `--font-notes` Changa One italic: the notes box only) and where each is defined. List the five title elements above.
  - Section 3 "Weights": add: "Exception: Gasoek One has a single weight, so titles set in it use 400, never 600 (a bold would be faked)." The 600 rule stays for everything else.
  - Section 8 "Exceptions": add one bullet: "**Notes box:** dashed border and its own font (Changa One, italic)."
  - Section 5: add one bullet: "The notes box uses a dashed 1px `--panel-border` instead of a solid one."
  - Section 1 or 3: note that the font files live in `fonts/` and are loaded by `@font-face` at the top of `css/base-and-toolbar.css`.
- `docs/PROJECT_OVERVIEW.md`:
  - Folder map: add `fonts/` ("Manrope, Gasoek One and Changa One as woff2 files, loaded by `@font-face` in `css/base-and-toolbar.css`; all three are under the SIL Open Font License").
  - Section 4 "Which stylesheet holds what": add `@font-face` and the font variables to the `css/base-and-toolbar.css` row.
  - Notes box mentions (sections 2 and 3): add "dashed outline, Changa One italic". Note-length mentions: 8000.
  - Section 8 hand-test map, "Notes box" row: add "the outline is dashed; the text is italic Changa One; a note accepts up to 8000 characters (paste a longer text and check it is cut at 8000)". Add a new row "Fonts" (see hand test below).
  - Section 5: any "Insight text: 1 to 2000 characters" and "2000 characters at most" statements become 8000.

## Do NOT change

Any JS other than the one constant, any other CSS rule, colours, sizes, radii, shadows, motion, the receding-panel rules (that is the next plan), `docs/implementation-plans/` older plans. Do not download fonts or create the `fonts/` folder contents. No tests, no commits.

## Rules for Haiku

Allowed files: `css/base-and-toolbar.css`, `css/prompt-card.css`, `css/stats-views.css`, `css/hud.css`, `css/stats-drawer.css`, `css/utility-views.css`, `js/practice/practice-preferences.js`, `index.html`, `docs/DESIGN_LANGUAGE.md`, `docs/PROJECT_OVERVIEW.md`, `docs/WORDING_GLOSSARY.md` (only if it states the limit). Check the Facts first and stop and report if one is wrong or a quoted text is not found as written. Use exact string replacement. Run `node --check js/practice/practice-preferences.js`. Run `rg -n "Inter|2000" css index.html js/practice/practice-preferences.js docs/DESIGN_LANGUAGE.md docs/PROJECT_OVERVIEW.md` and report the output (no `Inter` may remain; remaining `2000` hits must be unrelated). Report every file and line changed and every deviation.

## Before the hand test (user)

From the repo root in PowerShell, download the three font files (about 24 KB, 20 KB and 8 KB):

```powershell
New-Item -ItemType Directory -Force fonts | Out-Null
$b = 'https://cdn.jsdelivr.net/npm'
Invoke-WebRequest "$b/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2" -OutFile fonts/manrope-latin-wght-normal.woff2
Invoke-WebRequest "$b/@fontsource/gasoek-one/files/gasoek-one-latin-400-normal.woff2" -OutFile fonts/gasoek-one-latin-400-normal.woff2
Invoke-WebRequest "$b/@fontsource/changa-one/files/changa-one-latin-400-italic.woff2" -OutFile fonts/changa-one-latin-400-italic.woff2
```

## Hand test (user)

1. Open `index.html` by double-clicking (`file://`). Body text (rows, buttons, rule line, chips, settings text) is Manrope, not Inter. If the fonts do not load, check the three files are in `fonts/` with exactly those names.
2. Titles are Gasoek One in capitals: the prompt card title, the stats drawer title and eyebrow, the drawer section heads, the HUD labels "Shapes" and "Practice". None looks faked-bold.
3. Overflow check with the wider title font: prompt card title (with a long prompt name, it ends with an ellipsis, no overlap); each drawer view (History, Relationships, Settings, Shortcuts, Rules, a shape view) at full width and at about 400 px wide: no title overlaps the close button or runs off the panel; HUD labels fit.
4. Notes box (hold right 0.5 s): the outline is dashed; the text is italic Changa One; it still grows as before and fades in and out. Paste a very long text: it stops at 8000 characters. Reload and Export all: a long note is kept.
5. Everything else looks and moves as before.
