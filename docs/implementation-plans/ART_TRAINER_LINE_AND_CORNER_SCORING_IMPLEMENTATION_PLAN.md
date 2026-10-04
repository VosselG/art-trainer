# Line and corner scoring: consistency and modest leniency

Date: October 4, 2026 (America/Toronto)
Repository: `C:\Users\taifalbadri\Desktop\art-trainer`
Implementer: existing **Implementation Coding** chat, local thread `01a0fbc2-684b-7c52-acfd-e436fd5f2191`.

## 1. Authorized outcome and scope

The user reports accurate traced corners scoring roughly 60%, with only particular corners and lines unusually strict. They authorized this plan and implementation. Fix the scoring mechanisms and provide a small, predictable mouse-error allowance. Corners must match either traversal direction. Lines remain directed exercises: start at the visible dot and draw outward. This resolves the optional line-direction choice in the earlier recommendation; do not introduce an either-direction line setting in this implementation.

Implement directly in the existing offline app. Do not ask the user to select a workflow. No new chat, subagent, skill/workflow loading, server, dependency installation, commit/push, or modification of personal drawing/telemetry is authorized. Respect applicable AGENTS instructions. Preserve unrelated changes.

Deliver code, meaningful regression tests, and a separate implementation report beside this plan. Do not treat changing the displayed percentage or lowering the final pass percentage alone as a solution.

## 2. Current code and independently reproduced causes

`js/attempt-evaluator.js` evaluates the raw attempt used by the visible approximation percentage and adaptive learning. `js/main.js:updatePromptApproximation` scales the target using the actual display transform and passes traced assistance with a screen-center anchor. Line and corner quality are separate from the general shape classifier.

The coordinator sampled generated reference contours and evaluated them in Node, without modifying application data:

- An exact 100 px directed line scores 100% in its intended direction and 55% in reverse. This is intentional direction-training behavior, but its meaning must be visible.
- Exact corners with leg ratios 0.68 or 1.5, and interior angles 27/69/111/153 degrees, score about 93–99% in reference traversal and 54–63% in reverse. Equal-leg reverse corners score about 70–77%. There is no corner start marker or directional instruction.
- `bestCorner` associates its before/after fitting windows with reference leg lengths and measures orientation from the incoming leg. Reversing a stroke changes that correspondence; unequal legs can exclude the real vertex from the candidate windows.
- Corner `straightQ = exp(meanFitRms, .035)` mixes a CSS-pixel RMS value with a 0.035-pixel decay scale. A one-pixel wobble reduces this component effectively to zero. Even exact references incur variable penalties when an arc sample bridges the vertex.
- Line scoring uses the first/last point chord and a raw path/chord gate. Dense mouse jitter can inflate path length even when the geometry looks straight. Endpoint accuracy is another independent hard gate.

These reproductions are explanations supported by synthetic attempts, not a claim that the user's particular stroke data was inspected.

Read the actual current files before editing. The latest Luna turn `01a10021-606d-71c1-a54d-30e861a2a2b8` subsequently removed trace-scale compensation from adaptive single-target sizes and allowed one-point marker contours. Its report explicitly says it did not run tests. Preserve these fixes and include them in affected regression verification; do not restore the old divided-by-zoom target sizes or reject one-point start dots.

## 3. User-visible contract

1. A corner traced accurately in either direction produces essentially the same quality, acceptance and learned quality. Unequal legs, rotated corners, acute corners and obtuse corners follow the same rule.
2. A continuous corner with ordinary one- or two-pixel mouse wobble receives a useful high score rather than a direction-dependent 60% ceiling.
3. A line starts at the dot. A geometrically correct reverse line remains unaccepted; explain this without presenting it as a generic shape mismatch.
4. Both families tolerate small endpoint error and small wobble. Wrong angles, significantly wrong size, missing legs, badly curved lines, large displacement while tracing and scribbles still fail.
5. Keep the existing single-stroke exercise requirement. Two separate corner legs must not be silently combined. No automatic attempt reset, category change, or extra learning event may be introduced.
6. Use CSS pixels in the displayed target's coordinate system. Zooming/panning the ink canvas must not relocate the screen-fixed guide or change its scoring anchor.

## 4. Corner direction correspondence

Refactor the current corner scorer into a one-traversal helper. For each eligible stroke evaluate two immutable point views: original order and reversed order. Run both against the unchanged target/reference and choose the better valid correspondence. Do not mutate input points or swap/overwrite target match fields.

