# Art Trainer — Settings becomes a centred modal with a cutout title

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added. Third of three Settings-overhaul plans. **Apply `ART_TRAINER_MODAL_OUTSIDE_PRESS_PLAN.md` and `ART_TRAINER_MINI_SLIDER_PLAN.md` first** (this plan uses `createMiniSlider` and copies the outside-press rule). Line numbers below were read before those two plans were applied and may have moved: match on text.

## What the user asked for (their words)

"let's adjust the settings menu. Let's do the following:
* remove these in the screenshots
* Instead of making the modal pop up there, let's make it pop up exactly like how the notes modal does, right in the middle of the screen, with SETTINGS being at the top left corner BEHIND the modal in really big font using passion one like how we have it with the notes box
* It has no title, only the X button at the top right.
* make it so one single right click does not activate the panning thingy in the background (it currently does so in the notes box, make that change there too)
* Keep the reset data part expandable. Section off each part properly and make a mini version of the brush slider we currently have and use them as the sliders for the settings."

The screenshots show three things to remove: the whole **Adaptive practice** statistics section (the "Prompts shown / Completed / Freehand quality observations ..." block), the description text under **Backups & restore** ("Export all saves your stats, adaptive practice data and settings to a file. Import all replaces ..."), and the drawer header (the "DATA" eyebrow and the "SETTINGS" title).

## Design (decided)

- Settings no longer opens in the stats drawer. The HUD Settings button (`#utility-settings`) opens a **modal in the middle of the screen**, the same way the notes box does: the screen dims to `--opacity-dim-deep` (75%), the modal fades in over 300ms (opacity only, ease-out quart) and fades out the same way.
- The modal has **no title and no buttons except a close X** at its top right (`.variation-close`, the same round 30px button the drawer used). It closes with the X, Escape, or any press outside it (the press is used up: it starts no stroke, no pan, no glide and presses no button; same rule as the notes box). Pressing the HUD Settings button again also closes it.
- **SETTINGS** is drawn as a cutout in the dim, in Passion One capitals, really big, at the **top left of the modal, behind it**: left edge 24px left of the modal's left edge, right edge flush with the modal's right edge, and its bottom 30% hidden behind the modal's top edge, so the top 70% of the letters shows above the modal. Same three layers as the notes title (section 10 of the design language): `.settings-dim`, `.settings-title-invert`, `.settings-title-fade`, siblings placed after the overlay.
- Size: the modal is `min(560px, 100vw - 48px)` wide and `min(680px, 100vh - 200px)` tall. It scrolls inside (`.settings-scroll`).
- **Sections are cards**: each section (Backups & restore, Tracing, Interface, Canvas) and the Reset data group is its own card: `--surface-1` fill, 1px `--panel-border`, 8px radius, 14px 16px padding, 12px apart. Section heads keep the drawer style (Passion One uppercase, `--font-xs`, 0.1em spacing, muted) with a hairline under them.
- **Reset data stays expandable** (`<details>`): its summary is styled like a section head with a small chevron that turns over 200ms (ease-out quart). Inside, the sub-sections (Adaptive practice, Shape counts, ...) are separated by hairlines, not nested cards.
- Sliders are the mini sliders from the mini slider plan (already used by Tracing).
- Removed from Settings: the Adaptive practice statistics block, the Backups description line. The Reset data → Adaptive practice → "Reset adaptive learning" row **stays**.
- Defaults I chose where the user did not say (they can change them): the title word is anchored to the modal's top-left corner as above; Opening Settings closes an open stats drawer view first; F12 does not hide the modal.

## Facts (verified 2026-11-15; if any is false, stop and report)

