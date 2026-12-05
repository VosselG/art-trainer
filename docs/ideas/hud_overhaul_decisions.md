# HUD overhaul, stroke lock, notes list and History: decisions (brief for the planner)

This is the owner's decisions from the design discussion of 2026-12, written down so a planner can turn them into implementation plans. It is not a plan. Where a decision is the planner's recommendation and the owner has not said yes, it is marked **(recommended)**.

It replaces `docs/ideas/right_column_overhaul_decisions.md` as the direction. The right-column plan (`ART_TRAINER_RIGHT_COLUMN_OVERHAUL_PLAN.md`, the bottom box and the always-shown card) has been applied; the overhaul below is built on top of it, panel by panel.

## 1. The HUD overhaul

**Why.** The panels were each built separately: each has its own size, its own rest rules and its own special cases (`is-leaving`, `heldOpenPanels`, `cardStaysOpen`, the 679px rule). A new layout on the same foundation would feel awkward again. The owner is fine with a foundational rebuild.

**One panel system.** Every panel gets the same frame, header, rows and segmented strip, and one rule for "at rest" and "open". The default is panels hidden at rest. A new panel is a few lines.

**Displays and buttons are separate.** Things that only show information (the running prompt preview, the rule text, the zoom readout) are one kind of thing. Things you press are another.

**A slim command bar** holds the setup buttons: Prompts, Guides (perspective), Trace, Rule, Stats, Settings, Notes. Each opens a popover that closes when you start drawing. **Trace is a single button and a single key**, not a popover, because it is used constantly while drawing.

**Two docks.**
- Left: the drawing tools (brush size, zoom, rotation reset, Save, Clear).
- Right: the display-only practice panel (the running prompt: preview, approximation, Stop and Skip).

**Context-driven.** Only what the current state needs is on screen.

**Shape counts, Strokes, Distance and Corners** leave the screen and live in Stats (the owner: "yeah that works"). Watching them rise is the old way of using the app.

**Input.** Mouse or pen first. Touch and small windows are supported "just in case" and are not designed for.

**Trace.** A running card with Trace on shrinks to a 12px bar like every other panel (it is not a special preview-only state). With Trace off the card never recedes. This is the corrected version of the earlier decision.

**Not yet decided: the exact layout.** The hybrid (command bar plus two docks) was never mocked up, so the sizes, positions and the popover shape are open. Before the foundation plan can be written to Find/Replace precision the owner has to choose a layout from a mockup. The first deliverable of the overhaul is therefore two mockups (outside the repo, in `docs/ideas/`), then a decision, then the foundation plan. See `docs/implementation-plans/ART_TRAINER_HUD_OVERHAUL_BRIEF.md`.

## 2. Plan order

1. **History tracker** (small, ships first because the data cannot be backfilled): per-day active time and per-day completed prompts per type. `ART_TRAINER_HISTORY_TRACKER_PLAN.md`.
2. **Foundation panel system**, no new features. Needs the layout decision first. In the brief.
3. **Per-panel migration**: prompt card first, then perspective, then stats and settings. In the brief.
4. **Stroke lock.** `ART_TRAINER_STROKE_LOCK_PLAN.md`.
5. **Notes list.** `ART_TRAINER_NOTES_LIST_PLAN.md`.
6. **History graph** (needs 1). `ART_TRAINER_HISTORY_GRAPHS_PLAN.md`.

The tracker, notes list, stroke lock and History graph do not depend on the new panel system: they live inside existing modals and the existing Settings, so they are written against the code as it is.

## 3. Stroke lock

A carve-out in `docs/PROJECT_OVERVIEW.md` section 1 (accepted by the owner). The rule of the carve-out:

- **The owner sets the rule and the stroke goal. The app never sets a threshold.** Completion is never rewarded or celebrated, and there is no streak or score. The only reward is the stroke count.
- The owner's words: it "makes the app force you to commit", not "a dopamine hit via a game mechanic".
- **What it freezes:** the prompt category, the perspective mode, Trace and the rule text. Stop and Skip on a running prompt stay free.
- **Cap: 2000 strokes.** The control is a mini slider with a left and a right button for single steps (for a specific number), and the wheel over the slider also moves it.
- **Escape hatch:** a two-click **Release lock** in Settings → Reset data. Releasing scraps the strokes drawn under the lock (the rule's stroke count under the lock goes), and says so in an "are you sure" warning before the second click.
- What counts: a stroke that counts in Strokes (the same test as the rule count).
- When the goal is reached the lock simply lifts: no message, no sound, no animation.

## 4. Notes list

- The notepad stays small and clean and **opens collapsed every time**.
- A short full-width strip at the bottom of the box, with a chevron, expands the box **downward** into a scrolling list of past notes. The expanded part has a vertical limit and scrolls.
- Notes stack vertically. A row is: text, stroke count, delete button.
- Click the text to edit it (the nuance is the planner's: see the notes-list plan). Edit and delete are both allowed. Delete uses the usual two-click confirm.

## 5. History tab overhaul

Replaces all current History tab contents. Counting continues. The Line directions and Corner angles views stay. The "Completed by type" card in History → Prompts is moot (the graph covers it).

**Three stacked graphs**, each in its own card, each with its own units:

1. **Counts.** A picker chooses which series to draw; default is Strokes only, in white. Shared y axis.
2. **Distance.** One white line, units cm / m / km chosen by size (`formatStrokeDistance` steps). Always shown.
3. **Time on app.** One white line, min / h / d chosen by size. Always shown. Active time (see section 6).

**Shape.** Cumulative lifetime on the y axis, one point per day joined by a line, a grid backdrop.

**Hover** anywhere on a graph snaps to the nearest day and shows every visible line's total and its gain (`+gain`, no words).

**Range.** A discreet plain-text 7D / 30D / All switch. The real version zooms with the wheel and pans by dragging, **per graph**; the switch sets all three, then each graph moves on its own.

**The y axis** starts at the lowest value in the visible window **(recommended; one rule for all graphs)**.

**Picker groups and order** (strokes and the like first, shapes and forms later). Three columns:
- Drawing (Strokes, Corners, Relationships), Other prompts (Skipped, Stopped)
- Prompts completed (Total, then the 12 types in tally order: Line, Corner, Triangle, Rectangle, Circle, Arch, Spiral, Figure-8, Parallel lines, Relationship, Composition, 3D form)
- Shapes drawn (Triangle, Rectangle, Circle), Forms drawn (Box, Triangular prism, Pyramid, Cylinder, Cone, Sphere)

**A reset deletes the counted data**, so the graph restarts from zero for that series.

**Design values awaiting the owner's approval** (they are new, the design language has no accent colour): a colour for each series on the Counts graph, and the discreet text switch (it differs from the "one strip" rule in `DESIGN_LANGUAGE.md` section 13). The mockup is `docs/ideas/history_graph_mockups/mockup_b_picker.html` (dummy data, placeholder colours).

## 6. Data the History graph needs

- **Already recorded per day** in `HistoryStats` (`js/stats/history-stats.js`): strokes, distance, corners, relationships, shapes, forms, prompts completed / skipped / stopped.
- **Not recorded, needs the tracker plan:** active time on app per day, and completed prompts per type per day.
- **Active time:** a minute counts as active if there was input in it, with an idle-gap cap of about a minute (the time between two inputs counts only when it is a minute or less).

## 7. Open items

- The layout (section 1) needs mockups and a choice.
- The y axis rule, the series colours and the range switch need the owner's yes.
- Whether the Total line in the Counts picker stays (kept in the mockup).
- The mockup shares one zoom across the three graphs; the plan makes it per graph, as asked.
