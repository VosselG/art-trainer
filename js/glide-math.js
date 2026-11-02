(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GlideMath = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Tunable feel. Distances are mouse-travel CSS px, speed is a multiple of the
  // larger viewport dimension per second, time is milliseconds.
  //   maxRadius  - mouse travel for full deflection; larger = lower sensitivity.
  //   maxSpeedViewportsPerSecond - view speed at full deflection.
  const DEFAULTS = Object.freeze({
    maxRadius: 320,
    deadZone: 10,
    exponent: 1.7,
    tauMs: 140,
    maxSpeedViewportsPerSecond: 1.1
  });

  function clampStick(stickX, stickY, maxRadius) {
    const radius = Math.hypot(stickX, stickY);
    if (!(radius > maxRadius) || !(maxRadius > 0)) return { x: stickX, y: stickY };
    const ratio = maxRadius / radius;
    return { x: stickX * ratio, y: stickY * ratio };
  }

  // Deflection 0..1 after removing the dead zone; continuous at the dead-zone edge.
  function deflection(stickX, stickY, config) {
    const cfg = config || DEFAULTS;
    const radius = Math.hypot(stickX, stickY);
    if (!(radius > cfg.deadZone)) return 0;
    const span = Math.max(1e-6, cfg.maxRadius - cfg.deadZone);
    return Math.min(1, (radius - cfg.deadZone) / span);
  }

  // Target view velocity in screen px/s for a given stick position.
  function stickToTargetVelocity(stickX, stickY, maxSpeedPxPerSecond, config) {
    const cfg = config || DEFAULTS;
    const t = deflection(stickX, stickY, cfg);
    if (t === 0) return { x: 0, y: 0 };
    const radius = Math.hypot(stickX, stickY);
    const speed = maxSpeedPxPerSecond * Math.pow(t, cfg.exponent);
    return { x: (stickX / radius) * speed, y: (stickY / radius) * speed };
  }

  // Frame-rate independent exponential smoothing of one velocity component.
  function smoothVelocity(current, target, dtMs, tauMs) {
    if (!(dtMs > 0)) return current;
    if (!(tauMs > 0)) return target;
    const alpha = 1 - Math.exp(-dtMs / tauMs);
    return current + (target - current) * alpha;
  }

  // Snap a float camera coordinate so its distance from the committed camera is a
  // whole number of device pixels. That keeps pan commits eligible for the
  // scroll-blit path and makes compositor preview translations pixel-crisp.
  function quantizeCamera(virtual, committed, devicePixelRatio) {
    const dpr = devicePixelRatio > 0 ? devicePixelRatio : 1;
    return committed + Math.round((virtual - committed) * dpr) / dpr;
  }

  function maxSpeedPxPerSecond(viewportWidth, viewportHeight, config) {
    const cfg = config || DEFAULTS;
    return Math.max(viewportWidth, viewportHeight) * cfg.maxSpeedViewportsPerSecond;
  }

  return {
    DEFAULTS,
    clampStick,
    deflection,
    stickToTargetVelocity,
    smoothVelocity,
    quantizeCamera,
    maxSpeedPxPerSecond
  };
});
