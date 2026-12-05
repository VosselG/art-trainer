# Art Trainer: rule lock flow plan (the choice rows are drafts, Stop is locked, the goal notice)

Written 2026-12-05 by the planner (Sonnet). The implementer (Haiku) applies it and does not commit. Apply it AFTER the Trace at rest, Slider hold, Rule lock one step, Bottom box cleanup and Notes overhaul plans: its Finds are written against the code as those plans leave it.

## 1. Why

Three things the owner asked for on the Rules view and the stroke lock:

1. **The three choice rows (Prompts, Perspective, Trace) are only fields of the rule.** Today picking a choice in the lock card applies it at once (the real chip, the perspective mode, Trace), so the screen changes before anything is locked. Now each strip only records the choice; nothing on the screen is touched until **Lock rule** is pressed (then the three choices are applied and locked in the same step; if the lock is refused they are put back). If a prompt is already running, its category wins and the Prompts strip is frozen, as now. Picking a chip on the prompt card itself drops the Prompts draft, and changing the perspective mode or Trace somewhere else drops that draft (the strip shows the real value again). Where the perspective points sit is not part of the rule: Edit points and Randomize stay free, also while locked.
2. **While a rule is locked the card shows no chips and Stop is locked.** The nine category chips are replaced by one plain line such as `Line · locked by rule`; the chips come back when the lock ends or is released. Stop (the button and its hotkey) does nothing while a rule runs, because Stop means "go back to the category menu" and the rule fixes the category. Skip stays free.
3. **A quiet goal notice.** When a stroke closes a rule at its goal:
   - if the command bar is open, the Rule button reads `Rule done · 100/100` (the goal twice) and its text fades from yellow `#FCCF22` to white over 1 second;
   - if the command bar is resting as a thin bar, its top line glows yellow all at once (not a ripple travelling along it) and fades out over 1 second;
   - the words stay until Rules is opened or a new rule is locked; nothing is stored; Release lock gives no notice.
   - It is one new colour variable, `--notice`, the one exception to "no accent colour". No sound, no score, no streak, and it never says anything about how well you drew.

## 2. Version

By hand in `config.js`: raise the minor number by one and set the patch to 0 (a behaviour change), whatever it is when you apply this plan (for example `0.25.0` becomes `0.26.0`). Name the new version in the completion summary. Write the number nowhere else.

## 3. Files that may change

- `index.html`
- `css/base-and-toolbar.css`
- `css/hud.css`
- `css/prompt-card.css`
- `js/app/05-prompt-card.js`
- `js/app/06-prompt-lifecycle.js`
- `js/app/13-render-and-strokes.js`
- `js/app/19-rules-notes.js`
- `docs/DESIGN_LANGUAGE.md`
- `docs/PROJECT_OVERVIEW.md`
- `config.js` (by hand, section 2)

## 4. Edits

Apply in order. Every Find must match exactly once. Match the file's line endings (the repo uses CRLF).

### 4.1 The notice colour `css/base-and-toolbar.css`

Find:
```
  --danger-border: rgba(255, 85, 85, 0.3);
```
Replace with:
```
  --danger-border: rgba(255, 85, 85, 0.3);
  --notice: #FCCF22;
```

### 4.2 The locked line and the glow element `index.html`

Find:
```
        <button id="prompt-randomize" class="prompt-primary-button" type="button">Start practice</button>
```
Replace with:
```
        <div id="prompt-locked-category" class="prompt-locked-category" hidden></div>
        <button id="prompt-randomize" class="prompt-primary-button" type="button">Start practice</button>
```

Find:
```
  <button id="rotation-reset-btn" class="rotation-reset-btn ui-element" aria-label="Reset rotation" title="Reset rotation" hidden>
```
Replace with:
```
  <div id="rule-done-glow" class="rule-done-glow" aria-hidden="true"></div>

  <button id="rotation-reset-btn" class="rotation-reset-btn ui-element" aria-label="Reset rotation" title="Reset rotation" hidden>
```

### 4.3 The locked line `css/prompt-card.css`

Find:
```
.prompt-idle[hidden], .prompt-active[hidden] { display:none; }
```
Replace with:
```
.prompt-idle[hidden], .prompt-active[hidden], .prompt-category-selector[hidden], .prompt-locked-category[hidden] { display:none; }
/* While a rule is locked the nine category chips are replaced by this one plain line (docs/DESIGN_LANGUAGE.md, section 7). */
.prompt-locked-category { padding:6px 0; text-align:center; font-size:var(--font-xs); font-weight:600; opacity:var(--opacity-muted); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
```

