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
  for (const [id, mode] of [['utility-history','history'],['utility-relationships','relationships'],['utility-settings','settings']]) {
    const button = document.getElementById(id);
    const selected = statsDrawerState.mode === mode;
    if (button) {
      button.classList.toggle('is-selected', selected);
      button.setAttribute?.('aria-pressed', selected ? 'true' : 'false');
    }
  }
}

function renderStatsDrawer() {
  const panel = document.getElementById('stats-drawer');
  const eyebrow = document.getElementById('stats-eyebrow');
  const title = document.getElementById('stats-title');
  const subnav = document.getElementById('stats-subnav');
  const content = document.getElementById('stats-content');
  if (!panel || !title || !subnav || !content) return;

  clearVariationTooltipPin();
  updateStatsHudSelection();

  if (!statsDrawerState.mode) {
    panel.hidden = true;
    clearStatsElement(subnav);
    subnav.hidden = true;
    clearStatsElement(content);
    return;
  }

  panel.hidden = false;
  clearStatsElement(content);
  content.className = 'stats-drawer-content';

  if (statsDrawerState.mode === 'shape') {
    const shapeName = statsDrawerState.shape;
    const stats = shapeName ? shapeVariationStats.getShape(shapeName) : null;
    if (!shapeName || !stats) {
      closeStatsDrawer();
      return;
    }
    if (eyebrow) eyebrow.textContent = 'Variation';
    title.textContent = shapeName;
    panel.setAttribute?.('aria-label', `${shapeName} variation statistics`);
    renderShapeSubviewNavigation(subnav);
    if (statsDrawerState.shapeView === 'distribution') renderShapeDistributionView(content, stats);
    else if (statsDrawerState.shapeView === 'map') renderShapeMapView(content, shapeName, stats);
    else renderShapeOverviewView(content, stats);
    return;
  }

  clearStatsElement(subnav);
  subnav.hidden = true;
  if (eyebrow) eyebrow.textContent = 'Motor vocabulary';

  if (statsDrawerState.mode === 'stroke-direction') {
    title.textContent = 'Stroke directions';
    panel.setAttribute?.('aria-label', 'Stroke direction statistics');
    renderStrokeDirectionView(content);
  } else if (statsDrawerState.mode === 'corner-angles') {
    title.textContent = 'Corner angles';
    panel.setAttribute?.('aria-label', 'Corner angle statistics');
    renderCornerAngleView(content);
  } else if (statsDrawerState.mode === 'history') {
    if (eyebrow) eyebrow.textContent = 'Recorded over time';
    title.textContent = 'History';
    panel.setAttribute?.('aria-label', 'Historical practice statistics');
    renderHistorySubviewNavigation(subnav);
    renderHistoryView(content);
  } else if (statsDrawerState.mode === 'relationships') {
    if (eyebrow) eyebrow.textContent = 'Shape combinations';
    title.textContent = 'Relationships';
    panel.setAttribute?.('aria-label', 'Shape relationship statistics');
    renderRelationshipSubviewNavigation(subnav);
    renderRelationshipsView(content);
  } else if (statsDrawerState.mode === 'settings') {
    if (eyebrow) eyebrow.textContent = 'Data';
    title.textContent = 'Settings';
    panel.setAttribute?.('aria-label', 'Telemetry reset settings');
    renderSettingsView(content);
  }
}

function closeStatsDrawer() {
  clearVariationTooltipPin();
  statsDrawerState.mode = null;
  statsDrawerState.shape = null;
  statsDrawerState.pendingResetDomain = null;
  statsDrawerState.resetMessage = '';
  const panel = document.getElementById('stats-drawer');
  const subnav = document.getElementById('stats-subnav');
  const content = document.getElementById('stats-content');
  if (panel) panel.hidden = true;
  if (subnav) {
    clearStatsElement(subnav);
    subnav.hidden = true;
  }
  if (content) clearStatsElement(content);
  updateStatsHudSelection();
}

function openShapeStatsDrawer(shapeName) {
  if (!ShapeVariationStats.SHAPES.includes(shapeName)) return;
  if (statsDrawerState.mode === 'shape' && statsDrawerState.shape === shapeName) {
    closeStatsDrawer();
    return;
  }
  statsDrawerState.mode = 'shape';
  statsDrawerState.shape = shapeName;
  renderStatsDrawer();
}

function openPracticeStatsDrawer(mode) {
  if (mode !== 'stroke-direction' && mode !== 'corner-angles') return;
  if (statsDrawerState.mode === mode) {
    closeStatsDrawer();
    return;
  }
  statsDrawerState.mode = mode;
  statsDrawerState.shape = null;
  statsDrawerState.pendingResetDomain = null;
  renderStatsDrawer();
}

function openUtilityStatsDrawer(mode) {
  if (!['history','relationships','settings'].includes(mode)) return;
  if (statsDrawerState.mode === mode) {
    closeStatsDrawer();
    return;
  }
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
document.getElementById('utility-history')?.addEventListener('click', () => openUtilityStatsDrawer('history'));
document.getElementById('utility-relationships')?.addEventListener('click', () => openUtilityStatsDrawer('relationships'));
document.getElementById('utility-settings')?.addEventListener('click', () => openUtilityStatsDrawer('settings'));
document.getElementById('stats-close')?.addEventListener('click', closeStatsDrawer);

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

