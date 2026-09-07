# Art Trainer — Phase 3 Implementation Plan (Second-Pass Revision)

**Status:** Planning only — no application code changes are authorized by this document.

**Scope:** The six previously approved resource targets:

1. Exact vector redraws during pan/zoom
2. Shape recognition + stroke finishing
3. Full-drawing autosave
4. Stroke history + spatial-index RAM
5. High-DPI canvas cost
8. Backdrop blur UI

This revision is based on a second pass through the **actual Phase 2 implementation**, including `main.js`, `stroke-store.js`, `spatial-index.js`, `stroke-optimizer.js`, `recognizer.worker.js`, `shape-classifier.js`, and `style.css`.

---

# Executive conclusion

These optimizations can still be implemented without changing the Art Trainer's core functionality.

The intended user-facing guarantees remain:

- drawing behavior remains the same
- brush sizes remain the same
- pan/zoom controls remain the same
- shape recognition categories remain the same
- recognition thresholds remain the same
- lifetime shape counters remain intact
- existing saved drawings remain loadable
- clear still clears the drawing, not lifetime shape counts
- PNG export remains exact
- idle CPU/GPU behavior remains at or near zero
- the app remains usable offline / from the same simple repo structure

There may be small **temporary visual differences while actively interacting**, such as disabling glass blur while drawing/panning or holding a compositor preview slightly longer before the next exact frame. Once interaction settles, the canvas must return to a sharp exact frame.

---

# Important findings from the second pass

The first Phase 3 plan was directionally correct, but several parts should be changed before implementation.

## Finding A — Do NOT create a second full-size camera snapshot

Phase 2 already has a very efficient camera preview mechanism:

- the existing exact canvas bitmap is compositor-transformed with CSS
- the canvas itself is not redrawn for every pointer event
- a separate fixed input surface preserves correct hit testing

The first Phase 3 draft proposed keeping another `lastSharpFrameCanvas` / cached bitmap.

That would be a regression in memory usage because it could duplicate a high-DPI full-screen backing image.

**Revised decision:**

> Keep the existing single-canvas compositor-preview architecture and optimize when exact commits occur.

No duplicate full-screen canvas should be added unless a benchmark proves an alternative is clearly better and it has a strict memory budget.

---

## Finding B — The recognition worker has an unbounded set

Both the worker and main-thread fallback contain:

```js
const consumedIds = new Set();
```

Every successful fast-path shape adds its stroke ID.

The set survives until recognition is explicitly reset, which generally only happens when the canvas is cleared.

That means a very long session can accumulate one Set entry for every successfully recognized primitive.

More importantly, in the current worker flow a fast-path-recognized stroke returns **before it is ever put into `strokeBuffer`**. Therefore the Set appears unnecessary for the current architecture.

This is a genuine long-session RAM issue and should be addressed in Phase 3.

**Revised decision:**

- verify with regression tests that `consumedIds` is no longer needed
- remove it if confirmed
- if a hidden case still needs it, bound/prune it aggressively instead of keeping it lifetime-long

---

## Finding C — Autosave is much simpler than the first plan assumed

The trainer currently has:

- no undo
- no eraser
- no editing of old strokes
- finalized strokes are effectively immutable
- only new strokes are appended
- clear is the only operation that destroys the history

Therefore persistence does **not** need a general-purpose dirty-chunk database.

It can use a much simpler append-oriented storage model:

- immutable completed chunks
- one writable tail chunk
- a small manifest

This is safer, easier, and cheaper than tracking arbitrary dirty chunks.

---

## Finding D — Changing DPR during interaction would fight the current architecture

The current preview path transforms the existing canvas bitmap.

Changing the canvas backing resolution during a pan/zoom would:

1. resize the canvas
2. destroy the backing bitmap
3. force an exact scene redraw
4. defeat the purpose of the compositor preview

**Revised decision:**

> Do not dynamically resize the main canvas between low/high DPR while the user is moving the camera.

High-DPI optimization should instead focus on:

- an opaque 2D context
- avoiding redundant backing-store reallocations
- an optional conservative maximum DPR only for extreme devices if benchmarks justify it
- letting the camera-preview optimization reduce the number of high-DPI exact redraws

---

## Finding E — Some proposed RAM changes would add overhead rather than remove it

The first plan suggested per-stroke compact bounds arrays and style objects.

The current representation:

```js
stroke.minX
stroke.minY
stroke.maxX
stroke.maxY
```

is actually quite reasonable.

Replacing those four number properties with a new array/typed-array object **per stroke** could increase object overhead.

Likewise, repeated color strings may already be internally shared/interned by the JS engine, and width is a primitive number. Style interning is therefore not automatically a meaningful win.

**Revised decision:**

- retain current bounds fields unless profiling proves a global pooled representation is worthwhile
- defer style interning unless measurements show it saves real memory
- focus RAM work on demonstrated structures: recognition allocations, `consumedIds`, spatial query marks, serialization duplication, and possibly long coordinate buffers

---

# Implementation philosophy

Every Phase 3 optimization must pass this priority order:

1. correctness
2. existing-data safety
3. recognition parity
4. drawing feel
5. idle behavior
6. performance
7. code elegance

A change that is theoretically faster but creates measurable behavioral drift should not ship.

---

# Phase 3 instrumentation first

Before changing behavior, add temporary benchmark/test instrumentation in the development/test harness only.

Do not leave verbose profiling enabled in the production app.

Measure:

## Rendering
- exact redraw duration
- exact redraw count during a 1-second pan
- exact redraw count during continuous wheel zoom
- candidate count returned by spatial index
- visible stroke count
- total coordinates rendered

