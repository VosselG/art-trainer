# Art Trainer — stats drawer becomes a centred stats modal (part 1: the shell)

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added. This is **part 1 of 2**: it replaces the HUD-attached drawer with a centred modal that works like the Settings modal, with a left rail to switch views. The views inside keep their current look and content. Part 2 (`ART_TRAINER_STATS_MODAL_COMPONENTS_PLAN.md`) makes the views inside consistent (cards, one selector, one row, one chart size). Do part 1 first.

## What the user asked for (their words)

"The stats modals are kinda all over the place. Also let's overhaul them like we did with the settings modal. ... I want them to also be consistent design wise."

They chose: a **centred modal like Settings, with a left rail of views and the content on the right**. Same shell as Settings: dim to 75%, a cutout title behind it, 300ms fade, closes with Escape or a press outside, no X button. They accepted that the canvas is dimmed and blocked while it is open.

## Design (decided)

- Opens in the middle of the screen. Size `min(800px, 100vw - 48px)` by `min(680px, 100vh - 200px)`. Fill `--panel-bg-solid`, 1px `--panel-border`, 12px radius, `--shadow-panel`, opacity fade 300ms ease-out quart. Nothing new in colour, radius or motion.
- Left **rail** (176px wide, own scroll if short) with three groups and one button per view:
  - **SHAPES:** Triangle, Rectangle, Circle
  - **PRACTICE:** Line directions, Corner angles, History, Relationships, Rules
  - **HELP:** Shortcuts
- Right of the rail: the sub-navigation strip (only for views that have subviews: shapes, History, Relationships) and below it the scrolling content.
- Title cutout **STATS** (Passion One, drawn as a path), very big, centred on the screen behind the modal, at `--opacity-dim-faint` strength, same three layers and z-indexes as Settings (197, 198, 199; overlay 200).
- Every HUD row/button that opened the drawer now opens the modal on that view. While the modal is open the rail switches views. The old "click the same row again to close" behaviour is gone (the outside press closes). Pressing a HUD button while the modal is open only closes the modal (the press is used up, as in Settings).
- Function and state names keep their old "drawer" names (`renderStatsDrawer`, `statsDrawerState`, `closeStatsDrawer`, `openShapeStatsDrawer`, `openPracticeStatsDrawer`, `openUtilityStatsDrawer`) so the many callers do not change. Say so in the docs (section C).
- Behaviour changes to accept: the HUD now rests normally while the modal is open (it sits under the dim); `?` cannot switch views while the modal is open (keys are blocked outside the rail, as in Settings); no `prefers-reduced-motion` rule is kept (the project forbids it).

## Facts (verified 2026-11-15; line numbers are from today, match by the quoted text if they have moved; if a Fact is false, stop and report)

