# Art Trainer — Phase 2 Performance / Scaling Implementation Plan

**Status:** Approved and implemented — retained as the Phase 2 design/verification record.

**Target build:** the current `art-trainer-2d-optimized` version.

**Scope of this phase:** only the next three resource issues:

1. Full-scene redraw cost during pan / zoom.
2. Lack of viewport culling / spatial lookup.
3. Long-session RAM growth from the permanent stroke history.

This plan is intentionally conservative. The goal is to make the 2D trainer scale to very large practice sessions without changing what drawing feels like, without touching the shape-count storage key, and without reintroducing idle CPU/GPU work.

---

# 1. Current state and constraints

The previous phase already achieved the most important baseline:

- 3D mode and its WebGL stack are gone.
- The app is event-driven.
- Idle CPU/GPU can fall to essentially zero.
- Active drawing paints only the newest segment instead of rebuilding the entire drawing every pointer event.
- Stroke sampling and conservative post-stroke RDP simplification already reduce point count.
- Shape recognition remains isolated and has regression coverage.

The remaining scaling problem is now concentrated in **camera movement and accumulated history**.

At present, every exact camera redraw still behaves conceptually like this:

```text
pan / zoom / resize
        ↓
clear viewport
        ↓
iterate every stored stroke
        ↓
iterate every point in every stroke
        ↓
rebuild all paths
        ↓
paint entire scene
```

That means the cost of moving the camera is tied to **everything ever drawn**, not what is actually visible.

The current permanent stroke representation also stores each point as an object:

```js
{ x: number, y: number }
```

Even after point-count reduction, a large number of tiny JavaScript objects adds substantial heap overhead and garbage-collector pressure.

---

# 2. Hard requirements for this phase

The implementation must preserve all of the following.

## 2.1 User-visible behavior

- Left mouse drawing behaves the same.
- Middle mouse panning behaves the same.
- Mouse-wheel zoom remains anchored under the cursor.
- Space drawing remains unchanged.
- Brush width behavior remains unchanged.
- Existing visual stroke quality is preserved.
- Existing PNG export behavior is preserved.
- Clear continues to clear the drawing only.
- No new UI is required in this phase.

## 2.2 Existing data

The shape counter key must remain **exactly**:

```text
art-trainer-shape-counts
```

This phase must never clear, rename, migrate, rewrite, or reset that key except through the existing recognition increments.

Existing saved drawings under:

```text
art-trainer-strokes
```

must remain loadable.

If the stroke storage format changes, migration must happen automatically and safely.

## 2.3 Recognition

This phase must not change the classification rules.

The recognition engine should continue receiving the same effective point geometry it receives today.

All existing recognition regression tests must continue to pass.

## 2.4 Runtime behavior

- No permanent `requestAnimationFrame` loop.
- No new idle polling loop.
- No always-running animation.
- No permanent hidden high-resolution canvas cache unless benchmarks prove it is necessary.
- Idle CPU/GPU must remain effectively zero.
- `file://` usage must continue to work with the current fallback behavior.

## 2.5 Scope boundaries

Do **not** implement yet:

- lifetime stroke-distance HUD,
- undo/redo,
- eraser,
- 3D,
- brush-engine redesign,
- shape-recognition redesign,
- IndexedDB migration,
- tiled persistent raster storage,
- cloud storage,
- multi-resolution drawing caches.

Those can be separate phases.

---

# 3. Summary of the target architecture

The safest target is a four-part architecture:

```text
                           ┌──────────────────────────┐
                           │  Compact vector strokes  │
                           │  (source of truth)       │
                           └────────────┬─────────────┘
                                        │
                       bounds + stroke id│
                                        ▼
                           ┌──────────────────────────┐
                           │ World-space spatial grid │
                           │ (runtime only)           │
                           └────────────┬─────────────┘
                                        │
                             viewport query
                                        ▼
                           ┌──────────────────────────┐
                           │ Visible ordered strokes  │
                           └────────────┬─────────────┘
                                        │
                              exact redraw only
                                        ▼
                           ┌──────────────────────────┐
                           │ Canvas 2D viewport       │
                           └──────────────────────────┘
```

Camera interaction then gets an additional fast preview path:

```text
camera input
    │
    ├── immediate visual feedback → transform last exact canvas frame
    │
    └── less-frequent exact commit → spatial query → visible vectors → redraw
```

This separates three concerns cleanly:

- **Storage:** compact representation of all strokes.
- **Visibility:** cheaply find only strokes that could appear on screen.
- **Interaction:** avoid rebuilding even the visible vector scene for every tiny camera event.

---

# 4. Recommended implementation order

The work should be done in this order because each step provides infrastructure needed by the next one:

1. Add performance / correctness baselines.
2. Introduce a compact canonical stroke representation.
3. Add per-stroke visual bounds.
4. Add the world-space spatial index.
5. Route exact redraws through viewport culling.
6. Add the pan/zoom camera-preview fast path.
7. Integrate save/load/export/clear/resize edge cases.
8. Run correctness and performance gates.
9. Only keep optimizations that measurably help.

