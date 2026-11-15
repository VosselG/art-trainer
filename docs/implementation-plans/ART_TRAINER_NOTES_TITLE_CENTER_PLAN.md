# Art Trainer — notes title: dead centre behind the box

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added. Follow-up to `ART_TRAINER_NOTES_TITLE_CUTOUT_PLAN.md` (already implemented).

## What the user asked for

"Why is it floating up there. I literally want it dead center behind the box."

The earlier plan placed the NOTES cutout 24px above the empty box. That was the planner's misreading. The title must be exactly in the centre of the screen, in the same centre as the box, so the box sits in front of it and covers it as it grows.

## Decision

Centre the glyph mask on both axes. Mask position percentages centre an image of any size, so no calc and no hard-coded glyph aspect ratio is needed: `50% 50%`. The horizontal centring is unchanged. This also centres it in short and narrow windows with no special case; the `max(24px, ...)` guard is dropped because a centred title can no longer run off the top by its own rule.

Nothing else changes: width (`--notes-title-width`), the glyph path, the two-layer dim, the fade, the box.

## Facts (verified 2026-11-15; if any is false, stop and report)

`css/utility-views.css` line 161 is exactly:
`  -webkit-mask-position:0 0, 50% max(24px, calc(50% - 64px - var(--notes-title-width) * 0.2326)); mask-position:0 0, 50% max(24px, calc(50% - 64px - var(--notes-title-width) * 0.2326));`

## Changes

### A. `css/utility-views.css`

Replace line 161 with:
`  -webkit-mask-position:0 0, 50% 50%; mask-position:0 0, 50% 50%;`

### B. Docs

- `docs/DESIGN_LANGUAGE.md`: in section 10 ("Dim with a cutout title"), the sentence that says the title "sits just above the empty box" becomes "is centred on the screen, in the same centre as the modal, behind it". In section 8, the "Notes title cutout" exception: replace "(700px, 24px above the empty box)" with "(700px, centred)".
- `docs/PROJECT_OVERVIEW.md`: replace "above where the box starts" by "centred behind the box" in the notes bullets of section 2 and section 3. In the section 8 "Notes box" row, replace "just above the box" by "dead centre behind the box, the same centre as the box", replace "The box is small and sits just below the title" if present by "The box sits in front of the title's middle", and replace "with a very short window the title stays at least 24px from the top" by "with a very short window the title stays centred". If one of these phrases is not found, report it and change nothing for it.

## Do NOT change

Anything else: the path, widths, dim levels, durations, the `.notes-box`, JS, `index.html`, other CSS and docs. No tests, no commits.

## Rules for Haiku

Allowed files: `css/utility-views.css`, `docs/DESIGN_LANGUAGE.md`, `docs/PROJECT_OVERVIEW.md`. Check the Fact first; stop and report if it is false. Use exact string replacement. Afterwards run `rg -n "mask-position|above the|just above|24px" css/utility-views.css docs/DESIGN_LANGUAGE.md docs/PROJECT_OVERVIEW.md | cut -c1-200` and report the output and every line changed.

## Hand test (user)

1. Hold the right button still over a white or light area: the NOTES cutout is exactly in the middle of the screen, horizontally and vertically, and the empty box sits in the middle of it, in front of the letters.
2. Type a long note: the box grows from the same centre and covers the title.
3. Resize the window to about 400 px wide and about 400 px high: the title stays centred and shrinks with the width.
4. Fade in and out, dim levels, dashed outline and everything else are as before.
