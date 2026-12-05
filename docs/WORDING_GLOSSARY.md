# Wording glossary

Internal keys such as `StraightRun`, `Square`, `angle` are unchanged; this glossary governs only visible text. New UI text must use these terms.

| Concept | Use | Replaces |
|---|---|---|
| Straight line the user draws | **Line** (plural **Lines**) | StraightRun, Straight run(s), Straight-run, Runs |
| Two lines meeting | **Corner** (plural **Corners**). "Angle" is only the degree measurement (Angle coverage, Corner angles) | Angle as a category name |
| 2D rectangle/square | **Rectangle** (shown for the internal `Square` type) | Square, Squares and rectangles |
| Circle/ellipse | **Circle** (tooltip: Circles) | Circles and ellipses |
| 3D shape | **Form** (3D), while **Shape** means 2D only | inconsistent mixes |
| One pen-down-to-pen-up mark | **Stroke**; **Distance** = total drawn distance | Stroke distance (when it means total) |
| A prompt the user finished | **Completed** | Recognized (on the prompt card) |
| Accumulated totals | **Total** | Lifetime, Recorded, Observed |
| How much of a range is filled | **Coverage**, rows named **Size**, **Proportion**, **Rotation** | Size span fill, Proportion span fill, Rotation coverage |
| A shape's turn angle | **Rotation** | orientation, direction (for shapes) |
| Direction of drawn lines | **Direction** (only for lines, the ring) | stroke direction |
| Counted items in shape stats | **shapes** | samples, observations |
| Empty state (no data yet) | **No data yet** | No snapshot, No shapes recorded yet, No combined coverage yet |
| Combined size, proportion and rotation coverage in the shape modal | **Overall** | Combined coverage |
| Settings data resets | **Reset data** (collapsed section); section **History & relationships** (was "Phase 8 data") | Phase 8 data |
| Time since last Export all | **Last backed up** | Last export request |
| Relationship counts | **relationships** | observations |
| A practice rule the user sets (its strokes are counted) | **Rule**, with its **strokes** count | — |
| The modal view for rules | **Rules** | — |
| Rules that reached their stroke goal or were released | **Past rules** (a released rule is tagged **Not counted**, with **reset at 24/100**) | — |
| Making a rule, which also locks it | **Lock rule** (there is no Start rule, Start new rule, Stop rule or Save wording) | Start rule, Stop rule |
| A short note the user writes about something noticed | **Insight** | — |
| What is written in the notes box (hold the right button still). Stored internally as an insight (key `insights`); listed under the strip at the bottom of the notes box | **Note** | — |
| The soft ring that travels out when a prompt is completed | **Ripple** (setting: **Ripple when a prompt is completed**) | — |
| The Settings group for the drawing canvas | **Canvas** (group note: Visual only) | — |
| The card that offers things to draw, its title when no prompt is running, and its HUD button | **Prompts** (reset row: **Prompt statistics**) | Prompt Randomizer, Randomizer, What should I draw? |
| Confirming a reset or a delete | the first click shows **Cancel** and the action's name again in red (**Reset**, **Delete**); it waits, with no timer | Confirm delete |
| The three new prompt chips | **Spiral**, **Figure-8**, **Parallel lines** (one chip each). Internal keys `spiral`, `figure8`, `parallel`, `Spiral`, `Figure8`, `ParallelLines` are unchanged. `scurve` and `SCurve` are kept only so old saves and backups load (the S-curve chip was removed). "Pattern" is not shown anywhere; the key `pattern` is only the internal name for "any of the three" (used by Mixed) | — |
| **Rule suggestion** | The ghost text shown in an empty wording box of the Rules view. It changes each time the stats modal is shown. It is not stored and not clickable | Built-in rules, Presets |
| **Speed brush** | The Settings → Brush option: the line gets thinner the faster it is drawn, from the selected brush size down to a quarter of it | Velocity brush |
| **Pen pressure** | The Settings → Brush option: with a pen, the line gets thicker the harder you press, up to the selected brush size | Pressure brush |
