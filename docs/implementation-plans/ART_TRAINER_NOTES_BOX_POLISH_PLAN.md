# Art Trainer — notes box polish: bigger box, dim behind it, press outside passes through, one shadow

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added to the repo.

## What the user asked for

1. The notes box is bigger. The user drew a red rectangle on a screenshot (viewport 1920 x ~947): it is a **square of about 772 x 772 px**, centred.
2. The text inside is bigger.
3. The background **dims**: a black layer fades in to **50% opacity**, using the design language.
4. The box and the dim **fade in and out with opacity only** (nothing else animates).
5. **Pressing the right or middle button outside the box closes the box and then behaves as if the box was never there**: hold and drag pans the canvas, a quick click does what it always does. (This replaces the "hold right on the dimmed area to close" rule from `ART_TRAINER_NOTES_HOLD_RIGHT_PLAN.md`.) A left click outside still just closes it.
6. **Shadows are consistent:** pick one and use it everywhere, then record it in `docs/DESIGN_LANGUAGE.md`.

## Decisions (planner; the user can change them afterwards)

- **Size:** `min(772px, calc(100vw - 48px))` wide and `min(772px, calc(100vh - 48px))` tall, so it still fits small windows.
- **Text size:** `--font-lg` (19px, was `--font-md` 13px). Padding 24px.
- **Dim:** a layer of `--bg-color` (black) fading to a new variable `--opacity-dim: 0.5`. The user named the 50% value and asked for it "using the design language", so this one new variable is added and documented. It is not a chart mark opacity, so `--opacity-mark` is not reused.
- **Fade:** 300ms (the "fades" duration in the design language), `var(--ease-out-quart)`, `opacity` only. The box's focus border change becomes instant (no border transition).
- **Pass-through:** the overlay stops catching the mouse. A capture-phase `pointerdown` listener decides: a press on the box is left alone (text editing; the right-click menu there still works for paste); a press anywhere else closes the box. A **left** press is used up (no stroke starts, the click does not hit a panel button under the dim). A **middle or right** press carries on to the canvas untouched, so the normal pan or glide press starts at once. Note: a quick middle or right click outside will close the box and then also toggle glide, as it normally would. Left click or Escape closes with no side effect.
- **Wheel:** while the box is open the mouse wheel does nothing outside the box (it scrolls the text inside it), as before.
- **One shadow:** the CSS has two shadow variables, `--shadow-panel` (`0 4px 12px rgba(0, 0, 0, 0.2)`, nine uses: brush panel, Save, Clear, HUD, readouts, tooltip, storage warning and more) and `--shadow-raised` (`0 10px 30px rgba(0, 0, 0, 0.35)`, three uses: stats drawer, prompt card, notes box). **Keep `--shadow-panel` for everything and delete `--shadow-raised`.** This makes the drawer and prompt card shadows slightly softer; on the black canvas the difference is small. Not shadows, left alone: the cursor and glide indicator shadows (their own readability values, already listed in design language section 8), the `0 0 0 1px currentColor` ring on a chart mark (`css/stats-views.css`, an outline, not a shadow), and the count flash `text-shadow` (section 8).

## Facts (verified 2026-11-14; if any is false, stop and report)

1. `css/base-and-toolbar.css` lines 31-32 define `--shadow-panel` and `--shadow-raised`; `--opacity-*` variables are defined on `:root` in the same block.
2. `--shadow-raised` is used in exactly three places: `css/prompt-card.css:23`, `css/stats-drawer.css:41` and the `.notes-box` rule in `css/utility-views.css` (line 150).
3. `css/utility-views.css` lines 147-152 hold the notes block: `.notes-overlay` (line 148), `.notes-overlay[hidden]` (149), `.notes-box` (150, one long line), `.notes-overlay.is-open .notes-box` (151), `.notes-box:focus` (152). `.notes-box` currently has `width:min(560px, ...)`, `height:min(320px, ...)`, `padding:16px`, `font-size:var(--font-md)`, `box-shadow:var(--shadow-raised)` and `transition:opacity 0.2s ..., border-color 0.2s ...`.
4. `js/app/21-notes-modal.js` (112 lines): `closeNotesBox` hides the overlay with `}, 200);` on line 45; lines 52-103 hold the hold-right code (`cancelNotesHold`, `armNotesHold`, the capture `pointerdown`, `pointermove`, `pointerup`, `pointercancel`, `blur` listeners) and the three `notesOverlay.addEventListener(...)` handlers (`pointerdown`, `contextmenu`, `mousedown`, lines 94-103); the Escape handler is lines 105-111.
5. `js/app/16-input-pointer.js` hides the brush ring with `closest('.ui-element, #storage-warning, .notes-overlay')`. Leave it as is: with the overlay no longer catching the mouse, the ring shows over the dim and is hidden only over the box, which is what we want.

## Changes

### A. `css/base-and-toolbar.css`
- Delete the line `  --shadow-raised: 0 10px 30px rgba(0, 0, 0, 0.35);` (line 32).
- Next to the other `--opacity-*` variables add `  --opacity-dim: 0.5;`. If there is a comment style used there, follow it.

