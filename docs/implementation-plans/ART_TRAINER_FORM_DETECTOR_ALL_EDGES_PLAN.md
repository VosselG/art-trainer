# Art Trainer — Form detector: require every edge

Plan for Haiku. Change only the files named. Do not commit. Do not change `config.js`. Run this after `ART_TRAINER_FORM_DETECTOR_LENIENCY_PLAN.md` (already applied).

## Why
Today a Box, Triangular prism or Pyramid is accepted with one edge missing (11 of 12, 8 of 9, 7 of 8). The owner wants every edge required. The owner may later want the one-missing-edge rule back, so this plan is one small change in one place, with a "Go back" section.

## Cause
`requiredEdges` in `js/recognition/form-detector.js` returns 11 for Box, 8 for Prism and 7 for Pyramid. Nothing else decides how many edges are needed. Cylinder, Cone and Sphere do not use this function for their own rules (their "edge count" is not used, they need both ellipses and the side lines), so they are not affected.

## Lab result (simulated drawings, 100 per case, line forms only; before → after)
| Drawings | Before | After |
|---|---|---|
| Must-reject (all line-form reject cases, including one edge missing) | 5.7% accepted | 0.0% |
| Valid, traced, neat / typical / sloppy / rough | 97 / 98 / 91 / 65 | 91 / 92 / 81 / 42 |
| Valid, freehand, neat / typical / sloppy / rough | 98 / 94 / 52 / 17 | 92 / 73 / 21 / 4 |

(Before = after the leniency plan.) The price is real: complete drawings with one edge too crooked, too short or too far from its place now fail, mostly in freehand. A form with a missing edge no longer completes.

## Files
- `js/recognition/form-detector.js`
- `docs/PROJECT_OVERVIEW.md`

## Facts
- Each Find below was checked to occur exactly once in its file. Match as a plain substring. If one does not match exactly once, stop and report.
- The per-stroke cap in `lineTemplateScore` is `Math.ceil(requiredEdges(...)/2)`, so it follows automatically (Box 6, Prism 5, Pyramid 4). Do not touch it.

## Part A — js/recognition/form-detector.js
Find:
```js
return form==='Box'?11:form==='TriangularPrism'?8:form==='Pyramid'?7:
```
Replace with:
```js
return form==='Box'?12:form==='TriangularPrism'?9:form==='Pyramid'?8:
```

## Part B — docs/PROJECT_OVERVIEW.md
Five exact replacements.

1. Section 3 ("3D forms"):
   Find: `A form is accepted only when nearly all its edges are matched (Box 11 of 12, Triangular prism 8 of 9, Pyramid 7 of 8)`
   Replace with: `A form is accepted only when every edge is matched (Box 12 of 12, Triangular prism 9 of 9, Pyramid 8 of 8)`
2. Section 3, same paragraph (Pyramid sentence):
   Find: `so one missing edge (7 of 8) is accepted whichever edge it is`
   Replace with: `and all 8 of its edges must be matched`
3. Section 8, "3D form detection" row:
   Find: `Leave out one edge: it can still complete.`
   Replace with: `Leave out one edge: it does not complete.`
4. Section 8, same row:
   Find: `Draw a Pyramid with any one edge missing: it completes; with two missing: it does not.`
   Replace with: `Draw a Pyramid with any one edge missing: it does not complete.`
5. Section 3, same paragraph as 1: the text `so a drawing with two or more edges missing, or a single stroke on its own, is never accepted` stays unchanged (it is still true). Do not edit it.

Then read the whole "3D forms" part of section 3 once and report any sentence that still says one missing edge is accepted. Do not fix it; report it.

## Do NOT change
- Anything else in `form-detector.js` (not the gates, not `mergeSegs`, not the Cylinder, Cone or Sphere rules).
- `form-attempt-matcher.js`, `config.js`, any other file. No new tests or files.

## Hand test (owner)
1. For Box, Prism and Pyramid: draw every edge, a bit sloppy, traced and freehand: it completes. Leave out one edge: it does not complete. Leave out two: it does not.
2. A scribble, a grid, a single line, one ellipse, two squares, a wrong form: none complete.
3. Cylinder, Cone and Sphere behave as after the leniency plan.
4. Note how often a complete freehand drawing is refused; tell the planner if it feels too strict.

## Go back (if the owner wants one missing edge to pass again)
Reverse Part A (`12`→`11`, `9`→`8`, `8`→`7`) and the four doc replacements in Part B (swap the Find and Replace texts). Nothing else changed.

## Report back
1. Whether each Find matched exactly once.
2. Any sentence in the overview that still says one missing edge is accepted.
3. Diff size per file.
4. Anything you noticed that you did not change.
