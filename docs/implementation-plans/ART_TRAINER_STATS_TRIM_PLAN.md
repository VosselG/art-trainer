# Art Trainer — Trim the stats modal to five views, and make History bars adaptive

Plan for Haiku. Change only the files named. Do not commit. Do not change `config.js`.

## Why
The owner wants to rethink what the app tracks and how it shows it. As a first step the stats modal is cut down to the views they want to keep: **Line directions, Corner angles, History, Rules, Shortcuts**. The shape views (Overview, Distribution, Map for Triangle, Rectangle, Circle) and the Relationships view are taken out of the interface.

Decisions the owner made (do not revisit):
- **Views only.** Only the screens and their entry points go. Every store keeps collecting, backups and Settings resets stay as they are, and old backups still import.
- **The HUD shape counts stay** as plain numbers (Triangle, Rectangle, Circle). They stop being buttons.
- **History bars get adaptive width**: fewer bars are wider (7D wide, 30D medium, All thin).

This task only *unhooks* the removed views. The render functions and CSS that only they use stay in the files as unreachable code, to be removed when the new design is decided (see "Left behind on purpose").

## Facts (read from the code)
- The rail is built once in `renderStatsRail` (`js/app/24-stats-modal.js`). Its groups are SHAPES, PRACTICE, HELP.
- `renderStatsDrawer` (`js/app/11-stats-drawer.js`) dispatches on `statsDrawerState.mode`: `shape`, `stroke-direction`, `corner-angles`, `history`, `relationships`, `shortcuts`, `rules`.
- HUD shape tiles are `<button class="hud-tile shape-stat-button">` in `index.html`; `11-stats-drawer.js` adds the click listeners and the selected state. The practice rows (Strokes, Corners) use the same `shape-stat-button` class and **keep** it.
- History bars (`renderHistoryBars`, `js/app/09-history-views.js`) are `.history-bar` inside `.history-bar-slot` inside `.history-chart`. The slot is `flex: 1 1 0`, so the slots already share the plot width; the bar is `width: 100%` but capped by `max-width: 10px` in `css/utility-views.css`. That cap is why 7 bars sit thin in wide slots. Removing the cap makes every bar fill its slot: 7 bars wide, 30 medium, many (weekly/monthly groups) thin. The 1px gap between slots, the 2px top radius and the 62px height rule are unchanged, so no design value is added.
- Four charts use `renderHistoryBars` (Overview timeline, Shapes subview, Coverage "Over time", Prompts "Shown per day"). All get the change. `renderDistributionBars` (`.variation-bar-slot`, `max-width: 14px`) is used only by the shape Distribution view, which is no longer reachable, so it is not touched.

The "Find" text of every edit below was checked to occur exactly once in its file (the three `hud-tile` lines in `index.html` are checked per id). If a Find does not match exactly once, stop and report.

## Part A — js/app/11-stats-drawer.js

### Edit 1
Remove the shape subview strip, and the shape loop of the HUD selection.

Find:
```js
function renderShapeSubviewNavigation(nav) {
  clearStatsElement(nav);
  nav.hidden = false;
  const views = [
    ['overview', 'Overview'],
    ['distribution', 'Distribution'],
    ['map', 'Map']
  ];
  for (const [view, label] of views) {
    const button = createStatsElement('button', `stats-subnav-button${statsDrawerState.shapeView === view ? ' is-selected' : ''}`, label);
    button.type = 'button';
    button.setAttribute?.('aria-pressed', statsDrawerState.shapeView === view ? 'true' : 'false');
    button.addEventListener('click', () => {
      if (statsDrawerState.shapeView === view) return;
      statsDrawerState.shapeView = view;
      renderStatsDrawer();
    });
    nav.appendChild(button);
  }
}

function updateStatsHudSelection() {
  for (const shape of ShapeVariationStats.SHAPES) {
    const row = document.getElementById(`shape-row-${shape.toLowerCase()}`);
    const selected = statsDrawerState.mode === 'shape' && statsDrawerState.shape === shape;
    if (row) {
      row.classList.toggle('is-selected', selected);
      row.setAttribute?.('aria-pressed', selected ? 'true' : 'false');
    }
  }
  const strokeRow = document.getElementById('practice-row-strokes');
```
Replace with:
```js
function updateStatsHudSelection() {
  const strokeRow = document.getElementById('practice-row-strokes');
```

