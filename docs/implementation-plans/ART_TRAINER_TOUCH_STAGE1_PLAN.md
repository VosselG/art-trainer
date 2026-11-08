# Art Trainer — Touch input, stage 1 (draw, two-finger pan/zoom, palm rejection)

Origin: `docs/ideas/pen_and_touch_support.txt`. Builds on `ART_TRAINER_PEN_INPUT_TIER1_IMPLEMENTATION_PLAN.md`
(mouse + pen already go through Pointer Events in `js/main.js`, "Canvas input" section ~line 3866).

Stage 2 (NOT in this plan): on-screen replacement for glide / Esc, small-screen layout of the HUD,
stats drawer and prompt cards, hiding the ring cursor on touch.

## What's wrong

- `acceptsPointerInput` only allows `mouse` and `pen`, so touch does nothing (deliberate in Tier 1).
- Nothing in the CSS sets `touch-action`. On touch screens and on Windows pen displays the browser
  claims the gesture for scrolling/zooming and sends `pointercancel`. This is the most likely reason
  the Huion Kamvas 13 left no ink at all, so the CSS fix below also targets the pen.
- Zoom exists only as a wheel handler and pan only via right/middle button, so a phone has neither.

## Behaviour to build

- **One finger draws**, exactly like a mouse left-button stroke.
- **Two fingers pan and pinch-zoom** (centroid moves = pan, distance changes = zoom around the centroid).
- **Palm rejection:** once any `pen` pointer has been seen this page session (pointerdown *or* hover move),
  a single finger no longer draws. Two-finger pan/zoom still works.
- Mouse and pen behaviour must not change at all.

## Changes

### 1. CSS (`css/style.css`)
- `#canvas-input-surface`: add `touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;`
- `html, body`: add `overscroll-behavior: none;` (stops pull-to-refresh).
- `body`: add `touch-action: manipulation;` (no double-tap zoom on buttons; they stay tappable).

### 2. Touch path in `js/main.js` (Canvas input section)
Keep it a **separate branch** so mouse/pen code stays untouched. At the top of the existing
`pointerdown`, `pointermove`, `pointerup`, `pointercancel` handlers, add
`if (e.pointerType === 'touch') { handleTouch…(e); return; }` before the `acceptsPointerInput` check.
`acceptsPointerInput` itself stays mouse/pen only.

State (module-level, near `inputPointerId`):
`touches` (Map pointerId → {x,y}), `penSeen` (bool), `pendingTouch` (null or {id,x,y,time,timer}),
`touchStrokeId` (pointerId that owns the current stroke or null), `touchGesture` (null or {lastCx,lastCy,lastDist}),
`touchGestureLatched` (bool).

- **Pen latch:** in the `pointermove` and `pointerdown` handlers, *before* the touch branch and the
  accept check, `if (e.pointerType === 'pen') penSeen = true;`.
- **Touch down:**
  - Ignore completely if `dataOperationInProgress` or `glide.active`.
  - Add to `touches` and `captureInputPointer`.
  - If `touches.size === 1` and not `penSeen` and not `touchGestureLatched`: do **not** start the stroke
    yet. Store `pendingTouch` and start it on the first `pointermove` that travels ≥ 2 px, or after 60 ms
    via `setTimeout`, whichever comes first (call `beginStroke(downX, downY)`, then append the current point).
    This delay exists so the first finger of a pinch never leaves a stray mark.
  - If `touches.size >= 2`: cancel `pendingTouch` (clear its timer; nothing was drawn). If a touch stroke is
    already open (`touchStrokeId !== null`), close it cleanly with `finishStroke(lastX, lastY)`. Then start the
    gesture: `isPanning = true`, `document.body.classList.add('is-panning')`, call
    `interruptActivePromptAttempt(false)` if `promptRawCandidates.length` (copy the guard used in
    `beginPanDragIfMoved`), record centroid + distance of the first two touches, set `touchGestureLatched = true`.