The canonical evaluation always associates the first expected leg with reference point 0 → vertex and the second with vertex → reference point 2. Reversing the candidate view makes the physical reversed trace canonical without inventing a new target. Preserve the existing freehand orientation-axis semantics and traced anchor semantics.

Within each traversal retain full original endpoints for measured leg lengths, size and traced placement. Local fit windows estimate leg direction only; they must not crop the stroke to fit the target. Keep the prior oversize-corner repair: 120, 360 and 1200 px attempts remain distinguishable and oversized attempts fail.

Selection rule: choose the highest-quality accepted correspondence if any passes all gates; otherwise choose the highest-quality measured correspondence. Apply that rule across both traversal directions and across candidate strokes. Resolve equal scores deterministically by original traversal then existing candidate order. Return candidateId/sourceStrokeIds for the stroke actually selected, not automatically strokes[0].

Metrics must describe the chosen correspondence and retain actual endpoints, both measured leg lengths, angle/orientation errors, total size, fit RMS and endpoint errors. Add a diagnostic traversal field (`forward` or `reverse`) if useful, without changing the geometry being learned. A reverse corner must never be assigned reversed reference orientation or a different adaptive descriptor.

## 5. Sampling, fitting and wobble

Keep fitting bounded and deterministic. Use uniform arc-length samples rather than event-count weighting; repeated coordinates must not divide by zero. Preserve both original stroke endpoints. Find the corner split using full leg support, not just three conveniently chosen points. Corner local direction fits must avoid mixing both legs at the vertex; preserve/refine the existing bounded split search rather than rewarding a broad rounded arc as a sharp corner.

A fitted vertex may lie between resampled points. Permit a bounded local refinement of a candidate split, or an equivalent two-line intersection supported by both observed legs, so exact continuous contours do not incur an artificial vertex-bridging straightness penalty. Do not snap an arbitrary attempt to the target vertex or use target coordinates as measured geometry. A proposed intersection must be supported by the actual candidate's local split, not a remote intersection of nearly parallel lines.

For lines, sample geometry uniformly at 2.5 CSS px and use a small triangular smoothing window of radius two samples solely for the path-length/straightness-efficiency gate. Preserve original endpoints. Continue measuring RMS deviation against unsmoothed, uniformly sampled observed geometry; smoothing must not erase visible curvature/scribbles. A very short stroke uses its endpoints without fabricating length. Corner raw endpoints and total size must also remain unsmoothed.

Do not change the frozen general `shape-classifier.js` or its qualification fixtures. This patch concerns attempt scoring, not detector retuning. If a local helper is shared, prove the classifier path and output are unchanged.

## 6. Initial calibration: exact formulas and gates

Define named constants/helpers rather than scattering magic numbers. `exp(error, scale)` below means `exp(-max(0,error)/scale)`. `deadband(e,d)` means `max(0,e-d)`. Lengths and RMS values below are CSS pixels after target display scaling.

### 6.1 Corners

Retain quality weights: interior angle .30, orientation .20, leg ratio .17, total size .15, straightness .12, traced endpoints .06. Freehand endpoint quality stays 1.

- Angle quality: `exp(deadband(angleErrorDeg, 2), 26)`.
- Orientation quality: `exp(deadband(orientationErrorDeg, 2), 26)` using the canonical correspondence.
- Leg-ratio and size quality: retain the current logarithmic formulas with decay scales .34 and .30.
- Straightness quality: `exp(deadband(meanLegRms, 1), max(1.5, .025 * min(expectedLegLengths)))`. This replaces the incorrect .035-pixel decay scale.
- Traced endpoint quality: `exp(deadband(maxEndpointError, 2), max(8, .06 * min(expectedLegLengths)))`.
- Traced endpoint gate: each of the two physical endpoints and the supported fitted vertex must be within `clamp(.08 * min(expectedLegLengths), 6, 24)` of its corresponding reference point.
- Keep angle error ≤12 degrees, orientation error ≤15 degrees, leg-ratio factor within 1/1.35..1.35, total size within .70..1.30 of target, each measured leg ≥12 px, mean leg RMS ≤max(2, .04 * expectedTotalSize), and quality ≥.78.

Endpoint correspondence must be applied consistently to gate, score and metrics after choosing traversal. An endpoint close to the other end is not close to the correct end for that correspondence.

### 6.2 Lines

