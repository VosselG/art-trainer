# Art Trainer: rule and lock in one step plan

Written 2026-12-04 by the planner (Sonnet). The implementer (Haiku) applies it and does not commit.

## 1. Why

Today a rule and its lock are two steps: Start rule, then (optionally) Lock rule with its own counter, plus Save wording, Start new rule and Stop rule, and two stroke counts (the rule's and the lock's). The owner wants one step and one counter.

New behaviour:

- **A rule exists only as a locked rule.** The Start rule, Start new rule, Stop rule and Save wording buttons are gone. The Rules view with no rule running is one card, Lock a rule: the wording box, a row for each choice the lock freezes (Prompts, Perspective, Trace, each a strip of buttons that applies at once, so choosing is part of locking), the goal slider (1 to 2000, as before) and the Lock rule button. Lock rule asks once more (Cancel, or Lock for N strokes) with a line that names the choices being frozen.
- **One counter**, counted from that press: `done/goal` (for example `0/100`). It is shown on the Rule button on the command bar (`#rule-line-count`) and in the Rules view.
- **At the goal the rule closes by itself** and moves to Past rules. Nothing is shown, played or marked (the stroke lock carve-out in `docs/PROJECT_OVERVIEW.md` section 1 is unchanged: no reward, no streak, no message).
- **Release lock** (Settings, Reset data) now ends the lock early and keeps the rule in Past rules, with its wording, tagged `Not counted · reset at 24/100` (the strokes drawn so far over the goal). It no longer takes strokes off a count, because the rule's count and the lock's count are the same number.
- **While locked** (unchanged): the rule wording, the prompt category, the perspective mode and Trace are frozen; Skip, Stop, Trace opacity and width, Edit points and Randomize stay free.
- Prompt category strip: the category can only change while no prompt is running (the existing chips already work that way), so while a prompt runs that strip shows the frozen look and a tooltip.
- **Old data.** A save or backup made before this plan loads without loss. An old closed rule keeps its count and has no goal (it shows `N strokes`). An old open rule that had a lock becomes the locked rule: its goal is the lock's goal and its count is what was drawn under the lock. An old open rule with no lock is moved to Past rules when the record loads (it has no goal, so it cannot be a locked rule). A lock record in an old file is read once and dropped; new records have no `lock` field.

## 2. Version

By hand in `config.js`: raise the minor number by one and set the patch to 0 (a behaviour change), whatever it is when you apply this plan. Name the new version in the completion summary. Write the number nowhere else.

## 3. Files that may change

- `js/practice/practice-preferences.js`
- `js/app/19-rules-notes.js`
- `js/app/10-data-settings.js`
- `css/utility-views.css`
- `docs/DESIGN_LANGUAGE.md`
- `docs/PROJECT_OVERVIEW.md`
- `docs/WORDING_GLOSSARY.md`
- `config.js` (by hand, section 2)

## 4. How it works

The open rule (the last rule, `endedAtMs` null) IS the lock. Each rule item gets two fields: `goal` (1 to 2000, or null on rules made before this plan) and `released` (true when it was ended with Release lock). `getLock()` keeps its name and shape (`{ ruleId, goal, done }`) but is now derived from the open rule (`done` is its `strokes`), so the guards in `06-prompt-lifecycle.js`, `26-perspective-guides.js`, `13-render-and-strokes.js` and the Trace checkbox in `10-data-settings.js` keep working unchanged. The separate `lock` field of the preferences record is gone; the loader (`validate`) folds an old one into the open rule. There is no new storage key, and the backup code needs no change because it validates through `validate`.

## 5. Edits

Apply in order. Every Find must match exactly once.

### 5.1 The preferences record `js/practice/practice-preferences.js`

Find:
```
hotkeys: Object.freeze({}), lock: null, perspective:
```
Replace with:
```
hotkeys: Object.freeze({}), perspective:
```

