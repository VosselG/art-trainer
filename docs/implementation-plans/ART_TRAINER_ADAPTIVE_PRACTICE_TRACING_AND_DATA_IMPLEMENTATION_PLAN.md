# Art Trainer: Adaptive Practice, Tracing, Recognition, and Data Portability

**Prepared:** October 2, 2026 (America/Toronto)  
**Status:** Implementation specification; application changes have not been implemented.  
**Intended implementer:** Luna, continuing in this chat when the user resumes.  
**Repository:** C:\Users\taifalbadri\Desktop\art-trainer  
**Entry point:** index.html, opened directly in a browser.

## 1. Objective and interpretation of the user's requests

Overhaul the prompt randomizer into an offline adaptive mouse-movement trainer. Let the user choose Line, Shape, Angle, or Mixed practice. Learn from actual attempts and generate exercises that address specific performance weaknesses and gaps in practice coverage. Add a stationary tracing reference with persistent opacity and size, improve shape recognition, and provide complete portable backups and imports through Settings.

The implementation must preserve existing drawings and statistics. It must run by double-clicking index.html with no runtime server, installation, build step, API key, cloud connection, or downloaded model.

The user asked for a plan before implementation. Creating this document does not authorize this planning turn to implement the application or message another chat. When implementation is subsequently requested, use this specification as the acceptance contract.

### 1.1 Requirement-to-deliverable mapping

| User requirement | Required deliverable | Acceptance condition |
|---|---|---|
| Select a line, shape, or angle | Persistent category selector with Line / Shape / Angle / Mixed | Explicit categories never emit an exercise of a different category |
| Every category is AI driven | Local online statistical learner and parameter-aware generator | Controlled weak-cell fixtures change the next-prompt distribution in the expected direction |
| Learn weak points from data | Score successful and unsuccessful attempts, retain learning aggregates, expose a short factual selection reason | Low practice counts are never presented as proof of poor ability |
| Shapes fill movement gaps | Vary direction, rotation, size, proportions, angle, and applicable structural features | Selection targets measured or unexplored feature combinations, rather than only shape totals |
| Save telemetry as a file | Versioned JSON export of all recorded telemetry, learning state, and preferences | Export/import round trip preserves selected data without double counting |
| Save telemetry in the repo | Document a portable export-to-repository process and reserve a tracked backup directory | Export can be saved or moved into the repository; no claim of automatic filesystem writes or Git commits |
| Settings import/export area | Backup controls, preview, validation, restore confirmation, and recovery behavior | Invalid or failed imports leave the previous usable dataset intact |
| Run without a server | Classic scripts, local assets, worker fallback, guarded browser storage | Actual file:// launch works with networking disabled |
| Put the prompt in the background to trace | Trace prompt toggle and independent screen-fixed reference layer | Reference stays stationary while drawing strokes pan/zoom |
| Custom opacity and size remembered | Persisted controls; initial opacity 0.25 | Reload restores chosen values; import/export includes them |
| Better shape detection | Shared recognizer improvements, retained partial constructions, raw-outline fitting, regression corpus | Improves specified difficult cases while controlling false positives |

### 1.2 Decisions fixed by this plan

1. Implement learning in ordinary local JavaScript. Use a Bayesian online performance estimator and adaptive sampling, specified below. Do not add an LLM, remote API, TensorFlow dependency, or a model download.
2. Retain the current 2D primitive families and six prompted 3D form families. Adding arbitrary new recognized categories is outside this release.
3. Retain existing 2D / Mixed / 3D dimension controls and Simple / Varied / Full breadth controls wherever they apply.
4. Mixed practice is the new-category default so existing users retain broad practice. Line and Angle are always 2D.
5. Trace is initially off. Opacity is initially 25%; preferred reference-stage width is initially 320 CSS pixels.
6. Trace-assisted performance and unaided performance have separate model namespaces. Neither updates the other's ability estimates.
7. Backups restore by replacement of explicitly selected sections. Do not implement numerical merging in this release: repeated imports must not multiply totals.
8. File export is user initiated. No automatic download storm, browser download-directory manipulation, direct-folder picker, server save endpoint, or Git integration.
9. Lifetime numerical telemetry remains aggregate data. Retain a bounded recent attempt-summary ring, not an unbounded raw point/event history.
10. A transient browser-storage failure must not stop drawing or prevent export of current in-memory data.

## 2. Verified starting point and limitations of the review

Source is authoritative. Historical design documents include descriptions of older implementations and must not be treated as current defects without checking runtime code.

### 2.1 Current implementation map

| File / area | Current responsibility | Relevant implementation work |
|---|---|---|
| index.html | Classic script loading, canvas, input surface, prompt card, HUD | New layers, controls, dependency order, remove external font request |
| css/style.css | Canvas and input stacking, camera-preview styles, drawers | Transparent ink layer, stationary guide, responsive controls |
| js/main.js | Input, rendering, worker wrappers, telemetry integration, prompts, resets, PNG saving | Integrate new modules and lifecycle; keep business rules out of new DOM callbacks |
| js/prompt-generator.js | Seeded structure selection, geometry generation, reference SVG | Explicit constrained parameters and adaptive candidate selection |
| js/prompt-diversity.js | Descriptor novelty and recent-repeat avoidance | Preserve novelty as secondary to learning goals |
| js/prompt-session.js | Mode/profile, active prompt, timers, boundary IDs, reload behavior | Version 3 session, category, assistance, effective target, attempt boundaries |
| js/prompt-matcher.js | Completion checks for primitives, directions, corners, relationships, compositions | Shared acceptance rules using the new evaluator |
| js/prompt-similarity.js | Live approximation percentage | Use the same metrics and candidate as completion and learning |
| js/form-reference.js | Wireframe reference geometry and transformations | Structured contour export, uniform reference transformation |
| js/form-detector.js / js/form-attempt-matcher.js | Prompt-local 3D recognition and retry candidates | Preserve existing behavior and expose stable learning components |
| js/shape-classifier.js | Geometry-based primitive classification and clustering | Raw-ink fitting, small-shape handling, debug reasons |
| js/recognizer.worker.js | Single-stroke fast path and delayed multi-stroke classification | Thin scheduler/transport wrapper around shared retained-candidate core |
| js/form-detector.worker.js | 3D prompt analysis | Keep matching parity and stale-result guards |
| js/stroke-store.js / js/stroke-persistence.js | Vector encoding, v1/v2 loading, v3 append-oriented chunks | Backup codec and safe import writing, without changing drawing format |
| Existing telemetry stores | Counts, practice, directions, variation, relationships, prompts, forms, daily history | Strict import codecs, lifecycle suspension, reset independence |
| server.js | Optional old server with PNG save route | Must not become a runtime dependency; do not extend its save API |
| tests/ | Node geometry/runtime/UI/persistence/performance checks | Add behavioral coverage; preserve useful existing checks |

### 2.2 Facts established in the investigation

- Direction and corner prompts already exist, but there is no Line / Shape / Angle category selector.
- Generation currently biases broad families using counts and chooses reference realizations partly for novelty.
- With fixed seeds, changing direction/angle/variation histograms while keeping broad totals equal produced identical prompts in 100 of 100 checked cases.
- Current approximation is live prompt-local information. PromptStats retains shown/completed/skipped/stopped counts and aggregate effort, not per-feature performance.
- Lifetime direction telemetry records accepted straight-ish runs. It is unsuitable as the sole source for learning about wobbly lines, because those can fail the straight-run gate.
- Shape variation is recorded after successful recognition. Failed shape attempts need a separate assessment path.
- Both normal recognition wrappers clear their buffered strokes when the 700 ms analysis callback runs. Slow multi-stroke construction can therefore be split and lost.
- The current classifier already includes size, closure, ink/hull, ellipse, and outline gates. Do not propose the historical hull-only fix as though it were missing.
- The current cluster-ensemble scenarios passed 13/13 checks. Some older diagnostic scripts exercise an obsolete whole-cluster-only path.
- Synthetic stress checks showed strong clean-shape recognition, misses for tiny/heavily distorted shapes, and 17 false primitive classifications among 150 generated random blobs. These are synthetic measurements, not measurements of the user's personal drawing.
- Drawing currently uses an opaque canvas context and paints a background into that canvas. Simply adding an SVG underneath it will not make a visible background guide.
- Camera previews transform the entire ink bitmap. A tracing guide painted into that bitmap would incorrectly move.
- Standard PNG download exists. A Ctrl-click directory-picker branch also exists and conflicts with the required portable offline architecture.
- Browser tools did not successfully verify an actual file:// launch during the review. Do not report that test as passed.

### 2.3 Existing test evidence

Eleven relevant suites passed during the first review: main-runtime-smoke, prompt-generator-phase9, prompt-matcher-phase9, prompt-stats-phase9, prompt-session, phase9-1-similarity, phase9-1-best-attempts, stroke-direction-analysis, shape-variation-stats, history-stats, and stroke-persistence-v3. The later stress checks described above also ran.

Re-run baselines at implementation start. The user has reorganized historical documents into docs/implementation-plans; preserve those moves and any other user changes. Do not restore deleted original document paths or overwrite existing plans.

## 3. Non-negotiable invariants

1. All browser code loads through ordinary script tags or importScripts inside an optional worker. No browser ES modules or local fetch/XHR asset loading.
2. Core practice, rendering, learning, import, export, and PNG saving work without networking.
3. Preserve drawing v3 manifest/chunk keys, append behavior, release endpoints, and original source ownership during worker transfer.
4. No idle render, learner-training, history, or recognition polling loop.
5. Score completed strokes outside mousemove. Coalesce slider changes into a single animation frame; update expensive analysis in bounded idle work.
6. A recognition result must not count twice, reuse consumed geometry, or complete a newer prompt with older strokes.
7. Live approximation, automatic completion, retained attempt scores, and model updates must derive from the same effective target and candidate evaluation.
8. Recognition confidence is not a calibrated probability of skill.
9. Clearing the canvas preserves lifetime telemetry, history, learning, and preferences.
10. Resetting telemetry preserves drawing vectors and trace preferences unless the user explicitly resets those preferences.
11. Never backfill quality, per-day events, or trace/freehand classifications from legacy aggregate counts.
12. Corrupt storage is preserved for recovery; a normal load must not silently replace it with zero data.
13. A backup contains all currently recorded data in the selected domains, including changes still in memory after a save failure.
14. Trace geometry never enters stroke storage, shape counts, relationships, coverage, PNG exports, or learning as user ink.
15. Imports do not execute HTML/SVG/script strings from the file.
16. Persisted bounds and runtime spatial indexes are reconstructed/validated from geometry; they are not blindly trusted.

## 4. Product behavior and controls

### 4.1 Prompt card in the idle state

Add a primary segmented category selector, in this order:

- Line: direction family only.
- Shape: 2D primitives, relationships, compositions, or prompted 3D forms according to dimension/breadth.
- Angle: corner family only.
- Mixed: all eligible categories.

Keep the dimension selector visible for Shape and Mixed. Hide it for Line and Angle without deleting the saved dimension preference. Keep the breadth selector for all categories.

Persist category changes immediately. Disable category, dimension, and breadth changes during an active/completing prompt, matching existing selection behavior. Their labels and selected state must be accessible without relying on color.

The start button becomes Start practice. Retain the existing uninterrupted active-to-active transition on Skip and the 550 ms recognized acknowledgement/automatic next prompt. Completion must not briefly show the idle selectors.

### 4.2 Active prompt card

Keep reference, instruction, Approximation, Skip, and Stop. Add:

- Trace prompt toggle, labelled and exposed with aria-pressed.
- A collapsible Trace controls row with Opacity and Reference width sliders, numeric values, and actual rendered width when viewport fitting changes it.
- Try again button to create an explicit fresh attempt without changing the prompt, removing ink, or incrementing shown/skipped/stopped/completed.
- One short Why this prompt? sentence based on the selector reason.

Reason examples:

- “Exploring a line direction with little recorded practice.”
- “Recent unaided attempts were less accurate at this rotation.”
- “Revisiting this angle after other exercises.”
- “Collecting an initial sample.”

Do not say “weakness” for a feature with fewer than five measured attempts. Do not show invented diagnoses, percentage mastery, or grades based solely on counts.

The Shape label includes compositions and existing 3D forms. Triangle, Square, and Circle remain internal primitive names; visible copy can say rectangle or ellipse as appropriate.

### 4.3 Trace controls

| Preference | Default | Valid values | Behavior |
|---|---|---|---|
| enabled | false | Boolean | Remember the last toggle |
| opacity | 0.25 | 0 through 1, UI step 0.01 | Show 0% through 100%; 0% is invisible |
| widthCssPx | 320 | Integer 64 through 1200, UI step 1 | Width of the full 220-by-180 reference stage, not individual-shape width |
| includeDrawingInBackup | false | Boolean | Saved default for the backup checkbox |

Place controls in both the active prompt's collapsible trace row and Settings → Tracing. Both edit the same store. A trace toggle without an active prompt changes the preference only; it does not create an empty visible overlay.