Retain quality weights: direction .35, length .25, straightness .30, endpoints .10. Keep first/last endpoint order directed; do not take a modulo-180 angle or best reversed correspondence.

- Direction quality: `exp(deadband(directedAngleErrorDeg, 2), 24)`.
- Length quality: retain the logarithmic formula with decay scale .30.
- Straightness quality: `exp(deadband(rawUniformRms, 1), max(1.5, .025 * expectedLength))`.
- Endpoint quality: use the existing traced mean endpoint error, or existing freehand expected-displacement error, with `exp(deadband(error, 2), max(6, .10 * expectedLength))`.
- Direction gate ≤12 degrees (previously 10); measured chord/target within .75..1.25 unchanged.
- Raw uniform RMS gate ≤max(3, .04 * expectedLength).
- Smoothed path/chord gate ≤1.15. A finite nonzero chord is required; a loop with coincident endpoints cannot pass.
- Traced endpoint gate: each endpoint within `clamp(.08 * expectedLength, 6, 24)` of its correct reference endpoint.
- Quality gate stays ≥.80. Freehand remains translation aligned; traced placement remains fixed screen.

These are the required initial constants, not an invitation to optimize against one pleasant example. If they cannot satisfy the explicit positive and negative tests together, repair correspondence/measurement first. Any remaining numeric adjustment must be small, justified by both positive and negative outcomes, and documented in the report as an explicit deviation with before/after results. Never silently drop a test, change its coordinates, lower its required score, combine angle groups to hide a failing group, or retune the general shape detector.

## 7. Feedback and learning consistency

Keep the approximation display bound to the actual evaluator quality. Acceptance must still reflect every physical gate, not just percent. Add specific reason codes for failed line direction, angle, length, straightness, traced placement and corner leg support where the measurement exists. Preserve the current result fields and the insufficient-evidence behavior.

When an accurate line is drawn backwards, show short feedback such as “Start at the dot and draw outward.” Do not claim direction failure for insufficient evidence or an unmeasured attempt. Keep the instruction/start dot visible in the card and trace overlay, including rotated/vertical lines. One-point marker contours are visual markers and must not contribute spurious line length or outline evidence.

Corner instruction should explicitly say “Draw this corner in one continuous stroke, starting at either end.” Make generated and resumed prompt UI use this contract; old stored corner instruction strings must not continue telling a contradictory story. Do not mutate restored geometry or inject untrusted SVG.

Do not multiply the displayed score independently of the learned quality. First/best finalized attempts, completion and terminal learning must use the same evaluator result. Preserve exactly-once terminal accounting and traced/freehand namespace separation. Keep storage schema/learner version compatibility: load existing learning/preferences/backups without zeroing or rewriting historical observations. This patch improves subsequent measurements; it must not retrospectively recalculate personal telemetry or reset learning. If runtime evaluator API metadata changes, keep persisted legacy version fields compatible rather than invalidating current backup validators.

## 8. Regression tests and acceptance matrix

Add `tests/line-corner-scoring.js` with assertion-based, deterministic positive and negative fixtures. Generate fixtures in memory; never run/write replacement qualification corpora. Record component scores and failure gates in assertion diagnostics.

Corner positive grid: interior angles 27, 69, 111, 153 degrees; orientations 7.5, 52.5, 97.5, 172.5, 232.5, 307.5 degrees; leg ratios .68, 1, 1.5; total local length 150 px; display scales .5, 1, 320/220, 2, 2400/220. Evaluate continuous forward and reverse paths with the same physical vertices. Cover freehand translation and traced anchors (110,90) and (500,400). Avoid an excessively slow full Cartesian product: full angle/orientation/ratio grid at scale 1; every angle/ratio and both directions at each other scale with orientation 7.5; additional orientations at max scale where fit conditioning matters.

- Exact sampled corner: both directions accepted; each ≥95%; direction difference ≤1 percentage point. For scale .5 use total length 150 so both legs exceed minimum evidence lengths. Uniform point spacings 1 and 5 px plus the existing uneven path sampler must remain consistent within 3 points.
- Add deterministic perpendicular wobble `amplitude * sin(sampleOrdinal * 1.7)` after sampling each physical leg. Keep vertex and endpoints intact for this isolated wobble test. Amplitude 1 px: accepted and ≥90%; amplitude 2 px: accepted and ≥85% at scales 1 and 2. Check each angle and leg-ratio group separately.
- Separate endpoint-error fixture: translate the entire traced ideal by 3 px horizontally; at scales 1 and 2 accept and score ≥85%, with endpoint errors remaining nonzero in metrics.
- Negative corners: one leg only; two separate strokes; 3x and 10x size; 30-degree wrong interior angle; strongly different leg ratio (e.g. expected equal legs versus observed 1:3); a smooth semicircle in place of the corner; scribble containing a tiny correct-looking bend; trace shifted 80 px. All must fail. Require measured oversized total lengths and retain the prior R2–R8 fixtures.

