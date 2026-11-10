# Art Trainer — Project Overview

Updated 2026-11-03 after the prompt card overhaul (completion counters, fixed-scale trace references, simpler card, view persistence).

## 1. Project Summary

**Art Trainer** is an offline-first browser drawing trainer built around factual practice telemetry rather than lessons, goals, grades, streaks, or achievements. It provides an infinite pannable/zoomable Canvas 2D surface, recognizes geometric primitives, and records the kinds of motor/shape variation the user naturally explores.

The application is 2D-only. There is no Three.js/WebGL reference mode.

**Runtime stack:** vanilla JavaScript, Canvas 2D, `localStorage`, a Web Worker when permitted, and the vendored `$P` library structures used by the classifier. There is no build step or package manager.

**Entry points:**

- `index.html` — main application; supports direct `file://` use.
- `server.js` — optional local static server (enables Worker use in environments that block Workers from `file://`).

## 2. Directory Map

```text
art-trainer/
├── .agents/
│   └── AGENTS.md
├── css/
│   └── style.css
├── js/
│   ├── app/                  (the app script, split into 18 files; see below)
│   ├── core/                 (storage, stroke store, viewport/zoom/glide math, backup, telemetry codecs)
│   ├── recognition/          (shape classifier, recognizer and form-detector workers, form analysis)
│   ├── practice/             (prompt generation, matching, session, evaluator, adaptive selector)
│   └── stats/                (stats views and analysis for the drawer)
├── lib/
│   └── pdollar.js
├── tests/
├── docs/
├── index.html
└── server.js
```

Replacement release ZIPs intentionally exclude both `.git/` and `single_file_repo/`.

### `js/app/`

The app script was `js/main.js`. It is now split into 18 plain scripts, loaded in numeric order by `index.html`. They share one global scope, so the order matters.

- `01-state.js` — top-level state: canvas, camera, stroke and persistence flags.
- `02-stores.js` — persistence keys and the telemetry stores.
- `03-recognition-engine.js` — recognition engine (Worker-backed, main-thread fallback).
- `04-shape-hud.js` — shape HUD counts.
- `05-prompt-card.js` — prompt randomizer card: rendering and controls.
- `06-prompt-lifecycle.js` — prompt attempt lifecycle: evidence, approximation, completion, skip, stop.
- `07-stats-distributions.js` — stats drawer: variation numbers, distribution bars, coverage and heatmaps.
- `08-stats-views.js` — stats drawer: shared element helpers and Shapes views.
- `09-history-views.js` — stats drawer: History and Relationships views.
- `10-data-settings.js` — Settings: resets, backup export and restore.
- `11-stats-drawer.js` — stats drawer shell, open/close and Shapes subview navigation.
- `12-stroke-capture.js` — coordinate conversion and stroke capture helpers.
- `13-render-and-strokes.js` — canvas 2D rendering, spatial culling and stroke simplification.
- `14-glide-and-pan.js` — glide navigation and mouse/pen pan.
- `15-input-touch.js` — canvas input: pointer handling and touch gestures (pan, pinch, twist).
- `16-input-pointer.js` — ends an active drag when a gesture loses its pointerup.
- `17-view-controls.js` — zoom readout, F12 interface toggle and rotation reset.
- `18-autosave-export.js` — incremental autosave, Download PNG and Clear Canvas.

## 3. Runtime Architecture

### Drawing and rendering

`strokes[]` is the authoritative vector model. Historical stroke geometry is stored as flat numeric coordinate arrays:

```text
coords: [x0, y0, x1, y1, ...]
```

Normal drawing paints only the newest accepted segment. Exact redraws query a runtime world-space spatial grid and reconstruct only visible strokes. Pan/zoom interaction temporarily compositor-transforms the current canvas bitmap, then performs adaptive exact commits. There is no perpetual idle render loop.

### Navigation (glide)

