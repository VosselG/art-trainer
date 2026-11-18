# Art Trainer — rule suggestions in the empty rule box

## Goal

Remove the **Built-in rules** section from the Rules view. Instead, the wording box of an empty rule shows a **suggestion** as its ghost text (the placeholder). There are many suggestions. The one shown changes **once each time the stats modal is shown** (closed and opened again) and **once per page refresh**. It does not change when the view redraws after Save wording, Start rule, Start new rule or Stop rule, or when you switch views inside the open modal.

## Decisions (already made, do not change)

- A suggestion is the textarea's `placeholder`. It shows only while the box is empty and disappears as soon as anything is typed. It is not clickable and not stored.
- The list is a constant in `js/app/19-rules-notes.js`. Nothing is persisted, no storage key, no backup change, no Settings change.
- The list steps one by one (no repeat until all have been shown). The first suggestion after a page load starts at a random place in the list, so a refresh shows a different one.
- The suggestions are plain wordings of a drawing rule. No scores, goals or thresholds to meet (see `docs/PROJECT_OVERVIEW.md` section 1). Each is 400 characters or fewer (the rule limit).
- No new design value. No change to `docs/DESIGN_LANGUAGE.md`.

## Files you may change

- `js/app/19-rules-notes.js`
- `js/app/24-stats-modal.js`
- `css/stats-modal.css`
- `docs/PROJECT_OVERVIEW.md`
- `docs/WORDING_GLOSSARY.md`

Do not change anything else. Do not commit. Do not change `config.js` (the version).

## Edits

Every "Find" text below occurs exactly once in its file. Replace exactly that text.

### 1. `js/app/19-rules-notes.js`: replace the preset list with the suggestion list

Find:

```
// Preset wordings. Clicking one fills the wording box; the rule only starts when the user presses Start rule.
const BUILT_IN_RULES = [
  'Start every line from the end of another line. No more than 3 lines may branch from one end. Lines may not cross.',
  'Start every line from the end of another line. No more than 3 lines may branch from one end. Lines may cross.',
  'Start every line from the end of the line before it, so the lines form one chain. No branching. Lines may cross.'
];
```

Replace with:

```
// Suggested wordings. One is shown at a time as the ghost text (placeholder) of an empty wording box.
// The stats modal steps to the next one each time it is shown (openStatsModal, 24-stats-modal.js); the first one after a page load is chosen at random.
const RULE_SUGGESTIONS = [
  'Start every line from the end of another line. No more than 3 lines may branch from one end. Lines may not cross.',
  'Start every line from the end of another line. No more than 3 lines may branch from one end. Lines may cross.',
  'Start every line from the end of the line before it, so the lines form one chain. No branching. Lines may cross.',
  'Start every line from the end of the line before it, so the lines form one chain. No branching. Lines may not cross.',
  'Start every line from the end of another line. No more than 2 lines may branch from one end. Lines may not cross.',
  'Draw only straight lines. Start every line from the end of another line. Lines may not cross.',
  'Draw only curved lines. Start every line from the end of another line. Lines may not cross.',
  'Draw only horizontal and vertical lines. Lines may cross.',
  'Draw only horizontal and vertical lines. Start every line from the end of another line. Lines may not cross.',
  'Draw every line from left to right, never the other way. Lines may cross.',
  'Draw every line from the top down, never upward. Start every line from the end of another line.',
  'Draw only short lines. Start every line from the end of another line. Lines may cross.',
  'Draw only long lines, each one reaching across a good part of the screen. Lines may cross.',
  'Draw only lines of about the same length. Start every line from the end of another line.',
  'Every line must end on another line. Lines may not cross.',
  'Every corner must have exactly three lines meeting at it. Lines may not cross.',
  'Every corner must be sharper than a right angle. Start every line from the end of another line.',
  'Every corner must be wider than a right angle. Start every line from the end of another line.',
  'No line may continue straight on from another line. Every joined line must turn at the corner it starts from.',
  'Draw every line next to another line that runs the same way. The pair may not touch. Lines may cross other pairs.',
  'Draw every line so that it does not touch any other line. No line may cross or join another.',
  'Draw only lines that lean the same way, all diagonal in one direction. Lines may cross.',
  'Draw every line with a gentle curve that bends only once. Start every line from the end of another line.',
  'Start every line from the end of another line. Each new line must be a different length from the line it starts from. Lines may not cross.'
];
let ruleSuggestionIndex = Math.floor(Math.random() * RULE_SUGGESTIONS.length);
function advanceRuleSuggestion() { ruleSuggestionIndex = (ruleSuggestionIndex + 1) % RULE_SUGGESTIONS.length; }
```

### 2. `js/app/19-rules-notes.js`: the placeholder shows the current suggestion

Find:

```
  textarea.placeholder = 'e.g. Start only from the end of another line. Never cross lines.';
```

Replace with:

```
  textarea.placeholder = RULE_SUGGESTIONS[ruleSuggestionIndex];
```

### 3. `js/app/19-rules-notes.js`: delete the Built-in rules section

Find (the blank line before `const runAction` stays; delete only these lines and the one blank line after `container.appendChild(presets);`):

```
  const presets = createStatsSection('Built-in rules', '');
  for (const wording of BUILT_IN_RULES) {
    const preset = createStatsElement('button', 'rules-preset', wording);
    preset.type = 'button';
    preset.addEventListener('click', () => { textarea.value = wording; textarea.focus?.(); });
    presets.appendChild(preset);
  }
  container.appendChild(presets);

```

Replace with nothing (so `section.appendChild(textarea);`, one blank line, then `const runAction = ...` follow each other).