## Stroke finishing
- recognition-payload construction time
- worker handoff time
- RDP simplification time
- bounds recomputation time
- spatial insertion time
- total `finishStroke()` time

## Autosave
- serialization time
- JSON stringify time
- bytes written
- save time
- peak temporary payload size where practical

## Memory-oriented synthetic measurements
- recognition payload representation size
- `queryMarks` representation size
- stroke coordinate representation size
- spatial index overhead with 10k / 50k / 100k strokes

These baseline numbers determine whether optional sub-optimizations are enabled.

---

# 1. Exact vector redraws during pan/zoom

## Current Phase 2 behavior

The current architecture is already good:

### Live camera

```text
cameraX / cameraY / scale
```

tracks user input immediately.

### Committed camera

```text
committedCameraX / committedCameraY / committedScale
```

represents the exact vector scene currently painted into the canvas bitmap.

### During movement

The canvas bitmap is CSS-transformed using `ViewportMath.previewMatrix(...)`.

### Exact commits

- pan: up to roughly every 33 ms
- wheel: after ~70 ms idle
- wheel: also forced after ~160 ms maximum preview duration
- mouse-up: final exact commit

This is already far better than rebuilding every mouse event.

---

## Main remaining cost

The biggest remaining rendering expense is that **panning can still trigger an exact vector rebuild roughly 30 times per second**, even when the current exact rebuild itself is expensive.

A dense visible scene can therefore spend substantial CPU/GPU time rebuilding frames that are immediately replaced by another camera preview.

---

## Revised goal

Keep the current single-canvas compositor preview, but make exact commits **adaptive rather than fixed-cadence**.

---

## 1.1 Record exact-redraw cost

`renderFullScene()` should measure its own duration using `performance.now()`.

Maintain lightweight runtime values such as:

```text
lastExactRenderMs
recentExactRenderMsEMA
lastExactCommitTimestamp
```

An exponential moving average is preferable to large history arrays.

No permanent profiler UI is required.

---

## 1.2 Replace fixed 33 ms pan commits with an adaptive scheduler

Current:

```text
PAN_EXACT_COMMIT_MS = 33
```

Proposed behavior:

The scheduler decides whether an intermediate exact commit is worthwhile based on:

1. time since last exact frame
2. measured cost of recent exact frames
3. amount of camera displacement since the committed frame
4. percentage of the viewport that is becoming uncovered by the transformed bitmap
5. whether the user is still actively panning

### Example policy shape

Do **not** lock exact constants until benchmarked, but the logic should resemble:

```text
cheap scene:
    permit more frequent exact commits

expensive scene:
    hold compositor preview longer

large displacement exposing blank area:
    commit sooner

mouse released:
    exact commit immediately
```

---

## 1.3 Use screen-space displacement thresholds

For pan preview, derive:

```text
abs(cameraX - committedCameraX)
abs(cameraY - committedCameraY)
```

in CSS/screen pixels.

This directly estimates how much of the viewport edge is no longer represented by the committed bitmap.

Possible trigger:

```text
if horizontal or vertical exposure exceeds a configurable fraction
of the viewport, allow/force exact commit
```

This is better than committing purely because 33 ms elapsed.

---

## 1.4 Use zoom-ratio thresholds

For wheel preview, track:

```text
previewRatio = scale / committedScale
```

A preview becomes visibly degraded when it is scaled too far from its committed resolution.

Commit when either:

- wheel becomes idle
- maximum preview age is reached
- zoom ratio leaves an acceptable range

The ratio threshold should be benchmarked/visually tested rather than guessed.

---

## 1.5 Adaptive minimum interval based on redraw duration

If the last exact redraw took, for example, 20 ms, forcing another exact redraw 33 ms later is likely too aggressive.

Use the measured render cost to establish a minimum safe interval.

Conceptually:

```text
minimumCommitInterval = f(recentExactRenderMs)
```

with conservative lower and upper clamps.

Goal:

- inexpensive scenes remain very responsive
- expensive scenes automatically reduce exact-commit frequency

---

## 1.6 Exact frame always wins at interaction end

Regardless of adaptive scheduling:

- middle-mouse release must commit exact
- wheel idle must commit exact
- starting a drawing stroke must commit exact first if preview is active
- resize must invalidate preview and rebuild exact
- export must use exact world geometry, never preview pixels

---

## 1.7 Do not add another full-screen bitmap by default

Explicitly rejected for normal Phase 3:

```text
second full-size cached canvas
second high-DPI scene snapshot
unbounded raster tile cache
```

Reason:

The current CSS transform already gives a cheap compositor preview without duplicating the screen-sized bitmap.

---

## 1.8 Optional bounded tile cache — benchmark gate only

Tile caching is **not part of the default implementation**.

Only consider it if, after adaptive commit scheduling:

- exact redraws are still the dominant bottleneck
- dense visible scenes still miss the desired interaction target
- the expected gain clearly outweighs added RAM usage/complexity

If ever enabled, it must be:

- runtime-only
- bounded by an explicit memory/entry budget
- LRU-evicted
- invalidated correctly after new strokes
- never persisted

For the initial Phase 3 implementation, the preferred decision is **do not implement tiles**.

---

## 1.9 Path2D caching — benchmark-only experiment

Another possible CPU tradeoff is caching `Path2D` objects for expensive strokes so JS does not re-run every `lineTo` on each redraw.

However this consumes additional browser-managed memory and could fight target #4.

Therefore:

- benchmark it in isolation
- do not ship per-stroke Path2D caching unless it produces a large redraw win with acceptable memory cost
- prefer no persistent Path2D cache by default

