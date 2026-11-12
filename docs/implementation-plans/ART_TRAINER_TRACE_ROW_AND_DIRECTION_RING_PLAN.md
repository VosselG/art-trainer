# Art Trainer — trace button on the action row, and a cleaner stroke-direction ring

Two small independent UI jobs (CSS/markup, plus one JS deletion).

## Job 1 — "Trace prompt" button joins the Try again / Skip / Stop row

### Now
In the active prompt card (`index.html` lines ~99-104) the buttons `#prompt-try-again`, `#prompt-skip`, `#prompt-stop` sit in
`<div class="prompt-actions">`, right-aligned (`css/style.css:1400`, `justify-content:flex-end`). The button
`#prompt-trace-toggle` is a separate element below that row (`index.html:104`), centered
(`css/style.css:1388`: `justify-self:center; min-width:120px`).

### Want
One row. "Trace prompt" at the left edge of the card, the three existing buttons stay at the right, all four vertically aligned.

### Change
1. `index.html`: move the `<button id="prompt-trace-toggle" ...>` element, unchanged (same id, classes, aria attributes, label),
   to be the FIRST child inside `<div class="prompt-actions">`, before `#prompt-try-again`. It must no longer be a sibling below
   the row. Keep `<details id="prompt-trace-controls">` where it is (below the row).
2. `css/style.css`:
   - `.prompt-actions` (line ~1400): change `align-items:end` to `align-items:center`.
   - `.prompt-trace-toggle` (line ~1388): replace `justify-self:center; min-width:120px;` with `margin-right:auto; white-space:nowrap;`
     (the auto margin pushes it to the left while the other three stay right; no min-width so the four buttons fit in the ~300 px
     card, which is about 90 px + 180 px).
   - Leave the `[aria-pressed="true"]` rule for the toggle as it is.
3. No JS change: `05-prompt-card.js:319` and `06-prompt-lifecycle.js:269` find the button by id.

Do not change button sizes, fonts or any other card layout.

## Job 2 — Stroke-direction ring: remove the arrows, pin the legend to the bottom of the modal

### Now
- `renderDirectionRose` in `js/app/07-stats-distributions.js` (lines ~414-419) draws four arrow labels `→ ↓ ← ↑`
  (`class="direction-cardinal"`) at the compass points on the ring.
- `renderStrokeDirectionView` in `js/app/08-stats-views.js` (lines ~220-235) puts the legend line
  `0° = right · 90° = down · 180° = left · 270° = up` (`.coverage-note`) directly under the ring.

### Want
No arrows on the ring (keep the hover tooltips, click selection and everything else). The legend sits at the bottom of the modal.

### Change
1. `js/app/07-stats-distributions.js`: delete the `for (const [labelText, x, y] of [['→', 92, 50], ...]) { ... }` block
   (lines ~414-419) that creates the `direction-cardinal` text elements. Change nothing else in that function.
2. `css/style.css`: delete the now unused `.direction-cardinal` rule (line ~846).
3. Pin the legend to the bottom. `#stats-content` is `.stats-drawer-content` (a flex child of the drawer with its own scroll);
   `renderStrokeDirectionView` adds the class `stats-direction-view` to it, and `11-stats-drawer.js:74` resets `className` on every
   render, so a `.stats-direction-view` rule cannot leak to other views. Add to `css/style.css` near the existing
   `.stats-direction-view .direction-rose` rules (line ~1153):

       .stats-direction-view { display: flex; flex-direction: column; }
       .stats-direction-view .stats-direction-chart { margin-top: 20px; }
       .stats-direction-view .coverage-note { margin-top: auto; padding-top: 12px; }

   and in `js/app/08-stats-views.js` `renderStrokeDirectionView`: move the legend OUT of the section so it is a direct child of
   the container, appended AFTER the section: replace
   `section.appendChild(createStatsElement('div', 'coverage-note', '0° = right ...'));` + `container.appendChild(section);` by
   `container.appendChild(section);` then `container.appendChild(createStatsElement('div', 'coverage-note', '<same text>'));`.
   Keep the text exactly. Make the section take the free height so the legend is pushed to the bottom: give that section the
   extra class `stats-direction-chart` (`section.classList.add('stats-direction-chart')`) and add
   `.stats-direction-view .stats-direction-chart { flex: 1 0 auto; }`
   (merge with the `margin-top` rule above; one rule is enough). The `margin-top:auto` on the note then sits it at the bottom
   when there is spare height; when the drawer is short, the content scrolls as before.
4. Keep the ring size, the two total rows at the top and the "Direction coverage" heading as they are. In the 720 px media block
   nothing needs to change.

## Rules
Only `index.html`, `css/style.css`, `js/app/07-stats-distributions.js`, `js/app/08-stats-views.js`. No tests, no commits, no
wording changes (a separate wording pass comes later), no unrelated changes. If the code does not match this description, stop
and report instead of guessing.

## Hand test (user)
1. Start a prompt: "Trace prompt" is at the left of the row with Try again / Skip / Stop at the right, all level. It still
   toggles tracing, still shows pressed state, and is disabled while drawing. Trace controls below behave as before.
2. Stroke directions modal: no arrows around the ring; hover/click on a spoke still shows its tooltip; the legend line sits at
   the bottom of the modal. Other stats views (Corners, shape stats) look exactly as before.
3. Narrow window / small height: the modal still scrolls and nothing overlaps.
