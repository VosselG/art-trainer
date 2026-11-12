// --- Shape HUD Logic ---

// Display names for internal shape keys (the stored key stays `Square`).
function shapeDisplayName(name) { return name === 'Square' ? 'Rectangle' : name; }

function updateShapeHUD() {
  const tEl = document.getElementById('count-triangle');
  const sEl = document.getElementById('count-square');
  const cEl = document.getElementById('count-circle');
  const counts = shapeCountsStore.snapshot();
  if (tEl) tEl.innerText = counts.Triangle;
  if (sEl) sEl.innerText = counts.Square;
  if (cEl) cEl.innerText = counts.Circle;
}

const CSS_PX_PER_METER = 96 / 0.0254;

function formatLifetimeStrokeCount(value) {
  const safe = Number.isInteger(value) && value >= 0 ? value : 0;
  return safe.toLocaleString();
}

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

function updatePracticeHUD() {
  const strokeEl = document.getElementById('count-strokes');
  const distanceEl = document.getElementById('count-distance');
  const cornerEl = document.getElementById('count-corners');
  if (strokeEl) strokeEl.innerText = formatLifetimeStrokeCount(practiceStats.getStrokeCount());
  if (distanceEl) distanceEl.innerText = formatStrokeDistance(practiceStats.getStrokeDistanceCssPx());
  if (cornerEl) cornerEl.innerText = formatLifetimeStrokeCount(practiceStats.getCornerCount());
}

const statsDrawerState = {
  mode: null,
  shape: null,
  shapeView: 'overview',
  mapModeByShape: Object.create(null),
  historyView: 'overview',
  historyRange: '30d',
  historyMetric: 'strokes',
  historyShape: 'Triangle',
  historyCoverageMetric: 'direction',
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

