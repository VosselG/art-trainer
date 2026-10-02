# Art Trainer — Phase 7.1 HUD Stats Drawer UI Implementation Plan

## Status

**Planning only. No application code should be changed until this plan is approved.**

This phase is a UI/interaction refactor of already-existing statistics. It does not change recognition, telemetry semantics, coverage mathematics, counters, saved data, or drawing behavior.

---

# 1. Why this phase exists

Phase 7 successfully added:

- stroke direction tracking
- corner-angle coverage
- shape coverage percentages
- shape motor-vocabulary heatmaps

But the current inspector UI has two problems.

## Problem A — Stroke and Corner appear to open the same inspector

They currently do open the same underlying `practice-inspector` panel.

The click handlers technically pass different focus values:

- Stroke -> `openPracticeInspector('direction')`
- Corner -> `openPracticeInspector('angles')`

But the panel renders **both sections at the same time**, regardless of which row was clicked.

So the selection highlight changes, but the displayed information is effectively the same.

That is confusing because each HUD statistic should feel like it owns the information it reveals.

## Problem B — Shape inspectors are now too tall

The shape inspector currently stacks all of these vertically:

1. sample count
2. apparent-size distribution
3. rotation distribution
4. proportion distribution
5. coverage summary
6. size x rotation heatmaps

This made sense when the inspector was small, but Phase 7 added enough information that the inspector now exceeds comfortable viewport height.

The result is vertical scrolling in an app whose main experience is supposed to be an uninterrupted drawing surface.

The statistics UI should feel like an extension of the HUD, not like a document laid over the canvas.

---

# 2. Design goal

Convert the current separate floating inspectors into **one compact right-side HUD drawer system**.

Conceptually:

```text
Canvas

                                      +----------------------+ +----------+
                                      |                      | | Triangle |
                                      |    Stats drawer      | | Square   |
                                      |                      | | Circle   |
                                      |    selected view     | |----------|
                                      |                      | | Strokes  |
                                      |                      | | Distance |
                                      |                      | | Corners  |
                                      +----------------------+ +----------+
                                                              HUD
```

The existing HUD remains the permanent compact readout.

When a clickable HUD row is selected, a drawer appears immediately **to the left of the HUD**, visually forming one connected bottom-right UI cluster.

Because the HUD itself sits against the right edge, the whole stats system still visually originates from the right side of the application.

---

# 3. Core interaction model

There should be exactly **one inspector shell**.

The shell changes content according to the selected HUD item.

Supported inspector modes:

```text
triangle
square
circle
stroke-direction
corner-angles
```

The lifetime distance row remains informational for now because there is no dedicated distance-distribution system yet.

Clicking a selected row again may close the drawer.

Clicking another selectable row switches the drawer directly to that view without closing/reopening it.

The `x` button always closes the drawer.

Pressing `Escape` while the drawer owns focus should also close it.

---

# 4. HUD behavior

## 4.1 Permanent HUD stays compact

Keep the current bottom-right HUD structure:

- Triangle
- Square
- Circle
- Stroke count
- Stroke distance
- Corner count

Do not move lifetime numbers into the drawer.

The HUD remains the always-visible factual summary.

## 4.2 Clickable rows

Clickable:

- Triangle
- Square
- Circle
- Stroke count
- Corner count

Non-clickable for now:

- Stroke distance

Distance can become clickable later if a distance-distribution/history view is added.

## 4.3 Selected state

Only one row can be selected at once.

Examples:

```text
[ Triangle ] <- selected
  Square
  Circle

  Strokes
  Distance
  Corners
```

or:

```text
  Triangle
  Square
  Circle

  Strokes
  Distance
[ Corners ] <- selected
```

The selected treatment should remain subtle:

- opacity increase
- very light background or border treatment if necessary
- no bright game-like highlight

---

# 5. Drawer layout

## 5.1 Position

Create a shared container such as:

```text
.stats-cluster
    .stats-drawer
    .shape-hud
```

The cluster is anchored:

- bottom: 24px
- right: 24px

The HUD remains on the right.

The drawer appears on its left with a small 8–12px gap, or visually connected with a shared seam if that looks cleaner.

Recommended desktop drawer width:

**360–420px**

Prefer approximately **390px** as the initial target.

## 5.2 Height

The drawer should **not grow according to all available statistics**.

Target usable height:

- approximately 360–460px on normal desktop displays
- never larger than viewport-safe bounds

Crucially, the design should avoid needing to scroll just because every shape statistic exists.

The solution is not primarily `overflow-y: auto`.

The solution is **subviews**.

## 5.3 Internal scrolling policy

Normal desktop use:

**No vertical scrolling.**

Emergency fallback only:

If the viewport is exceptionally short, internal drawer scrolling is allowed rather than page scrolling.

The browser page/body itself must never become scrollable because an inspector is open.

---

# 6. Shape drawer design

Triangle, Square, and Circle should share the same shape-inspector structure.

Instead of stacking every chart vertically, divide the information into **three compact views**.

## View A — Overview

Default view when clicking a shape.

Show:

- shape name
- recorded sample count
- size coverage
- rotation coverage
- proportion coverage
- joint coverage / occupied variation cells
- observed size range
- observed proportion range
- rotation defined/undefined summary where relevant

Conceptually:

```text
Triangle                                     x

Samples                               438

Coverage
Size span                            72%
Rotation                             61%
Proportion span                      48%
Joint cells                    84 occupied

Observed
Size                         42 - 381 px
Proportion                 1.01 - 2.84:1
Rotation                         0 - 360°
```

This is the fast factual summary.

No heatmap needs to appear here.

## View B — Distributions

Show the existing histogram-style information:

- apparent size bars
- rotation bars/modes
- proportion bars

Keep the current hover tooltips:

```text
2 samples · 215–256 px
1 sample · 85–90°
3 samples · 1.09:1–1.19:1
```

This view should fit in the drawer because the coverage and heatmap sections are no longer stacked beneath it.

## View C — Map

Show only the motor-vocabulary heatmap(s).

For example:

```text
Size x rotation

[ heatmap ]

orientation mode / undefined lane info
```

If multiple orientation modes need separate maps, show them in a compact vertically stacked layout only if they fit.

If not, use a small mode selector inside the Map view rather than stacking multiple full heatmaps.

Examples:

- Rectangle direction
- Square symmetry
- Undefined / round

The goal is to show **one coherent map at a time**, not all maps simultaneously.

---

# 7. Shape inspector navigation

Use a tiny three-option segmented navigation immediately under the inspector header:

```text
[ Overview ] [ Distribution ] [ Map ]
```

or shorter:

```text
[ Summary ] [ Range ] [ Map ]
```

Preferred labels:

- **Overview**
- **Distribution**
- **Map**

These are descriptive rather than gamified.

The current selected subview should remain while switching Triangle -> Square -> Circle if practical.

Example:

1. user views Triangle -> Map
2. user clicks Square
3. drawer remains on Square -> Map

This makes shape comparison much faster.

If a requested subview is unavailable due to no samples, show an honest empty state instead of automatically switching tabs.

---

# 8. Stroke row behavior

Clicking the Stroke count row should open a **Stroke Direction** drawer.

It should no longer display corner-angle information.

Contents:

```text
Stroke directions                              x

Straight runs                          8,492
Straight-run distance                  2.41 km
Direction coverage                 48 / 72 · 67%

              direction rose

0° right · 90° down · 180° left · 270° up
```

This view owns:

- straight-run count
- straight-run distance
- direction coverage percentage
- radial direction map

Nothing about corner angles should appear here.

---

# 9. Corner row behavior

Clicking the Corner count row should open a **Corner Angles** drawer.

Contents:

```text
Corner angles                                  x

Lifetime corners                       12,842
Angle coverage                       6 / 6 ranges

0–30°       [===========]              421
30–60°      [================]        1,204
60–90°      [====================]    3,891
90–120°     [==============]          2,485
120–150°    [=======]                   804
150–180°    [===]                       192
```

This view owns:

- lifetime corner count
- angle coverage
- angle distribution bars

Nothing about stroke directions should appear here.

This directly fixes the current “both buttons show the same thing” issue.

---

# 10. Why use one drawer instead of multiple inspectors

A single drawer gives the statistics UI one stable spatial location.

Benefits:

- no panel jumping around
- no competing overlays
- no tall shape inspector
- no page scrolling
- easier mental model
- easier future Settings integration
- simpler focus management
- only one overlay can ever be active

It also naturally accommodates the future Settings menu:

```text
HUD row -> stats drawer
gear -> settings drawer
```

