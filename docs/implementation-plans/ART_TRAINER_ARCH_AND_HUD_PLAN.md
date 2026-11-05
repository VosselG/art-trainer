# Arch prompts and HUD overhaul

Status: implemented 2026-11-03. Verified in the browser pane: an arch prompt renders, a synthetic traced stroke completes it, the card tally shows it, and the new HUD works with the drawer and at phone width.

## 1. Goals

1. **Arches as a traceable prompt shape.** A new `Arch` target that appears in the Shape
   category, can be traced, is scored, counted and learned like the other shapes.
2. **Bottom-right HUD overhaul.** A clearer, more compact panel using the same data and the
   same element ids.

## 2. Arch design

An arch is one open curve, drawn in one stroke from either end.

- **Geometry.** Span `w` (chord) and rise ratio `rho = height / span`.
  - `rho <= 0.5`: a circular segment (shallow arc up to a semicircle).
  - `rho > 0.5`: a semicircle on straight legs (a doorway arch), legs of length
    `(rho - 0.5) * w`.
  - Rotated by `theta` (0-360, apex direction). The shape is mirror-symmetric, so the
    rotation period is 360.
- **Target.** `family: 'primitive'`, `targetType: 'Arch'`, `reference.contours` holds one
  open contour of evenly spaced points. `match` carries `sizeCssPx` (span), `riseRatio`,
  `aspectRatio` (elongation, always >= 1) and a 360-degree `rotation`.
- **Scoring.** Reuses the existing outline scorer in `attempt-evaluator.js` (coverage both
  ways, boundary RMS, length ratio). Open contours align by resampled centroid so uneven
  point density cannot shift the match. No new evaluator and no new completion path:
  a stroke that is accepted completes the prompt exactly as for the other primitives.
- **Bins.** Size 0-2 (`<60`, `<100`, larger), rise 0-3 (`<0.25`, `<0.45`, `<0.6`, taller),
  rotation 24 bins of 15 degrees. Feature keys follow the existing `shape|Type|...` format
  and are whitelisted in `adaptive-practice-stats.js` so stored learning data stays valid.
- **Selection.** Arch is added to the Shape category's primitive pool, to the adaptive
  cells (so under-practised arches get targeted) and to the completed-prompt breakdown.
  Arch is excluded from relationship and composition prompts, and is not live-recognised:
  the HUD shape counters stay recognition-based (triangle / square / circle).

## 3. HUD design

Same data, same ids (`shape-row-*`, `count-*`, `practice-row-*`, `utility-*`), same drawer
behaviour. New structure and styling:

- **Utility strip.** Larger icon buttons with real SVG icons (prompts, relationships,
  history, settings) and tooltips, instead of the glyph/letter buttons.
- **Shapes.** One row of three compact tiles (icon over count) instead of three stacked rows.
- **Practice.** Labelled rows (name left, value right) for strokes, distance and corners.
- Group labels, even spacing, a subtle selected state, and a gentler count flash.
- Narrow-screen fallback kept.

## 4. Files

`js/prompt-generator.js`, `js/prompt-geometry.js`, `js/attempt-evaluator.js`,
`js/adaptive-practice-stats.js`, `js/prompt-stats.js`, `js/main.js`, `index.html`,
`css/style.css`, tests, `docs/PROJECT_OVERVIEW.md`.

## 5. Tests

Arch target geometry and bins, descriptor keys valid for the adaptive store, scoring
(accepts a good trace, rejects an upside-down, wrong-size or wrong-rise arch), generator
determinism, adaptive cells, tally, HUD markup/ids, and the full existing suite.

## 6. Follow-up (2026-11-03): arch category, start dot, drawer polish

- **Arch category.** The prompt card has an Arch chip (Line / Shape / Angle / Arch / Mixed). Arch
  prompts are 2D only, arches are kept out of Shape (closed shapes and relationships) and appear in
  Mixed. Learning data still files arches under `shape`. The session and backup codecs accept the
  `arch` category.
- **Start dot.** Like straight lines, an arch has a dot on the foot to begin from. Starting at the
  other foot is rejected (`arch-direction`, shown as "start at the dot"). An arch is graded one
  stroke at a time, so a wrong-way attempt does not sink a good retry.
- **Statistics drawer.** Same views and data, restyled: nearly opaque shell (canvas strokes no
  longer show through), segmented tabs, a hero figure, coverage rows with fill meters, a scrollbar
  gutter, calmer rows and section headings. The prompt card is nearly opaque too.
- **Scoring forgiveness (planned, 2026-11-03).** Arch-only thresholds (`OUTLINE_ARCH`) so honest
  hand-drawn arches pass more often; closed shapes keep `OUTLINE_CLOSED`. See
  `docs/implementation-plans/ART_TRAINER_ARCH_SCORING_FORGIVENESS_PLAN.md`.
