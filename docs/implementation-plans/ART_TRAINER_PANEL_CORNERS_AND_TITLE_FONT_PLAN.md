# Art Trainer — panel corners stay round while opening; titles in Changa One; notes box in Manrope

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added to the repo. This follows `ART_TRAINER_FONTS_AND_NOTES_TWEAKS_PLAN.md` and `ART_TRAINER_PANEL_MOTION_PLAN.md` (both done).

## What the user asked for

1. While Save, Clear and the bottom-right panel (the HUD) open, the corners of the opening edge turn sharp for a moment. The brush panel keeps its curved corners. Make them behave like the brush panel. (The top-right prompt card opens the same way as the HUD, so it gets the same fix.)
2. Remove Gasoek One. Titles use **Changa One (not italic), all caps**.
3. The notes box uses **Manrope** (the normal app font), no longer Changa One italic.

## Cause of the sharp corners (planner)

Since the panel motion plan, Save, Clear, the HUD and the prompt card open by moving one edge of their `clip-path` (Save/Clear: right edge; HUD and prompt card: left edge). That edge's two corners are the corners of the clip shape, not of the element. The clip shape's corner radius is part of the animation: rest is `round 6px`, open is `round 0px`. So while the edge travels, the clip radius shrinks from 6px to 0 and the corners go square. Only at the very end do they hide behind the element's own corners (`border-radius` 12px or 10px). The brush panel changes its real width with a constant `border-radius: 12px` (the browser shrinks the radius to fit while the panel is narrower than 24px), so its corners never go sharp.

**Fix:** give the clip shape the panel's own radius in **both** states, so it never animates. The browser shrinks a radius that does not fit a box (same rule as for the brush panel), so at rest, in a 12px-wide bar, a 12px radius still draws as 6px, exactly as now; it then grows to the full radius as the edge travels, the same way the brush panel's does.

| Panel | Radius to use in both clip shapes |
|---|---|
| Save, Clear | 12px (their `border-radius`) |
| HUD | 10px (its `border-radius`) |
| Prompt card | 10px (its `border-radius`) |

## Fonts (decisions)

- Titles (the five elements already listed in the fonts plan: `.prompt-title`, `.variation-title`, `.variation-eyebrow`, `.hud-group-label`, the first child of `.stats-drawer .variation-section-head`) change from Gasoek One to **Changa One normal**, still uppercase and weight 400 (Changa One has a single weight). Their CSS rules already use `var(--font-title)`, so only the variable and the font face change.
- `--font-notes` is removed. The notes box has `font:inherit`, so with no `font-family` and no `font-style` of its own it inherits Manrope from the body.
- Font files: add `fonts/changa-one-latin-400-normal.woff2`; the files `fonts/gasoek-one-latin-400-normal.woff2` and `fonts/changa-one-latin-400-italic.woff2` are no longer used (the user deletes them; Haiku does not touch the `fonts/` folder).

## Facts (verified 2026-11-15; if any is false, stop and report)

1. `css/base-and-toolbar.css`: line 2 is the Manrope `@font-face`; line 3 is the Gasoek One `@font-face` (file `gasoek-one-latin-400-normal.woff2`); line 4 is the Changa One `@font-face` (file `changa-one-latin-400-italic.woff2`, `font-style: italic`); line 38 `--font-title: "Gasoek One", Manrope, ui-sans-serif, system-ui, sans-serif;`; line 39 `--font-notes: "Changa One", Manrope, ui-sans-serif, system-ui, sans-serif;`.
2. Clip shapes (all inside `@media (hover: hover)`):
   - `css/base-and-toolbar.css` line 236 `clip-path: inset(-48px 0px -48px -48px round 0px);` and line 241 `clip-path: inset(0px calc(100% - 12px) 0px 0px round 6px);`
   - `css/hud.css` line 233 `clip-path: inset(-48px -48px -48px 0px round 0px);` and line 238 `clip-path: inset(0px 0px 0px calc(100% - 12px) round 6px);`
   - `css/prompt-card.css` line 86 `clip-path: inset(-48px -48px -48px 0px round 0px);` and line 94 `clip-path: inset(0px 0px 0px calc(100% - 12px) round 6px);`
3. `css/utility-views.css` line 152 (`.notes-box`) contains the text `font:inherit; font-family:var(--font-notes); font-style:italic; font-size:var(--font-lg); font-weight:400;`.
4. Mentions of the old fonts in the docs: `docs/DESIGN_LANGUAGE.md` lines 37, 38, 52 and 139; `docs/PROJECT_OVERVIEW.md` in section 2 (Notes box bullet), section 3 (Notes bullet), section 8 ("Notes box" row and "Fonts" row) and the folder map (`fonts/` line, about line 569).

## Changes

### A. Corners (only the `round` values change)

- `css/base-and-toolbar.css` line 236: `round 0px` -> `round 12px`. Line 241: `round 6px` -> `round 12px`.
- `css/hud.css` line 233: `round 0px` -> `round 10px`. Line 238: `round 6px` -> `round 10px`.
- `css/prompt-card.css` line 86: `round 0px` -> `round 10px`. Line 94: `round 6px` -> `round 10px`.

