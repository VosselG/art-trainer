# Art Trainer — one consistent vocabulary for everything the user reads

## Goal (user)
The app names the same thing in several ways ("StraightRun", "Straight runs", "Line", "Strokes"; "Angle", "Corners",
"Corner angles"; "Square", "Squares and rectangles", "Rectangle"; "Completed" vs "Recognized"; jargon like "Motor vocabulary").
Fix the visible wording so each concept has one name across the HUD, prompt card and every statistics view.
This is a TEXT-ONLY pass. No behavior, layout, data or logic changes.

## Hard rules
1. Change only text the user can read: element text, `title`, `aria-label`, placeholder, and strings shown by JS.
2. NEVER rename internal identifiers or data: `targetType` values (`'StraightRun'`, `'Square'`, `'Corner'`, ...), category keys
   (`line`, `angle`, `shape`, `arch`, `mixed`), shape keys in stores (`Triangle`, `Square`, `Circle`), metric/mode keys
   (`'straight-runs'`, `'stroke-direction'`, `'corner-angles'`), element ids, CSS classes, function names, localStorage keys,
   and anything inside backups/telemetry. Compare against these keys in code exactly as before.
3. Do not edit code comments.
4. Out of scope, do NOT touch (they are rewritten by separate plans): `js/app/10-data-settings.js`, the Settings drawer view,
   the prompt "Options" block (`#prompt-options`, mode and profile buttons), the storage-warning text, the category chips'
   structure/order (only the single text change below), tests (none exist now).
5. Keep text length similar. The HUD, chips and prompt card are narrow; do not add long labels.

## Glossary (the target vocabulary)
| Concept | Use | Replaces |
|---|---|---|
| Straight line the user draws | **Line** (plural **Lines**) | StraightRun, Straight run(s), Straight-run, Runs |
| Two lines meeting | **Corner** (plural **Corners**). "Angle" is only the degree measurement (Angle coverage, Corner angles) | Angle as a category name |
| 2D rectangle/square | **Rectangle** (shown for the internal `Square` type) | Square, Squares and rectangles |
| Circle/ellipse | **Circle** (tooltip: Circles) | Circles and ellipses |
| 3D shape | **Form** (3D), while **Shape** means 2D only | inconsistent mixes |
| One pen-down-to-pen-up mark | **Stroke**; **Distance** = total drawn distance | Stroke distance (when it means total) |
| A prompt the user finished | **Completed** | Recognized (on the prompt card) |
| Accumulated totals | **Total** | Lifetime, Recorded, Observed |
| How much of a range is filled | **Coverage**, rows named **Size**, **Proportion**, **Rotation** | Size span fill, Proportion span fill, Rotation coverage |
| A shape's turn angle | **Rotation** | orientation, direction (for shapes) |
| Direction of drawn lines | **Direction** (only for lines, the ring) | stroke direction |
| Counted items in shape stats | **shapes** | samples, observations |

## Changes by file (before → after, visible text only)

### `js/app/04-shape-hud.js` — add a display-name helper
Add near the top, as a plain function declaration (global scope, loaded before 05-11):

    // Display names for internal shape keys (the stored key stays `Square`).
    function shapeDisplayName(name) { return name === 'Square' ? 'Rectangle' : name; }

Use it wherever a shape key is shown to the user (see 08, 09, 11 below).

### `index.html` (visible text only; leave the Options block and the chips' markup order alone)
- `#prompt-category-angle` button text `Angle` → `Corner` (keep id, `data-category="angle"`, count span).
- `#shape-hud` aria-label `Lifetime practice statistics` → `Total practice statistics`.
- Triangle tile: aria-label `Show Triangle variation statistics` → `Show Triangle statistics`.
- Square tile (id `shape-row-square`): aria-label `Show Square variation statistics` → `Show Rectangle statistics`; title `Squares and rectangles` → `Rectangles`.
- Circle tile: aria-label `Show Circle variation statistics` → `Show Circle statistics`; title `Circles and ellipses` → `Circles`.
- Strokes row aria-label `Show stroke direction statistics` → `Show line direction statistics`.
- Distance row aria-label `Lifetime stroke distance` → `Total distance`.
- `#utility-settings` aria-label `Open telemetry settings` → `Open settings`; `#utility-history` aria-label `Show historical statistics` → `Show history`.

