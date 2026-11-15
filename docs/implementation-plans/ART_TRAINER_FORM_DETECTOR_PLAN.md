# Art Trainer — make the 3D form detector forgive hand-drawn, separately drawn edges

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added to the repo. Only `js/recognition/form-detector.js` changes, plus two doc edits.

## Why (user)

The 3D form detector is "pretty bad, especially when I have to draw each segment separately". A box, prism or pyramid drawn edge by edge is almost never recognised, even when it looks right.

## Cause (planner, measured)

I rebuilt the detector's input in a throwaway script (outside the repo): for each template I drew every edge as its own stroke with a human-sized wobble (end points off by a few pixels, a slight bow, a little overshoot, 0.5–1.2 px of hand noise), ran `FormAttemptMatcher.analyze`, and counted acceptances over 60 templates per row. Two defects explain it.

1. **A straight stroke is chopped into pieces.** `extractSegments` simplifies each stroke with a tolerance of 1.8% of that stroke's own size. For a 30 px edge that is half a pixel, so ordinary hand wobble splits one straight edge into several tiny segments pointing in random directions. Then the edge matches nothing (the matcher wants one segment per edge, within 23°). Typical Box: 1 to 3 of the needed 9 edges matched.
2. **Edges that nearly meet are not seen as meeting.** `graphStats` joins two end points only if they are within 4.5% of the drawing's diagonal (about 6 px). Separately drawn edges leave bigger gaps, so the prism and the pyramid fail their "triangles" and "three lines meet" checks even when every edge matched (the failure list shows `topo` on almost every prism and pyramid row).

A third, smaller weakness: edges are matched in template order, each taking the first good stroke, so an early edge can steal a stroke that fits a later edge better.

Measured acceptance (percent of 60 hand-drawn separate-edge drawings accepted), current detector vs this plan:

| Form | Neat hand | Typical hand | Sloppy hand |
|---|---|---|---|
| Box | 60 → 100 | 0 → 100 | 0 → 98 |
| Triangular prism | 20 → 100 | 0 → 100 | 0 → 87 |
| Pyramid | 8 → 100 | 0 → 98 | 0 → 47 |
| Cylinder (ellipses + 2 side lines) | 80 → 93 | 17 → 90 | 0 → 65 |
| Cone | 85 → 93 | 35 → 85 | 8 → 55 |

Sphere is unaffected (already accepted).

Wrong-form check (drawing a different form with *perfect* lines): current detector accepts a prism target when a pyramid is drawn 11% of the time, this plan 13%; box-from-pyramid, box-from-prism and the others stay at 0–6%. So it does not become noticeably easier to fool. A drawing missing one edge is still accepted (the old rule already allowed missing edges: Box needs 9 of 12, prism 7 of 9, pyramid 6 of 8).

## Decisions

1. Only the three defects above are fixed. The "required edges" counts, the 23° angle limit, the length and position limits, the topology rules, the size limits, the loop forms' scoring, the matcher (`form-attempt-matcher.js`), the placement check when tracing, the workers and the prompt flow stay exactly as they are.
2. No percentage or threshold is added for the learner. The detector's yes/no and the plain approximation number keep their meaning. Nothing is shown or gated differently.

## Facts (verified 2026-11-14; if any is false, stop and report)

1. `js/recognition/form-detector.js` is one file of long lines. Line 8 is `function extractSegments(strokes){…}`; line 13 is `function graphStats(segs){…}` and contains `tol=.045;`; line 14 is `function lineTemplateScore(template,strokes){…}` and contains the matching loop (text below).
2. `extractSegments` is used by `lineTemplateScore`, `cylinderScore` and `coneScore` (for their side lines) and exported. `graphStats` is used only by `lineTemplateScore`.
3. Helpers `toPoints`, `bbox`, `rdp`, `pointLineDist`, `dist`, `norm180`, `adiff`, `segmentMid` exist above these lines.
4. Stroke points arrive as raw screen-pixel coordinates (`coords` flat `[x,y,…]`).

## Changes (only `js/recognition/form-detector.js`)

### 1. `extractSegments` (line 8)

Replace the whole function with:

```js
 function extractSegments(strokes){const out=[];for(const st of strokes||[]){const p=toPoints(st.coords||st);if(p.length<2)continue;const b=bbox(p);if(!(b.diag>1e-6))continue;const a0=p[0],z=p[p.length-1],chord=dist(a0,z);let dev=0;for(const pt of p)dev=Math.max(dev,pointLineDist(pt,a0,z));const q=(chord>=b.diag*.8&&dev<=Math.max(2.5,chord*.08))?[a0,z]:rdp(p,Math.max(2.5,b.diag*.045));for(let i=1;i<q.length;i++){const a=q[i-1],c=q[i],len=dist(a,c);if(len>=Math.max(2,b.diag*.06))out.push({a,c,len,angleDeg:norm180(Math.atan2(c.y-a.y,c.x-a.x)*DEG),strokeId:st.id});}}return out;}
```

Meaning: a stroke that is nearly straight (its end-to-end chord is at least 80% of its size, and no point strays more than the larger of 2.5 px and 8% of the chord) is **one** segment from its first point to its last. Any other stroke (a corner shape, a loop, a wiggle) is simplified with a looser tolerance, the larger of 2.5 px and 4.5% of the stroke's size (was 1.8%). The minimum-length rule is unchanged.

### 2. `graphStats` (line 13)

Change `tol=.045;` to `tol=.12;` and nothing else on that line.

### 3. Matching in `lineTemplateScore` (line 14)

