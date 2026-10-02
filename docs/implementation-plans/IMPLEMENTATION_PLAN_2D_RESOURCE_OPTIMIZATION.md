# Art Trainer — 2D Resource Optimization Implementation Plan

**Status:** Implemented 2026-09-07. This document remains the design/acceptance plan for the completed pass.  
**Scope:** Only the first three resource items selected for this pass:

1. Completely remove the current 3D reference/viewer mode.
2. Stop redrawing the entire historical drawing from scratch continuously while a stroke is being drawn.
3. Stop storing every raw mouse-move event as a permanent point, while preserving drawing appearance and shape recognition quality.

The lifetime stroke-length counter and all other previously identified optimizations are intentionally **out of scope for this pass**.

## Implementation result

Completed in this repository:

- the Three.js/WebGL/reference-mode subsystem and its runtime dependencies were removed;
- active drawing now paints only newly accepted segments while the camera is stable;
- full redraws are one-shot and coalesced for camera/resize invalidations;
- the perpetual 2D render loop was removed;
- live points are spatially filtered;
- recognition receives a copied pre-RDP sampled polyline;
- persistent stroke geometry is conservatively RDP-simplified after recognition handoff;
- the `art-trainer-shape-counts` storage key is unchanged;
- regression and runtime smoke tests were added for the optimization path.

---

## 1. Goals and constraints

### Primary goals

- Make the application genuinely **2D-only** for now.
- Remove the current Three.js/WebGL workload entirely rather than merely hiding or pausing it.
- Make drawing cost depend mainly on the **new part of the stroke being drawn**, rather than the size of the entire drawing history.
- Reduce the number of points retained per stroke without visibly changing the drawing.
- Keep Triangle / Square / Circle recognition behavior intact.
- Keep existing saved drawings loadable.
- Keep PNG export behavior intact.
- Keep the application functional by double-clicking `index.html` under `file://`.

### Architectural constraints to preserve

From `.agents/AGENTS.md`:

- No required server/backend.
- No ES-module dependency architecture for core runtime.
- Persistence must remain browser-local (`localStorage`, or IndexedDB only if deliberately introduced later).
- Export must continue to use browser download behavior.

### Non-goals in this pass

Do **not** combine unrelated optimizations into this implementation. Specifically defer:

- viewport/off-screen stroke culling as a standalone spatial-indexing project;
- backdrop-filter/UI blur optimization;
- recognizer algorithm optimization;
- multi-stroke clustering redesign;
- autosave/storage-format redesign;
- PNG export memory redesign;
- lifetime stroke-length counter;
- new art exercises or progression systems;
- reintroducing a new 3D system.

Some incidental improvements may naturally occur while fixing items 1–3 (for example, removing the perpetual render poll if the new 2D renderer no longer needs it), but the implementation should not expand into unrelated subsystems.

---

# 2. Current-state diagnosis

## 2.1 Current 3D cost

The 3D system currently consists of:

- a full-window Three.js `WebGLRenderer`;
- antialiasing;
- device-pixel-ratio rendering;
- a depth buffer and WebGL resources;
- shadow mapping;
- `OrbitControls` with damping;
- a `requestAnimationFrame` render loop;
- procedural geometry generation;
- separate WebGL thumbnail renderers;
- GLTF loading support;
- a legacy remote `model-viewer` module that is no longer actually used.

There is also a startup failure path involving `THREE.CapsuleGeometry` with the bundled Three.js version. Because the exception occurs while primitive thumbnails are being generated, initialization can abort before the later `pauseThreeRender()` call in `main.js`. That can leave the full-screen Three.js loop running underneath the 2D canvas.

The correct fix for this project direction is **not** to patch or pause that renderer. It is to remove the 3D subsystem from the current application entirely.

## 2.2 Current 2D rendering cost

While drawing, each accepted mouse movement does this conceptually:

1. append a point to the active stroke;
2. mark the whole canvas dirty;
3. the animation loop clears the canvas;
4. the renderer iterates every historical stroke;
5. for each stroke, it iterates every stored point and rebuilds the path;
6. it strokes every path again;
7. because `isDirty` is reset to `isDrawing`, this repeats on the next animation frame for the entire duration of the stroke.

If the drawing contains `N` historical points, drawing a tiny new segment still causes approximately `O(N)` historical path work on each rendered frame.

This is the central scaling problem addressed by item 2.

## 2.3 Current point-storage cost

`window.mousemove` currently adds a world-coordinate `{x, y}` point on every drawing event.

The same physical movement is also captured again for recognition in `activeRecognitionStroke.points`, so an active stroke temporarily has two point streams.

Problems:

- event frequency determines data size rather than visual/geometric need;
- high polling-rate mice can create unnecessarily dense strokes;
- long straight or smooth segments retain many redundant points;
- every permanent point increases future redraw cost;
- every permanent point increases save serialization size;
- every permanent point increases persistent browser storage use;
- recognition receives more points than it generally needs;
- `{x, y}` JavaScript objects carry considerably more overhead than the two numeric values alone.

The first fix should reduce the **number of points** before considering more invasive storage encodings.

---

# 3. Implementation order

Implement in this order:

1. Establish a baseline and safety checks.
2. Remove 3D completely.
3. Refactor 2D rendering so active drawing is incremental.
4. Add spatial point sampling and conservative post-stroke simplification.
5. Remove duplicate recognition capture where safe.
6. Run recognition + persistence + rendering regression tests.
7. Measure the result before considering any additional optimization.

This order matters. Removing 3D first makes the renderer simpler: the 2D canvas no longer needs transparency over a WebGL background or mode-dependent rendering behavior.

---

# 4. Phase 0 — Baseline and safety measurements

Before modifying code, record a small reproducible baseline.

## 4.1 Functional baseline

Confirm the current 2D behavior that must survive:

- left mouse draws;
- middle mouse pans;
- mouse wheel zooms around the pointer;
- Space starts/continues drawing from the current cursor position;
- brush-size slider works;
- wheel-over-brush-control works;
- Triangle count works;
- Square/Rectangle count works;
- Circle/Ellipse count works;
- clear works;
- autosave works;
- reload restores saved strokes;
- PNG export still captures the full world-space drawing rather than only the viewport.

## 4.2 Recognition baseline

Run all current Node-compatible recognition stress suites before and after changes. At minimum:

- `tests/stress-cluster.js`
- `tests/stress-cluster2.js`
- `tests/stress-hud.js`
- `tests/stress-session.js`
- `tests/stress-accuracy.js`
- any gate/probe suites that are currently part of normal validation.

Record pass/fail totals before editing.

## 4.3 Resource baseline

Use the same browser/window size and the same test drawing for comparisons.

Measure separately:

- idle tab;
- continuously drawing on a nearly empty canvas;
- continuously drawing after loading a large drawing;
- panning a large drawing;
- zooming a large drawing.

Use Firefox `about:processes` or equivalent so the Art Trainer tab can be separated from Firefox's total multi-process usage.

Suggested test document sizes:

- small: ~100 strokes;
- medium: ~1,000 strokes;
- large: enough strokes/points to make the current redraw slowdown obvious.

Do not use a performance result from the entire Firefox parent process as the app's number.

---

# 5. Phase 1 — Completely remove the current 3D mode

## 5.1 Desired end state

After this phase:

- there is exactly one graphics system: Canvas 2D;
- no WebGL context is created;
- no Three.js code is loaded;
- no GLTF loader is loaded;
- no OrbitControls code is loaded;
- no 3D thumbnail renderers are created;
- no `.glb` / `.gltf` upload UI exists;
- Tab no longer toggles modes or suppresses its normal browser behavior;
- the 2D canvas is always the active drawing surface;
- the remaining 2D UI no longer carries `hide-in-3d` / `show-in-3d` semantics.

This should be a genuine removal, not a hidden feature flag.

## 5.2 `index.html` changes

Remove:

- remote `model-viewer` `<script type="module">` tag;
- `#three-container`;
- 3D drawer toggle button;
- `#reference-drawer` and all 1D/2D/3D/custom-model galleries inside it;
- `.glb`/`.gltf` file input;
- “Load Model” UI;
- `#parameters-panel` and `#parameters-content`;
- `lib/three.min.js` script include;
- `lib/OrbitControls.js` script include;
- `lib/GLTFLoader.js` script include;
- `js/parametric.js` script include.

Clean remaining 2D elements:

- remove `hide-in-3d` from the custom cursor;
- remove `hide-in-3d` from Save;
- remove `hide-in-3d` from Clear;
- remove `hide-in-3d` from the brush toolbar.

Preserve:

- `lib/pdollar.js` for the current recognition code path/data type dependency;
- `js/shape-classifier.js`;
- `js/main.js`;
- all 2D HUD elements;
- storage warning;
- Save/Clear/brush controls.

## 5.3 `css/style.css` changes

Delete styles that only support the removed viewer/reference system:

- `body.mode-3d .hide-in-3d`;
- `body:not(.mode-3d) .show-in-3d`;
- `#three-container`;
- `.top-right-drawer-btn` and its states;
- `.reference-drawer` and its open state;
- `.parameters-panel`;
- `.parameters-content`;
- `.param-group` and parameter-slider rules;
- `.drawer-header` rules if no remaining 2D component uses them;
- `.reference-gallery` rules;
- `.primitive-grid` / reference model tile rules;
- `.reference-model-container` rules;
- reference Use/Delete buttons;
- add-reference button styles;
- any remaining selector whose only consumer was the removed 3D/reference DOM.

