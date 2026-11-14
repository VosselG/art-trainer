# Art Trainer — Receding panels plan

Plan 2 of 3 in the "design it better" round.
Follows `ART_TRAINER_LIGHT_AND_TYPE_SCALE_PLAN.md`, which must be done first (this plan uses variables it adds). Builds on `ART_TRAINER_BRUSH_PANEL_PROXIMITY_PLAN.md` and `ART_TRAINER_BRUSH_PANEL_KNOB_AND_DIM_PLAN.md`.

## Why (user)

"Let's make it so every panel gets out of the way with the same kind of functionality of 'if cursor is near it, it expands' kinda deal."

Answers given: the rest form is a **thin bar + dim** (like the brush panel); while a prompt is running, the **preview stays**.

Today only the brush panel does this. This plan gives every floating panel the same behaviour, driven by one routine. No new feature, no new setting.

## Facts (verified 2026-11-13)

Check these before starting. If one is not true, stop and report.

1. **The scale plan is done.** `:root` in `css/base-and-toolbar.css` has `--panel-bg-solid`, `--surface-3` and `--opacity-rest`, and `docs/DESIGN_LANGUAGE.md` has a section `## 8. Exceptions`. If any is missing, stop: the scale plan has not been applied.
2. `js/app/13-render-and-strokes.js` has a block that starts with the comment `// Brush panel: thin when the mouse is away, full width when it is near (or while dragging it).` and ends with the line `updateBrushPanelProximity();` (22 lines, about lines 584–605). The next code line after it is `inputSurface.addEventListener('contextmenu', e => e.preventDefault());`.
3. The names `BRUSH_PANEL_NEAR_CSS_PX`, `brushPanel`, `brushPanelDragging`, `brushPanelPointer` and `updateBrushPanelProximity` are used only inside that block (searched all of `js/`).
4. `isDrawing` and `isPanning` are globals (`js/app/01-state.js`). Glide mode sets `isPanning` too (`js/app/14-glide-and-pan.js`). `customCursor` and `brushSizeInput` are globals used by the block today.
5. `js/app/16-input-pointer.js` ends a stroke in a `window` `pointerup` listener. That file loads after file 13, so its listener runs after file 13's.
6. `css/base-and-toolbar.css`: `.ui-element { transition: opacity 0.3s …, transform 0.3s … !important; }`. Save, Clear, the brush panel, the HUD, the zoom readout, the rotation reset and the prompt card all have the class `ui-element`. Because of the `!important`, the `transition` lines inside `.top-left-save` and `.top-left-clear` have no effect today.
7. `index.html`: inside `#stats-cluster`, `#stats-drawer` comes before `#shape-hud` and both are direct children. The drawer has the `hidden` attribute while it is closed.
8. `index.html`: `#prompt-card` has three direct children: `.prompt-card-header`, `#prompt-idle`, `#prompt-active`. Inside `#prompt-active` are `.prompt-reference-frame` and `.prompt-actions`.
9. `js/app/05-prompt-card.js`, `renderPromptCard()`: the line `if (active) active.hidden = !(snap.state === 'active' || acknowledging);` exists, and `card` and `active` are the local names for `#prompt-card` and `#prompt-active`.
10. `setPromptCardOpen` shows and hides the card with `card.hidden`.
11. `css/hud.css` has, inside `@media (hover: hover)`, the two brush-panel rest rules (`.toolbar:not(.is-expanded) .size-display` and `body:not(.ui-hidden) .toolbar:not(.is-expanded)`).

## Design

**One rule for every panel.** A panel is open when the pointer is within 48 px of it and no stroke or pan is in progress. Otherwise it is at rest. One routine, `updateRecedingPanels`, sets the class `is-expanded` on each panel that should be open; the CSS does the rest. This is mouse and pen only (`@media (hover: hover)`): touch-only screens look as they do today.

| Panel | At rest | Opens |
|---|---|---|
| Save, Clear | a 12 px bar on the left edge; icon hidden | mouse near |
| Brush panel | as today: 12 px wide, number hidden, dimmed | mouse near, or while its slider is dragged |
| HUD | a 12 px bar on the right edge; content hidden | mouse near; also stays open while the stats drawer is open |
| Prompt card, no prompt running | a 12 px bar on the right edge; content hidden | mouse near; also stays open after it is opened, until the mouse has visited it or a stroke starts |
| Prompt card, prompt running | only the preview; the frame, title and buttons are hidden | mouse near |
| Zoom readout, rotation reset | dimmed to `--opacity-rest` (too small to become a bar) | mouse near |
| Rule line, stats drawer, storage warning | do not recede | — |

