# Form detector investigation: handoff

Written 2026-11-16. This is a handoff of an unfinished investigation, not an implementation plan. Nothing in the repo was changed by the investigation. No fix is recommended yet.

## 1. The task

You are the investigator for the 3D form detector (`js/recognition/form-detector.js`, 43 lines, and `js/recognition/form-attempt-matcher.js`).

**Problem.** The owner draws 3D form prompts (Box, TriangularPrism, Pyramid, Cylinder, Cone, Sphere), often tracing the guide, and the detector rejects or under-scores drawings a person would call correct.

**Goal.** A detector that is:

1. lenient enough for human drawings: wobbly or bowed lines, ends that do not meet or that overshoot, sloppy ellipses, different proportions or pose, any stroke order, a line drawn as several strokes, several lines drawn as one connected stroke;
2. strict enough that every line must be present. It must NOT accept: two or more edges missing, one stroke scribbled through everything, a single line, one ellipse only, two squares, random lines, a grid, or a different form than the prompt asks for.

Decide with evidence whether one missing edge may still pass.

**What the owner wants back.** A short plain-language report: the causes ranked, whether each has a fix, the recommended change at reviewer level (which function, which rule becomes what), before/after tables for valid drawings and for must-reject drawings, the decisions the owner must make with a recommendation each, and the risks with hand tests. Then stop and wait. Only after the owner approves, write one implementation plan for Haiku in `docs/implementation-plans/` named `ART_TRAINER_FORM_DETECTOR_<TOPIC>_PLAN.md`, in the style of the existing plans (Why, Cause with measured tables, Decisions, Facts with exact find-strings each confirmed to match exactly once, Parts with exact text to replace, a "Do NOT change" list, a docs Part for `docs/PROJECT_OVERVIEW.md` sections 3 and 8, a hand-test list, a "Report back" list). Before handing a plan over, apply its edits by script to a lab copy and run the matrix on it.

## 2. Hard rules (the owner's)

- No correctness or quality feedback, no progress gating. The approximation percentage stays a plain number. The detector's yes/no only decides whether the prompt completes.
- The app runs by double-clicking `index.html`: classic scripts, no ES modules, no fetch or XHR, no server.
- Modules in `js/core`, `js/practice`, `js/stats`, `js/recognition` must not use names defined only in `js/app`. The detector must keep working in its worker and in the main-thread fallback.
- Do not change `config.js`. Do not commit. Do not add automated tests or new files to the repo.
- Do not edit the repo during the investigation. Work in the lab folder (section 3).
- Keep the detector fast: it runs 120 ms after every stroke. The current one takes 0.1 to 0.6 ms (max about 3 ms). Two-form prompts (`formCompositionScore`) call the single-form analysis up to 72 times, so a slow single analysis multiplies.
- Fields other code reads from the result and that must stay: `accepted`, `similarity`, `components` (`js/practice/prompt-similarity.js:19`), `actual.capFlattening` and `actual.poseCell` (`js/stats/form-practice-stats.js:46-47`, `js/core/telemetry-codecs.js:63`), `actual.sizeCssPx`, `actual.axisDeg`, `actual.proportion`.
- Do not spawn subagents unless the owner asks. The owner's usage quota is tight: prefer small runs (N = 40 to 60) while iterating and one full run (N = 200) at the end.

## 3. The lab

Folder: `C:\Users\taifalbadri\Desktop\art-trainer-form-detector-lab` (outside the repo; Node only; no dependencies).