### 4.4 The notice styles `css/hud.css`

Find:
```
.cmd-rule.has-rule { opacity: var(--opacity-secondary); }
```
Replace with:
```
.cmd-rule.has-rule, .cmd-rule.is-rule-done { opacity: var(--opacity-secondary); }
```

Find:
```
.cmd-rule-count[hidden] { display: none; }
```
Replace with:
```
.cmd-rule-count[hidden] { display: none; }

/* Goal notice (docs/DESIGN_LANGUAGE.md, section 9). Open bar: the Rule button's text fades from --notice to white over 1s.
   Resting bar: its top line glows --notice once. The glow is a sibling laid by script (announceRuleDone, js/app/19-rules-notes.js), not a child of the bar,
   because the bar clips its children and is dimmed at rest. */
.cmd-rule.is-rule-done-fresh .cmd-rule-text, .cmd-rule.is-rule-done-fresh .cmd-rule-count { animation: rule-done-text 1000ms var(--ease-out-quart); }
@keyframes rule-done-text { from { color: var(--notice); } }
.rule-done-glow { position: fixed; z-index: 101; height: 2px; border-radius: 1px; background: var(--notice); box-shadow: 0 0 8px var(--notice); opacity: 0; pointer-events: none; }
.rule-done-glow.is-playing { animation: rule-done-glow 1000ms var(--ease-out-quart); }
@keyframes rule-done-glow { from { opacity: 1; } to { opacity: 0; } }
```

Find:
```
/* F12: hide the interface. The tracing ghost (#trace-reference-layer) is not listed, so it stays. */
```
Replace with:
```
body.ui-hidden .rule-done-glow { display: none; }

/* F12: hide the interface. The tracing ghost (#trace-reference-layer) is not listed, so it stays. */
```

### 4.5 The locked line on the prompt card `js/app/05-prompt-card.js`

Find:
```
function renderPromptCard() {
```
Replace with:
```
// While a rule is locked the nine category chips are replaced by one plain line naming the locked category (docs/DESIGN_LANGUAGE.md, section 7). Called by renderPromptCard and syncLockControls.
function updatePromptLockedLine() {
  const locked = !!practicePreferences?.getLock?.();
  const selector = document.getElementById('prompt-category-selector');
  const line = document.getElementById('prompt-locked-category');
  if (selector) selector.hidden = locked;
  if (!line) return;
  line.hidden = !locked;
  if (!locked) return;
  const pressed = document.querySelector('.prompt-category-chip[aria-pressed="true"]');
  const name = pressed && pressed.firstChild ? pressed.firstChild.textContent.trim() : 'Mixed';
  line.textContent = `${name} · locked by rule`;
}
function renderPromptCard() {
```

Find:
```
  renderTraceReference(snap);
```
Replace with:
```
  renderTraceReference(snap);
  updatePromptLockedLine();
```

### 4.6 Stop is locked, and a chip click drops the draft `js/app/06-prompt-lifecycle.js`

Find:
```
function stopActivePrompt() {
```
Replace with:
```
function stopActivePrompt() {
  // Stop ends the prompt and goes back to the category chips; while a rule is locked the category is fixed, so Stop is locked too (the button and its key). Skip stays free.
  if (practicePreferences?.getLock?.()) return false;
```

Find:
```
const [category,mode]=promptChipChoices[chip];
```
Replace with:
```
if(typeof clearRuleCategoryDraft==='function')clearRuleCategoryDraft();const [category,mode]=promptChipChoices[chip];
```

### 4.7 The goal notice is shown when the goal is reached `js/app/13-render-and-strokes.js`

Find:
```
        // When this stroke reached the lock's goal, the lock has just lifted: unmark the frozen controls.
        if (lockedBefore && !practicePreferences.getLock() && typeof syncLockControls === 'function') syncLockControls();
```
Replace with:
```
        // When this stroke reached the lock's goal, the lock has just lifted: unmark the frozen controls and show the goal notice.
        if (lockedBefore && !practicePreferences.getLock()) {
          if (typeof syncLockControls === 'function') syncLockControls();
          if (typeof announceRuleDone === 'function') announceRuleDone();
        }
```

### 4.8 The rule line, the notice, the draft and the lock card `js/app/19-rules-notes.js`