Changing size while an attempt has ink invalidates that attempt for learning, clears prompt-local evidence, increments the evaluation revision, and starts a fresh attempt against the resized target. Opacity changes do not change target geometry; crossing between zero and nonzero opacity changes assessment mode and requires an evidence boundary as specified in Section 22.2. Any visible tracing assistance makes the prompt's assistance flag sticky until that prompt ends. Disable trace-toggle/size controls while a mouse stroke is actively being captured; apply changes after release.

### 4.4 Settings sections

Order:

1. Backups & restore.
2. Tracing.
3. Adaptive practice: recorded unaided/assisted samples and reset controls.
4. Existing telemetry reset sections.

Backups & restore contains:

- Include drawing and resumable active prompt checkbox; default unchecked.
- Export backup.
- Import backup, using a normal file input accepting JSON.
- Export recovery data when an existing store is corrupt or blocked.
- Brief repository-backup instructions.
- Last export-request time, explicitly labelled as a request, not proof that a file reached disk.
- Storage status: saved locally, unsaved changes, session-only, or storage error.

Selecting Import opens a preview; it does not mutate data. A confirmed restore is described accurately as replacement. Provide Cancel throughout preview and validation, before the commit stage.

## 5. Module architecture and integration contracts

Implement plain-script modules with the repository's browser-global/CommonJS dual-export pattern. Pure modules have no DOM or direct localStorage references.

### 5.1 New modules

| Module | Browser global | Contract |
|---|---|---|
| js/storage-adapter.js | ArtTrainerStorage | Safely acquire storage, report read/write availability, memory fallback, operation-lock awareness |
| js/practice-preferences.js | PracticePreferences | Defaults, strict validation, load/snapshot/set/flush/resetTracePreferences |
| js/prompt-geometry.js | PromptGeometry | Structured contours, target validation, rendering, bounds, similarity transforms, dimensional descriptors |
| js/attempt-evaluator.js | AttemptEvaluator | Pure evaluation of raw prompt-local candidates; returns quality components and acceptance gates |
| js/adaptive-practice-stats.js | AdaptivePracticeStats | Versioned learning aggregates, posteriors, recent summary ring, reset/import hooks |
| js/adaptive-selector.js | AdaptiveSelector | Pure seeded candidate scoring and weighted selection |
| js/recognition-core.js | RecognitionCore | Retained unmatched strokes, candidate construction, consumption; identical worker/fallback logic |
| js/trace-reference.js | TraceReference | Guide DOM rendering and effective screen transform; no stroke counting |
| js/telemetry-codecs.js | TelemetryCodecs | Allowlisted strict normalization and storage-entry encoding for every data domain |
| js/data-backup.js | DataBackup | Consistent bundle creation, validation, preview, Blob downloads, bounded file reading |
| js/data-transaction.js | DataTransaction | Import journal, recovery-before-load, lifecycle suspension, commit/rollback |

Do not create duplicate model stores inside the selector or duplicate settings objects in main.js.

### 5.2 API shapes

The required conceptual interfaces are:

~~~js
PracticePreferences.create(storage, options)
// load(), snapshot(), setTrace(patch), setBackupDefault(boolean),
// flush(), state(), cancelPendingWrites(), replaceValidated(snapshot)

AttemptEvaluator.evaluate({ target, candidates, assistance, anchor })
// { evidenceAvailable, candidateId, sourceStrokeIds, percent,
//   quality, components, errors, gates, accepted, reasonCodes }

AdaptivePracticeStats.create(storage, options)
// load(), recordShown(metadata), recordTerminal(summary),
// snapshot(), flush(), resetLearning(), resetAll(),
// cancelPendingWrites(), replaceValidated(snapshot), state()

AdaptiveSelector.select({ candidates, model, coverage, recent, seed })
// { target, reasonCode, reasonDetails, selectionMetadata }

RecognitionCore.create(options)
// addStroke(stroke), analyze(nowMs), expire(nowMs),
// clear(), setContext(context), snapshotPendingIds()

DataBackup.createSnapshot({ stores, strokes, session, preferences,
                           adaptive, includeDrawing })
// validated portable object, without reading only stale persisted values

DataBackup.validate(parsed, limits)
// { ok, normalized, errors, warnings, preview }

DataTransaction.restore({ normalized, selectedSections, storage, lifecycle })
// { ok, status, error, transactionId }
~~~

All stateful stores need pending-write cancellation and validated replacement. Add those methods to existing stores rather than manipulating private closures from main.js.

### 5.3 Script ordering

Load storage-adapter before main.js and acquire the adapter before creating any store. Load the existing geometry dependencies first; then PromptGeometry and AttemptEvaluator; then preference/adaptive stores; then AdaptiveSelector; then existing generation/session modules; then backup codecs/transaction helpers; then TraceReference; finally main.js.

RecognitionCore loads after shape-classifier in the page and inside recognizer.worker. Keep all required dependencies explicit. Do not rely on a global appearing later to construct a module factory.

## 6. Persistent schemas and migrations

### 6.1 Existing keys to retain

| Domain | Existing key(s) | Current format |
|---|---|---|
| Drawing | art-trainer-strokes and art-trainer-strokes:v3:chunk:N | v3 manifest/chunks; v1/v2 legacy load |
| Primitive counts | art-trainer-shape-counts | Unversioned three-count object |
| Practice | art-trainer-practice-stats | v2 |
| Direction | art-trainer-stroke-direction-stats | v1 |
| Variation | art-trainer-shape-variation-stats | v1 |
| History | art-trainer-history-stats | v2 |
| Lifetime relationships | art-trainer-shape-relationship-stats | Module's current version |
| Current-canvas relationships | art-trainer-shape-relationship-canvas | Module's current version |
| Prompt totals | art-trainer-prompt-stats | v2 |
| Form totals | art-trainer-form-practice-stats | v2 |
| Prompt workflow | art-trainer-prompt-session | v2 → v3 |
| Dimension preference | art-trainer-prompt-mode | Existing string |
| Breadth preference | art-trainer-prompt-profile | Existing string |

The relationship stores currently use v1. Read the actual module constant again at implementation start in case source has changed, and migrate only explicitly supported versions.

### 6.2 New keys

- art-trainer-practice-preferences: schema v1.
- art-trainer-adaptive-practice: schema v1; learnerVersion 1 and evaluatorVersion 1.
- art-trainer-import-journal: transaction format v1; temporary, excluded from ordinary backups.
- art-trainer-data-operation-lock: temporary coordination metadata; excluded from backups.

Do not store derived coverage as a new mutable counter.

### 6.3 Preference schema

~~~json
{
  "version": 1,
  "trace": {
    "enabled": false,
    "opacity": 0.25,
    "widthCssPx": 320
  },
  "includeDrawingInBackup": false
}
~~~

On normal load, absent preferences use defaults. An invalid existing preference record is preserved and marked blocked; defaults may be used in memory. Explicit preference reset is the recovery action.

### 6.4 Session v3

Retain existing mode/profile, state, generation, timing, and active target fields. Add:

- category: line, shape, angle, or mixed.
- active.attemptSequence: nonnegative safe integer.
- active.targetRevision: nonnegative safe integer.
- active.assistance: freehand or traced, sticky for the active prompt.
- active.effectiveTransform: uniform scale plus screen anchor, or null before trace activation.
- active.firstFinalizedAttempt: compact metrics or null.
- active.bestFinalizedAttempt: compact metrics or null.
- active.attemptCount and active.interruptedAttemptCount.
- active.terminalEventId, assigned before accounting any terminal outcome.

Do not persist current raw candidate points or pending worker results.

Migrate v1/v2 sessions to category=mixed. Preserve the original target geometry. Restore active prompts with fresh boundary IDs and cleared raw evidence; do not increment shown again. Preserve accumulated visible/drawing time.

A restored target has no reconstructed quality evidence from before reload. Mark current attempt interrupted by reload. Completing state continues to normalize to idle, but terminal recovery must follow Section 11 rather than silently assuming all counters were committed.

### 6.5 Target schema v3

Preserve family, targetType, mode, profile, promptId, seed, generation, match, reference, items, and constraints where relevant. Add:

- category: actual line / shape / angle.
- dimension: actual 2d / 3d.
- configuredCategory and configuredMode.
- reference.contours: validated numeric paths and closed/open flags in stage coordinates.
- geometryVersion: 1.
- learningDescriptor: canonical measured feature bins.
- selection: learnerVersion, reasonCode, targeted feature keys, and seed metadata.

reference.svg is generated at runtime from structured geometry. It is a cache, never authoritative or accepted as executable content from an import.

Migrate known v2 primitive targets using referencePolygon; direction targets using angle/length; corner targets using leg lengths/ratio/angle; form targets using validated templates. Relationships/compositions derive contours from validated items. If an old active target cannot be reconstructed safely, preserve other data, reset only the session to idle, and display an explicit migration warning.

## 7. Coordinate systems, reference scaling, and geometry

### 7.1 Units

- World coordinates: authoritative persistent drawing vectors.
- CSS screen coordinates: movement quality and tracing measurements.
- Device pixels: rendering backing stores only; never model bins or scoring.
- Reference-stage coordinates: 220 by 180 for prompt generation.

Use the real capture-time scale and screen pointer coordinates. Do not multiply world geometry by the camera's later scale and call that the user's original movement.

Capture screenCoords alongside world coordinates only for the bounded active-prompt attempt. Existing lifetime distance/direction/corner telemetry remains factual and independent.

### 7.2 Effective target

Maintain the canonical generated target unchanged. Build an effective target with a pure uniform transform:

~~~text
effective point = screenAnchor + displayScale * (referencePoint - stageCenter)
stageCenter = (110, 90)
~~~

Apply the same displayScale to sizeCssPx, lengthCssPx, leg lengths, form-template dimensions, item centers, and relationship/layout distances. Keep dimensionless aspect ratios, angles, and topological constraints unchanged. Polygon area scales by displayScale squared.

For freehand before any trace activation, displayScale=1 and absolute position is ignored. After trace activation, retain that effective scale for the current prompt even if the guide is turned off; disabling the guide must not silently change expected size. Alignment is determined by the attempt's assessmentMode, not its sticky assistance label: a hidden guide permits translation alignment but does not turn a previously assisted prompt into an unaided learning sample.

### 7.3 Viewport fit

When tracing:

~~~text
availableWidth  = max(32, innerWidth  - 48)
availableHeight = max(32, innerHeight - 48)
displayScale = min(preferredWidth / 220,
                   availableWidth / 220,
                   availableHeight / 180)
screenAnchor = (innerWidth / 2, innerHeight / 2)
~~~

Do not overwrite the persisted preferredWidth when fitting a small viewport. Show preferred and actual widths when they differ. Center the stage; do not auto-pan the drawing camera.

A viewport resize recomputes the guide transform. If there is attempt ink, interrupt that attempt and clear its prompt evidence before applying the new transform. A resize must not complete or mark a prompt skipped.

### 7.4 Transform validation

Reject zero, negative, infinite, or NaN scales. Imported anchors must be finite; recompute the viewport anchor on restore rather than trusting coordinates from another monitor.

Test DPR 1 and 2, browser zoom, camera scales 0.25 / 1 / 4, narrow viewport fitting, aspect ratios, form contours, and relationship layouts. In fixed-screen assessment mode, compare absolute screen placement. In translation-aligned assessment mode, permit translation but preserve scale, rotation, proportions, and relations.

## 8. Attempt collection and evaluation lifecycle

### 8.1 What is an attempt?

An attempt is the prompt-local set of user strokes since activation, Try again, or a technical interruption. A pause is an analysis scheduling hint, not a definitive new attempt.

An attempt is finalized by:

- Automatic completion.
- Try again.
- Skip or Stop with actual drawing evidence.

A camera move, reference-size change, canvas clear, import, telemetry reset affecting evidence, or page reload interrupts an attempt. Interrupted attempts do not train skill. They may increment an interruption aggregate.

This avoids inventing attempt boundaries from a user simply drawing slowly.

### 8.2 Bounded capture

- Maximum retained prompt strokes: 96.
- Maximum retained CSS coordinate pairs: 12,288 across the active attempt.
- Maximum analysis points in a candidate: 512, arc-length resampled with endpoints preserved.
- Maximum primitive/composition candidates per evaluation: 40.
- Existing six-form and form-pair candidate limits remain unless a measured change is necessary.

Keep geometry for the current attempt in memory only. When the raw-capture cap is reached, mark geometry-truncated, continue drawing, and exclude quality training for that attempt. Display a compact “Use Try again to start a fresh attempt” note. Do not silently train on the last fraction of a large construction.

### 8.3 Stroke-finish ordering

The current synchronous fallback can answer immediately, so reorder finishStroke integration deliberately:

1. Preserve release endpoint.
2. Snapshot raw world and captured screen coordinates.
3. Finish practice timing and account the stroke in the active prompt.
4. Add prompt-local raw evidence with promptId/generation/targetRevision/attemptSequence.
5. Compute lifetime practice/corner/direction telemetry.
6. Submit normal lifetime recognition.
7. Schedule prompt-local evaluation.
8. Simplify only persistent display geometry, update bounds/index, and schedule drawing save.