**How the bar is made.** The new panels do not change their width. They are cut to a bar with `clip-path: inset(...)`. The panel keeps its real size and place, so nothing reflows, and `getBoundingClientRect()` still gives the open size for the "near" test. The brush panel keeps its own mechanism (a real width change).

**The bar's tone.** A dark panel dimmed to 25% is invisible on a black canvas, so a resting bar is filled with one new variable, `--rest-bar` (white at 14%), and loses its border. It is a quiet grey bar. The brush panel is the exception: its bar keeps the white fill that shows the size.

**Hidden content cannot be clicked.** Hidden content gets `visibility: hidden`, and the resting Save and Clear bars get `pointer-events: none`. So a control that is not shown can never be pressed.

**Two small changes to the brush panel**, so all panels follow the same rule:

- Today the brush panel opens when a stroke passes over it. After this plan it stays thin during any stroke or pan.
- Today the cursor ring disappears when a stroke passes over the thin brush panel. After this plan the ring stays visible during a stroke.

## Changes

### 1. `css/base-and-toolbar.css`

**1a.** In `:root`, add one line directly after the `--surface-3` line:

```css
  --rest-bar: rgba(255, 255, 255, 0.14);
```

**1b.** At the end of the file (after the `.top-left-clear:active { … }` rule), add:

```css
/* Receding (mouse and pen only): Save and Clear rest as thin bars on their left edge and open when the mouse is near.
   The class is-expanded is set by updateRecedingPanels() in js/app/13-render-and-strokes.js.
   Both inset() shapes are written in full so they can animate into each other; do not shorten them. */
@media (hover: hover) {
  .top-left-save, .top-left-clear {
    clip-path: inset(-48px -48px -48px -48px round 0px);
    transition: opacity 0.3s var(--ease-out-quart), transform 0.3s var(--ease-out-quart), clip-path 0.2s var(--ease-out-quart), border-radius 0.2s var(--ease-out-quart), background-color 0.2s var(--ease-out-quart), border-color 0.2s var(--ease-out-quart), color 0.2s var(--ease-out-quart) !important;
  }
  .top-left-save svg, .top-left-clear svg { transition: opacity 0.2s var(--ease-out-quart); }
  .top-left-save:not(.is-expanded), .top-left-clear:not(.is-expanded) {
    clip-path: inset(0px calc(100% - 12px) 0px 0px round 6px);
    border-radius: 6px;
    background-color: var(--rest-bar);
    border-color: transparent;
    pointer-events: none;
  }
  .top-left-save:not(.is-expanded) svg, .top-left-clear:not(.is-expanded) svg { opacity: 0; }
}
```

Do not change the existing `.top-left-save` and `.top-left-clear` rules.

### 2. `css/hud.css`

Add this block directly before the comment `/* F12: hide the interface. …` (so it sits after the `.rotation-reset-btn:active` rule):

```css
/* Receding (mouse and pen only): the HUD rests as a thin bar on its right edge and opens when the mouse is near.
   It stays open while the stats drawer is open (the drawer comes before the HUD inside #stats-cluster).
   The zoom readout and the rotation reset are too small to become a bar, so they only dim.
   The class is-expanded is set by updateRecedingPanels() in js/app/13-render-and-strokes.js.
   Both inset() shapes are written in full so they can animate into each other; do not shorten them. */
@media (hover: hover) {
  .shape-hud {
    clip-path: inset(-48px -48px -48px -48px round 0px);
    transition: opacity 0.3s var(--ease-out-quart), transform 0.3s var(--ease-out-quart), clip-path 0.2s var(--ease-out-quart), border-radius 0.2s var(--ease-out-quart), background-color 0.2s var(--ease-out-quart), border-color 0.2s var(--ease-out-quart) !important;
  }
  .shape-hud > * { transition: opacity 0.2s var(--ease-out-quart), visibility 0.2s var(--ease-out-quart); }
  .stats-drawer[hidden] ~ .shape-hud:not(.is-expanded) {
    clip-path: inset(0px 0px 0px calc(100% - 12px) round 6px);
    border-radius: 6px;
    background-color: var(--rest-bar);
    border-color: transparent;
  }
  .stats-drawer[hidden] ~ .shape-hud:not(.is-expanded) > * { opacity: 0; visibility: hidden; }
  body:not(.ui-hidden) .zoom-indicator:not(.is-expanded),
  body:not(.ui-hidden) .rotation-reset-btn:not(.is-expanded) { opacity: var(--opacity-rest); }
}
```

