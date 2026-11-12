# Art Trainer — corners get a start dot, and the stroke must begin there (plus prompt card button cleanup)

## Why (user)
Lines and arches show a start dot and only count when drawn from that dot. Corners should do the same: show a start dot and require the stroke to start there.

Also, in the same change, the active prompt card buttons are cleaned up (see change 3): remove Try again; Skip and Stop become icon buttons (skip-track icon, stop square); "Trace prompt" says just "Trace"; layout is Trace at the far left, Stop in the middle, Skip at the far right.

## Facts (verified)
- `js/practice/prompt-generator.js` `cornerTarget` (line 152): builds `a` (the far end of the first leg), `c` (the vertex, `{x:110,y:105}`) and `b` (the end of the second leg). The first leg runs from `a` to `c` in direction `orientation` (`theta`). It returns `reference.svg` = one `<path d="M a L c L b"/>`, `reference.contours = [{closed:false, points:[a,c,b]}]` and `instruction:'Draw this corner in one continuous stroke, starting at either end.'`.
- `directionTarget` (line 151) is the model to copy: its svg ends with `<circle cx=".." cy=".." r="4" fill="currentColor" stroke="none"/>` and its contours are `[{closed:false,points:[a,b]},{closed:false,marker:true,points:[a]}]`. The trace guide (`js/practice/trace-reference.js` line 59) and the preview (`PromptGeometry.svg`) already draw any contour with `marker:true` as a dot, so no change is needed there.
- `js/practice/attempt-evaluator.js`:
  - `bestLine` is direction-of-travel only (`angular(angle(first,last), orientation, 360)`), so lines already need the right start.
  - `bestCorner` (line 346) runs every stroke twice, `traversal` `'forward'` and `'reverse'` (`stroke.points.slice().reverse()`), so a corner drawn from either end is accepted today.
  - `cornerCorrespondence` (line 257) compares the first leg direction `inAngle` with the target `orientationDeg` using period 180: `angular(inAngle, Number(target.match?.orientationDeg) || 0, 180)` (line 295). The period 180 exists only because of the reverse traversal.
  - `bestCorner` line 350 finds the reference polyline with `.find(contour => !contour.marker)`, so an added marker contour does not disturb the traced-placement check.
- Nothing else reads `traversal` (grep: only the evaluator).
- `orientationDeg` already covers 0–360 (bins of 15° in the descriptor), so descriptors, history, learning and statistics need no change.

## Design
- The corner preview and trace guide show a dot at `a`, the free end of the FIRST leg (the one that ends at the vertex going in direction `orientation`).
- A corner counts only when the stroke starts at the dot end and goes through the vertex to the other end. This is implemented as a direction-of-travel check, exactly like lines: only the stroke as drawn is evaluated, and its first-leg direction must match `orientationDeg` over a full 360°. A stroke drawn from the other end has a first leg turned by the corner angle (or reversed), so it fails the orientation gate. No feedback is shown, the same as for a wrong-way line or arch (no failure message; it just does not complete).
- Known tolerance, accepted: for very sharp corners (target angle 15° or less) the wrong end is within the 15° orientation tolerance, so it can still pass. Do not add anything for this.
- Traced mode (`fixed-screen`) already compares the stroke's first point with the first reference point, so it stays consistent.

## Changes

### 1. `js/practice/prompt-generator.js` (`cornerTarget` only, line 152)
- Add a marker to the SVG, same format as `directionTarget`: after the `<path .../>` in the `svgWrap(...)` string add `<circle cx="${a.x.toFixed(2)}" cy="${a.y.toFixed(2)}" r="4" fill="currentColor" stroke="none"/>`.
- Change `contours` to `[{closed:false,points:[a,c,b]},{closed:false,marker:true,points:[{x:a.x,y:a.y}]}]`.
- Change `instruction` to `'Draw this corner in one continuous stroke from the dot'`.
- Nothing else in the function (no change to `match`, bins, ranges or random draws, so the same seeds make the same corners).