---

## 1.10 Success criteria

- no additional full-screen canvas allocation
- fewer exact commits during continuous movement
- dense scene pan/zoom uses noticeably less CPU/GPU
- cheap scenes remain responsive
- no persistent blur/softness after movement ends
- idle remains zero-work

---

## 1.11 Tests

### Functional
- short pan
- long pan
- extremely fast pan
- slow continuous pan
- repeated wheel zoom
- alternating pan + zoom
- start drawing while preview is active
- resize while preview is active

### Visual
- no permanent blank edges after interaction ends
- no transform left behind after exact commit
- no coordinate drift
- custom cursor remains aligned

### Performance
Synthetic scenes with:

- 100 visible strokes
- 1,000 visible strokes
- 10,000 visible strokes
- 100k total strokes but small visible subset

Record:

- exact commits per second
- average exact render duration
- total render CPU time during a fixed camera gesture

---

# 2. Shape recognition + stroke finishing

## Current pipeline

Current `finishStroke()` effectively performs:

```text
force release endpoint
↓
construct recognition payload as [{x,y}, ...]
↓
structured clone that object graph into Worker
↓
Worker maps [{x,y}] again into PDollar Point objects
↓
main thread runs RDP on stored stroke
↓
main thread recomputes bounds
↓
main thread inserts stroke into spatial index
```

The classifier itself then performs hull / rectangle / corner / ellipse / cluster work.

---

## 2.1 Preserve the pre-RDP recognition geometry

This is a strict compatibility requirement from Phase 2.

Recognition currently sees the more detailed pre-RDP stroke.

The render/history stroke is simplified **after** the recognition payload is captured.

Do not change that order unless the entire shipped recognition corpus proves identical.

---

## 2.2 Stop constructing `{x,y}` point objects on the main thread

Current main-thread function:

```text
recognitionPayloadFromCurrentStroke()
```

allocates one object for every recognition point.

Those objects are then structured-cloned to the Worker, where another set of Point objects is created.

This is unnecessary duplication.

### Proposed payload

Main thread should send flat coordinates:

```text
id
startTime
endTime
scale
bbox
coords
```

instead of:

```text
points: [{x,y}, ...]
```

---

## 2.3 Prefer one contiguous recognition copy

Because the main thread must retain `currentStroke.coords` for simplification/rendering, its original backing data cannot simply be transferred away.

Preferred experiment:

1. allocate a `Float64Array` copy containing the pre-RDP coordinates
2. transfer that ArrayBuffer to the worker
3. simplify the original main-thread stroke independently

Benefits:

- one contiguous allocation
- no per-point JS objects on the main thread
- transferable avoids structured-cloning the coordinate contents
- double precision preserved

### Benchmark gate

Compare against simply structured-cloning a flat normal JS array.

If Float64Array creation + transfer is not a measurable improvement for normal strokes, choose the simpler flat-array payload.

Do not assume transferables are automatically faster for tiny strokes.

---

## 2.4 Worker accepts flat-coordinate strokes

Update worker-side conversion so only the worker creates Point-compatible objects when the classifier truly needs them.

The worker's stroke buffer should preferably retain flat coordinates rather than verbose point objects.

For the fast path:

```text
flat coords
↓
Point cloud creation once
↓
classifyShape
```

For the slow path:

```text
store flat coords in buffer
↓
convert only when cluster classification actually runs
```

---

## 2.5 Main-thread fallback must use the same logical payload

The user may run the project directly with `file://`, where Worker support/behavior can vary.

The fallback must therefore accept the same flat payload schema.

It should:

- avoid unnecessary conversions until classification runs
- keep `requestIdleCallback` behavior where available
- remain behaviorally identical to the Worker path

Every recognition regression must be run against **both** engines.

---

## 2.6 Remove or bound `consumedIds`

This is a new high-priority item discovered during the second pass.

Current worker/fallback logic adds every successful fast-path ID to a lifetime Set.

But successful fast-path strokes return before entering the slow buffer.

### Implementation procedure

1. Add a regression test that mixes:
   - successful fast-path strokes
   - failed fast-path strokes
   - multi-stroke clusters
   - interleaved timing windows

2. Remove `consumedIds` entirely.

3. Run all recognition tests.

4. If results remain identical, keep it removed.

If a real case proves it is required, replace lifetime storage with a bounded recent-ID mechanism that is cleared after the relevant slow-path window is impossible.

There should be no lifetime-growing recognition bookkeeping.

---

## 2.7 Avoid unnecessary buffer replacement

The worker currently resets `strokeBuffer` more than once in `processBuffer()`.

Clean up redundant assignments and timer states.

This is small individually but improves clarity and makes future leak analysis easier.

---

## 2.8 Keep DBSCAN complexity as-is unless profiling says otherwise

`clusterStrokes()` can be quadratic in the number of pending strokes.

However the worker already caps the buffer around 50 strokes.

At that bound, a complex new spatial DBSCAN implementation is unlikely to be worth the risk.

Do not rewrite clustering solely for theoretical complexity.

Only optimize it if measured worker time proves material.

---

## 2.9 Classifier allocation audit

Profile these known allocation-heavy helpers:

- `convexHull()` map + sort
- recursive `simplifyRDP()` slicing/concatenation inside classifier
- `resampleClosed()`
- `smoothClosed()`
- repeated `hull.concat([hull[0]])`
- temporary arrays in corner analysis
- `toCloud()` creation in cluster ensemble

### Rule

Only change internals when the exact classification result remains identical on all regression corpora.