All terminal prompt functions go through one coordinator. DOM click handlers do not call unrelated store counters directly.

### 8.4 Stale-result token

Every prompt evaluation request and response carries:

~~~text
promptId, generation, targetRevision, attemptSequence, candidateRevision
~~~

Apply a result only when all five match the current active session. Worker and fallback both use this rule. A global lifetime recognition request additionally carries its engine epoch; old epochs cannot affect new state after clear/import.

A stale prompt result may never train, change the approximation display, show a completion acknowledgement, or hide/update the tracing guide.

### 8.5 Candidate evaluation

For line/angle/2D shape attempts, evaluate raw ink even if the general recognizer returns no primitive. Candidate construction considers:

1. The full current attempt.
2. Bounded recent suffixes.
3. Spatially connected components.
4. Components suggested by the target's item count.

Candidate selection uses explicit quality and completeness. Never union unrelated retry drawings simply to create a better hull. Preserve source IDs and subpath boundaries.

Within one attempt, retain its best evaluable candidate. Finalize that candidate's metrics at the attempt boundary. The first finalized, quality-bearing attempt is the first-attempt sample. Retain the best finalized score separately.

Live partial percentages may fluctuate as construction proceeds. They are not training observations. Explicit Try again is how the user submits an unsuccessful attempt and starts another.

### 8.6 Terminal summaries and learning eligibility

A terminal summary includes terminalEventId, promptId, category, family, descriptor, assistance, outcome, finalized attempt count, first/best quality, component masks, total strokes, visible/drawing time, and reason codes.

Train once per prompt from the first finalized quality-bearing attempt. Later finalized attempts provide retry/improvement summaries, not additional independent posterior updates. If the only finalized attempt is an automatically completed one, its quality is the observation.

Skip/Stop without ink: no skill update. Skip/Stop with an assessable attempt: measured quality can train, but the act of skipping/stopping is not converted into a failure. Technical interruptions: no skill update. An evaluator failure or unavailable component: no fabricated zero.

### 8.7 Learning updates and raw failures

A malformed line still has measurable direction/length/deviation from raw ink. A partial or wrong shape can have measurable boundary/coverage errors. Do not require successful classification to retain a low-quality measurement.

For a shape candidate with fewer than 12 CSS pixels of path span, or a corner without two nonzero legs, return insufficient-evidence rather than skill=0. A clearly drawn incompatible candidate of adequate span is measurable poor correspondence, not missing data.

## 9. Quality metrics and acceptance rules

All scores are geometric correspondence, not medical/motor diagnoses or calibrated mastery. Use dimensionless errors wherever possible and keep availability masks.

### 9.1 Common helpers

~~~text
angularError(a,b,p) = min(abs(norm(a,p)-norm(b,p)),
                         p-abs(norm(a,p)-norm(b,p)))
ratioCloseness(actual,target,t) = exp(-abs(log(actual/target))/t)
distanceCloseness(error,t) = exp(-error/t)
quality = weighted mean of available component closeness values
percent = round(100 * clamp(quality,0,1))
~~~

Weights of unavailable components are removed and renormalized. Missing required completion gates still block automatic completion. All thresholds below are named constants with evaluatorVersion=1.

### 9.2 Lines

Fit a robust axis to raw CSS points, preserving drawing direction from start to end. Measure chord length, path length, RMS/max perpendicular deviation, endpoint overshoot, and direction error.

Quality weights:

- Direction: 0.35; closeness tolerance 20 degrees.
- Length: 0.25; logarithmic ratio tolerance 0.30.
- Straightness: 0.30; RMS deviation divided by target length, tolerance 0.025.
- Endpoint/overshoot: 0.10; normalized endpoint error tolerance 0.10.

Freehand translation is ignored by aligning the candidate start with the reference start. Traced evaluation uses the actual reference endpoints in screen coordinates. Reversed direction is not equivalent: use a 360-degree period.

Automatic acceptance requires direction error ≤10 degrees, chord length ratio 0.75–1.25, RMS perpendicular deviation ≤max(2 CSS px, 0.035*targetLength), path/chord ≤1.12, and overall quality ≥0.80. Traced endpoints additionally must each be within max(4 CSS px, 0.06*targetLength) of the fixed guide.

### 9.3 Angles/corners

Fit two connected legs from raw subpaths and a shared vertex. Measure interior angle, incoming directed orientation, leg-length ratio, overall leg length, and each leg's deviation. Rotate corner references through 360 degrees; current fixed corner orientation is insufficient for the requested vocabulary expansion.

Quality weights:

- Interior angle: 0.35; tolerance 25 degrees.
- Incoming orientation: 0.20; tolerance 25 degrees.
- Leg ratio: 0.15; log tolerance 0.35.
- Overall size: 0.15; log tolerance 0.35.
- Leg straightness: 0.15; deviation/leg length tolerance 0.035.

Automatic acceptance: interior-angle error ≤12 degrees; incoming-orientation error ≤15 degrees; leg ratio within factor 1.35; overall size within factor 1.30; both legs at least 12 CSS pixels; quality ≥0.78. Traced vertex/endpoints use the same absolute-distance rule as lines.

### 9.4 2D primitives

Fit candidate ink to the requested primitive outline independently of general lifetime classification. Measure normalized symmetric point-to-segment boundary distance, boundary coverage, size, proportion, and symmetry-aware rotation.

- Triangle: the three reference vertices and side proportions.
- Rectangle/square: four edges and side proportions.
- Circle/ellipse: ellipse parameters; do not penalize rotation for a rotationally undefined near-circle.
- Freehand: translation alignment only. Do not optimize rotation or scale away.
- Traced: no alignment; the outline must match the fixed on-screen reference.

Quality weights: boundary fit 0.35, coverage 0.20, size 0.15, proportion 0.15, rotation 0.15. Boundary tolerance is 0.04 of target diagonal; size/proportion log tolerance 0.30; rotation tolerance 25 degrees with the correct symmetry period.

Automatic acceptance: quality ≥0.80; outline coverage ≥0.85; RMS boundary distance ≤0.045 of target diagonal; size within factor 1.30; proportion within factor 1.30; rotation error ≤17 degrees (Triangle ≤20 degrees). Required contour closure/topology must hold. A wrong type cannot pass solely by having the correct hull area.

### 9.5 Relationships and 2D compositions

Require one-to-one item assignment; do not reuse one candidate for multiple items. Reuse primitive item metrics, actual convex relationship geometry, and normalized relative center layout.

Quality weights: item geometry 0.65, layout 0.20, relationship/topology 0.15. Acceptance requires every item to pass its primitive gates, every explicit relationship constraint to hold, layout correspondence ≥0.65, and total quality ≥0.80.

When traced, use absolute screen positions rather than translation-normalized item centers.

Existing contains/overlaps/touches categories remain. Nearby remains factual relationship telemetry, not an added prompt type in this release.

### 9.6 3D forms

Preserve FormAttemptMatcher and FormDetector's form-specific acceptance rules and best-attempt behavior. Adapt their component results into the common evaluator without inventing unavailable measurements.

The effective reference transform must update form templates and associated length/hull dimensions. Absolute tracing adds anchor/placement correspondence; it must not invalidate otherwise correct pose descriptors.

Learn form type, size, axis/pose, and relevant proportions when those components exist. Existing shape/form composition families remain adaptive using their item/relation/pose marginals. Their joint model coverage is limited as specified in Section 10.

### 9.7 Scoring consistency

PromptSimilarity delegates to AttemptEvaluator for affected families. PromptMatcher uses the evaluator's gates rather than maintaining different thresholds. If a legacy compatibility function remains exported for tests, it wraps the new evaluator rather than duplicating logic.

Do not complete a shape prompt from recognition success alone when the displayed guide has a different effective size or position.

## 10. Offline adaptive learner

### 10.1 Honest use of old data

Existing direction/angle/variation/count stores seed exposure/coverage only. Their assistance status is unknown and their counts do not become quality samples.

New model observations are namespace-separated by freehand/traced. Keep legacy coverage labelled as historical observed practice. A model with no measured quality explores evenly across eligible cells and uses legacy sparsity only as a secondary coverage hint.

### 10.2 Feature vocabulary

Use fixed finite domains, with cells based on actual effective geometry:

| Feature | Bins |
|---|---|
| Directed line orientation | 24 bins of 15 degrees over 0–360 |
| Line length | <72, 72–<108, ≥108 CSS px |
| Corner interior angle | 10 bins: 20–<34, then 14-degree bins, last includes 160 |
| Corner incoming orientation | 24 bins of 15 degrees over 0–360 |
| Corner leg ratio | <0.80, 0.80–1.25 inclusive, >1.25 |
| Corner total leg size | <130, 130–<165, ≥165 CSS px |
| Primitive size | sqrt(area): <60, 60–<100, ≥100 CSS px |
| Rectangle/ellipse proportion | <1.20, 1.20–<1.75, 1.75–<2.50, ≥2.50 |
| Triangle subtype | equilateral, narrow/tall, broad/flat |
| Defined primitive rotation | 15-degree bins within each descriptor's own 90/120/180/360-degree period |
| Shape/form type | Existing finite type enum |
| Form axis | 12 bins of 15 degrees over 0–180 |
| Form proportion | <0.75, 0.75–<1.25, 1.25–<1.75, ≥1.75 |
| Relationship | Existing type pair plus contains/overlaps/touches |
| Composition layout | Item count 2/3, separation: near/medium/far by normalized reference-stage distance |

For separation, near <0.35, medium 0.35–<0.65, far ≥0.65, where distance is divided by the combined layout diagonal. Form composition has two items only.

Joint cells: line orientation×length; corner angle×orientation×ratio (size is marginal); primitive type×size×rotation-mode/bin×proportion/subtype; form type×size×axis; relationship type-pair×relation. Compositions learn their applicable item marginals and family/layout/relation marginals, not every possible full item permutation.

Undefined rotation has no rotation cell. Do not assign round circles a fake zero-degree weakness.

### 10.3 Stored row and update

Each quality row stores:

~~~text
observations, exposureCount,
alpha, beta,
qualitySum, qualitySumSquares,
emaQuality, lastObservedAtMs, lastPresentedOrdinal,
componentErrorSums, componentObservationCounts
~~~

Initial alpha=2, beta=2, emaQuality=null. For one eligible terminal quality q:

~~~text
alpha = 2 + 0.97*(alpha - 2) + q
beta  = 2 + 0.97*(beta  - 2) + (1-q)
emaQuality = first q, otherwise 0.80*emaQuality + 0.20*q
observations += 1
qualitySum += q
qualitySumSquares += q*q
~~~

Apply component quality to that component's marginal row. Joint rows receive overall quality only where all required descriptors are available. Family/type rows receive overall quality. Missing-component rows do not change.

This is a lightweight online statistical learner, not a pretrained neural network. Fractional Beta updates are an estimator for bounded quality; do not describe its posterior as an experimentally calibrated success probability.

### 10.4 Adaptive candidate priority

For each relevant row:

~~~text
posteriorMean = alpha / (alpha + beta)
weakness = 1 - posteriorMean
uncertainty = sqrt(alpha*beta /
                   ((alpha+beta)^2*(alpha+beta+1)))
coverageNeed = 1 / sqrt(1 + qualityObservationCount)
recencyNeed = clamp((currentPromptOrdinal - lastPresentedOrdinal)/50,0,1)
rowPriority = 0.50*weakness + 0.25*coverageNeed
            + 0.15*clamp(uncertainty/0.2237,0,1)
            + 0.10*recencyNeed
~~~

Use a default prior row for absent data. Candidate priority is 0.65*mean(applicable marginal priorities)+0.35*jointPriority. If no joint exists, use the marginal mean alone.

Exploration probability is 0.30 until 30 quality observations exist in the current category/assistance namespace, then 0.20. Exploration selects uniformly among eligible feature cells, not among a skewed random sample of geometric realizations.

Exploit with weight=exp(3*candidatePriority). Multiply by novelty factor 0.80+0.40*novelty. Exclude exact recent leaf descriptors from the last four prompts when a valid alternative exists. Keep the last 24 descriptor summaries; persist them in adaptive state so reload does not reset spacing.

Reason selection precedence:

1. Fewer than five observations: exploring / collecting evidence.
2. Sufficient evidence and posteriorMean <0.70: recent correspondence gap.
3. Recency term drives selection: revisit.
4. Otherwise: varied practice.

Use injected seeded RNG streams for cell selection, realization, exploration, and tie breaks. Reproduce the same target geometry from the same model snapshot and seed; promptId/time may differ.

### 10.5 Generation and eligibility

Build a finite eligible feature-cell list from category, dimension, breadth, and realizable geometry. Select a cell, then generate up to 12 realizations satisfying it. Recompute descriptors after final geometry fitting.

If a selected cell is geometrically impossible under the current profile/stage, remove it for that selection and reselect; do not claim to target a bin that the returned shape does not occupy. After at most 32 cell attempts, return a known-valid seeded fallback with reason=valid-fallback.

Keep existing primitive/form proportions and breadth ranges as the base constraints. For lines use Simple 52–112, Varied 48–128, Full 44–150 CSS reference lengths; corners remain 20–160 degrees but gain orientation. Do not normalize every primitive to fill the stage, because that would erase size variation.

