# Arch scoring: make arches easier to pass

Status: planned 2026-11-03, not implemented. The user tests this by hand; no test runs are required.

## 1. Goal

Arch prompts feel too hard to complete. Make a normal, honest hand-drawn arch pass most of the time,
while still rejecting arches that are really the wrong shape (upside down, wrong size, wrong rise,
wrong rotation, a straight line). Change **only** arch scoring. Triangle, square, circle, line, corner,
relationship and composition scoring must behave exactly as before.

Decision made with the user: **Balanced** strictness, **thresholds only** (no new miss hints on the card).

## 2. Findings (how scoring works today)

- An arch is `family:'primitive'`, `targetType:'Arch'`, one open contour plus a one-point start-dot contour
  (`marker:true`). Built by `archTarget()` in `js/prompt-generator.js`.
- `AttemptEvaluator.evaluate()` (`js/attempt-evaluator.js`) sends every `primitive` target, arches
  included, to `outlineMetrics(target, strokes, assistance, anchor)` (about lines 358-419). That is the
  **same** scorer used for closed shapes, relationships and compositions. Nothing in it is arch-specific
  except the start-dot check (`startsAtDot`) and the open-curve centroid alignment.
- Inside `outlineMetrics` the strictness comes from these literals:
  - `tolerance = Math.max(3, .035 * diagonal)`: how close a sample must be to the other curve to count as
    "covered". For a typical arch (span 70-110, diagonal 80-115) this is only about 3-4 px.
  - `boundaryQuality = exp(rms / diagonal, .035)`: boundary-error falloff, weight .45 in `quality`.
  - `quality = .45*boundary + .35*coverage + .20*length`.
  - Accept gate: `targetCoverage >= .82 && userCoverage >= .78 && minContourCoverage >= .72 &&
    lengthRatio in [.70, 1.35] && rms <= .045*diagonal && quality >= .78` (plus `startsAtDot`).
- `main.js` shows `quality` as "Approximation: N%" and completes the prompt the moment a finished stroke
  is `accepted`. So `accepted` is what matters, and the percent follows `quality`.
- Why it is hard (scratch simulation, 400 strokes, "typical" hand = 1.2 px tremor, 2 px slow wobble,
  6% size error, 8% rise error): the `quality >= .78` gate fails about 80% of typical strokes (a decent
  stroke has rms/diagonal about .025, so `boundaryQuality` is only about .49 and quality tops out near
  .68-.70), and the 3-4 px coverage tolerance fails about a third more. Correct arches accepted today:
  careful hand 77%, typical hand **11%**, loose hand 2%. Wrong arches accepted today: 0%.

## 3. Design

Give arches their own outline-scoring constants and leave the closed-shape constants untouched.

- Add two frozen constant objects at the top of `js/attempt-evaluator.js` (after `CORNER_SPLIT_GAP`):
  - `OUTLINE_CLOSED` holds the **current** values (do not change them):
    `tolMin:3, tolFrac:.035, boundaryScale:.035, targetCov:.82, userCov:.78, minContourCov:.72, rmsFrac:.045, quality:.78`.
  - `OUTLINE_ARCH` holds the new arch values (Balanced):
    `tolMin:5, tolFrac:.06, boundaryScale:.065, targetCov:.76, userCov:.73, minContourCov:.62, rmsFrac:.075, quality:.69`.
- In `outlineMetrics`, pick `const profile = target?.targetType === 'Arch' ? OUTLINE_ARCH : OUTLINE_CLOSED;`
  and use `profile.*` in place of the literals above: the `tolerance` expression, the
  `exp(rms / diagonal, ...)` scale, the three coverage gates, the `rms <=` gate and the `quality >=` gate.
- Do **not** change the quality weights (.45/.35/.20), the length-ratio gate (.70-1.35), the start-dot
  rule, or the open-curve alignment. The recursion at the top of `outlineMetrics` (one stroke at a time
  when a start dot exists) calls itself with the same `target`, so it picks up the profile automatically.
- Same constants apply to traced and freehand attempts.
- Why these numbers: chosen by sweeping a scratch copy of the evaluator. Expected results: correct arches
  careful 100%, typical about 86%, loose about 50%; wrong arches: 0% for flipped, 0.7x, 1.4x, rotated 45/90;
  about 7-8% for rise x1.5 / x0.6; about 12% for a straight line (mostly very shallow arches, where a line
  really is close). The existing hand-noise rejection tests in `tests/prompt-arch.js` already passed with
  exactly these values on a scratch copy, so no test changes are needed.

## 4. Rollout

No test suite runs and no new tests. The user will test by hand.

**Step 1: the change.**
- File: `js/attempt-evaluator.js` only.
- Add `OUTLINE_CLOSED` and `OUTLINE_ARCH` and make `outlineMetrics` use them as described in section 3.
- Check by reading the diff: `OUTLINE_CLOSED` numbers equal the old literals exactly, and the only
  branch is `target?.targetType === 'Arch'`.
- Quick syntax sanity only: `node -e "require('./js/attempt-evaluator')"` from the repo root must not throw.

**Step 2: docs.**
- `docs/PROJECT_OVERVIEW.md`, "Prompt shapes" section: add one sentence that arches are scored with the
  shared outline evaluator but with their own, more forgiving thresholds (`OUTLINE_ARCH`).
- `docs/implementation-plans/ART_TRAINER_ARCH_AND_HUD_PLAN.md`: add a short "Follow-up 2026-11-03: scoring
  forgiveness" bullet under section 6 pointing to this plan.

## 5. Files

| File | Change |
| --- | --- |
| `js/attempt-evaluator.js` | `OUTLINE_CLOSED` / `OUTLINE_ARCH` constants; `outlineMetrics` uses them |
| `docs/PROJECT_OVERVIEW.md` | one sentence in "Prompt shapes" |
| `docs/implementation-plans/ART_TRAINER_ARCH_AND_HUD_PLAN.md` | one follow-up bullet |

No change to `main.js`, `prompt-generator.js`, CSS, HTML, tests or any telemetry/storage code.

## 6. Risks and gotchas

- **Do not loosen closed-shape scoring.** Only the `targetType === 'Arch'` branch gets the new numbers.
- **Shallow arches vs a straight line.** A very shallow arch is close to a line, so a line can pass there.
  Inherent; do not fix it by tightening the global constants.
- **Wrong-rise acceptance is not zero** (about 7-8% at x1.5 / x0.6). Intentional for Balanced.
- **The percent changes too.** The displayed "Approximation" rises for all arch attempts. Expected.
- Keep the evaluator UMD-compatible and free of ES modules.
- Uncommitted work from the earlier arch/HUD task is in the working tree; do not commit and do not touch
  unrelated files.

## 7. Done looks like

1. `js/attempt-evaluator.js` has `OUTLINE_CLOSED` (unchanged numbers) and `OUTLINE_ARCH`, selected by
   `targetType === 'Arch'`, and the file still loads in Node.
2. The two doc sentences are added.
3. Nothing else changed, nothing committed. The user tests arches by hand in the app.
