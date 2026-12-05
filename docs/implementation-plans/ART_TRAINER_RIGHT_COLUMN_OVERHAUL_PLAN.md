# Art Trainer — Right column overhaul

## 1. Why

The right edge has three separate things: the prompt card at the top (with a close mark and a Prompts button in the HUD that opens and closes it), the perspective panel in the middle, and the HUD at the bottom. The owner's decisions (`docs/ideas/right_column_overhaul_decisions.md`), with three changes made while planning (marked **Changed** below):

- **Top right: the prompt card is always shown.** No close mark, no Prompts button in the HUD, no Completed section. Idle: title PROMPTS, the nine chips, Start practice. Running: the preview, the approximation, and Trace, Stop and Skip.
- **Bottom right: one box.** One frame, one shadow, one rest bar. The perspective panel moves out of the middle of the right edge and becomes the top section of the HUD's own box, with a 1px hairline between the two sections. The box has one fixed layout: the compact form of the perspective panel is gone. The Prompts button is gone from the utility strip, so it has two buttons (Stats, Settings).
- **Receding.** The box rests as one 12px bar and opens near the pointer, like every other panel. The card does not recede while a prompt is running with Trace off. With Trace on, or with no prompt running, it recedes as before.
- **Completed tally** moves from the card to Stats → History → Prompts, as a display move only. The data is unchanged.
- **Changed: the short-window cutoff is 680px, not 600px.** A running card is about 290px high, the box about 313px and the margins 48px, so they start to overlap near 650px high; 680px leaves a gap of about 30px.
- **Changed: the box is not hidden on short windows.** Hiding it would take Stats and Settings away. At 679px high or less the box rests as a thin bar even with "Panels thin out when the mouse is away" off, and opens when the pointer comes near (the old `perspectivePanelRests` mechanism, now applied to the whole box).
- **Changed: the whole box is 244px wide**, the same as the card.

How it is built (the choices the brief left to the planner):

- **One element.** The existing `#shape-hud` is the box (it keeps `.ui-element`, its id, its frame, shadow and receding rules). The perspective panel becomes its first child, `div#perspective-panel.perspective-section`, with no `ui-element` of its own. Its id and inner markup stay, so `js/app/26-perspective-guides.js` works unchanged. The hairline is the section's own `border-bottom: 1px solid var(--divider)`.
- **Rest bar.** `.shape-hud > *` already gives every child a fixed width and hides it at rest, so the new section needs no rest rules of its own.
- **Trace reaches the card's receding rules** through a class: `renderPromptCard` sets `trace-guide-on` on the card from the Trace setting, and `updateRecedingPanels` keeps the card open while it has `has-active-prompt` and not `trace-guide-on`. `renderPromptCard` calls `updateRecedingPanels` at its end, so toggling Trace takes effect without a pointer move. No new CSS is needed for the card.
- **Z-order.** On a short window the opened box covers the card. The stats cluster goes from `z-index: 110` to `113`, above the prompt station (112).
- **Tally.** `promptTallyRows` stays in `js/app/05-prompt-card.js`; `renderHistoryPrompts` reuses it for a new card, Completed by type, between Shown per day and 3D forms. It shows all time and ignores the History range strip, which the card's summary says.

Known limits (put in `docs/PROJECT_OVERVIEW.md`, section 9):

- A touch-only screen never recedes, so on a window 679px high or less the full box overlaps the card there.
- On a window about 400px high or less even the card and a resting bar can overlap; the box can also be taller than the window (the old HUD had the same limit).

## 2. Version

Minor bump (a behaviour change): `version` in `config.js` from 0.14.0 to 0.15.0. By hand, section 4.11. The docs never write the number.

## 3. Files that may change

- `index.html` (4.1)
- `css/prompt-card.css` (4.2)
- `css/hud.css` (4.3)
- `css/stats-modal.css` (4.4)
- `js/app/05-prompt-card.js` (4.5)
- `js/app/06-prompt-lifecycle.js` (4.6)
- `js/app/18-autosave-export.js` (4.7)
- `js/app/13-render-and-strokes.js` (4.8)
- `js/app/26-perspective-guides.js` (4.9, one comment only)
- `js/app/09-history-views.js` (4.10)
- `config.js` (4.11, by hand)
- `docs/DESIGN_LANGUAGE.md`, `docs/PROJECT_OVERVIEW.md` (section 8)

Nothing else. No storage key, backup, validator or stored value changes.

## 4. Code edits

Applied by the script in section 5. Every Find matches exactly once. Do not edit by hand except 4.11.

### 4.1 The card is always shown, the box takes the perspective section: `index.html`

The card loses `hidden`:

Find:
```
    <aside id="prompt-card" class="prompt-card ui-element" hidden aria-live="polite" aria-label="Prompts">
```
Replace with:
```
    <aside id="prompt-card" class="prompt-card ui-element" aria-live="polite" aria-label="Prompts">
```

The close mark goes:

Find:
```
        <div>
          <div id="prompt-title" class="prompt-title">Prompts</div>
        </div>
        <button id="prompt-close" class="variation-close" type="button" aria-label="Close Prompts">×</button>
```
Replace with:
```
        <div>
          <div id="prompt-title" class="prompt-title">Prompts</div>
        </div>
```

The Completed section goes (the Start practice button stays):

Find:
```
        <button id="prompt-randomize" class="prompt-primary-button" type="button">Start practice</button>
        <details id="prompt-completed" class="prompt-completed">
          <summary>Completed</summary>
          <div id="prompt-tally" class="prompt-tally"></div>
        </details>
```
Replace with:
```
        <button id="prompt-randomize" class="prompt-primary-button" type="button">Start practice</button>
```

The perspective panel leaves the station:

Find:
```
    </aside>
    <aside id="perspective-panel" class="perspective-panel ui-element" aria-label="Perspective guides">
      <div class="perspective-body">
        <div class="perspective-modes" role="group" aria-label="Perspective mode">
          <button class="prompt-mode-button perspective-mode-button" type="button" data-mode="0" aria-pressed="true" title="Guides off"><span class="perspective-mode-label">Off</span><span class="perspective-mode-count">0</span></button>
          <button class="prompt-mode-button perspective-mode-button" type="button" data-mode="1" aria-pressed="false" title="1-point perspective"><span class="perspective-mode-label">1</span><span class="perspective-mode-count">0</span></button>
          <button class="prompt-mode-button perspective-mode-button" type="button" data-mode="2" aria-pressed="false" title="2-point perspective"><span class="perspective-mode-label">2</span><span class="perspective-mode-count">0</span></button>
          <button class="prompt-mode-button perspective-mode-button" type="button" data-mode="3" aria-pressed="false" title="3-point perspective"><span class="perspective-mode-label">3</span><span class="perspective-mode-count">0</span></button>
        </div>
        <div class="perspective-actions">
          <button id="perspective-edit" class="prompt-secondary-button perspective-action" type="button" aria-pressed="false" disabled title="Edit points"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4"/></svg><span class="perspective-action-text">Edit points</span></button>
          <button id="perspective-randomize" class="prompt-secondary-button perspective-action" type="button" disabled title="Randomize points"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h3c4 0 6 10 10 10h5M3 17h3c1.5 0 2.6-.9 3.6-2.2M14.4 9.2C15.4 7.9 16.5 7 18 7h3"/><path d="M18 4l3 3-3 3M18 14l3 3-3 3"/></svg><span class="perspective-action-text">Randomize</span></button>
        </div>
      </div>
    </aside>
  </div>
```
Replace with:
```
    </aside>
  </div>
```

The box gets the perspective section as its first child, and loses the Prompts button:

Find:
```
    <div id="shape-hud" class="shape-hud ui-element" aria-label="Total practice statistics">
      <div class="hud-utility-strip" aria-label="Statistics utilities">
        <button id="utility-randomizer" class="hud-utility-button" type="button" aria-label="Open Prompts" aria-pressed="false" title="Prompts"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3.5"/><circle cx="9" cy="9" r="1.1" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none"/><circle cx="15" cy="15" r="1.1" fill="currentColor" stroke="none"/></svg></button>
```
Replace with:
```
    <div id="shape-hud" class="shape-hud ui-element" aria-label="Total practice statistics">
      <div id="perspective-panel" class="perspective-section" role="group" aria-label="Perspective guides">
        <div class="perspective-body">
          <div class="perspective-modes" role="group" aria-label="Perspective mode">
            <button class="prompt-mode-button perspective-mode-button" type="button" data-mode="0" aria-pressed="true" title="Guides off"><span class="perspective-mode-label">Off</span><span class="perspective-mode-count">0</span></button>
            <button class="prompt-mode-button perspective-mode-button" type="button" data-mode="1" aria-pressed="false" title="1-point perspective"><span class="perspective-mode-label">1</span><span class="perspective-mode-count">0</span></button>
            <button class="prompt-mode-button perspective-mode-button" type="button" data-mode="2" aria-pressed="false" title="2-point perspective"><span class="perspective-mode-label">2</span><span class="perspective-mode-count">0</span></button>
            <button class="prompt-mode-button perspective-mode-button" type="button" data-mode="3" aria-pressed="false" title="3-point perspective"><span class="perspective-mode-label">3</span><span class="perspective-mode-count">0</span></button>
          </div>
          <div class="perspective-actions">
            <button id="perspective-edit" class="prompt-secondary-button perspective-action" type="button" aria-pressed="false" disabled title="Edit points"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4"/></svg><span class="perspective-action-text">Edit points</span></button>
            <button id="perspective-randomize" class="prompt-secondary-button perspective-action" type="button" disabled title="Randomize points"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h3c4 0 6 10 10 10h5M3 17h3c1.5 0 2.6-.9 3.6-2.2M14.4 9.2C15.4 7.9 16.5 7 18 7h3"/><path d="M18 4l3 3-3 3M18 14l3 3-3 3"/></svg><span class="perspective-action-text">Randomize</span></button>
          </div>
        </div>
      </div>
      <div class="hud-utility-strip" aria-label="Statistics utilities">
```

### 4.2 Card styles: `css/prompt-card.css`

The Completed rules go:

Find:
```
.prompt-chip-count { font-size:var(--font-xs); font-weight:600; opacity:var(--opacity-muted); font-variant-numeric:tabular-nums; }
.prompt-completed summary { cursor:pointer; font-size:var(--font-xs); font-weight:600; opacity:var(--opacity-muted); }
.prompt-tally { display:grid; gap:3px; padding-top:4px; font-size:var(--font-xs); font-variant-numeric:tabular-nums; }
.prompt-tally-row { display:flex; justify-content:space-between; gap:8px; opacity:var(--opacity-secondary); }
```
Replace with:
```
.prompt-chip-count { font-size:var(--font-xs); font-weight:600; opacity:var(--opacity-muted); font-variant-numeric:tabular-nums; }
```

A note in the receding comment:

Find:
```
/* Receding (mouse and pen only). No prompt running: the card rests as a thin bar on its right edge, dimmed to --opacity-rest.
```
Replace with:
```
/* Receding (mouse and pen only). No prompt running: the card rests as a thin bar on its right edge, dimmed to --opacity-rest.
   A running prompt with the Trace guide off never rests (updateRecedingPanels keeps it open, using the class trace-guide-on that renderPromptCard sets), so the rules for a running prompt below only apply while Trace is on.
```

The perspective panel's own styles go (they move to `css/hud.css`):