The same right-side interaction language can be reused later without adding another unrelated UI system.

---

# 11. Drawer animation

Keep animation subtle and short.

Recommended:

- 100–150ms
- opacity fade + very small horizontal translation

Example conceptual transition:

```text
closed: translateX(10px), opacity 0
open:   translateX(0),    opacity 1
```

Do **not** animate width from 0 to full width; that causes needless layout work and can look overly UI-heavy.

Respect `prefers-reduced-motion`.

---

# 12. Canvas interaction

The drawer and HUD occupy only their own UI region.

They must not create a full-height invisible overlay over the canvas.

Rules:

- drawer `pointer-events: auto`
- canvas remains usable everywhere outside drawer/HUD
- tooltips remain `pointer-events: none`
- no modal backdrop
- opening statistics does not pause drawing
- drawing can continue while the drawer is open

If drawing begins underneath an already-open drawer, do nothing special; the drawer remains open.

---

# 13. Backdrop blur and resource behavior

The existing Phase 3 optimization disables expensive backdrop blur while drawing/panning.

The new drawer must participate in the same behavior.

When idle:

- drawer can use the current panel/glass visual language

During:

- drawing
- panning
- camera preview

remove live `backdrop-filter` from the drawer just like the HUD/toolbar.

Do not introduce:

- animation loops
- observers that constantly poll layout
- continuous chart rendering
- Canvas/WebGL chart surfaces

All inspector visualizations remain DOM/SVG-based and only rerender when statistics change or selection changes.

---

# 14. Tooltip behavior

Preserve the current exact-value tooltips.

All charts/maps in the new drawer should continue to expose factual bin values.

Examples:

```text
1 sample · 85–90°
2 samples · 215–256 px
12 runs · 45–50° · 2.4 m
421 corners · 0–30°
```

Tooltip rules:

- hover on desktop
- keyboard focus where the item is focusable
- existing pin/select behavior should be preserved if already implemented
- tooltip must remain within the viewport
- switching drawer views clears any pinned/stale tooltip
- closing drawer clears tooltip

---

# 15. Responsive behavior

## Desktop / normal laptop widths

Use attached drawer + HUD:

```text
[ drawer ][ HUD ]
```

## Narrow screens

When there is not enough horizontal room for both:

The drawer should become a bottom/right overlay that sits **above** the HUD rather than forcing horizontal overflow.

Possible breakpoint:

`max-width: ~700px`

At narrow widths:

- drawer width: `calc(100vw - 32px)`
- right: 16px
- bottom: HUD height + spacing
- max-height constrained to available viewport

Subview design still prevents unnecessary tall content.

Do not hide statistics merely because the screen is small.

---

# 16. DOM architecture

Replace the two current inspector sections:

```text
#variation-inspector
#practice-inspector
```

with one shared shell, conceptually:

```html
<div id="stats-cluster">
  <aside id="stats-drawer" hidden>
    <header>
      <div id="stats-eyebrow"></div>
      <div id="stats-title"></div>
      <button id="stats-close">x</button>
    </header>

    <nav id="stats-subnav"></nav>

    <div id="stats-content"></div>
  </aside>

  <div id="shape-hud">...</div>
</div>
```

Exact DOM can differ if a less disruptive implementation is cleaner.

Main architectural requirement:

**one inspector shell, one active mode.**

---

# 17. UI state model

Replace the split state:

```text
selectedVariationShape
practiceInspectorOpen
focus
```

with one explicit state object.

Conceptually:

```js
statsDrawerState = {
  mode: null | 'shape' | 'stroke-direction' | 'corner-angles',
  shape: null | 'Triangle' | 'Square' | 'Circle',
  shapeView: 'overview' | 'distribution' | 'map'
}
```

Advantages:

- impossible to open both inspectors
- simpler row selection logic
- click behavior becomes deterministic
- much easier to add Settings later

Potential future extension:

```text
mode: 'settings'
```

without redesigning the shell.

---

# 18. Render architecture

Create dedicated render functions rather than one combined practice renderer.

Recommended structure:

```text
renderStatsDrawer()

renderShapeOverview(shape)
renderShapeDistribution(shape)
renderShapeMap(shape)

renderStrokeDirectionView()
renderCornerAngleView()
```

Avoid a giant function with many conditionals.

Each renderer should read existing telemetry snapshots; it must not mutate them.

---

