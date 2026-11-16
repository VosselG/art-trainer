# Art Trainer — stats modal views become consistent (part 2: cards, strips, rows, charts)

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added. This is **part 2 of 2**. Part 1 (`ART_TRAINER_STATS_MODAL_SHELL_PLAN.md`) must already be applied: it made the centred modal with the rail and created `css/stats-modal.css`. This part changes what is **inside** the modal so every view is built from the same four parts.

## What the user asked for (their words)

"The stats modals are kinda all over the place. Also let's overhaul them like we did with the settings modal. ... I want them to also be consistent design wise."

## Design (decided): four parts, used everywhere

1. **Card.** Everything that sits in the scroll area is a card (`.variation-section`: `--surface-1`, 1px `--panel-border`, 8px radius, 14px 16px padding, 12px apart; rules already added by part 1). A card may have a head (Passion One title + a small summary on the right) or no head. Totals go in a headless card. Notes and messages go inside the card they belong to. The only things allowed outside a card are one **strip** at the very top of a view.
2. **Strip.** One segmented control for every selector: the subview strip (Overview / Distribution / Map ...), the History range (7D / 30D / All), the metric pickers, the shape picker and the map-mode picker. One class for the buttons: `stats-subnav-button`. Selected = `--surface-3`, hover = `--surface-2`, idle = `--opacity-muted`. A strip that applies to the whole view sits loose at the top of the view; a strip that applies to one card sits inside that card, under its head.
3. **Row.** One row look. Label muted on the left, value (600, `--font-md`) on the right, a `--divider` hairline between rows and none under the last row. `.stats-total-row` and `.coverage-row` both follow it. The large headline number (`.is-hero`) keeps `--font-xl`.
4. **List button.** The pair rows (Relationships) and the preset wordings (Rules) are one component: `--surface-1`, 1px `--panel-border`, 6px radius, hover `--surface-2`, selected `--surface-3`.
5. **Chart.** Every bar chart has the same plot height, **64px** (the shape distributions and the History charts). Bars are at most 62px high. Meters and tracks are 6px pills. The direction rose is one size (200px, 160px under 640px wide).

Nothing new in colour, radius, font or motion: only values that already exist in `docs/DESIGN_LANGUAGE.md`. Plot heights and chart sizes are plain pixel values, the same kind as the existing 38px / 70px / 174px (they are not variables).

## Facts (verified 2026-11-15; line numbers are today's, match by the quoted text if they have moved; if a Fact is false, STOP and report which one)

1. Part 1 is applied: `css/stats-modal.css` exists, `css/stats-drawer.css` does not, `index.html` has `#stats-overlay`, and `js/app/24-stats-modal.js` exists. If not, stop and report: do not start.
2. `js/app/08-stats-views.js`: `createStatsSection(titleText, summaryText = '')` (about line 24) always builds a `.variation-section-head` (a `<span>` title and a `.variation-range` span) and returns the section. Nothing in `js/` calls `createStatsSection('', ...)` with an empty title.
3. Loose (not in a card) pieces today, all of which this plan fixes:
   - Totals appended straight to the view: `renderShapeOverviewView` (`appendStatsTotal(container, 'Shapes', ...)` with `is-hero`, line ~60), `renderStrokeDirectionView` (`'Lines'` and `'Line distance'`, ~232), `renderCornerAngleView` (`'Total corners'`, ~250), `renderHistoryOverview` (4 rows, `09-history-views.js` ~167–170), `renderHistoryPrompts` (5 rows, ~260–265), `renderRelationshipsOverview` (hero, ~299), `renderRelationshipsCanvas` (2 rows, ~325).
   - Notes: `container.appendChild(createStatsElement('div', 'stats-overview-note', ...))` after the map card (08 ~224); `container.appendChild(createStatsElement('div', 'coverage-note', ...))` after the rose card (08 ~242).
   - Empty messages: `container.appendChild(createStatsElement('div', 'variation-empty', 'No data yet'))` in `renderShapeMapView` (08 ~199) and `'No shape groups on this canvas'` in `renderRelationshipsCanvas` (09 ~327).
   - The shape picker in `renderHistoryCoverage` (`createStatsElement('div','stats-map-modes')` ... `container.appendChild(selector)`, 09 ~215–220) sits loose between two cards.
   - `renderRelationshipsPairs`: `const selector=createStatsElement('div','relationship-pair-list')` ... `container.appendChild(selector)` (09 ~314–316) sits loose above the detail card.
   - `19-rules-notes.js` `renderRulesView`: `container.appendChild(textarea)` (~line 54) and `container.appendChild(actions)` (~line 95) sit loose between cards.
