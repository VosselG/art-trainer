# Art Trainer — replace the "Completed - <Category> <n>" text with a slide-and-fade hand-over of the prompt preview

## Why (user)
After every completed prompt the card shows "Completed - Line 534534" over the preview. It is jarring. Remove it. Instead the finished preview fades out while moving to the right (from where it sits), then the next preview fades in while moving to the right from the left side into its resting place. Smooth ease-out (quint) movement. Timing: leave 1 s, gap 0.1 s, arrive 1 s.

Philosophy (docs/PROJECT_OVERVIEW.md section 1) still holds: the hand-over is identical every time, never a success/score signal. The completed tally in the idle card, history and stats are untouched.

## Current facts (verified)
- `index.html` lines 92–96: `.prompt-reference-frame` holds `#prompt-reference` (the preview SVG), `#prompt-approximation` and `#prompt-complete-text` (hidden by default).
- `js/app/05-prompt-card.js` `renderPromptCard` (line 275): `acknowledging = snap.state === 'completing' && !!promptCompletionAck`; the active block stays visible while acknowledging; the title and preview use `promptCompletionAck.target` while acknowledging; line 305–309 fill and show `#prompt-complete-text`, toggle class `is-completing` on `.prompt-reference-frame`, and the Try again / Skip buttons are disabled while acknowledging. `renderTraceReference(snap)` is called at the end.
- `js/app/06-prompt-lifecycle.js` `completeActivePrompt` (line 126): `promptCompletionAck = {...}`, `renderPromptCard()`, then after `completionDelayMs` (line 137: 1000 ms when the guide is showing, else 550) `activateGeneratedPrompt(true)` starts the next prompt. `PROMPT_COMPLETION_FADE_DELAY_MS = 1000` (line 124).
- `css/prompt-card.css` lines 53–56: `.prompt-complete-text`, `.prompt-reference-frame.is-completing .prompt-reference { opacity:.22 }` and `.prompt-reference-frame.is-completing .prompt-approximation { visibility:hidden }`. `.prompt-card` has `overflow:auto`.
- `css/base-and-toolbar.css`: the trace guide layer has `transition: opacity 350ms ease` and the classes `trace-fade-out` / `trace-fade-in-start` (the guide already fades out when a prompt is completed and fades in with the next one).
- The ripple, tracing, Skip, Stop, Try again, first Start and the settings are not part of this change.

## Design
Timeline after a prompt is completed (identical for every completion):
- 0 ms: the frame (preview + its % readout) gets class `is-leaving`: over 1000 ms it goes to opacity 0 and moves 80 px to the right, ease-out quint (`cubic-bezier(0.22, 1, 0.36, 1)`). The old title stays as it is until the swap. The % readout is hidden at once (as `is-completing` does today) so it does not show a dash while sliding away. The Try again and Skip buttons stay disabled during this time (as today).
- 0–1000 ms: leaving. 1000–1100 ms: nothing visible in the frame (the 0.1 s gap).
- 1100 ms: the next prompt starts (`activateGeneratedPrompt(true)`); the title changes; the frame starts at opacity 0, 80 px to the LEFT of its resting place, and over 1000 ms goes to opacity 1 and its resting place, same easing.
- The trace guide fades in step with the card (see change 5): out over 1000 ms from the completion, in over 1000 ms when the next prompt starts. The guide does not move.
- The delay before the next prompt starts is now 1100 ms for every completion, with tracing on or off (the old 550 ms is gone).

The animation is plain CSS transitions toggled by classes (like the guide fade). The system "reduce motion" setting is ignored on purpose, as for the other animations. Do not add a reduced-motion check.

## Changes

### 1. `index.html`
Delete the line `<div id="prompt-complete-text" class="prompt-complete-text" hidden></div>` (line 95). Change nothing else.

