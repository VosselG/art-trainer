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