Retain existing valid relationship construction and form readability checks. Fit only when necessary to prevent stage clipping. Ensure reference geometry and descriptors stay consistent after fitting.

### 10.6 Mixed category / dimension behavior

| Selection | Eligible structures |
|---|---|
| Line | direction only, effective mode 2d |
| Angle | corner only, effective mode 2d |
| Shape + 2D | primitive; relationship/composition when allowed by breadth |
| Shape + 3D | form; formComposition only in Full |
| Shape + Mixed dimension | Eligible 2D shapes and 3D forms |
| Mixed + 2D | Line / Shape / Angle, equal exploration category weights |
| Mixed + 3D | Shapes/forms only; explain “3D mode practices forms” |
| Mixed + Mixed dimension | All three categories; form dimension remains a subset of Shape |

During exploitation, choose category using the mean of its three highest eligible cell priorities; choose shape subfamily the same way. For initial exploration, category is uniform; within Shape, retain the existing Mixed dimension form probability (Simple 0.10, Varied 0.17, Full 0.22, capped at 0.38 with the existing experience increase).

The dimension/profile preferences remain saved when temporarily hidden for Line/Angle. Each target records configured selections and actual category/dimension. Historical completed2D/completed3D uses actual dimension, not a misleading configured-mode label.

### 10.7 Storage bounds and recent summaries

Keep lifetime row aggregates for all finite feature keys. Validate keys against the domain table; never accept arbitrary imported cell names.

Retain up to 500 compact recent terminal summaries, with a second serialized-ring limit of 512 KiB. Prune oldest summaries until both limits hold. Persist summariesPruned and earliestRetainedAtMs. Summaries contain metrics/descriptors/reasons, not raw points, reference SVG, or full model copies.

Export all lifetime aggregates and all retained summaries. State in Settings that detailed recent summaries are bounded while lifetime aggregates remain. Never imply that old raw pointer samples or pre-feature quality history exist.

## 11. Exactly-once terminal accounting and history

### 11.1 Common terminal coordinator

Replace scattered completed/skipped/stopped accounting with finalizePrompt(outcome, evaluation). Generate a stable event ID from promptId plus terminal sequence before writing any store.

Coordinator order:

1. Freeze the session outcome and captured summary.
2. Apply PromptStats counters, HistoryStats daily entry, FormPracticeStats if appropriate, and AdaptivePracticeStats through idempotent applyTerminalEvent(event).
3. Mark the session outcome accounted.
4. Begin the existing completing acknowledgement or transition to replacement/idle.

A second click, duplicate worker result, reload, or later Stop acknowledgement cannot apply the event twice.

### 11.2 Idempotence without an unbounded event log

Each affected store retains a bounded recent applied-event-ID ring of 128 IDs and the active/recent terminal event ID. The session retains the frozen pending outcome until every affected store has acknowledged it.

Persist pending outcome before applying stores; synchronously flush affected stores before deleting the pending outcome. On startup, replay the pending event through idempotent methods, then clear it. If a store cannot save, retain pending recovery and show a storage error; do not manufacture successful durable accounting.

This small pending outcome is not a lifetime event log. Event IDs remain well within the ring until the pending event is resolved. Do not process further terminal transitions while an unresolved durable terminal event would outlive that protection; allow drawing and export, and make the prompt workflow recoverable.

### 11.3 Version implications

PromptStats, FormPracticeStats, and HistoryStats each move from v2 to v3 to carry applied-event metadata. Support their currently supported older versions through explicit migrations, initialize the applied-event ring empty, and preserve existing numerical data unchanged. Update strict codecs and tests together. Valid old aggregate stores migrate in memory and write the new format on the next legitimate mutation/flush; a migration failure never overwrites the original raw value.

Do not use bitwise integer coercion for imported totals, sequence IDs, or counters; it wraps large values. Require nonnegative safe integers and finite nonnegative distances/times.

The history day key and UTC offset are recorded using the user's browser local timezone at event time. Imported historical days keep original dates/offsets. Do not relabel them as the import day or reconstruct missing previous days.

## 12. Stationary tracing implementation

### 12.1 Layer stack

Create these sibling layers in this order:

1. canvas-background: fixed viewport background, z-index 0.
2. trace-reference-layer: fixed SVG guide, z-index 1, pointer-events none.
3. infinite-canvas: transparent ink canvas, z-index 2, pointer-events none.
4. canvas-input-surface: stationary input receiver, z-index 3.
5. Existing controls/drawers and cursor: retain their higher UI stacking.

Use a Canvas 2D context with alpha=true for the ink canvas. Replace the background fill in renderFullScene with clearRect using the identity/DPR transform. The separate background element uses the same resolved background color.

Keep the existing compositor camera transform on infinite-canvas only. Neither background nor guide inherits it. Avoid a transformed ancestor around the fixed reference.

This requires updating the runtime test that currently expects alpha=false. Replace that assertion with meaningful transparent-layer behavior; do not simply remove the test.

### 12.2 Guide rendering

Render only validated PromptGeometry contours into the overlay's SVG. The guide uses the existing foreground color and group opacity. Reuse the current prompt geometry, including direction dots and open form edges, rather than rasterizing a screenshot of the prompt card.

Guide width/height follow Section 7. Hide the overlay when there is no active prompt, when trace is disabled, or when opacity=0. Its hidden state must not leave a click-blocking element.

Accessibility: guide is decorative with aria-hidden=true. The toggle/control labels explain that it stays fixed on screen. It has no focusable child nodes.

Opacity applies to the guide group, not to the ink canvas, background, or entire prompt station.

### 12.3 Appearance and lifecycle

| Event | Guide behavior | Evidence/model behavior |
|---|---|---|
| Start / next prompt | Show new geometry if preference enabled | New target/session and assistance flag |
| Skip | Replace geometry atomically with new prompt | Finalize previous measurable attempt; do not count guide geometry |
| Completed acknowledgement | Hide old guide during 550 ms acknowledgement | Outcome already frozen; no further learning |
| Stop | Hide | Finalize once, keep preference |
| Try again | Same guide | Clear attempt evidence only |
| Enable trace | Show guide at preferred/fitted size | Change effective target if first activation; interrupt existing ink; set sticky traced flag |
| Disable trace | Hide | Retain effective size; sticky traced flag remains; interrupt ink because alignment mode changes |
| Opacity change | Update opacity | Nonzero changes preserve geometry/evidence; zero/nonzero crossing rebases assessment mode; assistance is sticky |
| Size change | Update geometry/size | Interrupt existing attempt; increment targetRevision |
| Pan/zoom | Guide stays in place | Interrupt prompt attempt before camera changes; clear prompt evidence; lifetime ink remains |
| Resize/DPR change | Refit/recenter | Interrupt attempt only if CSS guide transform changes; DPR-only changes do not alter CSS metrics |
| Clear canvas | Same active guide | Preserve target, reset raw evidence, interrupted attempt excluded from learning |
| Import | Hide during restore; restore after validated session load | Discard pre-import responses and evidence |
| Preference reset | Default off, 25%, 320 px | Interrupt geometry-dependent evidence; preserve learning |

If camera movement occurs while the mouse is drawing, preserve existing drawing behavior and release endpoints, but mark that prompt attempt interrupted before continuing. Never stitch pre-pan screen coordinates to post-pan coordinates into a scored trace.

### 12.4 PNG and drawing persistence

Keep PNG exports as background plus user ink only. The guide is excluded even when visibly traced. The offscreen PNG context remains opaque and paints its background explicitly.

Do not serialize trace SVGs or rendered guide pixels into drawing chunks. The backup stores guide preferences and canonical active target geometry only.

Test transparent ink previews over a stable guide, initial resize, clear, huge-canvas pan, and existing camera exposure/commit behavior. Verify no permanent blur or ghost trails.

## 13. Recognition improvements

### 13.1 Scope and separation

Improve general lifetime primitive detection and prompt-specific correspondence separately:

- General recognition identifies actual Triangle / Square / Circle primitives without knowing what the user was asked to draw.
- Prompt evaluation measures correspondence to a known reference, including imperfect/unrecognized attempts.
- Prompt completion from a reference fit does not fabricate a general primitive count or relationship event.
- Recognized lifetime shapes are counted once through the existing recognition path.

The current score field remains a geometric confidence-like value, not a probability. Add fit diagnostics only after classification decisions; preserve variation/relationship descriptor independence.

### 13.2 Retain unfinished multi-stroke constructions

Extract scheduler-independent pending-state management to RecognitionCore and use it in both normal worker and fallback.

Required behavior:

1. Keep the single-stroke fast path.
2. A successful single-stroke shape is emitted immediately and never inserted into pending unmatched strokes.
3. The 700 ms timer schedules analysis; it no longer clears all pending strokes.
4. Keep unmatched candidate components for 30 seconds since their newest relevant stroke. A new nearby stroke refreshes that component.
5. Expiry runs on new stroke/analysis/context-change events, not an idle polling loop.
6. Maximum pending strokes=128 and maximum pending coordinate pairs=12,288. Expire oldest unconsumed components when either cap is exceeded.
7. General recognition has no guarantee for constructions abandoned beyond that retention window. Active prompt-local evaluation retains its own bounded evidence until a prompt boundary, independent of this general timeout.
8. After emitting a multi-stroke candidate, remove all its consumed source IDs from pending state before the next analysis.
9. A single stroke cannot be used by two accepted multi-stroke candidates in the same analysis.
10. Clear/import increments engine epoch and clears pending state and deferred jobs.
11. Delayed responses from previous epochs are ignored by main.js.
12. Worker crashes rebuild the fallback with a copy of still-unconsumed pending strokes supplied by the wrapper; do not re-emit already accepted strokes.

The wrapper must retain a bounded pending mirror so worker failure can recover actual unmatched inputs. Remove mirrored source IDs when a result is acknowledged. Do not transfer/detach the only persistent or recovery copy.

### 13.3 Candidate grouping

Use world geometry and capture-scale summaries consistently. Do not use the current camera zoom as a retrospective grouping metric.

Candidate construction:

- Connected components from bounding-box/endpoint proximity.
- Complete single strokes already handled by the fast path.
- Component subsets built from endpoint connectivity and compatible outline fit.
- Recent suffixes as retry hypotheses.
- Whole-component fallback.

Maximum hypotheses per analysis=40. Analyze them in deterministic order: complete high-coverage fits, then higher normalized fit quality, then fewer unexplained strokes, then stable source-ID ordering.

Use endpoint proximity threshold max(4 CSS px, 0.06*smaller candidate diagonal), converted into world units with the relevant scale summary. Spatial adjacency alone is insufficient: fitting must demonstrate that the strokes support the same outline.

For mixed capture scales, use the existing validated source-scale summary and preserve its unavailable-size semantics. Add scale invariance tests at zoom 0.25 / 1 / 4 and mixed-scale inputs.

### 13.4 Fit raw ink, not only the convex hull

Keep hull geometry for bounds/initial hypotheses, but validate against the actual stroke paths.

For each candidate:

1. Validate finite points and subpath boundaries.
2. Arc-length resample into at most 256 general-recognition points; preserve each subpath's endpoints.
3. Produce rectangle, triangle, and ellipse fit hypotheses using current geometry helpers.
4. Evaluate raw-ink-to-outline RMS distance and 90th-percentile distance.
5. Evaluate coverage along each fitted edge/curve, using 64 equal-arc-length bins.
6. Measure path length relative to fitted perimeter, closure gaps, and unsupported interior crossings.
7. Reject candidates with incompatible topology, insufficient coverage, or no adequately separated best fit.
8. Return normalized diagnostics and rejection reasons for fixture calibration.

Outline coverage means a bin is supported by actual ink within max(1.5 CSS px, 0.035*shape diagonal). For polygons, also compute per-edge support; a filled hull around an X/L is not a traced outline.

Retain shape symmetry handling and ellipse aspect-ratio support. Use closed-curve ellipse fitting and raw residuals to reject irregular blobs; do not raise the old circularity threshold and thereby exclude elongated ellipses.

### 13.5 Initial classifier constants

Use these as explicit initial values in one exported configuration object:

| Gate | Initial value |
|---|---|
| Minimum point count | 8 |
| Minimum general shape diagonal | 24 CSS px, replacing 34 |
| Minimum general shape area | 60 CSS px squared, replacing 150 |
| Boundary RMS | ≤max(1.5 CSS px, 0.035*diagonal) |
| Boundary 90th-percentile distance | ≤max(3 CSS px, 0.07*diagonal) |
| Total outline coverage | ≥0.80 |
| Polygon minimum per-edge coverage | ≥0.65 |
| Ink/perimeter ratio | 0.78–1.45, preserving initial existing limits |
| Best/second-best normalized fit margin | ≥0.08 unless topology uniquely determines one primitive |
| Tiny accidental-mark rejection | Always reject diagonal <8 CSS px |
| General pending component lifetime | 30 seconds |
| Analysis debounce | 700 ms |

Normalize CSS thresholds into world units with capture scale. Size floors do not apply to line/angle practice assessment as primitive classification gates.

