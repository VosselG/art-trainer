function updateStatsHudSelection() {
  const statsButton = document.getElementById('utility-stats');
  if (statsButton) {
    const statsOpen = !!statsDrawerState.mode;
    statsButton.classList.toggle('is-selected', statsOpen);
    statsButton.setAttribute?.('aria-pressed', statsOpen ? 'true' : 'false');
  }
}

function appendShortcutRow(section, action, keys) {
  const row = createStatsElement('div', 'stats-total-row');
  row.appendChild(createStatsElement('span', 'stats-total-label', action));
  const value = createStatsElement('strong', 'stats-total-value');
  for (const part of String(keys).split(/( [\/+·] |\([^)]*\))/)) {
    if (!part) continue;
    value.appendChild(/^( [\/+·] |\()/.test(part) ? createStatsElement('span', 'shortcut-dim', part) : document.createTextNode(part));
  }
  row.appendChild(value);
  section.appendChild(row);
}

// The keys now set for an action (Settings -> Hotkeys), as text for the Shortcuts list.
function shortcutKeys(actionId) {
  const map = Hotkeys.effective(practicePreferences ? practicePreferences.getHotkeys() : {});
  const labels = (map[actionId] || []).filter(Boolean).map(binding => Hotkeys.label(binding));
  return labels.length ? labels.join(' / ') : 'Not set';
}

function renderShortcutsView(container) {
  const groups = [
    ['Drawing', [
      ['Draw', 'Mouse / pen drag'],
      ['Draw (touch)', 'One finger'],
      ['Clear canvas', `${shortcutKeys('clearCanvas')} (no undo)`],
      ['Next prompt', shortcutKeys('nextPrompt')],
      ['Stop prompt', shortcutKeys('stopPrompt')],
      ['Toggle trace (while a prompt runs)', shortcutKeys('traceToggle')]
    ]],
    ['Move around', [
      ['Pan', `${shortcutKeys('pan')} + drag`],
      ['Pan with mouse', 'Middle / right button + drag'],
      ['Zoom', 'Mouse wheel'],
      ['Zoom in', shortcutKeys('zoomIn')],
      ['Zoom out', shortcutKeys('zoomOut')],
      ['Zoom to 100% and back', 'Zoom readout, or double middle / right click'],
      ['Glide mode', 'Middle / right click (Esc leaves)'],
      ['Touch', 'Two fingers · pan, pinch, twist']
    ]],
    ['Interface', [
      ['Hide or show interface', shortcutKeys('hideInterface')],
      ['Edit guide points', shortcutKeys('editPerspective')],
      ['Write a note', 'Hold right button still'],
      ['Close a panel or note', 'Esc'],
      ['This list', shortcutKeys('shortcuts')],
      ['Change these keys', 'Settings · Hotkeys']
    ]]
  ];
  for (const [heading, rows] of groups) {
    const section = createStatsSection(heading, '');
    for (const [action, keys] of rows) appendShortcutRow(section, action, keys);
    container.appendChild(section);
  }
}

function renderStatsDrawer() {
  const subnav = document.getElementById('stats-subnav');
  const content = document.getElementById('stats-content');
  if (!subnav || !content) return;
  clearVariationTooltipPin();
  updateStatsHudSelection();
  if (typeof updateStatsRailSelection === 'function') updateStatsRailSelection();
  if (!statsDrawerState.mode) return;
  if (typeof openStatsModal === 'function') openStatsModal();
  const viewKey = statsDrawerState.mode;
  const keepScroll = viewKey === renderStatsDrawer.lastViewKey ? content.scrollTop : 0;
  renderStatsDrawer.lastViewKey = viewKey;
  clearStatsElement(content);
  content.className = 'stats-scroll';

  clearStatsElement(subnav);
  subnav.hidden = true;

  if (statsDrawerState.mode === 'stroke-direction') {
    renderStrokeDirectionView(content);
  } else if (statsDrawerState.mode === 'corner-angles') {
    renderCornerAngleView(content);
  } else if (statsDrawerState.mode === 'history') {
    renderHistoryView(content);
  } else if (statsDrawerState.mode === 'shortcuts') {
    content.classList.add('shortcuts-view');
    renderShortcutsView(content);
  } else if (statsDrawerState.mode === 'rules') {
    content.classList.add('rules-view');
    renderRulesView(content);
  }
  content.scrollTop = keepScroll;
}

function closeStatsDrawer() {
  clearVariationTooltipPin();
  statsDrawerState.mode = null;
  statsDrawerState.shape = null;
  statsDrawerState.pendingResetDomain = null;
  statsDrawerState.resetMessage = '';
  renderStatsDrawer.lastViewKey = null;
  if (typeof closeStatsModal === 'function') closeStatsModal();
  updateStatsHudSelection();
  if (typeof updateStatsRailSelection === 'function') updateStatsRailSelection();
}

function openPracticeStatsDrawer(mode) {
  if (mode !== 'stroke-direction' && mode !== 'corner-angles') return;
  statsDrawerState.mode = mode;
  statsDrawerState.shape = null;
  statsDrawerState.pendingResetDomain = null;
  renderStatsDrawer();
}

function openUtilityStatsDrawer(mode) {
  if (!['history','shortcuts','rules'].includes(mode)) return;
  statsDrawerState.mode = mode;
  statsDrawerState.shape = null;
  statsDrawerState.pendingResetDomain = null;
  statsDrawerState.resetMessage = '';
  renderStatsDrawer();
}

document.getElementById('utility-stats')?.addEventListener('click', () => openUtilityStatsDrawer('history'));

window.addEventListener('DOMContentLoaded', () => { initializePromptRandomizerUI(); });

