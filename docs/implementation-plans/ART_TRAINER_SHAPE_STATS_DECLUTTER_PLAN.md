# Art Trainer — shape stats drawer: less clutter, plainer words

## Why (user)
The shape stats (Triangle / Rectangle / Circle drawer) feels cluttered, wordy and confusing. Cause, from the code:
- **Overview** shows the same three things twice (a "Coverage" block and a "Range" block both list Size / Proportion / Rotation),
  uses jargon ("bins", "cells", "defined / undefined", "Combined coverage"), has an "All time" tag twice and a long footnote.
- **Distribution** headers repeat the range and say "N defined · M undefined".
- **Map** shows "rows × columns" numbers and "Round · rotation undefined" with no explanation of what a square means.
- Empty states use four different phrases.

Fix: ONE short Overview list (label, percent, small meter, range), plain words, detail moved into hover text, no footnotes.
Keep the three tabs (Overview, Distribution, Map), the histograms, the heatmap and all numbers' meaning. No data/storage change.

## Changes

### 1. `js/app/07-stats-distributions.js`
- `appendCoverageRow(container, labelText, valueText, fillPercent = null)` → add a 5th optional parameter `titleText = ''`;
  when non-empty set `row.title = titleText` on the created row. Nothing else in the function changes.
- `renderRotationModes`: empty-state text becomes `rotation && rotation.undefined > 0 ? 'Rotation does not apply to this shape' : 'No data yet'`.
- `heatmapModeLabel(mode, undefinedRotation)`: when `undefinedRotation` return `'No rotation'` (was `'Round · rotation undefined'`).
- `renderShapeHeatmaps` empty text `'No combined coverage yet'` → `'No data yet'`.
- Delete the two unused functions `renderShapeCoverage` (line ~229) and `renderShapeHeatmaps` (line ~268) completely. First grep
  `js/` and `index.html` to confirm nothing calls them (expected: only their own definitions). If something does call one, keep it and report.
  Keep `heatmapModeLabel`, `coverageText`, `formatCoveragePercent`, `appendCoverageRow`, `renderRotationModes`.

### 2. `js/app/08-stats-views.js`
- `shapeObservedSizeText`, `shapeObservedProportionText`: replace `'No shapes recorded yet'` with `'No data yet'`.
- Delete `shapeRotationSummaryText` (no longer used after the changes below).
- Rewrite `renderShapeOverviewView(container, stats)` to exactly this behavior:
  1. Hero total: `appendStatsTotal(container, 'Shapes', Number(stats.recognizedSamples || 0).toLocaleString()).classList?.add('is-hero');`
  2. ONE section: `createStatsSection('Variety', 'How much of the possible range you have drawn')` containing a `div.coverage-summary.stats-overview-grid`.
  3. Compute `axes`, `rotations`, `rotationAggregate`, `joint` exactly as now. Add four rows with `appendCoverageRow(grid, label, valueText, fillPercent, titleText)`:
     - **Size** — value `` `${formatCoveragePercent(axes.size?.percent)} · ${shapeObservedSizeText(stats)}` `` when `stats.size && stats.size.count > 0`,
       else `'No data yet'`; fill `Number(axes.size?.percent)`; title `` `${axes.size.occupied} / ${axes.size.possible} size steps` `` (use 0 when missing).
     - **Proportion** — same pattern with `axes.proportion` and `shapeObservedProportionText(stats)`; title `... proportion steps`.
     - **Rotation** — if `rotationAggregate.possible > 0`: value `formatCoveragePercent(rotationAggregate.percent)`, fill that percent, title `` `${occupied} / ${possible} rotation steps` ``;
       else if `stats.rotation && stats.rotation.undefined > 0`: value `'Does not apply'` (no fill); else `'No data yet'`.
     - **Overall** — value `formatCoveragePercent(joint.percent)`, fill `Number(joint.percent)`, title `` `${joint.occupied} / ${joint.possible} size, proportion and rotation combinations` ``.
  4. Delete the "Range" section and the `stats-overview-note` footnote entirely.
- `renderShapeDistributionView`: change the Rotation section header from `shapeRotationSummaryText(stats)` to `''`. Size and Proportion headers stay.
- `renderSingleShapeHeatmap`: remove the `rows × columns` span (the second `header.appendChild(...)` line). Keep the mode label span.
  Its aria-label may keep working with the new `heatmapModeLabel` text.
- `renderShapeMapView`:
  - empty text `'No combined coverage yet'` → `'No data yet'`;
  - section title `createStatsSection('Size × rotation', 'Map')` → `createStatsSection('Size by rotation', '')`;
  - after `container.appendChild(section);` add one muted hint line: `container.appendChild(createStatsElement('div', 'stats-overview-note', 'Each square is one size and rotation. Brighter means more shapes.'));`

### 3. `docs/WORDING_GLOSSARY.md`
Add two rows: **Empty state** → "No data yet" (replaces "No snapshot", "No shapes recorded yet", "No combined coverage yet");
**Combined size/proportion/rotation coverage** → "Overall" (replaces "Combined coverage" in the shape drawer).

## Do NOT change
`CoverageAnalysis`, stores, `renderStrokeDirectionView`, `renderCornerAngleView`, History / Relationships views (they keep
"Combined" etc.), CSS, subnav tab names, tooltips on bars and map cells. No tests, no commits.

## Rules for Haiku
Allowed files: `js/app/07-stats-distributions.js`, `js/app/08-stats-views.js`, `docs/WORDING_GLOSSARY.md`.
If the code does not match this description, stop and report instead of guessing.

## Hand test (user)
1. Click Triangle in the HUD → Overview: big "Shapes" number, one "Variety" block with Size, Proportion, Rotation, Overall — each with a
   percent and a thin meter; Size and Proportion also show the range (for example `62% · 48 – 210 px`). Hover a row for the exact steps.
   No second "Range" block, no footnote.
2. Circle → Overview: Rotation says "Does not apply". Distribution: Rotation section says "Rotation does not apply to this shape".
3. Distribution tab: three histograms; Rotation header no longer says "defined / undefined".
4. Map tab: title "Size by rotation", the hint line under it, no "rows × columns" numbers; hover/click on a square still shows its tooltip.
5. A shape with no drawings yet: every empty line says "No data yet".