Do not begin with a raster tile cache or Path2D cache. Those duplicate geometry or pixels in memory and work against item #3 unless profiling later proves they are necessary.

---

# 5. Phase A — baseline and instrumentation

Before changing representation or rendering, establish numbers from the current build.

Instrumentation should exist in tests/dev code only and should not add a visible production HUD.

## 5.1 Metrics to capture

For a full exact redraw, record:

- total stored stroke count,
- total stored point count,
- total scene redraw time,
- time spent scanning strokes,
- time spent building paths,
- number of strokes actually intersecting the viewport,
- current zoom,
- current viewport world size.

For camera interaction, record:

- number of pointer/wheel input events,
- number of exact redraws,
- redraws per second,
- average exact redraw time,
- p95 exact redraw time,
- longest exact redraw.

For storage, record:

- strokes,
- logical points,
- serialized JSON length,
- approximate coordinate payload bytes,
- browser heap measurements when available manually.

## 5.2 Synthetic benchmark scenes

Create deterministic test scenes with at least:

### Scene A — small

- 500 strokes.
- 20–50 points each.
- Most visible.

### Scene B — large / sparse

- 50,000 strokes total.
- Roughly 500 visible from the current camera.
- Remaining strokes distributed far outside the viewport.

### Scene C — very large / sparse

- 100,000 strokes total.
- Roughly 1,000 visible.

### Scene D — zoomed far out

- 50,000 strokes.
- A large fraction of them visible simultaneously.

### Scene E — long individual strokes

- A smaller number of strokes whose bounds cross many spatial cells.

This matters because optimizations that are excellent for sparse views can become slower when almost the entire drawing is visible.

## 5.3 Baseline acceptance rule

The implementation must not be judged only on a tiny drawing.

The key scaling test is:

> Adding tens of thousands of **off-screen** strokes should have very little effect on pan/zoom cost when the same visible content remains on screen.

---

# 6. Phase B — compact permanent stroke representation

This addresses resource issue #3 first because it also gives culling a cleaner data model.

## 6.1 Current problem

The current persistent geometry resembles:

```js
points: [
  { x: 12.4, y: 91.2 },
  { x: 12.9, y: 91.6 },
  { x: 13.5, y: 92.1 }
]
```

Each logical point therefore requires:

- an array slot,
- a point object,
- object/property metadata,
- two numeric fields.

The exact memory overhead depends on Firefox internals, but it is substantially more than the raw 16 bytes needed for two 64-bit coordinates.

## 6.2 Recommended representation for this phase

Use **one flat dense numeric array per stroke**:

```js
coords: [
  x0, y0,
  x1, y1,
  x2, y2,
  ...
]
```

Example runtime stroke:

```js
{
  width: 5,
  color: '#f4f4f4',
  coords: [12.4, 91.2, 12.9, 91.6, 13.5, 92.1],
  minX: 9.9,
  minY: 88.7,
  maxX: 16.0,
  maxY: 94.6
}
```

### Why flat arrays instead of point objects

- Removes one JavaScript object per point.
- Removes `x` / `y` property lookup during rendering.
- Dense numeric arrays are friendly to JavaScript engines.
- JSON serialization remains straightforward.
- Full double precision is retained.
- No conversion step is required just to save to localStorage.
- Existing code can iterate coordinates with `i += 2`.

## 6.3 Why not force `Float32Array` yet

A `Float32Array` can reduce raw coordinate payload to 8 bytes per point, but it adds two concerns:

1. Infinite-canvas coordinates can become very large; 32-bit floating-point precision degrades as magnitude grows.
2. `localStorage` is JSON/string based, so typed arrays need a custom serialized representation anyway.

The safer first step is the large win from removing point objects while keeping normal JavaScript double precision.

If memory remains a problem after this phase, a later benchmark can compare:

- flat JavaScript numeric arrays,
- `Float64Array`,
- stroke-local-origin `Float32Array` offsets.

Do not introduce that complexity before measuring the simpler win.

## 6.4 Active stroke representation

Prefer using the same flat coordinate layout during capture:

```js
currentStroke.coords.push(x, y);
```

This avoids creating point objects even temporarily for the permanent drawing path.

The active stroke should still keep its current visual bounds updated incrementally.

## 6.5 Recognition compatibility

Recognition currently expects point objects.

Do **not** rewrite the classifier in this phase.

At stroke completion:

1. Keep the current flat coordinate data intact.
2. Build the temporary recognition payload from it:

```text
flat coords
    ↓ temporary conversion
[{x,y}, {x,y}, ...]
    ↓
recognition worker/fallback
```

3. Send recognition the same pre-simplification geometry it gets today.
4. Simplify the persistent flat vector afterward, as today.

This means the extra point objects exist only briefly for recognition instead of for the entire lifetime of the drawing.

## 6.6 Stroke optimizer changes

`stroke-optimizer.js` should gain flat-coordinate equivalents for:

- squared distance,
- minimum-distance sampling,
- RDP simplification,
- point-to-segment distance.

Do not repeatedly convert flat coordinates back into point objects just to run RDP; that would reintroduce allocation and garbage-collection pressure.

The current conservative thresholds must remain unchanged unless a regression test proves a change is required.

## 6.7 Storage format versioning

The current `art-trainer-strokes` value is a legacy array of stroke objects containing `{x,y}` points.

The new loader should understand both formats.

Recommended version-2 format:

```json
{
  "version": 2,
  "strokes": [
    {
      "width": 5,
      "color": "#f4f4f4",
      "coords": [12.4, 91.2, 12.9, 91.6],
      "bounds": [9.9, 88.7, 16.0, 94.6]
    }
  ]
}
```

The actual property names can remain readable; micro-optimizing key names is not worth making the format obscure unless storage-size profiling later shows a real need.

## 6.8 Legacy migration

On startup:

```text
read art-trainer-strokes
        ↓
parse JSON
        ↓
┌──────────────────────┐
│ legacy top-level arr?│── yes → convert points to flat coords + compute bounds
└──────────────────────┘
        │ no
        ▼
┌──────────────────────┐
│ version === 2 ?      │── yes → validate + load
└──────────────────────┘
        │ no
        ▼
report unsupported/corrupt data without overwriting it
```

Important rule:

> Never overwrite the user's existing localStorage value merely because parsing or migration failed.

Only a valid in-memory drawing may later be saved as version 2.

## 6.9 Migration safety

Validate every loaded stroke:

- width finite and positive,
- color string valid enough to pass through existing behavior,
- coordinate array has an even length,
- at least two logical points for drawable strokes,
- every coordinate finite,
- bounds finite,
- malformed strokes skipped or handled explicitly rather than poisoning the renderer.

If stored bounds are absent or invalid, recompute them from coordinates.

## 6.10 Do not touch lifetime shape counts

Again, the implementation must leave:

```text
art-trainer-shape-counts
```

alone.

Stroke format migration has nothing to do with the triangle/square/circle lifetime counters.

---

# 7. Phase C — per-stroke visual bounds

Viewport culling requires cheap world-space bounds.

## 7.1 Bounds definition

Store **visual bounds**, not merely centerline bounds.

For a stroke with centerline extrema:

```text
centerMinX
centerMinY
centerMaxX
centerMaxY
```

and brush width `w`, use:

```text
minX = centerMinX - w / 2
minY = centerMinY - w / 2
maxX = centerMaxX + w / 2
maxY = centerMaxY + w / 2
```

This protects thick strokes and round line caps from disappearing at viewport edges.

## 7.2 Bounds during drawing

Update centerline extrema incrementally as each accepted point arrives.

This is O(1) per accepted point.

At stroke completion, finalize the visual bounds using the stroke width.

## 7.3 Bounds and simplification

RDP simplification removes points; it does not introduce points outside the original path extrema.

Therefore bounds computed from the accepted pre-RDP stroke are conservative and safe.

A slightly oversized bbox is acceptable.

An undersized bbox is not.

## 7.4 Viewport bounds

For current camera state:

```text
worldLeft   = (0 - cameraX) / scale
worldTop    = (0 - cameraY) / scale
worldRight  = (viewportWidth  - cameraX) / scale
worldBottom = (viewportHeight - cameraY) / scale
```

Normalize if necessary.

Expand the query viewport by a tiny antialias safety margin, e.g. a couple CSS pixels converted to world units.

This prevents edge flicker caused by antialiased pixels just outside an exact mathematical bbox.

---

# 8. Phase D — world-space spatial index

A bbox check alone is not enough for huge drawings if the renderer still scans every stroke to perform the bbox check.

The goal is:

```text
current cost:
O(all strokes)

large sparse drawing target:
O(relevant spatial cells + candidate strokes)
```

## 8.1 Recommended structure: uniform spatial grid

Use a lightweight world-space grid / spatial hash.

Conceptually:

```text
world
┌─────┬─────┬─────┬─────┐
│     │  8  │8,14 │ 14  │
├─────┼─────┼─────┼─────┤
│  3  │3,8  │  8  │     │
├─────┼─────┼─────┼─────┤
│     │     │ 21  │ 21  │
└─────┴─────┴─────┴─────┘
```

Cells hold **stroke IDs/indices only**.

They must never duplicate stroke point data.

## 8.2 Why a grid instead of an R-tree initially

A uniform grid is preferable here because:

- strokes are append-heavy,
- deletion is currently only “clear everything,”
- world coordinates are simple 2D numbers,
- no third-party dependency is needed,
- it is easy to test,
- it works offline,
- it is easy to rebuild from persisted strokes,
- implementation complexity is much lower than an R-tree.

If real drawings later reveal pathological distributions, an R-tree can be considered separately.

## 8.3 Cell size

Do not hard-code a size solely from intuition without benchmarking.

Initial candidates to benchmark:

- 512 world units,
- 1024 world units,
- 2048 world units.

