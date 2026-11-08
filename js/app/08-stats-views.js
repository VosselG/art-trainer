function clearStatsElement(element) {
  if (!element) return;
  element.innerHTML = '';
  // The runtime test DOM uses an Array for children; real DOM uses an
  // HTMLCollection and is already cleared by innerHTML above.
  if (Array.isArray(element.children)) element.children.length = 0;
}

function createStatsElement(tag, className = '', text = null) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== null && text !== undefined) element.textContent = String(text);
  return element;
}

function appendStatsTotal(container, labelText, valueText) {
  const row = createStatsElement('div', 'stats-total-row');
  row.appendChild(createStatsElement('span', 'stats-total-label', labelText));
  row.appendChild(createStatsElement('strong', 'stats-total-value', valueText));
  container.appendChild(row);
  return row;
}

function createStatsSection(titleText, summaryText = '') {
  const section = createStatsElement('div', 'variation-section');
  const head = createStatsElement('div', 'variation-section-head');
  head.appendChild(createStatsElement('span', '', titleText));
  head.appendChild(createStatsElement('span', 'variation-range', summaryText));
  section.appendChild(head);
  return section;
}

function shapeObservedSizeText(stats) {
  return stats && stats.size && stats.size.count > 0
    ? `${formatVariationNumber(stats.size.min, 1)} – ${formatVariationNumber(stats.size.max, 1)} px`
    : 'No samples yet';
}

function shapeObservedProportionText(stats) {
  return stats && stats.proportion && stats.proportion.count > 0
    ? `${formatVariationNumber(stats.proportion.min, 2)}:1 – ${formatVariationNumber(stats.proportion.max, 2)}:1`
    : 'No samples yet';
}

function shapeRotationSummaryText(stats) {
  const defined = Number(stats && stats.rotation ? stats.rotation.defined : 0) || 0;
  const undefinedCount = Number(stats && stats.rotation ? stats.rotation.undefined : 0) || 0;
  if (defined + undefinedCount === 0) return 'No samples yet';
  return `${defined.toLocaleString()} defined · ${undefinedCount.toLocaleString()} undefined`;
}

function aggregateRotationCoverage(rotationCoverage) {
  let occupied = 0;
  let possible = 0;
  for (const summary of Object.values(rotationCoverage || {})) {
    occupied += Number(summary && summary.occupied) || 0;
    possible += Number(summary && summary.possible) || 0;
  }
  return {
    occupied,
    possible,
    percent: possible > 0 ? (occupied / possible) * 100 : 0
  };
}

function renderShapeOverviewView(container, stats) {
  appendStatsTotal(container, 'Recorded variation samples', Number(stats.recognizedSamples || 0).toLocaleString()).classList?.add('is-hero');

  const coverageSection = createStatsSection('Coverage', 'Recorded distribution');
  const coverageGrid = createStatsElement('div', 'coverage-summary stats-overview-grid');
  const axes = CoverageAnalysis.shapeAxisCoverage(stats);
  const rotations = CoverageAnalysis.shapeRotationCoverage(stats);
  const rotationAggregate = aggregateRotationCoverage(rotations);
  const joint = CoverageAnalysis.shapeJointCoverage(stats);

  appendCoverageRow(coverageGrid, 'Size span fill', coverageText(axes.size, 'bins'), Number(axes.size?.percent));
  appendCoverageRow(coverageGrid, 'Proportion span fill', coverageText(axes.proportion, 'bins'), Number(axes.proportion?.percent));
  if (rotationAggregate.possible > 0) {
    appendCoverageRow(coverageGrid, 'Rotation coverage', coverageText(rotationAggregate, 'bins'), Number(rotationAggregate.percent));
  } else if (stats.rotation && stats.rotation.undefined > 0) {
    appendCoverageRow(coverageGrid, 'Rotation coverage', 'Undefined for round samples');
  } else {
    appendCoverageRow(coverageGrid, 'Rotation coverage', 'No defined samples');
  }
  appendCoverageRow(
    coverageGrid,
    'Joint variation space',
    `${formatCoveragePercent(joint.percent)} · ${Number(joint.occupied || 0).toLocaleString()} / ${Number(joint.possible || 0).toLocaleString()} cells`,
    Number(joint.percent)
  );
  coverageSection.appendChild(coverageGrid);
  container.appendChild(coverageSection);

  const observedSection = createStatsSection('Observed', 'Recorded range');
  const observedGrid = createStatsElement('div', 'coverage-summary stats-overview-grid');
  appendCoverageRow(observedGrid, 'Apparent size', shapeObservedSizeText(stats));
  appendCoverageRow(observedGrid, 'Proportion', shapeObservedProportionText(stats));
  appendCoverageRow(observedGrid, 'Rotation', shapeRotationSummaryText(stats));
  observedSection.appendChild(observedGrid);
  container.appendChild(observedSection);

  const note = createStatsElement('div', 'stats-overview-note', 'Coverage describes recorded variation, not drawing quality. Span percentages can decrease when your observed range expands.');
  container.appendChild(note);
}

