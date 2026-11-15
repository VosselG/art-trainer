# Art Trainer — fix the real cause of the edge-line flash when a resting panel opens

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added. This plan **replaces** `ART_TRAINER_REST_EDGE_NO_FLASH_PLAN.md` (already applied: undo its `0.09s` border-colour delay) and changes the opening timing set by `ART_TRAINER_MODAL_RIGHT_DRAG_PLAN.md` part 2.

## What the user asked for (their words)

"now it flashes even brighter..... wtf is this..... why is this happening???"

## Cause (measured in a browser prototype, 2026-11-15)

The edge line is a border image. Switching a border image on or off is a "discrete" change: it cannot fade, it can only flip, and the CSS delays the flip (`border-image-source 0s ... 0.09s allow-discrete`). While that delayed flip waits, the browser holds the line's *starting* image, and that image was frozen with `--edge-line` already resolved to full white. So for the first 90ms of opening the line stays at full white (measured: rgb(255,255,255) at 5ms to 75ms, gone at 95ms) — the `--edge-line` fade-out never shows. During those same 90ms the panel's opacity rises from 25% to about 73%. A white line on a panel that is getting brighter reads as a flash. The previous plan blamed the faint border instead and did not touch this, which is why it did not help.

Closing is fine: the line appears after the 200ms wait and its colour then fades in live (measured 17% to 100%).

## Design (decided)

- **Opening:** the border image is removed on the first frame, with no delay and no transition. The line simply is not there while the panel brightens, so nothing can brighten. The normal 1px `--panel-border` fades in from transparent over 0.4s as before, with no delay (it starts at 0% strength, so nothing jumps).
- Trade-off to accept: the line at 25% strength disappears in one frame instead of fading out over 90ms. It cannot be a fade without more machinery (animations), and a hard cut at 25% strength is far less visible than the flash.
- **Closing is unchanged:** 200ms wait, then the line's colour fades in over 200ms.
- Nothing else changes: widths, opacities, radii, shadows, the rest rules, the border-image slice/width rules.

## Facts (verified 2026-11-15; if any is false, stop and report)

1. `css/base-and-toolbar.css` line 163 (`.toolbar`) `transition` ends with `..., width 0.4s var(--ease-out-quart), --edge-line 0.09s var(--ease-out-quart), border-image-source 0s var(--ease-out-quart) 0.09s allow-discrete, border-color 0.4s var(--ease-out-quart) 0.09s !important;`.
2. `css/base-and-toolbar.css` line 232 (`.top-left-save, .top-left-clear` open rule in `@media (hover: hover)`) `transition` contains `border-color 0.4s var(--ease-out-quart) 0.09s, color 0.2s var(--ease-out-quart), --edge-line 0.09s var(--ease-out-quart), border-image-source 0s var(--ease-out-quart) 0.09s allow-discrete !important;`. Its rest rule (line 242) must NOT change.
3. `css/hud.css` line 240 (`.shape-hud` open rule) `transition` contains `border-color 0.4s var(--ease-out-quart) 0.09s, --edge-line 0.09s var(--ease-out-quart), border-image-source 0s var(--ease-out-quart) 0.09s allow-discrete !important;`. The rest rules on lines 175 (`.toolbar:not(.is-expanded)`) and 250 (`.stats-drawer[hidden] ~ .shape-hud:not(.is-expanded)`) must NOT change.
4. `css/prompt-card.css` line 90 (`.prompt-card` open rule) `transition` contains `border-color 0.4s var(--ease-out-quart) 0.09s, box-shadow 0.4s var(--ease-out-quart), ..., row-gap 0.4s var(--ease-out-quart), --edge-line 0.09s var(--ease-out-quart), border-image-source 0s var(--ease-out-quart) 0.09s allow-discrete !important;`. Its rest rule (line 104) must NOT change.
5. `docs/DESIGN_LANGUAGE.md` line 164 (section 9) contains the sentences "Opening, the colour fades out in 90ms and the border image is removed at 90ms, which brings back the normal 1px `--panel-border`, whose own 0.4s fade-in is delayed by the same 90ms so it grows from nothing instead of jumping in; closing, the border image is switched on after 200ms, ..." and "Together with the panel's own opacity change this means the line only gets dimmer while a panel opens and only brighter while it closes."
6. `docs/PROJECT_OVERVIEW.md` line 95 (section 3, Receding panels) contains "fades out quickly as the panel opens and fades in as it closes, and never brightens while the panel opens". Line 523 (section 8, Receding panels row) contains "fades out quickly as the panel opens and fades in once the panel has nearly finished shrinking, with no brightening and then dimming in either direction" and "the faint border grows in smoothly after the line has gone, with no flash of the outline".

## Changes

### A. CSS (four edits, one per open-state rule; touch only what is named)

In each rule's `transition` list:
- delete the entry `--edge-line 0.09s var(--ease-out-quart)` (and its comma),
- delete the entry `border-image-source 0s var(--ease-out-quart) 0.09s allow-discrete` (and its comma),
- change `border-color 0.4s var(--ease-out-quart) 0.09s` back to `border-color 0.4s var(--ease-out-quart)`.