Recognition quality is more important than shaving microseconds.

---

## 2.10 Consider an iterative classifier RDP only if hot

The drawing-side RDP is already iterative.

The classifier still has a recursive RDP implementation that uses slices and concatenation.

If profiling shows it is material, replace it with an iterative equivalent that preserves output ordering and numerical behavior.

This is optional and must be regression-gated.

---

## 2.11 Bounds computation

The active stroke already updates visual bounds incrementally while drawing.

After RDP, bounds are recomputed because simplification can remove extrema.

That recomputation is correct and should not simply be deleted.

Optimization options are limited:

- ensure it occurs exactly once
- use a tight numeric loop
- avoid creating temporary point objects

Do not reuse pre-RDP bounds if it can cause overly large culling bounds indefinitely.

---

## 2.12 Spatial insertion

Spatial insertion happens once per completed stroke and is already relatively cheap.

Do not add complex batching unless profiling demonstrates it matters.

---

## 2.13 Success criteria

- no lifetime-growing `consumedIds` structure
- fewer temporary point objects on main thread
- reduced worker message size/object count
- shorter `finishStroke()` time for long strokes
- no recognition threshold changes
- identical regression results

---

## 2.14 Tests

Run both Worker and fallback engines through:

- existing 13/13 cluster regression
- existing deterministic HUD corpus
- session stress test
- fast-path-only corpus
- mixed fast/slow interleaving
- 50-stroke buffer flush boundary
- one very long stroke
- hundreds/thousands of recognized fast-path primitives to verify bookkeeping memory does not grow indefinitely

---

# 3. Full-drawing autosave

## Current behavior

Every two minutes:

```text
if dirty
↓
StrokeStore.serialize(strokes)
↓
construct complete serializable object
↓
JSON.stringify entire drawing
↓
localStorage.setItem('art-trainer-strokes', ...)
```

One small new stroke therefore rewrites the entire document.

The interval also wakes every two minutes even when clean, although that idle cost is tiny.

---

## Revised architecture: append-oriented chunk persistence

The Art Trainer's completed strokes are immutable.

Exploit that property.

### Storage roles

Keep:

```text
art-trainer-shape-counts
```

**exactly unchanged.**

Keep:

```text
art-trainer-strokes
```

as the canonical top-level drawing key, but in storage version 3 it becomes a small manifest rather than the entire drawing.

Additional internal keys may use a namespace such as:

```text
art-trainer-strokes:v3:chunk:0
art-trainer-strokes:v3:chunk:1
art-trainer-strokes:v3:chunk:2
...
```

Exact names should be centralized as constants.

---

## 3.1 Storage version 3 manifest

Example conceptual structure:

```json
{
  "version": 3,
  "strokeCount": 12345,
  "chunkCount": 49,
  "chunkSize": 256,
  "tailCount": 57
}
```

Optional additional fields:

- format marker
- lightweight integrity/version flags

Avoid unnecessary timestamps or checksums if they create work without improving recovery.

---

## 3.2 Fixed stroke-count chunks

Use a conservative chunk size selected by benchmark.

Candidate range:

```text
128–512 strokes per chunk
```

A fixed stroke count makes addressing trivial:

```text
chunkIndex = floor(strokeIndex / chunkSize)
```

The last chunk is the only chunk normally rewritten.

Once a chunk becomes full, it becomes immutable.

---

## 3.3 Why this is safe without generation-copying every save

`localStorage.setItem()` updates one key atomically from the application's perspective.

Write order:

1. write/update tail chunk
2. write any newly completed chunk
3. write manifest **last**

The manifest is the commit point.

### Crash between chunk and manifest

The old manifest still has the previous `strokeCount`.

Loader must obey the committed count and ignore extra uncommitted tail entries.

### Crash after manifest

The chunks already exist, so the new state is coherent.

This avoids cloning an entirely new generation of every chunk on every save.

---

## 3.4 Autosave tracks saved stroke count

Runtime values:

```text
savedStrokeCount
lastCommittedChunkCount
```

When saving:

```text
newStrokes = strokes.slice(savedStrokeCount)
```

Conceptually only; avoid actually creating a huge slice if an indexed loop is cheaper.

Append new finalized strokes to the tail chunk.

Write only:

- changed tail chunk
- newly created chunks
- tiny manifest

---

## 3.5 Do not autosave active mutable geometry into sealed chunks

Prefer persisting completed strokes.

If `beforeunload` occurs during an active stroke, preserve current behavior only if it can be done safely; otherwise the last unfinished gesture may be omitted rather than corrupting persistence.

Completed history must always be safe.

---

## 3.6 Replace permanent `setInterval` with dirty-triggered scheduling

Current fixed interval can be replaced by two timers that only exist while dirty:

### Idle debounce

After a stroke finishes:

```text
schedule save after short idle window
```

Example candidate:

```text
5–15 seconds
```

### Maximum dirty age

If the user draws continuously, ensure data still gets saved periodically.

Candidate:

```text
2 minutes from first unsaved completed stroke
```

This preserves roughly the existing durability expectation while avoiding unnecessary timer wakeups when nothing has changed.

Exact values should be benchmarked and centralized.

---

## 3.7 `beforeunload` remains best-effort

Call a synchronous final save attempt for completed dirty strokes.

Do not rely on `beforeunload` as the primary persistence mechanism.

The idle/max timers should keep the normal state current.

---

## 3.8 Clear behavior must understand chunk storage

When Clear is pressed:

1. reset recognition
2. clear in-memory strokes
3. clear spatial index
4. mark drawing state empty
5. remove all v3 chunk keys
6. commit an empty v3 manifest
7. redraw empty canvas

