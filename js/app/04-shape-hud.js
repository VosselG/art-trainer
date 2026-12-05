// --- Shape names, distance format, stats modal state and the coverage snapshot ---
// (The old HUD counts and practice rows are gone; the bottom box holds only the perspective panel.)

// Display names for internal shape keys (the stored key stays `Square`).
function shapeDisplayName(name) { return name === 'Square' ? 'Rectangle' : name; }

const CSS_PX_PER_METER = 96 / 0.0254;

function trimFixed(value, decimals) {
  const rounded = Number(value.toFixed(decimals));
  return Number.isFinite(rounded) ? String(rounded) : '0';
}

function formatStrokeDistance(cssPx) {
  const safePx = Number.isFinite(cssPx) && cssPx > 0 ? cssPx : 0;
  const meters = safePx / CSS_PX_PER_METER;
  if (meters < 1) {
    const centimeters = meters * 100;
    return `${trimFixed(centimeters, centimeters < 10 ? 2 : 1)} cm`;
  }
  if (meters < 1000) {
    return `${trimFixed(meters, meters < 100 ? 2 : 1)} m`;
  }
  const kilometers = meters / 1000;
  return `${trimFixed(kilometers, kilometers < 100 ? 2 : 1)} km`;
}

const statsDrawerState = {
  mode: null,
  shape: null,
  shapeView: 'overview',
  mapModeByShape: Object.create(null),
  historyRange: '30d',
  historyPicked: ['strokes'],
  historyWindows: { counts: null, distance: null, time: null },
  relationshipView: 'overview',
  relationshipPair: null,
  pendingResetDomain: null,
  resetGroupOpen: false,
  resetMessage: '',
  backupMessage: '',
  importPreview: null,
  importSelection: null
};

function buildCoverageSnapshot() {
  const direction = CoverageAnalysis.directionCoverage(strokeDirectionStats.snapshot());
  const angles = CoverageAnalysis.angleCoverage(practiceStats.snapshot());
  const shapes = {};
  for (const shape of ShapeVariationStats.SHAPES) {
    const stats = shapeVariationStats.getShape(shape);
    const axes = CoverageAnalysis.shapeAxisCoverage(stats);
    const rotation = aggregateRotationCoverage(CoverageAnalysis.shapeRotationCoverage(stats));
    const joint = CoverageAnalysis.shapeJointCoverage(stats);
    shapes[shape] = {
      recognizedSamples: Number(stats && stats.recognizedSamples || 0),
      sizeSpanPercent: Number(axes.size.percent || 0),
      proportionSpanPercent: Number(axes.proportion.percent || 0),
      rotationPercent: rotation.possible > 0 ? Number(rotation.percent || 0) : null,
      jointPercent: Number(joint.percent || 0)
    };
  }
  return {
    direction: { percent: Number(direction.percent || 0), occupied: direction.occupied, possible: direction.possible },
    angles: { percent: Number(angles.percent || 0), occupied: angles.occupied, possible: angles.possible },
    shapes
  };
}