A likely starting default is around **1024 world units** at the app's scale-1 coordinate system.

Trade-off:

```text
smaller cells
  + fewer unrelated candidates
  - more cell references per long stroke
  - more cells to query while zoomed out

larger cells
  + smaller index / fewer cell lookups
  - more unrelated strokes per cell
```

Choose the winner from the synthetic scenes and at least one real saved drawing.

## 8.4 Memory-efficient cell storage

Avoid a `Set` object for every cell if simple append-only arrays work.

Recommended shape:

```text
Map<cellX, Map<cellY, number[]>>
```

Each numeric array contains stroke indices in insertion order.

Benefits:

- no string key construction for every query,
- no duplicated point data,
- append-only writes are simple,
- the index can be discarded/rebuilt at any time.

## 8.5 Index insertion

When a completed stroke is finalized:

1. Calculate its visual bbox.
2. Find the min/max cell coordinates overlapped by that bbox.
3. Append the stroke index to each overlapped cell.

The active stroke should not need to be indexed while it is being drawn.

It can be rendered separately if an exact redraw occurs mid-stroke.

## 8.6 Giant-stroke guard

A very long diagonal or huge stroke might overlap hundreds or thousands of cells.

Do not insert one stroke ID into an unbounded number of grid cells.

Set a threshold such as a benchmark-derived maximum cell span/count.

If a stroke exceeds it:

```text
normal stroke → grid cells
very large stroke → oversizedStrokes[]
```

Every viewport query additionally bbox-tests the relatively small `oversizedStrokes` list.

This prevents pathological index memory growth.

## 8.7 Query process

Exact redraw query:

1. Calculate padded world viewport bounds.
2. Calculate overlapped grid-cell range.
3. Gather candidate stroke IDs from occupied cells.
4. Add oversized-stroke candidates.
5. Deduplicate IDs.
6. Perform exact bbox intersection test.
7. Preserve original painting order.
8. Render only survivors.

## 8.8 Deduplication without garbage churn

One stroke can overlap several queried cells.

Avoid creating thousands of temporary objects every frame.

Recommended approach:

- Keep a reusable numeric `queryMarks` array parallel to `strokes`.
- Keep a monotonically increasing `queryEpoch` integer.
- When ID `i` is encountered:

```text
if queryMarks[i] !== queryEpoch:
    queryMarks[i] = queryEpoch
    candidates.push(i)
```

This avoids allocating a fresh `Set` for every redraw.

Handle epoch rollover by clearing marks and restarting at 1.

## 8.9 Preserve drawing order

The spatial index will return strokes grouped by cells, not necessarily by original paint order.

Painting order matters if colors overlap.

Candidate indices must therefore be rendered in ascending stroke order.

Initial implementation can numeric-sort the visible candidate indices.

Then benchmark.

If sorting becomes a measurable bottleneck, optimize later; do not build a complicated multi-list merge preemptively.

## 8.10 Dense-view fallback

Spatial indexing is most valuable when the viewport contains a small fraction of the total drawing.

When zoomed very far out, almost everything may be visible.

In that case:

- querying many grid cells,
- deduplicating,
- sorting candidates

can cost more than a simple linear render.

Add a fallback gate.

Examples of signals:

- queried grid-cell area exceeds a threshold,
- candidate count becomes a large fraction of all strokes,
- viewport overlaps nearly all global drawing bounds.

Then use the simple ordered stroke array with bbox checks or, if essentially all content is visible, render directly in stored order.

The optimization must become **adaptive**, not dogmatic.

## 8.11 Global drawing bounds

Maintain global drawing bounds as strokes are appended.

They are useful for:

- dense-view fallback decisions,
- fast PNG export bounds,
- determining whether the viewport intersects any drawing at all.

Clear resets these bounds.

Legacy load rebuilds them once.

---

# 9. Phase E — exact redraw becomes viewport-aware

After the spatial index is trustworthy, change the full-scene render path.

Current:

```js
for (const stroke of strokes) {
  drawStrokePath(ctx, stroke);
}
```

Target conceptually:

```text
visible = spatialIndex.query(currentViewport)

for strokeId in visible in original order:
    draw packed stroke

if active stroke exists and intersects viewport:
    draw active stroke
```

## 9.1 Render directly from flat coordinates

Path reconstruction should use:

```text
coords[0], coords[1]
coords[2], coords[3]
...
```

No `{x,y}` object creation during rendering.

## 9.2 Do not add persistent Path2D for every stroke yet

`Path2D` caching could reduce JavaScript path-building work, but it duplicates geometry in browser-managed memory.

Because this phase explicitly targets RAM as item #3, do not immediately create one Path2D for every historical stroke.

Only revisit Path2D if, after culling and compact storage, profiling proves that visible-path reconstruction is still the dominant camera cost.

If later needed, use a bounded LRU cache rather than unbounded per-stroke caching.

## 9.3 Empty-view fast path

If the viewport intersects no occupied spatial cells and no oversized strokes:

- clear/fill background,
- skip all path work.