Do **not** blindly delete generic `.ui-element` or backdrop styles used by surviving 2D controls.

After the removal, audit unused CSS selectors once against the new `index.html` and `main.js`.

## 5.4 `js/main.js` changes

Remove 3D state and branches:

- `is3DMode`;
- `if (is3DMode) return` recognition guard;
- 3D-specific cursor branch;
- 3D-specific mouse-up branch;
- entire Tab mode-toggle handler;
- body `.mode-3d` manipulation;
- canvas `pointer-events-none` manipulation;
- `pauseThreeRender` / `resumeThreeRender` calls;
- 3D-mode background/transparency logic from rendering.

Remove reference viewer DOM lookups:

- drawer;
- drawer toggle;
- add reference button;
- upload input;
- custom reference gallery;
- 1D gallery;
- 2D gallery;
- 3D gallery.

Remove reference/model functions and initialization:

- drawer toggle handler;
- upload handler;
- `addModelToDrawer()`;
- primitive thumbnail population loop;
- calls to `generateThumbnail()`;
- calls to `loadParametricShape()`;
- calls to `loadCustomModel()`;
- the final initial `pauseThreeRender()` block.

Remove `loadBase64AsBlobUrl()` if it has no surviving 2D caller. It is currently unused and belongs to the old reference/model flow.

### Background handling after 3D removal

The current 2D renderer paints a translucent black rectangle because it was dimming the 3D layer underneath.

Once the WebGL layer is gone, use a normal opaque 2D background strategy. The implementation should preserve the same visible dark canvas appearance without compositing over a hidden layer.

Do not keep a semitransparent “3D dimmer” operation in the hot drawing path.

## 5.5 Delete runtime files that become unused

Delete from the active project:

- `js/parametric.js`
- `lib/three.min.js`
- `lib/OrbitControls.js`
- `lib/GLTFLoader.js`
- `js/cubeData.js` (already documented as orphaned legacy 3D data)

This removes roughly 700+ KB of uncompressed local JavaScript/addon files before compression, plus all associated runtime initialization.

## 5.6 Documentation cleanup

Update `docs/PROJECT_OVERVIEW.md` so it describes a 2D-only application and no longer claims the Three.js viewer is part of the runtime.

Update stale implementation references in `docs/shape_detection_overhaul.txt` where `is3DMode` / Tab-mode behavior is described as if it still exists.

The curriculum file `docs/fundamentals.txt` should **not** have every mention of “3D form” erased merely because the viewer is removed. Drawing cubes, cylinders, organic forms, perspective boxes, etc. on a 2D canvas is still valid art training. Distinguish “3D concepts to draw” from “the removed WebGL 3D viewer mode.”

The generated/historical `single_file_repo` snapshot should either:

- be regenerated to match the new 2D-only source if it is intended to stay authoritative; or
- be removed/clearly marked archival so future work does not accidentally use its stale 3D implementation as current code.

Do not leave a second apparently-current copy of the old 3D code in the repo without explanation.

## 5.7 3D-removal acceptance tests

The phase is complete only if all of these are true:

- searching active runtime source for `THREE` returns no hits;
- searching active runtime source for `OrbitControls` returns no hits;
- searching active runtime source for `GLTFLoader` returns no hits;
- searching active runtime source for `parametric` returns no runtime dependency;
- searching active runtime source for `is3DMode` returns no hits;
- searching active runtime source for `mode-3d` returns no hits;
- searching active runtime source for `three-container` returns no hits;
- searching active runtime source for `.glb` / `.gltf` returns no viewer functionality;
- opening `index.html` directly via `file://` produces no console errors;
- no WebGL context exists for the page;
- drawing/zoom/pan/Save/Clear/recognition all still work;
- Tab is no longer intercepted by the app.

---

# 6. Phase 2 — Stop full-history redraws while actively drawing

## 6.1 Objective

Change active drawing from:

> “new point arrives → redraw every point ever drawn”

into:

> “new accepted point arrives → draw only the new segment.”

A full historical redraw should happen only when the existing raster can no longer be reused, such as camera transform or resize.

## 6.2 Recommended rendering architecture for this pass

Use an **event-driven single-canvas renderer with incremental stroke segments**.

Do not jump immediately to a complex tiled infinite-canvas cache. The current app can obtain the biggest win with much less code and much lower correctness risk.

### Keep the vector model as the source of truth

`strokes[]` remains the authoritative persistent drawing data.

