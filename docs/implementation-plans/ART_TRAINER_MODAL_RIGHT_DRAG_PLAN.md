# Art Trainer — (1) a right or middle press outside a modal closes it AND pans when dragged; (2) the resting-panel edge line is drawn by the panel's own border, straight part only

One markdown plan, two parts, one task. Implementer: Haiku. Do not commit. No tests added. Part 1 (changes A to D) changes the rule of `ART_TRAINER_MODAL_OUTSIDE_PRESS_PLAN.md` (already applied) for the notes box and the Settings modal. Part 2 (change E, the last change) replaces the resting-panel edge line of `ART_TRAINER_REST_EDGE_LINE_PLAN.md` and `ART_TRAINER_REST_EDGE_LINE_STRAIGHT_PLAN.md` (already applied). Apply part 1 first, then part 2.

## Part 1: what the user asked for (their words)

"you did solve the right click to pan problem when a user clicks outside the modals that show up, but you also removed the right click + drag which was very seamless. bring that back. I only wanted the single right click that turns into the joystick pan to not happen and for a single right click to exit out of the modal, but a right click drag should pan and exit at the same time like it used to"

## Design (decided)

While the notes box or the Settings modal is open, a press **outside** it:

- **Left press (or any other button, or touch/pen):** as now. It only closes the modal and is used up (no stroke, no button pressed).
- **Right or middle press:** closes the modal and **carries on to the canvas as an ordinary pan press**.
  - **Drag** (moves 5 px or more): the canvas pans at once, as it did before the outside-press change, and the modal closes at the same moment.
  - **Quick click** (no drag): the modal closes and **nothing else happens**: glide mode is not entered, and the browser menu does not open on a right release.
- Inside the modal nothing changes. The right-button hold that opens the notes box is unchanged.

How: the existing capture `pointerdown` listeners stop consuming right and middle presses. They set a flag; a second, bubble-phase `window` `pointerdown` listener (it runs after the canvas input surface has made its `panPress`) calls a new helper that marks that pan press `noGlide`; the pointerup code in `16-input-pointer.js` then skips entering glide for a `noGlide` press.

## Facts (verified 2026-11-15; if any is false, stop and report)

1. `js/app/16-input-pointer.js` line 108 is `const mayToggleGlide = (e.pointerType || 'mouse') !== 'pen' && !press.spaceDrag;`. The input-surface `pointerdown` (line 26) creates `panPress = { button, x, y, time, dragging: false, pointerId }` for buttons 1 and 2 (line 47). The comment `// Swallows the context menu a right-button pan would otherwise open ...` is at line 129 and `isInteractiveKeyboardTarget` at line 136. On pointerup (line 103) a right press sets `rightPanActiveAtMs`, so the browser menu is already swallowed after a right press that became a `panPress`.
2. `js/app/21-notes-modal.js`: line 73 is `let notesSwallowClick = false, notesSwallowRight = false;`. Lines 75 to 93 are the capture `window` `pointerdown` listener; its `if (notesOpen) { ... }` block (lines 77 to 87) calls `closeNotesBox(); e.preventDefault(); e.stopPropagation();` and sets `notesSwallowClick` for button 0 and `notesSwallowRight` for button 2. Line 112 to 117 is the capture `pointerup` listener that starts with `if (e.button === 2 && notesSwallowRight) { notesSwallowRight = false; rightPanActiveAtMs = performance.now(); }`.
3. `js/app/23-settings-modal.js`: the capture `window` `pointerdown` listener (about lines 64 to 74) calls `closeSettingsModal(); e.preventDefault(); e.stopPropagation(); if (e.button === 0) settingsSwallowClick = true; else if (e.button === 2) settingsSwallowRight = true;`. The `let` line for these flags is near the top of the file: `let settingsOpen = false, settingsHideTimer = null, settingsSwallowClick = false, settingsSwallowRight = false;`.
4. `panPress` is a top-level `let` in `js/app/14-glide-and-pan.js` (line 226), visible to the later scripts.
5. The press target for a canvas press is `#canvas-input-surface`; the dim layers and overlays have `pointer-events: none`, so a right or middle press outside a modal reaches the input surface (or a panel).