### `js/app/05-prompt-card.js`
- `PROMPT_CATEGORY_LABELS` (line ~268): `angle:'Angle'` → `angle:'Corner'` (keys stay).
- `promptTallyRows`: the row labelled `'Angle'` → `'Corner'`.
- `promptTitleText` (line ~187): before the final `return String(target.targetType ...)` add a display map:
  `StraightRun` → `Line`, `Square` → `Rectangle`; every other type unchanged (`Corner`, `Arch`, `Triangle`, `Circle`, forms...).
- Prompt-complete text (line ~317): `'Recognized - '` → `'Completed - '`.

### `js/app/06-prompt-lifecycle.js`
- `Attempt recorded. The next lines start a fresh attempt for this prompt.` → `... The next strokes start a fresh attempt for this prompt.`
  ("lines" here means strokes; "Line" is now reserved for straight lines).
- Check the other user-visible messages in this file and in `js/app/05-prompt-card.js` for "line"/"lines" meaning strokes; change to "stroke(s)".

### `js/app/11-stats-drawer.js`
- eyebrow `Variation` → `Shape`; eyebrow `Motor vocabulary` → `Practice`; eyebrow `Recorded over time` → `Practice`;
  eyebrow `Shape combinations` → `Shape`. Leave the Settings eyebrow `Data` as is.
- titles: `Stroke directions` → `Line directions`. `Corner angles` stays. `History`, `Relationships` stay.
- shape view: `title.textContent = shapeName` → `shapeDisplayName(shapeName)`; aria `${shapeName} variation statistics` → `${shapeDisplayName(shapeName)} statistics`.
- aria-labels: `Stroke direction statistics` → `Line direction statistics`; `Historical practice statistics` → `History`;
  `Shape relationship statistics` stays; `Telemetry reset settings` → `Settings`.
- The sub-nav labels Overview / Distribution / Map stay.

### `js/app/08-stats-views.js`
- `Straight runs` → `Lines`; `Straight-run distance` → `Line distance`.
- `Lifetime corners` → `Total corners`; `Angle coverage` stays; `Corner angle distribution` stays.
- `Recorded variation samples` → `Shapes recorded`; section summaries `Recorded distribution` → `All time`, `Recorded range` → `All time`;
  section title `Observed` → `Range`.
- `Size span fill` → `Size`; `Proportion span fill` → `Proportion`; both `Rotation coverage` labels → `Rotation`.
- `Joint variation space` → `Combined coverage`.
- `Apparent size` (labels and section titles) → `Size`; `Apparent size distribution` → `Size distribution`.
- `Motor-vocabulary map` → `Map`; `Heatmap orientation mode` → `Heatmap rotation mode`.
- `Stroke direction map` (aria) → `Line direction map`; `Direction coverage` stays.
- Every `No samples yet` / `No joint variation samples yet` / `No defined samples` / `Undefined for round samples` →
  `No shapes recorded yet` / `No combined coverage yet` / `No rotation recorded yet` / `Not defined for round shapes`.
- Do not change the "Direction coverage" heading or the legend text `0° = right · 90° = down · 180° = left · 270° = up`.

### `js/app/07-stats-distributions.js`
- Same substitutions as 08 for strings that appear here: `Size span fill`, `Proportion span fill`, `Joint variation space`,
  `Joint-eligible samples`, `No samples yet`, `No defined orientation samples yet`, `No joint variation samples yet`,
  `Undefined for round samples`, `No defined samples`, `Round orientation`, `Round · orientation undefined`.
  Use the table: samples → shapes; orientation → rotation. For `Joint-eligible samples` and `Round orientation`, keep the exact
  meaning of the number; if you cannot tell what is counted, leave that one string and say so.
- Rotation-mode labels (lines ~7-11): keep the shape names (Rectangle, Square, Ellipse, Triangle, Equilateral; they describe geometry)
  and ranges, but replace `direction` / `orientation` with `rotation`, e.g. `Rectangle rotation · 0–180°`, `Square rotation · 0–90°`,
  `Ellipse rotation · 0–180°`, `Triangle rotation · 0–360°`, `Equilateral rotation · 0–120°`.
