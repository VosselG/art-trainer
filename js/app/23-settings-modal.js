// --- Settings modal: opens in the middle of the screen like the notes box; the Settings view is drawn into it ---
// The view itself is renderSettingsView (10-data-settings.js). The title SETTINGS is a cutout in the dim (css/utility-views.css).

const settingsOverlay = document.getElementById('settings-overlay');
const settingsModal = document.getElementById('settings-modal');
const settingsContent = document.getElementById('settings-content');
const settingsHudButton = document.getElementById('utility-settings');
let settingsOpen = false, settingsHideTimer = null, settingsSwallowClick = false, settingsSwallowRight = false, settingsClosedByPanPress = false;

function isSettingsModalOpen() { return settingsOpen; }

function updateSettingsButton() {
  if (!settingsHudButton) return;
  settingsHudButton.classList.toggle('is-selected', settingsOpen);
  settingsHudButton.setAttribute('aria-pressed', settingsOpen ? 'true' : 'false');
}

// Draws the Settings view again, keeping the scroll position. Does nothing while the modal is closed.
function renderSettingsModal() {
  if (!settingsOpen || !settingsContent) return;
  const scroll = settingsContent.scrollTop;
  clearStatsElement(settingsContent);
  renderSettingsView(settingsContent);
  settingsContent.scrollTop = scroll;
}

function openSettingsModal() {
  if (settingsOpen) return;
  if (statsDrawerState.mode) closeStatsDrawer();
  if (settingsHideTimer !== null) { clearTimeout(settingsHideTimer); settingsHideTimer = null; }
  statsDrawerState.pendingResetDomain = null;
  statsDrawerState.resetMessage = '';
  settingsOverlay.hidden = false;
  settingsOpen = true;
  renderSettingsModal();
  settingsContent.scrollTop = 0;
  void settingsOverlay.offsetWidth; // flush styles so the fade starts from opacity 0 instead of popping in
  settingsOverlay.classList.add('is-open');
  updateSettingsButton();
  setTimeout(() => { if (settingsOpen) settingsModal.focus({ preventScroll: true }); }, 0);
}

function closeSettingsModal() {
  if (!settingsOpen) return;
  if (typeof cancelHotkeyRecording === 'function') cancelHotkeyRecording();
  if (typeof drainPendingTracePreferenceChange === 'function') drainPendingTracePreferenceChange();
  practicePreferences.flush();
  settingsOpen = false;
  settingsOverlay.classList.remove('is-open');
  statsDrawerState.pendingResetDomain = null;
  statsDrawerState.resetMessage = '';
  updateSettingsButton();
  if (settingsModal.contains(document.activeElement)) document.activeElement.blur();
  settingsHideTimer = setTimeout(() => {
    settingsHideTimer = null;
    settingsOverlay.hidden = true;
    clearStatsElement(settingsContent);
  }, 300);
}

settingsHudButton?.addEventListener('click', () => { if (settingsOpen) closeSettingsModal(); else openSettingsModal(); });

// A press outside the modal closes it. A left press (or pen, touch, extra buttons) is used up: it starts no stroke, no pan and no glide,
// and presses no button under the dim. A right or middle press closes it and carries on to the canvas as a pan press (same rule as the notes box).
window.addEventListener('pointerdown', (e) => {
  settingsSwallowClick = false;
  if (!settingsOpen || settingsModal.contains(e.target)) return;
  closeSettingsModal();
  if (e.button === 1 || e.button === 2) {
    // A middle or right press closes the modal and carries on to the canvas as a pan press: dragging pans at once.
    // A quick click only closes the modal (see markPanPressNoGlide in 16-input-pointer.js), and the browser menu stays away.
    if (e.button === 2) settingsSwallowRight = true;
    settingsClosedByPanPress = true;
    return;
  }
  // Any other press (left, pen, touch, extra buttons) is used up: it only closes the modal.
  e.preventDefault();
  e.stopPropagation();
  if (e.button === 0) settingsSwallowClick = true;
}, true);

// Bubble phase: the input surface has already made its panPress by now.
window.addEventListener('pointerdown', () => {
  if (!settingsClosedByPanPress) return;
  settingsClosedByPanPress = false;
  markPanPressNoGlide();
});

window.addEventListener('click', (e) => {
  if (!settingsSwallowClick) return;
  settingsSwallowClick = false;
  e.preventDefault();
  e.stopPropagation();
}, true);

// Lets the existing contextmenu guard (16-input-pointer.js) swallow the browser menu when the closing right press is released.
window.addEventListener('pointerup', (e) => {
  if (e.button === 2 && settingsSwallowRight) { settingsSwallowRight = false; rightPanActiveAtMs = performance.now(); }
}, true);
window.addEventListener('blur', () => { settingsSwallowRight = false; settingsClosedByPanPress = false; });

// While the modal is open the wheel does nothing outside it (inside, it scrolls the modal).
window.addEventListener('wheel', (e) => {
  if (settingsOpen && !settingsModal.contains(e.target)) { e.preventDefault(); e.stopPropagation(); }
}, { capture: true, passive: false });

// Keys. Escape closes. F12 still works. Every other key pressed while focus is outside the modal (after a button click focus is on the page)
// is kept away from the canvas shortcuts (pan keys, zoom keys, ?, Ctrl+Z). Inside the modal, the modal itself keeps keys from the canvas below.
window.addEventListener('keydown', (e) => {
  if (!settingsOpen) return;
  if (typeof hotkeyRecording !== 'undefined' && hotkeyRecording) return;   // the Hotkeys card is waiting for a key (25-hotkeys-settings.js)
  if (e.key === 'Escape' || e.code === 'Escape') {
    e.preventDefault();
    e.stopImmediatePropagation();
    closeSettingsModal();
    return;
  }
  if (e.key === 'F12' || e.code === 'F12') return;
  if (!settingsModal.contains(e.target)) e.stopPropagation();
}, true);
settingsModal?.addEventListener('keydown', (e) => {
  if (e.key === 'F12' || e.code === 'F12') return;
  e.stopPropagation();
});
window.addEventListener('pagehide', () => { if (settingsOpen) practicePreferences.flush(); });
