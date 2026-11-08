# Art Trainer — Cursor ring size fix + two-finger canvas rotation

Builds on `ART_TRAINER_TOUCH_STAGE1_PLAN.md` (two-finger pan/pinch already in `applyTouchGestureMove`).
Rollout: **Phase A** (cursor fix + invisible camera-angle plumbing, angle always 0) then **Phase B**
(rotation gesture, snap, persistence, reset button). Review between phases.

## Decisions (from the user)
- Rotation is touch-only (two-finger twist, same gesture as pan/pinch).
- The HUD, prompt card and tracing ghost do NOT rotate. Only the drawing does.
- Prompts and direction stats stay **screen-relative**. This already holds: prompt evidence comes from
  `activePracticeStroke.directionSubpaths`, which are client (screen) coordinates, so nothing there changes.
- Rotation snaps to 0° on release when within 5°, persists across reloads, and a small "reset rotation"
  button shows only while rotated.
- Known, accepted: shape recognition and lifetime shape/relationship tallies use canvas coordinates, so
  they are judged in the canvas frame. Don't try to change that.

---

## Part 1 — Cursor ring should match the stroke width (do in Phase A)

`updateCursorSize()` (`js/main.js` ~line 3378) uses `outerSize = Math.max(12, radius + 6) * 2`, i.e.
`max(24, brushSize*scale + 12)`. A stroke is exactly `brushSize * scale` CSS px wide on screen (no clamp),
so the ring is always 12px too big and never below 24px; zoomed out it looks hugely wrong.
`* { box-sizing: border-box }` is global, so the 1px border is inside `outerSize`.

Change only that function:

    const strokeDiameter = brushSize * scale;
    const outerSize = Math.max(6, strokeDiameter + 2);   // +2 = the 1px border on each side

Keep the early return for a missing cursor and for a non-finite brush size. Don't touch the ring CSS,
the glide indicator, or where `updateCursorSize()` is called from.

---

## Part 2 — Rotation

### Camera model
Today: `screen = camera + scale * world`. New: `screen = camera + scale * R(angle) * world`, with
`R(a) = [[cos a, -sin a], [sin a, cos a]]` (angle in radians, positive = clockwise on screen because y points down).
Formulas Haiku must use exactly:

- **Canvas transform** (`ctx.setTransform(a,b,c,d,e,f)`: x' = a·x + c·y + e, y' = b·x + d·y + f):
  `a = dpr*s*cos`, `b = dpr*s*sin`, `c = -dpr*s*sin`, `d = dpr*s*cos`, `e = dpr*cameraX`, `f = dpr*cameraY`.
- **toWorld(clientX, clientY):** `dx = clientX - cameraX`, `dy = clientY - cameraY`;
  `x = (dx*cos + dy*sin) / scale`, `y = (-dx*sin + dy*cos) / scale`.
- **Rotate the view by `delta` about a screen point `p`** (content under `p` stays put):
  `camera' = p + R(delta) * (camera - p)`, `angle' = angle + delta`.
  Pan and zoom-around-point (`ViewportMath.zoomAroundPoint`) are already correct for any angle; don't change them.
- **World bounds of the viewport** (for culling): map the four screen corners (0,0), (W,0), (0,H), (W,H) through
  `toWorld`-style math, take min/max, then add the padding (`paddingCss / |scale|`). With angle 0 this must return
  exactly what `ViewportMath.worldBounds` returns today.
- Keep the angle normalised to (-π, π] after every change.

### Phase A — plumbing with angle fixed at 0 (no visible change except the ring size)

`js/viewport-math.js` (keep every existing signature working; new params are optional and trail):
- `worldBounds(cameraX, cameraY, scale, width, height, paddingCss = 0, angle = 0)`: corner-based as above.
- `previewMatrix(committedX, committedY, committedScale, liveX, liveY, liveScale, committedAngle = 0, liveAngle = 0)`:
  return `null` when the two angles differ by more than 1e-9. Otherwise unchanged. (Rotation frames are rendered exact,
  never previewed; see Phase B.)
- New `rotateAroundPoint(cameraX, cameraY, angle, pointX, pointY, delta)` returning `{ cameraX, cameraY, angle }`
  using the formula above, angle normalised, `null` if any value is non-finite.

`js/view-zoom.js`:
- `loadView` returns `angle` (0 when missing or non-finite); `saveView` accepts and stores `angle`.
- When the angle is 0, **omit the `angle` key** from the saved JSON so existing saved data and anything comparing it is unchanged.
- Legacy and default views get `angle: 0`.

`js/main.js` — add `cameraAngle` (from `savedView.angle`) and `committedCameraAngle`, then thread them through every place that
converts between screen and canvas. The complete list (grep `cameraX`, `committedCameraX`, `toWorld`, `worldBounds`,
`previewMatrix`, `scale + camera` to be sure nothing is missed):
- initial state (~line 33-38) and `saveViewNow` (~line 49: include `angle: cameraAngle`)
- `toWorld` (~2863), `viewportWorldBounds` (~2870, pass the angle)
- `acceptedClientPoint` fallback (~2934): forward-transform with the rotation
- `renderFullScene` (~3066-3089): committed angle in the transform and in the bounds
- `renderPannedScene` (~3100): add a `previousAngle` param; `return false` when `previousAngle !== committedCameraAngle`
  (forces a full redraw). Where it paints exposed strips, convert each strip's screen rect to world bounds via the corner
  method (with the committed angle), not the axis-aligned shortcut. The call site is in `commitCameraExactNow` (~3231).
