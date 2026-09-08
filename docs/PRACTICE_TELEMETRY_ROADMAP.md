# Practice Telemetry Roadmap

The telemetry system records factual practice/exposure. It does **not** create goals, milestones, XP, achievements, streak pressure, grades, or completion targets.

## Completed checklist

- [x] Primitive lifetime counts — Triangle / Square / Circle
- [x] Lifetime stroke count
- [x] Lifetime stroke distance
- [x] One-stroke corner / angle tracker
- [x] Shape variation tracker
  - [x] size
  - [x] rotation
  - [x] aspect ratio / proportion
- [x] Stroke direction tracker
- [x] Coverage percentages
- [x] Coverage maps / motor-vocabulary visualizations
  - [x] angle distribution
  - [x] direction distribution
  - [x] shape size × rotation maps
  - [x] aspect-ratio distribution
- [x] HUD-attached inspector drawer
- [x] Settings / telemetry reset menu
  - [x] independent Triangle / Square / Circle count resets
  - [x] independent stroke count and stroke distance resets
  - [x] corner / angle reset
  - [x] stroke-direction reset
  - [x] per-primitive shape-variation reset
  - [x] history-only reset
  - [x] shape-relationship reset
  - [x] master telemetry reset that preserves the drawing
- [x] Historical statistics
  - [x] local-day factual aggregates
  - [x] 7D / 30D / All views
  - [x] stroke, distance, corner, straight-run and primitive history
  - [x] cumulative coverage snapshots over time
  - [x] compact display-only weekly/monthly aggregation for long histories
- [x] Shape spatial-relationship / combination tracker
  - [x] contains
  - [x] overlaps
  - [x] touches
  - [x] nearby
  - [x] six primitive-pair families
  - [x] directional containment (for example, Square contains Circle)
  - [x] current-canvas connected combination groups

## Telemetry semantics

### Lifetime stroke count

A stroke is counted once when a completed drawing gesture contains a non-zero accepted path. A bare click does not count. Recognition success or failure is irrelevant.

### Lifetime stroke distance

Distance is accumulated from accepted drawing motion in CSS/input space before RDP simplification. Camera zoom therefore does not multiply or divide the statistic. Pan/zoom motion itself does not count.

The canonical stored value is CSS pixels. The HUD converts that value using the CSS reference conversion (96 CSS px/in) and displays cm, m, or km for readability. This is a stable reference distance, not a calibrated measurement of physical hand travel.

### Corner / angle telemetry

A corner is counted only when a single continuous stroke contains a meaningful directional change between two straight-ish runs. Tiny hand wobble does not count, and smooth curves/circles do not count.

Stored lifetime angle buckets:

- 0–30°
- 30–60°
- 60–90°
- 90–120°
- 120–150°
- 150–180°

### Shape variation telemetry

Every successfully recognized Triangle, Square/rectangle, and Circle/ellipse can contribute:

- apparent size — `sqrt(convex hull area)` converted to CSS/input-space scale when capture scale is trustworthy;
- symmetry-aware rotation/orientation;
- minimum-area-rectangle aspect ratio;
- sparse size × rotation × proportion joint cells.

Round circles have genuinely undefined rotation rather than fabricated angle noise. Multi-stroke shapes drawn across materially different zoom levels skip only the untrustworthy size sample.

### Stroke direction telemetry

Meaningful straight-ish runs are extracted from the accepted CSS/input-space drawing path after each completed stroke. Direction is directed over 0–360° in 5° bins, so rightward and leftward execution are different motor motions. Each direction bin stores both run count and straight-run distance. Smooth curves are rejected instead of becoming fake directional samples.

### Coverage

Coverage is **derived telemetry**, not a score and not independently resettable.

Bounded domains use occupied-bin percentages. Unbounded dimensions such as size and aspect ratio use observed-span fill: occupied bins divided by bins between the current observed minimum and maximum. Because the observed span can expand, a percentage may decrease without implying lost skill.

### Historical statistics

History begins honestly when the Phase 8 history system first runs. Existing lifetime values are captured as a baseline and are **not** assigned retroactively to prior dates or to the first day.

History is stored as sparse local-calendar daily aggregates. Inactive days are synthesized only for fixed-range rendering and are not persisted. Long `All` views aggregate daily data into weekly/monthly display buckets without destroying the stored daily history.

Resetting a source telemetry domain also removes only its corresponding historical series. A history-only reset preserves current lifetime totals as a new baseline and begins future historical deltas from zero.

### Shape relationships

Relationship tracking starts with shapes recognized after Phase 8 is installed. Pre-Phase-8 shapes already visible on a drawing are not fabricated/backfilled.

Each immutable pair of current-canvas recognized shape instances is evaluated at most once for one of:

- contains
- overlaps
- touches
- nearby
- no relationship

Geometry is evaluated in world space, so camera zoom does not change a stored relationship. Lifetime storage contains aggregate counts rather than a raw event log. A lightweight current-canvas registry persists enough compact geometry to continue pair tracking after reload.

`Clear Canvas` clears the current-canvas relationship registry but preserves lifetime relationship totals. Settings → Shape relationships creates a fresh relationship baseline while leaving the visible drawing untouched.

### Reset / Clear Canvas distinction

`Clear Canvas` removes drawing history and current-canvas relationship instances only. It preserves lifetime telemetry and history.

Settings resets affect only the named telemetry domain. `Reset all counters and telemetry` clears all lifetime telemetry, historical statistics, and the current relationship registry, but **does not clear the drawing**.