This makes navigation through empty infinite space essentially constant cost.

---

# 10. Phase F — reduce full vector redraw frequency during pan / zoom

Viewport culling fixes the **amount of work per redraw**.

This section addresses resource issue #1 directly: the app still does not need to perform an exact vector reconstruction for every tiny camera input event.

## 10.1 Principle

Keep two camera states:

```text
committedCamera = camera used by the last exact canvas redraw
liveCamera      = camera requested by current user input
```

Between exact commits, use the already-rendered canvas bitmap as a temporary visual preview.

Do not create a permanent second high-resolution canvas.

## 10.2 CSS transform preview

The last exact canvas frame can be visually transformed with a CSS matrix.

For:

```text
committed scale = s0
committed camera = (cx0, cy0)

live scale = s1
live camera = (cx1, cy1)
```

let:

```text
r = s1 / s0
```

Then the old screen image can be mapped approximately to the live camera with:

```text
screenLive = r * screenCommitted + translation
```

where:

```text
tx = cx1 - r * cx0
ty = cy1 - r * cy0
```

Use that only as temporary interaction feedback.

The exact vector scene remains the source of truth.

## 10.3 Why this helps

Pointer and wheel input can arrive faster than useful exact redraws.

Without the preview path:

```text
100 camera updates
→ up to ~display-refresh-rate exact vector redraws
```

With the preview path:

```text
100 camera updates
→ lightweight compositor transforms
→ far fewer exact cull-based vector commits
```

The user still sees immediate movement.

## 10.4 Stable input surface

Transforming the visible canvas can move its browser hit-test box.

Do not depend on the transformed canvas itself as the only input surface.

Recommended DOM arrangement:

```text
canvas viewport / input surface   ← fixed to the window
    └── drawing canvas            ← may receive temporary CSS transform

HUD / controls                    ← higher z-index
```

The input surface should be visually empty and cheap; it is not another drawing canvas.

This prevents pan/zoom input from disappearing when the rendered bitmap is temporarily translated or scaled.

## 10.5 Pan behavior

During middle-button drag:

1. Update `liveCamera` from pointer delta.
2. Coalesce style updates with one RAF if needed.
3. Apply temporary CSS translation/scale from committed → live state.
4. Do **not** exact-redraw on every mousemove.
5. Commit an exact viewport-cull redraw at a bounded interval while dragging so newly exposed content appears.
6. Commit immediately on mouseup.

Suggested starting exact-commit cadence for profiling:

```text
~30 Hz while actively panning
```

This is not a sacred value.

Benchmark 30 vs 60 Hz after culling.

If exact redraws are extremely cheap, 60 Hz may be fine.

If they are expensive, the temporary transform preserves pointer responsiveness while 30 Hz substantially reduces CPU.

## 10.6 Newly exposed edges during pan

A transformed old bitmap cannot contain strokes that were completely outside the previous rendered viewport.

Therefore do not postpone exact redraw until the entire pan gesture ends.

Use at least one of these triggers:

- elapsed commit interval,
- pan displacement exceeds a fraction of viewport size,
- transformed blank edge exceeds a threshold.

This keeps the preview visually complete without rebuilding continuously.

## 10.7 Wheel zoom behavior

Wheel zoom often arrives as a burst.

For every wheel event:

1. Update the live camera using the existing cursor-anchor math.
2. Apply CSS preview transform immediately.
3. Reset a short exact-redraw debounce.

Then exact redraw:

- shortly after wheel input becomes idle, **and**
- periodically during a long continuous zoom burst so the preview does not remain blurry indefinitely.

Suggested values to test:

```text
idle debounce: 50–80 ms
maximum continuous preview age: 120–200 ms
```

Final values should come from actual feel/performance tests.

## 10.8 Image softness during temporary zoom

Scaling the previous bitmap during zoom can briefly look softer/pixelated when zooming in.

That is acceptable only as a transient interaction preview.

As soon as the exact commit occurs, the canvas is repainted from vectors at the new transform and becomes crisp again.

No rasterized preview is ever persisted as drawing data.

## 10.9 Exact commit sequence

When committing:

1. Cancel/ignore stale preview callbacks.
2. Set canvas CSS transform back to identity.
3. Copy live camera state into committed camera state.
4. Query the spatial index using the committed viewport.
5. Render the exact vector scene.
6. Mark the canvas view valid.

Perform the style reset and canvas repaint in one JS task/animation frame to avoid visible flashes between states.

## 10.10 Drawing immediately after a camera preview

Before beginning a new stroke, force the camera into a committed exact state if a preview transform is still active.

Otherwise incremental drawing coordinates could be painted into a bitmap that is also being transformed, causing position errors.

Rule:

```text
beginStroke()
    ↓
preview active?
    yes → exact commit first
    no  → continue normally
```

## 10.11 Resize

Resize invalidates both:

- the physical canvas backing store,
- any temporary camera preview.

On resize:

- cancel preview/debounce state,
- resize backing store,
- sync committed camera to live camera,
- perform one exact cull-based redraw.