### 2. `js/practice/attempt-evaluator.js` (corner code only)
- `bestCorner`: stop trying the reverse traversal. Replace the `for (const traversal of ['forward', 'reverse'])` loop by a single call with `stroke.points` and `traversal` `'forward'` (keep the `traversal` field in the result so the rest of the code that reads it keeps working; the value is always `'forward'`). Keep the `bestMeasured` selection.
- `cornerCorrespondence` line 295: change the orientation period from 180 to 360: `const orientationError = angular(inAngle, Number(target.match?.orientationDeg) || 0, 360);`
- Add a gate so the failure is named: in the reason codes, when `orientationGate` fails, push `'corner-orientation'` as it does now (do not add a new reason code and do not add new gates). The existing `corner-orientation` code now also covers a wrong start.
- Nothing else in `attempt-evaluator.js` changes (lines, arches, shapes and the other corner gates stay as they are).

### 3. Prompt card buttons

Facts (verified): `index.html` lines 95–100, `<div class="prompt-actions">` holds, in this order, `#prompt-trace-toggle` (text "Trace prompt", `aria-label="Trace prompt. The guide stays fixed on screen while the canvas moves"`, class `prompt-secondary-button prompt-trace-toggle`), `#prompt-try-again` ("Try again"), `#prompt-skip` ("Skip"), `#prompt-stop` ("Stop"), all `prompt-secondary-button`. `css/prompt-card.css`: `.prompt-secondary-button` (line 39, `min-height:28px; padding:4px 11px; font-size:10px; opacity:.65`), `.prompt-trace-toggle { margin-right:auto; white-space:nowrap; }` (line 49), `.prompt-actions { display:flex; align-items:center; justify-content:flex-end; gap:6px; }` (line 56). `js/app/06-prompt-lifecycle.js`: `function tryAgainActivePrompt` (line 192) and its listener `document.getElementById('prompt-try-again')?.addEventListener('click',tryAgainActivePrompt);` (line 255); Skip and Stop listeners (256–257) stay. `js/app/05-prompt-card.js` line 318: `for (const id of ['prompt-try-again', 'prompt-skip']) { ... b.disabled = acknowledging; }`. The app's existing icons are inline 24×24 SVGs with `stroke="currentColor"` and `aria-hidden="true"` (see the `hud-utility-button` buttons in `index.html`).

Changes:
- `index.html`:
  - Delete the `#prompt-try-again` button line.
  - `#prompt-trace-toggle`: change only the visible text from `Trace prompt` to `Trace`. Keep its id, classes, `aria-pressed` and the full `aria-label` exactly as they are.
  - `#prompt-skip`: replace the text with a skip-track icon and add `aria-label="Skip prompt" title="Skip"`. Add the class `prompt-icon-button` to it. Icon (a triangle pointing right with a bar after it, like "next track"): `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 5.5 16 12 6 18.5z"/><path d="M19 5.5v13" fill="none"/></svg>`.
  - `#prompt-stop`: replace the text with a stop icon (a square) and add `aria-label="Stop prompt" title="Stop"` and the class `prompt-icon-button`. Icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>`.
  - New order inside `.prompt-actions`: Trace, Stop, Skip.
- `css/prompt-card.css`:
  - `.prompt-actions`: change to `display:grid; grid-template-columns:1fr auto 1fr; align-items:center; gap:6px;` (so Trace sits at the far left, Stop is exactly in the middle, Skip at the far right).
  - `.prompt-trace-toggle`: remove `margin-right:auto;` and add `justify-self:start;` (keep `white-space:nowrap`).
  - Add: `#prompt-stop { justify-self:center; }` and `#prompt-skip { justify-self:end; }`.
  - Add: `.prompt-icon-button { display:inline-flex; align-items:center; justify-content:center; min-width:34px; padding:4px 9px; }` and `.prompt-icon-button svg { display:block; }`. Keep the existing hover / disabled rules (they apply through `.prompt-secondary-button`).
