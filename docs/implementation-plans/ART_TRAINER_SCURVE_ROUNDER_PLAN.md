# Art Trainer — make the S-curve round, not sharp

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests. Follows `ART_TRAINER_NEW_PROMPT_SHAPES_PLAN.md` and `ART_TRAINER_PATTERN_RANGES_PLAN.md` (both implemented).

## Why (user)

The S-curve looks like something between a Z and an S. It needs to be curvy, not sharp.

## Cause (planner, checked)

`sCurveTarget` draws a sine wave (`y = A·sin(2πt)`). A sine bends only at its peaks, and the deeper it is, the tighter those bends get: at length 100 and depth ratio .30 the bend radius is about 8 px, and the last plan raised the depth ratio to .62, which makes it about 4 px. The stretch between the peaks is almost a straight diagonal. That is the "Z" look. A sine cannot be both deep and round.

## Fix

Draw the S-curve as **two round arcs of equal curvature joined at the middle** (like a snake or the letter S), instead of a sine. Depth is controlled by how far each arc turns (`bend`), and the bend radius can never get small: it is always at least 13% of the curve's length, spread evenly along the whole curve (no sharp peaks, no straight diagonal).

Checked numerically (arc length 1): bend 30° gives depth/width .13 (shallow), 60° gives .29, 80° gives .42, 95° gives .55, 110° gives .69 (deep, ends hook back like a letter S). Smallest bend radius is .48 of the length at 30° and .13 at 110°.

## Facts (verified 2026-11-14; if any is false, stop and report)

1. `js/practice/prompt-generator.js` `sCurveTarget` (lines ~124–132) builds `raw` as a sine (`x:L*(t-.5), y:A*Math.sin(2*Math.PI*t)`, 60 steps), then `fitPatternPoints(rotatePts(resamplePath(raw,ARCH_SAMPLE_STEP),0,0,rotation))`, reverses on `reversed`, the dot is at `points[0]`, and `match` holds `sizeCssPx:L, amplitudeRatio:A/L, rotation:{...mode:'scurve-axis-360'}, referenceCenter`.
2. `amplitudeRatio` is read by nothing else in `js` or `docs` except the two earlier plan files (grep confirmed).
3. Helpers `rnd`, `degToRad`, `norm`, `boundsOfPts` (returns `width`, `height`), `rotatePts`, `resamplePath`, `ARCH_SAMPLE_STEP`, `fitPatternPoints` exist.

## Changes (only `js/practice/prompt-generator.js` and one doc check)

### 1. Replace the body of `sCurveTarget`

Keep the function name, signature `(r,profile='varied',features={})`, the return shape, the `rotation` and `reversed` lines, `fitPatternPoints`, the dot, `instruction`, and `match.rotation`/`referenceCenter` exactly as they are. Replace how the path is built:

```js
// S-curve: two round arcs of equal curvature joined in the middle. The heading turns from +bend to -bend over the first half and back over the second half, so the bend radius never gets small.
function sCurveRaw(bendDeg){
  const t0=degToRad(bendDeg),n=120;let x=0,y=0;const raw=[{x,y}];
  for(let i=0;i<n;i++){const u=(i+.5)/n,th=u<=.5?t0*(1-4*u):t0*(4*u-3);x+=Math.cos(th)/n;y+=Math.sin(th)/n;raw.push({x,y});}
  return raw;
}
```

(`sCurveRaw` goes just above `sCurveTarget`.) In `sCurveTarget`:

- `L = Number.isFinite(features.sizeCssPx) ? features.sizeCssPx : rnd(r,56,176)` (unchanged range). `L` is now the **width** of the curve before it is turned.
- `bend = Number.isFinite(features.bendDeg) ? features.bendDeg : rnd(r,30,110)`.
- Build, scale to width `L`, and enforce the depth floor from the last plan (the curve must be at least 24 px deep, or a straight line passes):

  ```js
  const shape=b=>{const raw=sCurveRaw(b),bb=boundsOfPts(raw),k=L/Math.max(1e-9,bb.width);return{raw:raw.map(p=>({x:p.x*k,y:p.y*k})),depth:bb.height*k};};
  let built=shape(bend);
  while(built.depth<24&&bend<110&&!Number.isFinite(features.bendDeg)){bend+=3;built=shape(bend);}
  ```

  (A small `L` therefore always gets a deeper bend; a large `L` can stay shallow. With `L` 56 the loop ends around 95°, fine.)
- Then `const points=fitPatternPoints(rotatePts(resamplePath(built.raw,ARCH_SAMPLE_STEP),0,0,rotation));` and the rest as now.
- `match`: replace `amplitudeRatio:A/L` with `bendDeg:bend, depthRatio:built.depth/L`. Keep `sizeCssPx:L` and the rest.
- Remove the now-unused `ratio`, `A` and the sine `raw` loop. Update the comment above the function (it says "one full sine period"): it now says two round arcs, with the reason above.

### 2. Docs

Run `grep -n -i "sine" docs/PROJECT_OVERVIEW.md docs/WORDING_GLOSSARY.md docs/DESIGN_LANGUAGE.md`. If any line describes the S-curve as a sine, change it to "two round arcs"; if none, change nothing and say so. Do not edit the older plan files.

## Do NOT change

Anything else: the spiral, figure-8 and parallel-lines builders, `fitPatternPoints`, the evaluator, the chips, the CSS, `index.html`. No new files, no tests, no commits.

## Rules for Haiku

Allowed files: `js/practice/prompt-generator.js` and `docs/PROJECT_OVERVIEW.md` (only if the grep finds something). Check the Facts first. Run `node --check js/practice/prompt-generator.js`. Then a one-off `node -e` sanity run (not saved anywhere): `const G=require('./js/practice/prompt-generator.js')`, call `G.primitiveTarget(G.mulberry32(seed),'varied','SCurve')` for seeds 1 to 300 and report: any throws; the min and max of `match.sizeCssPx`, `match.bendDeg` and `match.depthRatio`; whether every contour point is inside 0–220 × 0–180; and the smallest depth in px (`depthRatio × sizeCssPx`, expect at least 24 unless `fitPatternPoints` shrank the shape; if some are lower, say how many).

## Hand test (user)

1. Choose S-curve and Skip through ~20 prompts: every one is a smooth, round S (or a gentle wave when it is shallow). No straight diagonal middle, no sharp points; the deep ones look like a letter S with hooked ends. Small ones are deeper, big ones can be shallow.
2. Trace a few from the dot, both ends and different turns: they complete. Draw a plain straight line over a shallow one: it does not complete.
3. Nothing touches the preview frame. The other three shapes are unchanged.

If they are too round, too deep or too shallow, the numbers to tune are `rnd(r,30,110)` for the bend and the 24 px depth floor (tell the planner).

## Prompt for Haiku

```text
You are working in the repo at C:\Users\taifalbadri\Desktop\art-trainer (Art Trainer: vanilla JS, classic scripts, no ES modules, no build step, runs from file://).

Follow the plan in docs/implementation-plans/ART_TRAINER_SCURVE_ROUNDER_PLAN.md exactly.

- Read the whole plan first and check its Facts against the code. If they do not match, stop and report.
- Change only the files the plan allows (listed under "Rules for Haiku"). No test files, no commits, no unrelated changes.
- If anything is unclear, stop and report instead of guessing.
- When done, report: every doc line you changed (or that there was none), the node --check result, the sanity-check numbers the plan asks for, and anything you could not do.
```
