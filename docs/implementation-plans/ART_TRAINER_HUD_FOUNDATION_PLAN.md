# Art Trainer: HUD foundation plan (command bar, Trace key, rest by default)

Read `docs/implementation-plans/ART_TRAINER_HUD_OVERHAUL_BRIEF.md` (section 3, the owner's answers A to G) first. Written 2026-12-04 by the planner (Sonnet). The implementer (Haiku) applies it and does not commit.

## 1. Why

This is Plan 1 of the HUD overhaul: the first slice of the owner's chosen layout (mockup A, `docs/ideas/hud_overhaul_mockups/mockup_a_command_bar_top.html`), small enough to ship and test on its own. It does four things:

1. **The command bar.** The rule line at the top centre becomes a slim bar (`#command-bar`) with four buttons: **Rule** (the old rule line, same ids, same click), **Stats**, **Settings** (both moved out of the bottom box, same ids, same click handlers) and **Notes** (new, opens the notes box). Prompts and Guides join the bar in the next plans, when their panels move.
2. **One more resting panel.** The bar rests as a 12px bar along the top edge, with the same line, dimming and 400ms timing as every other panel, and opens when the mouse is within 48px. It is registered in `recedingPanels` like the others.
3. **A Trace key.** New hotkey action `traceToggle`, default `T`, works only while a prompt runs. It presses the Trace button on the prompt card (so every guard on that button, including the stroke lock's, still applies). Trace is NOT a bar button (owner's answer E).
4. **Rest by default.** `Panels thin out when the mouse is away` is on for a fresh start (owner's answer A). A save made before this change keeps whatever it had (a missing field still loads as off), so nobody's existing setup changes.

Not in this plan (later plans, in the brief's order): the popover component, the Prompts and Guides buttons, the practice dock, moving the perspective section, deleting the bottom box, the left dock tidy-up, the shared `.panel` frame class. The rest rule of the command bar is written in the same style as the other bars on purpose; it is folded into a shared frame when the panels migrate. The stroke lock's `.is-locked` marks (owner's answer F) are not touched here because none of the controls they mark move yet.

## 2. Version

By hand in `config.js`: raise the minor number by one and set the patch to 0 (a new feature), whatever it is when you apply this plan (for example `0.19.0` becomes `0.20.0`). Name the new version in the completion summary. Write the number nowhere else.

## 3. Files that may change

- `index.html`
- `css/hud.css`
- `js/core/hotkeys.js`
- `js/practice/practice-preferences.js`
- `js/app/11-stats-drawer.js`
- `js/app/13-render-and-strokes.js`
- `js/app/17-view-controls.js`
- `js/app/19-rules-notes.js`
- `js/app/21-notes-modal.js`
- `docs/DESIGN_LANGUAGE.md`
- `docs/PROJECT_OVERVIEW.md`
- `config.js` (by hand, section 2)

## 4. How it works (for the implementer; the code is in the edits)

- **Markup.** `#command-bar` is a `nav.command-bar.ui-element` (so F12 hides it) holding one `.command-bar-inner` box. The inner box is a fixed-height flex row anchored to the top of the bar, so nothing moves or re-wraps while the bar changes height. The Rule button keeps the ids `rule-line`, `rule-line-text`, `rule-line-count` and the class `has-rule`, so `updateRuleLine` and the existing click listener (`19-rules-notes.js`) work unchanged apart from dropping the `Rule: ` prefix (the icon says it). The Stats and Settings buttons keep the ids `utility-stats` and `utility-settings`, so `updateStatsHudSelection`, the click listeners and `updateSettingsButton` work unchanged. The old strip in the bottom box is deleted.
- **Size.** 48px high open, width `min(680px, max(360px, 100vw - 600px))`, centred, 24px from the top. The 600px keeps 300px free on each side (the left dock ends at 72px, the prompt card starts 268px from the right edge).
- **Rest.** `:not(.is-expanded)` makes the bar 12px high with a transparent border and a straight `--text-color` line along its top edge (a `border-image` on the top border, inset 6px at each end, colour `--edge-line`), dimmed to `--opacity-rest`, content hidden, `pointer-events: none`. Same transition list as the bottom box with `height` in place of `width`. Opening and closing use the same timings and the same border-image hand-over as every other panel (`docs/DESIGN_LANGUAGE.md`, section 9).
- **Near zone.** `panelOpenRect` returns the open box (the top edge plus `--cmd-bar-height`, 48px) so the near zone does not shrink with the resting bar.
- **Trace key.** Handled in the key handler beside Next/Stop prompt. Ignored on key repeat, during a stroke or pan, in a text box or on a focused button, and when no prompt is running (`#prompt-card` has no `has-active-prompt` class). Otherwise it calls `click()` on `#prompt-trace-toggle`, so the same listener runs as for a mouse press.
- **Default.** Only `DEFAULTS.panelsRecede` changes (`false` to `true`). `validate` still turns a missing field into `false`, so saved records and old backups are unchanged; only a fresh start (no record) gets the new default.
- **Notes button.** Does what holding the right button does (`openNotesBox`), with the same refusals: not while drawing, during a data operation, with the box already open, or with Settings or Stats open. (A press on the button while a modal or the box is open first closes that, and the click is used up, as for every other button.)

## 5. Edits

Apply in order. Every Find must match exactly once.

### 5.1 The Trace hotkey action `js/core/hotkeys.js`

Find:
```
    Object.freeze({ id: 'stopPrompt', label: 'Stop prompt', defaults: Object.freeze(['KeyB', null]) }),
```
Replace with:
```
    Object.freeze({ id: 'stopPrompt', label: 'Stop prompt', defaults: Object.freeze(['KeyB', null]) }),
    Object.freeze({ id: 'traceToggle', label: 'Toggle trace', defaults: Object.freeze(['KeyT', null]) }),
```

### 5.2 The Trace key does what the Trace button does `js/app/17-view-controls.js`

Find:
```
  if (action === 'nextPrompt' || action === 'stopPrompt') {
    // The same as the Skip and Stop buttons on the prompt card; both do nothing when no prompt is running.
```
Replace with:
```
  if (action === 'traceToggle') {
    // The same as the Trace button on the prompt card (it presses that button, so its guards apply); does nothing when no prompt is running.
    if (e.repeat) return;
    if (dataOperationInProgress || isDrawing || isPanning) return;
    if (isInteractiveKeyboardTarget(e.target)) return;
    const traceCard = document.getElementById('prompt-card');
    const traceButton = document.getElementById('prompt-trace-toggle');
    if (!traceCard || !traceButton || !traceCard.classList.contains('has-active-prompt')) return;
    e.preventDefault();
    traceButton.click();
    return;
  }
  if (action === 'nextPrompt' || action === 'stopPrompt') {
    // The same as the Skip and Stop buttons on the prompt card; both do nothing when no prompt is running.
```

### 5.3 The Shortcuts list shows the Trace key `js/app/11-stats-drawer.js`

Find:
```
      ['Stop prompt', shortcutKeys('stopPrompt')]
```
Replace with:
```
      ['Stop prompt', shortcutKeys('stopPrompt')],
      ['Toggle trace (while a prompt runs)', shortcutKeys('traceToggle')]
```

### 5.4 Panels thin out is on for a fresh start `js/practice/practice-preferences.js`

Find:
```
strokeRipple: false, panelsRecede: false, speedBrush: false
```
Replace with:
```
strokeRipple: false, panelsRecede: true, speedBrush: false
```

### 5.5 The command bar replaces the rule line `index.html`

Find:
```
  <button id="rule-line" class="rule-line ui-element" type="button" title="Rules" aria-label="Rules"><span id="rule-line-text" class="rule-line-text">Set a rule</span><span id="rule-line-count" class="rule-line-count" hidden></span></button>
```
Replace with:
```
  <nav id="command-bar" class="command-bar ui-element" aria-label="Commands">
    <div class="command-bar-inner">
      <button id="rule-line" class="cmd-button cmd-rule" type="button" title="Rules" aria-label="Rules"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="8" width="18" height="8" rx="1.5"/><path d="M7 8v3M11 8v4M15 8v3M19 8v4"/></svg><span id="rule-line-text" class="cmd-rule-text">Set a rule</span><span id="rule-line-count" class="cmd-rule-count" hidden></span></button>
      <span class="command-bar-sep" aria-hidden="true"></span>
      <button id="utility-stats" class="cmd-button" type="button" aria-label="Open statistics" aria-pressed="false" title="Stats"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 20v-6M12 20V6M17 20v-10"/></svg><span>Stats</span></button>
      <button id="utility-settings" class="cmd-button" type="button" aria-label="Open settings" aria-pressed="false" title="Settings"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h9M17 8h3M4 16h3M11 16h9"/><circle cx="15" cy="8" r="2"/><circle cx="9" cy="16" r="2"/></svg><span>Settings</span></button>
      <button id="command-notes" class="cmd-button" type="button" aria-label="Write a note" title="Notes"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h10l4 4v12H5z"/><path d="M9 12h6M9 16h6"/></svg><span>Notes</span></button>
    </div>
  </nav>
```

### 5.6 The strip leaves the bottom box `index.html`

Find:
```
      <div class="hud-utility-strip" aria-label="Statistics utilities">
        <button id="utility-stats" class="hud-utility-button" type="button" aria-label="Open statistics" aria-pressed="false" title="Stats"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 20v-6M12 20V6M17 20v-10"/></svg></button>
        <button id="utility-settings" class="hud-utility-button" type="button" aria-label="Open settings" aria-pressed="false" title="Settings"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h9M17 8h3M4 16h3M11 16h9"/><circle cx="15" cy="8" r="2"/><circle cx="9" cy="16" r="2"/></svg></button>
      </div>
      <div class="hud-group" role="group" aria-label="Shapes">
```
Replace with:
```
      <div class="hud-group" role="group" aria-label="Shapes">
```

### 5.7 The utility strip rules go `css/hud.css`

Find:
```
.hud-utility-strip {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 3px;
  pointer-events: auto;
}

.hud-utility-button {
  appearance: none;
  display: grid;
  place-items: center;
  height: 28px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--text-color);
  opacity: var(--opacity-muted);
  cursor: pointer;
  transition: opacity 90ms var(--ease-out-quart), background-color 90ms var(--ease-out-quart);
}

.hud-utility-button:hover,
.hud-utility-button:focus-visible,
.hud-utility-button.is-selected {
  opacity: 1;
  background: var(--surface-2);
  border-color: var(--panel-border);
}

.hud-utility-button:focus-visible,
.shape-stat-button:focus-visible {
```
Replace with:
```
.shape-stat-button:focus-visible {
```

### 5.8 The rule line rules become the command bar rules `css/hud.css`

Find:
```
.rule-line { position:absolute; top:24px; left:50%; transform:translateX(-50%); z-index:100; display:flex; align-items:baseline; gap:8px; min-width:0; max-width:min(520px, max(160px, calc(100vw - 800px))); padding:6px 12px; background:var(--panel-bg); border:1px solid var(--panel-border); border-radius:8px; color:var(--text-color); font:inherit; font-size:var(--font-sm); cursor:pointer; opacity:var(--opacity-muted); }
.rule-line.has-rule { opacity:var(--opacity-secondary); }
.rule-line:hover, .rule-line:focus-visible { opacity:1; }
.rule-line-text { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.rule-line-count { flex:0 0 auto; font-variant-numeric:tabular-nums; opacity:var(--opacity-muted); }
.rule-line-count[hidden] { display:none; }
```
Replace with:
```
/* Command bar: the slim bar at top centre (docs/DESIGN_LANGUAGE.md, section 9). 48px high open, centred, 24px from the top. Its width keeps 300px free on each side,
   so it never reaches the left dock or the prompt card. The buttons sit in a fixed-height box anchored to the top, so nothing moves while the bar changes height. */
.command-bar {
  position: absolute;
  top: 24px;
  left: 0;
  right: 0;
  margin: 0 auto;
  --cmd-bar-height: 48px;
  --panel-open-width: min(680px, max(360px, calc(100vw - 600px)));
  width: var(--panel-open-width);
  height: var(--cmd-bar-height);
  box-sizing: border-box;
  background-color: var(--panel-bg);
  border: 1px solid var(--panel-border);
  border-radius: 10px;
  box-shadow: var(--shadow-panel);
  color: var(--text-color);
  overflow: hidden;
  z-index: 100;
}
.command-bar-inner {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: calc(var(--cmd-bar-height) - 2px);
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 0 6px;
}
.command-bar-sep { flex: none; width: 1px; height: 18px; margin: 0 4px; background: var(--divider); }
.cmd-button {
  appearance: none;
  display: flex;
  align-items: center;
  gap: 6px;
  flex: none;
  height: 34px;
  padding: 0 10px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--text-color);
  font: inherit;
  font-size: var(--font-sm);
  font-weight: 600;
  opacity: var(--opacity-muted);
  cursor: pointer;
  transition: opacity 90ms var(--ease-out-quart), background-color 90ms var(--ease-out-quart);
}
.cmd-button svg { flex: none; }
.cmd-rule { flex: 1 1 auto; min-width: 0; justify-content: flex-start; font-weight: 400; }
.cmd-rule.has-rule { opacity: var(--opacity-secondary); }
.cmd-button:hover,
.cmd-button:focus-visible,
.cmd-button.is-selected {
  opacity: 1;
  background: var(--surface-2);
  border-color: var(--panel-border);
}
.cmd-button:focus-visible { outline: 1px solid var(--text-color); outline-offset: 1px; }
.cmd-rule-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; }
.cmd-rule-count { flex: 0 0 auto; font-size: var(--font-md); font-weight: 600; font-variant-numeric: tabular-nums; }
.cmd-rule-count[hidden] { display: none; }

/* Receding (mouse and pen only): the command bar rests as a 12px bar along the top edge, dimmed to --opacity-rest, and opens when the mouse is near.
   It changes its real height like the other panels (constant radius, overflow: hidden), so the border, shadow and corners travel with the edge.
   The line is the panel's own top border drawn as a border image (see docs/DESIGN_LANGUAGE.md, section 9). The class is-expanded is set by updateRecedingPanels() in js/app/13-render-and-strokes.js. */
@media (hover: hover) {
  .command-bar {
    transition: opacity 0.4s var(--ease-out-quart), transform 0.3s var(--ease-out-quart), height 0.4s var(--ease-out-quart), border-color 0.4s var(--ease-out-quart) !important;
    border-image-slice: 1 0 0 0;
    border-image-width: 1px 0 0 0;
  }
  .command-bar-inner { transition: opacity 0.4s var(--ease-out-quart), visibility 0.4s var(--ease-out-quart); }
  .command-bar:not(.is-expanded) {
    height: 12px;
    border-color: transparent;
    --edge-line: var(--text-color);
    border-image-source: linear-gradient(to right, transparent 0, transparent 6px, var(--edge-line) 6px, var(--edge-line) calc(100% - 6px), transparent calc(100% - 6px));
    transition: opacity 0.4s var(--ease-out-quart), transform 0.3s var(--ease-out-quart), height 0.4s var(--ease-out-quart), border-color 0.4s var(--ease-out-quart), --edge-line 0.2s var(--ease-out-quart) 0.2s, border-image-source 0s var(--ease-out-quart) 0.2s allow-discrete !important;
    pointer-events: none;
  }
  body:not(.ui-hidden) .command-bar:not(.is-expanded) { opacity: var(--opacity-rest); }
  .command-bar:not(.is-expanded) .command-bar-inner { opacity: 0; visibility: hidden; }
}
```

### 5.9 The bar joins the resting panels `js/app/13-render-and-strokes.js`

Find:
```
const promptCardPanel = document.getElementById('prompt-card');
```
Replace with:
```
const promptCardPanel = document.getElementById('prompt-card');
const commandBarPanel = document.getElementById('command-bar'); // the slim bar at top centre; it grows in height (css/hud.css)
```

Find:
```
  shapeHudPanel, promptCardPanel,
  document.getElementById('zoom-indicator'), document.getElementById('rotation-reset-btn')].filter(Boolean);
```
Replace with:
```
  shapeHudPanel, promptCardPanel, commandBarPanel,
  document.getElementById('zoom-indicator'), document.getElementById('rotation-reset-btn')].filter(Boolean);
```

Find:
```
  if (panel === shapeHudPanel || panel === promptCardPanel) {
    return { left: rect.right - panelOpenWidth(panel), top: rect.top, right: rect.right, bottom: rect.bottom };
  }
```
Replace with:
```
  if (panel === commandBarPanel) {
    // The command bar grows downward: its near zone is the open height, not the 12px bar.
    const openHeight = parseFloat(getComputedStyle(panel).getPropertyValue('--cmd-bar-height')) || 48;
    return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.top + openHeight };
  }
  if (panel === shapeHudPanel || panel === promptCardPanel) {
    return { left: rect.right - panelOpenWidth(panel), top: rect.top, right: rect.right, bottom: rect.bottom };
  }
```

### 5.10 The Rule button shows the rule itself `js/app/19-rules-notes.js`

Find:
```
    text.textContent = `Rule: ${current.text}`;
```
Replace with:
```
    text.textContent = current.text;
```

### 5.11 The Notes button `js/app/21-notes-modal.js`

Find:
```
notesBox.addEventListener('input', saveNote);
```
Replace with:
```
notesBox.addEventListener('input', saveNote);

// The Notes button on the command bar: the same as holding the right button still, with the same refusals.
document.getElementById('command-notes')?.addEventListener('click', () => {
  if (notesOpen || isDrawing || dataOperationInProgress) return;
  if (typeof isSettingsModalOpen === 'function' && isSettingsModalOpen()) return;
  if (typeof isStatsModalOpen === 'function' && isStatsModalOpen()) return;
  openNotesBox();
});
```

### 5.12 Design language `docs/DESIGN_LANGUAGE.md`

Find:
```
HUD, zoom readout, rule line, rotation reset, the prompt card |
```
Replace with:
```
HUD, zoom readout, command bar, rotation reset, the prompt card |
```

Find:
```
rows, buttons, the rule line, chips,
```
Replace with:
```
rows, buttons, the command bar, chips,
```

Find:
```
text boxes, the rule line, the zoom readout |
```
Replace with:
```
text boxes, the command bar, the zoom readout |
```

Find:
```
Save, Clear, the HUD, the idle prompt card, the brush panel and the rotation reset when the mouse is away (section 9). The zoom readout rests at `--opacity-muted` (`0.6`), the same as the rule line when no rule is set.
```
Replace with:
```
Save, Clear, the HUD, the command bar, the idle prompt card, the brush panel and the rotation reset when the mouse is away (section 9). The zoom readout rests at `--opacity-muted` (`0.6`), the same as an idle command-bar button.
```

Find:
```
bottom box (perspective guides and HUD), rotation reset |
```
Replace with:
```
bottom box (perspective guides and HUD), command bar, rotation reset |
```

Find:
```
zoom readout, rule line, prompt preview,
```
Replace with:
```
zoom readout, prompt preview,
```

Find:
```
, off by default. While it is off every panel is treated as open
```
Replace with:
```
, on for a fresh start (a save made before the setting existed keeps it off). While it is off every panel is treated as open
```

Find:
```
| Prompt card, no prompt running | a 12px bar on the right edge
```
Replace with:
```
| Command bar | a 12px-high bar along the top edge, kept at its normal dark fill without a border and with a straight `--text-color` line along its top edge, dimmed to `--opacity-rest`, the same as the brush panel; the buttons are hidden |
| Prompt card, no prompt running | a 12px bar on the right edge
```

Find:
```
| Zoom readout | dimmed to `--opacity-muted`, the same as the rule line |
```
Replace with:
```
| Zoom readout | dimmed to `--opacity-muted`, the same as an idle command-bar button |
```

Find:
```
| Rule line, storage warning, notes box | do not recede |
```
Replace with:
```
| Storage warning, notes box | do not recede |
```

Find:
```
- Opening, closing and dimming all take 400ms, the same for every panel
```
Replace with:
```
- The command bar (`#command-bar`, top centre, 24px from the top) is 48px high open and a 12px-high bar at rest. Its edge line runs along its top edge (a `border-image` on the top border, inset 6px at each end, the same colour, fade and hand-over as the other bars), and it opens by animating its real `height`. Its buttons sit in a fixed-height box anchored to the top, so nothing moves while it opens. Its width is `min(680px, max(360px, 100vw - 600px))`, which keeps 300px free on each side. Its near zone is the open height (`--cmd-bar-height`). Buttons are `.cmd-button`: 34px high, 6px radius, `--font-sm`, 600, `--opacity-muted` idle, `--surface-2` with a `--panel-border` border on hover, focus and when selected (the Stats and Settings buttons are selected while their modal is open). The Rule button is the same button with the rule text at weight 400 and the stroke count at 600.
- Opening, closing and dimming all take 400ms, the same for every panel
```

Find:
```
from the HUD rows and buttons, the rule line and the `M` key.
```
Replace with:
```
from the HUD rows, the Stats and Rule buttons on the command bar and the `M` key.
```

### 5.13 Project overview, screen map and tour `docs/PROJECT_OVERVIEW.md`

Find:
```
| [Save as PNG]          [ Rule: <text>  12 ]     +----------------+ |
```
Replace with:
```
| [Save as PNG]     [Rule  Stats  Settings  Notes]  +----------------+ |
```

Find:
```
|  utility strip |
```
Replace with:
```
|  Strokes etc.  |
```

Find:
```
- **Top centre:** the **rule line** (`#rule-line`) with the text `Rule: <text>` (or `Set a rule`) and the stroke count (`#rule-line-count`). Clicking it opens the Rules view in the stats modal.
```
Replace with:
```
- **Top centre:** the **command bar** (`#command-bar`, `.command-bar.ui-element`, 48px high, centred, 24px from the top). Its buttons: **Rule** (`#rule-line`: the rule text, or `Set a rule`, and the stroke count `#rule-line-count`; it opens the Rules view in the stats modal), **Stats** (`#utility-stats`, opens the stats modal on History), **Settings** (`#utility-settings`, opens the Settings modal) and **Notes** (`#command-notes`, opens the notes box, the same as holding the right button). Prompts and Guides buttons are planned (`docs/implementation-plans/ART_TRAINER_HUD_OVERHAUL_BRIEF.md`). When the mouse is away the bar rests as a 12px bar along the top edge (when Settings → Interface → Panels thin out is on) and opens when the mouse comes near.
```

Find:
```
and the **utility button strip** (`.hud-utility-strip`). The utility buttons are **Stats** (a bar-chart icon; it opens the stats modal on History, and the modal's rail reaches every other view) and Settings. Shortcuts opens with the `M` key or from the rail. Settings opens a modal in the middle of the screen.
```
Replace with:
```
and nothing else: the Stats and Settings buttons are on the command bar (Stats opens the stats modal on History, and the modal's rail reaches every other view; Settings opens a modal in the middle of the screen). Shortcuts opens with the `M` key or from the rail.
```

Find:
```
from the HUD rows, the HUD Stats button, the rule line and `M`.
```
Replace with:
```
from the HUD rows, the Stats and Rule buttons on the command bar and `M`.
```

Find:
```
- **Receding panels:** Off by default; switch on in Settings → Interface.
```
Replace with:
```
- **Receding panels:** On for a fresh start (a save made before the setting existed keeps it off); switch in Settings → Interface.
```

Find:
```
Save, Clear, the bottom box and the prompt card (when no prompt is running) rest as thin bars,
```
Replace with:
```
Save, Clear, the bottom box, the command bar (a bar along the top edge, with its line on the top edge) and the prompt card (when no prompt is running) rest as thin bars,
```

Find:
```
The zoom readout is dimmed to the rule line's level (60%) and the rotation reset to 25%. Every panel opens
```
Replace with:
```
The zoom readout is dimmed to 60% (`--opacity-muted`, the level of an idle command-bar button) and the rotation reset to 25%. Every panel opens
```

Find:
```
The rule line and the storage warning do not recede, and touch-only screens do not recede at all.
```
Replace with:
```
The storage warning does not recede, and touch-only screens do not recede at all.
```

Find:
```
| `rules` | Rule line, top centre | Rules |
```
Replace with:
```
| `rules` | Rule button, command bar | Rules |
```

Find:
```
- **Current rule.** The rule line at the top centre shows the open rule and how many strokes have been drawn under it. Clicking it opens **Rules**.
```
Replace with:
```
- **Current rule.** The Rule button on the command bar shows the open rule and how many strokes have been drawn under it. Clicking it opens **Rules**.
```

Find:
```
1. Click the **rule line** (`#rule-line`).
```
Replace with:
```
1. Click the **Rule** button (`#rule-line`, on the command bar).
```

Find:
```
the Stats button, the rule line or `M` sets
```
Replace with:
```
the Stats button, the Rule button or `M` sets
```

Find:
```
add a button in the HUD utility strip (only if the view needs a button).
```
Replace with:
```
add a button on the command bar (`#command-bar`) (only if the view needs a button).
```

Find:
```
counts, the utility strip, the stats cluster
```
Replace with:
```
counts, the command bar, the stats cluster
```

Find:
```
Stop prompt (B), Hide or show interface (F12)
```
Replace with:
```
Stop prompt (B), Toggle trace (T, only while a prompt runs), Hide or show interface (F12)
```

Find:
```
| Rules (`19-rules-notes.js`, `practice-preferences.js`) | the rule line text and count;
```
Replace with:
```
| Rules (`19-rules-notes.js`, `practice-preferences.js`) | the Rule button's text and count;
```

Find:
```
has a card with nine rows
```
Replace with:
```
has a card with ten rows
```

Find:
```
turn on Settings → Interface → Panels thin out when the mouse is away first; with it off (the default) every panel stays fully open
```
Replace with:
```
on a fresh start Settings → Interface → Panels thin out when the mouse is away is already on (turn it off to test this part); with it off every panel stays fully open
```

Find:
```
| Interface setting | off by default on a fresh start and after importing an old backup;
```
Replace with:
```
| Command bar and Trace key (`index.html`, `css/hud.css`, `13-render-and-strokes.js`, `17-view-controls.js`, `21-notes-modal.js`, `hotkeys.js`) | see section 7 of `docs/implementation-plans/ART_TRAINER_HUD_FOUNDATION_PLAN.md`. |
| Interface setting | on on a fresh start (clear the site data and reload); an older save and an old backup without the field load as off;
```

## 6. Do not

- Do not add a Trace button to the bar, or a Prompts or Guides button (later plans).
- Do not change the meaning of a missing `panelsRecede` field in a saved record or a backup (it loads as off).
- Do not touch `syncLockControls` or any `.is-locked` code (none of the frozen controls move in this plan).
- Do not add a colour, radius, shadow, font or easing: every value in section 5.8 is a variable from `docs/DESIGN_LANGUAGE.md` or a size already used for the other panels.
- Do not delete the bottom box or move the perspective section (a later plan).
- Do not edit any file not listed in section 3. Do not commit.

## 7. Hand tests

Use a fresh browser profile, or clear this page's site data, for the first block (the fresh-start default).

1. **Fresh start.** Open `index.html` with no saved data. Settings → Interface shows Panels thin out as ticked. With the mouse away from every panel: Save, Clear, the bottom box and the idle prompt card are thin dim bars, and the command bar is a thin dim bar along the top edge with a straight white line along its top (it stops short of the rounded ends). No other change to those panels.
2. **Open and close.** Move the mouse toward the top centre: within about 48px of where the open bar would end (about 96px from the top), the bar grows downward to 48px over about 0.4 seconds with the buttons fading in; the line is gone from the first frame and never brightens while it opens. Move away: it shrinks and dims, and the line fades back in after a short wait. The buttons do not move or re-wrap while it opens or closes. It opens and closes at the same speed as Save and Clear.
3. **Buttons.** Rule shows `Set a rule` with no rule. Start a rule in Rules: the button shows the rule text without a `Rule:` prefix and the stroke count; a long rule is cut with an ellipsis and the full text is its tooltip; clicking it opens the Rules view. Stats opens the stats modal on History and shows as selected while any stats view is open; Settings opens the Settings modal and shows as selected while open; a second click on either closes it (the press outside closes it and the click is used up, as before). Notes opens the notes box with the cursor in it; with the box already open, a press on the button only closes the box. Notes does nothing mid-stroke. Holding the right button still still opens the box.
4. **Hidden at rest.** While the bar rests it cannot be clicked (a press at the top edge draws or pans as usual). F12 hides it with the other panels and F12 again brings it back. While a stroke or a pan is in progress it never opens, even when the stroke passes under it.
5. **Setting off.** Untick Settings → Interface → Panels thin out: the bar stays fully open at once (48px, full strength), like every other panel; tick it again: it rests.
6. **Old saves.** Export all with the setting off, Import all: it stays off. A save made before this change (the record has no `panelsRecede`) loads as off: the bar is fully open on startup. No other setting changes.
7. **Bottom box.** It has no Stats and Settings buttons any more: the perspective section, then the shape tiles and the Strokes, Distance and Corners rows, still working (Strokes and Corners still open their views). On a window 679px high or less the box still rests as a bar.
8. **Narrow window.** At about 1000px wide the bar is about 400px wide and does not touch the prompt card or the left panels; at about 800px it is 360px wide and the Rule text shrinks to an ellipsis first; at 400px wide nothing breaks the page (no horizontal scroll).
9. **Trace key.** Start a prompt: press T: the Trace guide toggles exactly as with the Trace button (and the prompt card's Trace button state follows). Press T with no prompt running: nothing happens. Hold T: it toggles once. While drawing a stroke, while a button has keyboard focus, or while typing in the notes box or a Settings text box: nothing happens. Settings → Hotkeys has a Toggle trace row (ten rows in all) with T in the first box; set another key, it works and T no longer does; Reset hotkeys brings T back. The Shortcuts list (`M`) shows Toggle trace (while a prompt runs) with its key.
10. No error in the console; the zoom readout, rotation reset, brush panel, Save, Clear, the prompt card and the bottom box behave as before.