- Direction ring aria `72-bin stroke direction map` → `72-bin line direction map`. Hover text (`N runs · 5–10° · distance`):
  `run`/`runs` → `line`/`lines`.
- `Direction map unavailable in this environment` stays.

### `js/app/09-history-views.js`
- Metric labels: `Straight runs` → `Lines`; metric button `Runs` → `Lines`; `Stroke distance` → `Distance`; `Straight-run distance` → `Line distance`.
- `Recorded coverage` → `Coverage`; `Latest snapshot in range` → `Latest in range`; `Latest cumulative coverage` → `Latest total`;
  coverage row `Stroke direction` → `Line direction`; `Corner angles` stays.
- `${shape} variation` section title → `${shapeDisplayName(shape)}`; same size/proportion/rotation renames as 08
  (`Size span fill` → `Size`, `Proportion span fill` → `Proportion`, `Joint variation` → `Combined`).
- Wherever a shape key is printed (shape sections, shape selector buttons, relationship pair labels via `relationshipPairLabel`
  and `Primitive pairs` rows) wrap it with `shapeDisplayName(...)`.
- `Prompted 3D forms` → `3D forms`; `Relationship observations` → `Total relationships`; `Primitive pairs` → `Shape pairs`;
  `Lifetime observations` → `All time`; `Relation breakdown` → `Breakdown`; `Tracked shapes on canvas` → `Shapes on canvas`;
  `Local groups` → `Groups`; `No tracked shape relationships yet` → `No shape relationships yet`;
  `No tracked local shape groups on this canvas` → `No shape groups on this canvas`; `No snapshot` stays.
- Unchanged: `Prompts shown`, `Completed`, `Skipped`, `Stopped`, `2D completions`, `3D completions`, `Drawing time`, `Prompt activity`,
  `Shown per day`, `Boxes`, `Cylinders`, `Pyramids`, `Cones`, `Spheres`, `Triangular prisms`, `Timeline`, `Strokes`, `Corners`.

## Final sweep (after the edits)
Search `index.html` and `js/app/*.js` (excluding `10-data-settings.js` and comments) for these old terms in USER-VISIBLE strings
and fix any left over: `StraightRun`, `Straight run`, `Straight-run`, `Lifetime`, `Recorded`, `Observed`, `Motor`, `span fill`,
`Squares and`, `ellipses`, `variation statistics`, `snapshot`, `samples`, `orientation`, `Recognized`, `Relationship observations`.
Leave occurrences that are code, comments, ids, classes, or the out-of-scope files. Do NOT touch `10-data-settings.js` even if it
matches (it is rewritten in a later plan).

## Also create `docs/WORDING_GLOSSARY.md`
A short file (copy the glossary table above plus one line saying: "Internal keys such as `StraightRun`, `Square`, `angle` are
unchanged; this glossary governs only visible text. New UI text must use these terms."). This is the one new file.

## Rules for Haiku
Allowed files: `index.html`, `js/app/04-shape-hud.js`, `js/app/05-prompt-card.js`, `js/app/06-prompt-lifecycle.js`,
`js/app/07-stats-distributions.js`, `js/app/08-stats-views.js`, `js/app/09-history-views.js`, `js/app/11-stats-drawer.js`,
and the new `docs/WORDING_GLOSSARY.md`. No tests, no commits, no layout/CSS changes, no logic changes. If a string is not found
as written, or changing it would require editing a key/id, skip it and say which one at the end. If something is unclear, stop and report.

## Hand test (user)
1. Prompt card: a line prompt is titled `Line`; a rectangle prompt `Rectangle`; the chip reads `Corner`; finishing a prompt shows
   `Completed - Line 12`. The Completed list reads Line, Corner, Triangle, Rectangle, Circle, Arch...
2. HUD tooltips: Rectangles, Circles; the Rectangle statistics modal is titled `Rectangle`. Old counts and saved data are unchanged.
3. Line directions modal: title `Line directions`, rows `Lines` and `Line distance`; Corners modal: `Total corners`.
4. History and Relationships views: no "Straight runs", "Lifetime", "Recorded", "samples" or "snapshot" wording left.
5. Everything still opens, scrolls and counts exactly as before (this plan changes text only).
