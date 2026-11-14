# Art Trainer — fix the flash and the too-bright resting bars

Fixes `ART_TRAINER_PANEL_DIM_AND_SPEED_PLAN.md`. CSS and docs only. No JavaScript.

## Why (user)

After the last plan: the panels "flash when they expand", and the shrunk panels are **brighter**, not dimmer, than before. They must be as dim as the brush panel at rest.

## Cause (verified in the code)

The last plan made the resting bar fill solid white (`background-color: var(--text-color)`) and dimmed the whole panel to 25%. Two bad effects:

1. White at 25% is brighter than the old grey bar (white at 14%).
2. While a panel opens, its fill animates from white to the dark panel colour at the same time as its opacity animates from 25% to 100%. Both use ease-out quart, so the opacity is already high while the fill is still mostly white: a white flash. The same happens in reverse when it shrinks.

The brush panel never flashes because its fill never changes colour: it is always the dark panel fill, and only its opacity and width animate.

## Fix

A resting bar keeps its **normal dark panel fill** (no colour change at all) and is dimmed to `--opacity-rest`, exactly like the brush panel. Only the shape (`clip-path`, radius) and the opacity animate. No white, so no flash, and the resting bars are as dim as the brush panel.

## Facts (verified 2026-11-13)

1. `css/base-and-toolbar.css`, rule `.top-left-save:not(.is-expanded), .top-left-clear:not(.is-expanded)` (about line 233) contains `background-color: var(--text-color);`.
2. `css/hud.css`, rule `.stats-drawer[hidden] ~ .shape-hud:not(.is-expanded)` (about line 237) contains `background-color: var(--text-color);`.
3. `css/prompt-card.css`, rule `.prompt-card:not(.has-active-prompt):not(.is-expanded)` (about line 94) contains `background-color: var(--text-color);`.
4. Those three panels' normal fill is `var(--panel-bg)` (Save, Clear, HUD) and `var(--panel-bg-solid)` (prompt card).
5. `docs/DESIGN_LANGUAGE.md` section 9 (lines about 131–133) says the bars are "filled white (`--text-color`) and dimmed to `--opacity-rest`".

If any is not true, stop and report.

## Changes

### 1. The three rest rules

Delete the line `background-color: var(--text-color);` from each of the three rules in Facts 1–3. Change nothing else in those rules (keep `clip-path`, `border-radius: 6px`, `border-color: transparent`, `pointer-events`, `overflow-y`).

### 2. The three transition lists

In the `.top-left-save, .top-left-clear` list (`css/base-and-toolbar.css`), the `.shape-hud` list (`css/hud.css`) and the `.prompt-card` list (`css/prompt-card.css`), **remove only the `background-color 0.4s var(--ease-out-quart), ` item** (the fill no longer changes). Do not remove `border-color`, `border-radius`, `box-shadow`, `padding-*` or `row-gap`. Do not touch the `.prompt-card.has-active-prompt:not(.is-expanded)` rule (a running prompt's card fill still fades to transparent): so in the `.prompt-card` list **keep** `background-color` — only remove it from the Save/Clear and HUD lists.

### 3. `docs/DESIGN_LANGUAGE.md` section 9

In the three table rows, replace "filled white (`--text-color`) and dimmed to `--opacity-rest`" with "kept at its normal dark fill without a border and dimmed to `--opacity-rest`, the same as the brush panel". Add to the bullet list: "A resting bar does not change colour: only its shape and its opacity animate, so there is no flash when it opens." Check nothing else in section 9, section 2 or section 3 still says the bars are white or mentions `--text-color` as the bar fill; report any line you change.

### 4. `docs/PROJECT_OVERVIEW.md`

Run `grep -n "grey\|gray\|thin bar\|white" docs/PROJECT_OVERVIEW.md`. Fix any sentence that says the resting bars are grey or white: they are the normal dark panel fill, dimmed like the brush panel. In the hand-test row for receding panels, "thin grey bars" becomes "thin dim bars". Report every line you change.

## Do NOT change

Any JavaScript, `index.html`, the dim rules (`body:not(.ui-hidden) … { opacity: var(--opacity-rest); }`), the 0.4s timings, the prompt-card layout collapse (header height, padding, row-gap), the brush panel, the zoom readout and the rotation reset. No new variables. No tests, no commits.

## Rules for Haiku

Allowed files: `css/base-and-toolbar.css`, `css/hud.css`, `css/prompt-card.css`, `docs/DESIGN_LANGUAGE.md`, `docs/PROJECT_OVERVIEW.md`. At the end run `grep -n "text-color" css/base-and-toolbar.css css/hud.css css/prompt-card.css` and confirm none of the three rest rules uses it as a background; report the result.

## Hand test (user)

1. Mouse away: Save, Clear, the HUD and the idle prompt card are thin, dark, very dim bars like the brush panel (they may be hard to see on a black canvas; that matches the brush panel).
2. Move near each: it grows and brightens smoothly, with no white flash. Move away: it shrinks and dims smoothly.
3. Start a prompt and move away, then near: the preview still glides up and down, with no flash.
4. F12 still hides everything.

If they are too hard to see, the dim strength is `--opacity-rest` (one value for every panel, brush panel included).

## Prompt for Haiku

```text
You are working in the repo at C:\Users\taifalbadri\Desktop\art-trainer (Art Trainer: vanilla JS, classic scripts, no ES modules, no build step, runs from file://).

Follow the plan in docs/implementation-plans/ART_TRAINER_REST_BAR_FLASH_FIX_PLAN.md exactly.

- Read the whole plan first and check the Facts against the code. If they do not match, stop and report.
- Change only the files the plan allows (three CSS files and two docs). No JavaScript, no index.html, no tests, no commits, no unrelated changes.
- When done, report every doc line you changed and the result of the final grep.
```