| File | What it is |
|---|---|
| `base/` | untouched copies of the five repo modules (form-reference, form-detector, form-attempt-matcher, prompt-geometry, trace-reference) |
| `proto/` | the experimental detector (section 6). `proto/form-attempt-matcher.js` has a changed `placementScore` |
| `proto-detector-before-patch2.js` | the prototype detector as it was before the last patch |
| `patch1.js`, `patch2.js`, `p2_*.txt` | the patches already applied to `proto/` (history only; do not re-run) |
| `sim.js` | the human-drawing simulator: `load(dir)`, noise levels, `humanLine`, `humanEllipse`, `drawLineFigure` (styles separate, faces, chains, split, overdraw, onestroke), `drawCurveFigure` |
| `harness.js` | builds one drawing from a spec (`build`), evaluates it (`evaluate`: accepted if the detector says yes after ANY stroke, as in the app), `runCell` |
| `cells.js` | the 843 test cells: groups `valid`, `fh-scale`, `fh-copy`, `fh-pose`, `tr-width`, `tr-offset`, `tr-junk`, `reject`, `wrong` |
| `run.js` | `node run.js <dir> <N> [filterRegex]` writes `out-<dir>.json` (a filtered run overwrites the file) |
| `show.js` | `node show.js base proto` prints comparison tables |
| `exp.js` | `node exp.js <dir> <N> <cellRegex> ['<json options>' ...]` prints acceptance % and median percentage per cell; the fastest way to try something |
| `pdiag.js`, `cdiag.js`, `cyldbg.js`, `diag.js` | print why a valid drawing was rejected |
| `timing.js` | `node timing.js <dir> <N>` milliseconds per analysis |
| `loopstat.js` | measures the ellipse-or-polygon test |
| `out-base.json` | the full baseline result, 843 cells x 200 drawings |
| `out-proto.json` | stale, ignore |

To test a variant: copy `base/` to a new folder, edit the copy, run `node exp.js <folder> 40 "<regex>"`. Cell names look like `valid|Box|traced|separate|sloppy`, `reject|Pyramid|freehand|typical|2 edges missing`, `wrong|Box|traced|typical|drew Pyramid`.

Known flaw in `cells.js`: the reject cell `Sphere|...|ellipses only` is really the valid sphere. Remove it.

**Simulator limits (say these in the report).** Noise levels are assumptions, not measured from the owner's hand: neat = careful pen, typical = ordinary pen, sloppy = ordinary mouse, rough = fast and careless. Overshoots are small. Ellipses and side lines get independent placement errors, which is harsher than a real hand. There are no real stroke logs. The owner can capture one in the browser console with `copy(JSON.stringify({target: promptSession.snapshot().active, strokes: promptFormStrokes}))`; ask for a few if ground truth is needed.

## 4. Established: how the current detector behaves

Valid drawings accepted, 200 per cell, by noise (neat / typical / sloppy / rough), one stroke per line:

| Form | Traced | Freehand |
|---|---|---|
| Box | 100 / 100 / 68 / 7 | 100 / 91 / 7 / 0 |
| TriangularPrism | 100 / 100 / 77 / 13 | 100 / 98 / 18 / 1 |
| Pyramid | 98 / 99 / 65 / 9 | 97 / 95 / 32 / 1 |
| Cylinder | 100 / 99 / ~58 / ~18 | 100 / ~93 / ~43 / ~9 |
| Cone | 100 / ~96 / ~63 / ~40 | 100 / ~93 / ~59 / ~35 |
| Sphere | 100 / ~71 / ~17 / ~3 | ~99 / ~50 / ~10 / ~2 |

Other styles (traced, same noise order): Box split 98/89/39/4; Prism split 62/67/49/8; Pyramid split 51/53/26/1. Faces, chains and overdraw are a little better than separate.

Freehand, typical noise:

- Size 0.7 / 1 / 1.3 / 1.6 / 2.2 times the reference: Box 100/100/88/0/0, Prism 100/100/87/0/0, Pyramid 98/96/76/0/0, Cylinder 95/100/99/4/0, Cone 54/98/95/53/0, Sphere 81/84/55/0/0.
- Pose changed mild / medium / strong / another pose entirely: Box 100/89/38/59, Prism 99/81/30/64, Pyramid 97/86/39/63; another pose: Cylinder 20, Cone 27, Sphere 37.

Traced, typical noise, drawing offset from the guide by 4 / 8 / 16 px: Box 100/99/53, Prism 100/100/51, Pyramid 97/96/57, Cylinder 99/81/19, Cone 91/60/4, Sphere 72/57/20. Guide width and stray strokes drawn first make no difference.

