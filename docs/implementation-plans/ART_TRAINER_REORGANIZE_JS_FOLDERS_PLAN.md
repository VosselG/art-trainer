# Art Trainer — Group `js/` into folders (step 2 of 2)

Run only after `ART_TRAINER_SPLIT_MAIN_JS_PLAN.md` is done, hand-tested and committed.

## Goal
Move the ~40 flat files in `js/` into area folders. **Pure moves plus path updates.** No code changes, no renames of files,
no behaviour change. Script load order in `index.html` must stay exactly the same (only the paths change).
Use `git mv` so history follows (it stages renames; do not commit).

## Target layout (`js/app/` already exists from step 1)

    js/core/         storage-adapter, stroke-store, stroke-persistence, stroke-optimizer, spatial-index,
                     viewport-math, view-zoom, glide-math, data-backup, data-transaction, telemetry-codecs
    js/recognition/  shape-classifier, recognition-core, recognizer.worker, corner-analysis,
                     stroke-direction-analysis, shape-relationship-analysis,
                     form-detector, form-detector.worker, form-reference, form-attempt-matcher
    js/practice/     prompt-geometry, prompt-session, prompt-generator, prompt-matcher, prompt-diversity,
                     prompt-similarity, attempt-evaluator, adaptive-selector, practice-preferences, trace-reference
    js/stats/        adaptive-practice-stats, practice-stats, stroke-direction-stats, shape-variation-stats,
                     shape-counts, coverage-analysis, history-stats, shape-relationship-stats,
                     prompt-stats, form-practice-stats
    js/app/          (unchanged)

Stay where they are: `config.js` (root, users edit it), `lib/pdollar.js`, `css/`, `tests/`, `docs/`.
If a file in `js/` isn't listed above, stop and report rather than choosing a folder.

## Paths that must be updated
1. **`index.html`**: every `js/<name>.js` script tag → new path, **same order**.
2. **Workers (these break silently if missed):**
   - the two `new Worker('js/recognizer.worker.js')` / `new Worker('js/form-detector.worker.js')` calls (in `js/app/03-recognition-engine.js`): use the new folder paths.
   - `recognizer.worker.js`: `importScripts('../lib/pdollar.js', './shape-classifier.js', './recognition-core.js')` → `'../../lib/pdollar.js'`; the other two stay `./` (same folder).
   - `form-detector.worker.js`: `importScripts('form-reference.js','form-detector.js','prompt-geometry.js','form-attempt-matcher.js')` → `prompt-geometry.js` becomes `'../practice/prompt-geometry.js'`; the others stay in the same folder.
3. Grep the whole repo (excluding `tests/` and `.git`) for any other `js/<name>.js` string and fix it. Report anything found beyond the above.
4. Docs: update the file map in `docs/PROJECT_OVERVIEW.md` and any file paths in `.agents/AGENTS.md` if present.

## Out of scope
Tests (leave broken; the user will fix later), `server.js`, `drawings/`, any code change, any file rename.

## Hand test (user)
Open `index.html` by double-click, console open: no 404s or errors. Draw a few shapes: recognition works (this proves the recognizer worker loaded; check the console shows no worker error or fallback warning). Start a practice prompt and complete one (form detector worker). Stats drawer views open; reload keeps everything.
