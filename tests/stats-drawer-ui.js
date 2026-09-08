const fs = require('fs');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'css/style.css'), 'utf8');
const main = fs.readFileSync(path.join(root, 'js/main.js'), 'utf8');

function occurrences(text, needle) {
  return text.split(needle).length - 1;
}

assert.strictEqual(occurrences(html, 'id="stats-drawer"'), 1, 'there must be exactly one shared stats drawer');
assert.strictEqual(occurrences(html, 'id="stats-content"'), 1, 'there must be exactly one shared stats content surface');
assert(!html.includes('id="variation-inspector"'), 'legacy shape inspector DOM must be removed');
assert(!html.includes('id="practice-inspector"'), 'legacy combined practice inspector DOM must be removed');

for (const mode of ["'shape'", "'stroke-direction'", "'corner-angles'"]) {
  assert(main.includes(mode), `drawer state should support ${mode}`);
}
for (const view of ["'overview'", "'distribution'", "'map'"]) {
  assert(main.includes(view), `shape drawer should support ${view}`);
}
assert(main.includes("title.textContent = 'Stroke directions'"), 'Stroke row needs its own view');
assert(main.includes("title.textContent = 'Corner angles'"), 'Corner row needs its own view');
assert(main.includes('renderShapeSubviewNavigation'), 'shape subview navigation should be rendered explicitly');
assert(main.includes("statsDrawerState.shapeView = view"), 'shape subview selection should be stateful');
assert(main.includes("if (statsDrawerState.mode === 'shape' && statsDrawerState.shape === shapeName)"), 'clicking the selected shape should toggle the drawer closed');
assert(main.includes("if ((e.key === 'Escape' || e.code === 'Escape') && statsDrawerState.mode)"), 'Escape should close the drawer');

assert(/body\s*\{[\s\S]*?overflow:\s*hidden/.test(css), 'opening UI must not make the document scroll');
assert(/\.stats-cluster\s*\{[\s\S]*?position:\s*absolute/.test(css), 'HUD + drawer cluster should be viewport anchored');
assert(/\.stats-drawer\s*\{[\s\S]*?overflow:\s*hidden/.test(css), 'drawer shell should constrain dense content');
assert(css.includes('@media (max-width: 720px)'), 'narrow-screen HUD-above-drawer fallback should exist');
assert(css.includes('#infinite-canvas.camera-preview-active ~ .stats-cluster .stats-drawer'), 'camera-preview blur optimization must include the nested drawer');

const drawerImplementation = main.slice(main.indexOf('function clearStatsElement'), main.indexOf('function flashHUDItem'));
assert(!drawerImplementation.includes('setInterval('), 'drawer UI must not add polling');
assert(!drawerImplementation.includes('requestAnimationFrame('), 'drawer UI must not add an animation/render loop');

console.log('stats-drawer-ui: PASS');
