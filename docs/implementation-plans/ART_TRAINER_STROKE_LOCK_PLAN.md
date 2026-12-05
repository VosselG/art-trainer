# Art Trainer: Stroke lock plan

Read `docs/ideas/hud_overhaul_decisions.md` section 3 first (the owner's decisions). Written 2026-12-04 by the planner (Sonnet). The implementer (Haiku) applies it and does not commit.

## 1. Why

The owner wants to be able to force themselves to commit: pick a rule, pick how many strokes, and then not be able to wander off. It is accepted as the one carve-out of `docs/PROJECT_OVERVIEW.md` section 1 (no progress-gating): the owner sets the rule and the goal, the app never sets a threshold, nothing is rewarded or celebrated when the goal is reached, there is no streak or score, and the only reward is the stroke count.

- **Start.** Rules view, Current rule card, only while a rule is open and no lock runs: a stepped mini slider (1 to 2000 strokes, a step button on each side, the wheel over it also steps it) and **Lock rule**, which asks once more.
- **Frozen while locked:** the rule wording (box read-only; Save wording, Start new rule and Stop rule are not shown), the prompt category chips, the Trace toggle (the card button and the Settings checkbox), and the perspective mode buttons (Off, 1, 2, 3). Stop and Skip on a running prompt, Trace opacity and width, Edit points and Randomize stay free.
- **Counting.** Each stroke that counts in Strokes and in the rule's count also counts toward the goal (the same call, `addRuleStroke`). When the goal is reached the lock lifts: nothing is shown, played or animated.
- **Escape hatch.** Settings, Reset data, **Stroke lock**: **Release lock** asks twice and the second row says what is scrapped. It takes the strokes drawn under the lock off the rule's stroke count. It does not touch the Strokes total, perspective counts, history or the drawing (see section 6 for why).

## 2. Version

By hand in `config.js`: raise the minor number by one and set the patch to 0 (a new feature), whatever it is when you apply this plan. Name the new version in the completion summary. Write the number nowhere else.

## 3. Files that may change

- `js/practice/practice-preferences.js`
- `js/app/22-mini-slider.js`
- `js/app/19-rules-notes.js`
- `js/app/06-prompt-lifecycle.js`
- `js/app/26-perspective-guides.js`
- `js/app/13-render-and-strokes.js`
- `js/app/10-data-settings.js`
- `css/utility-views.css`
- `css/prompt-card.css`
- `docs/PROJECT_OVERVIEW.md`
- `docs/DESIGN_LANGUAGE.md`
- `config.js` (by hand, section 2)

## 4. Data

One new field in the preferences record, `lock`: `null` (no lock) or `{ ruleId, goal, done }`.

- `goal` is a whole number 1 to 2000, `done` a whole number 0 up to `goal - 1` (at `goal` the lock is gone), `ruleId` is the id of the open rule (the last rule, `endedAtMs` null). Anything else makes the record invalid, like every other field.
- A missing field loads as `null`, so old saves and old backups load unchanged. No new storage key and no backup code changes: Export all and Import all carry it through the existing validator.
- The preferences module enforces the freeze too, not only the buttons: `startRule`, `setCurrentRuleText` and `endRule` return `false` while a lock runs; `setTrace` returns `false` when it would change `enabled`; `resetTracePreferences` keeps Trace on or off as it is.
- New methods: `getLock()`, `startLock(goal)`, `releaseLock()`.

## 5. How the screens know

- `syncLockControls()` (in `19-rules-notes.js`, global) puts the class `is-locked` on the category chips and the Trace button, calls `updatePerspectivePanel()` (which marks the perspective buttons) and `updateRuleLine()`. It is called when a lock starts, when it is released, when a stroke has just ended it (`finishStroke`), and once at start-up (a lock survives a reload).
- Frozen controls do nothing in two places: the click handlers return early (`06-prompt-lifecycle.js`, `setPerspectiveMode`), and the preferences module refuses.

## 6. Edits

Apply in order. Every Find must match exactly once.

### 6.1 Preferences: the lock field, validator and methods `js/practice/practice-preferences.js`

Find:
```
  const MIN_BRUSH_SIZE = 1, MAX_BRUSH_SIZE = 100;
```
Replace with:
```
  const MIN_BRUSH_SIZE = 1, MAX_BRUSH_SIZE = 100;
  // Stroke lock: the owner picks the goal, from 1 up to this many strokes.
  const MIN_LOCK_GOAL = 1, MAX_LOCK_GOAL = 2000;
```

Find:
```
hotkeys: Object.freeze({}), perspective:
```
Replace with:
```
hotkeys: Object.freeze({}), lock: null, perspective:
```

Find:
```
  const HOTKEY_BINDING_RE = /^(Ctrl\+)?(Alt\+)?(Shift\+)?[A-Za-z][A-Za-z0-9]{0,23}$/;
```
Replace with:
```
  // lock: null (no lock) or { ruleId, goal, done }. The lock belongs to the open rule (the last one, endedAtMs null). Returns false when invalid.
  function validateLock(value, rules) {
    if (value === undefined || value === null) return null;
    if (typeof value !== 'object' || Array.isArray(value)) return false;
    const { ruleId, goal, done } = value;
    if (!Number.isInteger(goal) || goal < MIN_LOCK_GOAL || goal > MAX_LOCK_GOAL) return false;
    if (!Number.isInteger(done) || done < 0 || done >= goal) return false;
    const last = rules.items[rules.items.length - 1];
    if (!last || last.endedAtMs !== null || last.id !== ruleId) return false;
    return { ruleId, goal, done };
  }
  const HOTKEY_BINDING_RE = /^(Ctrl\+)?(Alt\+)?(Shift\+)?[A-Za-z][A-Za-z0-9]{0,23}$/;
```

Find:
```
    if (!perspective) return null;
    return {
```
Replace with:
```
    if (!perspective) return null;
    const lock = validateLock(value.lock, rules);
    if (lock === false) return null;
    return {
```

Find:
```
insights, hotkeys, perspective };
```
Replace with:
```
insights, hotkeys, lock, perspective };
```

Find:
```
      const candidate = { ...data, trace: { ...data.trace, ...patch } };
```
Replace with:
```
      // While the stroke lock runs, Trace stays as it is (the other trace settings, opacity and width, stay free).
      if (data.lock && patch.enabled !== undefined && patch.enabled !== data.trace.enabled) return false;
      const candidate = { ...data, trace: { ...data.trace, ...patch } };
```

Find:
```
    function startRule(text, nowMs = Date.now()) {
      const clean = normalizeRuleText(text);
```
Replace with:
```
    function startRule(text, nowMs = Date.now()) {
      if (data.lock) return false;
      const clean = normalizeRuleText(text);
```

Find:
```
    function setCurrentRuleText(text) {
      const open = currentRuleIndex();
```
Replace with:
```
    function setCurrentRuleText(text) {
      if (data.lock) return false;
      const open = currentRuleIndex();
```

Find:
```
    function endRule(nowMs = Date.now()) {
      const open = currentRuleIndex();
```
Replace with:
```
    function endRule(nowMs = Date.now()) {
      if (data.lock) return false;
      const open = currentRuleIndex();
```

Find:
```
      data.rules.items[open].strokes += 1; dirty = true; queue(); return true;
    }
```
Replace with:
```
      data.rules.items[open].strokes += 1;
      // A stroke under the lock counts toward its goal; when the goal is reached the lock just lifts (no message, no mark).
      if (data.lock) { data.lock.done += 1; if (data.lock.done >= data.lock.goal) data.lock = null; }
      dirty = true; queue(); return true;
    }
    function getLock() { return data.lock ? clone(data.lock) : null; }
    // Starts a lock on the open rule. The goal is the owner's: the app never picks one.
    function startLock(goal) {
      const open = currentRuleIndex();
      if (open === -1 || data.lock || !Number.isInteger(goal) || goal < MIN_LOCK_GOAL || goal > MAX_LOCK_GOAL) return false;
      const checked = validate({ ...data, lock: { ruleId: data.rules.items[open].id, goal, done: 0 } }); if (!checked) return false;
      data = checked; dirty = true; queue(); return true;
    }
    // Ends the lock early and scraps the strokes drawn under it: they are taken off the rule's stroke count.
    function releaseLock() {
      if (!data.lock) return false;
      const open = currentRuleIndex();
      const items = data.rules.items.map(item => ({ ...item }));
      if (open !== -1) items[open].strokes = Math.max(0, items[open].strokes - data.lock.done);
      const checked = validate({ ...data, rules: { nextId: data.rules.nextId, items }, lock: null }); if (!checked) return false;
      data = checked; dirty = true; queue(); return true;
    }
```

Find:
```
data.trace=clone(DEFAULTS.trace);
```
Replace with:
```
const keepTraceOn=data.lock?data.trace.enabled:DEFAULTS.trace.enabled;data.trace=clone(DEFAULTS.trace);data.trace.enabled=keepTraceOn;
```

Find:
```
endRule, addRuleStroke, addInsight,
```
Replace with:
```
endRule, addRuleStroke, getLock, startLock, releaseLock, addInsight,
```

Find:
```
MIN_THINNEST_LINE, MAX_THINNEST_LINE, MIN_PERSPECTIVE_LINES,
```
Replace with:
```
MIN_THINNEST_LINE, MAX_THINNEST_LINE, MIN_LOCK_GOAL, MAX_LOCK_GOAL, MIN_PERSPECTIVE_LINES,
```

### 6.2 Mini slider: nudge, wheel option and the stepped slider `js/app/22-mini-slider.js`

Find:
```
   Keys: arrows, PageUp/PageDown, Home/End. No wheel handling, so a scrolling panel keeps scrolling.
```
Replace with:
```
   Keys: arrows, PageUp/PageDown, Home/End. No wheel handling, so a scrolling panel keeps scrolling, unless the option wheel is true (only the stepped slider below sets it).
```

Find:
```
      setDisabled(!!isDisabled);
    }
  };
```
Replace with:
```
      setDisabled(!!isDisabled);
    },
    // One step up (direction 1) or down (-1), as if by the arrow keys. Calls onInput. Used by the step buttons and the wheel.
    nudge(direction) {
      if (root.classList.contains('is-disabled')) return;
      setValue(value + (direction < 0 ? -step : step), true);
    }
  };
```

Find:
```
  return root;
}
```
Replace with:
```
  if (o.wheel) {
    // The wheel steps the value while the pointer is over the slider (one step a notch). The panel does not scroll there.
    root.addEventListener('wheel', (e) => {
      if (root.classList.contains('is-disabled') || !e.deltaY) return;
      e.preventDefault();
      e.stopPropagation();
      root.miniSlider.nudge(e.deltaY < 0 ? 1 : -1);
    }, { passive: false });
  }
  return root;
}

// A mini slider with a step button on each side (left: one step less, right: one step more) and the wheel over the slider stepping it too.
// Takes the options of createMiniSlider. Returns a wrapper (.mini-stepper); its .miniSlider is the slider's own (set, nudge).
function createSteppedMiniSlider(options) {
  const slider = createMiniSlider(Object.assign({}, options, { wheel: true }));
  const wrap = document.createElement('div');
  wrap.className = 'mini-stepper';
  const makeStep = (direction, label) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `mini-step ${direction < 0 ? 'mini-step-down' : 'mini-step-up'}`;
    button.title = label;
    button.setAttribute('aria-label', label);
    button.addEventListener('click', () => slider.miniSlider.nudge(direction));
    return button;
  };
  wrap.appendChild(makeStep(-1, 'One less'));
  wrap.appendChild(slider);
  wrap.appendChild(makeStep(1, 'One more'));
  wrap.miniSlider = slider.miniSlider;
  return wrap;
}
```

### 6.3 Rules view: the lock controls, the Locked row and the read-only wording `js/app/19-rules-notes.js`

Find:
```
    line.title = current.text;
```
Replace with:
```
    const lock = practicePreferences?.getLock?.() || null;
    line.title = lock ? `${current.text}\nLocked: ${lock.done.toLocaleString()} of ${lock.goal.toLocaleString()} strokes` : current.text;
```

Find:
```
  if (current) appendStatsTotal(section, 'Strokes', current.strokes.toLocaleString());
```
Replace with:
```
  const lock = practicePreferences?.getLock?.() || null;
  if (current) appendStatsTotal(section, 'Strokes', current.strokes.toLocaleString());
  if (lock) appendStatsTotal(section, 'Locked', `${lock.done.toLocaleString()} of ${lock.goal.toLocaleString()} strokes`);
```

Find:
```
  textarea.value = current ? current.text : '';
```
Replace with:
```
  textarea.value = current ? current.text : '';
  textarea.readOnly = !!lock;
```

Find:
```
  const actions = createStatsElement('div', 'settings-backup-actions');
  if (current) {
    actions.appendChild(makeButton('Save wording', 'save'));
    actions.appendChild(makeButton('Start new rule', 'start'));
    actions.appendChild(makeButton('Stop rule', 'stop'));
  } else {
    actions.appendChild(makeButton('Start rule', 'start'));
  }
  section.appendChild(actions);

```
Replace with:
```
  const actions = createStatsElement('div', 'settings-backup-actions');
  if (lock) {
    section.appendChild(createStatsElement('div', 'stats-overview-note',
      'This rule is locked until its stroke goal is reached. The prompt category, the perspective mode and Trace are locked with it. To end the lock early, use Release lock in Settings, under Reset data: the strokes drawn under the lock are scrapped.'));
  } else {
    if (current) {
      actions.appendChild(makeButton('Save wording', 'save'));
      actions.appendChild(makeButton('Start new rule', 'start'));
      actions.appendChild(makeButton('Stop rule', 'stop'));
    } else {
      actions.appendChild(makeButton('Start rule', 'start'));
    }
    section.appendChild(actions);
    if (current) appendRuleLockControls(section);
  }

```

Find:
```
function renderRulesView(container) {
```
Replace with:
```
// The stroke lock (docs/PROJECT_OVERVIEW.md, section 1). The owner picks how many strokes to lock the open rule for;
// the app never suggests a number (the slider starts at 100 only because it has to start somewhere), and nothing is shown or played when the goal is reached.
let ruleLockGoalDraft = 100;
function appendRuleLockControls(section) {
  const row = createStatsElement('div', 'settings-slider-row');
  row.appendChild(createStatsElement('span', 'settings-slider-label', 'Lock this rule for'));
  const holder = createStatsElement('div', 'rules-lock-holder');
  const makeButton = (label, handler) => {
    const button = createStatsElement('button', 'settings-button', label);
    button.type = 'button';
    button.addEventListener('click', handler);
    return button;
  };
  const showIdle = () => {
    holder.textContent = '';
    const actions = createStatsElement('div', 'settings-backup-actions');
    actions.appendChild(makeButton('Lock rule', showConfirm));
    holder.appendChild(actions);
  };
  const showConfirm = () => {
    holder.textContent = '';
    const goal = ruleLockGoalDraft;
    holder.appendChild(createStatsElement('div', 'stats-overview-note',
      `This locks the rule wording, the prompt category, the perspective mode and Trace until ${goal.toLocaleString()} more ${goal === 1 ? 'stroke is' : 'strokes are'} drawn under this rule. Only Release lock in Settings, under Reset data, ends it early, and it scraps the strokes drawn under the lock.`));
    const actions = createStatsElement('div', 'settings-backup-actions');
    actions.appendChild(makeButton('Cancel', showIdle));
    actions.appendChild(makeButton(`Lock for ${goal.toLocaleString()} ${goal === 1 ? 'stroke' : 'strokes'}`, () => {
      if (!practicePreferences || !practicePreferences.startLock(goal)) return;
      practicePreferences.flush();
      syncLockControls();
      renderStatsDrawer();
    }));
    holder.appendChild(actions);
  };
  row.appendChild(createSteppedMiniSlider({
    label: 'Lock goal in strokes',
    min: PracticePreferences.MIN_LOCK_GOAL, max: PracticePreferences.MAX_LOCK_GOAL, step: 1,
    value: ruleLockGoalDraft,
    format: (n) => `${n.toLocaleString()} ${n === 1 ? 'stroke' : 'strokes'}`,
    onInput: (n) => { ruleLockGoalDraft = n; showIdle(); }
  }));
  section.appendChild(row);
  section.appendChild(holder);
  showIdle();
}

// Called after a lock starts or ends. Marks the controls the lock freezes (the prompt chips and Trace; the perspective buttons are marked by updatePerspectivePanel).
function syncLockControls() {
  const locked = !!(practicePreferences && practicePreferences.getLock());
  for (const chip of document.querySelectorAll('.prompt-category-chip')) chip.classList.toggle('is-locked', locked);
  document.getElementById('prompt-trace-toggle')?.classList.toggle('is-locked', locked);
  if (typeof updatePerspectivePanel === 'function') updatePerspectivePanel();
  updateRuleLine();
}

function renderRulesView(container) {
```

Find:
```
document.getElementById('rule-line')?.addEventListener('click', () => openUtilityStatsDrawer('rules'));
updateRuleLine();
```
Replace with:
```
document.getElementById('rule-line')?.addEventListener('click', () => openUtilityStatsDrawer('rules'));
updateRuleLine();
syncLockControls();
```

### 6.4 Prompt chips and Trace button do nothing while locked `js/app/06-prompt-lifecycle.js`

Find:
```
if(promptSession.snapshot().state!=='idle')return;const [category,mode]=promptChipChoices[chip];
```
Replace with:
```
if(promptSession.snapshot().state!=='idle'||practicePreferences?.getLock?.())return;const [category,mode]=promptChipChoices[chip];
```

Find:
```
()=>{if(isDrawing)return;const current=practicePreferences?.snapshot().trace;
```
Replace with:
```
()=>{if(isDrawing||practicePreferences?.getLock?.())return;const current=practicePreferences?.snapshot().trace;
```

### 6.5 Perspective mode does nothing while locked `js/app/26-perspective-guides.js`

Find:
```
  if (!Number.isInteger(mode) || mode < 0 || mode > 3 || dataOperationInProgress) return false;
```
Replace with:
```
  if (!Number.isInteger(mode) || mode < 0 || mode > 3 || dataOperationInProgress) return false;
  if (practicePreferences && practicePreferences.getLock()) return false; // the stroke lock freezes the mode
```

Find:
```
    button.setAttribute('aria-pressed', String(mode === perspectiveState.mode));
```
Replace with:
```
    button.setAttribute('aria-pressed', String(mode === perspectiveState.mode));
    button.classList.toggle('is-locked', !!(practicePreferences && practicePreferences.getLock()));
```

### 6.6 A stroke that ends the lock unmarks the frozen controls `js/app/13-render-and-strokes.js`

Find:
```
      if (practicePreferences && practicePreferences.addRuleStroke()) updateRuleLine();
```
Replace with:
```
      const lockedBefore = !!(practicePreferences && practicePreferences.getLock());
      if (practicePreferences && practicePreferences.addRuleStroke()) {
        updateRuleLine();
        // When this stroke reached the lock's goal, the lock has just lifted: unmark the frozen controls.
        if (lockedBefore && !practicePreferences.getLock() && typeof syncLockControls === 'function') syncLockControls();
      }
```

### 6.7 Settings: Enable tracing is frozen, and Reset data gets Release lock `js/app/10-data-settings.js`

Find:
```
  traceToggle.checked = !!trace.enabled;
```
Replace with:
```
  traceToggle.checked = !!trace.enabled;
  traceToggle.disabled = !!(practicePreferences && practicePreferences.getLock());
  traceOption.classList.toggle('is-locked', traceToggle.disabled);
```

Find:
```
    const confirm = createStatsElement('button', 'settings-button is-danger', domain === 'all-telemetry' ?
        'Reset everything' : 'Reset');
```
Replace with:
```
    const confirm = createStatsElement('button', 'settings-button is-danger', domain === 'all-telemetry' ?
        'Reset everything' : domain === 'release-lock' ? 'Release lock' : 'Reset');
```

Find:
```
        'Hotkeys are unavailable.')};
  }
```
Replace with:
```
        'Hotkeys are unavailable.')};
  } else if (domain === 'release-lock') {
    result = practicePreferences ? {ok: practicePreferences.releaseLock() && practicePreferences.flush()} : {ok: false, error: new Error(
        'Preferences are unavailable.')};
    if (resetResultOk(result) && typeof syncLockControls === 'function') syncLockControls();
  }
```

Find:
```
      'trace-preferences', 'hotkeys'].includes(domain)) {
```
Replace with:
```
      'trace-preferences', 'hotkeys', 'release-lock'].includes(domain)) {
```

Find:
```
        domain === 'hotkeys' ? 'Hotkeys reset to their defaults.' : 'Reset complete.';
```
Replace with:
```
        domain === 'hotkeys' ? 'Hotkeys reset to their defaults.' :
        domain === 'release-lock' ? 'Lock released. Its strokes were taken off the rule\'s stroke count.' : 'Reset complete.';
```

Find:
```
  section = createStatsSection('Adaptive practice', 'Clears what the app has learned');
```
Replace with:
```
  section = createStatsSection('Stroke lock', 'Ends a lock early');
  const strokeLock = practicePreferences ? practicePreferences.getLock() : null;
  if (strokeLock) {
    const confirmingRelease = statsDrawerState.pendingResetDomain === 'release-lock';
    appendResetRow(section, 'Release lock', 'release-lock', confirmingRelease ?
        `Are you sure? The ${strokeLock.done.toLocaleString()} strokes drawn under this lock are scrapped: they are taken off the rule's stroke count. The Strokes total and your drawing stay as they are.` :
        `Ends the lock now (${strokeLock.done.toLocaleString()} of ${strokeLock.goal.toLocaleString()} strokes drawn) and scraps its progress.`);
  } else {
    section.appendChild(createStatsElement('div', 'settings-reset-description', 'No lock is running.'));
  }
  resetGroup.appendChild(section);
  section = createStatsSection('Adaptive practice', 'Clears what the app has learned');
