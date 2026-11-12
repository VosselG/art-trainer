# Art Trainer — remove the border from the prompt preview square

## Why (user)
Remove the border around the prompt preview square on the prompt card.

## Fact (verified)
`css/prompt-card.css` line 41, rule `.prompt-reference`: `display:grid; place-items:center; width:100%; aspect-ratio:11/9; border:1px solid rgba(255,255,255,.055); border-radius:8px; background:rgba(255,255,255,.025); overflow:hidden; box-sizing:border-box;`. The box uses `box-sizing:border-box`, so removing the border does not change its size or the card layout.

## Change (only `css/prompt-card.css`)
In the `.prompt-reference` rule, remove `border:1px solid rgba(255,255,255,.055);`. Keep everything else in the rule exactly as it is (the rounded corners, the faint background tint and `overflow:hidden` stay, so the preview is still a soft square, just without the outline).

`docs/PROJECT_OVERVIEW.md`: `grep -n "border" docs/PROJECT_OVERVIEW.md` near the prompt card / preview text; only if it says the preview has a border, fix that sentence and report it. Otherwise change nothing and say so.

## Do NOT change
Any other rule or file. No tests, no commits.

## Rules for Haiku
Allowed files: `css/prompt-card.css`, `docs/PROJECT_OVERVIEW.md`. If the line does not match, stop and report.

## Hand test (user)
Start a prompt: the preview square has no outline; the soft background and rounded corners remain; the card layout does not shift; the slide-and-fade hand-over still works.
