# Art Trainer — Glide Navigation (Joystick Panning) Plan

Status: **implemented 2026-11-02** (Phases 1–3). Phase 4 (skeleton) was measured and
deliberately **not built** — see §11. Supersedes middle-button drag panning.

## 1. Goal

Replace "hold middle mouse and drag" with a **toggled glide mode**:

1. A single middle click enters glide mode. Another middle click (or `Esc`) leaves it.
2. In glide mode the pointer is locked to the screen centre. The mouse acts as a virtual
   joystick: how far the virtual stick is pushed from centre sets the glide **direction**
   and **speed**. Push right → the view moves right. Push further → faster.
3. A small dead zone ignores hand tremor around centre.
4. Velocity is **lerped** (exponentially smoothed) so the view eases in and out.
5. Drawing is disabled while gliding.
6. The normal crosshair cursor is replaced by a centre **glide indicator** (ring + dot that
   shows the current stick deflection). The cursor is *not* simply hidden, so the user can
   always see that the mode is on and how hard they are pushing.
7. While moving fast the newly exposed canvas may be drawn in a cheaper "skeleton" form and
   is refined to the exact drawing when motion slows or stops (Phase 4, kept only if
   measurement shows it wins).

Why: with a lot of zoom the user must re-grab the canvas constantly, which is tiring and
wears the middle button.

## 2. Non-goals / constraints

- Must keep working by double-clicking `index.html` (`file://`): no ES modules, no server,
  no fetch (`.agents/AGENTS.md`).
- No idle render loop (`PROJECT_OVERVIEW.md` §9). The glide loop runs **only** while
  glide mode is on *and* something is moving; it stops itself when velocity is ~0 and the
  stick is inside the dead zone, and restarts on the next mouse movement.
- Left-click drawing, wheel zoom, Space-to-draw and all telemetry are unchanged except that
  drawing is refused during glide.
- No persisted settings in this change (constants only; see §9).

## 3. Interaction design

| Input | Not gliding | Gliding |
|---|---|---|
| Middle click | enter glide (ignored while a stroke is in progress) | exit glide |
| `Esc` | closes stats drawer (existing) | exit glide |
| Mouse move | normal cursor / drawing | moves the virtual stick |
| Left click / Space | draw | ignored |
| Wheel | zoom at pointer | zoom at **screen centre** (pointer is locked there) |
| Window blur / tab hidden | — | exit glide |
| Browser releases pointer lock (e.g. user pressed `Esc`) | — | exit glide |

Direction convention: stick right → view travels right → canvas content slides left
(`cameraX -= vx * dt`, because `screen = world * scale + camera`).

Speed is in **screen pixels per second**, independent of zoom, so gliding feels the same
zoomed in or out.

## 4. Math (pure module `js/glide-math.js`)

Everything numeric lives in a UMD module (same style as `viewport-math.js`) so it can be
unit-tested in Node.

- `clampStick(sx, sy, maxRadius)` — clamps the accumulated stick vector to a circle.
- `stickToTargetVelocity(sx, sy, config)`:
  - `r = hypot(sx, sy)`; if `r <= deadZone` → `(0, 0)`.
  - `t = min(1, (r - deadZone) / (maxRadius - deadZone))` (continuous at the dead-zone edge,
    no jump).
  - `speed = maxSpeed * t ** exponent` (exponent > 1 gives fine control near centre).
  - velocity = unit(stick) × speed.
- `smoothVelocity(current, target, dtMs, tauMs)` — frame-rate independent exponential
  smoothing: `alpha = 1 - exp(-dt / tau)`; `v += (target - v) * alpha`.
- `quantizeCamera(virtual, committed, dpr)` — returns `committed + round((virtual -
  committed) * dpr) / dpr`, see §6.
- `DEFAULTS` (as tuned after hands-on use): `maxRadius 320`, `deadZone 10`, `exponent 1.7`,
  `tauMs 70`, `maxSpeedViewportsPerSecond 0.5` (× larger viewport dimension, in px/s).

## 5. Runtime design (`js/main.js`)

State object `glide`: `active`, `mode` (`'pending' | 'locked' | 'anchor'`), `anchorX/Y`,
`stickX/Y`, `vx/vy`, `virtualX/Y`, `lastCameraX/Y`, `frame`, `lastTime`.

