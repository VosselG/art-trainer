# Art Trainer — One place for the version, and a rule to bump it

Follow-up to `ART_TRAINER_VERSION_PLAN.md` (implemented: the version is in `config.js` and shown at the bottom of Settings). That plan said "the owner bumps it", so nobody did. This plan copies the approach of the owner's other project, `aim_typer`.

## 1. How aim_typer does it

- The version is written once, in `info.txt` (`version: 0.39.0`).
- Its `CLAUDE.md` has a Versioning section: after every implemented code or behaviour change the agent bumps that one number without waiting to be asked. Minor for new features or behaviour changes, patch for fixes only, no major without an explicit request, no bump for documentation-only changes, and the new version is named in the completion summary.
- Nothing in the code reads `info.txt`; it is only a place the number lives.

## 2. What Art Trainer does the same, and the one difference

Same: one place, and a written rule in `CLAUDE.md` that the implementer bumps it as part of every task.

Different: the place is `config.js` (`version`), not a text file. Art Trainer runs from `file://`, where the page cannot read a text file (no `fetch`, see `.agents/AGENTS.md` section 1), and `config.js` is already loaded as a script and already read by Settings (`js/app/10-data-settings.js`, the `Art Trainer v<version>` line). So the number is written in exactly one file, and everything else (Settings, the docs) reads it or points at it. No document may contain the literal number.

## 3. Files this task may change

- `config.js`
- `CLAUDE.md`
- `docs/PROJECT_OVERVIEW.md`

Do not change any other file. In particular `js/app/10-data-settings.js` stays as it is (it already reads `window.ArtTrainerConfig.version`). Do not commit. All three files use LF line endings. Each Find below occurs exactly once.

## 4. Changes

### 4.1 `config.js`

Find:

```js
  // The app version (three whole numbers, for example '0.9.0'). It is shown at the bottom of Settings. Change it only when the owner says so.
  version: '0.9.0',
```

Replace with:

```js
  // The app version (three whole numbers, for example '0.10.0'). It is shown at the bottom of Settings. This is the only place the number is written: bump it here and nowhere else (rules: CLAUDE.md, Versioning).
  version: '0.10.0',
```

The value moves from 0.9.0 to 0.10.0 because the brush work since 0.9.0 (Speed brush, Pen pressure, the settle smoothing, the Thinnest line setting, drawing through every mouse and pen sample) is new behaviour, which is a minor bump under the rule below. This is the first bump made under the new rule.

### 4.2 `CLAUDE.md`

Find (the last line of the file):

```text
- Plans live in `docs/implementation-plans/`.
```

Replace with:

```text
- Plans live in `docs/implementation-plans/`.

## Versioning

- The app version lives in one place: `version` in `config.js`. Settings reads it from there. Never write the number anywhere else (docs say "the version in `config.js`", never the literal number).
- After every implemented code or behaviour change, bump it in the same task, without waiting to be asked. Minor (0.10.0 to 0.11.0) for new features or behaviour changes, patch (0.10.0 to 0.10.1) for fixes only. No major bump without an explicit request. Changes to documentation or plans only need no bump. A task may change `config.js` for this bump even when its plan does not list it.
- Name the new version in the completion summary.
- The bump is an edit in the working tree like any other. Do not commit unless the owner asks; when asked, commit as the owner, with no `Co-Authored-By` trailer and no other mention of Claude.
```

### 4.3 `docs/PROJECT_OVERVIEW.md`

**(a)** In section 3 (Interface), the `config.js` bullet. Find:

```text
is not a setting, is not stored or exported, and changes only when the owner says so)
```

Replace with:

```text
is not a setting, is not stored or exported, and is bumped with every code or behaviour change, see Versioning in `CLAUDE.md`)
```

**(b)** Section 7, Work process. Find:

```text
- The app version lives in `config.js` (`version`). Do not change it in a task; the owner bumps it.
```

Replace with:

```text
- The app version lives in `config.js` (`version`), the only place the number is written. Every task that changes code or behaviour bumps it, by the rules in `CLAUDE.md` (Versioning): minor for features and behaviour changes, patch for fixes, none for documentation-only tasks. `config.js` is the one file a task may change even when its plan does not name it, for this bump. Name the new version in the completion summary.
```

**(c)** Section 8, the Settings modal hand-test row (the literal number must not stay in a document). Find:

```text
is a faint centred `Art Trainer v0.9.0`; with `version` removed
```

Replace with:

```text
is a faint centred `Art Trainer v` followed by the `version` in `config.js`; with `version` removed
```

## 5. What not to do

- Do not add a second place for the number (no `info.txt`, no `VERSION` file, no `package.json`, no number in the docs).
- Do not make the app read a text file; do not add a script tag, a storage key or a setting.
- Do not change `js/app/10-data-settings.js`, any CSS, or `docs/DESIGN_LANGUAGE.md`.
- Do not commit.

## 6. Hand test

1. `config.js` says `version: '0.10.0'`. Reload (Ctrl+F5), open Settings: the faint line at the very bottom reads `Art Trainer v0.10.0`.
2. Search the repo for `0.9.0`: it appears nowhere except old plan files in `docs/implementation-plans/` (history, leave them). It must not appear in `config.js`, `CLAUDE.md` or `docs/PROJECT_OVERVIEW.md`.
3. `CLAUDE.md` ends with the Versioning section and the four bullets above.
4. Change `version` to `abc` and reload: no line shows and the app works. Put it back to `0.10.0`.
5. Console: no errors.