### B. `css/prompt-card.css` line 23 and `css/stats-drawer.css` line 41
Change `box-shadow: var(--shadow-raised);` to `box-shadow: var(--shadow-panel);` in both.

### C. `css/utility-views.css` (replace lines 148-152)
```css
.notes-overlay { position:fixed; inset:0; z-index:200; display:flex; align-items:center; justify-content:center; pointer-events:none; }
.notes-overlay[hidden] { display:none; }
.notes-overlay::before { content:''; position:absolute; inset:0; background:var(--bg-color); opacity:0; transition:opacity 0.3s var(--ease-out-quart); }
.notes-overlay.is-open::before { opacity:var(--opacity-dim); }
.notes-box { position:relative; pointer-events:auto; width:min(772px, calc(100vw - 48px)); height:min(772px, calc(100vh - 48px)); box-sizing:border-box; resize:none; padding:24px; background:var(--panel-bg-solid); border:1px solid var(--panel-border); border-radius:12px; box-shadow:var(--shadow-panel); color:var(--text-color); font:inherit; font-size:var(--font-lg); font-weight:400; line-height:1.5; outline:none; opacity:0; transition:opacity 0.3s var(--ease-out-quart); }
.notes-overlay.is-open .notes-box { opacity:1; }
.notes-box:focus { border-color:var(--border-strong); }
```
No `backdrop-filter`, no other new values, no `prefers-reduced-motion`.

### D. `js/app/21-notes-modal.js`
1. Line 45: change `}, 200);` to `}, 300);` (the box and the dim fade over 300ms before the overlay is hidden).
2. Replace everything from the comment `// Hold the right button still for NOTES_HOLD_MS to open the box (or to close it, from the dimmed area outside it).` (line 52) through the end of the `notesOverlay.addEventListener('mousedown', ...)` block (line 103) with:
```js
// Hold the right button still for NOTES_HOLD_MS to open the box. Closing is done by any press outside it (below).
function cancelNotesHold() {
  if (notesHoldTimer !== null) { clearTimeout(notesHoldTimer); notesHoldTimer = null; }
  notesHoldStart = null;
}

function armNotesHold(x, y) {
  if (notesHoldTimer !== null) clearTimeout(notesHoldTimer);
  notesHoldStart = { x, y };
  notesHoldTimer = setTimeout(() => {
    notesHoldTimer = null;
    notesHoldStart = null;
    if (isDrawing || dataOperationInProgress || notesOpen) return;
    notesHoldFired = true;
    dropPanPress(); // ends a pan in progress; the release will not toggle glide
    rightPanActiveAtMs = performance.now(); // lets the existing contextmenu guard swallow the browser menu
    openNotesBox();
  }, NOTES_HOLD_MS);
}

let notesSwallowClick = false;

window.addEventListener('pointerdown', (e) => {
  notesSwallowClick = false;
  if (notesOpen) {
    if (e.target === notesBox) return; // inside the box: normal text editing, the right-click menu stays usable
    // Outside the box the dim is only a veil: any press closes the box.
    closeNotesBox();
    if (e.button === 0) {
      // A left click only closes: no stroke starts and no button under the dim is pressed.
      e.preventDefault();
      e.stopPropagation();
      notesSwallowClick = true;
    }
    // A middle or right press carries on to the canvas as if the box was never there (hold and drag pans, a quick click enters glide).
    return;
  }
  if (e.pointerType !== 'mouse' || e.button !== 2) return;
  cancelNotesHold();
  if (glide.active || isDrawing || dataOperationInProgress) return;
  armNotesHold(e.clientX, e.clientY);
}, true);

window.addEventListener('click', (e) => {
  if (!notesSwallowClick) return;
  notesSwallowClick = false;
  e.preventDefault();
  e.stopPropagation();
}, true);

// While the box is open the wheel does nothing outside it (inside, it scrolls the text).
window.addEventListener('wheel', (e) => {
  if (notesOpen && e.target !== notesBox) { e.preventDefault(); e.stopPropagation(); }
}, { capture: true, passive: false });

// Moving 5 px or more from where the pointer last rested restarts the wait there, so move, stop and keep holding still counts.
window.addEventListener('pointermove', (e) => {
  if (notesHoldStart && Math.hypot(e.clientX - notesHoldStart.x, e.clientY - notesHoldStart.y) >= PAN_DRAG_THRESHOLD_PX) armNotesHold(e.clientX, e.clientY);
}, true);

window.addEventListener('pointerup', (e) => {
  if (e.button !== 2) return;
  cancelNotesHold();
  if (notesHoldFired) { notesHoldFired = false; rightPanActiveAtMs = performance.now(); }
}, true);

window.addEventListener('pointercancel', cancelNotesHold, true);
window.addEventListener('blur', () => { cancelNotesHold(); notesHoldFired = false; });
```
   This deletes the three old `notesOverlay` handlers (left-click close, `contextmenu`, middle `mousedown`): the overlay no longer catches the mouse, so they can never run. Keep the Escape handler (lines 105-111) and everything above line 52 as it is.