function renderShapeDistributionView(container, stats) {
  const sizeSection = createStatsSection('Apparent size', shapeObservedSizeText(stats));
  const sizeBars = createStatsElement('div', 'variation-bars');
  sizeBars.setAttribute?.('aria-label', 'Apparent size distribution');
  sizeSection.appendChild(sizeBars);
  renderDistributionBars(sizeBars, stats.size && stats.size.bins, 48, formatSizeDistributionRange);
  container.appendChild(sizeSection);

  const rotationSection = createStatsSection('Rotation', shapeRotationSummaryText(stats));
  const rotationModes = createStatsElement('div', 'variation-rotation-modes');
  rotationSection.appendChild(rotationModes);
  renderRotationModes(rotationModes, stats.rotation);
  container.appendChild(rotationSection);

  const proportionSection = createStatsSection('Proportion', shapeObservedProportionText(stats));
  const proportionBars = createStatsElement('div', 'variation-bars');
  proportionBars.setAttribute?.('aria-label', 'Shape proportion distribution');
  proportionSection.appendChild(proportionBars);
  renderDistributionBars(proportionBars, stats.proportion && stats.proportion.bins, 48, formatProportionDistributionRange);
  container.appendChild(proportionSection);
}

function heatmapMapKey(map) {
  return String(map && map.mode ? map.mode : (map && map.undefinedRotation ? 'undefined-rotation' : 'unknown'));
}

function heatmapMapButtonLabel(map) {
  if (map && map.undefinedRotation) return 'Round';
  return rotationModeLabel(map && map.mode ? map.mode : '').split(' · ')[0];
}

function renderSingleShapeHeatmap(container, map) {
  const header = createStatsElement('div', 'stats-map-header');
  header.appendChild(createStatsElement('span', '', heatmapModeLabel(map.mode, map.undefinedRotation)));
  header.appendChild(createStatsElement('span', '', `${map.rows.length} × ${map.columnCount}`));
  container.appendChild(header);

  let peak = 1;
  for (const row of map.rows) for (const count of row.counts) peak = Math.max(peak, Number(count) || 0);

  const scroll = createStatsElement('div', 'heatmap-scroll stats-map-scroll');
  const grid = createStatsElement('div', 'heatmap-grid');
  grid.style.gridTemplateColumns = `repeat(${map.columnCount}, 7px)`;
  grid.setAttribute?.('role', 'grid');
  grid.setAttribute?.('aria-label', `${heatmapModeLabel(map.mode, map.undefinedRotation)} size by rotation map`);

  for (const row of map.rows) {
    for (let rotationBin = 0; rotationBin < map.columnCount; rotationBin++) {
      const count = Number(row.counts[rotationBin]) || 0;
      const cell = createStatsElement('div', `heatmap-cell${count > 0 ? ' has-data' : ''}`);
      cell.tabIndex = 0;
      if (count > 0) {
        const intensity = Math.sqrt(count / peak);
        cell.style.setProperty('--heat-opacity', String(0.14 + 0.72 * intensity));
      }
      const sizeRange = formatSizeDistributionRange(row.sizeBin, row.sizeBin);
      const rotationRange = map.undefinedRotation
        ? 'orientation undefined'
        : formatRotationDistributionRange(rotationBin, rotationBin, map.periodDegrees || 360);
      const tooltipText = `${formatVariationSampleCount(count)} · ${sizeRange} · ${rotationRange}`;
      cell.setAttribute?.('aria-label', tooltipText);
      cell.addEventListener('mouseenter', (event) => showVariationBarTooltip(tooltipText, event));
      cell.addEventListener('mousemove', positionVariationBarTooltip);
      cell.addEventListener('mouseleave', () => hideVariationBarTooltip());
      cell.addEventListener('focus', (event) => showVariationBarTooltip(tooltipText, event));
      cell.addEventListener('blur', () => hideVariationBarTooltip());
      cell.addEventListener('click', (event) => {
        for (const selected of grid.querySelectorAll?.('.is-selected') || []) selected.classList.remove('is-selected');
        cell.classList.add('is-selected');
        showVariationBarTooltip(tooltipText, event, true);
      });
      grid.appendChild(cell);
    }
  }

  scroll.appendChild(grid);
  container.appendChild(scroll);
}

