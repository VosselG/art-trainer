# Art Trainer — Naming and confirm consistency plan

Plan 3 of 3 in the "design it better" round. It does not depend on the other two (`ART_TRAINER_LIGHT_AND_TYPE_SCALE_PLAN.md`, `ART_TRAINER_RECEDING_PANELS_PLAN.md`) and can be done before or after them.
Follows `ART_TRAINER_WORDING_CONSISTENCY_PLAN.md` and `docs/WORDING_GLOSSARY.md`.

## Why (user)

"Yeah let's ensure there is consistency here as well, let's do this too." The card name chosen: **Prompts**.

Two things are inconsistent today:

1. **One card, four names.** The prompt card is called "Prompt Randomizer" (tooltip, screen-reader labels, a Settings heading), "What should I draw?" (its title) and "Randomizer" (the overview), and the browser tab says "Infinite Canvas".
2. **Two confirm patterns.** A Settings reset shows **Reset**, then **Cancel** and a red **Reset**, and waits. Deleting an insight shows **Delete**, then **Confirm delete** on the same button, and silently goes back after 4 seconds.

This plan makes the card **Prompts** everywhere a person can see or hear it, names the tab **Art Trainer**, and gives insight deletion the same confirm pattern as the reset rows. Nothing is added or removed.

## Facts (verified 2026-11-13)

If the code does not match a Fact, stop and report.

1. `index.html` line 7: `<title>Infinite Canvas</title>`.
2. `index.html`, `#prompt-card`: `aria-label="Prompt Randomizer"`.
3. `index.html`, `#prompt-title`: the text `What should I draw?`.
4. `index.html`, `#prompt-close`: `aria-label="Close Prompt Randomizer"`.
5. `index.html`, `#utility-randomizer`: `aria-label="Open Prompt Randomizer"` and `title="Prompt Randomizer"`.
6. `js/app/05-prompt-card.js`, `promptTitleText`: `if (!target) return 'What should I draw?';`.
7. `js/app/10-data-settings.js` (about lines 630–631): `createStatsSection('Prompt Randomizer', 'Tracking added with randomized practice');` and `appendResetRow(section, 'Prompt Randomizer statistics', 'prompts',`.
8. `js/app/10-data-settings.js`, `appendResetRow`: the confirming state is a `div` with class `settings-reset-actions` holding **Cancel** (`settings-button`) and then the action (`settings-button is-danger`).
9. `js/app/19-rules-notes.js`, inside `renderRulesView`: `const makeDeleteButton = id => { … };` (24 lines, about lines 107–130), used once: `row.appendChild(makeDeleteButton(item.id));`. The same function already has a `const makeButton` higher up.
10. `css/utility-views.css`: `.settings-reset-actions { display: flex; gap: 4px; }` and `.rules-delete-button { justify-self:start; }`. The class `rules-delete-button` is used only by `makeDeleteButton`.
11. The words "Randomizer", "What should I draw" and "Confirm delete" appear nowhere else in visible text (searched `index.html`, `js/`, `css/`, `docs/WORDING_GLOSSARY.md`, `docs/PROJECT_OVERVIEW.md`, `docs/telemetry/`). The other matches are internal: the id `utility-randomizer`, the function `initializePromptRandomizerUI`, code comments, and two `console.warn` messages in `js/app/02-stores.js`.

## Design

**Names**

| Where | Now | Becomes |
|---|---|---|
| Browser tab | Infinite Canvas | Art Trainer |
| Card title when no prompt is running | What should I draw? | Prompts |
| HUD button tooltip | Prompt Randomizer | Prompts |
| HUD button screen-reader label | Open Prompt Randomizer | Open Prompts |
| Card screen-reader label | Prompt Randomizer | Prompts |
| Card close button label | Close Prompt Randomizer | Close Prompts |
| Settings → Reset data heading | Prompt Randomizer | Prompts |
| Settings → Reset data row | Prompt Randomizer statistics | Prompt statistics |

Internal names are never renamed (the same rule as the glossary): the id `utility-randomizer`, `initializePromptRandomizerUI`, code comments and console messages stay.

**Confirm pattern**

One pattern for every destructive action inside a panel:

1. The row shows one plain button with the action's name (**Reset**, **Delete**).
2. A click replaces it with **Cancel** and the action's name again in red.
3. It stays that way until one of the two is clicked. There is no timer.

Insight **Delete** changes to this. The first click swaps the buttons in place and does not redraw the view, so the list does not jump and wording typed into the rule box is not lost.

## Changes

### 1. `index.html`

Five text edits. Change only the quoted text; ids, classes and everything else stay.

| Line (about) | Now | Becomes |
|---|---|---|
| 7 | `<title>Infinite Canvas</title>` | `<title>Art Trainer</title>` |
| 71 (`#prompt-card`) | `aria-label="Prompt Randomizer"` | `aria-label="Prompts"` |
| 74 (`#prompt-title`) | `>What should I draw?</div>` | `>Prompts</div>` |
| 76 (`#prompt-close`) | `aria-label="Close Prompt Randomizer"` | `aria-label="Close Prompts"` |
| 122 (`#utility-randomizer`) | `aria-label="Open Prompt Randomizer"` and `title="Prompt Randomizer"` | `aria-label="Open Prompts"` and `title="Prompts"` |

### 2. `js/app/05-prompt-card.js`

In `promptTitleText`, change

```js
  if (!target) return 'What should I draw?';
```

to

```js
  if (!target) return 'Prompts';
```

### 3. `js/app/10-data-settings.js`

Change the two strings (Fact 7). Leave the second argument of each call as it is.

```js
  section = createStatsSection('Prompts', 'Tracking added with randomized practice');
  appendResetRow(section, 'Prompt statistics', 'prompts',
```

### 4. `js/app/19-rules-notes.js`

**4a.** Replace the whole `const makeDeleteButton = id => { … };` block (Fact 9) with:

```js
  // Same confirm pattern as the Settings reset rows: Delete, then Cancel or a red Delete. No timer.
  // The first click swaps the buttons in place (no re-render), so the list does not jump and unsaved wording is kept.
  const makeDeleteControls = id => {
    const actions = createStatsElement('div', 'settings-reset-actions');
    const makeControl = (label, className, onClick) => {
      const button = createStatsElement('button', className, label);
      button.type = 'button';
      button.addEventListener('click', onClick);
      return button;
    };
    const showDelete = () => { actions.replaceChildren(makeControl('Delete', 'settings-button', showConfirm)); };
    const showConfirm = () => {
      actions.replaceChildren(
        makeControl('Cancel', 'settings-button', showDelete),
        makeControl('Delete', 'settings-button is-danger', () => {
          if (!practicePreferences.deleteInsight(id)) return;
          practicePreferences.flush();
          renderStatsDrawer();
        }));
    };
    showDelete();
    return actions;
  };
```

**4b.** Change the one use:

```js
    row.appendChild(makeDeleteButton(item.id));
```

to

```js
    row.appendChild(makeDeleteControls(item.id));
```

### 5. `css/utility-views.css`

Delete the one rule that is no longer used:

```css
.rules-delete-button { justify-self:start; }
```

### 6. `docs/WORDING_GLOSSARY.md`

Add two rows at the end of the table:

```markdown
| The card that offers things to draw, its title when no prompt is running, and its HUD button | **Prompts** (reset row: **Prompt statistics**) | Prompt Randomizer, Randomizer, What should I draw? |
| Confirming a reset or a delete | the first click shows **Cancel** and the action's name again in red (**Reset**, **Delete**); it waits, with no timer | Confirm delete |
```

### 7. `docs/PROJECT_OVERVIEW.md`

Six edits. Report each one. Each "find" text is in the file once.

**7a.** Section 2, the **Bottom right** bullet. Replace `The utility buttons are Randomizer, Relationships,` with `The utility buttons are Prompts, Relationships,`.

**7b.** Section 3, under `### Prompt card`. After the sentence that ends `` and its lifecycle (`js/app/06-prompt-lifecycle.js`). `` add:

` In the interface the card is called **Prompts**: that is its title when no prompt is running and the tooltip of its HUD button.`

**7c.** Section 3, under `### Rules and notes`. Replace

`**Delete** asks for a second click within 4 seconds (**Confirm delete**).`

with

