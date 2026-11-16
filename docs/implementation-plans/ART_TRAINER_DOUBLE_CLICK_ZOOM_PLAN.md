# Art Trainer — Double middle or right click zooms to 100% and back

Plan for Haiku. Change only the files named. Do not commit. Do not change `config.js`.

## Why
The owner wants a double right click or a double middle click to do what clicking the zoom readout does: zoom to 100%, and the next time zoom back to the zoom that was set before (`onZoomReadoutClick`, `js/app/17-view-controls.js`). No new zoom code is needed: the double click calls that same function, so the animation (400 ms, ease-out quart, around the window centre), the remembered zoom and the "anything else that zooms forgets it" rule are all shared.

## Facts (read from the code)
- A quick middle or right click (press and release within `PAN_CLICK_MAX_MS` = 250 ms, no drag) enters glide mode on release (`js/app/16-input-pointer.js`, the `pointerup` handler, the line `if (!wasDragging && quick && mayToggleGlide && ...) enterGlide(...)`).
- A middle or right press while glide is on leaves glide at once, on `pointerdown` (`if (glide.active) exitGlide();`), and makes no `panPress`.
- So today a double click already ends with glide off (on, then off). The new code only has to notice that the second press is a double click and then call `onZoomReadoutClick()`.
- `onZoomReadoutClick` returns without doing anything while `isDrawing`, `isPanning` or `dataOperationInProgress`. Glide sets `isPanning = true`, so `exitGlide()` must run first. The code below does that.
- Presses that only closed a modal (notes box, Settings, stats modal) call `markPanPressNoGlide()`, so they never enter glide and never count as the first click of a double click. That is intended and unchanged: after a modal closes, the next double click works normally.
- A pen barrel click never enters glide (`mayToggleGlide`), so it never counts. Touch is not involved.
- `js/app/17-view-controls.js` loads after `16-input-pointer.js`; `onZoomReadoutClick` is a global function declaration, called only at event time, so this is fine.

## Design decisions (made here; the owner can change them)
1. **The first click still enters glide.** It is not delayed. The glide indicator shows for a moment (the time between the two clicks) and then goes with the second click. Delaying glide by the double click window would make every single glide click feel slow. Recommended and used.
2. **Window: 400 ms** from the release of the first click to the press of the second, same button. A click of the other button (middle then right) is not a double click: it just leaves glide, as today.
3. **Zoom happens on the second press** (not its release), so it feels immediate.
4. **Zoom centre is the window centre**, exactly as the readout does. Not the pointer.
5. The Shortcuts list and the overview are updated in the same change (the project rule for input changes).

## Files
- `js/app/16-input-pointer.js`
- `js/app/11-stats-drawer.js`
- `docs/PROJECT_OVERVIEW.md`

The "Find" text of every edit below was checked to occur exactly once in its file. If a Find does not match exactly once, stop and report.

## Part A — js/app/16-input-pointer.js

### Edit 1
Two new declarations after the context-menu grace constant.

Find:
```js
const RIGHT_PAN_CONTEXT_MENU_GRACE_MS = 400;
```
Replace with:
```js
const RIGHT_PAN_CONTEXT_MENU_GRACE_MS = 400;

// A second middle or right click of the same button within PAN_DOUBLE_CLICK_MS of the click that entered glide is a double click:
// it leaves glide and does what clicking the zoom readout does (onZoomReadoutClick in 17-view-controls.js).
const PAN_DOUBLE_CLICK_MS = 400;
let lastGlideEntry = null; // { button, time } of the click that last entered glide; null when there is none
```

### Edit 2
The press that leaves glide checks for a double click.

Find:
```js
    if (glide.active) exitGlide();
```
Replace with:
```js
    if (glide.active) {
      const doubleClick = lastGlideEntry !== null && lastGlideEntry.button === e.button
        && performance.now() - lastGlideEntry.time <= PAN_DOUBLE_CLICK_MS;
      lastGlideEntry = null;
      exitGlide(); // first: glide holds isPanning, which would make the zoom click do nothing
      if (doubleClick) onZoomReadoutClick();
    }
```
The next line of the file (`    else panPress = { button: e.button, ...`) stays exactly as it is and continues this `if`.

### Edit 3
Remember the click that entered glide.

