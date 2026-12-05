// --- Notes box: holding the right button still opens a clean text box; it saves as you type ---
// A note is stored as an insight (practicePreferences.addInsight / updateInsight / deleteInsight).
// A strip under the box expands downward into a search row and a grid of cards for the other notes: click a card's text to edit it, pin it, filter by its rule, delete it (one press, with an Undo line).

const notesOverlay = document.getElementById('notes-overlay');
const notesPanel = document.getElementById('notes-panel');
const notesBox = document.getElementById('notes-box');
const notesStrip = document.getElementById('notes-strip');
const notesListWrap = document.getElementById('notes-list-wrap');
const notesList = document.getElementById('notes-list');
const notesSearch = document.getElementById('notes-search');
const notesFilterChip = document.getElementById('notes-filter');
const notesUndo = document.getElementById('notes-undo');
const notesUndoButton = document.getElementById('notes-undo-button');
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
  notesSearch.value = '';
  notesFilter = null;
  setNotesList(false, true); // the list always opens collapsed
  notesOverlay.hidden = false;
  notesOpen = true;
  void notesOverlay.offsetWidth; // flush styles so the fade starts from opacity 0 instead of popping in
  notesOverlay.classList.add('is-open');
  setTimeout(() => notesBox.focus(), 0);
}

function closeNotesBox() {
  if (!notesOpen) return;
  finishNotesRowEdit();
  commitPendingDelete();
  saveNote();
  practicePreferences.flush();
  notesOverlay.classList.remove('is-open');
  notesOpen = false;
  notesBox.blur();
  notesCloseTimer = setTimeout(() => { notesCloseTimer = null; notesOverlay.hidden = true; }, 300);
}

notesBox.addEventListener('input', saveNote);

// The Notes button on the command bar: the same as holding the right button still, with the same refusals.
document.getElementById('command-notes')?.addEventListener('click', () => {
  if (notesOpen || isDrawing || dataOperationInProgress) return;
  if (typeof isSettingsModalOpen === 'function' && isSettingsModalOpen()) return;
  if (typeof isStatsModalOpen === 'function' && isStatsModalOpen()) return;
  openNotesBox();
});
window.addEventListener('pagehide', () => { if (notesOpen) { commitPendingDelete(); practicePreferences.flush(); } });
document.addEventListener('visibilitychange', () => { if (document.hidden && notesOpen) { commitPendingDelete(); practicePreferences.flush(); } });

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
    if (isDrawing || dataOperationInProgress || notesOpen || (typeof isSettingsModalOpen === 'function' && isSettingsModalOpen()) || (typeof isStatsModalOpen === 'function' && isStatsModalOpen())) return;
    notesHoldFired = true;
    dropPanPress(); // ends a pan in progress; the release will not toggle glide
    rightPanActiveAtMs = performance.now(); // lets the existing contextmenu guard swallow the browser menu
    openNotesBox();
  }, NOTES_HOLD_MS);
}

let notesSwallowClick = false, notesSwallowRight = false, notesClosedByPanPress = false;

window.addEventListener('pointerdown', (e) => {
  notesSwallowClick = false;
  if (notesOpen) {
    if (notesPanel.contains(e.target)) return; // inside the box, its strip or its list: normal editing and buttons, the right-click menu stays usable
    closeNotesBox();
    if (e.button === 1 || e.button === 2) {
      // A middle or right press closes the box and carries on to the canvas as a pan press: dragging pans at once.
      // A quick click only closes the box (see markPanPressNoGlide in 16-input-pointer.js), and the browser menu stays away.
      if (e.button === 2) notesSwallowRight = true;
      notesClosedByPanPress = true;
      return;
    }
    // Any other press (left, pen, touch, extra buttons) is used up: it only closes the box.
    e.preventDefault();
    e.stopPropagation();
    if (e.button === 0) notesSwallowClick = true;
    return;
  }
  if (e.pointerType !== 'mouse' || e.button !== 2) return;
  if (typeof isSettingsModalOpen === 'function' && isSettingsModalOpen()) return;
  if (typeof isStatsModalOpen === 'function' && isStatsModalOpen()) return;
  cancelNotesHold();
  if (glide.active || isDrawing || dataOperationInProgress) return;
  armNotesHold(e.clientX, e.clientY);
}, true);

