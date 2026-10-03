# Art Trainer supervision review

Date: October 2, 2026 (America/Toronto)

This review records the independent checks made after Luna's October 2 repair report. It supplements the original review and follow-up review; those files remain historical audit records. The user authorized continued coordination with the Implementation Coding chat while away.

## Verified repair status at the beginning of this pass

- `node tests/review-r2-r8-regressions.js`: passed. Exact traced corners and oversize corner measurements are covered.
- `node tests/recognition-small-shapes.js`: passed. Original deterministic blob false positives: 22/500 (4.4%).
- `node tests/recognition-holdout-qualification.js`: failed. Independent 3 px jitter recall: Circle 290/300 (96.7%), Rectangle 293/300 (97.7%). The target remains at least 98% for each family.
- Main form queue uses the scaled target for translation-aligned assessment and the scaled, positioned target for fixed-screen assessment.

Luna's report accurately acknowledged the remaining detector failure and actual browser acceptance limitation. A report acknowledging a code failure does not close that acceptance item.

## F1: failure mechanisms supplied to Luna

Debug classification of the failed independent jitter samples found:

- Eight of ten circle failures had 145 input points and failed raw `inkRatio` at approximately 1.454–1.561. Two others failed boundary fit/coverage. This suggests sampling-density sensitivity and hull/covariance model error; it does not justify raising all acceptance limits.
- All seven rectangle failures and all six square misses passed the coarse four-side classification but failed `outlineFit` with five fitted polygon vertices. Closed contour seam handling and consistent supported polygon fitting require investigation.

The samples inspected here are now validation evidence. Preserve their coordinates and gates. Freeze a reasoned algorithm repair before generating a fresh independent qualification set, retain first-run results and its hash, and do not select seeds or alter gates to obtain a pass.

## F4 [P1]: storage failure stops practice and prevents a portable backup

The implementation plan Section 16.5 explicitly requires normal drawing, prompt learning, and export to continue without writable browser storage. It also requires an explicit session-only import and an explicit coherent transactional storage retry. Those paths were missing in the reviewed implementation.

### Reproduction: denied getter at startup

Use the setup portion of `tests/main-runtime-smoke.js`, ending immediately before its first `assert(contextOptions...)`. Before `vm.createContext(sandbox)`, install:

```js
Object.defineProperty(sandbox, 'localStorage', {
  get() { throw new Error('storage denied'); }
});
```

After the scripts load, execute in the app sandbox:

```js
promptSession.setCategory('line');
startRandomPrompt();
skipActivePrompt();
stopActivePrompt();
```

Observed: Start returns true. Skip and Stop both return false. `pendingTerminal` remains set and the original prompt remains active. Storage status reports session-only, with reads and writes unavailable.

`makeLiveBackupSnapshot(false)` throws because the history baseline's initial persistence failure is treated as an untrusted domain. An unresolved terminal event separately prevents ordinary backup construction. Recovery export is explicitly diagnostic and cannot be imported as a normal backup.

### Reproduction: writes fail after data was loaded

Run the normal runtime harness, then set its `failNativeWriteKey` to `art-trainer-prompt-session`. Invoke Skip and Stop. Both fail to transition, the prompt remains pending, and ordinary backup construction rejects the pending outcome. This is a supported offline operating condition, not an acceptable terminal state for all practice controls.

### Missing settings paths

The import preview only provides the durable replacement action; `DataTransaction.restore` refuses unavailable writes. There is no explicit session-only replacement action. The adapter's `retryWrites` method is not exposed as the coherent transactional retry required by the plan.

### Required repair and verification

1. Keep persistence and durability results honest. A volatile write must never be reported as persisted or as a successful durable restore. Preserve the R1 journal and pending-event recovery guarantees.
2. Establish usable session-only practice with exactly-once volatile outcome accounting and learning, allowing Skip, Stop, completion, and subsequent prompts.
3. Export the coherent current live dataset as an ordinary importable backup. Distinguish a trustworthy new in-memory baseline from corrupt existing data; never fabricate complete zero-valued backups for blocked corrupt domains.
4. Offer explicit session-only import after validated preview. Replace selected in-memory sections, preserve unselected sections and a recoverable previous snapshot, and avoid losing the import to an immediate reload.
5. Offer explicit storage retry through validation and the same durable journaled transaction path. Do not reset or numerically merge counters. Preserve any unresolved native journal/event until it can be safely resolved.
6. Test denied getter startup; readable storage with failed writes; quota failures; repeated volatile outcomes; portable export/import; section independence; live use after session-only import; retry success/failure; and reload with durable pending-event recovery.

This repair was sent to Luna as existing plan scope, to follow its detector algorithm repair. The final implementation report must record the actual result of both items.

## F5 [P2]: immediate close loses custom trace preferences

