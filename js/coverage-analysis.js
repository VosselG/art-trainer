(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.CoverageAnalysis = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function numericOccupiedKeys(bins) {
    return Object.entries(bins || {})
      .filter(([key, value]) => Number.isFinite(Number(key)) && Number(value) > 0)
      .map(([key]) => Number(key))
      .sort((a, b) => a - b);
  }

  function percent(occupied, possible) {
    if (!Number.isFinite(possible) || possible <= 0) return 0;
    return Math.max(0, Math.min(100, occupied / possible * 100));
  }

  function fixedDomainCoverage(bins, possibleBins) {
    const occupied = numericOccupiedKeys(bins).filter(bin => bin >= 0 && bin < possibleBins).length;
    return { occupied, possible: possibleBins, percent: percent(occupied, possibleBins) };
  }

  function spanFill(bins) {
    const keys = numericOccupiedKeys(bins);
    if (keys.length === 0) return { occupied: 0, possible: 0, percent: 0, minBin: null, maxBin: null };
    const minBin = keys[0], maxBin = keys[keys.length - 1];
    const possible = maxBin - minBin + 1;
    return { occupied: keys.length, possible, percent: percent(keys.length, possible), minBin, maxBin };
  }

  function directionCoverage(directionStats) {
    return fixedDomainCoverage(directionStats && directionStats.countBins, 72);
  }

  function angleCoverage(practiceStats) {
    const bins = practiceStats && practiceStats.angleBins ? practiceStats.angleBins : {};
    const keys = ['0-30', '30-60', '60-90', '90-120', '120-150', '150-180'];
    const occupied = keys.filter(key => Number(bins[key]) > 0).length;
    return { occupied, possible: 6, percent: percent(occupied, 6) };
  }

  function shapeAxisCoverage(shapeStats) {
    return {
      size: spanFill(shapeStats && shapeStats.size ? shapeStats.size.bins : {}),
      proportion: spanFill(shapeStats && shapeStats.proportion ? shapeStats.proportion.bins : {})
    };
  }

  function shapeRotationCoverage(shapeStats) {
    const modes = {};
    const source = shapeStats && shapeStats.rotation && shapeStats.rotation.modes ? shapeStats.rotation.modes : {};
    for (const [modeName, modeData] of Object.entries(source)) {
      const period = Number(modeData && modeData.periodDegrees);
      if (!Number.isFinite(period) || period <= 0) continue;
      const possible = Math.max(1, Math.ceil(period / 5));
      modes[modeName] = {
        periodDegrees: period,
        count: Number(modeData.count) || 0,
        ...fixedDomainCoverage(modeData.bins, possible)
      };
    }
    return modes;
  }

  function parseJointKey(key) {
    const parts = String(key).split('|');
    if (parts.length !== 3) return null;
    const sizeBin = Number(parts[0]);
    const proportionBin = Number(parts[2]);
    if (!Number.isInteger(sizeBin) || !Number.isInteger(proportionBin)) return null;
    const rotationKey = parts[1];
    if (rotationKey.startsWith('undefined-')) {
      return { sizeBin, proportionBin, mode: rotationKey, rotationBin: null, undefinedRotation: true };
    }
    const colon = rotationKey.lastIndexOf(':');
    if (colon <= 0) return null;
    const mode = rotationKey.slice(0, colon);
    const rotationBin = Number(rotationKey.slice(colon + 1));
    if (!Number.isInteger(rotationBin) || rotationBin < 0) return null;
    return { sizeBin, proportionBin, mode, rotationBin, undefinedRotation: false };
  }

  function periodForMode(shapeStats, mode) {
    const data = shapeStats && shapeStats.rotation && shapeStats.rotation.modes
      ? shapeStats.rotation.modes[mode]
      : null;
    return data && Number.isFinite(Number(data.periodDegrees)) && Number(data.periodDegrees) > 0
      ? Number(data.periodDegrees)
      : null;
  }

  function shapeJointCoverage(shapeStats) {
    const sizeSpan = spanFill(shapeStats && shapeStats.size ? shapeStats.size.bins : {});
    const proportionSpan = spanFill(shapeStats && shapeStats.proportion ? shapeStats.proportion.bins : {});
    const grouped = {};
    let eligibleSamples = 0;

    for (const [key, rawCount] of Object.entries(shapeStats && shapeStats.jointCells ? shapeStats.jointCells : {})) {
      const count = Number(rawCount);
      const parsed = parseJointKey(key);
      if (!parsed || !Number.isFinite(count) || count <= 0) continue;
      if (!grouped[parsed.mode]) grouped[parsed.mode] = { occupiedCells: 0, eligibleSamples: 0, undefinedRotation: parsed.undefinedRotation };
      grouped[parsed.mode].occupiedCells += 1;
      grouped[parsed.mode].eligibleSamples += count;
      eligibleSamples += count;
    }

    let occupiedCells = 0, possibleCells = 0;
    const modes = {};
    for (const [mode, data] of Object.entries(grouped)) {
      const period = data.undefinedRotation ? null : periodForMode(shapeStats, mode);
      const rotationBins = data.undefinedRotation ? 1 : (period ? Math.max(1, Math.ceil(period / 5)) : 0);
      const possible = sizeSpan.possible > 0 && proportionSpan.possible > 0 && rotationBins > 0
        ? sizeSpan.possible * proportionSpan.possible * rotationBins
        : 0;
      modes[mode] = {
        occupied: data.occupiedCells,
        possible,
        percent: percent(data.occupiedCells, possible),
        eligibleSamples: data.eligibleSamples,
        rotationBins,
        periodDegrees: period,
        undefinedRotation: data.undefinedRotation
      };
      occupiedCells += data.occupiedCells;
      possibleCells += possible;
    }

    return {
      occupied: occupiedCells,
      possible: possibleCells,
      percent: percent(occupiedCells, possibleCells),
      eligibleSamples,
      modes,
      sizeSpan,
      proportionSpan
    };
  }

  function buildSizeRotationMaps(shapeStats) {
    const sizeSpan = spanFill(shapeStats && shapeStats.size ? shapeStats.size.bins : {});
    if (sizeSpan.possible <= 0) return [];
    const groups = {};

    for (const [key, rawCount] of Object.entries(shapeStats && shapeStats.jointCells ? shapeStats.jointCells : {})) {
      const parsed = parseJointKey(key);
      const count = Number(rawCount);
      if (!parsed || !Number.isFinite(count) || count <= 0) continue;
      if (!groups[parsed.mode]) groups[parsed.mode] = {
        mode: parsed.mode,
        undefinedRotation: parsed.undefinedRotation,
        periodDegrees: parsed.undefinedRotation ? null : periodForMode(shapeStats, parsed.mode),
        cells: {}
      };
      const cellKey = `${parsed.sizeBin}|${parsed.undefinedRotation ? 0 : parsed.rotationBin}`;
      groups[parsed.mode].cells[cellKey] = (groups[parsed.mode].cells[cellKey] || 0) + count;
    }

    const maps = [];
    for (const group of Object.values(groups)) {
      const columnCount = group.undefinedRotation ? 1 : (group.periodDegrees ? Math.ceil(group.periodDegrees / 5) : 0);
      if (columnCount <= 0) continue;
      const rows = [];
      for (let sizeBin = sizeSpan.minBin; sizeBin <= sizeSpan.maxBin; sizeBin++) {
        const counts = new Array(columnCount).fill(0);
        for (let rotationBin = 0; rotationBin < columnCount; rotationBin++) {
          counts[rotationBin] = Number(group.cells[`${sizeBin}|${rotationBin}`]) || 0;
        }
        rows.push({ sizeBin, counts });
      }
      maps.push({
        mode: group.mode,
        undefinedRotation: group.undefinedRotation,
        periodDegrees: group.periodDegrees,
        columnCount,
        minSizeBin: sizeSpan.minBin,
        maxSizeBin: sizeSpan.maxBin,
        rows
      });
    }
    return maps.sort((a, b) => a.mode.localeCompare(b.mode));
  }

  return {
    numericOccupiedKeys,
    percent,
    fixedDomainCoverage,
    spanFill,
    directionCoverage,
    angleCoverage,
    shapeAxisCoverage,
    shapeRotationCoverage,
    parseJointKey,
    shapeJointCoverage,
    buildSizeRotationMaps
  };
});
