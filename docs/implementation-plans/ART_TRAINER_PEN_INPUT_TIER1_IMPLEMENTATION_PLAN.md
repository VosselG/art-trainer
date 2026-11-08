# Art Trainer — Pen input (Tier 1) implementation plan

Status: **implemented 2026-11-08** (see section 13 for results). No commit has been made.

Origin: `docs/ideas/pen_and_touch_support.txt`.

Scope: **pen only** (plus keeping mouse behaviour identical). No touch drawing, no two-finger
pan, no pinch zoom, no pressure, no CSS touch rules. Those are deliberately deferred.

---

## 0. Executive summary

The app listens for mouse events only (`mousedown` / `mousemove` / `mouseup`). A pen that
reports as a stylus without compatibility mouse events produces **zero ink**, which matches the
reported symptom exactly.

This plan migrates canvas input to **Pointer Events** (`pointerdown` / `pointermove` /
`pointerup` / `pointercancel`), adds pointer capture, explicitly ignores touch, and hardens the
app against stuck input states.

Three properties matter more than the feature itself:

1. **Change budget is tiny.** One production file (`js/main.js`) and one test file. No HTML,
   no CSS, no telemetry, no storage schema, no persistence format, no scoring.
2. **Mouse behaviour must be provably unchanged.** The existing test suite already encodes
   that behaviour; it is converted *first* so it fails against today's code, then passes again
   only when the migration is complete.
3. **Zero data risk.** No storage key, codec, journal, backup or drawing format is touched.
   Rollback is `git checkout -- js/main.js`.

Reviewed honestly: **this plan cannot fix every plausible cause of "zero ink".** Section 2
exists because one likely cause (pen mapped to the wrong display) is not a code problem at all.
Tier 1 fixes the other two. Diagnose before implementing.

---

## 1. Symptom, and what it implies

Reported: on a Huion Kamvas 13, the pen leaves **no ink at all — not even a dot**. A mouse works
normally on the same machine.

That is a stronger signal than "drawing feels wrong", and it narrows the causes sharply.

| # | Hypothesis | Would Tier 1 fix it? | How to confirm |
|---|---|---|---|
| H1 | Pen never reaches the browser: driver mode, Windows Ink off, or pen mapped to a different display than the browser window | **No** | Section 2, step 1 and 5 |
| H2 | Pen reaches the browser as a pointer, but no compatibility mouse events are synthesised | **Yes** | Section 2 diagnostic page |
| H3 | Events arrive, but an app guard has latched (`glide.active`, `isDrawing`, `isPanning`) and silently rejects every stroke | **Yes** | Section 2, reload test |
| H4 | App crashed on startup, so no handlers are attached at all | No | Section 2, step 3 + console |

Current ranking, based on the code: **H1 and H3 are the strongest**, H2 is plausible but less
likely on Windows Chrome/Edge, and H4 would break buttons too.

Important nuance for H1: on a pen display, if the Huion working area maps to the tablet but the
browser window sits on the primary monitor, pen presses land on whatever is on the tablet screen
— often empty desktop. Everything else about the machine looks fine. This produces exactly the
reported symptom and requires **no code change** to fix.

---

## 2. Phase 0 — diagnosis (before any coding)

Ten minutes, no code. Record the answers; they decide whether Tier 1 is the cure or merely the
foundation.

### Step 1 — Does the pen work outside the browser?
Open MS Paint (or Windows Ink Workspace) on the same machine and draw.

- **No ink there either** → H1. The tablet/driver/mapping is at fault. Stop; fix the driver
  first. Tier 1 will not help.
- **Ink appears** → continue.

### Step 2 — Reload test (decides H3)
Reload the Art Trainer page and try the pen immediately on a fresh load.

- **Draws right after reload, then stops** → H3. An app guard latched. Tier 1 fixes this class
  of bug and this is very likely the answer.
- **Never draws, even on a fresh load** → H3 is unlikely; continue.

### Step 3 — Do the buttons respond to the pen?
Tap “Start practice” and a HUD tile with the pen.

- **No reaction** → input is not reaching the page (H1) or the app crashed (H4). Open the
  DevTools console and report any red error. Continue to step 5.
- **Taps work** → the page is receiving pen input. Continue.

