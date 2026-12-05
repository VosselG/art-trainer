# Art Trainer: History graphs plan

Read `docs/ideas/hud_overhaul_decisions.md` section 5 first. It has the owner's decisions for this tab. Written 2026-12-04 by the planner (Sonnet). The implementer (Haiku) applies it and does not commit.

## 1. Why

The History tab (Overview, Shapes, Coverage, Prompts, with bar charts) is replaced by three stacked graphs, each in its own card:

1. **Counts.** A picker chooses which lifetime totals to draw (default: Strokes only, white). All chosen lines share one y axis.
2. **Distance.** One white line. The unit (cm, m, km) follows the size, as `formatStrokeDistance` does.
3. **Time on app.** One white line. The unit (min, h, d) follows the size. It is active time (see the tracker plan).

Every graph plots a **cumulative lifetime total**, one point per day, joined by a line, on a grid. The y axis starts at the lowest value in the visible window. Hovering anywhere snaps to the nearest day and shows every visible line's total and its gain on that day (`+gain`). A plain-text **7D / 30D / All** switch sets the three windows; after that the wheel zooms and a drag pans, **per graph**.

This plan is descriptive only: no goals, targets, marks or "good/bad" (`docs/PROJECT_OVERVIEW.md` section 1). The Line directions and Corner angles views are not touched.

**Order.** Apply `ART_TRAINER_HISTORY_TRACKER_PLAN.md` first. This plan reads `activeMs` and `promptTypes` from the history days, and its version bump assumes the tracker's.

## 2. Version

By hand in `config.js`: raise the minor number by one and set the patch to 0 (a new feature), whatever it is when you apply this plan. Name the new version in the completion summary. Write the number nowhere else.

## 3. Files that may change

- `js/app/09-history-views.js` (the old History code is removed, the graphs are added)
- `js/app/11-stats-drawer.js`
- `js/app/04-shape-hud.js`
- `js/app/06-prompt-lifecycle.js`
- `css/utility-views.css`
- `css/stats-modal.css`
- `docs/DESIGN_LANGUAGE.md`
- `docs/PROJECT_OVERVIEW.md`
- `config.js` (by hand, section 2)

## 4. What the graphs do (for the implementer; the code is in the edits)

- **Axis.** One row per calendar day, from the first recorded day (or 6 days before today if that is earlier) to today, so there are always at least 7 rows. A day with no record counts as 0. Rows before the first recorded day are 0. With no history at all the tab says "No data yet".
- **Lines.** The value on a day is that day's count from `historyStats.snapshot().days`; the line is the running sum. A reset deletes the counted data (the tracker and the existing reset rows already do that), so the graph restarts from zero for that series.
- **Windows.** A window is two fractional day indexes (low, high), always at least 4 days wide. The 7D / 30D / All buttons set all three windows. Wheel (zoom around the pointer) and drag (pan) change only the graph under the pointer. The switch shows no selected button once any graph has been moved.
- **Wheel.** A wheel over a graph zooms that graph and does not scroll the panel (the graph calls `preventDefault`). A wheel anywhere else in the modal scrolls as before.
- **Not saved.** The picked lines and the windows live in `statsDrawerState` and last until the page is reloaded. Nothing new is stored.
- **Redraw.** The view redraws when a prompt completes while History is open (`06-prompt-lifecycle.js`), and the graphs redraw when the modal width changes (a `ResizeObserver`, guarded with `typeof`).
- **Picker order.** Three columns: [Drawing: Strokes, Corners, Relationships; Other prompts: Skipped, Stopped] | [Prompts completed: Total, then Line, Corner, Triangle, Rectangle, Circle, Arch, Spiral, Figure-8, Parallel lines, Relationship, Composition, 3D form] | [Shapes drawn: Triangle, Rectangle, Circle; Forms drawn: Box, Triangular prism, Pyramid, Cylinder, Cone, Sphere]. Each button shows its colour dot, its name and its all-time total.

## 5. Edits

Apply in order. Every Find must match exactly once. The Finds are written with LF line endings. If a file on disk uses CRLF, match ignoring that difference and keep the file's own line endings.

### 5.1 Remove the History subview navigation `js/app/09-history-views.js`

Find:
```
function renderHistorySubviewNavigation(nav) {
  renderThreeWaySubnav(nav, [['overview','Overview'],['shapes','Shapes'],['coverage','Coverage'],['prompts','Prompts']], statsDrawerState.historyView, value => {
    statsDrawerState.historyView = value;
    renderStatsDrawer();
  });
}

function renderRelationshipSubviewNavigation(nav) {
```
Replace with:
```
function renderRelationshipSubviewNavigation(nav) {
```

### 5.2 Replace the old History code (from `freshHistoryDisplayDay` to `renderHistoryView`) with the graphs. Keep `historyDayDate` and the Relationship code `js/app/09-history-views.js`

