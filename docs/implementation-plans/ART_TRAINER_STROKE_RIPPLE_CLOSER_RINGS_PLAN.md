# Art Trainer — stroke ripple: go back to the separate-rings version, with the rings closer together

## Why (user)
The packed single-wave ripple (`ART_TRAINER_STROKE_RIPPLE_PACKED_PLAN.md`) is worse than the version before it. The owner wants the previous effect back (separate rings, each weaker than the last, fading as they travel) with the rings simply closer together.

## What to do
Rewrite `js/app/20-stroke-ripple.js` completely with the code below (it is the previous ring version, with only the constants retuned: more rings, much shorter delay between them, a thinner soft edge so close rings stay distinct). Then update two doc lines. Nothing else.

### `js/app/20-stroke-ripple.js` — full new content

```js
// Stroke ripple: after a real stroke is released, several soft rings of dimming travel
// outward from the release point, one right after another. Each ring is weaker than the
// one before it and fades as it travels. It is visual only and identical for
// every stroke. It never reads or changes stroke data, counts, statistics,
// recognition or the drawing, and it never depends on quality, length, shape,
// prompt, rule or progress (docs/PROJECT_OVERVIEW.md section 1).

// Tuning values. Gentle by default.
// STROKE_RIPPLE_MS: how long one ring takes to travel out and fade (ms).
// STROKE_RIPPLE_PEAK_OPACITY: the darkest the first ring ever gets (0 to 1).
// STROKE_RIPPLE_BAND_CSS_PX: width of the soft edge of each ring (CSS px).
// STROKE_RIPPLE_FADE_IN: fraction of a ring's duration spent fading in.
// STROKE_RIPPLE_RINGS: how many rings follow one another.
// STROKE_RIPPLE_RING_DELAY_MS: time between the starts of two rings (ms). Smaller = rings closer together.
// STROKE_RIPPLE_RING_DECAY: each ring is this much as strong as the one before it.
const STROKE_RIPPLE_MS = 3000;
const STROKE_RIPPLE_PEAK_OPACITY = 0.26;
const STROKE_RIPPLE_BAND_CSS_PX = 40;
const STROKE_RIPPLE_FADE_IN = 0.1; // fraction of a ring's duration
const STROKE_RIPPLE_RINGS = 6;
const STROKE_RIPPLE_RING_DELAY_MS = 150;
const STROKE_RIPPLE_RING_DECAY = 0.75;

const strokeRippleLayer = document.getElementById('stroke-ripple-layer');
let strokeRippleFrame = null;

function cancelStrokeRipple() {
  if (strokeRippleFrame !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(strokeRippleFrame);
  strokeRippleFrame = null;
  if (strokeRippleLayer) {
    strokeRippleLayer.style.opacity = '0';
    strokeRippleLayer.style.background = '';
  }
}

function playStrokeRipple(clientX, clientY) {
  if (!strokeRippleLayer) return;
  if (typeof practicePreferences === 'undefined' || !practicePreferences || !practicePreferences.getStrokeRipple()) return;
  if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return;
  cancelStrokeRipple();

  const x = clientX;
  const y = clientY;
  const corners = [[0, 0], [window.innerWidth, 0], [0, window.innerHeight], [window.innerWidth, window.innerHeight]];
  const farthest = Math.max(...corners.map(([cx, cy]) => Math.hypot(cx - x, cy - y)));
  const maxRadius = farthest + STROKE_RIPPLE_BAND_CSS_PX;
  const start = performance.now();
  const totalMs = (STROKE_RIPPLE_RINGS - 1) * STROKE_RIPPLE_RING_DELAY_MS + STROKE_RIPPLE_MS;

  const frame = () => {
    const elapsed = performance.now() - start;
    const layers = [];
    for (let i = 0; i < STROKE_RIPPLE_RINGS; i++) {
      const t = (elapsed - i * STROKE_RIPPLE_RING_DELAY_MS) / STROKE_RIPPLE_MS;
      if (t <= 0 || t >= 1) continue;
      const radius = maxRadius * (1 - (1 - t) ** 3);
      const strength = STROKE_RIPPLE_PEAK_OPACITY * STROKE_RIPPLE_RING_DECAY ** i * (1 - t) * (1 - t) * Math.min(1, t / STROKE_RIPPLE_FADE_IN);
      const inner = Math.max(0, radius - STROKE_RIPPLE_BAND_CSS_PX);
      const outer = radius + STROKE_RIPPLE_BAND_CSS_PX * 0.5;
      layers.push(
        `radial-gradient(circle at ${x}px ${y}px, transparent ${inner}px, color-mix(in srgb, var(--bg-color) ${(strength * 100).toFixed(2)}%, transparent) ${radius}px, transparent ${outer}px)`
      );
    }
    if (elapsed >= totalMs) {
      cancelStrokeRipple();
      return;
    }
    strokeRippleLayer.style.opacity = '1';
    strokeRippleLayer.style.background = layers.join(', ');
    strokeRippleFrame = requestAnimationFrame(frame);
  };
  strokeRippleFrame = requestAnimationFrame(frame);
}
```

Compare with the file as it is now and keep only differences that serve this plan. Keep `STROKE_RIPPLE_MS = 3000` (the owner tuned it).

### `docs/PROJECT_OVERVIEW.md`
- Line 77 (stroke ripple bullet): the ripple is now "six soft rings, close together, that travel out one right after another from the release point (about 0.15 seconds apart), each weaker than the one before and fading as it travels (about 3 seconds each, about 4 seconds in all), dimming the strokes they pass". Remove the wording about one wave of packed rings (36 px apart, strongest near the middle). Keep the rest of the bullet.
- Line 494 (hand-test row): "a full ripple of many close soft rings travels outwards and fades" becomes "six soft rings follow each other closely outwards, each weaker and fading as it travels".
- Search the file for `packed`, `wave`, `36 px` and `water` near the ripple text and fix anything left. Report each edit.

## Do NOT change
Any other file. No tests, no commits, no reduced-motion check.

## Rules for Haiku
Allowed files: `js/app/20-stroke-ripple.js`, `docs/PROJECT_OVERVIEW.md`. Run `node --check js/app/20-stroke-ripple.js` and report it. `grep -n "WAVE\|SAMPLE" js/app/20-stroke-ripple.js` must find nothing; report that.

## Hand test (user)
1. Draw a stroke and lift: six soft rings follow one another closely outwards, each weaker than the last, fading as they travel. Compare with the reference image.
2. If the rings blur into one another, or still look too far apart, tell me. The four numbers to tune are at the top of the file: ring delay (`STROKE_RIPPLE_RING_DELAY_MS`), ring count, ring decay and soft-edge width (`STROKE_RIPPLE_BAND_CSS_PX`).
3. A new stroke stops a running ripple at once; a dot or tap makes none; the Settings checkbox still turns it off.
