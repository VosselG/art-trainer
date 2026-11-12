# Hand-test checklist — trim round (dead code, reformat, Reset data, backup reminder, History/Relationships, Shortcuts)

Open `index.html` by double-clicking it. Keep the browser console open (F12 hides the app interface, so use the browser's own dev tools shortcut,
usually Ctrl+Shift+I). Tick each line. Anything that fails: note what you saw and send it to the planner.

## 0. Start-up
- [ ] Page loads, no red errors in the console.
- [ ] Draw a few strokes; counts in the top-left panel go up.

## 1. Prompts (dead-code removal, nothing should look different)
- [ ] Start a prompt, finish it. Start another, Skip it. Try again, Stop. All work.
- [ ] Turn Trace prompt on and off; the guide appears and disappears.
- [ ] Switch prompt category chips (Line, Corner, Arch, 2D Shape, 3D Form, Mixed); prompts change accordingly.

## 2. Settings → Backups
- [ ] "Last backed up" shows "Never · export a backup soon" if you have never exported (or a day count if you have).
- [ ] Click Export all: a file downloads, the row changes to "Today", hovering it shows the exact time.
- [ ] Import all with that file: asks once, downloads a safety copy, page reloads, your stats are still there.

## 3. Settings → Reset data
- [ ] Settings shows Backups, Tracing, Adaptive practice (totals only), then a closed "Reset data" line.
- [ ] Opening it shows Adaptive practice, Shape counts, Practice telemetry, Shape variation, History & relationships, Prompt Randomizer, All telemetry and the footnote. Labels say Rectangle, not Square.
- [ ] Click one reset (for example Stroke count): it asks for a second click and the section stays open. Cancel works. Confirm resets it.
- [ ] Reload and reopen Settings: "Reset data" is closed again.
- [ ] "Reset tracing preferences" still sits in the Tracing section and works. Tracing sliders still change the guide live.

## 4. History
- [ ] Overview: Strokes, Distance, Corners, Lines (hover Lines: line distance), Timeline headed "Since <date>", no footnote.
- [ ] Switching the 7D / 30D / All range and the metric buttons changes the chart.
- [ ] Shapes: three charts. Coverage: "Latest coverage", shape picker, Size / Rotation / Proportion / Overall, then the "Over time" box with its buttons and chart.
- [ ] Prompts: five total rows (hover Completed: 2D / 3D split), "Shown per day", "3D forms".
- [ ] A range with no activity says "No data yet".

## 5. Relationships
- [ ] Overview: big "Relationships" total, "By type" list, "Shape pairs" list. Click a pair: jumps to Pairs.
- [ ] Pairs: containment rows say Rectangle (not Square). Hover rows: tooltips say "relationships".
- [ ] Canvas: hovering △ □ ○ shows the shape name. With an empty canvas it says there are no groups.

## 6. Shortcuts panel
- [ ] The top-left strip has five equal buttons; the last is "?". Hover: "Shortcuts (?)".
- [ ] Click it: Shortcuts opens. Click again or press Esc: closes.
- [ ] Press `?` (Shift + /) on the canvas: toggles the panel. Typing in a text field never triggers it.
- [ ] Section titles are dimmer; separators and notes are dim; keys are bright; no "or" left.
- [ ] Space / E pan, `[` `]` zoom, F12 hide/show, Ctrl/Cmd+Z clear canvas all still work.

## 7. Wrap-up
- [ ] Shape stats (click Triangle) and Line directions / Corner angles drawers still open and look as before.
- [ ] Console still has no errors after all of the above.