Find:
```
function freshHistoryDisplayDay() {
  return {
    strokeCount: 0,
    strokeDistanceCssPx: 0,
    cornerCount: 0,
    angleBins: {},
    directionRunCount: 0,
    straightDistanceCssPx: 0,
    shapeCounts: { Triangle: 0, Square: 0, Circle: 0 },
    relationships: { total: 0, byPair: {}, byRelation: {} },
    // Missing calendar days are display-only zeros, not recorded coverage
    // snapshots. Keeping this null lets the Coverage view find the latest
    // genuine snapshot rather than treating an inactive day as a reset.
    coverageSnapshot: null,
    prompts: { shown: 0, completed: 0, skipped: 0, stopped: 0, completed2D: 0, completed3D: 0, visibleMs: 0, drawingMs: 0 },
    forms: Object.fromEntries(FormPracticeStats.FORMS.map(form => [form, 0]))
  };
}

function historyEntriesForRange(range) {
  const snap = historyStats.snapshot();
  const byDay = snap.days || {};
  const entries = Object.entries(byDay).sort((a,b) => a[0].localeCompare(b[0]));
  if (range === 'all') return entries;

  // Fixed recent ranges are calendar ranges, not merely "last N active days".
  // Synthesize zero-valued inactive days for rendering only; they are never
  // written back into history storage.
  const count = range === '7d' ? 7 : 30;
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  start.setDate(start.getDate() - (count - 1));
  const out = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const key = HistoryStats.dayKeyFromMs(d.getTime());
    out.push([key, byDay[key] || freshHistoryDisplayDay()]);
  }
  return out;
}

function renderHistoryRangeSelector(container) {
  const row = createStatsElement('div', 'history-range-selector');
  for (const [value,label] of [['7d','7D'],['30d','30D'],['all','All']]) {
    const b = createStatsElement('button', `stats-subnav-button${statsDrawerState.historyRange === value ? ' is-selected' : ''}`, label);
    b.type = 'button';
    b.setAttribute?.('aria-pressed', statsDrawerState.historyRange === value ? 'true' : 'false');
    b.addEventListener('click', () => { statsDrawerState.historyRange = value; renderStatsDrawer(); });
    row.appendChild(b);
  }
  container.appendChild(row);
}

function historyMetricValue(day, metric) {
  if (metric === 'distance') return Number(day.strokeDistanceCssPx) || 0;
  if (metric === 'corners') return Number(day.cornerCount) || 0;
  if (metric === 'straight-runs') return Number(day.directionRunCount) || 0;
  return Number(day.strokeCount) || 0;
}

function historyMonthKey(dayKey) {
  return String(dayKey).slice(0, 7);
}

function historyWeekKey(dayKey) {
  const d = historyDayDate(dayKey);
  if (!d) return dayKey;
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  start.setDate(start.getDate() - start.getDay());
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
  return `${HistoryStats.dayKeyFromMs(start.getTime())}–${HistoryStats.dayKeyFromMs(end.getTime())}`;
}

function aggregateHistoryChartRows(entries, valueFn, aggregationMode) {
  const raw = entries.map(([key, day]) => ({ key, value: Math.max(0, Number(valueFn(day)) || 0) }));
  if (raw.length <= 60) return raw;

  const useLatest = aggregationMode === 'latest';
  const groupBy = raw.length <= 365 ? historyWeekKey : historyMonthKey;
  const grouped = new Map();
  for (const row of raw) {
    const key = groupBy(row.key);
    if (!grouped.has(key)) grouped.set(key, { key, value: 0 });
    if (useLatest) grouped.get(key).value = row.value;
    else grouped.get(key).value += row.value;
  }
  let rows = [...grouped.values()];

  // Sparse activity spread over many years can still yield more than 90
  // weekly columns. Fall back to monthly grouping rather than silently
  // sampling/discarding observations.
  if (rows.length > 90 && groupBy !== historyMonthKey) {
    const monthly = new Map();
    for (const row of raw) {
      const key = historyMonthKey(row.key);
      if (!monthly.has(key)) monthly.set(key, { key, value: 0 });
      if (useLatest) monthly.get(key).value = row.value;
      else monthly.get(key).value += row.value;
    }
    rows = [...monthly.values()];
  }
  return rows;
}

function renderHistoryBars(container, entries, valueFn, formatter, aggregationMode = 'sum') {
  const chart = createStatsElement('div', 'history-chart');
  if (entries.length === 0) {
    chart.appendChild(createStatsElement('div', 'variation-empty', 'No data yet'));
    container.appendChild(chart);
    return;
  }
  const visible = aggregateHistoryChartRows(entries, valueFn, aggregationMode);
  const visiblePeak = Math.max(...visible.map(row => row.value), 1);
  for (const row of visible) {
    const value = row.value;
    const slot = createStatsElement('div', 'history-bar-slot');
    const bar = createStatsElement('div', 'history-bar');
    const fraction = value / visiblePeak;
    bar.style.height = value > 0 ? `${Math.max(3, Math.round(62 * fraction))}px` : '1px';
    const text = `${formatter ? formatter(value) : value.toLocaleString()} · ${row.key}`;
    slot.setAttribute?.('aria-label', text);
    slot.addEventListener('mouseenter', e => showVariationBarTooltip(text, e));
    slot.addEventListener('mousemove', positionVariationBarTooltip);
    slot.addEventListener('mouseleave', () => hideVariationBarTooltip());
    slot.appendChild(bar); chart.appendChild(slot);
  }
  container.appendChild(chart);
}

function historyTotals(entries) {
  const total = {strokeCount:0,strokeDistanceCssPx:0,cornerCount:0,directionRunCount:0,straightDistanceCssPx:0,shapeCounts:{Triangle:0,Square:0,Circle:0},relationships:0};
  for (const [,day] of entries) {
    total.strokeCount += Number(day.strokeCount)||0;
    total.strokeDistanceCssPx += Number(day.strokeDistanceCssPx)||0;
    total.cornerCount += Number(day.cornerCount)||0;
    total.directionRunCount += Number(day.directionRunCount)||0;
    total.straightDistanceCssPx += Number(day.straightDistanceCssPx)||0;
    for (const shape of ShapeCounts.SHAPES) total.shapeCounts[shape] += Number(day.shapeCounts && day.shapeCounts[shape])||0;
    total.relationships += Number(day.relationships && day.relationships.total)||0;
  }
  return total;
}

function renderHistoryOverview(container) {
  renderHistoryRangeSelector(container);
  const entries = historyEntriesForRange(statsDrawerState.historyRange);
  const total = historyTotals(entries);
  const totalCard = createStatsCard();
  appendStatsTotal(totalCard, 'Strokes', total.strokeCount.toLocaleString());
  appendStatsTotal(totalCard, 'Distance', formatStrokeDistance(total.strokeDistanceCssPx));
  appendStatsTotal(totalCard, 'Corners', total.cornerCount.toLocaleString());
  const linesRow = appendStatsTotal(totalCard, 'Lines', total.directionRunCount.toLocaleString());
  linesRow.title = `Line distance ${formatStrokeDistance(total.straightDistanceCssPx)}`;
  container.appendChild(totalCard);

  const snap = historyStats.snapshot();
  const section = createStatsSection('Timeline', `Since ${snap.startedDay}`);
  section.title = 'Totals from before this date were not recorded.';
  const selector = createStatsElement('div', 'history-metric-selector');
  for (const [value,label] of [['strokes','Strokes'],['distance','Distance'],['corners','Corners'],['straight-runs','Lines']]) {
    const b = createStatsElement('button', `stats-subnav-button${statsDrawerState.historyMetric===value?' is-selected':''}`, label);
    b.type='button'; b.addEventListener('click',()=>{statsDrawerState.historyMetric=value;renderStatsDrawer();}); selector.appendChild(b);
  }
  section.appendChild(selector);
  renderHistoryBars(section, entries, d => historyMetricValue(d, statsDrawerState.historyMetric), v => statsDrawerState.historyMetric==='distance' ? formatStrokeDistance(v) : Math.round(v).toLocaleString());
  container.appendChild(section);
}

function renderHistoryShapes(container) {
  renderHistoryRangeSelector(container);
  const entries = historyEntriesForRange(statsDrawerState.historyRange);
  const total = historyTotals(entries);
  for (const shape of ShapeCounts.SHAPES) {
    const section = createStatsSection(shapeDisplayName(shape), `${total.shapeCounts[shape].toLocaleString()} shapes`);
    renderHistoryBars(section, entries, d => Number(d.shapeCounts && d.shapeCounts[shape])||0, v => `${Math.round(v).toLocaleString()} ${shapeDisplayName(shape).toLowerCase()}${v===1?'':'s'}`);
    container.appendChild(section);
  }
}

function latestHistoryCoverage(entries) {
  for (let i=entries.length-1;i>=0;i--) {
    const c = entries[i][1] && entries[i][1].coverageSnapshot;
    if (c) return c;
  }
  return null;
}

function renderHistoryCoverage(container) {
  renderHistoryRangeSelector(container);
  const entries = historyEntriesForRange(statsDrawerState.historyRange);
  const latest = latestHistoryCoverage(entries);
  const global = createStatsSection('Latest coverage', '');
  const grid = createStatsElement('div','coverage-summary stats-overview-grid');
  appendCoverageRow(grid,'Line direction', latest && latest.direction ? formatCoveragePercent(latest.direction.percent) : 'No data yet');
  appendCoverageRow(grid,'Corner angles', latest && latest.angles ? formatCoveragePercent(latest.angles.percent) : 'No data yet');
  global.appendChild(grid); container.appendChild(global);

  const selector = createStatsElement('div','stats-map-modes');
  for (const shape of ShapeCounts.SHAPES) {
    const b=createStatsElement('button',`stats-subnav-button${statsDrawerState.historyShape===shape?' is-selected':''}`,shapeDisplayName(shape)); b.type='button';
    b.addEventListener('click',()=>{statsDrawerState.historyShape=shape;renderStatsDrawer();}); selector.appendChild(b);
  }
  const shape = statsDrawerState.historyShape;
  const shapeCov = latest && latest.shapes ? latest.shapes[shape] : null;
  const section = createStatsSection(shapeDisplayName(shape), '');
  section.appendChild(selector);
  const sg=createStatsElement('div','coverage-summary stats-overview-grid');
  appendCoverageRow(sg,'Size',shapeCov?formatCoveragePercent(shapeCov.sizeSpanPercent):'No data yet');
  appendCoverageRow(sg,'Rotation',shapeCov&&shapeCov.rotationPercent!==null?formatCoveragePercent(shapeCov.rotationPercent):'No data yet');
  appendCoverageRow(sg,'Proportion',shapeCov?formatCoveragePercent(shapeCov.proportionSpanPercent):'No data yet');
  appendCoverageRow(sg,'Overall',shapeCov?formatCoveragePercent(shapeCov.jointPercent):'No data yet');
  section.appendChild(sg); container.appendChild(section);

  const metricSelector=createStatsElement('div','history-metric-selector');
  for(const [value,label] of [['direction','Lines'],['angles','Corners'],['size','Size'],['rotation','Rotation'],['proportion','Proportion'],['joint','Overall']]){
    const b=createStatsElement('button',`stats-subnav-button${statsDrawerState.historyCoverageMetric===value?' is-selected':''}`,label);b.type='button';b.addEventListener('click',()=>{statsDrawerState.historyCoverageMetric=value;renderStatsDrawer();});metricSelector.appendChild(b);
  }
  const metric=statsDrawerState.historyCoverageMetric;
  const trend=createStatsSection('Over time', metric==='direction'||metric==='angles'?'':shapeDisplayName(shape));
  trend.appendChild(metricSelector);
  renderHistoryBars(trend, entries, d=>{
    const c=d.coverageSnapshot||{};
    if(metric==='direction')return c.direction&&c.direction.percent||0;
    if(metric==='angles')return c.angles&&c.angles.percent||0;
    const sc=c.shapes&&c.shapes[shape]; if(!sc)return 0;
    if(metric==='size')return sc.sizeSpanPercent||0;
    if(metric==='rotation')return sc.rotationPercent||0;
    if(metric==='proportion')return sc.proportionSpanPercent||0;
    return sc.jointPercent||0;
  },v=>`${Number(v.toFixed(1))}%`,'latest');
  container.appendChild(trend);
}

function renderHistoryPrompts(container) {
  renderHistoryRangeSelector(container);
  const entries = historyEntriesForRange(statsDrawerState.historyRange);
  const total = { shown:0, completed:0, skipped:0, stopped:0, completed2D:0, completed3D:0, visibleMs:0, drawingMs:0, forms:Object.fromEntries(FormPracticeStats.FORMS.map(form => [form, 0])) };
  for (const [,day] of entries) {
    const p = day.prompts || {};
    for (const key of ['shown','completed','skipped','stopped','completed2D','completed3D','visibleMs','drawingMs']) total[key] += Number(p[key]) || 0;
    for (const form of FormPracticeStats.FORMS) total.forms[form] += Number(day.forms && day.forms[form]) || 0;
  }
  const totalCard = createStatsCard();
  appendStatsTotal(totalCard, 'Prompts shown', total.shown.toLocaleString());
  const completedRow = appendStatsTotal(totalCard, 'Completed', total.completed.toLocaleString());
  completedRow.title = `${total.completed2D.toLocaleString()} 2D · ${total.completed3D.toLocaleString()} 3D`;
  appendStatsTotal(totalCard, 'Skipped', total.skipped.toLocaleString());
  appendStatsTotal(totalCard, 'Stopped', total.stopped.toLocaleString());
  appendStatsTotal(totalCard, 'Drawing time', `${trimFixed(total.drawingMs / 60000, total.drawingMs < 600000 ? 1 : 0)} min`);
  container.appendChild(totalCard);
  const section = createStatsSection('Shown per day', '');
  renderHistoryBars(section, entries, d => Number(d.prompts && d.prompts.shown) || 0, v => `${Math.round(v).toLocaleString()} shown`);
  container.appendChild(section);
  const byType = createStatsSection('Completed by type', 'All time');
  const typeGrid = createStatsElement('div','stats-overview-grid');
  for (const [label, value] of promptTallyRows(PromptStats.completedTally(promptStats.snapshot()))) appendCoverageRow(typeGrid, label, Number(value).toLocaleString());
  byType.appendChild(typeGrid); container.appendChild(byType);
  const forms = createStatsSection('3D forms', 'Completed');
  const grid = createStatsElement('div','stats-overview-grid');
  appendCoverageRow(grid,'Boxes',total.forms.Box.toLocaleString());
  appendCoverageRow(grid,'Triangular prisms',total.forms.TriangularPrism.toLocaleString());
  appendCoverageRow(grid,'Cylinders',total.forms.Cylinder.toLocaleString());
  appendCoverageRow(grid,'Pyramids',total.forms.Pyramid.toLocaleString());
  appendCoverageRow(grid,'Cones',total.forms.Cone.toLocaleString());
  appendCoverageRow(grid,'Spheres',total.forms.Sphere.toLocaleString());
  forms.appendChild(grid); container.appendChild(forms);
}

function renderHistoryView(container) {
  if (statsDrawerState.historyView === 'shapes') renderHistoryShapes(container);
  else if (statsDrawerState.historyView === 'coverage') renderHistoryCoverage(container);
  else if (statsDrawerState.historyView === 'prompts') renderHistoryPrompts(container);
  else renderHistoryOverview(container);
}
```
Replace with:
```
// History graphs: three stacked graphs (Counts, Distance, Time on app). Each plots a lifetime total
// that only grows, one point per day, from HistoryStats. Descriptive only: no goals, no marks.
const HISTORY_GRAPH_MIN_SPAN = 4;
const HISTORY_GRAPH_MIN_DAYS = 7;
const HISTORY_GRAPH_MAX_DAYS = 36600;
const HISTORY_GRAPH_PAD = { left: 54, right: 76, top: 8, bottom: 20 };
const HISTORY_GRAPH_GRID_Y = 4;
const HISTORY_GRAPH_GRID_X = 6;
const HISTORY_GRAPH_HEIGHTS = { counts: 260, distance: 150, time: 150 };
const HISTORY_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const HISTORY_GROUP_LABELS = { drawing: 'Drawing', other: 'Other prompts', prompts: 'Prompts completed', shapes: 'Shapes drawn', forms: 'Forms drawn' };
const HISTORY_GROUP_COLUMNS = [['drawing', 'other'], ['prompts'], ['shapes', 'forms']];
// Line colours are drawn by script (DESIGN_LANGUAGE.md section 8, "Drawn by JavaScript").
const HISTORY_PROMPT_SERIES = [
  ['line', 'Line', '#ffb36b'], ['corner', 'Corner', '#ff8fa3'], ['triangle', 'Triangle', '#f2a1e6'],
  ['rectangle', 'Rectangle', '#c79bff'], ['circle', 'Circle', '#9db4ff'], ['arch', 'Arch', '#6bd0ff'],
  ['spiral', 'Spiral', '#5ee0c8'], ['figure8', 'Figure-8', '#8be28b'], ['parallel', 'Parallel lines', '#b6e36b'],
  ['relationship', 'Relationship', '#ffd84d'], ['composition', 'Composition', '#ff9f80'], ['form', '3D form', '#a8c8ff']
];
const HISTORY_SHAPE_SERIES = [['Triangle', 'Triangle', '#ff8fa3'], ['Square', 'Rectangle', '#8be28b'], ['Circle', 'Circle', '#ffd84d']];
const HISTORY_FORM_SERIES = [
  ['Box', 'Box', '#5ee0c8'], ['TriangularPrism', 'Triangular prism', '#ff9f80'], ['Pyramid', 'Pyramid', '#9db4ff'],
  ['Cylinder', 'Cylinder', '#f2a1e6'], ['Cone', 'Cone', '#b6e36b'], ['Sphere', 'Sphere', '#6bd0ff']
];

function historyDayNumber(value) {
  return Math.max(0, Number(value) || 0);
}

function formatHistoryCount(value) {
  return Math.round(historyDayNumber(value)).toLocaleString();
}

// The unit comes from `ref` (the largest value on the axis) so every tick of one axis shares a unit.
function formatHistoryDistance(px, ref) {
  const value = historyDayNumber(px) / CSS_PX_PER_METER;
  const scale = (ref === undefined ? historyDayNumber(px) : historyDayNumber(ref)) / CSS_PX_PER_METER;
  if (scale < 1) return `${trimFixed(value * 100, scale * 100 < 10 ? 2 : 1)} cm`;
  if (scale < 1000) return `${trimFixed(value, scale < 100 ? 2 : 1)} m`;
  return `${trimFixed(value / 1000, scale / 1000 < 100 ? 2 : 1)} km`;
}

function formatHistoryTime(ms, ref) {
  const value = historyDayNumber(ms);
  const scale = ref === undefined ? value : historyDayNumber(ref);
  if (scale < 3600000) return `${trimFixed(value / 60000, scale / 60000 < 10 ? 1 : 0)} min`;
  if (scale < 86400000) return `${trimFixed(value / 3600000, scale / 3600000 < 10 ? 1 : 0)} h`;
  return `${trimFixed(value / 86400000, scale / 86400000 < 10 ? 1 : 0)} d`;
}

function historyCountSeries() {
  const list = [];
  const add = (id, group, label, full, color, get) => list.push({ id, group, label, full, color, get, format: formatHistoryCount, minRange: HISTORY_GRAPH_MIN_SPAN });
  add('strokes', 'drawing', 'Strokes', 'Strokes', '#ffffff', d => d.strokeCount);
  add('corners', 'drawing', 'Corners', 'Corners', '#ffb36b', d => d.cornerCount);
  add('relationships', 'drawing', 'Relationships', 'Relationships', '#c79bff', d => d.relationships && d.relationships.total);
  add('skipped', 'other', 'Skipped', 'Skipped prompts', '#a8c8ff', d => d.prompts && d.prompts.skipped);
  add('stopped', 'other', 'Stopped', 'Stopped prompts', '#d0a8ff', d => d.prompts && d.prompts.stopped);
  add('completed', 'prompts', 'Total', 'Prompts completed', '#ffd0a8', d => d.prompts && d.prompts.completed);
  for (const [key, label, color] of HISTORY_PROMPT_SERIES) add(`p-${key}`, 'prompts', label, `${label} prompts`, color, d => d.promptTypes && d.promptTypes[key]);
  for (const [key, label, color] of HISTORY_SHAPE_SERIES) add(`shape-${key}`, 'shapes', label, `${label} drawn`, color, d => d.shapeCounts && d.shapeCounts[key]);
  for (const [key, label, color] of HISTORY_FORM_SERIES) add(`form-${key}`, 'forms', label, `${label} drawn`, color, d => d.forms && d.forms[key]);
  return list;
}

const HISTORY_COUNT_SERIES = historyCountSeries();
const HISTORY_DISTANCE_SERIES = { id: 'distance', label: 'Distance', full: 'Distance', color: '#ffffff', get: d => d.strokeDistanceCssPx, format: formatHistoryDistance, minRange: CSS_PX_PER_METER / 100 };
const HISTORY_TIME_SERIES = { id: 'time', label: 'Time on app', full: 'Time on app', color: '#ffffff', get: d => d.activeMs, format: formatHistoryTime, minRange: 60000 };

// One row per calendar day from the first recorded day (or 7 days ago, whichever is earlier) to today.
function historyGraphAxis() {
  const days = historyStats.snapshot().days || {};
  const keys = Object.keys(days).sort();
  if (!keys.length) return null;
  const first = historyDayDate(keys[0]);
  const last = historyDayDate(keys[keys.length - 1]);
  if (!first || !last) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const padded = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (HISTORY_GRAPH_MIN_DAYS - 1));
  let start = first.getTime() < padded.getTime() ? first : padded;
  const end = last.getTime() > today.getTime() ? last : today;
  let count = Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
  if (count > HISTORY_GRAPH_MAX_DAYS) {
    count = HISTORY_GRAPH_MAX_DAYS;
    start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - (count - 1));
  }
  const rows = [];
  for (let i = 0; i < count; i++) {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const key = HistoryStats.dayKeyFromMs(date.getTime());
    rows.push({ key, date, day: days[key] || null });
  }
  return { rows };
}

function historyGraphCumulative(view, series) {
  if (view.cache[series.id]) return view.cache[series.id];
  const rows = view.axis.rows;
  const out = new Array(rows.length);
  let sum = 0;
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].day) sum += historyDayNumber(series.get(rows[i].day));
    out[i] = sum;
  }
  view.cache[series.id] = out;
  return out;
}

function historyGraphClampWindow(win, n) {
  const maxSpan = Math.max(1, n - 1);
  const span = Math.min(maxSpan, Math.max(Math.min(HISTORY_GRAPH_MIN_SPAN, maxSpan), win[1] - win[0]));
  const lo = Math.max(0, Math.min(n - 1 - span, win[0]));
  return [lo, lo + span];
}

function historyRangeWindow(range, n) {
  const days = range === '7d' ? 7 : range === '30d' ? 30 : n;
  return historyGraphClampWindow([n - days, n - 1], n);
}

function historyGraphWindow(view, key) {
  const n = view.axis.rows.length;
  const own = statsDrawerState.historyWindows && statsDrawerState.historyWindows[key];
  return historyGraphClampWindow(own || historyRangeWindow(statsDrawerState.historyRange, n), n);
}

function historyGraphSetWindow(view, key, win) {
  statsDrawerState.historyWindows[key] = historyGraphClampWindow(win, view.axis.rows.length);
  if (view.updateRange) view.updateRange();
}

function historyGraphDayLabel(row, withYear) {
  const date = row.date;
  return `${date.getDate()} ${HISTORY_MONTHS[date.getMonth()]}${withYear ? ` ${date.getFullYear()}` : ''}`;
}

function historyGraphDraw(view, g) {
  const list = g.getSeries();
  const P = HISTORY_GRAPH_PAD;
  const height = g.height;
  const width = Math.max(240, Math.round(g.plot.clientWidth || 600));
  g.hideHover();
  if (!list.length) {
    g.empty.hidden = false;
    g.svg.style.display = 'none';
    g.geo = null;
    return;
  }
  g.empty.hidden = true;
  g.svg.style.display = '';
  const plotW = width - P.left - P.right;
  const plotH = height - P.top - P.bottom;
  const rows = view.axis.rows;
  const n = rows.length;
  const win = historyGraphWindow(view, g.key);
  const lo = win[0];
  const hi = win[1];
  const span = hi - lo;
  const i0 = Math.max(0, Math.ceil(lo));
  const i1 = Math.min(n - 1, Math.floor(hi));
  let ymax = 0;
  let ymin = Infinity;
  let minRange = 0;
  for (const s of list) {
    const cum = historyGraphCumulative(view, s);
    ymax = Math.max(ymax, cum[i1]);
    ymin = Math.min(ymin, i0 > 0 ? cum[i0 - 1] : 0);
    minRange = Math.max(minRange, s.minRange);
  }
  if (ymax - ymin < minRange) ymax = ymin + minRange;
  const X = i => P.left + (i - lo) / span * plotW;
  const Y = v => P.top + plotH - (v - ymin) / (ymax - ymin) * plotH;
  const withYear = n > 300;
  let svg = `<defs><clipPath id="hg-clip-${g.key}"><rect x="${P.left}" y="${P.top - 2}" width="${plotW}" height="${plotH + 4}"/></clipPath></defs>`;
  for (let k = 0; k <= HISTORY_GRAPH_GRID_Y; k++) {
    const v = ymin + (ymax - ymin) * k / HISTORY_GRAPH_GRID_Y;
    const y = Y(v).toFixed(1);
    svg += `<line class="${k === 0 ? 'hg-base' : 'hg-grid'}" x1="${P.left}" x2="${P.left + plotW}" y1="${y}" y2="${y}"/>`;
    svg += `<text class="hg-tick" x="${P.left - 8}" y="${(Number(y) + 3).toFixed(1)}" text-anchor="end">${list[0].format(v, ymax)}</text>`;
  }
  for (let j = 0; j < HISTORY_GRAPH_GRID_X; j++) {
    const idx = lo + span * j / (HISTORY_GRAPH_GRID_X - 1);
    const row = rows[Math.max(0, Math.min(n - 1, Math.round(idx)))];
    const x = X(idx).toFixed(1);
    svg += `<line class="hg-grid" x1="${x}" x2="${x}" y1="${P.top}" y2="${P.top + plotH}"/>`;
    const anchor = j === 0 ? 'start' : j === HISTORY_GRAPH_GRID_X - 1 ? 'end' : 'middle';
    svg += `<text class="hg-tick" x="${x}" y="${height - 5}" text-anchor="${anchor}">${historyGraphDayLabel(row, withYear)}</text>`;
  }
  svg += `<g clip-path="url(#hg-clip-${g.key})">`;
  const from = Math.max(0, Math.floor(lo) - 1);
  const to = Math.min(n - 1, Math.ceil(hi) + 1);
  const dots = i1 - i0 + 1 <= 120;
  const dotRadius = i1 - i0 + 1 <= 31 ? 3 : i1 - i0 + 1 <= 60 ? 2 : 1.5;
  const ends = [];
  for (const s of list) {
    const cum = historyGraphCumulative(view, s);
    const points = [];
    for (let i = from; i <= to; i++) points.push(`${X(i).toFixed(1)},${Y(cum[i]).toFixed(1)}`);
    svg += `<polyline class="hg-line" fill="none" stroke="${s.color}" points="${points.join(' ')}"/>`;
    if (dots) for (let i = i0; i <= i1; i++) svg += `<circle class="hg-dot" cx="${X(i).toFixed(1)}" cy="${Y(cum[i]).toFixed(1)}" r="${dotRadius}" fill="${s.color}"/>`;
    ends.push({ y: Y(cum[i1]), text: s.format(cum[i1]), color: s.color });
  }
  svg += '</g>';
  ends.sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 14) ends[i].y = ends[i - 1].y + 14;
  for (const e of ends) svg += `<text class="hg-end" x="${P.left + plotW + 6}" y="${(e.y + 3).toFixed(1)}" style="fill:${e.color}">${e.text}</text>`;
  svg += '<g class="hg-hover"></g>';
  g.svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  g.svg.innerHTML = svg;
  g.geo = { width, plotW, plotH, lo, hi, span, i0, i1, X, Y, list, withYear };
}

function historyGraphPointerX(g, event) {
  const rect = g.svg.getBoundingClientRect();
  const scale = rect.width > 0 ? g.geo.width / rect.width : 1;
  return (event.clientX - rect.left) * scale;
}

function historyGraphHover(view, g, event) {
  const geo = g.geo;
  if (!geo) return;
  const P = HISTORY_GRAPH_PAD;
  const rows = view.axis.rows;
  const raw = geo.lo + (historyGraphPointerX(g, event) - P.left) / geo.plotW * geo.span;
  const idx = Math.max(geo.i0, Math.min(geo.i1, Math.round(raw)));
  const x = geo.X(idx);
  let marks = `<line class="hg-cross" x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${P.top}" y2="${P.top + geo.plotH}"/>`;
  clearStatsElement(g.tip);
  g.tip.appendChild(createStatsElement('div', 'history-graph-tip-day', historyGraphDayLabel(rows[idx], true)));
  for (const s of geo.list) {
    const cum = historyGraphCumulative(view, s);
    const gain = cum[idx] - (idx > 0 ? cum[idx - 1] : 0);
    marks += `<circle class="hg-ring" cx="${x.toFixed(1)}" cy="${geo.Y(cum[idx]).toFixed(1)}" r="5" stroke="${s.color}"/>`;
    const row = createStatsElement('div', 'history-graph-tip-row');
    const dot = createStatsElement('span', 'history-graph-dot is-on');
    dot.style.setProperty('--c', s.color);
    row.appendChild(dot);
    row.appendChild(createStatsElement('span', 'history-graph-tip-name', s.full));
    row.appendChild(createStatsElement('strong', '', s.format(cum[idx])));
    if (gain > 0) row.appendChild(createStatsElement('span', 'history-graph-tip-gain', `+${s.format(gain)}`));
    g.tip.appendChild(row);
  }
  g.svg.querySelector('.hg-hover').innerHTML = marks;
  g.tip.hidden = false;
  const tipWidth = g.tip.offsetWidth || 160;
  g.tip.style.left = `${Math.round(x > geo.width * 0.6 ? x - tipWidth - 12 : x + 12)}px`;
  g.tip.style.top = `${P.top + 4}px`;
}

