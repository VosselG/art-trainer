# Art Trainer — no flash of the faint outline when a resting panel opens

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added. Applies on top of the edge-line border-image change (already applied, see `ART_TRAINER_MODAL_RIGHT_DRAG_PLAN.md` part 2).

## What the user asked for (their words)

"why do they kinda flash brighter when the modal shrinks/expands?" and then "Yes, write it" to the fix below.

## Cause (from reading the CSS; not yet measured in the live panels)

When a resting panel opens, the edge line (a border image) fades out over 90ms, and at 90ms the border image is switched off (`border-image-source 0s ... 0.09s allow-discrete`). While a border image is shown the panel's normal border is not drawn on any side. But the normal border's colour has been fading in from transparent since 0ms (`border-color 0.4s ease-out-quart`), so by 90ms it is about 64% of the way. At 90ms the whole faint outline therefore appears on all four sides in one frame at 64% strength. That jump is the flash.

## Design (decided)

- In the **open-state** transition of each of the five panels, delay the normal border's colour fade by the same 90ms as the border-image swap: `border-color 0.4s var(--ease-out-quart) 0.09s`. Then at the swap the border colour is still transparent and eases in from nothing, so nothing jumps.
- Closing is not changed: the rest rules keep `border-color 0.4s var(--ease-out-quart)` with no delay (at the 200ms swap the border has already faded about 94%).
- Nothing else changes: the line's timings (90ms out, 200ms in after a 200ms wait), widths, opacities, the border-image rules and the open panel's final look all stay.
- Side effect to accept: the prompt card with a running prompt (it has no border-image) also gets its faint border 90ms later when it opens. This is not visible in practice (the border is faint and the card's frame is fading in at the same time).

## Facts (verified 2026-11-15; if any is false, stop and report)

1. `css/base-and-toolbar.css` line 163 is in the `.toolbar` rule: `transition: opacity 0.4s var(--ease-out-quart), transform 0.3s var(--ease-out-quart), width 0.4s var(--ease-out-quart), --edge-line 0.09s var(--ease-out-quart), border-image-source 0s var(--ease-out-quart) 0.09s allow-discrete, border-color 0.4s var(--ease-out-quart) !important;`.
2. `css/base-and-toolbar.css` line 232 (rule `.top-left-save, .top-left-clear` inside `@media (hover: hover)`, the open state) has `border-color 0.4s var(--ease-out-quart), color 0.2s var(--ease-out-quart), --edge-line 0.09s ...` in its `transition`. The rest rule on line 242 (`:not(.is-expanded)`) has `border-color 0.4s var(--ease-out-quart)` too and must NOT change.
3. `css/hud.css` line 240 (rule `.shape-hud` inside `@media (hover: hover)`, the open state) has `border-color 0.4s var(--ease-out-quart), --edge-line 0.09s ...`. The rest rules on line 175 (`.toolbar:not(.is-expanded)`) and line 250 (`.stats-drawer[hidden] ~ .shape-hud:not(.is-expanded)`) have their own `border-color 0.4s` and must NOT change.
4. `css/prompt-card.css` line 90 (rule `.prompt-card` inside `@media (hover: hover)`, the open state) has `..., border-color 0.4s var(--ease-out-quart), box-shadow 0.4s ..., --edge-line 0.09s ...`. The rest rule on line 104 must NOT change.
5. `docs/DESIGN_LANGUAGE.md` line 164 (section 9) contains: "Opening, the colour fades out in 90ms and the border image is removed at 90ms, which brings back the normal 1px `--panel-border`;". `docs/PROJECT_OVERVIEW.md` has the Receding panels text in section 3 (line 95) and the hand-test row (line 523).

## Changes

### A. CSS (four edits; in each, change only the one `border-color` entry named, adding a 0.09s delay)

1. `css/base-and-toolbar.css`, `.toolbar` rule (fact 1): in its `transition`, change the last entry `border-color 0.4s var(--ease-out-quart) !important;` to `border-color 0.4s var(--ease-out-quart) 0.09s !important;`.
2. `css/base-and-toolbar.css`, the `.top-left-save, .top-left-clear` open-state rule (fact 2, line 232): change `border-color 0.4s var(--ease-out-quart), color 0.2s` to `border-color 0.4s var(--ease-out-quart) 0.09s, color 0.2s`.
3. `css/hud.css`, the `.shape-hud` open-state rule (fact 3, line 240): change `border-color 0.4s var(--ease-out-quart), --edge-line 0.09s` to `border-color 0.4s var(--ease-out-quart) 0.09s, --edge-line 0.09s`.
4. `css/prompt-card.css`, the `.prompt-card` open-state rule (fact 4, line 90): change `border-color 0.4s var(--ease-out-quart), box-shadow` to `border-color 0.4s var(--ease-out-quart) 0.09s, box-shadow`.

Do not change any rest rule (the `:not(.is-expanded)` rules).

### B. Docs (same task)

- `docs/DESIGN_LANGUAGE.md` section 9, the sentence in fact 5: replace "which brings back the normal 1px `--panel-border`;" with "which brings back the normal 1px `--panel-border`, whose own 0.4s fade-in is delayed by the same 90ms so it grows from nothing instead of jumping in;". Keep the rest of the sentence.
- `docs/PROJECT_OVERVIEW.md`: in the section 8 "Receding panels" row (line 523), where the edge line's behaviour while opening is described, add: "the faint border grows in smoothly after the line has gone; no flash of the outline". If you cannot place it by the existing wording, add it at the end of the edge-line description and report where. Do not change section 3 unless it states a timing that is now wrong.
- If a quoted text is not found, report it and change nothing for it.

## Do NOT change

Any rest (`:not(.is-expanded)`) rule, the border-image rules, `--edge-line` and its timings, widths, opacities, radii, shadows, any JS or HTML, other docs, older plan files. No `backdrop-filter`. No tests, no commits.

## Rules for Haiku

Allowed files: `css/base-and-toolbar.css`, `css/hud.css`, `css/prompt-card.css`, `docs/DESIGN_LANGUAGE.md`, `docs/PROJECT_OVERVIEW.md`. Check the Facts first (match on text if line numbers moved); stop and report if quoted text is not found. Afterwards run `rg -n -o "border-color 0\.4s var\(--ease-out-quart\)( 0\.09s)?" css` and report the output (exactly four entries must have `0.09s`: base `.toolbar`, Save/Clear open rule, `.shape-hud` open rule, `.prompt-card` open rule; all others have none) and every line changed.

## Hand test (user)

1. Turn on Settings → Interface → Panels thin out. Move the mouse onto each resting panel (brush panel, Save, Clear, HUD, idle prompt card): as it opens, the bright edge line fades out and the faint outline grows in smoothly right after it; there is no flash, no sudden outline on all sides.
2. Move away: it shrinks and the edge line fades in after the short wait, as before.
3. Move the mouse in and out quickly several times: no flash, no stuck line.
4. With a prompt running, the card still opens and closes as before.