1. `index.html` line 12: `<link rel="stylesheet" href="css/stats-drawer.css">` (between `stats-views.css` and `utility-views.css`).
2. `index.html` lines 109–121: `<div id="stats-cluster" class="stats-cluster">` followed by `<aside id="stats-drawer" class="stats-drawer ui-element" hidden aria-live="polite" aria-label="Practice statistics">` … `</aside>` (it holds `.stats-drawer-header` with `#stats-eyebrow`, `#stats-title`, `#stats-close`, then `<nav id="stats-subnav" class="stats-subnav" hidden aria-label="Shape statistics view"></nav>`, then `<div id="stats-content" class="stats-drawer-content"></div>`), then `<div id="shape-hud" ...>` (line 123) to the end of the cluster (line 144).
3. `index.html` lines 150–157: the Settings overlay (`#settings-overlay`, `#settings-modal`, `#settings-content`) and the three layers `.settings-dim`, `.settings-title-invert`, `.settings-title-fade`. The last script tag is `<script src="js/app/23-settings-modal.js"></script>` (line 222), then `</body>`. `<script src="js/app/11-stats-drawer.js"></script>` is line 210.
4. `js/app/23-settings-modal.js` (124 lines) is the pattern to copy: variables on line 8, `isSettingsModalOpen` line 10, `openSettingsModal` 27–41, `closeSettingsModal` 43–58, the capture `pointerdown` 64–79, the bubble `pointerdown` 82–86, `click` 88–93, `pointerup` 96–98, `blur` 99, `wheel` 102–104, `keydown` 108–118, the modal's own `keydown` 119–122, `pagehide` 123. It uses `clearStatsElement`, `markPanPressNoGlide()` (from `16-input-pointer.js`) and the global `rightPanActiveAtMs`.
5. `js/app/11-stats-drawer.js` (248 lines): `renderShapeSubviewNavigation` 1–20, `updateStatsHudSelection` 22–51, `appendShortcutRow` 53–63, `renderShortcutsView` 65–91, `renderStatsDrawer` 93–170 (it reads `#stats-drawer`, `#stats-eyebrow`, `#stats-title`, `#stats-subnav`, `#stats-content`; sets `content.className = 'stats-drawer-content'`), `closeStatsDrawer` 172–188, `openShapeStatsDrawer` 190–199, `openPracticeStatsDrawer` 201–211, `openUtilityStatsDrawer` 213–224 (allowed modes `history`, `relationships`, `shortcuts`, `rules`); each of the three open functions closes the drawer when the same view is already open. Click wiring 226–234, including line 234 `document.getElementById('stats-close')?.addEventListener('click', closeStatsDrawer);`.
6. `js/app/17-view-controls.js` lines 72–77 handle `?` (`openUtilityStatsDrawer('shortcuts')`); lines 82–85 are `if ((e.key === 'Escape' || e.code === 'Escape') && statsDrawerState.mode) { closeStatsDrawer(); return; }`.
7. `js/app/21-notes-modal.js` line 65 (`if (isDrawing || dataOperationInProgress || notesOpen || (typeof isSettingsModalOpen === 'function' && isSettingsModalOpen())) return;`) and line 94 (`if (typeof isSettingsModalOpen === 'function' && isSettingsModalOpen()) return;`).
8. `js/app/16-input-pointer.js` line 88: `customCursor.classList.toggle('is-over-ui', !!(e.target && e.target.closest && e.target.closest('.ui-element, #storage-warning, .notes-overlay, .settings-overlay')));`
9. `js/app/23-settings-modal.js` line 29 `if (statsDrawerState.mode) closeStatsDrawer();` — stays valid, do not change it.
10. `css/hud.css`: line 220 is the comment line "It stays open while the stats drawer is open (the drawer comes before the HUD inside #stats-cluster)."; lines 235, 242, 243 use the selector `.stats-drawer[hidden] ~ .shape-hud:not(.is-expanded)` (235 and 243 start with it; 242 is `body:not(.ui-hidden) .stats-drawer[hidden] ~ .shape-hud:not(.is-expanded)`); line 253 is `body.ui-hidden #stats-cluster {`.
11. `css/stats-drawer.css` is 323 lines (read it whole before starting). It holds the cluster rules (lines 4–23), the drawer shell (25–62), `.stats-subnav` and the two button styles (64–127), `.stats-drawer-content` (129–144), total rows (146–178), `.stats-drawer .variation-*` overrides (180–202), overview grid/note, map modes/header/scroll, the direction and corner view rules (204–270), a `@media (max-width: 720px)` block (272–302), a `@media (max-height: 560px)` block (304–309), a `prefers-reduced-motion` block (311–315) and a combined media block (317–322).
12. `css/utility-views.css` lines 212–254 are the Settings modal CSS (the model for the new CSS). Line 219 `--settings-title-width: min(76vw, 400vh);`, 220 `--settings-title-height: calc(var(--settings-title-width) * 0.1895);`, 221–222 left/top, line 223 is the long `--settings-title-mask` line. Line 114: `.stats-drawer-content.rules-view { padding-right:14px; }`.
13. `css/stats-views.css` holds `.variation-eyebrow` and `.variation-title` (used only by the drawer header). `.variation-close` is also used by `#prompt-close` (`index.html` line 76): keep it.
14. `docs/DESIGN_LANGUAGE.md` mentions the drawer on lines 16, 37, 48, 55, 79, 94, 115, 156, 162. `docs/PROJECT_OVERVIEW.md` mentions it on many lines (roughly 60, 62, 90, 95, 102, 140, 142, 160, 185, 406–425, 436, 453–458, 471–476, 494, 521–528, 538–539, 558, 581, 610–622).

## Allowed files

`index.html`, `js/app/11-stats-drawer.js`, new `js/app/24-stats-modal.js`, `js/app/17-view-controls.js`, `js/app/21-notes-modal.js`, `js/app/16-input-pointer.js`, `css/hud.css`, `css/stats-drawer.css` (it is renamed: create `css/stats-modal.css`, then delete `css/stats-drawer.css`), new `css/stats-modal.css`, `css/stats-views.css`, `css/utility-views.css`, `docs/DESIGN_LANGUAGE.md`, `docs/PROJECT_OVERVIEW.md`, `docs/WORDING_GLOSSARY.md` (only if it says "drawer" for the UI). Nothing else.

## Changes

### A. `index.html`

1. Line 12: change `css/stats-drawer.css` to `css/stats-modal.css` (same position).
2. Delete the whole `<aside id="stats-drawer" ...> ... </aside>` (lines 111–121). Keep `<div id="stats-cluster" class="stats-cluster">` and everything from `<div id="shape-hud" ...>` on.
3. After the three Settings layers (after the `.settings-title-fade` div, line 157) add exactly:

```html
  <div id="stats-overlay" class="stats-overlay" hidden>
    <section id="stats-modal" class="stats-modal" role="dialog" aria-modal="true" aria-label="Statistics" tabindex="-1">
      <nav id="stats-rail" class="stats-rail" aria-label="Statistics views"></nav>
      <div class="stats-main">
        <nav id="stats-subnav" class="stats-subnav" hidden aria-label="Statistics subviews"></nav>
        <div id="stats-content" class="stats-scroll"></div>
      </div>
    </section>
  </div>
  <div class="stats-dim" aria-hidden="true"></div>
  <div class="stats-title-invert" aria-hidden="true"></div>
  <div class="stats-title-fade" aria-hidden="true"></div>
```

