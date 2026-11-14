# Art Trainer — the ripple plays only when a prompt is completed

## Why (user)
The ripple should no longer play after every stroke. It plays only when a prompt is successfully done (completed).

## Facts (verified)
- `js/app/13-render-and-strokes.js` line 549, the last line of `finishStroke(clientX, clientY)`: `if (Number.isFinite(completedPracticeDistance) && completedPracticeDistance > 0 && typeof playStrokeRipple === 'function') playStrokeRipple(clientX, clientY);` — plays after every real stroke. Line 391 (`beginStroke`) calls `cancelStrokeRipple()`; keep it.
- `playStrokeRipple(clientX, clientY)` (`js/app/20-stroke-ripple.js` line 38) returns at once unless `practicePreferences.getStrokeRipple()` is true (the Settings checkbox, default off) and the coordinates are finite.
- A prompt is completed by `completeActivePrompt(detail)` in `js/app/06-prompt-lifecycle.js` (line 126). It is called from five places: `13-render-and-strokes.js` line 531 (lines, corners, arches; this runs INSIDE `finishStroke`, before line 549), `03-recognition-engine.js` lines 234 (3D forms, from a worker message), 284 (primitive), 288 (relationship) and 292 (composition), the last four after the worker/engine answers, a moment after the stroke ended. A successful completion reaches `promptSession.beginComplete()` (line 136) then sets up the 1100 ms hand-over. The function can also run in a "replay" mode (`replayedCompletion` true, after a restored pending terminal event); that must NOT play a ripple.
- So the release point of the completing stroke must be remembered, because the completion can arrive after `finishStroke` has ended.
- `js/app/10-data-settings.js` line 584: the checkbox label `'Ripple after each stroke'`. `docs/WORDING_GLOSSARY.md` line 28 names the setting.
- `docs/PROJECT_OVERVIEW.md` section 1 says "The stroke ripple is the same for every stroke and must not be tied to quality or progress." The user now wants the ripple tied to prompt completion, so that sentence must change (see below). It is a plain "a prompt was completed" moment, not a score.

## Changes

### 1. `js/app/13-render-and-strokes.js`
- Add a global next to the other stroke globals near the top of the file (or in `01-state.js` with the other state if that is where `isDrawing`-style globals live: use whichever file already declares globals like `currentStroke`, and say which): `let lastStrokeReleasePoint = null;`
- In `finishStroke`, right after the first guard (`if (!isDrawing || !currentStroke) return;`, line 448), add: `lastStrokeReleasePoint = (Number.isFinite(clientX) && Number.isFinite(clientY)) ? { x: clientX, y: clientY } : null;`
- Delete line 549 (the `playStrokeRipple(...)` call at the end of `finishStroke`). Change nothing else in that function.

### 2. `js/app/06-prompt-lifecycle.js` (`completeActivePrompt`)
Right after `if (!promptSession.beginComplete()) return false;` (line 136) add:
`if (!replayedCompletion && lastStrokeReleasePoint && typeof playStrokeRipple === 'function') playStrokeRipple(lastStrokeReleasePoint.x, lastStrokeReleasePoint.y);`
This plays the ripple from where the stroke that completed the prompt was released, once per completion. Skip, Stop and a replayed completion never play it. Do not change anything else in the function.

### 3. `js/app/20-stroke-ripple.js`
Only the header comment (lines 1–6): reword it to say the ripple plays when a prompt is completed, from the release point of the stroke that completed it; it is visual only, identical every time, and it never reads or changes stroke data, counts, statistics, recognition or the drawing, and does not depend on quality, length, shape, rule or score. The tuning constants and both functions stay exactly as they are. Do not rename `playStrokeRipple`, `cancelStrokeRipple` or the layer.

### 4. `js/app/10-data-settings.js` line 584
The label becomes `'Ripple when a prompt is completed'`. Nothing else (the setting, its storage field `strokeRipple` and its default off are unchanged; no rename of the field, to keep backups compatible). The section subtitle `Visual only` stays.

### 5. `docs/WORDING_GLOSSARY.md` line 28
Row becomes: "The soft ring that travels out when a prompt is completed | **Ripple** (setting: **Ripple when a prompt is completed**)".

### 6. `docs/PROJECT_OVERVIEW.md`
Run `grep -n "ripple\|Ripple" docs/PROJECT_OVERVIEW.md` and update every statement that is now wrong (known lines: 28, 79, 121, 154, 264, 281, 283, 383, 446, 497, 586). Required wording:
- Line 28 (section 1) becomes: "The stroke ripple plays once when a prompt is completed, and is the same every time. It is a plain 'a prompt was completed' moment and must not be tied to how well the stroke was drawn, a score, a streak or any other progress measure."
- Line 79 (Drawing → Stroke ripple bullet): the ripple now plays when a prompt is completed (from where the completing stroke was released), not after each stroke; remove "A dot or tap makes no ripple"; keep "a new stroke stops a running ripple", the ring description, "ignores the system reduced-motion setting on purpose" and "The only off switch is Settings → Canvas → Ripple when a prompt is completed (off by default)".
- Line 121 (hand-over on completion): the ripple "from the completing stroke" statement stays true; just make sure it reads correctly.
- Lines 154, 264, 281, 283, 586: use the new label / wording ("Ripple when a prompt is completed", "the ripple after a completed prompt"); the field name `strokeRipple`, `setStrokeRipple`, `getStrokeRipple` stay.
- Line 383 (flow A step 7): move the ripple out of "A stroke". Say instead (in flow B, step 5, Completion): `completeActivePrompt` calls `playStrokeRipple` from `lastStrokeReleasePoint` (the release point `finishStroke` stored for the latest stroke), not in a replayed completion; `beginStroke` cancels a running ripple. Remove the ripple step from flow A.
- Line 497 (hand-test row): complete a prompt: six soft rings travel out from where the completing stroke was released; ordinary strokes, Skip and Stop make no ripple; a new stroke stops a running ripple; the setting on/off (off on a fresh start, stays after reload); plays even with Windows animation effects off.
- Report every line you change.

## Do NOT change
The ripple's look, timing or constants; the `strokeRipple` storage field, validators or default (off); backups; any prompt logic other than the one added line; any other file. No tests, no commits.

## Rules for Haiku
Allowed files: `js/app/13-render-and-strokes.js`, `js/app/06-prompt-lifecycle.js`, `js/app/20-stroke-ripple.js`, `js/app/10-data-settings.js`, `js/app/01-state.js` (only if that is where the new global belongs), `docs/WORDING_GLOSSARY.md`, `docs/PROJECT_OVERVIEW.md`. `lastStrokeReleasePoint` must be declared in a script loaded before use (`01-state.js` is loaded first; `13` before `06` is not guaranteed, but the variable is only read when a completion runs, after load; if you declare it in `13`, check it is declared with `let` at top level, not inside a function). If the code does not match the Facts, stop and report. Run `node --check` on every changed JS file and report it, and `grep -n "playStrokeRipple" js/app/*.js` (expected: its definition, the new call in `06-prompt-lifecycle.js`, and nothing in `13-render-and-strokes.js`).

## Hand test (user)
1. Settings → Canvas → "Ripple when a prompt is completed" on. Draw ordinary strokes with no prompt, and during a prompt without completing it: no ripple.
2. Complete a line, corner, arch, a 2D shape and a 3D form: each time the ripple starts from where you lifted the completing stroke (for shapes and forms it may start a moment after you lift).
3. Skip and Stop: no ripple.
4. Setting off: never a ripple.
