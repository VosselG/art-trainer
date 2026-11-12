# Art Trainer — thorough project overview

## Why
`docs/PROJECT_OVERVIEW.md` (168 lines) lists features and files, but it never says what the app is FOR. A future session (human or AI) that does not know this will happily add scoring, correctness feedback or progress-gating, which the owner has explicitly rejected. It also has no map of the screen, no data-flow descriptions and no "if you touch X, hand-test Y" guidance. This task rewrites it into one thorough, accurate document.

Docs only. **Allowed file: `docs/PROJECT_OVERVIEW.md`. No code, CSS or HTML changes. No other file. No tests, no commits.**

## The one rule for accuracy
Every factual statement must be checked against the code before it is written. Read the files named in each section. If something cannot be verified from the code, leave it out (do not guess), and list it in your final report under "Not verified". Keep every fact that is already in the current overview (storage keys, reset list, shortcuts, defaults, file list) unless the code shows it is wrong; if it is wrong, fix it and mention it in your report.

## Keep / change in the current document
- Keep sections 3–6 content (drawing and navigation, recognition and practice, stats and history, data and storage). They may be reordered and lightly reworded into the new structure below, but no fact may be lost.
- Fix this known error: the Shortcuts button is NOT in a "top-left button strip". The HUD with its utility button strip (including the `?` Shortcuts button) is at the bottom right of the screen, with the stats drawer opening to its left. Top-left holds Save as PNG and Clear Canvas.
- Update the date line to `Updated 2026-11-12`.
- The folder map and the `js/app/` script list stay (they are already current: seven CSS files, 19 app scripts).

## New structure (use these headings, in this order)

### 1. Purpose and philosophy  (write this section verbatim from the text below, lightly formatted)
> Art Trainer is a private practice tool for two people: the owner and their sister. They use it to work on the absolute foundations of drawing, starting with lines. It is not a course, a game, or a product for other users.
>
> **How it is used.** The owner invents a *rule* for a kind of drawing, for example "only start a line from the end of another line, never branch more than three times, never cross lines". They then draw thousands of strokes under that rule, usually by tracing prompts, and watch what happens. After a long run they relax one part of the rule (say, allow crossing) and repeat. Sometimes a run ends with an *insight*. Much of the learning is pre-verbal: it comes from direct observation of many strokes, not from being told something. Insights that can be put into words are written down. Examples so far: the corner of every 3D shape has exactly three lines meeting; any small deviation in a line gives it a unique shape, so a line is itself a shape; two lines meeting at a sharper angle feel more like one shape than two lines meeting at a wide angle.
>
> **Why small variations matter.** Tiny differences between strokes are the raw material of insight. So the app never judges a stroke as right or wrong.
>
> **Things this app deliberately does NOT do, and must not be changed to do:**
> - no correctness or quality feedback on a drawing (no line-quality readout, no "good/bad" marks);
> - no progress-gating: no levels, unlocks, scores, streaks, goals or thresholds that must be met;
> - no trace guide that fades or withdraws as the user improves;
> - no accounts, servers, analytics or network use of any kind.
>
> The small approximation percentage on the prompt card already exists. Keep it a plain number; do not build pass/fail, thresholds or unlocks on it.
>
> What the app DOES do for this practice: infinite pan/zoom canvas, prompts to trace or draw (lines, corners, arches, shapes, 3D forms), counts and statistics of what was drawn (descriptive only), a **current rule** with a per-rule stroke count, and an **insights log** stamped with the rule and stroke count at the time.

### 2. Screen map
A short description (a small text diagram in a fenced block is welcome) of where things are on screen. Verify against `index.html` and the CSS files: top-left Save as PNG and Clear Canvas; left-middle toolbar (drawing tool group and sliders as they actually exist); top-centre rule line; top-right prompt card; bottom-right HUD (shape counts, practice totals, utility button strip) with the stats drawer opening to its left; bottom-left zoom readout, with the rotation reset button above it (only shown while the canvas is turned); F12 hides the interface (`.ui-element`, the prompt station and the stats cluster) but never the trace guide.

### 3. How you use it (feature tour)
Rework the existing sections 3–5 here: drawing and navigation, prompt card and categories, trace reference, adaptive practice, 3D forms, stats drawer views, history, relationships, Rules and notes (rule line, rules, insights).

### 4. Architecture
Read `index.html`, `.agents/AGENTS.md`, and the first lines of several files in each `js/` folder. Describe:
- Classic scripts, one shared global scope, no ES modules, no build step, works from `file://`.
- The actual script load order in `index.html` (list the folders/files in order and why order matters: later app scripts use globals defined by earlier ones).
- How `js/core`, `js/practice`, `js/stats` and `js/recognition` modules are written (their wrapper/export pattern, e.g. the UMD-style wrapper used by `practice-preferences.js`, and how they are used from `js/app`), and that the recogniser runs in Web Workers (`recognizer.worker.js`, `form-detector.js`) with a main-thread fallback (`03-recognition-engine.js`).
- Dependency direction: app scripts call into the module folders; module folders do not reach into `js/app`. Verify this with a search before claiming it; if it is not strictly true, say what is true.
- Rendering: how strokes are stored (`stroke-store.js`), simplified (`stroke-optimizer.js`), culled (`spatial-index.js`) and drawn (`13-render-and-strokes.js`); the camera (`viewport-math.js`, `view-zoom.js`, glide).