```

### 6.8 Stylesheet: the stepped slider and the frozen checkbox row `css/utility-views.css`

Find:
```
.mini-slider-text-inverted { color:var(--bg-color); clip-path:inset(0 calc(100% - var(--slider-fill, 0%)) 0 0); }
```
Replace with:
```
.mini-slider-text-inverted { color:var(--bg-color); clip-path:inset(0 calc(100% - var(--slider-fill, 0%)) 0 0); }
/* Stepped mini slider (the stroke lock goal): a step button each side. See docs/DESIGN_LANGUAGE.md, "Mini slider". */
.mini-stepper { display:flex; flex:0 0 auto; align-items:center; gap:6px; }
.mini-step { appearance:none; position:relative; flex:0 0 28px; width:28px; height:28px; padding:0; border:1px solid var(--panel-border); border-radius:6px; background:var(--surface-1); color:var(--text-color); cursor:pointer; opacity:var(--opacity-muted); transition:background-color 90ms var(--ease-out-quart), opacity 90ms var(--ease-out-quart), border-color 90ms var(--ease-out-quart); }
.mini-step:hover, .mini-step:focus-visible { background:var(--surface-2); opacity:1; outline:none; }
.mini-step:focus-visible { border-color:var(--border-strong); }
.mini-step::before { content:''; position:absolute; top:50%; left:50%; width:6px; height:6px; border-left:1px solid currentColor; border-bottom:1px solid currentColor; }
.mini-step-down::before { margin-left:2px; transform:translate(-50%, -50%) rotate(45deg); }
.mini-step-up::before { margin-left:-2px; transform:translate(-50%, -50%) rotate(-135deg); }
.settings-option-row.is-locked { opacity:var(--opacity-faint); }
.rules-lock-holder { padding-top:2px; }
```

### 6.9 Stylesheet: frozen chips and buttons `css/prompt-card.css`

Find:
```
.prompt-trace-toggle[aria-pressed="true"] { opacity:1; background:var(--surface-2); }
```
Replace with:
```
.prompt-trace-toggle[aria-pressed="true"] { opacity:1; background:var(--surface-2); }
/* Stroke lock: a frozen control stays readable and does nothing. The chosen one keeps its look; the others drop to faint and ignore hover. */
.prompt-mode-button.is-locked, .prompt-secondary-button.is-locked { cursor:default; }
.prompt-mode-button.is-locked:not([aria-pressed="true"]), .prompt-secondary-button.is-locked:not([aria-pressed="true"]) { opacity:var(--opacity-faint); background:var(--surface-1); }
```

### 6.10 Overview: the carve-out and the lock `docs/PROJECT_OVERVIEW.md`

Find:
```
The stroke ripple plays once when a prompt is completed, and is the same every time. It is a plain "a prompt was completed" moment and must not be tied to how well the stroke was drawn, a score, a streak or any other progress measure.
```
Replace with:
```
The stroke ripple plays once when a prompt is completed, and is the same every time. It is a plain "a prompt was completed" moment and must not be tied to how well the stroke was drawn, a score, a streak or any other progress measure.

