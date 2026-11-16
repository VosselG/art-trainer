function renderHistorySubviewNavigation(nav) {
  renderThreeWaySubnav(nav, [['overview','Overview'],['shapes','Shapes'],['coverage','Coverage'],['prompts','Prompts']], statsDrawerState.historyView, value => {
    statsDrawerState.historyView = value;
    renderStatsDrawer();
  });
}

function renderRelationshipSubviewNavigation(nav) {
  renderThreeWaySubnav(nav, [['overview','Overview'],['pairs','Pairs'],['canvas','Canvas']], statsDrawerState.relationshipView, value => {
    statsDrawerState.relationshipView = value;
    renderStatsDrawer();
  });
}

function historyDayDate(dayKey) {
  const parts = String(dayKey).split('-').map(Number);
  return parts.length === 3 && parts.every(Number.isFinite) ? new Date(parts[0], parts[1] - 1, parts[2]) : null;
}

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

function relationshipPairLabel(key) { return String(key).split('|').map(shapeDisplayName).join(' + '); }
function relationshipContainmentLabel(key) { const [a, b] = String(key).split('>'); return `${shapeDisplayName(a)} contains ${shapeDisplayName(b)}`; }
function attachRelationshipTooltip(element, text) {
  if (!element || !text) return element;
  element.setAttribute?.('aria-label', text);
  element.addEventListener('mouseenter', e => showVariationBarTooltip(text, e));
  element.addEventListener('mousemove', positionVariationBarTooltip);
  element.addEventListener('mouseleave', () => hideVariationBarTooltip());
  return element;
}
function renderRelationshipsOverview(container) {
  const stats = shapeRelationshipStats.snapshot();
  const heroCard=createStatsCard();
  appendStatsTotal(heroCard,'Relationships',Number(stats.totalRelationships||0).toLocaleString()).classList?.add('is-hero');
  container.appendChild(heroCard);
  const byType=createStatsSection('By type','');
  for (const relation of ShapeRelationshipStats.RELATIONS) appendStatsTotal(byType, relation[0].toUpperCase()+relation.slice(1), Number(stats.relationTotals[relation]||0).toLocaleString());
  container.appendChild(byType);
  const section=createStatsSection('Shape pairs','');
  const pairs=Object.entries(stats.pairTotals||{}).sort((a,b)=>b[1]-a[1]);
  if(!pairs.length)section.appendChild(createStatsElement('div','variation-empty','No data yet'));
  for(const [pair,count] of pairs){const row=createStatsElement('button','relationship-pair-row');row.type='button';row.appendChild(createStatsElement('span','',relationshipPairLabel(pair)));row.appendChild(createStatsElement('span','',Number(count).toLocaleString()));attachRelationshipTooltip(row,`${Number(count).toLocaleString()} relationship${count===1?'':'s'} · ${relationshipPairLabel(pair)}`);row.addEventListener('click',()=>{statsDrawerState.relationshipPair=pair;statsDrawerState.relationshipView='pairs';renderStatsDrawer();});section.appendChild(row);}container.appendChild(section);
}

function allRelationshipPairs() {
  const s=ShapeCounts.SHAPES, out=[]; for(let i=0;i<s.length;i++)for(let j=i;j<s.length;j++)out.push([s[i],s[j]].sort().join('|')); return [...new Set(out)].sort();
}
function renderRelationshipsPairs(container) {
  const stats=shapeRelationshipStats.snapshot(); const selector=createStatsElement('div','relationship-pair-list');
  const pairs=allRelationshipPairs(); if(!statsDrawerState.relationshipPair||!pairs.includes(statsDrawerState.relationshipPair))statsDrawerState.relationshipPair=pairs[0];
  for(const pair of pairs){const count=Number(stats.pairTotals[pair]||0);const b=createStatsElement('button',`relationship-pair-row${statsDrawerState.relationshipPair===pair?' is-selected':''}`);b.type='button';b.appendChild(createStatsElement('span','',relationshipPairLabel(pair)));b.appendChild(createStatsElement('span','',count.toLocaleString()));attachRelationshipTooltip(b,`${count.toLocaleString()} relationship${count===1?'':'s'} · ${relationshipPairLabel(pair)}`);b.addEventListener('click',()=>{statsDrawerState.relationshipPair=pair;renderStatsDrawer();});selector.appendChild(b);}const listCard=createStatsSection('Shape pairs','');listCard.appendChild(selector);container.appendChild(listCard);
  const pair=statsDrawerState.relationshipPair,row=stats.pairRelations[pair]||{};const section=createStatsSection(relationshipPairLabel(pair),'');
  for(const rel of ShapeRelationshipStats.RELATIONS){const count=Number(row[rel]||0);const relRow=appendCoverageRow(section,rel[0].toUpperCase()+rel.slice(1),count.toLocaleString());attachRelationshipTooltip(relRow,`${count.toLocaleString()} relationship${count===1?'':'s'} · ${rel}`);}
  if((row.contains||0)>0){const [a,b]=pair.split('|');for(const key of new Set([`${a}>${b}`,`${b}>${a}`])){const count=Number(stats.containmentDirections[key]||0);if(count>0){const containmentRow=appendCoverageRow(section,relationshipContainmentLabel(key),count.toLocaleString());attachRelationshipTooltip(containmentRow,`${count.toLocaleString()} relationship${count===1?'':'s'} · ${relationshipContainmentLabel(key)}`);}}}
  container.appendChild(section);
}

function renderRelationshipsCanvas(container) {
  const groups=shapeRelationshipStats.connectedGroups();
  const totalCard=createStatsCard();
  appendStatsTotal(totalCard,'Shapes on canvas',Number(shapeRelationshipStats.canvasSnapshot().instances.length||0).toLocaleString());
  appendStatsTotal(totalCard,'Groups',groups.length.toLocaleString());
  container.appendChild(totalCard);
  if(!groups.length){appendStatsEmpty(container,'No shape groups on this canvas');return;}
  groups.forEach((group,index)=>{const section=createStatsSection(`Group ${index+1}`,`${group.relationshipCount} relationship${group.relationshipCount===1?'':'s'}`);const line=createStatsElement('div','relationship-composition');for(const shape of ShapeCounts.SHAPES){const n=group.composition[shape]||0;if(n>0){const sym=createStatsElement('span','',`${shape==='Triangle'?'△':shape==='Square'?'□':'○'} ${n}`);sym.title=shapeDisplayName(shape);line.appendChild(sym);}}section.appendChild(line);container.appendChild(section);});
}
function renderRelationshipsView(container){if(statsDrawerState.relationshipView==='pairs')renderRelationshipsPairs(container);else if(statsDrawerState.relationshipView==='canvas')renderRelationshipsCanvas(container);else renderRelationshipsOverview(container);}