4. Selector buttons that use the other class `stats-map-mode-button`: `08-stats-views.js` ~208; `09-history-views.js` ~64 (`renderHistoryRangeSelector`), ~178 (Timeline metric), ~217 (shape picker), ~233 (coverage metric). The subview strip buttons already use `stats-subnav-button` (`renderThreeWaySubnav` 08 ~264, `renderShapeSubviewNavigation` 11 ~10).
5. Chart constants in JS: `07-stats-distributions.js` `renderDistributionBars`: `bar.style.height = count > 0 ? \`${Math.max(3, Math.round(36 * fraction))}px\` : '1px'`; `09-history-views.js` `renderHistoryBars`: `\`${Math.max(3, Math.round(68 * fraction))}px\``.
6. CSS today:
   - `css/stats-views.css`: `.variation-bars { margin-top:8px; min-height:38px; ... }`, `.variation-bar-slot { ... height:38px; }`, `.coverage-summary { margin-top:10px; display:grid; gap:11px; }`, `.coverage-row`, `.coverage-meter { height:4px }`, `.coverage-row-value { ... opacity: var(--opacity-secondary); font-weight:600 }`, `.direction-rose { margin-top:8px; min-height:174px; ... }`, `.direction-rose svg { width:174px; height:174px }`, `.angle-coverage-row { ... min-height:20px }`, `.angle-coverage-track { height:8px }`, and at the end `@media (max-width: 640px) { .direction-rose { min-height:160px } .direction-rose svg { width:158px; height:158px } }`.
   - `css/utility-views.css`: line 1 comment "Phase 8: factual utility views share the existing HUD-attached drawer."; lines 3–9 `.history-range-selector, .history-metric-selector { display:flex; ... margin-bottom:9px }`; `.history-chart { height:82px; ... margin-top:8px; padding:7px 2px 2px; ... }`; `.history-bar-slot { ... height:70px; ... }`; `.shortcuts-view .variation-section-head { opacity: var(--opacity-faint); }`; `.rules-preset { ... }`; `.rules-past-row { ... padding:7px 0; border-top:1px solid var(--divider); }`; `.relationship-pair-list { display:grid; gap:3px }` and `.relationship-pair-row { ... background:transparent ... }`.
   - `css/stats-modal.css` (from part 1) carries over from the old drawer: the `.stats-subnav` rules, `.stats-subnav-button, .stats-map-mode-button` rules, the "Section tabs" `.stats-subnav .stats-subnav-button` rules, `.stats-total-row` / `.stats-total-label` / `.stats-total-value` / `.stats-total-row.is-hero` rules, `.stats-overview-grid`, `.stats-overview-note`, `.stats-map-modes`, `.stats-map-mode-button`, `.stats-map-header`, `.stats-map-scroll`, the `.stats-direction-view ...` rules, `.stats-corner-view .angle-coverage-bars`, the media block for the rose and the map scroll, and the card rules `.stats-scroll > .variation-section`, `.stats-modal .variation-section-head`, `.stats-modal .variation-range`, `.stats-modal .variation-bars { margin-top:7px; }`.
7. The Settings view also uses `appendStatsTotal` and `.stats-total-row` (Backups & restore card), so changing the row rules changes Settings slightly. This is intended; hand-test it.
8. Classes added in JS that this plan removes: `container.classList.add('stats-direction-view')` (08 ~228), `section.classList.add('stats-direction-chart')` (08 ~236), `container.classList.add('stats-corner-view')` (08 ~246). `rules-view` and `shortcuts-view` (set in `11-stats-drawer.js`) stay.
9. `docs/DESIGN_LANGUAGE.md` has a section 13 "Stats modal" (added by part 1) ending with the bullet "Each view is drawn into the scroll area ... The card, selector, row and chart rules for the views are added by part 2."

## Allowed files

`js/app/07-stats-distributions.js`, `js/app/08-stats-views.js`, `js/app/09-history-views.js`, `js/app/19-rules-notes.js`, `css/stats-modal.css`, `css/stats-views.css`, `css/utility-views.css`, `docs/DESIGN_LANGUAGE.md`, `docs/PROJECT_OVERVIEW.md`. Nothing else. Do not touch `11-stats-drawer.js`, `24-stats-modal.js`, `index.html`, `config.js`.

