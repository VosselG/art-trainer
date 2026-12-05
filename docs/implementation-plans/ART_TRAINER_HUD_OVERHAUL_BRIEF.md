# Art Trainer: HUD overhaul brief (foundation panel system and per-panel migration)

Written 2026-12-04 by the planner (Sonnet). **This is a brief, not an implementation plan.** It has no Find / Replace edits and the implementer (Haiku) must not run it. Reason: the layout was never mocked up or chosen, and a foundation plan for a layout nobody has seen would be guesswork written as precision. This brief fixes everything that is already decided, lists what is open, and says what the two real plans will contain once the owner has chosen.

Decisions: `docs/ideas/hud_overhaul_decisions.md` section 1. Design values: `docs/DESIGN_LANGUAGE.md` (sections 4 to 9 are the ones this touches).

## 1. State of the code today (why a foundation is worth it)

Every floating panel was built on its own and then taught to recede:

- Seven panels sit in one list (`recedingPanels`, `js/app/13-render-and-strokes.js`, near line 821): brush panel, Save, Clear, the bottom box (`#shape-hud`, with the perspective section inside it), the prompt card, the zoom readout and the rotation reset. The rule line, the storage warning and the notes box are outside it on purpose.
- One routine (`updateRecedingPanels`, line 861) decides `is-expanded` for all of them, but it carries special cases: `boxShortQuery` (the 679px-high rule for the bottom box), `cardStaysOpen` (a running prompt with Trace off), the brush panel's drag flag, and a per-panel near zone (`panelOpenRect`, which reads `--panel-open-width`).
- Each panel has its own rest rule in CSS (`@media (hover: hover)` blocks in `base-and-toolbar.css`, `hud.css`, `prompt-card.css`), each with its own border-image line and its own 12px bar maths; the 12px bar of the HUD and the prompt card even relies on the browser shrinking a 10px radius to 6px.
- The prompt card mixes display (the running preview) and buttons (category chips, Start, Trace, Stop, Skip) in one box, which is why it has the most special cases.

Nothing here is broken. The cost is that each new panel or layout change means touching three CSS files and the routine.

## 2. What is already decided

