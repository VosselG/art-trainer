# Art Trainer — stroke ripple, and a soft hand-over between trace guides (attention back to the drawn strokes)

This plan has two parts that work together:
- **Part A: the stroke ripple** (sections "Design" and "Changes 1–6" below).
- **Part B: the guide fades out when a prompt is completed, and the next guide fades in** (section "Part B" below). The ripple fills the pause between the two.

## Why (user)
The owner wants the user's attention drawn to the white strokes they have made, not to a guide or the interface. After each stroke is released, a single gentle ripple travels outward from the release point. Where the ring passes, the strokes dip briefly in brightness and come back, and the whole effect fades out slowly. This is trial one of three: "after every stroke" now; later maybe "on demand" or "after a pause" if this one is not good. So keep the trigger in ONE small, easy-to-change place.

Hard rules (docs/PROJECT_OVERVIEW.md section 1): the ripple is the same for every stroke. It must never depend on stroke quality, length, shape, recognition result, prompt, rule or count. It is visual only: it never reads or changes stroke data, counts, statistics, recognition or the drawing. No sounds, no scores.

## Design (decided)
- One new fixed overlay `div` above the canvas and below the input surface. It holds a soft ring made with a CSS `radial-gradient` in the page background colour (`var(--bg-color)`), so wherever the ring passes it dims the strokes underneath toward the background, and the black background itself does not change. No stroke is redrawn and the canvas is never touched.
- The ring starts at the screen position where the pointer was released (`clientX`, `clientY` passed to `finishStroke`), grows outward with an ease-out curve until it passes the farthest viewport corner, and its overall strength fades out over the duration (slow fade, with a very short fade-in so it does not pop).
- Gentle by default: duration 1100 ms, peak opacity 0.35, band 80 CSS px. These are three named constants at the top of the new file so they are easy to tune.
- Skipped entirely when the system asks for reduced motion (`window.matchMedia('(prefers-reduced-motion: reduce)').matches`).
- Starting a new stroke cancels any running ripple at once. A stroke that moved no distance (a dot or accidental touch, `completedPracticeDistance` not > 0 in `finishStroke`) does not trigger it.
- A Settings checkbox **Ripple after each stroke** turns it off. Default ON. Stored in the practice-preferences record so Export all / Import all carry it.

## Changes

### 1. `index.html`
Add one line directly after `<canvas id="infinite-canvas"></canvas>` (line 20) and before `<div id="canvas-input-surface" ...>`:

    <div id="stroke-ripple-layer" aria-hidden="true"></div>

Add the script tag after `19-rules-notes.js` (last app script):

    <script src="js/app/20-stroke-ripple.js"></script>

Keep the indentation of the neighbouring lines.

### 2. `css/base-and-toolbar.css`
After the `#canvas-input-surface { ... }` rule add:

    /* Stroke ripple: a gentle ring of dimming that travels out from where a stroke was released. Visual only; above the canvas, never receives input. */
    #stroke-ripple-layer {
      position: fixed;
      inset: 0;
      z-index: 2;
      pointer-events: none;
      opacity: 0;
    }

(The element comes after the canvas in the page, so at the same `z-index: 2` it paints above the canvas. The input surface stays at 3.)

### 3. New file `js/app/20-stroke-ripple.js`
Classic script, global scope, no modules. Before writing, grep the other app scripts to make sure none of these global names already exist. Content:

- A comment header saying what it is and that it is visual only and identical for every stroke.
- Constants `STROKE_RIPPLE_MS = 1100`, `STROKE_RIPPLE_PEAK_OPACITY = 0.35`, `STROKE_RIPPLE_BAND_CSS_PX = 80`, `STROKE_RIPPLE_FADE_IN = 0.1` (fraction of the duration).
- `const strokeRippleLayer = document.getElementById('stroke-ripple-layer');` and `let strokeRippleFrame = null;`.
- `function cancelStrokeRipple()`: cancel the animation frame if any, set `strokeRippleFrame = null`, set the layer's `opacity` to `'0'` and clear its `background`. Safe to call when nothing runs, and safe if the layer is missing.
- `function playStrokeRipple(clientX, clientY)`:
  - return if the layer is missing, if `practicePreferences` is missing or `practicePreferences.getStrokeRipple()` is false, if the coordinates are not finite, or if `prefersReducedMotion()` is true (that helper is defined in `js/app/05-prompt-card.js`, see Part B; it is only called at run time, after all scripts have loaded);
  - call `cancelStrokeRipple()` first;
  - `maxRadius` = distance from the point to the farthest of the four viewport corners (`window.innerWidth`, `window.innerHeight`) plus the band;
  - start time from `performance.now()`; each animation frame: `t = min(1, elapsed / STROKE_RIPPLE_MS)`; `radius = maxRadius * (1 - (1 - t) ** 3)` (ease-out); strength `= STROKE_RIPPLE_PEAK_OPACITY * (1 - t) * (1 - t) * Math.min(1, t / STROKE_RIPPLE_FADE_IN)`; set `layer.style.opacity` to the strength and `layer.style.background` to `radial-gradient(circle at ${x}px ${y}px, transparent ${inner}px, var(--bg-color) ${radius}px, transparent ${outer}px)` where `inner = Math.max(0, radius - band)` and `outer = radius + band * 0.5`; when `t >= 1` call `cancelStrokeRipple()` instead of scheduling another frame.