### Edit 2
The view key no longer has shape or relationship parts.

Find:
```js
  const viewKey = [statsDrawerState.mode, statsDrawerState.shape, statsDrawerState.shapeView, statsDrawerState.historyView, statsDrawerState.relationshipView].join('|');
```
Replace with:
```js
  const viewKey = [statsDrawerState.mode, statsDrawerState.historyView].join('|');
```

### Edit 3
Remove the `shape` mode branch of `renderStatsDrawer`.

Find:
```js
  if (statsDrawerState.mode === 'shape') {
    const shapeName = statsDrawerState.shape;
    const stats = shapeName ? shapeVariationStats.getShape(shapeName) : null;
    if (!shapeName || !stats) {
      closeStatsDrawer();
      return;
    }
    renderShapeSubviewNavigation(subnav);
    if (statsDrawerState.shapeView === 'distribution') renderShapeDistributionView(content, stats);
    else if (statsDrawerState.shapeView === 'map') renderShapeMapView(content, shapeName, stats);
    else renderShapeOverviewView(content, stats);
    content.scrollTop = keepScroll;
    return;
  }

  clearStatsElement(subnav);
```
Replace with:
```js
  clearStatsElement(subnav);
```

### Edit 4
Remove the `relationships` branch.

Find:
```js
  } else if (statsDrawerState.mode === 'relationships') {
    renderRelationshipSubviewNavigation(subnav);
    renderRelationshipsView(content);
  } else if (statsDrawerState.mode === 'shortcuts') {
```
Replace with:
```js
  } else if (statsDrawerState.mode === 'shortcuts') {
```

### Edit 5
Remove `openShapeStatsDrawer`.

Find:
```js
function openShapeStatsDrawer(shapeName) {
  if (!ShapeVariationStats.SHAPES.includes(shapeName)) return;
  statsDrawerState.mode = 'shape';
  statsDrawerState.shape = shapeName;
  renderStatsDrawer();
}

function openPracticeStatsDrawer(mode) {
```
Replace with:
```js
function openPracticeStatsDrawer(mode) {
```

### Edit 6
Narrow the allow-list of `openUtilityStatsDrawer`.

Find:
```js
  if (!['history','relationships','shortcuts','rules'].includes(mode)) return;
```
Replace with:
```js
  if (!['history','shortcuts','rules'].includes(mode)) return;
```

### Edit 7
Remove the shape row click listeners.

Find:
```js
for (const shape of ShapeVariationStats.SHAPES) {
  document.getElementById(`shape-row-${shape.toLowerCase()}`)?.addEventListener('click', () => openShapeStatsDrawer(shape));
}
document.getElementById('practice-row-strokes')
```
Replace with:
```js
document.getElementById('practice-row-strokes')
```
(The rest of that line, `?.addEventListener('click', () => openPracticeStatsDrawer('stroke-direction'));`, stays exactly as it is.)

## Part B — js/app/24-stats-modal.js

### Edit 8
Remove the SHAPES group from the rail.

Find:
```js
    ['SHAPES', ShapeVariationStats.SHAPES.map((shape) => ({
      label: shapeDisplayName(shape),
      view: 'shape:' + shape,
      open: () => openShapeStatsDrawer(shape)
    }))],
    ['PRACTICE', [
```
Replace with:
```js
    ['PRACTICE', [
```

### Edit 9
Remove the Relationships rail button.

Find:
```js
      { label: 'Relationships', view: 'relationships', open: () => openUtilityStatsDrawer('relationships') },
```
Replace with: nothing (delete the whole line, including its line break).

### Edit 10
Selection no longer has a shape case.

Find:
```js
  const current = statsDrawerState.mode === 'shape' ? 'shape:' + statsDrawerState.shape : statsDrawerState.mode;
```
Replace with:
```js
  const current = statsDrawerState.mode;
```