Keep every other entry in the list in the same order, and keep the trailing `!important;`. Make sure no stray comma is left (the list must end `..., <last entry> !important;`).

1. `css/base-and-toolbar.css` line 163 (`.toolbar`). Result: `transition: opacity 0.4s var(--ease-out-quart), transform 0.3s var(--ease-out-quart), width 0.4s var(--ease-out-quart), border-color 0.4s var(--ease-out-quart) !important;`
2. `css/base-and-toolbar.css` line 232 (Save and Clear open rule). Result: `transition: opacity 0.4s var(--ease-out-quart), transform 0.3s var(--ease-out-quart), width 0.4s var(--ease-out-quart), border-color 0.4s var(--ease-out-quart), color 0.2s var(--ease-out-quart) !important;`
3. `css/hud.css` line 240 (`.shape-hud` open rule). Result: `transition: opacity 0.4s var(--ease-out-quart), transform 0.3s var(--ease-out-quart), width 0.4s var(--ease-out-quart), border-color 0.4s var(--ease-out-quart) !important;`
4. `css/prompt-card.css` line 90 (`.prompt-card` open rule). Result: `transition: opacity 0.4s var(--ease-out-quart), transform 0.3s var(--ease-out-quart), width 0.4s var(--ease-out-quart), background-color 0.4s var(--ease-out-quart), border-color 0.4s var(--ease-out-quart), box-shadow 0.4s var(--ease-out-quart), padding-top 0.4s var(--ease-out-quart), padding-bottom 0.4s var(--ease-out-quart), row-gap 0.4s var(--ease-out-quart) !important;`

Do not change any rest (`:not(.is-expanded)`) rule, any `border-image-slice` / `border-image-width` line, `@property --edge-line`, or anything else.

### B. Docs (same task)

- `docs/DESIGN_LANGUAGE.md` section 9, line 164:
  - Replace "Opening, the colour fades out in 90ms and the border image is removed at 90ms, which brings back the normal 1px `--panel-border`, whose own 0.4s fade-in is delayed by the same 90ms so it grows from nothing instead of jumping in;" with "Opening, the border image is removed on the first frame (no delay: a delayed swap of a border image holds the line at full white while the panel brightens, which shows as a flash), which brings back the normal 1px `--panel-border`, whose own 0.4s fade-in grows from nothing;". Keep "closing, ..." as is.
  - Replace "Together with the panel's own opacity change this means the line only gets dimmer while a panel opens and only brighter while it closes." with "So the line never brightens while a panel opens: it is gone from the first frame, and it only gets brighter while a panel closes."
- `docs/PROJECT_OVERVIEW.md`:
  - Line 95: replace "fades out quickly as the panel opens and fades in as it closes, and never brightens while the panel opens" with "disappears on the first frame as the panel opens and fades in as it closes, and never brightens while the panel opens".
  - Line 523: replace "fades out quickly as the panel opens and fades in once the panel has nearly finished shrinking, with no brightening and then dimming in either direction" with "disappears on the first frame as the panel opens and fades in after a short wait once the panel has nearly finished shrinking, and never brightens while the panel opens"; replace "the faint border grows in smoothly after the line has gone, with no flash of the outline" with "the faint border grows in smoothly from nothing, with no flash of the outline".
- If a quoted text is not found, report it and change nothing for it.

## Do NOT change

Any rest rule, the border-image rules, `--edge-line`'s `@property`, the closing timings (200ms wait, 200ms fade-in), widths, opacities, radii, shadows, any JS or HTML, other docs, older plan files. No `backdrop-filter`. No tests, no commits. Do not add animations or keyframes.

## Rules for Haiku

Allowed files: `css/base-and-toolbar.css`, `css/hud.css`, `css/prompt-card.css`, `docs/DESIGN_LANGUAGE.md`, `docs/PROJECT_OVERVIEW.md`. Check the Facts first (match on text if line numbers moved); stop and report if quoted text is not found. Afterwards run:

- `rg -n -o "border-image-source 0s var\(--ease-out-quart\) 0\.(09|2)s allow-discrete" css` — exactly four entries, all `0.2s` (the rest rules), none `0.09s`;
- `rg -n -o "--edge-line 0\.(09|2)s" css` — exactly four entries, all `0.2s`;
- `rg -n -o "border-color 0\.4s var\(--ease-out-quart\) 0\.09s" css` — nothing.

Report the outputs and every line changed.

## Hand test (user)

1. Turn on Settings → Interface → Panels thin out. Move the mouse onto each resting panel (brush panel, Save, Clear, HUD, idle prompt card): as it opens the bright edge line is gone at once and does not flash or brighten; the faint outline grows in smoothly from nothing; nothing pops in on all four sides.
2. Move away: the panel shrinks and, after a short wait, the edge line fades in (as before).
3. Move in and out quickly several times: no flash, no stuck line.
4. With a prompt running, the card still opens and closes as before.
