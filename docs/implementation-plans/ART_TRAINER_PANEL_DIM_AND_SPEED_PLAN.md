# Art Trainer — panels dim as they shrink, one shared speed, preview glides up

Follows `ART_TRAINER_RECEDING_PANELS_PLAN.md` (already applied). CSS and docs only. No JavaScript changes.

## Why (user)

1. Every panel that collapses should **shrink AND dim**, not only shrink.
2. All shrink/expand speeds must be the same as the brush panel's. If they already are the same, slow them all down.
3. When a prompt is running and the card around the preview disappears, the preview must **glide up smoothly** to its resting place instead of just being left where it was.

## Facts (verified 2026-11-13)

Check these before starting. If one is not true, stop and report.

1. Every receding panel already uses the same two times: the shape change (`clip-path`, or `width` for the brush panel) takes `0.2s` and the fade (`opacity`) takes `0.3s`. So per the user's rule: slow all of them down to one common time.
2. Dim today: the brush panel (`css/hud.css` line 171), the zoom readout and the rotation reset (`css/hud.css` lines 242–243) dim to `var(--opacity-rest)`. **Save, Clear, the HUD and the idle prompt card do not dim**; they only change fill.
3. The transition lists are written out in these places (each ends with `!important` because `.ui-element` forces its own): `css/base-and-toolbar.css` line 154 (`.toolbar`) and line 229 (Save, Clear); `css/hud.css` line 232 (`.shape-hud`); `css/prompt-card.css` line 85 (`.prompt-card`). Smaller ones: `css/base-and-toolbar.css` line 231 (Save/Clear svg), `css/hud.css` line 153 (`.size-display`) and line 234 (`.shape-hud > *`), `css/prompt-card.css` lines 87–88.
4. `--rest-bar` (`rgba(255, 255, 255, 0.14)`) is used in exactly three rules (`css/base-and-toolbar.css` line 235, `css/hud.css` line 238, `css/prompt-card.css` line 93), and listed in `docs/DESIGN_LANGUAGE.md` (line 20 and section 9).
5. `index.html`: `#prompt-card` children are `.prompt-card-header`, `#prompt-idle`, `#prompt-active`. While a prompt runs, the close button is hidden (`js/app/05-prompt-card.js` line 288) so the header holds only the title: its height is its `min-height: 31px`. `.prompt-card` has `padding: var(--prompt-card-padding)` (12px, 10px on narrow windows), `gap: 8px`, `border: 1px`.
6. The prompt card gets the class `has-active-prompt` while a prompt runs (`js/app/05-prompt-card.js` line 287). Today at rest the header, buttons and card fill are hidden but still take their space, so the preview stays about 52px below the card's top and just sits there when the card chrome fades away.
7. `.prompt-reference-frame` uses `transform` for the hand-over slide (`is-leaving`, `is-entering-start`). Do not use `transform` on it for the glide; this plan moves the preview by **changing layout**, not by a transform.

## Design

### A. Dim with shrink (all panels)

A resting panel is dimmed to `--opacity-rest` (0.25) and animates there together with its shrink. The panel at rest becomes the same grey as the brush panel (white at 25%). Because the whole panel is now dimmed, the bar fill must be full white: `--rest-bar` is **removed** and the three rules use `var(--text-color)`.

| Panel | At rest |
|---|---|
| Save, Clear, HUD, idle prompt card | 12px bar, white fill, dimmed to `--opacity-rest` |
| Brush panel, zoom readout, rotation reset | unchanged (already dimmed) |
| Prompt card with a prompt running | **not dimmed**: the preview is the thing you trace and must stay fully visible; only the card chrome fades out |

Every dim rule is written `body:not(.ui-hidden) …` so F12 still hides everything.

### B. One speed

One duration, **400ms (`0.4s`)**, for everything that shrinks, grows, fades or dims at rest: `clip-path`, `width`, `border-radius`, `background-color`, `border-color`, `box-shadow`, `opacity`, `visibility`, and the new `padding`, `row-gap` and `height` of the prompt card. Two things keep their own times because they are not part of shrinking: `transform` stays `0.3s` (the hover lift of Save and Clear) and `color` stays `0.2s`. All eases stay `var(--ease-out-quart)`. Do not add a variable (the design language says to ask first); the literal `0.4s` is typed in each place and the doc says so.

### C. The preview glides up

While a prompt runs and the card is at rest, the header (31px), the 8px row gap and the card's top and bottom padding (12px) collapse to 0 over the same 400ms, so the preview slides up to the card's top edge (the 24px line, like every other panel) while the chrome fades out. When the card opens, the same properties return and the preview glides back down. Horizontal position does not change (only `padding-block` changes). The buttons stay in the layout below the preview (hidden), so the card's near-zone below the preview is unchanged.

## Changes

### 1. `css/base-and-toolbar.css`

