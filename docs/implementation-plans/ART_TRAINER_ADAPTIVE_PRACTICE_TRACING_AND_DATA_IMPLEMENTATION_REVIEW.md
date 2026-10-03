# Art Trainer implementation review

Date: October 2, 2026

Reviewed Luna's **Implementation Coding** chat, its implementation report, the current working-tree changes, and the original implementation plan. Application code was not changed during this review. Reproduction runs used synthetic data and in-memory storage; they did not replace the user's browser data.

**Disposition: changes required before acceptance.** The existing 69 JavaScript test files all exit successfully, but additional checks reproduced eight defects. These are separate from the browser and detector qualification gaps already disclosed in Luna's report.

## Verified checks and limitations

- Re-ran every `tests/*.js` file, in name order, with `C:\Program Files\nodejs\node.exe`: **69 files, zero nonzero exits**. This count includes helper and diagnostic files, so it must not be described as 69 independent acceptance scenarios.
- `git diff --check` passes. Git emits line-ending conversion warnings, which are not whitespace-check failures.
- Inspected classic-script loading, the transparent ink canvas and stationary reference layer, adaptive selection, raw-attempt evaluation, normal/form recognition integration, storage fallback, terminal accounting, backup codecs, restore journaling, and reset integration.
- Ran additional direct module checks in a browser-global Node VM, plus extensions of the existing runtime smoke harness. These exposed the findings below.
- Real-browser `file://` acceptance remains unverified. Luna reported Chrome/Edge GPU startup failures. This review's browser tool rejected `file://` navigation because its URL policy allows only HTTP and HTTPS. No security bypass or alternate protocol workaround was attempted. Node VM results do not establish browser rendering, download, or reload behavior.

## Findings

### R1 — P1: Memory fallback is mistaken for durable storage success

Locations: [storage-adapter.js](C:/Users/taifalbadri/Desktop/art-trainer/js/storage-adapter.js:44), [data-transaction.js](C:/Users/taifalbadri/Desktop/art-trainer/js/data-transaction.js:56), [prompt-session.js](C:/Users/taifalbadri/Desktop/art-trainer/js/prompt-session.js:53), [main.js](C:/Users/taifalbadri/Desktop/art-trainer/js/main.js:210).

The adapter catches native storage write failures and saves the value in an in-memory overlay without throwing. Its `getItem` returns that overlay first. Existing callers consequently interpret a normal return or a read-back match as proof of persistence. The restore code checks `writeAvailable` while applying selected keys, but does not check it after writing the committed marker or deleting the journal. Prompt-session persistence and the participating store flushes similarly report success for overlay-only writes.

**Reproduction A:** Use the real storage adapter and transaction modules with a synthetic native store that throws only when the import journal is written with `phase: "committed"`. Restore a valid preferences section. The selected preferences save, but the committed marker fails.

Observed result:

```text
restore: ok=true, status="committed"
adapter: writeAvailable=false
native journal: phase="prepared"
native imported preferences: present
fresh-adapter startup recovery: phase="prepared"
native imported preferences after recovery: absent
```

The UI's success path immediately reloads; startup then rolls back the restore it just announced as successful.

**Reproduction B:** Save an active prompt successfully, then make native writes throw before `prepareTerminal`. Both `prepareTerminal(...).persisted` and `markTerminalAccounted(...)` return true. The native session still has no pending terminal event. Reload cannot recover that outcome from the purportedly saved session. The application can also continue to later prompts while terminal data exists only in memory.

**Required fix:** Give persistence-critical callers an explicit durable-write/read contract that cannot be satisfied by the overlay. Preserve useful in-memory fallback for drawing and export, but make all participating flushes and prompt persistence report native write failure accurately. Verify the prepared and committed journal markers durably. Do not announce a committed restore until the durable commit point is reached. After a durable commit, cleanup failure must retain a committed journal for roll-forward rather than enter the pre-commit rollback path. Keep pending terminal recovery metadata until all affected stores and the session acknowledgement are durably saved.

