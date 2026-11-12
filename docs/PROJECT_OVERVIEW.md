# Art Trainer — Project Overview

Updated 2026-11-12

## 1. What it is

Art Trainer is an offline-first drawing trainer. You draw on a 2D canvas that you can pan and zoom. The app recognises triangles, rectangles and circles, offers practice prompts (lines, corners, arches, 2D shapes and 3D forms), and keeps practice statistics.

**Runtime:** plain JavaScript loaded as classic `<script>` tags, Canvas 2D, `localStorage` for saved data, and Web Workers for recognition with a main-thread fallback. The `$P` recogniser is vendored in `lib/pdollar.js`. There is no build step and no ES modules.

**Entry point:** `index.html` only. Double-click it to run the app (`file://`). There is no server.

## 2. Folder map

```text
art-trainer/
├── .agents/AGENTS.md        architecture rules (read before changing code)
├── config.js                display defaults: zoom readout, start with interface hidden
├── css/style.css
├── docs/                    this overview, WORDING_GLOSSARY.md, implementation-plans/, ideas/, telemetry/
├── index.html
├── js/
│   ├── app/                 app scripts 01–19, loaded in order (see below)
│   ├── core/                storage, stroke store and persistence, viewport/zoom/glide math, backup, telemetry codecs
│   ├── recognition/         shape classifier, recognizer and form-detector workers, corner and direction analysis, shape relationships
│   ├── practice/            prompt generator, session, matcher, evaluator, adaptive selector, trace reference, preferences
│   └── stats/               telemetry stores and derived stats (counts, variation, history, relationships, prompt stats)
└── lib/pdollar.js
```

### `js/app/`

The app script is split into 19 plain scripts. They share one global scope, so their order in `index.html` matters.

- `01-state.js` — top-level state.
- `02-stores.js` — persistence keys and telemetry stores.
- `03-recognition-engine.js` — recognition engine (Worker-backed, main-thread fallback).
- `04-shape-hud.js` — shape HUD counts.
- `05-prompt-card.js` — prompt card: rendering and controls.
- `06-prompt-lifecycle.js` — prompt attempts: evidence, approximation, completion, skip, stop.
- `07-stats-distributions.js` — stats drawer: distribution views.
- `08-stats-views.js` — stats drawer: shared helpers and Shapes views.
- `09-history-views.js` — stats drawer: Practice, History and Relationships views.
- `10-data-settings.js` — Settings: resets, Export all / Import all.
- `11-stats-drawer.js` — stats drawer shell, view switching and the Shortcuts list.
- `12-stroke-capture.js` — coordinate conversion and stroke capture.
- `13-render-and-strokes.js` — canvas rendering, spatial culling and stroke simplification.
- `14-glide-and-pan.js` — glide mode and pan.
- `15-input-touch.js` — pointer and touch input (pan, pinch-zoom, twist).
- `16-input-pointer.js` — pointer buttons; ends a drag when its pointer is lost.
- `17-view-controls.js` — zoom readout, F12 interface toggle, zoom and pan keys, `?` shortcuts key, Ctrl/Cmd+Z.
- `18-autosave-export.js` — autosave, Save as PNG and Clear Canvas.
- `19-rules-notes.js` — the current-rule line on the canvas and the Rules & notes drawer view.

## 3. Drawing and navigation

- **Mouse and pen draw.** Touch uses the same pointer handling: one finger draws after a short delay, and two fingers pan, pinch-zoom and twist the view. Once a pen has been seen, a finger no longer draws.
- Drawing captures the pointer. If a drag loses its `pointerup`, the drag is ended (`js/app/16-input-pointer.js`).
- **Pan:** hold **Space** or **E** and drag with the primary button or pen. Neither key draws. A drag with the middle or right button also pans.
- **Glide mode:** a short middle or right click toggles glide mode. Glide uses pointer lock (`js/core/glide-math.js`).
- **Zoom keys:** `[` and `]`, `-` and `+`, `=` and `_`, and the numpad add and subtract keys. **Escape** leaves glide mode.
- **F12** hides or shows the interface. The trace guide is never hidden by F12.
- **Shortcuts:** the **?** button at the end of the top-left button strip, or the `?` key, opens a Shortcuts list in the side drawer (`renderShortcutsView` in `js/app/11-stats-drawer.js`). If you add or change a key, update that list.
- **`config.js`** sets two defaults: `showZoomIndicator` (the zoom readout) and `startUiHidden`. Edit it and reload.
- The zoom and camera are saved under `art-trainer-view`. A zoom saved by an older version (`art-trainer-view-zoom`) is migrated once (`js/core/view-zoom.js`).
- Drawing is saved in chunks under `art-trainer-strokes` (manifest) and `art-trainer-strokes:v3:chunk:N`.

## 4. Recognition and practice

### Recognition

`js/recognition/shape-classifier.js` recognises three shapes: **Triangle**, **Rectangle** (stored internally as `Square`) and **Circle**. The HUD **Shapes** group counts these three.

### Prompt card

- **Idle:** six category chips in two rows of three — **Line, Corner, Arch, 2D Shape, 3D Form, Mixed**. Each chip shows its completed count. There is no Options block; prompts always use the varied breadth.
- **Chip mapping:** 2D Shape is a 2D shape prompt, 3D Form is a 3D form prompt, Mixed draws from every category, and Line, Corner and Arch are their own categories.
- Below the chips: **Start practice**, then a **Completed** details section with the rows Line, Corner, Triangle, Rectangle, Circle, Arch, Relationship, Composition, 3D form and Total.
- **Completion** keeps the card the same size: the preview dims and `Completed - <Category> <n>` shows over it for a moment before the next prompt. Stop stays in the button row.
- **Active prompt:** the reference preview with the approximation percentage in its bottom-right corner, then a row with **Trace prompt** on the left and **Try again**, **Skip** and **Stop** on the right.
- Counts come from `PromptStats.completedTally` (`js/stats/prompt-stats.js`).

