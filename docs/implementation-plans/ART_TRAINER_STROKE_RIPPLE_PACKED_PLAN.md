# Art Trainer — stroke ripple: a full water-drop ripple (many rings packed close together)

## Why (user)
The three rings 700 ms apart are headed in the right direction, but the owner wants the rings much closer together: a full ripple like a drop on water (many thin concentric rings, light and dark alternating, soft, strongest near the middle and fading outwards). The reference image they sent shows about 8–12 tightly spaced soft rings.

Still true: identical for every stroke, visual only, never reads stroke data, no reduced-motion check, Settings → Canvas → Ripple after each stroke is the only off switch, a new stroke cancels a running ripple, a dot or tap makes none.

## Design
Today the ripple is 3 separate rings. Replace them with ONE wave field drawn as a single radial gradient with many colour stops, rebuilt every frame.

For a point at distance `r` from the release point, at `elapsed` ms after release (`t = elapsed / STROKE_RIPPLE_MS`, 0..1):

- **Wave:** `wave = 0.5 + 0.5 * Math.cos(2 * Math.PI * (r - STROKE_RIPPLE_WAVE_SPEED_PX_PER_S * elapsed / 1000) / STROKE_RIPPLE_WAVELENGTH_CSS_PX)`. This is 0..1, smooth like a sine, and slides outwards at a constant speed, so new rings keep appearing at the middle like a drop on water.
- **Reach (the disturbance front):** `front = maxRadius * (1 - (1 - t) ** 3)`, the same ease-out as today. Nothing shows beyond `front`. Just inside the front the ripple fades in softly: `edge = clamp((front - r) / (2 * STROKE_RIPPLE_WAVELENGTH_CSS_PX), 0, 1)` (use a smoothstep of that, `e * e * (3 - 2 * e)`).
- **Fade with distance:** `distance = (1 - Math.min(1, r / maxRadius)) ** 1.5`.
- **Fade with time:** `time = (1 - t) * (1 - t) * Math.min(1, t / STROKE_RIPPLE_FADE_IN)`.
- **Alpha at that point:** `STROKE_RIPPLE_PEAK_OPACITY * wave * edge * distance * time` (0..0.26; the darkest rings are near the middle early on, and everything else is softer). The colour is `var(--bg-color)` at that alpha, exactly like today.

All of this is the same for every stroke.

The wave moves at a constant speed on purpose. If the rings simply rode the front's fast ease-out they would flicker, because they would pass any point many times per second.

## Changes in `js/app/20-stroke-ripple.js` only

1. Constants: remove `STROKE_RIPPLE_RINGS`, `STROKE_RIPPLE_RING_DELAY_MS`, `STROKE_RIPPLE_RING_DECAY` and `STROKE_RIPPLE_BAND_CSS_PX`'s old role as a ring width. KEEP `STROKE_RIPPLE_MS` exactly as it is in the file now (3000, the owner has tuned it), keep `STROKE_RIPPLE_PEAK_OPACITY = 0.26` and `STROKE_RIPPLE_FADE_IN = 0.1`. Add:
   - `const STROKE_RIPPLE_WAVELENGTH_CSS_PX = 36;` (distance between two neighbouring rings)
   - `const STROKE_RIPPLE_WAVE_SPEED_PX_PER_S = 110;` (how fast the rings travel outwards)
   - `const STROKE_RIPPLE_SAMPLE_PX = 6;` (spacing of the gradient colour stops; smaller is smoother but heavier)
   Keep `STROKE_RIPPLE_BAND_CSS_PX = 80` only for the `maxRadius = farthest + band` line (unchanged). Update the "Tuning values" comment so every constant that remains is described and the removed ones are gone.
2. In `playStrokeRipple`, keep the guards, `cancelStrokeRipple()`, `x`, `y`, `corners`, `farthest`, `maxRadius` and `start`. `totalMs` becomes `STROKE_RIPPLE_MS` (one wave, no ring delays).
3. Replace the frame function body:
   - `elapsed = performance.now() - start`; if `elapsed >= STROKE_RIPPLE_MS` call `cancelStrokeRipple()` and return.
   - `t`, `front`, `time` as in the design. If `time <= 0` or `front <= 0`, set `strokeRippleLayer.style.background = ''`, request the next frame and return (this covers the first instant).
   - Build the colour stops: for `r = 0; r <= front; r += STROKE_RIPPLE_SAMPLE_PX` compute `alpha` as in the design and push the stop `color-mix(in srgb, var(--bg-color) ${(alpha * 100).toFixed(2)}%, transparent) ${r.toFixed(1)}px`. After the loop push a final stop `transparent ${(front + STROKE_RIPPLE_SAMPLE_PX).toFixed(1)}px`. (At `r = 0` the first stop is the middle of the ripple.)
   - `strokeRippleLayer.style.opacity = '1'; strokeRippleLayer.style.background = \`radial-gradient(circle at ${x}px ${y}px, ${stops.join(', ')})\`;` then `strokeRippleFrame = requestAnimationFrame(frame);`.
   - Keep the stop count bounded: if `front / STROKE_RIPPLE_SAMPLE_PX` is above 400, use a larger sample step for that frame (`step = front / 400`).
4. `cancelStrokeRipple` stays exactly as it is.
5. Update the header comment at the top of the file: one slow wave of many close rings, strongest at the middle, fading with distance and time.

## Changes in `docs/PROJECT_OVERVIEW.md`
- Line 77 (stroke ripple bullet): replace the sentence about "three soft rings ... one after another ..." with: a full water-drop ripple, many thin soft rings close together (about 36 px apart) travelling outwards from the release point, strongest near the middle and fading with distance and with time (about 3 seconds). Keep the rest of the bullet (same for every stroke, visual only, dot/tap none, new stroke cancels, Settings checkbox, ignores the system reduced-motion setting).
- Line 494 (hand-test row): "three soft rings follow one another outwards, each weaker and fading as it travels" becomes "a full ripple of many close soft rings travels outwards and fades".
- Search the file for `rings` and `three` near the ripple text and fix anything else. Report each edit.

## Do NOT change
Any other file. No tests, no commits, no reduced-motion check.

## Rules for Haiku
Allowed files: `js/app/20-stroke-ripple.js`, `docs/PROJECT_OVERVIEW.md`. If the code does not match the plan, stop and report instead of guessing. Run `node --check js/app/20-stroke-ripple.js` and report it.

## Hand test (user)
1. Draw a stroke and lift: a full ripple of many thin, soft, close rings spreads out from where you lifted, strongest near the middle, fading as it spreads and as time passes, gone in about 3 seconds. It should look like the reference image.
2. It must not flicker or shimmer. If it does, tell me (the wave speed is `STROKE_RIPPLE_WAVE_SPEED_PX_PER_S`).
3. It must not make the page lag while it runs, even on a big window. If it does, tell me (the stop spacing is `STROKE_RIPPLE_SAMPLE_PX`).
4. A new stroke during the ripple stops it at once; a dot or tap makes none; the Settings checkbox still turns it off.
5. Tuning constants at the top of the file: ring spacing (`STROKE_RIPPLE_WAVELENGTH_CSS_PX`), wave speed, darkness (`STROKE_RIPPLE_PEAK_OPACITY`), duration (`STROKE_RIPPLE_MS`).