**Regression coverage:** Quota failure at each journal phase, each selected-key write, journal cleanup, terminal preparation, each terminal store flush, and session acknowledgement; then construct fresh adapters and stores to simulate reload. Also confirm that ordinary live-data export still works with unsaved in-memory changes.

### R2 — P1: Selecting Line or Angle can generate a 3D form

Locations: [main.js](C:/Users/taifalbadri/Desktop/art-trainer/js/main.js:697) and [main.js](C:/Users/taifalbadri/Desktop/art-trainer/js/main.js:757).

The UI hides the dimension selector for Line/Angle while retaining the saved dimension, as planned. Candidate generation, however, excludes both categories when that saved mode is `3d`. It then generates shape candidates because `mode === '3d'`, the category filter rejects them, and the fallback generator is called without a category constraint.

**Reproduction:** With category `line` or `angle`, saved mode `3d`, profile `varied`, and seed 5, call the actual `adaptivePromptCells` function and the selection/fallback path.

```text
Line: 96 candidates, all family="form"; selected=null; fallback family="form"
Angle: 96 candidates, all family="form"; selected=null; fallback family="form"
```

**Required fix:** Use an effective generation dimension of `2d` for Line and Angle, while preserving the user's saved Shape/Mixed dimension. Enforce the category in every fallback path as well.

**Regression coverage:** Start each category after previously saving each dimension, including reload. Assert every Line target is a direction and every Angle target is a corner, and switching back to Shape restores the saved dimension.

### R3 — P1: Realistically sampled perfect corners do not complete

Location: [attempt-evaluator.js](C:/Users/taifalbadri/Desktop/art-trainer/js/attempt-evaluator.js:25).

`bestCorner` evaluates each point using only its immediate predecessor and successor. Those short segments are treated as the full legs. It skips any triplet whose adjacent distances are below 6 px, even though ordinary mouse capture produces densely spaced points. It also assigns straightness a constant value of 1.

**Reproduction:** An ideal 90-degree corner with two 60 px legs scores 100% and passes when supplied as just three vertices. Supply the identical path sampled every 1 px: the evaluator returns `evidenceAvailable=false`, `accepted=false`, and `unsupported-or-unavailable`.

The runtime smoke harness was also exercised through `beginStroke`, densely sampled `appendStrokePoint`, and `finishStroke` with an exact generated corner. It retained 121 raw coordinate pairs, displayed a 100% approximation from the old similarity fallback, and left the prompt active. The displayed score and completion decision therefore disagree.

**Required fix:** Identify the vertex and fit both entire legs using bounded raw geometry. Measure full leg lengths, direction, ratio, deviation, and endpoints. Make the live score, acceptance decision, and learning summary use the same candidate and metrics; an old fallback percentage must not masquerade as the new acceptance score.

**Regression coverage:** The same corner at sparse, dense, and uneven sampling densities; rounded/bent legs; reversed direction; wrong angle or ratio; traced and freehand placement. Perfect geometry must not depend on mouse event spacing.

### R4 — P1: Tiny marks at polygon vertices count as a perfect completed shape

Locations: [attempt-evaluator.js](C:/Users/taifalbadri/Desktop/art-trainer/js/attempt-evaluator.js:23) and [main.js](C:/Users/taifalbadri/Desktop/art-trainer/js/main.js:3221).

Polygon coverage is measured at the reference vertices only. User-to-outline distance and the overall bounding box can both be perfect when nearly all of the actual outline is missing. This path directly completes primitive prompts without requiring normal recognition.

**Reproduction:** Use a 100-by-100 px square with vertices `(60,40)`, `(160,40)`, `(160,140)`, `(60,140)`. Supply four separate 5 px strokes along its boundary, one starting at each corner:

```text
(60,40) -> (65,40)
(160,40) -> (160,45)
(160,140) -> (155,140)
(60,140) -> (60,135)
```

