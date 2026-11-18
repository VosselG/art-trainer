# Art Trainer — Draw through every mouse and pen sample, not one per frame

Follow-up to `ART_TRAINER_THINNEST_LINE_AND_SMOOTHER_PLAN.md` (implemented).

## 1. What the owner saw

Drawing a curve very fast shows obvious bends: the curve looks like a polygon.

## 2. Cause

The browser delivers one `pointermove` per displayed frame, but a mouse or pen reports many more positions than that between frames. `js/app/16-input-pointer.js` draws only the one position the event carries and never reads the others (`getCoalescedEvents()` is not used anywhere). At 60 Hz a flick at 2 px/ms puts the drawn points about 33 px apart and the line between them is straight. The post-release smoothing cannot repair this: it averages each point with the points within about 10 screen px, and a fast stroke has none that close.

This affects every stroke, not only Speed brush and Pen pressure strokes.

## 3. The fix

On each `pointermove` while drawing, draw through all the coalesced samples, oldest first. Each sample goes through `appendStrokePoint` exactly as the single event did before, so every existing gate (the 0.5 px minimum distance, the world-distance cap, the practice and recognition records) applies to each one unchanged.

Two things must travel with each sample:

- **Its pressure.** Each coalesced event has its own `pressure`.
- **Its time.** Speed brush measures speed from the time between points, and it reads the clock when the point is processed (`performance.now()` in `nextBrushWidth`). Samples that arrive together would all read the same instant, so the time between them would be 0 and a fast flick would look infinitely fast (the thinnest line, with a stepped width). So each sample's own `timeStamp` is passed in and used instead.

If `getCoalescedEvents` does not exist or returns nothing, the single event is used, as before.

Touch drawing (`15-input-touch.js`) is not changed. Its calls to `appendStrokePoint` pass no time and behave as before.

## 4. Files this task may change

- `js/app/16-input-pointer.js`
- `js/app/13-render-and-strokes.js`
- `docs/PROJECT_OVERVIEW.md`

Do not change any other file (no CSS, no `DESIGN_LANGUAGE.md`, no `12-stroke-capture.js`, no `15-input-touch.js`). Do not commit. Do not change `config.js` or the version. Do not add a setting or a storage key. All three files use LF line endings.

## 5. Changes

### 5.1 `js/app/16-input-pointer.js`

Find (the two lines together are unique; the first line alone also appears in the `pointerdown` handler, so do not match it alone):

```js
    currentPenPressure = e.pointerType === 'pen' ? e.pressure : null;
    appendStrokePoint(toWorld(e.clientX, e.clientY), false, e.clientX, e.clientY);
```

Replace with:

```js
    // The browser sends one pointermove per frame, but the mouse or pen reported more positions in between. Draw through all of them,
    // oldest first, each with its own pressure and time, so a fast curve is made of many short pieces and not a few long straight ones.
    const samples = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
    for (const sample of (samples.length ? samples : [e])) {
      if (!isDrawing || !currentStroke) break;
      currentPenPressure = e.pointerType === 'pen' ? sample.pressure : null;
      appendStrokePoint(toWorld(sample.clientX, sample.clientY), false, sample.clientX, sample.clientY, sample.timeStamp > 0 ? sample.timeStamp : null);
    }
```

### 5.2 `js/app/13-render-and-strokes.js`

**(a)** The function comment. Find:

```js
// The release point (force) keeps the width the line already had.
```

Replace with:

```js
// The release point (force) keeps the width the line already had.
// `timeMs` (optional) is the time the pointer was at this point, in performance.now() terms (the event's own timeStamp); without it the time now is used.
```

**(b)** The signature and the clock. Find:

```js
function nextBrushWidth(stroke, segmentCssPx, force) {
  const now = performance.now();
  const elapsedMs = Math.max(0, now - brushLastTimeMs);
  brushLastTimeMs = now;
```

Replace with:

```js
function nextBrushWidth(stroke, segmentCssPx, force, timeMs) {
  const now = Math.max(brushLastTimeMs, Number.isFinite(timeMs) ? timeMs : performance.now());
  const elapsedMs = now - brushLastTimeMs;
  brushLastTimeMs = now;
```

(`Number.isFinite(null)` is false, so a missing time falls back to the clock. The `Math.max` keeps the clock from running backwards if a sample is older than the stroke's start.)

**(c)** `appendStrokePoint` takes the time. Find:

```js
function appendStrokePoint(point, force = false, clientX = null, clientY = null) {
```

Replace with:

```js
function appendStrokePoint(point, force = false, clientX = null, clientY = null, timeMs = null) {
```

**(d)** and passes it on. Find:

```js
    segmentEndWidth = nextBrushWidth(currentStroke, Math.sqrt(dx * dx + dy * dy) * scale, force);
```

Replace with:

```js
    segmentEndWidth = nextBrushWidth(currentStroke, Math.sqrt(dx * dx + dy * dy) * scale, force, timeMs);
```

### 5.3 `docs/PROJECT_OVERVIEW.md`

Each Find is unique.

**(a)** Find:

```text
- **Mouse and pen** draw by dragging with the primary button or the pen.
```

Replace with:

```text
- **Mouse and pen** draw by dragging with the primary button or the pen. Between two frames the mouse or pen reports more positions than the one the browser's `pointermove` carries; the stroke is drawn through all of them (`getCoalescedEvents`, `js/app/16-input-pointer.js`), each with its own pressure and time, so a fast curve is not cut into a few long straight pieces. Touch drawing is unchanged.
```

**(b)** Find:

```text
2. Points are converted and recorded by `js/app/12-stroke-capture.js`.
```

Replace with:

```text
2. Points are converted and recorded by `js/app/12-stroke-capture.js`. A mouse or pen `pointermove` can carry several positions (its coalesced events); each goes through `appendStrokePoint` in turn.
```

**(c)** Find:

```text
| Stroke capture or `12-stroke-capture.js` | draw slowly and quickly, and draw near the screen edges. Check the saved drawing after a reload. |
```

Replace with:

```text
| Stroke capture or `12-stroke-capture.js` | draw slowly and quickly, and draw near the screen edges. Check the saved drawing after a reload. Draw big fast circles and S-curves with the mouse (and a pen if you have one): the line is round and smooth with no visible straight pieces or bends at any speed, at 100% zoom and zoomed out; with Speed brush on, a fast curve still thins smoothly and a slow one stays thick (no stepped width); a very large brush (100) drawn fast stays smooth and keeps up with the pointer. |
```

## 6. What not to do

- Do not change the 0.5 px minimum distance, the world-distance cap, or any smoothing constant.
- Do not add a setting. Do not add curve fitting or interpolation (a second step, only if this is not enough).
- Do not touch touch input.
- Do not commit.

## 7. Hand test

1. Reload (Ctrl+F5). Draw big, fast circles and S-curves with the mouse, with Speed brush off: no visible bends; the curve looks round. Compare with before: the polygon corners are gone.
2. Same with Speed brush on, brush size 30, and with the Thinnest line slider at 25%: a fast flick thins smoothly along the curve; slow stays thick; no stepped or jumping width. This checks the time fix: if fast strokes are suddenly always the thinnest or jumpy, the time is not being passed through.
3. Brush size 100, draw fast for several seconds: the line keeps up with the pointer with no lag spikes.
4. Zoomed out to about 25% and zoomed in to 800%: smooth at both.
5. Pen (if available): pressure still thickens and thins the line smoothly; Pen pressure on and off both work.
6. Prompts: with Mixed or Line, a traced line and corner and a circle still complete; the HUD Strokes, Distance and Corners counts still increase normally (the counts may differ slightly from before for fast strokes, because the drawn line now follows the hand more closely; report anything that looks wrong, such as corner counts jumping a lot on a smooth curve).
7. Reload: strokes come back as drawn. Save as PNG still works.
8. Console: no errors.