### Step 4 — Console check
Open DevTools (F12) → Console. Note any error. Then, with the page focused, run:

```js
navigator.maxTouchPoints
matchMedia('(pointer: fine)').matches
window.PointerEvent ? 'pointer-events' : 'no-pointer-events'
```

A clean console plus `pointer-events` is the expected healthy result.

### Step 5 — Display mapping check (decides H1)
Confirm which monitor the browser window is on, and where the Huion working area is mapped
(Huion driver → Working Area). Then drag the browser window onto the Kamvas display and retry.

- **Starts working** → H1, fixed by configuration. No code needed.

### Step 6 — Diagnostic page (definitive, optional)
Add `tests/pen-diagnostic.html` (spec in Appendix D) and open it **on the affected machine**.
It prints, in order, every `pointerdown` / `mousedown` / `pointermove` it receives with
`pointerType`, `pointerId`, `button`, `buttons`, `pressure`, and whether compatibility mouse
events follow the pointer events.

The single most informative line is the counter for `pointerdown`:

- `pointerdown: 0` → the browser never saw the pen. H1/H4.
- `pointerdown: N, pointerType=pen, mousedown: 0` → H2. Tier 1 is the fix.
- `pointerdown: N, pointerType=pen, mousedown: N` → the app should already be drawing;
  if it is not, H3.

### Phase 0 outcome

| Finding | Action |
|---|---|
| H1 | Fix driver/mapping first. Tier 1 still worth doing, but it is not the fix. |
| H2 or H3 | Proceed with Tier 1 as specified. |
| H4 | Separate bug; stop and investigate the startup error first. |
| Inconclusive | Proceed. Tier 1 removes H2 and H3 permanently *and* gives us the instrumentation to tell what is left. |

---

## 3. Current implementation — facts

| Concern | Where | Notes |
|---|---|---|
| Hit-test surface | `index.html:15`, `css/style.css:62-68` | `#canvas-input-surface`, `position:absolute; inset:0; z-index:3`. The canvas above/below it is `pointer-events:none` (`css/style.css:48-58`), so the div is the sole receiver. |
| Surface lookup | `js/main.js:2` | `inputSurface = getElementById('canvas-input-surface') \|\| canvas`. |
| Draw start | `js/main.js:3860-3874` | `mousedown`; `button === 0` → `beginStroke`. |
| Draw/pan move | `js/main.js:3876-3900` | `mousemove` on `window`; also moves the custom cursor. |
| Draw/pan end | `js/main.js:3902-3913` | `mouseup`; `button === 0` → `finishStroke`, pan buttons handled first. |
| Pan buttons | `js/main.js:3785-3788` | `PAN_BUTTONS = [1, 2]`, `PAN_CLICK_MAX_MS = 250`, `PAN_DRAG_THRESHOLD_PX = 5`. |
| Glide | `js/main.js:3685-3782` | Uses `e.movementX/Y` when pointer-locked, `e.clientX/Y` in anchor mode. Pointer Events inherit these fields, so no change is needed. |
| Wheel zoom | `js/main.js:3824-3858` | Unchanged by this plan. |
| Stroke start | `js/main.js:3378-3406` | Guards `if (isDrawing \|\| isPanning) return;`. |
| Stroke end | `js/main.js:3440-3539` | Requires `isDrawing && currentStroke`. |
| Window blur | `js/main.js:3819-3822` | Clears `panPress` and calls `endPanDrag()`. **Does not finalise an active stroke.** |
| Visibility change | `js/main.js:3780-3782` | Exits glide when hidden. **Does not finalise an active stroke.** |
| Tooltips | `js/main.js:1438+` etc. | ~20 unrelated `mouseenter` / `mousemove` listeners. **Do not touch.** |
| Tests | `tests/main-runtime-smoke.js` | Fake DOM via `eventTarget()`; `inputSurface` at line 73, fake window at 201, `dispatchWindow` at 313. About 63 mouse-event dispatches. |

### The latent bug that makes H3 credible

Nothing finalises a stroke when the page loses focus or the pointer is cancelled. If a stroke
begins and its `mouseup` never arrives, `isDrawing` stays `true` forever. From then on:

- `mousedown` never calls `beginStroke` (`!isDrawing` fails at line 3868);
- even if it did, `beginStroke` returns at line 3379.