## Changes

### A. `js/app/08-stats-views.js` — helpers

1. `createStatsSection`: when both `titleText` and `summaryText` are empty (falsy) return the bare section without building a head. Exactly:

```js
function createStatsSection(titleText, summaryText = '') {
  const section = createStatsElement('div', 'variation-section');
  if (!titleText && !summaryText) return section;
  const head = createStatsElement('div', 'variation-section-head');
  ... (rest unchanged)
```

   Read the function first; keep the rest of the body as it is.
2. Right after it add two helpers:

```js
// A card with no head: used for totals and for messages that are not under a title.
function createStatsCard() {
  return createStatsSection('');
}

function appendStatsEmpty(container, text) {
  const card = createStatsCard();
  card.appendChild(createStatsElement('div', 'variation-empty', text));
  container.appendChild(card);
  return card;
}
```

### B. `js/app/08-stats-views.js` — the views

1. `renderShapeOverviewView`: replace the first line with
```js
  const totalCard = createStatsCard();
  appendStatsTotal(totalCard, 'Shapes', Number(stats.recognizedSamples || 0).toLocaleString()).classList?.add('is-hero');
  container.appendChild(totalCard);
```
2. `renderShapeMapView`: the empty branch becomes `appendStatsEmpty(container, 'No data yet');` (keep its `return`). The map-mode button class `stats-map-mode-button` → `stats-subnav-button` (keep the rest of that line). Replace the last two lines
```js
  container.appendChild(section);
  container.appendChild(createStatsElement('div', 'stats-overview-note', '...'));
```
with the note inside the card:
```js
  section.appendChild(createStatsElement('div', 'stats-overview-note', 'Each square is one size and rotation. Brighter means more shapes.'));
  container.appendChild(section);
```
   (keep the note's exact text). The selector `div.stats-map-modes` stays loose at the top: it is the view's strip.
3. `renderStrokeDirectionView`: delete `container.classList.add('stats-direction-view');` and `section.classList.add('stats-direction-chart');`. Put the two totals in a card:
```js
  const totalCard = createStatsCard();
  appendStatsTotal(totalCard, 'Lines', ...);            // same arguments as today
  appendStatsTotal(totalCard, 'Line distance', ...);    // same arguments as today
  container.appendChild(totalCard);
```
   Move the coverage note into the rose card: replace `container.appendChild(section); container.appendChild(createStatsElement('div', 'coverage-note', '...'));` with `section.appendChild(createStatsElement('div', 'coverage-note', '0° = right · 90° = down · 180° = left · 270° = up')); container.appendChild(section);` (keep the exact text).
4. `renderCornerAngleView`: delete `container.classList.add('stats-corner-view');`. `Total corners` goes in a headless card the same way.

### C. `js/app/09-history-views.js`

1. Rename `stats-map-mode-button` to `stats-subnav-button` in the five places listed in Fact 4 (keep everything else on those lines).
2. `renderHistoryOverview`: the four `appendStatsTotal(container, ...)` rows go into one `const totalCard = createStatsCard();` (keep the `linesRow.title = ...` line, pointing at the row returned from `appendStatsTotal(totalCard, 'Lines', ...)`), then `container.appendChild(totalCard);` before the Timeline card. `renderHistoryRangeSelector(container)` stays first and loose (it is the view's strip).
3. `renderHistoryPrompts`: the five `appendStatsTotal(container, ...)` rows go into one `totalCard` the same way (keep `completedRow.title = ...`), appended right where the first row was.
4. `renderHistoryCoverage`: do not append the shape picker `selector` to `container`. Delete the line `container.appendChild(selector);` and, right after `const section = createStatsSection(shapeDisplayName(shape), '');`, add `section.appendChild(selector);` so the picker sits inside the shape card under its head.
5. `renderRelationshipsOverview`: the hero row goes in a headless card:
```js
  const heroCard = createStatsCard();
  appendStatsTotal(heroCard, 'Relationships', Number(stats.totalRelationships||0).toLocaleString()).classList?.add('is-hero');
  container.appendChild(heroCard);
```
   (replace the two lines `const totalRow=...` and `totalRow.classList?.add('is-hero');`).
6. `renderRelationshipsPairs`: replace `container.appendChild(selector);` with
```js
  const listCard=createStatsSection('Shape pairs','');listCard.appendChild(selector);container.appendChild(listCard);
```
   (the statement ends the loop line; keep the `for` loop as is).
7. `renderRelationshipsCanvas`: the two totals go in a headless card (`appendStatsTotal(totalCard,'Shapes on canvas',...)`, `appendStatsTotal(totalCard,'Groups',...)`, `container.appendChild(totalCard)`), and the empty branch becomes `if(!groups.length){appendStatsEmpty(container,'No shape groups on this canvas');return;}`.
8. `renderHistoryBars`: `Math.round(68 * fraction)` → `Math.round(62 * fraction)`.

### D. `js/app/07-stats-distributions.js`

`Math.round(36 * fraction)` → `Math.round(62 * fraction)` (in `renderDistributionBars`).

### E. `js/app/19-rules-notes.js` — Rules in one card

In `renderRulesView`: `container.appendChild(textarea);` → `section.appendChild(textarea);` and `container.appendChild(actions);` → `section.appendChild(actions);` (`section` is the "Current rule" card, already appended to `container` at the top; appending to it later is fine). Nothing else changes: the order inside the card is head, Strokes row, text box, buttons.

### F. CSS

**`css/stats-modal.css`** (find rules by selector text):

1. **Delete** these carried-over rules and every media-query line for them: `.stats-subnav` (all of them, including `.stats-subnav[hidden]`, the `.stats-subnav-button, .stats-map-mode-button` rule, its hover/focus rule, its focus-visible rule, and the three "Section tabs" `.stats-subnav .stats-subnav-button` rules); `.stats-map-modes`; `.stats-map-mode-button`; every rule that starts with `.stats-direction-view` or `.stats-corner-view` (also inside the `@media (max-width: 720px)` block: remove the two `.stats-direction-view` rules there and keep `.stats-map-scroll { max-height:230px }`); `.stats-modal .variation-bars { margin-top:7px; }`; the existing `.stats-overview-grid` rule.
2. **Add** one block, "Strips", where the subnav rules were:

```css
/* Strips: the one segmented control for every selector (subview strip, History range and metric, shape picker, map-mode picker). */
.stats-subnav, .history-range-selector, .history-metric-selector, .stats-map-modes { display:flex; flex-wrap:wrap; gap:2px; box-sizing:border-box; padding:3px; border:1px solid var(--panel-border); border-radius:8px; background:var(--surface-1); }
.stats-subnav { flex:0 0 auto; margin:24px 20px 0 24px; }
.stats-subnav[hidden] { display:none; }
.variation-section > .history-metric-selector, .variation-section > .stats-map-modes { margin-top:8px; }
.stats-subnav-button { appearance:none; flex:1 1 auto; min-width:0; min-height:26px; padding:4px 8px; border:0; border-radius:6px; background:transparent; color:var(--text-color); font:inherit; font-size:var(--font-sm); font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; opacity:var(--opacity-muted); cursor:pointer; transition:opacity 90ms var(--ease-out-quart), background-color 90ms var(--ease-out-quart); }
.stats-subnav-button:hover, .stats-subnav-button:focus-visible { opacity:1; background:var(--surface-2); }
.stats-subnav-button.is-selected { opacity:1; background:var(--surface-3); }
.stats-subnav-button:focus-visible { outline:1px solid var(--text-color); outline-offset:1px; }
```

   (If part 1 gave `.stats-subnav` a different margin from `24px 20px 0 24px`, keep part 1's margin.)
3. **Rows.** Where the total-row rules are, add `.stats-total-row:last-child, .coverage-row:last-child { border-bottom:0; }` and change the `.stats-total-row.is-hero` rule to `padding:0; border-bottom:0;` keeping its `align-items` and the `.is-hero .stats-total-value` rule. Re-add the grid rule as `.stats-overview-grid { display:block; margin-top:0; }`.
4. **List buttons.** Add:

```css
/* List buttons: the pair rows (Relationships) and the preset wordings (Rules). */
.relationship-pair-row, .rules-preset { appearance:none; box-sizing:border-box; width:100%; margin:0; padding:6px 8px; border:1px solid var(--panel-border); border-radius:6px; background:var(--surface-1); color:var(--text-color); font:inherit; font-size:var(--font-sm); line-height:1.35; text-align:left; opacity:var(--opacity-muted); cursor:pointer; transition:opacity 90ms var(--ease-out-quart), background-color 90ms var(--ease-out-quart); }
.relationship-pair-row { display:flex; align-items:center; justify-content:space-between; gap:12px; }
.rules-preset { display:block; }
.relationship-pair-row + .relationship-pair-row, .rules-preset + .rules-preset { margin-top:4px; }
.relationship-pair-row:hover, .relationship-pair-row:focus-visible, .rules-preset:hover, .rules-preset:focus-visible { opacity:1; background:var(--surface-2); }
.relationship-pair-row.is-selected { opacity:1; background:var(--surface-3); }
.relationship-pair-row:focus-visible, .rules-preset:focus-visible { outline:1px solid var(--text-color); outline-offset:1px; }
```

**`css/utility-views.css`:**
- Line 1 comment → `/* Utility views: History charts, Settings parts, Shortcuts, Rules and the notes box. They are drawn inside the stats modal or the Settings modal. */`
- Delete the `.history-range-selector, .history-metric-selector { ... }` rule (lines 3–9).
- `.history-chart`: `height:64px; padding:0;` (keep `display:flex; align-items:flex-end; gap:1px; margin-top:8px; border-bottom; overflow:hidden`). `.history-bar-slot`: `height:64px`.
- Delete `.shortcuts-view .variation-section-head { ... }` (keep `.shortcuts-view .shortcut-dim`).
- Delete the old `.rules-preset` and `.rules-preset:hover, .rules-preset:focus-visible` rules (the new shared ones replace them).
- Delete the old `.relationship-pair-row` and its hover/selected rule. Keep `.relationship-pair-list`, but set it to `display:grid; gap:4px; margin-top:8px;` (the list now sits under a head).
- `.rules-past-row`: replace `padding:7px 0; border-top:1px solid var(--divider);` by `padding:8px 0; border-bottom:1px solid var(--divider);` and add `.rules-past-row:last-child { border-bottom:0; }`.

**`css/stats-views.css`:**
- `.variation-bars`: `min-height:64px`. `.variation-bar-slot`: `height:64px`.
- `.coverage-summary`: `margin-top:0; display:block;` (drop `gap`).
- `.coverage-row`: add `padding:10px 0; border-bottom:1px solid var(--divider);` (keep the rest).
- `.coverage-meter`: `height:6px`. `.angle-coverage-track`: `height:6px`.
- `.coverage-row-value`: `font-size:var(--font-md); opacity:1;` (keep tabular numerals, nowrap, weight 600).
- `.direction-rose`: `min-height:0;` and `svg { width:200px; height:200px; }`. The last media block becomes `@media (max-width: 640px) { .direction-rose svg { width:160px; height:160px; } }`.

### G. Docs (same task)

`docs/DESIGN_LANGUAGE.md`:
- Section 4, the 8px row: add "the cards inside the stats modal". The 6px row: add "the strip buttons, the list buttons".
- Section 13: replace the last bullet's sentence about part 2 with, and add, these bullets:
  - **Cards.** Every top-level piece of a view is a card (`.variation-section`): `--surface-1`, 1px `--panel-border`, 8px radius, 14px 16px padding, 12px apart, the same as the Settings cards. A card has a head (Passion One, twice `--font-xs`, 0.1em, uppercase, muted, with a `--divider` hairline) or none (totals). Notes and empty messages sit inside their card.
  - **Strip.** One segmented control for every selector, `.stats-subnav-button` buttons in a flex strip: 1px `--panel-border`, 8px radius, `--surface-1`, 3px padding, 2px gap; buttons 6px radius, `--font-sm`, 600, `--opacity-muted` idle, `--surface-2` hover and focus, `--surface-3` selected. The subview strip sits above the scroll area; a view-wide strip (History range, map mode) is the first thing in the scroll area; a strip that applies to one card sits inside that card.
  - **Row.** Label at `--opacity-muted`, value 600 `--font-md`, `--divider` hairline between rows and none after the last. The headline number of a view is `--font-xl` (600).
  - **List button.** `--surface-1`, 1px `--panel-border`, 6px radius, `--font-sm`; hover `--surface-2`; selected `--surface-3`; 4px apart.
  - **Chart.** Bar plots are 64px high with a `--panel-border` baseline; bars are at most 62px high; marks use `--opacity-mark`, and go to full strength on hover. Meters and tracks are 6px pills on `--surface-2`. The direction rose is 200px (160px under 640px wide).
- Section 8 ("Drawn by JavaScript"): add "bar heights (62px at most, in a 64px plot)".

`docs/PROJECT_OVERVIEW.md`:
- Section 7 "Adding a stats view" (renamed by part 1): add the rule: "Build the view from cards: use `createStatsSection(title, summary)` for a card with a head and `createStatsCard()` for a headless card (totals); put notes inside their card; use a strip (`stats-subnav-button` buttons) for any selector; use `appendStatsEmpty` for an empty message. Do not append loose rows or text straight to the view."
- Section 8 Hand-test map: add a row **Stats views (cards, strips, rows, charts)** with the hand test below, condensed to one cell, and add to the Settings modal row "the Backups & restore rows look like the stats rows".
- Stylesheet table: `css/stats-views.css` row — mention "charts and meters (64px plot, 6px meters)"; `css/utility-views.css` row — "History charts, Settings parts, Shortcuts, Rules and the notes box".

## Do NOT change

- Anything about the shell, the rail, the open/close logic, the title cutout (`24-stats-modal.js`, `11-stats-drawer.js`, `index.html`, `hud.css`).
- What the views show: no number, label, tooltip text, order of cards or data changes (only where a loose element lives and how it looks). No feedback, no gating, no thresholds.
- `:root` variables (do not add one). No new radius (12/10/8/6 only), no `backdrop-filter`, no `prefers-reduced-motion`, easing stays `var(--ease-out-quart)`.
- The heatmap grid, the rose drawing code, the tooltip (`.variation-bar-tooltip`), the Settings modal's own rows, buttons and sliders. `config.js` version.
- Do not run or add tests. Do not commit. Stay on `main`.

## Rules for the implementer

1. Read every file you edit before editing it. Match by quoted text if line numbers have moved.
2. If a Fact is false, stop and report which one.
3. Change only the files in "Allowed files".
4. When done, report: the output of
   `rg -n "stats-map-mode-button|stats-direction-view|stats-direction-chart|stats-corner-view|stats-drawer" css js index.html` (must show only the file name `11-stats-drawer.js` and nothing else),
   `rg -n "createStatsCard|appendStatsEmpty" js` (every call site),
   `rg -n "container.appendChild\(createStatsElement\('div', '(stats-overview-note|coverage-note|variation-empty)'" js` (must be empty),
   `rg -n "38px|70px|82px|174px|188px" css` (must show no chart size left; report any hit),
   and every line you changed (file and line numbers).

## Hand test (the owner does this)

Open each view and check it looks like the Settings modal inside: cards on `--surface-1`, Passion One heads, hairline rows.
- **Triangle / Rectangle / Circle**, Overview: a headless card with the big number, then the Variety card with meters (thin 6px pills). Distribution: Size / Rotation / Proportion cards; bars are short and the same height in every card. Map: the picker strip (when there is more than one map) at the top, one card, the note inside the card under the map; empty shape shows "No data yet" inside a card.
- **Line directions:** a card with Lines and Line distance, then the rose card with the angle note inside it under the rose; the rose is one size, no stretched empty space. **Corner angles:** the total card, then the coverage card with 6px tracks.
- **History:** range strip (7D / 30D / All) at the top of Overview, Shapes, Coverage and Prompts, the same strip look as the sub-view strip above. Overview: totals card, Timeline card with the metric strip inside it; charts are 64px high. Coverage: the shape strip is inside the shape card under its name; the metric strip is inside the Over time card. Prompts: totals card, Shown per day, 3D forms rows.
- **Relationships:** Overview: big number card, By type rows, Shape pairs buttons in one card. Pairs: the pair buttons in a "Shape pairs" card, the selected one lighter, then the detail card. Canvas: totals card then group cards; an empty canvas shows its message in a card.
- **Rules:** one Current rule card holds the Strokes row, the text box and the buttons; Built-in rules are list buttons that look like the pair buttons; Past rules rows have hairlines between them and none under the last.
- **Shortcuts:** the three group heads look like every other head (not faded).
- **Settings:** open it: Backups & restore rows (Storage status, Last backed up) still look right; nothing else changed.
- Draw a stroke with a view open: numbers update live, nothing jumps or loses its scroll position.
- At about 400 px wide: strips wrap instead of overflowing, no horizontal scroll; the rose shrinks to 160px.