Shown percentage (p10 / median / p90): Box traced neat 84/91/96, typical 63/77/89; Cylinder traced neat 67/80/89, typical 46/64/79.

**Causes, each confirmed on concrete drawings:**

1. `extractSegments` cuts a bowed stroke into pieces: a stroke is one segment only if its bow is at most 8% of its chord (`dev<=Math.max(2.5,chord*.08)`). Example: Box edge, chord 57 px, bow 5.4 px (9.4%), became 4 pieces; matched 8 of 11; percentage 74.
2. Freehand size gate in `lineTemplateScore` and the curved scorers: 0.62 to 1.42 times `template.hullSize`.
3. The fixed gates against the reference pose: angle 23 degrees, midpoint 0.24, length ratio 0.72.
4. Topology gate (`graphStats`): a Pyramid needs `degree3>=3` and apex triangles; edges drawn as two strokes break it.
5. Traced mode: `placementScore` in the matcher (tolerance 6% of the diagonal) both gates acceptance and multiplies the percentage by `exp(-error/tol)`. Median percentage Box neat 99 becomes 91, typical 97 becomes 76; Sphere 88 becomes 66.
6. Cylinder: cap-pair prefilter, side lines must be within 20 degrees of the axis, axis compared with the reference. Cone: apex gap above 0.25 of the major axis. Sphere: stacked score below 0.68.
7. One missing edge passes by design (`requiredEdges` Box 11 of 12, Prism 8 of 9, Pyramid 7 of 8): 93 to 100%. A neat traced Box completes before its last line in 100% of drawings.

The brief's guess that `retainBest` affects the shown percentage looks wrong.

**Must-reject, current detector:** 451 of 508 cells are 0%. Non-zero: 3 edges doubled and 3 missing, Box 1-4%, Prism 2%; three scribbles Box 1%, Prism 3-4%, Cone 2-3%; random lines Prism freehand 1%; Cylinder side lines shifted off the ellipse 3-5% traced, 12-19% freehand; Cone side lines off the ellipse 89-99% freehand (`coneScore` never checks that the lines touch the ellipse); wrong form: Box for Pyramid 3-4%, Box for Prism 1-3%, Prism for Pyramid 1-2%.

So the current detector is strict enough and too harsh.

## 5. Recommended next step: small fixes to the current detector

Not yet tried. Copy `base/` to `tuned/` and test each change alone, then together, always against both the valid cells and the `reject` and `wrong` cells:

1. Raise the 8% straightness limit in `extractSegments` (try 12%, 16%, 20%), and merge collinear neighbouring pieces of one stroke.
2. Widen or drop the upper size limit (1.42) in freehand; keep a lower floor.
3. Scale the 23 / 0.24 / 0.72 gates by one dial (1.0, 1.25, 1.5) and plot valid acceptance against must-reject acceptance. That is the tradeoff curve the owner asked for.
4. Traced placement: widen the tolerance (6% to 10-12%) and stop multiplying the percentage by the placement quality, or soften it. The prototype matcher's version: tolerance 12%, accept when the error is within tolerance and the size ratio is 0.62 to 1.5, quality `1-.25*(error/tol)^2` inside the tolerance.
5. Sphere: accept on plain conditions instead of the 0.68 score. On valid spheres these worked (traced sloppy 89%, up from 17%), untested against must-reject: outline roundness at least 0.65, centres within 0.3 of the outer diameter, inner width 0.5 to 1.35 of the outer, inner flatness at most 0.8 and at least 0.1 flatter than the outline (this last test is what rejects two concentric circles).
6. Cone: require each side line's base end to be near the ellipse outline (closes the 89-99% leak) and relax the 0.25 apex gap.
7. Decide the one-missing-edge question with numbers: requiring all edges stops the early completion, at the cost of some valid drawings.

A change is acceptable only if no must-reject cell rises meaningfully above its baseline value.

## 6. The prototype (a different design), and why it is not ready