**The one carve-out: the stroke lock.** The owner may commit to a rule on purpose. From the Rules view the owner picks how many strokes (1 to 2000) to lock the open rule for; until that many strokes have been drawn under it, the rule wording, the prompt category, the perspective mode and Trace are frozen (Stop and Skip on a running prompt stay free). The owner sets the rule and the goal; the app never suggests, sets or raises a threshold. Reaching the goal is never rewarded or marked: the lock simply lifts, with no message, sound, animation, streak or score. The only reward is the stroke count. It is a commitment the owner makes, not a level the app gates: the owner can always end it early with Release lock (Settings, under Reset data), which scraps the strokes drawn under it.
```

Find:
```
  - **Past rules** section: each closed rule with its stroke count and start and end dates.
```
Replace with:
```
  - **Past rules** section: each closed rule with its stroke count and start and end dates.
  - **Stroke lock** (`appendRuleLockControls`, `syncLockControls`, `js/app/19-rules-notes.js`; the data is `lock` in the preferences record): while a rule is open and no lock runs, the Current rule card has a stepped mini slider (1 to 2000 strokes, a step button on each side, the wheel over it steps too; it starts at 100 because it has to start somewhere) and a Lock rule button that asks once more (Cancel, or Lock for N strokes). While locked: the wording box is read-only, Save wording, Start new rule and Stop rule are gone, the card shows a Locked row (`done of goal strokes`), the prompt category chips, the Trace button, the Settings Enable tracing by default checkbox and the perspective Off, 1, 2 and 3 buttons do nothing (the ones not selected are faint). Trace opacity and width, Edit points, Randomize, Stop and Skip stay free. Each stroke that counts in Strokes also counts toward the goal; at the goal the lock lifts without any sign. **Release lock** (Settings, Reset data, Stroke lock; two presses, the second row says what is scrapped) ends it early and takes the strokes drawn under it off the rule's stroke count; the Strokes total, the perspective counts, the history and the drawing are not changed.
