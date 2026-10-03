# Art Trainer Overhaul Implementation Report

**Date:** October 2, 2026 (America/Toronto)  
**Plan:** `ART_TRAINER_ADAPTIVE_PRACTICE_TRACING_AND_DATA_IMPLEMENTATION_PLAN.md`  
**Status:** R1–R8 and follow-up F1–F7 repairs are implemented and pass the current automated JavaScript gates. Actual browser `file://` acceptance remains unverified because the installed browsers failed before rendering. See the final verification addenda below; detector measurements in the original report body are historical and are superseded by the F1 addendum.

## Implemented and reviewed

- Adaptive Line / Shape / Angle / Mixed practice, structured prompt geometry, local learning, trace reference controls, prompt attempt evaluation, and data backup / restore are implemented in the application.
- R1 durability: durable storage reads and writes bypass the in-memory overlay; terminal preparation failures stop accounting; recovery export distinguishes stored bytes from live snapshots.
- R2 constrained Line / Angle generation to 2D and added a runtime regression.
- R3/F2 corner scoring now uses local fitted windows for direction but measures full candidate legs and their actual endpoints for size, trace placement, scoring, and learning. Dense exact traces pass at scale 1, `320/220`, and 2. Uneven sampling passes; freehand corner lengths of 120, 360, and 1,200 px are measured separately, and oversize cases are rejected.
- R4 full outline coverage rejects four tiny corner marks while accepting a complete square.
- R5/F3 form analysis applies the retained guide scale in both assessment modes. Fixed-screen placement is enforced only while the guide is visible; hidden-guide assessment allows translation. Runtime regressions cover all six forms and a form pair after trace-off and opacity-to-zero transitions, persisted active prompts, and viewport changes.
- R6 scales scalar and array corner leg lengths with reference geometry.
- R7 master telemetry reset clears learning and stale pending terminal state while preserving the drawing, preferences, and active prompt baseline.
- R8 triangle subtypes derive from rotation-invariant side geometry; adaptive selection and learning use the realized subtype.

The follow-up review and first implementation review were preserved as audit records. No user drawing or telemetry data was modified. No commit was created. Runtime use remains direct `index.html` / `file://` with classic local scripts; no server, network dependency, or File System Access API was added.

## Detector qualification and F1 disposition

The classifier's round-outline straightness limit is now `0.65`. This precision-oriented setting was selected from the preexisting blob regression and the frozen regression corpus. The frozen corpora were used during tuning and are retained as regression data. A separate 3,700-sample corpus was then generated after the setting was frozen; its checked-in coordinates are independent qualification evidence and were not used for further tuning.

| Dataset | Samples / gate | Current result |
|---|---:|---:|
| Existing `recognition-small-shapes.js`: 20–40 px, 1 px jitter | ≥85% per shape/size | Circle: 93.5%, 96.5%, 98.5%; Square: 91.5%, 89.5%, 93.5% — pass |
| Existing deterministic irregular blobs | ≤5% of 500 | 22/500 (4.4%) — pass; the immediately preceding regressed draft was 78/500 (15.6%); the prior reviewed version was 14/500 (2.8%) |
| Frozen 4,100-sample corpus, 3 px jitter | ≥98% per tested group | Circle 98.5%, combined Square/Rectangle 98.75%, Triangle 99.5% — pass |
| Frozen 4,100-sample corpus, irregular blobs | ≤5% of 500 | 8/500 (1.6%) — pass |
| Independent 3,700-sample corpus, clean shapes | ≥99.5% per family | Circle, Square, Rectangle, Triangle: 100% each — pass |
| Independent corpus, 3 px jitter | ≥98% per family | Circle 290/300 (96.7%) — fail; Rectangle 293/300 (97.7%) — fail; Square 294/300 (98.0%) and Triangle 299/300 (99.7%) — pass |
| Independent corpus, 20–40 px at 1 px jitter | ≥85% per family | Circle 95.5%, Rectangle 98.5%, Square 96.5% — pass |
| Independent irregular blobs | ≤5% of 500 | 13/500 (2.6%) — pass; line, corner, and sketch negatives each 0/200 |

The independent corpus SHA-256 is `83787511df02d3dc50e31255d04d8d452dcb9768240cc22fb23d7995f3928efb`; the frozen regression corpus SHA-256 is `b0fd3e6ef00459ff234bf7f8f2022147966c16fd66d29278cfef77d495e4bc9d`. `tests/recognition-holdout-qualification.js` now runs both corpora and fails by default when a gate fails, so its assertions participate in the ordinary JavaScript test run. The latest full run therefore has one deliberate qualification failure: `independent-jitter3/Circle` and `independent-jitter3/Rectangle`. The classifier is **not** claimed to meet the detector release gate. The current precision-oriented settings satisfy both blob limits and the prior frozen recall checks, but miss two per-family unseen recall targets; further tuning would require a new independent qualification set.

The stored baseline and proposed frozen-corpus measurements are in `tests/fixtures/recognition-holdout-baseline.json` and `tests/fixtures/recognition-holdout-proposed.json`. The independent coordinates are in `tests/fixtures/recognition-independent-corpus.json`.

## Automated verification

The full test run executed 72 JavaScript files (including the `harness.js` helper; both fixture generators were excluded): **71 passed, one failed**. Excluding the helper, 70 of 71 test programs passed. The sole failure is the strict detector gate above. `tests/recognition-small-shapes.js`, `tests/review-r1-durable-storage.js`, `tests/review-r2-r8-regressions.js`, `tests/main-runtime-smoke.js`, `tests/prompt-geometry-evaluator.js`, `tests/prompt-terminal-recovery.js`, and `tests/data-backup.js` passed. The runtime smoke harness logs its expected worker fallback because its file-context test double blocks worker construction.