In the normal startup runtime harness, before advancing its debounce timer:

```js
changeTracePreferences({ opacity: 0.61, widthCssPx: 777 });
// Dispatch through the harness's window event target:
sandbox.dispatchWindow('pagehide', {});
```

The live preference is 0.61 opacity / 777 px. The native preference key is still absent, and a freshly loaded preferences store returns 0.25 / 320 px. The pagehide and beforeunload handlers do not flush the preferences or adaptive stores. A pending requestAnimationFrame slider patch also needs a safe drain at lifecycle/data-operation boundaries, so persistence/export reflects the user's latest accepted change.

Required: safely drain queued preference changes and flush preference/learning stores on exit; test immediate-close/reload and queued slider changes, while preserving active-stroke and restore guards. This issue was sent to Luna to include with its storage/runtime repair.

## Browser verification

The earlier documented Chrome, Edge, and Firefox failures occurred before rendering. They do not prove that the app passed real `file://` UI acceptance. No browser policy bypass or repeated startup retry was requested in this pass. Keep actual browser acceptance explicitly unverified until a supported browser can render the app.

## Final verification after the repair

The repair was independently checked against the frozen classifier and checked-in test corpora. `js/shape-classifier.js` has SHA-256 `dec63a56b9c04eba4597c9e8ded1a2048bd61ac8660d7eae8ffccab6729f1e8a`, matching the classifier hash recorded by the fresh qualification corpus. That 5,000-sample first-run corpus passed: clean families were 250/250 each; 3 px jitter was Circle 500/500, Rectangle 500/500, Square 499/500, Triangle 499/500; 20–40 px small-jitter recall was 99.7% or better; blobs were 5/500 (1.0%); corner, line, and sketch negatives were each 0/200. The previously inspected frozen and independent corpora passed the same qualification run. `recognition-small-shapes.js` also passed with 15/500 random blob false positives (3.0%). No thresholds or gates were changed for this qualification.

F4 and F5 passed focused and integrated runtime coverage. The session-only tests exercise denied storage getters, readable-but-unwritable storage, durable retry and journal recovery, exactly-once volatile outcomes, portable backup/import, section independence, and pending terminal recovery. Runtime smoke coverage confirms queued trace-preference draining at import/export and lifecycle boundaries, and immediate `pagehide` persistence followed by reload. The storage and lifecycle suites passed again after the last code changes.

An integrated pass ran 73 `.js` files under `tests/` (excluding `harness.js` and `generate-*` fixture generators); all **73/73 exited successfully**. This includes diagnostics and performance scripts as well as assertion-based tests. `git diff --check` passed with only Git's line-ending conversion warnings. Browser `file://` acceptance remains unverified for the host-startup reasons recorded above. No browser security bypass was attempted, and no commit was created.

## Coordinator review of the final handoff

The preceding final-verification addendum was written by the implementation chat. The coordinator independently reran all 73 runnable JavaScript programs after Luna was idle: 73 passed, zero failed. Per-program output is saved in `ART_TRAINER_INDEPENDENT_VERIFICATION_2026-10-02.json`. `git diff --check` also passed. The current classifier hash matches the fresh qualification metadata (`dec63a56b9c04eba4597c9e8ded1a2048bd61ac8660d7eae8ffccab6729f1e8a`), and its corpus hash is `2a57b445abe1b3ed0d5b932b6c8a9b1662d0cc38b1d3353336a91e556cfc4246`.

Independent runtime reproduction of getter-denied startup now succeeds: Start, three Skip actions and Stop all return true, the session ends idle with no pending terminal, and three measured attempts produce three learning observations. The ordinary backup parses successfully and retains those totals. F1 and the original F4/F5 reproductions therefore pass. Two newly injected fault cases still fail and prevent storage acceptance for this handoff.

### F6 [P1]: failed acknowledgement is reported durable

`settleTerminalEvent` measures aggregate durability before calling `promptSession.markTerminalAccounted`. When that acknowledgement write fails, the volatile fallback succeeds, but `saved = !!(accounted && durable)` reuses the earlier aggregate flag. This reports `durable:true`, `volatile:false` and clears the warning despite the failed acknowledgement.

Reproduce with the startup portion of the runtime harness, before its first assertion. Start a Line prompt. Wrap its native `setItem` to permit the session with a non-null `pendingTerminal`, arm after that prepared event is seen, then throw only when a subsequent session write has `pendingTerminal === null`. Call `finalizePrompt('skipped')`.

Observed: result `ok:true/durable:true/volatile:false`; native pending event still present; adapter `writeAvailable:false`; one volatile terminal ID retained. The successful aggregate writes do not justify claiming successful durable acknowledgement.

Required: compute saved durability from the actual acknowledgement result. Keep the volatile branch explicitly non-durable, with correct messaging, safe native replay, and exactly-once accounting. Add a runtime fault test at acknowledgement after every aggregate write has succeeded.

