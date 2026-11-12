# Art Trainer — trace guide: behind the strokes by default, with a setting to put it in front

## Why (user)
The trace guide used to be drawn on top of the canvas with an inverting (`difference`) blend. The owner wants strokes to stay the focus, so the DEFAULT becomes: guide BEHIND the strokes, in a plain quiet colour, no inversion. But they want to be able to switch back, so there is a setting **Guide in front of strokes**, OFF by default. When it is on, the guide looks and behaves exactly as it does today (in front, white, `difference` blend).

Philosophy reminder (docs/PROJECT_OVERVIEW.md section 1): the guide never fades or withdraws as the user improves. This setting is a manual choice, nothing adapts. The opacity and width sliders and the "Enable tracing by default" checkbox stay as they are.

## Current facts (verified in the code)
- `index.html` lines 18–21: `#canvas-background`, `#trace-reference-layer`, `#infinite-canvas`, `#canvas-input-surface`, in that order.
- `css/base-and-toolbar.css`: `#canvas-background` `z-index: 0`; `#trace-reference-layer` `z-index: 3`, `color: #ffffff`, `mix-blend-mode: difference` (lines 42–52); `#infinite-canvas` `z-index: 2` (transparent, strokes are drawn on a cleared canvas); `#canvas-input-surface` `z-index: 3`.
- `js/practice/practice-preferences.js`: `DEFAULTS.trace = { enabled:false, opacity:0.15, widthCssPx:320 }` (line 14); `validate` (line 66) requires `trace.enabled` boolean, opacity 0..1, integer width 64..max, and returns a cleaned copy `trace:{enabled,opacity,widthCssPx}` (line 76); `setTrace(patch)` merges the patch and validates (line 104); `resetTracePreferences` resets `data.trace` to `DEFAULTS.trace` (line 181). The backup pipeline calls `PracticePreferences.validate` (`js/core/telemetry-codecs.js` lines 101, 177), so a field added in `validate` travels through Export/Import with no change to backup code.
- `js/app/05-prompt-card.js`: `renderTraceReference` (line 207) gets the layer element and `prefs` first, then returns early when there is no active prompt; `changeTracePreferences(patch)` (line 235) calls `setTrace`, then `renderPromptCard()` (which calls `renderTraceReference`).
- `js/app/10-data-settings.js` Tracing section (from line 519): the checkbox `Enable tracing by default` (lines 521–532), two sliders, then `appendResetRow(... 'Returns tracing to off, 15% opacity, and 320 px.')` (line 558–559). Line 520 holds a fallback object `{enabled:false, opacity:0.15, widthCssPx:320}`. Line 134 has the reset message `'Tracing reset to off with the default opacity and size.'`.

## Changes

### 1. `js/practice/practice-preferences.js`
- `DEFAULTS.trace` becomes `{ enabled: false, opacity: 0.15, widthCssPx: 320, inFront: false }`.
- In `validate`: `inFront` is OPTIONAL so old saves and old backups still load. If `t.inFront !== undefined && typeof t.inFront !== 'boolean'` return `null`. In the returned object use `trace: { enabled: t.enabled, opacity: t.opacity, widthCssPx: t.widthCssPx, inFront: t.inFront === true }`.
- Nothing else changes (`setTrace`, `resetTracePreferences` already carry the whole `trace` object; confirm this and report it).

### 2. `js/app/05-prompt-card.js`
In `renderTraceReference`, immediately after `const layer=...,prefs=...;` and the existing `if(!layer||!prefs||...)return null;` guard, and BEFORE the `active` early return, add one line:
`layer.classList.toggle('trace-in-front',!!prefs.trace.inFront);`
Do not change anything else in this file (the in-front setting does not change visibility or geometry, so no assessment context, interrupt or approximation logic is touched).