- Nothing else. No event listeners. No access to `strokes`, the stores, the canvas context or the prompt session.

### 4. `js/app/13-render-and-strokes.js` (two tiny edits)
- In `beginStroke`, right after `isDrawing = true;`, add: `if (typeof cancelStrokeRipple === 'function') cancelStrokeRipple();`
- In `finishStroke`, as the LAST line of the function after `scheduleAutosaveAfterCompletedStroke();`, add:
  `if (Number.isFinite(completedPracticeDistance) && completedPracticeDistance > 0 && typeof playStrokeRipple === 'function') playStrokeRipple(clientX, clientY);`
  (`completedPracticeDistance` is a `const` declared earlier in `finishStroke`; confirm it is in scope at that point. `playStrokeRipple` itself rejects non-finite coordinates.)
No other change in this file.

### 5. `js/practice/practice-preferences.js`
- `DEFAULTS` gets a top-level `strokeRipple: true` (next to `includeDrawingInBackup`).
- `validate`: `strokeRipple` is OPTIONAL so old saves and old backups load. If `value.strokeRipple !== undefined && typeof value.strokeRipple !== 'boolean'` return `null`. Put `strokeRipple: value.strokeRipple !== false` in the returned cleaned object.
- In `create`, add and export:
  - `setStrokeRipple(enabled)`: return false unless `typeof enabled === 'boolean'`; `const checked = validate({ ...data, strokeRipple: enabled }); if (!checked) return false; data = checked; dirty = true; queue(); return true;` (same pattern as `setTrace`).
  - `getStrokeRipple()`: `return data.strokeRipple !== false;` (a cheap read, so each stroke does not clone the whole record).
- `resetTracePreferences` stays as it is (only resets `trace`), so it does not touch this setting. Check that `commitRules`, `commitInsights`, `setTrace` and `replaceValidated` still carry `strokeRipple` along (they spread `data` or use the validated object) and report it.
- Backup code (`telemetry-codecs.js`, `data-backup.js`) is NOT edited. Confirm again that preferences go through `PracticePreferences.validate` so the field comes out in the cleaned copy.

### 6. `js/app/10-data-settings.js`
In `renderSettingsView`, directly after the Tracing section is appended (`container.appendChild(section);` that follows the `appendResetRow(section, 'Reset tracing preferences', ...)` call) and before `section = createStatsSection('Adaptive practice', ...)`, add a new section:

- `section = createStatsSection('Canvas', 'Visual only');`
- One checkbox row built exactly like the existing tracing checkboxes (`label.settings-option-row`, `input.settings-option-checkbox`), `checked` from `practicePreferences ? practicePreferences.getStrokeRipple() : true`, label text `Ripple after each stroke`. On `change`: `if (practicePreferences) practicePreferences.setStrokeRipple(!!toggle.checked);` then `statsDrawerState.backupMessage = 'Canvas preference updated. Storage status is shown above.';` and `renderStatsDrawer();` (same pattern as the tracing checkboxes).
- `container.appendChild(section);`

### 7. Docs
`docs/PROJECT_OVERVIEW.md` (update only what this change makes wrong or incomplete; report each edit):
- Feature tour (drawing and navigation area): add a bullet describing the **stroke ripple** (what it does, that it is identical for every stroke, visual only, skipped with reduced motion, new stroke cancels it, Settings → Canvas → Ripple after each stroke, default on).
- Section 2 screen map / layer notes if the canvas layers are described: mention the ripple layer between the canvas and the input surface. If layers are not described, skip.
- Settings description: add the new **Canvas** section.
- Record shape (`art-trainer-practice-preferences`): add `strokeRipple: true` with the note that it is optional on load and old saves load as on. Add `setStrokeRipple` and `getStrokeRipple` to the methods list. State that no reset row changes it.
- Architecture / `js/app/` list: "19 plain scripts" becomes 20 (fix every place that says 19 or lists the app scripts, including the folder map) and add the line `20-stroke-ripple.js` — the stroke ripple. Section 6, flow 1 (a stroke): add the final step (`finishStroke` calls `playStrokeRipple` for a real stroke; `beginStroke` cancels it).
- Section 7 or 8: add a hand-test row "Stroke ripple (`20-stroke-ripple.js`, Settings → Canvas)".
- Add one sentence in section 7 (conventions) or section 1: "The ripple is the same for every stroke and must not be tied to quality or progress."
`docs/WORDING_GLOSSARY.md`: if its table has a natural place for settings wording, add `Ripple after each stroke` and `Canvas`; if not, skip and say so.