**1a.** In `:root` delete the line `--rest-bar: rgba(255, 255, 255, 0.14);`.

**1b.** `.toolbar` (line 154): the transition becomes
`transition: opacity 0.4s var(--ease-out-quart), transform 0.3s var(--ease-out-quart), width 0.4s var(--ease-out-quart) !important;`

**1c.** In the "Receding" block at the end of the file:
- The `.top-left-save, .top-left-clear` transition list becomes
  `transition: opacity 0.4s var(--ease-out-quart), transform 0.3s var(--ease-out-quart), clip-path 0.4s var(--ease-out-quart), border-radius 0.4s var(--ease-out-quart), background-color 0.4s var(--ease-out-quart), border-color 0.4s var(--ease-out-quart), color 0.2s var(--ease-out-quart) !important;`
- The `svg` transition becomes `transition: opacity 0.4s var(--ease-out-quart);`
- In the rest rule `.top-left-save:not(.is-expanded), .top-left-clear:not(.is-expanded)` change `background-color: var(--rest-bar);` to `background-color: var(--text-color);`.
- Directly after that rule add:
```css
  body:not(.ui-hidden) .top-left-save:not(.is-expanded), body:not(.ui-hidden) .top-left-clear:not(.is-expanded) { opacity: var(--opacity-rest); }
```
- Update the block's comment to say the panel is also dimmed to `--opacity-rest`.

### 2. `css/hud.css`

- Line 153 (`.size-display`): `transition:opacity 0.2s …` becomes `transition:opacity 0.4s var(--ease-out-quart)`.
- In the "Receding" block:
  - The `.shape-hud` transition list becomes
    `transition: opacity 0.4s var(--ease-out-quart), transform 0.3s var(--ease-out-quart), clip-path 0.4s var(--ease-out-quart), border-radius 0.4s var(--ease-out-quart), background-color 0.4s var(--ease-out-quart), border-color 0.4s var(--ease-out-quart) !important;`
  - `.shape-hud > *` transition becomes `opacity 0.4s var(--ease-out-quart), visibility 0.4s var(--ease-out-quart)`.
  - In the rest rule `.stats-drawer[hidden] ~ .shape-hud:not(.is-expanded)` change `background-color: var(--rest-bar);` to `background-color: var(--text-color);`.
  - Add one rule: `body:not(.ui-hidden) .stats-drawer[hidden] ~ .shape-hud:not(.is-expanded) { opacity: var(--opacity-rest); }`
  - Update the comment (the HUD also dims).
- Do not change the `.zoom-indicator` / `.rotation-reset-btn` dim rule. If either has its own `transition` for `opacity` or `transform` (check around lines 42 and 83: those 90ms ones belong to hover on buttons, leave them), make sure the **opacity** fade of the zoom readout and the rotation reset is `0.4s var(--ease-out-quart)`; if they only get `.ui-element`'s `opacity 0.3s … !important`, add inside the Receding block: `.zoom-indicator, .rotation-reset-btn { transition: opacity 0.4s var(--ease-out-quart), transform 0.3s var(--ease-out-quart) !important; }` and report which case it was.

### 3. `css/prompt-card.css`

**3a.** Add a card variable next to the other two: `--prompt-header-height: 31px;` and change the header rule's `min-height:31px` to `min-height:var(--prompt-header-height)`.

**3b.** In the "Receding" block (inside `@media (hover: hover)`):
- The `.prompt-card` transition list becomes
  `transition: opacity 0.4s var(--ease-out-quart), transform 0.3s var(--ease-out-quart), clip-path 0.4s var(--ease-out-quart), border-radius 0.4s var(--ease-out-quart), background-color 0.4s var(--ease-out-quart), border-color 0.4s var(--ease-out-quart), box-shadow 0.4s var(--ease-out-quart), padding-top 0.4s var(--ease-out-quart), padding-bottom 0.4s var(--ease-out-quart), row-gap 0.4s var(--ease-out-quart) !important;`
- `.prompt-card > *, .prompt-actions` transition becomes `opacity 0.4s …, visibility 0.4s …`.
- `.prompt-reference` transition becomes `background-color 0.4s var(--ease-out-quart)`.
- Add after it:
```css
  .prompt-card.has-active-prompt .prompt-card-header { height: var(--prompt-header-height); min-height: 0; overflow: hidden; transition: opacity 0.4s var(--ease-out-quart), visibility 0.4s var(--ease-out-quart), height 0.4s var(--ease-out-quart); }
```
- In the idle rest rule `.prompt-card:not(.has-active-prompt):not(.is-expanded)` change `background-color: var(--rest-bar);` to `background-color: var(--text-color);` and, directly after that rule, add: `body:not(.ui-hidden) .prompt-card:not(.has-active-prompt):not(.is-expanded) { opacity: var(--opacity-rest); }`
- Running-prompt rest rule `.prompt-card.has-active-prompt:not(.is-expanded)`: keep what it has and add `padding-top: 0; padding-bottom: 0; row-gap: 0;`. Add a rule `.prompt-card.has-active-prompt:not(.is-expanded) .prompt-card-header { height: 0; }`. Keep the existing hidden header/actions rule and the `.prompt-reference` solid background rule. The running prompt is **not** dimmed.
- Update the block's comment: the card dims when idle, and while a prompt runs the preview glides up as the header, gap and padding collapse.

