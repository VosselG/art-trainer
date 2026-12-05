# Art Trainer: bottom box cleanup plan (only the perspective panel stays)

Written 2026-12-04 by the planner (Sonnet). The implementer (Haiku) applies it and does not commit.

## 1. Why

The bottom box (`#shape-hud`) holds the perspective section on top and, below it, the three shape tiles (Triangle, Rectangle, Circle) and the Strokes, Distance and Corners rows. The owner wants the tiles and rows gone. The box stays, as the home of the perspective panel (the id and the receding behaviour do not change).

What goes:

- The three shape tiles and their counts, and the green flash when a shape is recognised.
- The Strokes, Distance and Corners rows. Strokes and Corners were also the buttons that opened the Line directions and Corner angles views: those views stay and are reached from the stats modal's rail (and Stats on the command bar opens History).

What stays: shape recognition, every counter and store (nothing in storage, backups or resets changes), the Line directions and Corner angles views, and every History line.

Known cost (tell the owner in the summary): the History graphs start at the first recorded day and draw no baseline, so the lifetime totals from before History existed (Strokes, Distance, Corners, the three shape counts) are no longer shown anywhere once the rows are gone. The data is still stored and in backups. This plan does not change History; the owner can ask for a baseline later.

## 2. Version

By hand in `config.js`: raise the minor number by one and set the patch to 0 (a behaviour change), whatever it is when you apply this plan. Name the new version in the completion summary. Write the number nowhere else.

## 3. Files that may change

- `index.html`
- `js/app/03-recognition-engine.js`
- `js/app/04-shape-hud.js`
- `js/app/10-data-settings.js`
- `js/app/11-stats-drawer.js`
- `js/app/13-render-and-strokes.js`
- `css/hud.css`
- `css/stats-modal.css`
- `docs/DESIGN_LANGUAGE.md`
- `docs/PROJECT_OVERVIEW.md`
- `config.js` (by hand, section 2)

## 4. How it works

The two `hud-group` blocks leave the markup, so every script that wrote into them goes too: `updateShapeHUD`, `updatePracticeHUD`, `flashHUDItem`, the two `practice-row-*` click listeners and the row selection code in `updateStatsHudSelection` (the function keeps its name and still marks the Stats button). Helpers other scripts still use stay in `04-shape-hud.js`: `shapeDisplayName`, `CSS_PX_PER_METER`, `trimFixed`, `formatStrokeDistance`, `statsDrawerState` and `buildCoverageSnapshot`. The tile and row CSS goes, and the perspective section loses the hairline and bottom padding that separated it from the rows.

## 5. Edits

Apply in order. Every Find must match exactly once.

### 5.1 The markup `index.html`

Find:
```
      </div>
      <div class="hud-group" role="group" aria-label="Shapes">
        <div class="hud-shapes">
          <div id="shape-row-triangle" class="hud-tile" title="Triangles"><span class="hud-icon" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 4L4 20H20L12 4Z"/></svg></span><span id="count-triangle" class="hud-count">0</span></div>
          <div id="shape-row-square" class="hud-tile" title="Rectangles"><span class="hud-icon" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16"/></svg></span><span id="count-square" class="hud-count">0</span></div>
          <div id="shape-row-circle" class="hud-tile" title="Circles"><span class="hud-icon" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/></svg></span><span id="count-circle" class="hud-count">0</span></div>
        </div>
      </div>
      <div class="hud-group" role="group" aria-label="Practice">
        <button id="practice-row-strokes" class="hud-row shape-stat-button practice-stat-button" type="button" aria-pressed="false" aria-label="Show line direction statistics"><span class="hud-icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l4.5-1L19 8.5 15.5 5 5 15.5 4 20z"/><path d="M13.8 6.7l3.5 3.5"/></svg></span><span class="hud-row-label">Strokes</span><span id="count-strokes" class="hud-count">0</span></button>
        <div class="hud-row" aria-label="Total distance"><span class="hud-icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12C6 7 9 17 12 12C15 7 18 17 21 12"/></svg></span><span class="hud-row-label">Distance</span><span id="count-distance" class="hud-count">0</span></div>
        <button id="practice-row-corners" class="hud-row shape-stat-button practice-stat-button" type="button" aria-pressed="false" aria-label="Show corner angle statistics"><span class="hud-icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6v12h12"/></svg></span><span class="hud-row-label">Corners</span><span id="count-corners" class="hud-count">0</span></button>
      </div>
```
Replace with:
```
      </div>
```