`**Delete** shows **Cancel** and a red **Delete**, the same confirm pattern as the Settings reset rows. It waits; there is no timer.`

**7d.** Section 5, the Settings resets table. Replace `| Prompt Randomizer statistics |` with `| Prompt statistics |`.

**7e.** Section 6, flow C. Replace

`5. Insight deletion needs a second click within 4 seconds.`

with

`5. Insight deletion needs a second click: **Delete**, then **Delete** again (or **Cancel**). The first click does not redraw the view.`

**7f.** Section 8 (Hand-test map), the row that starts `| Rules and insights (`. Replace

`add an insight and delete it with the two clicks;`

with

`add an insight; press Delete then Cancel (nothing is deleted); press Delete then the red Delete (it is deleted); the first click does not move the list or clear wording typed into the rule box; it does not time out;`

## Do NOT change

- Any id, class, function name, storage key, code comment or `console.warn` text. In particular `utility-randomizer`, `initializePromptRandomizerUI`, the reset domain `'prompts'`, and the comments that say "Prompt Randomizer".
- The subtitle `'Tracking added with randomized practice'`.
- `appendResetRow` and the Settings reset rows.
- The titles shown while a prompt is running (Line, Corner, Rectangle, …).
- `.settings-reset-actions` and `.settings-button` in the CSS.
- Any other file.

## Rules for Haiku

- Allowed files: `index.html`, `js/app/05-prompt-card.js`, `js/app/10-data-settings.js`, `js/app/19-rules-notes.js`, `css/utility-views.css`, `docs/WORDING_GLOSSARY.md`, `docs/PROJECT_OVERVIEW.md`. Nothing else.
- Check the Facts first. If the code does not match a Fact, stop and report.
- Work one numbered change at a time, in order.
- After the JS changes run `node --check` on `js/app/05-prompt-card.js`, `js/app/10-data-settings.js` and `js/app/19-rules-notes.js`. No other tests. Do not add tests.
- Do not commit.
- At the end, search `index.html`, `js/` and `css/` for `Randomizer`, `What should I draw`, `Confirm delete`, `makeDeleteButton` and `rules-delete-button`. The only matches allowed are the internal ones in Fact 11 (ids, function names, comments, `console.warn`). Report the result.

## Hand test (user)

1. Open `index.html`. The browser tab says **Art Trainer**.
2. Hover the first button in the HUD strip: the tooltip says **Prompts**. Click it: the card's title is **Prompts**.
3. Start practice: the title shows the prompt's name (Line, Corner, …) as before. Stop: the title is **Prompts** again.
4. Settings → Reset data: the heading is **Prompts** and the row is **Prompt statistics**. Press Reset, then Cancel: nothing changes.
5. Rules & notes: type some wording in the rule box without saving it. Add two insights first if there are none.
6. Press **Delete** on an insight: the button becomes **Cancel** and a red **Delete**. The list does not move, and the wording you typed is still in the rule box. Wait ten seconds: the two buttons are still there.
7. Press **Cancel**: the plain **Delete** is back and the insight is still there.
8. Press **Delete**, then the red **Delete**: the insight is gone. Reload: it is still gone.
9. Press **Delete** on one insight and then **Delete** on another: both rows show their two buttons, and each works on its own row.

## Prompt for Haiku

```text
You are working in the repo at C:\Users\taifalbadri\Desktop\art-trainer (Art Trainer: vanilla JS, classic scripts in one global scope, no ES modules, no build step, runs from file://).

Follow the plan in docs/implementation-plans/ART_TRAINER_NAMING_CONSISTENCY_PLAN.md exactly.

- Read the whole plan first. Check every item under "Facts" against the code before you change anything. If the code does not match a Fact, stop and report. Do not guess.
- Do the numbered Changes in order, one at a time. Change only visible text and the one delete-confirm block. Do not rename any id, class, function, storage key, comment or console message.
- Change only the files the plan allows.
- After the JS changes run: node --check js/app/05-prompt-card.js ; node --check js/app/10-data-settings.js ; node --check js/app/19-rules-notes.js
- Do not run or add any other tests. Do not commit. Do not make unrelated changes or clean-ups.
- When done, report: each docs edit you made, the result of the final search in "Rules for Haiku", and every file you changed.
```