A quick middle or right click toggles **glide mode**; holding either button and moving drags the
canvas directly (classic pan). Holding **Space** or **E** and dragging with the left mouse button or pen pans the canvas; neither key draws. Glide: the pointer is locked
(`requestPointerLock`, falling back to an anchored stick if refused) and the mouse moves a
virtual stick: direction and distance from centre set a lerped view velocity, with a dead
zone. Drawing is disabled while gliding; wheel zoom works (centred while locked). The keys `]`/`[` (also `+`/`-`, `=`/`_`, numpad `+`/`-`) zoom in/out around the pointer, so tablet express keys mapped to those keys can zoom. Middle
click, `Esc`, window blur or the browser releasing the lock exits. A centre ring/dot
indicator replaces the ring cursor. Math lives in `js/core/glide-math.js`; the loop runs only
while the view is moving. The glide camera is quantised to whole device pixels so pan
commits always use the scroll-blit path. Plan/outcome:
`docs/implementation-plans/ART_TRAINER_GLIDE_NAVIGATION_PLAN.md`.

### Input geometry

Canvas input uses **Pointer Events** (`pointerdown` / `pointermove` / `pointerup` /
`pointercancel`) so a mouse and a pen drive drawing, panning and glide through one path. Touch
is deliberately ignored. A gesture captures its pointer, and a cancelled, blurred or otherwise
interrupted gesture is always finalised, so a lost `pointerup` cannot disable drawing for the
rest of the session. See
`docs/implementation-plans/ART_TRAINER_PEN_INPUT_TIER1_IMPLEMENTATION_PLAN.md` and
`tests/pen-selftest.html`.

Incoming points are conservatively distance-filtered. At stroke finish:

1. the release endpoint is preserved;
2. recognition receives pre-RDP geometry;
3. the persistent polyline receives conservative RDP simplification;
4. exact visual bounds are recomputed;
5. the stroke enters the spatial grid;
6. event-driven autosave is scheduled.

### Recognition

`shape-classifier.js` recognizes:

- Triangle
- Square/rectangle
- Circle/ellipse

Successful results carry telemetry descriptors **after** recognition succeeds:

```text
name
score
variation
relationship
```

Neither `variation` nor `relationship` geometry participates in the primitive recognition decision.

The Worker and main-thread fallback propagate equivalent result descriptors. Fast-path successful strokes do not enter the 700 ms multi-stroke buffer, preventing double counting.

### HUD and stats drawer

The compact bottom-right HUD is grouped: a utility strip of icon buttons, a **Shapes** row of three tiles (triangle, square, circle), and a **Practice** block of labelled rows (strokes, distance, corners). Clicking a tile or row opens the attached inspector drawer:

- Stroke → direction view
- Corner → angle view
- Triangle/Square/Circle → variation Overview / Distribution / Map

A small HUD utility strip adds:

- **H** — History
- **R** — Relationships
- **⚙** — Settings/data resets

The drawer is event-driven. Hidden views do not render continuously, and the page itself remains non-scrolling while the drawer is open.

### Display options

- A zoom percentage readout sits in the bottom-left corner. It updates only on wheel zoom, the one place `scale` changes.
- **F12** hides the interface (toolbar, buttons, HUD, prompt card, drawer, zoom readout). The tracing ghost is never hidden by F12. Pressing F12 again shows the interface.
- `config.js` at the repository root sets the defaults: `showZoomIndicator` (shows or hides the readout) and `startUiHidden` (starts with the interface hidden). Edit it and reload.
- The zoom and camera position are saved under `art-trainer-view` and restored on reload. A zoom saved by the earlier version (`art-trainer-view-zoom`) is migrated once, and corrupt values fall back to 100% at the origin.

### Prompt card

- **Idle:** one row of category chips (Line, Shape, Angle, Mixed), each showing its completed count. Dimension (2D/Mixed/3D) and Breadth (Simple/Varied/Full) sit in a collapsed **Options** section; Dimension is still hidden for Line and Angle. **Start practice** follows, then a collapsed **Completed** breakdown: Line, Angle, Triangle, Rectangle, Circle, Relationship, Composition, 3D form, and Total.
- **Counts** come from `PromptStats.completedTally(snapshot)` in `js/stats/prompt-stats.js`. It reads the existing `byFamily` and `byTargetType` completed counts, so it needs no new storage key and backfills existing history. Only `completed` outcomes count; skipped, stopped and try-again outcomes do not. Duplicate terminal events are counted once. Shape counts triangles, squares (reported as Rectangle) and circles. Counters update in memory as soon as an outcome is applied, so they stay correct when storage is session-only.
- **Completion:** the flash reads `Recognized - <Category> <n>`, using the category the prompt was started from.
- **Active:** the instruction title, the reference preview, one approximation line, Try again / Skip / Stop, and a single trace toggle with collapsed controls. The eyebrow and the coaching line are gone from the card.
- **Warnings:** the session-only message is no longer shown on the card. The "held for recovery" notice appears in Settings under Backups & restore, next to the storage status.