4. After `<script src="js/app/23-settings-modal.js"></script>` add `<script src="js/app/24-stats-modal.js"></script>`.

### B. New `js/app/24-stats-modal.js`

Copy the structure of `23-settings-modal.js` (same comments style, same handlers, same order). Write it as classic script, no modules. Contents:

```js
// --- Stats modal: opens in the middle of the screen like the Settings modal; the view is drawn into it by renderStatsDrawer (11-stats-drawer.js) ---
// A left rail switches views. The title STATS is a cutout in the dim (css/stats-modal.css). Functions keep their old "drawer" names (see docs).

const statsOverlay = document.getElementById('stats-overlay');
const statsModal = document.getElementById('stats-modal');
const statsRail = document.getElementById('stats-rail');
let statsOpen = false, statsHideTimer = null, statsSwallowClick = false, statsSwallowRight = false, statsClosedByPanPress = false;

function isStatsModalOpen() { return statsOpen; }
```

- `renderStatsRail()` — builds the rail **once** (do nothing if `statsRail.childElementCount > 0`; building once keeps keyboard focus on the button that was pressed). Groups in order, each a `div.stats-rail-group` holding a `div.stats-rail-label` (text SHAPES / PRACTICE / HELP) then buttons `button.stats-rail-button` (`type="button"`):
  - SHAPES: one button per `ShapeVariationStats.SHAPES` entry, label `shapeDisplayName(shape)`, `dataset.view = 'shape:' + shape`, click → `openShapeStatsDrawer(shape)`.
  - PRACTICE: `Line directions` (`stroke-direction`, click → `openPracticeStatsDrawer('stroke-direction')`), `Corner angles` (`corner-angles`, `openPracticeStatsDrawer('corner-angles')`), `History` (`history`), `Relationships` (`relationships`), `Rules` (`rules`) — the last three click → `openUtilityStatsDrawer(mode)`; `dataset.view = mode`.
  - HELP: `Shortcuts` (`shortcuts`, `openUtilityStatsDrawer('shortcuts')`).
  - After every click handler call `document.getElementById('stats-content').scrollTop = 0;` (a view switch starts at the top).
- `updateStatsRailSelection()` — for every `.stats-rail-button`, compute `selected` from `statsDrawerState` (`'shape:' + statsDrawerState.shape` when `mode === 'shape'`, otherwise `statsDrawerState.mode`), toggle `is-selected`, set `aria-current` to `'page'` or remove it.
- `openStatsModal()`:
  ```js
  function openStatsModal() {
    if (statsOpen) return;
    if (typeof isSettingsModalOpen === 'function' && isSettingsModalOpen()) closeSettingsModal();
    if (statsHideTimer !== null) { clearTimeout(statsHideTimer); statsHideTimer = null; }
    statsOverlay.hidden = false;
    statsOpen = true;
    renderStatsRail();
    void statsOverlay.offsetWidth; // flush styles so the fade starts from opacity 0 instead of popping in
    statsOverlay.classList.add('is-open');
    setTimeout(() => { if (statsOpen) statsModal.focus({ preventScroll: true }); }, 0);
  }
  ```
- `closeStatsModal()` (the visual part only; it must NOT call `closeStatsDrawer`, which calls it):
  ```js
  function closeStatsModal() {
    if (!statsOpen) return;
    practicePreferences.flush();
    statsOpen = false;
    statsOverlay.classList.remove('is-open');
    if (statsModal.contains(document.activeElement)) document.activeElement.blur();
    statsHideTimer = setTimeout(() => {
      statsHideTimer = null;
      statsOverlay.hidden = true;
      clearStatsElement(document.getElementById('stats-content'));
      clearStatsElement(document.getElementById('stats-subnav'));
    }, 300);
  }
  ```
- The handlers, copied from `23-settings-modal.js` with `settings…` → `stats…` and `closeSettingsModal()` → `closeStatsDrawer()` (the public close, which clears the state and then calls `closeStatsModal()`): capture `pointerdown` (outside press: left/pen/touch used up with `preventDefault` + `stopPropagation` + click swallow; middle/right close and carry on as a pan press, right sets the swallow-right flag), bubble `pointerdown` (calls `markPanPressNoGlide()`), capture `click` swallow, capture `pointerup` (right swallow → `rightPanActiveAtMs = performance.now()`), `blur`, capture `wheel` (blocked outside the modal), capture `keydown` (Escape → `preventDefault`, `stopImmediatePropagation`, `closeStatsDrawer()`; F12 passes; other keys outside the modal `stopPropagation`), the modal's own `keydown` (stop propagation except F12), `pagehide` (flush preferences when open).
- No HUD-button handler and no `renderStatsModal`: the content is drawn by `renderStatsDrawer`.

### C. `js/app/11-stats-drawer.js`