These constants are initial implementation settings, not evidence that accuracy will improve by a predetermined amount. If qualification fixtures require tuning, change only the centralized constants, document the measured tradeoff, and rerun the entire detector acceptance matrix. Do not silently relax tests or remove negative examples.

Maintain debug reasons such as too-small, open-contour, insufficient-edge-coverage, excessive-boundary-error, ambiguous-fit, incompatible-topology, and expired-partial-construction.

### 13.6 No duplicate counts or false training

Every accepted result carries exact sourceStrokeIds. The recognizer core consumes those IDs synchronously before emitting. main.js validates result epoch and only then records primitive, variation, relationship, and history events.

Prompt evaluation observes the same recognized results but may also evaluate raw failures. It writes only prompt/learning outcomes, not additional primitive recognition events.

A trace reference is never a candidate stroke. Trial geometry drawn before the active recognition boundary cannot complete the prompt.

### 13.7 Real-user fixture collection

Add an optional Settings action Export recognition sample only when there is retained recent prompt evidence. This exports the selected local attempt's bounded raw coordinates, requested target, assistance, evaluator/recognizer versions, and user-provided expected category or “not a shape.” It uses the same standard download mechanism.

Do not collect or upload anything remotely. The user can manually add useful sample files to tests/fixtures/recognition after reviewing them. This debugging export is optional; core delivery must not depend on collecting more data.

Keep tuning and holdout fixture groups separate. Preserve original labels and seeds. Report performance on both synthetic and real retained examples when available; do not imply a synthetic corpus guarantees personal handwriting accuracy.

## 14. Portable backup format

### 14.1 Ordinary backup envelope v1

All ordinary exports use this structure:

~~~json
{
  "format": "art-trainer-backup",
  "backupVersion": 1,
  "exportId": "unique-id",
  "createdAtMs": 1790980000000,
  "createdAtIso": "ISO-8601 UTC value derived from createdAtMs",
  "timezone": "America/Toronto",
  "app": {
    "name": "Art Trainer",
    "schemaRelease": "adaptive-practice-v1"
  },
  "included": {
    "telemetry": true,
    "learning": true,
    "preferences": true,
    "drawing": false,
    "activePrompt": false,
    "canvasRelationships": false
  },
  "payload": {
    "telemetry": {
      "shapeCounts": {},
      "practice": {},
      "direction": {},
      "variation": {},
      "history": {},
      "relationships": {},
      "prompts": {},
      "forms": {}
    },
    "adaptivePractice": {},
    "preferences": {},
    "promptSelection": {
      "category": "mixed",
      "mode": "mixed",
      "profile": "varied"
    },
    "drawing": null,
    "canvasRelationships": null,
    "activePrompt": null
  },
  "integrity": {
    "algorithm": "SHA-256",
    "payloadDigest": "64 hexadecimal characters"
  }
}
~~~

The empty objects above stand for complete valid domain snapshots, not permissive arbitrary objects. Each versioned store retains its own version property. Unversioned primitive counts stay unversioned inside their payload.

Use a real createdAtMs value at export; the illustrated number is not a required timestamp.

### 14.2 Drawing and active prompt

When Include drawing and resumable active prompt is checked:

- drawing is a normalized StrokeStore v2 vector bundle, with recomputed bounds and completed strokes only.
- canvasRelationships includes the validated current-canvas registry.
- activePrompt includes a sanitized canonical target, assistance/effective-scale state, timing, and selections.
- Runtime spatial grids, raw attempt points, pending jobs, consumed-ID sets, and worker handles are omitted.
- Completing/terminal-pending prompts export as idle after coherent accounting; they are never resumed as a second completion.
- Include a drawingDigest in the canvas registry wrapper to bind it to the vector bundle.
- Imported registry geometry must also pass its own validator.

When unchecked:

- drawing, canvasRelationships, and activePrompt are null.
- All lifetime relationship telemetry remains included.
- Only prompt-selection preferences are preserved; a telemetry-only restore starts idle.
- The file does not claim to contain drawing history or a recoverable raw attempt.

### 14.3 Integrity

Compute SHA-256 over a canonical JSON serialization of payload: object keys sorted recursively, arrays in original order, standard JSON numeric/string encoding, no whitespace. Normalize -0 to 0. Disallow non-JSON values.

Use crypto.subtle.digest when available, with a local pure-JavaScript SHA-256 fallback. Do not require secure-context-only crypto for file:// export/import. Both implementations must match published SHA-256 vectors and identical payload fixtures.

The digest detects accidental modification/corruption; it is not authentication. Validate structure, limits, and data even when the digest matches.

### 14.4 Export snapshot ordering

Before snapshotting:

1. Disallow export in the middle of an active mouse stroke; show “Finish the stroke to export.”
2. Acquire the data-operation guard.
3. Pause automatic-next and new evaluation application.
4. Commit visible prompt timing.
5. Finish any pending terminal accounting in memory through idempotent operations.
6. Clone all selected live store snapshots, preferences, model, and completed vectors at one consistent boundary.
7. Flush existing dirty stores when possible, but do not fail the export just because persistence failed.
8. Release the guard and resume prior prompt timers using remaining delay.
9. Validate the cloned bundle, compute its digest, and request the download.

Heavy serialization/digest work is asynchronous or idle-sliced after the coherent clone. Export must not omit unsaved current telemetry merely because raw localStorage is older.

If a domain is corrupted/blocked and no trustworthy complete snapshot exists, do not export its default zero state as a successful complete backup. Offer recovery export and explain which ordinary backup sections are unavailable.

### 14.5 File download

Generate a UTF-8 application/json Blob. Use URL.createObjectURL and a temporary anchor with download. Use a safe filename:

~~~text
art-trainer-backup-YYYYMMDDTHHMMSSZ-exportId.json
~~~

The timestamp is UTC; visible UI timestamps use the browser's local timezone. Include only a short alphanumeric exportId in the filename.

Remove the anchor after requesting the download. Revoke the Blob URL after 60 seconds or when superseded/cleaned up. Do not revoke it before the browser can start the download.

Status text: “Backup download requested.” The application cannot verify the browser's final save path, cancellation, or successful disk write. Persist lastExportRequestedAtMs as optional backup metadata in PracticePreferences; it is not a practice statistic.

## 15. Import validation and section selection

### 15.1 Limits

| Limit | Value |
|---|---|
| File size before reading | 64 MiB |
| Maximum JSON nesting depth | 32 |
| Maximum drawing strokes | 200,000 |
| Maximum drawing coordinate pairs | 2,000,000 |
| Maximum coordinate magnitude | 1,000,000,000,000 |
| Maximum history day records | 100,000 |
| Maximum model/recent rows | Exact finite-domain keys; ≤500 recent summaries |
| Maximum general string field | 512 characters unless a documented codec allows more |
| Maximum ordinary imported raw SVG/HTML | Zero; not accepted as rendering input |

Reject limit violations with actionable messages. Do not truncate imported telemetry or vectors silently. A smaller telemetry-only export can be suggested when a full backup exceeds the file limit.

Parse errors include a general file-format explanation, not raw file contents displayed as HTML. Check File.size before File.text/FileReader. Never fetch a local file path.

### 15.2 Strict codecs

For every selected section:

- Require expected version, object shape, own-property maps, finite numeric values, and nonnegative safe-integer counts.
- Reject prototype-sensitive keys such as __proto__, prototype, and constructor.
- Validate histogram/bin sums against totals with existing distance tolerances.
- Validate shape/form/relation enums, symmetry modes, model key domains, day-key validity, and available/undefined distinctions.
- Normalize strokes through a strict codec; recompute visual bounds from coordinates and width.
- Restrict stroke colors to actual color syntax accepted by the application: hex, rgb/rgba, hsl/hsla, and a finite basic-name allowlist. Reject url(), var(), markup, and control characters.
- Validate relationship polygons, instance IDs, pair directions, and registry/drawing association.
- Reconstruct active reference SVG from structured geometry; never assign imported SVG strings to innerHTML.
- Require supported evaluatorVersion/learnerVersion for learning restoration. Unknown future versions cannot be guessed.
- Preserve historical baseline and days. Cross-domain totals need not match because systems started at different times and can be reset independently.
- Validate model consistency internally: observation counts and component counts cannot be negative or exceed defined eligible totals; posterior numbers must be finite and at least their prior values.

Do not call lenient normalizers that silently discard invalid input and then treat the result as validated. Add strict import wrappers or strengthen existing normalizers without damaging legitimate legacy loads.

### 15.3 Supported formats and migrations

Support:

1. This versioned backup envelope v1.
2. Older internal drawing formats v1/v2/v3 through their codecs, when wrapped in a recognized supported backup section.
3. Existing store versions with explicitly coded migrations.
4. A narrowly identified legacy data export only if the repository actually has such a format and an import fixture is added.

There is currently no ordinary telemetry export feature. Do not claim arbitrary prior JSON/localStorage dumps are supported. Recovery exports are diagnostic bundles, not ordinary restore inputs.

Unsupported future backupVersion fails before writes. Unsupported learning versions allow the user to deselect Learning while restoring other valid sections; do not silently reset their model.

### 15.4 Preview and restore selection

After full file validation, show:

- File timestamp/timezone, scope, format version.
- Current versus incoming principal totals.
- Current versus incoming learning sample counts, split freehand/traced.
- Drawing stroke count if present.
- Preference changes.
- Whether an active prompt can resume.
- Explicit corruption/migration warnings.

Checkboxes: Telemetry, Learning, Preferences & practice selection, Drawing & matching canvas relationships, Active prompt. Default selected: all valid sections present. Active prompt requires Drawing and Preferences. Drawing's registry is never selected independently.

Validation errors block their dependent selections. A user may explicitly exclude an invalid optional section; the selected restore must be fully valid and preview must identify what remains unchanged.

Before confirmation, create and offer a recovery backup of the current selected domains. If ordinary recovery is impossible because current data is corrupt, offer the raw recovery format instead.

Final confirmation copy: “Replace the selected data with this backup? Existing selected counters and learning data will be replaced. Close other Art Trainer tabs before restoring.” Buttons: Cancel / Replace selected data.

Do not implement merge or add imported totals to existing totals. Repeat import of the same file yields the same restored data.

### 15.5 Canvas relationship rules

- Telemetry-only restore leaves current drawing and its valid current-canvas registry untouched.
- Full drawing restore replaces both vectors and the associated registry.
- Drawing restore with no valid registry starts an empty registry and explains that current-canvas relationships are unavailable; lifetime relationship totals remain as selected.
- A registry whose drawing digest disagrees must not be applied.
- Drawing restore without active prompt starts idle.
- An imported active prompt resumes with a fresh recognition boundary and no old raw evidence.

If Telemetry replaces lifetime relationship totals while Drawing is not selected, keep the current registry as canvas state; do not count its existing shapes/relations again.

## 16. Safe restore transaction and crash recovery

### 16.1 Why a journal is necessary

localStorage does not provide a multi-key transaction. An import can replace many counters and drawing chunks, and a reload can occur between writes. A try/catch alone does not prevent a mixed dataset.

Use a write-ahead journal, recovered before any application store loads. The journal stores original and replacement values for the exact allowlisted keys touched by the selected restore.

### 16.2 Journal structure

~~~text
version: 1
transactionId
createdAtMs
phase: prepared | committed
changes: [{ key, before: string|null, after: string|null }]
selectedSections
~~~

Use strings/null to preserve original key bytes for rollback, including corrupted originals. Never put arbitrary imported storage keys in changes. Construct keys only through TelemetryCodecs and StrokePersistence's known prefixes.

The journal and proposed final values have peak storage overhead. If preparing the journal exceeds quota, abort before changing destination keys. A backup fitting by itself does not guarantee that the journal fits; report this accurately and suggest deselecting Drawing or exporting current data first.

Do not delete the user's data merely to make room for a transaction.

### 16.3 Commit sequence

1. Verify no stroke is active and acquire the operation guard.
2. Pause input mutation, prompt next/completion application, workers, idle evaluators, and every affected store's pending writes.
3. Freeze an in-memory current snapshot and obtain current native key strings.
4. Encode normalized selected sections into the complete planned key changes, including deletion of stale selected drawing chunk keys.
5. Validate final drawing manifest/chunks through an isolated in-memory storage adapter.
6. Write and read back phase=prepared journal.
7. Apply after values sequentially; use removeItem for null.
8. Write drawing chunks before its manifest. Keep legacy telemetry key names unchanged.
9. Read back all affected values; parse through strict codecs and confirm expected semantic snapshots.
10. Write and read back phase=committed journal as the commit point.
11. Reinitialize selected in-memory stores from normalized snapshots, rebuild drawing/relationship spatial grids, clear old evidence, increment engine epochs, and render once.
12. Remove the committed journal and release the operation guard.
13. Resume drawing/recognition and the validated imported active prompt or idle state.

Do not show success before step 10 succeeds. After step 10, cleanup failure is recoverable as a committed transaction; do not roll back a proven committed restore.

### 16.4 Failure and startup recovery

