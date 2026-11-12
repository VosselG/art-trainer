# Art Trainer — stroke ripple: off by default

## Why (user)
The ripple is done and good, but it should be OFF by default. The user turns it on in Settings → Canvas → **Ripple after each stroke**.

## Facts (verified)
- `js/practice/practice-preferences.js`: `DEFAULTS.strokeRipple: true` (line 14); `validate` reads the optional field with `value.strokeRipple !== false` (line 78), so a record or backup WITHOUT the field loads as ON; `getStrokeRipple()` returns `data.strokeRipple !== false` (line 117).
- `js/app/10-data-settings.js` line 577: `rippleToggle.checked = practicePreferences ? practicePreferences.getStrokeRipple() : true;`.
- `docs/PROJECT_OVERVIEW.md`: line 77 (ripple bullet, "on by default"), line 153 (Settings → Canvas, "on by default"), line 263 (record shape comment "saves and backups without it load as true"), line 494 (hand-test row).
- A record that already contains `strokeRipple: true` or `false` keeps its value; only a record with NO field (saves and backups made before the ripple existed) changes meaning.

## Changes

### 1. `js/practice/practice-preferences.js`
- `DEFAULTS`: `strokeRipple: true` becomes `strokeRipple: false`.
- `validate` return object: `strokeRipple: value.strokeRipple !== false` becomes `strokeRipple: value.strokeRipple === true`. (The earlier `typeof` check that rejects non-boolean values stays.)
- `getStrokeRipple()`: `return data.strokeRipple === true;`.
- Nothing else changes (`setStrokeRipple`, reset rows, the export, `replaceValidated` stay as they are; `resetTracePreferences` still does not touch it).

### 2. `js/app/10-data-settings.js`
Line 577: the fallback becomes `false`: `rippleToggle.checked = practicePreferences ? practicePreferences.getStrokeRipple() : false;`. Nothing else.

### 3. `docs/PROJECT_OVERVIEW.md`
- Line 77: "(on by default)" becomes "(off by default)" and "turns it off" becomes "turns it on or off".
- Line 153: "(on by default)" becomes "(off by default)".
- Line 263: comment becomes `// optional on load: saves and backups without it load as false (off)`.
- Line 494: "Ripple after each stroke off and on" becomes "Ripple after each stroke on and off, off on a fresh start".
- Search the file for `strokeRipple`, `Ripple after` and `on by default` and fix any other statement that says the ripple is on by default. Report each edit.

## Do NOT change
Any other file. No tests, no commits.

## Rules for Haiku
Allowed files: `js/practice/practice-preferences.js`, `js/app/10-data-settings.js`, `docs/PROJECT_OVERVIEW.md`. Run `node --check` on the two JS files and report it. If the lines do not match the facts, stop and report.

## Hand test (user)
1. A browser with no saved data (or after clearing site data): Settings → Canvas → Ripple after each stroke is UNCHECKED and no ripple plays.
2. Check it: ripples play; reload: it stays on; uncheck: no ripples.
3. Your own current browser: your saved record probably already has the setting stored as ON, so it keeps ON until you uncheck it once. That is expected, not a bug.
4. Import a backup made before the ripple existed: the setting loads OFF. Import a backup made with the ripple ON: it loads ON.