# 19. Updating live statistics while drawer is open

When a new event changes telemetry:

- update HUD normally
- if the currently open drawer displays affected information, rerender only that active view

Examples:

New corner:

- HUD corner count updates
- if Corner Angles drawer is open, refresh its bars
- do not rerender Triangle inspector

New recognized Triangle:

- Triangle HUD count updates
- variation storage updates
- if Triangle drawer is currently open, refresh current Triangle subview
- if Square is open, do nothing

This minimizes unnecessary DOM work.

---

# 20. Coverage display wording

Continue to treat coverage as descriptive exposure, never as a score.

Prefer:

```text
Rotation coverage     12 / 18 · 67%
```

rather than:

```text
Rotation mastery      67%
```

For observed-span metrics, retain explanatory wording where needed so a falling percentage is not interpreted as regression.

The Overview view is a good place for one quiet explanatory line:

> Coverage describes recorded variation, not drawing quality.

Do not repeat that note in every subview.

---

# 21. Shape heatmap layout

The current heatmap area is one of the reasons the inspector became tall.

In the new dedicated Map view:

- give the heatmap most of the available panel space
- reduce surrounding explanatory text
- put mode/range information in a compact header
- horizontal scrolling is acceptable if bins genuinely require it
- vertical page scrolling is not

Potential layout:

```text
Map

Mode: Rectangle direction 0–180°

        rotation ->
size    [.........................]
  |     [.........................]
  v     [.........................]
        [.........................]

Observed cells: 42
```

If Circle has a round/undefined orientation lane, display it clearly rather than trying to force it into an angle.

---

# 22. No data / partial data states

Every drawer view must work from zero history.

Examples:

## Shape with no Phase 6+ samples

```text
Triangle
0 recorded variation samples

No size data yet.
No rotation data yet.
No proportion data yet.
```

## Circles with size/proportion but undefined rotation

Do not say rotation = 0°.

Say:

```text
Rotation
0 defined · 14 round/undefined
```

## Stroke directions before Phase 7

```text
Straight runs: 0
Direction coverage: 0 / 72
```

No fake reconstruction from previous lifetime stroke count.

---

# 23. Accessibility

- HUD selectable rows remain native `<button>` elements.
- Selected row gets `aria-pressed="true"` or equivalent selected semantics.
- Shape subview controls are native buttons.
- Drawer receives an accurate accessible label based on current mode.
- Close button remains keyboard accessible.
- Charts/maps expose meaningful `aria-label` values.
- Hover-only information should also be available through focus where practical.
- Opening the drawer should not forcibly steal focus from drawing unless opened via keyboard.

---

# 24. Existing data/storage compatibility

This phase should require **zero storage migration**.

Do not change:

- `art-trainer-shape-counts`
- practice-stats schema
- stroke-direction-stats schema
- shape-variation-stats schema
- saved drawing format

The drawer is only a different view over existing data.

This significantly lowers implementation risk.

---

# 25. Testing plan

## 25.1 Selection routing

Verify:

- Triangle opens Triangle drawer
- Square opens Square drawer
- Circle opens Circle drawer
- Stroke opens Stroke Direction only
- Corner opens Corner Angles only
- Distance does nothing

## 25.2 Single-shell invariant

At no point should both old inspectors or multiple drawers exist visibly.

Verify switching directly:

```text
Triangle -> Corners -> Square -> Strokes
```

without stale content.

## 25.3 Shape tabs

For every shape:

- Overview works
- Distribution works
- Map works

Switching shape preserves selected subview where appropriate.

## 25.4 No page scrolling

At typical sizes:

- 1920x1080
- 1440x900
- 1366x768
- 1280x720

opening any inspector must not change document/body scroll height.

## 25.5 Narrow viewport

Verify fallback layout does not overflow horizontally and remains usable.

## 25.6 Live refresh

With the relevant drawer open:

- draw straight stroke -> direction view refreshes
- draw corner -> angle view refreshes
- draw recognized shape -> selected shape view refreshes

## 25.7 Performance

Confirm:

- idle CPU remains 0 / effectively idle
- no new `requestAnimationFrame` loop
- no polling interval
- opening drawer produces only finite DOM work
- closed drawer produces no ongoing work

## 25.8 Regression suite

Re-run all existing Phase 7 tests:

- recognition
- shape variation
- direction telemetry
- corner analysis
- persistence
- runtime smoke
- camera rendering
- coverage analysis