function historyGraphWheel(view, g, event) {
  event.preventDefault();
  event.stopPropagation();
  if (!g.geo) return;
  const P = HISTORY_GRAPH_PAD;
  const frac = Math.max(0, Math.min(1, (historyGraphPointerX(g, event) - P.left) / g.geo.plotW));
  const win = historyGraphWindow(view, g.key);
  const span = win[1] - win[0];
  const nextSpan = span * (event.deltaY < 0 ? 0.87 : 1.15);
  const anchor = win[0] + frac * span;
  const lo = anchor - frac * nextSpan;
  historyGraphSetWindow(view, g.key, [lo, lo + nextSpan]);
  historyGraphDraw(view, g);
}

function historyGraphAttach(view, g) {
  let drag = null;
  g.plot.style.touchAction = 'none';
  g.plot.addEventListener('wheel', e => historyGraphWheel(view, g, e), { passive: false });
  g.plot.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !g.geo) return;
    drag = { x: historyGraphPointerX(g, e), win: historyGraphWindow(view, g.key), id: e.pointerId };
    g.plot.setPointerCapture?.(e.pointerId);
    g.plot.classList.add('is-dragging');
    g.hideHover();
  });
  g.plot.addEventListener('pointermove', e => {
    if (!g.geo) return;
    if (!drag) { historyGraphHover(view, g, e); return; }
    const shift = (historyGraphPointerX(g, e) - drag.x) / g.geo.plotW * (drag.win[1] - drag.win[0]);
    historyGraphSetWindow(view, g.key, [drag.win[0] - shift, drag.win[1] - shift]);
    historyGraphDraw(view, g);
  });
  const end = () => { drag = null; g.plot.classList.remove('is-dragging'); };
  g.plot.addEventListener('pointerup', end);
  g.plot.addEventListener('pointercancel', end);
  g.plot.addEventListener('pointerleave', () => { if (!drag) g.hideHover(); });
}