// Bubble phase: the input surface has already made its panPress by now.
window.addEventListener('pointerdown', () => {
  if (!notesClosedByPanPress) return;
  notesClosedByPanPress = false;
  markPanPressNoGlide();
});

window.addEventListener('click', (e) => {
  if (!notesSwallowClick) return;
  notesSwallowClick = false;
  e.preventDefault();
  e.stopPropagation();
}, true);

// While the box is open the wheel does nothing outside it (inside, it scrolls the text or the list).
window.addEventListener('wheel', (e) => {
  if (notesOpen && !notesPanel.contains(e.target)) { e.preventDefault(); e.stopPropagation(); }
}, { capture: true, passive: false });

// A press that moves 5 px or more from where the right button went down is a pan: it never opens the box, even if the pointer then stops and the button stays held.
window.addEventListener('pointermove', (e) => {
  if (notesHoldStart && Math.hypot(e.clientX - notesHoldStart.x, e.clientY - notesHoldStart.y) >= PAN_DRAG_THRESHOLD_PX) cancelNotesHold();
}, true);

window.addEventListener('pointerup', (e) => {
  if (e.button === 2 && notesSwallowRight) { notesSwallowRight = false; rightPanActiveAtMs = performance.now(); }
  if (e.button !== 2) return;
  cancelNotesHold();
  if (notesHoldFired) { notesHoldFired = false; rightPanActiveAtMs = performance.now(); }
}, true);

window.addEventListener('pointercancel', cancelNotesHold, true);
window.addEventListener('blur', () => { cancelNotesHold(); notesHoldFired = false; notesSwallowRight = false; notesClosedByPanPress = false; });

window.addEventListener('keydown', (e) => {
  if (notesOpen && (e.key === 'Escape' || e.code === 'Escape')) {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (notesRowEdit) { finishNotesRowEdit(); return; } // the first Escape ends an edit in the list, the next one closes the box
    if (document.activeElement === notesSearch && notesSearch.value) { notesSearch.value = ''; renderNotesList(); fitNotesList(false); return; } // the first Escape in the search box clears it
    closeNotesBox();
  }
}, true);

// --- Notes list: a strip under the box expands downward into a search row and a grid of cards for the other notes ---
// The note being written in the box is not listed (it is the box). Pinned cards come first, then the rest; newest first in each group.
// A card: its text (about six lines, then cut), and a footer with the rule tag (press it to show only that rule's notes), Pin and delete.
// Clicking the text edits it in place; it saves as you type. Delete is one press with an Undo line: the note is removed for good when the line goes away.
const NOTES_LIST_MAX_PX = 400;  // the list is never taller than this, then it scrolls
const NOTES_LIST_EDGE_PX = 24;  // and it never reaches closer than this to the bottom of the window
const NOTES_UNDO_MS = 5000;     // how long Undo stays
let notesListOpen = false;
let notesRowEdit = null;        // { id, card, input, textButton, clamp, before } while a card's text is being edited
let notesFilter = null;         // null, or { ruleId }: show only the notes written under that rule (ruleId null = no rule)
let notesPendingDelete = null;  // { id, timer }: a deleted card that Undo can still bring back

// Sets the list's height, and the panel's shift (half of it), which keeps the top of the box still while the list grows downward.
function fitNotesList(instant) {
  let height = 0;
  if (notesListOpen) {
    const base = notesPanel.offsetHeight - notesListWrap.offsetHeight;
    const room = Math.floor((window.innerHeight - base) / 2 - NOTES_LIST_EDGE_PX);
    height = Math.max(0, Math.min(NOTES_LIST_MAX_PX, notesListWrap.scrollHeight, room));
  }
  if (instant) notesPanel.classList.add('is-instant');
  notesListWrap.style.height = height + 'px';
  notesPanel.style.setProperty('--notes-shift', (height / 2) + 'px');
  if (instant) { void notesPanel.offsetWidth; notesPanel.classList.remove('is-instant'); }
}

