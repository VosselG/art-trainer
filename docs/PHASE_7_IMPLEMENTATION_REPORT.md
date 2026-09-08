# Phase 7 Implementation Report

## Scope implemented

Phase 7 implements exactly the approved three systems:

1. **Stroke direction tracker**
2. **Coverage percentages**
3. **Coverage heatmaps / motor-vocabulary maps**

The settings/reset menu remains roadmap-only for a later phase.

## Stroke direction tracker

- Runs only when a stroke finishes; no continuous analysis loop.
- Captures the same accepted CSS/input-space motion used by lifetime distance telemetry.
- Pan movement during an open stroke is excluded and creates a temporary direction-subpath break.
- Extracts meaningful straight-ish runs using conservative simplification plus line-fit/path/deviation checks.
- Rejects smooth sweep/circle behavior rather than interpreting curvature as many directions.
- Uses the full directed 0–360° domain in 5° bins (72 bins).
- Persists both run counts and straight-run distance under the isolated key:
  - `art-trainer-stroke-direction-stats`
- Direction history honestly starts at zero when Phase 7 is installed.

## Coverage percentages

Coverage is derived at inspector-render time and is never stored as a score.

Implemented:

- stroke direction coverage: occupied / 72 direction bins;
- corner-angle coverage: occupied / 6 existing angle ranges;
- shape rotation coverage per symmetry-aware rotation mode;
- shape size observed-span fill;
- shape proportion observed-span fill;
- joint size × rotation × proportion occupancy using Phase 6 sparse cells;
- joint-eligible sample count shown separately.

No universal "art coverage" score was added.

## Motor-vocabulary maps

### Stroke inspector

Click the lifetime stroke-count row or corner-count row to open the Motor Vocabulary inspector.

It shows:

- straight-run lifetime count;
- straight-run lifetime distance;
- direction coverage percentage;
- 72-bin radial direction rose;
- corner-angle coverage;
- six-range corner distribution.

Direction tooltips use factual domain wording such as:

`12 runs · 45–50° · 2.4 m`

### Shape inspector

Existing Triangle / Square / Circle inspectors now additionally show:

- size span fill;
- proportion span fill;
- symmetry-specific rotation coverage;
- joint variation-space occupancy;
- joint-eligible sample count;
- size × rotation heatmaps for each stored rotation mode;
- an explicit undefined-orientation lane for round circles.

Heatmap tooltips keep the previously approved count-first format:

`3 samples · 64–76 px · 35–40°`

## Performance behavior

- no idle animation loop added;
- direction analysis runs only at stroke completion;
- coverage is derived only when an inspector opens/updates;
- maps are DOM/SVG-rendered only while their inspector is open;
- existing event-driven idle CPU/GPU behavior is preserved.

## Packaging

The Phase 7 replacement ZIP contains **no `.git/` directory**. `.gitignore` remains because it is a normal repository file, not Git history/metadata.

## Verification / benchmark notes

Representative Phase 7 benchmarks in the test environment:

- 2,000-point straight-ish direction analysis: ~0.6–0.8 ms per completed stroke
- 720-point circle rejection: ~0.2–0.3 ms per completed stroke
- large synthetic shape-coverage derivation (thousands of sparse joint cells): ~17 ms, only when the relevant inspector is rendered

Existing recognition regression remained unchanged:

- cluster suite: 13 / 13
- HUD corpus: 100% precision / 100% recall