1. `renderStatsDrawer()`: rewrite the top part. It now reads only `#stats-subnav` and `#stats-content`. No `panel`, `eyebrow` or `title`; delete every `eyebrow.textContent`, `title.textContent` and `panel.setAttribute` line and every `if (eyebrow) ...` line. New opening:
   ```js
   function renderStatsDrawer() {
     const subnav = document.getElementById('stats-subnav');
     const content = document.getElementById('stats-content');
     if (!subnav || !content) return;
     clearVariationTooltipPin();
     updateStatsHudSelection();
     if (typeof updateStatsRailSelection === 'function') updateStatsRailSelection();
     if (!statsDrawerState.mode) return;
     const viewKey = [statsDrawerState.mode, statsDrawerState.shape, statsDrawerState.shapeView, statsDrawerState.historyView, statsDrawerState.relationshipView].join('|');
     const keepScroll = viewKey === renderStatsDrawer.lastViewKey ? content.scrollTop : 0;
     renderStatsDrawer.lastViewKey = viewKey;
     clearStatsElement(content);
     content.className = 'stats-scroll';
     ...
   ```
   Keep the existing per-mode branches (shape, stroke-direction, corner-angles, history, relationships, shortcuts, rules) with their `renderXxx(content)` calls, the `renderShapeSubviewNavigation(subnav)` / `renderHistorySubviewNavigation(subnav)` / `renderRelationshipSubviewNavigation(subnav)` calls, the `subnav` clear-and-hide for the other modes, the `content.classList.add('shortcuts-view')` and `content.classList.add('rules-view')` lines, and the "no stats → `closeStatsDrawer()`" guard for a shape. At the very start of a non-null render, call `openStatsModal();` once the mode is known to be valid (so a call from anywhere always shows the modal): put `if (typeof openStatsModal === 'function') openStatsModal();` right after the `if (!statsDrawerState.mode) return;` line. Scroll restore, done exactly like this (two places, nothing else): (1) in the shape branch replace its final `return;` (the one after the `renderShapeOverviewView` / `renderShapeDistributionView` / `renderShapeMapView` chain) with `content.scrollTop = keepScroll; return;` — the earlier `return;` inside the `!shapeName || !stats` guard stays as it is; (2) add `content.scrollTop = keepScroll;` as the very last line of the function, after the `else if` chain for the other modes. Report that you did it this way.
2. `closeStatsDrawer()`:
   ```js
   function closeStatsDrawer() {
     clearVariationTooltipPin();
     statsDrawerState.mode = null;
     statsDrawerState.shape = null;
     statsDrawerState.pendingResetDomain = null;
     statsDrawerState.resetMessage = '';
     renderStatsDrawer.lastViewKey = null;
     if (typeof closeStatsModal === 'function') closeStatsModal();
     updateStatsHudSelection();
     if (typeof updateStatsRailSelection === 'function') updateStatsRailSelection();
   }
   ```
   (The content is cleared by `closeStatsModal` after its 300ms fade, not here, so the modal does not go blank while fading.)
3. The three open functions: delete the "same view already open → `closeStatsDrawer(); return;`" branch in each. Everything else in them stays; each still ends with `renderStatsDrawer();` (which now opens the modal). In `openUtilityStatsDrawer` keep the allowed list.
4. Delete line 234 (the `stats-close` listener).
5. Do not change `renderShapeSubviewNavigation`, `updateStatsHudSelection`, the shortcuts functions or `flashHUDItem`.

### D. Small edits in other scripts

1. `js/app/17-view-controls.js`: delete lines 82–85 (the Escape-closes-the-drawer block). The modal's own capture handler does it. Keep the `?` block and the glide Escape block.
2. `js/app/21-notes-modal.js`: line 65 — change the condition to also stop when `typeof isStatsModalOpen === 'function' && isStatsModalOpen()` (add `|| (typeof isStatsModalOpen === 'function' && isStatsModalOpen())` before the closing `)` of the `if`). Line 94 — add a second line right after it: `if (typeof isStatsModalOpen === 'function' && isStatsModalOpen()) return;`.
3. `js/app/16-input-pointer.js` line 88: add `, .stats-overlay` to the `closest(...)` selector list, after `.settings-overlay`.

### E. `css/hud.css`

1. Line 220 comment: delete the sentence "It stays open while the stats drawer is open (the drawer comes before the HUD inside #stats-cluster)." (keep the rest of the comment).
2. Lines 235, 242, 243: replace `.stats-drawer[hidden] ~ .shape-hud:not(.is-expanded)` with `.shape-hud:not(.is-expanded)` (three places; line 242 keeps its `body:not(.ui-hidden) ` prefix). Change nothing else on those lines or in the rule at 235–241.
3. Leave line 253 (`body.ui-hidden #stats-cluster`) alone.

### F. New `css/stats-modal.css` (then delete `css/stats-drawer.css`)

Start the file with a short comment (what it holds). Order:

1. **Cluster** — carry over `.stats-cluster` and `.stats-cluster .shape-hud` verbatim from `stats-drawer.css` lines 4–23, and the `.stats-cluster` part of the `@media (max-width: 720px)` block (lines 273–281) as its own media block.
2. **Shell** — mirror the Settings CSS (`utility-views.css` 212–254). Use these exact values:

