// --- Rules: the current-rule line on the canvas and the Rules drawer view ---

function currentRuleOf(prefs) {
  const items = prefs && prefs.rules ? prefs.rules.items : [];
  const last = items[items.length - 1];
  return last && last.endedAtMs === null ? last : null;
}

function formatRuleDate(ms) {
  return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

// Set when a stroke closes a rule at its goal (announceRuleDone); the Rule button then reads "Rule done · N/N" until Rules is opened or a new rule is locked. Not stored.
let ruleDoneNotice = null;

function updateRuleLine() {
  const line = document.getElementById('rule-line');
  const text = document.getElementById('rule-line-text');
  const count = document.getElementById('rule-line-count');
  if (!line || !text || !count) return;
  const current = currentRuleOf(practicePreferences?.snapshot());
  if (current) {
    text.textContent = current.text;
    count.textContent = `${current.strokes.toLocaleString()}/${current.goal.toLocaleString()}`;
    count.hidden = false;
    ruleDoneNotice = null;
    line.classList.remove('is-rule-done', 'is-rule-done-fresh');
    line.classList.add('has-rule');
    line.title = `${current.text}\nLocked: ${current.strokes.toLocaleString()} of ${current.goal.toLocaleString()} strokes`;
  } else {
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
    count.textContent = '';
    count.hidden = true;
    line.classList.remove('has-rule');
    line.title = 'Rules';
  }
}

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
// The stats modal steps to the next one each time it is shown (openStatsModal, 24-stats-modal.js); the first one after a page load is chosen at random.
const RULE_SUGGESTIONS = [
  'Start every line from the end of another line. No more than 3 lines may branch from one end. Lines may not cross.',
  'Start every line from the end of another line. No more than 3 lines may branch from one end. Lines may cross.',
  'Start every line from the end of the line before it, so the lines form one chain. No branching. Lines may cross.',
  'Start every line from the end of the line before it, so the lines form one chain. No branching. Lines may not cross.',
  'Start every line from the end of another line. No more than 2 lines may branch from one end. Lines may not cross.',
  'Draw only straight lines. Start every line from the end of another line. Lines may not cross.',
  'Draw only curved lines. Start every line from the end of another line. Lines may not cross.',
  'Draw only horizontal and vertical lines. Lines may cross.',
  'Draw only horizontal and vertical lines. Start every line from the end of another line. Lines may not cross.',
  'Draw every line from left to right, never the other way. Lines may cross.',
  'Draw every line from the top down, never upward. Start every line from the end of another line.',
  'Draw only short lines. Start every line from the end of another line. Lines may cross.',
  'Draw only long lines, each one reaching across a good part of the screen. Lines may cross.',
  'Draw only lines of about the same length. Start every line from the end of another line.',
  'Every line must end on another line. Lines may not cross.',
  'Every corner must have exactly three lines meeting at it. Lines may not cross.',
  'Every corner must be sharper than a right angle. Start every line from the end of another line.',
  'Every corner must be wider than a right angle. Start every line from the end of another line.',
  'No line may continue straight on from another line. Every joined line must turn at the corner it starts from.',
  'Draw every line next to another line that runs the same way. The pair may not touch. Lines may cross other pairs.',
  'Draw every line so that it does not touch any other line. No line may cross or join another.',
  'Draw only lines that lean the same way, all diagonal in one direction. Lines may cross.',
  'Draw every line with a gentle curve that bends only once. Start every line from the end of another line.',
  'Start every line from the end of another line. Each new line must be a different length from the line it starts from. Lines may not cross.'
];
let ruleSuggestionIndex = Math.floor(Math.random() * RULE_SUGGESTIONS.length);
function advanceRuleSuggestion() { ruleSuggestionIndex = (ruleSuggestionIndex + 1) % RULE_SUGGESTIONS.length; }

// The rule and the stroke lock are one step (docs/PROJECT_OVERVIEW.md, section 1). The owner writes the rule, chooses the prompt category, the perspective mode and Trace it is drawn under, picks how many strokes to lock it for,
// and presses Lock rule (it asks once more). The app never suggests a number (the slider starts at 100 only because it has to start somewhere),
// and nothing is played when the goal is reached: the rule moves to Past rules and announceRuleDone shows the one quiet notice.
let ruleLockGoalDraft = 100;
let ruleWordingDraft = '';
const RULE_PROMPT_CHOICES = [['line', 'Line'], ['angle', 'Corner'], ['arch', 'Arch'], ['spiral', 'Spiral'], ['figure8', 'Figure-8'], ['parallel', 'Parallel lines'], ['shape', '2D Shape'], ['form', '3D Form'], ['mixed', 'Mixed']];
const RULE_PERSPECTIVE_CHOICES = [[0, 'Off'], [1, '1 point'], [2, '2 points'], [3, '3 points']];
const RULE_TRACE_CHOICES = [[false, 'Off'], [true, 'On']];

// The three strips of the lock card only choose the rule's settings: nothing on the screen changes until Lock rule is pressed.
// null means "use what the screen shows". Picking a chip on the card itself drops the category draft (06-prompt-lifecycle.js calls clearRuleCategoryDraft).
// The perspective and Trace drafts remember the real value they were made on top of ({ value, base }); once the real value is changed somewhere else the draft is ignored.
let ruleCategoryDraft = null;
let rulePerspectiveDraft = null;
let ruleTraceDraft = null;
function clearRuleCategoryDraft() { ruleCategoryDraft = null; }

// What is chosen now, read from the real controls (the prompt chips, the perspective mode and the Trace preference), so the Rules view and the rest of the screen always agree.
function currentPromptChoice() {
  const found = RULE_PROMPT_CHOICES.find(([chip]) => document.getElementById(`prompt-category-${chip}`)?.getAttribute('aria-pressed') === 'true');
  return found ? found[0] : 'mixed';
}
// The category the lock card shows as chosen: the draft, unless a prompt is running (its category cannot change, so it wins) or there is no draft.
function draftPromptChoice() {
  const running = typeof promptSession !== 'undefined' && promptSession.snapshot().state !== 'idle';
  return running || ruleCategoryDraft === null ? currentPromptChoice() : ruleCategoryDraft;
}
function currentPerspectiveChoice() {
  return typeof perspectiveState !== 'undefined' ? perspectiveState.mode : 0;
}
function currentTraceChoice() {
  return !!(practicePreferences && practicePreferences.snapshot().trace.enabled);
}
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
  appendRuleChoiceRow(section, 'Prompts', RULE_PROMPT_CHOICES, draftPromptChoice(), chip => {
    ruleCategoryDraft = chip;
    renderStatsDrawer();
  }, promptRunning ? 'Stop the running prompt to change the category' : '');
  appendRuleChoiceRow(section, 'Perspective', RULE_PERSPECTIVE_CHOICES, draftPerspectiveChoice(), mode => {
    rulePerspectiveDraft = { value: mode, base: currentPerspectiveChoice() };
    renderStatsDrawer();
  });
  appendRuleChoiceRow(section, 'Trace', RULE_TRACE_CHOICES, draftTraceChoice(), on => {
    ruleTraceDraft = { value: on, base: currentTraceChoice() };
    renderStatsDrawer();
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
    const prompts = ruleChoiceName(RULE_PROMPT_CHOICES, draftPromptChoice());
    const perspective = ruleChoiceName(RULE_PERSPECTIVE_CHOICES, draftPerspectiveChoice());
    const trace = ruleChoiceName(RULE_TRACE_CHOICES, draftTraceChoice());
    holder.appendChild(createStatsElement('div', 'stats-overview-note',
      `This locks the rule wording, the prompt category (${prompts}), the perspective mode (${perspective}) and Trace (${trace}) until ${goal.toLocaleString()} ${goal === 1 ? 'stroke is' : 'strokes are'} drawn under the rule. Skip on a running prompt stays free, and Stop is locked with the rule. Only Release lock in Settings, under Reset data, ends it early, and the rule then stays in Past rules, marked as not counted.`));
    const actions = createStatsElement('div', 'settings-backup-actions');
    actions.appendChild(makeButton('Cancel', showIdle));
    actions.appendChild(makeButton(`Lock for ${goal.toLocaleString()} ${goal === 1 ? 'stroke' : 'strokes'}`, () => {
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
    'This rule is locked until its stroke goal is reached, and then it moves to Past rules. The prompt category, the perspective mode and Trace are locked with it, and so is Stop on a running prompt (Skip stays free). When the goal is reached the Rule button reads Rule done until you open Rules. To end the lock early, use Release lock in Settings, under Reset data: the rule stays in Past rules, marked as not counted.'));
  container.appendChild(section);
}

// Called after a lock starts or ends. Marks the controls the lock freezes (Stop and Trace; the perspective buttons are marked by updatePerspectivePanel) and swaps the prompt chips for the locked line (updatePromptLockedLine).
function syncLockControls() {
  const locked = !!(practicePreferences && practicePreferences.getLock());
  for (const chip of document.querySelectorAll('.prompt-category-chip')) chip.classList.toggle('is-locked', locked);
  document.getElementById('prompt-trace-toggle')?.classList.toggle('is-locked', locked);
  document.getElementById('prompt-stop')?.classList.toggle('is-locked', locked);
  if (typeof updatePromptLockedLine === 'function') updatePromptLockedLine();
  if (typeof updatePerspectivePanel === 'function') updatePerspectivePanel();
  updateRuleLine();
}

function renderRulesView(container) {
  if (ruleDoneNotice) { ruleDoneNotice = null; updateRuleLine(); }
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

document.getElementById('rule-line')?.addEventListener('click', () => openUtilityStatsDrawer('rules'));
document.getElementById('rule-done-glow')?.addEventListener('animationend', (e) => e.currentTarget.classList.remove('is-playing'));
updateRuleLine();
syncLockControls();