The notice state, before the rule line function.

Find:
```
function updateRuleLine() {
```
Replace with:
```
// Set when a stroke closes a rule at its goal (announceRuleDone); the Rule button then reads "Rule done · N/N" until Rules is opened or a new rule is locked. Not stored.
let ruleDoneNotice = null;

function updateRuleLine() {
```

Find:
```
    line.classList.add('has-rule');
```
Replace with:
```
    ruleDoneNotice = null;
    line.classList.remove('is-rule-done', 'is-rule-done-fresh');
    line.classList.add('has-rule');
```

Find:
```
    text.textContent = 'Set a rule';
```
Replace with:
```
    if (ruleDoneNotice) {
      const done = ruleDoneNotice.goal.toLocaleString();
      text.textContent = 'Rule done ·';
      count.textContent = `${done}/${done}`;
      count.hidden = false;
      line.classList.remove('has-rule');
      line.classList.add('is-rule-done');
      line.title = `Rule done: ${done} of ${done} strokes drawn`;
      return;
    }
    line.classList.remove('is-rule-done', 'is-rule-done-fresh');
    text.textContent = 'Set a rule';
```

The notice itself, before the suggestions.

Find:
```
// Suggested wordings. One is shown at a time as the ghost text (placeholder) of an empty wording box.
```
Replace with:
```
// The goal notice (docs/DESIGN_LANGUAGE.md, section 9). Called once, by finishStroke, when a stroke has just closed a rule at its goal. Release lock does not call it.
// The Rule button reads "Rule done · N/N" with its text fading from --notice to white; if the command bar is resting as a thin bar, its top line glows --notice once instead (the text is hidden then).
function announceRuleDone() {
  const items = practicePreferences ? practicePreferences.snapshot().rules.items : [];
  const last = items[items.length - 1];
  if (!last || last.endedAtMs === null || last.released || last.goal === null) return;
  ruleDoneNotice = { goal: last.goal };
  updateRuleLine();
  const line = document.getElementById('rule-line');
  if (line) {
    line.classList.remove('is-rule-done-fresh');
    void line.offsetWidth;
    line.classList.add('is-rule-done-fresh');
  }
  const bar = document.getElementById('command-bar');
  const glow = document.getElementById('rule-done-glow');
  if (!bar || !glow) return;
  const resting = !bar.classList.contains('is-expanded') && window.matchMedia('(hover: hover)').matches;
  if (!resting) return;
  const rect = bar.getBoundingClientRect();
  glow.style.left = `${rect.left + 6}px`;
  glow.style.top = `${rect.top}px`;
  glow.style.width = `${Math.max(0, rect.width - 12)}px`;
  glow.classList.remove('is-playing');
  void glow.offsetWidth;
  glow.classList.add('is-playing');
}

// Suggested wordings. One is shown at a time as the ghost text (placeholder) of an empty wording box.
```

Find:
```
// and nothing is shown or played when the goal is reached: the rule just moves to Past rules.
```
Replace with:
```
// and nothing is played when the goal is reached: the rule moves to Past rules and announceRuleDone shows the one quiet notice.
```

The drafts (category, perspective mode, Trace).

Find:
```
const RULE_TRACE_CHOICES = [[false, 'Off'], [true, 'On']];
```
Replace with:
```
const RULE_TRACE_CHOICES = [[false, 'Off'], [true, 'On']];

// The three strips of the lock card only choose the rule's settings: nothing on the screen changes until Lock rule is pressed.
// null means "use what the screen shows". Picking a chip on the card itself drops the category draft (06-prompt-lifecycle.js calls clearRuleCategoryDraft).
// The perspective and Trace drafts remember the real value they were made on top of ({ value, base }); once the real value is changed somewhere else the draft is ignored.
let ruleCategoryDraft = null;
let rulePerspectiveDraft = null;
let ruleTraceDraft = null;
function clearRuleCategoryDraft() { ruleCategoryDraft = null; }
```

Find:
```
function currentPerspectiveChoice() {
```
Replace with:
```
// The category the lock card shows as chosen: the draft, unless a prompt is running (its category cannot change, so it wins) or there is no draft.
function draftPromptChoice() {
  const running = typeof promptSession !== 'undefined' && promptSession.snapshot().state !== 'idle';
  return running || ruleCategoryDraft === null ? currentPromptChoice() : ruleCategoryDraft;
}
function currentPerspectiveChoice() {
```

