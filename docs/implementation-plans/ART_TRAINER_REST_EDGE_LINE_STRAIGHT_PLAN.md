# Art Trainer — resting edge line: straight, and no brighten-then-dim

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added. No JavaScript change. Follow-up to `ART_TRAINER_REST_EDGE_LINE_PLAN.md` (applied): this plan replaces how that line is drawn.

## What the user asked for

1. "It feels like the opacity goes up then down whenever it transitions. Fix that."
2. "Only the straight part of the edge, without involving the curved corner's edges, so the lines that remain are completely straight."

## Why (planner's analysis)

1. The line was a border colour. The whole panel also fades in opacity (0.25 to 1 when it opens). Opening: panel opacity rises while the border colour fades from white to faint, so the line's real brightness is the product of the two: it first goes up, then down. Closing is the same backwards. A border cannot be fixed by timing alone, because it is tied to the panel's opacity.
2. A border follows the rounded corners and tapers into them. A straight-only line cannot be a border.

## Design (decided)

The line is no longer a border. It is a background layer: a 1px wide `linear-gradient` of one colour, `--edge-line`, placed on the outer edge and inset 6px from the top and bottom (6px is the radius the browser actually draws on a 12px-wide bar), so it only covers the straight part. It is a second background layer behind a first layer of `none`, so the existing hover tints on Save and Clear (a one-layer `background-image`) still replace it cleanly.

The colour comes from a registered custom property, so it can be transitioned:

```css
@property --edge-line { syntax: '<color>'; inherits: false; initial-value: transparent; }
```

Timing that makes the real brightness only ever go one way (panel opacity and line colour multiply):

- Opening (panel gets `is-expanded`): `--edge-line` goes to transparent in `0.09s` (90ms, "small hovers"), faster than the panel's opacity rises, so the line only gets dimmer.
- Closing (panel loses `is-expanded`): `--edge-line` goes to `var(--text-color)` over `0.2s` after a `0.2s` delay, so it appears when the panel's opacity has almost finished falling and only gets brighter.
- Both use `var(--ease-out-quart)`. No new variable except the internal `--edge-line`. Durations 90ms and 200ms are already in the design language.

Which transition applies is decided by the state the panel is going to, so: the transition list in the base rule gets `--edge-line 0.09s var(--ease-out-quart)` added, and the rest rule (`:not(.is-expanded)`) gets its own full list with `--edge-line 0.2s var(--ease-out-quart) 0.2s`.

Edges: left for Save, Clear and the brush panel; right for the HUD and the prompt card (idle, no prompt running). The prompt card with a running prompt gets no line (the rest rule for the idle card does not match it, so `--edge-line` is transparent). Zoom readout, rotation reset and panels that do not recede: unchanged. Touch-only screens: unchanged (all inside `@media (hover: hover)`).

Remove the old border-colour line completely (the `border-left-color` and `border-right-color` declarations, and the `border-color` transition that was added to `.toolbar`). The panels go back to their original border behaviour.

## Facts (verified 2026-11-15 from the current files; if any is false, stop and report)

