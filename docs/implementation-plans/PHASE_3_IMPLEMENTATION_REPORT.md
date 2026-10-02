# Art Trainer — Phase 3 Implementation Report

Implemented 2026-09-07 from `ART_TRAINER_PHASE_3_IMPLEMENTATION_PLAN_REVISED.md`.

## Scope implemented

Phase 3 covers the six approved resource targets:

1. adaptive exact vector redraw scheduling during pan/zoom
2. lower-allocation recognition / stroke finalization
3. append-oriented autosave
4. long-session recognition/spatial-index RAM cleanup
5. low-risk high-DPI Canvas improvements
8. backdrop-blur cost during active interaction

Core drawing behavior, recognition categories/thresholds, PNG export, and the lifetime shape-count key were not intentionally changed.

## 1. Camera exact redraws

Phase 2's single-canvas compositor preview was retained; no second high-DPI snapshot Canvas was added.

Changes:
- `renderFullScene()` tracks its most recent cost and a small EMA.
- pan exact commits now back off from the old fixed ~33 ms cadence when exact renders are expensive.
- large screen-space pan displacement/exposed viewport area forces an earlier exact refresh so blank edges do not persist.
- wheel preview commits on idle, on an adaptive max age, or when the preview zoom ratio drifts too far from the committed bitmap.
- mouse-up, drawing-start synchronization, resize, and export correctness retain exact behavior.

No tile cache or persistent `Path2D` cache was shipped because the revised plan marked both as benchmark-gated RAM tradeoffs.

## 2. Recognition / stroke finalization

Changes:
- main-thread recognition messages no longer construct one `{x,y}` object per point.
- the Worker and fallback now accept flat coordinate payloads.
- short Worker payloads use a normal flat-array copy.
- longer payloads (>=256 coordinates) use one `Float64Array` copy and transfer its ArrayBuffer to the Worker.
- the classifier's cluster ensemble accepts either the new flat representation or legacy/test `.points` input.
- the lifetime-growing `consumedIds` Set was removed from both Worker and fallback. Successful fast-path strokes return before slow buffering, so it was redundant.
- redundant slow-buffer resets/timer state were simplified.

Recognition thresholds and geometry gates were not changed.

## 3. Autosave v3

A new `js/stroke-persistence.js` module owns browser drawing persistence.

The canonical key remains:

```text
art-trainer-strokes
```

In v3 it becomes a small manifest. Internal immutable/tail chunks use:

```text
art-trainer-strokes:v3:chunk:N
```

Default chunk size: 256 completed strokes.

Normal append behavior:
- rewrite only the active tail chunk and any new chunks
- write the tiny manifest last as the commit point
- never serialize the entire lifetime drawing for a one-stroke append

Crash/migration safety:
- loader trusts committed manifest `strokeCount` and ignores extra uncommitted tail records
- missing committed chunks are rejected rather than silently overwritten
- legacy v1/v2 data is not rewritten merely by opening the app
- first real migration writes and validates all v3 chunks before replacing the old root
- migration quota failure removes partial v3 chunks and leaves the old legacy/v2 root intact
- a manifest-write failure during an existing-v3 append leaves the previous manifest valid

Autosave scheduling is now dirty-triggered:
- ~10 second idle debounce after completed strokes
- 2 minute maximum dirty age during continuous work
- no permanent `setInterval` wakeup
- `beforeunload` remains best-effort

Clear removes v3 drawing chunks even after storage errors and never clears `art-trainer-shape-counts`.

## 4. Long-session RAM

Changes:
- removed lifetime `consumedIds` growth
- spatial query marks changed from a sparse/general JS Array to a growable `Uint32Array` epoch buffer
- marker capacity grows geometrically and resets to the small initial capacity on Clear/rebuild clear
- reusable candidate/visible scratch arrays remain
- no second full-screen render cache was introduced
- full-document autosave temporary allocations are gone for normal v3 appends

Benchmark-gated choices intentionally NOT adopted:
- permanent per-stroke `Float64Array` coordinates
- style interning
- per-stroke bounds arrays
- a different spatial-grid cell size

A local Node allocation experiment showed many short per-stroke typed arrays could cost more total memory once ArrayBuffer/object overhead was included, so permanent stroke coordinates remain packed normal JS arrays.

## 5. High-DPI Canvas

Changes:
- main Canvas requests `getContext('2d', { alpha: false })`; the app already paints an opaque background.
- resize events are coalesced through one RAF.
- backing width/height are assigned only when the actual pixel dimensions change.
- CSS-size-only changes still trigger the required exact redraw.

Not shipped:
- dynamic DPR switching during pan/zoom (would clear the backing bitmap and defeat compositor preview)
- aggressive permanent DPR cap (would visibly reduce final sharpness)
- `desynchronized: true` (no proven resource win across target browsers)

## 8. Backdrop blur

The idle glass appearance remains.

While drawing, panning, or camera preview is active:
- live backdrop blur is disabled on toolbar, Save, Clear, and HUD
- panel opacity becomes slightly stronger for readability

Blur is restored at rest. `backdrop-filter` itself is not animated.

## Benchmark gates

Representative local benchmark from `tests/phase3-performance.js`:

```text
Recognition message cloning
32 coords:    JS clone ~0.0033 ms, Float64 copy+transfer ~0.0048 ms
256 coords:   JS clone ~0.0095 ms, Float64 copy+transfer ~0.0060 ms
2048 coords:  JS clone ~0.0560 ms, Float64 copy+transfer ~0.0113 ms
20000 coords: JS clone ~0.8340 ms, Float64 copy+transfer ~0.218 ms
```

This supported the hybrid Worker boundary rather than transferring every tiny stroke.

Representative 50k-stroke grid benchmark:

```text
cell 512:  369 cells, 54,496 refs, query ~0.156 ms
cell 1024: 105 cells, 52,224 refs, query ~0.041 ms
cell 2048:  33 cells, 51,612 refs, query ~0.055 ms
```

The existing 1024 world-unit grid remained the best balance for this workload, so it was retained.

## Regression coverage added

New tests:
- `tests/stroke-persistence-v3.js`
- `tests/recognition-flat-payload.js`
- `tests/recognition-main-worker-boundary.js`
- `tests/phase3-performance.js`

Extended:
- `tests/main-runtime-smoke.js`
- `tests/spatial-index.js`

The persistence suite covers:
- v1 and v2 migration
- append-only tail writes
- manifest-last crash behavior
- missing chunk rejection
- quota-failed migration preserving legacy root
- failed manifest commit preserving prior v3 state
- clear cleanup including abandoned chunks

Recognition regression remains unchanged on the established deterministic gates, including the 13/13 cluster suite and the HUD corpus at 100% precision / 100% recall.

## Preserved lifetime counter key

Exactly unchanged:

```text
art-trainer-shape-counts
```

Phase 3 never renames, migrates, merges, or clears that key.