### Storage-full edge case

Current Phase 2 logic can block `saveSession()` entirely after `isStorageFull` is set.

For Clear, that behavior is undesirable because deleting stored drawing data **frees quota**.

Phase 3 should allow clear-storage cleanup even when a previous write hit quota.

Lifetime shape counts must remain untouched.

---

## 3.9 Loading v3

Loader steps:

1. read `art-trainer-strokes`
2. detect version 3 manifest
3. validate manifest numbers/ranges
4. read exactly the chunk keys referenced by manifest
5. validate each chunk
6. respect committed total `strokeCount`
7. ignore any extra tail records beyond committed count
8. build runtime strokes
9. rebuild spatial index

If required data is missing/corrupt, do not silently overwrite storage.

Surface the existing warning/error path and preserve recoverable data where possible.

---

## 3.10 Legacy v1/v2 migration safety

This is the most delicate part of Phase 3.

Current drawing may live entirely in:

```text
art-trainer-strokes
```

as a legacy/v2 monolithic JSON document.

A safe v3 migration requires writing chunk copies **before** replacing the legacy top-level key with the new manifest.

That temporarily requires additional quota.

### Strict rule

> Never delete or overwrite the only valid v1/v2 copy until all required v3 chunks have been written and validated.

### Migration algorithm

1. load legacy/v2 into memory normally
2. continue running without rewriting simply because the app opened
3. on first legitimate save, attempt v3 chunk materialization
4. write chunks
5. read back / minimally validate written chunks
6. write v3 manifest last to `art-trainer-strokes`
7. only then is migration considered committed

### If quota is insufficient

- leave the old monolithic key untouched
- clean up any partial new chunk keys
- continue with the old valid data in memory
- do not lose the user's drawing
- show storage warning if appropriate

Do not choose data-loss risk merely to complete migration.

---

## 3.11 Migration peak-space reality

A safe migration may temporarily need close to another copy of the drawing in localStorage.

This is unavoidable with copy-before-commit safety using localStorage.

Possible mitigation:

- choose compact v3 chunk serialization
- clean any abandoned v3 chunk namespace before retry
- optionally use `navigator.storage.estimate()` only as a hint, never as the sole safety check

Do not delete the old value preemptively based on a quota estimate.

---

## 3.12 No IndexedDB migration in Phase 3

IndexedDB could eventually be a better large-document store, but it introduces:

- additional asynchronous architecture
- different failure modes
- file-origin/browser behavior concerns
- much larger migration/testing scope

Keep Phase 3 on localStorage.

Revisit IndexedDB only if real user drawings begin hitting localStorage capacity.

---

## 3.13 Success criteria

For an existing v3 drawing:

```text
add one stroke
```

must no longer serialize every historical stroke.

Autosave cost should scale roughly with:

```text
new strokes + tail chunk + tiny manifest
```

not lifetime drawing size.

---

## 3.14 Autosave tests

### Core
- fresh empty app → v3 save
- append one stroke
- append enough strokes to seal chunk
- append across multiple chunks
- reload exact geometry

### Migration
- v1 legacy load → safe v3 migration
- v2 load → safe v3 migration
- migration quota failure leaves v2 unchanged
- abandoned partial chunks are ignored/cleanable

### Crash simulation
- chunk written, manifest not updated
- manifest points to missing chunk
- tail contains more records than manifest commits

### Clear
- clear v3 drawing
- clear after quota error
- confirm shape counts are untouched

---

# 4. Stroke history + spatial-index RAM

## Current memory architecture

Completed stroke:

```text
object
├─ width
├─ color
├─ coords: packed numeric JS array
├─ minX
├─ minY
├─ maxX
└─ maxY
```

This is already significantly better than Phase 1's per-point `{x,y}` objects.

Spatial index stores:

- nested Maps for grid columns/cells
- arrays of stroke IDs in buckets
- oversized stroke IDs
- `queryMarks`
- reusable candidate array
- reusable visible array

---

## 4.1 First fix the demonstrated recognition bookkeeping leak

Removing/bounding `consumedIds` belongs partly to target #2 but is also a direct long-session RAM win.

Do this before inventing more complicated memory formats.

---

## 4.2 Convert spatial `queryMarks` to a typed epoch buffer

Current:

```js
this.queryMarks = [];
```

The array acts as one marker per possible stroke ID.

For very large drawings, a `Uint32Array` is a more predictable representation.

### Proposed design

- start at modest capacity
- grow geometrically when stroke count exceeds capacity
- copy old marks on resize
- use 32-bit epoch values
- when epoch wraps, zero the buffer and restart at 1

This should reduce marker memory and improve locality.

### Important

Do not resize on every stroke.

Use capacity growth such as:

```text
next power-of-two / ×1.5 / ×2
```

selected by benchmark.

---

## 4.3 Candidate and visible scratch arrays remain reusable

Current design already reuses:

```text
this.candidates
this.visible
```

Keep this behavior.

Avoid replacing it with per-query Sets or arrays.

---

## 4.4 Keep nested numeric Maps unless measurement proves otherwise

The current grid uses:

```text
Map<cellX, Map<cellY, strokeId[]>>
```

A flat string-key Map may look simpler but can create many strings and more GC pressure.

Do not change the grid-key architecture without memory/performance evidence.

---

## 4.5 Re-evaluate grid cell settings with memory as a metric

Phase 2 selected 1024 world-unit cells mainly for query performance balance.

Phase 3 should benchmark:

- 512
- 1024
- 2048

for **both**:

- query time
- memory/bucket count

Do not automatically change the current 1024 value.

Only change if the same or better query behavior produces a clear RAM reduction.

---

## 4.6 Oversized-stroke policy

Current large strokes avoid insertion into hundreds/thousands of grid cells and are placed in `oversized`.

Keep that policy.

Benchmark `maxCellsPerStroke` as a RAM/performance tradeoff, but preserve a hard cap.

---

## 4.7 Finalized coordinate representation experiment

Current completed stroke coordinates are normal packed JS numeric arrays.

Potential alternative:

```text
Float64Array
```

Advantages:

- guaranteed dense 8-byte numbers
- predictable layout
- can integrate cleanly with worker transfer experiments

Disadvantages:

- one typed-array object + ArrayBuffer per stroke
- short strokes may use more overhead, not less
- current helper functions check `Array.isArray`
- JSON persistence needs explicit conversion/serialization handling
- immutable fixed length after finalization

### Revised decision

Do not blindly convert every stroke.

Benchmark three strategies:

1. normal JS packed arrays for all strokes
2. Float64Array for all finalized strokes
3. hybrid: typed arrays only above a coordinate-count threshold

Choose only if Firefox/target browser memory measurements show a real improvement.

If gains are marginal, keep the current array representation.

---

## 4.8 Preserve double precision

Do **not** switch permanent world coordinates to Float32 simply to halve numeric storage.

The app uses an effectively unbounded world coordinate system.

Float32 loses spatial precision as absolute coordinates grow.

Use double precision for persistent geometry.

---

## 4.9 Keep current four bound properties by default

Do not replace:

```text
minX/minY/maxX/maxY
```

with a new per-stroke array solely for apparent compactness.

A separate array object can cost more than four inline numeric properties.

A global pooled bounds table could be tested later, but only if per-stroke object overhead becomes a demonstrated bottleneck.

---

## 4.10 Defer style interning

Repeated strings may already be engine-interned/shared, while `width` is a primitive.

Style-table complexity is unlikely to be the next meaningful win.

Do not implement unless heap measurements show substantial duplicate style memory.

---

## 4.11 Autosave redesign reduces RAM spikes too

The v3 append-chunk persistence system removes the need to build a serialized object representing every stroke during every save.

This directly lowers temporary memory pressure and GC churn.

Treat this as part of target #4's effective win even though implementation lives in target #3.

---

## 4.12 Memory success criteria

- no lifetime-growing recognition ID Set
- lower marker/index auxiliary memory at high stroke counts
- no new full-screen caches
- no precision loss
- no extra persistent duplicate geometry representation
- lower temporary autosave allocations

---

## 4.13 Memory tests

Generate synthetic datasets with:

```text
1k strokes
10k strokes
50k strokes
100k strokes
```

and varying points/stroke.

Measure:

- stroke history heap
- spatial index heap
- query marker structure size
- recognition bookkeeping growth
- save-time temporary allocation

Also test:

- clear then GC eligibility
- worker reset
- long session of successful primitives

---

# 5. High-DPI canvas cost

## Current behavior

On resize:

```js
devicePixelRatioValue = window.devicePixelRatio || 1;
canvas.width = innerWidth * DPR;
canvas.height = innerHeight * DPR;
```

The scene therefore remains crisp at native device pixel density.

This increases:

- backing-store memory
- raster work during exact redraws
- compositor memory bandwidth

---

## Revised rule: do not resize DPR while actively panning/zooming

The first plan's proposed `ADAPTIVE_INTERACTION` DPR switching is rejected for the main canvas.

Canvas resize clears its bitmap.

That would force the exact redraw we are trying to avoid.

The existing compositor preview is already the cheap interaction representation.

---

## 5.1 Request an opaque Canvas2D context

The app always paints an opaque black background before exact scene rendering.

Experiment with:

```js
canvas.getContext('2d', { alpha: false })
```

Benefits can include cheaper compositing and potentially more efficient backing behavior depending on browser.

### Compatibility test

Confirm:

- camera preview edges still look correct
- canvas clearing/background remains black
- no transparency feature is currently relied upon

This is a low-risk first step.

---

## 5.2 Do not enable `desynchronized` blindly

`desynchronized: true` may reduce latency in some browsers but has browser-specific behavior and is not a guaranteed resource saver.

Benchmark separately.

Do not ship it merely because it sounds performance-oriented.

---

## 5.3 Avoid redundant backing-store reallocations

Current resize handler always rewrites:

```text
canvas.width
canvas.height
```

which destroys the bitmap.

Before assigning, calculate target dimensions.

Only reallocate if:

```text
targetWidth !== canvas.width
or
targetHeight !== canvas.height
```

CSS dimensions can also be updated only when required.

This prevents redundant work from noisy resize events.

---

## 5.4 Debounce resize events conservatively

Desktop window resize can fire rapidly.

Possible approach:

- capture latest dimensions
- schedule one resize/rebuild through RAF
- never create a continuous loop

Do not delay the final resize noticeably.

---

## 5.5 Extreme-DPR cap — optional and conservative

A permanent DPR cap changes final visual sharpness, so it should not be the default unless justified.

Potential policy to benchmark:

```text
native DPR for normal desktop values
cap only unusually high DPR values (for example >2 or >2.5)
```

No exact threshold is approved yet.

### Decision gate

Only ship a cap if:

- target hardware actually encounters the extreme DPR
- memory/exact redraw savings are meaningful
- side-by-side visual inspection shows acceptable sharpness

If not, keep native DPR.

---

## 5.6 Do not use a hard backing-pixel budget by default