The draft readers, after the current readers.

Find:
```
function ruleChoiceName(choices, value) {
```
Replace with:
```
// The values the lock card shows as chosen: the draft while it still sits on the real value it was made on, otherwise the real value.
function draftPerspectiveChoice() {
  const current = currentPerspectiveChoice();
  return rulePerspectiveDraft && rulePerspectiveDraft.base === current ? rulePerspectiveDraft.value : current;
}
function draftTraceChoice() {
  const current = currentTraceChoice();
  return ruleTraceDraft && ruleTraceDraft.base === current ? ruleTraceDraft.value : current;
}
function ruleChoiceName(choices, value) {
```

The Perspective and Trace rows.

Find:
```
  appendRuleChoiceRow(section, 'Perspective', RULE_PERSPECTIVE_CHOICES, currentPerspectiveChoice(), mode => {
    if (typeof setPerspectiveMode === 'function' && setPerspectiveMode(mode)) renderStatsDrawer();
  });
  appendRuleChoiceRow(section, 'Trace', RULE_TRACE_CHOICES, currentTraceChoice(), on => {
    if (typeof changeTracePreferences === 'function' && changeTracePreferences({ enabled: on })) renderStatsDrawer();
  });
```
Replace with:
```
  appendRuleChoiceRow(section, 'Perspective', RULE_PERSPECTIVE_CHOICES, draftPerspectiveChoice(), mode => {
    rulePerspectiveDraft = { value: mode, base: currentPerspectiveChoice() };
    renderStatsDrawer();
  });
  appendRuleChoiceRow(section, 'Trace', RULE_TRACE_CHOICES, draftTraceChoice(), on => {
    ruleTraceDraft = { value: on, base: currentTraceChoice() };
    renderStatsDrawer();
  });
```

The Prompts row.

Find:
```
  appendRuleChoiceRow(section, 'Prompts', RULE_PROMPT_CHOICES, currentPromptChoice(), chip => {
    document.getElementById(`prompt-category-${chip}`)?.click();
    renderStatsDrawer();
```
Replace with:
```
  appendRuleChoiceRow(section, 'Prompts', RULE_PROMPT_CHOICES, draftPromptChoice(), chip => {
    ruleCategoryDraft = chip;
    renderStatsDrawer();
```

The confirm text and the Lock handler.

Find:
```
    const prompts = ruleChoiceName(RULE_PROMPT_CHOICES, currentPromptChoice());
```
Replace with:
```
    const prompts = ruleChoiceName(RULE_PROMPT_CHOICES, draftPromptChoice());
```

Find:
```
    const perspective = ruleChoiceName(RULE_PERSPECTIVE_CHOICES, currentPerspectiveChoice());
    const trace = ruleChoiceName(RULE_TRACE_CHOICES, currentTraceChoice());
```
Replace with:
```
    const perspective = ruleChoiceName(RULE_PERSPECTIVE_CHOICES, draftPerspectiveChoice());
    const trace = ruleChoiceName(RULE_TRACE_CHOICES, draftTraceChoice());
```

Find:
```
Skip and Stop on a running prompt stay free.
```
Replace with:
```
Skip on a running prompt stays free, and Stop is locked with the rule.
```

Find:
```
      if (!practicePreferences || !practicePreferences.lockRule(textarea.value, goal)) { textarea.focus?.(); showIdle(); return; }
      ruleWordingDraft = '';
```
Replace with:
```
      // The chosen category, perspective mode and Trace go onto the screen now, just before the lock (those controls ignore changes once locked); if anything is refused they are all put back and the drafts stay.
      const before = { prompt: currentPromptChoice(), perspective: currentPerspectiveChoice(), trace: currentTraceChoice() };
      const wanted = { prompt: draftPromptChoice(), perspective: draftPerspectiveChoice(), trace: draftTraceChoice() };
      const refuse = () => {
        if (currentTraceChoice() !== before.trace && typeof changeTracePreferences === 'function') changeTracePreferences({ enabled: before.trace });
        if (currentPerspectiveChoice() !== before.perspective && typeof setPerspectiveMode === 'function') setPerspectiveMode(before.perspective);
        if (currentPromptChoice() !== before.prompt) document.getElementById(`prompt-category-${before.prompt}`)?.click();
        ruleCategoryDraft = wanted.prompt;
        textarea.focus?.(); showIdle();
      };
      if (wanted.prompt !== before.prompt) document.getElementById(`prompt-category-${wanted.prompt}`)?.click();
      if (wanted.perspective !== before.perspective && !(typeof setPerspectiveMode === 'function' && setPerspectiveMode(wanted.perspective))) { refuse(); return; }
      if (wanted.trace !== before.trace && !(typeof changeTracePreferences === 'function' && changeTracePreferences({ enabled: wanted.trace }))) { refuse(); return; }
      if (!practicePreferences || !practicePreferences.lockRule(textarea.value, goal)) { refuse(); return; }
      ruleWordingDraft = '';
      ruleCategoryDraft = null;
      rulePerspectiveDraft = null;
      ruleTraceDraft = null;
```

