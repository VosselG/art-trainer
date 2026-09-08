# Practice Telemetry Roadmap

The telemetry system records factual practice. It does not create goals, milestones, XP, achievements, streak pressure, or completion targets.

## Current checklist

- [x] Primitive lifetime counts — Triangle / Square / Circle
- [x] **1. Lifetime stroke count**
- [x] **2. Lifetime stroke distance**
- [ ] **3. One-stroke corner / angle tracker**
- [ ] **4. Shape variation tracker**
  - size
  - rotation
  - aspect ratio / proportions
- [ ] **5. Stroke direction tracker**
- [ ] **6. Coverage maps / motor-vocabulary visualizations**
  - angle distribution
  - direction distribution
  - shape size × rotation
  - aspect-ratio distribution
- [ ] **7. Historical statistics**
  - session/day/week/month factual aggregates
  - long-term distribution changes
  - active drawing time
- [ ] **8. Shape spatial-relationship / combination tracker**
  - nesting
  - overlap
  - touching
  - repeated arrangements
  - clusters / compositions

## Current telemetry semantics

### Lifetime stroke count

A stroke is counted once when a completed drawing gesture contains a non-zero accepted path. A bare click does not count. Recognition success or failure is irrelevant.

### Lifetime stroke distance

Distance is accumulated from accepted drawing motion in CSS/input space before RDP simplification. Camera zoom therefore does not multiply or divide the statistic. Pan/zoom motion itself does not count.

The canonical stored value is CSS pixels. The HUD converts that value using the CSS reference conversion (96 CSS px/in) and displays cm, m, or km for readability. This is a stable reference distance, not a calibrated measurement of physical hand travel on a desk/tablet.

### Lifetime behavior

Clear Canvas deletes drawing history only. It does not reset:

- Triangle / Square / Circle counts
- lifetime stroke count
- lifetime stroke distance
- future practice telemetry
