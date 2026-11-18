// --- Rules: the current-rule line on the canvas and the Rules drawer view ---

function currentRuleOf(prefs) {
  const items = prefs && prefs.rules ? prefs.rules.items : [];
  const last = items[items.length - 1];
  return last && last.endedAtMs === null ? last : null;
}

function formatRuleDate(ms) {
  return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function updateRuleLine() {
  const line = document.getElementById('rule-line');
  const text = document.getElementById('rule-line-text');
  const count = document.getElementById('rule-line-count');
  if (!line || !text || !count) return;
  const current = currentRuleOf(practicePreferences?.snapshot());
  if (current) {
    text.textContent = `Rule: ${current.text}`;
    count.textContent = current.strokes.toLocaleString();
    count.hidden = false;
    line.classList.add('has-rule');
    line.title = current.text;
  } else {
    text.textContent = 'Set a rule';
    count.textContent = '';
    count.hidden = true;
    line.classList.remove('has-rule');
    line.title = 'Rules';
  }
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

function renderRulesView(container) {
  const prefs = practicePreferences?.snapshot();
  const current = currentRuleOf(prefs);
  const items = prefs ? prefs.rules.items : [];

  const section = createStatsSection('Current rule', current ? `since ${formatRuleDate(current.startedAtMs)}` : '');
  if (current) appendStatsTotal(section, 'Strokes', current.strokes.toLocaleString());
  container.appendChild(section);

  const textarea = createStatsElement('textarea', 'rules-textarea');
  textarea.maxLength = 400;
  textarea.value = current ? current.text : '';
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
  if (current) {
    actions.appendChild(makeButton('Save wording', 'save'));
    actions.appendChild(makeButton('Start new rule', 'start'));
    actions.appendChild(makeButton('Stop rule', 'stop'));
  } else {
    actions.appendChild(makeButton('Start rule', 'start'));
  }
  section.appendChild(actions);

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

document.getElementById('rule-line')?.addEventListener('click', () => openUtilityStatsDrawer('rules'));
updateRuleLine();