The locked card note.

Find:
```
The prompt category, the perspective mode and Trace are locked with it.
```
Replace with:
```
The prompt category, the perspective mode and Trace are locked with it, and so is Stop on a running prompt (Skip stays free). When the goal is reached the Rule button reads Rule done until you open Rules.
```

The frozen controls.

Find:
```
// Called after a lock starts or ends. Marks the controls the lock freezes (the prompt chips and Trace; the perspective buttons are marked by updatePerspectivePanel).
```
Replace with:
```
// Called after a lock starts or ends. Marks the controls the lock freezes (Stop and Trace; the perspective buttons are marked by updatePerspectivePanel) and swaps the prompt chips for the locked line (updatePromptLockedLine).
```

Find:
```
  document.getElementById('prompt-trace-toggle')?.classList.toggle('is-locked', locked);
```
Replace with:
```
  document.getElementById('prompt-trace-toggle')?.classList.toggle('is-locked', locked);
  document.getElementById('prompt-stop')?.classList.toggle('is-locked', locked);
  if (typeof updatePromptLockedLine === 'function') updatePromptLockedLine();
```

Opening Rules clears the notice.

Find:
```
function renderRulesView(container) {
```
Replace with:
```
function renderRulesView(container) {
  if (ruleDoneNotice) { ruleDoneNotice = null; updateRuleLine(); }
```

The glow's cleanup.

Find:
```
document.getElementById('rule-line')?.addEventListener('click', () => openUtilityStatsDrawer('rules'));
```
Replace with:
```
document.getElementById('rule-line')?.addEventListener('click', () => openUtilityStatsDrawer('rules'));
document.getElementById('rule-done-glow')?.addEventListener('animationend', (e) => e.currentTarget.classList.remove('is-playing'));
```

### 4.9 Design language `docs/DESIGN_LANGUAGE.md`

