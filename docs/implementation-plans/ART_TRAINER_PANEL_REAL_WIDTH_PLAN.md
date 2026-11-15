# Art Trainer — Save, Clear, HUD and prompt card open by their real width (like the brush panel)

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added to the repo. This follows `ART_TRAINER_PANEL_MOTION_PLAN.md` and `ART_TRAINER_PANEL_CORNERS_AND_TITLE_FONT_PLAN.md` (both done); it replaces the `clip-path` method they set up.

## What the user asked for

"The modal expansion is still not curved. It feels like a cutout is expanding to meet the rounded corners, while the brush modal feels like the actual corners expanding. Fix that."

## Cause (planner)

Save, Clear, the HUD and the prompt card open by moving one edge of a `clip-path`. A clip is only a mask over a box that is already full size: the moving edge is a straight cut with no border, no shadow and no corner of its own, and the real corners are only revealed when the mask reaches them. That is the "cutout" the user sees. No tuning of the clip radius can fix it (two earlier attempts tried).

The brush panel changes its real `width` (12px to 48px) with a constant `border-radius: 12px` and `overflow: hidden`. Its border, shadow and rounded corners all travel with the edge, and the browser draws a radius that does not fit a narrow box shrunk (12px wide shows 6px corners, growing to 12px as the box widens).

**Fix:** give Save, Clear, the HUD and the prompt card the same mechanism: a real `width` transition, constant radius, `overflow: hidden`. No `clip-path`.

## Design (decisions made; do not redesign)

Common to all four panels, inside the existing `@media (hover: hover)` blocks:

- Each panel gets a custom property `--panel-open-width` (its full width). Its base `width` becomes `var(--panel-open-width)`. At rest `width: 12px`.
- Remove the `clip-path` (both shapes), the `border-radius: 6px` rest override, and the `clip-path` and `border-radius` entries from the `transition` list. Add `width 0.4s var(--ease-out-quart)` to the transition list. Keep everything else in the list (opacity 0.4s, transform 0.3s, border-color 0.4s, and the others), keep `!important`.
- `overflow: hidden` on the panel (the card keeps `overflow: auto; overflow-x: hidden` and the existing `overflow-y: hidden` at rest).
- Keep `border-color: transparent`, the `--opacity-rest` dimming, the content fade (`opacity: 0; visibility: hidden`) and Save/Clear's `pointer-events: none` at rest exactly as they are.
- The constant `border-radius` (12px Save/Clear, 10px HUD and card) is unchanged. Do not add a radius to any transition.
- A panel that is only 12px wide cannot hold its padding (a border-box is never narrower than its padding plus border), so in the hover block the HUD and the card lose their left and right padding and their children take it as a right margin instead (below). Without this the bars would be 18px and 26px wide.
- Children must not move or re-wrap while the width animates, because that would change the panel height and slide the content. So inside the hover block the children get a fixed width and are anchored to the edge that does not move.

### Save and Clear (`css/base-and-toolbar.css`, anchored left, grows right)

- `.top-left-save, .top-left-clear`: add `--panel-open-width: 48px;` and set `width: var(--panel-open-width);` in place of `width: 48px;` (both rules).
- In the hover block, for both buttons: `padding: 0; justify-content: flex-start; overflow: hidden;` and `width` in the transition list as above.
- In the hover block: `.top-left-save svg, .top-left-clear svg { flex: none; margin-left: 11px; transition: opacity 0.4s var(--ease-out-quart); }` (11px = (48 − 2 border − 24 icon) / 2, so the icon stays where it ends up instead of sliding along with the edge).
- Rest rule: `.top-left-save:not(.is-expanded), .top-left-clear:not(.is-expanded) { width: 12px; border-color: transparent; pointer-events: none; }`.

### HUD (`css/hud.css`, anchored right, grows left)

The HUD sits in `#stats-cluster` (`justify-content: flex-end`), so shrinking its width keeps the right edge fixed and the left edge moves, which is what we want.

- `.shape-hud`: add `--panel-open-width: 188px;` and set `width: var(--panel-open-width);` in place of `width: 188px;`.
- In the hover block:
  - `.shape-hud { padding-left: 0; padding-right: 0; align-items: flex-end; overflow: hidden; transition: opacity 0.4s var(--ease-out-quart), transform 0.3s var(--ease-out-quart), width 0.4s var(--ease-out-quart), border-color 0.4s var(--ease-out-quart) !important; }` (drop the clip-path and border-radius entries and the `clip-path` declaration).
  - `.shape-hud > * { flex: none; width: calc(var(--panel-open-width) - 18px); margin-right: 8px; transition: opacity 0.4s var(--ease-out-quart), visibility 0.4s var(--ease-out-quart); }` (18px = 2px border + 8px padding each side, minus the 8px margin: 188 − 2 − 16 = 170 = the old content width).
  - Rest rule: `.stats-drawer[hidden] ~ .shape-hud:not(.is-expanded) { width: 12px; border-color: transparent; }` (keep the two opacity rules after it as they are).
