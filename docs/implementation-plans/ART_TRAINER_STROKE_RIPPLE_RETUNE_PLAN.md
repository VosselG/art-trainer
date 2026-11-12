# Art Trainer — retune the stroke ripple: slower, softer, repeating rings that fade as they travel

## Why (user)
The ripple works. Adjust it:
- It should fade out as it expands, both in how far it reaches and in overall strength.
- It should ripple repeatedly while it fades out (several rings in a row, not one).
- The dark parts should be softer: 75% of today's darkness.
- The ripple should travel 4x slower than now.

Still true: identical for every stroke, visual only, never reads stroke data, no system reduced-motion check, Settings → Canvas → Ripple after each stroke is its only off switch.

## Design
Only `js/app/20-stroke-ripple.js` changes. The layer, the trigger, the setting and the CSS stay as they are.

- **Speed 4x slower:** each ring keeps today's path (same `maxRadius`, same ease-out cubic) but takes 4x longer: `STROKE_RIPPLE_MS` 1100 becomes `4400`. Radius at any moment is the same as before at one quarter of the time, so the speed is exactly 4x slower.
- **Softer:** `STROKE_RIPPLE_PEAK_OPACITY` 0.35 becomes `0.26` (75% of 0.35, rounded). This is the darkest the first ring ever gets.
- **Repeats:** a ripple is now `STROKE_RIPPLE_RINGS = 3` rings. Ring `i` (0, 1, 2) starts `i * STROKE_RIPPLE_RING_DELAY_MS` after the stroke is released (`STROKE_RIPPLE_RING_DELAY_MS = 700`) and is `STROKE_RIPPLE_RING_DECAY ** i` as strong as the first (`STROKE_RIPPLE_RING_DECAY = 0.6`, so 1, 0.6, 0.36). All rings are the same for every stroke.
- **Fades as it expands:** each ring's strength keeps the shape `peak * decay^i * (1 - t)^2 * fadeIn(t)` where `t` is that ring's own progress 0..1. Because `t` also drives the radius, a ring is weakest where it is farthest and is gone before it reaches the far edge of a large screen. The whole ripple ends when the last ring reaches `t = 1` (about 4400 + 2 * 700 = 5800 ms).

## Changes in `js/app/20-stroke-ripple.js`

1. Constants at the top: `STROKE_RIPPLE_MS = 4400`; `STROKE_RIPPLE_PEAK_OPACITY = 0.26`; keep `STROKE_RIPPLE_BAND_CSS_PX = 80` and `STROKE_RIPPLE_FADE_IN = 0.1`; add `STROKE_RIPPLE_RINGS = 3`, `STROKE_RIPPLE_RING_DELAY_MS = 700`, `STROKE_RIPPLE_RING_DECAY = 0.6`. Update the "Tuning values" comment to say what each one does.
2. In `playStrokeRipple`: everything before `const start = performance.now();` stays (guards, `cancelStrokeRipple()`, x, y, corners, `maxRadius`).
3. Replace the frame function with one that builds all the rings each frame:
   - `const elapsed = performance.now() - start;`
   - For each ring `i` from 0 to `STROKE_RIPPLE_RINGS - 1`: `t = (elapsed - i * STROKE_RIPPLE_RING_DELAY_MS) / STROKE_RIPPLE_MS`. If `t <= 0` (not started) or `t >= 1` (finished), skip it. Otherwise compute exactly as today: `radius = maxRadius * (1 - (1 - t) ** 3)`, `strength = STROKE_RIPPLE_PEAK_OPACITY * STROKE_RIPPLE_RING_DECAY ** i * (1 - t) * (1 - t) * Math.min(1, t / STROKE_RIPPLE_FADE_IN)`, `inner = Math.max(0, radius - STROKE_RIPPLE_BAND_CSS_PX)`, `outer = radius + STROKE_RIPPLE_BAND_CSS_PX * 0.5`.
   - Each ring becomes one gradient layer: `radial-gradient(circle at ${x}px ${y}px, transparent ${inner}px, color-mix(in srgb, var(--bg-color) ${(strength * 100).toFixed(2)}%, transparent) ${radius}px, transparent ${outer}px)`.
   - The layer's CSS `opacity` is now always `'1'` while running (strength lives in each ring's colour, because the rings have different strengths). Set `strokeRippleLayer.style.background` to the gradient layers joined with `', '`.
   - If `elapsed >= (STROKE_RIPPLE_RINGS - 1) * STROKE_RIPPLE_RING_DELAY_MS + STROKE_RIPPLE_MS`, call `cancelStrokeRipple()` and return (this resets opacity to `'0'` and clears the background, as it does now). Otherwise `strokeRippleFrame = requestAnimationFrame(frame);`.
   - Before the first ring starts (`elapsed` is tiny) there is always at least ring 0 with `t > 0` from the second frame; if no ring is active in a frame but time is not up, set the background to `''` and keep looping.
4. `cancelStrokeRipple` stays exactly as it is (it sets opacity `'0'` and clears the background). Make sure `playStrokeRipple` sets opacity to `'1'` when it starts drawing (set it in the frame function), and that a new stroke still cancels a running ripple through `beginStroke`.
5. Update the file's header comment: several rings, each fading as it travels.

## Changes in `docs/PROJECT_OVERVIEW.md`
- Line 77 (stroke ripple bullet): replace "a soft ring of dimming travels out from the release point over about 1.1 seconds and fades out, dimming the strokes it passes" with "three soft rings of dimming travel out one after another from the release point, slowly (each ring takes about 4.4 seconds, the whole ripple about 6 seconds), each weaker than the one before and fading as it travels, dimming the strokes they pass". Keep the rest.
- Line 496 (hand-test row): "a soft ring dims the strokes as it passes and fades out" becomes "three soft rings follow one another outwards, each weaker and fading as it travels".
- Line 122 (fade on completion): "The ripple from the completing stroke fills the pause." stays true; if the sentence says the ripple fits in the pause, change it to say the ripple keeps going into the next prompt.
- Search the file for `1.1` and `ring` and fix anything else that describes the old single quick ring. Report each edit.

## Do NOT change
`index.html`, any other JS file, any CSS, the preferences code, the Settings checkbox, `docs/WORDING_GLOSSARY.md`. No tests, no commits.

## Rules for Haiku
Allowed files: `js/app/20-stroke-ripple.js`, `docs/PROJECT_OVERVIEW.md`. If the code does not match the plan, stop and report instead of guessing. Run `node --check js/app/20-stroke-ripple.js` and report it. Do not add a reduced-motion check.

## Hand test (user)
1. Draw a stroke and lift: three soft rings follow each other outwards from where you lifted, about 4x slower than before, each weaker than the last, fading away before or as they reach the far edge.
2. The darkest part of the first ring is clearly softer than before.
3. Draw a second stroke while the ripple runs: the old ripple stops at once and a new one starts at the new spot.
4. A dot or tap: no ripple. Settings → Canvas → Ripple after each stroke off: no ripple.
5. Tell me the feel: the five tuning numbers (duration, strength, ring count, delay between rings, decay) are constants at the top of the file.
