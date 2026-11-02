const assert = require('assert');
const GlideMath = require('../js/glide-math.js');

const cfg = GlideMath.DEFAULTS;
const MAX = 2000;
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

// --- clampStick ---
assert.deepStrictEqual(GlideMath.clampStick(30, 40, 100), { x: 30, y: 40 }, 'inside radius is untouched');
const clamped = GlideMath.clampStick(300, 400, 100);
assert(near(Math.hypot(clamped.x, clamped.y), 100), 'outside radius is clamped to the circle');
assert(near(clamped.x / clamped.y, 300 / 400), 'clamping preserves direction');

// --- dead zone ---
for (const r of [0, 1, cfg.deadZone - 0.01, cfg.deadZone]) {
  assert.deepStrictEqual(GlideMath.stickToTargetVelocity(r, 0, MAX), { x: 0, y: 0 }, `dead zone ignores r=${r}`);
}
assert.deepStrictEqual(GlideMath.stickToTargetVelocity(0, -cfg.deadZone, MAX), { x: 0, y: 0 });
// Continuity: just outside the dead zone the speed is tiny, not a jump.
const justOut = GlideMath.stickToTargetVelocity(cfg.deadZone + 0.5, 0, MAX).x;
assert(justOut > 0 && justOut < MAX * 0.001, `speed is continuous at the dead-zone edge (got ${justOut})`);

// --- direction and symmetry ---
const right = GlideMath.stickToTargetVelocity(80, 0, MAX);
const left = GlideMath.stickToTargetVelocity(-80, 0, MAX);
const down = GlideMath.stickToTargetVelocity(0, 80, MAX);
const up = GlideMath.stickToTargetVelocity(0, -80, MAX);
assert(right.x > 0 && right.y === 0, 'push right -> positive x');
assert(near(left.x, -right.x) && left.y === 0, 'left mirrors right');
assert(down.y > 0 && up.y < 0 && near(down.y, -up.y), 'vertical pushes are symmetric');
const diagonal = GlideMath.stickToTargetVelocity(60, 60, MAX);
assert(near(diagonal.x, diagonal.y), 'diagonal push gives equal components');

// --- speed grows with distance, saturates at max ---
let previous = 0;
for (let r = cfg.deadZone + 1; r <= cfg.maxRadius; r += 5) {
  const speed = GlideMath.stickToTargetVelocity(r, 0, MAX).x;
  assert(speed > previous, `speed strictly increases (r=${r})`);
  previous = speed;
}
assert(near(GlideMath.stickToTargetVelocity(cfg.maxRadius, 0, MAX).x, MAX, 1e-6), 'full deflection reaches max speed');
assert(near(GlideMath.stickToTargetVelocity(cfg.maxRadius * 5, 0, MAX).x, MAX, 1e-6), 'beyond max radius stays at max speed');
// Exponent > 1: half deflection is well under half speed (fine control near centre).
const halfStick = cfg.deadZone + (cfg.maxRadius - cfg.deadZone) / 2;
assert(GlideMath.stickToTargetVelocity(halfStick, 0, MAX).x < MAX * 0.5, 'response curve favours fine control');

// --- smoothing ---
assert.strictEqual(GlideMath.smoothVelocity(5, 100, 0, 140), 5, 'zero dt changes nothing');
assert.strictEqual(GlideMath.smoothVelocity(5, 100, 16, 0), 100, 'zero tau snaps to target');
let v = 0;
for (let i = 0; i < 200; i++) v = GlideMath.smoothVelocity(v, 1000, 16, 140);
assert(near(v, 1000, 1e-3), 'smoothing converges to target');
let monotone = 0, ok = true;
for (let i = 0; i < 50; i++) { const next = GlideMath.smoothVelocity(monotone, 500, 16, 140); if (next < monotone || next > 500) ok = false; monotone = next; }
assert(ok, 'smoothing never overshoots');
// Frame-rate independence: 1 x 160ms step equals 10 x 16ms steps.
let coarse = GlideMath.smoothVelocity(0, 800, 160, 140);
let fine = 0; for (let i = 0; i < 10; i++) fine = GlideMath.smoothVelocity(fine, 800, 16, 140);
assert(near(coarse, fine, 1e-6), 'smoothing is frame-rate independent');

// --- quantizeCamera ---
for (const dpr of [1, 1.25, 1.5, 2, 2.5]) {
  for (const committed of [0, 131.0958, -138.132, 12345.6789]) {
    for (const delta of [0, 0.01, 0.49, 0.5, 3.3333, -7.77, 250.1234]) {
      const q = GlideMath.quantizeCamera(committed + delta, committed, dpr);
      const devicePixels = (q - committed) * dpr;
      assert(near(devicePixels, Math.round(devicePixels), 1e-6), `shift is whole device px (dpr ${dpr}, delta ${delta})`);
      assert(Math.abs(q - (committed + delta)) <= 0.5 / dpr + 1e-9, 'quantisation error is at most half a device px');
    }
  }
}
assert.strictEqual(GlideMath.quantizeCamera(10.4, 10, 0), 10, 'invalid dpr falls back to 1');

// --- max speed from viewport ---
assert.strictEqual(GlideMath.maxSpeedPxPerSecond(1000, 500), 1000 * cfg.maxSpeedViewportsPerSecond);
assert.strictEqual(GlideMath.maxSpeedPxPerSecond(400, 900), 900 * cfg.maxSpeedViewportsPerSecond);

console.log('glide-math: PASS');