Line grid: directed orientations 0, 7.5, 45, 90, 135, 179, 225, 270, 315, 359 degrees; local lengths 60, 100, 140 px; scale 1 full grid; scales .5, 320/220, 2, 2400/220 at representative horizontal/vertical/diagonal directions; translated freehand and fixed-screen traces.

- Exact forward: accepted, ≥99%. Reverse: rejected and exposes directed-angle failure; do not increase its score to disguise the start-end requirement.
- Wobble fixture as above, 1 px ≥90% and 2 px ≥85%, accepted at local lengths 100/140 and scales 1/2. Repeat geometrically equivalent fixtures at point spacings 1 and 5 px; score difference ≤3 points. Dense raw jitter must not fail solely because of inflated raw path length.
- Shift ideal trace 3 px: accepted, ≥85%. Endpoint gate remains active.
- Negative lines: 30-degree direction error, half/double length, obvious bowed curve, looping scribble, trace shifted 80 px, repeated single point. All fail; insufficient evidence remains unavailable rather than a fabricated zero-quality observation.

Runtime tests: real Line/Angle prompt activation → guide transform → raw stroke collection → displayed evaluator score → finalized attempt → learning/terminal outcome. Check reverse corner completion and exactly one terminal event/quality observation. Reverse line shows the explanatory feedback and stays active. Verify no preview-sizing regression, line trace marker renders, and prompt assessment uses the displayed scale without double scaling. Preserve all F6/F7 storage-fault tests and F5 queued preference/lifecycle tests.

Run meaningful affected tests first: new scoring test, prompt-geometry-evaluator, review-r2-r8-regressions, main-runtime-smoke, prompt-terminal-recovery, adaptive-practice-stats and prompt-generator tests. Once code is finished, run all runnable JavaScript files under tests exactly once, excluding harness.js and generate-* helpers/generators; count diagnostic/performance programs honestly. Run git diff --check. Do not skip a red existing test or weaken the frozen detector gates.

The frozen classifier SHA-256 must remain `dec63a56b9c04eba4597c9e8ded1a2048bd61ac8660d7eae8ffccab6729f1e8a`; the fresh 5000-sample qualification corpus must remain `2a57b445abe1b3ed0d5b932b6c8a9b1662d0cc38b1d3353336a91e556cfc4246`.

## 9. Implementation order and report

1. Inspect current instructions/code and preserve the later single-target sizing/marker fixes. Add deterministic reproductions showing present reverse-corner and wobble failures.
2. Implement canonical bidirectional corner correspondence and supported split/vertex fitting; preserve full endpoints and selected candidate identity.
3. Apply the specified scoring deadbands, scale-aware wobble allowances and bounded endpoint gates. Implement line-only path measurement improvement; retain directed lines.
4. Add clear prompt/failed-direction feedback and verify displayed score, acceptance and learned quality remain consistent.
5. Complete positive/negative and runtime regressions. Run the final integrated suite on finished code; inspect every failure. Preserve unrelated code and data.
6. Write `ART_TRAINER_LINE_AND_CORNER_SCORING_IMPLEMENTATION_REPORT.md` containing changed files, final formulas/gates, before/after example scores, per-group positive results, negative rejection results, exact test commands/counts/failures, hash checks, deviations and remaining limitations. Keep older plans/review history intact. Then report completion in the existing chat.

Actual rendered file:// UI acceptance remains separately unverified because prior Chrome/Edge/Firefox launches failed before rendering and the browser tool rejects file URLs. Do not retry unchanged failures or bypass browser security. Mocked runtime checks must be identified as such. Include a short manual checklist for the user: trace an acute/obtuse unequal-leg corner in both directions, try vertical/diagonal lines from the dot, introduce slight wobble, and verify obvious mismatches still fail. Do all code-verifiable work without waiting for this external browser gate.

Completion requires passing positive and negative scoring contracts, integration consistency, preservation of prior protections, a green final suite and an honest report. A merely more flattering percentage is not acceptance.
