# Art Trainer — Rebindable hotkeys, and two new prompt keys (Next, Stop)

## 1. What this does

- Every key action can be changed in **Settings → Hotkeys**. Each action has **two key boxes**, so an action can have up to two keys (Pan and Zoom already have two today).
- The defaults are exactly what the app uses now: Pan = Space and E, Zoom in = `]` and `+`, Zoom out = `[` and `-`, Clear canvas = Ctrl+Z, Hide or show interface = F12, Shortcuts list = `?`.
- Two new actions: **Next prompt** (same as pressing the Skip button on the prompt card), default **N**; **Stop prompt** (same as the Stop button), default **B**.
- The choice is saved in the practice-preferences record (no new storage key), so it survives a reload and goes through Export all / Import all.
- The Shortcuts list (`?`) shows the keys that are really set.

## 2. Decisions already made (do not change them)

- **Stored by key position, not by letter.** A binding is the browser's `event.code` (for example `KeyN`, `BracketLeft`, `F12`) with optional `Ctrl+`, `Alt+`, `Shift+` in front. Matching also accepts the typed character (`event.key`) as a second way in, because the owner's tablet express keys send `[` and `]` and the owner may use other layouts. The first of the two (code, then character) that matches an action wins, so one press never triggers two actions.
- **Modifiers.** Ctrl and Cmd count as the same modifier (`Ctrl`). A binding without `Ctrl` or `Alt` needs those keys up. `Shift` is only required when the binding contains it, except that a binding with `Ctrl` or `Alt` needs Shift to match exactly (so Ctrl+Z is not Shift+Ctrl+Z, the redo key, as today). Zoom in and Zoom out ignore Ctrl unless their binding has it (today Ctrl+= zooms the canvas instead of the browser). When two actions both match, the one whose binding asks for more modifiers wins.
- **Two aliases:** `Equal` and `NumpadAdd` are the same key for matching, and so are `Minus` and `NumpadSubtract` (today `=`, `+` and the numpad keys all zoom). So the default Zoom in key `Equal` also answers to `+` and the numpad plus.
- **Not bindable:** Escape (cancels a recording and closes panels), Tab, Backspace and Delete (clear a box while recording), and the modifier keys on their own.
- **One key, one action.** Setting a key that another box already uses moves it: the other box is emptied, and the Settings message says so.
- **Stored as overrides.** The record keeps only actions that differ from the defaults: `hotkeys: { zoomIn: ['KeyI', null] }`. A missing action means its defaults; an action with `[null, null]` means the owner emptied both boxes. Old saves and backups with no `hotkeys` load as `{}`.
- **Next and Stop** call the same functions as the buttons (`skipActivePrompt`, `stopActivePrompt`, `js/app/06-prompt-lifecycle.js`), so they do exactly what the buttons do and nothing when no prompt is running (Next does nothing while a completed prompt is handing over, like the disabled Skip button). They are ignored while a stroke or pan is in progress, while a data operation runs, while a button, text box or slider has keyboard focus, and when the key is held down (no auto-repeat). The key press is only swallowed when the action really happened.
- The app never judges strokes; these keys change no statistic, count or learning rule.
- Letters on a non-US layout: the key box shows the name of the physical key position (US names), because that is what is stored. Say so in the summary; do not try to solve it.
- Browser-reserved combinations (for example Ctrl+W, Ctrl+T, F5) may never reach the page; the recorder just will not see them. Not a bug.
- Key position is tried before the typed character, so on a layout where `?` sits on a different key (for example Shift+ß on a German layout, which is the `Minus` position) the position wins and `?` may zoom out instead of opening Shortcuts. Rebind it in Settings if it matters; do not try to solve it in code.

## 3. Files this task may change

New files:

- `js/core/hotkeys.js` (the actions, the key rules and the matching; no document or app globals)
- `js/app/25-hotkeys-settings.js` (the Hotkeys card in Settings and the key recorder)

Existing files:

- `index.html`
- `config.js` (version bump only)
- `js/practice/practice-preferences.js`
- `js/app/10-data-settings.js`
- `js/app/11-stats-drawer.js`
- `js/app/17-view-controls.js`
- `js/app/23-settings-modal.js`
- `css/utility-views.css`
- `docs/PROJECT_OVERVIEW.md`
- `docs/DESIGN_LANGUAGE.md`

Do not change any other file. In particular do not touch `js/core/data-backup.js`, `js/core/telemetry-codecs.js`, `js/core/data-transaction.js` (no new storage key, so none needs a change; step 5.12 is only a check), `js/app/21-notes-modal.js` and `js/app/24-stats-modal.js` (Notes and Stats can never be open while the recorder is, and the key box is not a typing field), `js/app/16-input-pointer.js`, `docs/WORDING_GLOSSARY.md`. Do not commit. Every Find below occurs exactly once in its file.

**Line endings.** These files use CRLF: `index.html`, `js/practice/practice-preferences.js`, `js/app/11-stats-drawer.js`, `css/utility-views.css`, `docs/PROJECT_OVERVIEW.md`. These use LF: `config.js`, `js/app/10-data-settings.js`, `js/app/17-view-controls.js`, `js/app/23-settings-modal.js`, `docs/DESIGN_LANGUAGE.md`. The two new files use LF. In a CRLF file every Find in this plan is a single line (so it matches), and the lines you insert must end in CRLF too. When all edits are done, run this check; it must print only `ok` lines:

```text
python -I -c "
import sys
crlf = ['index.html','js/practice/practice-preferences.js','js/app/11-stats-drawer.js','css/utility-views.css','docs/PROJECT_OVERVIEW.md']
lf = ['config.js','js/app/10-data-settings.js','js/app/17-view-controls.js','js/app/23-settings-modal.js','docs/DESIGN_LANGUAGE.md','js/core/hotkeys.js','js/app/25-hotkeys-settings.js']
for f in crlf:
    t = open(f,'rb').read(); print('ok' if t.count(b'\n') == t.count(b'\r\n') else 'MIXED', f)
for f in lf:
    t = open(f,'rb').read(); print('ok' if b'\r' not in t else 'MIXED', f)
"
```

