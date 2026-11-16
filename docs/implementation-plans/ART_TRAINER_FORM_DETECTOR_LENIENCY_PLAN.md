# Art Trainer — Form detector: leniency plan

Plan for Haiku. Change only the files named. Do not commit. Do not change `config.js`.

## Why
The 3D form detector rejects too many hand-drawn forms (bowed lines, lines split in two strokes, a different size, a guide drawn 16 px off, loose ellipses). A lab study (simulated drawings, outside the repo) found the causes and a set of small changes. At 200 drawings per case they raise acceptance of valid drawings a lot and leave must-reject drawings (scribble, grid, single line, one ellipse, two squares, wrong form, two or more missing edges) at about the same level. The owner approved all of it.

## Cause (what each change fixes)
| Cause | Change |
|---|---|
| A bowed line (more than 8% off straight) is cut into pieces and no longer matches one edge | Edit 1 |
| Length gate too tight for sloppy lines | Edit 2 |
| Freehand size gate rejects a form drawn above 1.4 times the guide | Edits 3, 5b, 6a, 7a |
| An edge drawn as two strokes does not match one edge | Edit 4a |
| Cylinder cap pairs too strict | Edit 5a |
| Cone apex and score too strict; side lines floating away from the ellipse pass (89–99% in freehand) | Edits 6b, 6c |
| Sphere score and roundness too strict | Edit 7b |
| Traced placement gate is 6% of the diagonal and the shown percentage is multiplied by an exponential | Edits 8a, 8b |

Lab results (acceptance %, before → after, valid drawings, typical / sloppy):
| Form | Traced | Freehand |
|---|---|---|
| Box, Prism, Pyramid | 93→98 / 68→90 | 87→95 / 24→55 |
| Cylinder | 99→100 / 58→83 | 93→98 / 43→68 |
| Cone (with the touch rule, as in this plan) | 97→98 / 66→66 | 94→95 / 67→55 (single-stroke V cones drop most; the rule trades sloppy cones for closing the leak; without Edit 6c: 66→94 and 67→81) |
| Sphere | 71→98 / 17→59 | 50→81 / 9→28 |

Freehand scale 0.7–2.2 times: 55→98. Traced offset 4–16 px: 70→97. Must-reject groups stay within about 1 point (line forms 5.5→5.8, mostly the allowed one-missing-edge cells); small known rises: Sphere "two concentric circles" 0→8–9%, Cylinder "side lines off the ellipse" traced typical 5→19%, Cone scribble3 3→7%, Pyramid 2 edges missing 0→4%.

## Decisions (made by the owner)
1. One missing edge may still pass (unchanged).
2. Pyramid or Box with only visible edges: unchanged.
3. Traced drawing may sit up to 12% of the diagonal from the guide.
4. Freehand size 0.4 to 2.6 times the guide is accepted. Pose limits are not loosened (the angle gate stays 23 degrees, the midpoint gate .24).
5. A cylinder's bottom as a front arc only: not changed.
6. Cone side lines that do not touch the ellipse are rejected (Edit 6c).

## Files
- `js/recognition/form-detector.js`
- `js/recognition/form-attempt-matcher.js`
- `docs/PROJECT_OVERVIEW.md`

## Facts
- The "Find" text of every edit below was checked to occur exactly once in its file. Each is one line of a long minified-style line; match it as a plain substring. If a Find does not match exactly once, stop and report.
- `adiff`, `norm180`, `DEG`, `dist` already exist in `form-detector.js` and are used by the new code.
- Do not add options, variables or settings: every value is typed in place, as in the surrounding code.
- Keep every field the result already carries (`accepted`, `similarity`, `components`, `actual.*`).

## Part A — js/recognition/form-detector.js
Make these replacements, each by exact substring.

### Edit 1
Straightness limit in extractSegments: 8% of the chord becomes 16%.

Find:
```js
dev<=Math.max(2.5,chord*.08)
```
Replace with:
```js
dev<=Math.max(2.5,chord*.16)
```

