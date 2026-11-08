function formatVariationNumber(value, decimals = 1) {
  return Number.isFinite(value) ? Number(value.toFixed(decimals)).toLocaleString() : '—';
}

function rotationModeLabel(mode) {
  const labels = {
    'rectangle-long-axis-180': 'Rectangle direction · 0–180°',
    'square-side-axis-90': 'Square orientation · 0–90°',
    'ellipse-long-axis-180': 'Ellipse direction · 0–180°',
    'triangle-apex-360': 'Triangle direction · 0–360°',
    'triangle-equilateral-120': 'Equilateral orientation · 0–120°'
  };
  return labels[mode] || mode;
}

let variationBarTooltip = null;
let variationTooltipPinned = false;

function ensureVariationBarTooltip() {
  if (variationBarTooltip) return variationBarTooltip;
  const tooltip = document.createElement('div');
  tooltip.className = 'variation-bar-tooltip';
  tooltip.hidden = true;
  tooltip.setAttribute?.('role', 'tooltip');
  document.body.appendChild(tooltip);
  variationBarTooltip = tooltip;
  return tooltip;
}

function positionVariationBarTooltip(event) {
  if (!variationBarTooltip || variationBarTooltip.hidden) return;
  const x = Number.isFinite(event && event.clientX) ? event.clientX : window.innerWidth / 2;
  const y = Number.isFinite(event && event.clientY) ? event.clientY : window.innerHeight / 2;
  const tooltipWidth = Number(variationBarTooltip.offsetWidth) || 104;
  const tooltipHeight = Number(variationBarTooltip.offsetHeight) || 28;
  const margin = 8;
  const left = Math.max(margin, Math.min(window.innerWidth - tooltipWidth - margin, x + 12));
  const top = Math.max(margin, Math.min(window.innerHeight - tooltipHeight - margin, y - tooltipHeight - 10));
  variationBarTooltip.style.left = `${Math.round(left)}px`;
  variationBarTooltip.style.top = `${Math.round(top)}px`;
}

function showVariationBarTooltip(text, event, pin = false) {
  if (variationTooltipPinned && !pin) return;
  const tooltip = ensureVariationBarTooltip();
  if (pin) variationTooltipPinned = true;
  tooltip.textContent = text;
  tooltip.hidden = false;
  positionVariationBarTooltip(event);
}

function hideVariationBarTooltip(force = false) {
  if (variationTooltipPinned && !force) return;
  if (variationBarTooltip) variationBarTooltip.hidden = true;
}

function clearVariationTooltipPin() {
  variationTooltipPinned = false;
  hideVariationBarTooltip(true);
}

function formatVariationSampleCount(count) {
  const safeCount = Number.isFinite(count) && count >= 0 ? Math.floor(count) : 0;
  return `${safeCount.toLocaleString()} sample${safeCount === 1 ? '' : 's'}`;
}

function distributionColumnBinRange(minKey, maxKey, columnCount, columnIndex) {
  const span = Math.max(1, maxKey - minKey + 1);
  const startOffset = Math.ceil((columnIndex * span) / columnCount);
  const endOffsetExclusive = Math.ceil(((columnIndex + 1) * span) / columnCount);
  return [
    Math.min(maxKey, minKey + startOffset),
    Math.min(maxKey, minKey + Math.max(startOffset, endOffsetExclusive - 1))
  ];
}

function formatSizeDistributionRange(minBin, maxBin) {
  const low = Math.pow(2, minBin / 4);
  const high = Math.pow(2, (maxBin + 1) / 4);
  return `${formatVariationNumber(low, 1)}–${formatVariationNumber(high, 1)} px`;
}

function formatRotationDistributionRange(minBin, maxBin, periodDegrees) {
  const period = Number.isFinite(periodDegrees) && periodDegrees > 0 ? periodDegrees : 360;
  const low = Math.max(0, minBin * 5);
  const high = Math.min(period, (maxBin + 1) * 5);
  return `${formatVariationNumber(low, 0)}–${formatVariationNumber(high, 0)}°`;
}

function formatProportionDistributionRange(minBin, maxBin) {
  const low = Math.pow(2, minBin / 8);
  const high = Math.pow(2, (maxBin + 1) / 8);
  return `${formatVariationNumber(low, 2)}:1–${formatVariationNumber(high, 2)}:1`;
}

