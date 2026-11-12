# Art Trainer — simple "Export all / Import all" backup (numbers only, no drawing)

## Goal (user)
Backups are for the numbers the user collects. Replace the many-option backup UI with two plain buttons:
**Export all** and **Import all**. The file holds all stats, adaptive-practice data and settings. It does NOT hold the canvas
drawing or the active prompt (the drawing autosaves; the PNG download already exists).

## How it works now (read before editing) — all in `js/app/10-data-settings.js` unless noted
- `renderSettingsView` (~282-297), section "Backups & restore": a checkbox "Include drawing and resumable active prompt",
  two description lines, "Storage status", "Last export request", buttons Export backup / Import backup / (Retry storage when
  storage is failing) / Export recovery data, and a "Repository copy..." hint.
- `exportArtTrainerBackup` (~119) reads `practicePreferences.snapshot().includeDrawingInBackup` to decide whether to include the drawing.
- `chooseAndRestoreBackup` (~135) parses a file, stores `statsDrawerState.importPreview` / `importSelection`, and the drawer then
  shows `renderImportPreview` (~266): checkboxes (Telemetry, Adaptive learning, Preferences, Drawing, Active prompt) and buttons
  Cancel / Replace selected data / Load for this session only.
- `replaceSelectedBackupData` (~245) does the real restore (downloads a safety copy of current data first, asks to confirm, restores via
  `dataTransaction.restore`, reloads the page). `loadSelectedBackupForSession` (~202) + `preserveSessionRecoverySnapshot` (~157)
  are the "this session only" path.
- Selection keys the restore understands: `telemetry` (all counters and stats), `learning` (adaptive practice), `preferences`
  (trace settings and the chosen prompt category/mode), `drawing`, `activePrompt`. The engine stays as it is; only the UI and the
  fixed choice change. **Do not touch** `data-backup.js`, `data-transaction.js`, `telemetry-codecs.js`, `practice-preferences.js`
  (the `includeDrawingInBackup` setting stays in the stored format, it is just no longer shown or read).

## Changes (only `js/app/10-data-settings.js`, `index.html`, `js/app/18-autosave-export.js`)

### 1. Export always excludes the drawing — `exportArtTrainerBackup`
- Replace `const includeDrawing=!!practicePreferences?.snapshot().includeDrawingInBackup;` with `const includeDrawing=false;`.
- Success message: `Backup download requested. Check your browser downloads; Art Trainer cannot verify the save location.`
- Failure message: keep as is but replace "Use Export recovery data to preserve readable raw values." with nothing extra
  (`Backup could not be created: <error>`).

### 2. Import is one step, fixed selection — `chooseAndRestoreBackup` + `replaceSelectedBackupData`
In `chooseAndRestoreBackup`, after `DataBackup.parse(...)` succeeds:
- If `checked.errors.length`: set `backupMessage` to `This file cannot be imported: ${checked.errors.join(' ')}`, render, return.
- Build the selection: `{telemetry:!!inc.telemetry&&valid.telemetry, learning:!!inc.learning&&valid.learning, preferences:!!inc.preferences&&valid.preferences, drawing:false, activePrompt:false}`.
- If none of telemetry/learning/preferences is true: message `This file has no stats or settings to import.`, render, return.
- Otherwise set `statsDrawerState.importPreview=checked; statsDrawerState.importSelection=selection;` and call `replaceSelectedBackupData()`
  (no preview panel anymore). Keep the existing 64 MiB size check and the catch/finally.

In `replaceSelectedBackupData`:
- Right after reading `preview`/`selection` into local constants, set `statsDrawerState.importPreview=null; statsDrawerState.importSelection=null;`
  (so Export/Import buttons never stay disabled after a cancel or error). Use the locals afterwards.
- Replace the `window.confirm(...)` text with:
  `Replace your current stats, adaptive practice data and settings with this backup? Your drawing is not changed. A safety copy of your current data downloads first, and the page reloads when done.`
- Success alert: `Backup imported. Art Trainer will reload now.`
- Everything else in that function stays (safety download, transaction, reload, recovery handling).

### 3. Delete the now-unused session-only and preview code
Delete `renderImportPreview`, `loadSelectedBackupForSession` and `preserveSessionRecoverySnapshot`.
Before deleting, grep `js/` and `index.html` for each name; the only expected callers are inside the deleted functions themselves
(`preserveSessionRecoverySnapshot` is called only by `loadSelectedBackupForSession`). If anything else calls them, keep that
function and report. Leave `retryStoragePersistence`, `exportRecoveryData`, `sessionRecoverySnapshots` and
`reloadSessionSectionsFromStorage` untouched. In `04-shape-hud.js` the `importPreview`/`importSelection` fields stay (still used).

### 4. Settings section — `renderSettingsView` ("Backups & restore")
Keep the section title and `storageLabel`. Inside it:
- Remove the include-drawing checkbox row (`option`, `checkbox`) and both `settings-reset-description` lines that mention
  drawing / telemetry / "Repository copy".
- Add one description line: `Export all saves your stats, adaptive practice data and settings to a file. Import all replaces them with a file you saved earlier. Your drawing is not included.`
- Keep the "Storage status" row, the `terminalAccountingMessage` line and the "Last export request" row.
- Buttons: rename **Export backup → Export all**, **Import backup → Import all**. Drop the `exportButton.disabled=!!statsDrawerState.importPreview`
  style conditions only if they cause no error (they are harmless: keep them). Show **Retry storage** and **Export recovery data**
  only under the same condition as today's Retry storage (`!status.readAvailable||!status.writeAvailable||status.sessionOnlyMode||status.retryFence||status.dirtyKeyCount>0`);
  in the normal case only the two buttons show. Remove the line `if(statsDrawerState.importPreview)renderImportPreview(section);`.

### 5. Wording that points at the old name
- `index.html:57` and `js/app/18-autosave-export.js:106`: `Settings → Export backup` → `Settings → Export all`
  (the storage-full message; keep the rest of each sentence).
- `docs/WORDING_GLOSSARY.md`: no edit needed unless it lists "Export backup"; if it does, rename to "Export all" / "Import all".

## Do NOT change
`data-backup.js`, `data-transaction.js`, `telemetry-codecs.js`, `practice-preferences.js`, the reset rows in Settings, the Tracing and
Adaptive practice sections, recognition/prompt code, CSS. No tests, no commits.

## Rules for Haiku
Allowed files: `js/app/10-data-settings.js`, `index.html`, `js/app/18-autosave-export.js`, `docs/WORDING_GLOSSARY.md`. If the code does not match
this description, stop and report instead of guessing.

## Hand test (user)
1. Settings → Backups: one short description, Storage status, Last export request, and exactly two buttons: Export all, Import all.
2. Export all downloads a file with no drawing; Import all with that file asks one confirm, downloads a safety copy, reloads, and
   your counters/stats/adaptive data/trace settings are those from the file; the drawing on the canvas is unchanged.
3. Cancel the confirm: nothing changes and Export all / Import all still work.
4. Import a non-backup file: a clear "cannot be imported" message, nothing changes.
5. Old backups that included a drawing still import (the drawing in them is ignored).