Only 20 px of the 400 px perimeter was drawn. The evaluator returns `percent=100`, `quality=1`, `coverage=1`, `boundaryRms=0`, and `accepted=true`. This can also enter the learner as a perfect observation.

**Required fix:** Measure coverage along arc-length samples of the entire target outline, with per-edge support for polygons and appropriate closure/topology checks. Use the planned primitive size, proportion, and rotation gates. Keep candidate identification, scoring, completion, and learning consistent.

**Regression coverage:** Isolated corner marks, missing edges, open outlines, duplicated fragments, full outlines, and wrong topology for every primitive. Add multi-stroke positives so fixing this does not exclude legitimate construction.

### R5 — P1: Exact 3D tracing is evaluated against the original unscaled target

Locations: [main.js](C:/Users/taifalbadri/Desktop/art-trainer/js/main.js:1139), [main.js](C:/Users/taifalbadri/Desktop/art-trainer/js/main.js:3208), and [main.js](C:/Users/taifalbadri/Desktop/art-trainer/js/main.js:945).

The guide scales the form, but `queueFormPromptAnalysis` passes `latest.active.target` to the form matcher without the effective trace transform. `updatePromptApproximation` merely adapts that matcher result. Form evidence is captured by multiplying world coordinates by capture scale, rather than using the raw screen-space capture used by the new 2D evaluator. Existing form matching also normalizes position, so it does not enforce fixed-screen trace placement.

**Reproduction:** Generate Box template seed 41. Construct exact strokes from the template scaled by the default guide factor `320 / 220`.

```text
against original target: accepted=false, sizeOk=false, similarity=93
against effective scaled target: accepted=true, similarity=100
```

Scale 2 gives the same failure. Unscaled exact ink passes. This occurs at the default tracing width, independently of the dense-corner defect.

**Required fix:** Feed the effective transformed target and consistent capture-time screen geometry into form evaluation. Preserve existing form-specific acceptance while enforcing the required traced anchor. Keep target-revision stale-result protection when size or viewport fit changes. Apply the same rule to two-form prompts.

**Regression coverage:** Exact guide traces for all six forms and form pairs at the default width, smaller/larger widths, viewport fitting, DPR changes, and translated/zoomed cameras. Shifted ink must obey the documented freehand versus fixed-screen rules.

### R6 — P1: Scaling a corner leaves its authoritative leg-length array unchanged

Location: [prompt-geometry.js](C:/Users/taifalbadri/Desktop/art-trainer/js/prompt-geometry.js:75).

`scaleTarget` scales `leftLegCssPx`, `rightLegCssPx`, `overallScaleCssPx`, and the reference contours, but does not scale `match.legLengths`. `bestCorner` prefers that unchanged array over the scaled scalar lengths.

**Reproduction:** Generate a corner with two 60 px legs, then scale by `320 / 220`. The returned target has scalar left/right lengths of approximately 87.27 px but `legLengths=[60,60]`. Evaluate the exact transformed three-point guide with traced screen placement. Endpoint errors are all zero, yet the result is 90% and `accepted=false` because the measured size is compared with the old total of 120 px.

**Required fix:** Scale every authoritative length representation consistently, including `legLengths`. Prefer one canonical representation where practical so the fields cannot disagree. This is a separate correction from the dense-input fitting in R3.

**Regression coverage:** Uniform scaling and inverse scaling of generated and migrated corner targets. Verify scalar fields, arrays, contour geometry, scoring, and exact traced acceptance agree.

### R7 — P2: Master telemetry reset does not reset adaptive learning

Location: [main.js](C:/Users/taifalbadri/Desktop/art-trainer/js/main.js:2273).

The `all-telemetry` branch resets old stores and history, but never calls `adaptivePracticeStats.resetLearning()`. Its active-prompt rebase then records another adaptive exposure on top of the old model. The UI label says "Reset all counters and telemetry" and the plan explicitly includes adaptive learning in this reset.