### Trace reference scale

- `TraceReference.contentScale(target)` never enlarges a target. It is `min(1, fit-to-stage)`, so a short line keeps its real size relative to longer ones and only content that would overflow the stage (about 196 units) is shrunk, with 0.9 padding.
- The preview `viewBox` is the full 220×180 stage whenever nothing needs shrinking, so relative sizes are honest.
- Because the trace display scale feeds scoring, a short traced target is now judged at its real on-screen size rather than an enlarged one. `tests/trace-reference-scale.js` checks that exact traces of a short line, a long line and a corner are accepted at their displayed size.
- Prompt ranges are wider than before (lines about 22–156 units, primitive sizes 24–150, corner overall scale 90–196, aspect and leg-ratio extremes widened). Simple stays narrower than Full on every axis (`tests/prompt-generator-ranges.js`).

### Prompt shapes

Shape prompts include **arches** (`family: 'primitive'`, `targetType: 'Arch'`): one open curve with a span, a rise ratio (shallow arc, semicircle, or a doorway arch on straight legs) and a 360-degree apex rotation. Arches are traced and scored with the shared outline evaluator but with their own, more forgiving thresholds (`OUTLINE_ARCH`), measured to accept most honest hand-drawn arches while rejecting wrong size, rise, rotation and orientation. They are tallied with the other shapes, and learned through `shape|Arch|...` feature keys. They are not live-recognised, so the HUD shape counters stay recognition-based. See `docs/implementation-plans/ART_TRAINER_ARCH_AND_HUD_PLAN.md`.

## 4. Telemetry Modules

### `shape-counts.js`

Wraps the original lifetime primitive count key and provides explicit per-shape/master reset operations without changing the key.

### `practice-stats.js`

Stores lifetime:

- stroke count
- stroke distance
- corner count
- six angle buckets

### `stroke-direction-analysis.js` / `stroke-direction-stats.js`

Extracts meaningful straight-ish directed runs and stores sparse 5° 0–360° count/distance bins.

### `shape-variation-stats.js`

Stores per-primitive:

- size aggregates + sparse log bins
- symmetry-aware rotation distributions
- aspect-ratio aggregates + sparse log bins
- sparse joint size × rotation × proportion cells

### `coverage-analysis.js`

Pure derived coverage calculations. Coverage is never a separately mutable persistent counter.

### `history-stats.js`

Stores sparse **local-day aggregates**, not a raw event log. First run captures current lifetime totals only as a baseline; it does not fabricate prior daily activity.

Daily deltas include:

- strokes / stroke distance
- corners / angle buckets
- straight runs / straight distance
- primitive recognitions
- relationship totals by pair/relation
- compact latest cumulative coverage snapshot for that day

Fixed 7D/30D UI ranges synthesize missing zero days only in memory. The `All` chart aggregates long histories to weekly/monthly display buckets while persisted data stays daily.

### `shape-relationship-analysis.js`

Pure convex geometry used after recognition. It validates compact polygons, performs convex clipping/intersection, point-in-convex tests, boundary-distance calculations, and classifies local shape pairs.

Current thresholds:

```text
containment intersection / smaller area >= 0.90
overlap     intersection / smaller area >= 0.08
touch gap   <= 0.035 × smaller diagonal
nearby gap  <= 0.35  × smaller diagonal
```

Relationship classification runs in world coordinates and is zoom invariant.

### `shape-relationship-stats.js`

Maintains two different lifetimes:

1. lifetime aggregate relationship telemetry;
2. a lightweight current-canvas recognized-shape registry.

The registry stores compact convex polygons capped at 24 vertices and rebuilds a dedicated runtime spatial grid on load. New shapes query nearby candidate IDs only; the runtime also maintains an O(1) ID map so candidate resolution does not scan all instances.

Pair categories:

- contains
- overlaps
- touches
- nearby

