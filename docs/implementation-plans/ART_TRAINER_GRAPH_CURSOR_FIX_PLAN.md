# Art Trainer: History graph cursor fix plan (the brush ring no longer glitches through the crosshair)

Written 2026-12-05 by the planner (Sonnet). The implementer (Haiku) applies it and does not commit. Apply it after the Rule lock flow plan (or any time after the Notes overhaul plan; its Finds do not depend on the flow plan).

## 1. Why

Hovering a History graph shows the system `+` crosshair and the round brush ring is hidden (the graph is inside the stats modal, so the cursor code hides the ring over it). While the pointer moves, the ring flickers through the crosshair. Dragging (hand cursor) is fine; only hover shows it.

Cause. The graph redraws its hover marks (`.hg-hover`: the vertical line and the rings, in `historyGraphHover`, `js/app/09-history-views.js`) by rewriting their `innerHTML` on every `pointermove`. Those marks can be the pointer's target. The plot's own listener runs first and replaces them, so by the time the window listener in `js/app/16-input-pointer.js` asks `e.target.closest('... .stats-overlay ...')`, the target is a mark that is no longer in the page: `closest` finds no overlay, and the ring is shown for that event. The next event hides it again, so it flickers.

The fix, two small layers, so any similar case is covered too:

1. The marks inside the graph take no pointer events, so the target over the plot is always the graph itself (it is never replaced). This fixes hover; during a drag the plot already holds the pointer (`setPointerCapture`), so it was stable.
2. The ring code keeps the ring's state when the event's target has already been removed from the page, instead of treating it as "not over a panel". This is the safety net for any other control that redraws itself under the pointer (and for a drag in a browser that does not capture).

Behaviour is otherwise unchanged: the crosshair cursor over the plot, the hand while dragging, the tooltip, the wheel zoom and the pan.

## 2. Version

By hand in `config.js`: raise the patch number by one (a fix only), whatever it is when you apply this plan (for example `0.26.0` becomes `0.26.1`). Name the new version in the completion summary. Write the number nowhere else.

## 3. Files that may change

- `js/app/16-input-pointer.js`
- `css/utility-views.css`
- `docs/DESIGN_LANGUAGE.md`
- `config.js` (by hand, section 2)

## 4. Edits

Apply in order. Every Find must match exactly once. Match the file's line endings (the repo uses CRLF).

### 4.1 Keep the ring's state for a removed target `js/app/16-input-pointer.js`

Find:
```
    customCursor.classList.toggle('is-over-ui', !!(e.target && e.target.closest && e.target.closest('.ui-element, #storage-warning, .notes-overlay, .settings-overlay, .stats-overlay, .perspective-handle')));
```
Replace with:
```
    // A target a script has already removed from the page (the History graph redraws its hover marks on every move) can no longer be matched to a panel, so the ring keeps the state it had for that event.
    if (!e.target || e.target.isConnected !== false) {
      customCursor.classList.toggle('is-over-ui', !!(e.target && e.target.closest && e.target.closest('.ui-element, #storage-warning, .notes-overlay, .settings-overlay, .stats-overlay, .perspective-handle')));
    }
```

### 4.2 The graph's marks take no pointer `css/utility-views.css`

Find:
```
.history-graph text {
```
Replace with:
```
/* The marks never take the pointer: the plot redraws them on every move, and a mark replaced under the pointer would hide the panel from the brush ring code (js/app/16-input-pointer.js). The pointer target over the plot stays the graph itself. */
.history-graph * { pointer-events: none; }

.history-graph text {
```

### 4.3 Design language `docs/DESIGN_LANGUAGE.md`

Find:
```
- **Wheel and drag.** The wheel over a graph zooms that graph (it does not scroll the panel) and a primary-button drag pans it. The graph sets `touch-action: none`.
```
Replace with:
```
- **Wheel and drag.** The wheel over a graph zooms that graph (it does not scroll the panel) and a primary-button drag pans it. The graph sets `touch-action: none`. The marks drawn inside the graph take no pointer events (the graph redraws them on every move), so the pointer target, and with it the brush ring (hidden over the stats modal), stays steady over the plot.
```

## 5. What not to do

- Do not change `historyGraphHover`, `historyGraphDraw` or any other code in `js/app/09-history-views.js`.
- Do not change the cursor styles (`crosshair`, `grabbing`) or the ring's CSS.
- Do not add a new listener or a timer for this.
- Do not commit. Do not add tests.

## 6. Hand-test

After `node --check js/app/16-input-pointer.js`, open `index.html` by double-click and check:

1. Open Stats (History). Move the mouse slowly and quickly across each of the three graphs, along the lines, over the dots and through the tooltip's area: the `+` crosshair stays steady and the round brush ring never appears over the graph. The crosshair line, the ring on the nearest point and the tooltip still follow as before.
2. Drag a graph left and right (the hand cursor shows while dragging, the graph pans) and release: no ring appears at the moment of release while still over the graph; the crosshair returns.
3. Wheel over a graph still zooms that graph and does not scroll the modal; the 7D / 30D / All switch and the picker still work.
4. Move off the graph onto the rest of the modal and then to the dimmed area around it: the ring behaves exactly as it did before this change (nothing about it changes outside the graph); close the modal (Escape): the ring follows the pointer on the canvas.
5. Drawing is unchanged: strokes, pan, glide, the Settings modal, the notes box and the perspective handles (Edit points, `G`) still hide the ring over them as before.
6. No error in the console.
