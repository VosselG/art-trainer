# Art Trainer — last wording leftovers, then a short rewrite of PROJECT_OVERVIEW.md

Two independent jobs. Job 1 is five text edits. Job 2 replaces a stale document. No behavior changes.

## Job 1 — wording leftovers (visible text only; follow `docs/WORDING_GLOSSARY.md`)
1. `js/app/10-data-settings.js` (~line 217, in `replaceSelectedBackupData`): in the thrown message, replace the last sentence
   `Use Load for this session only to practice from the selected sections.` with `Use Retry storage or Export recovery data.`
   (those two buttons appear exactly in that situation). Keep the first part of the message unchanged.
2. `js/app/07-stats-distributions.js` (~line 163): `'No defined rotation shapes yet'` → `'No rotation data yet'`.
3. `js/app/09-history-views.js` (~line 195): `` `${...} recognitions` `` → `` `${...} shapes` `` (only the word, keep the number expression).
4. `js/app/09-history-views.js` (~lines 215, 216, 229, 231, 232): every `'No snapshot'` → `'No data yet'`.
5. Do not change any other text, internal keys, or ids.

## Job 2 — rewrite `docs/PROJECT_OVERVIEW.md`
The current file (18 KB) is stale. Write a NEW, shorter version (target about 150–200 lines) that replaces it. Keep the useful
architecture facts from the old file, but drop everything stale or phase-by-phase. Read the old file first and carry over accurate parts.

Required corrections (the old file is wrong on these):
- The app is offline-first, plain scripts, no build step, no ES modules, must run by double-clicking `index.html` (`file://`).
  There is NO `server.js` (deleted) and NO `tests/` folder (deleted; git history keeps them). Remove all mentions of both, the
  `drawings/` folder, `tests/...` filenames, and the sentence about release ZIPs.
- Drawing is 2D canvas; **practice** includes 2D shapes and **3D forms** (the "2D-only / no Three.js" line is wrong for practice).
- Prompt card: ONE row of six chips in two rows of three — **Line, Corner, Arch, 2D Shape, 3D Form, Mixed** (each shows its
  completed count). There is no Options block and no Simple/Varied/Full or 2D/Mixed/3D toggle (prompts always use the varied
  breadth). Under the chips: Start practice, then a collapsed **Completed** list. Completion flash reads `Completed - <Category> <n>`.
  Active prompt: instruction, reference preview, approximation line, and one row with **Trace prompt** on the left and
  Try again / Skip / Stop on the right.
- Backups: Settings → **Export all** / **Import all**. The file holds all stats, adaptive-practice data and settings, NOT the
  drawing or the active prompt. Import asks once, downloads a safety copy of current data first, then reloads. (Retry storage and
  Export recovery data only appear when browser storage is failing.) The drawing autosaves; **Download PNG** exports it.
- Input: mouse and pen draw; **touch is supported** (pan, pinch zoom, twist) per `js/app/15-input-touch.js`. Remove the claim
  that touch is ignored and the `tests/pen-selftest.html` reference.
- Trace: the trace reference can be shown while drawing; default opacity 15%, width 320 px; blend mode is a difference blend so
  the guide stays visible on any background (check `css/style.css` `.trace` rules / `renderTraceReference` before wording this
  line; if unsure, leave the blend detail out).
- Mention the `docs/WORDING_GLOSSARY.md` rule: visible wording follows the glossary; internal keys such as `StraightRun`, `Square`,
  `angle` never change.
- Mention `docs/implementation-plans/` as the history of decisions (one file per task) and that the user tests by hand.

Suggested structure (keep headings short):
1. What it is (3–4 sentences) + runtime stack + entry point (`index.html` only).
2. Folder map (`css/`, `js/app|core|recognition|practice|stats`, `lib/`, `docs/`, `config.js`, `.agents/`) — list `js/app` files 01–18 in one line each, as in the old file (update 10: "Settings: resets, Export all / Import all").
3. Drawing, rendering and navigation (condensed from old sections: `strokes[]`, spatial grid, no idle loop, glide, Space/E pan, zoom keys, F12, `config.js`).
4. Recognition and practice (shapes recognized: triangle, rectangle, circle; prompts: line, corner, arch, 2D shape, 3D form; adaptive practice; trace).
5. Stats and history (HUD, stats drawer views, corner modal, stroke-direction ring, history, relationships) — a few lines each.
6. Data and storage (storage keys list kept from the old file, reset domains, Clear Canvas semantics, backup behavior, `art-trainer-view`).
7. Rules for working on it (offline-first constraints from `.agents/AGENTS.md`, wording glossary, performance rules: no idle render loop, no `backdrop-filter`).

Do not invent features. If you cannot confirm a statement from the code, leave it out.
Date line at the top: `Updated 2026-11-12`.

## Rules for Haiku
Allowed files: `js/app/10-data-settings.js`, `js/app/07-stats-distributions.js`, `js/app/09-history-views.js`, `docs/PROJECT_OVERVIEW.md`.
No tests, no commits, no other changes. If code does not match this description, stop and report instead of guessing.

## Hand test (user)
1. Stats → History: shape sections say "<n> shapes"; coverage rows with no history say "No data yet".
2. A shape's rotation view with only circles says "No rotation data yet" (or "No shapes recorded yet").
3. Skim `docs/PROJECT_OVERVIEW.md`: short, no server/tests mentions, matches the six-chip prompt card and Export all / Import all.