## Part B: the guide fades out on completion and the next one fades in

### What the user wants
When a prompt is completed, the trace guide must not vanish at once. It fades out, then the next prompt's guide fades in. The gap between them is filled by the ripple. Only completion does this: Skip, Stop, Try again, a first Start, and turning tracing on or off behave as they do today (instant).

### How it works today (verified)
- `completeActivePrompt` (`js/app/06-prompt-lifecycle.js` line 124) moves the session to `completing`, sets `promptCompletionAck`, renders the card, and sets a 550 ms timer (line 148, the same value twice) after which `activateGeneratedPrompt(true)` starts the next prompt.
- `renderTraceReference` (`js/app/05-prompt-card.js` line 207) treats anything but the `active` state as "no guide" and hides and empties `#trace-reference-layer` immediately, so the guide disappears at the first `completing` render. The next render in the `active` state draws the new guide at once.
- The pause/resume code in `js/app/10-data-settings.js` (lines 13–32) reuses the remaining time of that timer through `promptCompletionDueAt`, so only the delay value at line 148 needs to change.

### Timeline (guide visible, motion allowed)
0 ms completion → guide fades out over 350 ms; the ripple from the completing stroke runs (about 1100 ms) → at 1000 ms the next prompt starts and its guide fades in over 350 ms. So the pause between fade-out and fade-in is about 650 ms and the ripple occupies it.
If the guide is not visible (tracing off), or the system asks for reduced motion: nothing changes (550 ms, no fades).

### Neutrality rule (important)
Do NOT add a separate "completion ripple". The ripple stays "one per stroke, identical for every stroke" (Part A). The completing stroke already gets its normal ripple because `finishStroke` plays it after the evaluator completes the prompt. (A prompt completed later by background analysis, such as a 3D form, has no ripple in the pause. That is accepted: a ripple only on completion would be a success signal, which this app must not give.)

