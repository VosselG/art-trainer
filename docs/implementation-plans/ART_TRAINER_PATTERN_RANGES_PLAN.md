# Art Trainer — wider size and shape ranges for S-curve, Spiral, Figure-8, Parallel lines

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests. Follows `ART_TRAINER_NEW_PROMPT_SHAPES_PLAN.md` and `ART_TRAINER_PATTERN_CHIPS_SPLIT_PLAN.md` (both implemented).

## Why (user)

The new shapes barely change from prompt to prompt (the spiral's size runs only about 52–66). The owner wants the range from smallest to largest **tripled** for each new shape, and wanted not only overall size to vary but also width, depth and so on (some S-curves deeper than others).

## Decisions (planner)

1. Only `js/practice/prompt-generator.js` changes (the four builders), plus two doc lines. The evaluator, chips, stats and everything else stay.
2. The app's prompt profile is locked to `varied`, so **one set of ranges is used for every profile** (the `profileValue` calls in these four builders are replaced by the new ranges).
3. **Tripling is limited in two places, on purpose.** (a) The shape must stay inside the 176×136 box (`fitPatternPoints` shrinks anything bigger, so ranges stop where the box stops). (b) Scoring tolerance is `max(5, 0.06 × the shape's diagonal)` px (`outlineMetrics`, `attempt-evaluator.js` line ~399). A feature smaller than about twice that (an S-curve almost flat, a figure-8 lobe almost flat, spiral rings or parallel lines too close together) would let a wrong drawing pass or make the right one fail. So each builder has a floor, listed below.
4. Optional `features` overrides keep working as they do now.

## Facts (verified 2026-11-14; if any is false, stop and report)

1. `js/practice/prompt-generator.js` has `fitPatternPoints`, `sCurveTarget`, `spiralTarget`, `figureEightTarget`, `parallelBlock`, `parallelLinesTarget` (lines ~120–170) as written in the last two plans. Helpers `rnd(r,lo,hi)`, `logUniform(r,lo,hi)`, `degToRad`, `norm`, `boundsOfPts` exist (`boundsOfPts` returns `width` and `height`).
2. `fitPatternPoints` scales uniformly down to 176×136 and never up.
3. Current ranges: S-curve `L` 100/125–140–150 by profile, ratio .14–.30; Spiral `R` 52–66, `turns` 1.25–2.25, `r0` fixed 6, ring gap ≥ 24; Figure-8 `A` 44–62, width/height `w` 1.4–2.4; Parallel `N` 3 / 3–4 / 3–5, gap 24–36, length 80–130.

## Changes (all in `js/practice/prompt-generator.js`)

### 1. `sCurveTarget`

- `L` (length): `rnd(r,56,176)` for every profile (was 100–150 by profile; varied was 100–140, so 3× its range).
- `ratio` (depth, `A = L·ratio`): `logUniform(r,.14,.62)` (was .14–.30; some S-curves are now much deeper).
- Floor: `A = Math.max(12, L*ratio)` so even the shallowest S-curve is clearly bent (12 px is more than twice the smallest tolerance, 5).
- Keep `match.amplitudeRatio` as the ratio actually used: `A/L`.
- Everything after (rotation, resample, `fitPatternPoints`, reverse, dot) stays. A big `L` with a big ratio may be shrunk by `fitPatternPoints`; that is fine.

### 2. `spiralTarget`

- `R` (outer radius): `rnd(r,26,68)` (was 52–66; 68 is the largest that fits the 136 px height).
- `r0` (inner radius): `rnd(r,4,14)` (was fixed 6), then `r0 = Math.min(r0, R - gap)` (see below) so there is always room for at least one turn.
- Ring gap floor, which scales with size: `gap = Math.max(16, 0.4*R)`. (Tolerance is about `0.17·R` for a spiral, so this is more than twice it; a wrong ring cannot pass. The old fixed 24 is replaced.)
- `turns`: wanted `rnd(r,1.0,4.0)` (was 1.25–2.25), then `turns = Math.min(wanted, (R - r0)/gap)`. A small spiral therefore gets about one turn, a large one up to about 2.3 turns, and the tightness differs between prompts. `turns` is never below 1 (because of the `r0` rule).
- Direction, start angle, reverse and the dot stay. `match.sizeCssPx:2*R`, `match.turns` as now.

### 3. `figureEightTarget`

- `A` (half width): `rnd(r,22,76)` (was 44–62; width 2A up to 152, inside 176).
- `w` (width ÷ height): `logUniform(r,1.2,4.2)` (was 1.4–2.4; from nearly as tall as wide to very flat).
- Floor: `B = Math.max(28, 2*A/w)` (a lobe is `B/2` tall; under about 14 px the two lobes become a line to the scorer). Set `match.aspectRatio` to the width/height actually used: `2*A/B`.
- Keep the exact-copy rule for the last point and the dot (do not touch it). Rotation 0–360 as now.

### 4. `parallelLinesTarget`

- `N` (line count): `2 + Math.floor(r()*7)` → 2 to 8 for every profile (was 3 / 3–4 / 3–5). `features.lineCount` still overrides.
- `gap` (spacing): `rnd(r,16,52)` (was 24–36), then `gap = Math.min(gap, 112/(n-1))` so a tall stack still fits (never below 16 because `n ≤ 8`).
- `len` (length): `rnd(r,40,176)` (was 80–130).
- Floor: spacing must be at least 14% of the block's diagonal (`gap >= 0.14 * Math.hypot(b.width,b.height)`, where `b = boundsOfPts(block.lines.flat())`), which keeps it above twice the tolerance. Replace the two existing `while` loops with one loop:

  ```js
  let block=parallelBlock(n,len,gap,theta),b=boundsOfPts(block.lines.flat());
  while(!(block.fits&&gap>=0.14*Math.hypot(b.width,b.height))){
    if(len>40)len-=4; else if(n>2)n-=1; else break;
    block=parallelBlock(n,len,gap,theta); b=boundsOfPts(block.lines.flat());
  }
  ```

  Then centre the block and build the contours as now (N two-point contours, **still no marker**). `match.lineCount:n`, `match.spacingCssPx:gap`, `match.sizeCssPx:len` use the final values. Keep `theta` 0–180.
- Update the comment on the builder: spacing is no longer "never below 24" but "never below 16 and never below 14% of the block's diagonal".

### 5. Docs

- `docs/PROJECT_OVERVIEW.md`: run `grep -n "3 to 5" docs/PROJECT_OVERVIEW.md` and change each mention of the parallel lines count to "2 to 8". Report every line changed.
- `docs/DESIGN_LANGUAGE.md` is not affected.

## Do NOT change

`attempt-evaluator.js` (including `OUTLINE_CURVE`), the chips, `prompt-stats.js`, the card, the `train:` exclusion, `fitPatternPoints`, the Figure-8 exact-copy lines, the start dots, the CSS, `index.html`. No new files. No tests, no commits.

## Rules for Haiku

Allowed files: `js/practice/prompt-generator.js`, `docs/PROJECT_OVERVIEW.md`. Check the Facts first; stop and report if one is wrong. Before finishing, run `node --check js/practice/prompt-generator.js`. Then run a quick sanity check in node, without adding a test file to the repo: load the file (`const G=require('./js/practice/prompt-generator.js')`) in a one-off `node -e` command (not saved anywhere) and, for each of the four `targetType`s, call `G.primitiveTarget(G.mulberry32(seed),'varied',type)` for seeds 1 to 300 and report, per type: the min and max of `match.sizeCssPx`, the min and max of the second shape number (S-curve `amplitudeRatio`, Spiral `turns`, Figure-8 `aspectRatio`, Parallel `lineCount`), whether any call threw, and whether every point of every contour is inside 0–220 × 0–180. Report the numbers.

## Hand test (user)

1. Choose S-curve and Skip through ~15 prompts: some small, some big; some shallow, some deep. Same for Spiral (tight vs loose, 1 to about 2 turns, small and large), Figure-8 (tall-ish to very flat, small to large), Parallel lines (2 to 8 lines, close and far, short and long).
2. Trace a few of each: they still complete when followed, from the dot where there is one. A shallow S-curve and a flat figure-8 do not complete if you draw a plain straight line.
3. No shape touches or leaves the preview frame. Narrow window still fine.

If the extremes feel too small, too large or too hard, the numbers to tune are the ranges in this plan (tell the planner).

## Prompt for Haiku

```text
You are working in the repo at C:\Users\taifalbadri\Desktop\art-trainer (Art Trainer: vanilla JS, classic scripts, no ES modules, no build step, runs from file://).

Follow the plan in docs/implementation-plans/ART_TRAINER_PATTERN_RANGES_PLAN.md exactly.

- Read the whole plan first and check its Facts against the code. If they do not match, stop and report.
- Change only the files the plan allows (listed under "Rules for Haiku"). No test files, no commits, no unrelated changes.
- If anything is unclear, stop and report instead of guessing.
- When done, report: every doc line you changed, the node --check result, the sanity-check numbers the plan asks for, and anything you could not do.
```