## Part C — re-render calls of the removed views

### Edit 11 — js/app/03-recognition-engine.js
Find:
```js
    if (statsDrawerState.mode === 'shape' && statsDrawerState.shape === result.name) renderStatsDrawer();
    else if (statsDrawerState.mode === 'relationships' && relationshipResult && relationshipResult.events.length > 0) renderStatsDrawer();
    else if (statsDrawerState.mode === 'history') renderStatsDrawer();
```
Replace with:
```js
    if (statsDrawerState.mode === 'history') renderStatsDrawer();
```

### Edit 12 — js/app/18-autosave-export.js
Find:
```js
  if (statsDrawerState.mode === 'relationships') renderStatsDrawer();
  if (promptCardOpen) renderPromptCard();
```
Replace with:
```js
  if (promptCardOpen) renderPromptCard();
```

## Part D — HUD shape counts become plain numbers (index.html)
Three tiles. For each, two small edits: the opening tag becomes a `div`, and the closing `</button>` of that same tile becomes `</div>`. The icon and the count inside stay exactly as they are. The ids `shape-row-*` and `count-*` stay (the count flash uses `count-*`).

### Edit 13 (Triangle)
Find:
```html
<button id="shape-row-triangle" class="hud-tile shape-stat-button" type="button" aria-label="Show Triangle statistics" aria-pressed="false" title="Triangles">
```
Replace with:
```html
<div id="shape-row-triangle" class="hud-tile" title="Triangles">
```
Find:
```html
<span id="count-triangle" class="hud-count">0</span></button>
```
Replace with:
```html
<span id="count-triangle" class="hud-count">0</span></div>
```

### Edit 14 (Rectangle)
Find:
```html
<button id="shape-row-square" class="hud-tile shape-stat-button" type="button" aria-label="Show Rectangle statistics" aria-pressed="false" title="Rectangles">
```
Replace with:
```html
<div id="shape-row-square" class="hud-tile" title="Rectangles">
```
Find:
```html
<span id="count-square" class="hud-count">0</span></button>
```
Replace with:
```html
<span id="count-square" class="hud-count">0</span></div>
```

### Edit 15 (Circle)
Find:
```html
<button id="shape-row-circle" class="hud-tile shape-stat-button" type="button" aria-label="Show Circle statistics" aria-pressed="false" title="Circles">
```
Replace with:
```html
<div id="shape-row-circle" class="hud-tile" title="Circles">
```
Find:
```html
<span id="count-circle" class="hud-count">0</span></button>
```
Replace with:
```html
<span id="count-circle" class="hud-count">0</span></div>
```

Note: `.shape-hud` has `pointer-events: none` (`css/hud.css`), and only buttons and the utility strip turn it back on. So the tiles, like the Distance row, let the mouse pass through to the canvas, and their `title` tooltips will no longer show. That is accepted; keep the `title` attributes anyway.

`css/hud.css` is not changed: `.hud-tile` already sets its own layout and fill, and the hover/selected look comes only from `.shape-stat-button`, which the tiles no longer have. Check by eye that the three tiles look the same as before at rest.

## Part E — Adaptive bar width (css/utility-views.css)

### Edit 16
Find:
```css
  width: 100%;
  min-width: 1px;
  max-width: 10px;
  min-height: 1px;
```
Replace with:
```css
  width: 100%;
  min-width: 1px;
  min-height: 1px;
```
Nothing else in `.history-bar`, `.history-bar-slot` or `.history-chart` changes. Do not add a JS width, a variable or a new value.

## Part F — Docs

### docs/DESIGN_LANGUAGE.md

**Edit 17.** Find: `(SHAPES, PRACTICE, HELP)` → Replace with: `(PRACTICE, HELP)`

**Edit 18.** (section 13, Chart) Find: `bars are at most 62px high;` → Replace with: `bars are at most 62px high; History bars have no width cap: they share the plot width, so fewer bars (7D) are wider than many (All);`

### docs/PROJECT_OVERVIEW.md