The visible Canvas 2D bitmap is only a cached presentation of that data.

This means:

- autosave can still serialize `strokes`;
- PNG export can still render from `strokes`;
- resize/pan/zoom can still reconstruct the screen from `strokes`;
- point simplification in Phase 3 can still reduce persistent data.

### Add two rendering paths

#### A. Incremental segment path — normal active drawing

When a new point is accepted during a stroke:

1. calculate its world position once;
2. append it to the active stroke;
3. draw only the segment from the previous accepted point to the new point;
4. do not clear the canvas;
5. do not iterate historical strokes;
6. do not schedule a full-scene redraw merely because one segment was added.

With a stable camera, the historical pixels already on the canvas are valid and should be left alone.

This changes active drawing work from roughly `O(all historical points)` per frame to approximately `O(1)` drawing work per accepted new point.

#### B. Full redraw path — invalidating operations only

A full vector replay is still required when screen mapping changes or the cached pixels are invalidated.

Full redraw triggers should include:

- initial load;
- restored saved drawing;
- window resize;
- pan movement;
- zoom change;
- clear;
- any future operation that mutates historical geometry globally.

During a full redraw:

1. clear/fill the canvas background;
2. set camera transform;
3. iterate stored strokes;
4. reconstruct their paths;
5. draw them once;
6. leave the resulting pixels in place until another invalidation.

### Coalesce full redraws

Pan and wheel events can arrive faster than the display refresh.

Do not perform a complete redraw directly for every event.

Instead:

1. mark a full redraw as required;
2. if no redraw frame is already scheduled, request one animation frame;
3. multiple input events before that frame update camera state but do not schedule additional frames;
4. the scheduled frame redraws once using the latest camera state;
5. clear the scheduled flag.

This preserves smooth interaction while preventing redundant full redraws within one display frame.

## 6.3 Remove the perpetual `render()` polling loop

The current `render()` calls `requestAnimationFrame(render)` forever, even when no visual work is needed.

Once rendering is explicitly event-driven, there is no reason for the 2D renderer to poll continuously.

Replace the forever-loop model with:

- direct incremental drawing for newly accepted segments;
- one-shot scheduled animation frames only for full redraws that actually need to occur.

This is part of the rendering refactor rather than a separate optimization project.

## 6.4 Active-stroke data handling

The current code inserts `currentStroke` into `strokes` at stroke start. That can remain if useful, because a camera change during an active stroke then allows a full redraw to include the already-recorded portion of the stroke.

Rules:

- stable camera + new point: draw only newest segment;
- camera changed: request full redraw; `strokes` already contains the active stroke so its whole current geometry is reconstructed;
- after that redraw: subsequent accepted points again use incremental segments.

This keeps the model simple and resilient to zoom/pan events occurring during a stroke.

## 6.5 Brush-size handling

Changing the brush-size slider affects future strokes, not historical stroke widths.

Therefore changing brush size should update:

- displayed size;
- custom cursor size;
- future stroke width;

It should **not** force a full historical canvas redraw unless some separate visual behavior truly needs it.

## 6.6 Cursor handling

The custom cursor is already DOM/CSS-based, which is good.

Keep cursor movement outside Canvas 2D redraw logic so mouse movement that is not drawing does not cause a canvas redraw.

After 3D removal, remove the `is3DMode` condition and simply update the cursor normally.

## 6.7 Pan behavior

Panning changes every stroke's screen location, so a full redraw is still correct.

For this phase:

- update `cameraX/cameraY` on input;
- request/coalesce a full redraw;
- do not attempt viewport culling or tile reuse yet.

A future viewport-culling/tile system can make large-drawing pan faster, but it is deliberately outside this three-item pass.

## 6.8 Zoom behavior

Zoom similarly invalidates all cached screen pixels.

For this phase:

- keep cursor-centered zoom mathematics unchanged;
- request/coalesce one full redraw using the newest scale/camera state;
- keep brush cursor scaling behavior unchanged.

## 6.9 Resize behavior

Canvas resize destroys its bitmap, so it must trigger a full redraw after resetting canvas pixel dimensions and DPR transform.

Be careful that Canvas 2D state resets when width/height changes.

The redraw helper should always re-establish required state (`lineCap`, `lineJoin`, transforms, etc.) rather than relying on state left over from before the resize.

## 6.10 Loading and clearing

### On startup / restored drawing

After loading `strokes` from storage, perform one full redraw.

### On clear

- clear `strokes`;
- reset recognition as currently required;
- clear/fill the visible canvas exactly once;
- do not start a new perpetual animation loop.

## 6.11 Preserve PNG export independence

Do not change PNG export to screenshot the visible cached canvas.

