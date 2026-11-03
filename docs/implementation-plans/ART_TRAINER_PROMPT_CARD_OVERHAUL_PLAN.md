# Prompt card overhaul, honest scale and completion counters

Status: planned 2026-11-03, not implemented.

## 1. Goals

1. **Completion counters.** Count how many prompts are successfully finished, per kind
   (lines, angles, shapes, relationships, multi-shape, 3D forms), and show them in the
   prompt card.
2. **Honest scale.** A short reference line must look short. Today every prompt is
   stretched to fill the stage, which defeats small prompts.
3. **More dynamic prompts.** Wider size range and more variety in rotation and proportion.
4. **Simpler prompt card.** Fewer controls, compact height, clearer hierarchy.
5. **Remove the "Session-only..." warning** from the card. The "held for recovery" notice
   stays but moves out of the card.

## 2. Findings (current behaviour)

- `TraceReference.contentScale()` ([trace-reference.js:16](../../js/trace-reference.js))
  scales every target so its bounds fill 90% of the 220x180 stage, enlarging up to 6x.
  `targetViewBox()` applies it to the card preview (`renderPromptCard`, main.js) and
  `render()` applies it to the on-canvas trace. `fit().displayScale` includes it, and that
  value feeds scoring (`PromptGeometry.scaleTarget`), adaptive descriptors and
  `target.referenceScale`.
- `PromptStats` already records `completed` per `family` and per `targetType`
  ([prompt-stats.js](../../js/prompt-stats.js)), with each outcome applied once via its
  terminal event id. Skips and stops are counted separately. Nothing in the UI shows it.
- The warning text is set in `settleTerminalEvent` (main.js, `terminalAccountingMessage`)
  and rendered into `#prompt-terminal-notice`. Storage status is also shown in Settings.
- The card has: eyebrow + title, three selector rows, fixed 520 px height, approximation
  line, 9 px "why" line, trace toggle, collapsible trace controls, three buttons.

## 3. Design

### 3.1 Fixed-scale references (goal 2)

- `contentScale(target)` becomes `min(1, fitToStage)`: never enlarge, shrink only when the
  content would overflow the stage (some corners reach about 196 units). Padding stays at
  0.9 for the overflow case.
- The card viewBox is the full stage whenever no shrink is needed, so relative sizes are
  real: a 24-unit line is visibly shorter than a 150-unit one.
- `fit().displayScale = stageScale * contentFitScale` keeps its shape, but contentFitScale
  is now at most 1. This changes scoring scale and adaptive size bins for trace users,
  which is intended and must be covered by tests.
- Compatibility: a prompt restored from an old session keeps its stored
  `effectiveTransform`; the next trace re-render re-fits it. This is the existing
  "target changed" path and records an interrupted attempt, so no new state is needed.

### 3.2 More dynamic prompts (goal 3)

All changes are in [prompt-generator.js](../../js/prompt-generator.js) and keep seeded
determinism.

- Lines: length bands extended downward (about 20-40 units for a "short" band) and slightly
  upward, per profile. Orientation stays continuous.
- Primitives: add a small-size band per profile; widen rotation (already 0-180/360) and
  aspect ranges where profile allows.
- Corners: widen angle spread at the extremes and the leg-ratio bands; allow a smaller
  overall scale.
- `PromptDiversity` and the adaptive selector must still treat the new extremes as valid
  bins (size bins are `log2(size)*4`, so smaller sizes just land in new bins).
- Existing profile semantics are preserved: Simple stays gentler than Full.

### 3.3 Completion counters (goal 1)

- No schema change and no new storage key. Add a pure function
  `PromptStats.completedTally(snapshot)` returning
  `{ line, angle, shape: { triangle, rectangle, circle }, relationship, composition, form }`
  plus a `total`, derived from `byFamily` and `byTargetType`.
- Mapping: `direction` -> line, `corner` -> angle, `primitive` by `targetType`
  (Triangle/Square/Circle) -> shapes, `relationship`, `composition2d`, `form` +
  `formComposition` -> 3D.