### 2. `css/prompt-card.css`
- Delete the rules for `.prompt-complete-text` and `.prompt-complete-text[hidden]` (lines 53–54) and the two `.prompt-reference-frame.is-completing …` rules (lines 55–56).
- Add `overflow-x: hidden;` to `.prompt-card` (so the preview slides out of the card's edge without a scrollbar).
- Change the `.prompt-reference-frame` rule to also contain a custom property and the transition (keep its existing declarations):
  `--prompt-slide-distance: 80px; transition: opacity 1000ms cubic-bezier(0.22, 1, 0.36, 1), transform 1000ms cubic-bezier(0.22, 1, 0.36, 1);`
- Add after it:
  ```
  .prompt-reference-frame.is-leaving { opacity: 0; transform: translateX(var(--prompt-slide-distance)); }
  .prompt-reference-frame.is-leaving .prompt-approximation { visibility: hidden; }
  .prompt-reference-frame.is-entering-start { opacity: 0; transform: translateX(calc(-1 * var(--prompt-slide-distance))); transition: none; }
  ```
- Add a one-line comment above them: the 1000 ms here and `PROMPT_COMPLETION_DELAY_MS` in `js/app/06-prompt-lifecycle.js` (1000 ms leave + 100 ms gap) go together.

### 3. `js/app/05-prompt-card.js` (`renderPromptCard` only, plus the labels constant)
- Delete the `completeText` lines (`const completeText=...`, the `if(completeText&&acknowledging){...}` line and the `if (completeText) completeText.hidden = !acknowledging;` line).
- Replace the `is-completing` toggle by this logic, right where the `frame` is found:
  - If `acknowledging`: `frame.classList.remove('is-entering-start'); frame.classList.add('is-leaving');`
  - Else if `snap.state === 'active'` and `frame.classList.contains('is-leaving')` (the hand-over to the next prompt): `frame.classList.add('is-entering-start'); frame.classList.remove('is-leaving'); void frame.offsetWidth; frame.classList.remove('is-entering-start');`
  - Else: `frame.classList.remove('is-leaving', 'is-entering-start');` (idle, Stop and everything else are instant and reset the classes).
- Keep the Try again / Skip `disabled` line as it is.
- `PROMPT_CATEGORY_LABELS` (line 270): `grep -rn PROMPT_CATEGORY_LABELS js` — if it is no longer used anywhere after the edit, delete the constant; if it is used elsewhere, leave it. Report which. Do not touch `promptCategoryCounts` (the chips use it).

### 4. `js/app/06-prompt-lifecycle.js`
- Replace line 124 `const PROMPT_COMPLETION_FADE_DELAY_MS = 1000;` with `const PROMPT_COMPLETION_DELAY_MS = 1100; // 1000 ms leave + 100 ms gap; keep in step with css/prompt-card.css`.
- Line 137 becomes `const completionDelayMs = PROMPT_COMPLETION_DELAY_MS;` (or use the constant directly in the two places that use `completionDelayMs`; keep it simple). Delete any other use of the old constant name after `grep -rn PROMPT_COMPLETION_FADE_DELAY_MS js docs`; report what you found.
- Nothing else in this file changes (the pause/resume code in `js/app/10-data-settings.js` reuses `promptCompletionDueAt`, so it keeps working).

### 5. `css/base-and-toolbar.css`
In the `#trace-reference-layer` rule change `transition: opacity 350ms ease;` to `transition: opacity 1000ms cubic-bezier(0.22, 1, 0.36, 1);` so the guide fades out and in in step with the card. Nothing else in the file changes.

### 6. Docs: `docs/PROJECT_OVERVIEW.md` (and `docs/WORDING_GLOSSARY.md` only if it mentions it)
Run `grep -n "Completed -\|prompt-complete-text\|is-completing\|550\|1000 ms\|PROMPT_COMPLETION_FADE_DELAY_MS\|350 ms\|fades out\|completing" docs/PROJECT_OVERVIEW.md docs/WORDING_GLOSSARY.md` and update every statement that is now wrong, report each edit:
- No "Completed - <Category> <n>" message any more; say instead: when a prompt is completed the preview slides 80 px right while fading out (1 s), a 0.1 s gap, then the next preview slides in from the left while fading in (1 s); ease-out quint; identical every time.
- The card waits 1100 ms (`PROMPT_COMPLETION_DELAY_MS`) before the next prompt starts, with tracing on or off.
- The trace guide fades out over 1 s and in over 1 s in step with the card (350 ms becomes 1000 ms).
- Hand-test rows: replace the old completion/fade rows' expectations accordingly. Mention that the completed tally still shows in the idle card and the history.
Do not remove the stroke ripple text.

## Do NOT change
Any other file or rule. Do not touch the ripple, prompt generation, statistics, the completed tally, Skip / Stop / Try again behaviour, or add a reduced-motion check. No tests, no commits.

## Rules for Haiku
Allowed files: `index.html`, `css/prompt-card.css`, `css/base-and-toolbar.css`, `js/app/05-prompt-card.js`, `js/app/06-prompt-lifecycle.js`, `docs/PROJECT_OVERVIEW.md`, `docs/WORDING_GLOSSARY.md`. If the code does not match "Current facts", stop and report instead of guessing. Run `node --check` on the two JS files and report it. After the edits `grep -rn "prompt-complete-text\|is-completing\|completeText" index.html css js` must find nothing; report that.

## Hand test (user)
1. Complete a prompt (tracing off): no "Completed …" text. The preview slides right and fades out over about a second, a beat of empty space, then the next preview slides in from the left and fades in over about a second, settling at its normal place. The title changes at the swap.
2. Tracing on: the guide fades out and in together with the card (about a second each), and does not move.
3. Skip, Stop, Try again and the first Start stay instant. Stop during the slide-out clears the card at once.
4. The completed count on the idle card and in history still counts every completion.
5. Tune: the slide distance is `--prompt-slide-distance` in `css/prompt-card.css`; the durations are the three `1000ms` in `css/prompt-card.css` and `css/base-and-toolbar.css` plus `PROMPT_COMPLETION_DELAY_MS`.
