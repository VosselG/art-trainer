# Line and corner scoring implementation report

Date: October 4, 2026

Repository: `C:\Users\taifalbadri\Desktop\art-trainer`

## What changed

- Reworked `js/attempt-evaluator.js` to sample lines and corners uniformly in CSS pixels, measure line wobble without event-density bias, and score a corner in both traversal directions against the same unchanged target. Candidate selection now favors any accepted match and returns the selected candidate and source stroke IDs.
- Applied the plan's corner and directed-line quality formulas and physical gates. Full endpoints, leg lengths, size, and trace placement remain measured; corner fitting uses supported local line intersections and cannot make an oversized attempt look target-sized.
- Updated `js/main.js` and `js/prompt-generator.js` so corners consistently say they can start at either end, old stored corner wording is presented consistently, and reverse lines receive start-dot guidance while remaining unaccepted.
- Made the reference preview and trace overlay fit each target's actual bounds within the 220×180 stage. The width control now scales the target content to use about 90% of the stage while retaining padding; the scorer receives that same target-specific display scale. This keeps small singles legible beside compositions without changing their stored geometry or learned size bin.
- Updated the CommonJS setup in `js/trace-reference.js` and added real trace-render checks for a line's single-point start marker. The browser script path is unchanged.
- Expanded `tests/main-runtime-smoke.js` to cover 2400px single-shape sizing, the 1px default brush control, line trace activation/feedback, and reverse-corner exactly-once completion/learning. Added the deterministic `tests/line-corner-scoring.js` positive and negative matrix.

The selected 56/78/112px single-shape size remains the learning feature size even when its on-screen reference is enlarged or reduced to fit. The 2400px preferred-width limit and 1px brush default remain intact. No classifier, qualification corpus, personal telemetry, storage schema, or learner version was changed. The previous coordination-state edit was preserved.

## Scoring results

The earlier deterministic baseline recorded an exact reversed corner at about **62%**. After the change, all 72 exact corner cases across the angle, orientation, and leg-ratio grid pass in either direction, with a minimum of **100%** and forward/reverse score difference at most one point. A representative exact reversed line remains **55% and rejected** with `line-direction`; exact forward lines score **100%**.

| Positive group | Cases | Minimum score |
| --- | ---: | ---: |
| Exact corners, both traversals | 72 | 100% |
| Scaled freehand corners | 96 | 100% |
| Traced corners | 48 | 100% |
| Maximum-zoom corner orientations | 72 | 100% |
| Unevenly sampled exact corner | 1 | 100% |
| 1px corner wobble | 48 | 100% |
| 2px corner wobble | 48 | 99% |
| 3px corner trace displacement | 2 | 99% |
| Exact directed lines | 30 | 100% |
| Traced lines at representative scales | 12 | 100% |
| 1px line wobble | 4 | 100% |
| 2px line wobble | 4 | 99% |
| 3px line trace displacement | 1 | 99% |

The negative matrix rejected all 9 corner cases (one leg, split strokes, 3x/10x size, wrong angle, wrong ratio, semicircle, scribble, and 80px trace displacement) and all 37 line cases, including reverse direction, wrong angle/length, bowed and looping strokes, large trace displacement, and insufficient repeated-point evidence. The prior R2–R8 regression set also passed.

No scoring threshold or plan formula was changed. Trace wobble and endpoint errors remain visible in the returned metrics; geometry is not snapped onto the guide.

## Verification

Affected tests passed:

- `node tests/line-corner-scoring.js`
- `node tests/prompt-geometry-evaluator.js`
- `node tests/review-r2-r8-regressions.js`
- `node tests/main-runtime-smoke.js`
- `node tests/prompt-terminal-recovery.js`
- `node tests/adaptive-practice-stats.js`
- `node tests/prompt-generator-phase9.js`

The final sweep ran **all 74 runnable JavaScript files** under `tests/` once each after all changes; it excluded only `harness.js` and `generate-*` helpers. Result: **74 passed, 0 failed**, including diagnostics, performance, recognition qualification, and stress scripts. `main-runtime-smoke.js` prints expected worker-unavailable and injected-storage-fault messages from its offline/fault-injection fixtures, then exits successfully.

`git diff --check` and the new-file trailing-whitespace check passed after the final sweep.

Frozen hashes are unchanged:

- `js/shape-classifier.js`: `dec63a56b9c04eba4597c9e8ded1a2048bd61ac8660d7eae8ffccab6729f1e8a`
- `tests/fixtures/recognition-qualification-corpus.json`: `2a57b445abe1b3ed0d5b932b6c8a9b1662d0cc38b1d3353336a91e556cfc4246`

## Limits and manual check

The rendered `file://` UI remains unverified because earlier browser launches failed before rendering and the browser tool rejected local-file URLs. The mocked runtime checks exercise prompt activation, the 2400px transform, line-marker SVG rendering, raw evidence collection, displayed score, completion, and learning, but they do not replace checking the actual browser display.

When convenient, manually trace an acute or obtuse unequal-leg corner in both directions, draw vertical and diagonal lines starting at the dot, add slight wobble, and confirm obvious angle, size, missing-leg, curvature, and displacement errors still fail.
