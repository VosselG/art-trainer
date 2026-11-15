# Art Trainer — new prompt shapes: S-curves, Spirals, Figure-8s, Parallel-line sets

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests.

## Why (user)

The prompt set covers lines, corners, arches, 2D shapes and 3D forms. Missing: **S-curves, Spirals, Figure-8s, Parallel-line sets**. Add them as new prompt shapes.

## Decisions (made by the planner; the owner can change them later)

1. **One new chip, "Pattern"** (category `pattern`), holding all four. The four are also mixed into the **Mixed** chip (about 1 prompt in 7 of Mixed 2D prompts).
2. **Not part of adaptive learning.** Pattern prompts are made directly by the generator, like the fallback path. They record prompt statistics (shown, completed, skipped, stopped) but add no adaptive-learning keys. This keeps backups and the adaptive store untouched (no new whitelist entries, no storage change).
3. **Each new prompt is an ordinary `family: 'primitive'` target** with its own `targetType`, so completion, the approximation percent, the trace guide, the ripple and the hand-over all work with no new code path (same as Arch).
4. The first three are **one open stroke with a start dot** (like Arch). The parallel set is **several strokes, no start dots, any direction, any order**.
5. No scoring on quality, no thresholds that gate anything: the percent stays a plain number (project rule).

## Facts (verified 2026-11-14; if any is false, stop and report)

1. `js/practice/prompt-generator.js`: `archTarget` (line ~103) is the template. A start dot is a second contour `{closed:false, marker:true, points:[start]}` plus a `<circle r="4" fill="currentColor" stroke="none"/>` in the svg. `svgWrap`, `resamplePath`, `boundsOfPts`, `rotatePts`, `norm`, `rnd`, `pick`, `logUniform`, `profileValue`, `STAGE` (220×180, centre 110,90) exist in that file. `primitiveTarget` starts with `if(forcedType==='Arch')return archTarget(...)`. `chooseStructure` (one long line, ~171) has a `category` whitelist `['line','shape','angle','arch','mixed']` and `if(category==='arch')return{...}`. `realizeStructure` sets `core.category=structure.category`. The returned API object is on the last line before `});`.
2. `js/practice/attempt-evaluator.js`: `OUTLINE_ARCH` (line 28) and, in `outlineMetrics`, `const profile = target?.targetType === 'Arch' ? OUTLINE_ARCH : OUTLINE_CLOSED;` (line ~396). A target with a marker contour is graded one stroke at a time; a target with **no** marker contour is graded on all strokes together (needed for the parallel set). The start-dot check only runs when there is one non-marker contour and a marker.
3. `js/practice/prompt-geometry.js` `primitiveFeatures` returns early for any type other than Triangle/Square/Circle/Arch, so the new types get empty `featureKeys` (no adaptive keys). `js/stats/adaptive-practice-stats.js` accepts empty `featureKeys`.
4. Category lists to extend: `js/practice/prompt-session.js` line 13 `CATEGORIES`; `js/core/telemetry-codecs.js` lines ~73 and ~191 (two inline lists `['line','shape','angle','arch','mixed']`).
5. `js/stats/prompt-stats.js` `completedTally` (line ~83) reads `byTargetType` (generic, no storage change needed). Its only consumer is `js/app/05-prompt-card.js` (`promptCategoryCounts`, `promptTallyRows`, `renderPromptCard`).
6. `index.html` lines ~79–86: the chip row, ids `prompt-category-<chip>` and `prompt-count-<chip>`. `css/prompt-card.css` line 35: `.prompt-category-selector { grid-template-columns:repeat(2,1fr); }`.
7. `js/app/06-prompt-lifecycle.js` line ~76 (`finalizeAdaptivePrompt`) ends its returned object with `train:qualityAvailable&&!active.mixedAssistance`. `PromptGeometry.targetContours` and `js/practice/trace-reference.js` draw from `reference.contours` (not from `reference.svg`), so the trace guide, `scaleTarget` and `transformTarget` handle a multi-contour target with no marker with no change. `js/app/03-recognition-engine.js` line ~283 completes any `family:'primitive'` target whose evaluator result is accepted, so the new types complete through the existing path.
8. `js/app/06-prompt-lifecycle.js` lines ~244–245: `promptChipChoices` and the chip loop. `js/app/05-prompt-card.js`: `generatePromptForCurrentMode` (~130), `promptTitleText` (~188), chip-pressed loop (~300).

## Changes

### 1. `js/practice/prompt-generator.js`