function historyGraphCard(view, key, title, getSeries) {
  const section = createStatsSection(title, '');
  const plot = createStatsElement('div', 'history-graph-plot');
  const height = HISTORY_GRAPH_HEIGHTS[key];
  plot.style.height = `${height}px`;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'history-graph');
  const empty = createStatsElement('div', 'variation-empty history-graph-empty', 'Pick a line below.');
  empty.hidden = true;
  const tip = createStatsElement('div', 'history-graph-tip');
  tip.hidden = true;
  plot.append(svg, empty, tip);
  section.appendChild(plot);
  const g = { key, height, plot, svg, empty, tip, getSeries, geo: null, summary: section.querySelector('.variation-range') };
  g.hideHover = () => {
    tip.hidden = true;
    const hover = svg.querySelector('.hg-hover');
    if (hover) hover.innerHTML = '';
  };
  historyGraphAttach(view, g);
  view.graphs.push(g);
  return { section, g };
}

function historyGraphSummary(g) {
  const list = g.getSeries();
  if (g.summary) g.summary.textContent = list.length === 0 ? '' : list.length === 1 ? list[0].full : `${list.length} lines, one shared scale`;
}

function historyGraphPicker(view, g) {
  const picker = createStatsElement('div', 'history-graph-picker');
  const buttons = [];
  const refresh = () => {
    for (const [id, button] of buttons) {
      const on = statsDrawerState.historyPicked.includes(id);
      button.classList.toggle('is-on', on);
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  };
  for (const groups of HISTORY_GROUP_COLUMNS) {
    const column = createStatsElement('div', 'history-graph-pick-col');
    for (const group of groups) {
      const block = createStatsElement('div', 'history-graph-pick-group');
      block.appendChild(createStatsElement('div', 'history-graph-pick-label', HISTORY_GROUP_LABELS[group]));
      for (const s of HISTORY_COUNT_SERIES.filter(item => item.group === group)) {
        const cum = historyGraphCumulative(view, s);
        const button = createStatsElement('button', 'history-graph-pick');
        button.type = 'button';
        const dot = createStatsElement('span', 'history-graph-dot');
        dot.style.setProperty('--c', s.color);
        button.append(dot, createStatsElement('span', 'history-graph-pick-name', s.label), createStatsElement('span', 'history-graph-pick-total', formatHistoryCount(cum[cum.length - 1])));
        button.addEventListener('click', () => {
          const picked = statsDrawerState.historyPicked;
          const at = picked.indexOf(s.id);
          if (at >= 0) picked.splice(at, 1); else picked.push(s.id);
          refresh();
          historyGraphSummary(g);
          historyGraphDraw(view, g);
        });
        buttons.push([s.id, button]);
        block.appendChild(button);
      }
      column.appendChild(block);
    }
    picker.appendChild(column);
  }
  refresh();
  return picker;
}

let historyGraphObserver = null;
let historyGraphActiveView = null;

function watchHistoryGraphWidth(view) {
  historyGraphActiveView = view;
  if (typeof ResizeObserver !== 'function') return;
  if (!historyGraphObserver) {
    historyGraphObserver = new ResizeObserver(() => {
      const active = historyGraphActiveView;
      if (!active || !active.root.isConnected) return;
      const width = active.root.clientWidth;
      if (!width || width === active.lastWidth) return;
      active.lastWidth = width;
      active.graphs.forEach(g => historyGraphDraw(active, g));
    });
  }
  historyGraphObserver.disconnect();
  historyGraphObserver.observe(view.root);
}

function renderHistoryView(container) {
  const axis = historyGraphAxis();
  if (!axis) { appendStatsEmpty(container, 'No data yet'); return; }
  const view = { axis, cache: {}, graphs: [], root: container, lastWidth: 0, updateRange: null };

  const top = createStatsElement('div', 'history-graph-top');
  top.appendChild(createStatsElement('span', 'history-graph-hint', 'Scroll to zoom, drag to pan, hover for the values on a day.'));
  const range = createStatsElement('div', 'history-graph-range');
  const rangeButtons = [['7d', '7D'], ['30d', '30D'], ['all', 'All']].map(([value, label]) => {
    const button = createStatsElement('button', 'history-graph-range-button', label);
    button.type = 'button';
    button.addEventListener('click', () => {
      statsDrawerState.historyRange = value;
      statsDrawerState.historyWindows = { counts: null, distance: null, time: null };
      view.updateRange();
      view.graphs.forEach(g => historyGraphDraw(view, g));
    });
    range.appendChild(button);
    return [value, button];
  });
  view.updateRange = () => {
    const w = statsDrawerState.historyWindows;
    const free = !w.counts && !w.distance && !w.time;
    for (const [value, button] of rangeButtons) {
      const on = free && statsDrawerState.historyRange === value;
      button.classList.toggle('is-selected', on);
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  };
  top.appendChild(range);
  container.appendChild(top);

  const counts = historyGraphCard(view, 'counts', 'Counts', () => HISTORY_COUNT_SERIES.filter(s => statsDrawerState.historyPicked.includes(s.id)));
  counts.section.appendChild(historyGraphPicker(view, counts.g));
  const distance = historyGraphCard(view, 'distance', 'Distance', () => [HISTORY_DISTANCE_SERIES]);
  const time = historyGraphCard(view, 'time', 'Time on app', () => [HISTORY_TIME_SERIES]);
  for (const card of [counts, distance, time]) container.appendChild(card.section);
  view.updateRange();
  view.graphs.forEach(g => { historyGraphSummary(g); historyGraphDraw(view, g); });
  watchHistoryGraphWidth(view);
}
```

### 5.3 One view key for History `js/app/11-stats-drawer.js`

Find:
```
const viewKey = [statsDrawerState.mode, statsDrawerState.historyView].join('|');
```
Replace with:
```
const viewKey = statsDrawerState.mode;
```

### 5.4 No History subnav `js/app/11-stats-drawer.js`

Find:
```
    renderHistorySubviewNavigation(subnav);
    renderHistoryView(content);
```
Replace with:
```
    renderHistoryView(content);
```

### 5.5 State fields `js/app/04-shape-hud.js`

Find:
```
  historyView: 'overview',
  historyRange: '30d',
  historyMetric: 'strokes',
  historyShape: 'Triangle',
  historyCoverageMetric: 'direction',
```
Replace with:
```
  historyRange: '30d',
  historyPicked: ['strokes'],
  historyWindows: { counts: null, distance: null, time: null },
```

### 5.6 Redraw History when a prompt completes `js/app/06-prompt-lifecycle.js`

Find:
```
if (statsDrawerState.mode === 'history' && statsDrawerState.historyView === 'prompts') renderStatsDrawer();
```
Replace with:
```
if (statsDrawerState.mode === 'history') renderStatsDrawer();
```

### 5.7 Replace the History bar-chart rules with the graph rules `css/utility-views.css`

Find:
```
/* Utility views: History charts, Settings parts, Shortcuts, Rules and the notes box. They are drawn inside the stats modal or the Settings modal. */
```
Replace with:
```
/* Utility views: History graphs, Settings parts, Shortcuts, Rules and the notes box. They are drawn inside the stats modal or the Settings modal. */
```

Find:
```
.history-chart {
  height: 64px;
  display: flex;
  align-items: flex-end;
  gap: 1px;
  margin-top: 8px;
  padding: 0;
  border-bottom: 1px solid var(--panel-border);
  overflow: hidden;
}

.history-chart .variation-empty {
  align-self: center;
  width: 100%;
}

.history-bar-slot {
  flex: 1 1 0;
  min-width: 1px;
  height: 64px;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  cursor: default;
}

.history-bar {
  width: 100%;
  min-width: 1px;
  min-height: 1px;
  border-radius: 2px 2px 0 0;
  background: currentColor;
  opacity: var(--opacity-mark);
  transition: opacity 90ms var(--ease-out-quart);
}

.history-bar-slot:hover .history-bar { opacity: 1; }
```
Replace with:
```
/* History graphs (section 14 of docs/DESIGN_LANGUAGE.md). Line colours are set by script. */
.history-graph-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.history-graph-hint {
  font-size: var(--font-xs);
  opacity: var(--opacity-faint);
}

.history-graph-range {
  display: flex;
  flex: 0 0 auto;
  gap: 10px;
}

.history-graph-range-button {
  appearance: none;
  padding: 2px 0;
  border: 0;
  background: transparent;
  color: var(--text-color);
  font: inherit;
  font-size: var(--font-xs);
  font-weight: 600;
  opacity: var(--opacity-faint);
  cursor: pointer;
  transition: opacity 90ms var(--ease-out-quart);
}

.history-graph-range-button:hover,
.history-graph-range-button:focus-visible {
  opacity: var(--opacity-muted);
}

.history-graph-range-button.is-selected {
  opacity: 1;
}

.history-graph-plot {
  position: relative;
  margin-top: 8px;
  cursor: crosshair;
  user-select: none;
}

.history-graph-plot.is-dragging {
  cursor: grabbing;
}

.history-graph {
  display: block;
  width: 100%;
  height: 100%;
}

.history-graph text {
  font-family: var(--font-body);
  font-size: var(--font-xs);
}

.history-graph .hg-tick {
  fill: var(--text-color);
  opacity: var(--opacity-faint);
}

.history-graph .hg-end {
  font-weight: 600;
}

.history-graph .hg-base {
  stroke: var(--panel-border);
  stroke-width: 1;
}

.history-graph .hg-grid {
  stroke: var(--divider);
  stroke-width: 1;
}

.history-graph .hg-cross {
  stroke: var(--border-strong);
  stroke-width: 1;
}

.history-graph .hg-line {
  stroke-width: 1.5;
  stroke-linejoin: round;
  stroke-linecap: round;
  opacity: var(--opacity-secondary);
}

.history-graph .hg-dot {
  opacity: var(--opacity-secondary);
}

.history-graph .hg-ring {
  fill: var(--surface-2);
  stroke-width: 1.5;
}

.history-graph-empty {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  padding: 0;
}

.history-graph-empty[hidden],
.history-graph-tip[hidden] {
  display: none;
}

.history-graph-tip {
  position: absolute;
  z-index: 2;
  padding: 8px 10px;
  border: 1px solid var(--border-strong);
  border-radius: 6px;
  background: var(--panel-bg-solid);
  box-shadow: var(--shadow-panel);
  font-size: var(--font-xs);
  white-space: nowrap;
  pointer-events: none;
}

.history-graph-tip-day {
  margin-bottom: 4px;
  opacity: var(--opacity-muted);
}

.history-graph-tip-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 2px;
}

.history-graph-tip-name {
  margin-right: 12px;
  opacity: var(--opacity-muted);
}

.history-graph-tip-gain {
  opacity: var(--opacity-faint);
}

.history-graph-picker {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--divider);
}

