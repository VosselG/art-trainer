// --- Hotkeys card in Settings, and the key recorder ---
// The card is added to the Settings view by renderSettingsView (10-data-settings.js). The actions, defaults and key rules are in js/core/hotkeys.js;
// the keys are used by the key handler in 17-view-controls.js. Click a key box, then press the key: the key is stored by its position (event.code).

let hotkeyRecording = null;      // { actionId, slot } while a box waits for a key, otherwise null
let hotkeyRecordingEl = null;    // that box's button, so a cancel can put its text back without redrawing the card

// Ends a recording without redrawing (a redraw between press and release would swallow the click).
function cancelHotkeyRecording() {
  if (!hotkeyRecording) return;
  hotkeyRecording = null;
  if (hotkeyRecordingEl && hotkeyRecordingEl.isConnected) {
    hotkeyRecordingEl.classList.remove('is-recording');
    hotkeyRecordingEl.textContent = hotkeyRecordingEl.dataset.label || '';
  }
  hotkeyRecordingEl = null;
}

// Puts binding (or nothing, for null) into one box. A key that another box uses is moved: the other box is emptied.
function assignHotkey(actionId, slot, binding) {
  if (!practicePreferences) return;
  const map = Hotkeys.effective(practicePreferences.getHotkeys());
  let movedFrom = '';
  if (binding) {
    for (const action of Hotkeys.ACTIONS) {
      for (let other = 0; other < 2; other++) {
        if (action.id === actionId && other === slot) continue;
        if (map[action.id][other] && Hotkeys.sameKey(map[action.id][other], binding)) {
          map[action.id][other] = null;
          if (action.id !== actionId) movedFrom = action.label;
        }
      }
    }
  }
  map[actionId][slot] = binding;
  const ok = practicePreferences.setHotkeys(Hotkeys.diffFromDefaults(map));
  if (ok) practicePreferences.flush();
  statsDrawerState.resetMessage = '';
  statsDrawerState.backupMessage = !ok ? 'That key could not be saved.'
    : !binding ? 'Hotkey cleared.'
    : movedFrom ? `${Hotkeys.label(binding)} moved here from "${movedFrom}".` : 'Hotkey saved.';
}

// Called by renderSettingsView after the Brush card.
function appendHotkeysCard(container) {
  hotkeyRecordingEl = null;
  const section = createStatsSection('Hotkeys', 'Up to two keys for each action');
  const map = Hotkeys.effective(practicePreferences ? practicePreferences.getHotkeys() : {});
  section.appendChild(createStatsElement('div', 'settings-reset-description hotkey-hint',
      'Click a key box, then press the key. Esc cancels. Backspace or Delete empties the box.'));
  for (const action of Hotkeys.ACTIONS) {
    const row = createStatsElement('div', 'settings-slider-row hotkey-row');
    row.appendChild(createStatsElement('span', 'settings-slider-label', action.label));
    const slots = createStatsElement('div', 'hotkey-slots');
    for (let slot = 0; slot < 2; slot++) {
      const binding = map[action.id][slot];
      const text = binding ? Hotkeys.label(binding) : 'None';
      const recording = !!hotkeyRecording && hotkeyRecording.actionId === action.id && hotkeyRecording.slot === slot;
      const button = createStatsElement('button', 'settings-button hotkey-slot' + (binding ? '' : ' is-empty') + (recording ? ' is-recording' : ''),
          recording ? 'Press a key' : text);
      button.type = 'button';
      button.dataset.label = text;
      button.setAttribute('aria-label', `${action.label}, key ${slot + 1}: ${text}`);
      if (recording) hotkeyRecordingEl = button;
      button.addEventListener('click', () => {
        const same = !!hotkeyRecording && hotkeyRecording.actionId === action.id && hotkeyRecording.slot === slot;
        cancelHotkeyRecording();
        if (same) return;
        hotkeyRecording = { actionId: action.id, slot };
        statsDrawerState.backupMessage = '';
        refreshSettingsView();
      });
      slots.appendChild(button);
    }
    row.appendChild(slots);
    section.appendChild(row);
  }
  appendResetRow(section, 'Reset hotkeys', 'hotkeys', 'Returns every action to its default keys.');
  container.appendChild(section);
}

// While a box waits for a key, this takes every key press before anything else sees it (the window capture phase; the Settings Escape rule
// in 23-settings-modal.js steps aside while hotkeyRecording is set).
window.addEventListener('keydown', (e) => {
  if (!hotkeyRecording) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  if (e.repeat || Hotkeys.isModifierEvent(e)) return;       // a modifier on its own: wait for the key it goes with
  const { actionId, slot } = hotkeyRecording;
  if (e.key === 'Escape' || e.code === 'Escape') { cancelHotkeyRecording(); return; }
  if (e.key === 'Backspace' || e.code === 'Backspace' || e.key === 'Delete' || e.code === 'Delete') {
    hotkeyRecording = null;
    assignHotkey(actionId, slot, null);
    refreshSettingsView();
    return;
  }
  const binding = Hotkeys.fromEvent(e);
  if (!binding) {                                            // Tab, or a key the browser gives no name: keep waiting
    statsDrawerState.backupMessage = 'That key cannot be used for a hotkey.';
    refreshSettingsView();
    return;
  }
  hotkeyRecording = null;
  assignHotkey(actionId, slot, binding);
  refreshSettingsView();
}, true);

// A press anywhere except on a key box, or leaving the window, ends the recording (no redraw: the press may be on a button).
window.addEventListener('pointerdown', (e) => {
  if (!hotkeyRecording) return;
  if (e.target && e.target.closest && e.target.closest('.hotkey-slot')) return;
  cancelHotkeyRecording();
}, true);
window.addEventListener('blur', cancelHotkeyRecording);