## 10.12 Clear

Clear must:

- cancel camera preview state,
- clear strokes,
- clear spatial index,
- reset global bounds,
- reset query marks,
- exact repaint background once,
- save as it does now.

## 10.13 Idle guarantee

The camera-preview system must not add a permanent RAF.

RAFs/timeouts exist only while:

- pan/zoom input is active,
- an exact commit is pending.

After interaction settles, there should be no render callback continuing to run.

---

# 11. Interaction between culling and camera preview

These two optimizations solve different halves of the problem.

## Without culling

Fewer redraws help, but each commit still scans the entire lifetime drawing.

## Without preview throttling

Culling makes each redraw cheaper, but a high-refresh mouse/display can still trigger many exact rebuilds per second.

## Together

```text
camera event burst
      ↓
cheap visual preview
      ↓
controlled exact commits
      ↓
world-space viewport query
      ↓
only visible strokes
      ↓
flat-coordinate path reconstruction
```

That is the desired scaling model.

---

# 12. RAM-specific rules for the spatial renderer

Because item #3 is part of this same phase, rendering optimizations must not secretly spend huge amounts of extra memory.

## 12.1 Do not duplicate geometry

The spatial index stores only stroke IDs.

Never copy point arrays into grid cells.

## 12.2 Do not keep an unbounded raster tile cache

A tile cache can make navigation extremely fast, but high-DPI raster tiles can consume large amounts of RAM/VRAM.

Not appropriate for this phase unless all simpler work fails benchmarks.

## 12.3 Do not keep unbounded per-stroke Path2D objects

Same reason: duplicated geometry.

## 12.4 Reuse scratch arrays where practical

Examples:

- `candidates`,
- `visibleIds`,
- query marks.

Use `.length = 0` and reuse capacity rather than allocating fresh arrays for every frame when safe.

## 12.5 Keep the spatial index reconstructible

The index is a runtime acceleration structure, not authoritative data.

It should be possible to throw it away and rebuild it from `strokes` at any time.

Do not persist it to localStorage.

---

# 13. Saving and loading integration

## 13.1 Save cadence

Keep the existing two-minute changed-only autosave behavior for this phase.

Do not redesign persistence scheduling yet.

## 13.2 Version-2 save

On a successful save, serialize the compact flat-coordinate representation.

This should generally produce less JSON than repeated `{x:...,y:...}` objects.

## 13.3 Save failure

Retain existing quota handling.

Do not clear in-memory data because a save failed.

Do not overwrite with an empty drawing after a serialization exception.

## 13.4 Existing v1 drawing

A valid v1 drawing should:

1. load,
2. migrate in memory,
3. render identically,
4. enter the spatial index,
5. save as v2 only at the next legitimate save.

Do not rewrite storage merely on page load if there are no user changes unless there is a strong migration reason.

This minimizes unnecessary writes.

## 13.5 Before-unload behavior

If an active stroke exists when unloading, preserve the same practical behavior as today.

Do not accidentally lose the in-progress stroke just because the index only contains completed strokes.

The serializer should read the authoritative `strokes` array, not the spatial index.

---

# 14. PNG export integration

PNG export must continue to use all strokes, not only visible strokes.

## 14.1 Bounds optimization

Because every stroke now has bounds and global drawing bounds are maintained, PNG export no longer needs to rescan every point solely to discover min/max extents.

Use global drawing bounds for export dimensions.

Then draw all strokes into the export canvas.

This is a safe secondary gain from infrastructure already needed for culling.

## 14.2 Export rendering

Update `drawStrokePath` / export helper to understand flat coords directly.

Do not convert entire drawing back to point objects for export.

## 14.3 Existing safety limit

Keep the current maximum export dimension behavior unless explicitly changed in a later phase.

---

# 15. Recognition integration

Recognition is deliberately not spatially indexed because it operates on new stroke payloads, not historical scene rendering.

Required behavior:

```text
new flat current stroke
        ↓
copy to temporary recognition object points
        ↓
recognition engine

same flat stroke
        ↓
RDP persistent simplification
        ↓
final bounds/index insertion
```

No change to:

- classifier thresholds,
- clustering policy,
- debounce,
- worker messages except representation conversion at the boundary if needed,
- shape-count key.

---

# 16. Detailed edge cases to cover

## 16.1 Negative world coordinates

Grid math must use `Math.floor`, not truncation toward zero.

For example:

```text
-1 / 1024 should belong to cell -1, not cell 0.
```

## 16.2 Thick stroke barely outside the viewport

Its centerline may be outside while its brush radius is visible.

Visual bbox expansion must keep it rendered.

## 16.3 Round line caps at the edge

Same requirement.

## 16.4 Stroke exactly on a cell boundary

No missing cell coverage due to inclusive/exclusive mistakes.

## 16.5 Huge single stroke

Must not create an enormous number of cell references.

Use oversized-stroke fallback.

## 16.6 Zoom extremely far out

Do not iterate millions of empty cell coordinates.

