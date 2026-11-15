# Art Trainer — the mini slider (the new slider for Settings, from now on)

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added. Second of three Settings-overhaul plans (`ART_TRAINER_MODAL_OUTSIDE_PRESS_PLAN.md`, this one, then `ART_TRAINER_SETTINGS_MODAL_PLAN.md`). This plan does not depend on the first; the third depends on both.

## What the user asked for (their words)

"make a mini version of the brush slider we currently have and use them as the sliders for the settings. Those will be our sliders from now on."

## Design (decided)

A small horizontal copy of the brush panel slider: a bordered box, a white fill that grows from the left with the value, and the value written in the middle. Where the fill is behind the number, the number turns black (the same trick as the brush slider's two stacked numbers). Press or drag anywhere on it to set the value. It replaces the two native range sliders in Settings → Tracing (Guide opacity, Preferred guide width). It is a reusable function, `createMiniSlider`, so later sliders use it too.

Looks:

- Row in Settings: label on the left (`--font-sm`, `--opacity-muted`), the mini slider on the right. Slider width 160px, height 28px.
- Box: `1px solid var(--panel-border)`, radius 6px, rest fill `--surface-1`, hover `--surface-2`.
- Fill: `--text-color`, left to right, width `var(--slider-fill)`. No knob.
- Number: centred, `--font-sm`, weight 600, tabular numerals; `--text-color` over the empty part, `--bg-color` over the fill.
- Disabled: `--opacity-faint`, no pointer.
- Keyboard focus: border becomes `--border-strong`.
- Motion: only the hover fill changes, 90ms, `var(--ease-out-quart)`. The fill itself follows the pointer instantly (no transition), like the brush slider.

Behaviour:

- `pointerdown` captures the pointer, sets the value from the pointer's x, and the drag keeps setting it. Release ends it. The value is snapped to `step` and clamped to `min`..`max`.
- Keys when focused: Left/Down −step, Right/Up +step, PageDown/PageUp ∓10% of the span, Home/End min/max. Handled keys call `preventDefault` and `stopPropagation`.
- **No mouse-wheel handling** (unlike the brush slider): the Settings modal scrolls, and the wheel must keep scrolling it.
- After a pointer release the slider drops focus (`blur`), like the old native sliders did.
- It never draws or pans: it lives inside a panel, which is not part of the canvas input surface.

## Facts (verified 2026-11-15; if any is false, stop and report)

1. `js/app/10-data-settings.js` lines 545 to 566: `const addTraceSlider = (key, title, min, max, step, value, text) => { ... }` builds a `<label class="settings-trace-slider-row">` with a `span.settings-trace-slider-copy`, an `output` and a native `input[type=range].settings-trace-slider` (with `data-trace-setting`, `aria-label`, `disabled = !!isDrawing`, and an `input` listener that updates the output (`key === 'opacity' ? \`${Math.round(n * 100)}%\` : \`${n} px\``) and calls `queueTracePreferenceChange({[key]: n})`), then `section.appendChild(row)`. Lines 567 to 569 call it twice: `addTraceSlider('opacity', 'Guide opacity', 0, 1, 0.01, trace.opacity, ...)` and `addTraceSlider('widthCssPx', 'Preferred guide width', 64, PracticePreferences.MAX_TRACE_WIDTH_CSS_PX, 1, trace.widthCssPx, ...)`.
2. `css/utility-views.css` lines 97 to 100 are exactly the four rules `.settings-trace-slider-row`, `.settings-trace-slider-copy`, `.settings-trace-slider-copy output`, `.settings-trace-slider`.
3. `js/app/16-input-pointer.js` lines 136 to 140: `function isInteractiveKeyboardTarget(target) { ... return tag === 'BUTTON' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || target.isContentEditable === true; }`. `js/app/17-view-controls.js` calls it before handling Space/E, zoom keys, `?`, Ctrl+Z (lines 73 to 139) so a focused control keeps its own keys.
4. `index.html` line 214 is `<script src="js/app/21-notes-modal.js"></script>` (the last app script).
5. Besides the files named in facts 1 and 2, exactly one other place uses `data-trace-setting`: `js/app/05-prompt-card.js`, function `syncTracePreferenceControls(trace=practicePreferences?.snapshot().trace)` (lines 243 to 247). It runs after every trace change and sets, for `[data-trace-setting="opacity"]` and `[data-trace-setting="widthCssPx"]`, the native input's `.value`, `.disabled = !!isDrawing`, and the sibling `output`'s text (`${Math.round(trace.opacity*100)}%` and `${trace.widthCssPx} px`). It must be changed for the mini slider (change D2 below). Check with `rg -n "settings-trace-slider|data-trace-setting" --glob "!docs/**" .`; if a hit appears anywhere else, stop and report.
6. `queueTracePreferenceChange` and `isDrawing` are globals available to `10-data-settings.js` (they are already used by `addTraceSlider`).
7. `docs/DESIGN_LANGUAGE.md` sections: 4 "Corner radii" (6px row: buttons, chips, tiles, rows, text boxes and tooltips inside panels); 10 "Dim with a cutout title" is the last section.

## Changes

### A. New file `js/app/22-mini-slider.js`

Classic script, no modules. One global function. Write it with this content (keep it as is):

```js
/* Mini slider: a small horizontal copy of the brush panel slider. The fill grows from the left with the value and the
   number sits in the middle, turning black where the fill is behind it. Press or drag to set the value.
   Keys: arrows, PageUp/PageDown, Home/End. No wheel handling, so a scrolling panel keeps scrolling.
   createMiniSlider({ label, min, max, step, value, format, disabled, onInput, dataKey }) returns the element.
   format(n) gives the text shown (for example n => n + ' px'). onInput(n) is called on every change by the user. */
function createMiniSlider(options) {
  const o = options || {};
  const min = Number(o.min), max = Number(o.max), step = Number(o.step) > 0 ? Number(o.step) : 1;
  const format = typeof o.format === 'function' ? o.format : (n) => String(n);
  const decimals = (String(step).split('.')[1] || '').length;
  const span = max - min;
  let value = Math.min(max, Math.max(min, Number(o.value)));
  const root = document.createElement('div');
  root.className = 'mini-slider';
  root.setAttribute('role', 'slider');
  root.setAttribute('aria-label', o.label || '');
  root.setAttribute('aria-valuemin', String(min));
  root.setAttribute('aria-valuemax', String(max));
  if (o.dataKey) root.setAttribute('data-trace-setting', o.dataKey);
  const fill = document.createElement('div');
  fill.className = 'mini-slider-fill';
  const text = document.createElement('div');
  text.className = 'mini-slider-text';
  const textInverted = document.createElement('div');
  textInverted.className = 'mini-slider-text mini-slider-text-inverted';
  textInverted.setAttribute('aria-hidden', 'true');
  root.appendChild(fill);
  root.appendChild(text);
  root.appendChild(textInverted);
  function setDisabled(isDisabled) {
    root.classList.toggle('is-disabled', isDisabled);
    if (isDisabled) {
      root.setAttribute('aria-disabled', 'true');
      root.removeAttribute('tabindex');
      root.classList.remove('is-dragging');
    } else {
      root.removeAttribute('aria-disabled');
      root.tabIndex = 0;
    }
  }
  setDisabled(!!o.disabled);

  function snap(n) {
    const stepped = min + Math.round((n - min) / step) * step;
    return Math.min(max, Math.max(min, Number(stepped.toFixed(decimals))));
  }
  function paint() {
    const fraction = span > 0 ? (value - min) / span : 0;
    root.style.setProperty('--slider-fill', (fraction * 100) + '%');
    const label = format(value);
    text.textContent = label;
    textInverted.textContent = label;
    root.setAttribute('aria-valuenow', String(value));
    root.setAttribute('aria-valuetext', label);
  }
  function setValue(n, notify) {
    const next = snap(n);
    if (next === value) return;
    value = next;
    paint();
    if (notify && typeof o.onInput === 'function') o.onInput(value);
  }
  function setFromPointer(e) {
    const rect = root.getBoundingClientRect();
    if (!(rect.width > 0)) return;
    const fraction = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    setValue(min + fraction * span, true);
  }
  paint();

  // Outside code (syncTracePreferenceControls in 05-prompt-card.js) sets the value and the disabled state without calling onInput.
  root.miniSlider = {
    set(n, isDisabled) {
      // While the user is dragging, the pointer is the truth: a late echo of an older value must not make the fill jump back.
      if (!root.classList.contains('is-dragging')) {
        value = snap(Math.min(max, Math.max(min, Number(n))));
        paint();
      }
      setDisabled(!!isDisabled);
    }
  };

  root.addEventListener('pointerdown', (e) => {
    if (root.classList.contains('is-disabled')) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    root.focus({ preventScroll: true });
    try { root.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ }
    root.classList.add('is-dragging');
    setFromPointer(e);
  });
  root.addEventListener('pointermove', (e) => {
    if (root.classList.contains('is-dragging')) setFromPointer(e);
  });
  const endDrag = (e) => {
    if (!root.classList.contains('is-dragging')) return;
    root.classList.remove('is-dragging');
    try { root.releasePointerCapture(e.pointerId); } catch (err) { /* already released */ }
    root.blur();
  };
  root.addEventListener('pointerup', endDrag);
  root.addEventListener('pointercancel', endDrag);
  root.addEventListener('keydown', (e) => {
    if (root.classList.contains('is-disabled')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    let next = null;
    const page = Math.max(step, span / 10);
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = value - step;
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = value + step;
    else if (e.key === 'PageDown') next = value - page;
    else if (e.key === 'PageUp') next = value + page;
    else if (e.key === 'Home') next = min;
    else if (e.key === 'End') next = max;
    if (next === null) return;
    e.preventDefault();
    e.stopPropagation();
    setValue(next, true);
  });
  return root;
}
```

### B. `index.html`

Add `  <script src="js/app/22-mini-slider.js"></script>` on the line right after the `21-notes-modal.js` line (line 214). Nothing else.

### C. `js/app/16-input-pointer.js`

In `isInteractiveKeyboardTarget` (line 136 to 140) change the return so a slider also counts as interactive:

```js
  const role = typeof target.getAttribute === 'function' ? target.getAttribute('role') : null;
  return tag === 'BUTTON' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || role === 'slider' || target.isContentEditable === true;
```

(insert the `const role` line above the `return`, and add `|| role === 'slider'` as shown). Nothing else in that file.

### D. `js/app/10-data-settings.js`

Replace the whole `addTraceSlider` definition (lines 545 to 566) with:

```js
  const addTraceSlider = (key, title, min, max, step, value, format) => {
    const row = createStatsElement('div', 'settings-slider-row');
    row.appendChild(createStatsElement('span', 'settings-slider-label', title));
    row.appendChild(createMiniSlider({
      label: title, min, max, step, value, format, dataKey: key, disabled: !!isDrawing,
      onInput: (n) => queueTracePreferenceChange({[key]: n})
    }));
    section.appendChild(row);
  };
```

Replace the two calls (lines 567 to 569) with:

```js
  addTraceSlider('opacity', 'Guide opacity', 0, 1, 0.01, trace.opacity, (n) => `${Math.round(n * 100)}%`);
  addTraceSlider('widthCssPx', 'Preferred guide width', 64, PracticePreferences.MAX_TRACE_WIDTH_CSS_PX, 1, trace.widthCssPx,
      (n) => `${n} px`);
```

Do not touch the `appendResetRow(section, 'Reset tracing preferences', ...)` line that follows.

### D2. `js/app/05-prompt-card.js`

Replace lines 245 and 246 of `syncTracePreferenceControls` (the two `for(const input of document.querySelectorAll...` lines) with:

```js
  for(const el of document.querySelectorAll?.('[data-trace-setting="opacity"]')||[]){if(el.miniSlider)el.miniSlider.set(trace.opacity,!!isDrawing);}
  for(const el of document.querySelectorAll?.('[data-trace-setting="widthCssPx"]')||[]){if(el.miniSlider)el.miniSlider.set(trace.widthCssPx,!!isDrawing);}
```

Keep the function header, the `if(!trace)return;` line and the closing brace as they are. Nothing else in that file. (The slider itself writes its number from its `format` function, so the old `output` lookup is no longer needed.)

### E. `css/utility-views.css`

1. Delete the four rules of fact 2 (lines 97 to 100) and put these in their place:

```css
.settings-slider-row { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:6px 0; }
.settings-slider-label { font-size:var(--font-sm); opacity:var(--opacity-muted); }
/* Mini slider: a small horizontal copy of the brush panel slider (see docs/DESIGN_LANGUAGE.md, "Mini slider"). */
.mini-slider { position:relative; flex:0 0 160px; width:160px; height:28px; overflow:hidden; border:1px solid var(--panel-border); border-radius:6px; background:var(--surface-1); color:var(--text-color); cursor:pointer; touch-action:none; user-select:none; -webkit-user-select:none; transition:background-color 90ms var(--ease-out-quart), border-color 90ms var(--ease-out-quart); }
.mini-slider:hover { background:var(--surface-2); }
.mini-slider:focus { outline:none; }
.mini-slider:focus-visible { border-color:var(--border-strong); }
.mini-slider.is-disabled { opacity:var(--opacity-faint); cursor:default; pointer-events:none; }
.mini-slider-fill { position:absolute; top:0; bottom:0; left:0; width:var(--slider-fill, 0%); background:var(--text-color); pointer-events:none; }
.mini-slider-text { position:absolute; inset:0; display:flex; align-items:center; justify-content:center; font-size:var(--font-sm); font-weight:600; line-height:1; font-variant-numeric:tabular-nums; color:var(--text-color); pointer-events:none; }
.mini-slider-text-inverted { color:var(--bg-color); clip-path:inset(0 calc(100% - var(--slider-fill, 0%)) 0 0); }
```

2. Nothing else in that file.

### F. Docs (same task)

- `docs/DESIGN_LANGUAGE.md`:
  - Section 4, the 6px row: append `, the mini slider` to its "Used for" list.
  - Section 2, `--text-color` row, Use text: append `; the fill of a mini slider`. `--bg-color` row: append `; the number over a mini slider's fill`.
  - Add a new section at the end of the file: `## 11. Mini slider` with: it is the slider for every setting, a small horizontal copy of the brush panel slider (`createMiniSlider`, `js/app/22-mini-slider.js`); 160px by 28px; `1px` `--panel-border` box, 6px radius, `--surface-1` resting fill, `--surface-2` on hover (90ms, ease-out quart); a `--text-color` fill from the left that follows the pointer with no transition; the number centred in `--font-sm`, weight 600, tabular, `--text-color` over the empty part and `--bg-color` over the fill (two stacked copies, the top one clipped to the fill, as in the brush slider); no knob; disabled is `--opacity-faint`; keyboard focus shows `--border-strong`; arrows, PageUp/PageDown, Home/End work; there is no wheel handling on purpose (the Settings panel scrolls); new sliders use `createMiniSlider`, not a native range input. No new variable.
- `docs/PROJECT_OVERVIEW.md`:
  - Section 3, Trace reference, the Settings → Tracing bullet: change "the sliders **Guide opacity** (0 to 1) and **Preferred guide width** (...)" so it says they are mini sliders (a small bar with a white fill and the value inside; press or drag to set; arrow keys work). Keep the ranges.
  - Section 4, "Script load order" item 11: change `App scripts 01 to 21` to `App scripts 01 to 22`. Folder map `js/app/` heading text "app scripts 01–21" to "01–22", and the sentence "The app script is split into 21 plain scripts" to 22. Add at the end of the `js/app/` list: `- `22-mini-slider.js` — the mini slider used for Settings sliders (`createMiniSlider`).`
  - Section 7, "Adding a persisted setting safely" step 5: append `Use createMiniSlider for a slider.`
  - Section 8: add a row `| Mini slider (`22-mini-slider.js`, Settings → Tracing) | ... |` with the hand test: Settings → Tracing shows two small bars (Guide opacity, Preferred guide width) with the value inside; press anywhere on one and the fill jumps there and the number updates and the guide follows; drag from inside and outside the bar (the pointer may leave the bar while dragging, the value keeps following until release); the number turns black exactly at the fill edge; hover lightens the bar; Tab to it and use arrows, PageUp/PageDown, Home, End (opacity moves 1% per arrow, width 1 px); Space, E, `[`, `-`, `?` and Ctrl+Z do nothing to the canvas while a slider has keyboard focus; the wheel over the slider scrolls the Settings panel and does not change the value; while a stroke is being drawn the sliders are dimmed and do nothing; reloading keeps the values.
  - If a place cannot be found, report it and change nothing for it.

## Do NOT change

The brush panel slider (`index.html`, `css/hud.css` lines 154 to 170, `13-render-and-strokes.js`); `queueTracePreferenceChange`, `drainPendingTracePreferenceChange`, `changeTracePreferences` or any preference code; anything in `05-prompt-card.js` other than the two lines in change D2; the checkbox rows; any other CSS rule or value; other docs; older plan files. No `backdrop-filter`. No tests, no commits.

## Rules for Haiku

Allowed files: `js/app/22-mini-slider.js` (new), `index.html`, `js/app/16-input-pointer.js`, `js/app/10-data-settings.js`, `js/app/05-prompt-card.js` (only the two lines named in change D2), `css/utility-views.css`, `docs/DESIGN_LANGUAGE.md`, `docs/PROJECT_OVERVIEW.md`. Check the Facts first (match on text if line numbers moved); stop and report if quoted text is not found. Afterwards run `rg -n "createMiniSlider|mini-slider|miniSlider|settings-slider|settings-trace-slider|data-trace-setting" --glob "!docs/implementation-plans/**" . | cut -c1-170` and report the output and every line changed. No `settings-trace-slider` or native `input[type=range]` with `data-trace-setting` may remain.

## Hand test (user)

1. Open Settings (HUD button) → Tracing. Guide opacity and Preferred guide width are small bars with the value inside; there are no native sliders.
2. Press on the bar: the white fill jumps to that spot and the number follows; drag along it, and drag out past its ends: the value stops at the min and max. The guide on the canvas (turn Trace on from a prompt) changes with it.
3. The number is white over the dark part and black over the white fill, flipping exactly at the fill edge, as on the brush panel.
4. Hover lightens the bar. Tab to it: a brighter border; arrows move it by one step, PageUp/PageDown by a tenth, Home and End jump to the ends.
5. With a slider focused, Space, E, `[`, `-`, `?` and Ctrl+Z do nothing to the canvas.
6. Wheel over a slider scrolls the Settings panel and does not change the value.
7. While a stroke is being drawn (hold the left button on the canvas), the sliders are dim and ignore input; when the stroke ends they work again.
8. Reload: values kept. Reset tracing preferences puts the bars back to 15% and 320 px at once, with the numbers and fill updated.
9. The brush panel slider on the left is unchanged.