Containment direction is retained (for example `Square>Circle`). Current-canvas connected components are computed on demand for combination summaries.

## 5. Persistence Keys

### Drawing

Canonical manifest:

```text
art-trainer-strokes
```

Chunk keys:

```text
art-trainer-strokes:v3:chunk:0
art-trainer-strokes:v3:chunk:1
...
```

### Primitive counts

```text
art-trainer-shape-counts
```

### Practice telemetry

```text
art-trainer-practice-stats
```

### Shape variation

```text
art-trainer-shape-variation-stats
```

### Stroke direction

```text
art-trainer-stroke-direction-stats
```

### Historical statistics

```text
art-trainer-history-stats
```

### Shape relationships

Lifetime aggregates:

```text
art-trainer-shape-relationship-stats
```

Current-canvas registry:

```text
art-trainer-shape-relationship-canvas
```

Stores remain isolated so corruption/reset of one telemetry family does not automatically erase unrelated data.

### View

```text
art-trainer-view
```

Zoom scale and camera position (`js/core/view-zoom.js`). This is a viewing preference, not telemetry, so no telemetry reset changes it.

## 6. Reset Semantics

Settings contains only data controls relevant to existing systems.

Reset domains:

```text
triangle-count
square-count
circle-count
stroke-count
stroke-distance
corners
direction
triangle-variation
square-variation
circle-variation
history
relationships
all-telemetry
```

There is **no independent coverage reset** because coverage is calculated from source telemetry.

Every destructive reset requires a second deliberate confirmation. Explicit reset is also the intentional recovery path for a corrupted blocked telemetry key.

A source reset synchronously removes only the matching historical series. History-only reset keeps current lifetime telemetry as a new baseline. Relationship reset clears lifetime relationship aggregates plus the current relationship registry, but leaves drawing strokes visible. Master telemetry reset clears all telemetry/history/relationship state while preserving both in-memory and persisted drawing history.

All reset implementations cancel pending debounced writes before writing the reset state, preventing stale timers from restoring pre-reset data.

## 7. Clear Canvas Semantics

`Clear Canvas` is separate from Settings resets.

`Ctrl/Cmd+Z` clears the canvas like the Clear Canvas button, with no undo.

It clears:

- drawing strokes / drawing persistence chunks;
- recognition buffers;
- drawing spatial index;
- current-canvas relationship registry.

It preserves:

- primitive lifetime counts;
- practice telemetry;
- direction telemetry;
- shape variation;
- lifetime relationship aggregates;
- historical statistics.

## 8. Upgrade Honesty

Telemetry introduced later is not reconstructed from insufficient old data.

- Phase 4 stroke count/distance began from installation of that tracker.
- Phase 5 corner history began from installation of the corner tracker.
- Phase 6 shape variation began from installation of variation telemetry.
- Phase 7 direction/coverage derives only from recorded source telemetry.
- Phase 8 history captures earlier lifetime totals as a baseline but generates no fake prior days.
- Phase 8 relationships do not backfill shapes already present before relationship geometry existed.

## 9. Performance / Resource Rules

- No idle Canvas render loop.
- No history/relationship polling loop.
- No raw lifetime event history.
- No raw lifetime relationship event list.
- Long drawing storage is chunked and append-oriented.
- Stroke visibility uses a spatial index.
- Relationship candidate discovery uses its own current-canvas spatial index.
- Hidden drawer views do not continuously render.
- History charts cap visible DOM density through display-only time aggregation.
- Panels (toolbar, HUD, drawer, prompt card) use a flat dim background; there is no `backdrop-filter` anywhere.
- Pure-translation pan commits scroll-blit the existing bitmap and repaint only the newly exposed strips instead of redrawing the whole scene.

## 10. Testing

Node tests cover:

- recognition accuracy / clustering / Worker-fallback boundaries;
- stroke optimization and persistence migration;
- camera preview and viewport math;
- direction/corner/variation/coverage telemetry;
- reset independence and corruption recovery;
- history baseline, local-day aggregation and reset domains;
- relationship geometry, persistence, reload behavior and connected groups;
- relationship metadata propagation through recognition;
- Phase 8 HUD/drawer/settings integration;
- performance sanity for large drawing/telemetry scenarios.

The final release process extracts the packaged ZIP and reruns the full suite from the extracted copy.
