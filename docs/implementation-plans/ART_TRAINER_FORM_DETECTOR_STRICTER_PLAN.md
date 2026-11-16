# Art Trainer — make the 3D form detector stricter again (Box, Triangular prism, Pyramid)

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added to the repo. Two parts: **Part A** (code, one file) can run at any time. **Part B** (two doc edits in `docs/PROJECT_OVERVIEW.md`) runs only when the owner says so, because another plan is editing that file at the same time.

## Why (user)

"My sister said she only drew one line and it ended up accepting it as a cube. I just tried a cube and it accepted it before completion. The last leniency change made it too complacent that anything might count."

## Cause (planner, measured 2026-11-15 in a throwaway script outside the repo)

I drew each form with hand wobble, separate strokes and the real matcher (`FormAttemptMatcher.analyze`), 300 drawings per row. The earlier leniency plan (`ART_TRAINER_FORM_DETECTOR_PLAN.md`) fixed real misses, but two things were left loose:

1. **The "required edges" counts are low.** The reference drawing shows all the edges (a box is 12 lines, a prism 9, a pyramid 8, nothing is hidden or dashed), but the detector accepts at Box 9 of 12, Prism 7 of 9, Pyramid 6 of 8. So a cube is accepted while three whole edges are still missing: "accepted before completion". Measured: Box with 3 random edges missing is accepted 93% of the time; Prism with 2 missing 76%.
2. **One stroke can supply every edge.** A stroke that is not nearly straight is cut into several segments, and each segment can match a different template edge. One long stroke that wanders along all the edges of a box is accepted 100% (pyramid 94%). The prompt completes the moment any analysis is accepted, and analysis runs after every stroke (minimum one stroke), so "one line" can finish a form.

A plain single straight line, a scribble, or a random polyline is not accepted (0 to 3%); that is why this is only about the two points above.

Measured, current detector → this plan (percent accepted, Box / Prism / Pyramid):

| Drawing | Box | Prism | Pyramid |
|---|---|---|---|
| every edge, each its own stroke | 100 → 100 | 100 → 100 | 98 → 98 |
| 1 edge missing | 100 → 100 | 100 → 100 | 53 → 53 |
| 2 edges missing | 100 → 0 | 76 → 0 | 0 → 0 |
| 3 edges missing | 93 → 0 | 0 → 0 | 0 → 0 |
| all edges in strokes of up to 2, 3, 4 or 5 edges each | 100 → 100 | 100 → 100 | 94–99 → 94–99 |
| ONE stroke tracing all edges | 100 → 0 | 0 → 0 | 94 → 0 |
| one stroke tracing all edges + a short stray line | 100 → 0 | 0 → 0 | 96 → 0 |

So a full, honest drawing is accepted exactly as often as before, whether drawn edge by edge or as a few connected strokes. A drawing with two or more edges missing, or one long stroke doing everything, is not.

## Decisions

1. **Required edges become: Box 11 of 12, Prism 8 of 9, Pyramid 7 of 8** (one edge may be missing or sloppy, so a single badly drawn line does not block a finished drawing). Cylinder, Cone and Sphere are not touched.
2. **One stroke may supply at most half of the required edges, rounded up** (Box 6, Prism 4, Pyramid 4). A stroke that is cut into more matching segments than that still counts, but only up to the cap; the rest of its segments are left unmatched. A legitimate connected stroke of up to five edges, or two strokes that together trace the whole form, still passes (measured above). One stroke alone can never complete a form.
3. The 23° angle limit, the length and position limits, the topology rules, the size limits, the vertex-join tolerance, `extractSegments`, the loop forms, the matcher (`form-attempt-matcher.js`), the approximation percentage and how it is computed are **not** changed. No score, threshold or gate is added for the learner; the detector's yes/no and the plain approximation number keep their meaning.
4. If the owner finds it still too loose or now too strict, the whole behaviour is the numbers in one helper (`requiredEdges`) and the cap rule. Nothing else needs to move.

## Facts (verified 2026-11-15; if any is false, stop and report)

1. `js/recognition/form-detector.js` is one file of long lines. Line 13 is `function graphStats(segs){…}`. Line 14 starts `function lineTemplateScore(template,strokes){…}` and ends with the greedy loop `for(const[cost,ti,ci]of pairs){if(usedT.has(ti)||used.has(ci))continue;usedT.add(ti);used.add(ci);matched++;totalCost+=cost;}`. Line 15 starts `const required=template.form==='Box'?9:template.form==='TriangularPrism'?7:template.form==='Pyramid'?6:Math.max(3,Math.ceil(nt.length*.75)),b=normalizeSegments(cand).bounds,`. Lines 14 and 15 are inside the same function body, so `cand`, `nt`, `nc`, `pairs`, `used`, `usedT`, `matched` and `totalCost` declared on line 14 are visible on line 15.
2. `extractSegments` puts the stroke's `id` on every segment it makes (`strokeId:st.id`), and `cand[ci]` is the segment that `nc[ci]` was normalised from (same order and length), so `cand[ci].strokeId` is the stroke a matched segment came from.
3. In the app every form stroke has an id (`formStrokeBase.id`, `js/app/13-render-and-strokes.js` ~524, `<recognitionStrokeId>:<pathIndex>`). A stroke only gets a second path index when the camera is panned mid-stroke, so an ordinary stroke has one id.
4. `lineTemplateScore` returns `required` and `matched`; nothing else in `js/` reads `required` (verified with `rg "\.required\b" js`: no matches outside the detector). `matched` is read only inside the detector.
5. `lineTemplateScore` is called for Box, TriangularPrism and Pyramid (and any unknown form name by fall-through); Cylinder, Cone and Sphere use their own score functions.