The export must continue to reconstruct output from the vector `strokes` data so it remains independent of:

- viewport position;
- zoom;
- current screen dimensions;
- whether historical strokes are currently on-screen.

## 6.12 Optional Path2D caching — benchmark before adding

A second-level optimization for full redraws is to cache a `Path2D` for each completed stroke so the JavaScript layer does not rebuild every path from every point on each pan/zoom redraw.

However, it has tradeoffs:

- it adds another representation of stroke geometry in memory;
- Path2D objects cannot be directly serialized to localStorage;
- caches must be reconstructed after load;
- the browser still needs to rasterize the paths each full redraw.

Therefore do **not** make Path2D caching the first implementation requirement.

First measure the incremental renderer + Phase 3 point reduction. Add Path2D caching only if pan/zoom full redraw remains a meaningful bottleneck after those changes.

## 6.13 Rendering acceptance criteria

Functional:

- normal drawing looks the same at ordinary viewing scale;
- historical strokes do not flicker or disappear while adding a new stroke;
- pan remains correct;
- cursor-centered zoom remains correct;
- resize reconstructs the drawing correctly;
- changing brush size does not alter old strokes;
- clear works;
- restored drawings render correctly;
- PNG export remains correct.

Performance:

- on a large drawing, adding a new segment must no longer iterate all historical stroke points on every frame;
- idle 2D rendering should not run an unconditional forever `requestAnimationFrame` loop;
- pan/zoom may still require full redraw in this phase, but redundant events within one display frame should be coalesced.

---

# 7. Phase 3 — Reduce permanent point count safely

## 7.1 Objective

Stop treating every browser mouse event as geometrically important.

The stored stroke should contain enough information to preserve the visible curve, but not thousands of redundant samples caused solely by event frequency.

The optimization must be **spatial**, not time/event-count based.

## 7.2 First layer: minimum-distance sampling while drawing

Before appending a new permanent point, compare it with the last accepted point.

Use distance in **screen-equivalent CSS pixels**, not a fixed world-unit distance.

Reason:

- world coordinates scale with zoom;
- a fixed world threshold would simplify differently at different zoom levels;
- the desired criterion is visual/geometric precision on screen.

Conceptually:

- choose a small CSS-pixel threshold;
- convert that threshold to world-space using the current zoom scale, or compare world-space distance multiplied by scale;
- if movement is below the threshold, do not append another permanent point;
- if movement is at/above the threshold, accept it and draw the new segment.

### Threshold selection

Do not hardcode an aggressive value without testing.

Start conservatively around subpixel-to-one-pixel territory and test several values, for example:

- ~0.35 CSS px;
- ~0.5 CSS px;
- ~0.75 CSS px;
- ~1.0 CSS px.

The chosen default should be the largest threshold that produces no meaningful visual degradation and no recognition regression on real hand-drawn samples.

The threshold should not be tied directly to browser event frequency.

## 7.3 Always preserve important points

Even with distance filtering:

- preserve the first point;
- preserve the latest endpoint on stroke finish;
- do not let a very short stroke become empty accidentally;
- handle a click/tap-like stroke consistently with current behavior;
- never produce duplicate consecutive coordinates if they can be avoided.

At mouse-up/Space release, evaluate the raw final pointer position and include it if needed so the stored stroke terminates where the user actually released.

## 7.4 Second layer: conservative post-stroke simplification

Distance filtering removes high-frequency near-duplicates, but long straight/smooth lines can still contain many points.

After a stroke ends, run a conservative polyline simplification pass on the persistent display stroke.

Recommended family: **Ramer–Douglas–Peucker (RDP)** or an equivalent bounded-error polyline simplifier.

### Why after stroke end

Do not aggressively replace already-rasterized active points while drawing. With the Phase 2 incremental renderer, altering an earlier segment after it has been painted could leave stale pixels until the next full redraw.

Instead:

1. spatially filter incoming points during the live stroke;
2. render those accepted points incrementally;
3. at stroke end, retain a recognition-safe point set for the recognizer;
4. simplify the persistent `currentStroke.points` array;
5. store the simplified points for future redraw/save/export.

A tiny subpixel simplification error is acceptable only if it is visually indistinguishable at the intended scale.

### Error tolerance

Use a conservative tolerance expressed as screen-equivalent distance, converted to world units using stroke/capture zoom metadata.

Do not choose a tolerance that visibly corners smooth curves or changes hand-drawn primitive classification.

Record the chosen tolerance as a named constant with a comment explaining that it is a maximum geometry-error budget, not arbitrary compression.

## 7.5 Recognition must be protected from simplification regressions

The recognizer should not blindly consume a heavily simplified storage polyline until its accuracy is proven.

