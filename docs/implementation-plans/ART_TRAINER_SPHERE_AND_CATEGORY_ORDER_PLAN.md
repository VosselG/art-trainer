# Art Trainer — fix the sphere prompt drawing, and reorder the category buttons

Two small independent jobs.

## Job 1 — Category buttons order: Line, Angle, Arch, Shape, Mixed

Currently (index.html lines ~70-74) the buttons are Line, Shape, Angle, Arch, Mixed.
Move the `<button id="prompt-category-shape" ...>` element so the order in the markup becomes:
Line, Angle, Arch, Shape, Mixed. Move the whole element unchanged (id, classes, data-category, aria-pressed, count span).

The JS finds the buttons by id (`prompt-category-${category}`), so no JS change is needed, and `PromptSession.CATEGORIES`
(used for validation/telemetry) must stay as it is. Check `css/style.css` near the `.prompt-category-chip` rules (~line 1392)
and the category selector container for any `nth-child`/`first-child`/`last-child` rule that assumes a particular button is
in a particular position; if there is one, report it instead of changing it.
Only edit `index.html` for this job.

## Job 2 — The Sphere prompt looks wrong (a ring floating inside a circle)

### What the user sees
The 3D "Sphere" prompt reference is drawn as an outer circle plus a tilted ellipse that floats inside it without touching the
outline. That looks like a donut or an eye, not a sphere. A sphere's contour (equator) ellipse should be as wide as the sphere,
so its two far ends touch the outer circle, like a line of latitude/the "wrap-around" ellipse.

### Cause (`js/recognition/form-reference.js`, `sphereTemplate` ~line 22, and the `Sphere` branch of `generate` ~line 27)
The inner ellipse's major axis is `diameter * contourMajorRatio` with `contourMajorRatio` defaulting to `.76` and generated at
random in `.72-.80`, so it is always noticeably smaller than the circle.

### Fix
Make the contour ellipse's major axis equal the circle's diameter:
1. In `sphereTemplate`, change the default `contourMajorRatio=params.contourMajorRatio||.76` to `||1`.
2. In `generate`, in the `form==='Sphere'` branch, change `contourMajorRatio:rnd(r,.72,.8)` to `contourMajorRatio:1`.
   Careful: this removes one `rnd(r, ...)` call from that branch; that is fine, but keep the other `rnd` calls and their order
   unchanged (diameter, contourRatio, angleDeg) so the remaining values for a given seed stay the same.
3. Do not change `contourRatio` (the flatness, `.34-.58`), the angle range, the circle diameter, or anything else.

Why this is safe: everything that draws the sphere reads the template's `outerDiameter`, `contourMajor`, `contourMinor`,
`contourAngleDeg` (`renderBody`, `templateStrokes`, `PromptGeometry.templateContours`) and the scorer in
`js/recognition/form-detector.js` (`sphereScore`) compares the user's drawing against `template.contourMajor / template.outerDiameter`,
so it automatically expects the new ratio. Do not edit the detector, matcher, or `prompt-geometry.js`.

If after the change `template.contourMajor === template.outerDiameter` you may see the ellipse touch the circle at two points
(that is intended).

Optional report item (don't change anything): tell me whether any other place hard-codes the old `.76`/`.72`/`.8` ratio
(grep for `contourMajor` and `.76`), e.g. tests or saved-data validation. Tests are known broken and will be fixed by the user later,
so do not edit them.

## Rules
Only `index.html` (Job 1) and `js/recognition/form-reference.js` (Job 2). No tests, no commits, no unrelated changes.
If the code does not match this description, stop and report instead of guessing.

## Hand test (user)
1. The five buttons read Line, Angle, Arch, Shape, Mixed (left to right); each still selects its category, counts show, and the
   selected state still highlights correctly. Reload: same.
2. Start 3D / Mixed practice until a Sphere prompt shows: the tilted ellipse now spans edge to edge, touching the outer circle at
   both ends, like a sphere with a wrap-around line.
3. Drawing a circle plus an ellipse like that is accepted as a sphere (the same accept behaviour as before).