Before commit point, rollback to before values. To reclaim space safely, remove only the affected destination keys, then restore originals while keeping the journal. Unaffected keys must never be removed.

Startup order:

1. Acquire guarded storage.
2. Inspect/strictly validate import journal.
3. Prepared journal: restore before values.
4. Committed journal: verify after values; if incomplete, reapply them from the journal.
5. Remove journal only after read-back verification.
6. Load normal stores.

A malformed journal or unrecoverable storage failure blocks durable application writes, preserves all raw data, and offers recovery export. The application can show an in-memory drawing/inspection mode, but must not silently load a mixed dataset as though restore succeeded.

Tests must simulate interruption before and after every write boundary, including journal creation, manifest write, commit-marker write, and cleanup.

### 16.5 Browser-storage unavailable / read-only cases

Wrap access to window.localStorage itself in try/catch; the getter can throw.

- If storage cannot be read at all, use the in-memory adapter and show “Session-only: export a backup before closing.”
- If storage can be read but writes fail, retain existing loaded data and current in-memory changes. Do not replace it with an empty memory store.
- Normal drawing, prompt learning, and export continue.
- Durable import is disabled when transaction storage is unavailable.
- Offer an explicit “Load for this session only” action after preview. It replaces selected in-memory sections, is clearly nonpersistent, and retains a current recovery bundle in memory for export.
- Do not present a session-only import as a successful saved restore.
- Retry storage is explicit. It validates and saves the current coherent dataset through the same transaction path; it never resets or numerically merges counters automatically.

Keep corruption blocking per domain, rather than treating one damaged telemetry store as permission to erase unrelated stores.

### 16.6 Multiple tabs

There is no portable atomic filesystem/database lock promised for file:// storage.

Use the temporary data-operation-lock and the storage event as best-effort coordination. All normal writers check for a foreign active operation lock before persisting; other tabs suspend mutations when they observe it. Lock expiry=30 seconds and refresh only during restore work, not in an idle polling loop. Verify ownership before each transaction write.

If ownership is lost, stop and recover the prepared transaction. The restore UI explicitly requires closing other tabs. Do not claim absolute concurrent-tab safety from a getItem/setItem lease; actual correctness is guaranteed for the documented single-writer restore operation.

Normal cross-tab autosave remains outside this release's synchronization scope. A stale tab must not be allowed to overwrite a freshly imported dataset after observing the transaction; mark it as requiring reload.

## 17. Saving a backup inside the repository

### 17.1 Supported portable process

Create telemetry/backups/README.md during implementation so the directory is present and Git-trackable. Explain:

1. Use Settings → Export backup.
2. Save the downloaded JSON into telemetry/backups using the browser's Save As location, or move it there after download.
3. Keep an additional copy outside the repository for recovery.
4. Commit/push through the user's normal Git process if repository history/remote backup is desired.
5. Restore through Settings → Import backup after moving the app, changing browsers, clearing storage, or recovering a machine.

Do not ignore telemetry/backups by default. Existing drawings/ ignore behavior remains. Do not generate a fake backup file with sample statistics and label it as the user's data.

A normal page cannot choose an arbitrary download path, silently overwrite a repo file, or commit to Git. Standard downloads are the chosen implementation under the user's no-server constraint.

### 17.2 Remove conflicting save UI

Remove the Ctrl-click showDirectoryPicker PNG branch and the “run node server.js to save directly” message. Make normal click and Ctrl-click use the same portable PNG download, or remove the undocumented modified-click behavior entirely.

Remove runtime worker warnings that recommend starting a server as a required upgrade path. Log the factual fallback status without suggesting that the requested no-server use is unsupported.

Do not extend the POST /save server endpoint. Existing server.js can remain an optional historical developer utility, but document that application features do not require it.

### 17.3 Offline asset cleanup

Remove the remote Google Fonts link. Use the existing font stack with local/system fallbacks, or bundle an appropriately licensed font only if needed. Do not add external stylesheet, script, analytics, image, or model URLs.

The implementation and browser verification must succeed with the network offline.

## 18. Reset, clear, import, and migration semantics

| Action | Drawing | Existing lifetime telemetry/history | Learning | Trace preferences | Active prompt |
|---|---|---|---|---|---|
| Clear canvas | Cleared, including chunks | Preserved | Preserved | Preserved | Target retained; evidence interrupted/rebased |
| Reset one existing source counter | Preserved | Existing matching reset semantics | Preserved | Preserved | Rebase affected evidence; no stale results |
| Reset prompt statistics | Preserved | Prompt totals/matching history reset | Preserved | Preserved | Target retained; accounted as shown again only in reset prompt domains |
| Reset form statistics | Preserved | Form totals/matching history reset | Preserved | Preserved | Rebase affected form evidence |
| Reset adaptive learning | Preserved | Preserved | All posteriors, recent summaries, learning exposures reset | Preserved | Same target, new evidence; no pre-reset quality |
| Reset tracing preferences | Preserved | Preserved | Preserved | Off / 25% / 320 px | Interrupt if geometry changes; target remains |
| Reset all telemetry | Preserved | All telemetry/history/current registry reset per existing design | Reset | Preserved | Same target, fresh shown baseline and evidence |
| Telemetry-only import | Preserved | Selected domains replaced | Replaced only if selected | Replaced only if selected | Idle; no synthetic Stop event |
| Drawing-only import | Replaced | Preserved | Preserved | Preserved unless selected | Idle unless validated active prompt selected |
| Full import | Replaced | Selected domains replaced | Selected model replaced | Selected settings replaced | Valid active target rebased or idle |

Every destructive reset retains the existing deliberate confirmation pattern. Cancel all affected pending writes before reset. Prevent old timers or worker callbacks from repopulating reset data.

Learning reset starts a new model baseline; it does not erase the user's existing practice counts. Individual legacy source resets do not silently erase their independently learned ability model. Explain this separation in Settings.

After master reset while a prompt remains visible, record that current target as shown once in the new prompt/learning/history domains. Do not resurrect prior attempts or generate a fake completion.

Update pending terminal recovery atomically with reset/import: settle or explicitly discard it at the user's confirmed destructive boundary. An old pending event must never replay into freshly reset/imported counters.

## 19. Performance, resource, and usability constraints

### 19.1 Initial budgets

| Operation | Target on the same desktop used for baseline |
|---|---|
| Idle | No app animation/polling loop; no continuous model work |
| Simple line/corner/primitive evaluation | Median <5 ms, p95 <16 ms |
| Candidate-based 2D composition evaluation | Median <20 ms, p95 <50 ms |
| Existing single-form best-attempt analysis | Preserve existing <20 ms mean check |
| Existing two-form best-attempt analysis | Preserve existing <60 ms mean check |
| Adaptive next-prompt selection | Median <10 ms, p95 <30 ms |
| Slider update | One coalesced rendering update per animation frame |
| Recognition while drawing in fallback | Schedule outside mousemove; idle-slice expensive candidate batches |
| Backup/import large work | Visible progress and cooperative yields; no new drawing accepted during coherent commit |

Measure before/after on the same machine and fixtures; report absolute and relative values. Avoid flaky single-call timing assertions. These budgets do not authorize reducing the accuracy corpus or dropping required safety checks.

### 19.2 Memory/storage

Bound raw prompt and recognizer pending points as specified. Model key space is finite. Recent summaries are bounded and expose pruning metadata. Store canonical geometry once per active target, not full SVG/model copies per summary.

Keep append-oriented stroke storage. Do not serialize the entire drawing after each mouse event or add model training to mousemove.

Autosave preferences after a 250 ms debounce or immediately at change completion, and flush on pagehide/beforeunload when possible. Existing stroke autosave timing can remain. Do not rely on unload handlers for download or guaranteed persistence.

### 19.3 UI behavior

- All controls remain keyboard reachable with visible focus.
- Sliders have associated labels and current value text.
- Clicks on new controls do not create canvas strokes.
- Escape closes import preview and cancels reset confirmation; it does not discard an in-progress committed restore.
- Drawer remains scrollable within the viewport without making the canvas page scroll.
- Test 1366×768, 1920×1080, 768×1024, 390×844, and 320×568.
- No canvas redraw/model work while hidden except finishing required persistence/transaction recovery.
- Avoid frequent aria-live score announcements; announce prompt changes and terminal outcomes, not every pointer movement.
- Imported text/reason metadata is assigned with textContent, never executable markup.

## 20. Detailed verification plan

### 20.1 Baseline and fixture discipline

Before changing behavior:

1. Record current Git status and preserve unrelated user edits/document moves.
2. Run the existing runtime, prompt, telemetry, drawing persistence, worker-parity, and performance suites.
3. Record current stress-accuracy results from the actual classifier.
4. Use stress-cluster2 for the current cluster-ensemble baseline; stress-cluster alone is a historical diagnostic, not the runtime acceptance contract.
5. Freeze deterministic seeds and expected labels in new fixtures.
6. Divide detector tuning and holdout seeds/files before changing thresholds.
7. Record browser versions and test machine details in the implementation report.

Tests must assert behavioral outcomes and data preservation. Avoid tests that merely reproduce formulas in the implementation without an independently constructed expected scenario.

### 20.2 New pure-module / state tests

| Suggested test file | Required cases |
|---|---|
| tests/storage-adapter.js | localStorage getter throws; reads work/writes fail; quota failure; memory export retains changes; foreign operation lock |
| tests/practice-preferences.js | First-run 25%/320/off; exact reload values; invalid data preserved; zero opacity; min/max width; reset and timer cancellation |
| tests/prompt-geometry.js | Canonical contours; stage bounds; descriptor correctness; uniform scaling of polygons, lines, corners, forms, layouts; no arbitrary imported SVG |
| tests/attempt-evaluator.js | Clean references score highest; perturbed metrics reduce relevant components; raw unrecognized failures get measurable errors; insufficient ink is unavailable |
| tests/attempt-evaluator-symmetry.js | Square 90 / rectangle 180 / triangle 120 or 360 / ellipse 180; round-circle rotation unavailable; line reversal penalized |
| tests/prompt-attempt-lifecycle.js | Try again; partial construction; first/best finalized attempts; one quality update per prompt; no-ink Skip; technical interruptions |
| tests/adaptive-practice-stats.js | Bayesian updates; availability masks; freehand/traced separation; finite cell keys; 500/512-KiB ring limits; migrations/reset/corruption |
| tests/adaptive-selector.js | All categories; exact constraints; seeded reproducibility; cold start; weak-cell bias; exploration; novelty; spacing across reload |
| tests/recognition-core.js | 700-ms analysis does not drop partials; 5/15-second pauses; 30-second expiry; bounded pending state; source consumption |
| tests/recognition-outline-fit.js | Blob/star/X/L rejection; ellipse/rectangle/triangle positives; closure and edge coverage; tiny marks; concavity |
| tests/recognition-worker-parity.js | Core outputs/IDs/reasons match worker and fallback; crash recovery; no detached source buffers; old epoch dropped |
| tests/telemetry-codecs.js | Every existing/new version; unsafe keys; invalid sums; safe integer overflow; history baselines; color/geometry validation |
| tests/data-backup.js | All-domain snapshots; unsaved in-memory changes; telemetry versus full scope; UTC filenames; canonical digest; portable crypto fallback |
| tests/data-import.js | Preview without writes; replace/idempotent repeated restore; selections/dependencies; unsupported versions; mismatched registry/drawing |
| tests/data-transaction.js | Throw/crash before and after every write; prepared rollback; committed completion; stale timers; cleanup failure; quota preparation abort |
| tests/prompt-terminal-recovery.js | Duplicate callbacks/clicks; crash between each store; 128-ID ring; pending outcome replay; reset/import invalidation; midnight replay |
| tests/trace-reference-ui.js | Layer order; opacity isolation; persistent width; viewport fit; no pointer interception; scale-aware scoring; completion/Skip/Stop behavior |
| tests/adaptive-practice-ui.js | Category states; hidden dimension persistence; accessible values; reasons; reset controls; import cancellation and confirmation |

### 20.3 Adaptive selection assertions

Use seeded batches of at least 10,000 selections for distribution checks, with novelty memory reset according to each fixture:

- Uniform unexplored Line cells: every eligible orientation and length cell appears; no empty eligible bin.
- Two equally covered cells, one with 20 observations around quality 0.30 and one around 0.90: exploit selections favor the weaker cell by at least 2:1.
- Empty quality with imbalanced legacy counts: UI reason is exploration, never weakness.
- Same model/seed/configuration: same structure/geometry/descriptors.
- Line and Angle selections emit zero Shape exercises.
- A deliberately weak defined rotation changes generated rotation, not just shape type.
- Traced observations cannot change freehand posterior rows or freehand exploit ordering.
- Some well-performing cells continue appearing through exploration.
- Import/reload preserves posterior behavior and recent-repeat memory.
- A cell impossible under Simple is excluded and cannot be falsely named as the selected target.
- Unsupported/corrupt learner state degrades to honest exploration, without clearing its original stored bytes.

### 20.4 Detector qualification matrix

Use at least 200 samples per positive family/condition and 500 per negative family where practical. Compare current and proposed code on identical inputs.