1. `js/app/10-data-settings.js`: `function renderSettingsView(container)` starts at line 471 and ends at line 658. Lines 481 to 482 are the `section.appendChild(createStatsElement('div', 'settings-reset-description', 'Export all saves your stats, adaptive practice data and settings to a file. ... Your drawing is not included.'));` call. Lines 602 to 614 are `section = createStatsSection('Adaptive practice','Learning is separate for freehand and traced prompts');` through `container.appendChild(section);` (the block with `adaptivePracticeStats.snapshot()` and six `appendStatsTotal` lines). Lines 615 to 657 build `const resetGroup = createStatsElement('details', 'settings-reset-group');` and append it. The text `'Reset adaptive learning'` appears once, at line 620, inside the Reset data group (keep that block).
2. `renderStatsDrawer();` is called 15 times in `10-data-settings.js` (lines 51, 140, 156, 171, 263, 279, 287, 295, 314, 403, 460, 528, 540, 582, 596). All of them re-draw the Settings view. No other function in this file reads `statsDrawerState.mode`.
3. `js/app/11-stats-drawer.js`: the `else if (statsDrawerState.mode === 'settings') { ... renderSettingsView(content); }` branch is at lines 157 to 161 (eyebrow 'Data', title 'Settings', aria-label 'Settings'). Line 43 holds the loop pair `['utility-settings','settings']` inside the `for (const [id, mode] of [...])` list of `updateStatsHudSelection`. Line 219 is `if (!['history','relationships','settings','shortcuts','rules'].includes(mode)) return;`. Line 238 is `document.getElementById('utility-settings')?.addEventListener('click', () => openUtilityStatsDrawer('settings'));`. `closeStatsDrawer()` is at line 177 (it clears `pendingResetDomain` and `resetMessage`).
4. `js/app/08-stats-views.js`: `clearStatsElement(element)` (line 1) and `createStatsSection(titleText, summaryText)` (line 24) exist. `js/app/05-prompt-card.js` line 268: `function drainPendingTracePreferenceChange()`. `js/app/14-glide-and-pan.js` line 259: `function dropPanPress()`.
5. `index.html` lines 148 to 151 are the notes markup (`#notes-overlay`, `.notes-dim`, `.notes-title-invert`, `.notes-title-fade`). The scripts end with `js/app/21-notes-modal.js` (and, once the mini slider plan is applied, `js/app/22-mini-slider.js` right after it). `index.html` line 128 has the `utility-settings` button.
6. `js/app/16-input-pointer.js` line 88 contains `closest('.ui-element, #storage-warning, .notes-overlay')` (toggling `is-over-ui` on the custom cursor).
7. `js/app/21-notes-modal.js` (after the outside-press plan): `armNotesHold(x, y)` (line 59) starts a timer whose callback begins `if (isDrawing || dataOperationInProgress || notesOpen) return;`. The capture `pointerdown` listener ends with `if (e.pointerType !== 'mouse' || e.button !== 2) return; cancelNotesHold(); if (glide.active || isDrawing || dataOperationInProgress) return; armNotesHold(e.clientX, e.clientY);`.
8. `css/utility-views.css`: the Settings rules are lines 50 to 122 (`.settings-message`, `.settings-reset-row`, ..., `.settings-reset-group` at lines 76 to 84, `.settings-button`). The notes block starts at the comment `/* Notes box */` (line 147) and ends with `.notes-box:focus { ... }` (line 181), the last rule of the file. `css/stats-drawer.css` lines 184 to 197 hold the section-head rules scoped to `.stats-drawer` (so they do not apply in the modal). `css/stats-views.css` has `.variation-close` (lines 43 to 61: 30px circle, `--surface-1`) and `.variation-section { margin-top: 16px; }`.
9. The wheel-zoom handler is on `inputSurface` (`js/app/14-glide-and-pan.js` line 305), so a wheel over the modal never zooms the canvas.
10. The window `keydown` handlers that act on Space/E, zoom keys, `?`, F12, Escape and Ctrl+Z are in `js/app/17-view-controls.js`. After a mouse click on a button the app blurs the button, so keyboard focus is on `<body>`, not in the modal.
11. Check before starting: run `rg -n "addEventListener\('keydown'" js` and look for listeners registered with a capture flag (`true` or `{capture: true}`) before `21-notes-modal.js` in load order. If any exists besides the notes one, stop and report it.
12. Text to confirm in the docs: `docs/DESIGN_LANGUAGE.md` has `## 10. Dim with a cutout title` (and, after the mini slider plan, `## 11. Mini slider` as the last section). `docs/PROJECT_OVERVIEW.md` has the Stats drawer table in section 3 with a `settings` row, and sections 2, 4, 6.E, 7, 8 and the folder map as described below.

## Changes

### A. `index.html`

1. Directly after the line `  <div class="notes-title-fade" aria-hidden="true"></div>` add:

```html
  <div id="settings-overlay" class="settings-overlay" hidden>
    <section id="settings-modal" class="settings-modal" role="dialog" aria-modal="true" aria-label="Settings" tabindex="-1">
      <button id="settings-close" class="variation-close settings-close" type="button" aria-label="Close settings">&times;</button>
      <div id="settings-content" class="settings-scroll"></div>
    </section>
  </div>
  <div class="settings-dim" aria-hidden="true"></div>
  <div class="settings-title-invert" aria-hidden="true"></div>
  <div class="settings-title-fade" aria-hidden="true"></div>
```

