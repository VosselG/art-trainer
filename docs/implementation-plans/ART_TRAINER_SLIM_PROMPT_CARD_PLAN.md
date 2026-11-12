# Art Trainer — slimmer prompt card, buttons flush with the preview square

## Why (user)
The prompt card is wider than it needs to be: there is a big empty margin left and right of the preview square. Make the card horizontally slimmer, and align the left edge of the Trace button and the right edge of the Skip button with the left and right edges of the preview square. Only the width changes.

## Facts (verified, `css/prompt-card.css`)
- `.prompt-card` (line 10): `width:min(330px, calc(100vw - 32px)); padding:12px; box-sizing:border-box`, so the content is 306 px wide.
- `.prompt-reference-frame` (line 41): `width:min(220px, 100%); justify-self:center`. The preview square is therefore 220 px wide and centred, about 43 px of empty space each side.
- `.prompt-actions` (line 56) fills the whole content width (`display:grid; grid-template-columns:1fr auto 1fr`), so Trace and Skip sit at the card's inner edges, outside the preview.
- `.prompt-card-header` is a flex row: a plain `<div>` (in `index.html`, around `#prompt-title`) and the close button `#prompt-close`. `.prompt-title` has `max-width:260px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap`.
- `@media (max-width:720px)` (line 64–67): `.prompt-card { width:min(330px, calc(100vw - 32px)); max-height:…; padding:10px; }`. `@media (max-height:430px)` (68–73): `.prompt-reference-frame { width:min(160px, 100%); }`.
- The same card also shows the idle state (category chips in 3 columns, Start practice, Completed list), so it must still fit at the new width.
- Nothing in `js/` or `index.html` sets the card width (grep for `330` found nothing).

## Design
One variable drives the preview width; the card is the preview plus its padding, and the button row has exactly the preview's width, centred. At 220 px preview and 12 px padding the card is 244 px wide, with equal 12 px margins all round.

## Changes (only `css/prompt-card.css`)
1. `.prompt-card`:
   - Add `--prompt-preview-width:220px; --prompt-card-padding:12px;`.
   - `width:min(330px, calc(100vw - 32px));` becomes `width:min(calc(var(--prompt-preview-width) + 2 * var(--prompt-card-padding)), calc(100vw - 32px));`
   - `padding:12px;` becomes `padding:var(--prompt-card-padding);`
2. `.prompt-reference-frame`: `width:min(220px, 100%);` becomes `width:min(var(--prompt-preview-width), 100%);`. Keep everything else in the rule exactly as it is.
3. `.prompt-actions`: add `width:min(var(--prompt-preview-width), 100%); justify-self:center;` (keep the existing grid declarations). Trace then sits at the preview's left edge, Skip at its right edge, Stop in the middle.
4. Header, so a long title cannot push the close button out of the slimmer card:
   - Add `.prompt-card-header > div:first-child { min-width:0; flex:1; }`
   - `.prompt-title`: change `max-width:260px;` to `max-width:100%;` (keep the rest, including the ellipsis).
5. Chips, so three per row stay readable in 220 px: add `padding-inline:4px;` to `.prompt-category-chip`.
6. `@media (max-width:720px)`: the `.prompt-card` rule there becomes `.prompt-card { --prompt-card-padding:10px; max-height:min(560px, calc(100vh - 32px)); }` (the width and padding now come from the variables in change 1; remove the old `width:` and `padding:` declarations from this rule).
7. `@media (max-height:430px)`: replace `.prompt-reference-frame { width:min(160px, 100%); }` by `.prompt-card { --prompt-preview-width:160px; width:min(244px, calc(100vw - 32px)); }` (the card keeps its normal width in short windows so the idle chips still fit; the preview and the button row both use the 160 px variable, so they still line up). Keep the other rules in that media block.
8. Nothing else changes (no HTML, no JS, no colours, no animation).

`docs/PROJECT_OVERVIEW.md`: `grep -n "330\|wide\|width" docs/PROJECT_OVERVIEW.md` near the prompt card text (line 59 area). Only if it states the card width, update it to "about 244 px (the preview width plus padding)"; otherwise change nothing and say so. Add to the Buttons text, if it describes the layout: "the button row is exactly as wide as the preview square". Report each edit.

## Do NOT change
Any other file or rule. No tests, no commits. Do not touch the slide hand-over rules (`.is-leaving`, `.is-entering-start`, `--prompt-slide-distance`).

## Rules for Haiku
Allowed files: `css/prompt-card.css`, `docs/PROJECT_OVERVIEW.md`. If the CSS does not match the Facts (other work may already have edited this file), stop and report. Report the final text of the `.prompt-card`, `.prompt-actions` and `.prompt-card-header` rules.

## Hand test (user)
1. Active prompt: the card is visibly narrower, with about the same small margin on all sides. The left edge of Trace and the right edge of Skip line up with the left and right edges of the preview square; Stop is in the middle.
2. A long prompt title (a relationship or composition) is cut with "…" and the × stays inside the card.
3. Idle card (no active prompt): the three-per-row category chips, Start practice and the Completed list all fit with nothing clipped. Tell me if a chip looks cramped.
4. The slide hand-over between prompts still works and nothing scrolls sideways.
5. Tune: the width is `--prompt-preview-width` (preview and buttons) and `--prompt-card-padding` (margin) in `.prompt-card`.