```css
/* Stats modal. It works like the Settings modal (fade 300ms, dim, cutout title behind the box), see docs/DESIGN_LANGUAGE.md.
   The title STATS is Passion One drawn as a path (no font has to load); redraw it from fonts/passion-one-latin-400-normal.woff2 if the word changes.
   The three layers are siblings of the overlay for the same reason as the notes title (a blend mode only mixes inside its own stacking context). */
.stats-overlay, .stats-title-invert, .stats-title-fade {
  --stats-w: min(800px, calc(100vw - 48px));
  --stats-h: min(680px, calc(100vh - 200px));
  --stats-title-width: min(88vw, 300vh);
  --stats-title-height: calc(var(--stats-title-width) * 0.2995);
  --stats-title-left: calc(50vw - var(--stats-title-width) / 2);
  --stats-title-top: calc(50vh - var(--stats-title-height) / 2);
  --stats-title-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 119.8'%3E%3Cpath d='M71 3.4 67.3 33.3Q48.8 29 41.9 29Q33.1 29 33.1 36.1Q33.1 38.9 37.3 41.5Q41.5 44.1 47.5 47Q53.5 49.9 59.4 53.9Q65.4 57.9 69.6 65.4Q73.8 72.9 73.8 82.6Q73.8 100.4 64.3 110.1Q54.8 119.8 37.3 119.8Q19.8 119.8 3.2 114.4L5.2 86.5Q25.2 92.3 33.1 92.3Q40.9 92.3 40.9 85.4Q40.9 81.9 36.7 78.9Q32.5 75.9 26.5 72.9Q20.6 69.9 14.5 66Q8.4 62.1 4.2 54.6Q0 47.1 0 36.8Q0 20.2 9.7 10.1Q19.4 0 36.4 0Q53.3 0 71 3.4ZM152.5 30.1H130.8V117.9H98.9V30.1H75.9L77.8 1.9H154.4ZM245 117.9H213.8L210.3 99.6H188.2L184.7 117.9H155L176.3 1.9H223.7ZM206.7 77.8 200.2 36.3H198.9L192.3 77.8ZM322.2 30.1H300.6V117.9H268.6V30.1H245.6L247.5 1.9H324.1ZM397.2 3.4 393.5 33.3Q375 29 368 29Q359.3 29 359.3 36.1Q359.3 38.9 363.5 41.5Q367.7 44.1 373.6 47Q379.6 49.9 385.6 53.9Q391.6 57.9 395.8 65.4Q400 72.9 400 82.6Q400 100.4 390.5 110.1Q380.9 119.8 363.5 119.8Q346 119.8 329.3 114.4L331.4 86.5Q351.4 92.3 359.3 92.3Q367.1 92.3 367.1 85.4Q367.1 81.9 362.9 78.9Q358.7 75.9 352.7 72.9Q346.7 69.9 340.7 66Q334.6 62.1 330.4 54.6Q326.2 47.1 326.2 36.8Q326.2 20.2 335.9 10.1Q345.6 0 362.5 0Q379.4 0 397.2 3.4Z'/%3E%3C/svg%3E");
}
```

   Then the overlay, dim, invert and fade rules: copy lines 225–243 of `utility-views.css` exactly, replacing `settings` with `stats` in every selector and variable name (`.stats-overlay`, `.stats-dim`, `.stats-title-invert`, `.stats-title-fade`, `--stats-title-*`). The `.stats-overlay.is-open ~ .stats-title-fade` opacity stays `calc(1 - var(--opacity-dim-faint))`. Read lines 224–243 in `utility-views.css` first to see the mask-repeat/mask-size lines hidden by the long line and copy them too.

   Then the modal and its parts:

```css
.stats-modal { position:relative; z-index:1; pointer-events:auto; display:flex; flex-direction:row; width:var(--stats-w); height:var(--stats-h); overflow:hidden; background:var(--panel-bg-solid); border:1px solid var(--panel-border); border-radius:12px; box-shadow:var(--shadow-panel); color:var(--text-color); outline:none; opacity:0; transition:opacity 0.3s var(--ease-out-quart); }
.stats-overlay.is-open .stats-modal { opacity:1; }
.stats-rail { flex:0 0 176px; box-sizing:border-box; padding:24px 12px 24px 16px; border-right:1px solid var(--divider); overflow-y:auto; overscroll-behavior:contain; scrollbar-width:thin; scrollbar-color:var(--border-strong) transparent; }
.stats-rail-group + .stats-rail-group { margin-top:18px; }
.stats-rail-label { padding:0 8px 6px; font-family:var(--font-title); font-size:var(--font-xs); font-weight:400; letter-spacing:0.1em; text-transform:uppercase; opacity:var(--opacity-faint); }
.stats-rail-button { appearance:none; display:block; width:100%; box-sizing:border-box; margin:0 0 2px; padding:6px 8px; border:1px solid transparent; border-radius:6px; background:transparent; color:var(--text-color); font:inherit; font-size:var(--font-sm); text-align:left; opacity:var(--opacity-muted); cursor:pointer; transition:opacity 90ms var(--ease-out-quart), background-color 90ms var(--ease-out-quart); }
.stats-rail-button:hover, .stats-rail-button:focus-visible { opacity:1; background:var(--surface-2); }
.stats-rail-button.is-selected { opacity:1; background:var(--surface-3); }
.stats-rail-button:focus-visible { outline:1px solid var(--text-color); outline-offset:1px; }
.stats-main { flex:1 1 auto; min-width:0; display:flex; flex-direction:column; }
.stats-scroll { flex:1 1 auto; min-height:0; margin-top:0; padding:24px 20px 24px 24px; overflow-y:auto; overflow-x:hidden; overscroll-behavior:contain; scrollbar-width:thin; scrollbar-gutter:stable; scrollbar-color:var(--border-strong) transparent; }
.stats-subnav:not([hidden]) + .stats-scroll { padding-top:16px; }
.stats-scroll > :first-child { margin-top:0; }
@media (max-width: 640px) {
  .stats-modal { flex-direction:column; }
  .stats-rail { flex:0 0 auto; display:flex; gap:4px; padding:12px 16px; border-right:0; border-bottom:1px solid var(--divider); overflow-x:auto; overflow-y:hidden; }
  .stats-rail-group { display:flex; gap:4px; flex:0 0 auto; }
  .stats-rail-group + .stats-rail-group { margin-top:0; }
  .stats-rail-label { display:none; }
  .stats-rail-button { width:auto; margin:0; white-space:nowrap; }
}
```

