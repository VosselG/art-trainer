# Art Trainer — 3D form detector: ellipses that overshoot (Cylinder, Cone, Sphere) and a Pyramid with one apex edge missing

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added to the repo. Part A and Part B are code in one file and can run at any time. Part C (two doc edits in `docs/PROJECT_OVERVIEW.md`) is approved by the owner and runs after Part A and Part B, because the other plan that edited that file is finished.

## Why (user)

"The 3D shape detection is weird. It works for most, but for some it is impossible. I keep getting 80% for the pyramid. The cylinder gave me 16%. The cone gave me 0%."

## Cause (planner, measured 2026-11-15 in throwaway scripts outside the repo)

I drew each form with hand wobble, separate strokes and the real matcher (`FormAttemptMatcher.analyze`), 200 to 300 drawings per row.

1. **Cylinder 16% and Cone 0%: a hand-drawn ellipse is thrown away if its two ends do not meet.** `loopDescriptor` (the function that turns one stroke into an ellipse) returns nothing when the end of the stroke is more than 25% of the stroke's size away from its start, or when the stroke is longer than 1.5 times the ellipse's perimeter. People draw an ellipse by going round and a little past the start, or round twice. Both are thrown away. A cylinder with no ellipses found scores a small number (16 to 28); a cone with no ellipse scores exactly 0. Measured, current detector:

| Ellipse drawn | Cylinder accepted | Cone accepted |
|---|---|---|
| ends meet (tidy) | 98% | 99% |
| goes round and a bit past the start (30% of a turn) | **0%** | **4%** |
| goes round twice | **0%** | **0%** |
| slightly open (10% short) | 52% | 71% |
| goes round a bit past the start, with sloppy sizes and tangent lines | **0%** | **10%** |

   Sphere uses the same function, so it has the same weakness.
2. **Pyramid stuck at 80%: that is what 6 of 8 edges look like.** The percentage is `62% × (edges matched ÷ 8) + 25% × fit + 13% × size`. 6 of 8 gives about 80%, 7 of 8 about 90%, 8 of 8 about 99%. A pyramid drawn as two overlapping triangles (the faces you can see, with no back edges) is 5 or 6 edges, so it can never get past 80% and never completes. That is the rule from the stricter-detector plan (all edges of the reference are shown, none hidden, and 7 of 8 are needed). **This plan does not change it.** The only thing that was wrong in the Pyramid rule is below.
3. **A Pyramid with exactly 7 of 8 edges is rejected when the missing edge is one of the four going up to the point.** The "is it a pyramid" shape check requires 3 triangles; leaving out an apex edge leaves only 2 faces, so the drawing is refused although 7 edges are right. Measured: 7 edges, with the missing edge chosen at random, accepted only 46% of the time (89% when a base edge was the one missing). Even a perfect 8-edge trace was refused about 5% of the time for the same kind of reason (two of the corners nearly on top of each other).

Measured, current detector → this plan (percent accepted):

| Drawing | now | this plan |
|---|---|---|
| Cylinder, ellipses go round a bit past the start | 0 | 99 |
| Cylinder, ellipses round twice | 0 | 100 |
| Cylinder, ellipses slightly open | 52 | 100 |
| Cylinder, sloppy sizes and tangent lines + overshoot | 0 | 95 |
| Cone, ellipse goes round a bit past the start | 4 | 98 |
| Cone, ellipse round twice | 0 | 99 |
| Cone, slightly open | 71 | 99 |
| Cone, sloppy + overshoot | 10 | 100 |
| Pyramid, one random edge missing (7 of 8) | 46 | 90 |
| Pyramid, all 8 edges drawn exactly on the reference | 95 | 98 to 99 |
| Pyramid, 2 edges missing (6 of 8) | 0 | 0 (unchanged, on purpose) |

Things that must stay not accepted, measured the same way, current → this plan (all unchanged or better):