A rule that forces a 4K display from DPR2 to ~DPR1.5 could materially soften the final drawing.

That is too visible for an optimization-only phase unless the user explicitly chooses such a performance mode later.

Therefore no aggressive automatic pixel budget should ship in Phase 3.

---

## 5.7 Export remains independent

PNG export renders from world-space geometry into its own offscreen canvas.

Do not tie export resolution to display DPR optimizations.

---

## 5.8 Success criteria

- no DPR resize thrashing during pan/zoom
- fewer redundant canvas reallocations
- possible opaque-context compositing win
- native visual sharpness preserved on normal devices
- no change to export

---

# 8. Backdrop blur UI

## Current blur surfaces

Current CSS applies live backdrop blur to:

- left toolbar: 20px
- Save button: 20px
- Clear button: 20px
- shape HUD: 16px

Live backdrop blur is most expensive when pixels underneath those elements are changing.

---

## Revised goal

Preserve the glass appearance while idle, but avoid paying full blur cost during active canvas movement/drawing.

This is better than permanently removing the aesthetic.

---

## 8.1 Disable blur during camera preview

The canvas already receives:

```css
.camera-preview-active
```

while being compositor-transformed.

Because the UI elements are later siblings in the DOM, CSS can disable their backdrop filters while that class is active.

Conceptually:

```css
#infinite-canvas.camera-preview-active ~ .toolbar,
#infinite-canvas.camera-preview-active ~ .top-left-save,
#infinite-canvas.camera-preview-active ~ .top-left-clear,
#infinite-canvas.camera-preview-active ~ .shape-hud {
    backdrop-filter: none;
}
```

Exact selectors must be verified against DOM order.

The panel background should become slightly more opaque during this state if needed for readability.

---

## 8.2 Disable blur while actively drawing

Incremental stroke painting changes pixels underneath the panels.

Add a lightweight state class such as:

```text
body.is-drawing
```

or equivalent.

Set at stroke begin and removed at stroke finish/cancel.

During this state:

- disable backdrop blur
- optionally increase panel opacity slightly

This minimizes compositor work during the exact time responsiveness matters.

---

## 8.3 Restore blur at rest

When interaction ends:

- restore original blur
- no timer loop
- no animation required unless the existing visual transition is cheap

This preserves current idle visual design.

---

## 8.4 Avoid animating backdrop-filter itself

Do not transition blur radius continuously between 0 and 20px.

That would create the expensive work we are trying to avoid.

Switch blur discretely and let only opacity/background transition if profiling shows it is cheap.

---

## 8.5 Fallback option: permanently lighter blur

If temporary disable/restore causes undesirable visual flicker or browser-specific compositor behavior, fallback hierarchy:

1. reduce 20px → lower blur amount
2. remove blur from small Save/Clear buttons only
3. keep blur only on the large toolbar/HUD
4. replace with opaque/translucent panels

Use the least visually disruptive option that produces measurable savings.

---

## 8.6 Success criteria

- significantly less compositor/GPU work while moving/drawing if blur was material
- same glass appearance while idle
- no readability regression during active interaction
- no blur animation cost

---

# Cross-target interactions

The six targets should not be implemented independently without considering their interactions.

---

## Rendering + DPI

Adaptive exact commits reduce how often the high-DPI canvas must rasterize.

Therefore optimize redraw scheduling **before** deciding whether DPR caps are necessary.

A good redraw scheduler may make aggressive DPR reduction unnecessary.

---

## Rendering + blur

Compositor preview makes the underlying canvas visually move without vector redraw.

Backdrop blur can still force compositing work over that moving content.

Therefore disabling blur during camera preview complements target #1 directly.

---

## Recognition + memory

Flat/transferable recognition payloads reduce:

- main-thread allocations
- structured-clone objects
- temporary memory

Removing `consumedIds` also stops lifetime growth.

These should be implemented together.

---

## Autosave + memory

Append-chunk persistence reduces:

- CPU spent serializing history
- temporary full-document object creation
- temporary giant JSON strings
- GC pressure

So target #3 should deliver part of target #4 automatically.

---

# Revised implementation order

## Checkpoint A — Measurement harness

Add/extend tests and benchmarks only.

No production behavior change.

Record Phase 2 baseline.

---

## Checkpoint B — Recognition bookkeeping + payload

1. add `consumedIds` regression test
2. remove/bound `consumedIds`
3. switch recognition boundary to flat coordinates
4. benchmark flat JS vs Float64 transferable
5. keep best safe representation
6. make fallback path match
7. run all recognition regressions

Reason:

This contains a genuine lifetime-growth issue and is isolated from rendering/persistence.

---

## Checkpoint C — Camera exact-commit scheduler

1. instrument render cost
2. replace fixed pan cadence with adaptive policy
3. add pan displacement/exposure threshold
4. add zoom-ratio threshold
5. preserve exact interaction-end commits
6. benchmark dense scenes

Do not add raster/tile caches initially.

---

## Checkpoint D — Blur interaction policy

1. disable blur during camera preview
2. disable blur during drawing
3. restore at idle
4. check GPU/compositor behavior and visual quality

---

## Checkpoint E — High-DPI low-risk improvements

1. test opaque 2D context
2. avoid redundant canvas resize assignments
3. batch resize events into one RAF
4. benchmark extreme-DPR cap
5. only enable cap if clearly justified

---

## Checkpoint F — Spatial/index memory

1. convert query marks to growable Uint32Array
2. re-run spatial correctness tests
3. benchmark grid memory at current settings
4. test coordinate typed-array alternatives
5. only adopt representation changes with measurable wins