Do not change the existing brush-panel `@media (hover: hover)` block or the F12 block.

### 3. `css/prompt-card.css`

Add at the end of the file:

```css
/* Receding (mouse and pen only). No prompt running: the card rests as a thin bar on its right edge.
   Prompt running (has-active-prompt, set in renderPromptCard): only the preview stays; the frame, title and buttons
   come back when the mouse is near. The class is-expanded is set by updateRecedingPanels() in js/app/13-render-and-strokes.js.
   Both inset() shapes are written in full so they can animate into each other; do not shorten them. */
@media (hover: hover) {
  .prompt-card {
    clip-path: inset(-48px -48px -48px -48px round 0px);
    transition: opacity 0.3s var(--ease-out-quart), transform 0.3s var(--ease-out-quart), clip-path 0.2s var(--ease-out-quart), border-radius 0.2s var(--ease-out-quart), background-color 0.2s var(--ease-out-quart), border-color 0.2s var(--ease-out-quart), box-shadow 0.2s var(--ease-out-quart) !important;
  }
  .prompt-card > *, .prompt-actions { transition: opacity 0.2s var(--ease-out-quart), visibility 0.2s var(--ease-out-quart); }
  .prompt-reference { transition: background-color 0.2s var(--ease-out-quart); }

  .prompt-card:not(.has-active-prompt):not(.is-expanded) {
    clip-path: inset(0px 0px 0px calc(100% - 12px) round 6px);
    border-radius: 6px;
    background-color: var(--rest-bar);
    border-color: transparent;
    overflow-y: hidden;
  }
  .prompt-card:not(.has-active-prompt):not(.is-expanded) > * { opacity: 0; visibility: hidden; }

  .prompt-card.has-active-prompt:not(.is-expanded) { background-color: transparent; border-color: transparent; box-shadow: none; }
  .prompt-card.has-active-prompt:not(.is-expanded) .prompt-card-header,
  .prompt-card.has-active-prompt:not(.is-expanded) .prompt-actions { opacity: 0; visibility: hidden; }
  .prompt-card.has-active-prompt:not(.is-expanded) .prompt-reference { background-color: var(--panel-bg-solid); }
}
```

Do not change the `.prompt-reference-frame` rules (the hand-over on completion).

### 4. `js/app/05-prompt-card.js`

In `renderPromptCard()`, directly after the line

```js
  if (active) active.hidden = !(snap.state === 'active' || acknowledging);
```

add one line:

```js
  card.classList.toggle('has-active-prompt', !!active && !active.hidden);
```

Nothing else changes in this file.

### 5. `js/app/13-render-and-strokes.js`

Replace the whole brush-panel block (Fact 2: from the comment `// Brush panel: thin when the mouse is away, …` down to and including the line `updateBrushPanelProximity();`) with:

```js
// Receding panels: a panel rests thin or dimmed while the mouse is away and opens when the mouse is near it.
// Nothing opens during a stroke or a pan. The look of each panel at rest is in the CSS (search for "Receding");
// the rules are written down in docs/DESIGN_LANGUAGE.md, "Panels at rest".
const PANEL_NEAR_CSS_PX = 48;
const brushPanel = document.querySelector('.toolbar');
const promptCardPanel = document.getElementById('prompt-card');
const recedingPanels = [brushPanel, document.getElementById('download-btn'), document.getElementById('clear-btn'),
  document.getElementById('shape-hud'), promptCardPanel,
  document.getElementById('zoom-indicator'), document.getElementById('rotation-reset-btn')].filter(Boolean);
// A panel that was just shown stays open until the mouse has visited it or a stroke starts.
const heldOpenPanels = new Set();
let brushPanelDragging = false, recedingPointer = null;
function panelOpenRect(panel) {
  const rect = panel.getBoundingClientRect();
  // The brush panel changes its real width, so its open width comes from its CSS variable. The others keep their full box at rest.
  const right = panel === brushPanel
    ? rect.left + (parseFloat(getComputedStyle(panel).getPropertyValue('--brush-panel-width')) || 48)
    : rect.right;
  return { left: rect.left, top: rect.top, right, bottom: rect.bottom };
}
function pointerWithin(rect, margin) {
  const p = recedingPointer;
  return !!p && p.x >= rect.left - margin && p.x <= rect.right + margin && p.y >= rect.top - margin && p.y <= rect.bottom + margin;
}
function updateRecedingPanels() {
  const busy = isDrawing || isPanning;
  for (const panel of recedingPanels) {
    const dragging = panel === brushPanel && brushPanelDragging;
    let near = false, inside = false;
    if (!busy && !panel.hidden && recedingPointer) {
      const rect = panelOpenRect(panel);
      near = pointerWithin(rect, PANEL_NEAR_CSS_PX);
      inside = near && pointerWithin(rect, 0);
    }
    if (busy || near || panel.hidden) heldOpenPanels.delete(panel);
    panel.classList.toggle('is-expanded', dragging || near || heldOpenPanels.has(panel));
    if (panel === brushPanel) customCursor?.classList.toggle('is-over-brush-panel', dragging || inside);
  }
}
if (promptCardPanel) {
  new MutationObserver(() => {
    if (promptCardPanel.hidden) heldOpenPanels.delete(promptCardPanel);
    else heldOpenPanels.add(promptCardPanel);
    updateRecedingPanels();
  }).observe(promptCardPanel, { attributes: true, attributeFilter: ['hidden'] });
}
window.addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') recedingPointer = { x:e.clientX, y:e.clientY }; updateRecedingPanels(); });
document.documentElement.addEventListener('mouseleave', () => { recedingPointer = null; updateRecedingPanels(); });
brushSizeInput.addEventListener('pointerdown', () => { brushPanelDragging = true; updateRecedingPanels(); });
// A stroke or a pan starts and ends without the mouse moving, so look again once the other handlers have run.
window.addEventListener('pointerdown', () => { setTimeout(updateRecedingPanels, 0); });
window.addEventListener('pointerup', () => { brushPanelDragging = false; setTimeout(updateRecedingPanels, 0); });
window.addEventListener('pointercancel', () => { brushPanelDragging = false; setTimeout(updateRecedingPanels, 0); });
updateRecedingPanels();
```

Notes for the implementer (do not "fix" these):

- `setTimeout(…, 0)` is on purpose: the stroke is ended by a `window` listener in a later file (Fact 5), so `isDrawing` is still `true` when this listener runs.
- While a stroke or pan is in progress, no rectangle is measured.
- The `MutationObserver` fires only when the card's `hidden` attribute really changes, so a new prompt does not re-open a card that is already shown.

### 6. `docs/DESIGN_LANGUAGE.md`

Three edits. Report each one.

**6a.** In section 2 (Colours), add this table row directly after the `--surface-3` row:

```markdown
| `--rest-bar` | `rgba(255, 255, 255, 0.14)` | fill of a panel's 12px bar at rest (section 9) |
```

**6b.** In section 3 (Text), replace the sentence

`` `--opacity-rest` (`0.25`) is the strength of a panel at rest (the brush panel when the mouse is away). ``

with

`` `--opacity-rest` (`0.25`) is the strength of a dimmed panel at rest: the brush panel, the zoom readout and the rotation reset when the mouse is away (section 9). ``

**6c.** Add this section at the end of the file:

```markdown
## 9. Panels at rest

On a screen with a mouse or pen, a panel gets out of the way while the pointer is away and opens when the pointer comes within 48px of it. One routine does this for every panel (`updateRecedingPanels` in `js/app/13-render-and-strokes.js`): it sets the class `is-expanded` on a panel that should be open. Nothing opens during a stroke or a pan.

| Panel | At rest |
|---|---|
| Save, Clear | a 12px bar on the left edge, filled with `--rest-bar`; the icon is hidden |
| HUD | a 12px bar on the right edge, filled with `--rest-bar`; the content is hidden. It stays open while the stats drawer is open |
| Prompt card, no prompt running | a 12px bar on the right edge, filled with `--rest-bar`; the content is hidden |
| Prompt card, prompt running | only the preview; the frame, title and buttons are hidden |
| Brush panel | 12px wide and dimmed to `--opacity-rest`; its white fill still shows the size |
| Zoom readout, rotation reset | dimmed to `--opacity-rest` |
| Rule line, stats drawer, storage warning | do not recede |

- A bar is cut with `clip-path` (the panel keeps its size and place), has 6px corners and no border. The brush panel is the one panel that changes its real width.
- Opening and closing take 200ms. Fading to and from `--opacity-rest` takes 300ms.
- Content that is hidden cannot be clicked.
- A panel that was just shown (the prompt card) stays open until the pointer has visited it or a stroke starts.
- Touch-only screens do not recede: every rest rule is inside `@media (hover: hover)`.
- A new floating panel joins in: add it to `recedingPanels` and give it a rest rule inside `@media (hover: hover)`.
```