**Reproduction:** Extend the existing runtime smoke harness, record an additional adaptive shown event, and invoke `performResetDomain('all-telemetry')`. Adaptive `totals.shown` changes from 3 to 4 rather than resetting to the one permitted current-prompt baseline. Existing learning rows and summaries are retained.

**Required fix:** Reset adaptive lifetime aggregates, posterior rows, summaries, and spacing state as part of the master operation. Preserve drawing and tracing preferences. Rebase an active prompt and count its new baseline exactly once. Coordinate pending terminal events so pre-reset data cannot be replayed into the new model.

**Regression coverage:** Idle and active master reset with actual learned rows, freehand/traced observations, and summaries; reload afterward; verify drawing/preferences survive and only the allowed active baseline remains.

### R8 — P2: Narrow triangles are recorded as broad triangles

Location: [prompt-geometry.js](C:/Users/taifalbadri/Desktop/art-trainer/js/prompt-geometry.js:99).

`boundsOfPoints` returns `minX/minY/maxX/maxY`, but the subtype calculation reads `b.height` and `b.width`. The height check is always false, so the aspect ratio always defaults to 1. Every non-equilateral triangle becomes `broad-flat`; the `narrow-tall` learning cell cannot receive those observations.

**Reproduction:** Generate Triangle seed 5, requested subtype `narrow-tall`, size 100, rotation 0. Its actual bounds are approximately 60.73 px wide and 114.07 px high, with side ratio 1.94. `PromptGeometry.descriptor` reports `broad-flat` and writes `shape|Triangle|subtype|broad-flat`.

**Required fix:** Derive subtype from correct geometry in a rotation-stable frame. Preserve or validate the canonical subtype where appropriate. Recompute descriptors before candidate selection and reject a requested cell whose realization belongs to another cell, as required by the plan; do not attach a selection reason based on the stale requested descriptor.

**Regression coverage:** Equilateral, narrow, and broad triangles across rotations, size scales, seeds, and reload; show that a narrow-triangle weakness actually selects and updates the narrow cell.

## Acceptance work that remains beyond these defects

Luna's report correctly discloses the following gaps. They must remain open until verified; they are not resolved by the 69-file run.

1. **Actual offline browser workflow:** Chrome and Edge opening the real local HTML, disconnected operation, category selection, freehand and trace drawing, pan/zoom, opacity/size changes, persistence across reload, PNG export without the guide, backup download/import, and restart recovery. Record browser versions and observed results. Exercise Firefox if available under the plan.
2. **Detector qualification:** The report states the moderate 3 px jitter target of at least 98% per family is unmet: circles 93%, squares 92.5%, rectangles 82%, triangles 100%. The report's small-shape and blob comparison used seeds designated after tuning, so it is not the frozen holdout qualification requested by the plan. Freeze a new independent corpus before further tuning, use identical inputs for baseline/proposed code, and meet the recall and false-positive gates together or explicitly agree a revised acceptance target with the user.
3. **Repair validation:** Add meaningful regression tests for the eight findings, rerun affected suites, then rerun the full suite after the integrated changes. Test browser acceptance after the scoring and persistence corrections, so the evidence applies to the final implementation.

Repository backups currently require the user to download a file and manually copy it into `docs/telemetry/backups/`. This is stated accurately in the UI and README; no automatic repository write or Git commit has been implemented. Classic local scripts and downloadable files remain compatible with the intended architecture, but browser execution still needs the acceptance evidence above.

## Suggested repair order

1. R1: reliable durability signaling and restore/terminal recovery.
2. R2: category isolation; R3/R4: trustworthy raw-attempt fitting and completion.
3. R5/R6: consistent trace geometry and screen placement across evaluators.
4. R7/R8: reset semantics and correct adaptive feature descriptors.
5. The browser workflow and independent detector qualification.

Do not mark the implementation complete solely because the existing tests still pass. The added regressions must demonstrate that the failing examples above now behave correctly, while preserving valid drawing, legacy data, and offline operation.