Find:
```
/* Perspective panel ------------------------------------------------------- */
/* Its own panel, fixed to the vertical middle of the right edge (outside the station, so the card above it does not move it), the same width as the card. Mode strip (Off, 1, 2, 3 with a stroke count each), Edit points and Randomize.
   Windows 820px high or less: one row, icon buttons (the text is in the tooltips). Windows 600px high or less: it rests as a bar even with the
   Interface setting off (perspectivePanelRests in js/app/13-render-and-strokes.js); change the two heights here and there together. */
.perspective-panel {
  --perspective-padding: 12px;
  --panel-open-width: min(244px, calc(100vw - 32px));
  width: var(--panel-open-width);
  box-sizing: border-box;
  position: fixed;
  top: 50%;
  right: 24px;
  transform: translateY(-50%);
  display: grid;
  padding: var(--perspective-padding);
  border: 1px solid var(--panel-border);
  border-radius: 10px;
  background: var(--panel-bg);
  box-shadow: var(--shadow-panel);
  pointer-events: auto;
  overflow: hidden;
}
.perspective-body { display: grid; gap: 6px; }
.perspective-modes { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; }
.perspective-mode-button { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; min-height: 38px; padding: 2px 0; }
.perspective-mode-label { font-size: var(--font-sm); line-height: 1.2; }
.perspective-mode-count { font-size: var(--font-xs); font-weight: 600; line-height: 1.2; font-variant-numeric: tabular-nums; opacity: var(--opacity-muted); }
.perspective-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; }
.perspective-action { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 4px 6px; white-space: nowrap; }
.perspective-action svg { display: block; flex: none; }
.perspective-action[aria-pressed="true"] { opacity: 1; background: var(--surface-2); }
@media (max-width: 720px) {
  .perspective-panel { --perspective-padding: 10px; --panel-open-width: min(240px, calc(100vw - 32px)); }
}
@media (max-height: 430px) {
  .perspective-panel { --panel-open-width: min(244px, calc(100vw - 32px)); }
}
@media (max-height: 820px) {
  .perspective-body { display: flex; align-items: stretch; gap: 4px; }
  .perspective-modes { flex: 1; min-width: 0; }
  .perspective-actions { display: flex; gap: 4px; }
  .perspective-action { min-width: 34px; padding: 4px 9px; }
  .perspective-action-text { display: none; }
}

/* Receding (mouse and pen only): the same as the prompt card with no prompt running, see the block above. */
@media (hover: hover) {
  .perspective-panel {
    padding-left: 0;
    padding-right: 0;
    justify-content: end;
    transition: opacity 0.4s var(--ease-out-quart), transform 0.3s var(--ease-out-quart), width 0.4s var(--ease-out-quart), background-color 0.4s var(--ease-out-quart), border-color 0.4s var(--ease-out-quart), box-shadow 0.4s var(--ease-out-quart), padding-top 0.4s var(--ease-out-quart), padding-bottom 0.4s var(--ease-out-quart) !important;
    border-image-slice: 0 1 0 0;
    border-image-width: 0 1px 0 0;
  }
  .perspective-panel > * { flex: none; width: calc(var(--panel-open-width) - 2 * var(--perspective-padding) - 2px); margin-right: var(--perspective-padding); transition: opacity 0.4s var(--ease-out-quart), visibility 0.4s var(--ease-out-quart); }
  .perspective-panel:not(.is-expanded) {
    width: 12px;
    border-color: transparent;
    --edge-line: var(--text-color);
    border-image-source: linear-gradient(to bottom, transparent 0, transparent 6px, var(--edge-line) 6px, var(--edge-line) calc(100% - 6px), transparent calc(100% - 6px));
    transition: opacity 0.4s var(--ease-out-quart), transform 0.3s var(--ease-out-quart), width 0.4s var(--ease-out-quart), background-color 0.4s var(--ease-out-quart), border-color 0.4s var(--ease-out-quart), box-shadow 0.4s var(--ease-out-quart), padding-top 0.4s var(--ease-out-quart), padding-bottom 0.4s var(--ease-out-quart), --edge-line 0.2s var(--ease-out-quart) 0.2s, border-image-source 0s var(--ease-out-quart) 0.2s allow-discrete !important;
  }
  body:not(.ui-hidden) .perspective-panel:not(.is-expanded) { opacity: var(--opacity-rest); }
  .perspective-panel:not(.is-expanded) > * { opacity: 0; visibility: hidden; }
}
```
Replace with:
```
/* The perspective guides section is the top of the bottom box; its rules are in css/hud.css. */
```

### 4.3 Box styles: `css/hud.css`

The box is as wide as the card:

Find:
```
  --panel-open-width: 188px;
```
Replace with:
```
  --panel-open-width: min(244px, calc(100vw - 32px));
```

The strip has two buttons and no line of its own (the hairline is under the perspective section):

Find:
```
  grid-template-columns: repeat(3, 1fr);
  gap: 3px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--panel-border);
  pointer-events: auto;
```
Replace with:
```
  grid-template-columns: repeat(2, 1fr);
  gap: 3px;
  pointer-events: auto;
```

The perspective section (moved from `css/prompt-card.css`, with no compact form):

Find:
```
.hud-group { display: grid; gap: 4px; }
```
Replace with:
```
.hud-group { display: grid; gap: 4px; }

/* Perspective guides section: the top of the bottom box, above the HUD, with a hairline under it. Its buttons are .prompt-mode-button and .prompt-secondary-button (css/prompt-card.css). */
.perspective-section { display: grid; padding-bottom: 8px; border-bottom: 1px solid var(--divider); pointer-events: auto; }
.perspective-body { display: grid; gap: 6px; }
.perspective-modes { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; }
.perspective-mode-button { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; min-height: 38px; padding: 2px 0; }
.perspective-mode-label { font-size: var(--font-sm); line-height: 1.2; }
.perspective-mode-count { font-size: var(--font-xs); font-weight: 600; line-height: 1.2; font-variant-numeric: tabular-nums; opacity: var(--opacity-muted); }
.perspective-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; }
.perspective-action { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 4px 6px; white-space: nowrap; }
.perspective-action svg { display: block; flex: none; }
.perspective-action[aria-pressed="true"] { opacity: 1; background: var(--surface-2); }
```

