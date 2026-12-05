# Art Trainer: Notes list plan

Read `docs/ideas/hud_overhaul_decisions.md` section 4 first (the owner's decisions). Written 2026-12-04 by the planner (Sonnet). The implementer (Haiku) applies it and does not commit.

## 1. Why

Notes are saved but cannot be seen or removed anywhere. The notes box gets a short strip along its bottom edge with a chevron. Pressing it grows the box downward into a list of the other notes, newest first. Each row has the note's text, the stroke count of the rule when it was written, and a delete button.

- The box always opens collapsed.
- The list is at most 320px high, then it scrolls. It never reaches closer than 24px to the bottom of the window.
- **Edit:** click a row's text; it becomes a text box in place and saves as you type. Both editing and deleting are allowed.
- **Delete:** two presses (`x`, then `Delete?`), like the reset rows.
- The note you are writing in the box is not in the list (it is the box).

Descriptive only; no counts of notes, no goals, no marks (`docs/PROJECT_OVERVIEW.md` section 1). No new storage: notes stay insights in the preferences record (`addInsight`, `updateInsight`, `deleteInsight`, all existing).

## 2. Version

By hand in `config.js`: raise the minor number by one and set the patch to 0 (a new feature), whatever it is when you apply this plan (for example `0.16.0` becomes `0.17.0`). Name the new version in the completion summary. Write the number nowhere else.

## 3. Files that may change

- `index.html` (the notes box markup)
- `css/utility-views.css` (the notes rules)
- `js/app/21-notes-modal.js`
- `docs/DESIGN_LANGUAGE.md`
- `docs/PROJECT_OVERVIEW.md`
- `docs/WORDING_GLOSSARY.md`
- `config.js` (by hand, section 2)

## 4. How it works (for the implementer; the code is in the edits)

- **Markup.** The textarea (`#notes-box`) moves inside a new `#notes-panel`, together with the strip (`#notes-strip`) and the list (`#notes-list-wrap` holding `#notes-list`). The panel now carries the fill, dashed border, radius, shadow and the fade that the textarea had; the textarea is plain inside it.
- **Growing downward.** The overlay centres the panel. When the list grows by `h`, the panel is also shifted down by `h / 2` (CSS variable `--notes-shift`, set by script), over the same 300ms and curve, so the top of the box does not move. The list's height is a real `height` transition.
- **Height.** `fitNotesList` sets the list height to the smaller of: its content, 320px, and the room under the panel (`(window height - panel height without the list) / 2 - 24`).
- **Edit.** Clicking a row's text swaps the button for a textarea (`.notes-row-edit`); every keystroke calls `updateInsight` when the text is not empty; it ends on blur or on the first Escape (the second Escape closes the box). Emptying and leaving restores the old text: only the delete button removes a note.
- **Inside the box.** A press inside the panel (text, strip, list) never closes the box and keeps the browser menu; the wheel inside the panel is not blocked (the list scrolls).
- **Keys.** The strip, the delete buttons and the edit text boxes are buttons and text boxes, so Space, E, `[`, `-`, `M` and Ctrl+Z already leave the canvas alone while they have focus (`isInteractiveKeyboardTarget`).

## 5. Edits

Apply in order. Every Find must match exactly once.

### 5.1 The notes box becomes a panel with a strip and a list `index.html`

Find:
```
  <div id="notes-overlay" class="notes-overlay" hidden><textarea id="notes-box" class="notes-box" maxlength="8000" spellcheck="false" aria-label="Note"></textarea></div>
```
Replace with:
```
  <div id="notes-overlay" class="notes-overlay" hidden>
    <div id="notes-panel" class="notes-panel">
      <textarea id="notes-box" class="notes-box" maxlength="8000" spellcheck="false" aria-label="Note"></textarea>
      <button id="notes-strip" class="notes-strip" type="button" aria-expanded="false" aria-controls="notes-list-wrap" aria-label="Show all notes"><span class="notes-strip-chevron"></span></button>
      <div id="notes-list-wrap" class="notes-list-wrap"><div id="notes-list" class="notes-list"></div></div>
    </div>
  </div>
```

### 5.2 Notes panel, strip and list rules `css/utility-views.css`

Find:
```
.notes-box { position:relative; z-index:1; pointer-events:auto; width:min(772px, calc(100vw - 48px)); height:min(772px, calc(100vh - 48px)); box-sizing:border-box; resize:none; padding:24px; background:var(--panel-bg-solid); border:1px dashed var(--panel-border); border-radius:12px; box-shadow:var(--shadow-panel); color:var(--text-color); font:inherit; font-size:var(--font-lg); font-weight:400; line-height:1.5; outline:none; opacity:0; transition:opacity 0.3s var(--ease-out-quart); }
@supports (field-sizing: content) {
  .notes-box { field-sizing:content; width:auto; height:auto; min-width:calc(18ch + 50px); max-width:min(772px, calc(100vw - 48px)); max-height:min(772px, calc(100vh - 48px)); }
}
.notes-overlay.is-open .notes-box { opacity:1; }
.notes-box:focus { border-color:var(--border-strong); }
```
Replace with:
```
/* The panel carries the look of the box (fill, dashed border, radius, shadow, the fade). It holds the text box, the strip and the list. */
.notes-panel { position:relative; z-index:1; pointer-events:auto; display:flex; flex-direction:column; box-sizing:border-box; max-width:min(772px, calc(100vw - 48px)); max-height:min(772px, calc(100vh - 48px)); overflow:hidden; background:var(--panel-bg-solid); border:1px dashed var(--panel-border); border-radius:12px; box-shadow:var(--shadow-panel); opacity:0; transform:translateY(var(--notes-shift, 0px)); transition:opacity 0.3s var(--ease-out-quart), transform 0.3s var(--ease-out-quart); }
.notes-panel.is-instant, .notes-panel.is-instant .notes-list-wrap { transition:none; }
.notes-overlay.is-open .notes-panel { opacity:1; }
.notes-panel:focus-within { border-color:var(--border-strong); }
.notes-box { display:block; flex:0 1 auto; min-height:0; width:min(772px, calc(100vw - 50px)); height:min(772px, calc(100vh - 80px)); box-sizing:border-box; resize:none; padding:24px; background:transparent; border:0; border-radius:0; color:var(--text-color); font:inherit; font-size:var(--font-lg); font-weight:400; line-height:1.5; outline:none; }
@supports (field-sizing: content) {
  .notes-box { field-sizing:content; width:auto; height:auto; min-width:calc(18ch + 48px); max-width:100%; max-height:calc(min(772px, 100vh - 48px) - 30px); }
}
/* The strip: a short full-width button under the text with a chevron (the chevron of the Settings Reset data head). */
.notes-strip { flex:0 0 auto; display:flex; align-items:center; justify-content:center; width:100%; height:28px; padding:0; border:0; border-top:1px solid var(--divider); background:transparent; color:var(--text-color); cursor:pointer; outline:none; transition:background-color 90ms var(--ease-out-quart); }
.notes-strip:hover, .notes-strip:focus-visible { background:var(--surface-2); }
.notes-strip-chevron { width:6px; height:6px; border-right:1px solid currentColor; border-bottom:1px solid currentColor; opacity:var(--opacity-faint); transform:translateY(-2px) rotate(45deg); transition:transform 200ms var(--ease-out-quart), opacity 90ms var(--ease-out-quart); }
.notes-strip:hover .notes-strip-chevron, .notes-strip:focus-visible .notes-strip-chevron { opacity:var(--opacity-muted); }
.notes-panel.is-list-open .notes-strip-chevron { transform:translateY(2px) rotate(-135deg); }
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

### 5.3 Notes box script: references, collapsed on open, edits end on close, presses and wheel inside the panel, Escape, and the list code `js/app/21-notes-modal.js`

Find:
```
// --- Notes box: holding the right button still opens a clean text box; it saves as you type ---
// A note is stored as an insight (practicePreferences.addInsight / updateInsight / deleteInsight).
// Nothing shows the notes yet.

const notesOverlay = document.getElementById('notes-overlay');
const notesBox = document.getElementById('notes-box');
const NOTES_HOLD_MS = 500;
let notesOpen = false, notesNoteId = null, notesCloseTimer = null;
let notesHoldTimer = null, notesHoldStart = null, notesHoldFired = false;
```
Replace with:
```
// --- Notes box: holding the right button still opens a clean text box; it saves as you type ---
// A note is stored as an insight (practicePreferences.addInsight / updateInsight / deleteInsight).
// A strip under the box expands downward into a list of the other notes: click a note's text to edit it, delete it with two clicks.

const notesOverlay = document.getElementById('notes-overlay');
const notesPanel = document.getElementById('notes-panel');
const notesBox = document.getElementById('notes-box');
const notesStrip = document.getElementById('notes-strip');
const notesListWrap = document.getElementById('notes-list-wrap');
const notesList = document.getElementById('notes-list');
const NOTES_HOLD_MS = 500;
let notesOpen = false, notesNoteId = null, notesCloseTimer = null;
let notesHoldTimer = null, notesHoldStart = null, notesHoldFired = false;
```

Find:
```
  notesBox.value = '';
  notesNoteId = null;
  notesOverlay.hidden = false;
```
Replace with:
```
  notesBox.value = '';
  notesNoteId = null;
  setNotesList(false, true); // the list always opens collapsed
  notesOverlay.hidden = false;
```

Find:
```
  if (!notesOpen) return;
  saveNote();
```
Replace with:
```
  if (!notesOpen) return;
  finishNotesRowEdit();
  saveNote();
```

Find:
```
    if (e.target === notesBox) return; // inside the box: normal text editing, the right-click menu stays usable
```
Replace with:
```
    if (notesPanel.contains(e.target)) return; // inside the box, its strip or its list: normal editing and buttons, the right-click menu stays usable
```

Find:
```
// While the box is open the wheel does nothing outside it (inside, it scrolls the text).
window.addEventListener('wheel', (e) => {
  if (notesOpen && e.target !== notesBox) { e.preventDefault(); e.stopPropagation(); }
```
Replace with:
```
// While the box is open the wheel does nothing outside it (inside, it scrolls the text or the list).
window.addEventListener('wheel', (e) => {
  if (notesOpen && !notesPanel.contains(e.target)) { e.preventDefault(); e.stopPropagation(); }
```

Find:
```
window.addEventListener('keydown', (e) => {
  if (notesOpen && (e.key === 'Escape' || e.code === 'Escape')) {
    e.preventDefault();
    e.stopImmediatePropagation();
    closeNotesBox();
  }
}, true);
```
Replace with:
```
window.addEventListener('keydown', (e) => {
  if (notesOpen && (e.key === 'Escape' || e.code === 'Escape')) {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (notesRowEdit) { finishNotesRowEdit(); return; } // the first Escape ends an edit in the list, the next one closes the box
    closeNotesBox();
  }
}, true);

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

### 5.4 Design language: the notes list (section 7, layout notes) `docs/DESIGN_LANGUAGE.md`

Find:
```
- The notes box is not a fixed size: it starts small (about three words wide) and grows with its text up to 772px square (or the window, minus 24px a side), then scrolls.
```
Replace with:
```
- The notes box is not a fixed size: it starts small (about three words wide) and grows with its text up to 772px square (or the window, minus 24px a side), then scrolls.
- **Notes list.** The notes box is one panel (the dashed 1px `--panel-border` box, 12px radius, `--panel-bg-solid`, `--shadow-panel`) holding the text, a strip and a list. The strip is 28px high, full width, with a `--divider` hairline above it, a chevron (the one of the Settings Reset data head: 6px, 1px line, 200ms, ease-out quart) at `--opacity-faint` (`--opacity-muted` on hover), and a `--surface-2` fill on hover and focus (90ms). Pressing it grows the panel downward, by its real height (300ms, ease-out quart), into a list that is at most 320px high and then scrolls, and never reaches closer than 24px to the bottom of the window; the top of the box stays where it was (the panel shifts by half the list's height over the same 300ms). It always opens collapsed. A row is `--font-sm` text (two lines, then cut) at `--opacity-secondary` (full on hover), the stroke count in `--font-xs` at `--opacity-faint`, and a delete button; rows are 8px 16px padded, with `--divider` hairlines. The delete button is a `×` at `--opacity-faint`; the first press turns it into `Delete?` on `--danger-surface` with a `--danger-border`, and it goes back when it loses focus; the second press deletes. Clicking the text edits it in place (`--surface-1` row fill) and saves as you type.
```

### 5.5 Overview: the notes list `docs/PROJECT_OVERVIEW.md`

Find:
```
It has no title and no buttons. It closes with Escape or with a press outside it: a left press outside only closes it
```
Replace with:
```
It has no title; a short strip with a chevron at the bottom of the box expands it downward into a list of your other notes (see Notes list in section 3). It closes with Escape or with a press outside it (the strip and the list are part of the box): a left press outside only closes it
```

Find:
```
Escape closes it, and so does a press outside the box:
```
Replace with:
```
Escape closes it (while a note is being edited in the list, the first Escape only ends that edit), and so does a press outside the box (the strip and the list are part of the box):
```

Find:
```
- Notes are not shown anywhere in the app yet, and there is no way to delete a note in the app.
```
Replace with:
```
- **Notes list.** A strip at the bottom of the notes box (28 px high, a chevron) expands the box downward into a list of every other note: it opens collapsed each time, grows to at most 320 px (and never closer than 24 px to the bottom of the window), then scrolls, and the top of the box stays where it was. The note you are writing in the box is not listed until you reopen the box. Newest first. A row shows the note's text (two lines, then cut), the stroke count of the rule when the note was written (`-` when no rule was running; hover for the rule's wording), and a delete button. **Edit:** click the text; it becomes a text box in place, saves as you type, and ends on a click elsewhere or Escape (the first Escape only ends the edit); emptying it and leaving puts the old text back. **Delete:** press the `×` once, it turns into `Delete?`, press again; leaving the button cancels. Code: `js/app/21-notes-modal.js` (`setNotesList`, `renderNotesList`, `startNotesRowEdit`, `finishNotesRowEdit`). Notes are still not shown anywhere else.
```

Find:
```
While the box is open, a capture-phase `pointerdown` closes it on a press outside the box.
```
Replace with:
```
While the box is open, a capture-phase `pointerdown` closes it on a press outside the box (the box is `#notes-panel`: the text, the strip and the list).
```

Find:
```
| Notes box (`21-notes-modal.js`, `practice-preferences.js`, `css/utility-views.css`) | hold the right button still for half a second without moving: the box fades in at the centre with the cursor in it, the brush ring is hidden, and glide does NOT start; type a few lines, left click outside the box (no stroke starts, no panel button fires): the box closes; reload and Settings → Export all: the file's preferences contain an insight with the text; open the box again: it is empty; type, empty it with Backspace, close: nothing is stored; press right or middle outside the box and drag: the box fades out and the canvas pans at once; a quick right or middle click outside only closes the box and does not enter glide, and the browser menu does not open on a right release; a second press then pans or enters glide as usual; Escape closes it; the dim fades in and out with the box; the outline is dashed; the text is Manrope; a note accepts up to 8000 characters (paste a longer text and check it is cut at 8000); the text is large; a right-click outside the box shows no browser menu, and releasing the right button after the hold shows no browser menu; while the box is open the wheel outside it does nothing, and typing Space, E, `[`, `-`, `M` or Ctrl+Z does not change the canvas; holding right while moving the mouse pans and does not open the box, and pausing for a second or more while still holding right still does not open it; the box fades in (no pop); it is small when empty (about three words wide) and grows as you type, from the centre, to the maximum square and then scrolls; a very long note scrolls inside the box; a quick right click still enters glide; the hold does nothing mid-stroke; with F12 hidden the hold still works; Shortcuts (`M`) lists Write a note. The screen behind it dims to 75% with the word NOTES, in Fascinate capitals, cut out dead centre behind the box, the same centre as the box, showing the inverse of the dimmed picture behind it, faded toward black to the strength `--opacity-dim` sets (light letters over black and over strokes, a little lighter over black); the letters line up exactly with the hole in the dim, with no light or dark fringe at their edges; the page outside the letters is only dimmed, not inverted; no second inverted or dark fringe at the letter edges; the title is centred and a little narrower than the box's maximum width; as you type the box grows over the title and hides it; the title fades in and out with the box; at about 400 px wide the title shrinks and stays inside the screen; with a very short window the title stays centred. |
```
Replace with:
```
| Notes box (`21-notes-modal.js`, `practice-preferences.js`, `css/utility-views.css`) | hold the right button still for half a second without moving: the box fades in at the centre with the cursor in it, the brush ring is hidden, and glide does NOT start; type a few lines, left click outside the box (no stroke starts, no panel button fires): the box closes; reload and Settings → Export all: the file's preferences contain an insight with the text; open the box again: it is empty; type, empty it with Backspace, close: nothing is stored; press right or middle outside the box and drag: the box fades out and the canvas pans at once; a quick right or middle click outside only closes the box and does not enter glide, and the browser menu does not open on a right release; a second press then pans or enters glide as usual; Escape closes it; the dim fades in and out with the box; the outline is dashed; the text is Manrope; a note accepts up to 8000 characters (paste a longer text and check it is cut at 8000); the text is large; a right-click outside the box shows no browser menu, and releasing the right button after the hold shows no browser menu; while the box is open the wheel outside it does nothing, and typing Space, E, `[`, `-`, `M` or Ctrl+Z does not change the canvas; holding right while moving the mouse pans and does not open the box, and pausing for a second or more while still holding right still does not open it; the box fades in (no pop); it is small when empty (about three words wide) and grows as you type, from the centre, to the maximum square and then scrolls; a very long note scrolls inside the box; a quick right click still enters glide; the notes list (the full list is in section 7 of `docs/implementation-plans/ART_TRAINER_NOTES_LIST_PLAN.md`): the strip with a chevron under the text expands the box downward into the list, the top of the box stays still, the list scrolls past 320 px, each row has text, a count and a delete button that needs two presses, and clicking the text edits it; the hold does nothing mid-stroke; with F12 hidden the hold still works; Shortcuts (`M`) lists Write a note. The screen behind it dims to 75% with the word NOTES, in Fascinate capitals, cut out dead centre behind the box, the same centre as the box, showing the inverse of the dimmed picture behind it, faded toward black to the strength `--opacity-dim` sets (light letters over black and over strokes, a little lighter over black); the letters line up exactly with the hole in the dim, with no light or dark fringe at their edges; the page outside the letters is only dimmed, not inverted; no second inverted or dark fringe at the letter edges; the title is centred and a little narrower than the box's maximum width; as you type the box grows over the title and hides it; the title fades in and out with the box; at about 400 px wide the title shrinks and stays inside the screen; with a very short window the title stays centred. |
```

Find:
```
- **Notes are stored but not shown anywhere yet, and cannot be deleted in the app.**
```
Replace with:
```
- **Notes appear only in the notes list** (the strip at the bottom of the notes box). They are not shown anywhere else, and the list has no search, no date and no rule filter. With a very long note in the box the list gets only the room that is left below it (down to nothing); shorten the note, or close and reopen the box.
```

Find:
```
- `21-notes-modal.js` — the notes box: holding the right button still opens it, a press outside it closes it, notes are saved as you type (`openNotesBox`, `closeNotesBox`, `saveNote`).
```
Replace with:
```
- `21-notes-modal.js` — the notes box: holding the right button still opens it, a press outside it closes it, notes are saved as you type (`openNotesBox`, `closeNotesBox`, `saveNote`); the strip and the notes list under the text (`setNotesList`, `fitNotesList`, `renderNotesList`, `buildNotesRow`, `startNotesRowEdit`, `finishNotesRowEdit`).
```

### 5.6 Glossary: Note is now listed `docs/WORDING_GLOSSARY.md`

Find:
```
| What is written in the notes box (hold the right button still). Stored internally as an insight (key `insights`); not shown anywhere yet | **Note** | — |
```
Replace with:
```
| What is written in the notes box (hold the right button still). Stored internally as an insight (key `insights`); listed under the strip at the bottom of the notes box | **Note** | — |
```

### 5.7 Version `config.js`

Edit by hand as in section 2. Nothing else in that file changes.

## 6. Do not

- Do not change `practice-preferences.js` or any store: the list uses `snapshot`, `updateInsight`, `deleteInsight` and `flush` as they are.
- Do not delete a note when its edit is emptied; restore the old text.
- Do not list the note that is open in the box.
- Do not add a search, a filter, a date, a count of notes, a sort control, or any goal, mark or comparison.
- Do not add a variable, a font, `backdrop-filter`, `prefers-reduced-motion` handling or a new animation beyond the ones written in the CSS above.
- Do not change how the box opens (hold the right button), how it closes, or the cutout title (`.notes-dim`, `.notes-title-invert`, `.notes-title-fade`).
- Do not add a build step, a module, a library or any network use. Do not commit.

## 7. Hand tests

1. Hold the right button still: the box fades in as before (small, cursor in it, glide does not start). It now has a short strip along its bottom edge with a faint chevron pointing down. Type a few words: the box grows from the centre as before (the strip stays under the text).
2. Press the strip: the box grows downward over about 0.3 seconds into a list; the top edge of the box does not move; the chevron turns over. Press it again: the list shrinks away. Close the box and open it again: it is collapsed.
3. With no notes at all the list says "No notes yet.". Write a note ("first"), close, reopen, write another ("second"), expand: the list shows only "first" (the open note is not listed). Close and reopen: expanding shows "second" above "first" (newest first).
4. Each row shows the text, a count and a x. With no rule running the count is `-` (hover: "Written while no rule was running"). Start a rule (Stats, Rules), draw a few strokes, write a note: its count is the rule's stroke count at that time, and hovering shows the rule's wording.
5. Add 10 or more notes (or paste long ones): the list stops at about 320px and scrolls with the wheel (the wheel over the list scrolls it; the canvas does not zoom, and the wheel outside the box still does nothing). A long note shows two lines then is cut.
6. Click a row's text: it becomes a text box with the caret at the end and a faint fill. Type: the change is saved as you type (reload with Ctrl+F5 after leaving: it is kept). Click elsewhere in the box, or press Escape: the edit ends and the row shows the new text; the box stays open after that first Escape, and a second Escape closes it. Empty the text and leave: the old text comes back (nothing is deleted).
7. Press the x on a row: it turns red and says `Delete?`. Click anywhere else: it goes back to x and nothing is deleted. Press x, then `Delete?`: the row goes, the list shrinks, and after a reload the note is gone (Export all no longer contains it).
8. Delete every note: the list says "No notes yet.".
9. While the list is open: a left click outside the box closes it and starts no stroke; a right or middle press outside and drag pans at once; Escape closes it; a click on the strip, a row or a button never closes it; right-clicking the text still shows the browser menu.
10. While a row is being edited or a button has focus, Space, E, `[`, `-`, `M` and Ctrl+Z do nothing to the canvas.
11. A window about 400px wide and a window about 500px high: the box stays inside the window, the list gets shorter instead of running off the bottom, and nothing overflows sideways. With a very long note in the box the list may get very little room (this is a known limit).
12. The dim and the NOTES title behave as before, and fade with the box. The console shows no error.
