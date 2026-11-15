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

// Preset wordings. Clicking one fills the wording box; the rule only starts when the user presses Start rule.
const BUILT_IN_RULES = [
  'Start every line from the end of another line. No more than 3 lines may branch from one end. Lines may not cross.',
  'Start every line from the end of another line. No more than 3 lines may branch from one end. Lines may cross.',
  'Start every line from the end of the line before it, so the lines form one chain. No branching. Lines may cross.'
];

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
  textarea.placeholder = 'e.g. Start only from the end of another line. Never cross lines.';
  textarea.setAttribute?.('aria-label', 'Rule');
  container.appendChild(textarea);

  const presets = createStatsSection('Built-in rules', '');
  for (const wording of BUILT_IN_RULES) {
    const preset = createStatsElement('button', 'rules-preset', wording);
    preset.type = 'button';
    preset.addEventListener('click', () => { textarea.value = wording; textarea.focus?.(); });
    presets.appendChild(preset);
  }
  container.appendChild(presets);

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
  container.appendChild(actions);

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
