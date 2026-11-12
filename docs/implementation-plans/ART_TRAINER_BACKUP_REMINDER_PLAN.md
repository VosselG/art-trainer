# Art Trainer — Settings: "Last backed up N days ago" reminder

## Why (user)
Progress lives only in the browser (localStorage). Settings already stores when Export all was last requested
(`practicePreferences.snapshot().lastExportRequestedAtMs`, set in `exportArtTrainerBackup`) but shows it as a long date plus
"request only". Show it as a plain, relative line so it works as a reminder. No new stored data.

## Change — `js/app/10-data-settings.js` only

### 1. New helper (place directly above `function renderSettingsView`)

    function describeBackupAge(ms) {
      if (!Number.isFinite(ms) || ms <= 0) return {text: 'Never', stale: true};
      const days = Math.max(0, Math.floor((Date.now() - ms) / 86400000));
      const text = days === 0 ? 'Today' : days === 1 ? 'Yesterday' : `${days} days ago`;
      return {text, stale: days >= 14};
    }

### 2. In `renderSettingsView`, replace the "Last export request" lines
Current (~lines 480-482):

    const lastExport = practicePreferences?.snapshot().lastExportRequestedAtMs;
    appendStatsTotal(section, 'Last export request', lastExport ? `${new Date(lastExport).toLocaleString()} · request only` : 'Not requested');

New:

    const lastExport = practicePreferences?.snapshot().lastExportRequestedAtMs;
    const backupAge = describeBackupAge(lastExport);
    const backupRow = appendStatsTotal(section, 'Last backed up', backupAge.stale ? `${backupAge.text} · export a backup soon` : backupAge.text);
    backupRow.title = Number.isFinite(lastExport) && lastExport > 0
      ? `Export requested ${new Date(lastExport).toLocaleString()}. The app cannot confirm where or whether the file was saved.`
      : 'No backup has been exported from this browser yet.';

(Format the lines in the file's current multi-line style. Do not change `exportArtTrainerBackup`, `practicePreferences` or the stored field.)

### 3. Docs
- `docs/PROJECT_OVERVIEW.md`, section "Backups" (~line 106-110): add the bullet
  "Settings shows **Last backed up** (Today, Yesterday, N days ago or Never) and adds "export a backup soon" after 14 days or when there is none."
- `docs/WORDING_GLOSSARY.md`: add a row **Time since last Export all** → "Last backed up" (replaces "Last export request").

## Do NOT change
Storage format, backup/restore code, other Settings rows, CSS. No tests, no commits.

## Rules for Haiku
Allowed files: `js/app/10-data-settings.js`, `docs/PROJECT_OVERVIEW.md`, `docs/WORDING_GLOSSARY.md`.
If the code does not match this description, stop and report instead of guessing.

## Hand test (user)
1. Fresh data: Settings → Backups shows "Last backed up: Never · export a backup soon".
2. Click Export all: the row changes to "Today" (no "export a backup soon"). Hover the row: the tooltip shows the exact time.
3. Reload: still "Today". (Optional) In the console run `practicePreferences.setLastExportRequestedAt(Date.now()-20*86400000)`, reopen Settings: "20 days ago · export a backup soon".
