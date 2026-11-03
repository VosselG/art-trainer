'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const html = read('index.html');
const css = read('css/style.css');
const main = read('js/main.js');

// Counters sit on the category chips, and the rest of the card is collapsed by default.
for (const category of ['line', 'shape', 'angle', 'mixed']) {
  assert(html.includes(`id="prompt-count-${category}"`), `the ${category} chip shows a completed count`);
}
assert(/<details id="prompt-options" class="prompt-options">/.test(html), 'options are a collapsed details section');
assert(!/<details id="prompt-options"[^>]*\sopen/.test(html), 'options start collapsed');
assert(/<details id="prompt-completed" class="prompt-completed">/.test(html), 'the Completed breakdown is a collapsed details section');
assert(!/<details id="prompt-completed"[^>]*\sopen/.test(html), 'the Completed breakdown starts collapsed');
assert(html.includes('id="prompt-complete-text"'), 'the completion flash has a text slot for its category count');
assert(html.includes('id="prompt-trace-toggle"') && html.includes('id="prompt-trace-controls"'), 'trace keeps its single toggle and collapsed controls');

// The card no longer shows the session-only warning, the coaching line, or the eyebrow.
assert(!html.includes('prompt-terminal-notice'), 'the card has no terminal notice element');
assert(!html.includes('prompt-why'), 'the card has no coaching line');
assert(!html.includes('prompt-eyebrow'), 'the card header has no eyebrow');
assert(!main.includes('Session-only: this outcome'), 'the session-only warning text is gone');
assert(main.includes("'Recognized - '"), 'the completion flash names the category and its count');

// The card height follows its content, capped for small viewports.
assert(!/\.prompt-card\s*\{[^}]*height:\s*min\(520px/s.test(css), 'the card no longer uses a fixed 520 px height');
assert(/\.prompt-card\s*\{[^}]*max-height:\s*min\(560px/s.test(css), 'the card caps its height and scrolls when needed');

console.log('prompt-card-overhaul: PASS');