Result: **permanent zero ink until reload.** A pen that loses contact, or that triggers a
Windows Ink gesture, is exactly the kind of pointer that produces a missing `mouseup`.

A second latched state exists: if `glide.active` is ever `true`, drawing is disabled by the
`!glide.active` condition at line 3868, and `glideHandleMove` consumes every move. A pen's
barrel button commonly emulates right-click (`button === 2`), which is a pan button — so a
single accidental barrel press can enter glide.

---

## 4. Goals and non-goals

### Goals

1. A pen on Windows draws freehand strokes with the same quality and telemetry as a mouse.
2. A pen can pan and zoom exactly as a mouse can.
3. Mouse behaviour is byte-for-byte equivalent in observable terms: same strokes, same
   telemetry, same prompt completion, same tests.
4. An interrupted gesture can **never** leave the app permanently unable to draw.
5. Touch input remains inert, exactly as today.

### Non-goals (explicitly out of scope)

- Touch drawing, palm rejection heuristics for touch devices.
- Two-finger pan, pinch zoom, `touch-action`, viewport meta changes.
- Pressure, tilt, eraser tip, hover preview.
- Any change to `index.html`, `css/style.css`, scoring, prompts, telemetry, storage or backup.
- Mobile layout work.

---

## 5. Design

### 5.1 Event model

Replace exactly three listeners; leave every other mouse listener alone.

| Today | Becomes | Target |
|---|---|---|
| `mousedown` | `pointerdown` | `inputSurface` |
| `mousemove` | `pointermove` | `window` |
| `mouseup` | `pointerup` | `window` |
| — | `pointercancel` | `window` (new) |

`wheel` stays `wheel`. Tooltip `mouseenter`/`mousemove` listeners stay untouched.

### 5.2 State ownership

Deliberately minimal — no new state machine, no refactor of `isDrawing` / `isPanning` /
`panPress` / `glide`.

Add one variable:

```js
let inputPointerId = null;  // pointer that currently owns a stroke or a pan drag
```

Everything else keeps using the existing `lastMouseX` / `lastMouseY` (already updated on every
move and on press) and the existing flags.

Single-pointer ownership is sufficient because only mouse and pen are accepted, and each
produces one pointer at a time. A second simultaneous device loses ownership, which is an
acceptable and safe degradation.

### 5.3 Decisions

| # | Decision | Rationale | Alternative rejected |
|---|---|---|---|
| D1 | Migrate to Pointer Events rather than adding parallel `touchstart`/`pointer` handlers | One input model; `pointerType` becomes available; no duplicate-event risk | Adding touch listeners alongside mouse → synthetic mouse events after touch, double strokes |
| D2 | Hard-ignore `pointerType === 'touch'` | Preserves today's behaviour exactly (touch does nothing) and prevents a palm or stray finger starting a stroke | Treating touch as a pointer → out-of-scope drawing on touch devices |
| D3 | Set pointer capture on `pointerdown`, release on up/cancel | A stroke survives the pointer leaving the surface/window; fixes the class of bug behind H3 | No capture → missed `pointerup` outside the window |
| D4 | Finalise a stroke on `pointercancel`, `blur`, and `visibilitychange` | The ink is already on the canvas; the only safe outcome is to close the stroke cleanly | Discarding the stroke → needs canvas rollback and telemetry rollback for no benefit |
| D5 | Self-heal an orphaned stroke on the next primary press | A second `pointerdown` with `button === 0` while `isDrawing` is true is impossible in a healthy session, so it is provably an orphan | Detecting staleness heuristically → fragile |
| D6 | Pen may **drag-pan**, but a quick pen click does **not** toggle glide | Direct drag is the natural pen navigation; silent glide mode is the trap that disables drawing | Full parity → one accidental barrel press can disable drawing with no visible cause |
| D7 | No legacy mouse fallback | Pointer Events are supported by every browser this app targets (2019+) | Dual code paths → more to break, and the tests would only cover one |
| D8 | Return `'mouse'` when `pointerType` is falsy | Keeps the Node fixture and any odd embedding honest without conditional branches in tests | Hard requirement on `pointerType` → fixture noise |
| D9 | Do not call `preventDefault()` on `pointerdown` | Not needed for pen; mouse parity preserved | Suppressing compatibility events is irrelevant once mouse listeners are gone |
| D10 | No pressure plumbing | Out of scope; the stroke model is uniform-width | Changes persistence + rendering + telemetry |