| Condition | Release requirement |
|---|---|
| Clean supported primitives, including generated prompt references | ≥99.5% correct per family; no significant regression from baseline |
| Moderate jitter up to 3 CSS px on normal-size shapes | ≥98% correct per family |
| 20–40 CSS px shapes at 1 px jitter | ≥85% correct; improve the baseline small-shape rejection where size is sufficient |
| Rotation/proportion ranges currently supported | Preserve recognition and descriptor correctness |
| Single-stroke and multi-stroke examples | Exactly one correct result per intended primitive |
| Multi-stroke square with 5/15-second inter-edge pauses | One Square, no edge-as-shape counts |
| Expired construction beyond 30-second general retention | No stale unrelated merge; prompt-local matching remains bounded and independent |
| Nearby/nested complete shapes | Preserve existing 13/13 ensemble scenarios |
| Lines/L/X/stars/pentagons/hexagons/half arcs | ≤1% primitive false-positive rate per negative family |
| Random irregular blobs | ≤5% primitive false-positive rate on the frozen holdout corpus |
| Completed guide with poor/wrong-type ink | No prompt completion solely from hull shape |
| Zoom/DPR changes | Same intended classification and CSS descriptors within tolerance |
| Worker/fallback | Identical classification and exact consumed source IDs |
| Duplicate/late messages | No additional counts, relations, prompt completion, or training |

Do not label a slow-square case passing merely because the engine correctly returns nothing: the new expected behavior within retention is recognition of the completed square.

If these initial gates cannot be met simultaneously, report the measured conflict and retain the best reviewed detector configuration. Do not claim the detector improvement complete, invent a quality gain, or weaken the holdout thresholds without documenting the decision and obtaining user steering on the material tradeoff.

### 20.5 Integration and regression tests

Preserve and rerun existing relevant suites, especially:

- main-runtime-smoke and stats-drawer-ui.
- prompt-generator-phase9, prompt-matcher-phase9, prompt-session, prompt-stats-phase9.
- phase9 / phase9-1 UI, similarity, compositions, form detection, best-attempt, session-statistics, and worker-parity tests.
- recognition-main-worker-boundary, recognition-flat-payload, recognition-prompt-provenance, recognition-variation-worker, recognition-relationship-worker.
- practice-stats, corner-analysis, stroke-direction-analysis/stats, shape-variation geometry/stats/coverage.
- history-stats/history-phase9, relationship analysis/stats, phase8-resets.
- stroke-storage-v2, stroke-persistence-v3, stroke-optimization, spatial-index, camera-preview, viewport-math.
- Existing performance suites affected by transparent rendering, candidate retention, and import.

Update assertions only where this specification intentionally changes behavior. Keep counts/metadata/storage invariants intact.

### 20.6 Actual file:// browser verification

Use fresh temporary browser profiles and a temporary copy of the app so smoke actions never change the user's actual browser practice data. Do not run with disabled browser security/CORS flags.

Test current installed Chrome and Edge. Test Firefox if available; if unavailable, explicitly mark it unverified rather than assuming storage behavior is identical.

Required manual or automated sequence:

1. Open the copied index.html as an actual file:// URL with network disabled.
2. Confirm all local scripts/CSS load and no remote font/model request is needed.
3. Start every category and applicable dimension/profile combination.
4. Draw a line, corner, primitive, and multi-stroke shape; verify counts, quality, and adaptive state.
5. Enable Trace, set opacity=25%, width=400; pan and zoom; guide remains fixed while ink moves.
6. Set opacity=0 and 100%; check guide-only opacity and drawing input.
7. Resize to narrow viewport; preferred width is retained, actual width fits.
8. Reload; preference and selected category persist where browser storage is available.
9. Restore an active full-backup prompt; old vectors never count as new evidence.
10. Export telemetry and full backup files; import into another fresh profile; compare snapshots.
11. Move the app copy to a different path; import restores data regardless of changed file-origin storage.
12. Simulate unavailable/quota storage; drawing/export and explicit session-only import work.
13. Verify malformed import, mismatched digest, and canceled restore leave data unchanged.
14. Interrupt a prepared restore/reload and verify automatic recovery.
15. Verify PNG excludes guide and includes the same drawing/background as before.
16. Verify normal download works on Ctrl-click too.
17. Inspect for thrown exceptions, continuous idle CPU activity, offscreen UI, page scrolling, and stale worker results.

The old browser-smoke-phase9-1.py injects page bytes into about:blank and assumes a server/managed Chromium setup. It may remain useful for layout regression, but it does not satisfy the actual file:// acceptance requirement. Add a distinct browser-file-smoke harness or perform the documented real-browser sequence.

### 20.7 Final restore stress scenarios

Include a long-history fixture, a large chunked drawing, nonempty current-canvas relationships, all six form totals, asymmetric containment, an active traced prompt, pruned recent summaries, a corrupted optional store, and a storage adapter that fails at a specified write number.

Assert that successful restore is semantically exact for selected domains, failed restore leaves original selected bytes/state recoverable, unselected domains are unchanged, and pending writes cannot overwrite the restored dataset.

## 21. Implementation sequence and milestone gates

Implement in this order. Each milestone ends with a reviewable change and its named checks; do not attempt the entire overhaul as one untested rewrite.

### Milestone A — Baseline and safe storage acquisition

**Files:** storage-adapter.js, main.js, existing store lifecycle hooks, baseline tests.

- Preserve current working-tree changes.
- Record baseline recognition/performance metrics.
- Replace unguarded localStorage acquisition with the adapter.
- Add pending-write cancellation/validated replacement APIs to stores.
- Add operation guard lifecycle hooks without changing drawing/recognition behavior.

**Gate:** existing runtime/persistence/reset tests pass; storage getter/write failure still allows drawing and exportable in-memory snapshots.

### Milestone B — Backup codecs, export, and restore safety

**Files:** telemetry-codecs.js, data-backup.js, data-transaction.js, main.js, settings CSS, telemetry/backups/README.md.

- Implement strict codecs for existing schemas.
- Implement ordinary/recovery export and SHA-256 fallback.
- Implement preview/selection/replace restore.
- Implement journal recovery before stores load.
- Add reset/restore suspension hooks and rebuild logic.
- Add repository backup instructions.

**Gate:** complete baseline-domain round trips, invalid-input rejection, quota/crash injection, and section independence pass before adding learning data.

### Milestone C — Structured target geometry and evaluator

**Files:** prompt-geometry.js, attempt-evaluator.js, prompt-generator.js, prompt-matcher.js, prompt-similarity.js, form-reference.js, main.js.

- Make target geometry structured and reproducible.
- Introduce effective transforms and raw prompt-local capture.
- Implement line/corner/primitive correspondence and form adapters.
- Unify live score and completion.
- Add Try again, bounded candidate retention, and interruption boundaries.

**Gate:** reference/self-match, perturbed metrics, scale/symmetry, raw failures, stale-result, and composition tests pass.

### Milestone D — Terminal accounting and learning state

**Files:** prompt-session.js v3, adaptive-practice-stats.js, prompt-stats.js, form-practice-stats.js, history-stats.js, main.js, codecs.

- Add pendingTerminal root field and idempotent terminal event application.
- Migrate affected stats versions without changing old numerical data.
- Add assistance namespaces, first/best finalized metrics, priors/posteriors, and summary ring.
- Add reset semantics and backup support for new domains.

**Gate:** crash/duplicate/midnight accounting tests; exactly one learner update per eligible prompt; no invented legacy quality.

### Milestone E — Adaptive generation and category UI

**Files:** adaptive-selector.js, prompt-generator.js, prompt-diversity.js, prompt-session.js, index.html, css/style.css, main.js.

- Add persistent Line / Shape / Angle / Mixed selector.
- Implement eligible feature-cell enumeration and explicit parameter realization.
- Add adaptive priorities, exploration, spacing, and reasons.
- Rotate corner prompts and maintain supported shape/form breadth.
- Preserve automatic-next and active-card stability.

**Gate:** seeded distribution tests, wrong-category exclusion, histogram/rotation targeting, novelty, reload/import continuity, UI/accessibility.

### Milestone F — Screen-fixed tracing

**Files:** trace-reference.js, practice-preferences.js, index.html, css/style.css, main.js, geometry/evaluator integration.

- Split background/guide/transparent-ink/input layers.
- Implement Trace toggle, opacity, preferred width, viewport fit, and persistent settings.
- Enforce sticky assistance and scoring-mode boundaries.
- Preserve PNG semantics and camera performance.
- Add preference backup/reset handling.

**Gate:** actual pan/zoom guide stationarity, effective-size matching, reload preferences, no pointer interception, no guide telemetry, responsive UI, render regression.

### Milestone G — Recognition core and outline fitting

**Files:** recognition-core.js, shape-classifier.js, recognizer.worker.js, main.js fallback/wrapper, fixture and performance tests.

- Replace destructive debounce buffering with retained components.
- Add bounded recovery mirror and source consumption.
- Improve candidate grouping and raw boundary fitting.
- Tune initial constants using tuning corpus; evaluate frozen holdout independently.
- Preserve descriptor and worker/fallback parity.

**Gate:** detector qualification matrix and existing regression/performance tests. Recognition improvement is not complete merely because clean reference tests pass.

### Milestone H — Offline release verification and documentation

**Files:** index.html, main.js PNG/fallback copy, docs/PROJECT_OVERVIEW.md, new implementation report, backup README, relevant test harness.

- Remove Google Fonts network dependency and directory-picker/server recommendations.
- Run entire affected test suite.
- Perform actual file:// smoke sequence with network disabled.
- Test packaged/copied folder, migrated existing data, and export/import into fresh profiles.
- Write measured before/after results, browser coverage, unresolved limits, and user instructions.

**Gate:** Section 23 checklist fully satisfied or explicit unresolved blocker reported. Do not mark the release complete with unverified no-server operation.

## 22. Implementer clarifications and edge-case resolutions

These rules resolve interactions that otherwise leave room for incompatible implementations.

### 22.1 Exact breadth membership

| Breadth | 2D Shape families | 3D form membership |
|---|---|---|
| Simple | Single primitive only | Box, TriangularPrism, Cylinder; no form pair |
| Varied | Primitive, relationship, 2-item composition | All six single forms; no form pair |
| Full | Primitive, relationship, 2/3-item composition | All six forms and 2-form compositions |

Relationship types remain contains/overlaps/touches. Use the existing valid type-pair pool. Within Full exploration, choose two versus three 2D items with equal probability. For Full 3D exploration, use a 0.28 form-pair probability. Exploit can change subfamily preference through the specified priorities, but cannot exceed the supported item counts.

Simple Line and Angle still vary their relevant features within simple profile ranges; Simple does not mean one fixed horizontal line or right angle.

### 22.2 Assistance versus alignment mode

Assistance is an honest learning label, not the switch that determines coordinate alignment.

- assessmentMode is fixed-screen when Trace is enabled and opacity>0 at the current attempt boundary.
- assessmentMode is translation-aligned when the guide is hidden/disabled.
- Effective scale remains fixed after initial trace activation for that prompt.
- Trace toggle changes and opacity crossings between zero/nonzero are assessment-mode boundaries. With existing ink, interrupt and clear current evidence; nonzero-to-nonzero opacity changes do not.
- Once any nonzero guide is shown for a prompt, assistance remains traced even after hiding it.
- If assistance changes after a finalized quality-bearing attempt already exists, mark mixedAssistance=true and exclude that prompt from posterior training. Retain its attempt/effort summary. The next prompt has a clean namespace.
- If assistance changes before any finalized quality-bearing attempt, discard only interrupted raw evidence and collect the first new attempt in the traced namespace.
- Persist assistance/mixedAssistance and the effective scale across reload; fresh raw evidence still starts at a new boundary.

This prevents a freehand score measured before guide activation from being mislabeled as a traced measurement or being used to overstate unaided ability.

### 22.3 Active session fields in final v3 implementation

In addition to Section 6.4, session v3 has root pendingTerminal=null or the frozen terminal recovery event. active includes assessmentMode and mixedAssistance.

The pending event freezes outcome, terminalEventId, target metadata, assistance, effective descriptors, finalized metrics, eventDayKey, eventUtcOffsetMinutes, occurredAtMs, and affected store domains.

History replay uses the frozen eventDayKey/offset; a completion from yesterday replayed after midnight is not counted as today's practice.

### 22.4 Current versus imported preferences

Preferences includes optional lastExportRequestedAtMs=null/nonnegative finite timestamp. A normal preference migration initializes it to null. Import may preserve the file's value, but preview labels it as imported metadata; do not claim a new export occurred.

If Preferences is not selected during restore, preserve all current trace and selection preferences. Restoring an active prompt requires Preferences selected; the active target's frozen effective scale is restored, then fitted to the current viewport.

### 22.5 Learning shown counts and interruptions

The adaptive store records shown exposure once at activation and at an explicit model/master-reset rebase. Showing/hiding Trace, changing opacity, Try again, camera movement, and reload do not increment prompt shown counts.

A technically interrupted attempt increments interruption count only if it had nonzero drawing evidence. It does not increment completed/skipped/stopped or quality observations.

