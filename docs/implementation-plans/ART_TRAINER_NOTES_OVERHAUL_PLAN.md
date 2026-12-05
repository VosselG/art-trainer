# Art Trainer: notes overhaul plan (a card grid in the style of Google Keep)

Written 2026-12-04 by the planner (Sonnet). The implementer (Haiku) applies it and does not commit.

## 1. Why

The notes list under the notes box is a plain list of rows. The owner wants it closer to Google Keep, and one bug fixed: pressing the `x` on a note shows `Delete?` and then deleting never happens. The cause is the global click handler in `js/app/17-view-controls.js` that blurs every button after a mouse click; the delete button's own blur listener put the `x` back before the second press could count. The new delete has no first-press state, so the bug cannot return (and `17-view-controls.js` stays as it is).

The owner asked the planner to suggest the features; this plan is the planner's pick (the owner can cut any of it before applying):

- **Cards, not rows.** The list becomes a grid of cards (about 6 lines of each note, then cut). Click a card's text to edit it in place; it saves as you type, as before.
- **Search.** A text box at the top of the list filters the cards by their text as you type. It stays at the top while the cards scroll.
- **Pin.** Each card has a Pin button. Pinned notes come first, under the label Pinned; the rest are under Others (the labels show only while something is pinned). Newest first inside each group.
- **Rule tag.** The rule count of each card becomes a small tag: `Rule · 24/100` (the rule's count when the note was written, over its goal), `Rule · 24` for an old rule that had no goal, `No rule` when none was running. Hover for the rule's wording. Pressing a tag shows only the notes written under that rule; a chip next to the search box shows the filter and clears it.
- **Delete with Undo.** One press on `×` removes the card at once and an Undo line shows under the search box for 5 seconds. The note is deleted for good when the line goes away (after 5 seconds, when another note is deleted, or when the box closes). Undo brings it back.
- **A wider list.** While the list is open the panel is at least 560px wide (or the window minus 48px), so there are two or three cards across; the list is at most 400px high and then scrolls.

Left out on purpose (not asked for and not in the app's spirit): titles, colours, labels, checklists, archive and trash, drag to reorder.

Notes stay descriptive: no counts to reach, no scoring. The pin is only for ordering.

## 2. Version

By hand in `config.js`: raise the minor number by one and set the patch to 0 (a behaviour change), whatever it is when you apply this plan. Name the new version in the completion summary. Write the number nowhere else.

## 3. Files that may change

- `index.html`
- `js/app/21-notes-modal.js`
- `js/practice/practice-preferences.js`
- `css/utility-views.css`
- `docs/DESIGN_LANGUAGE.md`
- `docs/PROJECT_OVERVIEW.md`
- `config.js` (by hand, section 2)

## 4. How it works

- A note (an insight) gains an optional field `pinned` (a boolean). A save or backup made before this has none and loads as `false`; any other value is invalid. `addInsight` writes `pinned: false`. A new method `setInsightPinned(id, pinned)` changes it.
- The list area (`#notes-list-wrap`) now holds a sticky tools row (`#notes-tools`: the search box `#notes-search`, the filter chip `#notes-filter`, the undo line `#notes-undo`) and the grid `#notes-list`.
- `renderNotesList` builds the grid from the saved notes, minus the note being written in the box and a note that is waiting to be deleted, filtered by the search text and the rule filter.
- The delete is deferred: `deleteNoteWithUndo` hides the card and starts a 5 second timer; `commitPendingDelete` does the real `deleteInsight` (on the timer, on the next delete, on closing the box, on page hide). Undo cancels the timer. No new restore method is needed.
- The function names `startNotesRowEdit`, `finishNotesRowEdit` and the variable `notesRowEdit` keep their names (the Escape handler and the docs use them).

## 5. Edits

Apply in order. Every Find must match exactly once.

### The list markup `index.html`

Find:
```
      <div id="notes-list-wrap" class="notes-list-wrap"><div id="notes-list" class="notes-list"></div></div>
```
Replace with:
```
      <div id="notes-list-wrap" class="notes-list-wrap">
        <div id="notes-tools" class="notes-tools">
          <input id="notes-search" class="notes-search" type="text" maxlength="200" autocomplete="off" spellcheck="false" placeholder="Search notes" aria-label="Search notes">
          <button id="notes-filter" class="notes-filter" type="button" hidden></button>
          <div id="notes-undo" class="notes-undo" hidden><span class="notes-undo-text">Note deleted</span><button id="notes-undo-button" class="notes-undo-button" type="button">Undo</button></div>
        </div>
        <div id="notes-list" class="notes-list"></div>
      </div>
```

### Notes can be pinned `js/practice/practice-preferences.js`

Find:
```
      const { id, text, atMs, ruleId, ruleStrokes } = item;
```
Replace with:
```
      const { id, text, atMs, ruleId, ruleStrokes } = item;
      const pinned = item.pinned === undefined ? false : item.pinned; // optional: a save made before pinning loads as not pinned
      if (typeof pinned !== 'boolean') return null;
```

Find:
```
      clean.push({ id, text, atMs, ruleId, ruleStrokes });
```
Replace with:
```
      clean.push({ id, text, atMs, ruleId, ruleStrokes, pinned });
```

Find:
```
ruleId: rule ? rule.id : null, ruleStrokes: rule ? rule.strokes : null });
```
Replace with:
```
ruleId: rule ? rule.id : null, ruleStrokes: rule ? rule.strokes : null, pinned: false });
```

Find:
```
      items[index].text = clean;
      return commitInsights({ nextId: data.insights.nextId, items });
    }
```
Replace with:
```
      items[index].text = clean;
      return commitInsights({ nextId: data.insights.nextId, items });
    }
    function setInsightPinned(id, pinned) {
      if (typeof pinned !== 'boolean') return false;
      const items = data.insights.items.map(item => ({ ...item }));
      const index = items.findIndex(item => item.id === id);
      if (index === -1) return false;
      items[index].pinned = pinned;
      return commitInsights({ nextId: data.insights.nextId, items });
    }
```

Find:
```
addInsight, deleteInsight, updateInsight, flush: persist,
```
Replace with:
```
addInsight, deleteInsight, updateInsight, setInsightPinned, flush: persist,
```

### The notes script `js/app/21-notes-modal.js`

Find:
```
// A strip under the box expands downward into a list of the other notes: click a note's text to edit it, delete it with two clicks.
```
Replace with:
```
// A strip under the box expands downward into a search row and a grid of cards for the other notes: click a card's text to edit it, pin it, filter by its rule, delete it (one press, with an Undo line).
```

Find:
```
const notesList = document.getElementById('notes-list');
```
Replace with:
```
const notesList = document.getElementById('notes-list');
const notesSearch = document.getElementById('notes-search');
const notesFilterChip = document.getElementById('notes-filter');
const notesUndo = document.getElementById('notes-undo');
const notesUndoButton = document.getElementById('notes-undo-button');
```

Find:
```
  notesBox.value = '';
  notesNoteId = null;
  setNotesList(false, true); // the list always opens collapsed
```
Replace with:
```
  notesBox.value = '';
  notesNoteId = null;
  notesSearch.value = '';
  notesFilter = null;
  setNotesList(false, true); // the list always opens collapsed
```

Find:
```
  finishNotesRowEdit();
  saveNote();
  practicePreferences.flush();
  notesOverlay.classList.remove('is-open');
```
Replace with:
```
  finishNotesRowEdit();
  commitPendingDelete();
  saveNote();
  practicePreferences.flush();
  notesOverlay.classList.remove('is-open');
```

Find:
```
window.addEventListener('pagehide', () => { if (notesOpen) practicePreferences.flush(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && notesOpen) practicePreferences.flush(); });
```
Replace with:
```
window.addEventListener('pagehide', () => { if (notesOpen) { commitPendingDelete(); practicePreferences.flush(); } });
document.addEventListener('visibilitychange', () => { if (document.hidden && notesOpen) { commitPendingDelete(); practicePreferences.flush(); } });
```

Find:
```
    if (notesRowEdit) { finishNotesRowEdit(); return; } // the first Escape ends an edit in the list, the next one closes the box
```
Replace with:
```
    if (notesRowEdit) { finishNotesRowEdit(); return; } // the first Escape ends an edit in the list, the next one closes the box
    if (document.activeElement === notesSearch && notesSearch.value) { notesSearch.value = ''; renderNotesList(); fitNotesList(false); return; } // the first Escape in the search box clears it
```

Find:
```
// --- Notes list: a strip under the box expands downward into a scrolling list of the other notes ---
// The note being written in the box is not listed (it is the box). Newest first. Each row: text, the rule's stroke count when the
// note was written, and a delete button that needs a second click. Clicking the text edits it in place; it saves as you type.
const NOTES_LIST_MAX_PX = 320;  // the list is never taller than this, then it scrolls
const NOTES_LIST_EDGE_PX = 24;  // and it never reaches closer than this to the bottom of the window
let notesListOpen = false;
let notesRowEdit = null;        // { id, row, input, textButton, clamp, before } while a row's text is being edited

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

function renderNotesList() {
  notesRowEdit = null;
  notesList.textContent = '';
  const snapshot = practicePreferences.snapshot();
  const rules = new Map(snapshot.rules.items.map(rule => [rule.id, rule]));
  const notes = snapshot.insights.items.filter(note => note.id !== notesNoteId).reverse();
  if (!notes.length) notesList.appendChild(createStatsElement('div', 'notes-empty', 'No notes yet.'));
  for (const note of notes) notesList.appendChild(buildNotesRow(note, rules));
}

function buildNotesRow(note, rules) {
  const row = createStatsElement('div', 'notes-row');
  const textButton = createStatsElement('button', 'notes-row-text');
  textButton.type = 'button';
  textButton.title = 'Click to edit';
  const clamp = createStatsElement('span', 'notes-row-clamp', note.text);
  textButton.appendChild(clamp);
  textButton.addEventListener('click', () => startNotesRowEdit(note.id, row, textButton, clamp));
  const rule = note.ruleId === null ? null : rules.get(note.ruleId);
  const count = createStatsElement('span', 'notes-row-count', note.ruleStrokes === null ? '-' : String(note.ruleStrokes));
  count.title = rule ? `Written at stroke ${note.ruleStrokes} of the rule: ${rule.text}` : 'Written while no rule was running';
  const del = createStatsElement('button', 'notes-row-delete', '\u00d7');
  del.type = 'button';
  del.setAttribute('aria-label', 'Delete note');
  del.addEventListener('blur', () => { del.classList.remove('is-confirming'); del.textContent = '\u00d7'; });
  del.addEventListener('click', () => {
    if (!del.classList.contains('is-confirming')) { del.classList.add('is-confirming'); del.textContent = 'Delete?'; return; }
    if (notesRowEdit && notesRowEdit.id === note.id) notesRowEdit = null;
    practicePreferences.deleteInsight(note.id);
    practicePreferences.flush();
    row.remove();
    if (!notesList.querySelector('.notes-row')) notesList.appendChild(createStatsElement('div', 'notes-empty', 'No notes yet.'));
    fitNotesList(false);
  });
  row.appendChild(textButton);
  row.appendChild(count);
  row.appendChild(del);
  return row;
}

function startNotesRowEdit(id, row, textButton, clamp) {
  finishNotesRowEdit();
  const note = practicePreferences.snapshot().insights.items.find(item => item.id === id);
  if (!note) return;
  const input = document.createElement('textarea');
  input.className = 'notes-row-edit';
  input.maxLength = 8000;
  input.rows = 1;
  input.spellcheck = false;
  input.value = note.text;
  input.setAttribute('aria-label', 'Edit note');
  row.classList.add('is-editing');
  row.replaceChild(input, textButton);
  notesRowEdit = { id, row, input, textButton, clamp, before: note.text };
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
  edit.row.classList.remove('is-editing');
  if (edit.input.parentNode === edit.row) edit.row.replaceChild(edit.textButton, edit.input);
  fitNotesList(false);
}

notesStrip.addEventListener('click', () => setNotesList(!notesListOpen, false));
window.addEventListener('resize', () => { if (notesOpen && notesListOpen) fitNotesList(true); });
```
Replace with:
```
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
```

### The styles `css/utility-views.css`

Find:
```
box-sizing:border-box; max-width:min(772px, calc(100vw - 48px)); max-height:min(772px, calc(100vh - 48px));
```
Replace with:
```
box-sizing:border-box; min-width:0; max-width:min(772px, calc(100vw - 48px)); max-height:min(772px, calc(100vh - 48px));
```

Find:
```
opacity:0; transform:translateY(var(--notes-shift, 0px)); transition:opacity 0.3s var(--ease-out-quart), transform 0.3s var(--ease-out-quart); }
```
Replace with:
```
opacity:0; transform:translateY(var(--notes-shift, 0px)); transition:opacity 0.3s var(--ease-out-quart), transform 0.3s var(--ease-out-quart), min-width 0.3s var(--ease-out-quart); }
```

Find:
```
/* The list: its height is set by script (0 when collapsed); it scrolls past 320px. */
.notes-list-wrap { flex:0 0 auto; height:0; overflow-y:auto; overflow-x:hidden; overscroll-behavior:contain; scrollbar-width:thin; scrollbar-color:var(--border-strong) transparent; transition:height 0.3s var(--ease-out-quart); }
.notes-list { border-top:1px solid var(--divider); }
.notes-empty { padding:12px 16px; font-size:var(--font-xs); opacity:var(--opacity-faint); }
.notes-row { display:grid; grid-template-columns:minmax(0, 1fr) auto auto; align-items:start; gap:12px; padding:8px 16px; border-bottom:1px solid var(--divider); }
.notes-row:last-child { border-bottom:0; }
.notes-row.is-editing { background:var(--surface-1); }
.notes-row-text { appearance:none; display:block; min-width:0; padding:0; border:0; background:transparent; color:var(--text-color); font:inherit; font-size:var(--font-sm); line-height:1.4; text-align:left; cursor:text; opacity:var(--opacity-secondary); outline:none; transition:opacity 90ms var(--ease-out-quart); }
.notes-row-text:hover, .notes-row-text:focus-visible { opacity:1; }
.notes-row-clamp { display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; overflow:hidden; white-space:pre-wrap; overflow-wrap:anywhere; }
.notes-row-edit { display:block; width:100%; min-width:0; box-sizing:border-box; resize:none; padding:0; border:0; background:transparent; color:var(--text-color); font:inherit; font-size:var(--font-sm); line-height:1.4; outline:none; }
@supports (field-sizing: content) {
  .notes-row-edit { field-sizing:content; max-height:calc(var(--font-sm) * 8.4); }
}
.notes-row-count { min-width:3ch; padding-top:1px; font-size:var(--font-xs); font-variant-numeric:tabular-nums; line-height:1.4; text-align:right; white-space:nowrap; opacity:var(--opacity-faint); }
.notes-row-delete { appearance:none; min-width:22px; height:20px; padding:0 6px; border:1px solid transparent; border-radius:6px; background:transparent; color:var(--text-color); font:inherit; font-size:var(--font-md); line-height:1; cursor:pointer; opacity:var(--opacity-faint); outline:none; transition:opacity 90ms var(--ease-out-quart), background-color 90ms var(--ease-out-quart); }
.notes-row-delete:hover, .notes-row-delete:focus-visible { opacity:1; background:var(--surface-2); }
.notes-row-delete.is-confirming { border-color:var(--danger-border); background:var(--danger-surface); font-size:var(--font-xs); font-weight:600; opacity:1; }
.notes-row-delete.is-confirming:hover, .notes-row-delete.is-confirming:focus-visible { background:var(--danger-surface-strong); }
```
Replace with:
```
/* While the list is open the panel is wide enough for two or three cards across. */
.notes-panel.is-list-open { min-width:min(560px, calc(100vw - 48px)); }
/* The list: its height is set by script (0 when collapsed); it scrolls past 400px. It holds the tools row (stays at the top) and the grid of cards. */
.notes-list-wrap { flex:0 0 auto; height:0; overflow-y:auto; overflow-x:hidden; overscroll-behavior:contain; scrollbar-width:thin; scrollbar-color:var(--border-strong) transparent; transition:height 0.3s var(--ease-out-quart); }
.notes-tools { position:sticky; top:0; z-index:1; display:flex; flex-wrap:wrap; align-items:center; gap:8px; padding:8px 12px; background:var(--panel-bg-solid); border-top:1px solid var(--divider); border-bottom:1px solid var(--divider); }
.notes-search { flex:1 1 140px; min-width:0; height:28px; box-sizing:border-box; padding:0 10px; background:var(--surface-1); border:1px solid var(--panel-border); border-radius:6px; color:var(--text-color); font:inherit; font-size:var(--font-sm); outline:none; transition:background-color 90ms var(--ease-out-quart), border-color 90ms var(--ease-out-quart); }
.notes-search::placeholder { color:var(--text-color); opacity:var(--opacity-faint); }
.notes-search:hover { background:var(--surface-2); }
.notes-search:focus { border-color:var(--border-strong); }
.notes-filter { appearance:none; flex:0 1 auto; max-width:45%; height:28px; box-sizing:border-box; padding:0 10px; border:1px solid var(--panel-border); border-radius:6px; background:var(--surface-2); color:var(--text-color); font:inherit; font-size:var(--font-xs); font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; cursor:pointer; outline:none; transition:background-color 90ms var(--ease-out-quart), border-color 90ms var(--ease-out-quart); }
.notes-filter[hidden] { display:none; }
.notes-filter:hover, .notes-filter:focus-visible { background:var(--surface-3); }
.notes-filter:focus-visible { border-color:var(--border-strong); }
.notes-undo { flex:1 0 100%; display:flex; align-items:center; justify-content:space-between; gap:8px; font-size:var(--font-xs); }
.notes-undo[hidden] { display:none; }
.notes-undo-text { opacity:var(--opacity-muted); }
.notes-undo-button { appearance:none; height:22px; padding:0 8px; border:1px solid var(--panel-border); border-radius:6px; background:var(--surface-1); color:var(--text-color); font:inherit; font-size:var(--font-xs); font-weight:600; cursor:pointer; outline:none; transition:background-color 90ms var(--ease-out-quart), border-color 90ms var(--ease-out-quart); }
.notes-undo-button:hover, .notes-undo-button:focus-visible { background:var(--surface-2); }
.notes-undo-button:focus-visible { border-color:var(--border-strong); }
.notes-list { display:grid; grid-template-columns:repeat(auto-fill, minmax(200px, 1fr)); gap:8px; align-items:start; padding:12px; }
.notes-empty { grid-column:1 / -1; padding:12px 4px; font-size:var(--font-xs); opacity:var(--opacity-faint); }
.notes-group { grid-column:1 / -1; font-size:var(--font-xs); opacity:var(--opacity-faint); }
.notes-group:not(:first-child) { margin-top:4px; }
.notes-card { display:flex; flex-direction:column; min-width:0; background:var(--surface-1); border:1px solid var(--panel-border); border-radius:8px; transition:border-color 90ms var(--ease-out-quart); }
.notes-card.is-editing { border-color:var(--border-strong); }
.notes-card-text { appearance:none; display:block; min-width:0; padding:10px 12px 6px; border:0; background:transparent; color:var(--text-color); font:inherit; font-size:var(--font-sm); line-height:1.4; text-align:left; cursor:text; opacity:var(--opacity-secondary); outline:none; transition:opacity 90ms var(--ease-out-quart); }
.notes-card-text:hover, .notes-card-text:focus-visible { opacity:1; }
.notes-card-clamp { display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:6; overflow:hidden; white-space:pre-wrap; overflow-wrap:anywhere; }
.notes-card-edit { display:block; width:100%; min-width:0; box-sizing:border-box; resize:none; padding:10px 12px 6px; border:0; background:transparent; color:var(--text-color); font:inherit; font-size:var(--font-sm); line-height:1.4; outline:none; }
@supports (field-sizing: content) {
  .notes-card-edit { field-sizing:content; max-height:calc(var(--font-sm) * 14 + 16px); }
}
.notes-card-foot { display:flex; align-items:center; gap:4px; padding:4px 6px 6px 8px; }
.notes-card-tag, .notes-card-pin, .notes-card-delete { appearance:none; height:20px; padding:0 6px; border:1px solid transparent; border-radius:6px; background:transparent; color:var(--text-color); font:inherit; font-size:var(--font-xs); line-height:1; white-space:nowrap; cursor:pointer; opacity:var(--opacity-faint); outline:none; transition:opacity 90ms var(--ease-out-quart), background-color 90ms var(--ease-out-quart), border-color 90ms var(--ease-out-quart); }
.notes-card-tag { flex:1 1 auto; min-width:0; text-align:left; font-variant-numeric:tabular-nums; overflow:hidden; text-overflow:ellipsis; }
.notes-card-pin, .notes-card-delete { flex:0 0 auto; }
.notes-card-delete { min-width:22px; font-size:var(--font-md); }
.notes-card-tag:hover, .notes-card-pin:hover, .notes-card-delete:hover, .notes-card-tag:focus-visible, .notes-card-pin:focus-visible, .notes-card-delete:focus-visible { opacity:1; background:var(--surface-2); }
.notes-card-tag:focus-visible, .notes-card-pin:focus-visible, .notes-card-delete:focus-visible { border-color:var(--border-strong); }
.notes-card-pin[aria-pressed="true"] { opacity:1; background:var(--surface-2); }
```

### The design language, notes list `docs/DESIGN_LANGUAGE.md`

Find:
```
- **Notes list.** The notes box is one panel (the dashed 1px `--panel-border` box, 12px radius, `--panel-bg-solid`, `--shadow-panel`) holding the text, a strip and a list. The strip is 28px high, full width, with a `--divider` hairline above it, a chevron (the one of the Settings Reset data head: 6px, 1px line, 200ms, ease-out quart) at `--opacity-faint` (`--opacity-muted` on hover), and a `--surface-2` fill on hover and focus (90ms). Pressing it grows the panel downward, by its real height (300ms, ease-out quart), into a list that is at most 320px high and then scrolls, and never reaches closer than 24px to the bottom of the window; the top of the box stays where it was (the panel shifts by half the list's height over the same 300ms). It always opens collapsed. A row is `--font-sm` text (two lines, then cut) at `--opacity-secondary` (full on hover), the stroke count in `--font-xs` at `--opacity-faint`, and a delete button; rows are 8px 16px padded, with `--divider` hairlines. The delete button is a `×` at `--opacity-faint`; the first press turns it into `Delete?` on `--danger-surface` with a `--danger-border`, and it goes back when it loses focus; the second press deletes. Clicking the text edits it in place (`--surface-1` row fill) and saves as you type.
```
Replace with:
```
- **Notes list.** The notes box is one panel (the dashed 1px `--panel-border` box, 12px radius, `--panel-bg-solid`, `--shadow-panel`) holding the text, a strip and a list. The strip is 28px high, full width, with a `--divider` hairline above it, a chevron (the one of the Settings Reset data head: 6px, 1px line, 200ms, ease-out quart) at `--opacity-faint` (`--opacity-muted` on hover), and a `--surface-2` fill on hover and focus (90ms). Pressing it grows the panel downward, by its real height (300ms, ease-out quart), into a list that is at most 400px high and then scrolls, and never reaches closer than 24px to the bottom of the window; the top of the box stays where it was (the panel shifts by half the list's height over the same 300ms). While the list is open the panel is at least `min(560px, 100vw - 48px)` wide (its `min-width` changes over the same 300ms), so the cards have room. It always opens collapsed. The list starts with a tools row that stays at the top while the cards scroll (`--panel-bg-solid`, `--divider` hairlines above and below, 8px 12px padding, 8px apart): a search box (28px high, `--surface-1`, 1px `--panel-border`, 6px radius, `--font-sm`; `--surface-2` on hover and `--border-strong` when focused) and, only while a rule filter is on, a chip (28px high, `--surface-2`, 1px `--panel-border`, 6px radius, `--font-xs`, 600; `--surface-3` on hover) that clears the filter. An Undo line (`--font-xs`, the word at `--opacity-muted`, a small button on `--surface-1`, 6px radius) shows in the same row while a deleted note can still be brought back. Under it is a grid of cards (`repeat(auto-fill, minmax(200px, 1fr))`, 8px apart, 12px padding). Pinned cards come first under the label Pinned and the rest under Others (labels `--font-xs` at `--opacity-faint`, sentence case, shown only while something is pinned). A card is `--surface-1` with a 1px `--panel-border` and an 8px radius; it does not change on hover. Its text is `--font-sm`, six lines and then cut, at `--opacity-secondary` (full on hover). Its footer holds the rule tag (`--font-xs`, `--opacity-faint`), Pin and a `×` delete button, all 20px high with a 6px radius, at `--opacity-faint`, going to full strength on `--surface-2` on hover and focus (90ms, ease-out quart); a pinned card's Pin stays at full strength on `--surface-2`. Delete is one press: the card goes at once and the Undo line shows for 5 seconds, after which the note is deleted for good. Clicking the text edits it in place (the card border becomes `--border-strong`) and saves as you type.
```

### The overview `docs/PROJECT_OVERVIEW.md`

Find:
```
insights: { nextId: 1, items: [ { id, text, atMs, ruleId, ruleStrokes } ] }
```
Replace with:
```
insights: { nextId: 1, items: [ { id, text, atMs, ruleId, ruleStrokes, pinned } ] }   // pinned is optional on load: saves and backups without it load as false
```

Find:
```
`addInsight`, `deleteInsight`, `updateInsight`, `setTrace`,
```
Replace with:
```
`addInsight`, `deleteInsight`, `updateInsight`, `setInsightPinned`, `setTrace`,
```

Find:
```
- **Notes list.** A strip at the bottom of the notes box (28 px high, a chevron) expands the box downward into a list of every other note: it opens collapsed each time, grows to at most 320 px (and never closer than 24 px to the bottom of the window), then scrolls, and the top of the box stays where it was. The note you are writing in the box is not listed until you reopen the box. Newest first. A row shows the note's text (two lines, then cut), the stroke count of the rule when the note was written (`-` when no rule was running; hover for the rule's wording), and a delete button. **Edit:** click the text; it becomes a text box in place, saves as you type, and ends on a click elsewhere or Escape (the first Escape only ends the edit); emptying it and leaving puts the old text back. **Delete:** press the `×` once, it turns into `Delete?`, press again; leaving the button cancels. Code: `js/app/21-notes-modal.js` (`setNotesList`, `renderNotesList`, `startNotesRowEdit`, `finishNotesRowEdit`). Notes are still not shown anywhere else.
```
Replace with:
```
- **Notes list.** A strip at the bottom of the notes box (28 px high, a chevron) expands the box downward into a search row and a grid of cards, one card per other note: it opens collapsed each time, grows to at most 400 px (and never closer than 24 px to the bottom of the window), then scrolls, and the top of the box stays where it was. While it is open the box is at least 560 px wide (or the window minus 48 px) so two or three cards fit across. The note you are writing in the box is not listed until you reopen the box. Pinned notes come first under the label Pinned, the rest under Others (the labels show only while something is pinned); newest first inside each group. A card shows the note's text (six lines, then cut) and a footer: the rule tag (`Rule · 24/100`: the rule's count when the note was written over its goal; `Rule · 24` for an old rule without a goal; `No rule` when none was running; hover for the rule's wording; pressing it shows only the notes written under that rule, and a chip next to the search box, or pressing the tag again, clears the filter), **Pin** and a delete button. **Search:** the text box at the top filters the cards by their text as you type (Escape in it clears it first). **Edit:** click the text; it becomes a text box in place, saves as you type, and ends on a click elsewhere or Escape (the first Escape only ends the edit); emptying it and leaving puts the old text back. **Delete:** one press on the `×` removes the card at once and an Undo line shows for 5 seconds; the note is deleted for good when the line goes away, when another note is deleted, or when the box closes, and Undo brings it back before that. A note's `pinned` field is optional on load (a save or backup without it loads as not pinned). Code: `js/app/21-notes-modal.js` (`setNotesList`, `renderNotesList`, `buildNotesCard`, `startNotesRowEdit`, `finishNotesRowEdit`, `deleteNoteWithUndo`, `commitPendingDelete`). Notes are still not shown anywhere else.
```

Find:
```
the notes list (the full list is in section 7 of `docs/implementation-plans/ART_TRAINER_NOTES_LIST_PLAN.md`): the strip with a chevron under the text expands the box downward into the list, the top of the box stays still, the list scrolls past 320 px, each row has text, a count and a delete button that needs two presses, and clicking the text edits it;
```
Replace with:
```
the notes list (the full list is in section 7 of `docs/implementation-plans/ART_TRAINER_NOTES_OVERHAUL_PLAN.md`): the strip with a chevron under the text expands the box downward into a search row and a grid of cards, the top of the box stays still, the list scrolls past 400 px, each card has text, a rule tag, Pin and a one-press delete with an Undo line, and clicking the text edits it;
```

Find:
```
and the list has no search, no date and no rule filter.
```
Replace with:
```
and the list has a text search and a rule filter, but no date, no archive and no trash.
```

Find:
```
the strip and the notes list under the text (`setNotesList`, `fitNotesList`, `renderNotesList`, `buildNotesRow`, `startNotesRowEdit`, `finishNotesRowEdit`).
```
Replace with:
```
the strip, the search row and the grid of note cards under the text (`setNotesList`, `fitNotesList`, `renderNotesList`, `buildNotesCard`, `startNotesRowEdit`, `finishNotesRowEdit`, `deleteNoteWithUndo`, `commitPendingDelete`).
```

### The version `config.js`

Raise the minor number of `version` in `config.js` by one and set the patch to 0, as in section 2.

## 6. What not to do

- Do not change `js/app/17-view-controls.js` (the global blur handler stays; the new delete does not depend on focus).
- Do not add a new storage key, and do not change how notes are exported, imported or validated beyond the optional `pinned` field.
- Do not add titles, colours, labels, archive, trash, a checklist or drag to reorder.
- Do not add a new colour, radius, duration or opacity level: the CSS above uses only the variables of `docs/DESIGN_LANGUAGE.md`.
- Do not write the version number in any document.

## 7. Hand-test

1. Hold the right button still to open the notes box. Write a note, close the box, open it again and write two more. Press the strip: the box grows downward into a search row and cards (two or three across), newest first, with the top of the box staying put. The note you are writing is not in the grid.
2. Each card shows its text (six lines, then cut), a tag (`No rule` with no rule running; `Rule · N/goal` for notes written under a rule), Pin and `×`.
3. Press Pin on one card: it moves to the top under the label Pinned, the others are under Others, and its button stays bright. Press Pinned again: the labels disappear. Reload (Ctrl+F5): the pin is still there. Export all then Import all keeps it; an old backup without `pinned` loads with nothing pinned.
4. Type in the search box: the cards are filtered as you type; a search with no match shows No matching notes. Escape in the search box clears it (the box stays open); a second Escape closes the box. Typing in the search box does not trigger any hotkey (try N, B, T, M, Space).
5. Write notes under a rule (Rules view: lock a rule, then write a note) and one with no rule. Press a card's tag: only the notes with that rule remain and a chip appears next to the search box; press the chip or the tag again: all notes are back.
6. Click a card's text: it becomes a text box in place; type: it saves as you type; click elsewhere or press Escape (the first Escape only ends the edit). Emptying it and leaving puts the old text back.
7. Press `×` once on a card: it disappears at once and an Undo line shows. Press Undo: the card is back. Press `×` again and wait 5 seconds: the line goes away. Close and reopen the box: the note is gone. Delete one note and press `×` on another straight away: the first is gone for good and the second shows Undo. Delete a note and close the box within 5 seconds: it stays deleted after a reload. This is the bug the owner found: the delete now works on the first press, with the mouse.
8. Make the list long: it scrolls past 400 px while the search row stays at the top. At about 400 px wide the grid is one column and nothing overflows. The box still closes on a press outside it, and the strip collapses the list again.
9. No error in the console.