### 5. Data and storage
Keep the storage key table, backup rules and reset list. Add:
- How persistence works in general: the storage adapter (`js/core/storage-adapter.js`), debounced writes, the "blocked / dirty / in memory but not saved" behaviour that preferences and other stores show (read `practice-preferences.js` and `storage-adapter.js`).
- Why rules and insights live INSIDE the `art-trainer-practice-preferences` record and not in a new store: the backup pipeline is strict (field whitelist and fixed key list in `telemetry-codecs.js` and `data-backup.js`), so a new store would need risky changes in several places. Describe the record's shape: `trace`, `includeDrawingInBackup`, `lastExportRequestedAtMs`, `rules {nextId, items[{id,text,startedAtMs,endedAtMs,strokes}]}`, `insights {nextId, items[{id,text,atMs,ruleId,ruleStrokes}]}`, with the limits (rule text 400 characters, insight text 500, at most 1000 rules and 5000 insights, at most one open rule and it is the last one, an insight's rule id must exist or be null). Old saves without `rules` or `insights` load as empty.
- What Export all / Import all include and exclude (keep the existing text).
- What a reset does and does not touch, as already listed; add that Reset tracing preferences does not touch rules or insights.

### 6. Main flows (step by step, with file names)
Each as a short numbered list. Trace them in the code before writing:
1. **A stroke:** pointer events (`16-input-pointer.js`, `15-input-touch.js`) → capture (`12-stroke-capture.js`) → finish stroke and simplification (`13-render-and-strokes.js`) → recognition (`03-recognition-engine.js`) → HUD counts and statistics stores → autosave (`18-autosave-export.js`) → current-rule stroke count (`addRuleStroke` call in `13-render-and-strokes.js`, then `updateRuleLine`).
2. **A prompt:** start practice → generator and adaptive selector (`js/practice`) → active prompt on the card (`05-prompt-card.js`) → attempt evidence and approximation → completion (`completeActivePrompt` in `06-prompt-lifecycle.js`, the ~550 ms "completing" moment, then the next prompt starts automatically) → prompt stats tally → card counts. Also skip, try again and stop.
3. **Rules and insights:** rule line click → `openUtilityStatsDrawer('rules')` → `renderRulesView` (`19-rules-notes.js`) → `practicePreferences` methods (`startRule`, `setCurrentRuleText`, `endRule`, `addInsight`, `deleteInsight`) → debounced save and an immediate `flush()`.
4. **Export all / Import all:** the order of steps as implemented in `10-data-settings.js`, `data-backup.js`, `data-transaction.js` and `telemetry-codecs.js` (safety copy, validation, write, reload).
5. **Stats drawer:** how a view is chosen (`statsDrawerState.mode`), how `renderStatsDrawer` rebuilds the content each time, which modes exist (shape, stroke-direction, corner-angles, history, relationships, settings, shortcuts, rules), and which events re-render it.

### 7. Conventions and rules for changing the code
Keep the existing rules (offline-first, no `backdrop-filter`, wording glossary, internal keys never renamed, no automated tests). Add:
- How to add a drawer view (what to touch: `index.html` button if any, `11-stats-drawer.js` branch and the allowed-modes list in `openUtilityStatsDrawer`, a render function, CSS in the right stylesheet).
- Which stylesheet holds what (the seven files and their rough contents).
- How to add a persisted setting safely (extend `practice-preferences.js` validation, keep old saves loading, no new storage key unless the backup code is changed too).
- Backups are strict: any new persisted field must pass the existing validators.
- If a key is added or changed, update the Shortcuts list (`renderShortcutsView`).
- Work process: one markdown plan per task in `docs/implementation-plans/` (list the current plan files), the implementer follows the plan and does not commit, the owner tests by hand and commits.

### 8. Hand-test map
A table: "If you changed… → check by hand…". Rows for at least: drawing and canvas rendering, pan/zoom/glide, touch/pen input, prompt card and completion, trace guide, stats drawer views, History, Settings and backups (Export, Import, resets), rules and insights, stylesheets (look of every panel and narrow-window layout), F12 hide/show. Base each row on what the code actually does.

### 9. Known limits and loose ends
Only things you verified in the code or that are stated in this plan. At minimum: no undo (Ctrl/Cmd+Z clears the canvas); no automated tests; the drawing and active prompt are not in the backup; recognition covers only triangle, rectangle and circle. Add nothing speculative.

### 10. Other documents
One line each: `.agents/AGENTS.md`, `docs/WORDING_GLOSSARY.md`, `docs/fundamentals.txt` (read its first lines to describe it correctly), `docs/ideas/`, `docs/telemetry/`, `docs/implementation-plans/`.

## Style
Plain, direct sentences. Short paragraphs, bullets and tables where they help. Markdown headings as above. Use the UI's wording from `docs/WORDING_GLOSSARY.md` (Line, Corner, Rectangle, Rules & notes, Past rules, Insight). Aim for roughly 350–500 lines; thoroughness matters more than brevity, but do not pad.

## Rules for Haiku
Allowed file: `docs/PROJECT_OVERVIEW.md` only. Read the code as described, write the document, then re-check the finished document against the code once. If the code contradicts this plan, trust the code, fix the document, and say so in your report. Final report must list: sections written, anything changed from the old overview because it was wrong, and a "Not verified" list (empty if none).

## Hand check (user)
Read sections 1 and 2 first: do they describe the app and the screen correctly? Skim the flows and hand-test map. Anything wrong or missing, tell me and I will have it fixed.
