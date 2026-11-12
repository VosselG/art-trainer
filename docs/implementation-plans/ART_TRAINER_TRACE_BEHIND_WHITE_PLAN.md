# Art Trainer — trace guide behind the strokes: match the brightness of the in-front guide

## Why (user)
At the same opacity (default 15%) the guide looks noticeably darker when it is behind the strokes than when it is in front. The behind guide must look the same as the in-front one at the same opacity setting.

## Cause (verified)
- In front: the layer is white with `mix-blend-mode: difference` over the black canvas, so the result is plain white at the chosen opacity.
- Behind: the layer is `#9db4d6` with normal blending over the black background. A colour dimmer than white at the same opacity is darker.
- Fix: make the behind colour plain white. White at X% over black is pixel-identical to the in-front result. The blue-grey tint is dropped (the owner accepted this trade-off; the goal is identical brightness).

## Change (one line plus a comment)

### 1. `css/base-and-toolbar.css`
- Line 42 comment: replace "in a plain muted colour" with "in plain white (the same brightness as the in-front guide at the same opacity)". Keep the rest of the comment.
- Line 49 (rule `#trace-reference-layer`): `color: #9db4d6;` becomes `color: #ffffff;`.
- Change nothing else in the file. The `.trace-in-front` rule keeps its own `color: #ffffff` and the difference blend.

### 2. `docs/PROJECT_OVERVIEW.md`
- Line ~118: replace "in a plain muted colour" with "in plain white (the same brightness as the in-front guide at the same opacity)". Keep the rest of the sentence.
- Search the file for `muted`, `blue`, `9db4d6` and `colour` near the trace section and fix any other statement about the behind-guide colour. Report each edit, or say none were found.

## Do NOT change
Any JS file, `index.html`, the opacity logic, the in-front rule, the fades, the ripple. No tests, no commits.

## Rules for Haiku
Allowed files: `css/base-and-toolbar.css`, `docs/PROJECT_OVERVIEW.md`. If the lines do not match the plan, stop and report instead of guessing.

## Hand test (user)
1. Tracing on, Guide in front of strokes OFF: start a prompt, note how bright the guide is at 15%.
2. Turn Guide in front of strokes ON: the guide has the same brightness (the only difference is that strokes now invert it where they overlap). Turn it off again: same brightness as before.
3. Try 5%, 15% and 50% on the opacity slider in both modes: the guide looks the same brightness in both.
4. Behind mode: a white stroke over the guide covers it fully, and the guide is white, not blue-grey. Note whether the guide and your own strokes are hard to tell apart where they sit side by side; if so, tell me and we lower the default opacity or tint it slightly.
5. The completion fade and the stroke ripple still look as before.