If one prints MIXED, convert that file to the line ending listed for it (change nothing else).

Use only the CSS variables that already exist in `docs/DESIGN_LANGUAGE.md`. No new colour, size, radius, shadow or easing is added.

## 4. Version

Bump `version` in `config.js` from the current number to the next **minor** number (this is a new feature). Name it in the completion summary. Do not write the number in any document.

### 4.1 `config.js`

Find:

```js
  version: '0.10.0',
```

Replace with:

```js
  version: '0.11.0',
```

## 5. Changes

### 5.1 New file `js/core/hotkeys.js`

Create the file with exactly this content:

```js
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.Hotkeys = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // The actions that have keys, with their defaults. A binding is "[Ctrl+][Alt+][Shift+]Code", where Code is a KeyboardEvent.code
  // (KeyN, BracketLeft, F12, ...). Two boxes per action; null is an empty box.
  const ACTIONS = Object.freeze([
    Object.freeze({ id: 'pan', label: 'Pan (hold, then drag)', defaults: Object.freeze(['Space', 'KeyE']) }),
    Object.freeze({ id: 'zoomIn', label: 'Zoom in', defaults: Object.freeze(['BracketRight', 'Equal']), looseCtrl: true }),
    Object.freeze({ id: 'zoomOut', label: 'Zoom out', defaults: Object.freeze(['BracketLeft', 'Minus']), looseCtrl: true }),
    Object.freeze({ id: 'clearCanvas', label: 'Clear canvas', defaults: Object.freeze(['Ctrl+KeyZ', null]) }),
    Object.freeze({ id: 'nextPrompt', label: 'Next prompt', defaults: Object.freeze(['KeyN', null]) }),
    Object.freeze({ id: 'stopPrompt', label: 'Stop prompt', defaults: Object.freeze(['KeyB', null]) }),
    Object.freeze({ id: 'hideInterface', label: 'Hide or show interface', defaults: Object.freeze(['F12', null]) }),
    Object.freeze({ id: 'shortcuts', label: 'Shortcuts list', defaults: Object.freeze(['Shift+Slash', null]) })
  ]);
  const BINDING_RE = /^(Ctrl\+)?(Alt\+)?(Shift\+)?([A-Za-z][A-Za-z0-9]{0,23})$/;
  // Keys that can never be a hotkey.
  const RESERVED = new Set(['Escape', 'Tab', 'Backspace', 'Delete', 'CapsLock', 'ContextMenu', 'Unidentified',
    'ControlLeft', 'ControlRight', 'ShiftLeft', 'ShiftRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight', 'OSLeft', 'OSRight']);
  // Keys that count as the same key when matching.
  const ALIAS = { NumpadAdd: 'Equal', NumpadSubtract: 'Minus' };
  // The typed character as a second way to match (tablet express keys, other layouts). Letters are added in candidates().
  const KEY_TO_CODE = { ' ': 'Space', '[': 'BracketLeft', ']': 'BracketRight', '-': 'Minus', '_': 'Minus', '=': 'Equal', '+': 'Equal',
    '/': 'Slash', '?': 'Slash', ',': 'Comma', '.': 'Period', ';': 'Semicolon', "'": 'Quote', '\\': 'Backslash', '`': 'Backquote' };
  // Characters that are only typed with Shift held, so a binding with Shift matches them even when the event does not say so.
  const IMPLIED_SHIFT = new Set(['?', '+', '_']);
  const CODE_LABELS = { Space: 'Space', BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '+', Slash: '/', Comma: ',', Period: '.',
    Semicolon: ';', Quote: "'", Backslash: '\\', IntlBackslash: '\\', Backquote: '`', Enter: 'Enter', NumpadEnter: 'Num Enter',
    NumpadAdd: 'Num +', NumpadSubtract: 'Num -', NumpadMultiply: 'Num *', NumpadDivide: 'Num /', NumpadDecimal: 'Num .',
    ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', PageUp: 'Page Up', PageDown: 'Page Down' };

  const canon = code => ALIAS[code] || code;

  // "Ctrl+KeyZ" -> { ctrl, alt, shift, code }, or null when the text is not a usable binding.
  function parse(binding) {
    if (typeof binding !== 'string') return null;
    const m = BINDING_RE.exec(binding);
    if (!m || RESERVED.has(m[4])) return null;
    return { ctrl: !!m[1], alt: !!m[2], shift: !!m[3], code: m[4] };
  }
  function format(p) { return (p.ctrl ? 'Ctrl+' : '') + (p.alt ? 'Alt+' : '') + (p.shift ? 'Shift+' : '') + p.code; }

  function isModifierEvent(e) {
    return /^(Control|Shift|Alt|Meta|OS)(Left|Right)?$/.test(e.code || '') || ['Control', 'Shift', 'Alt', 'Meta', 'AltGraph', 'OS'].includes(e.key);
  }

  // The ways a key event can name a key: its code first, then the character it types.
  function candidates(e) {
    const list = [];
    const code = typeof e.code === 'string' && e.code && e.code !== 'Unidentified' ? e.code : '';
    if (code) list.push({ code, implied: false });
    const key = typeof e.key === 'string' ? e.key : '';
    let fromKey = '';
    if (/^[a-zA-Z]$/.test(key)) fromKey = 'Key' + key.toUpperCase();
    else if (Object.prototype.hasOwnProperty.call(KEY_TO_CODE, key)) fromKey = KEY_TO_CODE[key];
    if (fromKey && fromKey !== code) list.push({ code: fromKey, implied: IMPLIED_SHIFT.has(key) });
    return list;
  }
  // The codes a key event can stand for (used to match a key release to the press).
  function eventCodes(e) { return candidates(e).map(c => c.code); }

  function modifiersMatch(p, e, action, cand) {
    const ctrl = !!(e.ctrlKey || e.metaKey), alt = !!e.altKey, shift = !!e.shiftKey || cand.implied;
    if (alt !== p.alt) return false;
    if (!(action.looseCtrl && !p.ctrl) && ctrl !== p.ctrl) return false;
    if (p.shift) return shift;
    if (p.ctrl || p.alt) return !shift;
    return true;
  }

  // map is { actionId: [slot1, slot2] } (see effective). Returns { action, code } for the action this event triggers, or null.
  function match(e, map) {
    for (const cand of candidates(e)) {
      let best = null, bestScore = -1;
      for (const action of ACTIONS) {
        const slots = map && map[action.id];
        if (!Array.isArray(slots)) continue;
        for (const binding of slots) {
          const p = parse(binding);
          if (!p || canon(p.code) !== canon(cand.code) || !modifiersMatch(p, e, action, cand)) continue;
          const score = (p.shift ? 1 : 0) + (p.ctrl ? 1 : 0) + (p.alt ? 1 : 0);
          if (score > bestScore) { best = action.id; bestScore = score; }
        }
      }
      if (best) return { action: best, code: cand.code };
    }
    return null;
  }

  // The binding text for a key event, or null when the key cannot be a hotkey (a modifier on its own, Escape, Tab, ...).
  function fromEvent(e) {
    if (isModifierEvent(e)) return null;
    let code = typeof e.code === 'string' && e.code && e.code !== 'Unidentified' ? e.code : '';
    if (!code) { const list = candidates(e); code = list.length ? list[0].code : ''; }
    if (!code) return null;
    const text = format({ ctrl: !!(e.ctrlKey || e.metaKey), alt: !!e.altKey, shift: !!e.shiftKey, code });
    return parse(text) ? text : null;
  }

  // The keys in force: each action's own boxes when the owner changed them, otherwise its defaults. Unusable text becomes null.
  function effective(overrides) {
    const out = {};
    for (const action of ACTIONS) {
      const own = overrides && Array.isArray(overrides[action.id]) && overrides[action.id].length === 2 ? overrides[action.id] : action.defaults;
      out[action.id] = [parse(own[0]) ? own[0] : null, parse(own[1]) ? own[1] : null];
    }
    return out;
  }
  // The reverse of effective: only the actions that differ from their defaults.
  function diffFromDefaults(map) {
    const out = {};
    for (const action of ACTIONS) {
      const slots = map && Array.isArray(map[action.id]) ? map[action.id] : action.defaults;
      const pair = [slots[0] || null, slots[1] || null];
      if (pair[0] !== (action.defaults[0] || null) || pair[1] !== (action.defaults[1] || null)) out[action.id] = pair;
    }
    return out;
  }
  function sameKey(a, b) {
    const pa = parse(a), pb = parse(b);
    return !!pa && !!pb && canon(pa.code) === canon(pb.code) && pa.ctrl === pb.ctrl && pa.alt === pb.alt && pa.shift === pb.shift;
  }

  function codeLabel(code) {
    if (CODE_LABELS[code]) return CODE_LABELS[code];
    let m = /^Key([A-Z])$/.exec(code);
    if (m) return m[1];
    m = /^Digit(\d)$/.exec(code);
    if (m) return m[1];
    m = /^Numpad(\d)$/.exec(code);
    if (m) return 'Num ' + m[1];
    return code;
  }
  // The text shown for a binding: "N", "Ctrl + Z", "F12", "?".
  function label(binding) {
    const p = parse(binding);
    if (!p) return '';
    if (p.shift && !p.ctrl && !p.alt && p.code === 'Slash') return '?';
    if (p.shift && !p.ctrl && !p.alt && p.code === 'Equal') return '+';
    const parts = [];
    if (p.ctrl) parts.push('Ctrl');
    if (p.alt) parts.push('Alt');
    if (p.shift) parts.push('Shift');
    parts.push(codeLabel(p.code));
    return parts.join(' + ');
  }

  return { ACTIONS, parse, format, match, fromEvent, isModifierEvent, eventCodes, effective, diffFromDefaults, sameKey, label };
});
```

### 5.2 `index.html`

Find:

```html
  <script src="js/core/glide-math.js"></script>