1. `css/base-and-toolbar.css`: line 161 is `.toolbar`'s `transition: opacity 0.4s var(--ease-out-quart), transform 0.3s var(--ease-out-quart), width 0.4s var(--ease-out-quart), border-color 0.4s var(--ease-out-quart) !important;` (the `border-color` part was added by the previous plan). Line 230 is the Save/Clear transition inside `@media (hover: hover)`: `transition: opacity 0.4s var(--ease-out-quart), transform 0.3s var(--ease-out-quart), width 0.4s var(--ease-out-quart), border-color 0.4s var(--ease-out-quart), color 0.2s var(--ease-out-quart) !important;`. Lines 233 to 237 are the Save/Clear rest rule, containing `border-color: transparent; border-left-color: var(--text-color);`.
2. `css/hud.css`: line 174 is `  .toolbar:not(.is-expanded) { border-left-color: var(--text-color); }` inside `@media (hover: hover)` (which starts at line 172). Line 238 is the HUD transition: `transition: opacity 0.4s var(--ease-out-quart), transform 0.3s var(--ease-out-quart), width 0.4s var(--ease-out-quart), border-color 0.4s var(--ease-out-quart) !important;`. The HUD rest rule `.stats-drawer[hidden] ~ .shape-hud:not(.is-expanded)` contains `border-color: transparent; border-right-color: var(--text-color);`.
3. `css/prompt-card.css`: line 90 is the card transition ending `... row-gap 0.4s var(--ease-out-quart) !important;`. The rule `.prompt-card:not(.has-active-prompt):not(.is-expanded)` contains `border-color: transparent; border-right-color: var(--text-color);`.
4. Backgrounds: `.top-left-save`/`.top-left-clear` use `background: var(--panel-bg)`, with hover rules setting a one-layer `background-image: linear-gradient(...)`; `.shape-hud` uses `background-color`; `.prompt-card` and `.toolbar` use `background: var(--panel-bg)`. All their `@media (hover: hover)` blocks come after those declarations in the cascade (hud.css is loaded after base-and-toolbar.css).
5. Docs, current text: `docs/DESIGN_LANGUAGE.md` lines 153 to 155 contain `with a bright `--text-color` line on its outer edge (left for Save and Clear, right for the HUD and the prompt card) and no other border, dimmed to`; line 157 ends `and a bright `--text-color` line on its left edge |`; line 162 contains the sentence starting `At rest the outer edge (the one nearest the window border) is `--text-color`` and ending `` `--panel-border` for the brush panel).``; line 164 contains `only its shape, its opacity and the colour of its outer edge line animate`. `docs/PROJECT_OVERVIEW.md` line 94 contains `Each resting bar keeps a bright line on the edge nearest the window (left for Save, Clear and the brush panel, right for the HUD and the prompt card); it fades back to the normal border as the panel opens.` and line 512 contains `that fades to the normal border as the panel opens and back as it closes, in step with the width`.

## Changes

### A. `css/base-and-toolbar.css`

1. Add at the very top of the file (above `:root`): the `@property --edge-line` rule shown above.
2. `.toolbar` transition (line 161): replace `border-color 0.4s var(--ease-out-quart)` with `--edge-line 0.09s var(--ease-out-quart)`.
3. Save/Clear transition inside `@media (hover: hover)` (line 230): append `, --edge-line 0.09s var(--ease-out-quart)` after the `color 0.2s ...` part and before `!important`.
4. In the same media block, in the rule that has `padding: 0; justify-content: flex-start; overflow: hidden;`, add these declarations after the `transition` line:

```css
    background-image: none, linear-gradient(var(--edge-line), var(--edge-line));
    background-repeat: no-repeat;
    background-origin: border-box;
    background-size: auto, 1px calc(100% - 12px);
    background-position: 0 0, left center;
```

5. Save/Clear rest rule (`.top-left-save:not(.is-expanded), .top-left-clear:not(.is-expanded)`): change `border-color: transparent; border-left-color: var(--text-color);` back to `border-color: transparent;` and add:

```css
    --edge-line: var(--text-color);
    transition: opacity 0.4s var(--ease-out-quart), transform 0.3s var(--ease-out-quart), width 0.4s var(--ease-out-quart), border-color 0.4s var(--ease-out-quart), color 0.2s var(--ease-out-quart), --edge-line 0.2s var(--ease-out-quart) 0.2s !important;
```

### B. `css/hud.css`

1. Brush panel: replace line 174 (`.toolbar:not(.is-expanded) { border-left-color: ... }`) with:

```css
  .toolbar { background-image: none, linear-gradient(var(--edge-line), var(--edge-line)); background-repeat: no-repeat; background-origin: border-box; background-size: auto, 1px calc(100% - 12px); background-position: 0 0, left center; }
  .toolbar:not(.is-expanded) { --edge-line: var(--text-color); transition: opacity 0.4s var(--ease-out-quart), transform 0.3s var(--ease-out-quart), width 0.4s var(--ease-out-quart), --edge-line 0.2s var(--ease-out-quart) 0.2s !important; }
```

