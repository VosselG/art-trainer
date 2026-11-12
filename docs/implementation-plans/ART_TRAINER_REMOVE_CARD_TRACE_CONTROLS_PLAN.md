# Art Trainer — remove "Trace controls" (opacity / width sliders) from the prompt card

## Why (user)
Settings → Tracing already has the toggle, the Guide opacity slider and the Preferred guide width slider (and a reset row).
The same two sliders inside the prompt card are a duplicate. Remove them from the card. The **Trace prompt** toggle button on the
action row stays.

## What to delete

### 1. `index.html`
Delete the whole `<details id="prompt-trace-controls" class="prompt-trace-controls"> ... </details>` block (~lines 92-100): the
summary "Trace controls", the label/input pairs `#trace-opacity` and `#trace-width` with their value spans
(`#trace-opacity-value`, `#trace-width-value`), and `<div id="trace-actual-width">`. Keep the `.prompt-actions` row above it
(with `#prompt-trace-toggle`) and everything below it.

### 2. `css/style.css`
Delete these rules: `.prompt-trace-controls`, `.prompt-trace-controls summary`, `.prompt-trace-controls label`,
`.prompt-trace-controls input[type="range"]` (lines ~1384-1387) and `.trace-actual-width` (line ~1393).
Keep `.prompt-trace-toggle` rules.

### 3. `js/app/01-state.js` (lines ~24-27)
Delete `const traceWidthInput = document.getElementById('trace-width');` and the `if (traceWidthInput && ...) { traceWidthInput.max = ...; }` block.
(The Settings slider takes its max from `PracticePreferences.MAX_TRACE_WIDTH_CSS_PX` itself.) Before deleting, grep `js/` for
`traceWidthInput`; it must have no other use. If it does, stop and report.

### 4. `js/app/05-prompt-card.js`
- In `renderTraceReference` (~line 216): remove `actual=document.getElementById('trace-actual-width'),` from the `const` declaration
  (keep `layer` and `prefs`), and delete the whole line ~225 that starts `if(actual){...}`.
- In `renderPromptCard` (~lines 316-321): delete the lines that look up `opacity`, `width`, `opacityValue`, `widthValue` and the four
  `if(opacity&&prefs)...`, `if(width&&prefs)...`, `if(opacityValue&&prefs)...`, `if(widthValue&&prefs)...` lines. Keep the
  `traceButton` lines and the `renderTraceReference(snap);` call.
- Leave `syncTracePreferenceControls` untouched (it feeds the Settings sliders).

### 5. `js/app/06-prompt-lifecycle.js` (~lines 259-260)
Delete the two listeners `document.getElementById('trace-opacity')?.addEventListener(...)` and
`document.getElementById('trace-width')?.addEventListener(...)`. Keep the `prompt-trace-toggle` listener (line ~258).

### 6. Docs
`docs/PROJECT_OVERVIEW.md`: in "Prompt card → Active prompt" delete the sentence "**Trace controls** sit in a collapsed section under
that row." and add to the Trace reference bullet list: "Opacity and width are set in Settings → Tracing."

## Do NOT change
`changeTracePreferences`, `queueTracePreferenceChange`, `drainPendingTracePreferenceChange`, the Settings Tracing section
(`10-data-settings.js`), `practice-preferences.js`, `trace-reference.js`, the `#prompt-trace-toggle` button. No tests, no commits.

## Rules for Haiku
Allowed files: `index.html`, `css/style.css`, `js/app/01-state.js`, `js/app/05-prompt-card.js`, `js/app/06-prompt-lifecycle.js`,
`docs/PROJECT_OVERVIEW.md`. If the code does not match this description, stop and report instead of guessing.

## Hand test (user)
1. Start a prompt: the card shows the instruction, preview, approximation line and the Trace prompt / Try again / Skip / Stop row; no
   "Trace controls" drawer below it. Nothing is missing or misaligned at the bottom of the card.
2. Trace prompt toggle still turns the guide on/off and shows its pressed state.
3. Settings → Tracing: Guide opacity and Preferred guide width sliders still change the on-canvas guide live; width goes up to the same maximum as before.
4. The browser console shows no errors when opening the card, toggling trace or moving the Settings sliders.