Recommended rollout:

### Stage A — safest

- live stroke collects the spatially filtered point sequence;
- recognition receives that pre-RDP sequence;
- persistent display/storage points are RDP-simplified after the recognition payload has been prepared;
- recognition tests verify parity.

This means recognition gets fewer points than today because ultra-close raw mouse events are gone, but it still sees a denser and more faithful polyline than the final storage representation.

### Stage B — only after evidence

If stress tests and real samples show no regression, consider feeding the same simplified representation to recognition as well.

Do not assume this is safe without measurement because the classifier calculates hulls, closure, edge structure and ellipse-fit metrics from point geometry.

## 7.6 Remove the duplicate active recognition capture

Today the app separately executes:

- `currentStroke.points.push(...)` for display/storage;
- `activeRecognitionStroke.points.push(...)` for recognition.

That duplicates coordinates throughout the entire active stroke.

Refactor toward one geometric capture path:

1. compute the world coordinate once per input event;
2. run the spatial acceptance test once;
3. if accepted, append it to the active visual stroke;
4. update any recognition bbox/timing metadata from the same accepted coordinate;
5. when the stroke ends, construct the recognition payload from the accepted pre-simplification point sequence;
6. hand/post that payload to the worker/fallback engine;
7. simplify the persistent visual stroke after the recognition-safe data has been secured;
8. release temporary recognition-only data immediately when no longer needed.

### Worker vs fallback caution

`worker.postMessage()` structured-clones the payload, so once the post completes the main thread can safely simplify/release its local temporary representation.

The main-thread fallback does **not** automatically clone data. Ensure the fallback owns an immutable copy or otherwise cannot observe subsequent mutation of the persistent stroke array while its 700 ms batch buffer is waiting.

Do not accidentally introduce a bug where RDP simplification mutates the same array the fallback recognizer is holding.

## 7.7 Bounding-box metadata

The current recognition stroke updates `bbox` incrementally.

Preserve this efficient approach using the accepted spatial samples, while also ensuring the final release point is included if it extends the bounds.

Do not rescan every point merely to rebuild the bbox at mouse-up unless testing shows that simplification requires a separate persistent-stroke bbox for future features.

## 7.8 Do not switch to typed arrays in the first pass

A future memory optimization could replace arrays of `{x, y}` objects with a more compact representation such as:

- flat numeric arrays;
- chunked `Float32Array` data;
- delta-encoded coordinates.

That can reduce per-point JavaScript-object overhead, but it would touch:

- drawing;
- recognition payloads;
- localStorage serialization;
- existing saved-data compatibility;
- PNG export;
- tests.

The higher-value and lower-risk first step is to reduce the point count itself.

Only consider a compact binary/numeric representation if memory remains a real problem after spatial filtering + simplification.

## 7.9 Existing saved drawings

Do not require migration to open existing data.

Old saved strokes are simply denser arrays of `{x, y}` points and should continue rendering normally.

Optional behavior after load:

- initially leave old saved strokes untouched for maximum safety;
- new strokes use the optimized representation;
- if a later explicit migration is desired, build it separately with versioned storage and a backup path.

Do not silently rewrite all legacy localStorage drawing data during this optimization pass.

## 7.10 Shape-recognition regression testing

After adding point filtering/simplification:

1. run every existing stress suite;
2. compare exact count/precision/recall results with baseline;
3. create real manual samples at multiple zoom levels;
4. specifically test shapes near classifier boundaries.

Manual sample matrix should include:

- small triangle;
- large triangle;
- rotated triangle;
- square;
- wide rectangle;
- tall rectangle;
- circle;
- elongated ellipse;
- rough hand-drawn versions of all above;
- multiple-stroke rectangle/square;
- nested circle inside square;
- intentionally invalid X/L/arc/squiggle/blob;
- very slow stroke;
- very fast stroke;
- high mouse-event-rate stroke;
- same apparent shape drawn at multiple zoom levels.

No point-density optimization ships if it introduces meaningful new false positives, misses, or duplicate counts.

## 7.11 Visual fidelity tests

Compare original point stream vs simplified stored stream by rendering both at:

- 25% view;
- 100%;
- 200%;
- a high diagnostic zoom.

At normal intended drawing magnification, differences should be visually negligible.

Diagnostic high zoom can reveal the mathematical simplification error, but it should remain within the chosen bounded tolerance.

Pay particular attention to:

- tight corners;
- small circles;
- very short strokes;
- fast curves;
- sharp direction reversals;
- thin 1 px strokes.

## 7.12 Point-reduction metrics

Instrument or test representative strokes and record:

- raw input events;
- accepted spatial samples;
- final stored points after simplification;
- reduction percentage;
- recognition result before/after;
- visible maximum deviation.