Change nothing else in those rules: not the `inset` numbers, not `border-radius: 6px` on the resting elements, not the transitions. Keep both shapes written in full. Update the comment above each block only if it says the shapes use 0px or 6px corners; if so, say instead that both shapes use the panel's own radius so the corners never change while opening (like the brush panel).

### B. Fonts

- `css/base-and-toolbar.css`:
  1. Delete the Gasoek One `@font-face` line (line 3).
  2. Replace the Changa One `@font-face` line with `@font-face { font-family: "Changa One"; src: url("../fonts/changa-one-latin-400-normal.woff2") format("woff2"); font-weight: 400; font-style: normal; font-display: swap; }`
  3. Replace `--font-title: "Gasoek One", Manrope, ui-sans-serif, system-ui, sans-serif;` with `--font-title: "Changa One", Manrope, ui-sans-serif, system-ui, sans-serif;`
  4. Delete the `--font-notes` line.
- `css/utility-views.css` line 152 (`.notes-box`): replace `font:inherit; font-family:var(--font-notes); font-style:italic; font-size:var(--font-lg); font-weight:400;` with `font:inherit; font-size:var(--font-lg); font-weight:400;`. Do not touch anything else in that rule (the dashed border stays).
- No other CSS changes. The title rules already use `var(--font-title)`, uppercase and weight 400.

### C. Docs (same task)

- `docs/DESIGN_LANGUAGE.md`:
  - Section 3 table: the `--font-title` row becomes `Changa One, always uppercase` (same use text). Delete the `--font-notes` row. Add to the Manrope row's use text: "and the notes box".
  - Section 3 weights exception: say "Changa One has a single weight, so titles set in it use `400`, never `600` (a bold would be faked)."
  - Section 8: the Notes box bullet becomes "**Notes box:** dashed border." (it has no font of its own any more).
  - Section 9: in the bullet about the moving clip edge, add: "Both `inset()` shapes use the panel's own corner radius (12px for Save and Clear, 10px for the HUD and prompt card), so the corners of the opening edge stay round the whole way, as on the brush panel; a bar 12px wide draws that radius shrunk to 6px."
  - The font-files sentence in section 3: still true; change nothing.
- `docs/PROJECT_OVERVIEW.md`: wherever it says the notes box text is Changa One italic or uses `--font-notes`, say it is Manrope (the app font); keep "dashed outline". Section 8 "Fonts" row: Gasoek One -> Changa One, and "do not look faked-bold" stays. Section 8 "Notes box" row: "the text is italic Changa One" -> "the text is Manrope". Folder map `fonts/` line: "Manrope and Changa One". Add to the Section 8 "Receding panels" row: "the corners of the opening edge of Save, Clear, the HUD and the prompt card stay round the whole way (they never flash square), like the brush panel".

## Do NOT change

Any JS, `index.html`, other CSS, the `fonts/` folder, colours, sizes, motion, the fade/opacity rules, older plan files. No tests, no commits.

## Rules for Haiku

Allowed files: `css/base-and-toolbar.css`, `css/hud.css`, `css/prompt-card.css`, `css/utility-views.css`, `docs/DESIGN_LANGUAGE.md`, `docs/PROJECT_OVERVIEW.md`. Check the Facts first (match on text if line numbers moved) and stop and report if a quoted text is not found. Use exact string replacement. Then run `rg -n "Gasoek|font-notes|italic|round [0-9]+px" css docs/DESIGN_LANGUAGE.md docs/PROJECT_OVERVIEW.md` and report the output (no `Gasoek` and no `font-notes` may remain outside older plan files; remaining `italic` hits must be unrelated to the notes box or titles). Report every line changed and every deviation.

## Before the hand test (user)

Replace the font files. From the repo root in PowerShell:

```powershell
Remove-Item fonts/gasoek-one-latin-400-normal.woff2, fonts/changa-one-latin-400-italic.woff2
Invoke-WebRequest "https://cdn.jsdelivr.net/npm/@fontsource/changa-one/files/changa-one-latin-400-normal.woff2" -OutFile fonts/changa-one-latin-400-normal.woff2
```

## Hand test (user)

1. Mouse away, then move near Save, then Clear: the right corners of the opening edge stay curved the whole way and never flash square. Compare with the brush panel. Same for the HUD and the prompt card (their left corners). Close them again: same.
2. Opening still starts at once and follows the same curve as the brush panel (nothing slower or later than before). Hover over Save with a white area behind it: still stays dark.
3. Titles (prompt card title, drawer title and eyebrow, drawer section heads, HUD labels "Shapes" and "Practice") are Changa One in capitals, not italic, not faked-bold, and fit at full width and at about 400 px wide (Changa One is narrower than the old font, so overflow is unlikely).
4. Hold right 0.5 s: the notes box text is Manrope, the outline is still dashed, it still grows and fades as before.
5. Body text everywhere else is Manrope as before.