The receding comment names the whole box:

Find:
```
/* Receding (mouse and pen only): the HUD rests as a thin bar on its right edge, dimmed to --opacity-rest, and opens when the mouse is near.
```
Replace with:
```
/* Receding (mouse and pen only): the bottom box (the perspective section and the HUD, one frame) rests as one thin bar on its right edge, dimmed to --opacity-rest, and opens when the mouse is near.
   On a window 679px high or less it rests even with the Interface setting off (boxShortQuery in js/app/13-render-and-strokes.js).
```

### 4.4 The box draws above the card: `css/stats-modal.css`

Find:
```
  bottom: 24px;
  z-index: 110;
  display: flex;
```
Replace with:
```
  bottom: 24px;
  z-index: 113; /* above the prompt station (112), so an opened box draws over the card on a short window */
  display: flex;
```

### 4.5 Card script: `js/app/05-prompt-card.js`

`promptCardOpen` goes:

Find:
```
const recentPromptDescriptors = [];
let promptCardOpen = false;
```
Replace with:
```
const recentPromptDescriptors = [];
```

`setPromptCardOpen` goes:

Find:
```
function setPromptCardOpen(open) {
  const snap = promptSession.snapshot();
  const sessionRunning = snap.state === 'active' || snap.state === 'completing';
  if (sessionRunning && !open) open = true;
  promptCardOpen = !!open;
  const card = document.getElementById('prompt-card');
  const button = document.getElementById('utility-randomizer');
  if (card) card.hidden = !promptCardOpen;
  if (button) {
    button.classList.toggle('is-selected', promptCardOpen);
    button.setAttribute('aria-pressed', promptCardOpen ? 'true' : 'false');
  }
  if (promptCardOpen) renderPromptCard();
  return promptCardOpen;
}

function promptTitleText(target) {
```
Replace with:
```
function promptTitleText(target) {
```

The close mark goes from `renderPromptCard`:

Find:
```
  const active = document.getElementById('prompt-active');
  const close = document.getElementById('prompt-close');
```
Replace with:
```
  const active = document.getElementById('prompt-active');
```

Find:
```
  card.classList.toggle('has-active-prompt', !!active && !active.hidden);
  if (close) close.hidden = snap.state !== 'idle';
```
Replace with:
```
  card.classList.toggle('has-active-prompt', !!active && !active.hidden);
```

The tally list goes from the card (the history view draws it now):

Find:
```
  for(const category of Object.keys(counts)){const count=document.getElementById('prompt-count-'+category);if(count)count.textContent=String(counts[category]);}
  const tallyList=document.getElementById('prompt-tally');
  if(tallyList){tallyList.textContent='';for(const [label,value] of promptTallyRows(tally)){const row=document.createElement('div');row.className='prompt-tally-row';const name=document.createElement('span');name.textContent=label;const number=document.createElement('strong');number.textContent=String(value);row.appendChild(name);row.appendChild(number);tallyList.appendChild(row);}}
```
Replace with:
```
  for(const category of Object.keys(counts)){const count=document.getElementById('prompt-count-'+category);if(count)count.textContent=String(counts[category]);}
```

Trace state reaches the card:

Find:
```
  const prefs=practicePreferences?.snapshot();
```
Replace with:
```
  const prefs=practicePreferences?.snapshot();
  card.classList.toggle('trace-guide-on', !!(prefs && prefs.trace && prefs.trace.enabled));
```

The receding rules look again at once (the function is defined later, in `13-render-and-strokes.js`, so it is checked first):

Find:
```
  renderTraceReference(snap);
  renderPromptApproximation();
}
```
Replace with:
```
  renderTraceReference(snap);
  renderPromptApproximation();
  if (typeof updateRecedingPanels === 'function') updateRecedingPanels();
}
```

### 4.6 Lifecycle: `js/app/06-prompt-lifecycle.js`

Find:
```
  setPromptCardOpen(true);
  renderPromptCard();
  if (statsDrawerState.mode === 'history' && statsDrawerState.historyView === 'prompts') renderStatsDrawer();
```
Replace with:
```
  renderPromptCard();
  if (statsDrawerState.mode === 'history' && statsDrawerState.historyView === 'prompts') renderStatsDrawer();
```

Find:
```
  setPromptCardOpen(true);
  renderPromptCard();
  if (statsDrawerState.mode === 'history') renderStatsDrawer();
  return true;
```
Replace with:
```
  renderPromptCard();
  if (statsDrawerState.mode === 'history') renderStatsDrawer();
  return true;
```

Find:
```
    clearPromptCandidateEvidence();
    promptCardOpen = true;
  }
```
Replace with:
```
    clearPromptCandidateEvidence();
  }
```

The HUD Prompts button and the close mark have no handlers any more:

Find:
```
  document.getElementById('utility-randomizer')?.addEventListener('click', () => {
    const state = promptSession.snapshot().state;
    if (state === 'active' || state === 'completing') setPromptCardOpen(true);
    else setPromptCardOpen(!promptCardOpen);
  });
  document.getElementById('prompt-close')?.addEventListener('click', () => { if (promptSession.snapshot().state === 'idle') setPromptCardOpen(false); });
  document.getElementById('prompt-randomize')?.addEventListener('click', startRandomPrompt);
```
Replace with:
```
  document.getElementById('prompt-randomize')?.addEventListener('click', startRandomPrompt);
```

Find:
```
  setPromptCardOpen(promptCardOpen);
  renderPromptCard();
}
```
Replace with:
```
  renderPromptCard();
}
```

### 4.7 Resize: `js/app/18-autosave-export.js`