3. **Views inside** — carry over from `stats-drawer.css` (keep the rules, apply the renames):
   - `.stats-subnav` rules (lines 64–127), but change `.stats-subnav`'s `margin-top: 12px;` to `margin: 24px 20px 0 24px;`.
   - total rows (146–178) verbatim.
   - **Cards** (replaces lines 180–202):
     ```css
     .stats-scroll > .variation-section { margin-top:12px; padding:14px 16px; background:var(--surface-1); border:1px solid var(--panel-border); border-radius:8px; }
     .stats-modal .variation-section-head { padding-bottom:8px; margin-bottom:4px; border-bottom:1px solid var(--divider); font-size:calc(var(--font-xs) * 2); letter-spacing:0.1em; text-transform:uppercase; }
     .stats-modal .variation-section-head > :first-child { font-family:var(--font-title); font-weight:400; opacity:var(--opacity-muted); }
     .stats-modal .variation-range { font-size:var(--font-xs); letter-spacing:0; text-transform:none; opacity:var(--opacity-faint); }
     .stats-modal .variation-bars { margin-top:7px; }
     ```
   - Overview grid, overview note, map modes, map-mode button, map header, map scroll, direction rules, corner rule (lines 204–270): verbatim, with `.stats-drawer` → `.stats-modal` where it appears (none of them use it).
   - The `@media (max-width: 720px)` pieces for `.stats-direction-view .direction-rose` (154px / 152px) and `.stats-map-scroll` (230px): carry over as one media block.
4. **Drop**: the drawer shell (`.stats-drawer`, `.stats-drawer[hidden]`, `@keyframes stats-drawer-enter`, `.stats-drawer-header`, `.stats-drawer-content`), the `.stats-drawer` rules inside both media blocks, the `max-height: 560px` block, the `prefers-reduced-motion` block, the combined media block. After this no `stats-drawer` text may remain in the new file.
5. Delete `css/stats-drawer.css`.

### G. Other CSS

- `css/stats-views.css`: delete the `.variation-eyebrow` and `.variation-title` rules (first `rg` to confirm nothing but the old drawer header used them; if anything else does, keep that one and report). Keep `.variation-close`.
- `css/utility-views.css`: delete line 114 `.stats-drawer-content.rules-view { padding-right:14px; }`. Then `rg -n "stats-drawer" css` must find nothing.

### H. Docs (same task)

`docs/DESIGN_LANGUAGE.md`:
- Run `rg -n -i "drawer" docs/DESIGN_LANGUAGE.md`. Revise every hit:
  - line 16 (`--panel-bg-solid` use) and 94 (`--shadow-panel` use): "stats drawer" → "stats modal".
  - line 37 (`--font-title` row): remove "the drawer title (`.variation-title`), the drawer eyebrow (`.variation-eyebrow`)" and add "the stats rail group labels (`.stats-rail-label`)"; keep the section heads.
  - line 48 (`--font-lg` row): remove "the drawer title,".
  - line 55: "(the drawer eyebrow)" → "(the stats rail group labels)"; "Section heads in the stats drawer and in Settings" → "Section heads in the stats modal and in Settings".
  - line 79 (12px radius row): "stats drawer" → "stats modal".
  - line 115 (130ms row): run `rg "130ms" css`; if nothing else uses 130ms, delete the row; if something does, reword it to that use.
  - line 156 (HUD row, section 9): delete the sentence "It stays open while the stats drawer is open".
  - line 162: "Rule line, stats drawer, storage warning, notes box" → "Rule line, storage warning, notes box".
