# Art Trainer — panels open like the brush panel; hover no longer hides Save, Clear and rotation reset; one open opacity

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added to the repo. Run this plan after `ART_TRAINER_FONTS_AND_NOTES_TWEAKS_PLAN.md` (both touch the docs; the CSS files overlap only in `css/prompt-card.css` and `css/hud.css`, in different rules).

## What the user asked for

1. The brush panel opens slower and smoother than Save/Clear, the HUD (bottom right) and the prompt card (top right, before a prompt is chosen). All of them must match the brush panel's smoothness and speed.
2. Hovering Save as PNG while the canvas behind it is white makes the button "disappear" (its background goes see-through). Same for Clear Canvas. That must not happen.
3. Every panel must reach the same opacity when open. If they differ, match the brush panel's open opacity.

## Findings (planner, from reading the CSS)

**1. Why the brush is smoother.** The brush panel animates a real `width` (12px -> 48px, 0.4s, ease-out quart). The others animate `clip-path` (also 0.4s, ease-out quart) between a rest shape and an open shape, but the open shape `inset(-48px -48px -48px -48px)` reaches 48px *past* the panel on every side. The visible edge only reaches the panel's real edge part-way through the animation: after about 43% of the progress for Save/Clear (36px of 84px travel) and about 79% for the HUD and prompt card. So opening looks fast (the early frames are cut off by the panel's own edge) and closing looks late (the first part of the close does nothing visible). Same time and curve, different geometry. Fix: on the **one edge that moves**, the open shape sits exactly on the real edge (`0px`), so the visible edge follows the curve from the first frame to the last, as the brush panel's width does. The other three sides keep the 48px room (the shadow and the hover lift are not cut there).

**2. Why the buttons disappear.** The base rules give Save, Clear and the rotation reset a dark `background: var(--panel-bg)` (0.88 opacity). Their hover rules replace it with `background: var(--surface-2)` (white at 8%) or `var(--danger-surface-strong)` (red at 20%). Those are nearly transparent, so the panel loses its dark fill and a white canvas shows straight through. Fix: keep the dark fill and lay the tint on top of it as a gradient image.

**3. Open opacity.** The brush panel, when open, is `opacity: 1` over `--panel-bg` (0.88). Checked against it:
- Save, Clear: opacity 1, `--panel-bg`. Same. No change.
- HUD: opacity 1, `--panel-bg`. Same. No change.
- Rotation reset: opacity 1 when open, `--panel-bg`. Same. No change.
- **Prompt card:** `--panel-bg-solid` (0.97). Different. Change to `--panel-bg`.
- **Zoom readout:** base `opacity: var(--opacity-secondary)` (0.85), so it never reaches 1. Different. Remove that base opacity so it opens to 1 (it still rests at `--opacity-muted` through the existing `:not(.is-expanded)` rule).
- Not receding panels, left as they are on purpose: stats drawer, chart tooltip and notes box stay `--panel-bg-solid` (they hold text over strokes); the rule line keeps its own opacity levels; the storage warning keeps its own red.

## Decisions (planner)

- The prompt card's fill changes from `--panel-bg-solid` to `--panel-bg`. The design language said the card was solid on purpose (text over strokes); the user's request to match the brush wins. The collapsed preview (a running prompt, `.prompt-card.has-active-prompt:not(.is-expanded) .prompt-reference`) keeps `--panel-bg-solid`: it is a separate small surface and is not the open panel.
- Trade-off: on the moving edge the clip now cuts the panel's shadow while the panel is open (Save/Clear on their right edge, the HUD and prompt card on their left edge). The shadow is faint (`0 4px 12px` at 20%); the other three sides still show it. If the user dislikes it, the old 48px room can come back later on that edge for the open state only, at the cost of the dead zone.
- Same time and curve for every panel (0.4s ease-out quart, already so). A bigger panel (HUD, prompt card) still moves more pixels in the same time than the 36px brush panel; that cannot be matched without changing the time, and the user asked for matching smoothness and speed.
- The tint on hover stays instant (as now: the `!important` transition list already has no background transition). No new motion.

## Facts (verified 2026-11-15; if any is false, stop and report)