Find:
```
  if (promptCardOpen) renderPromptCard();
```
Replace with:
```
  renderPromptCard();
```

### 4.8 Receding panels: `js/app/13-render-and-strokes.js`

The panel list, the short-window query and the held-open set:

Find:
```
// The perspective panel (js/app/26-perspective-guides.js) sits under the prompt card. On a window 600px high or less it rests even with the
// Interface setting off (the same height as the media query in css/prompt-card.css).
const perspectivePanel = document.getElementById('perspective-panel');
const perspectiveTinyQuery = window.matchMedia('(max-height: 600px)');
const recedingPanels = [brushPanel, document.getElementById('download-btn'), document.getElementById('clear-btn'),
  document.getElementById('shape-hud'), promptCardPanel, perspectivePanel,
  document.getElementById('zoom-indicator'), document.getElementById('rotation-reset-btn')].filter(Boolean);
// A panel that was just shown stays open until the mouse has visited it or a stroke starts.
const heldOpenPanels = new Set();
```
Replace with:
```
// The bottom box (#shape-hud) holds the perspective section (js/app/26-perspective-guides.js) above the HUD. On a window 679px high or less
// it rests even with the Interface setting off, so it cannot cover the prompt card (the same height as in docs/DESIGN_LANGUAGE.md, section 9).
const shapeHudPanel = document.getElementById('shape-hud');
const perspectivePanel = document.getElementById('perspective-panel'); // a section of the box; js/app/26-perspective-guides.js reads it
const boxShortQuery = window.matchMedia('(max-height: 679px)');
const recedingPanels = [brushPanel, document.getElementById('download-btn'), document.getElementById('clear-btn'),
  shapeHudPanel, promptCardPanel,
  document.getElementById('zoom-indicator'), document.getElementById('rotation-reset-btn')].filter(Boolean);
```

The near zone of the box and the card:

Find:
```
  if (panel.id === 'shape-hud' || panel === promptCardPanel || panel === perspectivePanel) {
```
Replace with:
```
  if (panel === shapeHudPanel || panel === promptCardPanel) {
```

The rules for one panel:

Find:
```
    const perspectivePanelRests = panel === perspectivePanel && perspectiveTinyQuery.matches;
```
Replace with:
```
    const boxRests = panel === shapeHudPanel && boxShortQuery.matches;
    // A prompt that is running with the Trace guide off keeps its card fully open (renderPromptCard sets has-active-prompt and trace-guide-on).
    const cardStaysOpen = panel === promptCardPanel && panel.classList.contains('has-active-prompt') && !panel.classList.contains('trace-guide-on');
```

Find:
```
    if (!busy && !panel.hidden && recedingPointer && (recede || perspectivePanelRests || panel === brushPanel)) {
```
Replace with:
```
    if (!busy && !panel.hidden && recedingPointer && (recede || boxRests || panel === brushPanel)) {
```

Find:
```
    if (busy || near || panel.hidden) heldOpenPanels.delete(panel);
    panel.classList.toggle('is-expanded', !(recede || perspectivePanelRests) || dragging || near || heldOpenPanels.has(panel));
```
Replace with:
```
    panel.classList.toggle('is-expanded', !(recede || boxRests) || dragging || near || cardStaysOpen);
```

The card is always shown, so nothing has to hold it open when it appears:

Find:
```
if (promptCardPanel) {
  new MutationObserver(() => {
    if (promptCardPanel.hidden) heldOpenPanels.delete(promptCardPanel);
    else heldOpenPanels.add(promptCardPanel);
    updateRecedingPanels();
  }).observe(promptCardPanel, { attributes: true, attributeFilter: ['hidden'] });
}
window.addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') recedingPointer = { x:e.clientX, y:e.clientY }; updateRecedingPanels(); });
```
Replace with:
```
window.addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') recedingPointer = { x:e.clientX, y:e.clientY }; updateRecedingPanels(); });
```

Find:
```
perspectiveTinyQuery.addEventListener('change', updateRecedingPanels);
```
Replace with:
```
boxShortQuery.addEventListener('change', updateRecedingPanels);
```

### 4.9 Comment: `js/app/26-perspective-guides.js`

Find:
```
// The panel element (perspectivePanel) and its rest rule are in js/app/13-render-and-strokes.js.
```
Replace with:
```
// The panel is the top section of the bottom box (#shape-hud, index.html). The element (perspectivePanel) is looked up in js/app/13-render-and-strokes.js, which also decides when the whole box rests.
```

### 4.10 The Completed tally in History: `js/app/09-history-views.js`

Find:
```
  const forms = createStatsSection('3D forms', 'Completed');
```
Replace with:
```
  const byType = createStatsSection('Completed by type', 'All time');
  const typeGrid = createStatsElement('div','stats-overview-grid');
  for (const [label, value] of promptTallyRows(PromptStats.completedTally(promptStats.snapshot()))) appendCoverageRow(typeGrid, label, Number(value).toLocaleString());
  byType.appendChild(typeGrid); container.appendChild(byType);
  const forms = createStatsSection('3D forms', 'Completed');
```

### 4.11 Version: `config.js` (by hand)

Change `version: '0.14.0'` to `version: '0.15.0'`. Nothing else in the file. Do this after the script has run.

## 5. Apply the edits with the script

Line endings are CRLF in every file, and a multi-line Find typed into an editing tool misses in a CRLF file. So the edits are applied by a script that reads every Find and Replace with block of sections 4 and 8 from this plan, matches each Find against the file with its own line endings, and writes the file back with the same line endings. Section 4.11 (`config.js`) is done by hand.

Save the Python below outside the repo (for example in your scratchpad folder) as `apply_right_column_plan.py`. Run it twice: first `check`, then `apply`. Use forward slashes in the path.

```
python -I apply_right_column_plan.py check C:/Users/taifalbadri/Desktop/art-trainer
python -I apply_right_column_plan.py apply C:/Users/taifalbadri/Desktop/art-trainer
```