Find:
```js
    if (!wasDragging && quick && mayToggleGlide && !isDrawing && !glide.active) enterGlide(press.x, press.y);
```
Replace with:
```js
    if (!wasDragging && quick && mayToggleGlide && !isDrawing && !glide.active) {
      enterGlide(press.x, press.y);
      lastGlideEntry = glide.active ? { button: press.button, time: performance.now() } : null;
    }
```

## Part B — js/app/11-stats-drawer.js

### Edit 4
Shortcuts list: say the double click.

Find:
```js
      ['Zoom to 100% and back', 'Click the zoom readout'],
```
Replace with:
```js
      ['Zoom to 100% and back', 'Zoom readout, or double middle / right click'],
```

## Part C — docs/PROJECT_OVERVIEW.md

### Edit 5 (section 3, Navigation, the Glide mode bullet)
Find:
```
**Escape** leaves glide mode.
```
Replace with:
```
**Escape** leaves glide mode. A double middle or right click (a second click of the same button within 400 ms, `PAN_DOUBLE_CLICK_MS` in `js/app/16-input-pointer.js`, of the click that entered glide) leaves glide again and does what clicking the zoom readout does: it zooms to 100%, and the next double click zooms back. The first click still enters glide for that moment, so the glide indicator shows briefly.
```

### Edit 6 (section 3, Navigation, the Zoom bullet)
Find:
```
anything else that zooms in between (wheel, keys, a stroke) stops it and forgets the zoom to go back to.
```
Replace with:
```
anything else that zooms in between (wheel, keys, a stroke) stops it and forgets the zoom to go back to. A double middle or right click does the same as clicking the readout (see Glide mode).
```

### Edit 7 (section 8, row "Pan, zoom, glide")
Find:
```
A quick middle or right click still enters glide; holding the right button still for half a second opens the notes box and does not enter glide. |
```
Replace with:
```
A quick middle or right click still enters glide; holding the right button still for half a second opens the notes box and does not enter glide. Zoom to about 250% and double-click the right button quickly: the glide indicator shows for a moment, then the zoom eases to 100% over about 0.4 seconds around the centre of the window and glide is off; double-click again: it eases back to 250%; the same with the middle button; right then middle quickly does not zoom (it only leaves glide); two slow clicks (more than about half a second apart) enter and leave glide with no zoom; the browser menu never opens on a quick right double click; a wheel zoom between two double clicks makes the next one go to 100% with nothing to go back to; the readout text and its tooltip follow; a double click does nothing while a stroke is being drawn; Shortcuts (`?`) shows the new wording. |
```

Do not change section numbers or any other text.

## Do NOT change
- `onZoomReadoutClick`, `animateZoomTo`, `zoomClickTarget` or any other code in `17-view-controls.js`.
- `PAN_CLICK_MAX_MS`, `enterGlide`, `exitGlide`, `markPanPressNoGlide`, the notes-box hold, the context-menu rule, or anything in `14-glide-and-pan.js`, `21-notes-modal.js`, `23-settings-modal.js`, `24-stats-modal.js`.
- `docs/DESIGN_LANGUAGE.md` (no design value changes), `config.js`, any CSS, any storage key.
- No new tests, no new files, no new settings.

## Hand test (owner)
1. Zoom to about 250% with the wheel. Double-click the right button quickly: the zoom eases to 100% and glide is off. Double-click again: back to 250%.
2. The same with the middle button.
3. Right click then middle click quickly: no zoom, glide ends.
4. One single quick click: glide starts and stays. A second click more than half a second later: glide ends, no zoom.
5. After a double click, press Escape: nothing odd (not stuck in glide, pointer not locked or hidden).
6. No browser context menu appears on a quick right double click.
7. Wheel-zoom between two double clicks: the second one goes to 100%, nothing to go back to the first time; check the readout tooltip.
8. With a prompt running, a double click interrupts the prompt attempt, as glide and zoom already do. Nothing else changes.
9. A right press outside the Settings modal closes it and does not count: double-click outside it: the first click closes, the second click enters glide (as before).
10. `?` Shortcuts shows "Zoom readout, or double middle / right click".

## Report back
1. For each edit, whether the Find matched exactly once.
2. Any edit that could not be applied.
3. The diff size (lines changed) per file.
4. Anything you noticed that you did not change.