- **Enter** (`mousedown` button 1, not drawing, not data-operation): set `isPanning = true`
  (this reuses the existing guards, the pan-commit timer check and the blit commit path),
  add `body.is-panning is-gliding`, interrupt an in-flight prompt attempt exactly like the old
  middle-drag did, and request pointer lock on `#canvas-input-surface`.
  - `pointerlockchange` → `mode = 'locked'`, stick reset to 0, indicator at centre, crosshair
    hidden (`body.glide-locked`).
  - `pointerlockerror`, missing API or a throw → `mode = 'anchor'`: the cursor stays free and
    the stick is the pointer's offset from the click point; the indicator is drawn at the
    anchor. This is the Windows-style autoscroll fallback and is also what the Node test
    harness exercises.
- **Input**: in `locked` mode `mousemove` adds `movementX/Y` to the stick and clamps; in
  `anchor` mode the stick is `client - anchor`. Starting the frame loop if it is idle.
- **Frame loop** (`requestAnimationFrame`, glide only): `dt` capped at 50 ms; compute target
  velocity; smooth; advance `virtual` camera by `-v * dt`; set the live camera to the
  device-pixel-quantised value; apply the compositor preview immediately (no extra frame of
  latency); `schedulePanExactCommit()`; update the indicator dot via `transform`. Stop the
  loop when `|v| < 0.05 px/s` and the target is zero.
- **Exit**: cancel the frame, `isPanning = false`, remove classes, release pointer lock,
  restore the crosshair at the anchor, then `commitCameraExactNow()` (one exact frame; with
  Phase 4 this also refines any skeleton).
- **Wheel during glide**: zoom around the screen centre; the glide loop re-syncs `virtual`
  to the live camera whenever it detects an outside change.
- Remove the old middle-button drag branch of `mousemove`/`mouseup`.

## 6. Interaction with the existing pan optimisation

The scroll-blit commit (`renderPannedScene`) only reuses the bitmap when the camera moved a
whole number of device pixels. A smooth glide produces fractional movement every frame, which
would force a full redraw every commit and throw the optimisation away.

Fix: the loop keeps a float `virtual` camera for smooth accumulation but writes the *live*
camera as `quantizeCamera(virtual, committedCamera, dpr)`. Since commits copy the live camera
into the committed camera, every pending shift is an exact multiple of one device pixel, so
the blit path always applies and the compositor preview translates by whole pixels (crisp).
Error is at most half a device pixel, never accumulates (it is re-derived from `virtual`),
and disappears at rest.

## 7. UI

- `index.html`: add `<div id="glide-indicator">` (ring + inner dot), `aria-hidden`.
- `style.css`:
  - `body.glide-locked .custom-cursor { display: none }`;
  - `#glide-indicator` fixed, `pointer-events: none`, hidden unless `body.is-gliding`;
    ring ≈ 56 px, dot moves up to ring radius × deflection ratio; no blur, no filter, only
    `transform` updates.
- The existing `cursor: none` surface is retained.

## 6b. Phase 4 — fast-glide "skeleton" (conditional)

Hypothesis: during fast motion each commit uncovers a large area, so cost approaches a full
redraw. Drawing the *uncovered* strips cheaply (hairline width, skip strokes smaller than
~1 px on screen) and refining on slow/stop could keep commits cheap.

Process (do not assume — an earlier batching idea measured *slower*):

1. Measure exact blit commit cost vs glide speed on a 4,346-stroke scene.
2. Prototype the cheap strip pass and measure it at the same speeds.
3. Keep it only if it is clearly faster **and** looks acceptable; otherwise delete it and
   record the numbers in the implementation report.

If kept: a `skeletonDirty` flag marks that the bitmap contains cheap strips; any of
(speed below threshold, glide exit, zoom, resize) triggers one exact full redraw.

## 8. Tests

- `tests/glide-math.js` (new): dead zone, continuity at dead-zone edge, monotonic speed,
  clamp, direction symmetry, smoothing convergence and frame-rate independence, quantisation
  keeps `(quantised - committed) * dpr` an integer, never drifts more than half a device px.
- `tests/main-runtime-smoke.js`: replace the middle-drag assertions with glide assertions —
  middle click enters (classes, `isPanning`, drawing refused, no blur class), mouse movement
  moves the stick, frames move the camera in the pushed direction, dead zone does not move,
  the loop stops itself when idle (no stray RAF), middle click / `Esc` / blur exit, exit
  returns to an exact idle frame, pan commits still use the scroll-blit, wheel zoom during
  glide works.
