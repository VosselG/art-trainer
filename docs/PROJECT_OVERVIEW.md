# Art Trainer — Project Overview

Updated 2026-09-07 after the Phase 3 resource-optimization pass.

## 1. Project Summary

**Art Trainer** is an offline-first, browser-only drawing trainer for practicing art fundamentals on an infinite pannable/zoomable Canvas 2D surface. A geometric recognizer watches finished strokes and keeps lifetime HUD counts for Triangle / Square / Circle primitives.

The current application is intentionally **2D-only**. The previous Three.js/WebGL reference viewer, procedural 3D shapes, model upload UI, and Tab mode toggle were removed so the drawing foundation can be optimized first.

**Runtime stack:** vanilla JavaScript, Canvas 2D, `localStorage`, a Web Worker when permitted, and the vendored `$P` point data/recognizer library used by the geometric classification code. There is no build step or package manager.

**Entry points:**
- `index.html` — main app; designed to work when opened directly with `file://`.
- `server.js` — optional local static server. The app does not require it.

## 2. Directory Map

```text
art-trainer/
├── .agents/
│   └── AGENTS.md
├── css/
│   └── style.css
├── js/
│   ├── main.js
│   ├── recognizer.worker.js
│   ├── shape-classifier.js
│   ├── spatial-index.js
│   ├── stroke-optimizer.js
│   ├── stroke-store.js
│   ├── stroke-persistence.js
│   └── viewport-math.js
├── lib/
│   └── pdollar.js
├── tests/
│   ├── harness.js
│   ├── stress-accuracy.js
│   ├── stress-cluster.js
│   ├── stress-cluster2.js
│   ├── stress-session.js
│   ├── stress-hud.js
│   ├── diagnose.js
│   ├── probe-fixes.js
│   ├── probe-gate.js
│   ├── probe-v3.js
│   ├── stroke-optimization.js
│   ├── stroke-storage-v2.js
│   ├── stroke-persistence-v3.js
│   ├── recognition-flat-payload.js
│   ├── recognition-main-worker-boundary.js
│   ├── phase3-performance.js
│   ├── spatial-index.js
│   ├── viewport-math.js
│   ├── camera-preview.js
│   ├── phase2-performance.js
│   └── main-runtime-smoke.js
├── docs/
│   ├── IMPLEMENTATION_PLAN_2D_RESOURCE_OPTIMIZATION.md
│   ├── ART_TRAINER_PHASE_2_IMPLEMENTATION_PLAN.md
│   ├── PHASE_2_IMPLEMENTATION_REPORT.md
│   ├── ART_TRAINER_PHASE_3_IMPLEMENTATION_PLAN_REVISED.md
│   ├── PHASE_3_IMPLEMENTATION_REPORT.md
│   ├── fundamentals.txt
│   ├── shape_detection_overhaul.txt
│   └── shape_recognition_stress_test.md
├── single_file_repo/
│   └── README.md
├── index.html
└── server.js
```

## 3. Core Runtime

### `index.html`

Defines the single Canvas 2D drawing surface and the remaining 2D UI:
- Save PNG button
- Clear button
- brush-size slider
- custom crosshair cursor
- storage warning
- Triangle / Square / Circle lifetime HUD

Classic-script load order:

```text
lib/pdollar.js
→ js/shape-classifier.js
→ js/stroke-optimizer.js
→ js/stroke-store.js
→ js/stroke-persistence.js
→ js/spatial-index.js
→ js/viewport-math.js
→ js/main.js
```

There are no Three.js, OrbitControls, GLTFLoader, `model-viewer`, or parametric-viewer dependencies.

### `css/style.css`

Contains only the surviving 2D UI styles. The old 3D mode selectors, reference drawer, parameter panel, thumbnail grid, model controls, and WebGL-container styles were removed.

### `js/main.js`

Owns:
- mouse/Space drawing
- middle-button panning
- cursor-centered wheel zoom
- brush sizing
- event-driven Canvas 2D rendering
- stroke capture
- recognition-engine bootstrap
- lifetime shape HUD persistence
- drawing autosave
- PNG export
- clear-canvas behavior

#### Rendering architecture

`strokes[]` remains the authoritative vector model, but historical strokes are now compact flat coordinate arrays:

```text
coords: [x0, y0, x1, y1, ...]
```

The permanent drawing history no longer keeps one `{x,y}` JavaScript object per point. Each completed stroke also stores conservative visual bounds (`minX/minY/maxX/maxY`) for culling.

Normal drawing is still incremental: with a stable camera, every accepted point paints only the newest segment onto the existing Canvas bitmap. There is no perpetual Canvas render loop while idle.

Exact vector redraws now use a runtime world-space spatial grid (`js/spatial-index.js`). The renderer queries the current world viewport, deduplicates candidate stroke IDs, preserves original paint order, and reconstructs only strokes whose visual bounds intersect the viewport. Large strokes have an oversized-stroke fallback, and dense/zoomed-out views can fall back to linear ordered rendering when indexing would cost more.

Pan and wheel zoom use two camera states:

```text
live camera       = latest user input
committed camera  = camera used by the last exact vector frame
```

During camera interaction, the already-rendered Canvas bitmap receives a temporary compositor transform for immediate feedback. Exact cull-based vector commits are now adaptive: recent exact-render cost, camera displacement/exposed viewport area, wheel idle time, and zoom-ratio drift decide when another exact vector frame is worthwhile. Expensive scenes therefore hold the cheap compositor preview longer instead of rebuilding at a fixed ~30 Hz cadence. The transform is removed as soon as an exact frame commits, and all RAF/timer work stops when interaction settles.

A stable transparent input surface sits above the transformable Canvas so hit testing never moves with the preview bitmap.

#### Point-density optimization

Incoming mouse positions are spatially filtered in `js/stroke-optimizer.js`. Very close event samples are ignored rather than permanently stored merely because the browser emitted another mouse event.

At stroke finish:
1. the real release endpoint is preserved;
2. recognition receives the pre-simplification geometry as a flat coordinate payload (long payloads use a transferable `Float64Array` when a Worker is available);
3. the persistent flat polyline is conservatively simplified with iterative Ramer–Douglas–Peucker (RDP);
4. exact visual bounds are recomputed;
5. the completed stroke ID is inserted into the spatial grid;
6. a dirty-triggered autosave is scheduled.

Recognition therefore sees the same effective geometry as before without building one main-thread `{x,y}` object per sample, while long-term drawing storage stays compact.

### `js/stroke-optimizer.js`

Pure utility module exposed as the classic global `StrokeOptimizer` and as CommonJS for Node tests. It provides both legacy point-object helpers and allocation-light flat-coordinate helpers for:
- point distance calculation;
- minimum-distance sample acceptance;
- iterative RDP polyline simplification.

### `js/stroke-store.js`

Owns stroke validation/normalization and bounds helpers. It understands:
- legacy top-level arrays containing `points: [{x,y}, ...]`;
- version-2 compact stroke records containing `coords: [x,y,...]` and `bounds`.

### `js/stroke-persistence.js`

Owns version-3 append-oriented browser persistence. The canonical `art-trainer-strokes` key becomes a small manifest after a successful migration, while immutable completed strokes live in fixed-size chunk keys. The manifest is written last as the commit point, so a partial append cannot make uncommitted tail records visible. Legacy/v2 data remains read-only until the first legitimate completed-history save, and migration never overwrites the only valid legacy copy until all v3 chunks are written and validated.

### `js/spatial-index.js`

Runtime-only uniform world-space spatial grid. Grid cells store stroke indices only; they never duplicate stroke geometry. It includes:
- append-only insertion;
- negative-coordinate support;
- oversized-stroke protection;
- growable `Uint32Array` epoch query marks plus reusable candidate/visible arrays;
- original-order restoration;
- dense-view fallback;
- global drawing bounds.

The index is never persisted and can be rebuilt from `strokes[]` at any time.

### `js/viewport-math.js`

Pure camera math used by the runtime and tests:
- world viewport bounds;
- committed-to-live preview matrix;
- cursor-anchored zoom math.

### `js/shape-classifier.js`

Pure geometric primitive classifier shared by worker and fallback runtimes. It uses closure, convex hull, minimum-area rectangle fill, edge structure, ellipse-fit metrics, and rejection gates to classify Triangle / Square / Circle.

### `js/recognizer.worker.js`

Worker-side flat-coordinate buffering, fast path, 700 ms multi-stroke debounce, clustering, and classification. Successful fast-path strokes return before entering the slow buffer, so the old lifetime-growing `consumedIds` Set is gone. If the browser blocks workers under `file://`, `main.js` uses an equivalent flat-payload main-thread fallback scheduled during idle time.

### `lib/pdollar.js`

Current remaining vendored library. The modern classifier is primarily geometric; `$P` remains because the classifier/runtime still uses its `Point` and recognizer structures.

## 4. Persistence

The lifetime counter key remains exactly:

```text
art-trainer-shape-counts
```

It is never merged into drawing storage and Clear Canvas does not remove it.

The canonical drawing key also remains:

```text
art-trainer-strokes
```

After a successful Phase 3 migration it contains a compact version-3 manifest, conceptually:

```json
{
  "version": 3,
  "format": "chunked",
  "strokeCount": 12345,
  "chunkCount": 49,
  "chunkSize": 256,
  "tailCount": 57
}
```

Completed stroke records live in internal keys such as:

```text
art-trainer-strokes:v3:chunk:0
art-trainer-strokes:v3:chunk:1
...
```

Historical chunks become immutable once full. A normal append rewrites only the current tail/new chunks and then commits the tiny manifest last. The loader obeys the manifest's committed `strokeCount`, so extra tail records left by an interrupted save are ignored.

Legacy v1 and compact v2 drawings still load. Opening them does not rewrite storage. On the first real completed-history save, v3 chunks are written and read-back validated before the legacy root is replaced by the v3 manifest. Quota failure leaves the old root untouched.