1. `css/base-and-toolbar.css`:
   - line 183-186 `.top-left-save:hover { background: var(--surface-2); transform: translateY(-2px); }`;
   - lines 211-216 `.top-left-clear:hover { background: var(--danger-surface-strong); color: var(--danger); border-color: var(--danger-border); transform: translateY(-2px); }`;
   - line 227 `clip-path: inset(-48px -48px -48px -48px round 0px);` and line 232 `clip-path: inset(0px calc(100% - 12px) 0px 0px round 6px);`, both inside `@media (hover: hover)` for `.top-left-save, .top-left-clear`.
   - Both buttons have `background: var(--panel-bg);` in their base rules (lines 168 and 196).
2. `css/hud.css`:
   - line 232 `clip-path: inset(-48px -48px -48px -48px round 0px);` in the `.shape-hud` rule; line 237 `clip-path: inset(0px 0px 0px calc(100% - 12px) round 6px);`;
   - line 189 `opacity: var(--opacity-secondary);` inside `.zoom-indicator`;
   - line 213 `background: var(--panel-bg);` in `.rotation-reset-btn`, and line 222 `.rotation-reset-btn:hover { background: var(--surface-2); }`.
3. `css/prompt-card.css`: line 22 `background: var(--panel-bg-solid);` in `.prompt-card`; line 86 `clip-path: inset(-48px -48px -48px -48px round 0px);`; line 94 `clip-path: inset(0px 0px 0px calc(100% - 12px) round 6px);`; line 106 `.prompt-card.has-active-prompt:not(.is-expanded) .prompt-reference { background-color: var(--panel-bg-solid); }` (this line stays).
4. `.toolbar` (`css/base-and-toolbar.css` lines 137-157) is correct as the model: it needs no change.

## Changes

### A. Moving edge on the clip-path (the motion fix)

Only the *open* shape changes. The rest shapes stay exactly as they are.

- `css/base-and-toolbar.css` line 227 (`.top-left-save, .top-left-clear`): `clip-path: inset(-48px 0px -48px -48px round 0px);`
- `css/hud.css` line 232 (`.shape-hud`): `clip-path: inset(-48px -48px -48px 0px round 0px);`
- `css/prompt-card.css` line 86 (`.prompt-card`): `clip-path: inset(-48px -48px -48px 0px round 0px);`

Order of the four `inset()` values is top, right, bottom, left. Save/Clear grow to the right (right inset 36px -> 0). The HUD and prompt card grow to the left (left inset 100% - 12px -> 0). Keep both shapes written in full; do not shorten them (the existing comments say so). Keep everything inside `@media (hover: hover)`. Do not touch the transition lists, the durations or the easing.

**Before editing, check for a side effect:** grep the CSS for children of `.shape-hud` and `.prompt-card` (tooltips, popovers, `position: absolute` or negative-margin elements, `::before`/`::after`) that extend past the panel's *left* edge, and for children of `.top-left-save` / `.top-left-clear` that extend past the *right* edge. The open clip would now cut them. If you find one, stop and report it before changing that panel's line.

### B. Hover keeps the dark fill (`css/base-and-toolbar.css`, `css/hud.css`)

Replace the three hover declarations so the dark fill stays and the tint is a layer on top:

- `.top-left-save:hover`: replace `background: var(--surface-2);` with `background-image: linear-gradient(var(--surface-2), var(--surface-2));`
- `.top-left-clear:hover`: replace `background: var(--danger-surface-strong);` with `background-image: linear-gradient(var(--danger-surface-strong), var(--danger-surface-strong));` (keep its `color`, `border-color` and `transform` lines).
- `.rotation-reset-btn:hover` (`css/hud.css` line 222): replace `background: var(--surface-2);` with `background-image: linear-gradient(var(--surface-2), var(--surface-2));`

The base `background: var(--panel-bg)` is a shorthand that also sets `background-image: none`; the hover rule sets only `background-image`, so the colour stays. Do not use `background:` in the hover rules.

Then grep all `css/*.css` for other `:hover`, `:focus-visible` or `:active` rules that set `background:` or `background-color:` on an element whose normal state is a floating panel fill (`var(--panel-bg)` or `var(--panel-bg-solid)`) and report them (do not change them unless they are the three above). Hover rules on controls inside a panel (rows, tiles, chips, buttons that rest on `--surface-1`) are correct as they are.

### C. Open opacity