| Drawing | now | this plan |
|---|---|---|
| Box / Prism / Pyramid with 2 edges missing | 0 | 0 |
| Box / Prism / Pyramid in ONE stroke through all edges | 0 | 0 |
| a single straight line, for any form | 0 | 0 |
| a Prism drawn when a Pyramid is asked | 3 | 3 |
| a Box drawn when a Pyramid is asked | 7 | 7 |
| a Box drawn when a Prism is asked | 2 | 2 |
| Cylinder / Cone / Sphere: one ellipse only | 0 | 0 |
| Cylinder / Cone / Sphere: two squares instead of ellipses | 0 | 0 |
| Cylinder / Cone / Sphere: scribbles + two lines | 0 | 0 to 1 |
| Cylinder drawn when a Cone is asked | 5 | 0 |
| Cone, Cylinder or Sphere drawn when another is asked | 0 | 0 |

## Decisions

1. **An ellipse stroke counts when it goes around** (at least 80% of a turn around its own centre, turning one way), is shaped like an ellipse (most points near the fitted outline), and its path is between 0.7 and 2.6 times the ellipse's perimeter. It no longer has to end where it started, and it may go round more than once. The size (`major`, `minor`), the centre and the angle are now taken from the stroke's extent along its two main directions, which does not change when the hand goes round twice or pauses. Everything that reads a loop (`cylinderScore`, `coneScore`, `sphereScore`) is not changed.
2. **Pyramid shape check:** "3 triangles" becomes "2 triangles, and two of them share a corner" (the point at the top). A prism has two triangles but they never share a corner, so it still does not pass as a pyramid (measured above). The count of edges needed (7 of 8), the per-stroke limit and everything else are not changed.
3. No score, threshold or gate is added for the learner. The detector's yes/no and the plain approximation number keep their meaning.
4. I tried two more changes and **left them out**: a wider angle limit for short edges (it changed almost nothing), and lowering the 7-of-8 requirement (that is the owner's earlier decision).

## Facts (verified 2026-11-15; if any is false, stop and report)

1. `js/recognition/form-detector.js` is one file of long lines, each starting with one space. Line 13 is `function graphStats(segs){…}`. Line 14 is `function requiredEdges(…){…}` and line 15 starts `function lineTemplateScore(`. Line 16 starts `const required=requiredEdges(template.form,nt.length),b=` and contains `else if(template.form==='Pyramid')topologyOk=graph.triangles>=3&&graph.degree3>=3&&graph.vertices<=8;`. Line 17 is `function loopDescriptor(st){…}` and starts `function loopDescriptor(st){const p=toPoints(st.coords||st);if(p.length<8)return null;const b=bbox(p);if(!(b.diag>8))return null;const closure=`.
2. `loopDescriptor` is called only inside this file, by `cylinderScore`, `coneScore` and `sphereScore` (`rg -n "loopDescriptor" js` shows no other file). It returns `{cx,cy,major,minor,angleDeg,bounds,strokeId}`. The callers read only those fields and `strokeId`.
3. `graphStats` is called only inside this file, from `lineTemplateScore`, and its result goes into `actual.graph`. `rg -n "\.graph\b|degree3" js` finds nothing outside the detector.
4. The file already has the `requiredEdges` helper and the per-stroke cap from the stricter-detector plan. Do not touch them.
5. `norm180`, `dist`, `bbox`, `toPoints` and the constant `DEG` exist near the top of the file (lines 2 to 7) and are in scope for the new code.

## Part A — replace `loopDescriptor` (only `js/recognition/form-detector.js`)

Replace the whole of line 17 (the line that starts ` function loopDescriptor(st){const p=toPoints(st.coords||st);`) with exactly these two lines (each starts with one space; the first is a new helper, the second is the new `loopDescriptor`):

```js
 function resampleEven(p,path,n){const out=[p[0]],step=path/n;let acc=0,next=step;for(let i=1;i<p.length;i++){const a=p[i-1],c=p[i],seg=dist(a,c);while(seg>0&&acc+seg>=next-1e-9&&out.length<=n){const t=(next-acc)/seg;out.push({x:a.x+(c.x-a.x)*t,y:a.y+(c.y-a.y)*t});next+=step;}acc+=seg;}return out;}
 function loopDescriptor(st){const p=toPoints(st.coords||st);if(p.length<8)return null;const b=bbox(p);if(!(b.diag>8))return null;let path=0;for(let i=1;i<p.length;i++)path+=dist(p[i-1],p[i]);if(!(path>0))return null;const q=resampleEven(p,path,64);if(q.length<16)return null;let mx=0,my=0;for(const r of q){mx+=r.x;my+=r.y;}mx/=q.length;my/=q.length;let xx=0,yy=0,xy=0;for(const r of q){const x=r.x-mx,y=r.y-my;xx+=x*x;yy+=y*y;xy+=x*y;}xx/=q.length;yy/=q.length;xy/=q.length;const th=.5*Math.atan2(2*xy,xx-yy),ux=Math.cos(th),uy=Math.sin(th),vx=-uy,vy=ux;let u0=Infinity,u1=-Infinity,v0=Infinity,v1=-Infinity;for(const r of p){const u=(r.x-mx)*ux+(r.y-my)*uy,v=(r.x-mx)*vx+(r.y-my)*vy;u0=Math.min(u0,u);u1=Math.max(u1,u);v0=Math.min(v0,v);v1=Math.max(v1,v);}const major0=u1-u0,minor0=v1-v0;if(!(major0>0))return null;let major=major0,minor=minor0,ang=norm180(th*DEG);if(minor>major){major=minor0;minor=major0;ang=norm180(ang+90);}if(!(minor>0))return null;const cu=(u0+u1)/2,cv=(v0+v1)/2,cx=mx+ux*cu+vx*cv,cy=my+uy*cu+vy*cv,au=major0/2,av=Math.max(1,minor0/2);let swept=0,absSum=0,prevA=null;const dev=[];for(const r of q){const u=((r.x-mx)*ux+(r.y-my)*uy-cu)/au,v=((r.x-mx)*vx+(r.y-my)*vy-cv)/av,a=Math.atan2(v,u);if(prevA!==null){let d=a-prevA;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;swept+=d;absSum+=Math.abs(d);}prevA=a;dev.push(Math.abs(Math.hypot(u,v)-1));}if(Math.abs(swept)<2*Math.PI*.8||Math.abs(swept)<absSum*.72)return null;dev.sort((x,y)=>x-y);if(dev[Math.floor(dev.length/2)]>.35)return null;const a2=major/2,bb=minor/2,perApprox=Math.PI*(3*(a2+bb)-Math.sqrt(Math.max(0,(3*a2+bb)*(a2+3*bb))));if(path<perApprox*.70||path>perApprox*2.6)return null;return{cx,cy,major,minor,angleDeg:ang,bounds:b,strokeId:st.id};}
```

Copy it exactly; do not reformat or rename anything. In words: resample the stroke evenly, find its two main directions, take its extent along them as `major` and `minor`, and require that the stroke turns around its centre for at least 0.8 of a turn without turning back much (`swept`, `absSum`), that most points sit near the fitted outline (`dev`), and that its length is 0.7 to 2.6 times the perimeter.

## Part B — Pyramid shape check (same file, three small string edits)

### B1. `graphStats` (line 13): count the triangles at each corner

Replace exactly this text:

```js
let triangles=0;for(let a=0;a<adj.length;a++)for(const b of adj[a])if(b>a)for(const c of adj[b])if(c>b&&adj[a].has(c))triangles++;
```

with:

```js
let triangles=0;const tv=new Array(adj.length).fill(0);for(let a=0;a<adj.length;a++)for(const b of adj[a])if(b>a)for(const c of adj[b])if(c>b&&adj[a].has(c)){triangles++;tv[a]++;tv[b]++;tv[c]++;}
```

### B2. `graphStats` (same line): return it

Replace exactly this text:

```js
return{vertices:verts.length,edges:edges.length,triangles,degree3};
```

with:

```js
return{vertices:verts.length,edges:edges.length,triangles,degree3,apexTriangles:tv.length?Math.max(...tv):0};
```

### B3. Pyramid rule (line 16)

Replace exactly this text:

```js
topologyOk=graph.triangles>=3&&graph.degree3>=3&&graph.vertices<=8;
```

with:

```js
topologyOk=graph.apexTriangles>=2&&graph.triangles>=2&&graph.degree3>=3&&graph.vertices<=8;
```

Do not change the Box or Prism rules on the same line.

## Do NOT change

- `lineTemplateScore` apart from B3 (keep `requiredEdges`, the per-stroke cap, the 23° / .24 / .72 limits, `sizeOk`, the similarity formula), `extractSegments`, `normalizeSegments`, `requiredEdges`, `cylinderScore`, `coneScore`, `sphereScore`, `formCompositionScore`, `analyze`, the exported object.
- `js/recognition/form-attempt-matcher.js`, `form-reference.js`, the worker files, `js/app/*`, `css/*`, `index.html`, `config.js` (do not touch the version), any other plan.
- Do not export the new helper `resampleEven`.

## Part C — docs (run after Part A and Part B; `docs/PROJECT_OVERVIEW.md` only)

In section 3, "3D forms", add this bullet right after the bullet that starts `- Detection of line forms (Box, Triangular prism, Pyramid)`:

```
- Detection of Cylinder, Cone and Sphere finds each ellipse in a single stroke. An ellipse counts if the stroke goes around its centre at least four fifths of a turn and its length is 0.7 to 2.6 times the ellipse's perimeter, so a loop that overshoots its start, or is drawn twice round, still counts; it does not have to close (`loopDescriptor` in `js/recognition/form-detector.js`). A Pyramid needs two triangles that share the apex corner, so one missing edge (7 of 8) is accepted whichever edge it is.
```

In section 8, the hand-test row "3D form detection (form-detector.js)", append at its end (before the closing ` |`): ` Draw each ellipse of a Cylinder and the base of a Cone so that the line goes a little past where it started, and once or twice round: it still completes. Draw a Pyramid with any one edge missing: it completes; with two missing: it does not.`

## Hand test (owner)

Prompt 3D Form, Trace on and off.

1. Cylinder: draw each ellipse like you normally do, going round a little past the start (or twice round), then the two side lines: it completes. The percentage should be in the 80s to 90s, not 16.
2. Cone: same for the base ellipse, then the two lines up to the point: it completes, not 0.
3. Sphere: an outer circle and an inner ellipse, drawn overshooting: it completes as before.
4. Cylinder, Cone, Sphere: draw only one ellipse, or two squares, or a scribble: it does not complete. A cylinder drawn when a cone is asked does not complete.
5. Pyramid: draw all 8 edges: it completes. Leave out any one edge, including one going up to the point: it completes. Leave out two: it does not complete, and the percentage stays about 80 (this is the same as before, on purpose).
6. Box and Prism: unchanged: 11 of 12 and 8 of 9 complete, one stroke through everything does not, a single line does not. A prism drawn when a pyramid is asked does not complete.
7. The percentage on the card is still a plain number and gates nothing.

## Report back

1. The `rg -n "resampleEven|apexTriangles|function loopDescriptor" js/recognition/form-detector.js` output.
2. Every changed line in full (before and after) for Part A, B1, B2 and B3 (line 17 is long: show it in full).
3. Confirmation that `rg -n "loopDescriptor|\.graph\b" js` finds nothing outside `form-detector.js`.
4. Confirmation that `node -e "const FR=require('./js/recognition/form-reference.js');global.FormReference=FR;const FD=require('./js/recognition/form-detector.js');const t=FR.generate('Cylinder',1);console.log(typeof FD.loopDescriptor,'loads')"` prints `function loads` (this only loads the file; it is not a test and nothing is added to the repo).
5. For Part C: the two lines of `docs/PROJECT_OVERVIEW.md` you changed or added, in full (the new section 3 bullet, and the section 8 row after the edit), and confirmation that nothing else in that file changed.
6. Whether any Fact was false.
