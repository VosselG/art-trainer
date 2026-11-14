// Stroke ripple: when a prompt is completed, several soft rings of dimming travel
// outward from the release point of the stroke that completed it, one right after
// another. Each ring is weaker than the one before it and fades as it travels. It is
// visual only and identical every time. It never reads or changes stroke data, counts,
// statistics, recognition or the drawing, and it never depends on quality, length, shape,
// rule or score (docs/PROJECT_OVERVIEW.md section 1).

// Tuning values. Gentle by default.
// STROKE_RIPPLE_MS: how long one ring takes to travel out and fade (ms).
// STROKE_RIPPLE_PEAK_OPACITY: the darkest the first ring ever gets (0 to 1).
// STROKE_RIPPLE_BAND_CSS_PX: width of the soft edge of each ring (CSS px); the ring is 1.5 times this wide.
// STROKE_RIPPLE_FADE_IN: fraction of a ring's duration spent fading in.
// STROKE_RIPPLE_RINGS: how many rings follow one another.
// STROKE_RIPPLE_RING_DELAY_MS: time between the starts of two rings (ms). Smaller = rings closer together.
// STROKE_RIPPLE_RING_DECAY: each ring is this much as strong as the one before it.
const STROKE_RIPPLE_MS = 3000;
const STROKE_RIPPLE_PEAK_OPACITY = 0.26;
const STROKE_RIPPLE_BAND_CSS_PX = 80;
// STROKE_RIPPLE_TRAVEL_MARGIN_CSS_PX: how far past the farthest screen corner a ring travels; keep it as is so ring spacing does not change when the band width changes.
const STROKE_RIPPLE_TRAVEL_MARGIN_CSS_PX = 40;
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
  const maxRadius = farthest + STROKE_RIPPLE_TRAVEL_MARGIN_CSS_PX;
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
