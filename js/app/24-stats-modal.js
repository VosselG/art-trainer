// --- Stats modal: opens in the middle of the screen like the Settings modal; the view is drawn into it by renderStatsDrawer (11-stats-drawer.js) ---
// A left rail switches views. The title STATS is a cutout in the dim (css/stats-modal.css). Functions keep their old "drawer" names (see docs).

const statsOverlay = document.getElementById('stats-overlay');
const statsModal = document.getElementById('stats-modal');
const statsRail = document.getElementById('stats-rail');
let statsOpen = false, statsHideTimer = null, statsSwallowClick = false, statsSwallowRight = false, statsClosedByPanPress = false;

function isStatsModalOpen() { return statsOpen; }

// Builds the rail once. Building it once keeps keyboard focus on the button that was pressed.
function renderStatsRail() {
  if (!statsRail || statsRail.childElementCount > 0) return;
  const groups = [
    ['SHAPES', ShapeVariationStats.SHAPES.map((shape) => ({
      label: shapeDisplayName(shape),
      view: 'shape:' + shape,
      open: () => openShapeStatsDrawer(shape)
    }))],
    ['PRACTICE', [
      { label: 'Line directions', view: 'stroke-direction', open: () => openPracticeStatsDrawer('stroke-direction') },
      { label: 'Corner angles', view: 'corner-angles', open: () => openPracticeStatsDrawer('corner-angles') },
      { label: 'History', view: 'history', open: () => openUtilityStatsDrawer('history') },
      { label: 'Relationships', view: 'relationships', open: () => openUtilityStatsDrawer('relationships') },
      { label: 'Rules', view: 'rules', open: () => openUtilityStatsDrawer('rules') }
    ]],
    ['HELP', [
      { label: 'Shortcuts', view: 'shortcuts', open: () => openUtilityStatsDrawer('shortcuts') }
    ]]
  ];
  for (const [groupLabel, items] of groups) {
    const group = createStatsElement('div', 'stats-rail-group');
    group.appendChild(createStatsElement('div', 'stats-rail-label', groupLabel));
    for (const item of items) {
      const button = createStatsElement('button', 'stats-rail-button', item.label);
      button.type = 'button';
      button.dataset.view = item.view;
      button.addEventListener('click', () => {
        item.open();
        document.getElementById('stats-content').scrollTop = 0;
      });
      group.appendChild(button);
    }
    statsRail.appendChild(group);
  }
}

function updateStatsRailSelection() {
  if (!statsRail) return;
  const current = statsDrawerState.mode === 'shape' ? 'shape:' + statsDrawerState.shape : statsDrawerState.mode;
  for (const button of statsRail.querySelectorAll('.stats-rail-button')) {
    const selected = !!statsDrawerState.mode && button.dataset.view === current;
    button.classList.toggle('is-selected', selected);
    if (selected) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
}

function openStatsModal() {
  if (statsOpen) return;
  if (typeof isSettingsModalOpen === 'function' && isSettingsModalOpen()) closeSettingsModal();
  if (statsHideTimer !== null) { clearTimeout(statsHideTimer); statsHideTimer = null; }
  statsOverlay.hidden = false;
  statsOpen = true;
  renderStatsRail();
  void statsOverlay.offsetWidth; // flush styles so the fade starts from opacity 0 instead of popping in
  statsOverlay.classList.add('is-open');
  setTimeout(() => { if (statsOpen) statsModal.focus({ preventScroll: true }); }, 0);
}

// The visual part only. It must NOT call closeStatsDrawer, which calls it.
function closeStatsModal() {
  if (!statsOpen) return;
  practicePreferences.flush();
  statsOpen = false;
  statsOverlay.classList.remove('is-open');
  if (statsModal.contains(document.activeElement)) document.activeElement.blur();
  statsHideTimer = setTimeout(() => {
    statsHideTimer = null;
    statsOverlay.hidden = true;
    clearStatsElement(document.getElementById('stats-content'));
    clearStatsElement(document.getElementById('stats-subnav'));
  }, 300);
}

// A press outside the modal closes it. A left press (or pen, touch, extra buttons) is used up: it starts no stroke, no pan and no glide,
// and presses no button under the dim. A right or middle press closes it and carries on to the canvas as a pan press (same rule as Settings).
window.addEventListener('pointerdown', (e) => {
  statsSwallowClick = false;
  if (!statsOpen || statsModal.contains(e.target)) return;
  closeStatsDrawer();
  if (e.button === 1 || e.button === 2) {
    // A middle or right press closes the modal and carries on to the canvas as a pan press: dragging pans at once.
    // A quick click only closes the modal (see markPanPressNoGlide in 16-input-pointer.js), and the browser menu stays away.
    if (e.button === 2) statsSwallowRight = true;
    statsClosedByPanPress = true;
    return;
  }
  // Any other press (left, pen, touch, extra buttons) is used up: it only closes the modal.
  e.preventDefault();
  e.stopPropagation();
  if (e.button === 0) statsSwallowClick = true;
}, true);

// Bubble phase: the input surface has already made its panPress by now.
window.addEventListener('pointerdown', () => {
  if (!statsClosedByPanPress) return;
  statsClosedByPanPress = false;
  markPanPressNoGlide();
});

window.addEventListener('click', (e) => {
  if (!statsSwallowClick) return;
  statsSwallowClick = false;
  e.preventDefault();
  e.stopPropagation();
}, true);

// Lets the existing contextmenu guard (16-input-pointer.js) swallow the browser menu when the closing right press is released.
window.addEventListener('pointerup', (e) => {
  if (e.button === 2 && statsSwallowRight) { statsSwallowRight = false; rightPanActiveAtMs = performance.now(); }
}, true);
window.addEventListener('blur', () => { statsSwallowRight = false; statsClosedByPanPress = false; });

// While the modal is open the wheel does nothing outside it (inside, it scrolls the modal).
window.addEventListener('wheel', (e) => {
  if (statsOpen && !statsModal.contains(e.target)) { e.preventDefault(); e.stopPropagation(); }
}, { capture: true, passive: false });

// Keys. Escape closes. F12 still works. Every other key pressed while focus is outside the modal is kept away from the canvas shortcuts
// (pan keys, zoom keys, ?, Ctrl+Z). Inside the modal, the modal itself keeps keys from the canvas below.
window.addEventListener('keydown', (e) => {
  if (!statsOpen) return;
  if (e.key === 'Escape' || e.code === 'Escape') {
    e.preventDefault();
    e.stopImmediatePropagation();
    closeStatsDrawer();
    return;
  }
  if (e.key === 'F12' || e.code === 'F12') return;
  if (!statsModal.contains(e.target)) e.stopPropagation();
}, true);
statsModal?.addEventListener('keydown', (e) => {
  if (e.key === 'F12' || e.code === 'F12') return;
  e.stopPropagation();
});
window.addEventListener('pagehide', () => { if (statsOpen) practicePreferences.flush(); });