```

Find:
```
  perspective: { strokes: { off: 0, one: 0, two: 0, three: 0 }, lines: { x: 8, y: 8, z: 8 }, strength: 25 },   // perspective guides: strokes drawn in each mode, lines from each point, strength in percent; optional on load: saves and backups without it load as these defaults
```
Replace with:
```
  lock: null,            // the stroke lock: null, or { ruleId, goal, done } for the open rule (goal 1 to 2000, done below goal); optional on load: saves and backups without it load as null (no lock)
  perspective: { strokes: { off: 0, one: 0, two: 0, three: 0 }, lines: { x: 8, y: 8, z: 8 }, strength: 25 },   // perspective guides: strokes drawn in each mode, lines from each point, strength in percent; optional on load: saves and backups without it load as these defaults
```

Find:
```
`addRuleStroke`, `addInsight`,
```
Replace with:
```
`addRuleStroke`, `getLock`, `startLock`, `releaseLock`, `addInsight`,
```

Find:
```
`resetTracePreferences` changes only the `trace` field. Rules and insights are not touched by any reset row. The **Ripple when a prompt is completed** setting (`strokeRipple`) is not changed by any reset row either. `panelsRecede` is not changed by any reset row either. `speedBrush` and `penPressure` are not changed by any reset row either. The brush size (`brushSize`) is not changed by any reset row either. `thinnestLine` is not changed by any reset row either. `perspective` is not changed by any reset row either.
```
Replace with:
```
`resetTracePreferences` changes only the `trace` field. Rules and insights are not touched by any reset row. The **Ripple when a prompt is completed** setting (`strokeRipple`) is not changed by any reset row either. `panelsRecede` is not changed by any reset row either. `speedBrush` and `penPressure` are not changed by any reset row either. The brush size (`brushSize`) is not changed by any reset row either. `thinnestLine` is not changed by any reset row either. `perspective` is not changed by any reset row either. The stroke lock is changed only by Release lock; while it runs, Reset tracing preferences leaves Trace on or off as it is.
```

Find:
```
| Reset adaptive learning | the adaptive model and summaries | history, telemetry, settings and the drawing |
```
Replace with:
```
| Reset adaptive learning | the adaptive model and summaries | history, telemetry, settings and the drawing |
| Release lock (only while a stroke lock runs) | ends the lock and takes the strokes drawn under it off the rule's stroke count | the Strokes total, perspective counts, history, the drawing, everything else |
```

Find:
```
| Rules (`19-rules-notes.js`, `practice-preferences.js`) | the rule line text and count; Start rule, Save wording, Start new rule, Stop rule; the view has no Insights section and its title is Rules; the Past rules list; with the wording box empty it shows a faint suggestion; close the modal (Escape) and open Rules again: a different suggestion shows, and it stays the same after Save wording, Start rule or Stop rule and when you switch to another view and back without closing; reload the page: the suggestion is different again; typing hides it and deleting everything brings it back; the 24 suggestions cycle through with no repeat until all have shown; no Built-in rules section is shown; reload and check the rules are still there. |
```
Replace with:
```
| Rules (`19-rules-notes.js`, `practice-preferences.js`) | the rule line text and count; Start rule, Save wording, Start new rule, Stop rule; the view has no Insights section and its title is Rules; the Past rules list; with the wording box empty it shows a faint suggestion; close the modal (Escape) and open Rules again: a different suggestion shows, and it stays the same after Save wording, Start rule or Stop rule and when you switch to another view and back without closing; reload the page: the suggestion is different again; typing hides it and deleting everything brings it back; the 24 suggestions cycle through with no repeat until all have shown; no Built-in rules section is shown; reload and check the rules are still there. |
| Stroke lock (`19-rules-notes.js`, `22-mini-slider.js`, `practice-preferences.js`, `10-data-settings.js`, `06-prompt-lifecycle.js`, `26-perspective-guides.js`) | the full list is in section 8 of `docs/implementation-plans/ART_TRAINER_STROKE_LOCK_PLAN.md`: Rules view with an open rule shows Lock this rule for with a slider, step buttons and a wheel, Lock rule asks once more; while locked the chips, Trace, Settings Enable tracing and the perspective mode buttons do nothing, the wording box is read-only; the goal ending the lock shows nothing; Release lock scraps its strokes; reload, Export all and Import all keep the lock. |
```

Find:
```
- `19-rules-notes.js` — the current-rule line on the canvas and the Rules view in the stats modal.
```
Replace with:
```
- `19-rules-notes.js` — the current-rule line on the canvas and the Rules view in the stats modal. It also holds the stroke lock controls (`appendRuleLockControls`, `syncLockControls`).
```

Find:
```
- `22-mini-slider.js` — the mini slider used for Settings sliders (`createMiniSlider`).
```
Replace with:
```
- `22-mini-slider.js` — the mini slider used for Settings sliders (`createMiniSlider`). `createSteppedMiniSlider` adds a step button each side and the wheel (the stroke lock goal).
```

Find:
```
- **Perspective guide points are not in backups.** They are saved with the view (`art-trainer-view`), like the zoom. The counts and settings are in backups.
```
Replace with:
```
- **Perspective guide points are not in backups.** They are saved with the view (`art-trainer-view`), like the zoom. The counts and settings are in backups.
- **Stroke lock limits.** Releasing a lock early takes its strokes off the rule's count only; the Strokes total, the perspective counts and the history keep them, and the drawing is not touched. The lock is only for the open rule: while it runs the rule cannot be edited, stopped or replaced. The slider's starting value (100) is only where the control starts.
```

### 6.11 Design language: frozen controls and the stepped slider `docs/DESIGN_LANGUAGE.md`

Find:
```
- F12 (`body.ui-hidden`) hides the `.ui-element`s.
```
Replace with:
```
- F12 (`body.ui-hidden`) hides the `.ui-element`s.
- **Frozen controls (the stroke lock).** A control the lock freezes keeps its place and does nothing (`.is-locked`): the default arrow cursor; the selected chip or button keeps its normal look, the others drop to `--opacity-faint` on `--surface-1` and ignore hover. Nothing is announced, nothing animates, and nothing is dimmed beyond that. The Settings checkbox row is `--opacity-faint`.
```

Find:
```
- Arrows, PageUp/PageDown and Home/End work. There is no mouse-wheel handling on purpose, so a scrolling panel keeps scrolling.
```
Replace with:
```
- Arrows, PageUp/PageDown and Home/End work. There is no mouse-wheel handling on purpose, so a scrolling panel keeps scrolling.
- **Stepped slider** (`createSteppedMiniSlider`, the stroke lock goal) is the one exception: the wheel steps it one step a notch while the pointer is over it, and a step button sits on each side, 6px away: 28px square, 6px radius, 1px `--panel-border`, `--surface-1` at rest and `--surface-2` on hover and focus (90ms, ease-out quart), a 6px chevron of 1px lines at `--opacity-muted` (full on hover, `--border-strong` on keyboard focus). Left lowers by one step, right raises by one.
```

### 6.12 Version `config.js`

Edit by hand as in section 2. Nothing else in that file changes.

## 7. Do not

- Do not add a default goal that the app chooses for the owner, a suggestion, a recommended number, a preset button (such as 100, 500, 1000), a progress bar, a percentage, a message, a sound, an animation, a streak, a score or any mark when the goal is reached or when a lock is released.
- Do not make the lock gate anything else: no unlocking of features, no levels.
- Do not freeze Stop, Skip, the trace opacity and width sliders, Edit points, Randomize, Clear Canvas, notes, zoom, pan or the brush.
- Do not change the Strokes total, the perspective stroke counts, the history, the drawing or any other store when a lock is released: only the rule's own stroke count is changed.
- Do not add a storage key, and do not change `telemetry-codecs.js`, `data-backup.js` or `data-transaction.js`.
- Do not add a variable, a font, `backdrop-filter`, `prefers-reduced-motion` handling or a new animation.
- Do not use a native range input. Do not add wheel handling to any other slider.
- Do not add a build step, a module, a library or any network use. Do not commit.

## 8. Hand tests

1. Rules view with no rule: no lock controls. Start a rule: the Current rule card now shows "Lock this rule for", a bar showing `100 strokes` with a button each side, and a Lock rule button.
2. Press the right button: 101 strokes; the left button: 100 again; at 1 the left button does nothing and the text says `1 stroke`; at 2,000 the right button does nothing. Press or drag on the bar: the value follows. Hover over the bar and scroll the wheel: one step a notch (up raises it), and the Settings or stats panel does not scroll while the pointer is on the bar; scrolling elsewhere in the panel still scrolls. Arrow keys and Home and End still work. Tab reaches both buttons.
3. Press Lock rule: a note appears with the number, plus Cancel and `Lock for N strokes`. Changing the bar goes back to the Lock rule button. Cancel goes back. Nothing is locked yet.
4. Press `Lock for 3 strokes` (set 3 first). The card now shows a Locked row `0 of 3 strokes`, the wording box cannot be edited, Save wording, Start new rule and Stop rule are gone, and a note explains how to release. The rule line's tooltip shows the lock.
5. Frozen controls: the prompt chips (idle and running), the Trace button, the Settings checkbox Enable tracing by default (dimmed, cannot be changed), and the perspective Off, 1, 2 and 3 buttons do nothing when clicked; the selected ones look as before, the others are faint with no hover change. Reset tracing preferences (Settings) leaves Trace as it was. The Trace opacity and width sliders still work, Edit points and Randomize still work, Start practice, Stop and Skip still work, and the keys N and B still work.
6. Draw 3 strokes (each one that counts in Strokes): the Locked row goes 1, 2 (open the Rules view to see it), and after the third stroke everything is free again at once: no message, no sound, no animation; the chips, Trace and the perspective buttons are normal; the rule's stroke count went up by 3 and the wording box is editable. A stroke that does not count (a tap with no distance) does not move the lock.
7. Lock again for 5, draw 2 strokes, reload (Ctrl+F5): the lock is still there with 2 of 5 and the controls are still frozen. Export all, then Import all of that file: the lock comes back as in the file; an older backup without the field loads with no lock.
8. Release lock: Settings, Reset data, Stroke lock shows `Release lock` with the progress. Press Reset: the row text turns into an "Are you sure?" warning saying how many strokes are scrapped, with Cancel and a red `Release lock`. Cancel changes nothing. Press `Release lock`: the lock is gone, the message says the strokes were taken off the rule's count, the rule's stroke count is lower by exactly the lock's progress, the Strokes total and perspective counts are unchanged, and the drawing is unchanged. With no lock, the Stroke lock section says "No lock is running." and has no button.
9. While locked, Start rule, Stop rule and Save wording cannot be reached (the buttons are not shown); a rule cannot be changed any other way. After release or completion they work again.
10. A window about 400px wide: the Lock row (label, buttons and bar) does not overflow the card sideways (it may wrap).
11. Hotkeys still do not fire while a step button or the slider has keyboard focus (Space, E, `[`, `-`, `M`, Ctrl+Z).
12. The console shows no error, at start-up with and without a lock saved.