- `tests/stats-drawer-ui.js`: assert indicator markup and that no `backdrop-filter` returned.
- Browser verification (preview pane): enter/exit, indicator visibility, real pointer-lock
  behaviour where the pane allows it, speed measurements for Phase 4.

## 9. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Pointer lock needs a user gesture and can be refused or auto-released (`Esc`, focus loss) | Enter only from the middle `mousedown`; `pointerlockchange`/`error` handled; exit glide when lock is lost; anchor-mode fallback |
| Firefox/Chrome differences in `movementX` units | Single sensitivity constant; documented |
| Pointer lock under `file://` | Allowed in Chromium and Firefox; fallback exists regardless |
| Locked pointer makes UI buttons unreachable | Intentional — exit glide first; indicator makes the mode obvious |
| Fractional devicePixelRatio (125%/150%) | `quantizeCamera` works in device pixels, so blits stay valid |
| Feel (speed/dead zone/smoothing) is subjective | All values in `GlideMath.DEFAULTS`; easy to tune; settings UI is a later option |
| Camera timers shared with wheel | Existing `cameraGeneration` cancellation already handles it; loop re-syncs `virtual` |

## 11. Outcome and Phase 4 decision

Built: `js/glide-math.js`, indicator markup/CSS, glide state machine in `main.js`
(toggle, pointer lock with anchored fallback, smoothed velocity loop that stops itself,
wheel zoom at centre, exit on middle click / Esc / blur / lock loss / Clear), tests
(`tests/glide-math.js`, rewritten pan/glide section of `tests/main-runtime-smoke.js`,
markup checks in `tests/stats-drawer-ui.js`). Old middle-drag panning is removed; a
middle click mid-stroke is ignored.

Browser measurements (preview pane, software canvas, 1440×900, DPR 1, real glide code path
driven by synthetic events; pointer lock is refused in the pane so the anchored fallback
was exercised; render times include a forced readback so they are pessimistic):

| Scene | Stick | Speed | Full redraws | Blit commit median / max | Frames > 33 ms (2.5 s) |
|---|---|---|---|---|---|
| 20,000 strokes | 40 px | ~100 px/s | 0 | 3.6 / 44 ms | 1 |
| 20,000 strokes | 90 px | ~515 px/s | 0 | 4.6 / 5.7 ms | 0 |
| 20,000 strokes | 160 px (max) | ~1,500 px/s | 0 | 6.6 / 14 ms | 0 |
| 60,000 strokes, same density as the 4,346-stroke scribble | 90 px | ~515 px/s | 0 | 10.8 / 13.6 ms | 0 |
| 60,000 strokes, same density | 160 px (max) | ~1,500 px/s | 0 | 2.1 / 34 ms | 2 |

Quantising the glide camera to whole device pixels (§6) kept **every** commit on the
scroll-blit path (zero full redraws in all runs).

**Phase 4 (skeleton) — not built.** The plan said to keep it only if the exact path was
costly and a cheap pass was clearly faster. Exact strip commits at maximum glide speed are
already ~2–11 ms median even with 60,000 dense strokes, so there is no headroom worth the
added visual artefacts and refine-on-stop complexity. Revisit only if a future change makes
strip repaints expensive (e.g. much heavier stroke rendering).

Not verified here: real pointer lock (needs a genuine user gesture in a real browser
window), Firefox-specific `movementX` scaling, fractional DPR in a browser (covered by unit
tests of `quantizeCamera` only). Feel constants (`GlideMath.DEFAULTS`) are first guesses and
may need tuning by hand.

## 10. Rollout order

1. `js/glide-math.js` + `tests/glide-math.js`.
2. Indicator markup/CSS.
3. `main.js` glide state, enter/exit, frame loop; delete drag pan.
4. Update smoke + UI tests; run the full suite.
5. Browser verification and measurements; Phase 4 decision.
6. Update `PROJECT_OVERVIEW.md` and write the implementation report.

## 11a. Follow-up: click vs hold (2026-11-02)

Middle button now does two things, decided as the press unfolds:

- **Quick click** (released within 250 ms, never moved 5 px): toggles glide mode.
- **Hold and move** (moved 5 px or more): classic drag-pan, restored from the original
  implementation (pan by the full distance since the press, so nothing lags the pointer).
  Releasing commits an exact frame. Works mid-stroke as before.
- A long still hold that never moves does nothing. A click while glide is on leaves glide
  on mousedown, and the matching mouseup is ignored.

Feel changes at the same time: smoothing time constant halved (140 → 70 ms) for a more
responsive stick, and top speed lowered to 0.5 viewports per second.
