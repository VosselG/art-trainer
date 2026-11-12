# Art Trainer — Settings: put the data reset rows in one collapsed "Reset data" section

## Why (user)
Settings is a long scroll: Backups, Tracing, Adaptive practice, then six more sections that are almost all reset buttons. Group the
reset rows under one collapsed **Reset data** section so Settings is short by default. Resets behave exactly as before.

## Changes

### 1. `js/app/04-shape-hud.js` (the `statsDrawerState` object, ~line 51)
Next to `pendingResetDomain: null,` add `resetGroupOpen: false,`.

### 2. `js/app/10-data-settings.js` — `renderSettingsView` only
Keep unchanged: the two messages at the top, "Backups & restore" section, the whole "Tracing" section (including its
"Reset tracing preferences" row — it resets a setting, so it stays next to the sliders).

**Adaptive practice section** (currently has the totals plus `appendResetRow(section, 'Reset adaptive learning', 'adaptive-learning', ...)`):
keep the section and its totals; delete only that `appendResetRow` call there (it moves, see below) and keep `container.appendChild(section)`.

**Everything after it** (sections "Primitive counts", "Practice telemetry", "Shape variation", "Phase 8 data", "Prompt Randomizer",
"All telemetry", and the final `stats-overview-note` footnote) is rebuilt inside ONE new element:

    const resetGroup = createStatsElement('details', 'settings-reset-group');
    resetGroup.open = !!statsDrawerState.resetGroupOpen || !!statsDrawerState.pendingResetDomain;
    resetGroup.addEventListener('toggle', () => { statsDrawerState.resetGroupOpen = resetGroup.open; });
    resetGroup.appendChild(createStatsElement('summary', '', 'Reset data'));

(`open` is forced while a reset is waiting for its second click, so the Cancel / Confirm buttons are never hidden by a re-render.)

Then append to `resetGroup` (instead of `container`), in this order, using the same `createStatsSection` + `appendResetRow` calls as today:
1. New section `createStatsSection('Adaptive practice', 'Clears what the app has learned')` with the moved row
   `appendResetRow(section, 'Reset adaptive learning', 'adaptive-learning', '<same description text as now>')`.
2. "Primitive counts" section, renamed title `'Shape counts'`, summary text unchanged; rows: `Triangle count`, **`Rectangle count`**
   (was "Square count"; domain `'square-count'` unchanged), `Circle count`.
3. "Practice telemetry" section unchanged.
4. "Shape variation" section; row label **`Rectangle variation`** (was "Square variation"; domain `'square-variation'` unchanged).
5. The section currently titled "Phase 8 data" → title **`'History & relationships'`**, same summary and rows.
6. "Prompt Randomizer" section unchanged.
7. "All telemetry" section unchanged.
8. The footnote `stats-overview-note` line ("Coverage has no separate reset ...") unchanged, appended last, inside `resetGroup`.
Finally `container.appendChild(resetGroup);` once, at the end of the function.

Domain strings, `appendResetRow`, `performResetDomain` and every description text stay exactly as they are.
Only the row labels "Square count" / "Square variation" and section titles "Primitive counts" / "Phase 8 data" change, as listed above.

### 3. `css/style.css`
After the `.settings-reset-actions` rule (~line 1289) add:

    .settings-reset-group { margin-top: 16px; }
    .settings-reset-group > summary {
      cursor: pointer;
      font-size: 13px;
      font-weight: 600;
      padding: 6px 0;
      opacity: 0.85;
    }
    .settings-reset-group[open] > summary { margin-bottom: 4px; }

### 4. Docs
- `docs/PROJECT_OVERVIEW.md` section "Settings resets" (~line 134): change the intro to "All reset rows except tracing sit in a collapsed **Reset data**
  section at the bottom of Settings. Each reset asks for a second click before it runs." and change `Square count` → `Rectangle count`,
  `Square variation` → `Rectangle variation` in the list.
- `docs/WORDING_GLOSSARY.md`: add one row: **Settings data resets** → "Reset data" (collapsed section); section "Phase 8 data" is now "History & relationships".

## Do NOT change
`performResetDomain`, `appendResetRow`, reset domain keys, any storage or store code, other Settings sections. No tests, no commits.

## Rules for Haiku
Allowed files: `js/app/04-shape-hud.js`, `js/app/10-data-settings.js`, `css/style.css`, `docs/PROJECT_OVERVIEW.md`, `docs/WORDING_GLOSSARY.md`.
If the code does not match this description, stop and report instead of guessing.

## Hand test (user)
1. Settings: Backups, Tracing and Adaptive practice (totals only) are visible, then a closed "Reset data" line. Nothing else below it.
2. Click "Reset data": it opens with Adaptive practice, Shape counts, Practice telemetry, Shape variation, History & relationships,
   Prompt Randomizer, All telemetry and the footnote. Labels say Rectangle, not Square.
3. Click a reset (for example Stroke count): the row asks for confirmation, the section stays open; Cancel works; confirming resets it and
   the section stays open. Reload and re-open Settings: it is closed again.
4. "Reset tracing preferences" still works in the Tracing section.