Do not train from a truncated attempt, a mixed-assistance prompt, a stale evaluation, a technical interruption, or an unsuccessful import.

### 22.6 Error paths and fallback selection

If adaptive state is corrupt/blocked, preserve its raw key, use temporary in-memory empty priors, and show “Collecting new samples; saved learning data needs recovery.” Existing valid telemetry may still provide coverage hints.

If an evaluation cannot finish before Stop/Skip, synchronously evaluate simple bounded line/corner candidates or await the already scheduled bounded evaluation while freezing the outcome. Do not transition and later attach a score to the wrong target. Form/composition terminal evaluation may finish asynchronously behind a disabled action state with a cancel-to-no-quality path after 2 seconds; that path records outcome/effort and unavailable quality, not zero.

If generation cannot find a valid targeted cell, use the specified valid fallback and record its actual descriptor/reason. Never block drawing because a model row is malformed.

### 22.7 Import progress and cancellation

Import has states idle → reading → validating → preview → preparing → applying → committed → complete, with failure → recovering as needed.

Cancel is permitted through preview. Once preparing/applying begins, replace Cancel with “Restoring…” and disable other destructive controls. The browser can still be closed; the journal handles that interruption. There is no promise to cancel halfway through a multi-key commit and preserve both datasets without recovery.

Export and reset are disabled during restore. Drawing input is paused only for coherent snapshot/restore boundaries; heavy prevalidation need not stop ordinary drawing until the final preview is accepted, but its “current versus incoming” preview must be refreshed before confirmation if current data changed.

### 22.8 No automatic retroactive data repair

Improving the recognizer does not retroactively change old primitive counts, relationship totals, or daily history. Replaying all historical vector strokes would duplicate or reinterpret previously recorded facts and is outside this release.

The user may explicitly reset counters using existing controls. Import preserves supplied historical aggregates without rerunning recognition on restored ink.

### 22.9 User-facing completion versus durable-save status

Prompt completion can occur in memory when browser writes fail; drawing and practice remain usable. The UI distinguishes “Recognized” from “Saved locally.”

Pending-terminal metadata prevents duplicate durable recovery. If durable stores cannot converge, export the coherent in-memory snapshot and pause automatic-next only when necessary to protect pending-event idempotence. Do not discard a valid completed exercise or announce persistence success falsely.

### 22.10 Full adaptive persistence shape

Use this top-level shape for art-trainer-adaptive-practice v1:

~~~json
{
  "version": 1,
  "learnerVersion": 1,
  "evaluatorVersion": 1,
  "startedAtMs": 0,
  "lastUpdatedAtMs": 0,
  "promptOrdinal": 0,
  "qualityObservationCount": 0,
  "totals": {
    "shown": 0,
    "completed": 0,
    "skipped": 0,
    "stopped": 0,
    "eligibleQuality": 0,
    "unavailableQuality": 0,
    "interruptedAttempts": 0,
    "mixedAssistancePrompts": 0,
    "observationsByAssistance": { "freehand": 0, "traced": 0 }
  },
  "namespaces": {
    "freehand": { "rows": {} },
    "traced": { "rows": {} }
  },
  "recentDescriptors": [],
  "recentSummaries": [],
  "summariesPruned": 0,
  "earliestRetainedAtMs": null,
  "appliedTerminalEventIds": []
}
~~~

startedAtMs/lastUpdatedAtMs use real timestamps at creation/update, not literal zero in production. Rows use Section 10.3. recentDescriptors is capped at 24, summaries at Section 10.7's limits, applied IDs at 128.

qualityObservationCount equals eligibleQuality and the sum of observationsByAssistance. eligibleQuality + unavailableQuality equals completed + skipped + stopped; no-ink, interrupted-only, truncated, mixed-assistance, and unavailable-evaluation terminal events are included in unavailableQuality, not scored as zero.

Canonical row-key grammar:

- Marginal: category|feature|value, for example line|orientation|5.
- Type-scoped marginal: shape|type|feature|value, for example shape|Triangle|size|1.
- Joint: joint|category|ordered feature assignments, for example joint|line|orientation=5|length=1.
- Joint feature assignment order is the order listed for that joint in Section 10.2.
- Defined rotation value includes mode, period, and bin. No rotation key is written for an undefined near-circle rotation.
- Relationship keys include validated type pair, relation, and containment direction where applicable.
- Every key is parsed against finite enums/bin ranges; keys are never accepted just because they contain a delimiter.

Each retained summary includes terminalEventId, occurredAtMs, eventDayKey, promptId, category/family/dimension/type, descriptor, assistance, mixedAssistance, outcome, qualityAvailability, first/best finalized metrics, finalized/interrupted attempt counts, effort totals, evaluatorVersion, learnerVersion, and reasonCodes. Unknown user text is not a model key.

Persist recent summary byte size only as a recomputed validation result, not a trusted imported size value.

### 22.11 Generation must account for the prospective guide transform

Before selecting a next prompt, compute the expected assistance namespace from preferences: traced only when enabled and opacity>0; otherwise freehand.

Pass trace preferences and viewport dimensions into generation. Feature bins are based on prospective effective CSS geometry, not only the tiny card preview. When a cell requests a target length/size in effective CSS units, divide by the prospective displayScale to construct its reference-stage geometry, then fit/check it and recompute the final descriptor.

Filter out cells that cannot be realized under the configured stage/profile/guide size. Enlarging the guide must not make the selector claim it supplied a small-length cell while its effective reference is actually long.

The selector sees the evaluated descriptors of realized candidates. It does not score a stale requested descriptor that differs from the returned target. Changing trace preference after activation starts the defined new evidence boundary; it does not rewrite already recorded exposure as a different exercise.

### 22.12 Recovery export format

Recovery export is a distinct diagnostic format:

~~~text
format: art-trainer-recovery
recoveryVersion: 1
createdAtMs, createdAtIso, timezone
storageStatus: readable | unreadable | read-only | quota-error | recovery-blocked
persistedRaw: allowlisted key -> exact string or null
liveSnapshots: domain -> current validated or explicitly partial in-memory snapshot
diagnostics: [{domain, key, code, message}]
~~~

Include known canonical keys, all known drawing chunk-prefix keys, and any import journal involved in recovery. Exclude unrelated browser storage and operation-lock tokens. If reads are impossible, persistedRaw is empty and diagnostics says so; do not fabricate original values.

Preserve malformed raw strings byte-for-byte. Serialize them as JSON strings, never render them as markup. Diagnostic messages have the 512-character limit and never embed an entire raw key value.

Recovery files use art-trainer-recovery-YYYYMMDDTHHMMSSZ-id.json. The normal Import dialog identifies this format and explains that it is a diagnostic recovery bundle, not a valid ordinary backup; it performs no raw key writes. A future explicit repair tool can consume it only with its own strict conversion/preview. This release must not interpret malformed JSON strings as trustworthy store snapshots.

### 22.13 Snapshot/import workflow state versus selected data

All imports terminate the current runtime prompt without adding a synthetic Stop or other terminal event. The preview must say “Current practice will end; selected data will be replaced.” A validated imported active prompt can then resume.

This runtime invalidation is separate from data-section replacement. If Preferences is unselected, preserve existing category/mode/profile/trace preferences when writing the required idle session. If Telemetry/Learning are unselected, their numerical datasets remain unchanged. Do not train or count the discarded in-flight attempt.

Include the session key and any pending-terminal cleanup in the journal even when only another domain is selected. Any unresolved terminal event is coherently settled before the recovery snapshot or explicitly discarded as part of the confirmed restore; it must not later replay.

### 22.14 Intermediate milestone capabilities

Milestone B can ship internally with telemetry/drawing backups and activePrompt=null. It must not render untrusted legacy SVG to implement active-prompt restore prematurely. Milestone C supplies structured geometry; milestone D supplies recoverable v3 sessions; milestone F supplies complete trace preference/transform behavior. The final release must support the full scope specified in Sections 14–16.

Existing/new-code baseline correctness is a prerequisite for each next milestone. An intermediate limitation is recorded in the implementation report, not described to the user as completion of the requested overhaul.


## 23. Definition of done

The implementation is complete only when all of these are true:

- [ ] Line / Shape / Angle / Mixed are selectable and persist.
- [ ] Dimension and breadth eligibility exactly follow this plan.
- [ ] All categories use actual performance/coverage-aware adaptive selection.
- [ ] Cold-start and low-evidence reasons are honest.
- [ ] Failed raw attempts can inform the learner without relying on successful primitive recognition.
- [ ] First/best finalized attempt metrics and one-update-per-prompt semantics work.
- [ ] Freehand/traced namespaces and mixed-assistance exclusion work.
- [ ] Learner state and bounded recent summaries survive reload and backup restore.
- [ ] Live score, completion, and learning use the same effective target/evaluator.
- [ ] Trace toggle exists; guide stays fixed through pan/zoom.
- [ ] Default opacity is exactly 25%; custom opacity/width persist.
- [ ] Size changes and viewport fitting cannot produce stale or incorrectly sized scores.
- [ ] Guide geometry never appears as ink, telemetry, relationships, or PNG content.
- [ ] Slow multi-stroke constructions within retention are recognized.
- [ ] Raw-ink fitting reduces holdout blob false positives without unacceptable recall regression.
- [ ] Worker/fallback output, IDs, and stale-result behavior match.
- [ ] Settings exports all recorded selected telemetry, including unsaved in-memory changes.
- [ ] Optional full backup restores drawing and bound registry safely.
- [ ] Import preview, strict validation, dependencies, replacement, and repeated-import idempotence work.
- [ ] Journal recovery handles every simulated crash/write failure.
- [ ] Corrupt domains remain recoverable; unrelated data is preserved.
- [ ] Existing reset and clear semantics remain independent and deliberate.
- [ ] Repository backup directory/instructions exist and make the manual-save limitation explicit.
- [ ] No runtime server/API/model download/font request/directory-picker dependency remains.
- [ ] Actual file:// operation has been verified with networking disabled in documented browsers.
- [ ] All relevant existing/new correctness and performance tests pass.
- [ ] Implementation report contains real measurements, migrations, browser coverage, and any remaining limitations.

## 24. Handoff instructions for Luna

1. Read this entire document and the current .agents/AGENTS.md.
2. Respect the user's instruction to avoid implicitly invoking skills/workflows. This implementation has no required skill or delegated-agent dependency.
3. Inspect the current working tree; source may have changed after this planning turn. Preserve unrelated edits and moved documents.
4. Treat the explicit product/default/algorithm/transaction decisions in this document as the starting specification, not a menu of optional features.
5. Implement milestone A through H in order. Update this plan only when actual source evidence requires a correction; record what changed and why.
6. Do not ask the user to choose a workflow mode or repeat already-settled defaults.
7. Do not silently substitute count-based randomness for the learner, a movable canvas guide for a fixed reference, an image-only download for a data backup, or server-dependent filesystem saving for the portable export process.
8. Use concrete behavioral tests and actual browser verification. The previous review did not verify a real file:// browser launch.
9. Produce a final implementation report in this directory, with filenames, measured results, successful checks, and remaining limits.
10. Do not claim automatic saving into the repository, automatic Git backup, unlimited raw event retention, or universal file-origin storage guarantees.

The user intends to resume later; this document is a handoff artifact, not a scheduled task, message dispatch, or request to start another chat.

## 25. Reference material

- Current repository source files listed in Section 2.
- .agents/AGENTS.md: the project's offline-first constraints.
- docs/PROJECT_OVERVIEW.md: useful architecture overview; its Phase 8 descriptions are older than current prompt code.
- Historical plans/reports now located beside this file: useful context, but do not undo their current organization.
- [MDN: localStorage](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage): file-origin persistence can vary or be blocked; browser storage is not the independent backup.
- [MDN: Using files from web applications](https://developer.mozilla.org/en-US/docs/Web/API/File_API/Using_files_from_web_applications): user-selected local files and FileReader/object URLs.
- [MDN: File System API](https://developer.mozilla.org/en-US/docs/Web/API/File_System_API): filesystem capabilities are distinct from standard portable download/import behavior.

## 26. Planning completeness audit

| Requested area | Main specification | Safety / interaction detail | Verification |
|---|---|---|---|
| Category selection | 4, 10.6, 22.1 | 6, 8, 11 | 20.2–20.3 |
| Offline learning | 8–11 | 3, 6, 18, 22 | 20.2–20.3 |
| Data-driven prompt geometry | 7, 9, 10.5 | 8.4, 22.6 | 20.2–20.5 |
| Persistent tracing | 4.3, 7, 12 | 8, 22.2–22.4 | 20.2, 20.6 |
| Better detection | 13 | 8.4, 11, 19 | 20.4–20.5 |
| Telemetry/file backup | 14 | 6, 15–16 | 20.2, 20.7 |
| Settings import/export | 4.4, 15 | 16, 18, 22.7 | 20.2, 20.6–20.7 |
| Repo backup possibility | 17 | 1.2, 14.5 | 20.6, 23 |
| No-server execution | 3, 5, 17.2–17.3 | 16.5 | 20.6 |
| Luna handoff | 21, 24 | 2.3, 25 | 23 |



