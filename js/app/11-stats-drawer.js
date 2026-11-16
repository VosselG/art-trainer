function renderShapeSubviewNavigation(nav) {
  clearStatsElement(nav);
  nav.hidden = false;
  const views = [
    ['overview', 'Overview'],
    ['distribution', 'Distribution'],
    ['map', 'Map']
  ];
  for (const [view, label] of views) {
    const button = createStatsElement('button', `stats-subnav-button${statsDrawerState.shapeView === view ? ' is-selected' : ''}`, label);
    button.type = 'button';
    button.setAttribute?.('aria-pressed', statsDrawerState.shapeView === view ? 'true' : 'false');
    button.addEventListener('click', () => {
      if (statsDrawerState.shapeView === view) return;
      statsDrawerState.shapeView = view;
      renderStatsDrawer();
    });
    nav.appendChild(button);
  }
}

function updateStatsHudSelection() {
  for (const shape of ShapeVariationStats.SHAPES) {
    const row = document.getElementById(`shape-row-${shape.toLowerCase()}`);
    const selected = statsDrawerState.mode === 'shape' && statsDrawerState.shape === shape;
    if (row) {
      row.classList.toggle('is-selected', selected);
      row.setAttribute?.('aria-pressed', selected ? 'true' : 'false');
    }
  }
  const strokeRow = document.getElementById('practice-row-strokes');
  const cornerRow = document.getElementById('practice-row-corners');
  const strokeSelected = statsDrawerState.mode === 'stroke-direction';
  const cornerSelected = statsDrawerState.mode === 'corner-angles';
  if (strokeRow) {
    strokeRow.classList.toggle('is-selected', strokeSelected);
    strokeRow.setAttribute?.('aria-pressed', strokeSelected ? 'true' : 'false');
  }
  if (cornerRow) {
    cornerRow.classList.toggle('is-selected', cornerSelected);
    cornerRow.setAttribute?.('aria-pressed', cornerSelected ? 'true' : 'false');
  }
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

function renderShortcutsView(container) {
  const groups = [
    ['Drawing', [
      ['Draw', 'Mouse / pen drag'],
      ['Draw (touch)', 'One finger'],
      ['Clear canvas', 'Ctrl/Cmd + Z (no undo)']
    ]],
    ['Move around', [
      ['Pan', 'Space / E + drag'],
      ['Pan with mouse', 'Middle / right button + drag'],
      ['Zoom', 'Wheel / [ ] / - +'],
      ['Zoom to 100% and back', 'Zoom readout, or double middle / right click'],
      ['Glide mode', 'Middle / right click (Esc leaves)'],
      ['Touch', 'Two fingers · pan, pinch, twist']
    ]],
    ['Interface', [
      ['Hide or show interface', 'F12'],
      ['Write a note', 'Hold right button still'],
      ['Close a panel or note', 'Esc'],
      ['This list', '?']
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
  const viewKey = [statsDrawerState.mode, statsDrawerState.shape, statsDrawerState.shapeView, statsDrawerState.historyView, statsDrawerState.relationshipView].join('|');
  const keepScroll = viewKey === renderStatsDrawer.lastViewKey ? content.scrollTop : 0;
  renderStatsDrawer.lastViewKey = viewKey;
  clearStatsElement(content);
  content.className = 'stats-scroll';

  if (statsDrawerState.mode === 'shape') {
    const shapeName = statsDrawerState.shape;
    const stats = shapeName ? shapeVariationStats.getShape(shapeName) : null;
    if (!shapeName || !stats) {
      closeStatsDrawer();
      return;
    }
    renderShapeSubviewNavigation(subnav);
    if (statsDrawerState.shapeView === 'distribution') renderShapeDistributionView(content, stats);
    else if (statsDrawerState.shapeView === 'map') renderShapeMapView(content, shapeName, stats);
    else renderShapeOverviewView(content, stats);
    content.scrollTop = keepScroll;
    return;
  }

  clearStatsElement(subnav);
  subnav.hidden = true;

  if (statsDrawerState.mode === 'stroke-direction') {
    renderStrokeDirectionView(content);
  } else if (statsDrawerState.mode === 'corner-angles') {
    renderCornerAngleView(content);
  } else if (statsDrawerState.mode === 'history') {
    renderHistorySubviewNavigation(subnav);
    renderHistoryView(content);
  } else if (statsDrawerState.mode === 'relationships') {
    renderRelationshipSubviewNavigation(subnav);
    renderRelationshipsView(content);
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

function openShapeStatsDrawer(shapeName) {
  if (!ShapeVariationStats.SHAPES.includes(shapeName)) return;
  statsDrawerState.mode = 'shape';
  statsDrawerState.shape = shapeName;
  renderStatsDrawer();
}

function openPracticeStatsDrawer(mode) {
  if (mode !== 'stroke-direction' && mode !== 'corner-angles') return;
  statsDrawerState.mode = mode;
  statsDrawerState.shape = null;
  statsDrawerState.pendingResetDomain = null;
  renderStatsDrawer();
}

function openUtilityStatsDrawer(mode) {
  if (!['history','relationships','shortcuts','rules'].includes(mode)) return;
  statsDrawerState.mode = mode;
  statsDrawerState.shape = null;
  statsDrawerState.pendingResetDomain = null;
  statsDrawerState.resetMessage = '';
  renderStatsDrawer();
}

for (const shape of ShapeVariationStats.SHAPES) {
  document.getElementById(`shape-row-${shape.toLowerCase()}`)?.addEventListener('click', () => openShapeStatsDrawer(shape));
}
document.getElementById('practice-row-strokes')?.addEventListener('click', () => openPracticeStatsDrawer('stroke-direction'));
document.getElementById('practice-row-corners')?.addEventListener('click', () => openPracticeStatsDrawer('corner-angles'));
document.getElementById('utility-stats')?.addEventListener('click', () => openUtilityStatsDrawer('history'));

function flashHUDItem(shapeName) {
  const el = document.getElementById(`count-${shapeName.toLowerCase()}`);
  if (el && el.parentElement) {
    el.parentElement.classList.remove('hud-flash');
    void el.parentElement.offsetWidth;
    el.parentElement.classList.add('hud-flash');
  }
}

window.addEventListener('DOMContentLoaded', () => { updateShapeHUD(); updatePracticeHUD(); initializePromptRandomizerUI(); });
updateShapeHUD();
updatePracticeHUD();

