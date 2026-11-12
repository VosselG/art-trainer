# Art Trainer — dead-code cleanup (behaviour-neutral, small)

## Why
After the trims (backup is now Export all / Import all, no session-only loading, no active-prompt restore) a few leftovers have no
caller. This job deletes only code that is provably unused. The app must behave exactly the same. Nothing here changes stored data,
backup format, prompt generation or any visible text.

Deliberately NOT touched: the prompt generator's `profile` branches (simple/varied/full), `includeDrawingInBackup`, the `sessionOnlyMode`
flag and overlay, `data-backup.js` / `telemetry-codecs.js` / `data-transaction.js` format code. They are tied to stored data or seeded
random output.

## Before deleting anything
For every item below grep `js/` and `index.html` for the name. The only hits must be the ones named in the item. If a name has any
other caller, skip that item and say so in the final report.

## Changes

### 1. `js/app/02-stores.js`
Delete line ~151 `const sessionRecoverySnapshots = [];`.

### 2. `js/app/10-data-settings.js`
- `exportRecoveryData` (~line 155): remove `,sessionRecoverySnapshots` from the `liveSnapshots:{...}` object (keep `telemetry`,
  `adaptivePractice`, `preferences`, `activePrompt`).
- `reloadSessionSectionsFromStorage` (~line 160): change the signature to `reloadSessionSectionsFromStorage(selection)` (drop
  `promptSelection=null`). Delete the whole `if(selection.activePrompt){...}else if(selection.preferences&&promptSelection){...}`
  block (~lines 179-185). Change the next line `if(selection.drawing||selection.activePrompt){` to `if(selection.drawing){`.
  Everything else in the function stays. (Its only caller, in `retryStoragePersistence`, passes `activePrompt:false` and no second argument;
  leave that call as it is.)
- `replaceSelectedBackupData` (~line 220): delete the line
  `if(selection.activePrompt&&(!selection.drawing||!selection.preferences))throw new Error('Resuming an active prompt ...');`.
  (The Import selection always has `activePrompt:false`.)

### 3. `js/core/storage-adapter.js`
Delete the two functions `stageSessionItem` and `enableSessionOnlyMode` (lines ~145-146) and remove both names from the returned object
(line ~171). Keep `sessionOnlyMode`, `overlay` and every other function.

### 4. `js/practice/practice-preferences.js`
Delete `function setBackupDefault(value) { ... }` (~line 52, the whole function) and remove `setBackupDefault` from the returned object
(line ~66). Keep the `includeDrawingInBackup` field and everything else.

### 5. Unused helper functions (each is defined and never used; confirm with grep, expect exactly one hit)
- `js/practice/prompt-diversity.js`: `quant` (~line 6) and `relativeCenters` (~line 21, delete the whole function).
- `js/practice/prompt-generator.js`: `profileRange` (~line 38), `rotateSpec` (~line 75, a one-line wrapper; keep `rotateSpecProper`),
  `archRiseBin` (~line 96).
If a helper has a second reference (including being listed in an exported object), keep it and report.

## Rules for Haiku
Allowed files: `js/app/02-stores.js`, `js/app/10-data-settings.js`, `js/core/storage-adapter.js`, `js/practice/practice-preferences.js`,
`js/practice/prompt-diversity.js`, `js/practice/prompt-generator.js`. No other file. Delete only what is listed. No reformatting, no
renames, no tests, no commits. If code does not match this description, skip that item and report.

## Hand test (user)
1. Reload: the app starts, console shows no errors.
2. Draw, start a prompt, finish it, Skip, Try again: prompts look and behave as before.
3. Settings: Export all downloads a file; Import all with that file asks once, reloads, data intact.
4. Settings → Tracing sliders still work.