**Edit 19** (section 2, HUD bullet). Find: `with the shape rows (Triangle, Square/Rectangle, Circle)` → Replace with: `with the shape counts (Triangle, Square/Rectangle, Circle; plain numbers, not buttons)`

**Edit 20** (section 2, Stats modal bullet). Find: `A left rail lists the groups SHAPES (Triangle, Rectangle, Circle), PRACTICE (Line directions, Corner angles, History, Relationships, Rules) and HELP (Shortcuts).` → Replace with: `A left rail lists the groups PRACTICE (Line directions, Corner angles, History, Rules) and HELP (Shortcuts).`

**Edit 21** (section 3, Shapes and the HUD). Find: `Clicking a shape row opens its statistics in the stats modal: **Overview**, **Distribution** and **Map** (`renderShapeSubviewNavigation`, `js/app/11-stats-drawer.js`).` → Replace with: `The counts are plain numbers: clicking them does nothing. The per-shape statistics views (Overview, Distribution, Map) were taken out of the interface; the data is still collected (see section 9).`

**Edit 22** (section 3, mode table). Delete the whole table row that starts with ``| `shape` | Triangle / Rectangle / Circle rows |`` and the whole row that starts with ``| `relationships` | the rail |``.

**Edit 23** (section 3, bullets under the table). Delete the whole bullet that starts with `- **Relationships** classifies pairs of shapes`.

**Edit 24** (same place). Find: `- **History** has ranges **7D**, **30D** and **All** (`js/app/09-history-views.js`).` → Replace with: `- **History** has ranges **7D**, **30D** and **All** (`js/app/09-history-views.js`). Its bar charts have no width cap, so the bars are wider the fewer there are (7D wide, 30D medium, All thin).`

**Edit 25** (section 6E, step 1). Find: `(and `shape` for a shape row) through an open function: `openShapeStatsDrawer`, `openPracticeStatsDrawer` or `openUtilityStatsDrawer`` → Replace with: `through an open function: `openPracticeStatsDrawer` or `openUtilityStatsDrawer``

**Edit 26** (same step). Find: `accepts only `history`, `relationships`, `shortcuts` and `rules`` → Replace with: `accepts only `history`, `shortcuts` and `rules``

**Edit 27** (section 6E, step 3). Find: `(Shape, History, Relationships) draws` → Replace with: `(History) draws`

**Edit 28** (section 8, row "Stats views"). Find: `open each view (History, Relationships, Line directions, Corner angles, Rules, a shape view)` → Replace with: `open each view (History, Line directions, Corner angles, Rules)`

**Edit 29** (section 8, History row). Find: `the 7D, 30D and All ranges;` → Replace with: `the 7D, 30D and All ranges (the bars are widest on 7D, narrower on 30D, thinnest on All, with no gaps wider than 1px between them);`

**Edit 30** (section 8, row "Stats modal"). Find: `HUD → each shape row (Overview, Distribution, Map), Line directions, Corner angles and Rules open the modal on that view` → Replace with: `HUD → Strokes (Line directions), Corners (Corner angles) and Stats (History) open the modal on that view; the Triangle, Rectangle and Circle counts are plain numbers and do nothing when clicked`

**Edit 31** (same row). Find: `the rail groups SHAPES, PRACTICE and HELP are all there` → Replace with: `the rail has only the groups PRACTICE and HELP, with Line directions, Corner angles, History, Rules and Shortcuts`

**Edit 32** (section 8, row "Zoom readout button and HUD Stats button"). Find: `the rail still lists History, Relationships and Shortcuts` → Replace with: `the rail still lists History and Shortcuts`

**Edit 33** (same row). Find: `the rail labels SHAPES, PRACTICE and HELP are 20px` → Replace with: `the rail labels PRACTICE and HELP are 20px`

**Edit 34** (section 8). Delete the whole table row that starts with `| Relationships (`shape-relationship-stats.js``.

**Edit 35** (section 8, row "Fonts"). Find: `(History, Relationships, Settings, Shortcuts, Rules, a shape view)` → Replace with: `(History, Settings, Shortcuts, Rules)`