- `css/prompt-card.css` line 22: `background: var(--panel-bg);`. Leave line 106 as it is.
- `css/hud.css`: delete the line `opacity: var(--opacity-secondary);` from the `.zoom-indicator` rule (line 189). After this, with the mouse near, the zoom readout is at full opacity; with the mouse away the existing rule on line 243 keeps it at `--opacity-muted`. Check that no other rule depends on the readout's base opacity (grep `zoom-indicator` in `css/` and `js/`); if JS sets the opacity inline, stop and report.
- No other opacity changes.

### D. Docs (same task)

- `docs/DESIGN_LANGUAGE.md`:
  - Section 2: `--panel-bg` Use column: add "the prompt card". `--panel-bg-solid` Use column: remove "prompt card" (it stays for the stats drawer, chart tooltip and notes box, plus the collapsed prompt preview).
  - Section 5: add a bullet: "A floating panel keeps its dark `--panel-bg` fill on hover; a hover tint is laid on top as a `linear-gradient` background image, never as a replacement fill (a replacement is see-through over a white canvas)."
  - Section 9: add a bullet: "Every panel opens and closes with the same time and curve as the brush panel (400ms, ease-out quart). A bar opens by moving its `clip-path` edge from `calc(100% - 12px)` to exactly `0px` on the one moving edge (Save and Clear: right; HUD and prompt card: left), so the visible edge follows the curve from the first frame; the other three sides keep 48px of room for the shadow and the hover lift. The shadow is therefore clipped on the moving edge while the panel is open." Also add: "Every panel that is open (`is-expanded`) is at full opacity (1) over `--panel-bg`, the same as the brush panel."
  - Section 9 table: the "Prompt card, no prompt running" row stays; if the table or text says the card fill is solid, correct it.
- `docs/PROJECT_OVERVIEW.md`:
  - Section 8 "Receding panels" row: add "Save, Clear, the HUD and the idle prompt card open with the same speed and ease as the brush panel (the edge follows the curve from the first frame, no early rush and no late start when closing); an open zoom readout is at full strength, like the other panels".
  - Section 8: add a row "Hover on Save, Clear and rotation reset": "put something white behind each button (for example a big white brush mark) and hover it: the button keeps its dark fill with a faint tint, it does not turn see-through; Clear keeps its red tint, icon and border".
  - Section 3 / section 2 text: where it says the prompt card is solid, or lists panel fills, correct it (grep `solid`).

## Do NOT change

`.toolbar` rules, any transition list or duration, the rest (`:not(.is-expanded)`) shapes, `js/app/13-render-and-strokes.js`, the stats drawer, tooltip and notes box fills, the rule line, the storage warning, fonts (the other plan), any JS. No tests, no commits.

## Rules for Haiku

Allowed files: `css/base-and-toolbar.css`, `css/hud.css`, `css/prompt-card.css`, `docs/DESIGN_LANGUAGE.md`, `docs/PROJECT_OVERVIEW.md`. Check the Facts first (line numbers may have shifted by a few lines after the fonts plan; match on text) and stop and report if a quoted text is not found. Use exact string replacement. Then run `rg -n "inset\(" css` and `rg -n "panel-bg-solid" css docs/DESIGN_LANGUAGE.md` and report the output. Report every line changed, the result of the side-effect check in A, the grep result in B, and every deviation.

## Hand test (user)

1. Mouse away: Save, Clear, HUD and the idle prompt card are thin bars. Move near each: it opens over the same time and with the same feel as the brush panel (compare side by side: brush, Save/Clear, HUD, prompt card). There is no quick snap at the start. Move away: each starts closing at once, with no pause first. The HUD and prompt card are bigger, so they travel further in the same time; that is expected.
2. Draw a big white area (large brush) and put it behind Save: hover it. The button keeps a dark fill with a faint lighter tint; the icon stays readable and the button does not vanish. Same for Clear (red tint, red icon and border). Same for the rotation reset (turn the canvas first).
3. With the mouse near each panel, compare how dark and opaque they are: brush, Save, Clear, HUD, prompt card, zoom readout, rotation reset all look the same over a white background. The prompt card is slightly more see-through than before; strokes behind it show a little. The stats drawer, tooltip and notes box are still the darker solid fill.
4. Zoom readout: dim (60%) with the mouse away, full strength when the mouse is near.
5. Start a prompt and move away: the title/buttons/frame still fade out and the preview glides up; nothing is cut off. Open the prompt card again: the preview glides back. The shadow on the Save/Clear right edge and the HUD/card left edge is faint or missing while open; the others look as before.
6. F12 hides and shows everything; touch-style layout (narrow window) still looks as before.
