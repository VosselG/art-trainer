(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.StrokeStore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STORAGE_VERSION = 2;

  function isFiniteNumber(value) {
    return typeof value === 'number' && Number.isFinite(value);
  }

  function normalizeWidth(value) {
    const width = Number(value);
    return Number.isFinite(width) && width > 0 ? width : null;
  }

  // Optional per-point widths (speed brush, pen pressure): one number per point of `coords`, each above 0 and not above the stroke's `width`.
  // Anything else gives null, and the stroke is then drawn with one even width, as every older save is.
  function normalizeWidths(value, coords, maxWidth) {
    if (!Array.isArray(value) || !Array.isArray(coords) || value.length !== coords.length / 2) return null;
    const out = new Array(value.length);
    for (let i = 0; i < value.length; i++) {
      const w = value[i];
      if (!isFiniteNumber(w) || w <= 0 || w > maxWidth) return null;
      out[i] = w;
    }
    return out;
  }

  function normalizeColor(value) {
    return typeof value === 'string' && value.length > 0 ? value : null;
  }

  function validFlatCoords(coords) {
    if (!Array.isArray(coords) || coords.length < 2 || coords.length % 2 !== 0) return false;
    for (let i = 0; i < coords.length; i++) {
      if (!isFiniteNumber(coords[i])) return false;
    }
    return true;
  }

  function computeVisualBounds(coords, width) {
    if (!validFlatCoords(coords)) return null;
    const safeWidth = normalizeWidth(width);
    if (safeWidth === null) return null;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < coords.length; i += 2) {
      const x = coords[i];
      const y = coords[i + 1];
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }

    const radius = safeWidth / 2;
    return [minX - radius, minY - radius, maxX + radius, maxY + radius];
  }

  function validBounds(bounds) {
    return Array.isArray(bounds) && bounds.length === 4 &&
      bounds.every(isFiniteNumber) &&
      bounds[0] <= bounds[2] && bounds[1] <= bounds[3];
  }

  function runtimeStroke(width, color, coords, bounds, widths) {
    const finalBounds = validBounds(bounds) ? bounds : computeVisualBounds(coords, width);
    if (!finalBounds) return null;
    const stroke = {
      width,
      color,
      coords,
      minX: finalBounds[0],
      minY: finalBounds[1],
      maxX: finalBounds[2],
      maxY: finalBounds[3]
    };
    if (widths) stroke.widths = widths;
    return stroke;
  }

  function normalizeV2Stroke(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const width = normalizeWidth(raw.width);
    const color = normalizeColor(raw.color);
    if (width === null || color === null || !validFlatCoords(raw.coords)) return null;

    // Copy the coordinate array so runtime code owns a dense, mutable array and
    // cannot accidentally retain an unusual Array subclass from parsed input.
    const coords = raw.coords.slice();
    const bounds = validBounds(raw.bounds) ? raw.bounds.slice() : computeVisualBounds(coords, width);
    return runtimeStroke(width, color, coords, bounds, normalizeWidths(raw.widths, coords, width));
  }

  function normalizeLegacyStroke(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const width = normalizeWidth(raw.width);
    const color = normalizeColor(raw.color);
    if (width === null || color === null || !Array.isArray(raw.points) || raw.points.length < 1) return null;

    const coords = new Array(raw.points.length * 2);
    for (let i = 0; i < raw.points.length; i++) {
      const point = raw.points[i];
      if (!point || !isFiniteNumber(point.x) || !isFiniteNumber(point.y)) return null;
      coords[i * 2] = point.x;
      coords[i * 2 + 1] = point.y;
    }
    const bounds = computeVisualBounds(coords, width);
    return runtimeStroke(width, color, coords, bounds);
  }

  function loadFromParsed(parsed) {
    let rawStrokes;
    let sourceVersion;

    if (Array.isArray(parsed)) {
      rawStrokes = parsed;
      sourceVersion = 1;
    } else if (parsed && typeof parsed === 'object' && parsed.version === STORAGE_VERSION && Array.isArray(parsed.strokes)) {
      rawStrokes = parsed.strokes;
      sourceVersion = STORAGE_VERSION;
    } else {
      return { ok: false, sourceVersion: null, strokes: [], skipped: 0, error: 'Unsupported stroke storage format.' };
    }

    const strokes = [];
    let skipped = 0;
    for (const raw of rawStrokes) {
      const stroke = sourceVersion === 1 ? normalizeLegacyStroke(raw) : normalizeV2Stroke(raw);
      if (stroke) strokes.push(stroke);
      else skipped++;
    }

    return { ok: true, sourceVersion, strokes, skipped, error: null };
  }

  function loadFromJSON(text) {
    if (typeof text !== 'string' || text.length === 0) {
      return { ok: true, sourceVersion: null, strokes: [], skipped: 0, error: null };
    }
    try {
      return loadFromParsed(JSON.parse(text));
    } catch (error) {
      return { ok: false, sourceVersion: null, strokes: [], skipped: 0, error: error && error.message ? error.message : String(error) };
    }
  }

  function serializeStroke(stroke) {
    if (!stroke || normalizeWidth(stroke.width) === null || normalizeColor(stroke.color) === null || !validFlatCoords(stroke.coords)) return null;
    let bounds = [stroke.minX, stroke.minY, stroke.maxX, stroke.maxY];
    if (!validBounds(bounds)) bounds = computeVisualBounds(stroke.coords, stroke.width);
    if (!bounds) return null;
    const serialized = {
      width: stroke.width,
      color: stroke.color,
      coords: stroke.coords,
      bounds
    };
    const widths = normalizeWidths(stroke.widths, stroke.coords, stroke.width);
    if (widths) serialized.widths = widths;
    return serialized;
  }

  function serialize(strokes) {
    const out = [];
    if (Array.isArray(strokes)) {
      for (const stroke of strokes) {
        const serialized = serializeStroke(stroke);
        if (serialized) out.push(serialized);
      }
    }
    return { version: STORAGE_VERSION, strokes: out };
  }

  function setBounds(stroke, bounds) {
    if (!stroke || !validBounds(bounds)) return false;
    stroke.minX = bounds[0];
    stroke.minY = bounds[1];
    stroke.maxX = bounds[2];
    stroke.maxY = bounds[3];
    return true;
  }

  function recomputeBounds(stroke) {
    if (!stroke) return null;
    const bounds = computeVisualBounds(stroke.coords, stroke.width);
    if (bounds) setBounds(stroke, bounds);
    return bounds;
  }

  function boundsOfStroke(stroke) {
    if (!stroke) return null;
    const bounds = [stroke.minX, stroke.minY, stroke.maxX, stroke.maxY];
    return validBounds(bounds) ? bounds : null;
  }

  function boundsIntersect(a, b) {
    return !!a && !!b && a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
  }

  function unionBounds(a, b) {
    if (!validBounds(a)) return validBounds(b) ? b.slice() : null;
    if (!validBounds(b)) return a.slice();
    return [
      Math.min(a[0], b[0]),
      Math.min(a[1], b[1]),
      Math.max(a[2], b[2]),
      Math.max(a[3], b[3])
    ];
  }

  return {
    STORAGE_VERSION,
    validFlatCoords,
    validBounds,
    computeVisualBounds,
    loadFromParsed,
    loadFromJSON,
    normalizeV2Stroke,
    serializeStroke,
    serialize,
    setBounds,
    recomputeBounds,
    boundsOfStroke,
    boundsIntersect,
    unionBounds
  };
});
