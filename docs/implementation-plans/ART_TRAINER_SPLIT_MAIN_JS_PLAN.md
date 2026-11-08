# Art Trainer — Split `js/main.js` into `js/app/*.js` (step 1 of 2)

Step 2 (separate plan): `ART_TRAINER_REORGANIZE_JS_FOLDERS_PLAN.md`. Do not start it here.

## Goal
`js/main.js` is ~4,600 lines. Cut it into ~18 plain scripts under `js/app/`, **moving code only**.
No renames, no rewrites, no reformatting, no behaviour change. The app uses classic scripts (no ES modules, no build
step, must work from `file://`), and classic scripts share top-level `let`/`const`/`function` declarations, so a pure
cut works with no code edits.

Working tree was clean before this job (everything committed). The user has said existing tests may break; do **not**
touch or fix tests.

## The safety property (the whole point)
Concatenating the new files in numeric order must be **byte-identical** to the original `js/main.js`:

    cat js/app/*.js | diff - <(git show HEAD:js/main.js) && echo IDENTICAL

Do this check before deleting `js/main.js`. Therefore: cut only at line boundaries, add **no** header comments, **no**
`'use strict'`, no blank lines, no trailing edits. (`main.js` has no file-level `'use strict'`; verified.)

## Cut points (in order; anchors are by name, not line number)
Cut at the top-level position directly before the named anchor, keeping any comment lines that sit immediately
above the anchor with it. File *N* ends where file *N+1* begins.

| # | File | Starts at |
|---|------|-----------|
| 01 | `01-state.js` | start of file (line 1) |
| 02 | `02-stores.js` | the comment `// Phase 3 persistence keeps the canonical top-level key` |
| 03 | `03-recognition-engine.js` | `// --- Recognition Engine (Worker-backed` |
| 04 | `04-shape-hud.js` | `// --- Shape HUD Logic ---` |
| 05 | `05-prompt-card.js` | `// --- Phase 9.1 Prompt Randomizer` |
| 06 | `06-prompt-lifecycle.js` | `function promptEvidenceSnapshot` |
| 07 | `07-stats-distributions.js` | `function formatVariationNumber` |
| 08 | `08-stats-views.js` | `function clearStatsElement` |
| 09 | `09-history-views.js` | `function renderHistorySubviewNavigation` |
| 10 | `10-data-settings.js` | `function resetResultOk` |
| 11 | `11-stats-drawer.js` | `function renderShapeSubviewNavigation` |
| 12 | `12-stroke-capture.js` | `// --- Coordinate + stroke capture helpers ---` |
| 13 | `13-render-and-strokes.js` | `// --- Event-driven Canvas 2D rendering + spatial culling ---` |
| 14 | `14-glide-and-pan.js` | `// --- Glide navigation ---` |
| 15 | `15-input-touch.js` | `// --- Canvas input ---` |
| 16 | `16-input-pointer.js` | the comment block directly above `function abandonActiveDrag` ("A gesture can end without a pointerup…") |
| 17 | `17-view-controls.js` | `// --- Display: zoom readout and F12 interface toggle ---` |
| 18 | `18-autosave-export.js` | `// --- Incremental Auto-Save Logic (Local Storage v3) ---` (runs to end of file: autosave, Download PNG, Clear Canvas) |

If an anchor can't be found exactly, stop and report instead of guessing.

## Load-order hazard (the one real risk)
In one file, top-level function declarations are hoisted, so code near the top may call a function defined further down
(at load time). Across separate scripts that breaks: the later script hasn't loaded yet. Constants/lets used at load time have the same issue.
- For each file, scan its **top-level executable statements** (not code inside function bodies or event handlers that
  only run later) for calls to, or reads of, anything declared in a **later** file.
- If you find one, do **not** edit code. Merge the two files involved into one (keep the lower number, keep the order) and list it in your report.
- Event listeners that only call functions when an event fires are fine.

## `index.html`
Replace `<script src="js/main.js"></script>` with 18 tags, in numeric order, `js/app/01-state.js` … `js/app/18-autosave-export.js`.
Leave every other script tag, and their order, untouched. After the check passes, delete `js/main.js` (`git rm` is fine, **no commits**).

## Docs
In `docs/PROJECT_OVERVIEW.md` replace references to `main.js` as a single file with a short note listing `js/app/` and what each
file holds (one line each). Leave other docs and code comments that mention `main.js` alone.

## Out of scope
Tests (leave broken), the other `js/*.js` files (step 2 moves them), CSS, reformatting the dense one-liners, any behaviour change.

## Hand test (user)
Open `index.html` by double-click with DevTools console open: no errors on load. Draw, undo-free basics, pan/zoom/glide with mouse,
touch twist/pinch if on a touch device, reload keeps the drawing and view. Prompt card: start practice, complete/skip. Stats drawer: Shapes, Practice, History, Relationships, Settings views open. Settings backup export works. Save PNG and Clear Canvas work.