1. **One panel system.** One frame, one header, one row kind, one segmented strip, one rule for rest and open. Hidden at rest by default (today the setting `panelsRecede` defaults to off; the owner has said the overhaul default is "hidden at rest"; see open item A).
2. **Displays and buttons are different things.** Display-only: the running prompt (preview, approximation), the rule line, the zoom readout. Pressable: everything else.
3. **A slim command bar** with six buttons: Prompts, Guides (perspective), Rule, Stats, Settings, Notes. Prompts, Guides and Rule open a popover that closes when drawing starts (Stats and Settings open their modals). **Trace is not a bar button**: it stays on the running prompt card, and has a hotkey `T` (owner's answer E).
4. **Two docks.** Left: drawing tools (brush size, zoom, rotation reset, Save, Clear). Right: the display-only practice panel (running prompt: preview, approximation, Stop, Skip).
5. **Context-driven.** Only what the current state needs is on screen.
6. **Shape counts, Strokes, Distance and Corners leave the screen** and live in Stats only.
7. **Mouse and pen first.** Touch and small windows must still work ("just in case") and are not designed for. The 679px-high special case should go away (a command bar and popovers do not stack a box over a card).
8. **A running prompt with Trace on** shrinks to a 12px bar like every other panel; **with Trace off it never recedes.**
9. The existing contracts stay: receding timings (400ms, ease-out quart), real width / height animation (never a clip-path), F12 hides every `.ui-element`, no `backdrop-filter`, no `prefers-reduced-motion` handling, hover tint laid over the dark fill, panels 24px from the screen edges.

## 3. What is open (the owner decides)

**All of A to G answered 2026-12-04 (the owner picked mockup A, the top command bar):**

- **A:** keep the `panelsRecede` setting; hidden at rest becomes the default for fresh starts only. Old saves are unchanged (a missing field still loads as off).
- **B:** layout A. A 680 by 48 bar at top centre, popovers 272px wide opening under their button, the left dock and the practice dock on the edges.
- **C:** the rule line is removed; the Rule button shows the rule text and its stroke count and opens the Rules popover.
- **D:** Stop and Skip are buttons on the running prompt card (N and B stay as keys).
- **E:** **correction to section 2, item 3:** Trace is NOT a bar button. It stays on the running prompt card (left of Stop and Skip), as today. It gets a hotkey, default `T` (new action in `Hotkeys.ACTIONS`), that works only while a prompt runs. The bar has six buttons: Prompts, Guides, Rule, Stats, Settings, Notes.
- **F:** the planner's call: one function says whether controls are frozen, and it sets `.is-locked` on the same three selectors; the click guards stay.
- **G:** keep the Notes button (the right-button hold still works).

The original wording of each item follows, for the record.

- **A. Default.** Hidden at rest as the default: does the `panelsRecede` setting stay (default flipped to on) or does it go (always hidden at rest)? Flipping the default changes what an old save means (a missing field loads as off today). Recommended: keep the setting, change nothing about old saves, and only change the default for fresh starts.
- **B. Layout.** Where the command bar sits (top centre where the rule line is now? a vertical strip on the right edge? bottom centre?), how wide the popovers are, and where they open from. Not mocked.
- **C. The rule line.** It is the only thing at the top centre. In the new layout it is either the Rule button's label, or a display next to the bar. Needs a call.
- **D. Where Stop and Skip live** when a prompt runs with the card hidden at rest: keyboard only (N and B exist), or a small always-visible control in the right dock.
- **E. Trace as one key.** A hotkey action for Trace (new entry in `Hotkeys.ACTIONS`); which default key. Today Trace is the card button only.
- **F. The stroke lock** freezes Prompts, Guides and Trace controls; the lock plan marks them with `.is-locked`. In the new system the same state should come from one place. The migration plan must carry that over (see section 6).
- **G. Notes button.** The notes box opens by holding the right button. A Notes button on the bar would be a second way in; decide whether it is wanted.

## 4. First deliverable: two mockups, then a choice

Before any plan: build two static HTML mockups in `docs/ideas/hud_overhaul_mockups/` (outside the app, dummy data, no scripts that touch the app), in the style of `docs/ideas/history_graph_mockups/`. The planner may write these (they are documentation, not app source). Each shows the same window at 1440 by 900 in three states: idle, a prompt running with Trace off, a prompt running with Trace on, plus one popover open.

- **Mockup A, command bar on the top edge** (centre), docks on the left and right edges.
- **Mockup B, command bar as a vertical strip** on the right edge above the practice dock.

Built: `mockup_a_command_bar_top.html` and `mockup_b_strip_right.html` (shared `mockup_common.css` and `mockup_common.js`). Double-click either file; the switches at the top change the state, and an address hash such as `#prompt=running&trace=on&pop=rule` presets it.

They use only the design variables. The owner picks one (or says what to change) and answers open items A to G. Only then is the foundation plan written.

## 5. The two plans that follow (what each will contain)

### Plan 1: Foundation (WRITTEN: `ART_TRAINER_HUD_FOUNDATION_PLAN.md`, 45 Find/Replace edits, verified on a scratch copy)

Scoped down from the first idea so it ships and tests on its own. It contains: the command bar (`#command-bar`) holding Rule, Stats, Settings and Notes (the old rule line and the bottom box's utility strip are removed; ids kept so old listeners work), registered as a resting panel (12px bar on the top edge, grows downward), the `T` hotkey (`traceToggle`, only while a prompt runs, presses the Trace button), `panelsRecede` on for fresh starts only, and the docs. **Deferred to Plan 2 steps:** the Prompts and Guides buttons, the popover component, the practice dock, the shared `.panel` frame class, the registration-table refactor of `updateRecedingPanels` (`{ el, edge, openWidth, restWidth, alwaysOpen }`), deleting the bottom box, the 679px rule, and decision F's single frozen-controls function (it moves with the controls it marks).

### Plan 2: Per-panel migration, in this order (each its own small plan)

1. **Prompt card** to a display-only practice dock plus a Prompts popover (the categories and Start practice), because it carries the most special cases.
2. **Perspective** to the Guides popover (the section moves out of the bottom box).
3. **Stats and Settings** to command-bar buttons; the bottom box ends here: shape counts, Strokes, Distance and Corners become rows in a Stats view (Overview), and the bottom box is deleted.
4. **Left dock tidy-up** (brush, zoom, rotation reset, Save, Clear on the shared frame).

Each step is shippable on its own and leaves the app working.

## 6. Dependencies on the plans already written

- The **stroke lock** plan marks the frozen controls through `syncLockControls` (`js/app/19-rules-notes.js`), by the class `.is-locked` on `.prompt-category-chip`, `#prompt-trace-toggle` and the perspective mode buttons. When the prompt card and the perspective section move, the migration plan must keep those three selectors working or update `syncLockControls`, and keep the click guards (`06-prompt-lifecycle.js`, `setPerspectiveMode`) in place. The preferences module also refuses, so a missed selector cannot unfreeze anything, it can only look wrong.
- The **notes list** plan and the **History graph** plan live inside modals and do not move.
- The Stats modal gains the lifetime rows that the bottom box shows today; the History tracker plan does not depend on it.

## 7. Do not (for whoever writes or applies the plans)

- Do not add a score, level, goal or threshold anywhere in the new layout (`PROJECT_OVERVIEW.md` section 1; the stroke lock is the one accepted carve-out).
- Do not show shape counts, Strokes, Distance or Corners anywhere on the main screen.
- Do not add a new colour, radius, shadow, font or easing; ask the owner first if nothing fits.
- Do not make the layout depend on touch.

## 8. Next step

The owner chooses between mockups A and B (or sends changes) and answers open items A to G. Then the planner writes Plan 1 to Find / Replace precision.