Find:
```
| `--danger-border` | `rgba(255, 85, 85, 0.3)` | border of Clear on hover and of a confirming button |
```
Replace with:
```
| `--danger-border` | `rgba(255, 85, 85, 0.3)` | border of Clear on hover and of a confirming button |
| `--notice` | `#FCCF22` | the goal notice only (section 9): the glow on a resting command bar and the starting colour of the Rule button's text |
```

Find:
```
There is no accent colour. The interface is white on black; red is used only for destructive actions.
```
Replace with:
```
There is no accent colour, with one quiet exception: `--notice` (yellow), used only for the goal notice (section 9). Otherwise the interface is white on black; red is used only for destructive actions.
```

Find:
```
Nothing is announced, nothing animates, and nothing is dimmed beyond that.
```
Replace with:
```
Stop on the prompt card is frozen the same way (the button and its key); Skip stays free. While a rule is locked the nine category chips are not drawn: one plain line, `.prompt-locked-category` (for example `Line · locked by rule`), takes their place, centred, `--font-xs`, 600, `--opacity-muted`, with no fill or border. Nothing is announced, nothing animates, and nothing is dimmed beyond that.
```

Find:
```
- **Notes title cutout:** the glyph path and its size and place (700px, centred) are set in
```
Replace with:
```
- **Goal notice glow:** `.rule-done-glow` is a 2px `--notice` line with an 8px `--notice` glow (`box-shadow`), laid by script over the resting command bar's top edge; the glow is not a panel shadow (section 9).
- **Notes title cutout:** the glyph path and its size and place (700px, centred) are set in
```

Find:
```
The Rule button is the same button with the rule text at weight 400 and the stroke count at 600.
```
Replace with:
```
The Rule button is the same button with the rule text at weight 400 and the stroke count at 600.
- **Goal notice.** When a stroke closes a rule at its goal (never on Release lock), the Rule button reads `Rule done · N/N` (the goal twice) in its normal look (`--opacity-secondary`) until Rules is opened or a new rule is locked; it is not stored. Its text fades from `--notice` to `--text-color` over 1000ms, ease-out quart. If the command bar is resting (a 12px bar, its buttons hidden) at that moment, its top line glows instead: `#rule-done-glow` is a 2px `--notice` line with an 8px `--notice` glow, inset 6px at each end like the edge line, shown all at once (not travelling) and faded out over 1000ms, ease-out quart. It is a sibling of the bar, not a child, because the bar clips its children and is dimmed at rest. F12 hides it. No sound, no score, never tied to how well a stroke was drawn.
```

Find:
```
A choice strip applies at once, and the Prompts strip takes the frozen look of section 7 (selected keeps its look, the others `--opacity-faint` on `--surface-1`, no hover) while a prompt runs, because the category cannot change then.
```
Replace with:
```
The three strips only choose the rule's settings: nothing on the screen (the prompt card, the perspective guides, the trace guide) changes until Lock rule is pressed, and each strip shows the real choice until one is picked here. The Prompts strip takes the frozen look of section 7 (selected keeps its look, the others `--opacity-faint` on `--surface-1`, no hover) while a prompt runs, because the category cannot change then.
```

### 4.10 Project overview `docs/PROJECT_OVERVIEW.md`

Find:
```
(Stop and Skip on a running prompt stay free)
```
Replace with:
```
(Skip on a running prompt stays free; Stop is frozen too)
```

Find:
```
Reaching the goal is never rewarded or marked: the lock simply lifts and the rule moves to Past rules, with no message, sound, animation, streak or score. The only reward is the stroke count.
```
Replace with:
```
Reaching the goal is never rewarded: the lock lifts and the rule moves to Past rules, with no sound, score or streak, and the only reward is the stroke count. The one mark is a quiet notice that the rule is done (the Rule button reads `Rule done · 100/100` with its text fading from yellow, or, if the command bar is resting, its top line glows yellow for a second); it says nothing about how well you drew, is not stored, and goes when you open Rules or lock a new rule. Release lock gives none.
```

Find:
```
  - **Stop** (`#prompt-stop`, a square icon in the middle, tooltip "Stop") ends the prompt.
```
Replace with:
```
  - **Stop** (`#prompt-stop`, a square icon in the middle, tooltip "Stop") ends the prompt. While a rule is locked Stop does nothing (the button and its key) and the category chips are replaced by one line such as `Line · locked by rule`; Skip still works.