### Trace reference

- The trace guide is shown over the canvas. Its defaults are 15% opacity and 320 px width (`js/practice/practice-preferences.js`). The Reset tracing preferences row returns to these values.
- The guide uses a difference blend (`mix-blend-mode: difference` in `css/style.css`), so it stays visible over any stroke colour.
- Opacity and width are set in Settings → Tracing.

### Adaptive practice

`js/practice/adaptive-selector.js` chooses prompts from the learned data. Learning is kept separately for freehand and traced prompts. The Settings row **Reset adaptive learning** clears the adaptive model and its summaries.

### 3D forms

3D form prompts are tracked separately (`art-trainer-form-practice-stats`). The Settings row **3D Form Practice statistics** clears the six prompted form counts and the form-pair practice.

## 5. Stats and history

- **Stats drawer** views: **Shapes** (overview, distribution and map for each shape), **Line directions** (72 bins of 5° each), **Corners** and **Practice** (Strokes, Distance, Corners, Lines), **History**, **Relationships** and **Settings**.
- **History** has four subviews: Overview, Shapes, Coverage and Prompts. Its ranges are 7D, 30D and All. It is built from local-day totals, and on first run it records the current lifetime totals as its baseline rather than inventing earlier days.
- **Relationships** classify pairs of shapes as **contains**, **overlaps**, **touches** or **nearby**. Containment direction is recorded (for example `Square>Circle`).
- Telemetry modules live in `js/stats/`: shape counts, practice stats, stroke direction, shape variation, history, shape relationships, prompt stats, form practice stats, adaptive practice stats and practice preferences.

### Rules and notes

- The **rule line** at the top centre of the canvas shows the current rule and how many strokes were drawn under it. Click it to open the **Rules & notes** drawer view, where you can save the wording, start a new rule or stop the current one. Past rules are listed with their final counts and dates.
- Each completed stroke that adds to the HUD Strokes total also adds 1 to the current rule. Resetting the stroke count does not change a rule's count.
- Rules are stored in the practice-preferences record, so Export all and Import all include them. The Reset tracing preferences button does not touch them.
- **Insights** are short notes you add in the same view. Each is stamped with the running rule and that rule's stroke count at the time (or 'no rule'). Delete asks for a second click. Insights are stored in the practice-preferences record with the rules, so Export all and Import all include them, and Reset tracing preferences does not touch them.

## 6. Data and storage

### Backups

Settings → **Export all** and **Import all**.

- The file holds all stats, adaptive-practice data and settings. It does **not** hold the drawing or the active prompt.
- Import asks for one confirmation, downloads a safety copy of the current data first, then reloads the page.
- **Retry storage** and **Export recovery data** appear only when browser storage is failing.
- The drawing autosaves in the browser. The **Save as PNG** button (top left) downloads it.
- Settings shows **Last backed up** (Today, Yesterday, N days ago or Never) and adds "export a backup soon" after 14 days or when there is none.

### Storage keys

```text
art-trainer-strokes                    drawing manifest (chunks: art-trainer-strokes:v3:chunk:N)
art-trainer-shape-counts               triangle, rectangle and circle counts
art-trainer-practice-stats             stroke count, distance, corners
art-trainer-stroke-direction-stats     line direction bins
art-trainer-shape-variation-stats      size, rotation and proportion per shape
art-trainer-history-stats              local-day history
art-trainer-shape-relationship-stats   lifetime relationship totals
art-trainer-shape-relationship-canvas  current-canvas relationship registry
art-trainer-prompt-stats               completed prompt counts
art-trainer-prompt-session             prompt session state
art-trainer-prompt-mode                prompt mode choice
art-trainer-prompt-profile             prompt breadth (locked to varied)
art-trainer-form-practice-stats        3D form practice
art-trainer-adaptive-practice          adaptive learning
art-trainer-practice-preferences       trace settings, rules and preferences
art-trainer-view                       zoom and camera (a viewing preference)
```

### Settings resets

All reset rows except tracing sit in a collapsed **Reset data** section at the bottom of Settings. Each reset asks for a second click before it runs.

- Triangle count, Rectangle count, Circle count
- Stroke count, Stroke distance, Corners & angle distribution, Stroke direction
- Triangle variation, Rectangle variation, Circle variation
- Historical statistics — keeps the current lifetime totals as the new history baseline
- Shape relationships — keeps the visible drawing but clears the tracked relationship baseline
- Prompt Randomizer statistics — keeps an active target visible
- 3D Form Practice statistics
- Reset adaptive learning — keeps history, telemetry, settings and the drawing
- Reset tracing preferences — returns tracing to off, 15% opacity and 320 px
- **Reset all counters and telemetry** — keeps the drawing and any active prompt visible

### Clear Canvas

**Clear Canvas** clears the drawing. **Ctrl/Cmd+Z** does the same thing; there is no undo. Lifetime counts and telemetry stores are kept (`js/app/02-stores.js`).

## 7. Rules for working on it

- **Offline-first** (`.agents/AGENTS.md`): the app must run by double-clicking `index.html`. Use classic scripts only (no `type="module"`), no `fetch` or XHR for saving, and no File System Access API. Downloads use an `<a download>` link.
- **No `backdrop-filter`** in the CSS. Panels use flat backgrounds.
- **Wording** follows `docs/WORDING_GLOSSARY.md`. Internal keys such as `StraightRun`, `Square` and `angle` never change, even though the UI shows Line, Rectangle and Corner.
- **Decisions** are recorded one file per task in `docs/implementation-plans/`. The project has no automated test suite; the user tests by hand.
