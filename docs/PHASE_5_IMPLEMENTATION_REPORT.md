# Phase 5 Implementation Report

## Scope implemented

This phase adds the next telemetry tracker only:

1. **One-stroke corner / angle tracker**

No other learning/telemetry systems were added in this phase.

## User-visible additions

- New HUD counter for **lifetime corners**
- Existing stroke count and stroke distance HUD entries remain unchanged

## Telemetry semantics

A corner is counted only when a single finished stroke contains a meaningful directional change between two straight-ish runs.

That means:

- `L`-like and `V`-like strokes count
- zigzags can count multiple corners
- bare clicks count nothing
- smooth circles/curves count zero corners
- small line wobble is filtered out and does not count as angles

The tracker also stores bucketed lifetime angle counts in these ranges:

- `0-30`
- `30-60`
- `60-90`
- `90-120`
- `120-150`
- `150-180`

## Storage / compatibility

Practice telemetry remains under the same key:

`art-trainer-practice-stats`

The schema was extended from **version 1** to **version 2**.

Backward compatibility rules:

- existing stroke-count + stroke-distance telemetry loads correctly
- older telemetry safely migrates forward in memory
- newly added corner/angle fields begin at **0** for older installs
- lifetime Triangle / Square / Circle counts remain untouched
- Clear Canvas still preserves all lifetime telemetry

## Technical notes

- Corner detection runs on the finished stroke using a dedicated analysis pass
- Analysis is based on the stroke as drawn, scaled into CSS/input space for zoom-invariant thresholds
- RDP-based simplification is used only to reveal intended directional structure
- Straightness checks reject curved segments and noisy line wobble
- Nearby duplicate corner candidates are merged conservatively

## Verification completed

- practice-stats persistence tests
- standalone corner-analysis tests
- main runtime smoke test
- legacy telemetry compatibility checks
- Clear Canvas preservation checks
- zoom invariance checks

All tests passed.

---

## Phase 5.1 corner-detector correction

A false-positive bug was found after real use: curved sides could be broken into several RDP segments and each bend could be interpreted as a separate corner. A rounded triangle-like stroke could therefore produce many fake corners.

The detector now requires **both sides of every candidate corner to pass an independent straight-run test over a meaningful raw-stroke window**.

The straight-run gate checks:

- path-length / chord-length ratio
- orthogonal best-fit-line RMS deviation
- maximum deviation from the fitted line
- directional drift across the run

This means a candidate is rejected when either adjacent side is genuinely curved, even if RDP locally approximates that curve with short line segments.

New regression cases cover:

- mildly shaky but still straight L strokes -> still 1 corner
- curved side + straight side -> 0 corners
- rounded/curved triangle-like closed stroke -> 0 fake corners
- existing straight, V, zigzag, smooth arc, zoom-invariance cases

The practice-stat storage schema and existing lifetime values are unchanged by this correction.
