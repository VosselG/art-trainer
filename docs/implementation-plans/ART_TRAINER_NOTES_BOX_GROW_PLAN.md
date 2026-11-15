# Art Trainer — notes box: real fade-in, hold cancelled by movement, box grows with the text

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added to the repo.

## What the user asked for

1. The box pops in instantly. It must **fade in** (the fade-out already works).
2. The hold-right rule was misunderstood and must be fixed. The user's rule: **if I hold the right button and move (pan the canvas), then pause but keep holding, the box must NOT appear.** Today it does appear, because a move restarts the wait (`ART_TRAINER_NOTES_HOLD_RIGHT_PLAN.md` read the user's earlier sentence the wrong way round). New behaviour: a press that has moved 5 px or more from where the button went down never opens the box, however long it is held afterwards. A hold that stays within 5 px for 500 ms opens it, as before. This replaces the "restart on move" rule from that plan.
3. The box is **small first and grows with the text**: a minimum width of about 2-3 words, then it grows outwards from the centre as the user types, up to the current maximum (the 772 x 772 square, shrunk to fit small windows). At the maximum it stops growing and scrolls.
4. (Not in this plan.) The user will then choose a font for the whole app and another font for the notes box. That is a later plan.

## Decisions (planner)

- **Fade-in cause:** `openNotesBox` removes `hidden` (display none -> flex) and adds `is-open` in a single `requestAnimationFrame`. The browser has not yet computed the box at `opacity: 0` when the class arrives, so there is nothing to transition from. Fix: force a style flush between removing `hidden` and adding `is-open`. No CSS change needed for the fade.
- **Growing box:** pure CSS, `field-sizing: content` on the textarea (the box then sizes itself to its text; width grows along the longest line until the maximum width, then the text wraps and the height grows). Checked in the app's own browser (Chromium 156): empty = 217 x 79 px, a long line grows the width to 697 px, a very long text stops at the maximum (772 wide) and scrolls. The overlay already centres the box, so it grows outwards from the centre. Browsers without `field-sizing` keep the current fixed 772 square (an `@supports` block), so nothing breaks.
- **Minimum size:** `min-width: calc(18ch + 50px)` (18 characters of the box font plus the 24px padding and 1px border on both sides, about 3 words); the minimum height is one line plus padding. These are plain sizes, not design variables.
- **No animation of the growth** (it follows the typing; the only animation is the 300ms opacity fade).
- The user can still change any of these afterwards.

## Facts (verified 2026-11-15; if any is false, stop and report)

1. `css/utility-views.css` line 152 is the long `.notes-box` rule and contains the exact text `width:min(772px, calc(100vw - 48px)); height:min(772px, calc(100vh - 48px));`. Line 153 is `.notes-overlay.is-open .notes-box { opacity:1; }`, line 154 is `.notes-box:focus { border-color:var(--border-strong); }`.
2. `js/app/21-notes-modal.js`: `openNotesBox` (line 27) has, on lines 32-34, `notesOverlay.hidden = false;`, `notesOpen = true;` and `requestAnimationFrame(() => { if (notesOpen) notesOverlay.classList.add('is-open'); });`.
3. The same file has, on lines 107-110, the comment `// Moving 5 px or more from where the pointer last rested restarts the wait there, so move, stop and keep holding still counts.` and the `pointermove` listener that calls `armNotesHold(e.clientX, e.clientY)` when the pointer is 5 px or more from `notesHoldStart`. `armNotesHold` is also called from the `pointerdown` listener (line 92); that call stays.
4. `docs/PROJECT_OVERVIEW.md` mentions the restart rule and the fixed box size in section 3 (the Notes bullet), in Flow F item 1 and in the section 8 "Notes box" row; the size (`about 772 px square`) is also in the section 2 Notes box bullet.

## Changes

### A. `js/app/21-notes-modal.js`

1. In `openNotesBox`, replace
```js
  notesOverlay.hidden = false;
  notesOpen = true;
  requestAnimationFrame(() => { if (notesOpen) notesOverlay.classList.add('is-open'); });
```
with
```js
  notesOverlay.hidden = false;
  notesOpen = true;
  void notesOverlay.offsetWidth; // flush styles so the fade starts from opacity 0 instead of popping in
  notesOverlay.classList.add('is-open');
```
2. Replace the comment and listener on lines 107-110 with:
```js
// A press that moves 5 px or more from where the right button went down is a pan: it never opens the box, even if the pointer then stops and the button stays held.
window.addEventListener('pointermove', (e) => {
  if (notesHoldStart && Math.hypot(e.clientX - notesHoldStart.x, e.clientY - notesHoldStart.y) >= PAN_DRAG_THRESHOLD_PX) cancelNotesHold();
}, true);
```
   (`cancelNotesHold` clears the timer; the next right press arms a new one. `armNotesHold` keeps its code; it is now only called from `pointerdown`.)