2. After the `22-mini-slider.js` script line (if it is not there, stop and report) add `  <script src="js/app/23-settings-modal.js"></script>`.

### B. New file `js/app/23-settings-modal.js`

Classic script. Write it with this content:

```js
// --- Settings modal: opens in the middle of the screen like the notes box; the Settings view is drawn into it ---
// The view itself is renderSettingsView (10-data-settings.js). The title SETTINGS is a cutout in the dim (css/utility-views.css).

const settingsOverlay = document.getElementById('settings-overlay');
const settingsModal = document.getElementById('settings-modal');
const settingsContent = document.getElementById('settings-content');
const settingsCloseButton = document.getElementById('settings-close');
const settingsHudButton = document.getElementById('utility-settings');
let settingsOpen = false, settingsHideTimer = null, settingsSwallowClick = false, settingsSwallowRight = false;

function isSettingsModalOpen() { return settingsOpen; }

function updateSettingsButton() {
  if (!settingsHudButton) return;
  settingsHudButton.classList.toggle('is-selected', settingsOpen);
  settingsHudButton.setAttribute('aria-pressed', settingsOpen ? 'true' : 'false');
}

// Draws the Settings view again, keeping the scroll position. Does nothing while the modal is closed.
function renderSettingsModal() {
  if (!settingsOpen || !settingsContent) return;
  const scroll = settingsContent.scrollTop;
  clearStatsElement(settingsContent);
  renderSettingsView(settingsContent);
  settingsContent.scrollTop = scroll;
}

function openSettingsModal() {
  if (settingsOpen) return;
  if (statsDrawerState.mode) closeStatsDrawer();
  if (settingsHideTimer !== null) { clearTimeout(settingsHideTimer); settingsHideTimer = null; }
  statsDrawerState.pendingResetDomain = null;
  statsDrawerState.resetMessage = '';
  settingsOverlay.hidden = false;
  settingsOpen = true;
  renderSettingsModal();
  settingsContent.scrollTop = 0;
  void settingsOverlay.offsetWidth; // flush styles so the fade starts from opacity 0 instead of popping in
  settingsOverlay.classList.add('is-open');
  updateSettingsButton();
  setTimeout(() => { if (settingsOpen) settingsModal.focus({ preventScroll: true }); }, 0);
}

function closeSettingsModal() {
  if (!settingsOpen) return;
  if (typeof drainPendingTracePreferenceChange === 'function') drainPendingTracePreferenceChange();
  practicePreferences.flush();
  settingsOpen = false;
  settingsOverlay.classList.remove('is-open');
  statsDrawerState.pendingResetDomain = null;
  statsDrawerState.resetMessage = '';
  updateSettingsButton();
  if (settingsModal.contains(document.activeElement)) document.activeElement.blur();
  settingsHideTimer = setTimeout(() => {
    settingsHideTimer = null;
    settingsOverlay.hidden = true;
    clearStatsElement(settingsContent);
  }, 300);
}

settingsHudButton?.addEventListener('click', () => { if (settingsOpen) closeSettingsModal(); else openSettingsModal(); });
settingsCloseButton?.addEventListener('click', closeSettingsModal);

// Any press outside the modal only closes it and is used up (same rule as the notes box): it starts no stroke, no pan and no glide,
// and presses no button under the dim. Panning needs a new press.
window.addEventListener('pointerdown', (e) => {
  settingsSwallowClick = false;
  if (!settingsOpen || settingsModal.contains(e.target)) return;
  closeSettingsModal();
  e.preventDefault();
  e.stopPropagation();
  if (e.button === 0) settingsSwallowClick = true;
  else if (e.button === 2) settingsSwallowRight = true;
}, true);

window.addEventListener('click', (e) => {
  if (!settingsSwallowClick) return;
  settingsSwallowClick = false;
  e.preventDefault();
  e.stopPropagation();
}, true);

// Lets the existing contextmenu guard (16-input-pointer.js) swallow the browser menu when the closing right press is released.
window.addEventListener('pointerup', (e) => {
  if (e.button === 2 && settingsSwallowRight) { settingsSwallowRight = false; rightPanActiveAtMs = performance.now(); }
}, true);
window.addEventListener('blur', () => { settingsSwallowRight = false; });

// While the modal is open the wheel does nothing outside it (inside, it scrolls the modal).
window.addEventListener('wheel', (e) => {
  if (settingsOpen && !settingsModal.contains(e.target)) { e.preventDefault(); e.stopPropagation(); }
}, { capture: true, passive: false });

// Keys. Escape closes. F12 still works. Every other key pressed while focus is outside the modal (after a button click focus is on the page)
// is kept away from the canvas shortcuts (pan keys, zoom keys, ?, Ctrl+Z). Inside the modal, the modal itself keeps keys from the canvas below.
window.addEventListener('keydown', (e) => {
  if (!settingsOpen) return;
  if (e.key === 'Escape' || e.code === 'Escape') {
    e.preventDefault();
    e.stopImmediatePropagation();
    closeSettingsModal();
    return;
  }
  if (e.key === 'F12' || e.code === 'F12') return;
  if (!settingsModal.contains(e.target)) e.stopPropagation();
}, true);
settingsModal?.addEventListener('keydown', (e) => {
  if (e.key === 'F12' || e.code === 'F12') return;
  e.stopPropagation();
});
window.addEventListener('pagehide', () => { if (settingsOpen) practicePreferences.flush(); });
```