- `cameraStatesMatch` (~3170): also compare angles
- `applyCameraPreview` (~3180) and `previewMetrics` (~3241): pass both angles to `previewMatrix` (already null-safe)
- `commitCameraExactNow` (~3214), `applyResize` (~3363) and the Clear Canvas handler (~4478): copy the angle into the committed angle with the other committed values
- `drawIncrementalSegment` (~3315): rotated transform with the live angle

Do not change glide, wheel, or the mouse/pen pan code: they only move the camera in screen space.
"Save as PNG" doesn't use the camera; leave it.

Phase A hand test: everything looks and behaves exactly as before (draw, pan, wheel zoom, pinch, glide, reload keeps the view), and the ring now hugs the stroke width at every zoom.

### Phase B — gesture, snap, persistence, reset button

**Gesture (`applyTouchGestureMove` and `rebaseTouchGesture`, `js/main.js` ~3910-3990).** Extend `touchGesture` with
`lastAngle`, `accumDelta`, `rotationUnlocked`, and `lastCx/lastCy` (already there).
- Finger angle = `Math.atan2(b.y - a.y, b.x - a.x)` for the first two touches. `rebaseTouchGesture` records it (and resets `accumDelta`).
- Each move: `delta = wrapToPi(newAngle - lastAngle)`, then `lastAngle = newAngle`.
- Ignore rotation (delta = 0) while the finger distance is < 30 px (the angle is unstable).
- **Dead zone** so an ordinary pinch/pan doesn't wobble the canvas: if `cameraAngle === 0` at gesture start,
  `rotationUnlocked` starts false. While locked, add `delta` to `accumDelta`; once `|accumDelta| >= 6°` set
  `rotationUnlocked = true` and use `delta = accumDelta - sign(accumDelta) * 6°` for that frame (no visible jump).
  If the canvas was already rotated at gesture start, it starts unlocked.
- Order each frame, all about the current midpoint: pan by midpoint movement (existing), zoom (existing), then
  `ViewportMath.rotateAroundPoint(cameraX, cameraY, cameraAngle, m.cx, m.cy, delta)` and store the result.
- If the angle changed this frame: do **not** use the preview path. Schedule one exact render per animation frame:
  keep a `rotationFrame` id; if null, `requestAnimationFrame(() => { rotationFrame = null; commitCameraExactNow(true); })`.
  (`commitCameraExactNow` already cancels pending preview/timers.) Also call `saveViewSoon()` instead of `saveViewNow()` for rotation.
  If the angle did not change, keep today's preview/commit logic untouched.
- The gesture already calls `interruptActivePromptAttempt(false)` on start, so prompt attempts are already interrupted; keep it.
- `updateCursorSize()` is unaffected (the ring is a circle).

**Snap on release.** In `endTouchGesture` (called when fewer than two fingers remain): if `0 < |cameraAngle| < 5°`, call
`rotateAroundPoint(..., last midpoint, -cameraAngle)` so the angle becomes exactly 0, then `commitCameraExactNow(true)`.
Store the last midpoint on `touchGesture` for this. Also make sure any pending `rotationFrame` is cancelled before the final commit.

**Persistence.** Already handled by `ViewZoom` from Phase A. Make sure `pagehide`'s `saveViewNow` includes the angle.

**Reset button.**
- `index.html`: one button `#rotation-reset-btn`, class `ui-element`, `hidden` by default, `aria-label="Reset rotation"`, with a small inline SVG rotate-arrow icon, placed next to `#zoom-indicator`.
- `css/style.css`: style it like `.zoom-indicator` / the other HUD panels (`--panel-bg`, `--panel-border`, `--text-color`), positioned directly above the zoom indicator (bottom-left), at least 40×40 px so it is easy to tap. `[hidden]` must hide it.
- `js/main.js`: a small `updateRotationUi()` that sets `button.hidden = (Math.abs(cameraAngle) < 1e-6)`. Call it after any angle change (gesture, snap, reset) and once at startup.
  Click handler: rotate about the viewport centre `(innerWidth/2, innerHeight/2)` by `-cameraAngle`, call `interruptActivePromptAttempt(false)` if a prompt attempt has raw candidates (same guard as pan), `commitCameraExactNow(true)`, `saveViewNow()`, `updateRotationUi()`. Ignore while `dataOperationInProgress`, `isDrawing` or `isPanning`.
- It hides along with the rest of the chrome when the UI is hidden (it has `ui-element` like the others; follow whatever `body.ui-hidden` already does to them).

### Gotchas
- Sign conventions are the likely source of bugs. If a stroke doesn't land under the finger on a rotated canvas, `toWorld` and the canvas transform disagree; re-check them against the formulas above before anything else.
- `beginStroke` bails if `isPanning`; the rotation gesture sets `isPanning` like the pinch already does. Don't change that.
- Don't touch stroke storage, codecs, telemetry, recognition or the evaluator. Strokes stay in canvas coordinates; only the view changes.
- If the Touch stage 1 "Follow-up 1" edits are present in `js/main.js` (rebase after a finger lifts, `saveViewSoon` in the pinch), keep them. If they're not present, don't add them here.
- No new tests.

### Phase B hand test
1. Two-finger twist rotates the canvas smoothly around the fingers; ordinary pinch/pan does not wobble it (first ~6° ignored).
2. Strokes drawn on the rotated canvas land exactly under the finger/pen; pan and pinch still work while rotated.
3. Release within ~5° of upright snaps to exactly upright; the reset button never shows when upright.
4. While rotated, the reset button shows; tapping it returns to upright. Reload keeps the rotation (and the button).
5. HUD, prompt card and tracing ghost stay upright. A prompt attempt in progress is cancelled when you start a twist, as for pan/zoom.
6. Desktop mouse and pen: draw, wheel zoom, right-click glide and hold-right-drag pan unchanged.
7. Clear Canvas and Save as PNG behave as before.