function renderDistributionBars(container, bins, maxColumns = 72, rangeFormatter = null) {
  if (!container) return;
  container.innerHTML = '';
  const entries = Object.entries(bins || {})
    .map(([key, value]) => [Number(key), Number(value)])
    .filter(([key, value]) => Number.isFinite(key) && Number.isFinite(value) && value > 0)
    .sort((a, b) => a[0] - b[0]);

  if (entries.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'variation-empty';
    empty.textContent = 'No samples yet';
    container.appendChild(empty);
    return;
  }

  const minKey = entries[0][0];
  const maxKey = entries[entries.length - 1][0];
  const span = Math.max(1, maxKey - minKey + 1);
  const columnCount = Math.min(maxColumns, span);
  const counts = new Array(columnCount).fill(0);

  for (const [key, count] of entries) {
    const t = Math.floor(((key - minKey) / span) * columnCount);
    counts[Math.max(0, Math.min(columnCount - 1, t))] += count;
  }

  const peak = Math.max(...counts, 1);
  for (let i = 0; i < counts.length; i++) {
    const count = counts[i];
    const [rangeMinBin, rangeMaxBin] = distributionColumnBinRange(minKey, maxKey, columnCount, i);
    const representedRange = typeof rangeFormatter === 'function'
      ? rangeFormatter(rangeMinBin, rangeMaxBin)
      : '';
    const tooltipText = representedRange
      ? `${formatVariationSampleCount(count)} · ${representedRange}`
      : formatVariationSampleCount(count);

    // The full-height slot is the hover target. This makes even a 1px/zero
    // column easy to inspect without changing the visual height of the bar.
    const slot = document.createElement('div');
    slot.className = 'variation-bar-slot';
    slot.setAttribute?.('aria-label', tooltipText);

    const bar = document.createElement('div');
    bar.className = 'variation-bar';
    const fraction = count / peak;
    bar.style.height = count > 0 ? `${Math.max(3, Math.round(36 * fraction))}px` : '1px';
    bar.style.opacity = count > 0 ? String(0.25 + 0.55 * fraction) : '0.08';
    slot.appendChild(bar);

    slot.addEventListener('mouseenter', (event) => showVariationBarTooltip(tooltipText, event));
    slot.addEventListener('mousemove', positionVariationBarTooltip);
    slot.addEventListener('mouseleave', hideVariationBarTooltip);

    container.appendChild(slot);
  }
}

function renderRotationModes(container, rotation) {
  if (!container) return;
  container.innerHTML = '';
  const modeEntries = Object.entries(rotation && rotation.modes ? rotation.modes : {});
  if (modeEntries.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'variation-empty';
    empty.textContent = rotation && rotation.undefined > 0
      ? 'No defined orientation samples yet'
      : 'No samples yet';
    container.appendChild(empty);
    return;
  }

  for (const [modeName, modeData] of modeEntries) {
    const wrapper = document.createElement('div');
    wrapper.className = 'variation-rotation-mode';
    const label = document.createElement('div');
    label.className = 'variation-rotation-mode-label';
    const left = document.createElement('span');
    left.textContent = rotationModeLabel(modeName);
    const right = document.createElement('span');
    right.textContent = Number(modeData.count || 0).toLocaleString();
    label.appendChild(left);
    label.appendChild(right);
    const bars = document.createElement('div');
    bars.className = 'variation-bars';
    renderDistributionBars(
      bars,
      modeData.bins,
      Math.max(1, Math.ceil((modeData.periodDegrees || 360) / 5)),
      (minBin, maxBin) => formatRotationDistributionRange(minBin, maxBin, modeData.periodDegrees || 360)
    );
    wrapper.appendChild(label);
    wrapper.appendChild(bars);
    container.appendChild(wrapper);
  }
}


function formatCoveragePercent(value) {
  const safe = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
  return `${Number(safe.toFixed(1))}%`;
}

function coverageText(summary, noun = 'bins') {
  if (!summary) return `0% · 0 / 0 ${noun}`;
  return `${formatCoveragePercent(summary.percent)} · ${Number(summary.occupied || 0).toLocaleString()} / ${Number(summary.possible || 0).toLocaleString()} ${noun}`;
}

function appendCoverageRow(container, labelText, valueText, fillPercent = null) {
  if (!container) return;
  const row = document.createElement('div');
  row.className = 'coverage-row';
  const label = document.createElement('span');
  label.className = 'coverage-row-label';
  label.textContent = labelText;
  const value = document.createElement('span');
  value.className = 'coverage-row-value';
  value.textContent = valueText;
  row.appendChild(label);
  row.appendChild(value);
  if (Number.isFinite(fillPercent)) {
    const meter = document.createElement('div');
    meter.className = 'coverage-meter';
    const fill = document.createElement('i');
    if (fill.style) fill.style.width = `${Math.max(0, Math.min(100, fillPercent))}%`;
    meter.appendChild(fill);
    row.appendChild(meter);
  }
  container.appendChild(row);
  return row;
}

