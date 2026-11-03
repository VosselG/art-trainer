(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ViewZoom = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const KEY = 'art-trainer-view-zoom';
  const DEFAULT_SCALE = 1;
  // Same guard the wheel handler uses, so anything it can produce can be restored.
  const MIN_SCALE = 1e-12;
  const MAX_SCALE = 1e12;

  // Returns the saved zoom scale, or 1 when nothing valid is saved.
  function load(storage) {
    try {
      const raw = storage ? storage.getItem(KEY) : null;
      if (raw === null || raw === undefined) return DEFAULT_SCALE;
      const value = Number(raw);
      return Number.isFinite(value) && value >= MIN_SCALE && value <= MAX_SCALE ? value : DEFAULT_SCALE;
    } catch (_) {
      return DEFAULT_SCALE;
    }
  }

  // Saves the zoom scale. Returns false when the value is invalid or storage refuses it.
  function save(storage, scale) {
    if (!storage || !Number.isFinite(scale) || scale < MIN_SCALE || scale > MAX_SCALE) return false;
    try {
      storage.setItem(KEY, String(scale));
      return true;
    } catch (_) {
      return false;
    }
  }

  return { KEY, DEFAULT_SCALE, load, save };
});