**Edit 36** (section 9). Find: `- **Notes are stored but not shown anywhere yet, and cannot be deleted in the app.**` → Replace with:
```
- **Notes are stored but not shown anywhere yet, and cannot be deleted in the app.**
- **Unreachable stats code.** The shape Overview, Distribution and Map views and the Relationships view were taken out of the interface (no rail button, no HUD click). Their data is still collected and still in backups, the Settings reset rows for it still work, and their render functions (`renderShapeOverviewView`, `renderShapeDistributionView`, `renderShapeMapView`, `renderRelationshipsView` and helpers) and CSS are still in the files, unused. They go when the owner decides what the stats will track and show.
```

**Edit 37** (js/app list). Find: `stats modal: Practice, History and Relationships views.` → Replace with: `stats modal: History views (the Relationships view code is no longer reachable).`

Do not change section numbers or any other text.

## Do NOT change
- Any store, `shape-variation-stats.js`, `shape-relationship-stats.js`, `history-stats.js`, `telemetry-codecs.js`, `data-backup.js`, `data-transaction.js`, `10-data-settings.js` (reset rows stay), `02-stores.js`, `05-prompt-card.js` (the prompt "Relationship" tally stays).
- The render functions and helpers of the removed views (`renderShapeOverviewView`, `renderShapeDistributionView`, `renderShapeMapView`, `renderRelationships*`, `renderDistributionBars`, `renderRotationModes`, `allRelationshipPairs`, `attachRelationshipTooltip`, …) and their CSS (`.variation-*`, `.relationship-*`, heatmap CSS). They stay as unreachable code.
- `statsDrawerState` in `04-shape-hud.js` (the unused `shape`, `shapeView`, `mapModeByShape`, `relationshipView`, `relationshipPair` fields stay).
- History content (subviews, ranges, charts' data), Line directions, Corner angles, Rules, Shortcuts (`renderShortcutsView`: no key changed), `css/hud.css`, `css/stats-modal.css`, `css/stats-views.css`, `config.js`, any storage key, `index.html` outside the three tiles.
- No new variables, no new design values, no new files, no tests.

## Hand test (owner)
1. HUD: Triangle, Rectangle and Circle show the same as before but do not react to hover or click; the count still goes up and still flashes green when a shape is recognised. Strokes and Corners rows still open Line directions and Corner angles, with the selected look.
2. Stats button opens History. The rail shows only PRACTICE (Line directions, Corner angles, History, Rules) and HELP (Shortcuts). `?` opens Shortcuts; the rule line opens Rules. Escape and an outside press close the modal.
3. History 7D, 30D and All: bars are wide on 7D, medium on 30D and thin on All. Check Overview, Shapes, Coverage ("Over time") and Prompts ("Shown per day"). Hovering a bar still lights it and shows its tooltip. Bars still stop at 62px high; the baseline and the 1px gaps are unchanged. With only one or two days of data, note how it looks (see report back).
4. Draw a triangle, a rectangle and a circle with the stats modal open on History: it updates, nothing errors in the console.
5. Clear Canvas with History open: no error.
6. Settings → Reset data still lists the shape variation and Shape relationships rows and they still work. Export all then Import all still works.
7. Reload with the modal closed: no console errors.

## Report back
1. For each edit, whether the Find matched exactly once.
2. Any edit that could not be applied.
3. The diff size (lines changed) per file.
4. A search of `js/` and `css/` for the leftover names `openShapeStatsDrawer`, `renderShapeSubviewNavigation`, `relationshipView`, `mode === 'shape'`, `mode === 'relationships'`: list every hit that remains.
5. Anything you noticed that you did not change.

## Left behind on purpose (for the owner's overhaul talk)
Unreachable code and CSS of the removed views (listed in "Do NOT change"), the unused `statsDrawerState` fields, the data that is still collected and still backed up (shape variation and size/rotation/proportion maps, relationship totals and the canvas registry), and the Settings reset rows for them. One open question: with the cap gone, a History chart with only one or two bars shows one or two very wide bars. If that looks wrong, the fix is a design decision (a minimum number of slots), not part of this plan.