### 7. `docs/PROJECT_OVERVIEW.md`

Nine edits. Report each one. Each "find" text is in the file once.

**7a.** Section 2, the **Top left** bullet. After the sentence `Both are \`.ui-element\`.` add:

` When the mouse is away each rests as a thin bar on its left edge, and opens when the mouse is near (see Receding panels in section 3).`

**7b.** Section 2, the **Left middle** bullet. Replace

`It does not open by itself while drawing or panning, and it stays full width on touch-only screens.`

with

`It never opens during a stroke or a pan, even when the stroke passes over it, and it stays full width on touch-only screens.`

**7c.** Section 2, the **Top right** bullet. After the sentence that ends `and the active prompt with its buttons.` add:

` When the mouse is away the card rests as a thin bar on its right edge; while a prompt is running, only its preview stays.`

**7d.** Section 2, the **Bottom right** bullet. After the sentence that ends `` inside `#stats-cluster`. `` add:

` When the mouse is away and the drawer is closed, the HUD rests as a thin bar on its right edge.`

**7e.** Section 2, the **Bottom left** bullet. After the sentence that ends `shown only while the canvas is turned.` add:

` Both are dimmed while the mouse is away.`

**7f.** Section 3, under `### Interface`. Directly after the bullet `- **F12** hides or shows the interface (\`js/app/17-view-controls.js\`).` add this bullet:

```markdown
- **Receding panels:** on a screen with a mouse or pen, the panels get out of the way while the mouse is away and open when it comes within about 48 px (`updateRecedingPanels`, `js/app/13-render-and-strokes.js`). Save, Clear, the HUD and the prompt card (when no prompt is running) rest as thin bars. The brush panel is thin and dimmed. The zoom readout and the rotation reset are dimmed. While a prompt is running, only its preview stays. Nothing opens during a stroke or a pan. The HUD stays open while the stats drawer is open. The prompt card stays open after it is opened, until the mouse has visited it or a stroke starts. The rule line, the stats drawer and the storage warning do not recede, and touch-only screens do not recede at all. The values are in `docs/DESIGN_LANGUAGE.md`, section 9.
```

**7g.** Section 8 (Hand-test map). Directly after the table row that starts `| Brush size panel (`, add this row:

```markdown
| Receding panels (`13-render-and-strokes.js`, the "Receding" blocks in `css/`) | with the mouse away, Save, Clear and the HUD are thin grey bars, the brush panel is thin, and the zoom readout is dim; each opens when the mouse comes near and closes when it leaves; press to draw near a panel and every panel closes at once, and a stroke that passes over a panel does not open it; open a drawer view and the HUD stays open with the mouse away, close it with Escape and the HUD closes; open the prompt card from the HUD and it stays open until the mouse has visited it or a stroke starts; start a prompt and move away: only the preview stays, and the title and buttons come back when the mouse is near; a completed prompt still slides out and the next slides in; the rotation reset is dim until the mouse is near; a control that is not shown cannot be clicked; F12 hides everything and F12 again brings it back. |
```

**7h.** Section 9 (Known limits and loose ends). Add this bullet at the end of the list:

```markdown
- **Receding panels need a mouse or pen.** On a screen that has both a mouse and touch, a finger does not open a panel that is at rest. Touch-only screens never recede.
```

**7i.** Section 10, the `js/app/` list. Replace

`- \`13-render-and-strokes.js\` — canvas rendering, spatial culling and stroke simplification.`

with

`- \`13-render-and-strokes.js\` — canvas rendering, spatial culling and stroke simplification; the receding panels routine (\`updateRecedingPanels\`).`

## Do NOT change