2. HUD transition (line 238): replace `border-color 0.4s var(--ease-out-quart)` with `border-color 0.4s var(--ease-out-quart), --edge-line 0.09s var(--ease-out-quart)` (keep the `border-color` part here; it is the HUD's original).
3. In the `.shape-hud` media rule (the one with `padding-left: 0; padding-right: 0; align-items: flex-end; overflow: hidden;`) add after the `transition` line:

```css
    background-image: none, linear-gradient(var(--edge-line), var(--edge-line));
    background-repeat: no-repeat;
    background-origin: border-box;
    background-size: auto, 1px calc(100% - 12px);
    background-position: 0 0, right center;
```

4. HUD rest rule: change `border-color: transparent; border-right-color: var(--text-color);` back to `border-color: transparent;` and add `--edge-line: var(--text-color);` and `transition: opacity 0.4s var(--ease-out-quart), transform 0.3s var(--ease-out-quart), width 0.4s var(--ease-out-quart), border-color 0.4s var(--ease-out-quart), --edge-line 0.2s var(--ease-out-quart) 0.2s !important;`.

### C. `css/prompt-card.css`

1. Card transition (line 90): append `, --edge-line 0.09s var(--ease-out-quart)` after `row-gap 0.4s var(--ease-out-quart)` and before `!important`.
2. In the `.prompt-card` media rule (the one with `padding-left: 0; padding-right: 0; justify-content: end;`) add after the `transition` line the same five background declarations as the HUD (`right center`).
3. Rule `.prompt-card:not(.has-active-prompt):not(.is-expanded)`: change `border-color: transparent; border-right-color: var(--text-color);` back to `border-color: transparent;` and add `--edge-line: var(--text-color);` and a `transition` equal to the card's full list from line 90 with its last item `--edge-line 0.09s var(--ease-out-quart)` replaced by `--edge-line 0.2s var(--ease-out-quart) 0.2s`, ending in `!important`. Do not touch the `.has-active-prompt` rules.

### D. Docs (same task)

- `docs/DESIGN_LANGUAGE.md`:
  - Lines 153 to 155: replace `with a bright `--text-color` line on its outer edge (left for Save and Clear, right for the HUD and the prompt card) and no other border, dimmed to` with `without a border and with a straight `--text-color` line down its outer edge (left for Save and Clear, right for the HUD and the prompt card), dimmed to`.
  - Line 157: replace `and a bright `--text-color` line on its left edge` with `and a straight `--text-color` line down its left edge`.
  - Line 162: replace the sentence quoted in Fact 5 with: `At rest each bar shows a straight 1px `--text-color` line down the edge nearest the window border. It is a background gradient, not a border, inset 6px from each end so the rounded corners are not touched; the panel's own dimming makes it soft. Its colour is the registered property `--edge-line` (`@property` in `css/base-and-toolbar.css`). Opening, it fades out in 90ms; closing, it fades in over 200ms after a 200ms wait. Together with the panel's own opacity change this means the line only gets dimmer while a panel opens and only brighter while it closes.`
  - Line 164: replace `only its shape, its opacity and the colour of its outer edge line animate` with `only its shape, its opacity and its edge line animate`.
- `docs/PROJECT_OVERVIEW.md`: line 94: replace `it fades back to the normal border as the panel opens.` with `the line is straight (it does not follow the rounded corners), fades out quickly as the panel opens and fades in as it closes, and never brightens while the panel opens.` Line 512: replace `that fades to the normal border as the panel opens and back as it closes, in step with the width` with `that is straight (it stops before the rounded corners), fades out quickly as the panel opens and fades in once the panel has nearly finished shrinking, with no brightening and then dimming in either direction`. If a quoted phrase is not found, report it and change nothing for it.

## Do NOT change

Any JS; any other CSS; `--opacity-rest`; the brush panel's border; durations or easing of anything else; the `.has-active-prompt` rules; the notes box; older plan files. No `backdrop-filter`. No tests, no commits.

## Rules for Haiku

Allowed files: `css/base-and-toolbar.css`, `css/hud.css`, `css/prompt-card.css`, `docs/DESIGN_LANGUAGE.md`, `docs/PROJECT_OVERVIEW.md`. Check the Facts first (match on text if line numbers moved); stop and report if quoted text is not found. Afterwards run `rg -n "edge-line|border-left-color|border-right-color" css | cut -c1-200` and report the output (no `border-left-color` or `border-right-color` may remain) and every line changed.

## Hand test (user)

1. With Settings → Interface → Panels thin out on, mouse away, black canvas: each bar shows a soft white line down its outer edge: left for Save, Clear and the brush panel, right for the HUD and the idle prompt card. The lines are completely straight and stop before the rounded corners.
2. Move near a panel: the line fades out quickly while the panel opens and does not brighten first. Move away: the panel shrinks, then the line fades in near the end of the shrink and does not flash bright first.
3. Save and Clear hover tints still work (grey for Save, red for Clear); Clear keeps its red icon and border.
4. A running prompt: the card shows only the preview, no line. Start and stop a prompt while at rest: no stray line.
5. Open a drawer view: the HUD stays open, no line.
6. With the setting off (default) all panels look exactly as before.
7. F12 hides and shows everything with no leftover line.
8. If the line is too faint or too strong, tell me; the only knob is the panel's resting opacity or the colour variable used for `--edge-line`.
