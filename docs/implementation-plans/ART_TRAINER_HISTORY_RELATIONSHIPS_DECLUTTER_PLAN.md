# Art Trainer — History and Relationships drawers: less clutter, plainer words

## Why (user)
Same treatment as the shape stats: "too cluttered, too wordy, too confusing". Causes, from `js/app/09-history-views.js`:
- History → Overview: the same four metrics appear twice (as total rows and as timeline buttons), a long footnote about backfilling,
  and an "extra" Line distance row.
- History → Coverage: unlabeled chart under unlabeled buttons, jargon ("Joint", "Combined", "Latest total", "No defined snapshot").
- History → Prompts: seven total rows, with 2D / 3D completions repeating "Completed".
- Relationships: an "All time" tag, "observations" jargon, and containment rows that print the internal name "Square".
Fix: fewer rows, labels from `docs/WORDING_GLOSSARY.md`, detail moved to hover text, no footnotes. Keep all subtabs, charts and numbers' meaning.
No data or storage change. All edits are in `js/app/09-history-views.js` (plus two doc lines).

## Changes (all in `js/app/09-history-views.js`)

### History → Overview (`renderHistoryOverview`)
- Keep the range selector and the rows Strokes, Distance, Corners, Lines. **Delete** the separate `Line distance` row and put it on the
  Lines row as hover text: keep `appendStatsTotal(container, 'Lines', ...)` but capture the row and set
  `row.title = \`Line distance ${formatStrokeDistance(total.straightDistanceCssPx)}\``.
- Timeline section: `createStatsSection('Timeline', \`Since ${snap.startedDay}\`)` (move `const snap = historyStats.snapshot();` above it) and set
  `section.title = 'Totals from before this date were not recorded.'`. Delete the `stats-overview-note` footnote line at the end.
  The metric buttons stay (they pick what the chart shows).
- `historyMetricLabel` becomes unused: grep `js/` for it; if the only hit is its definition, delete the function.

### History → Coverage (`renderHistoryCoverage`)
- Top section `createStatsSection('Coverage', 'Latest in range')` → `createStatsSection('Latest coverage', '')`.
- Shape section `createStatsSection(shapeDisplayName(shape), 'Latest total')` → `createStatsSection(shapeDisplayName(shape), '')`.
- Row texts: `'No defined snapshot'` → `'No data yet'`; label `'Combined'` → `'Overall'`.
- Metric buttons: labels `Direction`→`Lines`, `Angles`→`Corners`, `Joint`→`Overall` (the `value` strings `direction`, `angles`, `joint` stay;
  `Size`, `Rotation`, `Proportion` stay).
- Put the metric button row and the chart into ONE section instead of loose elements:
  `const trend = createStatsSection('Over time', metric === 'direction' || metric === 'angles' ? '' : shapeDisplayName(shape));`
  (compute `metric` before it), append `metricSelector` to `trend`, call `renderHistoryBars(trend, ...)` instead of `renderHistoryBars(container, ...)`,
  then `container.appendChild(trend)`. Chart values, formatter and the `'latest'` mode stay exactly as they are.

### History → Prompts (`renderHistoryPrompts`)
- Totals become five rows: Prompts shown, Completed, Skipped, Stopped, Drawing time. **Delete** the `2D completions` and `3D completions` rows and set
  `row.title = \`${total.completed2D.toLocaleString()} 2D · ${total.completed3D.toLocaleString()} 3D\`` on the Completed row (capture the row returned by `appendStatsTotal`).
- `createStatsSection('Prompt activity', 'Shown per day')` → `createStatsSection('Shown per day', '')`.
- `createStatsSection('3D forms', 'Completed in selected range')` → `createStatsSection('3D forms', 'Completed')`.

### Shared
- `renderHistoryBars` empty text `'No activity in this range'` → `'No data yet'`.

### Relationships → Overview (`renderRelationshipsOverview`)
- Total row: label `'Total relationships'` → `'Relationships'`, and add `.classList?.add('is-hero')` to the returned row (same as the shape drawer's Shapes total).
- Put the four relation rows (Contains / Overlaps / Touches / Nearby) in `createStatsSection('By type', '')` using the same `appendStatsTotal(section, ...)` calls.
- `createStatsSection('Shape pairs','All time')` → `createStatsSection('Shape pairs', '')`; empty text `'No shape relationships yet'` → `'No data yet'`.
- In every relationship tooltip (this function and `renderRelationshipsPairs`): replace `observation${...}` wording with `relationship${count===1?'':'s'}`
  (for example `12 relationships · Triangle + Circle`).

### Relationships → Pairs (`renderRelationshipsPairs`)
- `createStatsSection(relationshipPairLabel(pair), 'Breakdown')` → `createStatsSection(relationshipPairLabel(pair), '')`.
- Containment rows: replace the label `key.replace('>',' contains ')` (both the row label and its tooltip) with a display-name label:
  `` `${shapeDisplayName(key.split('>')[0])} contains ${shapeDisplayName(key.split('>')[1])}` `` (so it says Rectangle, not Square).

### Relationships → Canvas (`renderRelationshipsCanvas`)
- Add a hover title to each composition symbol span: after creating the span set `span.title = shapeDisplayName(shape)` (so △ / □ / ○ explain themselves).
  Counts and symbols stay.

### Docs
- `docs/WORDING_GLOSSARY.md`: add a row **Relationship counts** → "relationships" (replaces "observations") and change nothing else.
- `docs/PROJECT_OVERVIEW.md`: if it describes the History or Relationships views, update to match (one list of totals, hover details, no footnotes); otherwise leave it.

## Do NOT change
Stores, `historyStats`, `shapeRelationshipStats`, chart math / aggregation, subtab names (Overview, Shapes, Coverage, Prompts / Overview, Pairs, Canvas),
CSS, internal keys (`value` strings, `Square`). No tests, no commits.

## Rules for Haiku
Allowed files: `js/app/09-history-views.js`, `docs/WORDING_GLOSSARY.md`, `docs/PROJECT_OVERVIEW.md`. Keep the file's existing code style; change only what is listed.
(In the plan, backslash-escaped backticks inside inline code are just markdown; write normal template literals in the code.)
If the code does not match this description, stop and report instead of guessing.

## Hand test (user)
1. Clock icon → History → Overview: Strokes, Distance, Corners, Lines rows (hover Lines for line distance), then a Timeline headed "Since <date>"; no footnote.
2. Coverage: "Latest coverage" list, the shape picker, a shape section with Size / Rotation / Proportion / Overall, then an "Over time" box with the
   metric buttons (Lines, Corners, Size, Rotation, Proportion, Overall) and the chart inside it.
3. Prompts: five total rows (hover Completed for the 2D / 3D split), "Shown per day", "3D forms". An empty range says "No data yet".
4. Relationships → Overview: big "Relationships" total, "By type" list, "Shape pairs" list that still jumps to Pairs when clicked.
   Pairs: containment rows say Rectangle where applicable. Canvas: hovering △ □ ○ shows the shape name.
