# Art Trainer — stroke ripple: make each ring 2x wider, same spacing between rings

## Why (user)
The six close rings look good. Make each ring twice as wide. The space between rings (the starting delay, which sets how far apart they travel) must stay exactly as it is.

## Facts (verified in `js/app/20-stroke-ripple.js`)
- A ring's width is its soft band: from `radius - STROKE_RIPPLE_BAND_CSS_PX` to `radius + STROKE_RIPPLE_BAND_CSS_PX * 0.5`, so today 40 px band means a ring about 60 px wide.
- `maxRadius = farthest + STROKE_RIPPLE_BAND_CSS_PX` also uses the band constant. If the band doubles, every ring's travel path would stretch by 40 px, which would slightly change the spacing between rings. That must not happen.

## Changes (only `js/app/20-stroke-ripple.js`)
1. Add a constant `const STROKE_RIPPLE_TRAVEL_MARGIN_CSS_PX = 40;` after `STROKE_RIPPLE_BAND_CSS_PX`, with a comment line above the constants block: `// STROKE_RIPPLE_TRAVEL_MARGIN_CSS_PX: how far past the farthest screen corner a ring travels; keep it as is so ring spacing does not change when the band width changes.`
2. Change `const STROKE_RIPPLE_BAND_CSS_PX = 40;` to `80`. Update its comment line if needed: width of the soft edge of each ring (CSS px); the ring is 1.5 times this wide.
3. Change `const maxRadius = farthest + STROKE_RIPPLE_BAND_CSS_PX;` to `const maxRadius = farthest + STROKE_RIPPLE_TRAVEL_MARGIN_CSS_PX;`.
4. Nothing else changes: ring count, delay, decay, peak, duration stay exactly as they are.

`docs/PROJECT_OVERVIEW.md`: search it for `40 px`, `soft edge` and `band` in the ripple text. Only if it states the ring width, update it to say each ring is about 120 px wide; otherwise change nothing and say so.

## Rules for Haiku
Allowed files: `js/app/20-stroke-ripple.js`, `docs/PROJECT_OVERVIEW.md`. No commits, no tests. Run `node --check js/app/20-stroke-ripple.js` and report it. If the code does not match the facts, stop and report.

## Hand test (user)
Draw a stroke and lift: the rings are visibly twice as wide, and the distance between rings looks the same as before. If wide rings now smear together too much, tell me and we can lower the decay or the ring count (or widen less).