## Changes

### A. `js/app/16-input-pointer.js`

1. Change line 108 to: `const mayToggleGlide = (e.pointerType || 'mouse') !== 'pen' && !press.spaceDrag && !press.noGlide;`
2. Directly above the comment line `// Swallows the context menu a right-button pan ...` add:

```js
// A right or middle press that closed a modal (notes box, Settings) still pans when dragged, but a quick click must only close it:
// the modals call this from a bubble-phase pointerdown, after the input surface has made its panPress.
function markPanPressNoGlide() { if (panPress) panPress.noGlide = true; }
```

Nothing else in that file.

### B. `js/app/21-notes-modal.js`

1. Change line 73 to `let notesSwallowClick = false, notesSwallowRight = false, notesClosedByPanPress = false;`
2. Replace the whole `if (notesOpen) { ... }` block of the capture `pointerdown` listener with:

```js
  if (notesOpen) {
    if (e.target === notesBox) return; // inside the box: normal text editing, the right-click menu stays usable
    closeNotesBox();
    if (e.button === 1 || e.button === 2) {
      // A middle or right press closes the box and carries on to the canvas as a pan press: dragging pans at once.
      // A quick click only closes the box (see markPanPressNoGlide in 16-input-pointer.js), and the browser menu stays away.
      if (e.button === 2) notesSwallowRight = true;
      notesClosedByPanPress = true;
      return;
    }
    // Any other press (left, pen, touch, extra buttons) is used up: it only closes the box.
    e.preventDefault();
    e.stopPropagation();
    if (e.button === 0) notesSwallowClick = true;
    return;
  }
```

3. Right after that capture `pointerdown` listener (before the `click` listener) add:

```js
// Bubble phase: the input surface has already made its panPress by now.
window.addEventListener('pointerdown', () => {
  if (!notesClosedByPanPress) return;
  notesClosedByPanPress = false;
  markPanPressNoGlide();
});
```

4. In the `blur` listener also add `notesClosedByPanPress = false;`. Leave the `pointerup` listener as it is (its first line still keeps the browser menu away after a right press that did not become a pan press, for example one on a panel).

### C. `js/app/23-settings-modal.js`

Same change as B, with the Settings names:

1. In the `let` line add `settingsClosedByPanPress = false`.
2. Replace the body of the capture `pointerdown` listener after `if (!settingsOpen || settingsModal.contains(e.target)) return;` with:

```js
  closeSettingsModal();
  if (e.button === 1 || e.button === 2) {
    // A middle or right press closes the modal and carries on to the canvas as a pan press: dragging pans at once.
    // A quick click only closes the modal (see markPanPressNoGlide in 16-input-pointer.js), and the browser menu stays away.
    if (e.button === 2) settingsSwallowRight = true;
    settingsClosedByPanPress = true;
    return;
  }
  // Any other press (left, pen, touch, extra buttons) is used up: it only closes the modal.
  e.preventDefault();
  e.stopPropagation();
  if (e.button === 0) settingsSwallowClick = true;
```

3. After that listener add the same bubble listener (calling `markPanPressNoGlide()` when `settingsClosedByPanPress`), and add `settingsClosedByPanPress = false;` to the `blur` listener. Leave the `pointerup` listener as it is.
4. Update the comment above the listener (it says any press is used up) to say: left and other presses are used up; right and middle presses close it and carry on as a pan press.

### D. Docs (same task)

Search with: `rg -n "press outside|used up|any press|press middle or right|carries on|outside it \(left" docs/PROJECT_OVERVIEW.md docs/DESIGN_LANGUAGE.md | cut -c1-240` (about 12 places: PROJECT_OVERVIEW sections 2, 3 (notes and Settings bullets), 6.F, 8 (Notes box row, Settings modal row if any); DESIGN_LANGUAGE section 12). In each place that says a press outside (left, middle or right) only closes the notes box or the Settings modal and is used up, rewrite so it says:

**a left press outside only closes it (the press is used up: it starts no stroke and presses no button); a middle or right press outside closes it and carries on to the canvas as a pan press: dragging pans at once, and a quick click only closes it (no glide, no browser menu).**

In the section 8 hand-test rows (Notes box, and the Settings modal row if it has such an item), change the items that say the canvas does NOT pan after a right or middle press and drag outside, to say: press right (or middle) outside the box and drag: the modal fades out and the canvas pans at once; a quick right or middle click outside only closes it (no glide, no browser menu); a left click outside only closes it (no stroke, no panel button fires). Keep everything else in those rows. Also, in section 6.F of the overview, mention `markPanPressNoGlide` (`js/app/16-input-pointer.js`) where the outside press is described. Report every line you changed. If a place cannot be found, report it and change nothing for it.

## Part 2: the resting-panel edge line is drawn by the panel's own border (and stays straight)

### What the user asked for (their words)

"going back to the UI line thingy from before this (where modals leave a line when hidden). I noticed that your approach utilizes a different line underneath the modal, and fades it out accordingly. I dont want that. I want the actual border of the modal to change to what I described." Then: "but remember, I only want the straight part of the edge to lighten up, not its curved part near the corners."

What they described earlier: when a panel is at rest (thin bar, mouse away), the edge nearest the window border is a brighter line, it changes smoothly with no brightening-then-dimming while opening or closing, and only the straight part of the edge lights up (nothing on the curved corners).

### Design (decided; prototyped in the browser on 2026-11-15)