Trigger dense/full-scan fallback once grid query span becomes unreasonable.

## 16.7 Zoom extremely far in

Viewport can be smaller than one grid cell.

Still bbox-test candidates so the whole cell does not blindly render.

## 16.8 Rapid wheel direction changes

Preview transform and exact camera state must not drift apart.

## 16.9 Pan then immediately zoom

Both must use the same live/committed camera model.

## 16.10 Zoom then immediately draw

Force exact camera commit before starting incremental stroke painting.

## 16.11 Resize during pan

Cancel preview, synchronize, resize, exact redraw once.

## 16.12 Clear during pending redraw

Old scheduled callbacks must not resurrect cleared strokes.

Use generation/token checks or cancel pending frame/timeout handles.

## 16.13 Legacy stored drawing with malformed stroke

One bad stroke should not wipe all valid history.

Validation strategy should be explicit.

## 16.14 Very short stroke / dot-like gesture

Flat representation and simplifier must preserve existing behavior.

## 16.15 Drawing order across multiple spatial cells

Overlapping colors must render in original sequence.

## 16.16 Browser refresh after migration

The v2 format must reload identically.

## 16.17 `file://`

No module/import requirement that would break double-click usage.

---

# 17. Tests to add

Add focused tests rather than relying only on manual feel.

## 17.1 `tests/stroke-storage-v2.js`

Test:

- v1 → v2 runtime migration,
- v2 parse,
- coordinate fidelity,
- even coordinate lengths,
- malformed values,
- bounds recomputation,
- serialization/reload round trip,
- very large and negative coordinates.

## 17.2 `tests/spatial-index.js`

Test:

- insertion,
- negative cells,
- boundary cells,
- visible query,
- off-screen exclusion,
- thick-stroke bbox behavior,
- duplicate candidate removal,
- original order,
- oversized-stroke fallback,
- clear/rebuild,
- dense-query fallback.

## 17.3 `tests/viewport-math.js`

Test camera-to-world bounds for:

- scale 1,
- zoom in,
- zoom out,
- positive camera translation,
- negative camera translation,
- cursor-anchored zoom.

## 17.4 `tests/camera-preview.js`

At logic level, verify:

- committed/live camera transform math,
- repeated pan deltas,
- repeated zooms,
- alternating pan/zoom,
- commit resets transform to identity,
- stale debounce cannot commit an old camera state.

## 17.5 Runtime smoke test additions

Verify:

- existing saved v1 drawing appears,
- pan still works,
- zoom still anchors correctly,
- preview eventually becomes exact,
- immediate drawing after zoom lands in the right position,
- clear works,
- PNG export works,
- counters persist.

## 17.6 Existing regression suite

Re-run all existing tests, especially:

- cluster regression,
- HUD accuracy corpus,
- stroke optimization,
- runtime smoke.

Any recognition regression is a blocker.

---

# 18. Performance test matrix

Measure before and after using the same deterministic scenes.

| Scenario | Total strokes | Visible strokes | Main purpose |
|---|---:|---:|---|
| Small normal | 500 | 400 | Ensure no regression |
| Large sparse | 50,000 | 500 | Culling/index |
| Huge sparse | 100,000 | 1,000 | Scaling |
| Dense zoom-out | 50,000 | 40,000+ | Fallback behavior |
| Empty region | 100,000 | 0 | Infinite-space navigation |
| Long-stroke case | mixed | mixed | Giant-stroke guard |

For each, measure:

- exact redraw p50/p95/max,
- pan exact-commit rate,
- total CPU time over a fixed pan gesture,
- total candidates queried,
- actual strokes drawn,
- total serialized size,
- runtime point representation size estimate.

---

# 19. Success criteria

## 19.1 Viewport culling

For the large sparse scene:

- Off-screen strokes should not have their point arrays traversed during a normal exact redraw.
- The number of path reconstructions should be close to visible candidates, not total strokes.
- Adding 10× more distant off-screen strokes should not cause anything close to 10× render cost.

A practical target:

> With visible geometry held constant, 50k–100k distant strokes should add only modest query overhead rather than dominating redraw time.

## 19.2 Pan / zoom

- Camera motion remains responsive.
- Exact vector redraw count is lower than raw input event count.
- No permanent render loop is introduced.
- After interaction stops, one crisp exact frame remains and resource use returns to idle.

## 19.3 RAM

- Permanent point-object storage is eliminated from the drawing history.
- One logical point is stored as two adjacent numeric values rather than one object containing two properties.
- Spatial index stores only integer stroke references.
- No permanent duplicate geometry cache is introduced.

Expected result should be a **large reduction in historical geometry heap usage**, though exact percentage must be measured in Firefox rather than promised in advance.

## 19.4 Data safety

- Existing `art-trainer-strokes` legacy drawing loads correctly.
- New v2 save reloads correctly.
- `art-trainer-shape-counts` stays unchanged.

## 19.5 Visual correctness

- No stroke popping at viewport borders.
- No reordering of overlapping strokes.
- No stale/misaligned canvas after preview transforms.
- Cursor-centered zoom remains mathematically identical.
- No blur remains after camera input settles.

