// --- Notes box: holding the right button still opens a clean text box; it saves as you type ---
// A note is stored as an insight (practicePreferences.addInsight / updateInsight / deleteInsight).
// Nothing shows the notes yet.

const notesOverlay = document.getElementById('notes-overlay');
const notesBox = document.getElementById('notes-box');
const NOTES_HOLD_MS = 500;
let notesOpen = false, notesNoteId = null, notesCloseTimer = null;
let notesHoldTimer = null, notesHoldStart = null, notesHoldFired = false;

// Each opening starts a new, empty note. Typing saves it; emptying it removes it.
function saveNote() {
  const text = notesBox.value;
  if (!text.trim()) {
    if (notesNoteId !== null) { practicePreferences.deleteInsight(notesNoteId); notesNoteId = null; }
    return;
  }
  if (notesNoteId === null) {
    if (!practicePreferences.addInsight(text)) return;
    const items = practicePreferences.snapshot().insights.items;
    notesNoteId = items[items.length - 1].id;
  } else {
    practicePreferences.updateInsight(notesNoteId, text);
  }
}

function openNotesBox() {
  if (notesOpen) return;
  if (notesCloseTimer !== null) { clearTimeout(notesCloseTimer); notesCloseTimer = null; }
  notesBox.value = '';
  notesNoteId = null;
  notesOverlay.hidden = false;
  notesOpen = true;
  void notesOverlay.offsetWidth; // flush styles so the fade starts from opacity 0 instead of popping in
  notesOverlay.classList.add('is-open');
  setTimeout(() => notesBox.focus(), 0);
}

function closeNotesBox() {
  if (!notesOpen) return;
  saveNote();
  practicePreferences.flush();
  notesOverlay.classList.remove('is-open');
  notesOpen = false;
  notesBox.blur();
  notesCloseTimer = setTimeout(() => { notesCloseTimer = null; notesOverlay.hidden = true; }, 300);
}

notesBox.addEventListener('input', saveNote);
window.addEventListener('pagehide', () => { if (notesOpen) practicePreferences.flush(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && notesOpen) practicePreferences.flush(); });

// Hold the right button still for NOTES_HOLD_MS to open the box. Closing is done by any press outside it (below).
function cancelNotesHold() {
  if (notesHoldTimer !== null) { clearTimeout(notesHoldTimer); notesHoldTimer = null; }
  notesHoldStart = null;
}

function armNotesHold(x, y) {
  if (notesHoldTimer !== null) clearTimeout(notesHoldTimer);
  notesHoldStart = { x, y };
  notesHoldTimer = setTimeout(() => {
    notesHoldTimer = null;
    notesHoldStart = null;
    if (isDrawing || dataOperationInProgress || notesOpen) return;
    notesHoldFired = true;
    dropPanPress(); // ends a pan in progress; the release will not toggle glide
    rightPanActiveAtMs = performance.now(); // lets the existing contextmenu guard swallow the browser menu
    openNotesBox();
  }, NOTES_HOLD_MS);
}

let notesSwallowClick = false;

window.addEventListener('pointerdown', (e) => {
  notesSwallowClick = false;
  if (notesOpen) {
    if (e.target === notesBox) return; // inside the box: normal text editing, the right-click menu stays usable
    // Outside the box the dim is only a veil: any press closes the box.
    closeNotesBox();
    if (e.button === 0) {
      // A left click only closes: no stroke starts and no button under the dim is pressed.
      e.preventDefault();
      e.stopPropagation();
      notesSwallowClick = true;
    }
    // A middle or right press carries on to the canvas as if the box was never there (hold and drag pans, a quick click enters glide).
    return;
  }
  if (e.pointerType !== 'mouse' || e.button !== 2) return;
  cancelNotesHold();
  if (glide.active || isDrawing || dataOperationInProgress) return;
  armNotesHold(e.clientX, e.clientY);
}, true);

window.addEventListener('click', (e) => {
  if (!notesSwallowClick) return;
  notesSwallowClick = false;
  e.preventDefault();
  e.stopPropagation();
}, true);

// While the box is open the wheel does nothing outside it (inside, it scrolls the text).
window.addEventListener('wheel', (e) => {
  if (notesOpen && e.target !== notesBox) { e.preventDefault(); e.stopPropagation(); }
}, { capture: true, passive: false });

// A press that moves 5 px or more from where the right button went down is a pan: it never opens the box, even if the pointer then stops and the button stays held.
window.addEventListener('pointermove', (e) => {
  if (notesHoldStart && Math.hypot(e.clientX - notesHoldStart.x, e.clientY - notesHoldStart.y) >= PAN_DRAG_THRESHOLD_PX) cancelNotesHold();
}, true);

window.addEventListener('pointerup', (e) => {
  if (e.button !== 2) return;
  cancelNotesHold();
  if (notesHoldFired) { notesHoldFired = false; rightPanActiveAtMs = performance.now(); }
}, true);

window.addEventListener('pointercancel', cancelNotesHold, true);
window.addEventListener('blur', () => { cancelNotesHold(); notesHoldFired = false; });

window.addEventListener('keydown', (e) => {
  if (notesOpen && (e.key === 'Escape' || e.code === 'Escape')) {
    e.preventDefault();
    e.stopImmediatePropagation();
    closeNotesBox();
  }
}, true);