Test at least:

- long straight line;
- slow straight line;
- fast straight line;
- circle;
- ellipse;
- zig-zag;
- scribble;
- detailed curved stroke.

Expected behavior:

- straight/smooth strokes should compress dramatically;
- detailed/rapidly changing strokes should retain more points because those points actually encode geometry.

The optimization should be geometry-aware rather than forcing every stroke to the same number of points.

---

# 8. Interaction between Phase 2 and Phase 3

These two optimizations should be designed together because point acceptance becomes the natural boundary for incremental rendering.

Recommended live-input pipeline:

1. pointer/mouse movement arrives;
2. convert to world coordinate once;
3. decide whether the movement is spatially significant enough to accept;
4. if rejected, update cursor state only and stop;
5. if accepted:
   - append the accepted point;
   - update recognition metadata;
   - draw one new canvas segment;
6. on stroke end:
   - force inclusion of a meaningful final endpoint if necessary;
   - prepare recognition-safe data;
   - send/queue recognition;
   - simplify persistent stored points;
   - mark session as changed;
   - do **not** replay the entire scene merely because the stroke ended.

Camera-transform pipeline:

1. pan/zoom changes camera state;
2. request a coalesced full redraw;
3. scheduled frame clears/reconstructs visible canvas from the vector source of truth;
4. after the redraw, ordinary drawing resumes incremental segment updates.

This keeps the system understandable: **incremental when camera is stable; full replay only when the camera invalidates the bitmap.**

---

# 9. Failure modes to guard against

## 9.1 Missing segment after distance filtering

Cause: final mouse-up point is not accepted because it is below threshold.  
Mitigation: explicitly consider the release point and preserve the true endpoint when necessary.

## 9.2 Dot/very short stroke disappears

Cause: simplifier collapses a tiny stroke below two usable points.  
Mitigation: special-case very short strokes and preserve minimum representation consistent with current renderer behavior.

## 9.3 Recognition changes after storage simplification

Cause: recognizer reads the same mutable array that RDP later replaces.  
Mitigation: recognition gets an immutable/copied pre-simplification payload, especially in main-thread fallback mode.

## 9.4 Old pixels remain after modifying an already-painted active path

Cause: online simplification rewrites previous vertices after segments were incrementally painted.  
Mitigation: avoid aggressive active-path rewrites; perform RDP after stroke end.

## 9.5 Pan/zoom causes tearing or stale view

Cause: direct full redraws compete with rapid input events.  
Mitigation: coalesce camera invalidations into one scheduled redraw per display frame.

## 9.6 Canvas resize loses drawing

Cause: changing `canvas.width/height` clears bitmap/state.  
Mitigation: reapply DPR/state and immediately schedule a full vector redraw.

## 9.7 3D code remains accidentally reachable

Cause: removing UI but leaving scripts/globals.  
Mitigation: delete scripts/files and verify source searches, not just visual absence.

## 9.8 `file://` path regresses

Cause: refactor introduces module/fetch/server assumptions.  
Mitigation: final acceptance test must open the app by double-clicking `index.html` with no server.

---

# 10. Verification matrix

| Area | Test | Expected result |
|---|---|---|
| Startup | Open `index.html` via `file://` | No console error; 2D app works |
| 3D removal | Inspect DOM | No 3D container/drawer/parameter UI |
| 3D removal | Inspect loaded scripts | No Three.js/OrbitControls/GLTFLoader/model-viewer/parametric |
| 3D removal | GPU | No WebGL renderer/context from Art Trainer |
| Keyboard | Press Tab | App no longer toggles mode or prevents normal Tab behavior |
| Draw | Long stroke on empty document | Smooth appearance |
| Draw | Long stroke on large document | Historical scene is not replayed for every new segment |
| Idle | Stop interacting | No unconditional 2D forever render loop |
| Pan | Middle-drag | Correct camera movement; redraws coalesced |
| Zoom | Wheel | Cursor-centered zoom preserved |
| Resize | Resize browser | Drawing reconstructs correctly |
| Storage | Draw, wait/save/reload | Saved drawing restores |
| Legacy storage | Load pre-optimization stroke JSON | Old dense strokes still render |
| Export | Save PNG | Full drawing bounds/export unchanged |
| Clear | Clear drawing | Canvas and stroke model reset correctly |
| Recognition | Existing automated suites | Same pass criteria as baseline |
| Recognition | Manual primitives | Counts remain correct |
| Sampling | Straight line | Large point reduction, no visual change |
| Sampling | Curved/detailed line | More points retained where geometry requires them |
| Memory | Long drawing session | Point growth materially lower than baseline |

---