### Edit 2
Length-ratio gate in lineTemplateScore: .72 becomes 1.08 (the angle gate 23 and the midpoint gate .24 stay). The cost sum keeps .72.

Find:
```js
if(dm>.24||lr>.72)return;
```
Replace with:
```js
if(dm>.24||lr>1.08)return;
```

### Edit 3
Size gate of the line forms (Box, Prism, Pyramid): .62 to 1.42 becomes .4 to 2.6.

Find:
```js
b.diag>=template.hullSize*.62&&b.diag<=template.hullSize*1.42;
```
Replace with:
```js
b.diag>=template.hullSize*.4&&b.diag<=template.hullSize*2.6;
```

### Edit 4a
New function mergeSegs placed directly before lineTemplateScore.

Find:
```js
function lineTemplateScore(template,strokes){const cand=extractSegments(strokes),
```
Replace with:
```js
function mergeSegs(segs){const added=[];for(let i=0;i<segs.length;i++)for(let j=i+1;j<segs.length;j++){const a=segs[i],b=segs[j];if(adiff(a.angleDeg,b.angleDeg)>10)continue;const ends=[[a.a,b.a,a.c,b.c],[a.a,b.c,a.c,b.a],[a.c,b.a,a.a,b.c],[a.c,b.c,a.a,b.a]];let best=null;for(const[p,q,fa,fb]of ends){const g=Math.hypot(p.x-q.x,p.y-q.y);if(!best||g<best.g)best={g,fa,fb};}if(best.g>.15*(a.len+b.len))continue;const len=Math.hypot(best.fa.x-best.fb.x,best.fa.y-best.fb.y);if(len<.88*(a.len+b.len))continue;const ang=norm180(Math.atan2(best.fb.y-best.fa.y,best.fb.x-best.fa.x)*DEG);if(adiff(ang,a.angleDeg)>10||adiff(ang,b.angleDeg)>10)continue;added.push({...a,a:best.fa,c:best.fb,len,angleDeg:ang});}return segs.concat(added);}
function lineTemplateScore(template,strokes){const cand=mergeSegs(extractSegments(strokes)),
```

### Edit 5a
Cylinder cap pairs: similarity 1.55 becomes 1.8, flattening 1.75 becomes 2.1.

Find:
```js
if(sim>1.55||flatten>1.75||
```
Replace with:
```js
if(sim>1.8||flatten>2.1||
```

### Edit 5b
Cylinder size gate: .62 to 1.42 becomes .4 to 2.6.

Find:
```js
size>=template.hullSize*.62&&size<=template.hullSize*1.42,similarity
```
Replace with:
```js
size>=template.hullSize*.4&&size<=template.hullSize*2.6,similarity
```

### Edit 6a
Cone size gate: .60 to 1.45 becomes .4 to 2.6.

Find:
```js
size>=template.hullSize*.60&&size<=template.hullSize*1.45,completeSimilarity
```
Replace with:
```js
size>=template.hullSize*.4&&size<=template.hullSize*2.6,completeSimilarity
```

### Edit 6b
Cone acceptance: score .63 becomes .55, apex gap .25 becomes .40 of the base major length.

Find:
```js
best.score>=.63&&best.apexDist<=best.base.major*.25&&sizeOk
```
Replace with:
```js
best.score>=.55&&best.apexDist<=best.base.major*.4&&sizeOk
```

### Edit 6c
Cone touch rule: the base end of each side line must lie within .30 of the base major length from the ellipse outline.

Find:
```js
if(height<base.major*.65)continue;
```
Replace with:
```js
if(height<base.major*.65)continue;const far=l=>dist(l.a,apex)>dist(l.c,apex)?l.a:l.c,th=base.angleDeg/DEG,ct=Math.cos(th),st=Math.sin(th),od=p=>{let m=Infinity;for(let k=0;k<48;k++){const t=k*Math.PI/24,u=base.major/2*Math.cos(t),v=base.minor/2*Math.sin(t);m=Math.min(m,Math.hypot(base.cx+u*ct-v*st-p.x,base.cy+u*st+v*ct-p.y));}return m/base.major;};if(od(far(l1))>.3||od(far(l2))>.3)continue;
```