- A plain `border-left-color` cannot do this: a real border follows the corner curve, so it would light up part of the corners. The tool that makes the **border itself** draw only the straight part is **`border-image`**. It is a property of the border (it is the border's own image, drawn in the border area), not a layer under the panel. The prototype showed that a `border-image` with `border-image-width: 0 0 0 1px` and `border-image-slice: 0 0 0 1` draws a straight 1px line on the left edge only, ending 6px short of the top and bottom, and nothing round the corners.
- So at rest, the panel's border image draws the line: a vertical gradient that is transparent for the first 6px and the last 6px and `var(--edge-line)` between. The colour comes from the registered property `--edge-line` (kept; it is what lets the colour fade). Left side for the brush panel (`.toolbar`), Save and Clear; right side for the HUD (`.shape-hud`) and the idle prompt card (`.prompt-card`).
- While a border image is shown, the normal border is not drawn, and a border image cannot fade to "none". So `border-image-source` is switched with a delayed, discrete transition (`allow-discrete`) so the swap happens when the line is invisible:
  - **Opening:** `--edge-line` fades to transparent over **90ms**; the border image is removed at 90ms (delay 0.09s), and the normal 1px `--panel-border` takes over (its colour fades in over the usual 0.4s).
  - **Closing:** the normal border has already faded to transparent (the 0.4s ease-out-quart is about 94% done at 0.2s); at **200ms** the border image switches on with `--edge-line` still transparent, and `--edge-line` fades to `--text-color` over **200ms** (delay 0.2s, as before).
  - So the line still only gets dimmer while opening and only brighter while closing; no up-then-down.
- `border-image-slice` and `border-image-width` live in the always-applied (media) rule of each panel, not in the rest rule, so nothing changes shape during the 90ms before the swap. The gradient `border-image-source` lives only in the rest rule. The open panel has `border-image-source: none`, so its normal rounded 1px border is exactly as before.
- The brush panel's faint border at rest (it kept `--panel-border` before) is now hidden at rest like the other bars: it is made transparent at rest and fades with the same 0.4s as Save and Clear. Only the line remains.

### Facts (verified 2026-11-15; if any is false, stop and report)

1. `css/base-and-toolbar.css` line 1 is `@property --edge-line { syntax: '<color>'; inherits: false; initial-value: transparent; }` (keep it). The `.toolbar` rule's `transition` (about line 163) ends `width 0.4s var(--ease-out-quart), --edge-line 0.09s var(--ease-out-quart) !important;`. In the Save/Clear media rule (about lines 232 to 238): the `transition` ends `color 0.2s var(--ease-out-quart), --edge-line 0.09s var(--ease-out-quart) !important;`, followed by `background-image: none, linear-gradient(var(--edge-line), var(--edge-line));` `background-repeat: no-repeat;` `background-origin: border-box;` `background-size: auto, 1px calc(100% - 12px);` `background-position: 0 0, left center;`. The Save/Clear rest rule (about lines 240 to 246) is `.top-left-save:not(.is-expanded), .top-left-clear:not(.is-expanded) { width: 12px; border-color: transparent; --edge-line: var(--text-color); transition: ... color 0.2s var(--ease-out-quart), --edge-line 0.2s var(--ease-out-quart) 0.2s !important; pointer-events: none; }`.
2. `css/hud.css` line 174 is `.toolbar { background-image: none, linear-gradient(var(--edge-line), var(--edge-line)); background-repeat: no-repeat; background-origin: border-box; background-size: auto, 1px calc(100% - 12px); background-position: 0 0, left center; }` and line 175 is `.toolbar:not(.is-expanded) { --edge-line: var(--text-color); transition: opacity 0.4s var(--ease-out-quart), transform 0.3s var(--ease-out-quart), width 0.4s var(--ease-out-quart), --edge-line 0.2s var(--ease-out-quart) 0.2s !important; }` (both inside `@media (hover: hover)`). The `.shape-hud` rule inside the media block (about lines 238 to 246) has `transition: ... border-color 0.4s var(--ease-out-quart), --edge-line 0.09s var(--ease-out-quart) !important;` and the five background lines ending `background-position: 0 0, right center;`. The rule `.stats-drawer[hidden] ~ .shape-hud:not(.is-expanded)` (about lines 248 to 254) has `width: 12px; border-color: transparent; --edge-line: var(--text-color); transition: ... border-color 0.4s var(--ease-out-quart), --edge-line 0.2s var(--ease-out-quart) 0.2s !important;`.
3. `css/prompt-card.css`: the `.prompt-card` rule inside `@media (hover: hover)` (about lines 86 to 96) has a `transition` ending `row-gap 0.4s var(--ease-out-quart), --edge-line 0.09s var(--ease-out-quart) !important;` and the five background lines (`background-position: 0 0, right center;`). The rule `.prompt-card:not(.has-active-prompt):not(.is-expanded)` (about lines 102 to 110) has `width: 12px; border-color: transparent; --edge-line: var(--text-color); transition: ... row-gap 0.4s var(--ease-out-quart), --edge-line 0.2s var(--ease-out-quart) 0.2s !important; overflow-y: hidden;`. The rule `.prompt-card.has-active-prompt:not(.is-expanded)` (about line 112) is not part of this change.
4. `rg -n "edge-line" css js index.html` finds only those places (no JS use).
5. `docs/DESIGN_LANGUAGE.md` section 9 has a bullet starting "A bar is a real narrow box, not a cut:" that says the line "is a background gradient, not a border, inset 6px from each end" with the registered property `--edge-line` and the fade timings. `docs/PROJECT_OVERVIEW.md` describes the line in section 3 (Receding panels) and in the section 8 "Receding panels" row (straight, stops before the rounded corners, fades out quickly as the panel opens, fades in once the panel has nearly finished shrinking).

### Change E

Use these exact pieces. `GRADIENT` means: `linear-gradient(to bottom, transparent 0, transparent 6px, var(--edge-line) 6px, var(--edge-line) calc(100% - 6px), transparent calc(100% - 6px))`. In every `transition` list below, keep the existing entries and only add the new ones at the end; the declaration keeps its single `!important` at the very end.

**E1. `css/base-and-toolbar.css`**
1. Keep line 1 (`@property`).
2. `.toolbar` rule `transition`: replace the ending `--edge-line 0.09s var(--ease-out-quart) !important;` with `--edge-line 0.09s var(--ease-out-quart), border-image-source 0s var(--ease-out-quart) 0.09s allow-discrete, border-color 0.4s var(--ease-out-quart) !important;`.
3. Save/Clear media rule: replace the ending `--edge-line 0.09s var(--ease-out-quart) !important;` with `--edge-line 0.09s var(--ease-out-quart), border-image-source 0s var(--ease-out-quart) 0.09s allow-discrete !important;`, and replace its five `background-*` lines with `border-image-slice: 0 0 0 1;` and `border-image-width: 0 0 0 1px;`.
4. Save/Clear rest rule: keep `border-color: transparent;` and `--edge-line: var(--text-color);`, add `border-image-source: GRADIENT;`, and replace the ending `--edge-line 0.2s var(--ease-out-quart) 0.2s !important;` with `--edge-line 0.2s var(--ease-out-quart) 0.2s, border-image-source 0s var(--ease-out-quart) 0.2s allow-discrete !important;`.

**E2. `css/hud.css`**
1. Line 174 becomes `.toolbar { border-image-slice: 0 0 0 1; border-image-width: 0 0 0 1px; }`.
2. Line 175 becomes `.toolbar:not(.is-expanded) { border-color: transparent; --edge-line: var(--text-color); border-image-source: GRADIENT; transition: opacity 0.4s var(--ease-out-quart), transform 0.3s var(--ease-out-quart), width 0.4s var(--ease-out-quart), border-color 0.4s var(--ease-out-quart), --edge-line 0.2s var(--ease-out-quart) 0.2s, border-image-source 0s var(--ease-out-quart) 0.2s allow-discrete !important; }`.
3. `.shape-hud` media rule: replace the ending `--edge-line 0.09s var(--ease-out-quart) !important;` with `--edge-line 0.09s var(--ease-out-quart), border-image-source 0s var(--ease-out-quart) 0.09s allow-discrete !important;`, and replace its five `background-*` lines with `border-image-slice: 0 1 0 0;` and `border-image-width: 0 1px 0 0;`.
4. `.stats-drawer[hidden] ~ .shape-hud:not(.is-expanded)`: keep `border-color: transparent;` and `--edge-line: var(--text-color);`, add `border-image-source: GRADIENT;`, and replace the ending `--edge-line 0.2s var(--ease-out-quart) 0.2s !important;` with `--edge-line 0.2s var(--ease-out-quart) 0.2s, border-image-source 0s var(--ease-out-quart) 0.2s allow-discrete !important;`.

**E3. `css/prompt-card.css`**
1. `.prompt-card` media rule: replace the ending `--edge-line 0.09s var(--ease-out-quart) !important;` with `--edge-line 0.09s var(--ease-out-quart), border-image-source 0s var(--ease-out-quart) 0.09s allow-discrete !important;`, and replace its five `background-*` lines with `border-image-slice: 0 1 0 0;` and `border-image-width: 0 1px 0 0;`.
2. `.prompt-card:not(.has-active-prompt):not(.is-expanded)`: keep `border-color: transparent;` and `--edge-line: var(--text-color);`, add `border-image-source: GRADIENT;`, and replace the ending `--edge-line 0.2s var(--ease-out-quart) 0.2s !important;` with `--edge-line 0.2s var(--ease-out-quart) 0.2s, border-image-source 0s var(--ease-out-quart) 0.2s allow-discrete !important;`.
3. Leave `.prompt-card.has-active-prompt:not(.is-expanded)` as it is (no line while a prompt runs: it sets no `border-image-source`).

**E4. Docs**
- `docs/DESIGN_LANGUAGE.md` section 9, the bullet "A bar is a real narrow box, not a cut:": replace the description of the line ("a background gradient, not a border, inset 6px from each end ...") so it says: at rest each bar's own border draws the line, as a border image (`border-image`) on the outer edge (left for Save, Clear and the brush panel, right for the HUD and the prompt card), 1px, `--text-color`, straight, starting 6px from each end so the rounded corners are not touched (a plain border colour cannot do this, because a border follows the corner curve); the normal border is not drawn while it shows. Its colour is the registered property `--edge-line` (`@property` in `css/base-and-toolbar.css`). Opening, the colour fades out in 90ms and the border image is removed at 90ms, which brings back the normal 1px `--panel-border`; closing, the border image is switched on after 200ms (the normal border has faded by then) and its colour fades in over 200ms. Together with the panel's own opacity change this means the line only gets dimmer while a panel opens and only brighter while it closes. Also say the brush panel's border is transparent at rest like the others. Keep every other sentence of the bullet. Table rows of section 9 can keep "a straight `--text-color` line down its outer edge".
- `docs/PROJECT_OVERVIEW.md`: in section 3 (Receding panels) and in the section 8 "Receding panels" row, keep the existing description (straight, stops before the rounded corners, timings) and add that the line is drawn by the panel's own border (a border image), not a separate layer, and that the brush panel's faint border also fades away at rest. Do not touch other items in those rows.
- Report every line changed. If a quoted text is not found, report it and change nothing for it.

## Do NOT change

Left-press behaviour; the right-button hold that opens the notes box; the hold time or the 5 px rule; Escape; the wheel rule; `14-glide-and-pan.js`; any CSS or HTML for part 1; for part 2 any CSS other than the lines named in change E (widths, opacities, shadows, radii, the 0.4s timings, the open-state borders stay as they are; do not use `border-left-color` or `border-right-color` for the line, and do not put `border-image-slice` or `border-image-width` in a rest rule); older plan files. No tests, no commits.

## Rules for Haiku

Allowed files: `js/app/16-input-pointer.js`, `js/app/21-notes-modal.js`, `js/app/23-settings-modal.js`, `css/base-and-toolbar.css`, `css/hud.css`, `css/prompt-card.css`, `docs/PROJECT_OVERVIEW.md`, `docs/DESIGN_LANGUAGE.md`. Check the Facts first (match on text if line numbers moved); stop and report if quoted text is not found. Do part 1 (A to D), then part 2 (E). Afterwards run `rg -n "markPanPressNoGlide|ClosedByPanPress|noGlide" js | cut -c1-200` and `rg -n "border-image|background-image: none|edge-line" css | cut -c1-200` and report both outputs and every line changed. No `background-image: none, linear-gradient(var(--edge-line)` line may remain in `css`; `--edge-line` stays (it fades the colour inside the border image).

## Hand test (user)

1. Open Settings (or hold the right button still to open Notes). Press the **right** button outside and drag: the modal fades out and the canvas pans from the first move, like before. Same with the **middle** button.
2. Open it again; one quick **right** click outside: it closes, glide mode does not start, no browser menu appears. A second quick right click then enters glide as usual (Escape leaves it).
3. Same for a quick **middle** click.
4. Left click outside: it only closes (no stroke, no panel button fires).
5. Pressing right on a panel (for example the HUD) outside the modal: it closes and no browser menu appears.
6. Inside the notes box: typing works and a right click on the text shows the browser menu. The hold-to-open and Escape still work.
7. Edge line (turn on Settings → Interface → Panels thin out first): with the mouse away, each resting bar (brush panel, Save, Clear on the left; HUD and idle prompt card on the right) shows a soft bright line on its outer edge. It is the panel's own border (a border image), and it is straight: it stops about 6px short of the top and bottom and does not touch the rounded corners. The brush panel shows no faint outline at rest, only the line.
8. Move the mouse near a panel: it opens, the bright line fades out quickly and never brightens first, and the normal faint border fades in. Move away: it shrinks, and after a short wait the line fades in, never dimming first. There is no flash or pop of the faint border at the swap (it is hard to see at the rest opacity; report it if you can).
9. A prompt running (card shows only the preview): no line on the card. Open panels look the same as before (same faint 1px rounded border all round).
10. If the line does not show at all, or shows on all four sides, tell me; it means `border-image-slice` or `border-image-width` did not apply.