Find:
```
<div id="shape-hud" class="shape-hud ui-element" aria-label="Total practice statistics">
```
Replace with:
```
<div id="shape-hud" class="shape-hud ui-element" aria-label="Perspective guides">
```

### 5.2 The shape HUD script `js/app/04-shape-hud.js`

Find:
```
// --- Shape HUD Logic ---

// Display names for internal shape keys (the stored key stays `Square`).
function shapeDisplayName(name) { return name === 'Square' ? 'Rectangle' : name; }

function updateShapeHUD() {
  const tEl = document.getElementById('count-triangle');
  const sEl = document.getElementById('count-square');
  const cEl = document.getElementById('count-circle');
  const counts = shapeCountsStore.snapshot();
  if (tEl) tEl.innerText = counts.Triangle;
  if (sEl) sEl.innerText = counts.Square;
  if (cEl) cEl.innerText = counts.Circle;
}
```
Replace with:
```
// --- Shape names, distance format, stats modal state and the coverage snapshot ---
// (The old HUD counts and practice rows are gone; the bottom box holds only the perspective panel.)

// Display names for internal shape keys (the stored key stays `Square`).
function shapeDisplayName(name) { return name === 'Square' ? 'Rectangle' : name; }
```

Find:
```
const CSS_PX_PER_METER = 96 / 0.0254;

function formatLifetimeStrokeCount(value) {
  const safe = Number.isInteger(value) && value >= 0 ? value : 0;
  return safe.toLocaleString();
}

function trimFixed(value, decimals) {
  const rounded = Number(value.toFixed(decimals));
  return Number.isFinite(rounded) ? String(rounded) : '0';
}
```
Replace with:
```
const CSS_PX_PER_METER = 96 / 0.0254;

function trimFixed(value, decimals) {
  const rounded = Number(value.toFixed(decimals));
  return Number.isFinite(rounded) ? String(rounded) : '0';
}
```

Find:
```
}

function updatePracticeHUD() {
  const strokeEl = document.getElementById('count-strokes');
  const distanceEl = document.getElementById('count-distance');
  const cornerEl = document.getElementById('count-corners');
  if (strokeEl) strokeEl.innerText = formatLifetimeStrokeCount(practiceStats.getStrokeCount());
  if (distanceEl) distanceEl.innerText = formatStrokeDistance(practiceStats.getStrokeDistanceCssPx());
  if (cornerEl) cornerEl.innerText = formatLifetimeStrokeCount(practiceStats.getCornerCount());
}
```
Replace with:
```
}
```

### 5.3 Recognition results `js/app/03-recognition-engine.js`

Find:
```
    updateShapeHUD();
    if (statsDrawerState.mode === 'history') renderStatsDrawer();
    flashHUDItem(result.name);
```
Replace with:
```
    if (statsDrawerState.mode === 'history') renderStatsDrawer();
```

### 5.4 Settings resets `js/app/10-data-settings.js`

Find:
```
    updateShapeHUD();
    updatePracticeHUD();
    statsDrawerState.resetMessage = domain === 'all-telemetry' ? 'All counters and telemetry reset. Drawing preserved.' :
```
Replace with:
```
    statsDrawerState.resetMessage = domain === 'all-telemetry' ? 'All counters and telemetry reset. Drawing preserved.' :
```

### 5.5 The stats drawer `js/app/11-stats-drawer.js`