```

Replace with:

```html
  <script src="js/core/glide-math.js"></script>
  <script src="js/core/hotkeys.js"></script>
```

Find:

```html
  <script src="js/app/24-stats-modal.js"></script>
```

Replace with:

```html
  <script src="js/app/24-stats-modal.js"></script>
  <script src="js/app/25-hotkeys-settings.js"></script>
```

### 5.3 `js/practice/practice-preferences.js`

The `hotkeys` field is checked by pattern only (this module must not depend on `js/core/hotkeys.js`). An unknown action name is kept, not rejected, so a newer backup still imports.

Find:

```js
brushSize: 1, lastExportRequestedAtMs: null,
```

Replace with:

```js
brushSize: 1, hotkeys: Object.freeze({}), lastExportRequestedAtMs: null,
```

Find:

```js
  function validate(value) {
```

Replace with:

```js
  const HOTKEY_BINDING_RE = /^(Ctrl\+)?(Alt\+)?(Shift\+)?[A-Za-z][A-Za-z0-9]{0,23}$/;
  // hotkeys: { actionId: [slot1, slot2] }, each slot a binding such as "KeyN" or "Ctrl+KeyZ", or null. Only actions the owner changed are stored.
  function validateHotkeys(value) {
    if (value === undefined) return {};
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const ids = Object.keys(value);
    if (ids.length > 64) return null;
    const clean = {};
    for (const id of ids) {
      if (!/^[a-z][A-Za-z0-9]{0,31}$/.test(id)) return null;
      const slots = value[id];
      if (!Array.isArray(slots) || slots.length !== 2) return null;
      const pair = [];
      for (const slot of slots) {
        if (slot === null) pair.push(null);
        else if (typeof slot === 'string' && HOTKEY_BINDING_RE.test(slot)) pair.push(slot);
        else return null;
      }
      clean[id] = pair;
    }
    return clean;
  }
  function validate(value) {
```

Find:

```js
    if (!insights) return null;
```

Replace with:

```js
    if (!insights) return null;
    const hotkeys = validateHotkeys(value.hotkeys);
    if (!hotkeys) return null;
```

Find:

```js
lastExportRequestedAtMs: last, rules, insights };
```

Replace with:

```js
lastExportRequestedAtMs: last, rules, insights, hotkeys };
```

Find:

```js
    function setLastExportRequestedAt(ms) {
```

Replace with:

```js
    function setHotkeys(overrides) {
      const checked = validate({ ...data, hotkeys: overrides }); if (!checked) return false;
      data = checked; dirty = true; queue(); return true;
    }
    function getHotkeys() { return clone(data.hotkeys || {}); }
    function resetHotkeys() { return setHotkeys({}); }
    function setLastExportRequestedAt(ms) {
```

Find:

```js
setBrushSize, getBrushSize, setLastExportRequestedAt,
```

Replace with:

```js
setBrushSize, getBrushSize, setHotkeys, getHotkeys, resetHotkeys, setLastExportRequestedAt,
```

### 5.4 `js/app/17-view-controls.js`

This replaces the F12, `?`, Space/E pan, zoom and Ctrl+Z key code with one handler that reads the keys from `Hotkeys`. Each action keeps the guards it had. The Escape-leaves-glide rule stays as it was (Escape cannot be rebound). Nothing else in the file changes.

Find:

```js
// Keys that act as a pan modifier while held (Space, E). Drawing is never started by them.
const panKeysDown = new Set();
function isPanKeyHeld() { return panKeysDown.size > 0; }

window.addEventListener('keydown', (e) => {
  if (e.key === 'F12' || e.code === 'F12') {
    e.preventDefault();
    if (!e.repeat) setUiHidden(!document.body.classList.contains('ui-hidden'));
    return;
  }
  if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (dataOperationInProgress || isInteractiveKeyboardTarget(e.target)) return;
    e.preventDefault();
    if (!e.repeat) openUtilityStatsDrawer('shortcuts');
    return;
  }
  if ((e.key === 'Escape' || e.code === 'Escape') && glide.active) {
    exitGlide();
    return;
  }
  if (e.code === 'Space' && !panKeysDown.has('space')) {
    if(dataOperationInProgress)return;
    if (isInteractiveKeyboardTarget(e.target)) return;
    e.preventDefault();
    panKeysDown.add('space');
  }
  // E: same as Space, but only without Ctrl/Meta/Alt, so shortcuts keep working.
  const isE = e.code === 'KeyE' || e.key === 'e' || e.key === 'E';
  if (isE && !e.ctrlKey && !e.metaKey && !e.altKey && !panKeysDown.has('e')) {
    if(dataOperationInProgress)return;
    if (isInteractiveKeyboardTarget(e.target)) return;
    e.preventDefault();
    panKeysDown.add('e');
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') {
    if (isInteractiveKeyboardTarget(e.target)) return;
    e.preventDefault();
    panKeysDown.delete('space');
  } else if (e.code === 'KeyE' || e.key === 'e' || e.key === 'E') {
    if (isInteractiveKeyboardTarget(e.target)) return;
    e.preventDefault();
    panKeysDown.delete('e');
  }
});
```

Replace with:

```js
// Keys that act as a pan modifier while held (by default Space and E). Drawing is never started by them.
// panKeysDown holds the key codes of the pan keys that are down.
const panKeysDown = new Set();
function isPanKeyHeld() { return panKeysDown.size > 0; }

// The keys in force: the defaults, with the owner's changes (Settings -> Hotkeys) on top. See js/core/hotkeys.js.
function currentHotkeys() {
  return Hotkeys.effective(practicePreferences ? practicePreferences.getHotkeys() : {});
}

// One handler for every key action that can be rebound. Each action keeps the guards it had before.
window.addEventListener('keydown', (e) => {
  if ((e.key === 'Escape' || e.code === 'Escape') && glide.active) {
    exitGlide();
    return;
  }
  const hit = Hotkeys.match(e, currentHotkeys());
  if (!hit) return;
  const action = hit.action;
  if (action === 'hideInterface') {
    e.preventDefault();
    if (!e.repeat) setUiHidden(!document.body.classList.contains('ui-hidden'));
    return;
  }
  if (action === 'shortcuts') {
    if (dataOperationInProgress || isInteractiveKeyboardTarget(e.target)) return;
    e.preventDefault();
    if (!e.repeat) openUtilityStatsDrawer('shortcuts');
    return;
  }
  if (action === 'pan') {
    if (panKeysDown.has(hit.code)) return;
    if (dataOperationInProgress) return;
    if (isInteractiveKeyboardTarget(e.target)) return;
    e.preventDefault();
    panKeysDown.add(hit.code);
    return;
  }
  if (action === 'zoomIn' || action === 'zoomOut') {
    // A tablet's express keys send ] and [. Zooms around the pen or pointer.
    if (e.defaultPrevented || dataOperationInProgress) return;
    if (isInteractiveKeyboardTarget(e.target)) return;
    e.preventDefault();
    const pivotX = glide.active && glide.mode === 'locked' ? window.innerWidth / 2 : lastMouseX;
    const pivotY = glide.active && glide.mode === 'locked' ? window.innerHeight / 2 : lastMouseY;
    zoomByFactorAt(action === 'zoomIn' ? 1.1 : 1 / 1.1, pivotX, pivotY);
    return;
  }
  if (action === 'clearCanvas') {
    // Clears the canvas exactly like the Clear Canvas button. No undo.
    if (e.repeat) return;                                                   // holding the key must not re-fire
    if (dataOperationInProgress || isDrawing || isPanning) return;          // never wipe mid-stroke / mid-drag
    if (isInteractiveKeyboardTarget(e.target)) return;                      // typing in an input keeps its own undo
    e.preventDefault();
    clearCanvasNow();
    return;
  }
  if (action === 'nextPrompt' || action === 'stopPrompt') {
    // The same as the Skip and Stop buttons on the prompt card; both do nothing when no prompt is running.
    if (e.repeat) return;
    if (dataOperationInProgress || isDrawing || isPanning) return;
    if (isInteractiveKeyboardTarget(e.target)) return;
    const done = action === 'nextPrompt' ? skipActivePrompt() : stopActivePrompt();
    if (done) e.preventDefault();
  }
});

window.addEventListener('keyup', (e) => {
  if (!panKeysDown.size) return;
  const held = Hotkeys.eventCodes(e).filter(code => panKeysDown.has(code));
  if (!held.length) return;
  for (const code of held) panKeysDown.delete(code);
  if (!isInteractiveKeyboardTarget(e.target)) e.preventDefault();
});
```

Find:

```js
// Zoom keys (a tablet's express keys send ] and [). Zooms around the pen or pointer.
window.addEventListener('keydown', (e) => {
  const zoomIn = e.key === ']' || e.key === '+' || e.key === '=' || e.code === 'BracketRight' || e.code === 'NumpadAdd';
  const zoomOut = e.key === '[' || e.key === '-' || e.key === '_' || e.code === 'BracketLeft' || e.code === 'NumpadSubtract';
  if (!zoomIn && !zoomOut) return;
  if (e.altKey || e.defaultPrevented) return;
  if (dataOperationInProgress) return;
  if (isInteractiveKeyboardTarget(e.target)) return;
  e.preventDefault();
  const pivotX = glide.active && glide.mode === 'locked' ? window.innerWidth / 2 : lastMouseX;
  const pivotY = glide.active && glide.mode === 'locked' ? window.innerHeight / 2 : lastMouseY;
  zoomByFactorAt(zoomIn ? 1.1 : 1 / 1.1, pivotX, pivotY);
});

// Ctrl+Z (Cmd+Z on Mac) clears the canvas, exactly like the Clear Canvas button. No undo.
window.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;        // Shift+Ctrl+Z (redo) is not ours
  if (e.code !== 'KeyZ' && e.key !== 'z') return;
  if (e.repeat) return;                                                   // holding the key must not re-fire
  if (dataOperationInProgress || isDrawing || isPanning) return;          // never wipe mid-stroke / mid-drag
  if (isInteractiveKeyboardTarget(e.target)) return;                      // typing in an input keeps its own undo
  e.preventDefault();
  clearCanvasNow();
});

