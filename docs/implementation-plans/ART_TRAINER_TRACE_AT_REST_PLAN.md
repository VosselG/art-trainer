# Art Trainer: Trace at rest plan (the prompt card hides fully when Trace is on)

Written 2026-12-04 by the planner (Sonnet). The implementer (Haiku) applies it and does not commit. CSS and documentation only: no script changes.

## 1. Why

With a prompt running and Trace on, the mouse away from the card leaves a floating preview on screen (the card chrome fades, the preview glides up and stays). The owner wants nothing left on screen: the guide is already drawn on the canvas, so the card should rest exactly like the idle card.

New behaviour, mouse and pen only (inside `@media (hover: hover)`, as before):

- Prompt running, **Trace on**, mouse away: the card is the same 12px bar as the idle card (dimmed to `--opacity-rest`, straight `--text-color` edge line on its right edge, content hidden, same 400ms timing and border hand-over). The preview, the title, the buttons and the approximation percentage are all hidden.
- Mouse near: the bar opens (400ms) to the full card with the preview and buttons, as it does for the idle card.
- Prompt running, **Trace off**: unchanged, the card never rests (`updateRecedingPanels` keeps it open; no script change).
- The setting Settings → Interface → Panels thin out is still the master switch: with it off every panel is open, so nothing changes.
- The trace guide on the canvas is a different element (`#trace-reference-layer`) and is not touched.

Side effect to know about (not a bug): while the card is resting, a completed prompt's hand-over (the preview sliding out and the next one sliding in) happens inside a hidden card, so it is not seen. The ripple and the guide fade are on other layers and still play. The next prompt is there when the card opens.

## 2. Version

By hand in `config.js`: raise the minor number by one and set the patch to 0 (a behaviour change), whatever it is when you apply this plan (for example `0.20.0` becomes `0.21.0`). Name the new version in the completion summary. Write the number nowhere else.

## 3. Files that may change

- `css/prompt-card.css`
- `docs/DESIGN_LANGUAGE.md`
- `docs/PROJECT_OVERVIEW.md`
- `config.js` (by hand, section 2)

## 4. How it works

Today the bar rules are written for `:not(.has-active-prompt)`, and a separate block gives a running prompt (`.has-active-prompt:not(.is-expanded)`) its own look. The plan removes that separate block and drops `:not(.has-active-prompt)` from the three bar rules, so every non-expanded card is the bar. A running prompt with Trace off is never non-expanded (the script sets `is-expanded`), so only the Trace-on case reaches the bar. The header keeps its fixed height at rest (the `height: 0` rule goes), so the bar is as tall as the card and does not jump when it opens.

## 5. Edits

Apply in order. Every Find must match exactly once.

### 5.1 The comment above the receding rules `css/prompt-card.css`

Find:
```
/* Receding (mouse and pen only). No prompt running: the card rests as a thin bar on its right edge, dimmed to --opacity-rest.
   A running prompt with the Trace guide off never rests (updateRecedingPanels keeps it open, using the class trace-guide-on that renderPromptCard sets), so the rules for a running prompt below only apply while Trace is on.
   Prompt running (has-active-prompt, set in renderPromptCard): the card chrome fades out and the preview glides up as the header,
   the 8px gap and the top and bottom padding collapse to 0. The preview is not dimmed. The frame, title and buttons come back when the mouse is near. The class is-expanded is set by updateRecedingPanels() in js/app/13-render-and-strokes.js.
   The bar changes its real width like the brush panel (constant radius, overflow: hidden), so the border, shadow and corners travel with the edge. */
```
Replace with:
```
/* Receding (mouse and pen only). When the mouse is away the card rests as a thin bar on its right edge, dimmed to --opacity-rest, with all its content hidden.
   That is the same for an idle card and for a running prompt with Trace on. A running prompt with the Trace guide off never rests
   (updateRecedingPanels keeps it open, using the classes has-active-prompt and trace-guide-on that renderPromptCard sets), so it never reaches these rules.
   The class is-expanded is set by updateRecedingPanels() in js/app/13-render-and-strokes.js.
   The bar changes its real width like the brush panel (constant radius, overflow: hidden), so the border, shadow and corners travel with the edge. */
```

### 5.2 The bar rule `css/prompt-card.css`

Find:
```
  .prompt-card:not(.has-active-prompt):not(.is-expanded) {
    width: 12px;
```
Replace with:
```
  .prompt-card:not(.is-expanded) {
    width: 12px;
```

### 5.3 The dim, the hidden content and the old running-prompt block `css/prompt-card.css`