function renderShapeCoverage(container, stats) {
  if (!container) return;
  container.innerHTML = '';
  const axes = CoverageAnalysis.shapeAxisCoverage(stats);
  const rotations = CoverageAnalysis.shapeRotationCoverage(stats);
  const joint = CoverageAnalysis.shapeJointCoverage(stats);

  appendCoverageRow(container, 'Size span fill', coverageText(axes.size, 'bins'));
  appendCoverageRow(container, 'Proportion span fill', coverageText(axes.proportion, 'bins'));

  const rotationEntries = Object.entries(rotations);
  if (rotationEntries.length === 0) {
    if (stats && stats.rotation && stats.rotation.undefined > 0) {
      appendCoverageRow(container, 'Rotation', 'Undefined for round samples');
    } else {
      appendCoverageRow(container, 'Rotation', 'No defined samples');
    }
  } else {
    for (const [modeName, summary] of rotationEntries) {
      appendCoverageRow(container, rotationModeLabel(modeName).split(' · ')[0], coverageText(summary, 'bins'));
    }
    if (stats && stats.rotation && stats.rotation.undefined > 0) {
      appendCoverageRow(container, 'Round orientation', `${Number(stats.rotation.undefined).toLocaleString()} undefined`);
    }
  }

  appendCoverageRow(
    container,
    'Joint variation space',
    `${formatCoveragePercent(joint.percent)} · ${joint.occupied.toLocaleString()} / ${joint.possible.toLocaleString()} cells`
  );
  appendCoverageRow(container, 'Joint-eligible samples', Number(joint.eligibleSamples || 0).toLocaleString());
}

function heatmapModeLabel(mode, undefinedRotation) {
  if (undefinedRotation) return 'Round · orientation undefined';
  return rotationModeLabel(mode);
}