Find:
```
function updateStatsHudSelection() {
  const strokeRow = document.getElementById('practice-row-strokes');
  const cornerRow = document.getElementById('practice-row-corners');
  const strokeSelected = statsDrawerState.mode === 'stroke-direction';
  const cornerSelected = statsDrawerState.mode === 'corner-angles';
  if (strokeRow) {
    strokeRow.classList.toggle('is-selected', strokeSelected);
    strokeRow.setAttribute?.('aria-pressed', strokeSelected ? 'true' : 'false');
  }
  if (cornerRow) {
    cornerRow.classList.toggle('is-selected', cornerSelected);
    cornerRow.setAttribute?.('aria-pressed', cornerSelected ? 'true' : 'false');
  }
```
Replace with:
```
function updateStatsHudSelection() {
```

Find:
```
document.getElementById('practice-row-strokes')?.addEventListener('click', () => openPracticeStatsDrawer('stroke-direction'));
document.getElementById('practice-row-corners')?.addEventListener('click', () => openPracticeStatsDrawer('corner-angles'));
document.getElementById('utility-stats')?.addEventListener('click', () => openUtilityStatsDrawer('history'));
```
Replace with:
```
document.getElementById('utility-stats')?.addEventListener('click', () => openUtilityStatsDrawer('history'));
```

Find:
```
function flashHUDItem(shapeName) {
  const el = document.getElementById(`count-${shapeName.toLowerCase()}`);
  if (el && el.parentElement) {
    el.parentElement.classList.remove('hud-flash');
    void el.parentElement.offsetWidth;
    el.parentElement.classList.add('hud-flash');
  }
}

window.addEventListener('DOMContentLoaded', () => { updateShapeHUD(); updatePracticeHUD(); initializePromptRandomizerUI(); });
updateShapeHUD();
updatePracticeHUD();
```
Replace with:
```
window.addEventListener('DOMContentLoaded', () => { initializePromptRandomizerUI(); });
```

### 5.6 The stroke finish `js/app/13-render-and-strokes.js`

Find:
```
      updatePracticeHUD();
      const lockedBefore = !!(practicePreferences && practicePreferences.getLock());
```
Replace with:
```
      const lockedBefore = !!(practicePreferences && practicePreferences.getLock());
```

Find:
```
holds the perspective section (js/app/26-perspective-guides.js) above the HUD. On a window
```
Replace with:
```
holds the perspective section (js/app/26-perspective-guides.js). On a window
```

### 5.7 The bottom box styles `css/hud.css`

Find:
```
/* HUD: a compact, grouped panel. Same data and element ids as before; the three
   recognized-shape counts sit in one row of tiles and the practice totals are labelled rows. */
```
Replace with:
```
/* The bottom box (#shape-hud): it holds only the perspective section. */
```

Find:
```
.shape-stat-button:focus-visible {
  outline: 1px solid var(--text-color);
  outline-offset: 1px;
}

.hud-group { display: grid; gap: 4px; }

/* Perspective guides section: the top of the bottom box, above the HUD, with a hairline under it. Its buttons are .prompt-mode-button and .prompt-secondary-button (css/prompt-card.css). */
.perspective-section { display: grid; padding-bottom: 8px; border-bottom: 1px solid var(--divider); pointer-events: auto; }
```
Replace with:
```
/* Perspective guides section: the whole bottom box. Its buttons are .prompt-mode-button and .prompt-secondary-button (css/prompt-card.css). */
.perspective-section { display: grid; pointer-events: auto; }
```