### C. `js/app/10-data-settings.js`

1. Add this helper right above `function renderSettingsView(container) {`:

```js
// Settings now lives in the Settings modal (23-settings-modal.js), so changes redraw that, not the stats drawer.
function refreshSettingsView() {
  if (typeof renderSettingsModal === 'function') renderSettingsModal();
}
```

2. Replace every `renderStatsDrawer();` in this file with `refreshSettingsView();` (15 places; fact 2). After that `rg -n "renderStatsDrawer" js/app/10-data-settings.js` must find nothing.
3. Delete the two lines of the Backups description (fact 1: the `section.appendChild(createStatsElement('div', 'settings-reset-description', 'Export all saves ...'));` call, which spans two source lines). Keep the `appendStatsTotal(section, 'Storage status', storageLabel);` line below it.
4. Delete the whole Adaptive practice statistics block: from `section = createStatsSection('Adaptive practice','Learning is separate for freehand and traced prompts');` through the `container.appendChild(section);` that ends it (fact 1, lines 602 to 614). Keep everything from `const resetGroup = ...` on (including the Reset data → Adaptive practice → Reset adaptive learning row).

### D. `js/app/11-stats-drawer.js`

1. Delete the `else if (statsDrawerState.mode === 'settings') { ... }` branch (5 lines: eyebrow, title, aria-label, `renderSettingsView(content)`). Keep the chain valid (the `shortcuts` branch becomes the next `else if`).
2. In `updateStatsHudSelection` remove `['utility-settings','settings'],` from the loop list.
3. In `openUtilityStatsDrawer` remove `'settings',` from the allowed list.
4. Delete the line `document.getElementById('utility-settings')?.addEventListener('click', () => openUtilityStatsDrawer('settings'));`.

### E. `js/app/16-input-pointer.js`

In the `closest(...)` selector (fact 6) add `.settings-overlay`: `closest('.ui-element, #storage-warning, .notes-overlay, .settings-overlay')`. Nothing else in that file.

### F. `js/app/21-notes-modal.js`

The notes box must never arm while Settings is open (otherwise a right press outside Settings also opens Notes after half a second):

1. In `armNotesHold`'s timer callback, change the first line to `if (isDrawing || dataOperationInProgress || notesOpen || (typeof isSettingsModalOpen === 'function' && isSettingsModalOpen())) return;`.
2. In the capture `pointerdown` listener, right after the `if (e.pointerType !== 'mouse' || e.button !== 2) return;` line, add `if (typeof isSettingsModalOpen === 'function' && isSettingsModalOpen()) return;`.

Nothing else in that file.

### G. `css/utility-views.css`

1. **Settings rules in place** (the drawer no longer shows Settings, so edit these directly):
   - Replace the `.settings-reset-group` rules (lines 76 to 84: `.settings-reset-group { margin-top: 16px; }`, `.settings-reset-group > summary { ... }` and `.settings-reset-group[open] > summary { margin-bottom: 4px; }`) with:

```css
.settings-reset-group > summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  list-style: none;
  cursor: pointer;
  font-family: var(--font-title);
  font-weight: 400;
  font-size: var(--font-xs);
  letter-spacing: 0.1em;
  text-transform: uppercase;
  opacity: var(--opacity-muted);
  transition: opacity 90ms var(--ease-out-quart);
}
.settings-reset-group > summary::-webkit-details-marker { display: none; }
.settings-reset-group > summary:hover,
.settings-reset-group > summary:focus-visible { opacity: 1; }
.settings-reset-group > summary:focus-visible { outline: none; }
.settings-reset-group > summary::after {
  content: '';
  width: 6px;
  height: 6px;
  border-right: 1px solid currentColor;
  border-bottom: 1px solid currentColor;
  transform: translateY(-2px) rotate(45deg);
  transition: transform 200ms var(--ease-out-quart);
}
.settings-reset-group[open] > summary::after { transform: translateY(2px) rotate(-135deg); }
.settings-reset-group[open] > summary { padding-bottom: 8px; border-bottom: 1px solid var(--divider); }
.settings-reset-group > .variation-section { margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--divider); }
.settings-reset-group[open] > summary + .variation-section { margin-top: 0; padding-top: 12px; border-top: 0; }
```

2. **Append at the end of the file** (after `.notes-box:focus ...`) the Settings modal block. The long `--settings-title-mask` value is the word SETTINGS in Passion One as an SVG path (generated from `fonts/passion-one-latin-400-normal.woff2`, 600 units wide, 113.7 high); paste it exactly as written, on one line:

```css

/* Settings modal. It works like the notes box (fade 300ms, dim, cutout title behind the box), see docs/DESIGN_LANGUAGE.md.
   The title SETTINGS is Passion One drawn as a path (no font has to load); redraw it from fonts/passion-one-latin-400-normal.woff2 if the word changes.
   It sits at the modal's top left: 24px left of the modal's left edge, its right edge flush with the modal's right edge, its bottom 30% behind the modal.
   The three layers are siblings of the overlay for the same reason as the notes title (a blend mode only mixes inside its own stacking context). */
.settings-overlay, .settings-title-invert, .settings-title-fade {
  --settings-w: min(560px, calc(100vw - 48px));
  --settings-h: min(680px, calc(100vh - 200px));
  --settings-title-width: calc(var(--settings-w) + 24px);
  --settings-title-height: calc(var(--settings-title-width) * 0.1895);
  --settings-title-left: calc(50vw - var(--settings-w) / 2 - 24px);
  --settings-title-top: calc(50vh - var(--settings-h) / 2 - var(--settings-title-height) * 0.7);
}
.settings-title-invert, .settings-title-fade { --settings-title-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 600 113.7'%3E%3Cpath d='M67.4 3.2 63.8 31.6Q46.3 27.5 39.7 27.5Q31.4 27.5 31.4 34.2Q31.4 36.9 35.4 39.4Q39.4 41.8 45 44.6Q50.7 47.3 56.4 51.2Q62.1 55 66 62.1Q70 69.1 70 78.4Q70 95.2 61 104.4Q52 113.7 35.4 113.7Q18.8 113.7 3 108.5L5 82.1Q23.9 87.6 31.4 87.6Q38.8 87.6 38.8 81Q38.8 77.7 34.8 74.8Q30.9 72 25.2 69.1Q19.5 66.3 13.7 62.6Q8 58.9 4 51.8Q0 44.7 0 34.9Q0 19.1 9.2 9.6Q18.4 0 34.5 0Q50.5 0 67.4 3.2ZM140.2 111.9H80.7V1.8H142L140.2 28.9H111V45.4H136.3V68.8H111V87.1H142ZM216.3 28.5H195.7V111.9H165.4V28.5H143.6L145.4 1.8H218.1ZM289 28.5H268.4V111.9H238.1V28.5H216.3L218.1 1.8H290.8ZM329.6 111.9H299.5V1.8H329.6ZM427.3 111.9H398.2L375.4 60.6H373.9V111.9H347V1.8H377L398.8 54.6H400.2V1.8H427.3ZM509.2 34.6Q492.2 29.4 484.3 29.4Q476.4 29.4 473.5 36.3Q470.6 43.3 470.6 58.2Q470.6 73.2 473.3 80.1Q476.1 86.9 484.6 86.9Q487.1 86.9 494.1 85.5V72H486.2V51.1H520V111.9H499.1L496.3 106.2H495.6Q492.6 108.7 490.8 109.9Q485.8 113.7 476.8 113.7Q439.7 113.7 439.7 57.6Q439.7 29.6 449.5 14.8Q459.2 0 482.3 0Q500.7 0 514 5.7ZM597.3 3.2 593.8 31.6Q576.2 27.5 569.7 27.5Q561.3 27.5 561.3 34.2Q561.3 36.9 565.3 39.4Q569.3 41.8 575 44.6Q580.7 47.3 586.3 51.2Q592 55 596 62.1Q600 69.1 600 78.4Q600 95.2 591 104.4Q581.9 113.7 565.3 113.7Q548.8 113.7 533 108.5L534.9 82.1Q553.9 87.6 561.3 87.6Q568.8 87.6 568.8 81Q568.8 77.7 564.8 74.8Q560.8 72 555.1 69.1Q549.5 66.3 543.7 62.6Q537.9 58.9 534 51.8Q530 44.7 530 34.9Q530 19.1 539.2 9.6Q548.4 0 564.5 0Q580.5 0 597.3 3.2Z'/%3E%3C/svg%3E"); }
.settings-overlay { position:fixed; inset:0; z-index:200; display:flex; align-items:center; justify-content:center; pointer-events:none; }
.settings-overlay[hidden] { display:none; }
.settings-dim { position:fixed; inset:0; z-index:197; pointer-events:none; background:var(--bg-color); opacity:0; transition:opacity 0.3s var(--ease-out-quart); }
.settings-overlay.is-open ~ .settings-dim { opacity:var(--opacity-dim-deep); }
.settings-overlay[hidden] ~ .settings-dim { display:none; }
.settings-title-invert { position:fixed; inset:0; z-index:198; pointer-events:none; background:var(--text-color); mix-blend-mode:difference; opacity:0; transition:opacity 0.3s var(--ease-out-quart);
  -webkit-mask-image: var(--settings-title-mask); mask-image: var(--settings-title-mask);
  -webkit-mask-repeat:no-repeat; mask-repeat:no-repeat;
  -webkit-mask-size:var(--settings-title-width) auto; mask-size:var(--settings-title-width) auto;
  -webkit-mask-position:var(--settings-title-left) var(--settings-title-top); mask-position:var(--settings-title-left) var(--settings-title-top); }
.settings-overlay.is-open ~ .settings-title-invert { opacity:1; }
.settings-overlay[hidden] ~ .settings-title-invert { display:none; }
.settings-title-fade { position:fixed; inset:0; z-index:199; pointer-events:none; background:var(--bg-color); opacity:0; transition:opacity 0.3s var(--ease-out-quart);
  -webkit-mask-image: var(--settings-title-mask); mask-image: var(--settings-title-mask);
  -webkit-mask-repeat:no-repeat; mask-repeat:no-repeat;
  -webkit-mask-size:var(--settings-title-width) auto; mask-size:var(--settings-title-width) auto;
  -webkit-mask-position:var(--settings-title-left) var(--settings-title-top); mask-position:var(--settings-title-left) var(--settings-title-top); }
.settings-overlay.is-open ~ .settings-title-fade { opacity:calc(1 - var(--opacity-dim)); }
.settings-overlay[hidden] ~ .settings-title-fade { display:none; }

.settings-modal { position:relative; z-index:1; pointer-events:auto; display:flex; flex-direction:column; width:var(--settings-w); height:var(--settings-h); overflow:hidden; background:var(--panel-bg-solid); border:1px solid var(--panel-border); border-radius:12px; box-shadow:var(--shadow-panel); color:var(--text-color); outline:none; opacity:0; transition:opacity 0.3s var(--ease-out-quart); }
.settings-overlay.is-open .settings-modal { opacity:1; }
.settings-close { position:absolute; top:12px; right:12px; z-index:1; }
.settings-scroll { flex:1 1 auto; min-height:0; margin-top:52px; padding:0 20px 24px 24px; overflow-y:auto; overflow-x:hidden; overscroll-behavior:contain; scrollbar-width:thin; scrollbar-gutter:stable; scrollbar-color:var(--border-strong) transparent; }
.settings-scroll > .variation-section,
.settings-scroll > .settings-reset-group { margin-top:12px; padding:14px 16px; background:var(--surface-1); border:1px solid var(--panel-border); border-radius:8px; }
.settings-scroll > :first-child { margin-top:0; }
.settings-modal .variation-section-head { padding-bottom:8px; margin-bottom:4px; border-bottom:1px solid var(--divider); font-size:var(--font-xs); letter-spacing:0.1em; text-transform:uppercase; }
.settings-modal .variation-section-head > :first-child { font-family:var(--font-title); font-weight:400; opacity:var(--opacity-muted); }
.settings-modal .variation-range { font-size:var(--font-xs); letter-spacing:0; text-transform:none; opacity:var(--opacity-faint); }
```

   (`.settings-reset-group > summary` in step 1 and the section-head rules here do not clash: the reset group is not a `.variation-section`.)