3. Change nothing else in this file.

### B. `css/utility-views.css`

1. In the `.notes-box` rule (line 152) replace `width:min(772px, calc(100vw - 48px)); height:min(772px, calc(100vh - 48px));` with the same text (keep it as the fallback size); do not touch the rest of the line.
2. Directly after line 152 (before `.notes-overlay.is-open .notes-box`) insert:
```css
@supports (field-sizing: content) {
  .notes-box { field-sizing:content; width:auto; height:auto; min-width:calc(18ch + 50px); max-width:min(772px, calc(100vw - 48px)); max-height:min(772px, calc(100vh - 48px)); }
}
```
   `field-sizing` makes the box fit its text; the `max-*` values are the old fixed size, so at the maximum the textarea scrolls on its own. No new colours, sizes from variables, or transitions.

### C. Docs (same task)

- `docs/PROJECT_OVERVIEW.md`:
  - Wherever the box is described as "about 772 px square (it shrinks to fit a small window)", say instead: "it starts small (about three words wide, one line high), grows outwards from the centre as you type, up to about 772 px square (shrunk to fit a small window), and then scrolls". Sections 2 and 3.
  - Section 3 Notes bullet: replace `(`NOTES_HOLD_MS` = 500; moving 5 px or more restarts the wait, so move, stop and keep holding also counts)` with `(`NOTES_HOLD_MS` = 500; moving 5 px or more from where the button went down cancels the hold for that press, so a pan that pauses while the button is still held does not open the box)`.
  - Flow F item 1: replace `restarted by a move of 5 px or more and cancelled by an early release` with `cancelled by a move of 5 px or more from the press point or by an early release`.
  - Section 8 "Notes box" row: replace `holding right while moving the mouse pans and does not open the box, but stopping for half a second while still holding opens it` with `holding right while moving the mouse pans and does not open the box, and pausing for a second or more while still holding right still does not open it`. Add to the same row: the box fades in (no pop); it is small when empty (about three words wide) and grows as you type, from the centre, to the maximum square and then scrolls; a very long note scrolls inside the box.
  - Also grep for `restarts` and `rested` in this file and fix any other sentence that says the wait restarts.
- `docs/DESIGN_LANGUAGE.md`: in section 7 (Layout notes) add one bullet: `- The notes box is not a fixed size: it starts small (about three words wide) and grows with its text up to 772px square (or the window, minus 24px a side), then scrolls.`
- Do not edit older plans (`ART_TRAINER_NOTES_HOLD_RIGHT_PLAN.md` is superseded on the restart rule by this plan; leave it).

## Do NOT change

`js/app/16-input-pointer.js`, `js/app/14-glide-and-pan.js`, `index.html`, `css/base-and-toolbar.css`, the dim layer, the shadows, the fade durations, the save logic, fonts. No fonts yet. No tests, no commits.

## Rules for Haiku

Allowed files: `js/app/21-notes-modal.js`, `css/utility-views.css`, `docs/PROJECT_OVERVIEW.md`, `docs/DESIGN_LANGUAGE.md`. Check the Facts first and stop and report if one is wrong or a quoted text is not found as written. Use exact string replacement. Run `node --check js/app/21-notes-modal.js`. Run `rg -n "restart|rested|772" docs/PROJECT_OVERVIEW.md docs/DESIGN_LANGUAGE.md js/app/21-notes-modal.js` and report the output (no remaining sentence may say the hold restarts on movement or that the box is a fixed 772 square). Report every doc line changed and every deviation.

## Hand test (user)

1. Hold right still: the dim and the box fade in over about 0.3 s (no pop). Escape: both fade out.
2. The empty box is small, about three words wide and one line high, centred. Type: it grows outwards from the centre, first wider, then taller as lines wrap. Keep typing or paste a very long text: it stops at the big square and the text scrolls inside it. Resize the window small: it never goes past the window edges minus 24px.
3. Hold right, drag the canvas, stop and keep holding for several seconds: the box does NOT open. Release and press-and-hold again without moving: it opens after half a second. A tiny shake (under 5 px) while holding still opens it.
4. A quick right click still enters glide; middle and right drags still pan; pressing outside the open box still closes it and passes through as before.
5. Reload and Export all: the note is in the preferences.