Do not touch anything else in `renderRulesView` (the Current rule card, the buttons, Past rules).

### 4. `js/app/24-stats-modal.js`: step the suggestion once each time the modal is shown

Find:

```
function openStatsModal() {
  if (statsOpen) return;
```

Replace with:

```
function openStatsModal() {
  if (statsOpen) return;
  advanceRuleSuggestion(); // one new rule suggestion per show of the modal (see 19-rules-notes.js)
```

This is the only place that advances it, so a redraw of the view and a switch between views inside the open modal keep the same suggestion. `19-rules-notes.js` loads before this file's functions run, so the name is defined when `openStatsModal` is called.

### 5. `css/stats-modal.css`: remove the preset rules (the pair-row rules stay)

Make these five replacements. Each Find is unique in the file.

a. Find: `/* List buttons: the pair rows (Relationships) and the preset wordings (Rules). */`
   Replace: `/* List buttons: the pair rows (Relationships). */`

b. Find: `.relationship-pair-row, .rules-preset { appearance:none;`
   Replace: `.relationship-pair-row { appearance:none;`

c. Find (delete the whole line including its line break): `.rules-preset { display:block; }`
   Replace with nothing.

d. Find: `.relationship-pair-row + .relationship-pair-row, .rules-preset + .rules-preset { margin-top:4px; }`
   Replace: `.relationship-pair-row + .relationship-pair-row { margin-top:4px; }`

e. Find: `.relationship-pair-row:hover, .relationship-pair-row:focus-visible, .rules-preset:hover, .rules-preset:focus-visible { opacity:1; background:var(--surface-2); }`
   Replace: `.relationship-pair-row:hover, .relationship-pair-row:focus-visible { opacity:1; background:var(--surface-2); }`

f. Find: `.relationship-pair-row:focus-visible, .rules-preset:focus-visible { outline:1px solid var(--text-color); outline-offset:1px; }`
   Replace: `.relationship-pair-row:focus-visible { outline:1px solid var(--text-color); outline-offset:1px; }`

### 6. `docs/PROJECT_OVERVIEW.md`

a. Find:

```
  - **Built-in rules** section: three preset wordings; clicking one fills the wording box (it does not start the rule). They are a constant in `js/app/19-rules-notes.js` (`BUILT_IN_RULES`), not stored.
```

Replace with:

```
  - **Rule suggestions:** while the wording box is empty it shows a suggested rule as ghost text (the placeholder). There are 24, a constant in `js/app/19-rules-notes.js` (`RULE_SUGGESTIONS`), not stored. The suggestion steps to the next one each time the stats modal is shown (`advanceRuleSuggestion`, called by `openStatsModal` in `js/app/24-stats-modal.js`) and starts at a random place after each page load. It does not change when the view redraws (Save wording, Start rule, Stop rule) or when you switch views inside the open modal. The ghost text is not clickable; it goes away as soon as you type.
```

b. Find: `click each built-in rule: its wording fills the box and the rule does not start until Start rule; reload and check the rules are still there.`

Replace with: `with the wording box empty it shows a faint suggestion; close the modal (Escape) and open Rules again: a different suggestion shows, and it stays the same after Save wording, Start rule or Stop rule and when you switch to another view and back without closing; reload the page: the suggestion is different again; typing hides it and deleting everything brings it back; the 24 suggestions cycle through with no repeat until all have shown; no Built-in rules section is shown; reload and check the rules are still there.`

### 7. `docs/WORDING_GLOSSARY.md`

Find:

```
| **Built-in rules** | The three preset rule wordings in the Rules view. Clicking one fills the wording box; it does not start the rule | — |
```

Replace with:

```
| **Rule suggestion** | The ghost text shown in an empty wording box of the Rules view. It changes each time the stats modal is shown. It is not stored and not clickable | Built-in rules, Presets |
```

## Do NOT

- Do not add a button, click, Tab or any other way to accept a suggestion. It is ghost text only.
- Do not store the suggestion index or the list (no preferences field, no storage key, no backup change).
- Do not touch `js/practice/practice-preferences.js`, Settings, the other stats views, the HUD, or the rule line.
- Do not add scoring, goals or thresholds to any suggestion.
- Do not change `docs/DESIGN_LANGUAGE.md` (no design value changed).
- Do not delete `docs/ideas/rule_creator.txt` (it still mentions "after the built-in rules exist"; the owner will update it).
- Do not commit.

## Hand test

1. Open the stats modal on Rules (click the rule line) with no rule set: the box shows a faint suggestion, and there is no "Built-in rules" section under the Current rule card.
2. Press Escape, open Rules again: a different suggestion shows. Repeat several times: each time it moves on to the next, and none repeats until all 24 have shown.
3. With the modal open, switch to History and back to Rules without closing: the same suggestion.
4. Reload the page and open Rules: a different suggestion from before.
5. Type a letter: the suggestion disappears. Delete it: the suggestion is back.
6. Type a rule, press Start rule, then Save wording and Stop rule: the suggestion does not change on any of these (the box is empty again after Stop rule only if you clear it, and then shows the same suggestion).
7. Open Rules with a rule running: the box shows the rule's wording, not a suggestion.
8. The longest suggestions fit in the box without scrolling at full width and at a window about 400 px wide.
9. Settings, History, Line directions, Corner angles and Shortcuts still open and look as before. No error in the console.

## Report back

- Whether all find texts matched exactly once.
- Whether any text in `.rules-preset` or `BUILT_IN_RULES` is left anywhere (search the project; the old plan files in `docs/implementation-plans/` are history and stay as they are).
- Anything you did that this plan did not say.