Add four builders next to `archTarget`, and wire them in. All use `STAGE`, centre (110,90), the same `svgWrap`, and resample paths with `resamplePath(raw, ARCH_SAMPLE_STEP)`. After building a path, **centre it by its bounds on (110,90)**, and if its bounds exceed 176×136 (the stage minus 22px padding) scale it down uniformly to fit. Every builder takes `(r, profile='varied', features={})`, accepts optional `features` overrides (like `archTarget`), and `r` is the seeded random function.

**`sCurveTarget`** — `targetType:'SCurve'`. One full sine period: `x = L·(t−0.5)`, `y = A·sin(2π·t)`, t from 0 to 1 (about 60 raw points, then resample). `L` is 100–150 (profile simple 100–125, varied 100–140, full 100–150). `A = L · ratio`, ratio 0.14–0.30 (log-uniform). Rotate by a random `rotation` 0–360. Random `reverse` (like arch) picks which end carries the dot. Contours: the open path plus the start-dot marker. `match:{sizeCssPx:L, amplitudeRatio:ratio, rotation:{defined:true,degrees:rotation,periodDegrees:360,mode:'scurve-axis-360'}, referenceCenter:{x:110,y:90}}`. `instruction:'Draw this S-curve from the dot'`.

**`spiralTarget`** — `targetType:'Spiral'`. Archimedean spiral `r = r0 + (R−r0)·u`, angle `θ = θ0 + dir·turns·2π·u`, u from 0 to 1 (about 160 raw points, then resample). `r0 = 6`. `R` is 52–66. `turns` is 1.25–2.25 (simple 1.25–1.75), **then clamp `turns` so that `(R−r0)/turns >= 24`** (the gap between rings must stay well above the scoring tolerance, otherwise a wrong ring would pass). Random `dir` (clockwise or counter-clockwise), random `θ0` (0–360). Random `reverse`: the dot is at the outer end or the inner end. Contours: the open path plus the marker. `match:{sizeCssPx:2·R, turns, direction:dir, rotation:{defined:false,degrees:null,periodDegrees:null,mode:'spiral'}, referenceCenter:{x:110,y:90}}`. `instruction:'Draw this spiral from the dot'`.

**`figureEightTarget`** — `targetType:'Figure8'`. `x = A·sin t`, `y = (B/2)·sin 2t`, t from 0 to 2π (the crossing is at t = 0 and t = π; start at t = 0), about 120 raw points, then resample. `A` is 44–62, width/height ratio `w = 2A/B` is 1.4–2.4 (log-uniform), so `B = 2A/w`. Rotate by a random `rotation` 0–360 and centre/fit it first. **Only after all resampling, rotating, centring and scaling are finished**, set `points[points.length-1] = {x:points[0].x, y:points[0].y}` and set the marker point to `{x:points[0].x, y:points[0].y}` (resampling can drop or move the final point, and rotating/centring can break float equality, so do this last). The evaluator compares distances from the first stroke point to both path ends; with the dot and both ends at the exact same point the start side is never rejected, in either drawing direction. (Later scaling in `PromptGeometry.scaleTarget` applies the same arithmetic to every point, so equal points stay equal.) The contour stays `closed:false`. Marker at the crossing. `match:{sizeCssPx:2·A, aspectRatio:w, rotation:{defined:true,degrees:rotation,periodDegrees:180,mode:'figure8-axis-180'}, referenceCenter:{x:110,y:90}}`. `instruction:'Draw this figure-8 from the dot'`.

**`parallelLinesTarget`** — `targetType:'ParallelLines'`. `count` N: simple 3, varied 3 or 4, full 3 to 5. Spacing `s` 24–36 (**never below 24**; for the same reason as the spiral). Length `L` 80–130. Lines are parallel, equal length, centred as a block on (110,90), rotated as a block by a random `theta` 0–180. Keep the whole block inside 176×136 (reduce `L` or `s` as needed, never `s` below 24; if it still does not fit, reduce N). Contours: **N open contours of two points each, and NO marker contour** (a marker would switch the evaluator to one-stroke grading). The svg is N `<path>` lines and no dot. `match:{sizeCssPx:L, lineCount:N, spacingCssPx:s, rotation:{defined:true,degrees:theta,periodDegrees:180,mode:'parallel-axis-180'}, referenceCenter:{x:110,y:90}}`. `instruction:'Draw these parallel lines'`.

All four return `{family:'primitive', targetType, reference:{stage:STAGE,svg,contours}, match, instruction}` exactly like `archTarget` does.

Wiring:

- Add `const PATTERNS=['SCurve','Spiral','Figure8','ParallelLines'];` (do **not** add them to `PRIMITIVES` or `SHAPES`: shape, relationship and composition prompts must not change).
- `primitiveTarget`: after the Arch line add `if(forcedType==='SCurve')return sCurveTarget(...); ` and the same for `Spiral`, `Figure8`, `ParallelLines`.
- `chooseStructure`: add `'pattern'` to the `category` whitelist. After the `arch` line add: `if(category==='pattern')return{mode:'2d',family:'primitive',category:'shape',targetType:pick(rBase,PATTERNS),features:options.features||{}};` (`category:'shape'` on purpose, as for Arch, so the stored prompt category stays valid for the existing validators).
- Export the four builders in the returned API object, and export `PATTERNS`.

### 2. `js/practice/attempt-evaluator.js`

Add, after `OUTLINE_ARCH`, a separate set with the same numbers (so the owner can tune the new shapes later without touching arches):

```js
const OUTLINE_CURVE = Object.freeze({ tolMin:5, tolFrac:.06, boundaryScale:.065, targetCov:.76, userCov:.73, minContourCov:.62, rmsFrac:.075, quality:.69 });
```

Add a comment line above it in the same style as the existing one. Change the profile line to:

```js
const profile = target?.targetType === 'Arch' ? OUTLINE_ARCH : ['SCurve','Spiral','Figure8','ParallelLines'].includes(target?.targetType) ? OUTLINE_CURVE : OUTLINE_CLOSED;
```

Change nothing else in the evaluator.

### 3. Category lists

- `js/practice/prompt-session.js` line 13: add `'pattern'` to `CATEGORIES` (after `'arch'`).
- `js/core/telemetry-codecs.js`: add `'pattern'` to both inline lists (lines ~73 and ~191). Old backups must still import (they just lack the new value).

### 4. `js/stats/prompt-stats.js` — `completedTally`

Add `pattern: { scurve: done(types.SCurve), spiral: done(types.Spiral), figure8: done(types.Figure8), parallel: done(types.ParallelLines) }` to the returned tally, and add the four numbers to `tally.total`.

### 5. `js/app/05-prompt-card.js`

- `promptCategoryCounts`: add `pattern: tally.pattern.scurve+tally.pattern.spiral+tally.pattern.figure8+tally.pattern.parallel`.
- `promptTallyRows`: after `['Arch', ...]` add rows `['S-curve',...]`, `['Spiral',...]`, `['Figure-8',...]`, `['Parallel lines',...]`.
- `promptTitleText`: add `if (target.targetType === 'SCurve') return 'S-curve'; if (target.targetType === 'Figure8') return 'Figure-8'; if (target.targetType === 'ParallelLines') return 'Parallel lines';` (Spiral already reads "Spiral").
- chip-pressed loop (line ~300): add `'pattern'` to the array.
- `generatePromptForCurrentMode`: change `effectiveMode` so `pattern` counts as 2D (add `||category==='pattern'` to that condition). Then, right after the `fallback` helper is defined and **before** the `if(!adaptivePracticeStats ...)` line, add:

  ```js
  const patternPrompt=()=>{const s=promptSeed(),structure=PromptGenerator.chooseStructure({seed:s,mode:'2d',profile,category:'pattern',telemetry:promptTelemetryContext()});return PromptGenerator.realizeStructure(structure,{seed:s,rootSeed:s,mode:'2d',profile});};
  if(category==='pattern')return patternPrompt();
  if(category==='mixed'&&effectiveMode!=='3d'&&(promptSeed()%100)<14)return patternPrompt();
  ```

  `adaptivePromptCells` is not changed (patterns are not adaptive cells).

### 6. `js/app/06-prompt-lifecycle.js`

- `promptChipChoices`: add `pattern:['pattern',null]`.
- The chip loop array: add `'pattern'` (order `line, angle, arch, pattern, shape, form, mixed`).
- `finalizeAdaptivePrompt` (line ~76, the long `return{terminalEventId,...}` line): change `train:qualityAvailable&&!active.mixedAssistance` to `train:qualityAvailable&&!active.mixedAssistance&&!['SCurve','Spiral','Figure8','ParallelLines'].includes(active.target.targetType)`. Reason: pattern prompts carry the stored category `shape` but have no adaptive feature keys, so training on them would add quality observations with no rows to the adaptive store. Change nothing else on that line.

### 7. `index.html` and `css/prompt-card.css`

- `index.html`: add a chip after the Arch chip, same markup as the others: `<button id="prompt-category-pattern" class="prompt-mode-button prompt-category-chip" type="button" data-category="pattern" aria-pressed="false">Pattern <span id="prompt-count-pattern" class="prompt-chip-count">0</span></button>`.
- `css/prompt-card.css`: with seven chips in a 2-column grid, the last one would sit alone. Add `.prompt-category-selector #prompt-category-mixed { grid-column:1 / -1; }` next to the existing selector rule (line ~35). **No new colours, radii, sizes or motion** (see `docs/DESIGN_LANGUAGE.md`).