Find:
```
  function validateRules(value) {
    if (value === undefined) return { nextId: 1, items: [] };
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const { nextId, items } = value;
    if (!Number.isSafeInteger(nextId) || nextId < 1 || !Array.isArray(items) || items.length > MAX_RULES) return null;
    const seen = new Set();
    const clean = [];
    let openCount = 0;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
      const { id, text, startedAtMs, endedAtMs, strokes } = item;
      if (!Number.isSafeInteger(id) || id < 1 || id >= nextId || seen.has(id)) return null;
      if (typeof text !== 'string' || text.trim().length < 1 || text.trim().length > MAX_RULE_TEXT) return null;
      if (!Number.isFinite(startedAtMs) || startedAtMs < 0) return null;
      if (endedAtMs !== null && (!Number.isFinite(endedAtMs) || endedAtMs < startedAtMs)) return null;
      if (!Number.isSafeInteger(strokes) || strokes < 0) return null;
      if (endedAtMs === null) {
        openCount += 1;
        if (i !== items.length - 1) return null;
      }
      seen.add(id);
      clean.push({ id, text, startedAtMs, endedAtMs, strokes });
    }
    if (openCount > 1) return null;
    return { nextId, items: clean };
  }
```
Replace with:
```
  // rules: items { id, text, startedAtMs, endedAtMs, strokes, goal, released }. A rule is a locked rule: goal (1 to 2000) is the stroke goal it was locked for, strokes counts from the press.
  // goal is null on rules made before the rule and the lock became one step. released is true when the owner ended the lock early (Release lock): the rule keeps its strokes and goal and is tagged as not counted.
  // legacyLock is the old separate lock record ({ ruleId, goal, done }) of a save made before: it is folded into its open rule (goal = the lock goal, strokes = what was drawn under the lock).
  // An open rule must have a goal and fewer strokes than it; an old open rule without a lock, or one at its goal, is closed at nowMs.
  function validateRules(value, legacyLock, nowMs) {
    if (value === undefined) return legacyLock ? null : { nextId: 1, items: [] };
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const { nextId, items } = value;
    if (!Number.isSafeInteger(nextId) || nextId < 1 || !Array.isArray(items) || items.length > MAX_RULES) return null;
    const seen = new Set();
    const clean = [];
    let openCount = 0;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
      const { id, text, startedAtMs, endedAtMs, strokes } = item;
      const goal = item.goal === undefined ? null : item.goal;
      const released = item.released === undefined ? false : item.released;
      if (!Number.isSafeInteger(id) || id < 1 || id >= nextId || seen.has(id)) return null;
      if (typeof text !== 'string' || text.trim().length < 1 || text.trim().length > MAX_RULE_TEXT) return null;
      if (!Number.isFinite(startedAtMs) || startedAtMs < 0) return null;
      if (endedAtMs !== null && (!Number.isFinite(endedAtMs) || endedAtMs < startedAtMs)) return null;
      if (!Number.isSafeInteger(strokes) || strokes < 0) return null;
      if (goal !== null && (!Number.isInteger(goal) || goal < MIN_LOCK_GOAL || goal > MAX_LOCK_GOAL)) return null;
      if (typeof released !== 'boolean' || (released && (goal === null || endedAtMs === null))) return null;
      if (endedAtMs === null) {
        openCount += 1;
        if (i !== items.length - 1) return null;
      }
      seen.add(id);
      clean.push({ id, text, startedAtMs, endedAtMs, strokes, goal, released });
    }
    if (openCount > 1) return null;
    const last = clean[clean.length - 1];
    const open = last && last.endedAtMs === null ? last : null;
    if (legacyLock && (!open || open.goal !== null || open.id !== legacyLock.ruleId)) return null;
    if (open) {
      if (legacyLock) { open.goal = legacyLock.goal; open.strokes = legacyLock.done; }
      else if (open.goal === null || open.strokes >= open.goal) open.endedAtMs = Math.max(nowMs, open.startedAtMs);
    }
    return { nextId, items: clean };
  }
```

Find:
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
```
Replace with:
```
  // The old lock record of a save made before the rule and the lock became one step: null (none), false (invalid) or { ruleId, goal, done }. validateRules folds it into the open rule; it is never written again.
  function validateLegacyLock(value) {
    if (value === undefined || value === null) return null;
    if (typeof value !== 'object' || Array.isArray(value)) return false;
    const { ruleId, goal, done } = value;
    if (!Number.isSafeInteger(ruleId) || !Number.isInteger(goal) || goal < MIN_LOCK_GOAL || goal > MAX_LOCK_GOAL) return false;
    if (!Number.isInteger(done) || done < 0 || done >= goal) return false;
    return { ruleId, goal, done };
  }