- **Touch move:** update the map entry. Then
  - gesture active → compute new centroid/distance of the first two touches; `cameraX/Y += centroid delta`;
    `factor = dist / lastDist`; `proposed = scale * factor`; zoom with
    `ViewportMath.zoomAroundPoint(cameraX, cameraY, scale, proposed, cx, cy)` using the same finite/`> 1e-12`
    guards as the wheel handler; update `scale`, `updateZoomReadout()`, `saveViewNow()`, `updateCursorSize()`,
    and the `activeRecognitionMeta.scaleMin/Max` bookkeeping if present. Render with
    `requestCameraPreview()` then `scheduleWheelExactCommit()` if the scale changed, else
    `schedulePanExactCommit()` (this one needs `isPanning` true). If `!canvasViewIsValid` use
    `commitCameraExactNow(true)` as the pan branch does.
    Prefer extracting the wheel handler's zoom side effects into one small helper used by both the wheel and
    the pinch, but the wheel's behaviour must stay identical; if that refactor looks risky, duplicate instead.
  - pending touch → promote as described above.
  - stroke owner → `appendStrokePoint(toWorld(x, y), false, x, y)`; also move `customCursor` as the mouse path does.
- **Touch up / cancel:** delete from `touches`, `releaseInputPointer`.
  - Pending touch that never started (a tap): `beginStroke` then `finishStroke` at that point so a tap leaves a dot, like a mouse click.
  - Owner of an open stroke: `finishStroke(x, y)` (pointercancel: same, do not drop the stroke).
  - If a gesture was active and `touches.size < 2`: end the pan like `endPanDrag` does
    (`isPanning = false`, remove `is-panning`, `commitCameraExactNow()` if the camera isn't committed).
  - When `touches.size === 0`: clear `touchGesture`, `touchGestureLatched`, `touchStrokeId`, `pendingTouch`.
    While fingers remain after a pinch, the leftover finger must **not** start drawing (that is what `touchGestureLatched` is for).
- **Cleanup:** extend `abandonActiveDrag()` (called on window blur and `visibilitychange`) to also reset all touch
  state and end any touch gesture, so nothing can latch.
- **Long-press menu:** `inputSurface.addEventListener('contextmenu', (e) => e.preventDefault())` (touch devices fire it on long press; mouse right-click already pans so this should be safe, but confirm right-click glide/pan still works).

## Gotchas

- `schedulePanExactCommit` bails out unless `isPanning` is true, so set it for the whole gesture.
- `beginStroke` returns silently if `isDrawing || isPanning`; the gesture must be fully ended before any new stroke.
- Don't add `touchstart`/`touchmove` listeners; Pointer Events only (mixing them causes duplicate synthetic mouse events).
- Tooltip `mouseenter`/`mousemove` listeners elsewhere in the file stay untouched.
- Known limitation (leave alone): a resting palm plus a finger counts as two touches and will pan.

## Out of scope
Stage 2 items above, pressure/tilt, two-finger-tap undo, any storage/codec change, new tests.

## Hand test (user)
1. Phone/tablet: one finger draws; a quick tap leaves a dot; two fingers pan and pinch smoothly; lifting one finger after a pinch does not draw; page doesn't scroll or pull-to-refresh.
2. Pinching never leaves a stray mark from the first finger.
3. Tablet with a pen: pen draws; once pen has touched/hovered, a single finger doesn't draw but two fingers still pan/zoom.
4. Huion Kamvas 13 (Windows): pen leaves ink now. If still nothing, run the diagnostic in `ART_TRAINER_PEN_INPUT_TIER1_IMPLEMENTATION_PLAN.md` before changing code.
5. Desktop mouse: draw, right-click glide, hold-right-drag pan, wheel zoom all unchanged.

---

## Follow-up 1 (after review of Haiku's stage 1 result)

Review verdict: matches the plan; mouse/pen paths only gained the `touchStrokeId === null` guards. Two small fixes, both in `js/main.js`:

1. **3+ finger jump.** `handleTouchEnd`: after `touchPoints.delete(...)`, if a gesture is still active and `touchPoints.size >= 2`, call `rebaseTouchGesture()`. Today `touchMidpointAndSpread` reads the first two map entries; lifting a finger changes which two those are, but `touchGesture.lastCx/lastCy/lastDist` stay stale, so the next move jumps the camera/zoom.
2. **Pinch writes localStorage every frame.** In `applyTouchGestureMove`, replace `saveViewNow()` with `saveViewSoon()` (already used by `commitCameraExactNow`). Leave the wheel handler alone.

Do NOT change anything else. In particular, do not try to "discard" a late-landing second finger's stroke: that touches recognition/practice accounting. See hand-test item below first.

Extra hand test: put down one finger, wait ~100 ms, then add a second and pinch. A small dot/tick from the first finger is expected there (stroke already started after 60 ms) and it counts as a stroke for stats/recognition. If this is annoying in practice, tell me and I'll plan either a longer delay or a proper discard path.
