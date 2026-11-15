# Art Trainer — a bright edge line on resting panels

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added. No JavaScript change.

## What the user asked for

When a panel has shrunk to its thin bar (mouse away), the edge that is closest to the window border gets a brighter line, so the bar shows a little over a dark canvas. It must transition smoothly when the panel opens and closes.

## Design (decided)

At rest, the one border edge on the window side becomes `var(--text-color)` (white). The panel is dimmed to `--opacity-rest` (0.25) as a whole, so the line shows as a soft white line at about 25% strength. The other three border sides stay transparent as today. When the panel opens, that edge goes back to its normal `--panel-border` in the same 0.4s, ease-out quart, as the width, so the line and the panel edge move together.

| Panel | Rest edge | At rest today |
|---|---|---|
| Save, Clear | left | `border-color: transparent` |
| Brush panel (`.toolbar`) | left | `--panel-border` all round |
| HUD | right | `border-color: transparent` |
| Prompt card, no prompt running | right | `border-color: transparent` |

Not changed: the prompt card while a prompt runs (only the preview shows, no frame), the zoom readout and the rotation reset (they only dim, they are not bars), the rule line, the stats drawer, the storage warning, the notes box (they do not recede). Touch-only screens do not recede, so nothing changes there.

No new variable or value: it is `--text-color`, which already exists. Border width stays 1px, durations stay 0.4s, easing stays `var(--ease-out-quart)`.

## Facts (verified 2026-11-15; if any is false, stop and report)

1. `css/base-and-toolbar.css` line 161: the `.toolbar` rule ends with `transition: opacity 0.4s var(--ease-out-quart), transform 0.3s var(--ease-out-quart), width 0.4s var(--ease-out-quart) !important;`. `.toolbar` has `border: 1px solid var(--panel-border)` and width 12px by default; `.toolbar.is-expanded` sets the full width.
2. `css/base-and-toolbar.css` lines 233 to 237: inside `@media (hover: hover)`, the rule `.top-left-save:not(.is-expanded), .top-left-clear:not(.is-expanded) { width: 12px; border-color: transparent; pointer-events: none; }`. Their transition (line 230) already includes `border-color 0.4s var(--ease-out-quart)`.
3. `css/hud.css` lines 241 to 244: `.stats-drawer[hidden] ~ .shape-hud:not(.is-expanded) { width: 12px; border-color: transparent; }`. The HUD transition (line 238) already includes `border-color 0.4s var(--ease-out-quart)`.
4. `css/prompt-card.css` lines 97 to 101: `.prompt-card:not(.has-active-prompt):not(.is-expanded) { width: 12px; border-color: transparent; overflow-y: hidden; }`. The card transition (line 90) already includes `border-color 0.4s var(--ease-out-quart)`.
5. `css/hud.css` line 172 starts `@media (hover: hover) {` and line 173 is `.toolbar:not(.is-expanded) .size-display { opacity:0; }`, line 174 `body:not(.ui-hidden) .toolbar:not(.is-expanded) { opacity:var(--opacity-rest); }`.
6. `docs/DESIGN_LANGUAGE.md`: lines 153, 154 and 155 are the Save/Clear, HUD and Prompt-card rows of the section 9 table, each containing `kept at its normal dark fill without a border and dimmed to`; line 157 is the Brush panel row; line 162 is the bullet containing `a transparent border`; line 164 is the bullet containing `does not change colour` and `no flash`.

## Changes

### A. `css/base-and-toolbar.css`

1. In the `.toolbar` transition (line 161) add `border-color 0.4s var(--ease-out-quart)` after the `width` part, before `!important`.
2. In the Save/Clear rest rule, change `border-color: transparent;` to `border-color: transparent; border-left-color: var(--text-color);`.

### B. `css/hud.css`

1. In the HUD rest rule (line 241 to 244) change `border-color: transparent;` to `border-color: transparent; border-right-color: var(--text-color);`.
2. After line 173 (inside the same `@media (hover: hover)` block) add: `.toolbar:not(.is-expanded) { border-left-color: var(--text-color); }`.

### C. `css/prompt-card.css`

In the rule `.prompt-card:not(.has-active-prompt):not(.is-expanded)` change `border-color: transparent;` to `border-color: transparent; border-right-color: var(--text-color);`. Do not touch the `.prompt-card.has-active-prompt:not(.is-expanded)` rule.

### D. Docs (same task)

- `docs/DESIGN_LANGUAGE.md`:
  - Lines 153 and 155 (Save/Clear, Prompt card) and 154 (HUD): replace `kept at its normal dark fill without a border and dimmed to` with `kept at its normal dark fill with a bright `--text-color` line on its outer edge (left for Save and Clear, right for the HUD and the prompt card) and no other border, dimmed to`.
  - Line 157, Brush panel row: append ` and a bright `--text-color` line on its left edge`.
  - Line 162: after the bullet's current text add the sentence: ` At rest only the outer edge (the one nearest the window border) keeps a border, in `--text-color` (the panel's own dimming makes it a soft line); the border colour transitions with the width in 400ms, ease-out quart.`
  - Line 164: replace `A resting bar does not change colour: only its shape and its opacity animate, so there is no flash when it opens.` with `A resting bar does not change fill: only its shape, its opacity and the colour of its outer edge line animate, so there is no flash when it opens.` If the exact sentence differs, keep its meaning and report what you changed.
  - Section 2 table, `--text-color` row: append to its Use text `; the line on the outer edge of a resting bar`.
- `docs/PROJECT_OVERVIEW.md`: in the "Receding panels" bullet of section 3 add one sentence after the sentence that says Save, Clear, the HUD and the prompt card rest as thin bars: `Each resting bar keeps a bright line on the edge nearest the window (left for Save, Clear and the brush panel, right for the HUD and the prompt card); it fades back to the normal border as the panel opens.` In the section 8 "Receding panels" hand-test row add at the end: `; each resting bar shows a soft white line on its outer edge (left for Save, Clear and the brush panel, right for the HUD and the idle prompt card) that fades to the normal border as the panel opens and back as it closes, in step with the width`. If a place cannot be found, report it and change nothing for it.

## Do NOT change

Any JS; any other CSS rule, variable or value; durations; easing; the panels listed under "Not changed"; other docs; older plan files. No `backdrop-filter`. No tests, no commits.

## Rules for Haiku

Allowed files: `css/base-and-toolbar.css`, `css/hud.css`, `css/prompt-card.css`, `docs/DESIGN_LANGUAGE.md`, `docs/PROJECT_OVERVIEW.md`. Check the Facts first (match on text if line numbers moved); stop and report if quoted text is not found. Afterwards run `rg -n "border-left-color|border-right-color" css | cut -c1-170` and report the output and every line changed.

## Hand test (user)

1. Turn on Settings → Interface → Panels thin out. Mouse away, black canvas: Save, Clear and the brush panel each show a soft white line on their left edge; the HUD and the idle prompt card show one on their right edge. Nothing else shows a border.
2. Move near a panel: it grows over 0.4s and its line fades into the normal faint border during that time, with no jump. Move away: the line comes back smoothly as it shrinks.
3. Start a prompt and move away: the card shows only the preview, with no line.
4. Open a drawer view: the HUD stays open, no line.
5. The zoom readout, rotation reset, rule line and notes box have no new line.
6. With the setting off (default) every panel looks exactly as before.
7. F12 hides everything and F12 brings it back; with a white mark behind a resting bar the line is still visible against the bar's dark fill.
8. If the line is too faint or too strong, tell me; the only knob is which variable the edge uses (the panel's own dimming sets the rest).