```

Find:
```
  function validate(value) {
```
Replace with:
```
  function validate(value, nowMs = Date.now()) {
```

Find:
```
    const rules = validateRules(value.rules);
    if (!rules) return null;
```
Replace with:
```
    const legacyLock = validateLegacyLock(value.lock);
    if (legacyLock === false) return null;
    const rules = validateRules(value.rules, legacyLock, nowMs);
    if (!rules) return null;
```

Find:
```
    const lock = validateLock(value.lock, rules);
    if (lock === false) return null;
    return { version
```
Replace with:
```
    return { version
```

Find:
```
hotkeys, lock, perspective };
```
Replace with:
```
hotkeys, perspective };
```

Find:
```
      // While the stroke lock runs, Trace stays as it is (the other trace settings, opacity and width, stay free).
      if (data.lock && patch.enabled
```
Replace with:
```
      // While the stroke lock runs, Trace stays as it is (the other trace settings, opacity and width, stay free).
      if (lockedNow() && patch.enabled
```

Find:
```
    function startRule(text, nowMs = Date.now()) {
      if (data.lock) return false;
      const clean = normalizeRuleText(text);
      if (!clean) return false;
      const items = data.rules.items.map(item => ({ ...item }));
      const open = currentRuleIndex();
      if (open !== -1) items[open].endedAtMs = Math.max(nowMs, items[open].startedAtMs);
      items.push({ id: data.rules.nextId, text: clean, startedAtMs: nowMs, endedAtMs: null, strokes: 0 });
      return commitRules({ nextId: data.rules.nextId + 1, items });
    }
    function setCurrentRuleText(text) {
      if (data.lock) return false;
      const open = currentRuleIndex();
      const clean = normalizeRuleText(text);
      if (open === -1 || !clean) return false;
      const items = data.rules.items.map(item => ({ ...item }));
      items[open].text = clean;
      return commitRules({ nextId: data.rules.nextId, items });
    }
    function endRule(nowMs = Date.now()) {
      if (data.lock) return false;
      const open = currentRuleIndex();
      if (open === -1) return false;
      const items = data.rules.items.map(item => ({ ...item }));
      items[open].endedAtMs = Math.max(nowMs, items[open].startedAtMs);
      return commitRules({ nextId: data.rules.nextId, items });
    }
    function addRuleStroke() {
      const open = currentRuleIndex();
      if (open === -1) return false;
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
Replace with:
```
    // A rule is always a locked rule: lockRule makes it, it closes by itself at its goal (addRuleStroke), and Release lock ends it early. So the open rule is the lock.
    function lockedNow() { return currentRuleIndex() !== -1; }
    // Makes a rule and locks it in one step. The goal is the owner's: the app never picks one.
    function lockRule(text, goal, nowMs = Date.now()) {
      if (lockedNow()) return false;
      const clean = normalizeRuleText(text);
      if (!clean || !Number.isInteger(goal) || goal < MIN_LOCK_GOAL || goal > MAX_LOCK_GOAL) return false;
      const items = data.rules.items.map(item => ({ ...item }));
      items.push({ id: data.rules.nextId, text: clean, startedAtMs: nowMs, endedAtMs: null, strokes: 0, goal, released: false });
      return commitRules({ nextId: data.rules.nextId + 1, items });
    }
    function addRuleStroke(nowMs = Date.now()) {
      const open = currentRuleIndex();
      if (open === -1) return false;
      const rule = data.rules.items[open];
      rule.strokes += 1;
      // At the goal the rule closes into Past rules by itself (no message, no mark).
      if (rule.strokes >= rule.goal) rule.endedAtMs = Math.max(nowMs, rule.startedAtMs);
      dirty = true; queue(); return true;
    }
    // The lock is the open rule: { ruleId, goal, done } while it runs (done is the strokes drawn since the press), null otherwise.
    function getLock() {
      const open = currentRuleIndex();
      if (open === -1) return null;
      const rule = data.rules.items[open];
      return { ruleId: rule.id, goal: rule.goal, done: rule.strokes };
    }
    // Ends the lock early. The rule stays in Past rules with its wording and the strokes drawn so far, tagged as released (not counted).
    function releaseLock(nowMs = Date.now()) {
      const open = currentRuleIndex();
      if (open === -1) return false;
      const items = data.rules.items.map(item => ({ ...item }));
      items[open].endedAtMs = Math.max(nowMs, items[open].startedAtMs);
      items[open].released = true;
      return commitRules({ nextId: data.rules.nextId, items });
    }
```

Find:
```
const keepTraceOn=data.lock?data.trace.enabled
```
Replace with:
```
const keepTraceOn=lockedNow()?data.trace.enabled
```

Find:
```
startRule, setCurrentRuleText, endRule, addRuleStroke, getLock, startLock, releaseLock,
```
Replace with:
```
lockRule, addRuleStroke, getLock, releaseLock,
```

### 5.2 The rule line and the Rules view `js/app/19-rules-notes.js`

Find:
```
    count.textContent = current.strokes.toLocaleString();
    count.hidden = false;
    line.classList.add('has-rule');
    const lock = practicePreferences?.getLock?.() || null;
    line.title = lock ? `${current.text}\nLocked: ${lock.done.toLocaleString()} of ${lock.goal.toLocaleString()} strokes` : current.text;
```
Replace with:
```
    count.textContent = `${current.strokes.toLocaleString()}/${current.goal.toLocaleString()}`;
    count.hidden = false;
    line.classList.add('has-rule');
    line.title = `${current.text}\nLocked: ${current.strokes.toLocaleString()} of ${current.goal.toLocaleString()} strokes`;
```

Find:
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
  const prefs = practicePreferences?.snapshot();
  const current = currentRuleOf(prefs);
  const items = prefs ? prefs.rules.items : [];

  const section = createStatsSection('Current rule', current ? `since ${formatRuleDate(current.startedAtMs)}` : '');
  const lock = practicePreferences?.getLock?.() || null;
  if (current) appendStatsTotal(section, 'Strokes', current.strokes.toLocaleString());
  if (lock) appendStatsTotal(section, 'Locked', `${lock.done.toLocaleString()} of ${lock.goal.toLocaleString()} strokes`);
  container.appendChild(section);

  const textarea = createStatsElement('textarea', 'rules-textarea');
  textarea.maxLength = 400;
  textarea.value = current ? current.text : '';
  textarea.readOnly = !!lock;
  textarea.placeholder = RULE_SUGGESTIONS[ruleSuggestionIndex];
  textarea.setAttribute?.('aria-label', 'Rule');
  section.appendChild(textarea);

  const runAction = action => {
    if (action !== 'stop' && !textarea.value.trim()) {
      textarea.focus?.();
      return;
    }
    let ok = false;
    if (action === 'save') ok = practicePreferences.setCurrentRuleText(textarea.value);
    else if (action === 'start') ok = practicePreferences.startRule(textarea.value);
    else if (action === 'stop') ok = practicePreferences.endRule();
    if (!ok) return;
    practicePreferences.flush();
    updateRuleLine();
    renderStatsDrawer();
  };
  const makeButton = (label, action) => {
    const button = createStatsElement('button', 'settings-button', label);
    button.type = 'button';
    button.addEventListener('click', () => runAction(action));
    return button;
  };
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

  const past = items.filter(item => item.endedAtMs !== null).reverse();
  const pastSection = createStatsSection('Past rules', past.length ? String(past.length) : 'No data yet');
  for (const item of past) {
    const row = createStatsElement('div', 'rules-past-row');
    row.appendChild(createStatsElement('div', 'rules-past-text', item.text));
    row.appendChild(createStatsElement('div', 'rules-past-meta', `${item.strokes.toLocaleString()} strokes · ${formatRuleDate(item.startedAtMs)} – ${formatRuleDate(item.endedAtMs)}`));
    pastSection.appendChild(row);
  }
  container.appendChild(pastSection);
}
```
Replace with:
```
// The rule and the stroke lock are one step (docs/PROJECT_OVERVIEW.md, section 1). The owner writes the rule, chooses the prompt category, the perspective mode and Trace it is drawn under, picks how many strokes to lock it for,
// and presses Lock rule (it asks once more). The app never suggests a number (the slider starts at 100 only because it has to start somewhere),
// and nothing is shown or played when the goal is reached: the rule just moves to Past rules.
let ruleLockGoalDraft = 100;
let ruleWordingDraft = '';
const RULE_PROMPT_CHOICES = [['line', 'Line'], ['angle', 'Corner'], ['arch', 'Arch'], ['spiral', 'Spiral'], ['figure8', 'Figure-8'], ['parallel', 'Parallel lines'], ['shape', '2D Shape'], ['form', '3D Form'], ['mixed', 'Mixed']];
const RULE_PERSPECTIVE_CHOICES = [[0, 'Off'], [1, '1 point'], [2, '2 points'], [3, '3 points']];
const RULE_TRACE_CHOICES = [[false, 'Off'], [true, 'On']];

// What is chosen now, read from the real controls (the prompt chips, the perspective mode and the Trace preference), so the Rules view and the rest of the screen always agree.
function currentPromptChoice() {
  const found = RULE_PROMPT_CHOICES.find(([chip]) => document.getElementById(`prompt-category-${chip}`)?.getAttribute('aria-pressed') === 'true');
  return found ? found[0] : 'mixed';
}
function currentPerspectiveChoice() {
  return typeof perspectiveState !== 'undefined' ? perspectiveState.mode : 0;
}
function currentTraceChoice() {
  return !!(practicePreferences && practicePreferences.snapshot().trace.enabled);
}
function ruleChoiceName(choices, value) {
  const found = choices.find(([v]) => v === value);
  return found ? found[1] : '';
}

// One row of the lock card: a label and a strip of buttons. selected is the value shown as chosen; choose(value) applies it. frozenTitle (when given) shows the strip in the frozen look of docs/DESIGN_LANGUAGE.md section 7.
function appendRuleChoiceRow(section, label, choices, selected, choose, frozenTitle) {
  const row = createStatsElement('div', 'rules-choice-row');
  row.appendChild(createStatsElement('span', 'settings-slider-label', label));
  const strip = createStatsElement('div', 'stats-map-modes rules-choice-strip');
  for (const [value, text] of choices) {
    const button = createStatsElement('button', `stats-subnav-button${value === selected ? ' is-selected' : ''}${frozenTitle ? ' is-locked' : ''}`, text);
    button.type = 'button';
    button.setAttribute('aria-pressed', value === selected ? 'true' : 'false');
    if (frozenTitle) button.title = frozenTitle;
    else button.addEventListener('click', () => { if (value !== selected) choose(value); });
    strip.appendChild(button);
  }
  row.appendChild(strip);
  section.appendChild(row);
}

// The card shown while no rule runs: wording, the three choices, the goal and Lock rule.
function renderLockRuleCard(container) {
  const section = createStatsSection('Lock a rule');
  container.appendChild(section);

  const textarea = createStatsElement('textarea', 'rules-textarea');
  textarea.maxLength = 400;
  textarea.value = ruleWordingDraft;
  textarea.placeholder = RULE_SUGGESTIONS[ruleSuggestionIndex];
  textarea.setAttribute?.('aria-label', 'Rule');
  textarea.addEventListener('input', () => { ruleWordingDraft = textarea.value; });
  section.appendChild(textarea);

  const promptRunning = typeof promptSession !== 'undefined' && promptSession.snapshot().state !== 'idle';
  appendRuleChoiceRow(section, 'Prompts', RULE_PROMPT_CHOICES, currentPromptChoice(), chip => {
    document.getElementById(`prompt-category-${chip}`)?.click();
    renderStatsDrawer();
  }, promptRunning ? 'Stop the running prompt to change the category' : '');
  appendRuleChoiceRow(section, 'Perspective', RULE_PERSPECTIVE_CHOICES, currentPerspectiveChoice(), mode => {
    if (typeof setPerspectiveMode === 'function' && setPerspectiveMode(mode)) renderStatsDrawer();
  });
  appendRuleChoiceRow(section, 'Trace', RULE_TRACE_CHOICES, currentTraceChoice(), on => {
    if (typeof changeTracePreferences === 'function' && changeTracePreferences({ enabled: on })) renderStatsDrawer();
  });

  const goalRow = createStatsElement('div', 'settings-slider-row');
  goalRow.appendChild(createStatsElement('span', 'settings-slider-label', 'Lock for'));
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
    actions.appendChild(makeButton('Lock rule', () => {
      if (!textarea.value.trim()) { textarea.focus?.(); return; }
      showConfirm();
    }));
    holder.appendChild(actions);
  };
  const showConfirm = () => {
    holder.textContent = '';
    const goal = ruleLockGoalDraft;
    const prompts = ruleChoiceName(RULE_PROMPT_CHOICES, currentPromptChoice());
    const perspective = ruleChoiceName(RULE_PERSPECTIVE_CHOICES, currentPerspectiveChoice());
    const trace = ruleChoiceName(RULE_TRACE_CHOICES, currentTraceChoice());
    holder.appendChild(createStatsElement('div', 'stats-overview-note',
      `This locks the rule wording, the prompt category (${prompts}), the perspective mode (${perspective}) and Trace (${trace}) until ${goal.toLocaleString()} ${goal === 1 ? 'stroke is' : 'strokes are'} drawn under the rule. Skip and Stop on a running prompt stay free. Only Release lock in Settings, under Reset data, ends it early, and the rule then stays in Past rules, marked as not counted.`));
    const actions = createStatsElement('div', 'settings-backup-actions');
    actions.appendChild(makeButton('Cancel', showIdle));
    actions.appendChild(makeButton(`Lock for ${goal.toLocaleString()} ${goal === 1 ? 'stroke' : 'strokes'}`, () => {
      if (!practicePreferences || !practicePreferences.lockRule(textarea.value, goal)) { textarea.focus?.(); showIdle(); return; }
      ruleWordingDraft = '';
      practicePreferences.flush();
      syncLockControls();
      renderStatsDrawer();
    }));
    holder.appendChild(actions);
  };
  goalRow.appendChild(createSteppedMiniSlider({
    label: 'Lock goal in strokes',
    min: PracticePreferences.MIN_LOCK_GOAL, max: PracticePreferences.MAX_LOCK_GOAL, step: 1,
    value: ruleLockGoalDraft,
    format: (n) => `${n.toLocaleString()} ${n === 1 ? 'stroke' : 'strokes'}`,
    onInput: (n) => { ruleLockGoalDraft = n; showIdle(); }
  }));
  section.appendChild(goalRow);
  section.appendChild(holder);
  showIdle();
}

// The card shown while a rule runs: the wording (read-only), the one counter and a note.
function renderLockedRuleCard(container, current) {
  const section = createStatsSection('Current rule', `since ${formatRuleDate(current.startedAtMs)}`);
  section.appendChild(createStatsElement('div', 'rules-locked-text', current.text));
  appendStatsTotal(section, 'Strokes', `${current.strokes.toLocaleString()}/${current.goal.toLocaleString()}`);
  section.appendChild(createStatsElement('div', 'stats-overview-note',
    'This rule is locked until its stroke goal is reached, and then it moves to Past rules. The prompt category, the perspective mode and Trace are locked with it. To end the lock early, use Release lock in Settings, under Reset data: the rule stays in Past rules, marked as not counted.'));
  container.appendChild(section);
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
  const prefs = practicePreferences?.snapshot();
  const current = currentRuleOf(prefs);
  const items = prefs ? prefs.rules.items : [];

  if (current) renderLockedRuleCard(container, current);
  else renderLockRuleCard(container);

  const past = items.filter(item => item.endedAtMs !== null).reverse();
  const pastSection = createStatsSection('Past rules', past.length ? String(past.length) : 'No data yet');
  for (const item of past) {
    const row = createStatsElement('div', `rules-past-row${item.released ? ' is-released' : ''}`);
    row.appendChild(createStatsElement('div', 'rules-past-text', item.text));
    const dates = `${formatRuleDate(item.startedAtMs)} – ${formatRuleDate(item.endedAtMs)}`;
    const count = item.goal === null ? `${item.strokes.toLocaleString()} strokes` : `${item.strokes.toLocaleString()}/${item.goal.toLocaleString()} strokes`;
    const meta = item.released ? `Not counted · reset at ${item.strokes.toLocaleString()}/${item.goal.toLocaleString()} · ${dates}` : `${count} · ${dates}`;
    row.appendChild(createStatsElement('div', 'rules-past-meta', meta));
    pastSection.appendChild(row);
  }
  container.appendChild(pastSection);
}
```

### 5.3 Release lock in Settings `js/app/10-data-settings.js`

Find:
```
domain === 'release-lock' ? 'Lock released. Its strokes were taken off the rule\'s stroke count.' : 'Reset complete.';
```
Replace with:
```
domain === 'release-lock' ? 'Lock released. The rule stays in Past rules, marked as not counted.' : 'Reset complete.';
```

Find:
```
        `Are you sure? The ${strokeLock.done.toLocaleString()} strokes drawn under this lock are scrapped: they are taken off the rule's stroke count. The Strokes total and your drawing stay as they are.` :
        `Ends the lock now (${strokeLock.done.toLocaleString()} of ${strokeLock.goal.toLocaleString()} strokes drawn) and scraps its progress.`);
```
Replace with:
```
        `Are you sure? The rule moves to Past rules, marked as not counted (reset at ${strokeLock.done.toLocaleString()}/${strokeLock.goal.toLocaleString()}). The Strokes total and your drawing stay as they are.` :
        `Ends the lock now (${strokeLock.done.toLocaleString()} of ${strokeLock.goal.toLocaleString()} strokes drawn). The rule stays in Past rules, marked as not counted.`);
```

### 5.4 The styles `css/utility-views.css`

Find:
```
.rules-lock-holder { padding-top:2px; }
```
Replace with:
```
.rules-lock-holder { padding-top:2px; }
.rules-choice-row { padding:6px 0; }
.rules-choice-row > .settings-slider-label { display:block; padding-bottom:4px; }
.rules-choice-strip .stats-subnav-button.is-locked { cursor:default; }
.rules-choice-strip .stats-subnav-button.is-locked:not(.is-selected) { opacity:var(--opacity-faint); background:var(--surface-1); }
.rules-locked-text { padding:8px 0 4px; font-size:var(--font-sm); line-height:1.4; overflow-wrap:anywhere; white-space:pre-wrap; }
.rules-past-row.is-released .rules-past-text { opacity:var(--opacity-muted); }
```

### 5.5 The design language `docs/DESIGN_LANGUAGE.md`

Find:
```
The direction rose is 200px (160px under 640px wide).
```
Replace with:
```
The direction rose is 200px (160px under 640px wide).
- **Rules view.** One card above Past rules. With no rule running it is the Lock a rule card: the wording box (the Rules text box: `--surface-1`, 1px `--panel-border`, 6px radius), then a row for each choice (Prompts, Perspective, Trace: a label at `--opacity-muted` over a strip, section 13 Strip), the goal slider (section 11) and the Lock rule button. A choice strip applies at once, and the Prompts strip takes the frozen look of section 7 (selected keeps its look, the others `--opacity-faint` on `--surface-1`, no hover) while a prompt runs, because the category cannot change then. While a rule runs it is the Current rule card: the wording, a Strokes row reading `done/goal` and a note. A Past rules row shows its count as `done/goal strokes` (`N strokes` for rules from before goals); a released rule shows `Not counted · reset at 24/100` and its wording at `--opacity-muted`. No new values.
```

### 5.6 The overview `docs/PROJECT_OVERVIEW.md`

Find:
```
From the Rules view the owner picks how many strokes (1 to 2000) to lock the open rule for; until that many strokes have been drawn under it,
```
Replace with:
```
From the Rules view the owner writes a rule, chooses the prompt category, the perspective mode and Trace, picks how many strokes (1 to 2000) to lock it for and presses Lock rule: a rule exists only as a locked rule, and its one counter runs from that press. Until that many strokes have been drawn under it,
```

Find:
```
the lock simply lifts, with no message, sound, animation, streak or score.
```
Replace with:
```
the lock simply lifts and the rule moves to Past rules, with no message, sound, animation, streak or score.
```

Find:
```
which scraps the strokes drawn under it.
```
Replace with:
```
which keeps the rule in Past rules, marked as not counted.
```

Find:
```
the rule text, or `Set a rule`, and the stroke count `#rule-line-count`;
```
Replace with:
```
the rule text, or `Set a rule`, and the progress `done/goal` (for example `0/100`) in `#rule-line-count`;
```

Find:
```
- **Current rule.** The Rule button on the command bar shows the open rule and how many strokes have been drawn under it. Clicking it opens **Rules**.
```
Replace with:
```
- **Current rule.** The Rule button on the command bar shows the locked rule and its progress as `done/goal` (for example `0/100`). Clicking it opens **Rules**.
```

Find:
```
  - **Current rule** section: "since <date>" and the **Strokes** count. A text box (400 characters at most) holds the wording.
```
Replace with:
```
  - **Current rule** section (while a rule runs): the wording, read-only, a Strokes row reading `done/goal` and a note. With no rule running the view shows the **Lock a rule** card instead (see Stroke lock below).
```

Find:
```
  - Buttons when a rule is open: **Save wording**, **Start new rule**, **Stop rule**. When none is open: **Start rule**. A rule must have wording before it can be started or saved.
```
Replace with:
```
  - There are no Start rule, Start new rule, Stop rule or Save wording buttons: a rule is made by Lock rule and ends by itself at its goal, or by Release lock.
```

Find:
```
  - **Past rules** section: each closed rule with its stroke count and start and end dates.
```
Replace with:
```
  - **Past rules** section: each closed rule with its wording and its count (`done/goal strokes`; `N strokes` for rules from before goals) and start and end dates. A rule ended with Release lock shows `Not counted · reset at 24/100`.
```

Find:
```
  - **Stroke lock** (`appendRuleLockControls`, `syncLockControls`, `js/app/19-rules-notes.js`; the data is `lock` in the preferences record): while a rule is open and no lock runs, the Current rule card has a stepped mini slider (1 to 2000 strokes, a step button on each side (hold one to repeat), the wheel over it steps too; it starts at 100 because it has to start somewhere) and a Lock rule button that asks once more (Cancel, or Lock for N strokes). While locked: the wording box is read-only, Save wording, Start new rule and Stop rule are gone, the card shows a Locked row (`done of goal strokes`), the prompt category chips, the Trace button, the Settings Enable tracing by default checkbox and the perspective Off, 1, 2 and 3 buttons do nothing (the ones not selected are faint). Trace opacity and width, Edit points, Randomize, Stop and Skip stay free. Each stroke that counts in Strokes also counts toward the goal; at the goal the lock lifts without any sign. **Release lock** (Settings, Reset data, Stroke lock; two presses, the second row says what is scrapped) ends it early and takes the strokes drawn under it off the rule's stroke count; the Strokes total, the perspective counts, the history and the drawing are not changed.
```
Replace with:
```
  - **Stroke lock** (`renderLockRuleCard`, `renderLockedRuleCard`, `syncLockControls`, `js/app/19-rules-notes.js`; the data is the `goal` and `released` fields of the rule in the preferences record): with no rule running the **Lock a rule** card has the wording box (400 characters at most, with the ghost suggestion), a strip each for the prompt category, the perspective mode and Trace (each applies at once, so choosing is part of locking; the Prompts strip is frozen while a prompt runs), a stepped mini slider (1 to 2000 strokes, a step button on each side (hold one to repeat), the wheel over it steps too; it starts at 100 because it has to start somewhere) and a Lock rule button that asks once more (Cancel, or Lock for N strokes, with a line naming the choices that get frozen). Locking makes the rule and the lock in one step, and its one counter (`strokes`, from the press) is shown as `done/goal`. While locked: the wording is read-only and there is no way to edit, stop or replace the rule, the prompt category chips, the Trace button, the Settings Enable tracing by default checkbox and the perspective Off, 1, 2 and 3 buttons do nothing (the ones not selected are faint). Trace opacity and width, Edit points, Randomize, Stop and Skip stay free. Each stroke that counts in Strokes also counts toward the goal; at the goal the rule closes into Past rules without any sign. **Release lock** (Settings, Reset data, Stroke lock; two presses) ends it early: the rule stays in Past rules with its wording, tagged `Not counted · reset at 24/100`; the Strokes total, the perspective counts, the history and the drawing are not changed.
```

Find:
```
  lock: null,            // the stroke lock: null, or { ruleId, goal, done } for the open rule (goal 1 to 2000, done below goal); optional on load: saves and backups without it load as null (no lock)

```
Replace with:
```

```

Find:
```
  rules: { nextId: 1, items: [ { id, text, startedAtMs, endedAtMs, strokes } ] },
```
Replace with:
```
  rules: { nextId: 1, items: [ { id, text, startedAtMs, endedAtMs, strokes, goal, released } ] },   // a rule is a locked rule: goal 1 to 2000 (null on rules from before goals), strokes counted from the press, released true when ended with Release lock; the open rule is the stroke lock
```

Find:
```
- `strokes` is a non-negative whole number.
```
Replace with:
```
- `strokes` is a non-negative whole number. `goal` is `null` or a whole number from 1 to 2000, and `released` is a boolean (`true` only on a closed rule with a goal); both are optional on load (missing = `null` and `false`).
- An open rule must have a goal and fewer strokes than it. A record that breaks this is repaired on load, not refused: an open rule with no goal, or at its goal, is closed.
- **Old `lock` field.** A save or backup made before rules and the lock became one step may carry `lock: { ruleId, goal, done }`. It is read once and folded into its open rule (goal = the lock goal, strokes = `done`) and is never written again; a `lock` that does not match the open rule makes the record invalid, as before.
```

Find:
```
`startRule`, `setCurrentRuleText`, `endRule`, `addRuleStroke`, `getLock`, `startLock`, `releaseLock`,
```
Replace with:
```
`lockRule`, `addRuleStroke`, `getLock` (derived from the open rule), `releaseLock`,
```

Find:
```
| Release lock (only while a stroke lock runs) | ends the lock and takes the strokes drawn under it off the rule's stroke count | the Strokes total, perspective counts, history, the drawing, everything else |
```
Replace with:
```
| Release lock (only while a stroke lock runs) | ends the lock; the rule moves to Past rules tagged as not counted | the rule's wording and strokes, the Strokes total, perspective counts, history, the drawing, everything else |
```

Find:
```
3. A button calls the matching `practicePreferences` method: `startRule(text)`, `setCurrentRuleText(text)` (Save wording) or `endRule()` (Stop rule). The method validates the change and returns `false` if it is refused.
```
Replace with:
```
3. Lock rule (after its confirm) calls `practicePreferences.lockRule(text, goal)`, which validates the change and returns `false` if it is refused. A stroke that counts calls `addRuleStroke()`, which closes the rule at its goal; Release lock calls `releaseLock()`.
```

Find:
```
| Rules (`19-rules-notes.js`, `practice-preferences.js`) | the Rule button's text and count; Start rule, Save wording, Start new rule, Stop rule; the view has no Insights section
```
Replace with:
```
| Rules (`19-rules-notes.js`, `practice-preferences.js`) | the Rule button's text and its `done/goal` count; the view with no rule shows only Lock a rule (wording, Prompts, Perspective, Trace, the goal slider, Lock rule) and no Start rule, Save wording, Start new rule or Stop rule; the view has no Insights section
```

Find:
```
and it stays the same after Save wording, Start rule or Stop rule and when you switch
```
Replace with:
```
and it stays the same after locking a rule, choosing a strip button or releasing a lock, and when you switch
```

Find:
```
| Stroke lock (`19-rules-notes.js`, `22-mini-slider.js`, `practice-preferences.js`, `10-data-settings.js`, `06-prompt-lifecycle.js`, `26-perspective-guides.js`) | the full list is in section 8 of `docs/implementation-plans/ART_TRAINER_STROKE_LOCK_PLAN.md`: Rules view with an open rule shows Lock this rule for with a slider, step buttons and a wheel, Lock rule asks once more; while locked the chips, Trace, Settings Enable tracing and the perspective mode buttons do nothing, the wording box is read-only; the goal ending the lock shows nothing; Release lock scraps its strokes; reload, Export all and Import all keep the lock. |
```
Replace with:
```
| Stroke lock (`19-rules-notes.js`, `22-mini-slider.js`, `practice-preferences.js`, `10-data-settings.js`, `06-prompt-lifecycle.js`, `26-perspective-guides.js`) | the full list is in section 6 of `docs/implementation-plans/ART_TRAINER_RULE_LOCK_ONE_STEP_PLAN.md`: with no rule the Rules view is one Lock a rule card; its strips change the prompt category, perspective mode and Trace at once; Lock rule asks once more and names the choices; the Rule button then reads `0/100` and counts up with each counting stroke; while locked the chips, Trace, Settings Enable tracing and the perspective mode buttons do nothing and the wording is read-only; at the goal the rule moves to Past rules with no sign; Release lock keeps the rule in Past rules tagged `Not counted · reset at N/goal`; reload, Export all and Import all keep it, and an old backup with a `lock` loads. |
```

Find:
```
- **Stroke lock limits.** Releasing a lock early takes its strokes off the rule's count only; the Strokes total, the perspective counts and the history keep them, and the drawing is not touched. The lock is only for the open rule: while it runs the rule cannot be edited, stopped or replaced. The slider's starting value (100) is only where the control starts.
```
Replace with:
```
- **Stroke lock limits.** Releasing a lock early keeps the rule in Past rules tagged as not counted (the tag is a label: the Strokes total, the perspective counts and the history keep the strokes, and the drawing is not touched). A rule cannot be edited, stopped or replaced while it runs. A save from before rules and the lock became one step loses nothing, but an old open rule that had no lock is moved to Past rules when the record loads (it has no goal). The slider's starting value (100) is only where the control starts.
```

Find:
```
It also holds the stroke lock controls (`appendRuleLockControls`, `syncLockControls`).
```
Replace with:
```
It also holds the Lock a rule card and the stroke lock controls (`renderLockRuleCard`, `renderLockedRuleCard`, `syncLockControls`).
```

### 5.7 The wording glossary `docs/WORDING_GLOSSARY.md`

Find:
```
| Rules that were replaced or stopped | **Past rules** | — |
```
Replace with:
```
| Rules that reached their stroke goal or were released | **Past rules** (a released rule is tagged **Not counted**, with **reset at 24/100**) | — |
| Making a rule, which also locks it | **Lock rule** (there is no Start rule, Start new rule, Stop rule or Save wording) | Start rule, Stop rule |
```

### 5.8 The version `config.js`

Raise the minor number of `version` by one and set the patch to 0, as in section 2.

## 6. Hand-test

1. Fresh state with no rule: Rule button on the command bar reads `Set a rule` with no count. Click it: the Rules view shows one card, Lock a rule, with the wording box (ghost suggestion), the Prompts, Perspective and Trace strips, the Lock for slider and a Lock rule button, then Past rules. No Start rule, Save wording, Start new rule or Stop rule anywhere.
2. Click Lock rule with the wording box empty: the box takes focus and nothing else happens. Type a rule, click Lock rule: a note names the prompt category, perspective mode and Trace being frozen; Cancel returns to the button.
3. Choose Corner in Prompts: the strip updates and so does the prompt card on the right (Corner is pressed). Choose 2 points in Perspective: the bottom box and the canvas guides follow. Choose On in Trace: the Trace setting is on. Choose back as you like; the strips always show what the rest of the screen shows. Start a prompt: the Prompts strip shows the frozen look (the rest faint, no hover) and says to stop the running prompt; Stop the prompt and open the view again: the strip works.
4. Move the slider (a step button, hold a step button, the wheel): the note's number follows. Press Lock for N strokes: the view becomes Current rule with the wording, a Strokes row `0/N` and a note. The Rule button reads `0/N`. The chips, Trace button, perspective Off/1/2/3 buttons and Settings Enable tracing do nothing; Skip, Stop, Trace opacity and width, Edit points and Randomize still work.
5. Draw strokes that count (each also raises the Strokes total in the bottom box): the Rule button and the Rules view count `1/N`, `2/N`. A stroke with no length does not count.
6. Set the goal to 2 at step 4 (a fresh lock) and draw 2 strokes: on the second the rule disappears from the Rule button (it reads `Set a rule`), the chips and buttons unfreeze, and Past rules lists the rule as `2/2 strokes` with its dates. No message, sound, animation or mark.
7. Lock a new rule with goal 5, draw 3 strokes, then Settings, Reset data, Stroke lock, Release lock (two presses): the second shows `reset at 3/5`. After it, Past rules lists the rule with its wording dimmed and `Not counted · reset at 3/5`; the Rule button reads `Set a rule`; the Strokes total in the bottom box and the drawing are unchanged.
8. Hold the right mouse button to write a note while a rule is locked and while none is: the note saves as before (a note written while locked belongs to no rule once it closes).
9. Reload with a locked rule: it is still locked with the same count. Settings, Export all, then Import all: the lock and count come back; an export taken before this plan (one with a `lock`) imports and shows that lock as the running rule with `done/goal`; an old backup whose open rule has no lock imports and shows that rule in Past rules as `N strokes`.
10. Open the Rules view at about 400px wide: the strips wrap and nothing overflows. No error in the console.

## 7. What not to do

- Do not change the preferences record's storage key, the backup code (`telemetry-codecs.js`, `data-backup.js`, `data-transaction.js`) or `13-render-and-strokes.js`, `06-prompt-lifecycle.js`, `26-perspective-guides.js`: they keep calling `getLock()` and `addRuleStroke()`, whose names and results stay compatible.
- Do not add a message, sound, animation, mark, streak or score at the goal, and do not suggest or pick a goal (the 100 on the slider is only where it starts).
- Do not add a new colour, radius or duration, and do not write the version number in any document.
- Do not keep the Start rule, Start new rule, Stop rule or Save wording code paths.