Find:
```
  body:not(.ui-hidden) .prompt-card:not(.has-active-prompt):not(.is-expanded) { opacity: var(--opacity-rest); }
  .prompt-card:not(.has-active-prompt):not(.is-expanded) > * { opacity: 0; visibility: hidden; }

  .prompt-card.has-active-prompt:not(.is-expanded) { background-color: transparent; border-color: transparent; box-shadow: none; padding-top: 0; padding-bottom: 0; row-gap: 0; }
  .prompt-card.has-active-prompt:not(.is-expanded) .prompt-card-header,
  .prompt-card.has-active-prompt:not(.is-expanded) .prompt-actions { opacity: 0; visibility: hidden; }
  .prompt-card.has-active-prompt:not(.is-expanded) .prompt-card-header { height: 0; }
  .prompt-card.has-active-prompt:not(.is-expanded) .prompt-reference { background-color: var(--panel-bg-solid); }
}
```
Replace with:
```
  body:not(.ui-hidden) .prompt-card:not(.is-expanded) { opacity: var(--opacity-rest); }
  .prompt-card:not(.is-expanded) > * { opacity: 0; visibility: hidden; }
}
```

### 5.4 The design language table `docs/DESIGN_LANGUAGE.md`

Find:
```
| Prompt card, prompt running with Trace on | only the preview, not dimmed; the frame, title and buttons fade out and the preview glides up to the card's top edge |
```
Replace with:
```
| Prompt card, prompt running with Trace on | the same bar as with no prompt running: nothing is left on screen (the trace guide itself is on the canvas); the preview, title and buttons come back when the mouse is near |
```

### 5.5 The screen map `docs/PROJECT_OVERVIEW.md`

Find:
```
while a prompt is running with Trace on, only its preview stays, and with Trace off the card does not rest at all.
```
Replace with:
```
while a prompt is running with Trace on it rests the same way (nothing is left on screen), and with Trace off the card does not rest at all.
```

### 5.6 The receding panels paragraph `docs/PROJECT_OVERVIEW.md`

Find:
```
While a prompt is running with Trace on, the card's frame, title and buttons fade out and the preview glides up to the top of the card area; the preview itself is not dimmed. With Trace off the card stays fully open.
```
Replace with:
```
While a prompt is running with Trace on, the card rests as the same thin bar as an idle card (the preview, title, buttons and the approximation percentage are hidden until the mouse is near; a completion's hand-over happens inside the hidden card and is not seen). With Trace off the card stays fully open.
```

### 5.7 The hand-test row, bottom box and card `docs/PROJECT_OVERVIEW.md`

Find:
```
with Trace on it recedes as before, and pressing Trace changes that at once without moving the mouse;
```
Replace with:
```
with Trace on it recedes to the thin bar (nothing left on screen), and pressing Trace changes that at once without moving the mouse;
```

### 5.8 The hand-test row, receding panels `docs/PROJECT_OVERVIEW.md`

Find:
```
turn Trace on and move away: the title, buttons and card frame fade out while the preview glides up to the top of the card area and is not dimmed; move near and it glides back down as the frame and buttons fade in;
```
Replace with:
```
turn Trace on and move away: the whole card shrinks to the same dim 12px bar as an idle card, with its edge line, and nothing of the preview, title, buttons or percentage stays on screen (the trace guide on the canvas stays); move near and the card opens with the preview and buttons;
```

### 5.9 The version `config.js`

Raise the minor number of `version` by one and set the patch to 0, as in section 2.

## 6. What not to do

- Do not change any script: `updateRecedingPanels`, `renderPromptCard` and the classes `has-active-prompt` and `trace-guide-on` stay as they are.
- Do not touch the idle-card look, the other panels, the trace layer or the hand-over transitions themselves.
- Do not add a new colour, radius or duration.
- Do not write the version number in any document.

## 7. Hand-test

1. Fresh start (Panels thin out on). Start a prompt with Trace **off**, move the mouse away: the card stays fully open at full strength.
2. Press Trace (or `T`) and move the mouse away from the card: the whole card shrinks over about 0.4 seconds to the dim 12px bar on the right edge with its white edge line. No preview, title, buttons or percentage remain. The trace guide stays on the canvas.
3. Move the mouse within about 48px of the bar: it opens to the full card with the preview and buttons, with no flash of the outline and no jump in height. Move away: it closes again.
4. With Trace on and the card resting, complete a prompt: the ripple (if on) and the guide fade still play; open the card and the next prompt is there.
5. Press Trace again while the mouse is away from the card: the card opens at once and stays open (Trace off never rests).
6. Idle card (no prompt) still rests and opens as before. Skip and Stop still work from the open card.
7. Settings → Interface → Panels thin out off: every panel stays open, including the card with Trace on.
8. F12 hides the card and shows it again. No error in the console.