```

Replace with:

```js
```

(An empty replacement: delete the whole Find block, including the blank line at its end, so the `// Mouse/pen clicks on a button...` comment that follows keeps one blank line above it. The window `blur` handler between the two blocks, `panKeysDown.clear()`, is not part of the Find and stays.)

### 5.5 `js/app/23-settings-modal.js`

The recorder (5.9) handles Escape itself while it waits for a key, so the modal's own Escape rule steps aside, and closing the modal ends a recording.

Find:

```js
window.addEventListener('keydown', (e) => {
  if (!settingsOpen) return;
  if (e.key === 'Escape' || e.code === 'Escape') {
```

Replace with:

```js
window.addEventListener('keydown', (e) => {
  if (!settingsOpen) return;
  if (typeof hotkeyRecording !== 'undefined' && hotkeyRecording) return;   // the Hotkeys card is waiting for a key (25-hotkeys-settings.js)
  if (e.key === 'Escape' || e.code === 'Escape') {
```

Find:

```js
  if (!settingsOpen) return;
  if (typeof drainPendingTracePreferenceChange === 'function') drainPendingTracePreferenceChange();
```

Replace with:

```js
  if (!settingsOpen) return;
  if (typeof cancelHotkeyRecording === 'function') cancelHotkeyRecording();
  if (typeof drainPendingTracePreferenceChange === 'function') drainPendingTracePreferenceChange();
```

