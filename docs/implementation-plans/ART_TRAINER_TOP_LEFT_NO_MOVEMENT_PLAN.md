# Art Trainer — Save and Clear no longer move on hover or press

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added. Independent of `ART_TRAINER_PANEL_REAL_WIDTH_PLAN.md` (it may or may not have been run already: match on text, and do not touch anything that plan owns).

## What the user asked for

"The top left buttons slightly move up when hovered. Remove that completely and make them act exactly like the set-a-rule button at the top. I don't like the movement."

## Decision (planner)

The rule line (`#rule-line`, `css/hud.css`) never moves: it has no `transform` on hover or press, and no shadow or border change. So Save and Clear lose all movement: the `translateY(-2px)` on hover and the `translateY(1px)` on press. Their hover tint stays (the faint lighter fill on Save, the red fill, icon and border on Clear): that is their hover feedback and the user did not ask to remove it. Do not touch the rotation reset button (it has its own `:active` nudge and was not mentioned).

## Facts (verified 2026-11-15; if any is false, stop and report)

In `css/base-and-toolbar.css`:
1. `.top-left-save:hover { background-image: linear-gradient(var(--surface-2), var(--surface-2)); transform: translateY(-2px); }` (about lines 190-193)
2. `.top-left-save:active { transform: translateY(1px); }` (about lines 195-197)
3. `.top-left-clear:hover { background-image: linear-gradient(var(--danger-surface-strong), var(--danger-surface-strong)); color: var(--danger); border-color: var(--danger-border); transform: translateY(-2px); }` (about lines 218-223)
4. `.top-left-clear:active { transform: translateY(1px); }` (about lines 225-227)

## Changes

- `css/base-and-toolbar.css`:
  - Delete the `transform: translateY(-2px);` line from `.top-left-save:hover` and from `.top-left-clear:hover`. Keep everything else in those rules.
  - Delete the whole `.top-left-save:active { ... }` rule and the whole `.top-left-clear:active { ... }` rule.
  - Do not change any `transition` list (the unused `transform` entries are harmless), and do not change the `.toolbar` rule's `transform: translateY(-50%)` (that centres the brush panel; it is not a hover effect).
- Docs:
  - `docs/DESIGN_LANGUAGE.md` section 5 already says "A shadow does not change on hover." Add after that bullet: "- Panels and buttons do not move on hover or press (no lift, no nudge); hover only changes fill, colour or opacity." In section 9, if the bullet about the moving clip edge (or, after the real-width plan, the width bullet) still mentions "the hover lift", remove that phrase only.
  - `docs/PROJECT_OVERVIEW.md` section 8, the "Hover on Save, Clear and rotation reset" row: if it mentions the button lifting or moving, remove that; add "Save and Clear do not move on hover or when pressed". In the "Receding panels" row, remove any mention of a "hover lift". Do not change other text.

## Do NOT change

Any JS, `index.html`, other CSS, the rotation reset button, the brush panel, colours, durations, easing, opacity levels. No tests, no commits.

## Rules for Haiku

Allowed files: `css/base-and-toolbar.css`, `docs/DESIGN_LANGUAGE.md`, `docs/PROJECT_OVERVIEW.md`. Check the Facts first (match on text if line numbers moved); stop and report if a quoted text is not found. Use exact string replacement. Afterwards run `rg -n "translateY|hover lift|lift" css docs/DESIGN_LANGUAGE.md docs/PROJECT_OVERVIEW.md` and report the output (the only `translateY` hits that may remain are the `.toolbar` centring and the `.rotation-reset-btn:active` rule). Report every line changed and every deviation.

## Hand test (user)

1. Hover Save and Clear (open, with the mouse on them): they do not move at all. Save shows its faint lighter tint; Clear keeps its red fill, red icon and red border.
2. Press and hold each: no downward nudge. Clicking still saves a PNG and clears the canvas.
3. With a white area behind them, they still stay dark on hover.
4. The brush panel and the rotation reset button behave as before.