## Part A — code (only `js/recognition/form-detector.js`)

### A1. Add one helper

Insert one new line **immediately above** `function lineTemplateScore(template,strokes){` (that is, between line 13 and line 14; the file's lines start with one space, keep that):

```js
 function requiredEdges(form,edgeCount){return form==='Box'?11:form==='TriangularPrism'?8:form==='Pyramid'?7:Math.max(3,Math.ceil(edgeCount*.75));}
```

### A2. Cap the edges one stroke can supply (end of the `lineTemplateScore` line, formerly line 14, now line 15)

Replace exactly this text (it is the end of that line):

```js
for(const[cost,ti,ci]of pairs){if(usedT.has(ti)||used.has(ci))continue;usedT.add(ti);used.add(ci);matched++;totalCost+=cost;}
```

with:

```js
const perStrokeCap=Math.ceil(requiredEdges(template.form,nt.length)/2),perStroke=new Map();for(const[cost,ti,ci]of pairs){if(usedT.has(ti)||used.has(ci))continue;const sid=cand[ci].strokeId,taken=perStroke.get(sid)||0;if(taken>=perStrokeCap)continue;perStroke.set(sid,taken+1);usedT.add(ti);used.add(ci);matched++;totalCost+=cost;}
```

Meaning: pairs are still taken best first. A pair whose stroke has already supplied its share is skipped (its segment and its template edge stay free for other pairs).

### A3. Use the helper for `required` (the next line, formerly line 15, now line 16)

Replace exactly this text:

```js
const required=template.form==='Box'?9:template.form==='TriangularPrism'?7:template.form==='Pyramid'?6:Math.max(3,Math.ceil(nt.length*.75)),b=
```

with:

```js
const required=requiredEdges(template.form,nt.length),b=
```

Do not change anything else on that line.

### A4. Do NOT change

- `extractSegments`, `graphStats` (keep `tol=.12`), `normalizeSegments`, the 23° / .24 / .72 limits, `sizeOk`, the topology rules, the similarity formula, the exported object (`requiredEdges` is **not** exported).
- `loopDescriptor`, `cylinderScore`, `coneScore`, `sphereScore`, `formCompositionScore`, `analyze`.
- `js/recognition/form-attempt-matcher.js`, `form-reference.js`, `form-attempt` worker files, `js/app/*`, `css/*`, `index.html`, `config.js` (do not touch the version), any other doc or plan.

## Part B — docs (run only when the owner says; `docs/PROJECT_OVERVIEW.md` only; two small string-matched edits, no other change in that file)

### B1. Feature description (section 3, "3D forms")

Find the bullet that starts `- Detection of line forms (Box, Triangular prism, Pyramid) takes each nearly straight stroke as one edge` and, at its end, replace `(`extractSegments`, `graphStats`, `lineTemplateScore` in `js/recognition/form-detector.js`).` with:

```
A form is accepted only when nearly all its edges are matched (Box 11 of 12, Triangular prism 8 of 9, Pyramid 7 of 8), and one stroke can supply at most half of that number, so a drawing with two or more edges missing, or a single stroke on its own, is never accepted (`requiredEdges`, `extractSegments`, `graphStats`, `lineTemplateScore` in `js/recognition/form-detector.js`).
```

### B2. Hand-test map, row "3D form detection (form-detector.js)"

In that row replace `Draw it in one continuous stroke: it still completes.` with `Draw it in two or three connected strokes (each tracing several edges): it still completes. Draw all of it in one single stroke: it does not complete. Leave out two or more edges: it does not complete.` and replace `Leave out one or two edges: it can still complete (this is as before).` with `Leave out one edge: it can still complete.`

## Hand test (owner)

Prompt 3D Form, Trace on and off.

1. Box: draw all 12 edges, each its own stroke, a bit wobbly: it completes, and not before the 11th edge. Draw only the 9 edges you can see in a normal cube: it does not complete. Draw 11 of the 12: it completes. Draw all 12 as 3 or 4 connected strokes: it completes.
2. Box in ONE continuous stroke (the "one line" case): it does not complete. A single straight line, a scribble or a loop: it does not complete.
3. Triangular prism: 8 of 9 edges completes, 7 does not. Pyramid: 7 of 8 completes, 6 does not.
4. A different form (a pyramid drawn for a box): it does not complete, as before.
5. Cylinder, Cone and Sphere: nothing changed, they complete as before.
6. The approximation percentage on the card is still a plain number; it never gates anything.

## Report back

1. The `rg -n "requiredEdges|perStrokeCap" js/recognition/form-detector.js` output.
2. Every changed line in full (before and after), for A1, A2 and A3.
3. Confirmation that `rg -n "\.required\b" js` finds nothing outside `form-detector.js`.
4. Confirmation that `node -e "const FR=require('./js/recognition/form-reference.js');global.FormReference=FR;require('./js/recognition/form-detector.js');console.log('loads')"` prints `loads` (this only loads the file; it is not a test and nothing is added to the repo).
5. Whether any Fact was false.