### F7 [P1]: normal writers persist before a retry journal exists

`retryStoragePersistence` calls `prepareDurableRetry` before its awaited snapshot creation. In an automatic read-only/quota fallback, that resets `writeAvailable` while `sessionOnlyMode` remains false. Existing normal-store debounce callbacks can then write native data outside the retry transaction.

Reproduce in the startup runtime harness: fail the shape-counts write; record a Circle and flush it to establish fallback; record another Circle to queue a debounce; clear the injected failure. Hold `DataBackup.createSnapshot` behind a Promise, invoke `retryStoragePersistence` without awaiting it, and advance fake time by 2,000 ms before releasing the snapshot.

Observed: while the data operation is active, the native write list is lock then shape-counts, no import journal exists, and native Circle changes from 1002 to 1004. The adapter reports saved-locally with its old write error still retained. An interruption at this point leaves an unjournaled partial dataset.

Required: keep normal writers quiescent or confined to the overlay during retry snapshot validation, journal preparation, and transaction commit. Only the transaction may perform durable data writes. Preserve current live values and native before-values on failures. Test asynchronous snapshot delay with timer/lifecycle callbacks and preparation, data-write, acknowledgement, and cleanup faults. Do not solve this by flushing dirty stores outside the journal.

Both findings were sent as a bounded correction to the existing Luna chat. Detector tuning and fresh qualification remain accepted and must be preserved. Rendered browser acceptance remains separately unverified.

## Coordinator acceptance of F6/F7 — October 3, 2026

Luna's completed turn `01a0ffe9-c54a-74e1-a433-0da36750c2a2` was read before review. The implementation chat was idle; compact wait cursor `9663fcd9-8938-4a2f-85b4-64711c261c5d:22` was retained. The coordinator inspected the actual acknowledgement result, adapter retry fence/permit, transaction commit/rollback/recovery, restore guard, and runtime fault assertions.

Independent reproductions on the setup portion of the current runtime harness passed:
- F6: native writes succeeded through aggregate accounting, then the terminal acknowledgement alone failed. The result was `ok:true, durable:false, volatile:true`; the native pending event remained, and one volatile terminal ID was retained.
- F7: after a shape-count write failure and another queued count, backup snapshot creation was held asynchronously. Advancing timers and dispatching pagehide/beforeunload produced only the operation-lock write, no native data changes, and no premature journal. Releasing the snapshot completed the journaled retry, persisted the current count, cleared the journal/fence/overlay, and reported saved-locally with no stale write error.
- F5: a .61 / 777 preference followed by a queued .72 / 888 patch persisted as .72 / 888 on immediate pagehide and loaded identically in a fresh preferences store.
- F4: getter-denied startup allowed Start, three Skip actions and Stop, ending idle with no pending event. An ordinary backup exported and parsed with exactly three skips and one stop. An initial diagnostic probe incorrectly looked for idle state on snapshot.phase; the corrected probe inspected promptSession.state().state. This was a review-harness assertion error, not an application failure.

The final full-suite result and per-program output are saved in `ART_TRAINER_INDEPENDENT_VERIFICATION_2026-10-03.json`: 73/73 runnable JavaScript programs exited successfully, zero failed. `harness.js` and all `generate-*` fixture generators were excluded; assertion tests, diagnostics and performance programs are counted explicitly as runnable programs. Relevant coverage includes exactly-once prompt/history/learning replay through a fresh adapter, selected-section session-only import and unselected-section preservation, ordinary backup round trips, successful retries, preparation/data/commit faults, rollback, durable prepared recovery, committed cleanup recovery, queued lifecycle flushes, corner measurement and retained form scaling.

`git diff --check` passed with line-ending conversion warnings only. The classifier remains `dec63a56b9c04eba4597c9e8ded1a2048bd61ac8660d7eae8ffccab6729f1e8a`, matching the frozen fresh qualification metadata; the 5,000-sample corpus remains `2a57b445abe1b3ed0d5b932b6c8a9b1662d0cc38b1d3353336a91e556cfc4246`. All strict detector gates passed, including the original 500-blob suite. No tuning, generator execution, gate weakening or seed selection occurred in this review.

All identified code-verifiable correction gates (R1–R8 and F1–F7) are accepted. No further correction prompt was sent. Existing changes and historical reports were preserved; no commit/push or personal telemetry changes were made. Monitoring is paused after this acceptance.

Actual rendered `file://` UI acceptance remains unverified: the earlier installed Chrome/Edge launches failed before rendering with unusable GPU processes, Firefox failed before rendering with a subprocess startup error, and the browser tool rejects file URLs. Mocked Node runtime checks do not establish real browser acceptance. No repeated launch or security workaround was attempted.