```

Find:
```
- **Current rule.** The Rule button on the command bar shows the locked rule and its progress as `done/goal` (for example `0/100`). Clicking it opens **Rules**.
```
Replace with:
```
- **Current rule.** The Rule button on the command bar shows the locked rule and its progress as `done/goal` (for example `0/100`). Clicking it opens **Rules**. When the goal is reached it reads `Rule done · 100/100` (text fading from yellow `--notice` over a second) until Rules is opened or a new rule is locked; if the bar is resting, its top line glows yellow once instead (`announceRuleDone`, `js/app/19-rules-notes.js`). Release lock shows none.
```

Find:
```
a strip each for the prompt category, the perspective mode and Trace (each applies at once, so choosing is part of locking; the Prompts strip is frozen while a prompt runs)
```
Replace with:
```
a strip each for the prompt category, the perspective mode and Trace (the strips only choose; nothing on the screen changes until Lock rule is pressed, and the Prompts strip is frozen while a prompt runs; where the perspective points sit is not part of the rule: Edit points and Randomize stay free)
```

Find:
```
the prompt category chips, the Trace button, the Settings Enable tracing by default checkbox
```
Replace with:
```
the prompt category chips (replaced on the card by one plain line such as `Line · locked by rule`), Stop on the prompt card and its key, the Trace button, the Settings Enable tracing by default checkbox
```

Find:
```
Trace opacity and width, Edit points, Randomize, Stop and Skip stay free.
```
Replace with:
```
Trace opacity and width, Edit points, Randomize and Skip stay free.
```

Find:
```
at the goal the rule closes into Past rules without any sign.
```
Replace with:
```
at the goal the rule closes into Past rules and the goal notice shows (see Current rule).
```

Find:
```
at the goal the rule moves to Past rules with no sign;
```
Replace with:
```
at the goal the rule moves to Past rules and the goal notice shows (see the rule lock flow row);
```

Find:
```
| Stroke lock (`19-rules-notes.js`
```
Replace with:
```
| Rule lock flow (`19-rules-notes.js`, `05-prompt-card.js`, `06-prompt-lifecycle.js`, `13-render-and-strokes.js`, `css/hud.css`, `css/prompt-card.css`) | the full list is in section 6 of `docs/implementation-plans/ART_TRAINER_RULE_LOCK_FLOW_PLAN.md`: the three rows of the lock card (Prompts, Perspective, Trace) change nothing on the screen until Lock rule; while locked the chips are replaced by `Name · locked by rule` and Stop (button and key) does nothing while Skip works; at the goal the Rule button reads `Rule done · N/N` with a yellow-to-white text fade, or a resting bar's top line glows yellow once; opening Rules or locking again clears it; Release lock shows none. |
| Stroke lock (`19-rules-notes.js`
```

## 5. What not to do

- Do not make Edit points or Randomize part of the lock or of the drafts: they stay free, also while locked. Do not change `setPerspectiveMode`, `changeTracePreferences` or `setTrace` (the drafts are applied through them just before `lockRule`).
- Do not store the notice, play a sound, add a counter or tie it to anything about how the strokes were drawn.
- Do not add another colour variable or another animation than the two in 4.4. The glow is a sibling element, never a child of the command bar and never an opacity animation on the bar itself.
- Do not change what Stop does when no rule is locked, and do not touch Skip.
- Do not rename `stopActivePrompt`, `syncLockControls`, `updateRuleLine` or any other existing function.
- Do not commit. Do not add tests.

## 6. Hand-test

After `node --check` on the changed JS files, open `index.html` by double-click and check:

1. **Draft.** With no rule and no prompt running, open Rules, pick Arch in the Prompts strip: the prompt card chips still show Mixed pressed. Close Rules and open it again: Arch is still shown in the strip. Pick Spiral on the prompt card itself, open Rules: the strip shows Spiral (the draft is gone). Pick Arch in the strip, press Lock rule, then Lock for N strokes: the card now shows `Arch · locked by rule` and no chips.
2. **Running prompt.** Start a prompt first, then open Rules: the Prompts strip is frozen at the card's category (title explains), whatever was picked before. Lock a rule: the prompt keeps running, the card shows its active prompt; Stop does nothing (button dim, arrow cursor), the B key does nothing, Skip and the N key work and the next prompt keeps the category.
3. **Refused lock.** Press Lock rule with an empty wording: nothing is asked or changed on the card, even with another category picked in the strip.
3b. **Perspective and Trace drafts.** Open Rules, pick `2 points` and Trace `On`: the guides do not appear and the trace button on the prompt card is unchanged; close and reopen Rules: the strips still show 2 points and On. Press Lock rule: the confirm text names 2 points and Trace (On). Lock: the guides appear (2-point) and Trace is on, both frozen. Release the lock and repeat with the Perspective strip on `3 points`, then switch the real perspective mode to `1` in the bottom box (or Trace off on the card) and reopen Rules: the strip shows the real value, not the old draft, and locking applies that. Edit points (`G`) and Randomize still work while locked.
4. **Lift.** Lower the goal to 2 and draw two counting strokes: the rule moves to Past rules, the chips come back (the card shows the nine chips with the same category pressed), Stop works again. Release lock (Settings, Reset data) does the same: chips back, no notice.
5. **Notice, bar open.** Keep the mouse over the command bar region (or turn Settings → Interface → Panels thin out off) and reach a goal: the Rule button reads `Rule done · 2/2`, the text fades from yellow to white over about a second and then stays white at the secondary level. It stays until you open Rules (then the button goes back to `Set a rule`) or lock a new rule (then it shows the new rule). A reload shows `Set a rule`.
6. **Notice, bar resting.** With Panels thin out on and the mouse away from the bar, reach a goal: the whole top line of the resting bar glows yellow at once and fades out over about a second, with no travelling ripple and no flash of the bar's dark fill. Move near the bar after that: it reads `Rule done · N/N` in white. F12 hides the glow.
7. **Release.** Lock a rule, release it: the Rule button reads `Set a rule`, no glow, no yellow.
8. **Narrow.** At about 400px wide the card line `Parallel lines · locked by rule` stays inside the card (cut with an ellipsis if needed); the window at 400px high still lets the card and the bottom box behave as before.
9. No error in the console; the stats modal Past rules rows are unchanged.
