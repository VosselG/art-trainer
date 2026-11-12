# Art Trainer — the ripple and the guide fade must not depend on the system "reduce motion" setting

## Why (user)
The owner keeps Windows "Animation effects" off, which makes the browser report `prefers-reduced-motion: reduce`. The app currently skips the stroke ripple and the guide fade-out/fade-in in that case, so the owner sees neither. Decision: the app ignores the system setting for these two effects. The ripple already has its own off switch (Settings → Canvas → Ripple after each stroke).

## Changes

### 1. `js/app/05-prompt-card.js`
- Delete the helper `function prefersReducedMotion(){...}` (line 207). Keep `traceGuideShowing` right below it.
- In `renderTraceReference`:
  - Line 214: remove `&&!prefersReducedMotion()` from the condition (it becomes `if(snapshot.state==='completing'&&promptCompletionAck&&traceGuideShowing()){...}`).
  - Line 221: `const fadeIn=layer.classList.contains('trace-fade-out');` (remove `&&!prefersReducedMotion()`).
- Nothing else in the file changes.

### 2. `js/app/06-prompt-lifecycle.js`
Line 137: `const completionDelayMs = (typeof traceGuideShowing === 'function' && traceGuideShowing()) ? PROMPT_COMPLETION_FADE_DELAY_MS : 550;` (remove `&& !prefersReducedMotion()`).

### 3. `js/app/20-stroke-ripple.js`
Delete the line `if (prefersReducedMotion()) return;` (line 29). Nothing else changes.

### 4. `css/base-and-toolbar.css`
Delete line 60: `@media (prefers-reduced-motion: reduce) { #trace-reference-layer { transition: none; } }`. Leave the two `prefers-reduced-motion` rules in `css/prompt-card.css` and `css/stats-drawer.css` alone (they are about other things).

### 5. `docs/PROJECT_OVERVIEW.md`
- Line 77 (stroke ripple bullet): remove ", and it is skipped when the system asks for reduced motion" and say instead that it ignores the system reduced-motion setting on purpose and that the Settings checkbox is its only off switch.
- Line 114: delete the bullet about the helper `prefersReducedMotion()` (the helper no longer exists).
- Line 122 (fade on completion): replace "With tracing off or reduced motion on, nothing fades" with "With tracing off, nothing fades"; add one sentence that the fade ignores the system reduced-motion setting on purpose.
- Line 392: replace "when the trace guide is showing and motion is allowed" with "when the trace guide is showing".
- Line 496 (hand-test row): remove "with reduced motion on there is no ripple" and replace with "it plays even when Windows animation effects are off".
- Line 497 (hand-test row): replace "with tracing off or reduced motion on, the old short delay and no fades" with "with tracing off, the old short delay and no fades; it works even when Windows animation effects are off".
Then search the file for `reduced`, `motion allowed` and `prefersReducedMotion`, fix anything left, and report each edit.

## Do NOT change
`index.html`, `13-render-and-strokes.js`, the preferences code, the ripple maths, the fade timings, the other two CSS files, `docs/WORDING_GLOSSARY.md`. No tests, no commits.

## Rules for Haiku
Allowed files: `js/app/05-prompt-card.js`, `js/app/06-prompt-lifecycle.js`, `js/app/20-stroke-ripple.js`, `css/base-and-toolbar.css`, `docs/PROJECT_OVERVIEW.md`. If the lines do not match the plan, stop and report instead of guessing. After the edits, `grep -rn prefersReducedMotion js css` must find nothing; report that, and run `node --check` on the three JS files and report it.

## Hand test (user)
1. Windows Animation effects OFF, hard refresh (Ctrl+Shift+R): draw a stroke and lift: the ripple plays.
2. Tracing on: complete a prompt: the guide fades out, then the next guide fades in about a second later.
3. Settings → Canvas → Ripple after each stroke unchecked: no ripple. The guide fade still happens.
4. Skip, Stop, Try again and tracing off behave as before (instant, 550 ms).