function setNotesList(open, instant) {
  if (!open) finishNotesRowEdit();
  notesListOpen = open;
  notesStrip.setAttribute('aria-expanded', open ? 'true' : 'false');
  notesStrip.setAttribute('aria-label', open ? 'Hide all notes' : 'Show all notes');
  notesPanel.classList.toggle('is-list-open', open);
  if (open) renderNotesList();
  fitNotesList(instant);
}

// The tag on a card: the rule's count when the note was written, over the rule's goal.
function notesRuleTag(note, rules) {
  if (note.ruleId === null) return 'No rule';
  const rule = rules.get(note.ruleId);
  return rule && rule.goal ? `Rule \u00b7 ${note.ruleStrokes}/${rule.goal}` : `Rule \u00b7 ${note.ruleStrokes}`;
}

function renderNotesList() {
  notesRowEdit = null;
  notesList.textContent = '';
  const snapshot = practicePreferences.snapshot();
  const rules = new Map(snapshot.rules.items.map(rule => [rule.id, rule]));
  const hiddenId = notesPendingDelete ? notesPendingDelete.id : null;
  const query = notesSearch.value.trim().toLowerCase();
  const all = snapshot.insights.items.filter(note => note.id !== notesNoteId && note.id !== hiddenId).reverse();
  const shown = all.filter(note => (!notesFilter || note.ruleId === notesFilter.ruleId) && (!query || note.text.toLowerCase().includes(query)));
  const pinned = shown.filter(note => note.pinned);
  const others = shown.filter(note => !note.pinned);
  syncNotesFilterChip(rules);
  if (!shown.length) {
    notesList.appendChild(createStatsElement('div', 'notes-empty', all.length ? 'No matching notes.' : 'No notes yet.'));
    return;
  }
  if (pinned.length) notesList.appendChild(createStatsElement('div', 'notes-group', 'Pinned'));
  for (const note of pinned) notesList.appendChild(buildNotesCard(note, rules));
  if (pinned.length && others.length) notesList.appendChild(createStatsElement('div', 'notes-group', 'Others'));
  for (const note of others) notesList.appendChild(buildNotesCard(note, rules));
}

// The chip next to the search box: shown while a rule filter is on; pressing it clears the filter.
function syncNotesFilterChip(rules) {
  notesFilterChip.hidden = !notesFilter;
  if (!notesFilter) return;
  const rule = notesFilter.ruleId === null ? null : rules.get(notesFilter.ruleId);
  notesFilterChip.textContent = (notesFilter.ruleId === null ? 'No rule' : 'Rule: ' + (rule ? rule.text : '')) + ' \u00d7';
  notesFilterChip.title = 'Show notes from every rule';
  notesFilterChip.setAttribute('aria-label', 'Show notes from every rule');
}

function rerenderNotesList() {
  const top = notesListWrap.scrollTop;
  renderNotesList();
  fitNotesList(false);
  notesListWrap.scrollTop = top;
}

