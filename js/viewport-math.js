(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ViewportMath = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function safeScale(value) {
    return Number.isFinite(value) && Math.abs(value) > 1e-12 ? value : 1;
  }

  // Wraps an angle in radians into (-PI, PI].
  function normalizeAngle(angle) {
    const TAU = 2 * Math.PI;
    let r = angle % TAU;
    if (r <= -Math.PI) r += TAU;
    else if (r > Math.PI) r -= TAU;
    return r;
  }

  // World-space bounds of a screen rectangle (CSS px) seen through the camera. Camera model:
  // screen = camera + scale * R(angle) * world, with R(a) = [[cos a, -sin a], [sin a, cos a]].
  // The four corners are mapped back to world space and the min/max taken, so a rotated view
  // gets the bounds of its rotated footprint. With angle 0 this is the axis-aligned rectangle.
  function screenRectWorldBounds(cameraX, cameraY, scale, angle, left, top, right, bottom, paddingCss = 0) {
    const s = safeScale(scale);
    const a = Number.isFinite(angle) ? angle : 0;
    const c = Math.cos(a);
    const sn = Math.sin(a);
    const paddingWorld = Math.max(0, Number(paddingCss) || 0) / Math.abs(s);
    const corners = [[left, top], [right, top], [left, bottom], [right, bottom]];
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [screenX, screenY] of corners) {
      const dx = screenX - cameraX;
      const dy = screenY - cameraY;
      const x = (dx * c + dy * sn) / s;
      const y = (-dx * sn + dy * c) / s;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    return [minX - paddingWorld, minY - paddingWorld, maxX + paddingWorld, maxY + paddingWorld];
  }

  function worldBounds(cameraX, cameraY, scale, width, height, paddingCss = 0, angle = 0) {
    return screenRectWorldBounds(cameraX, cameraY, scale, angle, 0, 0, width, height, paddingCss);
  }

  // Rotates the view by `delta` about a screen point, so the content under that point stays put:
  // camera' = p + R(delta) * (camera - p), angle' = angle + delta. Returns null for non-finite input.
  function rotateAroundPoint(cameraX, cameraY, angle, pointX, pointY, delta) {
    if (![cameraX, cameraY, angle, pointX, pointY, delta].every(Number.isFinite)) return null;
    const c = Math.cos(delta);
    const sn = Math.sin(delta);
    const vx = cameraX - pointX;
    const vy = cameraY - pointY;
    const nextX = pointX + (c * vx - sn * vy);
    const nextY = pointY + (sn * vx + c * vy);
    const nextAngle = normalizeAngle(angle + delta);
    if (!Number.isFinite(nextX) || !Number.isFinite(nextY) || !Number.isFinite(nextAngle)) return null;
    return { cameraX: nextX, cameraY: nextY, angle: nextAngle };
  }

  // The two frames must share an angle; a rotated preview is not supported (rotation frames are
  // rendered exact instead).
  function previewMatrix(committedCameraX, committedCameraY, committedScale, liveCameraX, liveCameraY, liveScale, committedAngle = 0, liveAngle = 0) {
    if (!(Math.abs(committedAngle - liveAngle) <= 1e-9)) return null;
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

  return { safeScale, normalizeAngle, screenRectWorldBounds, worldBounds, rotateAroundPoint, previewMatrix, zoomAroundPoint };
});