Find:
```
.perspective-action[aria-pressed="true"] { opacity: 1; background: var(--surface-2); }

.hud-shapes {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
}

.hud-tile,
.hud-row {
  box-sizing: border-box;
  color: var(--text-color);
  font: inherit;
  border-radius: 6px;
  border: 1px solid transparent;
  background: var(--surface-1);
  transition: background-color 90ms var(--ease-out-quart), border-color 90ms var(--ease-out-quart);
}

.hud-tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 8px 0 7px;
}

.hud-group > .hud-row { width: 100%; }

.hud-row {
  display: grid;
  grid-template-columns: 18px 1fr auto;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  margin-top: 0;
  text-align: left;
}

.hud-row-label { font-size: var(--font-sm); opacity: var(--opacity-muted); }

.hud-icon {
  display: inline-grid;
  place-items: center;
  opacity: var(--opacity-secondary);
}

.hud-count {
  font-size: var(--font-md);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

/* Rows that open a statistics view are real buttons. */
.shape-stat-button {
  appearance: none;
  margin: 0;
  cursor: pointer;
  pointer-events: auto;
}

.shape-stat-button:hover,
.shape-stat-button:focus-visible,
.shape-stat-button.is-selected {
  background: var(--surface-2);
  border-color: var(--panel-border);
}

.shape-stat-button.is-selected {
  background: var(--surface-3);
  border-color: var(--panel-border);
}

@keyframes hud-count-flash {
  0% { color: #4ade80; text-shadow: 0 0 8px rgba(74, 222, 128, 0.5); transform: scale(1.22); }
  100% { color: var(--text-color); text-shadow: none; transform: scale(1); }
}

.hud-flash .hud-count {
  display: inline-block;
  animation: hud-count-flash 0.6s var(--ease-out-quart);
}

```
Replace with:
```
.perspective-action[aria-pressed="true"] { opacity: 1; background: var(--surface-2); }
```

Find:
```
the bottom box (the perspective section and the HUD, one frame) rests as one thin bar
```
Replace with:
```
the bottom box (the perspective section) rests as one thin bar
```

### 5.8 The stats cluster comments `css/stats-modal.css`

Find:
```
/* Stats modal: the cluster that holds the HUD, the modal shell,
```
Replace with:
```
/* Stats modal: the cluster that holds the bottom box, the modal shell,
```

Find:
```
/* Cluster: the HUD sits here, at the bottom right. */
```
Replace with:
```
/* Cluster: the bottom box sits here, at the bottom right. */
```

### 5.9 The design language `docs/DESIGN_LANGUAGE.md`

Find:
```
| the selected HUD row and the selected tab |
```
Replace with:
```
| the selected tab |
```

Find:
```
| values, card and section titles, HUD counts |
```
Replace with:
```
| values, card and section titles |
```

Find:
```
bottom box (perspective guides and HUD)
```
Replace with:
```
bottom box (the perspective guides)
```

Find:
```
- **Count flash** (`@keyframes hud-count-flash` in `css/hud.css`): green `#4ade80`, 0.6s.
- **Storage warning:**
```
Replace with:
```
- **Storage warning:**
```

Find:
```
| Bottom box (the perspective section above the HUD section, one frame) | one 12px bar on the right edge for the whole box,
```
Replace with:
```
| Bottom box (the perspective section) | one 12px bar on the right edge,
```

Find:
```
from the HUD Settings button. It has no title and no buttons; it closes with Escape, a press outside it or the HUD Settings button.
```
Replace with:
```
from the Settings button on the command bar. It has no title and no buttons; it closes with Escape, a press outside it or the Settings button.
```

Find:
```
from the HUD rows, the Stats and Rule buttons on the command bar
```
Replace with:
```
from the Stats and Rule buttons on the command bar
```

Find:
```
- Content that is hidden cannot be clicked.
```
Replace with:
```
- Content that is hidden cannot be clicked.
- The bottom box now holds only the perspective section. Where this file still says "the HUD" in a list of resting panels, it means this box (its old name).
```

### 5.10 The overview `docs/PROJECT_OVERVIEW.md`

Find:
```
(`#shape-hud`, one frame with two sections: the perspective section on top, `#perspective-panel`, see Perspective guides in section 3, and the HUD section below it) with the shape counts (Triangle, Square/Rectangle, Circle; plain numbers, not buttons), the practice rows (Strokes, Distance, Corners) and nothing else: the Stats and Settings buttons are on the command bar
```
Replace with:
```
(`#shape-hud`, holding only the perspective panel, `#perspective-panel`, see Perspective guides in section 3). It has no shape counts and no Strokes, Distance or Corners rows (the totals are in Stats → History): the Stats and Settings buttons are on the command bar
```

Find:
```
from the HUD rows, the Stats and Rule buttons on the command bar and `M`. It has a black dim
```
Replace with:
```
from the Stats and Rule buttons on the command bar and `M`. It has a black dim
```

Find:
```
Shapes and the HUD

- The app recognises
```
Replace with:
```
Shapes