### Edit 7a
Sphere size gate: .65 to 1.38 becomes .4 to 2.6.

Find:
```js
size>=template.hullSize*.65&&size<=template.hullSize*1.38,completeSimilarity
```
Replace with:
```js
size>=template.hullSize*.4&&size<=template.hullSize*2.6,completeSimilarity
```

### Edit 7b
Sphere acceptance: score .68 becomes .58, outline roundness .78 becomes .70.

Find:
```js
best.score>=.68&&sizeOk&&best.outer.minor/best.outer.major>=.78
```
Replace with:
```js
best.score>=.58&&sizeOk&&best.outer.minor/best.outer.major>=.7
```

## Part B — js/recognition/form-attempt-matcher.js
Inside `placementScore`.

### Edit 8a
placementScore tolerance: 6% of the diagonal becomes 12%.

Find:
```js
tolerance=Math.max(4,.06*diagonal);
```
Replace with:
```js
tolerance=Math.max(4,.12*diagonal);
```

### Edit 8b
placementScore quality: the exponential multiplier becomes a gentle one (at most 25% off, reached at the tolerance).

Find:
```js
quality:Math.exp(-error/Math.max(1,tolerance))
```
Replace with:
```js
quality:1-.25*Math.min(1,error/Math.max(1,tolerance))**2
```

## Part C — docs/PROJECT_OVERVIEW.md
1. In section 3 ("3D forms"), directly after the bullet that starts "Settings → Reset data → **3D Form Practice statistics**", add this bullet:

   - Leniency (lab-tuned): a line is still one straight edge up to 16% bow; nearly collinear neighbouring pieces are also offered as one longer edge, so an edge drawn as two strokes matches; the length gate is 1.5 times looser (the angle and midpoint gates are unchanged); a form is accepted from 0.4 to 2.6 times the guide size; a traced drawing may sit up to 12% of its diagonal from the guide, and the shown percentage is lowered by at most 25% for distance, not exponentially. Cylinder, Sphere and Cone have looser ellipse and score limits, and a Cone's side lines must end near its base ellipse (`coneScore` in `js/recognition/form-detector.js`).

2. In section 8, in the "3D form detection" row, directly before the final ` |` of the row (after "with two missing: it does not."), add: " Must not complete: a scribble, a grid, a single line, one ellipse, two squares, a wrong form. Draw a box about twice the guide size in freehand: it completes. Trace a form 10 to 16 px off the guide: it completes. Draw lines with a clear bow: they count. Draw each line as two strokes: it completes. A cone whose side lines float beside the ellipse does not complete; a cone V in one stroke ending at the ellipse does."

Do not change section numbers or any other text.

## Do NOT change
- Any other function, file, setting or storage key. `config.js` and its version.
- The angle gate (23 degrees) and the midpoint gate (.24) in `lineTemplateScore`, the topology tests, `requiredEdges`, `loopDescriptor`, `form-reference.js`.
- The 3D form hand tests' meaning: one missing edge still passes by design.
- No new tests, no new files.

## Hand test (owner)
1. 3D form detection row of `docs/PROJECT_OVERVIEW.md` section 8 (updated by Part C).
2. Each of these must not complete: a scribble, a grid, a single line, one ellipse, two squares, a Box drawn for a Pyramid.
3. Each of the six forms, traced and freehand, drawn a bit sloppy.
4. A box drawn large or small in freehand; a traced form 10–16 px off the guide.
5. Lines with a clear bow; each line as two strokes.
6. Cone: V in one stroke; side lines beside the ellipse (must not complete).
7. Drawing still feels instant (no lag on the last stroke of a form).

## Report back
1. For each edit, whether the Find matched exactly once.
2. Any edit that could not be applied.
3. The diff size (lines changed) per file.
4. Anything you noticed that you did not change.
