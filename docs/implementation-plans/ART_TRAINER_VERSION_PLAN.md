# Art Trainer — a version number, kept in one place and shown at the bottom of Settings

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added. Independent of the other open plans (it touches different lines), but apply it after `ART_TRAINER_MODAL_RIGHT_DRAG_PLAN.md` if that one is not applied yet, so the CSS and docs edits do not collide.

## What the user asked for (their words)

They asked what version the app is on, then what version we would give it after going through all the updates (answer: 0.9.0), then said "sure" to: "a plan to put the version in one place, such as a VERSION line in config.js shown in Settings".

## Design (decided)

- The version is a plain string in `config.js`: `version: '0.9.0'` (three whole numbers with dots). It is the only place the number is written.
- Settings shows it as one faint centred line at the very bottom of the modal, below the Reset data card: `Art Trainer v0.9.0`. It is a label, not a control. It has no button, no tooltip and no link, and it is not stored, exported or imported (the backup code is not touched).
- If `version` is missing or not three whole numbers separated by dots, no line is shown (nothing breaks).
- The number changes only when the owner says so. No task bumps it.
- No new file, no new storage key, no new variable.

## Facts (verified 2026-11-15; if any is false, stop and report)

1. `config.js` is 9 lines: two comment lines (`// Display settings. Edit the values below, then reload the page.` and `// Use only \`true\` or \`false\`. Missing or invalid values fall back to the built-in defaults.`), then `window.ArtTrainerConfig = { showZoomIndicator: true, startUiHidden: false };` with comments above each key. It is loaded by `<script src="config.js">` (`index.html` line 162) before the app scripts. `js/app/17-view-controls.js` reads only `showZoomIndicator` and `startUiHidden` from it.
2. `js/app/10-data-settings.js`: `renderSettingsView(container)` (line 475) ends with `resetGroup.appendChild(createStatsElement('div', 'stats-overview-note', 'Coverage has no separate reset because ...'));` then `container.appendChild(resetGroup);` then `}` (lines 631 to 634). `createStatsElement(tag, className, text)` is the helper used throughout.
3. `css/utility-views.css` line 248 is `.settings-scroll { ... }` (the container `#settings-content`), lines 249 to 251 style its direct children (`.variation-section`, `.settings-reset-group`) as cards with `margin-top:12px`, and `.settings-scroll > :first-child { margin-top:0; }`. There is no `.settings-version` rule yet.
4. `docs/PROJECT_OVERVIEW.md`: line 96 starts "- **`config.js`** sets two defaults: `showZoomIndicator` ... Edit the file and reload."; the folder map has the line `├── config.js                display defaults: zoom readout, start with interface hidden`; section 7 has a "Work process" list; the section 8 hand-test map has a row beginning `| Settings modal (`. `docs/DESIGN_LANGUAGE.md` section 12 is "Settings modal".

## Changes

### A. `config.js`

1. Change the second comment line to: `// Use only \`true\` or \`false\` for the settings below. Missing or invalid values fall back to the built-in defaults.`
2. Add a new first key, before `showZoomIndicator`, with a comment:
   - `  // The app version (three whole numbers, for example '0.9.0'). It is shown at the bottom of Settings. Change it only when the owner says so.`
   - `  version: '0.9.0',`
3. Nothing else changes in the file (the two settings and their comments stay).

### B. `js/app/10-data-settings.js`

Immediately after `container.appendChild(resetGroup);` (the last statement of `renderSettingsView`), add:

```js
  const appVersion = window.ArtTrainerConfig && window.ArtTrainerConfig.version;
  if (typeof appVersion === 'string' && /^\d+\.\d+\.\d+$/.test(appVersion))
    container.appendChild(createStatsElement('div', 'settings-version', `Art Trainer v${appVersion}`));
```

No other change in this file.

### C. `css/utility-views.css`

Right after the line `.settings-scroll > :first-child { margin-top:0; }` add:

`.settings-scroll > .settings-version { margin-top:12px; text-align:center; font-size:var(--font-xs); opacity:var(--opacity-faint); user-select:none; }`

Only variables from the design language (`--font-xs`, `--opacity-faint`). No new variable, no colour typed, no animation.

### D. Docs (same task)

- `docs/PROJECT_OVERVIEW.md`:
  - Line 96: after "(the zoom readout, default on) and `startUiHidden` (default off)" add a sentence: "It also holds `version`, the app version (three whole numbers; Settings shows it at the bottom as `Art Trainer v<version>`; it is not a setting, is not stored or exported, and changes only when the owner says so)." Change "sets two defaults" to "sets two defaults" only if the sentence still reads correctly; otherwise reword minimally and report it.
  - Folder map: change the `config.js` line to `config.js                display defaults (zoom readout, start with interface hidden) and the app version`.
  - Section 2, the Settings modal bullet: after the list of cards, add "A faint `Art Trainer v<version>` line sits at the very bottom."
  - Section 7, "Work process" list: add the bullet "The app version lives in `config.js` (`version`). Do not change it in a task; the owner bumps it."
  - Section 8, the `Settings modal (` hand-test row: append "The last thing in the modal, below Reset data, is a faint centred `Art Trainer v0.9.0`; with `version` removed or set to something like `abc` in `config.js`, no line shows."
- `docs/DESIGN_LANGUAGE.md` section 12: add a bullet: "The version line at the bottom (`.settings-version`) is centred `--font-xs` text at `--opacity-faint`, not a card."
- If a quoted text is not found, report it and change nothing for it.

## Do NOT change

Backups, validators, storage keys, `17-view-controls.js`, `index.html`, any other CSS rule, the HUD, any other doc, older plan files. Do not make the version a setting, a button, a tooltip, a link, a stored value or part of an export. Do not change the number. No `backdrop-filter`. No tests, no commits.

## Rules for Haiku

Allowed files: `config.js`, `js/app/10-data-settings.js`, `css/utility-views.css`, `docs/PROJECT_OVERVIEW.md`, `docs/DESIGN_LANGUAGE.md`. Check the Facts first (match on text if line numbers moved); stop and report if quoted text is not found. Afterwards run `rg -n "settings-version|ArtTrainerConfig|version:" config.js js/app/10-data-settings.js css/utility-views.css | cut -c1-200` and report the output and every line changed.

## Hand test (user)

1. Open Settings and scroll to the bottom: below the Reset data card there is a faint, centred `Art Trainer v0.9.0` (about as faint as other hints). It is not a card and not clickable; its text cannot be selected.
2. Open Reset data: the version line moves down with it and stays last. Close it: it moves back up.
3. In `config.js` set `version: 'abc'` and reload: no line shows and Settings still works. Remove the key: same. Restore `'0.9.0'`.
4. Export all: the backup file has no version field from this change (it is unchanged). Reload keeps everything as before.