### 5.6 `js/app/10-data-settings.js`

The Hotkeys card goes after the Brush card. A new reset domain `hotkeys` backs its "Reset hotkeys" row (two clicks, like the other rows). No other reset row, and not "Reset all counters and telemetry", touches the hotkeys.

Find:

```js
  section.appendChild(thinnestRow);
  container.appendChild(section);
```

Replace with:

```js
  section.appendChild(thinnestRow);
  container.appendChild(section);
  if (typeof appendHotkeysCard === 'function') appendHotkeysCard(container);
```

Find:

```js
        domain === 'trace-preferences' ? 'Tracing reset to off, behind the strokes, with the default opacity and size.' : 'Reset complete.';
```

Replace with:

```js
        domain === 'trace-preferences' ? 'Tracing reset to off, behind the strokes, with the default opacity and size.' :
        domain === 'hotkeys' ? 'Hotkeys reset to their defaults.' : 'Reset complete.';
```

Find:

```js
      renderPromptCard();
    }
  }
  if (resetResultOk(result) && !['history', 'relationships', 'prompts', 'forms', 'all-telemetry', 'adaptive-learning',
      'trace-preferences'].includes(domain)) {
```

Replace with:

```js
      renderPromptCard();
    }
  } else if (domain === 'hotkeys') {
    statsDrawerState.backupMessage = '';
    result = practicePreferences ? {ok: practicePreferences.resetHotkeys() && practicePreferences.flush()} : {ok: false, error: new Error(
        'Hotkeys are unavailable.')};
  }
  if (resetResultOk(result) && !['history', 'relationships', 'prompts', 'forms', 'all-telemetry', 'adaptive-learning',
      'trace-preferences', 'hotkeys'].includes(domain)) {
```