- `js/app/06-prompt-lifecycle.js`: delete `function tryAgainActivePrompt` (whole function) and its `addEventListener` line. Nothing else in the file changes. Do NOT delete or edit any `promptSession` method (`beginAttempt`, `recordFinalizedAttempt`) or any data/statistics code.
- `js/app/05-prompt-card.js` line 318: change the id list to `['prompt-skip']` (Skip stays disabled while acknowledging; Stop stays enabled as today).
- Before finishing, run `grep -rn "prompt-try-again\|tryAgainActivePrompt\|prompt-attempt-note\|Try again" index.html css js` and report every hit. Anything left that only existed for the Try again button (the `prompt-attempt-note` lookup was already inside the deleted function) must be gone; anything else, leave it and report it.

### 4. Docs
- `docs/PROJECT_OVERVIEW.md` buttons (also run `grep -n "Try again\|Trace prompt\|Skip\|Stop" docs/PROJECT_OVERVIEW.md` and fix every statement that is now wrong, reporting each edit):
  - The **Buttons** list (about lines 109–113): remove the **Try again** line; the Trace button is labelled **Trace** (id `#prompt-trace-toggle`); **Skip** is an icon button (skip-track icon, far right, `#prompt-skip`, tooltip "Skip") and **Stop** an icon button (square icon, in the middle, `#prompt-stop`, tooltip "Stop"). Layout: Trace far left, Stop middle, Skip far right.
  - About line 391 (the numbered flow): remove the "Try again" sentence.
  - About line 492 (hand-test row): remove "Try again;" and also replace the stale "(the card shows Completed and the next prompt starts)" by "(the preview slides out and the next one slides in)".
- `docs/PROJECT_OVERVIEW.md` corner start dot: find where the prompt card / line / arch targets are described (`grep -n -i "arch\|Draw this\|marker\|completed" docs/PROJECT_OVERVIEW.md`) and add one sentence at the best fitting place: lines, arches and corners show a start dot, and the stroke must begin at the dot (a stroke drawn from the other end does not complete the prompt and shows no message). If the file already says corners can be drawn from either end, fix it. Add one hand-test row (see below) to the hand-test table (the table with the "Stroke ripple" row).
- `docs/WORDING_GLOSSARY.md`: only if it mentions the corner instruction text; otherwise change nothing and say so.

## Do NOT change
`js/practice/trace-reference.js`, `js/practice/prompt-geometry.js`, `js/practice/prompt-matcher.js`, the descriptor / learning / diversity code, `promptSession` and statistics (the skipped / stopped counts stay), the ripple, the prompt card animation, the Start practice and category chips, Skip / Stop behaviour (only their look and position change), or any other file or rule. No tests, no commits.

## Rules for Haiku
Allowed files: `js/practice/prompt-generator.js`, `js/practice/attempt-evaluator.js`, `index.html`, `css/prompt-card.css`, `js/app/05-prompt-card.js`, `js/app/06-prompt-lifecycle.js`, `docs/PROJECT_OVERVIEW.md`, `docs/WORDING_GLOSSARY.md`. Run `node --check` on all four JS files. If the code does not match the Facts, stop and report instead of guessing. Report the `node --check` results. Also report: (a) `grep -rn "either end" js docs/PROJECT_OVERVIEW.md` (should find nothing in the files you may touch afterwards), (b) whether any active prompt is saved and restored from storage (`grep -rn "reference" js/app/06-prompt-lifecycle.js js/practice/*.js | grep -i "storage\|restore"`) — report only, do not change anything for it.

## Hand test (user)
1. Corner category (or Mixed): the corner preview shows a dot at one end of the corner, like lines and arches. Tracing on: the same dot appears in the trace guide.
2. Draw the corner starting at the dot, through the corner, to the other end: it completes.
3. Draw the same corner starting from the other end: it does not complete (no message), same as a line drawn the wrong way.
4. Tracing on, starting at the dot and following the guide: completes. Starting at the other end: does not.
5. Lines, arches, shapes and 3D forms behave as before.
6. Active prompt card: no Try again button. Left to right: **Trace** (text), a square Stop icon in the exact middle, a skip-track Skip icon at the far right. Hovering Stop / Skip shows a tooltip.
7. Trace still toggles the guide (pressed look kept). Skip records a skip and starts the next prompt, as before; it is greyed out for the moment of the slide-out after a completion. Stop ends the prompt, as before.