Autosave no longer uses a permanent two-minute polling interval. A completed stroke schedules:
- a short idle/debounce save; and
- a two-minute maximum dirty-age save for continuous sessions.

Only completed strokes are sealed into storage. `beforeunload` remains a best-effort synchronous flush. Clear removes all drawing chunks and writes an empty v3 manifest even after a quota warning, while leaving shape counts alone.

## 5. Drawing Data Flow

```text
Mouse / Space input
        ↓
screen → world coordinate
        ↓
flat-coordinate distance gate
   ┌────┴────┐
 rejected   accepted
              ↓
      append x,y numbers
              ↓
      update visual bounds
              ↓
       draw newest segment
```

At stroke finish:

```text
force release endpoint
        ↓
flat pre-RDP recognition payload
        ↓
Worker / fallback recognition
        ↓
flat-coordinate RDP simplification
        ↓
recompute visual bounds
        ↓
insert stroke ID into spatial grid
        ↓
future save/redraw/PNG use compact vector
```

## 6. Camera / Rendering Data Flow

Stable camera:

```text
new accepted point → paint only newest segment
```

Pan/zoom:

```text
camera input burst
      ↓
update live camera
      ↓
temporary CSS matrix on last exact bitmap
      ↓
bounded exact commit
      ↓
world viewport bounds
      ↓
spatial-grid query
      ↓
exact bbox filter + original-order render
      ↓
clear preview transform
      ↓
idle (no render RAF / no camera timer)
```

Startup, resize, and clear still perform one exact vector frame. Beginning a new stroke forces any pending camera preview into an exact committed state before incremental drawing starts.

## 7. Recognition Data Flow

Each finished sampled stroke gets an id, timing, capture scale, bbox, and one flat copy of the pre-RDP coordinates. Longer Worker payloads use a transferable `Float64Array`; tiny payloads stay as ordinary arrays to avoid transfer setup overhead.

Fast path:
- classify the finished stroke immediately;
- if recognized, increment its lifetime HUD count.

Slow path:
- unrecognized strokes enter the 700 ms buffer;
- nearby strokes are clustered;
- whole clusters and individual strokes are evaluated;
- recognized primitives update the HUD.

Shape counts persist immediately to `art-trainer-shape-counts`.

## 8. PNG Export

PNG export still renders from vector `strokes[]`, not from the visible cached viewport bitmap. Therefore export remains independent of:
- current pan position;
- current zoom;
- screen resolution;
- which parts of the drawing are visible.

The existing 10,000 × 10,000 output safety limit remains.

## 9. Tests

Primary recognizer regression gate:

```text
node tests/stress-cluster2.js
```

Additional recognition suites:

```text
node tests/stress-hud.js
node tests/stress-session.js
node tests/stress-accuracy.js
```

Point/render-data optimization coverage:

```text
node tests/stroke-optimization.js
node tests/main-runtime-smoke.js
```

The first suite verifies dense-event reduction, straight-line compression, sharp-corner retention, and Circle / Square / Triangle recognition after spatial filtering at multiple zoom scales.

## 10. Removed 3D Subsystem

The following runtime files were intentionally deleted:

```text
js/parametric.js
js/cubeData.js
lib/three.min.js
lib/OrbitControls.js
lib/GLTFLoader.js
```

The corresponding DOM, CSS, thumbnail generation, custom `.glb/.gltf` model loading, WebGL renderer, and Tab toggle were also removed.

This does **not** mean the art curriculum can no longer teach cubes, cylinders, perspective boxes, or 3D form concepts; those are still subjects the user can draw on the 2D canvas. It only means there is currently no interactive WebGL reference mode.

## 11. Current Scaling Boundary

The dominant remaining rendering cost is now legitimate work: when a very zoomed-out viewport contains a huge number of visible strokes, an exact vector frame still has to reconstruct those visible paths. Phase 3 deliberately does not add a second full-screen raster cache, unbounded tile cache, or persistent `Path2D` cache because those would trade substantial RAM for CPU without a proven need.

The main Canvas keeps native device-pixel density by default. Phase 3 requests an opaque 2D context, coalesces resize events, and avoids redundant backing-store reallocations, but it does not aggressively cap DPR because that would reduce resting-frame sharpness.

Live `backdrop-filter` blur is temporarily disabled while drawing or panning/camera-previewing and restored at rest.

## 12. Archived Snapshot

The old flattened `single_file_repo/art-trainer_20260807_174335.txt` snapshot contained the removed 3D implementation and was deleted to prevent it from being mistaken for current source. `single_file_repo/README.md` records that decision.

## Practice Telemetry (Phase 4)

The app now maintains a separate lifetime practice-statistics record in `art-trainer-practice-stats`.

Current factual telemetry:

- completed non-zero drawing strokes
- cumulative accepted drawing path distance

Distance is measured in input/CSS space before stroke simplification, so canvas zoom does not change the total. The HUD displays the canonical CSS-pixel total as cm/m/km using the CSS reference conversion. Clear Canvas never resets lifetime practice telemetry.

See `PRACTICE_TELEMETRY_ROADMAP.md` for the ordered future tracker list.