---

## Checkpoint G — Autosave v3

Implement last because it has the highest data-safety risk.

1. v3 manifest/chunk serializer
2. loader
3. append saves
4. idle/max-dirty timers
5. clear integration
6. legacy migration
7. quota failure cleanup
8. crash-state tests
9. reload tests

Only package Phase 3 once persistence migration passes all recovery tests.

---

# Storage compatibility guarantees

## Shape counts

The exact key remains:

```text
art-trainer-shape-counts
```

Never:

- rename it
- reset it
- merge it into drawing chunks
- clear it when Clear Canvas is pressed

---

## Drawing storage

Canonical key remains:

```text
art-trainer-strokes
```

It may become a v3 manifest after successful migration.

Loader must support:

- legacy v1 top-level stroke array
- v2 object with flat coords
- new v3 chunked manifest

---

# Regression gate before release

No Phase 3 ZIP should be delivered until all of the following pass.

## Existing tests

- main runtime smoke
- stroke optimization
- stroke storage v2 compatibility
- spatial index
- viewport math
- camera preview
- Phase 2 performance tests
- recognition cluster tests
- recognition HUD corpus
- realistic session tests

---

## New tests

### Recognition
- flat worker payload
- flat fallback payload
- transferable path if selected
- no lifetime-growing consumed ID structure
- 1,000+ successful fast-path recognitions

### Camera
- adaptive exact-commit timing
- cheap scene responsiveness
- expensive scene backoff
- pan exposure trigger
- zoom-ratio trigger
- final exact frame

### Blur
- blur disabled during preview
- blur disabled during drawing
- blur restored after interaction

### DPI
- context alpha behavior
- no-op resize does not reallocate
- batched resize correctness
- DPR switch / monitor-change scenario where testable

### Spatial RAM
- growable query-mark typed array
- epoch wrap/reset
- huge stroke count correctness

### Persistence v3
- fresh v3 save/load
- append-only save
- chunk boundary
- v1 migration
- v2 migration
- quota-failed migration preserves legacy
- partial tail write
- missing chunk
- clear while storage warning active
- shape-count key unchanged

---

# Performance acceptance targets

Do not force arbitrary percentage claims before measurement.

Use relative gates against the Phase 2 baseline.

A production optimization should normally satisfy at least one of:

- measurable reduction in active CPU time
- measurable reduction in GPU/compositor activity
- measurable reduction in peak temporary memory
- measurable reduction in long-session retained memory
- measurable reduction in autosave work

and must not significantly regress another critical metric.

Examples:

- camera change that saves 30% CPU but doubles retained RAM: reject or reconsider
- typed-array conversion that saves 1% RAM but complicates every code path: reject
- autosave change that is 20× cheaper but risks legacy loss: reject until recovery is fixed

---

# Things explicitly NOT planned for Phase 3

To keep scope controlled:

- no 3D restoration
- no new drawing tools
- no undo/redo architecture
- no eraser
- no new shape categories
- no shape threshold tuning
- no lifetime stroke-distance HUD yet
- no IndexedDB migration
- no `$P` dependency removal unless separately approved
- no PNG export redesign
- no aggressive reduction of final display sharpness
- no permanent rasterization of old strokes
- no unbounded tile cache

---

# Expected final result

If all approved changes perform as expected, Phase 3 should leave the Art Trainer feeling functionally the same while improving the remaining active-use and long-session costs:

## Pan/zoom

```text
Phase 2:
fixed intermediate exact commits

Phase 3:
adaptive exact commits based on real render cost + camera drift
```

## Recognition

```text
Phase 2:
main-thread {x,y} object creation
→ structured clone
→ Worker Point creation
+ lifetime consumedIds Set

Phase 3:
flat pre-RDP coordinate payload
→ Worker conversion only where needed
+ no lifetime-growing ID Set
```

## Autosave

```text
Phase 2:
serialize 100% of lifetime history every save

Phase 3:
serialize only appended/tail chunk data + small manifest
```

## RAM

```text
Phase 2:
flat stroke arrays + spatial grid

Phase 3:
same compact geometry foundation
+ bounded recognition bookkeeping
+ denser query markers
+ no giant autosave duplicate
+ optional coordinate representation only if proven better
```

## High DPI

```text
Phase 2:
native DPR, unconditional backing resize on resize handler

Phase 3:
keep native sharpness by default
+ opaque context if beneficial
+ avoid redundant reallocations
+ optional extreme-DPR cap only if justified
```

## UI blur

```text
Phase 2:
live blur even while content underneath moves

Phase 3:
glass at rest
cheap non-blurred panels during active drawing/panning/zooming
```

---

# Final second-pass recommendation

Proceed with Phase 3 only using this revised plan rather than the first draft.

The most important changes from the first draft are:

1. **Do not duplicate the screen-sized canvas for camera caching.**
2. **Fix the unbounded recognition `consumedIds` bookkeeping.**
3. **Use append-oriented autosave because historical strokes are immutable.**
4. **Use a manifest-last commit protocol for chunk persistence.**
5. **Treat legacy migration quota as a real data-safety problem.**
6. **Do not switch DPR during active camera movement.**
7. **Do not assume per-stroke typed arrays/style tables/bounds arrays save memory. Benchmark first.**
8. **Disable backdrop blur only during active interaction first, preserving the idle appearance.**
9. **Keep optional caches and aggressive DPI caps behind benchmark gates rather than shipping them automatically.**
10. **Implement autosave last and package only after simulated partial-write/migration failures are proven safe.**

This version is narrower, safer, and better aligned with the actual Phase 2 architecture.