`check` prints one line per Find with a count of `1`, then `all finds match once`. If any count is not 1, or it raises an error, stop and report: do not guess and do not edit by hand. `apply` checks everything first and writes nothing unless every Find matches exactly once.

```python
import io, os, re, sys

sys.stdout.reconfigure(encoding='utf-8')
mode, root = sys.argv[1], sys.argv[2]
plan_path = root + '/docs/implementation-plans/ART_TRAINER_RIGHT_COLUMN_OVERHAUL_PLAN.md'
plan = io.open(plan_path, encoding='utf-8', newline='').read().replace('\r\n', '\n').split('\n')

def grab(i):
    while not plan[i].startswith('```'):
        i += 1
    j = i + 1
    buf = []
    while not plan[j].startswith('```'):
        buf.append(plan[j])
        j += 1
    return '\n'.join(buf), j + 1

pairs = []
cur = None
i = 0
while i < len(plan):
    line = plan[i]
    if line.startswith('## '):
        cur = None
    if line.startswith('### '):
        m = re.match(r'### (?:4|8)\.\d+ .*?`([^`]+)`', line)
        cur = m.group(1) if m else None
    if cur and line.rstrip() == 'Find:':
        find, i = grab(i)
        while plan[i].rstrip() != 'Replace with:':
            i += 1
        repl, i = grab(i)
        pairs.append((cur, find, repl))
        continue
    i += 1

by_file = {}
for path, find, repl in pairs:
    by_file.setdefault(path, []).append((find, repl))

out = {}
for path, items in by_file.items():
    raw = io.open(root + '/' + path, encoding='utf-8', newline='').read()
    crlf = '\r\n' in raw
    if crlf:
        assert raw.count('\r\n') == raw.count('\n'), path + ': mixed line endings'
    else:
        assert '\r' not in raw, path + ': stray carriage return'
    text = raw.replace('\r\n', '\n')
    for find, repl in items:
        n = text.count(find)
        print(path, n, find[:50].replace('\n', ' | '))
        assert n == 1, 'expected exactly one match'
        text = text.replace(find, repl)
    out[path] = text.replace('\n', '\r\n') if crlf else text

print('all finds match once' if mode == 'check' else 'writing')
if mode == 'apply':
    for path, text in out.items():
        io.open(root + '/' + path, 'w', encoding='utf-8', newline='').write(text)
        print('wrote', path)
```

After `apply`:

- Edit `config.js` by hand (section 4.11).
- Run `node --check` on `js/app/05-prompt-card.js`, `js/app/06-prompt-lifecycle.js`, `js/app/09-history-views.js`, `js/app/13-render-and-strokes.js`, `js/app/18-autosave-export.js` and `js/app/26-perspective-guides.js`: all must print nothing.
- Search the repo for `promptCardOpen`, `setPromptCardOpen`, `utility-randomizer`, `prompt-close`, `prompt-tally`, `perspectiveTinyQuery` and `heldOpenPanels`: there must be no match in `index.html`, `css/` or `js/` (plans and docs under `docs/` may name them).
- `git diff --stat` should list only the files in section 3 as changed (plus the files that were already modified before this task).

## 6. Do not

- Do not commit.
- Do not add a colour, radius, font, opacity, shadow or easing value. Every value used is an existing variable (`--divider`, `--panel-border`, `--surface-2`, `--opacity-muted`, `--font-sm`, `--font-xs`) or a layout number already used by the card and the old panel.
- Do not add a score, goal, threshold, streak or any feedback. The perspective counts and the Completed by type rows are plain numbers.
- Do not change storage, backups, validators, stored fields, the perspective points or the counts.
- Do not remove or rename `#perspective-panel`, `#perspective-edit`, `#perspective-randomize`, the `.perspective-mode-button` buttons or the `perspectivePanel` constant: `js/app/26-perspective-guides.js` uses them.
- Do not use `backdrop-filter`, ES modules, `fetch` or any network call.
- Do not change the stats overhaul (the rail, the other History views), the prompt generator, recognition or any statistic.
- Do not edit any file not listed in section 3.

## 7. Hand tests

Test at about 1280 x 800 first. For the receding tests turn "Panels thin out when the mouse is away" off and on.

- **Layout.** The top right has only the prompt card: title PROMPTS, nine chips with their counts, Start practice. No close mark, no Completed section. The middle of the right edge is empty. The bottom right is one box with one border and one shadow, 244px wide like the card: the perspective section (Off, 1, 2, 3 with a count under each, Edit points, Randomize), a hairline, then the strip with two buttons (Stats, Settings), the three shape tiles, and the Strokes, Distance and Corners rows. There is no Prompts button.
- **Perspective inside the box.** Off, 1, 2 and 3 switch the guides as before, the counts show under the buttons, Edit points (and `G`) shows the handles, Randomize works, the tooltips name the key. Reload: the mode and counts are back.
- **HUD.** Strokes opens Line directions, Corners opens Corner angles, Stats opens History, Settings opens Settings, and the buttons show as selected while their view is open. Escape or a press outside closes them.
- **Window heights.** With the Interface setting off, at 800, 700 and 680px high the card and the box do not overlap, with the card idle and with a prompt running. At 679px high or less the box becomes a thin bar on the right edge, dimmed, even with the setting off, and opens when the pointer is within about 48px of it (it draws above the card if they touch); moving away closes it. At 560px and 480px the same. The box grows again when the window is made taller than 679px.
- **Card, Trace off.** Start a prompt with Trace off and the Interface setting on: move the mouse away and the card stays fully open (frame, title, buttons and preview). Stop the prompt: with the mouse away the idle card becomes a thin bar again, and opens when the mouse is near.
- **Card, Trace on.** Start a prompt, press Trace, move away: the frame, title and buttons fade out and the preview glides up, as before. Move near: they come back. Press Trace off while the card is closed up (move near, press it, move away): the card stays open. Press Trace on again: it closes up without moving the mouse. Settings → Tracing → Enable tracing by default keeps working.
- **Prompt flow.** Start practice, complete a prompt (the preview slides out and the next slides in), Skip, Stop, Next (`N`) and Stop (`B`) keys all work. Reload while a prompt is running: the card is shown with the prompt. Resize the window while a prompt is running: nothing breaks.
- **Interface setting off.** Every panel is full size and full strength, including the card with a running prompt and the box above 679px high.
- **Completed tally.** Open Stats → History → Prompts: a card Completed by type (summary All time) lists Line, Corner, Triangle, Rectangle, Circle, Arch, Spiral, Figure-8, Parallel lines, Relationship, Composition, 3D form and Total, between Shown per day and 3D forms. The numbers match the chip counts (Mixed equals Total). Switch the range 7D, 30D, All: this card does not change. Keep the modal open, complete a prompt: the numbers go up. The other History views are unchanged.
- **F12.** Hides the card and the box together; F12 again brings them back. The trace guide stays.
- **Touch-only screens** (if you have one): nothing recedes, as before; on a window 679px high or less the box and the card overlap. That is the known limit, not a bug.
- **Narrow window** (about 400px wide): the card and the box fit, with no horizontal scroll.
- No error in the console.