---

# 26. Implementation order

Recommended order:

## Step 1 — Introduce unified drawer state

Do this without changing visuals yet.

Verify all HUD rows route to correct states.

## Step 2 — Build shared stats drawer shell

Move inspector anchoring into HUD cluster.

## Step 3 — Split Stroke and Corner views

This fixes the current confusing behavior first.

## Step 4 — Build Shape Overview view

Move summary + coverage into it.

## Step 5 — Build Shape Distribution view

Move size/rotation/proportion histograms.

## Step 6 — Build Shape Map view

Move heatmaps into their own dedicated space.

## Step 7 — Add shape subview navigation

Preserve selected subview across shape switching.

## Step 8 — Responsive behavior

Ensure drawer remains viewport-safe without page scrolling.

## Step 9 — Tooltip/focus regression pass

Verify all existing hover data survived the refactor.

## Step 10 — Full test suite and package

Remove `.git/` from output ZIP as required by the project packaging policy.

---

# 27. Files likely to change

Expected:

- `index.html`
  - consolidate two inspector DOM structures
  - add shared drawer shell/subview controls
  - wrap HUD + drawer as one cluster if useful

- `css/style.css`
  - HUD cluster layout
  - drawer positioning
  - subview navigation
  - responsive fallback
  - selected-row treatment
  - preserve active-drawing blur optimization

- `js/main.js`
  - unified drawer state
  - dedicated render routes
  - distinct Stroke and Corner inspector behavior
  - shape subview navigation
  - targeted live refresh logic

Tests:

- update main runtime smoke tests
- add drawer routing tests if useful

No analytics/storage modules should need modification.

---

# 28. What this phase intentionally does NOT do

Do not implement yet:

- Settings menu
- reset buttons
- historical statistics
- shape relationship/combinations
- additional telemetry
- draggable/resizable panels
- user-configurable drawer dimensions
- theme settings
- arbitrary chart customization

The UI should remain purpose-built around what the trainer currently knows.

---

# 29. Future Settings compatibility

The upcoming Settings feature should use this same right-side UI language.

Later we can add a small gear button associated with the HUD.

Clicking it would set:

```text
statsDrawerState.mode = 'settings'
```

and reuse the same drawer shell.

Settings planned later:

- reset Triangle count/data
- reset Square count/data
- reset Circle count/data
- reset stroke count
- reset stroke distance
- reset corner/angle telemetry
- reset stroke-direction telemetry
- reset shape-variation/coverage telemetry
- master reset of all lifetime counters/telemetry

This is deliberately **not part of this UI-refactor implementation** unless separately approved.

---

# 30. Packaging requirement

As previously requested:

**The replacement ZIP must contain no `.git` directory or Git metadata.**

Before packaging:

1. remove `.git/` from the staging copy if present
2. verify archive listing contains no `.git` path
3. do not touch the user's existing repository `.git` directory

The user can then replace application files without accidentally replacing repository history/configuration.

---

# 31. Acceptance criteria

This phase is complete when:

- [ ] There is one stats drawer attached visually to the bottom-right HUD.
- [ ] Opening stats never makes the page itself need vertical scrolling.
- [ ] Stroke row displays only stroke-direction information.
- [ ] Corner row displays only corner-angle information.
- [ ] Triangle/Square/Circle use separate shape views inside the same drawer.
- [ ] Shape information is divided into Overview / Distribution / Map.
- [ ] Existing exact-value tooltips still work.
- [ ] Drawer remains usable on short/narrow screens.
- [ ] Canvas remains interactive outside the HUD/drawer.
- [ ] No telemetry/storage values are changed by the UI refactor.
- [ ] Idle CPU/GPU behavior remains unchanged.
- [ ] Existing regression tests pass.
- [ ] Final ZIP contains no `.git` directory.

---

# 32. Recommendation

Proceed with the unified **HUD-attached right-side drawer**.

The key design decision is not simply moving the current tall panel sideways. That would only relocate the scrolling problem.

The better solution is:

1. use one stable drawer attached to the HUD;
2. give Stroke and Corner genuinely separate views;
3. split shape statistics into **Overview / Distribution / Map** subviews;
4. show only one dense statistical view at a time.

This keeps the canvas visually dominant while still allowing the trainer's telemetry system to become much richer over time.
