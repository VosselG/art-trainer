# Art Trainer — a press outside the notes box only closes it (no pan, no glide)

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added. First of three Settings-overhaul plans (this one, then `ART_TRAINER_MINI_SLIDER_PLAN.md`, then `ART_TRAINER_SETTINGS_MODAL_PLAN.md`). The Settings modal copies the rule written here.

## What the user asked for (their words)

"make it so one single right click does not activate the panning thingy in the background (it currently does so in the notes box, make that change there too)"

Today, with the notes box open, a left press outside only closes it, but a middle or right press outside closes it **and carries on to the canvas**: a quick right click then enters glide mode, and hold-and-drag pans. The user does not want that.

## Design (decided)

While the notes box is open, **any press outside the box (left, middle or right) only closes it, and the press is used up**:

- no stroke starts, no pan starts, glide is not toggled, no button under the dim is pressed;
- the browser context menu does not open when the right button is released;
- panning or glide needs a **new** press after the box has closed.

Pressing inside the box (the text area) still edits text and keeps the right-click menu. Escape still closes. The right-button hold that opens the box still does not close it.

## Facts (verified 2026-11-15; if any is false, stop and report)

1. `js/app/21-notes-modal.js` line 73 is `let notesSwallowClick = false;`. Lines 75 to 94 are the capture-phase `window.addEventListener('pointerdown', ...)`. Inside it, `if (notesOpen) { ... }` ends with the comment `// A middle or right press carries on to the canvas as if the box was never there ...` and a bare `return;`, and only the `e.button === 0` branch calls `e.preventDefault()`, `e.stopPropagation()` and sets `notesSwallowClick = true`.
2. Lines 113 to 117 are the capture-phase `window.addEventListener('pointerup', ...)` that starts with `if (e.button !== 2) return;`, then `cancelNotesHold();` and `if (notesHoldFired) { notesHoldFired = false; rightPanActiveAtMs = performance.now(); }`.
3. Line 119 `window.addEventListener('pointercancel', cancelNotesHold, true);` and line 120 `window.addEventListener('blur', () => { cancelNotesHold(); notesHoldFired = false; });`.
4. `rightPanActiveAtMs` is defined in `js/app/16-input-pointer.js` (line 23) and read by the `contextmenu` guard there (a 400 ms grace after it was set swallows the browser menu). `21-notes-modal.js` already assigns it.
5. `docs/PROJECT_OVERVIEW.md` says in several places that a middle or right press outside the box "works as if the box was not there" (sections 2, 3, 6.F and the section 8 "Notes box" row).

## Changes

### A. `js/app/21-notes-modal.js`

1. Change line 73 to `let notesSwallowClick = false, notesSwallowRight = false;`.
2. In the `pointerdown` listener, replace the whole `if (notesOpen) { ... }` block with:

```js
  if (notesOpen) {
    if (e.target === notesBox) return; // inside the box: normal text editing, the right-click menu stays usable
    // Outside the box the dim is only a veil: any press closes the box and is used up.
    // It starts no stroke, no pan and no glide, and presses no button under the dim. Panning needs a new press.
    closeNotesBox();
    e.preventDefault();
    e.stopPropagation();
    if (e.button === 0) notesSwallowClick = true;
    else if (e.button === 2) notesSwallowRight = true;
    return;
  }
```

Leave the code after that block (the right-button hold arming) as it is.

3. In the `pointerup` listener (capture, `window`), add as the **first line** of its body: `if (e.button === 2 && notesSwallowRight) { notesSwallowRight = false; rightPanActiveAtMs = performance.now(); }` (this lets the existing `contextmenu` guard swallow the browser menu on release). Keep the rest of the listener unchanged.
4. In the `blur` listener add `notesSwallowRight = false;`. In the `pointercancel` line, keep `cancelNotesHold` as it is (do not add anything).

### B. Docs (same task)

- `docs/PROJECT_OVERVIEW.md`: find every sentence that says a middle or right press outside the notes box carries on / "works as if the box was not there" / "hold and drag pans, a quick click enters glide as usual" / "(a left click only closes it)" / "(a left press is used up; a middle or right press carries on to the canvas)". Search with: `rg -n "carries on|as if the box|a left click only closes|a left press is used up|press middle or right outside" docs/PROJECT_OVERVIEW.md | cut -c1-200`. Rewrite each so it says: **any press outside the box (left, middle or right) only closes it: the press is used up, so it starts no stroke, pan or glide and presses no button; panning or glide needs a new press.** In the section 8 "Notes box" row, replace the item `press middle or right outside the box and drag: the box fades out and the canvas pans;` with `press middle or right outside the box and drag: the box fades out and the canvas does NOT pan; a quick right click outside only closes the box and does not enter glide, and the browser menu does not open on release; a second press then pans or enters glide as usual;`. Keep the surrounding text. Report every line you changed. If a phrase is not found, report it and change nothing for it.
- `docs/DESIGN_LANGUAGE.md`: no change.

## Do NOT change

Any other JS (`16-input-pointer.js`, `14-glide-and-pan.js` and the rest stay as they are); any CSS or HTML; the hold time, the 5 px move rule, Escape, the wheel rule; other docs; older plan files. No tests, no commits.

## Rules for Haiku

Allowed files: `js/app/21-notes-modal.js`, `docs/PROJECT_OVERVIEW.md`. Check the Facts first (match on text if line numbers moved); stop and report if quoted text is not found. Afterwards run `rg -n "notesSwallow" js/app/21-notes-modal.js` and report the output and every line changed in both files.

## Hand test (user)

1. Open the notes box (hold the right button still for half a second). Click the **right** button once outside the box: the box fades out; the view does not enter glide (the cursor ring keeps following the mouse normally, no glide indicator), and no browser menu appears.
2. Open it again; press the **middle** button once outside: it closes and glide does not start.
3. Open it again; hold the right button outside the box and drag: the box closes and the canvas does **not** pan. Release, then press right and drag again: it pans as before.
4. A quick right click with no box open still enters glide; Escape leaves it.
5. Left click outside still only closes (no stroke, no panel button fires).
6. Inside the box: typing works, and a right click on the text still shows the browser menu.
7. Hold the right button still for half a second still opens the box, and releasing it does not close it or enter glide.
8. Escape closes the box. The wheel outside the box still does nothing while it is open.