### Changes (all small)
1. **`css/base-and-toolbar.css`**, in the `#trace-reference-layer` area, add:

       #trace-reference-layer { transition: opacity 350ms ease; }
       #trace-reference-layer.trace-fade-out { opacity: 0; }
       #trace-reference-layer.trace-fade-in-start { opacity: 0; transition: none; }
       @media (prefers-reduced-motion: reduce) { #trace-reference-layer { transition: none; } }

   Merge the first line into the existing `#trace-reference-layer` rule if that reads better (one `transition` property there). Do not touch `[hidden]`, the `svg` rule or `.trace-in-front`. (The layer's own `opacity` is free to use: the opacity slider is applied inside the SVG.)

2. **`js/app/05-prompt-card.js`**
   - Add a helper next to `renderTraceReference`: `function prefersReducedMotion(){return !!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);}`
   - Add a helper `function traceGuideShowing(){const layer=document.getElementById('trace-reference-layer');return !!(layer&&!layer.hidden&&layer.firstChild);}`
   - In `renderTraceReference`, after the line that toggles `trace-in-front` and BEFORE the `active` early-return, add the fade-out branch:
     `if(snapshot.state==='completing'&&promptCompletionAck&&traceGuideShowing()&&!prefersReducedMotion()){layer.classList.add('trace-fade-out');return null;}`
     (keeps the old guide drawn while it fades; calling it again, for example on a window resize, changes nothing).
   - In the `!active` early-return, also remove both fade classes: `layer.classList.remove('trace-fade-out','trace-fade-in-start');` before returning (Stop, idle and every other non-active state hide at once and reset the classes).
   - For the active case: just before `TraceReference.render(...)`, compute `const fadeIn=layer.classList.contains('trace-fade-out')&&!prefersReducedMotion();` and, if `fadeIn`, do `layer.classList.add('trace-fade-in-start');layer.classList.remove('trace-fade-out');`. After `TraceReference.render(...)` returns: if `fadeIn` and the result is not null, force a style flush (`void layer.offsetWidth;`) and then `layer.classList.remove('trace-fade-in-start');` so the opacity eases from 0 to 1; in every other case make sure both classes are removed. The result value must still be returned unchanged.
   - Do not change anything else (not the assessment-context code, not `changeTracePreferences`).

3. **`js/app/06-prompt-lifecycle.js`**, in `completeActivePrompt`: define a constant near the top of the function or file `const PROMPT_COMPLETION_FADE_DELAY_MS = 1000;` and replace the two `550` values on line 148 with a local `const completionDelayMs = (typeof traceGuideShowing === 'function' && traceGuideShowing() && !prefersReducedMotion()) ? PROMPT_COMPLETION_FADE_DELAY_MS : 550;` Compute it right after `if (!promptSession.beginComplete()) return false;` (line 134) and BEFORE `renderPromptCard();` (line 137): rendering the `completing` state starts the fade, and the guide must still count as showing when the delay is chosen. Do not change anything else in the function.

4. **Ripple file use of the helper:** `js/app/20-stroke-ripple.js` calls `prefersReducedMotion()` (see Part A) instead of its own `matchMedia`.

### Part B docs
`docs/PROJECT_OVERVIEW.md`: in "Trace reference" add the fade behaviour (fade out over 350 ms on completion, next guide fades in, 1000 ms instead of 550 ms before the next prompt when the guide is visible, instant when tracing is off, with reduced motion, and for Skip/Stop). Fix the statement about the 550 ms auto-next (search for `550`) wherever the document gives it. Add the new classes (`trace-fade-out`, `trace-fade-in-start`) to the trace layer description. Add the Part B row to the hand-test table (Trace guide row, or a new row) and mention the `prefersReducedMotion` helper in the prompt card notes if that area describes the card's helpers.

## Do NOT change
Stroke data, stores, recognition, the canvas drawing code, camera code, backup code, the guide toggle, any other CSS rule. In the prompt code, change ONLY what Part B lists (no change to skip, stop, try again, completion accounting, the session state machine or the approximation). No tests, no commits.

## Rules for Haiku
Allowed files: `index.html`, `css/base-and-toolbar.css`, `js/app/20-stroke-ripple.js` (new), `js/app/13-render-and-strokes.js`, `js/app/05-prompt-card.js`, `js/app/06-prompt-lifecycle.js`, `js/practice/practice-preferences.js`, `js/app/10-data-settings.js`, `docs/PROJECT_OVERVIEW.md`, `docs/WORDING_GLOSSARY.md`. If the code does not match this description, stop and report instead of guessing. Run `node --check` on the six JS files (`20-stroke-ripple.js`, `13-render-and-strokes.js`, `05-prompt-card.js`, `06-prompt-lifecycle.js`, `practice-preferences.js`, `10-data-settings.js`) and report. Report anything you could not confirm.

## Hand test (user)
1. Draw a stroke and lift: a soft dark ring expands from where you lifted, dimming your white strokes for a moment as it passes, and fades out slowly. It should be gentle, not a flash.
2. Draw a second stroke while the first ripple is still running: the old ripple stops the moment you start drawing.
3. Draw a dot or just tap: no ripple.
4. Pan, zoom and rotate the canvas, use the trace guide (behind and in front): all as before; the ripple never blocks drawing or clicking.
5. Settings → Canvas → **Ripple after each stroke**: uncheck it, no more ripples; reload, it stays off; check it again, ripples return. Reset tracing preferences does not change it.
6. Export all, then Import all (and an older backup): loads fine; the setting is kept.
7. With the operating system's "reduce motion" on (or the browser's emulation of it), no ripple.
8. Check the feel: if it is too strong, too fast or too slow, tell me which. The three tuning values are constants at the top of `js/app/20-stroke-ripple.js`.

Part B (guide hand-over), with Trace prompt ON:
9. Trace a shape until it completes: the guide fades out (about a third of a second) instead of vanishing, the ripple travels across the canvas, and about a second after completion the next guide fades in. The card still shows `Completed - ...` and Try again / Skip stay disabled meanwhile, as before.
10. Press Skip: the old guide is replaced at once, no fade (as before). Press Stop during the pause after a completion: the guide is gone at once and no new prompt starts. Start practice from idle: the first guide appears at once.
11. Turn tracing off, complete a prompt: the next prompt starts after the old short delay (about half a second), no fades.
12. With "reduce motion" on: no fades, the old short delay.
13. Complete a prompt with Guide in front of strokes ON: same fade, with the inverted look.
14. Reload during the pause or resize the window during the pause: nothing breaks, the next guide still appears.