### 3. `js/app/10-data-settings.js`
- Line 520 fallback object: add `inFront: false`.
- After the `traceOption` row is appended (right after `section.appendChild(traceOption);`) add a second checkbox row built the same way: checkbox `settings-option-checkbox`, `checked = !!trace.inFront`, label text `Guide in front of strokes`, on `change`: `changeTracePreferences({inFront: !!inFrontToggle.checked}); statsDrawerState.backupMessage = 'Tracing preference updated. Storage status is shown above.'; renderStatsDrawer();` (identical pattern to the existing checkbox). Use new variable names (`inFrontOption`, `inFrontToggle`).
- Reset row text (line 558–559): `'Returns tracing to off, 15% opacity, 320 px, and behind the strokes.'`
- Reset message (line 134): `'Tracing reset to off, behind the strokes, with the default opacity and size.'`

### 4. `css/base-and-toolbar.css`
Replace the comment and the `#trace-reference-layer` rule (lines 42–52) with:

    /* The tracing ghost sits BEHIND the strokes by default (between the background and the canvas) in a plain muted colour, so drawn lines cover it. With the "Guide in front of strokes" setting it moves in front and uses a difference blend, so it shows the inverse of whatever strokes lie beneath it. */
    #trace-reference-layer {
      position: fixed;
      left: 50%;
      top: 50%;
      z-index: 1;
      transform: translate(-50%, -50%);
      color: #9db4d6;
      pointer-events: none;
    }
    #trace-reference-layer.trace-in-front {
      z-index: 3;
      color: #ffffff;
      mix-blend-mode: difference;
    }

Leave the next two rules (`[hidden]` and `svg`) as they are. No other CSS change.

### 5. `docs/PROJECT_OVERVIEW.md`
Update only the statements the change makes wrong or incomplete, and report each edit:
- Line ~107 and ~114: the guide is drawn behind the strokes by default (its layer sits between the background and the canvas, `z-index: 1`, plain muted colour) so strokes cover it and keep attention; with Settings → Tracing → **Guide in front of strokes** it is drawn in front, white, with `mix-blend-mode: difference` (class `trace-in-front`, `css/base-and-toolbar.css`). Remove the sentence that says the difference blend is always used.
- Line ~116 (Settings → Tracing): add the checkbox **Guide in front of strokes** (off by default).
- Line ~256 (record shape) and any prose describing the `trace` fields: add `inFront: false`, say it is optional on load (old saves and backups without it load as `false`).
- Lines ~352 and ~357 (reset rows): reset also returns the guide to behind the strokes.
- Line ~438 (`css/base-and-toolbar.css` description): "the trace layer and its in-front blend" instead of "its blend".
- Line ~486 (hand-test row): replace "the difference blend over both light and dark strokes" with "Guide in front of strokes off (guide behind, strokes cover it) and on (guide in front, inverted over strokes)".
Search the file for `difference`, `over the canvas` and `widthCssPx` and fix any other statement about the old layering.

## Do NOT change
`index.html`, `trace-reference.js`, the sliders, F12 behaviour, backup code (`telemetry-codecs.js`, `data-backup.js`), prompt/approximation logic, any other CSS rule. No tests, no commits.

## Rules for Haiku
Allowed files: `js/practice/practice-preferences.js`, `js/app/05-prompt-card.js`, `js/app/10-data-settings.js`, `css/base-and-toolbar.css`, `docs/PROJECT_OVERVIEW.md`. If the code does not match "Current facts", stop and report instead of guessing. Run `node --check` on the three JS files and report the result, and say what you found when confirming that `setTrace` and `resetTracePreferences` carry `inFront`.

## Hand test (user)
1. Fresh state or after Reset tracing preferences: Settings → Tracing shows **Guide in front of strokes** unchecked. Start a prompt with tracing on: the guide is a quiet bluish-grey outline BEHIND your strokes; a white stroke over it covers it with no colour flipping.
2. Check **Guide in front of strokes** while a prompt is active: the guide immediately becomes the white inverted-over-strokes guide in front, exactly like before. Uncheck: it goes back behind. The prompt is not interrupted and the percentage is unaffected.
3. Reload the page: the checkbox keeps its state.
4. Export all, then Import all: the state is kept. Importing a backup made before this change loads fine and gives guide behind (unchecked).
5. Reset tracing preferences: tracing off and the checkbox unchecked (behind). Rules and insights are untouched.
6. Opacity and width sliders, Trace prompt button, pan/zoom/rotate and F12 behave as before in both modes.
7. While drawing a stroke the checkbox change does nothing (same as the existing tracing controls); after the stroke it works.