`proto/form-detector.js` replaces the line-form matching with a graph: corners (`junctions`: stroke ends and bends, merged within 5% of the drawing's diagonal), an edge between two corners when at least 70% of the straight line between them has ink near it and roughly parallel (`inkCover`, `lineGraph`, all pairs of corners), then a search for the form's wireframe in that graph (`findForm`, with a per-stroke cap and a rule that one drawn line may not stand for two edges). Options are in `DEFAULTS` and can be overridden per run through `globalThis.FD_OPTS` (the JSON arguments of `exp.js`); `budget` is the number of edges allowed to be missing.

Valid line forms: about 100% at every noise level, both modes, including split strokes.

Must-reject, N = 40, typical noise, `budget` 0 (it must be near 0%):

| Case | Accepted |
|---|---|
| three scribbles (Prism, Pyramid) | 100% |
| grid of lines | 75-80% |
| random lines | 43-95% |
| Box drawn for a Prism prompt | 88-95% |
| Box or Prism drawn for a Pyramid prompt | 70-83% |
| Sphere or Cylinder drawn for a line-form prompt | up to 50% |
| Pyramid, 2 edges missing | 18-25% |
| Pyramid, 1 edge missing | 55% |
| 3 edges doubled, 3 missing | 10-13% |

With `budget` 1 every row is worse.

Not diagnosed. Likely reasons, in the order to check them:

- The graph is too dense. Any two corners with ink roughly between them become an edge, so a scribble or a grid contains almost any small wireframe as a subgraph. The search checks only connections, never geometry, so a tiny or badly distorted copy of the form anywhere in the drawing counts.
- No check that the found wireframe covers the drawing, or that its shape resembles the reference (edge directions and lengths after a fitted similarity or affine transform).
- Curved strokes (ellipses) produce corners and edges too.
- `findForm` was rewritten for speed in `patch2.js` and that rewrite was not tested alone. Compare with `proto-detector-before-patch2.js` first, to rule out a bug.

If this design is continued, it needs at least: a geometric check of the found mapping against the reference (fit a transform from the mapped corners, bound the residual and the distortion), a rule that the mapped wireframe spans most of the drawing's bounding box, and a rule that most of the ink belongs to matched edges. Timing must then be re-measured (it was up to 31 ms per analysis before the rewrite, against about 3 ms for the current detector).

Curved forms in the prototype:

- Cylinder and Cone side lines are now graph edges whose ends must touch the ellipse outlines (`outlineDist`, options `touch`, `lat`, `sideAng`, `apexGap`). This made valid acceptance worse and is not diagnosed: Cylinder traced neat/typical/sloppy/rough 100/79/16/10 (the previous version, in `proto-detector-before-patch2.js`, gave 100/98/78/28); Cone traced 100/94/56/38.
- Sphere: valid traced 100/100/89/49, freehand 100/91/67/37. Not run against must-reject.
- `hasCorners` tells a hand-drawn ellipse from a closed polygon (so two squares or a box's faces are not taken for cylinder caps): turning angle at the third sharpest place at least 40 degrees and at least 5 times the median turning. Measured: wrongly flags ellipses neat 0.1-0.5%, typical 0.2-1.8%, sloppy 1-2.3%, rough 1.4-5.2%; catches Box faces 99-100%, Prism faces, squares and triangles 100%, Pyramid base faces only 51-56% (a very thin parallelogram looks like a flat ellipse). This piece is sound and can be reused with the current detector.

## 7. Decisions the owner will have to make (collect evidence for each)

1. May one missing edge pass? (Today yes, and a neat Box completes before its last line.)
2. Should a Pyramid or Box with only its visible edges be accepted?
3. How far from the guide may a traced drawing sit?
4. In freehand, should a different size or pose than the reference be accepted?
5. A cylinder's bottom drawn as a front arc only: both detectors need two full ellipses.
6. Side lines that do not touch the ellipse: reject or accept?

## 8. Hand tests that would catch regressions

The row "3D form detection (form-detector.js)" in `docs/PROJECT_OVERVIEW.md` section 8, plus: a scribble, a grid, a single line, one ellipse, two squares and a different form must not complete any prompt; a box drawn large or small in freehand; a traced form drawn a few pixels off the guide; lines with a clear bow; each line drawn as two strokes.
