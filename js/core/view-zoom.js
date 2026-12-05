(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ViewZoom = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // The saved view: zoom scale, the camera offset in CSS pixels, and the camera angle in radians.
  // The angle is written only when it is non-zero, so an upright view saves exactly as before.
  const KEY = 'art-trainer-view';
  // Zoom-only key written by the first version of this module. Read once as a fallback.
  const LEGACY_ZOOM_KEY = 'art-trainer-view-zoom';
  const DEFAULT_VIEW = Object.freeze({ scale: 1, cameraX: 0, cameraY: 0, angle: 0 });
  // Same guard the wheel handler uses, so anything it can produce can be restored.
  const MIN_SCALE = 1e-12;
  const MAX_SCALE = 1e12;
  // The zoom range the app allows: 25% to 3000%. Older saves had no limit, so a saved scale outside it is clamped on load.
  const MIN_ZOOM = 0.25;
  const MAX_ZOOM = 30;
  const MAX_CAMERA_CSS_PX = 1e9;

  function isValidScale(value) {
    return Number.isFinite(value) && value >= MIN_SCALE && value <= MAX_SCALE;
  }

  function clampScale(value) { return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value)); }

  function isValidCamera(value) {
    return Number.isFinite(value) && Math.abs(value) <= MAX_CAMERA_CSS_PX;
  }

  // A missing or non-finite angle is 0. Any other angle is wrapped into (-PI, PI].
  function angleOf(value) {
    if (!Number.isFinite(value)) return 0;
    const TAU = 2 * Math.PI;
    let r = value % TAU;
    if (r <= -Math.PI) r += TAU;
    else if (r > Math.PI) r -= TAU;
    return r;
  }

  // The perspective guides saved with the view: { mode: 0 to 3, sets: { 1: [point], 2: [point, point], 3: [point, point, point] } }, points in world space.
  // Anything that is not a whole, finite set is dropped, so a damaged value gives guides that are off and not placed.
  const MAX_GUIDE_COORD = 1e9;
  function cleanGuidePoint(p) {
    return p && typeof p === 'object' && Number.isFinite(p.x) && Number.isFinite(p.y) && Math.abs(p.x) <= MAX_GUIDE_COORD && Math.abs(p.y) <= MAX_GUIDE_COORD
      ? { x: p.x, y: p.y } : null;
  }
  function cleanPerspective(value) {
    const out = { mode: 0, sets: {} };
    if (!value || typeof value !== 'object') return out;
    for (const n of [1, 2, 3]) {
      const list = value.sets && value.sets[n];
      if (!Array.isArray(list) || list.length !== n) continue;
      const points = list.map(cleanGuidePoint);
      if (points.every(Boolean)) out.sets[n] = points;
    }
    out.mode = (value.mode === 1 || value.mode === 2 || value.mode === 3) && out.sets[value.mode] ? value.mode : 0;
    return out;
  }

  // Returns the saved view, or the default view when nothing valid is saved.
  function loadView(storage) {
    try {
      const raw = storage ? storage.getItem(KEY) : null;
      if (raw !== null && raw !== undefined) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' &&
            isValidScale(parsed.scale) && isValidCamera(parsed.cameraX) && isValidCamera(parsed.cameraY)) {
          return { scale: clampScale(parsed.scale), cameraX: parsed.cameraX, cameraY: parsed.cameraY, angle: angleOf(parsed.angle), perspective: cleanPerspective(parsed.perspective) };
        }
        return { ...DEFAULT_VIEW };
      }
      const legacy = storage ? storage.getItem(LEGACY_ZOOM_KEY) : null;
      const scale = legacy === null || legacy === undefined ? NaN : Number(legacy);
      return { ...DEFAULT_VIEW, scale: isValidScale(scale) ? clampScale(scale) : DEFAULT_VIEW.scale };
    } catch (_) {
      return { ...DEFAULT_VIEW };
    }
  }

  // Saves the view. Returns false when a value is invalid or storage refuses the write.
  function saveView(storage, view) {
    if (!storage || !view || !isValidScale(view.scale) || !isValidCamera(view.cameraX) || !isValidCamera(view.cameraY)) return false;
    const data = { scale: view.scale, cameraX: view.cameraX, cameraY: view.cameraY };
    const angle = angleOf(view.angle);
    if (angle !== 0) data.angle = angle;
    const perspective = cleanPerspective(view.perspective);
    if (perspective.mode !== 0 || Object.keys(perspective.sets).length) data.perspective = perspective;
    try {
      storage.setItem(KEY, JSON.stringify(data));
      return true;
    } catch (_) {
      return false;
    }
  }

  return { KEY, LEGACY_ZOOM_KEY, DEFAULT_VIEW, MIN_ZOOM, MAX_ZOOM, clampScale, cleanPerspective, loadView, saveView };
});