### 8. Docs

- `docs/WORDING_GLOSSARY.md`: add a row: `Pattern chip: Pattern — the chip for S-curve, Spiral, Figure-8 and Parallel lines prompts`, and the four visible names (**S-curve**, **Spiral**, **Figure-8**, **Parallel lines**). Internal keys `SCurve`, `Spiral`, `Figure8`, `ParallelLines`, `pattern`.
- `docs/PROJECT_OVERVIEW.md`: update the Prompt card section (chips: seven, add **Pattern**, mention Mixed also draws them; Completed list gets the four rows), the architecture line saying the chip list, and add a hand-test row (below). Update the "Updated" date at the top to 2026-11-14. Run `grep -n "six chips\|six category\|Arch" docs/PROJECT_OVERVIEW.md` and fix every sentence that counts the chips. Report each changed line.

## Do NOT change

(The one allowed edit in `js/app/06-prompt-lifecycle.js` besides the chip lists is the `train:` expression in Change 6.)

`js/practice/adaptive-selector.js`, `js/stats/adaptive-practice-stats.js` (no whitelist change), `js/practice/prompt-geometry.js`, `js/practice/trace-reference.js`, `js/practice/prompt-diversity.js`, any storage key, the ripple, the hand-over, any CSS value other than the one grid rule. No new variables. No tests, no commits, no unrelated edits.

## Rules for Haiku

Allowed files: `js/practice/prompt-generator.js`, `js/practice/attempt-evaluator.js`, `js/practice/prompt-session.js`, `js/core/telemetry-codecs.js`, `js/stats/prompt-stats.js`, `js/app/05-prompt-card.js`, `js/app/06-prompt-lifecycle.js`, `index.html`, `css/prompt-card.css`, `docs/WORDING_GLOSSARY.md`, `docs/PROJECT_OVERVIEW.md`. Classic scripts only, no ES modules, no build step; the files must still load from `file://`. Check the Facts first and stop and report if one is wrong. Before finishing, run `node --check` on every changed `.js` file, and `grep -rn "'arch'" js` to confirm every category list that holds `'arch'` now also holds `'pattern'` (report the result and any list you did not change). Also confirm by reading `PromptGeometry.descriptor` and `PromptDiversity.describe` that a target with an unknown primitive `targetType` does not throw; report if it does.

## Hand test (user)

1. Open the prompt card: seven chips, Pattern after Arch, Mixed spans the full width at the bottom. The Pattern count is 0.
2. Choose Pattern, Start practice. Repeat Skip until you have seen all four. S-curve, Spiral and Figure-8 each show a dot to start from; Parallel lines show 3 to 5 lines and no dot. The title names the shape.
3. Trace each with Trace on: S-curve, spiral (from the dot, either end) and figure-8 complete the prompt; the percent is a plain number. The spiral rings are far enough apart that following the wrong ring does not complete it.
4. Parallel lines: draw one line at a time, any order, either direction: after the last line it completes. A bad extra stroke can lower the percent; Skip and Stop work.
5. Completed list shows the four new rows and the Total includes them; the Pattern chip count goes up.
6. Mixed: over a few dozen prompts, an occasional pattern prompt appears and the others look as before.
7. Figure-8: draw it from the dot in either direction (clockwise or the other way) and it completes both times. Complete a few pattern prompts, then open Settings → Adaptive practice: nothing new appears there and nothing errors.
8. Arches, lines, corners, shapes and 3D forms behave as before. Reload: nothing broken, saved settings still load. Export all then Import all still works.
9. Narrow window (about 400 px): the chip grid does not overflow.

If a shape is too hard or too easy to complete, the thresholds are the `OUTLINE_CURVE` numbers in `attempt-evaluator.js` (the owner decides; tell the planner).

## Prompt for Haiku

```text
You are working in the repo at C:\Users\taifalbadri\Desktop\art-trainer (Art Trainer: vanilla JS, classic scripts, no ES modules, no build step, runs from file://).

Follow the plan in docs/implementation-plans/ART_TRAINER_NEW_PROMPT_SHAPES_PLAN.md exactly.

- Read the whole plan first and check its Facts against the code. If they do not match, stop and report.
- Change only the files the plan allows (listed under "Rules for Haiku"). No tests, no commits, no unrelated changes.
- If anything is unclear, stop and report instead of guessing.
- When done, report: every doc line you changed, the node --check results, the grep results the plan asks for, and anything you could not do.
```
