# Art Trainer — Phase 7.1 HUD Drawer UI Implementation Report

## Implemented

Phase 7.1 replaces the two tall/overlapping statistics inspectors with one shared HUD-attached drawer.

### Unified drawer state

The UI now has one explicit state model with these modes:

- shape
- stroke-direction
- corner-angles

Shape mode also preserves the selected subview:

- Overview
- Distribution
- Map

Switching Triangle -> Square -> Circle keeps the current shape subview.

### HUD-attached layout

The permanent bottom-right HUD remains the compact factual summary. The statistics drawer opens immediately to its left on normal desktop widths, so detailed telemetry no longer adds vertical page height.

On narrow screens the drawer stacks above the HUD and stays constrained to the viewport. The body remains non-scrolling.

### Separate Stroke and Corner views

The Stroke row now owns only:

- straight-run count
- straight-run distance
- direction coverage
- radial direction map

The Corner row now owns only:

- lifetime corner count
- angle coverage
- corner-angle distribution

The previous confusing behavior where both rows displayed the same combined panel is removed.

### Shape subviews

Each primitive uses the same drawer shell.

#### Overview

Shows compact factual summaries:

- recorded variation samples
- size span coverage
- proportion span coverage
- rotation coverage
- joint variation-space occupancy
- observed size range
- observed proportion range
- defined/undefined rotation counts

#### Distribution

Contains the existing exact-value histograms for:

- apparent size
- rotation/orientation modes
- proportion

Existing hover tooltip wording is preserved, including count-first labels such as:

- `1 sample · 85–90°`
- `2 samples · 215–256 px`
- `3 samples · 1.09:1–1.19:1`

#### Map

Shows one size × rotation motor-vocabulary heatmap at a time. If a shape has multiple orientation modes, a compact selector switches the displayed map instead of stacking every map vertically.

Round-circle samples retain the factual undefined-orientation lane.

### Interaction details

- Clicking the selected HUD row again closes the drawer.
- Clicking another selectable HUD row switches the existing drawer in place.
- The close button closes the drawer.
- Escape closes the drawer.
- No modal backdrop is introduced; the canvas remains usable outside the HUD/drawer region.
- Pinned/hover tooltips are cleared when the drawer view changes or closes.

### Resource behavior

The drawer is event-driven only. No requestAnimationFrame loop, polling interval, Canvas chart, or WebGL surface was added.

The Phase 3 backdrop-blur optimization was extended to the nested HUD/drawer layout so live blur is disabled during drawing, panning, and camera previews.

### Storage compatibility

No telemetry schema or storage key changed. This phase does not migrate or rewrite:

- `art-trainer-shape-counts`
- `art-trainer-practice-stats`
- `art-trainer-stroke-direction-stats`
- `art-trainer-shape-variation-stats`
- drawing persistence

## Verification

Updated runtime smoke coverage verifies:

- one shared drawer
- Stroke and Corner route to distinct content
- Shape defaults to Overview
- Shape Distribution preserves exact-value hover tooltips
- switching shapes preserves the active shape subview
- close button behavior
- Escape behavior
- existing counters/storage survive unchanged

Existing Phase 7 regression suites were rerun for:

- corner analysis
- coverage analysis
- stroke-direction analysis/stats
- practice stats
- shape variation geometry/boundaries/clustering/stats
- recognition worker/main-thread boundaries
- stroke optimization
- v3 persistence
- spatial index
- camera preview
- viewport math
- runtime smoke
- cluster stress
- HUD stress
- Phase 7 performance

No recognition or telemetry math was changed by this UI phase.

## Packaging

The replacement archive is staged without a `.git` directory. The user's existing repository Git metadata is not part of the replacement package.