- Section 8 (Exceptions): add a bullet **Stats title cutout:** the glyph path (`--stats-title-mask`), its width (88% of the window width, at most 300% of its height) and its place (centred on the screen, the same centre as the modal, which hides the middle of the word) are set in `css/stats-modal.css`, not by variables. The dim, inverted and fade layers (`.stats-dim`, `.stats-title-invert`, `.stats-title-fade`) are extra elements in `index.html`, for the reason in section 10.
- Section 10 (last bullet): add that the stats modal also uses its own layers (`.stats-dim`, `.stats-title-invert`, `.stats-title-fade`) with the same z-indexes and fade, and STATS in Passion One at `--opacity-dim-faint`.
- New **section 13. Stats modal** after section 12:
  - It opens in the middle of the screen like Settings, from the HUD rows and buttons, the rule line and the `?` key. No title and no close button; it closes with Escape or a press outside (same rules as section 12).
  - Size `min(800px, 100vw - 48px)` by `min(680px, 100vh - 200px)`; fill `--panel-bg-solid`, 1px `--panel-border`, 12px radius, `--shadow-panel`; fade 300ms, ease-out quart, opacity only.
  - Left rail 176px wide with a `--divider` hairline on its right: group labels (SHAPES, PRACTICE, HELP) in Passion One, `--font-xs`, uppercase, 0.1em, `--opacity-faint`; one button per view, 6px radius, `--font-sm`, `--opacity-muted` at rest, `--surface-2` on hover and focus, `--surface-3` when selected. Below 640px wide the rail becomes a horizontal strip and the labels are hidden.
  - The cutout title STATS is Passion One, very big, centred behind the modal, at `--opacity-dim-faint` (section 10).
  - Each view is drawn into the scroll area (`.stats-scroll`, same padding as `.settings-scroll`). The card, selector, row and chart rules for the views are added by part 2.

`docs/PROJECT_OVERVIEW.md`:
- Run `rg -n -i "drawer|stats-cluster|stats-close|stats-eyebrow|stats-title|stats-drawer" docs/PROJECT_OVERVIEW.md` and revise **every** hit by these rules (function and state names such as `renderStatsDrawer`, `statsDrawerState`, `closeStatsDrawer`, `openUtilityStatsDrawer` and the file name `11-stats-drawer.js` stay as they are):
  - Header line: change the "Updated" date to 2026-11-15.
  - **Screen map (section 2):** in the ASCII diagram remove the "statistics (opens left)" box (keep the counts box); under the diagram add one line: "The statistics modal opens in the middle of the screen, over the canvas (not drawn above)." In the HUD bullet replace "The stats drawer (`#stats-drawer`) opens to the left of the HUD inside `#stats-cluster`. When the mouse is away and the drawer is closed, the HUD rests…" with "The statistics modal (`#stats-overlay`) opens in the middle of the screen. When the mouse is away, the HUD rests…". Add a **Stats modal** bullet after the **Settings modal** bullet: opens from the HUD rows and buttons, the rule line and `?`; black dim at 75% with STATS cut out very big and very faint behind it; a left rail with SHAPES (Triangle, Rectangle, Circle), PRACTICE (Line directions, Corner angles, History, Relationships, Rules) and HELP (Shortcuts); no title and no buttons; Escape or a press outside closes it (same outside-press rules as Settings).
  - **Section 3, "Stats drawer" heading:** rename to **Stats modal**; the sentence "The stats drawer (`#stats-drawer`) opens from the HUD" → "The stats modal (`#stats-modal`) opens from the HUD"; the "Opened from" table stays (add that every view can also be reached from the rail); replace "Clicking the same row or button again closes the drawer. Close (`#stats-close`) and Escape also close it." with "There is no close button: Escape or a press outside closes it. A HUD row or button opens the modal on its view; while it is open the rail switches views."
  - **Other section 3 mentions** (Receding panels: "The HUD stays open while the stats drawer is open", "the rule line, the stats drawer and the storage warning do not recede"): remove the HUD sentence; the second becomes "the rule line and the storage warning do not recede".
  - The `Escape` bullet in Navigation: "**Escape** leaves glide mode, or closes the stats drawer" → "**Escape** leaves glide mode, or closes the Settings or statistics modal".
  - **Section 4:** the stylesheet order sentence: `stats-drawer.css` → `stats-modal.css`; script load order item 11: "App scripts 01 to 23" → "01 to 24".
  - **Section 6 flow E "The stats drawer":** rename to "The stats modal" and rewrite steps: (1) a HUD row, utility button, the rule line or `?` calls an open function (`openShapeStatsDrawer`, `openPracticeStatsDrawer`, `openUtilityStatsDrawer`), which sets `statsDrawerState.mode` (and `shape`) and calls `renderStatsDrawer`; (2) `renderStatsDrawer` opens the modal if it is closed (`openStatsModal`, `js/app/24-stats-modal.js`), updates the HUD and rail selection, clears the content, calls the view's render function and keeps the scroll position when the view has not changed; (3) a view with subviews draws its subview buttons first; (4) views re-render when their data changes, as before; (5) Escape or a press outside calls `closeStatsDrawer`, which clears the mode and fades the modal out.
  - **Section 7:** rename "Adding a drawer view" to "Adding a stats view" and rewrite step 2: in `js/app/11-stats-drawer.js` add the name to the allowed list in `openUtilityStatsDrawer` (or an open function) and a branch in `renderStatsDrawer`; in `js/app/24-stats-modal.js` add the rail button in `renderStatsRail` and its selection in `updateStatsRailSelection`; the HUD button list in `updateStatsHudSelection` and the click listener stay in `11`. Add one line: "The functions and state keep their old 'drawer' names (`renderStatsDrawer`, `statsDrawerState`, `closeStatsDrawer`, …); only the UI is a modal."
  - **Stylesheet table:** row `css/stats-drawer.css` → `css/stats-modal.css` — "the stats modal: overlay, dim, cutout title, rail, scroll area, and the shared view parts (totals, selectors, maps)". Row `css/stats-views.css`: "shared stats drawer parts" → "shared stats view parts". Row `css/utility-views.css`: "do not add CSS to `stats-drawer.css` for a single view" → `stats-modal.css`.
  - **Section 8 Hand-test map:** rows that say "Stats drawer views" → "Stats modal"; add a new row "Stats modal (`24-stats-modal.js`, `11-stats-drawer.js`, `css/stats-modal.css`)" with the hand test from section I below (condensed to one cell). In the Receding panels row remove "open a drawer view and the HUD stays open with the mouse away, close it with Escape and the HUD closes". In the Hand-test rows for Rules and History, "drawer" → "modal".
  - **Section 9:** delete the known-limit bullet about `?` shifting the drawer ("When the stats drawer is opened with the `?` key while the HUD is at rest...").
  - **Section 10 folder map and `js/app/` list:** `css/` list → `stats-modal` instead of `stats-drawer`; "app scripts 01–23" → "01–24"; "The app script is split into 23 plain scripts" → "24"; `11-stats-drawer.js` — "stats modal: view switching and the Shortcuts list"; add `24-stats-modal.js` — "the stats modal: open, close, outside press, keys, the rail (`openStatsModal`, `closeStatsModal`, `renderStatsRail`)"; `17-view-controls.js` line: remove any mention that it closes the drawer.