function renderShapeHeatmaps(container, stats) {
  if (!container) return;
  container.innerHTML = '';
  const maps = CoverageAnalysis.buildSizeRotationMaps(stats);
  if (maps.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'variation-empty';
    empty.textContent = 'No joint variation samples yet';
    container.appendChild(empty);
    return;
  }

  for (const map of maps) {
    const group = document.createElement('div');
    group.className = 'heatmap-group';
    const label = document.createElement('div');
    label.className = 'heatmap-label';
    const left = document.createElement('span');
    left.textContent = heatmapModeLabel(map.mode, map.undefinedRotation);
    const right = document.createElement('span');
    right.textContent = `${map.rows.length} × ${map.columnCount}`;
    label.appendChild(left);
    label.appendChild(right);

    let peak = 1;
    for (const row of map.rows) for (const count of row.counts) peak = Math.max(peak, count);

    const scroll = document.createElement('div');
    scroll.className = 'heatmap-scroll';
    const grid = document.createElement('div');
    grid.className = 'heatmap-grid';
    grid.style.gridTemplateColumns = `repeat(${map.columnCount}, 7px)`;

    for (const row of map.rows) {
      for (let rotationBin = 0; rotationBin < map.columnCount; rotationBin++) {
        const count = Number(row.counts[rotationBin]) || 0;
        const cell = document.createElement('div');
        cell.className = `heatmap-cell${count > 0 ? ' has-data' : ''}`;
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
    group.appendChild(label);
    group.appendChild(scroll);
    container.appendChild(group);
  }
}

function formatDirectionRunCount(count) {
  const safe = Number.isFinite(count) && count >= 0 ? Math.floor(count) : 0;
  return `${safe.toLocaleString()} run${safe === 1 ? '' : 's'}`;
}

function renderDirectionRose(container, directionSnapshot) {
  if (!container) return;
  container.innerHTML = '';
  const NS = 'http://www.w3.org/2000/svg';
  if (typeof document.createElementNS !== 'function') {
    const fallback = document.createElement('div');
    fallback.className = 'variation-empty';
    fallback.textContent = 'Direction map unavailable in this environment';
    container.appendChild(fallback);
    return;
  }

  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', '72-bin stroke direction map');

  const baseline = document.createElementNS(NS, 'circle');
  baseline.setAttribute('cx', '50'); baseline.setAttribute('cy', '50'); baseline.setAttribute('r', '27');
  baseline.setAttribute('class', 'direction-rose-baseline');
  svg.appendChild(baseline);

  const counts = new Array(72).fill(0);
  const distances = new Array(72).fill(0);
  for (let i = 0; i < 72; i++) {
    counts[i] = Number(directionSnapshot && directionSnapshot.countBins ? directionSnapshot.countBins[String(i)] : 0) || 0;
    distances[i] = Number(directionSnapshot && directionSnapshot.distanceBins ? directionSnapshot.distanceBins[String(i)] : 0) || 0;
  }
  const peak = Math.max(...counts, 1);

  for (let bin = 0; bin < 72; bin++) {
    const count = counts[bin];
    const fraction = count > 0 ? Math.sqrt(count / peak) : 0;
    const angleDeg = bin * 5 + 2.5;
    const radians = angleDeg * Math.PI / 180;
    const inner = 28;
    const outer = count > 0 ? 31 + 15 * fraction : 29.5;
    const x1 = 50 + Math.cos(radians) * inner;
    const y1 = 50 + Math.sin(radians) * inner;
    const x2 = 50 + Math.cos(radians) * outer;
    const y2 = 50 + Math.sin(radians) * outer;
    const tooltipText = `${formatDirectionRunCount(count)} · ${bin * 5}–${(bin + 1) * 5}° · ${formatStrokeDistance(distances[bin])}`;

    const group = document.createElementNS(NS, 'g');
    group.setAttribute('class', 'direction-spoke-group');
    group.setAttribute('tabindex', '0');
    group.setAttribute('aria-label', tooltipText);

    const line = document.createElementNS(NS, 'line');
    line.setAttribute('x1', x1); line.setAttribute('y1', y1); line.setAttribute('x2', x2); line.setAttribute('y2', y2);
    line.setAttribute('class', `direction-spoke${count > 0 ? ' has-data' : ''}`);
    line.setAttribute('stroke-width', count > 0 ? '2.1' : '1.2');
    if (count > 0) line.style.setProperty('--direction-opacity', String(0.18 + 0.72 * fraction));

    const hit = document.createElementNS(NS, 'line');
    hit.setAttribute('x1', x1); hit.setAttribute('y1', y1); hit.setAttribute('x2', 50 + Math.cos(radians) * 47); hit.setAttribute('y2', 50 + Math.sin(radians) * 47);
    hit.setAttribute('class', 'direction-spoke-hit');

    group.appendChild(line); group.appendChild(hit);
    group.addEventListener('mouseenter', (event) => showVariationBarTooltip(tooltipText, event));
    group.addEventListener('mousemove', positionVariationBarTooltip);
    group.addEventListener('mouseleave', () => hideVariationBarTooltip());
    group.addEventListener('focus', (event) => showVariationBarTooltip(tooltipText, event));
    group.addEventListener('blur', () => hideVariationBarTooltip());
    group.addEventListener('click', (event) => {
      for (const selected of svg.querySelectorAll?.('.is-selected') || []) selected.classList.remove('is-selected');
      group.classList.add('is-selected');
      showVariationBarTooltip(tooltipText, event, true);
    });
    svg.appendChild(group);
  }

  for (const [labelText, x, y] of [['→', 92, 50], ['↓', 50, 92], ['←', 8, 50], ['↑', 50, 8]]) {
    const label = document.createElementNS(NS, 'text');
    label.textContent = labelText;
    label.setAttribute('x', x); label.setAttribute('y', y); label.setAttribute('class', 'direction-cardinal');
    svg.appendChild(label);
  }
  container.appendChild(svg);
}

function renderAngleCoverageBars(container, angleBins) {
  if (!container) return;
  container.innerHTML = '';
  const ranges = ['0-30', '30-60', '60-90', '90-120', '120-150', '150-180'];
  const counts = ranges.map(range => Number(angleBins && angleBins[range]) || 0);
  const peak = Math.max(...counts, 1);
  for (let i = 0; i < ranges.length; i++) {
    const range = ranges[i], count = counts[i];
    const row = document.createElement('div'); row.className = 'angle-coverage-row';
    const label = document.createElement('div'); label.className = 'angle-coverage-label'; label.textContent = `${range}°`;
    const track = document.createElement('div'); track.className = 'angle-coverage-track';
    const fill = document.createElement('div'); fill.className = 'angle-coverage-fill';
    fill.style.setProperty('--angle-width', `${count > 0 ? Math.max(4, Math.round(Math.sqrt(count / peak) * 100)) : 0}%`);
    track.appendChild(fill);
    const value = document.createElement('div'); value.className = 'angle-coverage-count'; value.textContent = count.toLocaleString();
    const tooltipText = `${count.toLocaleString()} corner${count === 1 ? '' : 's'} · ${range}°`;
    row.setAttribute?.('aria-label', tooltipText);
    row.addEventListener('mouseenter', (event) => showVariationBarTooltip(tooltipText, event));
    row.addEventListener('mousemove', positionVariationBarTooltip);
    row.addEventListener('mouseleave', () => hideVariationBarTooltip());
    row.appendChild(label); row.appendChild(track); row.appendChild(value);
    container.appendChild(row);
  }
}