`git diff --check` returned success for tracked working-tree changes; Git emitted only LF-to-CRLF warnings. (The new report and fixtures are untracked, so Git's diff check does not inspect them.) The all-suite outcome is not a clean pass while the independent detector recall gate fails.

## Browser acceptance limitation

Actual UI behavior from a rendered `file://` page remains unverified. Earlier isolated-profile launches were attempted without disabling browser security:

- Chrome 154.0.8037.95 and Edge 154.0.4258.53 terminated before rendering with `GPU process isn't usable` (GPU process exit `-1073741790`).
- Firefox 157.0 failed to launch its tab subprocess (`SpawnTarget`, error `-2147024809`).

These host startup failures are external to the passing runtime tests; mocked tests do not close the browser acceptance gate. Per the follow-up review, the same failed browser launch paths were not retried and no security bypass was used.

## Acceptance status at the final update

- Detector code gates: passed on the fresh independent qualification set and checked-in regression corpora, as detailed in the addendum below.
- Browser UI: still unverified. Run the documented offline `file://` workflow on a host where a supported browser can render the page.

No files were committed.

## Final repair and verification addendum

**Updated:** October 2, 2026, after the F1, F4, and F5 repairs.

F1 was repaired with arc-resampled path-length measurement and a four-edge minimum-area rectangle fit. The classifier was frozen before generating and scoring the independent 5,000-sample qualification corpus. The frozen classifier SHA-256 is `dec63a56b9c04eba4597c9e8ded1a2048bd61ac8660d7eae8ffccab6729f1e8a`; the qualification corpus records this hash and its generation order. First-run results: clean recall was 100% for all four families; 3 px jitter recall was Circle 500/500, Rectangle 500/500, Square 499/500, and Triangle 499/500; irregular blobs were 5/500 (1.0%); line, corner, and sketch negatives were each 0/200. No tuning was performed against this qualification corpus.

The earlier frozen and independent validation corpora also pass their current gates. The deterministic 20–40 px small-shape suite passes every family/size threshold, and the current random-blob result is 15/500 (3.0%). These results supersede the failed independent-jitter figures and old blob counts in the historical detector table above.

F4 adds session-only practice and volatile exactly-once terminal accounting, ordinary importable backups from live session data, explicit selected-section session-only import with retained recovery snapshots, and an explicit retry that persists the current coherent state through the journaled transaction path. F5 drains accepted trace-preference patches at lifecycle and data-operation boundaries and flushes preferences and adaptive-learning data on `pagehide` / `beforeunload` when possible. Focused regressions cover denied storage access, read-only storage, quota/write failures, volatile outcomes, backup round trips, selected-section independence, retry recovery, pending terminal events, queued preference updates, and immediate-close/reload.

The final JavaScript test pass ran 73 `.js` files under `tests/` (excluding `harness.js` and `generate-*` fixture generators): **73/73 exited successfully**. This includes diagnostics and performance scripts as well as assertion-based tests. The runtime smoke test emitted its expected worker-fallback and injected-storage-failure logs. `git diff --check` passed; Git reported only line-ending conversion warnings. No commit was created.

Actual rendered-browser acceptance remains unverified. The previously recorded Chrome/Edge GPU startup failures, Firefox subprocess failure, and browser `file://` tool restriction were not retried or bypassed.

## Storage fault-path follow-up

**Updated:** October 3, 2026, for F6 and F7.

F6 now treats terminal accounting as durable only when `promptSession.markTerminalAccounted` itself succeeds. If aggregate writes were durable but the session acknowledgement fails, practice still advances through the volatile path, the result is marked `volatile`, and the durable pending event remains available for reload recovery. The runtime regression fails only the acknowledgement write, confirms aggregates were written once, then reloads with a fresh adapter and verifies prompt, history, and adaptive replay deduplicate the event.

F7 adds an adapter retry fence before retry snapshot creation. Ordinary `setItem` and `removeItem` calls stay in the session overlay while the snapshot is awaited and while the transaction runs; only the transaction's explicit durable methods can change native data. The fence remains after failed retries, including preparation, selected-key, and commit-ack failures, so later debounce and lifecycle flushes cannot escape the journal. Successful rollback restores native before-values and removes the prepared journal. If rollback itself cannot complete, the prepared journal remains for startup recovery. A verified committed marker releases the fence; a journal cleanup failure remains a committed, roll-forward-recoverable state.

Fault-injection coverage in `tests/main-runtime-smoke.js` holds asynchronous snapshot creation while advancing debounces and dispatching both `pagehide` and `beforeunload`; it verifies no native data writes precede the prepared journal. It also covers prepared-marker failure, selected-key failure with rollback, commit-ack failure with rollback, committed-journal cleanup failure and recovery, and a successful retry. The F6 ACK-only recovery and exactly-once checks run in the same harness. `tests/session-only-storage.js` now verifies that a retry fault with successful rollback restores before-values without retaining a journal.

After F6/F7, the affected storage/runtime regressions passed: `storage-adapter.js`, `session-only-storage.js`, `review-r1-durable-storage.js`, and `main-runtime-smoke.js`. The integrated pass again ran 73 `.js` files under `tests/` (excluding `harness.js` and `generate-*` fixture generators); all **73/73 exited successfully**. `git diff --check` passed with only the previously noted line-ending warnings. The frozen detector source remains at SHA-256 `dec63a56b9c04eba4597c9e8ded1a2048bd61ac8660d7eae8ffccab6729f1e8a`; no detector tuning or corpus regeneration was performed. Browser acceptance remains unverified for the external startup limitations recorded above. No commit or push was made.