## 19.6 Idle behavior

Once no interaction or save is pending:

- no render RAF,
- no camera-preview RAF,
- no camera debounce timer,
- no GPU animation,
- CPU/GPU return to the same idle behavior as the current optimized build.

---

# 20. Files expected to change after approval

This is a plan only; nothing should be changed yet.

Likely implementation changes:

## Modify

### `js/main.js`

- flat stroke capture,
- load/migration integration,
- render from flat coordinates,
- viewport query use,
- camera live/committed state,
- preview/commit scheduling,
- save/export/clear/resize integration.

### `js/stroke-optimizer.js`

- flat-coordinate sampling/RDP helpers.

### `index.html`

Only if a stable canvas input/viewport wrapper is needed for camera preview.

### `css/style.css`

Only minimal canvas viewport / temporary transform rules if required.

### `tests/main-runtime-smoke.js`

Extend runtime regression coverage.

## Recommended new files

### `js/spatial-index.js`

Keep grid indexing/query logic isolated and testable.

### `js/stroke-store.js`

Keep v1/v2 validation, migration, bounds, and serialization isolated from `main.js`.

### `tests/spatial-index.js`

### `tests/stroke-storage-v2.js`

### `tests/viewport-math.js`

### `tests/camera-preview.js`

Keeping these concerns separate reduces the chance that performance code makes `main.js` difficult to reason about.

---

# 21. Implementation checkpoints after approval

Do not make all changes as one giant unverified edit.

## Checkpoint A — storage model only

- Add flat coordinates.
- Add v1 migration.
- Add v2 serialization.
- Add bounds.
- Keep rendering behavior otherwise equivalent.
- Run all tests.

**Gate:** visual output + recognition unchanged.

## Checkpoint B — spatial index only

- Build grid.
- Query viewport.
- Still exact redraw with existing camera schedule.
- Run culling tests + large sparse benchmark.

**Gate:** off-screen geometry no longer dominates redraw.

## Checkpoint C — camera preview / reduced commit frequency

- Add committed/live camera state.
- Add temporary canvas transform.
- Add bounded exact commits.
- Run pan/zoom interaction tests.

**Gate:** smoother/lower CPU camera motion with no visual drift.

## Checkpoint D — integration cleanup

- PNG export.
- clear.
- resize.
- beforeunload.
- old localStorage.
- file:// fallback.
- full regression suite.

## Checkpoint E — package

Only after every gate passes:

- remove test artifacts from production paths if any,
- update implementation notes,
- verify ZIP structure,
- produce replacement ZIP.

---

# 22. Rollback strategy

Each checkpoint should be separable so a problematic optimization can be reverted without losing the others.

Priority of preservation:

1. User drawing data.
2. Shape counters.
3. Drawing correctness.
4. Recognition correctness.
5. Pan/zoom correctness.
6. Performance.

If the camera-preview path creates visual/input edge cases, it can be removed while retaining the much safer flat storage + spatial culling improvements.

If the selected grid size is poor, it can be changed without altering persisted strokes because the index is runtime-only.

If v2 persistence proves risky, the flat runtime model can temporarily serialize back to the legacy format while retaining the rendering/index wins.

---

# 23. Things explicitly deferred after this phase

After these three items are complete and measured, the remaining resource list can be reevaluated from the new baseline.

Possible later targets include:

- recognition allocation/copies,
- high-DPI canvas memory policy,
- autosave serialization spikes,
- PNG export memory spikes,
- backdrop blur,
- removal of the remaining `$P` legacy dependency.

The planned lifetime stroke-length counter should also be a separate feature phase.

When that counter is eventually added, distance should be accumulated from the accepted **pre-RDP path geometry** at stroke completion so storage simplification does not artificially shorten the user's lifetime total.

No counter work belongs in this implementation phase.

---

# 24. Final approval gate

If this plan is approved, implementation should mean exactly this:

### Item 1 — full redraws during pan/zoom

- Keep the current event-driven design.
- Separate live vs committed camera state.
- Use a temporary compositor transform for immediate interaction feedback.
- Reduce exact vector redraw frequency during pan/zoom.
- Force exact synchronization before drawing and after interaction.

### Item 2 — no viewport culling

- Add reliable per-stroke visual bounds.
- Add a runtime world-space grid index.
- Query only relevant strokes for exact redraw.
- Preserve painting order.
- Add dense-view and giant-stroke fallbacks.

### Item 3 — stored stroke history RAM

- Replace permanent `{x,y}` point objects with flat numeric coordinate arrays.
- Migrate existing saved drawings safely.
- Keep double precision.
- Do not introduce unbounded duplicate vector/raster caches.

### Must remain unchanged

- 2D drawing feel.
- Recognition behavior.
- Lifetime shape counts and their localStorage key.
- PNG semantics.
- offline/file:// usability.
- zero-idle-rendering behavior.

The user approved this plan; the packaged Phase 2 build implements this scope.
