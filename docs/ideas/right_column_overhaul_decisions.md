# Right-side overhaul: decisions (brief for the planner)

This is the owner's decisions from the design discussion, written down so a planner can turn them into an implementation plan. It is not a plan. Nothing here has been built.

## 1. What the right side looks like

**Top right: the prompt card.** Always shown, at the top (`top: 24px; right: 24px`). It is the only thing at the top right.
- Idle (no prompt running): the title (PROMPTS), the nine-chip grid, and Start practice.
- Running: the preview, the approximation percentage, and the Trace, Stop and Skip buttons.
- No Completed section (see section 4).
- No Prompts button in the HUD (the card is always shown, so the button is not needed).

**Bottom right: one box.** Anchored to the bottom (`bottom: 24px; right: 24px`). One frame, one shadow, one receding bar. It has two sections with a hairline between them:
1. **Perspective section:** the mode buttons Off, 1, 2, 3 with the plain stroke count under each; the Edit points button (G); the Randomize button.
2. **HUD section:** the three shape tiles (triangle, rectangle, circle with their counts); the Strokes row (opens Line directions); the Distance row (plain number); the Corners row (opens Corner angles); the utility buttons Stats and Settings.

The bottom box has one fixed layout. The compact form of the perspective panel is removed.

**Short windows.** The bottom box is hidden when the window is 600px high or less (the same threshold `perspectivePanelRests` uses today). The card stays shown. Hidden means not shown at all, not a bar (planner: confirm the exact mechanism).

**The perspective panel leaves the middle of the right edge.** It becomes a section of the bottom box. The middle-right position is removed.

## 2. Auto-hide (receding)

- The bottom box rests as one 12px bar on the right edge when the mouse is away, and opens when the mouse comes near (same rules as the other panels in `DESIGN_LANGUAGE.md` section 9).
- The card keeps the receding behaviour, with one change: **while a prompt is running and Trace is off, the card does not recede.** It stays fully shown. The current hiding of its frame, title and buttons, and the preview gliding up to the top, stop in this case.
- **While a prompt is running and Trace is on, the card recedes as it does today** (the preview glides up to the top edge, the frame and buttons fade, and the bar appears when the mouse is away).
- When no prompt is running, the card recedes as it does today.
- Nothing else about receding changes.

## 3. What stays the same

- The nine-chip grid.
- The perspective buttons (Off, 1, 2, 3), the counts under them, G and Randomize.
- The HUD tiles, the Strokes, Distance and Corners rows, and the Stats and Settings buttons.
- All data. Nothing is removed from storage.
- F12 still hides the interface (`.ui-element`).

## 4. Completed tally moves to Stats

- The Completed section is removed from the prompt card.
- Its tally (Line, Corner, Triangle, Rectangle, Circle, Arch, Spiral, Figure-8, Parallel lines, Relationship, Composition, 3D form, Total) moves into the **History > Prompts** subview of the stats modal.
- The data is unchanged. This is a display move only.
- The full stats overhaul comes later. For now, this is only a move, not a redesign.

## 5. Behaviour and version

- This changes behaviour, so it is a **minor** bump in `config.js`: 0.14.0 to 0.15.0 (rule: `CLAUDE.md`, Versioning). The number is written only in `config.js`.
- Docs to update in the same task: `docs/DESIGN_LANGUAGE.md` section 9 (receding table: the card's running state, the new bottom box, the removed middle-right perspective panel) and `docs/PROJECT_OVERVIEW.md` (screen map, prompt card, perspective panel, HUD, stats modal, hand-test map).

## 6. Left for the planner to decide

These are technical choices, not owner decisions. The planner should choose and state them in the plan.
- How the bottom box is built: one element wrapping the perspective section and the HUD, or the two sections as children of one frame.
- How the hairline between the two sections is drawn (a 1px `--divider` line, per the design language).
- The exact show and hide mechanism for the short-window case, and whether the receding bar still applies when it is shown.
- How the Trace-on or Trace-off state reaches the card's receding rules (the current card rules use `is-leaving`, `is-entering-start` and related classes in `css/prompt-card.css`, and `updateRecedingPanels` in `js/app/13-render-and-strokes.js`).
- Where the Completed tally goes in the History > Prompts subview (rows or a list), using the existing stats helpers.
- The files likely touched: `index.html`, `css/prompt-card.css`, `css/hud.css`, `js/app/13-render-and-strokes.js`, `js/app/05-prompt-card.js`, `js/app/06-prompt-lifecycle.js`, `js/app/11-stats-drawer.js`, `js/app/09-history-views.js`, `js/app/26-perspective-guides.js`, `config.js`, and the two docs.

## 7. Not decided, not to be built here

- The stats overhaul (later).
- Any new colour, radius, font, opacity or easing value. Use the variables in `DESIGN_LANGUAGE.md`. If a new value is needed, ask the owner first.
- Any scoring, goal, threshold or feedback. The app stays descriptive.
- Committing. The owner commits when asked.