## 8. Documentation edits

Applied by the same script. The docs never write the version number.

### 8.1 Design language: `docs/DESIGN_LANGUAGE.md`

Find:
```
cards and the HUD: prompt card, perspective panel, HUD, rotation reset
```
Replace with:
```
cards and the bottom box: prompt card, bottom box (perspective guides and HUD), rotation reset
```

Find:
```
so all panels sit at full size and full strength.
```
Replace with:
```
so all panels sit at full size and full strength. One exception: on a window 679px high or less the bottom box rests even while the setting is off (it opens on pointer proximity), so it cannot cover the prompt card (`boxShortQuery` in `js/app/13-render-and-strokes.js`).
```

Find:
```
| HUD | a 12px bar on the right edge
```
Replace with:
```
| Bottom box (the perspective section above the HUD section, one frame) | one 12px bar on the right edge for the whole box
```

Find:
```
| Prompt card, prompt running | only the preview, not dimmed;
```
Replace with:
```
| Prompt card, prompt running with Trace off | does not recede: it stays fully open and at full strength |
| Prompt card, prompt running with Trace on | only the preview, not dimmed;
```

Find:
```
| Perspective panel | the same as the prompt card with no prompt running: a 12px bar on the right edge at the vertical middle, with the same line, dim and 400ms. On a window 600px high or less it rests even while the Interface setting is off |
| Rule line, storage warning, notes box | do not recede |
```
Replace with:
```
| Rule line, storage warning, notes box | do not recede |
```

Find:
```
- A panel that was just shown (the prompt card) stays open until the pointer has visited it or a stroke starts.
- Touch-only screens do not recede: every rest rule is inside `@media (hover: hover)`.
```
Replace with:
```
- Touch-only screens do not recede: every rest rule is inside `@media (hover: hover)`.
```

### 8.2 Overview: `docs/PROJECT_OVERVIEW.md`

The screen map:

Find:
```
|                                                 |  Completed     | |
|                                                 +----------------+ |
| +---------+                                                        |
| | brush   |                                     +----------------+ |
| | size    |                                     |  counts        | |
| +---------+                                     |  utility strip | |
| [reset rotation]                                |  M Shortcuts   | |
| (only when turned)                              +----------------+ |
```
Replace with:
```
|                                                 +----------------+ |
|                                                                    |
| +---------+                                     +----------------+ |
| | brush   |                                     |  perspective   | |
| | size    |                                     |  counts        | |
| +---------+                                     |  utility strip | |
| [reset rotation]                                +----------------+ |
| (only when turned)                                                 |
```

The top right and bottom right descriptions:

Find:
```
It holds the category chips, **Start practice**, the **Completed** details, and the active prompt with its buttons. When the mouse is away the card rests as a thin bar on its right edge (when Settings → Interface → Panels thin out is on); while a prompt is running, only its preview stays. In the vertical middle of the right edge sits the **perspective panel** (`#perspective-panel`, see Perspective guides in section 3).
```
Replace with:
```
The card is always shown (it has no close button). It holds the category chips and **Start practice**, or, while a prompt runs, the active prompt with its buttons. When the mouse is away the card rests as a thin bar on its right edge (when Settings → Interface → Panels thin out is on); while a prompt is running with Trace on, only its preview stays, and with Trace off the card does not rest at all.
```

Find:
```
the **HUD** (`#shape-hud`) with the shape counts
```
Replace with:
```
the **bottom box** (`#shape-hud`, one frame with two sections: the perspective section on top, `#perspective-panel`, see Perspective guides in section 3, and the HUD section below it) with the shape counts
```

Find:
```
The utility buttons are Prompts, **Stats**
```
Replace with:
```
The utility buttons are **Stats**
```

Find:
```
When the mouse is away, the HUD rests as a thin bar on its right edge (when Settings → Interface → Panels thin out is on).
```
Replace with:
```
When the mouse is away, the whole box rests as one thin bar on its right edge (when Settings → Interface → Panels thin out is on); on a window 679 px high or less it rests even with that setting off, so it cannot cover the prompt card, and it opens when the mouse comes near.
```

Receding panels:

Find:
```
Save, Clear, the HUD and the prompt card (when no prompt is running) rest as thin bars
```
Replace with:
```
Save, Clear, the bottom box and the prompt card (when no prompt is running) rest as thin bars
```

Find:
```
While a prompt is running, the card's frame, title and buttons fade out and the preview glides up to the top of the card area; the preview itself is not dimmed.
```
Replace with:
```
While a prompt is running with Trace on, the card's frame, title and buttons fade out and the preview glides up to the top of the card area; the preview itself is not dimmed. With Trace off the card stays fully open.
```

Find:
```
The prompt card stays open after it is opened, until the mouse has visited it or a stroke starts. 
```
Replace with:
```
```

The prompt card:

Find:
```
that is its title when no prompt is running and the tooltip of its HUD button.
```
Replace with:
```
that is its title when no prompt is running. The card is always shown: it has no close button, and the HUD has no Prompts button.
```

Find:
```
- **Completed** (`#prompt-completed`) is a collapsed details section. It lists **Line, Corner, Triangle, Rectangle, Circle, Arch, Spiral, Figure-8, Parallel lines, Relationship, Composition, 3D form, Total**. No `Completed - <Category> <n>` text is shown after a completion any more; the preview slides out and the next one slides in (see Hand-over on completion below). The tally itself is unchanged.
```
Replace with:
```
- **Completed tally.** The card no longer lists completed counts. The tally (**Line, Corner, Triangle, Rectangle, Circle, Arch, Spiral, Figure-8, Parallel lines, Relationship, Composition, 3D form, Total**) is in the stats modal, History → Prompts, as the card **Completed by type** (all time, it ignores the range strip). The chips still show their own counts. The tally itself is unchanged (`promptTallyRows`, `js/app/05-prompt-card.js`; drawn by `renderHistoryPrompts`, `js/app/09-history-views.js`).
```

Perspective guides:

Find:
```
the panel in `index.html` (fixed to the vertical middle of the right edge), styles at the end of `css/prompt-card.css`
```
Replace with:
```
the section at the top of the bottom box in `index.html` (`#perspective-panel`, inside `#shape-hud`), styles in `css/hud.css`
```

Find:
```
- **The panel** recedes like the prompt card. Windows 820px high or less show it compact (one row, icon buttons, tooltips with the key); windows 600px high or less always rest it as a bar (`perspectivePanelRests` in `js/app/13-render-and-strokes.js`).
```
Replace with:
```
- **The section** is the top part of the bottom box (`#shape-hud`), above the HUD section, with a hairline between them. It has one layout at every window height (no compact form), and it recedes with the box as one bar; on windows 679px high or less the box always rests as a bar (`boxShortQuery` in `js/app/13-render-and-strokes.js`).
```

Stylesheet table:

Find:
```
the HUD: shape and practice rows, counts
```
Replace with:
```
the bottom box: the perspective section, the HUD shape and practice rows, counts
```

Find:
```
chips, completed list, reference frame and buttons
```
Replace with:
```
chips, reference frame and buttons
```

Hand-test map:

Find:
```
the Completed rows and Total, and Mixed
```
Replace with:
```
the Completed by type rows in Stats → History → Prompts (and Total), and Mixed
```

Find:
```
| Receding panels (
```
Replace with:
```
| Bottom box and prompt card (`index.html`, `css/hud.css`, `css/prompt-card.css`, `05-prompt-card.js`, `06-prompt-lifecycle.js`, `13-render-and-strokes.js`) | the top right has only the prompt card (no close mark, no Completed section); the bottom right is one box with one frame: the perspective section, a hairline, then Stats and Settings (no Prompts button), the shape tiles and the Strokes, Distance and Corners rows; the middle of the right edge is empty; the box and the card are both 244px wide; at 680px high and more they never overlap; at 679px high or less the box rests as a thin bar even with Panels thin out off and opens near the pointer, drawing above the card; a running prompt with Trace off never recedes (also with Panels thin out on), with Trace on it recedes as before, and pressing Trace changes that at once without moving the mouse; Stats → History → Prompts shows the Completed by type card and it goes up while open; F12 hides card and box together; no error in the console. |
| Receding panels (
```

Find:
```
open the prompt card from the HUD and it stays open until the mouse has visited it or a stroke starts;
```
Replace with:
```
the prompt card is always shown (no close mark, no Prompts button in the HUD) and with the mouse away it rests as a thin bar when idle;
```

Find:
```
start a prompt and move away: the title, buttons and card frame fade out while the preview glides up to the top of the card area and is not dimmed; move near and it glides back down as the frame and buttons fade in;
```
Replace with:
```
start a prompt with Trace off and move away: the card stays fully open; turn Trace on and move away: the title, buttons and card frame fade out while the preview glides up to the top of the card area and is not dimmed; move near and it glides back down as the frame and buttons fade in;
```

Find:
```
complete a prompt with tracing off: no "Completed" text;
```
Replace with:
```
complete a prompt with tracing off (the card has no Completed text);
```

Find:
```
the HUD strip shows three buttons (Prompts, Stats, Settings);
```
Replace with:
```
the strip in the bottom box shows two buttons (Stats, Settings);
```

Find:
```
the Overview, Shapes, Coverage and Prompts subviews; a count after drawing a shape.
```
Replace with:
```
the Overview, Shapes, Coverage and Prompts subviews (Prompts has a Completed by type card with the all-time tally, which goes up after a completed prompt while the view is open); a count after drawing a shape.
```

Find:
```
the panel in `index.html`, `css/prompt-card.css`, `view-zoom.js`
```
Replace with:
```
the section in `index.html`, `css/hud.css`, `view-zoom.js`
```

Find:
```
the panel recedes like the prompt card, is one row at 780px high and a bar at 560px high;
```
Replace with:
```
the section is the top of the bottom box (see the Bottom box row), one layout at every height;
```

Known limits:

Find:
```
- **Receding panels need a mouse or pen.**
```
Replace with:
```
- **The bottom box on short touch screens.** A touch-only screen never recedes, so on a window 679px high or less the full bottom box overlaps the prompt card there. On a window about 400px high or less the box can also be taller than the window (the old HUD had the same limit).
- **Receding panels need a mouse or pen.**
```
