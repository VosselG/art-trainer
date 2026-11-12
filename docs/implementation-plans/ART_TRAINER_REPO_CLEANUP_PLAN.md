# Art Trainer — repo cleanup: remove the unused server, the empty drawings folder and the whole tests folder

## Goal (user)
Delete leftovers that the app does not use. The app is offline-first and runs from `file://` (see `.agents/AGENTS.md`, which
already says "no Node server"). This is a pure deletion job: no app behavior changes.

## Delete
1. `server.js` (repo root, tracked). Nothing references it: no `package.json`, and no JS or HTML calls `/save` or any `fetch`.
2. `drawings/` (repo root). It is empty and git-ignored.
3. `tests/` (the whole folder: 88 files including `tests/fixtures/` at 19 MB and `tests/pen-selftest.html`). The user decided to
   delete all of it; the tests were already broken after the folder reorganization. Git history keeps them.
   If the OS refuses to delete a file (locked, long path), stop and report which one.

## Edit
4. `.gitignore`: remove the line `drawings/`. Keep `node_modules/` and `.DS_Store` as they are.

## Do NOT touch
- Anything under `docs/` (including `docs/PROJECT_OVERVIEW.md`, which still mentions `server.js` and `tests/`; the user will have
  it rewritten separately, later, and the plan docs stay).
- `.agents/AGENTS.md`, `config.js`, `index.html`, `css/`, `js/`, `lib/`.
- The uncommitted changes already in the working tree (`css/style.css`, `index.html`, `js/app/10-data-settings.js`,
  `js/practice/practice-preferences.js`). Do not stage, revert or commit anything.

## Before deleting
Run a quick search of the repo (excluding `tests/`, `.git/` and `docs/`) for `server.js`, `tests/` and `drawings`. Expected hits:
only `.gitignore` (`drawings/`) and `server.js` itself. If anything else in `index.html`, `js/`, `css/`, `lib/` or `config.js`
refers to them, stop and report instead of deleting.

## Rules
No commits, no tests, no other changes. If the repo does not match this description, stop and report.

## Hand test (user)
1. Double-click `index.html`: the app opens and works as before (draw, prompts, stats, backup buttons).
2. `git status` shows `server.js` and the `tests/` files as deleted, `.gitignore` modified, and nothing else new.