### 5.7 `js/app/11-stats-drawer.js`

The Shortcuts list shows the keys that are really set.

Six edits, each a single-line Find (the file is CRLF; keep CRLF on the lines you insert).

Find:

```js
function renderShortcutsView(container) {
```

Replace with:

```js
// The keys now set for an action (Settings -> Hotkeys), as text for the Shortcuts list.
function shortcutKeys(actionId) {
  const map = Hotkeys.effective(practicePreferences ? practicePreferences.getHotkeys() : {});
  const labels = (map[actionId] || []).filter(Boolean).map(binding => Hotkeys.label(binding));
  return labels.length ? labels.join(' / ') : 'Not set';
}

function renderShortcutsView(container) {
```

Find:

```js
      ['Clear canvas', 'Ctrl/Cmd + Z (no undo)']
```

Replace with:

```js
      ['Clear canvas', `${shortcutKeys('clearCanvas')} (no undo)`],
      ['Next prompt', shortcutKeys('nextPrompt')],
      ['Stop prompt', shortcutKeys('stopPrompt')]
```

Find:

```js
      ['Pan', 'Space / E + drag'],
```

Replace with:

```js
      ['Pan', `${shortcutKeys('pan')} + drag`],
```

Find:

```js
      ['Zoom', 'Wheel / [ ] / - +'],
```

Replace with:

```js
      ['Zoom', 'Mouse wheel'],
      ['Zoom in', shortcutKeys('zoomIn')],
      ['Zoom out', shortcutKeys('zoomOut')],
```

Find:

```js
      ['Hide or show interface', 'F12'],
```

Replace with:

```js
      ['Hide or show interface', shortcutKeys('hideInterface')],
```

Find:

```js
      ['This list', '?']
```

Replace with:

```js
      ['This list', shortcutKeys('shortcuts')],
      ['Change these keys', 'Settings · Hotkeys']
```

### 5.8 `css/utility-views.css`

Only existing variables. The rows reuse `.settings-slider-row` and `.settings-slider-label`; the key boxes reuse `.settings-button`.

Find (the last `.settings-button` rule, so these rules come after it and win on hover):

```css
.settings-button.is-danger:focus-visible { background: var(--danger-surface-strong); }
```

Replace with:

```css
.settings-button.is-danger:focus-visible { background: var(--danger-surface-strong); }
/* Hotkeys card (Settings): two key boxes per action. The boxes are .settings-button; the rows are .settings-slider-row. */
.hotkey-hint { padding-bottom:6px; }
.hotkey-row { flex-wrap:wrap; }
.hotkey-slots { display:flex; flex:0 0 auto; gap:6px; }
.hotkey-slot { min-width:78px; text-align:center; }
.hotkey-slot.is-empty { opacity:var(--opacity-faint); }
.hotkey-slot.is-empty:hover,
.hotkey-slot.is-empty:focus-visible { opacity:1; }
.hotkey-slot.is-recording { opacity:1; background:var(--surface-3); border-color:var(--border-strong); }
```

### 5.9 New file `js/app/25-hotkeys-settings.js`

Create the file with exactly this content:

```js
// --- Hotkeys card in Settings, and the key recorder ---
// The card is added to the Settings view by renderSettingsView (10-data-settings.js). The actions, defaults and key rules are in js/core/hotkeys.js;
// the keys are used by the key handler in 17-view-controls.js. Click a key box, then press the key: the key is stored by its position (event.code).

let hotkeyRecording = null;      // { actionId, slot } while a box waits for a key, otherwise null
let hotkeyRecordingEl = null;    // that box's button, so a cancel can put its text back without redrawing the card

// Ends a recording without redrawing (a redraw between press and release would swallow the click).
function cancelHotkeyRecording() {
  if (!hotkeyRecording) return;
  hotkeyRecording = null;
  if (hotkeyRecordingEl && hotkeyRecordingEl.isConnected) {
    hotkeyRecordingEl.classList.remove('is-recording');
    hotkeyRecordingEl.textContent = hotkeyRecordingEl.dataset.label || '';
  }
  hotkeyRecordingEl = null;
}

// Puts binding (or nothing, for null) into one box. A key that another box uses is moved: the other box is emptied.
function assignHotkey(actionId, slot, binding) {
  if (!practicePreferences) return;
  const map = Hotkeys.effective(practicePreferences.getHotkeys());
  let movedFrom = '';
  if (binding) {
    for (const action of Hotkeys.ACTIONS) {
      for (let other = 0; other < 2; other++) {
        if (action.id === actionId && other === slot) continue;
        if (map[action.id][other] && Hotkeys.sameKey(map[action.id][other], binding)) {
          map[action.id][other] = null;
          if (action.id !== actionId) movedFrom = action.label;
        }
      }
    }
  }
  map[actionId][slot] = binding;
  const ok = practicePreferences.setHotkeys(Hotkeys.diffFromDefaults(map));
  if (ok) practicePreferences.flush();
  statsDrawerState.resetMessage = '';
  statsDrawerState.backupMessage = !ok ? 'That key could not be saved.'
    : !binding ? 'Hotkey cleared.'
    : movedFrom ? `${Hotkeys.label(binding)} moved here from "${movedFrom}".` : 'Hotkey saved.';
}

// Called by renderSettingsView after the Brush card.
function appendHotkeysCard(container) {
  hotkeyRecordingEl = null;
  const section = createStatsSection('Hotkeys', 'Up to two keys for each action');
  const map = Hotkeys.effective(practicePreferences ? practicePreferences.getHotkeys() : {});
  section.appendChild(createStatsElement('div', 'settings-reset-description hotkey-hint',
      'Click a key box, then press the key. Esc cancels. Backspace or Delete empties the box.'));
  for (const action of Hotkeys.ACTIONS) {
    const row = createStatsElement('div', 'settings-slider-row hotkey-row');
    row.appendChild(createStatsElement('span', 'settings-slider-label', action.label));
    const slots = createStatsElement('div', 'hotkey-slots');
    for (let slot = 0; slot < 2; slot++) {
      const binding = map[action.id][slot];
      const text = binding ? Hotkeys.label(binding) : 'None';
      const recording = !!hotkeyRecording && hotkeyRecording.actionId === action.id && hotkeyRecording.slot === slot;
      const button = createStatsElement('button', 'settings-button hotkey-slot' + (binding ? '' : ' is-empty') + (recording ? ' is-recording' : ''),
          recording ? 'Press a key' : text);
      button.type = 'button';
      button.dataset.label = text;
      button.setAttribute('aria-label', `${action.label}, key ${slot + 1}: ${text}`);
      if (recording) hotkeyRecordingEl = button;
      button.addEventListener('click', () => {
        const same = !!hotkeyRecording && hotkeyRecording.actionId === action.id && hotkeyRecording.slot === slot;
        cancelHotkeyRecording();
        if (same) return;
        hotkeyRecording = { actionId: action.id, slot };
        statsDrawerState.backupMessage = '';
        refreshSettingsView();
      });
      slots.appendChild(button);
    }
    row.appendChild(slots);
    section.appendChild(row);
  }
  appendResetRow(section, 'Reset hotkeys', 'hotkeys', 'Returns every action to its default keys.');
  container.appendChild(section);
}

// While a box waits for a key, this takes every key press before anything else sees it (the window capture phase; the Settings Escape rule
// in 23-settings-modal.js steps aside while hotkeyRecording is set).
window.addEventListener('keydown', (e) => {
  if (!hotkeyRecording) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  if (e.repeat || Hotkeys.isModifierEvent(e)) return;       // a modifier on its own: wait for the key it goes with
  const { actionId, slot } = hotkeyRecording;
  if (e.key === 'Escape' || e.code === 'Escape') { cancelHotkeyRecording(); return; }
  if (e.key === 'Backspace' || e.code === 'Backspace' || e.key === 'Delete' || e.code === 'Delete') {
    hotkeyRecording = null;
    assignHotkey(actionId, slot, null);
    refreshSettingsView();
    return;
  }
  const binding = Hotkeys.fromEvent(e);
  if (!binding) {                                            // Tab, or a key the browser gives no name: keep waiting
    statsDrawerState.backupMessage = 'That key cannot be used for a hotkey.';
    refreshSettingsView();
    return;
  }
  hotkeyRecording = null;
  assignHotkey(actionId, slot, binding);
  refreshSettingsView();
}, true);

// A press anywhere except on a key box, or leaving the window, ends the recording (no redraw: the press may be on a button).
window.addEventListener('pointerdown', (e) => {
  if (!hotkeyRecording) return;
  if (e.target && e.target.closest && e.target.closest('.hotkey-slot')) return;
  cancelHotkeyRecording();
}, true);
window.addEventListener('blur', cancelHotkeyRecording);
```

### 5.10 `docs/DESIGN_LANGUAGE.md`

No design value changes. Describe the new card in section 12.

Find:

```md
- The version line at the bottom (`.settings-version`) is centred `--font-xs` text at `--opacity-faint`, not a card.
```

Replace with:

```md
- The Hotkeys card has one row per action in the slider-row layout (label at `--opacity-muted` on the left) with two key boxes on the right. A key box is a `.settings-button` (`.hotkey-slot`, at least 78px wide): `--opacity-faint` when empty (it shows None), `--surface-3` with `--border-strong` and full strength while it waits for a key. No new values.
- The version line at the bottom (`.settings-version`) is centred `--font-xs` text at `--opacity-faint`, not a card.
```

### 5.11 `docs/PROJECT_OVERVIEW.md`

Keep the wording plain. Never write the version number.

Find:

```md
- **F12** hides or shows the interface (`js/app/17-view-controls.js`).
```

Replace with:

```md
- **Hotkeys.** Settings → **Hotkeys** lists every key action with two key boxes: Pan (Space, E), Zoom in (`]`, `+`), Zoom out (`[`, `-`), Clear canvas (Ctrl+Z), Next prompt (N), Stop prompt (B), Hide or show interface (F12) and the Shortcuts list (`?`). Click a box and press a key to set it; Esc cancels, Backspace or Delete empties the box; a key already used by another action moves to the new one. Escape, Tab, Backspace and Delete cannot be bound. Next prompt and Stop prompt do what the Skip and Stop buttons on the prompt card do, and nothing when no prompt is running. The keys are stored by key position (`event.code`) in the preferences record (`hotkeys`, only the actions that were changed), so a US key name is shown on other layouts. The actions, defaults and matching are in `js/core/hotkeys.js`, the key handler in `js/app/17-view-controls.js`, the card and recorder in `js/app/25-hotkeys-settings.js`. **Reset hotkeys** (in the card, two clicks) returns all of them to the defaults; no other reset row touches them.
- **F12** hides or shows the interface (`js/app/17-view-controls.js`) by default; the key can be changed in Settings → Hotkeys.
```

Find:

```md
  brushSize: 1,          // the brush size (1 to 100); optional on load: saves and backups without it load as 1
```

Replace with:

```md
  brushSize: 1,          // the brush size (1 to 100); optional on load: saves and backups without it load as 1
  hotkeys: {},           // only the key actions the owner changed, for example { zoomIn: ['KeyI', null] } (two boxes each, null = empty); optional on load: saves and backups without it load as {} (all defaults)
```

Find:

```md
`setBrushSize`, `getBrushSize`,
```

Replace with:

```md
`setBrushSize`, `getBrushSize`, `setHotkeys`, `getHotkeys`, `resetHotkeys`,
```

Find:

```md
11. **App scripts 01 to 24**, in numeric order
```

Replace with:

```md
11. **App scripts 01 to 25**, in numeric order
```

Find:

```md
app scripts 01–24, loaded in order (below)
```

Replace with:

```md
app scripts 01–25, loaded in order (below)
```

Find:

```md
The app script is split into 24 plain scripts.
```

Replace with:

```md
The app script is split into 25 plain scripts.
```

Find:

```md
- `24-stats-modal.js` — the stats modal: open, close, outside press, keys, the rail (`openStatsModal`, `closeStatsModal`, `renderStatsRail`, `updateStatsRailSelection`).
```

Replace with:

```md
- `24-stats-modal.js` — the stats modal: open, close, outside press, keys, the rail (`openStatsModal`, `closeStatsModal`, `renderStatsRail`, `updateStatsRailSelection`).
- `25-hotkeys-settings.js` — the Hotkeys card in Settings and the key recorder (`appendHotkeysCard`, `assignHotkey`, `cancelHotkeyRecording`).
```

Find:

```md
Interface, Canvas, Brush and Reset data (expandable).
```

Replace with:

```md
Interface, Canvas, Brush, Hotkeys and Reset data (expandable).
```

Find:

```md
Interface, Canvas, Brush and Reset data; no Adaptive
```

Replace with:

```md
Interface, Canvas, Brush, Hotkeys and Reset data; no Adaptive
```

Find:

```md
`js/core/view-zoom.js`, `js/core/glide-math.js`.
```

Replace with:

```md
`js/core/view-zoom.js`, `js/core/glide-math.js`, `js/core/hotkeys.js`.
```

Find:

```md
If you add or change a key, update the Shortcuts list in `renderShortcutsView` (`js/app/11-stats-drawer.js`) in the same change.
```

Replace with:

```md
If you add or change a key, update the Shortcuts list in `renderShortcutsView` (`js/app/11-stats-drawer.js`) in the same change. A new key action is added to `Hotkeys.ACTIONS` in `js/core/hotkeys.js` (id, label, defaults) and handled in the key handler in `js/app/17-view-controls.js`; Settings and the Shortcuts list then pick it up (the Shortcuts list needs a row for it).
```

Find:

```md
| Hover on Save, Clear and rotation reset |
```

Replace with:

```md
| Hotkeys (`js/core/hotkeys.js`, `17-view-controls.js`, `25-hotkeys-settings.js`, Settings → Hotkeys, Shortcuts list) | on a fresh start the defaults all work as before: Space or E and drag pans (hold either), `]` and `[` zoom, `=`, `+`, `-` and the numpad plus and minus zoom, Ctrl+Z clears the canvas (Shift+Ctrl+Z does not), F12 hides the interface, `?` opens Shortcuts. Start a prompt: N skips to the next one, B stops it; with no prompt running N and B do nothing; N does nothing while a drawing stroke is in progress, while a button or slider has keyboard focus, or while the finished prompt is sliding out; holding N skips only once. Settings → Hotkeys has a card with eight rows and two boxes each, the Reset hotkeys row at the bottom, and a faint None in empty boxes. Click a box: it shows Press a key; press `I`: the box shows I, the Settings message says Hotkey saved, `I` now does that action and the old key does not. Press Esc while waiting: nothing changes and Settings stays open (a second Esc closes it). Click another box or the dark area while waiting: the wait ends with no change. Backspace or Delete while waiting empties the box. Press Shift, Ctrl or Alt alone while waiting: it keeps waiting; Ctrl then K records Ctrl + K. Tab: a message says it cannot be used. Give an action a key another action uses: the other box becomes None and the message names it. Empty both boxes of an action: that action does nothing. Set Pan to two keys of your own and hold either: the canvas pans and stops on release. Reload (Ctrl+F5): the choices are still there; Export all, change a key, Import all: the file's keys come back; an old backup without hotkeys gives the defaults. Reset hotkeys needs a second click and brings every default back; Reset all counters and telemetry leaves the hotkeys alone. The Shortcuts list (`?`, rail) shows the real keys for Clear canvas, Next prompt, Stop prompt, Pan, Zoom in, Zoom out, Hide or show interface and This list, and shows Not set for an emptied action. Typing in the notes box or a text box never triggers a hotkey. At about 400 px wide the Hotkeys card does not overflow (rows may wrap). No error in the console. |
| Hover on Save, Clear and rotation reset |
```

### 5.12 Check, no change

`js/core/data-backup.js` must not need a change: Export all copies the preferences record whole and Import all validates it with `PracticePreferences.validate`. Search `js/core/data-backup.js` and `js/core/data-transaction.js` for how `preferences` is validated. If any code there lists the preference fields one by one (a whitelist that would drop or refuse `hotkeys`), do not fix it: stop and report it.

## 6. What not to do

- Do not add any other action, key or setting. Do not add key hints to the prompt card buttons.
- Do not make Escape, Tab, Backspace or Delete bindable. Do not change what Escape does anywhere else.
- Do not change the Notes, Stats or mini-slider key code.
- Do not add a new storage key, a new CSS variable or any new colour, radius or shadow.
- Do not add automated tests.
- Do not commit.

## 7. Hand test

Use the Hotkeys row added to the hand-test map in `docs/PROJECT_OVERVIEW.md` (5.11). In addition, check once that the Settings modal still closes with Escape when no key box is waiting, that Pan with the middle or right mouse button and glide mode are unchanged, and that the Space key still presses a focused button (it does not start a pan).

## 8. Completion summary

Name the new version (from `config.js`) and list the files changed. Say that key names are shown as US key positions on other layouts, and that browser-reserved combinations never reach the page.