function buildNotesCard(note, rules) {
  const card = createStatsElement('div', 'notes-card');
  const textButton = createStatsElement('button', 'notes-card-text');
  textButton.type = 'button';
  textButton.title = 'Click to edit';
  const clamp = createStatsElement('span', 'notes-card-clamp', note.text);
  textButton.appendChild(clamp);
  textButton.addEventListener('click', () => startNotesRowEdit(note.id, card, textButton, clamp));
  const foot = createStatsElement('div', 'notes-card-foot');
  const rule = note.ruleId === null ? null : rules.get(note.ruleId);
  const tag = createStatsElement('button', 'notes-card-tag', notesRuleTag(note, rules));
  tag.type = 'button';
  tag.title = (rule ? rule.text : 'Written while no rule was running') + ' \u2014 press to show only these notes';
  tag.addEventListener('click', () => {
    notesFilter = notesFilter && notesFilter.ruleId === note.ruleId ? null : { ruleId: note.ruleId };
    rerenderNotesList();
  });
  const pin = createStatsElement('button', 'notes-card-pin', note.pinned ? 'Pinned' : 'Pin');
  pin.type = 'button';
  pin.setAttribute('aria-pressed', note.pinned ? 'true' : 'false');
  pin.addEventListener('click', () => {
    finishNotesRowEdit();
    practicePreferences.setInsightPinned(note.id, !note.pinned);
    practicePreferences.flush();
    rerenderNotesList();
  });
  const del = createStatsElement('button', 'notes-card-delete', '\u00d7');
  del.type = 'button';
  del.setAttribute('aria-label', 'Delete note');
  del.addEventListener('click', () => deleteNoteWithUndo(note.id));
  foot.appendChild(tag);
  foot.appendChild(pin);
  foot.appendChild(del);
  card.appendChild(textButton);
  card.appendChild(foot);
  return card;
}

function startNotesRowEdit(id, card, textButton, clamp) {
  finishNotesRowEdit();
  const note = practicePreferences.snapshot().insights.items.find(item => item.id === id);
  if (!note) return;
  const input = document.createElement('textarea');
  input.className = 'notes-card-edit';
  input.maxLength = 8000;
  input.rows = 1;
  input.spellcheck = false;
  input.value = note.text;
  input.setAttribute('aria-label', 'Edit note');
  card.classList.add('is-editing');
  card.replaceChild(input, textButton);
  notesRowEdit = { id, card, input, textButton, clamp, before: note.text };
  input.addEventListener('input', () => { if (input.value.trim()) practicePreferences.updateInsight(id, input.value); });
  input.addEventListener('blur', finishNotesRowEdit);
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
  fitNotesList(false);
}

// Ends an edit. An emptied note keeps its old text: a note is removed only by its delete button.
function finishNotesRowEdit() {
  const edit = notesRowEdit;
  if (!edit) return;
  notesRowEdit = null;
  const kept = edit.input.value.trim() || edit.before;
  practicePreferences.updateInsight(edit.id, kept);
  practicePreferences.flush();
  edit.clamp.textContent = kept;
  edit.card.classList.remove('is-editing');
  if (edit.input.parentNode === edit.card) edit.card.replaceChild(edit.textButton, edit.input);
  fitNotesList(false);
}

// Delete: the card goes at once and Undo shows for NOTES_UNDO_MS. The note is really deleted when that ends, when another note is
// deleted, or when the box closes (commitPendingDelete). Undo only has to cancel that.
function commitPendingDelete() {
  const pending = notesPendingDelete;
  if (!pending) return;
  clearTimeout(pending.timer);
  notesPendingDelete = null;
  notesUndo.hidden = true;
  practicePreferences.deleteInsight(pending.id);
  practicePreferences.flush();
}

function deleteNoteWithUndo(id) {
  finishNotesRowEdit();
  commitPendingDelete();
  notesPendingDelete = { id, timer: setTimeout(() => { commitPendingDelete(); fitNotesList(false); }, NOTES_UNDO_MS) };
  notesUndo.hidden = false;
  rerenderNotesList();
}

notesUndoButton.addEventListener('click', () => {
  const pending = notesPendingDelete;
  if (!pending) return;
  clearTimeout(pending.timer);
  notesPendingDelete = null;
  notesUndo.hidden = true;
  rerenderNotesList();
});

notesFilterChip.addEventListener('click', () => { notesFilter = null; rerenderNotesList(); });
notesSearch.addEventListener('input', rerenderNotesList);
notesStrip.addEventListener('click', () => setNotesList(!notesListOpen, false));
window.addEventListener('resize', () => { if (notesOpen && notesListOpen) fitNotesList(true); });
