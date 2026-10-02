# Phase 6 Implementation Report — Shape Variation Telemetry

## Scope implemented

Phase 6 implements the three approved variation dimensions:

1. **Shape size tracker**
2. **Shape rotation tracker**
3. **Shape proportion / aspect-ratio tracker**

It also implements the read-only Variation Inspector described in the approved plan so the measurements can be inspected before the later coverage phase.

## Philosophy preserved

This system records factual exposure only. It does not add:

- skill scores
- goals
- milestones
- achievements
- streaks
- coaching targets
- coverage percentages

## Recognition separation

Primitive recognition remains authoritative. Variation measurement is attached only after a primitive has already passed the existing classifier gates.

A variation-measurement failure does not reject an otherwise recognized primitive.

## Size

Canonical measurement:

`sizeWorld = sqrt(convexHullArea)`

When capture scale is consistent:

`sizeCssPx = sizeWorld * medianCaptureScale`

Size is therefore based on apparent/input-space scale and is not inflated or reduced merely by camera zoom.

For multi-stroke shapes, a capture-scale spread greater than 5% causes CSS size telemetry to be skipped rather than fabricated. Recognition, rotation, and proportion remain available.

Size histograms use four logarithmic bins per doubling:

`floor(log2(sizeCssPx) * 4)`

## Rotation

Rotation obeys primitive symmetry:

- near-square: side orientation modulo 90°
- elongated rectangle: long axis modulo 180°
- near-circle: geometrically undefined orientation
- ellipse: long axis modulo 180°
- scalene/isosceles triangle: stable apex direction over 360°
- near-equilateral triangle: equivalent apex directions collapse modulo 120°

Defined rotation histograms use 5° bins and are stored separately by rotation mode/domain.

## Proportion

Canonical measurement:

`aspectRatio = minAreaRect.long / minAreaRect.short`

This is rotation invariant, scale invariant, and always >= 1.

Histograms use eight logarithmic bins per doubling:

`floor(log2(aspectRatio) * 8)`

Triangles also keep a compact secondary longest-side / shortest-side aggregate for potential future analysis. It is not part of coverage yet.

## Future coverage compatibility

Phase 6 stores sparse joint cells representing actually encountered combinations of:

- size bin
- rotation mode/bin (or genuine round-undefined state)
- proportion bin

This is factual occupancy/count data only. No coverage denominator or percentage is calculated yet.

## Storage

New isolated key:

`art-trainer-shape-variation-stats`

Schema version: `1`

Existing keys remain untouched:

- `art-trainer-shape-counts`
- `art-trainer-practice-stats`
- drawing persistence keys

Corrupt variation storage is never silently overwritten. Persistence failures do not stop drawing or primitive counting.

## Clear Canvas

Clear Canvas continues to delete drawable history only. It preserves:

- Triangle / Square / Circle counts
- stroke count
- stroke distance
- corner/angle telemetry
- shape variation telemetry

## Variation Inspector

Clicking Triangle, Square, or Circle in the existing HUD opens a small read-only inspector showing:

- variation sample count
- apparent-size observed range + distribution
- symmetry-correct rotation samples/distributions
- proportion observed range + distribution

The inspector has no animation loop and costs effectively zero CPU while closed.

## Verification

Phase 6 adds dedicated tests for:

- size scaling law
- zoom-invariant apparent size
- rectangle/square rotational symmetry
- circle/ellipse orientation policy
- triangle orientation metadata
- multi-zoom size unavailability
- sparse histogram/cell persistence
- corrupt/quota storage safety
- Worker result propagation/equivalence
- nested multi-shape geometry separation
- runtime primitive-count + variation integration
- Clear Canvas preservation

All previous recognition/corner/rendering/persistence regression gates remain required.
