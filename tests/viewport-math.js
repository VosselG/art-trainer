const assert = require('assert');
const V = require('../js/viewport-math.js');

function close(a, b, eps = 1e-9) {
  assert(Math.abs(a - b) <= eps, `${a} != ${b}`);
}

console.log('=== VIEWPORT MATH ===');

assert.deepStrictEqual(V.worldBounds(0, 0, 1, 1280, 720, 0), [0, 0, 1280, 720]);
assert.deepStrictEqual(V.worldBounds(100, -50, 2, 1000, 500, 0), [-50, 25, 450, 275]);
assert.deepStrictEqual(V.worldBounds(-100, 50, 0.5, 1000, 500, 0), [200, -100, 2200, 900]);
console.log('PASS camera -> world viewport bounds');

const beforeWorldX = (300 - 40) / 1.25;
const beforeWorldY = (200 + 10) / 1.25;
const z = V.zoomAroundPoint(40, -10, 1.25, 2.5, 300, 200);
close((300 - z.cameraX) / z.scale, beforeWorldX);
close((200 - z.cameraY) / z.scale, beforeWorldY);
console.log('PASS cursor-anchored zoom invariance');
assert.strictEqual(V.zoomAroundPoint(1e308, 1e308, 1, 1e308, -1e308, -1e308), null);
console.log('PASS overflow-safe extreme zoom');

const m = V.previewMatrix(10, 20, 2, 50, -5, 3);
close(m.ratio, 1.5);
close(m.tx, 35);
close(m.ty, -35);
// A screen point from the committed bitmap should map exactly to the live camera.
const worldX = 7, worldY = -4;
const committedScreenX = worldX * 2 + 10;
const committedScreenY = worldY * 2 + 20;
close(committedScreenX * m.ratio + m.tx, worldX * 3 + 50);
close(committedScreenY * m.ratio + m.ty, worldY * 3 - 5);
console.log('PASS committed -> live preview transform');

console.log('All viewport-math tests passed.');