### 5.4 Handler design (sketch, not final code)

```js
const INPUT_POINTER_TYPES = new Set(['mouse', 'pen']);
let inputPointerId = null;

function acceptsPointer(e) {
  return INPUT_POINTER_TYPES.has(e.pointerType || 'mouse');   // D8
}
function capturePointer(id) {
  if (id == null || typeof inputSurface.setPointerCapture !== 'function') return;
  try { inputSurface.setPointerCapture(id); } catch (_) { /* pointer already gone */ }
}
function releasePointer(id) {
  if (id == null || typeof inputSurface.releasePointerCapture !== 'function') return;
  try {
    if (typeof inputSurface.hasPointerCapture !== 'function' || inputSurface.hasPointerCapture(id)) {
      inputSurface.releasePointerCapture(id);
    }
  } catch (_) { /* nothing captured */ }
}
function abandonActiveDrag() {
  if (isDrawing) finishStroke(lastMouseX, lastMouseY);          // D4
  if (isDrawing) {                                              // D5 defensive reset
    isDrawing = false; currentStroke = null; currentStrokeIndex = -1;
    activeRecognitionMeta = null; activePracticeStroke = null;
    document.body.classList.remove('is-drawing');
  }
  if (panPress) { endPanDrag(); panPress = null; }
  inputPointerId = null;
}
```

`pointerdown`:

```js
function handlePointerDown(e) {
  if (!acceptsPointer(e)) return;                 // D2
  if (dataOperationInProgress) { e.preventDefault(); return; }

  if (e.button === 0 && isDrawing) abandonActiveDrag();   // D5 orphan recovery
  inputPointerId = e.pointerId;
  capturePointer(e.pointerId);                    // D3

  if (PAN_BUTTONS.includes(e.button)) {
    e.preventDefault();
    if (glide.active) exitGlide();
    else panPress = { button: e.button, x: e.clientX, y: e.clientY, time: performance.now(), dragging: false };
  } else if (e.button === 0 && !isDrawing && !glide.active) {
    beginStroke(e.clientX, e.clientY);
  }

  lastMouseX = e.clientX;
  lastMouseY = e.clientY;
}
```

`pointermove` — identical to today's `mousemove` body, with two additions: ignore non-accepted
types, and gate stroke/pan work on `e.pointerId === inputPointerId`. Cursor updates keep
running for mouse **and pen hover** (pen hover produces `pointermove` with `buttons === 0`).

`pointerup`:

```js
function handlePointerUp(e) {
  if (!acceptsPointer(e)) return;
  if (inputPointerId !== null && e.pointerId !== inputPointerId) return;

  if (panPress && e.button === panPress.button) {
    const press = panPress, wasDragging = press.dragging;
    endPanDrag();
    panPress = null;
    const quick = performance.now() - press.time <= PAN_CLICK_MAX_MS;
    const mayGlide = (e.pointerType || 'mouse') !== 'pen';     // D6
    if (!wasDragging && quick && mayGlide && !isDrawing && !glide.active) enterGlide(press.x, press.y);
  } else if (e.button === 0 && isDrawing) {
    finishStroke(e.clientX, e.clientY);
  }

  releasePointer(e.pointerId);
  if (!isDrawing && !panPress && !glide.active) inputPointerId = null;
}
```

`pointercancel`: call `abandonActiveDrag()`.

Wire `abandonActiveDrag()` into the existing `blur` handler (`main.js:3819-3822`) and into the
hidden branch of the existing `visibilitychange` handler (`main.js:3780-3782`), keeping their
current behaviour.

---

## 6. Change list

### 6.1 `js/main.js` — the only production change

1. Add `INPUT_POINTER_TYPES`, `inputPointerId`, and the four helpers (`acceptsPointer`,
   `capturePointer`, `releasePointer`, `abandonActiveDrag`).
2. Replace the `mousedown` listener (3860-3874) with `pointerdown`.
3. Replace the `mousemove` listener (3876-3900) with `pointermove`, adding the type and
   pointer-id gates only. Body otherwise unchanged.
