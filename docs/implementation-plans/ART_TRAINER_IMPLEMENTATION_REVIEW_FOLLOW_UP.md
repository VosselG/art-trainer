# Art Trainer repair follow-up review

Date: October 2, 2026

**Disposition: repair work remains incomplete.** This review examined the latest Implementation Coding chat, the working-tree source, the original eight findings, new regressions, and the detector qualification data. Application code was not changed. Additional reproduction runs used synthetic ink and in-memory storage.

## Verification results

- Executed all 72 JavaScript files in `tests/` except the fixture generator, which intentionally writes corpus files. **71 exited successfully; one failed.** This count includes `harness.js`. Excluding that helper gives 70 successful programs out of 71.
- The failed file is `tests/recognition-small-shapes.js`: **78/500 random irregular blobs were accepted as primitives, or 15.6%, against a maximum of 5%.** The previous reviewed implementation produced 14/500, or 2.8%, on the identical deterministic check.
- `tests/review-r1-durable-storage.js` passes its native-write, reload recovery, cleanup, terminal preparation, acknowledgement, and live recovery-export cases.
- `tests/review-r2-r8-regressions.js` and the expanded runtime smoke harness pass.
- Ran `tests/recognition-holdout-qualification.js --strict` explicitly. It passes on its 4,100 frozen examples: 3 px jitter recall is 98.5% for Circle, 98.75% for the combined Square/Rectangle group, and 99.5% for Triangle; blob false positives are 19/500, or 3.8%. This does not offset the failing preexisting blob corpus.
- The qualification program only returns a failing exit status when `--strict` is supplied. Its default invocation in an all-files runner is diagnostic, so a successful exit alone does not verify its acceptance gates.
- `git diff --check` passes, with ordinary line-ending conversion warnings.
- No real browser workflow was verified during this review. The previously observed browser-tool `file://` policy restriction remains. Luna's repair chat reports Chromium GPU startup failures and a Firefox subprocess startup failure. Those attempts do not establish app behavior in a rendered browser.

## Disposition of the original findings

| Finding | Observed disposition |
|---|---|
| R1: overlay mistaken for durable storage | Original reproductions fixed. Durable transaction reads/writes are separate, failed commit markers do not announce success, and committed cleanup failures recover by roll-forward. Terminal persistence failures are now reported. |
| R2: Line/Angle returning 3D forms | Fixed in the category/effective-mode and constrained fallback paths; runtime regressions pass. |
| R3: dense corners never completing | Dense freehand positive now passes, but full-leg measurement and exact traced acceptance remain incorrect. See F2. |
| R4: tiny corner marks completing a square | Original reproduction fixed; full-outline coverage rejects the four marks and accepts the full square fixture. |
| R5: forms evaluated against the unscaled guide | Visible tracing is corrected for the six forms and a form pair. Turning the guide off still discards its effective scoring scale. See F3. |
| R6: corner leg-length arrays not scaled | Array/scalar/contour scaling is corrected. Remaining traced-corner rejection is caused by F2, rather than this original array mismatch. |
| R7: master reset retaining learning | Fixed in the runtime regression, including adaptive observations, the active baseline, drawing/preferences preservation, and stale pending-event removal. |
| R8: narrow triangles labeled broad | Original reproduction fixed. Rotation-stable subtype and realized primitive descriptors have targeted coverage. |

These are dispositions of the audited cases, not a claim that every original plan requirement has passed acceptance.

## Remaining findings

### F1 — P1: Detector tuning introduces a failing false-positive regression

Locations: [shape-classifier.js](C:/Users/taifalbadri/Desktop/art-trainer/js/shape-classifier.js:763), [shape-classifier.js](C:/Users/taifalbadri/Desktop/art-trainer/js/shape-classifier.js:779), and [recognition-small-shapes.js](C:/Users/taifalbadri/Desktop/art-trainer/tests/recognition-small-shapes.js:36).

The repair relaxes the circle boundary and ellipse fit thresholds. Current circle boundary RMS/P90 ratios are 0.06/0.14 and the ellipse RMS limit is 0.18. On the existing deterministic irregular-blob test, false positives increase from **14 to 78 out of 500**. The test fails its unchanged 5% limit. In the application, these false positives can increment shape, variation, relationship, and history telemetry.

Reproduce:

```powershell
& 'C:\Program Files\nodejs\node.exe' tests\recognition-small-shapes.js
```

