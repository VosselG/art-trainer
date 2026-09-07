(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ViewportMath = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function safeScale(value) {
    return Number.isFinite(value) && Math.abs(value) > 1e-12 ? value : 1;
  }

  function worldBounds(cameraX, cameraY, scale, width, height, paddingCss = 0) {
    const s = safeScale(scale);
    const paddingWorld = Math.max(0, Number(paddingCss) || 0) / Math.abs(s);
    const x0 = (0 - cameraX) / s;
    const y0 = (0 - cameraY) / s;
    const x1 = (width - cameraX) / s;
    const y1 = (height - cameraY) / s;
    return [
      Math.min(x0, x1) - paddingWorld,
      Math.min(y0, y1) - paddingWorld,
      Math.max(x0, x1) + paddingWorld,
      Math.max(y0, y1) + paddingWorld
    ];
  }

  function previewMatrix(committedCameraX, committedCameraY, committedScale, liveCameraX, liveCameraY, liveScale) {
    const s0 = safeScale(committedScale);
    const ratio = liveScale / s0;
    if (!Number.isFinite(ratio) || ratio <= 0) return null;
    const tx = liveCameraX - ratio * committedCameraX;
    const ty = liveCameraY - ratio * committedCameraY;
    if (!Number.isFinite(tx) || !Number.isFinite(ty)) return null;
    return { ratio, tx, ty };
  }

  function zoomAroundPoint(cameraX, cameraY, oldScale, newScale, clientX, clientY) {
    const oldS = safeScale(oldScale);
    if (!Number.isFinite(newScale) || newScale <= 1e-12) return null;
    const ratio = newScale / oldS;
    const nextCameraX = clientX - (clientX - cameraX) * ratio;
    const nextCameraY = clientY - (clientY - cameraY) * ratio;
    if (!Number.isFinite(ratio) || !Number.isFinite(nextCameraX) || !Number.isFinite(nextCameraY)) return null;
    return { cameraX: nextCameraX, cameraY: nextCameraY, scale: newScale };
  }

  return { safeScale, worldBounds, previewMatrix, zoomAroundPoint };
});