4. Replace the `mouseup` listener (3902-3913) with `pointerup`, adding the release and the D6
   glide condition.
5. Add a `pointercancel` listener.
6. Replace the body of the `blur` handler (3819-3822) with `abandonActiveDrag()`.
7. Add `abandonActiveDrag()` to the hidden branch of `visibilitychange` (3780-3782).

Explicitly **not** changed: `wheel`, tooltips, glide internals, `beginStroke`,
`appendStrokePoint`, `finishStroke`, rendering, camera commits, telemetry, persistence.

### 6.2 No other production file

`index.html`, `css/style.css`, `config.js`, all `lib/`, and every `js/*` other than `main.js`
stay byte-identical. This is the main safety property of Tier 1.

### 6.3 Docs

- `docs/PROJECT_OVERVIEW.md` → “Input geometry”: one sentence stating canvas input is
  Pointer Events (mouse and pen; touch ignored) and that cancelled/focused-out gestures are
  finalised.
- This plan: set status to implemented with the observed test results.

---

## 7. Test plan

### 7.1 Order of work — fail first

This is the single most important risk control. The suite must be **red before it is green**.

1. **T1 (tests only).** Convert `tests/main-runtime-smoke.js` dispatches from mouse to pointer
   events and add the fixture stubs. Run the suite. It **must fail** — today's `main.js` has no
   pointer listeners. Record the failure.
2. **T2.** Implement `js/main.js`. Run the suite. It must pass with no assertion edits.
3. **T3.** Add the new pen/cancel/recovery cases (table below) and confirm they fail if the
   relevant guard is removed — spot-check by temporary reversion, then restore.

A green suite after T1 proves the tests are not actually exercising the new path.

### 7.2 Fixture changes in `tests/main-runtime-smoke.js`

- `inputSurface` (line 73) needs `setPointerCapture`, `releasePointerCapture`,
  `hasPointerCapture` stubs; record calls so capture can be asserted.
- Convert ~63 dispatches: `'mousedown'` → `'pointerdown'`, `'mousemove'` → `'pointermove'`,
  `'mouseup'` → `'pointerup'`, adding `pointerId: 1, pointerType: 'mouse'`.
- Leave `'wheel'`, `'mouseenter'`, `'mouseleave'`, `'click'`, `'keydown'`, `'blur'`,
  `'pagehide'`, `'resize'` dispatches alone.
- Existing `requestPointerLock` stub at line 828 is unchanged.

### 7.3 New cases

| # | Case | Setup | Expected |
|---|---|---|---|
| N1 | Pen draws | `pointerdown` pen; 3 moves; `pointerup` | One stroke stored; `is-drawing` cleared; telemetry counted once |
| N2 | Hover does not draw | `pointermove` pen, `buttons: 0` | Cursor transform updates; stroke count unchanged |
| N3 | Touch ignored | `pointerdown/move/up` with `pointerType:'touch'` | No stroke; no `is-drawing` |
| N4 | Foreign pointer ignored | down pen id 7, move/up id 9 | No effect on the active stroke |
| N5 | Capture | pen down | `setPointerCapture(7)` recorded; released on up |
| N6 | Pointer cancel | down, move, `pointercancel` | `is-drawing` false; stroke finalised; autosave scheduled |
| N7 | Blur mid-stroke | down, move, `blur` | Same as N6 |
| N8 | Orphan recovery | down, move, (no up), down again | First stroke finalised, second starts; app still draws |
| N9 | Pen quick click does not glide | down/up pen, button 2, quick | `glide.active` stays false |
| N10 | Mouse parity | the existing button-1/2 pan and glide cases | Unchanged results |

### 7.4 What must not change

The existing assertions covering stroke count, RDP compression (`coords.length === 4`),
direction bins, distance totals, prompt completion, prompt evidence, resets, backups, and the
performance checks all remain valid and unedited. If any of them needs an edit to pass, the
migration has changed behaviour and must be reconsidered.

---