Replace exactly this text (it is one stretch of the line, from `let matched=0` up to and including the closing `}}` of the loop, just before `const required=`):

```js
let matched=0,totalCost=0;const used=new Set();for(const t of nt){let best=-1,bestCost=Infinity;const tm=segmentMid(t);for(let i=0;i<nc.length;i++){if(used.has(i))continue;const c=nc[i],da=adiff(t.angleDeg,c.angleDeg);if(da>23)continue;const cm=segmentMid(c),dm=Math.hypot(tm.x-cm.x,tm.y-cm.y),lr=Math.abs(Math.log(Math.max(.01,c.len)/Math.max(.01,t.len))),cost=da/23+dm/.24+lr/.72;if(dm<=.24&&lr<=.72&&cost<bestCost){best=i;bestCost=cost;}}if(best>=0){used.add(best);matched++;totalCost+=bestCost;}}
```

with:

```js
let matched=0,totalCost=0;const used=new Set(),usedT=new Set(),pairs=[];nt.forEach((t,ti)=>{const tm=segmentMid(t);nc.forEach((c,ci)=>{const da=adiff(t.angleDeg,c.angleDeg);if(da>23)return;const cm=segmentMid(c),dm=Math.hypot(tm.x-cm.x,tm.y-cm.y),lr=Math.abs(Math.log(Math.max(.01,c.len)/Math.max(.01,t.len)));if(dm>.24||lr>.72)return;pairs.push([da/23+dm/.24+lr/.72,ti,ci]);});});pairs.sort((x,y)=>x[0]-y[0]);for(const[cost,ti,ci]of pairs){if(usedT.has(ti)||used.has(ci))continue;usedT.add(ti);used.add(ci);matched++;totalCost+=cost;}
```

Meaning: the same angle, position and length limits and the same cost; but now the best-fitting (edge, stroke) pairs are taken first, instead of walking the template edges in order. Everything after (`required`, `sizeOk`, `topologyOk`, `similarity`) is untouched.

### 4. Docs

- `docs/PROJECT_OVERVIEW.md`, section "### 3D forms": add one bullet after the first one: `- Detection of line forms (Box, Triangular prism, Pyramid) takes each nearly straight stroke as one edge, joins edge ends that are close but not touching, and matches the drawn edges to the form's edges best fit first, so edges drawn one at a time are recognised even when slightly wobbly (`extractSegments`, `graphStats`, `lineTemplateScore` in `js/recognition/form-detector.js`).`
- `docs/PROJECT_OVERVIEW.md`, section 8 hand-test map: add a row `| 3D form detection (form-detector.js) | for Box, Triangular prism, Pyramid, Cylinder and Cone: draw every edge as its own stroke, a bit wobbly, ends not exactly touching: it completes. Draw it in one continuous stroke: it still completes. Draw a different form (for example a pyramid for a box): it does not complete. Leave out one or two edges: it can still complete (this is as before). Trace on and off. |`.
- `docs/DESIGN_LANGUAGE.md` is not affected.

## Do NOT change

Any other file or function: `lineTemplateScore`'s required counts, angle/midpoint/length limits, `sizeOk` and `topologyOk`; `loopDescriptor`; `cylinderScore`; `coneScore`; `sphereScore`; `form-attempt-matcher.js`; `form-reference.js`; `form-detector.worker.js`; the prompt flow; the CSS. No new files, no tests, no commits.

## Rules for Haiku

Allowed files: `js/recognition/form-detector.js` and `docs/PROJECT_OVERVIEW.md`. Check the Facts first and stop and report if one is wrong, or if the "replace exactly this text" in change 3 is not found as written (do not guess a different match). Edit with exact string replacement, not by retyping the file. Run `node --check js/recognition/form-detector.js`. Then run a quick load check in a one-off command (not saved anywhere): `node -e "const D=require('./js/recognition/form-detector.js');console.log(Object.keys(D).length)"` and report the number it prints. Report every doc line you changed.

## Hand test (user)

1. Choose 3D Form and start practice. For Box, Triangular prism and Pyramid: draw every edge as its own separate stroke, a little wobbly, with the ends only near each other. It completes (the percentage rises to the accepted level). Do the same with trace on and off.
2. Cylinder and Cone: draw the ellipse(s) and the side lines as separate strokes. They complete far more often than before.
3. Draw the whole box in a few long continuous strokes: it still completes.
4. Draw a clearly different form (a pyramid for a box prompt, a flat square for a prism): it does not complete.
5. Sphere, 2D prompts and everything else behave as before.

If it still misses a particular style (for example very sloppy pyramids at about 47%, or very loose cones), tell the planner what you drew. The numbers to tune next are the pyramid and prism edge counts and the cone's apex distance, but only on evidence.

## Prompt for Haiku

```text
You are working in the repo at C:\Users\taifalbadri\Desktop\art-trainer (Art Trainer: vanilla JS, classic scripts, no ES modules, no build step, runs from file://).

Follow the plan in docs/implementation-plans/ART_TRAINER_FORM_DETECTOR_PLAN.md exactly.

- Read the whole plan first and check its Facts against the code. If they do not match, stop and report.
- Change only the files the plan allows (listed under "Rules for Haiku"). Use exact string replacement for the edits in js/recognition/form-detector.js. No test files, no commits, no unrelated changes.
- If anything is unclear, or a text to replace is not found exactly as written, stop and report instead of guessing.
- When done, report: every doc line you changed, the node --check result, the load-check number the plan asks for, and anything you could not do.
```