### E. Docs (same task)
- `docs/DESIGN_LANGUAGE.md`:
  - Section 2 / 3: the `--font-md` row: remove "the text of the notes box"; the `--font-lg` row: add "the text of the notes box".
  - Section 3 strength table: add a row `| `--opacity-dim` | `0.5` | the dim behind the notes box (a `--bg-color` layer fading to this strength) |`.
  - Section 5 shadows: replace the two-row table and the lead sentence with: "Every panel has one shadow, `--shadow-panel`." and a one-row table `| `--shadow-panel` | `0 4px 12px rgba(0, 0, 0, 0.2)` | every panel and card: brush panel, Save, Clear, HUD, zoom readout, rotation reset, tooltip, storage warning, stats drawer, prompt card, notes box |`. Remove the `--shadow-raised` row. Add one sentence: "Rings and outlines made with `box-shadow` (the chart mark ring) and the cursor shadows in section 8 are not panel shadows." Fix any other mention of `--shadow-raised` or "two shadows" in this file.
  - Section 6: replace the sentence "The notes box fades in and out over 200ms (...), and is hidden 200ms after it closes." with "The notes box and the dim behind it fade in and out over 300ms, opacity only (`var(--ease-out-quart)`); the box is hidden 300ms after it closes."
  - Section 9 last table row and the radius row stay as they are.
- `docs/PROJECT_OVERVIEW.md`: run `rg -n -i "notes box|notes-overlay|21-notes-modal|shadow-raised|shadow" docs/PROJECT_OVERVIEW.md` and update every sentence that describes how the box closes or looks:
  - The box is about 772 px square (shrinks to fit small windows), has large text, and a black dim fades in behind it to 50% (`--opacity-dim`).
  - It closes with a left click outside it or Escape (a left click only closes it). Pressing the middle or right button outside it also closes it and the press then works as if the box was not there: hold and drag pans, a quick click enters glide as usual. The same right-button hold that opens it does not close it.
  - Flow F item 4 and the Notes bullet in section 3, the section 2 bullet, the hand-test row "Notes box", the `21-notes-modal.js` line in section 10: bring all of them in line with that.
  - In the hand-test "Notes box" row replace the close test with: left click outside (no stroke starts, no panel button fires); press middle or right outside and drag: the box fades out and the canvas pans; Escape; the dim fades in and out with the box; the box is large with large text; the wheel outside the box does nothing.
  - If shadows are mentioned, say there is one shadow, `--shadow-panel`.
- Do not edit other docs or older plans.

## Do NOT change

`js/app/16-input-pointer.js`, `js/app/14-glide-and-pan.js`, `index.html`, the save logic and the preferences code, the hold-right opening behaviour (500 ms, restart on movement), the cursor and glide shadows, the chart mark ring, the count flash. No other variable is added. No tests, no commits.

## Rules for Haiku

Allowed files: `css/base-and-toolbar.css`, `css/prompt-card.css`, `css/stats-drawer.css`, `css/utility-views.css`, `js/app/21-notes-modal.js`, `docs/DESIGN_LANGUAGE.md`, `docs/PROJECT_OVERVIEW.md`. Check the Facts first and stop and report if one is wrong or a quoted text to replace is not found as written. Use exact string replacement. Run `node --check js/app/21-notes-modal.js`. Run `rg -n "shadow-raised" css js docs/DESIGN_LANGUAGE.md docs/PROJECT_OVERVIEW.md index.html` (expect no hits) and `rg -n "box-shadow" css` and report both outputs (every remaining `box-shadow` must be `var(--shadow-panel)`, `none`, or one of the exceptions named above). Report every doc line changed and every deviation.

## Hand test (user)

1. Hold the right button still: the dim fades in to half black behind the box, and the large box (about 772 px square, big text) fades in at the same time. Nothing else animates, no border flicker.
2. Type something. Left click outside the box: it closes (both fade out), no stroke starts, and no panel button under the click fires.
3. Open it again. Press and hold the right (or middle) button on the dimmed area and drag: the box fades out and the canvas pans. A quick right or middle click outside closes it and enters glide as usual (click again to leave).
4. Open it and press Escape: it closes. The wheel outside the box does nothing while it is open.
5. Right click inside the box: the normal menu appears and nothing closes. Reload and Export all: the notes are in the preferences.
6. Compare the HUD, prompt card, stats drawer and notes box shadows: all the same.

## Prompt for Haiku

```text
You are working in the repo at C:\Users\taifalbadri\Desktop\art-trainer (Art Trainer: vanilla JS, classic scripts, no ES modules, no build step, runs from file://).

Follow the plan in docs/implementation-plans/ART_TRAINER_NOTES_BOX_POLISH_PLAN.md exactly.

- Read the whole plan first and check its Facts against the code. If they do not match, stop and report.
- Change only the files the plan allows (listed under "Rules for Haiku"). Use exact string replacement for the edits. No test files, no commits, no unrelated changes.
- If anything is unclear, or a text to change is not found exactly as written, stop and report instead of guessing.
- When done, report: every doc line you changed, the node --check result, the rg outputs the plan asks for, any deviation from the plan, and anything you could not do.
```