- The app recognises
```

Find:
```
- The HUD counts them under **Triangle**, **Rectangle** and **Circle**. The counts are plain numbers: clicking them does nothing. The per-shape statistics views
```
Replace with:
```
- Each recognised shape is counted (lifetime, and per day in Stats → History, Counts). The bottom box no longer shows the counts. The per-shape statistics views
```

Find:
```
- The HUD also shows **Strokes**, **Distance** and **Corners** (practice rows). Strokes opens the **Line directions** view and Corners opens the **Corner angles** view.
```
Replace with:
```
- The Strokes, Distance and Corners totals are no longer on screen as rows: Stats → History draws them as graphs, and the **Line directions** and **Corner angles** views are opened from the stats modal's rail.
```

Find:
```
and the HUD has no Prompts button.
```
Replace with:
```
and the bottom box has no Prompts button.
```

Find:
```
- **The section** is the top part of the bottom box (`#shape-hud`), above the HUD section, with a hairline between them. It has one layout
```
Replace with:
```
- **The section** is the whole bottom box (`#shape-hud`; the shape counts and practice rows that used to sit below it are gone). It has one layout
```

Find:
```
The stats modal (`#stats-modal`) opens from the HUD. Each view
```
Replace with:
```
The stats modal (`#stats-modal`) opens from the command bar and the rail. Each view
```

Find:
```
| `stroke-direction` | Strokes row | Line directions |
```
Replace with:
```
| `stroke-direction` | the rail | Line directions |
```

Find:
```
| `corner-angles` | Corners row | Corner angles |
```
Replace with:
```
| `corner-angles` | the rail | Corner angles |
```

Find:
```
A HUD row or button opens the modal on its view, and the rail
```
Replace with:
```
A command bar button opens the modal on its view, and the rail
```

Find:
```
opens from the HUD Settings button, closes with Escape, a press outside it or the HUD Settings button again;
```
Replace with:
```
opens from the Settings button on the command bar, closes with Escape, a press outside it or that button again;
```

Find:
```
On success, `updatePracticeHUD()` updates the HUD and `practicePreferences.addRuleStroke()` adds one
```
Replace with:
```
On success, `practicePreferences.addRuleStroke()` adds one
```

Find:
```
1. A HUD row, the Stats button, the Rule button or `M` sets
```
Replace with:
```
1. The Stats button, the Rule button or `M` sets
```

Find:
```
updates the HUD and rail selection (`updateStatsHudSelection`, `updateStatsRailSelection`)
```
Replace with:
```
updates the Stats button and rail selection (`updateStatsHudSelection`, `updateStatsRailSelection`)
```

Find:
```
1. The HUD Settings button calls `openSettingsModal`
```
Replace with:
```
1. The Settings button on the command bar calls `openSettingsModal`
```

Find:
```
| the bottom box: the perspective section, the HUD shape and practice rows, counts, the command bar,
```
Replace with:
```
| the bottom box (the perspective section), the command bar,
```

Find:
```
| HUD → Settings: the screen dims to 75%
```
Replace with:
```
| Command bar → Settings: the screen dims to 75%
```

Find:
```
Close with Escape, the HUD button, or a press outside
```
Replace with:
```
Close with Escape, the Settings button, or a press outside
```

Find:
```
the bottom right is one box with one frame: the perspective section, a hairline, then Stats and Settings (no Prompts button), the shape tiles and the Strokes, Distance and Corners rows; the middle of the right edge is empty;
```
Replace with:
```
the bottom right is one box holding only the perspective section (no shape tiles, no Strokes, Distance or Corners rows, no hairline under it); the middle of the right edge is empty;
```

Find:
```
with the mouse away, Save, Clear, the HUD and the idle prompt card are thin dim bars
```
Replace with:
```
with the mouse away, Save, Clear, the bottom box and the idle prompt card are thin dim bars
```

Find:
```
no Prompts button in the HUD)
```
Replace with:
```
no Prompts button in the bottom box)
```

Find:
```
F12 again brings it back; Save, Clear, the HUD and the idle prompt card open with
```
Replace with:
```
F12 again brings it back; Save, Clear, the bottom box and the idle prompt card open with
```

Find:
```
the opening edge of Save, Clear, the HUD and the prompt card stay round
```
Replace with:
```
the opening edge of Save, Clear, the bottom box and the prompt card stay round
```

Find:
```
the HUD's and card's content stays still
```
Replace with:
```
the bottom box's and card's content stays still
```

Find:
```
right for the HUD and the idle prompt card) that is straight
```
Replace with:
```
right for the bottom box and the idle prompt card) that is straight
```

Find:
```
prompts still complete, the HUD counts and the approximation percentage behave
```
Replace with:
```
prompts still complete, and the approximation percentage behaves
```

Find:
```
check the HUD counts go up by one each. Draw a few loose strokes and check how the counts respond.
```
Replace with:
```
open Stats → History, pick the Triangle, Rectangle and Circle lines in the Counts picker, and check each count goes up by one. Draw a few loose strokes and check how the counts respond.
```

Find:
```
| HUD → Strokes (Line directions), Corners (Corner angles) and Stats (History) open the modal on that view; the Triangle, Rectangle and Circle counts are plain numbers and do nothing when clicked; the rail switches
```
Replace with:
```
| the Stats button on the command bar opens the modal on History; the rail reaches Line directions and Corner angles, and the bottom box has no rows to click; the rail switches
```

Find:
```
| the strip in the bottom box shows two buttons (Stats, Settings); Stats opens the modal on History,
```
Replace with:
```
| the Stats button on the command bar opens the modal on History,
```

Find:
```
every panel (HUD, stats views,
```
Replace with:
```
every panel (bottom box, stats views,
```

Find:
```
 On a window about 400px high or less the box can also be taller than the window (the old HUD had the same limit).
```
Replace with:
```

```

Find:
```
(no rail button, no HUD click)
```
Replace with:
```
(no rail button, nothing that opens them)
```

Find:
```
- `04-shape-hud.js` — shape HUD counts.
```
Replace with:
```
- `04-shape-hud.js` — the shape display names (`shapeDisplayName`), the stroke distance format, the stats modal state (`statsDrawerState`) and the coverage snapshot. The old HUD counts are gone.
```

Find:
```
the lifetime total from before the history existed is not drawn.
```
Replace with:
```
the lifetime total from before the history existed is not drawn, and since the bottom box no longer shows the Strokes, Distance, Corners and shape totals, those older totals are not shown anywhere (the data is still stored and in backups).
```

### 5.11 The version `config.js`

Raise the minor number of `version` by one and set the patch to 0, as in section 2.

## 6. What not to do

- Do not touch `#shape-hud`'s id, the receding rules, `boxShortQuery`, `updateRecedingPanels` or `panelOpenRect`: the box still recedes as one bar.
- Do not change History, the stats stores, backups or any reset row: the counters keep counting, they are just not drawn in the bottom box.
- Do not rename `updateStatsHudSelection`, `04-shape-hud.js` or the stylesheet classes that remain.
- Do not add a new colour, radius or duration.
- Do not write the version number in any document.

## 7. Hand-test

1. Reload. The bottom right is a small box with only the perspective panel (Off, 1, 2, 3 and the Edit points and Randomize buttons). No shape tiles, no Strokes, Distance or Corners rows, no empty gap under the panel.
2. Move the mouse away: the box shrinks to the dim 12px bar on the right edge with its edge line, then opens when the mouse is near, as before. On a window 679px high or less it still rests with Panels thin out off.
3. Draw a triangle, a rectangle and a circle: no green flash anywhere. Open Stats (command bar): History shows the Triangle, Rectangle and Circle lines in the Counts picker, and each goes up by one.
4. In the Stats rail, Line directions and Corner angles still open and draw. Stats on the command bar is marked selected while any stats view is open.
5. Settings → Reset data: reset a shape count and the stroke count; each still works and no error shows.
6. Perspective modes, Edit points (`G`), Randomize and their counts still work. F12 hides and shows the box.
7. No error in the console at load, while drawing, or when a shape is recognised.