Required correction: resolve the recall/precision tradeoff across both datasets, preserving meaningful assertions and the agreed limits. Do not remove the older corpus or accept the new corpus as a substitute. If the targets cannot be achieved together, state that explicitly rather than marking detection complete.

The chat also shows the purported holdout being used to guide threshold tuning. Its coordinates are frozen, but it is now a tuning/validation dataset rather than independent unseen qualification evidence. Keep it as regression coverage and qualify the final settings on an additional independent set that is not used for tuning.

### F2 — P1: Corner measurement crops the legs, rejecting exact traces and accepting oversize angles

Location: [attempt-evaluator.js](C:/Users/taifalbadri/Desktop/art-trainer/js/attempt-evaluator.js:62).

The repaired fitter chooses windows capped at **85% of each expected leg length**. It then treats those window endpoints as the actual stroke endpoints. This produces two observable failures from the same cause:

1. An exact trace is rejected because the cropped endpoints are short of the guide endpoints by approximately 15%, exceeding the traced endpoint tolerance.
2. In freehand, much longer legs are cropped to the same expected-size windows, so their length error is hidden from completion and learning.

Reproduction target: generate a corner with seed 5, profile `varied`, orientation bin 0, angle bin 5, ratio bin 1, and overall scale 120. It has two 60 px legs. Sample the exact target path densely.

| Exact traced input | Observed result |
|---|---|
| Scale 1 | Rejected; approximately 9 px error at each end, even though the actual ink endpoints are exact |
| Default scale `320 / 220` | Rejected; approximately 13 px endpoint errors |
| Scale 2 | Rejected; approximately 18 px endpoint errors |

In freehand with the same target, scale the drawn legs around the vertex:

| Actual total leg length | Observed measured length | Score | Accepted |
|---|---:|---:|---|
| 120 px | 102 px | 94% | Yes |
| 360 px | 102 px | 94% | Yes |
| 1,200 px | 102 px | 94% | Yes |

Required correction: use fitted windows to estimate line directions if needed, but measure the full candidate legs and their real endpoints for size and placement gates. Preserve dense and uneven sampling support. Add exact traced positives at multiple guide sizes and wrong-length freehand negatives. Scoring and learning must reflect the full geometry rather than a target-sized subsection.

The existing scaled-corner regression uses freehand assessment; it does not test exact traced endpoint acceptance.

### F3 — P2: Hiding the guide silently changes expected form size

Location: [main.js](C:/Users/taifalbadri/Desktop/art-trainer/js/main.js:1168).

The active prompt correctly retains `effectiveTransform.displayScale` after the guide is hidden. However, form analysis applies that scale only in `fixed-screen` mode. In `translation-aligned` mode it queues the original target. The plan explicitly requires retained scale with translation alignment after tracing is disabled.

Reproduction through the actual runtime harness:

1. Start a Box generated with seed 41.
2. Set tracing context with scale `320 / 220` and a screen anchor.
3. Set tracing context to hidden, which changes assessment mode to `translation-aligned` while retaining the transform.
4. Add exact Box ink at the retained scale and call `queueFormPromptAnalysis`.
5. Advance the analysis timer and inspect the actual queued payload.

Observed:

```text
assessmentMode: translation-aligned
retainedScale: 1.4545454545454546
original template hull size: 215.73444652165918
queued template hull size:   215.73444652165918
queued-target acceptance: false
correct retained-scale target acceptance: true
```

Required correction: apply retained scale in both modes. Apply absolute anchoring only while tracing is visible; permit translation when hidden. Cover hidden-guide and opacity-to-zero transitions for all forms and form pairs, with current/persisted targets and viewport changes.

## Completion/reporting work still missing

The implementation report still contains the original 69-file results and old detector/browser statements. It has no repair disposition for R1–R8 or current failed-suite results. Luna's final chat message is "Standing by. I'll wait for your next instruction before continuing the implementation," after it detected the blob regression and began further tuning. The repair turn did not finish its requested report or reach acceptance.

Before another completion claim:

1. Fix F1–F3 with regression coverage for the actual failing examples.
2. Make detector acceptance assertions run as part of the normal test gate, and rerun the full suite.
3. Update the implementation report with current outcomes and remaining blockers; preserve both review documents as audit records.
4. Complete the actual browser `file://` workflow when a supported browser can render it. Record versions and results without bypassing browser security or a tool's URL policy. Leave this explicitly unverified while the environment is blocked.

The storage and several earlier behavioral repairs are verifiable progress. The failing detector gate, corner scoring, hidden-guide form scale, and unfinished acceptance/reporting prevent sign-off on the overhaul.
