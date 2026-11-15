// --- Rules & notes: the current-rule line on the canvas and the Rules & notes drawer view ---

let insightDraft = '';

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
    line.title = 'Rules & notes';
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

  const insights = prefs ? prefs.insights.items : [];
  const insightSection = createStatsSection('Insights', insights.length ? String(insights.length) : 'No data yet');
  const insightBox = createStatsElement('textarea', 'rules-textarea');
  insightBox.maxLength = 500;
  insightBox.value = insightDraft;
  insightBox.placeholder = 'What did you notice?';
  insightBox.setAttribute?.('aria-label', 'Insight');
  insightBox.addEventListener('input', () => { insightDraft = insightBox.value; });
  insightSection.appendChild(insightBox);
  const addButton = createStatsElement('button', 'settings-button', 'Add insight');
  addButton.type = 'button';
  addButton.addEventListener('click', () => {
    if (!insightBox.value.trim()) {
      insightBox.focus?.();
      return;
    }
    if (!practicePreferences.addInsight(insightBox.value)) return;
    insightDraft = '';
    practicePreferences.flush();
    renderStatsDrawer();
  });
  const addRow = createStatsElement('div', 'settings-backup-actions');
  addRow.appendChild(addButton);
  insightSection.appendChild(addRow);

  // Same confirm pattern as the Settings reset rows: Delete, then Cancel or a red Delete. No timer.
  // The first click swaps the buttons in place (no re-render), so the list does not jump and unsaved wording is kept.
  const makeDeleteControls = id => {
    const actions = createStatsElement('div', 'settings-reset-actions');
    const makeControl = (label, className, onClick) => {
      const button = createStatsElement('button', className, label);
      button.type = 'button';
      button.addEventListener('click', onClick);
      return button;
    };
    const showDelete = () => { actions.replaceChildren(makeControl('Delete', 'settings-button', showConfirm)); };
    const showConfirm = () => {
      actions.replaceChildren(
        makeControl('Cancel', 'settings-button', showDelete),
        makeControl('Delete', 'settings-button is-danger', () => {
          if (!practicePreferences.deleteInsight(id)) return;
          practicePreferences.flush();
          renderStatsDrawer();
        }));
    };
    showDelete();
    return actions;
  };

  for (const item of [...insights].reverse()) {
    const row = createStatsElement('div', 'rules-past-row');
    row.appendChild(createStatsElement('div', 'rules-past-text', item.text));
    const rule = item.ruleId === null ? null : prefs.rules.items.find(r => r.id === item.ruleId);
    const ruleLabel = item.ruleId === null ? 'no rule' : `${rule ? rule.text : 'Rule'} at ${item.ruleStrokes.toLocaleString()} strokes`;
    row.appendChild(createStatsElement('div', 'rules-past-meta', `${formatRuleDate(item.atMs)} · ${ruleLabel}`));
    row.appendChild(makeDeleteControls(item.id));
    insightSection.appendChild(row);
  }
  container.appendChild(insightSection);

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