- `docs/WORDING_GLOSSARY.md`: `rg -n -i "drawer"`; if it names the UI as a drawer, change that word to "modal" (internal names untouched); otherwise change nothing.

After the edits, `rg -n -i "drawer" docs/DESIGN_LANGUAGE.md docs/PROJECT_OVERVIEW.md` may only find the kept function/state/file names and the sentence that explains them. Report every remaining hit.

## Do NOT change

- Any view renderer (`js/app/07`, `08`, `09`, `19` and the `renderXxx` bodies in `10`): part 2 handles them. No new class names inside views in this part.
- Function and state names listed above; `statsDrawerState` fields; `js/app/04-shape-hud.js`; `js/app/23-settings-modal.js`; `config.js` (do not bump the version).
- The Settings modal CSS and look; the notes box.
- Any value in `:root`; do not add a variable. Radii stay 12/8/6, easing `var(--ease-out-quart)`, no `backdrop-filter`, no `prefers-reduced-motion`.
- Do not add a close button, a title text, a toggle-close, or keyboard shortcuts.
- Do not run or add tests. Do not commit. Stay on `main`.

## Rules for the implementer

1. Read every file you edit before editing it. Match by quoted text if line numbers have moved.
2. If a Fact is false, stop and report which one.
3. Change only the files in "Allowed files".
4. When done, report: the output of `rg -n "stats-drawer|stats-eyebrow|stats-title\b|stats-close|stats-drawer-content|variation-eyebrow|variation-title" index.html css js` (it must show only the `11-stats-drawer.js` file name in `index.html` and nothing else), the output of `rg -n -i "drawer" docs/DESIGN_LANGUAGE.md docs/PROJECT_OVERVIEW.md docs/WORDING_GLOSSARY.md`, confirmation that the scroll position in `renderStatsDrawer` is restored in the two places the plan names, and every line you changed (file and line numbers).

## Hand test (the owner does this)

- HUD → Triangle: the screen dims to 75%, a modal fades in at the centre (about 800 × 680, rail on the left), STATS shows cut out very big and faint behind it; the Triangle rail button is selected, and the HUD Triangle tile is selected too. Overview / Distribution / Map strip shows above the content.
- Click each rail item: content switches, scroll jumps to the top, the selected rail item and HUD button follow (HUD rows highlight for Triangle, Rectangle, Circle, Strokes, Corners, History, Relationships, Shortcuts). Rules shows no strip.
- Rule line (top centre) opens the modal on Rules; `?` opens it on Shortcuts; Strokes row opens Line directions; Corners row opens Corner angles.
- Draw nothing: with the modal open, left press outside closes it and starts no stroke; right or middle press outside closes it and a drag pans at once; a quick right/middle click only closes (no glide, no browser menu); Escape closes; F12 still works; Space, E, `[`, `-`, `?`, Ctrl+Z do nothing to the canvas; the wheel outside does nothing; the wheel inside scrolls the content; holding right still does not open the Notes box.
- Pressing a HUD button while open only closes the modal. Opening Settings while it is open (close first, then open) works; the two never show together.
- With Settings → Interface → Panels thin out on: the HUD rests as a thin bar with the modal open and with it closed. With a view open, completing a stroke or a prompt still updates the numbers live (History, Relationships, a shape).
- No console errors (`rg` shows none of the old element ids). At about 400 px wide the rail becomes a strip above the content and nothing overflows horizontally.
- No close X, no eyebrow/title text, no slide-in from the right.