### 4. `docs/DESIGN_LANGUAGE.md`

- Section 2: delete the `--rest-bar` row.
- Section 6 durations table: add a row `| 400ms | panels at rest: shrinking, opening, dimming (every panel the same) |`.
- Section 9: every "filled with `--rest-bar`" becomes "filled white (`--text-color`) and dimmed to `--opacity-rest`"; replace the line "Opening and closing take 200ms. Fading to and from `--opacity-rest` takes 300ms." with "Opening, closing and dimming all take 400ms, the same for every panel; it is typed as `0.4s` in each rule (no variable)."; in the table the "Prompt card, prompt running" row becomes "only the preview, not dimmed; the frame, title and buttons fade out and the preview glides up to the card's top edge".
- Section 3 sentence about `--opacity-rest`: also say Save, Clear, the HUD and the idle prompt card dim to it at rest.

### 5. `docs/PROJECT_OVERVIEW.md`

Run `grep -n "thin bar\|200\|300\|dimm\|Receding panels" docs/PROJECT_OVERVIEW.md`. Update the "Receding panels" bullet in section 3 and the Hand-test row for Receding panels so they say: every resting panel is dimmed as well as shrunk, they all open and close at the same speed (about 0.4 seconds), and while a prompt runs the preview glides up when the card around it fades. Report every line you change.

## Do NOT change

Any JavaScript file (`updateRecedingPanels` stays as it is). `index.html`. The `.prompt-reference-frame` rules (the hand-over). The `.ui-element` rule. The hover-lift transitions (90ms ones, `transform 0.3s`, `color 0.2s`). The brush slider look. Any colour other than removing `--rest-bar`. No `prefers-reduced-motion`, no `backdrop-filter`, no new variables on `:root`. No tests, no commits.

## Rules for Haiku

- Allowed files: `css/base-and-toolbar.css`, `css/hud.css`, `css/prompt-card.css`, `docs/DESIGN_LANGUAGE.md`, `docs/PROJECT_OVERVIEW.md`. Nothing else.
- Check the Facts first; if the code does not match, stop and report.
- When finished, run `grep -rn "rest-bar" css docs/DESIGN_LANGUAGE.md docs/PROJECT_OVERVIEW.md` (expected: no match) and `grep -n "0.2s\|0.3s" css/hud.css css/prompt-card.css css/base-and-toolbar.css` and report each remaining match with whether it is a hover/colour/transform (allowed) or something that should have been `0.4s` (then fix it).

## Hand test (user)

Use a mouse.

1. With the mouse away: Save, Clear, the HUD and the idle prompt card are grey bars (dimmer-looking than before, the same grey as the brush panel). Move near each: it grows and brightens together, smoothly, at the same speed as the brush panel, a little slower than before. Move away: it shrinks and dims together.
2. Brush panel, zoom readout and rotation reset use the same speed as the others.
3. Start a prompt, move the mouse away: the title, buttons and card frame fade out while the preview glides up to the top of the card area (the 24px line). Move near: it glides down as the frame and buttons fade back in. The preview itself is never dimmed.
4. Complete a prompt with the mouse away: the old preview slides out and the next slides in, as before, from the new higher place.
5. The bars are brighter than before (25% white instead of 14%). If you want them fainter, say so.
6. F12 hides everything; F12 again brings it back. Draw near a panel: it closes at once.
7. Narrow and short windows: no horizontal scroll, panels still open and close.

## Prompt for Haiku

```text
You are working in the repo at C:\Users\taifalbadri\Desktop\art-trainer (Art Trainer: vanilla JS, classic scripts, no ES modules, no build step, runs from file://).

Follow the plan in docs/implementation-plans/ART_TRAINER_PANEL_DIM_AND_SPEED_PLAN.md exactly.

- Read the whole plan first. Check every item under "Facts" against the code before changing anything. If the code does not match a Fact, stop and report. Do not guess.
- Do the numbered Changes in order. Change only the files the plan allows (three CSS files and two docs). Do not touch any JavaScript or index.html.
- Do not add tests, do not commit, do not make unrelated changes or clean-ups.
- When done, report: every line you changed in the two docs, the result of the final greps in "Rules for Haiku", and (for css/hud.css) which case applied for the zoom readout and rotation reset transitions.
```