- Counts only `completed` outcomes. Skip, Stop and Try again do not count. Traced
  completions count the same as freehand.
- Existing history backfills automatically because the counts already exist.
- Display (in the prompt card only, for now):
  - category chips show their count (e.g. `Line 42`);
  - a collapsed "Completed" list in the idle view shows the finer breakdown;
  - the completion flash reads `Recognized - Line 43`.
- Counters update immediately in memory when the terminal event is applied, so they are
  correct even when storage is session-only.

### 3.4 Card overhaul (goal 4)

Idle view:
- One row of category chips (Line / Shape / Angle / Mixed) with counts.
- Dimension (2D/Mixed/3D) and Breadth (Simple/Varied/Full) move into one collapsed
  "Options" section. Dimension is still hidden for Line and Angle.
- Start button, then the collapsed "Completed" breakdown.

Active view:
- Header shows only the instruction title; the "Prompt Randomizer" eyebrow goes.
- Reference preview at fixed scale in a fixed-aspect box.
- One status line: approximation percentage. The 9 px "why" line is removed from the card.
- Actions: Try again, Skip, Stop.
- Trace: one toggle; opacity and width controls stay in a collapsed section.
- Card height becomes automatic (no fixed 520 px), with the existing max-height and
  overflow safety for small viewports.

### 3.5 Warning removal (goal 5)

- `settleTerminalEvent` no longer sets a message for the session-only case.
  `volatileTerminalIds` and all accounting behaviour are unchanged.
- The "held for recovery" message (outcome not applied) is kept but removed from the card
  and shown in Settings, in the storage section next to the storage status line, so it is
  discoverable without sitting over the canvas.
- Settings storage status (`Session-only: export a backup before closing`) is unchanged.
- Note for the user: the warning appeared because storage was not saving durably. Counters
  are kept in memory but will not survive closing the page until storage works or a backup
  is exported.

## 4. Files

| File | Change |
| --- | --- |
| `js/trace-reference.js` | never-enlarge content scale |
| `js/prompt-generator.js` | wider size, rotation and proportion bands |
| `js/prompt-stats.js` | `completedTally()` |
| `js/main.js` | card render, tally display, warning removal, recovery notice in Settings |
| `index.html`, `css/style.css` | simplified card markup and styles |
| `tests/` | see section 5 |
| `docs/PROJECT_OVERVIEW.md` | prompt card and counter notes |

## 5. Tests

- Trace reference: a short and a long line render at proportional sizes; an overflowing
  corner shrinks; nothing is ever enlarged; `displayScale` matches.
- Generator: new ranges produce sizes in bounds for every profile, seeded output is
  deterministic, Simple remains narrower than Full.
- Scoring/adaptive: size bins and `scaleTarget` stay consistent with the new scale.
- `completedTally`: mapping per family/target type; skipped and stopped excluded; duplicate
  terminal events counted once; empty and legacy snapshots handled.
- Card UI: chips show counts, options collapsed by default, no session-only text in the
  card, recovery notice appears in Settings only.
- Update `phase9-ui`, `phase9-1-ui`, `line-corner-scoring` and `main-runtime-smoke`
  assertions that reference the old card markup.
- Full suite after every step. The suite rewrites
  `tests/fixtures/recognition-independent-corpus.json`; restore it with `git checkout`.

## 6. Rollout order

1. Warning removal and recovery notice move (small, isolated).
2. Fixed-scale rendering, then generator ranges, with tests.
3. `completedTally()` with tests.
4. Card markup, CSS and render overhaul, wiring the counters.
5. Browser check in the preview pane (short vs long line, overflow corner, counters
   incrementing, trace on and off), then docs.

## 7. Risks

- Trace scale feeds scoring and adaptive learning; the change must be checked against the
  existing evaluator tests rather than assumed neutral.
- Very short lines are hard to draw accurately; the "short" band should be tuned by hand.
- Several tests assert the old card markup; budget time for updating them.
- Hiding the warning removes an in-your-face cue that data is not being saved; the Settings
  status remains the only indicator.