function renderShapeMapView(container, shapeName, stats) {
  const maps = CoverageAnalysis.buildSizeRotationMaps(stats);
  if (maps.length === 0) {
    container.appendChild(createStatsElement('div', 'variation-empty', 'No joint variation samples yet'));
    return;
  }

  const keys = maps.map(heatmapMapKey);
  let selectedKey = statsDrawerState.mapModeByShape[shapeName];
  if (!keys.includes(selectedKey)) selectedKey = keys[0];
  statsDrawerState.mapModeByShape[shapeName] = selectedKey;

  if (maps.length > 1) {
    const selector = createStatsElement('div', 'stats-map-modes');
    selector.setAttribute?.('aria-label', 'Heatmap orientation mode');
    for (const map of maps) {
      const key = heatmapMapKey(map);
      const button = createStatsElement('button', `stats-map-mode-button${key === selectedKey ? ' is-selected' : ''}`, heatmapMapButtonLabel(map));
      button.type = 'button';
      button.setAttribute?.('aria-pressed', key === selectedKey ? 'true' : 'false');
      button.addEventListener('click', () => {
        statsDrawerState.mapModeByShape[shapeName] = key;
        renderStatsDrawer();
      });
      selector.appendChild(button);
    }
    container.appendChild(selector);
  }

  const selectedMap = maps.find(map => heatmapMapKey(map) === selectedKey) || maps[0];
  const section = createStatsSection('Size × rotation', 'Motor-vocabulary map');
  renderSingleShapeHeatmap(section, selectedMap);
  container.appendChild(section);
}

function renderStrokeDirectionView(container) {
  container.classList.add('stats-direction-view');
  const direction = strokeDirectionStats.snapshot();
  const coverage = CoverageAnalysis.directionCoverage(direction);

  appendStatsTotal(container, 'Straight runs', Number(direction.runCount || 0).toLocaleString());
  appendStatsTotal(container, 'Straight-run distance', formatStrokeDistance(direction.straightDistanceCssPx || 0));

  const section = createStatsSection('Direction coverage', coverageText(coverage, 'bins'));
  const rose = createStatsElement('div', 'direction-rose');
  rose.setAttribute?.('aria-label', 'Stroke direction map');
  section.appendChild(rose);
  renderDirectionRose(rose, direction);
  section.appendChild(createStatsElement('div', 'coverage-note', '0° = right · 90° = down · 180° = left · 270° = up'));
  container.appendChild(section);
}

function renderCornerAngleView(container) {
  container.classList.add('stats-corner-view');
  const practice = practiceStats.snapshot();
  const coverage = CoverageAnalysis.angleCoverage(practice);

  appendStatsTotal(container, 'Lifetime corners', Number(practice.cornerCount || 0).toLocaleString());
  const section = createStatsSection('Angle coverage', coverageText(coverage, 'ranges'));
  const bars = createStatsElement('div', 'angle-coverage-bars');
  bars.setAttribute?.('aria-label', 'Corner angle distribution');
  section.appendChild(bars);
  renderAngleCoverageBars(bars, practice.angleBins);
  container.appendChild(section);
}


function renderThreeWaySubnav(nav, entries, selected, onSelect) {
  clearStatsElement(nav);
  nav.hidden = false;
  for (const [value, label] of entries) {
    const button = createStatsElement('button', `stats-subnav-button${selected === value ? ' is-selected' : ''}`, label);
    button.type = 'button';
    button.setAttribute?.('aria-pressed', selected === value ? 'true' : 'false');
    button.addEventListener('click', () => {
      if (selected === value) return;
      onSelect(value);
    });
    nav.appendChild(button);
  }
}

