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
assert(!/backdrop-filter/.test(css), 'panels use a flat dim background; live backdrop blur must not return');

// Glide navigation: indicator markup/CSS exist and the math loads before main.js.
assert(html.includes('id="glide-indicator"') && html.includes('id="glide-indicator-dot"'), 'glide indicator markup is required');
assert(html.indexOf('js/glide-math.js') > -1 && html.indexOf('js/glide-math.js') < html.indexOf('js/main.js'), 'glide-math.js must load before main.js');
assert(/body\.is-gliding\s+\.glide-indicator\s*\{[\s\S]*?display:\s*block/.test(css), 'indicator is shown only while gliding');
assert(/body\.glide-locked\s+\.custom-cursor\s*\{[\s\S]*?display:\s*none/.test(css), 'locked glide replaces the crosshair with the indicator');
assert(!/setInterval\(/.test(main.slice(main.indexOf('// --- Glide navigation ---'), main.indexOf("inputSurface.addEventListener('wheel'"))), 'glide must not poll');

const drawerImplementation = main.slice(main.indexOf('function clearStatsElement'), main.indexOf('function flashHUDItem'));
assert(!drawerImplementation.includes('setInterval('), 'drawer UI must not add polling');
assert(!drawerImplementation.includes('requestAnimationFrame('), 'drawer UI must not add an animation/render loop');

console.log('stats-drawer-ui: PASS');
