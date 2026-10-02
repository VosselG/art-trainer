# Art Trainer — Phase 2 Implementation Report

**Date:** 2026-09-07  
**Scope:** camera redraw cost, viewport culling/spatial lookup, and long-session stroke-history RAM.

## Implemented

### 1. Pan / zoom redraw cost

- Added separate **live** and **committed** camera states.
- Pan/zoom input gets immediate feedback by temporarily compositor-transforming the last exact Canvas bitmap.
- Pan commits exact vectors at a bounded cadence rather than rebuilding on every mouse event.
- Wheel zoom uses a short idle debounce plus a maximum preview age.
- The preview path has no permanent RAF/timer; once interaction settles, it returns to an exact vector frame and becomes fully idle.
- A transparent fixed input surface remains stationary while the Canvas bitmap is temporarily transformed.
- Starting a stroke forces any pending preview to exact state before incremental painting.

### 2. Viewport culling / spatial lookup

- Added a runtime-only uniform world-space grid (`js/spatial-index.js`).
- Grid cells store only integer stroke indices, never coordinate data.
- Every completed stroke has visual bounds including brush radius.
- Exact redraws query the current padded world viewport and reconstruct only intersecting candidate strokes.
- Query deduplication reuses epoch marks/scratch arrays to avoid a fresh `Set` per frame.
- Candidate IDs are restored to original stroke order before painting.
- Extremely large strokes use an `oversized` fallback rather than being copied into unbounded cell counts.
- Dense/very-zoomed-out queries can fall back to ordered linear rendering when indexing would cost more.
- The grid is not persisted and can be rebuilt from the authoritative stroke list.

### 3. Long-session history RAM

Permanent drawing history changed from:

```js
points: [{x, y}, {x, y}, ...]
```

to:

```js
coords: [x0, y0, x1, y1, ...]
```

This removes one long-lived JavaScript object per logical point while retaining double precision.

Recognition behavior is preserved: temporary `{x,y}` point objects are created only at the recognition boundary from the pre-RDP geometry. The stored/display stroke is simplified afterward as before.

## Persistence / migration

The browser keys remain exactly:

```text
art-trainer-strokes
art-trainer-shape-counts
```

`art-trainer-shape-counts` was not renamed, migrated, reset, or incorporated into the new drawing-storage format.

`art-trainer-strokes` now saves a versioned v2 object with flat coordinates and bounds. The loader accepts both:

- legacy top-level stroke arrays containing `points: [{x,y}]`;
- v2 `{version:2, strokes:[...]}` data.

Legacy drawings migrate in memory on load. Merely opening the app does **not** rewrite the old localStorage value; it becomes v2 on the next legitimate drawing save.

Malformed individual strokes are skipped while valid history remains usable. Unsupported/corrupt top-level data is not overwritten just because loading failed.

## Synthetic spatial-index measurements

Tests used the same visible region while adding large amounts of distant geometry.

With the chosen **1024 world-unit** cell size:

| Scene | Total strokes | Visible/candidate region | Average index query |
|---|---:|---:|---:|
| Sparse | 50,000 | 500 candidates | ~0.05 ms |
| Sparse | 100,000 | 1,000 candidates | ~0.14 ms |

The exact timings are machine/JIT dependent; the important scaling result is that the query candidate count stays tied to the local viewport rather than total lifetime strokes.

512 / 1024 / 2048-unit cells were also compared. 1024 was retained as the conservative balanced default: fewer cell structures than 512 without the larger unrelated-candidate regions of 2048.

## Approximate history-memory sanity check

A Node/V8 synthetic allocation test with **1,000,000 logical points** measured:

| Representation | Approx. heap delta | JSON length |
|---|---:|---:|
| legacy `{x,y}` objects | ~78.6 MB | ~19.9 MB |
| flat numeric arrays | ~16.1 MB | ~10.4 MB |

These figures are **not Firefox memory guarantees**; browser engines differ. They confirm the intended structural win: permanent per-point objects are gone.

## Regression / correctness gates passed

- `tests/main-runtime-smoke.js`
  - legacy drawing load/migration
  - shape-count preservation
  - flat storage
  - v2 save
  - pan preview → exact commit
  - wheel preview/debounce → exact commit
  - draw-after-preview synchronization
  - clear/save behavior
  - idle RAF state
- `tests/stroke-storage-v2.js`
- `tests/spatial-index.js`
- `tests/viewport-math.js`
- `tests/camera-preview.js`
- `tests/phase2-performance.js`
- `tests/stroke-optimization.js`
- existing recognition/stress suite, including:
  - clustering regression: **13/13**
  - HUD corpus: **100% precision / 100% recall** on the shipped deterministic corpus
  - realistic-session tests

## Deliberately not changed

- lifetime stroke-distance HUD (future phase)
- recognition thresholds/logic
- worker debounce/clustering policy
- high-DPI canvas policy
- autosave cadence
- PNG dimension safety limit
- `$P` removal
- undo/redo or eraser
- 3D (remains absent)