- The existing rules for `.toolbar`, `.top-left-save`, `.top-left-clear`, `.shape-hud`, `.prompt-card`, `.zoom-indicator`, `.rotation-reset-btn` (only add the new blocks).
- The existing brush-panel rest rules in `css/hud.css`, and `@media (hover: none) { .toolbar { … } }`.
- The F12 block in `css/hud.css`.
- `.ui-element` in `css/base-and-toolbar.css`.
- The rule line, the stats drawer, the storage warning: they do not recede.
- `.prompt-reference-frame` and its `is-leaving` / `is-entering-start` rules.
- `index.html`. No element, id or class is added there.
- No `prefers-reduced-motion` handling, no `backdrop-filter`, no new setting, no new storage.
- Any other JavaScript file.

## Rules for Haiku

- Allowed files: `css/base-and-toolbar.css`, `css/hud.css`, `css/prompt-card.css`, `js/app/05-prompt-card.js`, `js/app/13-render-and-strokes.js`, `docs/DESIGN_LANGUAGE.md`, `docs/PROJECT_OVERVIEW.md`. Nothing else.
- Check the Facts first. If the code does not match a Fact, stop and report.
- Work one numbered change at a time, in order. Copy the code blocks exactly.
- After Changes 4 and 5, run `node --check js/app/05-prompt-card.js` and `node --check js/app/13-render-and-strokes.js`. No other tests. Do not add tests.
- Do not commit.
- At the end, search `js/` for `updateBrushPanelProximity`, `brushPanelPointer` and `BRUSH_PANEL_NEAR_CSS_PX`: there must be no match. Report the result.

## Hand test (user)

Use a mouse. I could not open the app myself, so the look of the resting bars is untested: look closely at steps 1 and 2.

1. Open `index.html` and leave the mouse still in the middle. Save and Clear are two thin grey bars at the left edge. The brush panel is thin. The HUD is a thin grey bar at the right edge. The zoom readout is dim.
2. The grey of the bars is one value, `--rest-bar` in `css/base-and-toolbar.css`. If the bars are too bright or too faint, that is the line to change.
3. Move toward Save: it opens before you reach it (about 48 px away), with its icon. Move away: it closes. Same for Clear, the HUD and the brush panel. Open and close look smooth, with no jump.
4. Hover Save and Clear while open: the hover colour now eases in (before, it snapped). Click Save: a PNG downloads.
5. Put the mouse just beside the HUD so it is open, and press to draw: every panel closes at once. Release near the HUD: it opens again.
6. Draw a stroke straight across the thin brush panel: it stays thin, and the cursor ring stays visible.
7. Drag the brush slider and leave the panel while dragging: it stays wide until release.
8. Click a HUD row: the drawer opens. Move the mouse far away: the HUD stays open with the drawer. Press Escape: the drawer closes and the HUD becomes a bar.
9. Open the prompt card (first button in the HUD strip): the full card appears at the top right and stays, although the mouse is at the bottom. Move to it, then away: it becomes a thin grey bar. Open it again and draw a stroke: it becomes a bar.
10. Start practice and move away: only the preview stays (no frame, no title, no buttons). Move near: the full card returns, and Trace, Stop and Skip work.
11. Complete a prompt with the mouse away from the card: the preview slides out to the right and the next slides in, as before. The sliding preview is still cut off at the card's edge, and that edge is now not drawn. Say if this looks wrong.
12. Turn the canvas: the rotation reset button appears dim, and is full when the mouse is near.
13. Move the mouse out of the window: everything goes to rest.
14. F12 hides everything; F12 again brings it back.
15. Narrow the window to about 400 px wide: no horizontal page scroll, and the panels still open and close.

## Prompt for Haiku

```text
You are working in the repo at C:\Users\taifalbadri\Desktop\art-trainer (Art Trainer: vanilla JS, classic scripts in one global scope, no ES modules, no build step, runs from file://).

Follow the plan in docs/implementation-plans/ART_TRAINER_RECEDING_PANELS_PLAN.md exactly.

- Read the whole plan first. Check every item under "Facts" against the code before you change anything. If the code does not match a Fact (especially Fact 1: the scale plan must already be applied), stop and report. Do not guess.
- Do the numbered Changes in order, one at a time. Copy the CSS and JS blocks exactly as written, including the full inset() shapes and the setTimeout calls.
- Change only the files the plan allows. Do not touch index.html or any other file.
- After the JS changes run: node --check js/app/05-prompt-card.js  and  node --check js/app/13-render-and-strokes.js
- Do not run or add any other tests. Do not commit. Do not make unrelated changes or clean-ups.
- When done, report: each docs edit you made, the result of the final search in "Rules for Haiku", and every file you changed.
```