## 8. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| **Silent test rot** — suite green while input is dead | Severe: looks verified, is not | Fail-first order (7.1); T1 must be red |
| **Double events** — a mouse listener left behind | Every pen/mouse stroke duplicates | Grep `addEventListener('mouse` in `js/main.js` after the change; the only survivors may be tooltip `mouseenter`/`mousemove` on UI elements, none on `inputSurface` or `window` for down/up |
| **Capture breaks window listeners** | Strokes stop mid-draw | Captured events still bubble to `window`; verify with N5 + a manual mid-stroke excursion off-window |
| **Pending stroke finalised at an odd time** | Prompt may complete from a cancelled stroke | Accepted and documented: the ink is real and already rendered |
| **Glide trap persists for pen users** | “Still doesn't work” | D4 + D6 + orphan recovery; instruct Esc in the manual script |
| **`pointerId` absent in fixture** | Tests silently take the wrong branch | `acceptsPointer` defaults to `'mouse'`; ids are explicit in new cases |
| **Wrong root cause (H1)** | Ship a correct change that does not fix the sister's symptom | Phase 0 gate; expectations set in section 2 |
| **Behaviour drift in telemetry** | Practice data differs from mouse | No telemetry file touched; existing assertions unedited |

---

## 9. Verification and rollout

### Automated

1. `node tests/main-runtime-smoke.js` — the primary gate.
2. Full suite over `tests/*.js`, excluding `harness.js` and the three `generate-*` helpers.
   Baseline is **81 passed / 0 failed**; it must return to exactly that, plus the new assertions.
3. `node -e "require('./js/prompt-geometry')"`-style smoke on the touched file is not possible
   (`main.js` is browser-only); instead confirm no syntax error by running the suite, which
   evaluates `main.js` inside the VM.
4. `git diff --check`.
5. `git status` — expect exactly two modified files plus the plan/diagnostics.

### Manual, on the affected machine (acceptance script)

