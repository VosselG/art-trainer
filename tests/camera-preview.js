const assert = require('assert');
const V = require('../js/viewport-math.js');

console.log('=== CAMERA PREVIEW ===');

let committed = { x: 0, y: 0, s: 1 };
let live = { x: 0, y: 0, s: 1 };

live.x += 120;
live.y -= 40;
let m = V.previewMatrix(committed.x, committed.y, committed.s, live.x, live.y, live.s);
assert.deepStrictEqual(m, { ratio: 1, tx: 120, ty: -40 });
console.log('PASS repeated-pan aggregate transform');

const zoom1 = V.zoomAroundPoint(live.x, live.y, live.s, 1.1, 400, 300);
live = { x: zoom1.cameraX, y: zoom1.cameraY, s: zoom1.scale };
const zoom2 = V.zoomAroundPoint(live.x, live.y, live.s, 1.21, 400, 300);
live = { x: zoom2.cameraX, y: zoom2.cameraY, s: zoom2.scale };
m = V.previewMatrix(committed.x, committed.y, committed.s, live.x, live.y, live.s);
assert(m && m.ratio > 1);
console.log('PASS pan + repeated zoom preview composition');

committed = { ...live };
m = V.previewMatrix(committed.x, committed.y, committed.s, live.x, live.y, live.s);
assert.deepStrictEqual(m, { ratio: 1, tx: 0, ty: 0 });
console.log('PASS exact commit resets preview to identity');

console.log('All camera-preview tests passed.');
