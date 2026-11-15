# Art Trainer — notes box (middle + right click) and a rules-only Rules view

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added to the repo.

## What the user asked for

1. Remove insights from the Rules & notes drawer view as it is presented now. The view keeps only rules.
2. Pressing the **middle and right mouse buttons together** opens a **notes box** in the middle of the screen: a clean text box with no title and no exit button. It saves whatever is written.
3. It closes by pressing middle + right together again, or by a **left click outside the box**.
4. What is written is stored with the insights (the existing insights list in the practice-preferences record). Writing a note should be seamless: just write, it is stored.
5. The user will decide later where to read the notes. Nothing in the app shows them for now.

## Decisions (planner; the user can change them afterwards)

- **Each opening starts a new, empty note.** The text is saved as you type (no Save button). A note that is emptied again is removed. Reopening never shows an earlier note.
- **Storage is the existing `insights` list** in the `art-trainer-practice-preferences` record, so Export all and Import all carry the notes with no backup changes. Each note keeps its stamp (the running rule and that rule's stroke count, or "no rule"). The "folder" is that list; the app cannot write real folders from `file://`.
- **Existing insights stay stored and exported, but are not shown anywhere** until the user decides where to read them. There is no way to delete a note in the app for now. Tell the user this in the report.
- **Limit raised from 500 to 2000 characters** (`MAX_INSIGHT_TEXT`), since a note is free writing. Old saves and old backups still load (a smaller limit is a subset of the new one).
- **The drawer view is renamed "Rules"** (it no longer holds notes). Internal key `rules` and the file name `19-rules-notes.js` stay.
- **Escape also closes the box** (not asked for, but expected). The chord and the click outside work as asked.
- The chord works with a mouse only (not pen or touch), also while the interface is hidden with F12. It is ignored while a stroke is being drawn or during a data operation.
- No percentage, score or gate is added. The box has no title, no button, no placeholder.

## Facts (verified 2026-11-14; if any is false, stop and report)

0. The wheel listener is on `inputSurface` (`js/app/14-glide-and-pan.js:305`), so the full-screen overlay already blocks wheel zoom while the box is open. `dropPanPress` (14-glide-and-pan.js:259) clears `panPress` and releases the pointer; it is a global function.
1. `js/app/16-input-pointer.js`: the `pointerdown` listener is on `inputSurface` (line ~26); a middle or right press creates `panPress` (`PAN_BUTTONS = [1, 2]`, `js/app/14-glide-and-pan.js:225`) and a quick release enters glide mode. `rightPanActiveAtMs` and `RIGHT_PAN_CONTEXT_MENU_GRACE_MS = 400` (lines ~23-24) feed a capture-phase `contextmenu` listener (line ~130) that swallows the browser menu. `dropPanPress()` is in `14-glide-and-pan.js:259`. `isInteractiveKeyboardTarget` (line ~136) treats a TEXTAREA as typing, so Space, E, `[ ] - +`, `?` and Ctrl+Z do nothing while the box has focus.
2. `js/app/16-input-pointer.js` pointermove (lines ~85 and the `is-over-ui` line added earlier): `customCursor.classList.toggle('is-over-ui', ... e.target.closest('.ui-element, #storage-warning'))`.
3. `js/practice/practice-preferences.js`: `MAX_INSIGHT_TEXT = 500` (line 12), `MAX_INSIGHTS = 5000`, `validateInsights` (line 43), `commitInsights`, `addInsight`, `deleteInsight` (lines ~164-184), and the returned method list at line ~191. `addInsight` stamps `ruleId` and `ruleStrokes` from the open rule.
4. `js/app/19-rules-notes.js` holds `renderRulesView` with the Insights section (the `insightDraft` variable, the insight textarea, the Add insight button, `makeDeleteControls` and the insights list). The drawer title is set in `js/app/11-stats-drawer.js` lines ~169-170 (`'Rules & notes'`, `'Rules and notes'`). `index.html:57` has the rule line with `title="Rules &amp; notes" aria-label="Rules and notes"`. `19-rules-notes.js` line ~32 sets `line.title = 'Rules & notes'`.
5. Scripts end with `js/app/20-stroke-ripple.js` in `index.html` (line ~208). `renderShortcutsView` is in `js/app/11-stats-drawer.js` line ~65 with groups Drawing, Move around, Interface.
6. Only `practice-preferences.js` and `19-rules-notes.js` mention insights in `js/` (no backup file checks the text length).

## Changes

### A. `js/practice/practice-preferences.js`
- `MAX_INSIGHT_TEXT = 2000`.
- Add after `deleteInsight`:
```js
    function updateInsight(id, text) {
      const clean = String(text).trim();
      if (!clean || clean.length > MAX_INSIGHT_TEXT) return false;
      const items = data.insights.items.map(item => ({ ...item }));
      const index = items.findIndex(item => item.id === id);
      if (index === -1) return false;
      items[index].text = clean;
      return commitInsights({ nextId: data.insights.nextId, items });
    }
```
  (the note keeps its time and its rule stamp). Add `updateInsight` to the returned object. Nothing else in this file changes.

### B. `js/app/19-rules-notes.js` (rules only)
- Delete `let insightDraft = '';`, the whole Insights section in `renderRulesView` (from `const insights = ...` through `container.appendChild(insightSection);`, including `makeDeleteControls`). Keep: Current rule, wording box, Built-in rules, the action buttons, Past rules, `updateRuleLine`, `formatRuleDate`.
- Update the top comment and `line.title = 'Rules & notes'` → `'Rules'`.
- `js/app/11-stats-drawer.js` lines ~169-170: `'Rules & notes'` → `'Rules'`, `'Rules and notes'` → `'Rules'`.
- `index.html:57`: `title="Rules &amp; notes" aria-label="Rules and notes"` → `title="Rules" aria-label="Rules"`.
- In `css/utility-views.css` the classes `.rules-past-row`, `.rules-past-text`, `.rules-past-meta` are still used by Past rules: keep them. Do not touch `.rules-textarea`.

### C. The notes box

**`index.html`**: just before the first `<script>` tag (after `#storage-warning` and the prompt/stats markup, so it sits in `<body>` last), add:
```html
  <div id="notes-overlay" class="notes-overlay" hidden><textarea id="notes-box" class="notes-box" maxlength="2000" spellcheck="false" aria-label="Note"></textarea></div>
```
and after `<script src="js/app/20-stroke-ripple.js"></script>` add `<script src="js/app/21-notes-modal.js"></script>`.

**New file `js/app/21-notes-modal.js`** (classic script, no modules). It must:
1. Get `#notes-overlay` and `#notes-box`. Keep `let notesOpen = false, notesNoteId = null, notesChordHeld = false, notesCloseTimer = null;`.
2. `openNotesBox()`: return if `notesOpen`. Clear a pending close timer. `box.value = ''`, `notesNoteId = null`, `overlay.hidden = false`, then on the next frame add class `is-open` to the overlay (this fades the box in), `notesOpen = true`, and `setTimeout(() => box.focus(), 0)`.
3. `closeNotesBox()`: return if not open. `saveNote()`, `practicePreferences.flush()`, remove `is-open`, `notesOpen = false`, `box.blur()`, and after 200 ms set `overlay.hidden = true` (store the timer in `notesCloseTimer`; `openNotesBox` clears it).
4. `saveNote()`: `const text = box.value; if (!text.trim()) { if (notesNoteId !== null) { practicePreferences.deleteInsight(notesNoteId); notesNoteId = null; } return; }`; if `notesNoteId === null`: `if (!practicePreferences.addInsight(text)) return;` then `const items = practicePreferences.snapshot().insights.items; notesNoteId = items[items.length - 1].id;` else `practicePreferences.updateInsight(notesNoteId, text)`. Call `saveNote` on the box's `input` event (the preferences record already debounces its write by 250 ms), and call `practicePreferences.flush()` on `pagehide` and on `visibilitychange` to hidden while the box is open.
5. The chord, with one capture-phase listener on `window` for **`mousedown`** (not `pointerdown`: browsers send the second button of a chord as a `pointermove`, so only `mousedown`, which fires for every button, sees it): `window.addEventListener('mousedown', handler, true)`. In the handler: `if ((e.button !== 1 && e.button !== 2) || (e.buttons & 6) !== 6) return;` then `if (dataOperationInProgress || isDrawing) return;` then `e.preventDefault(); e.stopPropagation();` `dropPanPress();` (this cancels the first button's pending pan or glide click; the later release of that button then finds no pan press and does not enter glide), `notesChordHeld = true; rightPanActiveAtMs = performance.now();` and `notesOpen ? closeNotesBox() : openNotesBox();`.
6. `window.addEventListener('mouseup', e => { if (!notesChordHeld) return; rightPanActiveAtMs = performance.now(); if (e.buttons === 0) notesChordHeld = false; }, true);` so the browser menu that Windows opens right after the right button is released (even if the middle button is still held) is swallowed by the existing `contextmenu` guard in `16-input-pointer.js`. (Do not edit that guard.) Also set `notesChordHeld = false` on `window` `blur`.
7. Left click outside the box (the first button of a mouse press does fire `pointerdown`): `overlay.addEventListener('pointerdown', e => { if (e.target === overlay && e.button === 0) { e.preventDefault(); closeNotesBox(); } });` (the click is used up; no stroke starts). `overlay.addEventListener('contextmenu', e => { if (e.target === overlay) e.preventDefault(); });` and `overlay.addEventListener('mousedown', e => { if (e.button === 1) e.preventDefault(); });` (stops the browser's middle-click scrolling inside the box).
8. Escape: `window.addEventListener('keydown', e => { if (notesOpen && (e.key === 'Escape' || e.code === 'Escape')) { e.preventDefault(); e.stopImmediatePropagation(); closeNotesBox(); } }, true);`
9. No other behaviour. Do not touch `inputSurface` listeners.

**`js/app/16-input-pointer.js`**, the `is-over-ui` line: change the selector `'.ui-element, #storage-warning'` to `'.ui-element, #storage-warning, .notes-overlay'` so the brush ring is hidden while the box is open.

**`css/utility-views.css`** (add a block headed `/* Notes box */` at the end; it owns this view). Only existing variables:
```css
.notes-overlay { position:fixed; inset:0; z-index:200; display:flex; align-items:center; justify-content:center; }
.notes-overlay[hidden] { display:none; }
.notes-box { width:min(560px, calc(100vw - 48px)); height:min(320px, calc(100vh - 48px)); box-sizing:border-box; resize:none; padding:16px; background:var(--panel-bg-solid); border:1px solid var(--panel-border); border-radius:12px; box-shadow:var(--shadow-raised); color:var(--text-color); font:inherit; font-size:var(--font-md); font-weight:400; line-height:1.5; outline:none; opacity:0; transition:opacity 0.2s var(--ease-out-quart), border-color 0.2s var(--ease-out-quart); }
.notes-overlay.is-open .notes-box { opacity:1; }
.notes-box:focus { border-color:var(--border-strong); }
```
No dim behind the box, no `backdrop-filter`, no new variables, no `prefers-reduced-motion` handling.

### D. Shortcuts list
`js/app/11-stats-drawer.js` `renderShortcutsView`, group **Interface**: add `['Write a note', 'Middle + right click together']` as the second row (after "Hide or show interface"), and change `['Close a panel', 'Esc']` to `['Close a panel or note', 'Esc']`.

### E. Docs (same task)
- `docs/DESIGN_LANGUAGE.md`: section 2 `--panel-bg-solid` use: add "the notes box"; section 3 `--font-md` use: add "the text of the notes box"; section 4 12px row: add "notes box"; section 5 `--shadow-raised` use: add "the notes box" (it opens on request); section 9 last row ("Rule line, stats drawer, storage warning | do not recede"): add "notes box". Add one sentence to section 6 or 9: the notes box fades in over 200 ms.
- `docs/PROJECT_OVERVIEW.md`:
  - Section 2 screen map text / interface: add a bullet "**Notes box:** pressing the middle and right buttons together opens a clean text box in the middle of the screen (`#notes-overlay`). It has no title and no buttons. It closes with the same chord, a left click outside it, or Escape."
  - Section 3 "Rules and notes": rename the heading to "Rules and notes" → keep, but replace the "Rules & notes view" bullets: the view is now titled **Rules** and has Current rule, Built-in rules, the action buttons and Past rules; delete the whole **Insights** section bullet. Add a new bullet block **Notes**: how the chord works; each opening is a new note; saved as you type (250 ms debounce, flushed on close); an emptied note is removed; stored in the `insights` list of the practice-preferences record with the running rule and its stroke count, so Export all and Import all include it; 2000 characters at most; notes are not shown anywhere in the app yet; there is no delete in the app. Mention `js/app/21-notes-modal.js`. Update every other mention of "Rules & notes" (sections 2, 3, 6C, 7, 8, 10, the `rules` mode row of the drawer table) to "Rules" where it names the drawer view, and keep "Rules and notes" where it names the feature. Section 5: the insight limit is now 1 to 2000 characters; add `updateInsight` to the method list; remove "deleteInsight" from the "used by the app" wording only if it is no longer used (it is still used by the notes box when a note is emptied).
  - Section 6: add a short flow "F. A note" (chord → `openNotesBox` → typing → `saveNote` → close).
  - Section 8 hand-test map: replace the Rules and insights row with a Rules row (rule line, Start rule, Save wording, Start new rule, Stop rule, built-in rules, Past rules, reload) and add a **Notes box** row (see the hand test below). Add the chord to the "Pan, zoom, glide" row: "a quick middle or right click alone still enters glide; middle and right together open the notes box and do not enter glide".
  - Section 10: "app scripts 01 to 20" → "01 to 21" and add `21-notes-modal.js — the notes box (middle + right click): open, close, save as you type`; stylesheet table row for `utility-views.css`: add "the notes box"; `index.html` script list mention if present.
  - Section 9 (known limits): add "Notes are stored but not shown anywhere yet, and cannot be deleted in the app."
- `docs/WORDING_GLOSSARY.md`: the row "The drawer view for rules | **Rules & notes**" → **Rules**; add **Note** (what is written in the notes box; stored internally as an insight, key `insights`); update the **Built-in rules** row to say "the Rules view".
- Do not edit `docs/implementation-plans/` other than this file.

## Do NOT change

Anything not listed. In particular: rule validation and storage (`validateRules`, `startRule`, ...), the backup code, the glide and pan logic (only `dropPanPress()` is called), the receding-panel code, the stats drawer shell, the prompt card. No new storage key. No new variable. No tests, no commits.

## Rules for Haiku

Allowed files: `js/practice/practice-preferences.js`, `js/app/19-rules-notes.js`, `js/app/11-stats-drawer.js`, `js/app/16-input-pointer.js`, new `js/app/21-notes-modal.js`, `index.html`, `css/utility-views.css`, `docs/DESIGN_LANGUAGE.md`, `docs/PROJECT_OVERVIEW.md`, `docs/WORDING_GLOSSARY.md`. Check the Facts first; stop and report if one is wrong or a text to change is not found as written (do not guess a different match). Use exact string replacement. Run `node --check` on every changed or new `.js` file. Run `rg -n "insightDraft|Rules & notes|Rules and notes" js index.html css` and report the output (remaining hits must be only deliberate ones: none expected in `js`, `index.html`, `css`). Report every doc line you changed and every deviation from this plan. If `dropPanPress` or `rightPanActiveAtMs` is not reachable from the new script (a `let` declared in another classic script is normally reachable), stop and report.

## Hand test (user)

1. Press middle and right together (either order, within a fraction of a second): the box fades in at the centre, the cursor is in it, the brush ring is hidden, and glide mode did NOT start (quick middle or right click alone still enters glide).
2. Type a few lines. Press middle + right again: the box closes. Reload, Settings → Export all: the file's preferences contain an insight with your text. Open the box again: it is empty. Type, empty it with Backspace, close: nothing stored.
3. Close by a left click outside the box (no stroke starts), and by Escape. Right-click outside the box shows no browser menu; releasing the right button after the chord shows no browser menu.
4. While the box is open, the wheel, drawing and panning do nothing; typing Space, E, `[`, `-`, `?` and Ctrl+Z types or does nothing to the canvas (the canvas is not cleared).
5. The Rules view (click the rule line) now has no Insights section; Current rule, Built-in rules, buttons and Past rules work as before; its title is "Rules".
6. The chord does nothing while you are mid-stroke (left button held). F12 hidden: the chord still works.
7. Shortcuts (`?`) lists "Write a note".

## Prompt for Haiku

```text
You are working in the repo at C:\Users\taifalbadri\Desktop\art-trainer (Art Trainer: vanilla JS, classic scripts, no ES modules, no build step, runs from file://).

Follow the plan in docs/implementation-plans/ART_TRAINER_NOTES_MODAL_PLAN.md exactly.

- Read the whole plan first and check its Facts against the code. If they do not match, stop and report.
- Change only the files the plan allows (listed under "Rules for Haiku"). Use exact string replacement for the edits. No test files, no commits, no unrelated changes.
- If anything is unclear, or a text to change is not found exactly as written, stop and report instead of guessing.
- When done, report: every doc line you changed, the node --check results, the rg check output the plan asks for, any deviation from the plan, and anything you could not do.
```