.history-graph-pick-group + .history-graph-pick-group {
  margin-top: 12px;
}

.history-graph-pick-label {
  margin-bottom: 4px;
  font-size: var(--font-xs);
  opacity: var(--opacity-faint);
}

.history-graph-pick {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  margin-top: 4px;
  padding: 4px 8px;
  border: 1px solid var(--panel-border);
  border-radius: 6px;
  background: var(--surface-1);
  color: var(--text-color);
  font: inherit;
  font-size: var(--font-sm);
  text-align: left;
  opacity: var(--opacity-muted);
  cursor: pointer;
  transition: background-color 90ms var(--ease-out-quart), opacity 90ms var(--ease-out-quart);
}

.history-graph-pick:hover,
.history-graph-pick:focus-visible {
  background: var(--surface-2);
}

.history-graph-pick.is-on {
  background: var(--surface-3);
  opacity: 1;
}

.history-graph-pick-name {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.history-graph-pick-total {
  font-variant-numeric: tabular-nums;
  opacity: var(--opacity-faint);
}

.history-graph-dot {
  flex: 0 0 auto;
  width: 8px;
  height: 8px;
  box-sizing: border-box;
  border: 1.5px solid var(--c);
  border-radius: 50%;
}

.history-graph-dot.is-on,
.history-graph-pick.is-on .history-graph-dot {
  background: var(--c);
}

@media (max-width: 640px) {
  .history-graph-picker { grid-template-columns: minmax(0, 1fr); }
}
```

### 5.8 Drop the old History selectors from the strip rules `css/stats-modal.css`

Find:
```
/* Strips: the one segmented control for every selector (subview strip, History range and metric, shape picker, map-mode picker). */
```
Replace with:
```
/* Strips: the one segmented control for every selector (subview strip, shape picker, map-mode picker). */
```

Find:
```
.stats-subnav, .history-range-selector, .history-metric-selector, .stats-map-modes { display:flex; flex-wrap:wrap; gap:2px; box-sizing:border-box; padding:3px; border:1px solid var(--panel-border); border-radius:8px; background:var(--surface-1); }
```
Replace with:
```
.stats-subnav, .stats-map-modes { display:flex; flex-wrap:wrap; gap:2px; box-sizing:border-box; padding:3px; border:1px solid var(--panel-border); border-radius:8px; background:var(--surface-1); }
```

Find:
```
.variation-section > .history-metric-selector, .variation-section > .stats-map-modes { margin-top:8px; }
```
Replace with:
```
.variation-section > .stats-map-modes { margin-top:8px; }
```

### 5.9 Design language: strip and chart lines, the colour exception, a new section 14 `docs/DESIGN_LANGUAGE.md`

Find:
```
- **Strip.** One segmented control for every selector, `.stats-subnav-button` buttons in a flex strip: 1px `--panel-border`, 8px radius, `--surface-1`, 3px padding, 2px gap; buttons 6px radius, `--font-sm`, 600, `--opacity-muted` idle, `--surface-2` hover and focus, `--surface-3` selected. The subview strip sits above the scroll area; a view-wide strip (History range, map mode) is the first thing in the scroll area; a strip that applies to one card sits inside that card.
```
Replace with:
```
- **Strip.** One segmented control for every selector, `.stats-subnav-button` buttons in a flex strip: 1px `--panel-border`, 8px radius, `--surface-1`, 3px padding, 2px gap; buttons 6px radius, `--font-sm`, 600, `--opacity-muted` idle, `--surface-2` hover and focus, `--surface-3` selected. The subview strip sits above the scroll area; a view-wide strip (map mode) is the first thing in the scroll area; a strip that applies to one card sits inside that card.
```

Find:
```
- **Chart.** Bar plots are 64px high with a `--panel-border` baseline; bars are at most 62px high; History bars have no width cap: they share the plot width, so fewer bars (7D) are wider than many (All); marks use `--opacity-mark`, and go to full strength on hover. Meters and tracks are 6px pills on `--surface-2`. The direction rose is 200px (160px under 640px wide).
```
Replace with:
```
- **Chart.** Bar plots are 64px high with a `--panel-border` baseline; bars are at most 62px high; History is drawn as graphs, see section 14; marks use `--opacity-mark`, and go to full strength on hover. Meters and tracks are 6px pills on `--surface-2`. The direction rose is 200px (160px under 640px wide).

## 14. History graphs

The History view is three stacked cards, Counts, Distance and Time on app (the card spec of section 13). Each plots a lifetime total that only grows: one point per day, joined by a line, on a grid. Code: `js/app/09-history-views.js`; styles: `css/utility-views.css`.

- **Plot.** Heights 260px (Counts) and 150px (Distance, Time). Padding inside the plot: 54px left (axis labels), 76px right (end labels), 8px top, 20px bottom (day labels). The y axis starts at the lowest value in the visible window; the unit of Distance and Time is chosen from the largest value on the axis.
- **Marks.** Lines are 1.5px at `--opacity-secondary`. Dots show only when 120 days or fewer are visible: radius 3px up to 31 days, 2px up to 60, 1.5px above. Grid lines are `--divider`, the baseline is `--panel-border`, the hover crosshair is `--border-strong`, and the ring on a hovered point is filled `--surface-2` with the line colour as its stroke. Axis labels are `--font-xs` at `--opacity-faint`; the end label of a line is `--font-xs`, 600, in the line's colour.
- **Hover.** The tooltip is the chart tooltip of section 13 (`--panel-bg-solid`, `--border-strong`, `--shadow-panel`, 6px radius, `--font-xs`): the day, then one row per visible line (dot, name, total, `+gain` at `--opacity-faint`). It flips to the left of the crosshair past 60% of the width.
- **Range switch.** Plain text at the top right of the view, `--font-xs`, 600: `--opacity-faint` idle, `--opacity-muted` on hover and focus, full when selected, 90ms ease-out quart. It is the one selector that is not a strip (the owner chose the quieter look). No button is selected once a graph has been zoomed or panned on its own.
- **Picker.** Three columns (one under 640px wide). A button follows the list-button spec of section 13 (`--surface-1`, 1px `--panel-border`, 6px radius, `--font-sm`, 4px apart, `--surface-2` on hover, `--surface-3` when on). It holds a dot, the name and the all-time total (`--opacity-faint`). The dot is a ring in the line's colour when off and filled when on. Group labels are `--font-xs` at `--opacity-faint` in sentence case (a deliberate exception to the uppercase labels).
- **Colours.** The line colours are set by script (`HISTORY_COUNT_SERIES`, `HISTORY_PROMPT_SERIES`, `HISTORY_SHAPE_SERIES`, `HISTORY_FORM_SERIES` in `js/app/09-history-views.js`), like the other drawn colours in section 8. Strokes, Distance and Time on app are `--text-color` white. The other colours are placeholders until the owner approves a set; several are reused between groups, and the tooltip names every line.
- **Motion.** Only the 90ms hover changes above. The graph itself never animates.
- **Wheel and drag.** The wheel over a graph zooms that graph (it does not scroll the panel) and a primary-button drag pans it. The graph sets `touch-action: none`.
```

Find:
```
`.stats-title-fade`) are extra elements in `index.html` for the reason in section 10.
```
Replace with:
```
`.stats-title-fade`) are extra elements in `index.html` for the reason in section 10.
- **History graph colours:** the line colours of the Counts graph (and the dots in its picker) are set by script in `js/app/09-history-views.js`, not by these variables. Placeholders until the owner approves a set; see section 14.
```

### 5.10 Overview: History is graphs `docs/PROJECT_OVERVIEW.md`

Find:
```
- **Completed tally.** The card no longer lists completed counts. The tally (**Line, Corner, Triangle, Rectangle, Circle, Arch, Spiral, Figure-8, Parallel lines, Relationship, Composition, 3D form, Total**) is in the stats modal, History → Prompts, as the card **Completed by type** (all time, it ignores the range strip). The chips still show their own counts. The tally itself is unchanged (`promptTallyRows`, `js/app/05-prompt-card.js`; drawn by `renderHistoryPrompts`, `js/app/09-history-views.js`).
```
Replace with:
```
- **Completed tally.** The card does not list completed counts, and the stats modal no longer shows the tally as a list: the History tab graphs the same counts per day (Counts → Prompts completed, one line per type). The chips still show their own counts. `promptTallyRows` (`js/app/05-prompt-card.js`) is no longer called.
```

Find:
```
| `history` | Stats button, or the rail | History (subviews Overview, Shapes, Coverage, Prompts) |
```
Replace with:
```
| `history` | Stats button, or the rail | History (three graphs: Counts, Distance, Time on app) |
```

Find:
```
- **History** has ranges **7D**, **30D** and **All** (`js/app/09-history-views.js`). Its bar charts have no width cap, so the bars are wider the fewer there are (7D wide, 30D medium, All thin).
```
Replace with:
```
- **History** (`js/app/09-history-views.js`) is three stacked graphs, each a lifetime total with one point per day: **Counts** (a picker of lines: Strokes by default; Corners, Relationships, Skipped, Stopped, Prompts completed in total and per type, shapes and 3D forms; all on one shared y axis), **Distance** (cm, m or km) and **Time on app** (min, h or d, active time). A plain-text **7D / 30D / All** switch sets the three windows; then the wheel zooms and a drag pans each graph on its own. Hovering snaps to the nearest day and shows every visible line's total and its gain (`+gain`). The y axis starts at the lowest value in the visible window. The picked lines and the windows are kept until the page is reloaded and are not stored. Values: `docs/DESIGN_LANGUAGE.md` section 14.
```

Find:
```
3. A view that has subviews (History) draws its subview buttons first.
```
Replace with:
```
3. History has no subviews; it is one view of three graphs.
```

Find:
```
| `css/utility-views.css` | History charts, Settings parts, Shortcuts, Rules and the notes box |
```
Replace with:
```
| `css/utility-views.css` | History graphs, Settings parts, Shortcuts, Rules and the notes box |
```

Find:
```
| Stats views (cards, strips, rows, charts) (`08-stats-views.js`, `09-history-views.js`, `07-stats-distributions.js`, `19-rules-notes.js`, `css/stats-views.css`, `css/utility-views.css`) | open each view (History, Line directions, Corner angles, Rules) at full width and at about 400 px: every view is cards on `--surface-1` with Passion One heads; each selector is one strip with the selected button on `--surface-3`; totals are hairline rows with the headline number at 30px; charts are 64px high with bars at most 62px, and meters are 6px; nothing overflows and no number, label or order has changed. |
```
Replace with:
```
| Stats views (cards, strips, rows, charts) (`08-stats-views.js`, `09-history-views.js`, `07-stats-distributions.js`, `19-rules-notes.js`, `css/stats-views.css`, `css/utility-views.css`) | open each view (History, Line directions, Corner angles, Rules) at full width and at about 400 px: every view is cards on `--surface-1` with Passion One heads; each selector is one strip with the selected button on `--surface-3`; totals are hairline rows with the headline number at 30px; the bar plots in the other views are 64px high with bars at most 62px, and meters are 6px; nothing overflows and no number, label or order has changed. |
```

Find:
```
| History (`09-history-views.js`, `history-stats.js`) | the 7D, 30D and All ranges (the bars are widest on 7D, narrower on 30D, thinnest on All, with no gaps wider than 1px between them); the Overview, Shapes, Coverage and Prompts subviews (Prompts has a Completed by type card with the all-time tally, which goes up after a completed prompt while the view is open); a count after drawing a shape. |
```
Replace with:
```
| History (`09-history-views.js`, `history-stats.js`) | see section 7 of `docs/implementation-plans/ART_TRAINER_HISTORY_GRAPHS_PLAN.md` for the full list: three graphs, the picker, 7D / 30D / All, wheel zoom and drag pan per graph, hover with `+gain`, units on Distance and Time, a reset emptying a line, no error in the console. |
```

Find:
```
- **Unreachable stats code.** The shape Overview, Distribution and Map views and the Relationships view were taken out of the interface (no rail button, no HUD click). Their data is still collected and still in backups, the Settings reset rows for it still work, and their render functions (`renderShapeOverviewView`, `renderShapeDistributionView`, `renderShapeMapView`, `renderRelationshipsView` and helpers) and CSS are still in the files, unused. They go when the owner decides what the stats will track and show.
```
Replace with:
```
- **Unreachable stats code.** The shape Overview, Distribution and Map views and the Relationships view were taken out of the interface (no rail button, no HUD click). Their data is still collected and still in backups, the Settings reset rows for it still work, and their render functions (`renderShapeOverviewView`, `renderShapeDistributionView`, `renderShapeMapView`, `renderRelationshipsView` and helpers) and CSS are still in the files, unused. They go when the owner decides what the stats will track and show.
- **History graphs start at zero.** The graphs sum the days that are recorded, so a line starts at 0 on the first recorded day; the lifetime total from before the history existed is not drawn. Per-type prompt history and active time exist only from the version that added them (`docs/implementation-plans/ART_TRAINER_HISTORY_TRACKER_PLAN.md`), so the Prompts completed Total line can be higher than the sum of the type lines for earlier days.
- **Coverage, the Lines total and the Completed-by-type list are no longer shown anywhere.** The data is still collected and backed up (`coverageSnapshot`, direction runs, the prompt tally). Their code in the stats files (`promptTallyRows`) is unused.
```

Find:
```
- `09-history-views.js` — stats modal: History views (the Relationships view code is no longer reachable).
```
Replace with:
```
- `09-history-views.js` — stats modal: the History graphs (`renderHistoryView`, `historyGraphDraw`, the picker; the Relationships view code is no longer reachable).
```

### 5.11 Version `config.js`

Edit by hand as in section 2 (raise the minor by one, patch to 0). Nothing else in that file changes.

## 6. Do not

- Do not edit `js/stats/history-stats.js` or any other store. The graphs only read `historyStats.snapshot()`.
- Do not touch the Relationship code at the end of `09-history-views.js`, `historyDayDate`, `renderThreeWaySubnav`, or the Line directions and Corner angles views.
- Do not store the picked lines or the windows (no new key, no preferences field, nothing in backups).
- Do not add a goal line, a target, a mark, a colour that means good or bad, or any comparison between days. The graphs describe; they never judge.
- Do not add a variable, a font, `backdrop-filter`, `prefers-reduced-motion` handling, or an animation. All values are from `docs/DESIGN_LANGUAGE.md`.
- Do not add a build step, a module, a library or any network use.
- Do not commit.

## 7. Hand tests

1. Open Stats. History opens straight on three cards (Counts, Distance, Time on app); there is no strip of subviews above them and no old bar chart. The rail still lists Line directions, Corner angles, History, Rules, Shortcuts, and the first two still work.
2. Counts shows one white line (Strokes) with dots, a grid, four y ticks, six day labels and the lifetime total at the line's right end. Draw a few strokes (wait a moment): the number at the end goes up after the next redraw (switch away and back).
3. Click Corners in the picker: a second line appears, the card head says "2 lines, one shared scale", the two lines share one axis (the smaller one sits lower). Click Strokes off and Corners off: the plot says "Pick a line below.". Turn them on again.
4. Hover the Counts graph: a crosshair snaps to the nearest day, a ring marks each line, and a tooltip shows the day, each line's name and total, and `+gain` when something was drawn that day. Near the right edge the tooltip flips to the left. Leaving the graph clears it.
5. The wheel over Counts zooms Counts only (Distance and Time stay as they were) and the panel does not scroll; the wheel over a card's head or the picker scrolls the panel as before. A drag on a graph pans just that graph. After zooming one graph no 7D / 30D / All button is highlighted.
6. Click 7D, 30D, All: all three graphs move to that window and the clicked button is highlighted. At 7D the points are far apart with big dots; at All there are no dots when more than 120 days are visible and the labels carry a year when the history is longer than 300 days.
7. Distance reads in cm, m or km as it grows (the same steps as the HUD used to show), and all of its y ticks share one unit. Time on app reads in min, h or d the same way. With no activity on the first days both start at 0.
8. Complete a prompt while History is open: the view redraws, keeps the picked lines and windows, and the Prompts completed lines go up. Settings → Reset data → Strokes is not a history reset, but Historical statistics or Reset all counters empties the lines (the graph starts again from zero).
9. Open the picker's Prompts completed column: every type has a line; the total is at least the sum of the types for old days (older prompts were not split by type).
10. At a window about 400 px wide: the picker is one column, nothing overflows sideways, and the graphs still draw (end labels may sit close; report anything cut off rather than fixing it).
11. Reload: the app keeps working; History shows Strokes only on the 30D window again (nothing was stored). With a fresh profile (no history) the tab says "No data yet".
12. The console shows no error with the modal open, resized, and closed.