# 11. Performance success criteria

Avoid promising a fixed CPU/RAM percentage because browser behavior, monitor refresh rate, DPR, drawing size and hardware all affect measurements.

Use structural success criteria first:

## 11.1 3D

- Zero Three.js render frames.
- Zero Art Trainer WebGL renderer allocation.
- Zero procedural thumbnail rendering.
- Zero 3D dependencies loaded.

## 11.2 Active 2D drawing

Before:

- every render during an active stroke loops through the full drawing history.

After:

- a stable-camera accepted point paints only one new segment;
- historical full replay is not part of normal point input.

This changes the hot path from history-size-dependent work to near-constant per-point drawing work.

## 11.3 Point count

Measure reduction rather than choose a target blindly.

Desired trend:

- long straight/smooth strokes: very large reduction;
- ordinary curves: substantial reduction;
- complex scribbles/details: smaller reduction because geometry is genuinely complex;
- recognition accuracy: no meaningful regression.

## 11.4 Idle behavior

After 3D removal + event-driven 2D rendering, the app should have no graphics render loop that intentionally redraws or polls continuously while completely idle.

Other browser activity may still exist, but Art Trainer's own graphics architecture should be dormant when nothing changes.

---

# 12. Recommended implementation commits / checkpoints

Even if implemented in one working session, keep conceptual checkpoints so regressions are easy to isolate.

## Checkpoint A — 3D removal only

Changes:

- delete 3D DOM/CSS/JS/runtime libraries;
- remove Tab mode logic;
- leave 2D renderer/point capture otherwise unchanged.

Validate all 2D features + recognition tests.

## Checkpoint B — event-driven incremental renderer

Changes:

- replace active full-history redraw behavior with incremental segment drawing;
- introduce scheduled/coalesced full redraw only for invalidation events;
- remove perpetual 2D render polling.

Validate visual behavior, pan/zoom/resize/load/export.

## Checkpoint C — spatial sampling

Changes:

- minimum-distance acceptance;
- one world-coordinate conversion path;
- final endpoint handling.

Run all recognition tests + manual samples.

## Checkpoint D — post-stroke simplification + recognition decoupling

Changes:

- conservative RDP/storage simplification;
- immutable pre-simplification recognition payload;
- remove redundant active recognition point stream where safe.

Run all tests again and compare point-count/memory results.

Do not proceed from one checkpoint to the next while a regression remains unexplained.

---

# 13. Files expected to change during implementation

## Modify

- `index.html`
- `css/style.css`
- `js/main.js`
- `docs/PROJECT_OVERVIEW.md`
- `docs/shape_detection_overhaul.txt` as needed to remove stale current-runtime 3D instructions
- tests only if new renderer/sampling-specific regression coverage is added

## Delete

- `js/parametric.js`
- `js/cubeData.js`
- `lib/three.min.js`
- `lib/OrbitControls.js`
- `lib/GLTFLoader.js`

## Preserve

- `js/shape-classifier.js`
- `js/recognizer.worker.js`
- `lib/pdollar.js` for now
- existing recognition test corpus
- `docs/fundamentals.txt` art curriculum content, including legitimate 3D-form drawing concepts

## Review / regenerate or archive

- `single_file_repo/art-trainer_20260807_174335.txt`

It contains an old full-project snapshot including the 3D implementation. It should not masquerade as current source after the removal.

---

# 14. Final acceptance gate for this three-item pass

The pass is complete when:

1. **3D is actually gone** from the active application and no WebGL/Three.js resources are created.
2. **Normal active drawing no longer redraws all historical strokes for each frame/point.**
3. **Input point density is spatially controlled**, redundant points are reduced, and persistent strokes are conservatively simplified.
4. Existing saved drawings remain readable.
5. PNG export remains correct.
6. Triangle/Square/Circle lifetime recognition behaves at least as well as the established baseline tests.
7. The app still works by directly opening `index.html` with `file://`.
8. No unrelated feature work (including the lifetime stroke-length counter) has been mixed into this pass.
9. Resource measurements are repeated using the same baseline scenarios and show the expected structural improvement, especially in idle GPU usage and large-canvas active drawing.

---

# 15. What should be evaluated only after this pass

After items 1–3 are implemented and measured, reassess the remaining bottlenecks from real profiler data rather than assuming their old ranking remains unchanged.

The likely next large-drawing concern will be full redraws during **pan/zoom**, because those operations still intentionally replay all stored strokes. At that point, viewport culling, spatial indexing, Path2D caching, or world-tile caching can be evaluated using actual post-optimization measurements.

Do not build those systems preemptively into this pass; first capture the gains from removing WebGL, incremental active rendering, and reducing stored geometry.