1. Load the site fresh. Draw a straight line with the pen — ink follows the tip.
2. Draw a circle — it should register in the HUD as a recognised shape.
3. Start a prompt, trace it, confirm the approximation updates and completion fires.
4. Press the pen's barrel button and drag — the canvas pans without drawing.
5. Quick-click the barrel button — the canvas must **not** enter glide mode.
6. Draw, then Alt-Tab away mid-stroke, then return — the app must still draw.
7. Wheel-zoom (or two-finger scroll on a pen display's touch ring, if present) — unchanged.

If step 1 still fails after a clean reload, Phase 0 was inconclusive and we are in H1 territory.

---

## 10. Definition of done

- [ ] Phase 0 answers recorded (at minimum: reload test and Paint test).
- [ ] T1 committed to the working tree first, observed failing.
- [ ] `js/main.js` migrated; no mouse down/move/up listeners on the canvas path remain.
- [ ] Full suite green at the pre-existing baseline plus the new cases.
- [ ] New cases N1–N10 pass and N8/N9 fail if their guards are removed.
- [ ] `git diff --check` clean; only `js/main.js` and `tests/main-runtime-smoke.js` changed in
      production/test code.
- [ ] `docs/PROJECT_OVERVIEW.md` sentence added; this plan marked implemented.
- [ ] Manual acceptance steps 1–7 attempted by the user on the Kamvas, results recorded.
- [ ] Nothing committed or pushed unless the user asks.

---

## 11. Open questions

1. **Which browser and OS version** does the Kamvas machine run? Edge vs Chrome can differ in
   pen event delivery.
2. **Was the browser window on the Kamvas display** or the primary monitor?
3. **Does the pen work in MS Paint** on that machine? (Decides whether this is a code problem.)
4. Should the pen's barrel button be allowed to **toggle glide** (full mouse parity), or only
   **drag-pan**? Recommendation: drag-pan only (D6).
5. Is a **touch device** (iPad/Android) part of this milestone at all, or strictly pen? The plan
   assumes strictly pen.

---

## 12. Appendix

### A. Event mapping reference

| Mouse field | Pointer equivalent | Notes |
|---|---|---|
| `e.button` | `e.button` | tip = 0, barrel usually 2 |
| `e.buttons` | `e.buttons` | bitmask; unused for drawing |
| `e.clientX/Y` | same | identical |
| `e.movementX/Y` | same | used by locked glide; unchanged |
| — | `e.pointerId` | new; ownership |
| — | `e.pointerType` | new; `mouse` \| `pen` \| `touch` |
| — | `e.isPrimary` | unused in Tier 1 |

### B. Rollback

`git checkout -- js/main.js tests/main-runtime-smoke.js`. No storage, schema, or data migration
is involved, so rollback cannot lose practice data.

### C. Why not simply add `touchstart` handlers?

Because a pen is not a touch. On Windows the pen already reports through Pointer Events; adding
touch handlers would neither fix pen input nor respect the “no touch yet” scope, and mixing the
two creates synthetic-mouse double-fire hazards.

### D. `tests/pen-diagnostic.html` specification

A standalone page, not referenced by `index.html`, no dependencies:

- Black full-screen canvas; a dot is painted at every `pointerdown` (immediate visual proof).
- Live counters and a scrolling log for `pointerdown`, `pointermove`, `pointerup`,
  `pointercancel`, `mousedown`, `mousemove`, `mouseup`, `touchstart`.
- Each entry shows `type`, `pointerType`, `pointerId`, `button`, `buttons`, `pressure`,
  `clientX`, `clientY`.
- Header line with `navigator.maxTouchPoints`, `matchMedia('(pointer: fine)')`,
  `matchMedia('(pointer: coarse)')`, and `!!window.PointerEvent`.
- A prominent verdict: “pen reaches browser: YES/NO”, derived from whether any `pointerdown`
  with `pointerType === 'pen'` was seen, and “compatibility mouse events: YES/NO/UNKNOWN”.

---

## 13. Implementation results (2026-11-08)

Implemented as specified. **No commit and no push were made.**

### Files changed

| File | Change |
|---|---|
| `js/main.js` | `inputPointerId` state, four input helpers, `pointerdown` / `pointermove` / `pointerup` / `pointercancel` handlers, `abandonActiveDrag()` wired into `blur` and `visibilitychange` |
| `tests/main-runtime-smoke.js` | 63 dispatches converted to pointer events, pointer defaults in the fixture dispatcher, capture stubs, and new pen/cancel/recovery cases |
| `docs/PROJECT_OVERVIEW.md` | Input-geometry paragraph |
| `tests/pen-selftest.html` (new) | Standalone diagnostic page; never loaded by `index.html` |
| this plan | Status and results |

No other file was touched. No HTML, CSS, telemetry, storage, scoring or persistence change.

### Results

| Check | Result |
|---|---|
| T1 conversion red-first | 63 dispatches converted; suite failed with `AssertionError: drawing should mark the body as drawing` (`main-runtime-smoke.js:602`) against the unchanged mouse-only `main.js` — proving the converted tests exercise the new path |
| T2 implementation | Same suite passed with no assertion edits |
| New cases | Pen draws, pen hover moves the cursor without drawing, touch ignored, capture/release, `pointercancel` finalises, blur finalises, orphaned-stroke recovery, pen barrel click does not toggle glide, mouse right click still does |
| Mutation check | Removing the orphan-recovery guard produced exactly one failure (`the orphaned stroke is closed and counted`); `main.js` restored byte-identically (SHA-256 verified) |
| Full suite | **81 passed, 0 failed** — identical to the pre-change baseline |
| Leftover listeners | No canvas `mousedown` / `mouseup` / `mousemove` listener remains; only the unrelated stats-drawer tooltip handlers still use `mouseenter` / `mousemove` / `mouseleave` |
| `git diff --check` | Clean |

### What is verified, and what is not

**Verified:** the app accepts a pen pointer end to end — stroke start, incremental points,
telemetry, stroke storage, cursor tracking, pointer capture, cancellation, blur recovery — and
mouse behaviour is unchanged as measured by the pre-existing assertions.

**Not verified:** that a physical pen, on a machine with a working driver, delivers those events
to the browser. Only the synthetic `PointerEvent` path was exercised. Real-device confirmation is
still outstanding and is the remaining acceptance gate from section 9.

### How to verify with no working pen

1. Open Art Trainer and `tests/pen-selftest.html`.
2. Copy the snippet from step 1 of that page into the app's DevTools console and run it.
3. Expect a horizontal line on the canvas and the **Strokes** HUD counter to increase by one.
4. Step 2 of the page draws locally with Pointer Events and reports which pointer types the
   browser actually delivers — that is the test to run on the sister's Kamvas when it is available.

