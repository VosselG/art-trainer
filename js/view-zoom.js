(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ViewZoom = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // The saved view: zoom scale plus the camera offset in CSS pixels.
  const KEY = 'art-trainer-view';
  // Zoom-only key written by the first version of this module. Read once as a fallback.
  const LEGACY_ZOOM_KEY = 'art-trainer-view-zoom';
  const DEFAULT_VIEW = Object.freeze({ scale: 1, cameraX: 0, cameraY: 0 });
  // Same guard the wheel handler uses, so anything it can produce can be restored.
  const MIN_SCALE = 1e-12;
  const MAX_SCALE = 1e12;
  const MAX_CAMERA_CSS_PX = 1e9;

  function isValidScale(value) {
    return Number.isFinite(value) && value >= MIN_SCALE && value <= MAX_SCALE;
  }

  function isValidCamera(value) {
    return Number.isFinite(value) && Math.abs(value) <= MAX_CAMERA_CSS_PX;
  }

  // Returns the saved view, or the default view when nothing valid is saved.
  function loadView(storage) {
    try {
      const raw = storage ? storage.getItem(KEY) : null;
      if (raw !== null && raw !== undefined) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' &&
            isValidScale(parsed.scale) && isValidCamera(parsed.cameraX) && isValidCamera(parsed.cameraY)) {
          return { scale: parsed.scale, cameraX: parsed.cameraX, cameraY: parsed.cameraY };
        }
        return { ...DEFAULT_VIEW };
      }
      const legacy = storage ? storage.getItem(LEGACY_ZOOM_KEY) : null;
      const scale = legacy === null || legacy === undefined ? NaN : Number(legacy);
      return { ...DEFAULT_VIEW, scale: isValidScale(scale) ? scale : DEFAULT_VIEW.scale };
    } catch (_) {
      return { ...DEFAULT_VIEW };
    }
  }

  // Saves the view. Returns false when a value is invalid or storage refuses the write.
  function saveView(storage, view) {
    if (!storage || !view || !isValidScale(view.scale) || !isValidCamera(view.cameraX) || !isValidCamera(view.cameraY)) return false;
    try {
      storage.setItem(KEY, JSON.stringify({ scale: view.scale, cameraX: view.cameraX, cameraY: view.cameraY }));
      return true;
    } catch (_) {
      return false;
    }
  }

  return { KEY, LEGACY_ZOOM_KEY, DEFAULT_VIEW, loadView, saveView };
});