- Note: the rest rule only applies while the drawer is hidden, so the HUD stays 188px wide while the drawer is open.

### Prompt card (`css/prompt-card.css`, anchored right, grows left)

The prompt station (`right: 24px`, width auto) shrinks with the card and keeps its right edge fixed.

- `.prompt-card`: replace `width: min(calc(var(--prompt-preview-width) + 2 * var(--prompt-card-padding)), calc(100vw - 32px));` by `--panel-open-width: min(calc(var(--prompt-preview-width) + 2 * var(--prompt-card-padding)), calc(100vw - 32px)); width: var(--panel-open-width);`.
- In the `@media (max-height:430px)` block, the line `.prompt-card { --prompt-preview-width:160px; width:min(244px, calc(100vw - 32px)); }` becomes `.prompt-card { --prompt-preview-width:160px; --panel-open-width:min(244px, calc(100vw - 32px)); }` (the base rule's `width: var(--panel-open-width)` then applies).
- In the hover block:
  - `.prompt-card { padding-left: 0; padding-right: 0; justify-content: end; }` and the transition list becomes the existing one with `clip-path 0.4s ...` replaced by `width 0.4s var(--ease-out-quart)` and `border-radius 0.4s ...` removed (keep background-color, border-color, box-shadow, padding-top, padding-bottom, row-gap, opacity, transform, all `!important`). Remove the `clip-path` declaration.
  - `.prompt-card > * { flex: none; width: calc(var(--panel-open-width) - 2 * var(--prompt-card-padding) - 2px); margin-right: var(--prompt-card-padding); }` (the old content width). Keep the existing `.prompt-card > *, .prompt-actions { transition: opacity ..., visibility ...; }` rule; add the new declarations to a separate rule or merge them, but do not lose the transition.
  - Rest rule: `.prompt-card:not(.has-active-prompt):not(.is-expanded) { width: 12px; border-color: transparent; overflow-y: hidden; }` (drop clip-path and the `border-radius: 6px`).
- The `has-active-prompt` rules are NOT touched: the card stays at its full width while a prompt runs (the width rest rule only applies when there is no active prompt). The preview must still glide up, the frame and buttons fade, and the padding-top, padding-bottom and row-gap collapse exactly as now.

### Near-detection (`js/app/13-render-and-strokes.js`)

`panelOpenRect` currently returns the panel's own box for every panel except the brush panel, because the other panels kept their full box at rest. Now these four shrink to 12px, so the open zone would shrink and the panel would flicker open and shut. Change it so Save, Clear, the HUD and the prompt card use their full open width, measured from `--panel-open-width`:

- A custom property that holds `min(...)` is not a pixel number when read from JavaScript, so measure it with a hidden probe element. Create the probe lazily, once per panel: a `<span aria-hidden="true">` appended to the panel, with `position:absolute; visibility:hidden; pointer-events:none; height:0;` and the width set with `probe.style.setProperty('width', 'var(--panel-open-width)', 'important')` (important, so it beats the `.shape-hud > *` and `.prompt-card > *` width rules). Its `offsetWidth` is the open width.
- Anchors: Save and Clear are anchored left (`left: rect.left`, `right: rect.left + openWidth`); the HUD and the prompt card are anchored right (`left: rect.right - openWidth`, `right: rect.right`). `top` and `bottom` stay from the real rect.
- The brush panel branch, the zoom readout and the rotation reset stay as they are.
- Update the comment above `panelOpenRect` ("The others keep their full box at rest") so it is true again.
- Nothing else in `updateRecedingPanels` changes. No other file walks the children of the HUD or the prompt card (searched for `children`, `firstElementChild`, `lastElementChild`), so the probe is safe; Haiku should re-check that search before adding it and stop and report if a script does iterate those children.

### Comments

In `css/base-and-toolbar.css`, `css/hud.css` and `css/prompt-card.css`, the comment above each receding block says "Both inset() shapes are written in full so they can animate into each other; do not shorten them." Remove that sentence and say instead that the bar changes its real width like the brush panel (constant radius, `overflow: hidden`), so the border, shadow and corners travel with the edge. Keep the other sentences.

## Facts (verified 2026-11-15; if any is false, stop and report)

1. `css/base-and-toolbar.css` lines 233-246 are the Save/Clear receding rules quoted above; `.top-left-save` and `.top-left-clear` have `width: 48px; height: 48px; border-radius: 12px; display:flex; align-items:center; justify-content:center` (lines 178-182 and 206-210); the SVG icons are `width="24"`.
2. `css/hud.css` lines 7-12: `.shape-hud` is `width: 188px; box-sizing: border-box; border: 1px; border-radius: 10px; padding: 8px; display:flex; flex-direction:column`. Lines 231-248 are the receding rules.
3. `css/prompt-card.css` line 14 is the `width: min(...)`; line 76 is the max-height:430 override; lines 84-107 are the receding rules.
4. `css/stats-drawer.css` lines 17-23: `.stats-cluster .shape-hud { position: static; flex: 0 0 auto; ... }` and `.stats-cluster { display:flex; align-items:flex-end; justify-content:flex-end; }`.
5. `js/app/13-render-and-strokes.js` lines 596-603 are `panelOpenRect`.
6. `docs/DESIGN_LANGUAGE.md` line 155 starts "A bar is cut with `clip-path`" and line 162 starts "Every panel opens and closes with the same time and curve".

## Docs (same task)

- `docs/DESIGN_LANGUAGE.md` section 9:
  - Replace the bullet at line 155 with: "A bar is a real narrow box, not a cut: its width shrinks to 12px with `overflow: hidden`, a constant corner radius (12px for Save and Clear, 10px for the HUD and prompt card, which the browser draws shrunk to 6px while the box is 12px wide) and a transparent border. Like the brush panel, its border, shadow and corners travel with the opening edge. The brush panel, Save, Clear, the HUD and the prompt card all work this way."
  - Replace the bullet at line 162 with: "Every panel opens and closes with the same time and curve as the brush panel (400ms, ease-out quart), by a `width` transition (Save and Clear grow to the right; the HUD and prompt card grow to the left). Their contents keep a fixed width and are anchored to the edge that does not move, so nothing re-wraps or slides while the panel opens. The HUD and the prompt card carry their horizontal padding as a right margin on their children (a 12px-wide box cannot hold padding). A panel's full width is in `--panel-open-width` on the panel; `panelOpenRect` measures it so the near zone does not shrink with the bar."
  - Do not change the table or any other bullet.
- `docs/PROJECT_OVERVIEW.md`: wherever it says a bar is cut with `clip-path`, has a moving clip edge, or keeps its box at rest, say instead that it changes its real width like the brush panel (search for `clip`, `cut`, `keeps its`, `opening edge`, `moving edge`). In the section 8 "Receding panels" row, keep the sentences about speed, ease, round corners and no flash; add: "the edge is a real box edge, not a cut: the border and shadow travel with it, like the brush panel; the HUD's and card's content stays still while the panel opens". Add to section 9 (Known limits): "When the stats drawer is opened with the `?` key while the HUD is at rest, the HUD grows to full width while the drawer enters beside it, so the drawer shifts left for 0.4 seconds." Update the JS description of `updateRecedingPanels`/`panelOpenRect` only if the overview mentions how the near zone is measured.

## Do NOT change

Any other JS, `index.html`, other CSS, the brush panel rules, the zoom readout and rotation reset rules, the `has-active-prompt` rules, colours, sizes, opacity values, durations, easing, fonts, older plan files. No `backdrop-filter`. No `prefers-reduced-motion`. No tests, no commits.

## Rules for Haiku

Allowed files: `css/base-and-toolbar.css`, `css/hud.css`, `css/prompt-card.css`, `js/app/13-render-and-strokes.js`, `docs/DESIGN_LANGUAGE.md`, `docs/PROJECT_OVERVIEW.md`. Check the Facts first (match on text if line numbers moved); stop and report if a quoted text is not found. Use exact string replacement. Afterwards run `rg -n "clip-path|inset\(|round [0-9]+px" css docs/DESIGN_LANGUAGE.md docs/PROJECT_OVERVIEW.md js/app/13-render-and-strokes.js` and report the output: the only `clip-path` that may remain is the brush number's `.size-display-inverted` in `css/hud.css`; no `inset(` may remain in a receding block; any remaining hit in the docs must be unrelated to the bars. Report every line changed and every deviation, and any child of the HUD or card that you notice sticking out of the box or being clipped by `overflow: hidden` (for example a tooltip or focus outline).

## Hand test (user)

1. Mouse away, then move near Save, Clear, the HUD and the prompt card one at a time. Compare each with the brush panel: the corners of the opening edge are round and move with the edge, the border and shadow move with it, no cutout feel. Close them again: same.
2. Opening starts at once and runs at the same speed and ease as the brush panel. The HUD's and the card's content (and the Save/Clear icons) fade in without sliding or re-wrapping, and the panel height does not change.
3. Resting bars are 12px wide, dim and look the same as before. Hover Save with a white area behind it: it stays dark with a faint tint. Clear keeps its red tint.
4. Moving the mouse along the edge of a panel does not make it flicker open and shut (the near zone is the full panel, as before).
5. Start a prompt, move away: the title, buttons and frame fade out and the preview glides up, not dimmed, exactly as before; move near and it returns. Stop the prompt with the mouse away: the card shrinks to its bar.
6. Open Settings or any drawer view: the HUD stays full width; close it with Escape and the HUD shrinks. Press `?` with the HUD at rest: the HUD widens while the drawer opens (known and accepted, see the docs note).
7. Narrow window (about 400 px wide) and short window (about 400 px high): the prompt card and HUD still open to their full widths and nothing overflows. F12 hides and shows everything. On a touch-only screen (or with hover emulation off) panels are full width and unchanged.