### H. Docs (same task)

- `docs/DESIGN_LANGUAGE.md`:
  - Section 4 radii table: 12px row "Used for": append `, the Settings modal`; 8px row: append `, the cards inside the Settings modal`.
  - Section 3 Fonts paragraph that mentions the cutout title: add that the Settings modal title SETTINGS is set in Passion One, also only as a drawn path.
  - Section 8 Exceptions: add a bullet **Settings title cutout:** the glyph path (`--settings-title-mask`), its width (the modal's width plus 24px) and its place (24px left of the modal's left edge, bottom 30% behind the modal's top edge) are set in `css/utility-views.css`, not by variables; `.settings-dim`, `.settings-title-invert`, `.settings-title-fade` are extra elements in `index.html`.
  - Section 10: change "Used only by the notes box for now." to "Used by the notes box (NOTES, Fascinate, centred) and the Settings modal (SETTINGS, Passion One, at the modal's top left, behind it)." and add one bullet saying the Settings layers are `.settings-dim`, `.settings-title-invert`, `.settings-title-fade`, with the same z-indexes 197, 198, 199 and the overlay at 200, and the same fade (300ms, ease-out quart).
  - Add a new section at the end (the next free number, `## 12. Settings modal` if section 11 is the mini slider): the Settings modal opens in the middle of the screen like the notes box, has no title and no buttons but a close X; `min(560px, 100vw - 48px)` by `min(680px, 100vh - 200px)`, `--panel-bg-solid`, 1px `--panel-border`, 12px radius, `--shadow-panel`; its sections are cards (`--surface-1`, 1px `--panel-border`, 8px radius, 14px 16px padding, 12px apart); section heads are Passion One uppercase `--font-xs` with 0.1em spacing and a `--divider` hairline below; Reset data is a `<details>` card whose summary looks like a section head with a chevron turning over 200ms ease-out quart; it fades 300ms ease-out quart; any press outside closes it and is used up; sliders are mini sliders (section 11). The chevron lines are 1px.
- `docs/PROJECT_OVERVIEW.md` (search with `rg -n "Settings" docs/PROJECT_OVERVIEW.md | cut -c1-160` and adjust only what the change makes untrue):
  - Section 2 screen map text: where the HUD's utility buttons are described, say Settings opens a modal in the middle of the screen (not in the stats drawer). Add a bullet after the **Notes box** bullet: `**Settings modal:** the Settings button opens a modal in the middle of the screen, like the notes box, with a black dim at 75% and the word SETTINGS cut out behind its top-left corner. No title, only a close X. Cards for Backups & restore, Tracing, Interface, Canvas and Reset data (expandable). Any press outside closes it and is used up.`
  - Section 3, "Stats drawer": remove the `settings` row from the mode table; change the sentence about the drawer's views if it lists Settings; keep the **Settings → Canvas** and **Settings → Interface** bullets but say they are in the Settings modal; add the bullet `**Settings modal** (`js/app/23-settings-modal.js`): opens from the HUD Settings button, closes with the X, Escape, a press outside it or the button again; it draws `renderSettingsView` (`js/app/10-data-settings.js`) and redraws it after every settings action (`refreshSettingsView`); the Adaptive practice statistics block and the Backups description are gone (the Reset adaptive learning row remains under Reset data).`
  - Section 4, "Script load order" item 11: `App scripts 01 to 23`; folder map `js/app/` heading "01–23" and "split into 23 plain scripts"; add to the list `- `23-settings-modal.js` — the Settings modal: open, close, outside press, keys, redraw (`openSettingsModal`, `closeSettingsModal`, `renderSettingsModal`).`
  - Section 6.E "The stats drawer": `openUtilityStatsDrawer` accepts only `history`, `relationships`, `shortcuts` and `rules`. Add a flow **G. Settings** after F: 1. the HUD Settings button calls `openSettingsModal` (closes an open drawer view first). 2. It draws `renderSettingsView` into `#settings-content`. 3. An action (checkbox, reset, import, export) calls `refreshSettingsView()`, which calls `renderSettingsModal()` and keeps the scroll position. 4. `closeSettingsModal` flushes the trace and preference changes and fades the modal out; any press outside it also closes it and is used up.
  - Section 7 "Shortcuts": no new key, but note that Escape closes the Settings modal. Update `renderShortcutsView` only if Escape's line there lists what it closes (`js/app/11-stats-drawer.js`; if it says "Close the panel" or similar leave it).
  - Section 8: change any row text that says "Settings drawer"/"opens in the drawer"; add the row `| Settings modal (`23-settings-modal.js`, `utility-views.css`, `10-data-settings.js`) | ... |` with the Hand test below.
  - If a place cannot be found, report it and change nothing for it.

## Do NOT change

`--opacity-dim`, `--opacity-dim-deep` or any other variable value; the notes box markup, its title mask or its CSS; the stats drawer shell for the other views; `practice-preferences.js`, the backup code or any data key; the reset logic (`appendResetRow`, `resetGroup` content other than what is named); `renderShortcutsView` content (unless named); other docs; older plan files. No `backdrop-filter`. No `prefers-reduced-motion`. No tests, no commits.

## Rules for Haiku

Allowed files: `index.html`, `js/app/23-settings-modal.js` (new), `js/app/10-data-settings.js`, `js/app/11-stats-drawer.js`, `js/app/16-input-pointer.js`, `js/app/21-notes-modal.js`, `css/utility-views.css`, `docs/DESIGN_LANGUAGE.md`, `docs/PROJECT_OVERVIEW.md`. Check the Facts first (match on text if line numbers moved); stop and report if quoted text is not found or if fact 11 finds an earlier capture-phase key listener. Afterwards run:

`rg -n "renderStatsDrawer|openSettingsModal|closeSettingsModal|renderSettingsModal|refreshSettingsView|isSettingsModalOpen|utility-settings|'settings'" js index.html | cut -c1-170`

and report the output and every line changed in every file.

## Hand test (user)

1. HUD → Settings: the screen dims to 75%, a modal fades in at the centre (about 560 by 680 px) with only an X at its top right. The word SETTINGS (Passion One, big) shows cut out of the dim above the modal's top-left corner, 24px left of its edge, with its lower part hidden behind the modal; it is the inverse of the dimmed picture, same look as NOTES (a bit lighter over black than over strokes).
2. Inside: cards for Backups & restore, Tracing, Interface, Canvas, and a Reset data card. No Adaptive practice statistics block, no description under Backups, no DATA / SETTINGS header in the stats drawer.
3. Reset data is collapsed with a small chevron; click it: it opens, the chevron turns, and the sub-sections (Adaptive practice → Reset adaptive learning, Shape counts, ...) are separated by hairlines. Reset rows still ask for a second click and Cancel works. After a reset the message shows at the top and the modal keeps its scroll position and stays open (Reset data stays open too).
4. The two Tracing sliders are mini sliders (white fill, number inside). Dragging them moves the guide setting; checkboxes toggle and the modal redraws without jumping to the top.
5. Close with the X, with Escape, with the HUD Settings button, and with a click outside: it fades out over 0.3s. A left, middle or right press outside only closes it: no stroke, no pan, no glide, no browser menu on a right release, no panel button fires. Hold right outside and drag: it closes and does not pan.
6. While it is open: Space, E, `[`, `-`, `?`, Ctrl+Z do nothing to the canvas (also right after clicking a button inside it); the wheel outside does nothing; the wheel inside scrolls the modal and does not zoom; holding the right button still for half a second does not open the Notes box (inside or outside the modal). F12 still hides and shows the interface.
7. Open History (or any drawer view), then open Settings: the drawer closes and Settings opens. Open Notes while Settings is open: not possible; open Settings while Notes is open (click the HUD button): Notes closes.
8. Export all, Import all and the reset rows still work from the modal (Import still downloads the safety copy, asks, and reloads).
9. Resize the window to about 400 px wide: the modal fits with a 24px margin and the title shrinks with it; with a short window (about 500 px high) the modal shrinks and the title may be clipped at the top (tell me if it matters).
10. The HUD Settings button shows as selected while the modal is open. The brush ring is hidden while the pointer is over the modal.
