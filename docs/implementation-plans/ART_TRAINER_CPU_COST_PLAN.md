# Art Trainer: make the stroke settle cost one stroke per frame, and stop needless panel measuring

Planner: Sonnet. Implementer: Haiku. Do not commit. The owner tests by hand and commits.

## 1. Why

The owner's fans spin up as strokes pile up. A read-only pass over `js/` found:

- No idle work. There is no `setInterval` and no always-on render loop. Every `requestAnimationFrame` is started by an event and stops itself. The hotkeys change only runs on a key press.
- **Stroke settle** (`strokeSettleStep`, `js/app/13-render-and-strokes.js`): after every Speed brush or Pen pressure stroke is released, every frame for 250 ms (about 15 frames) is a full redraw of every visible stroke (`renderFullScene`), up to 1500 strokes. The canvas is one flat bitmap, so the old code cannot lift one stroke out of it; it repaints everything. Each variable-width stroke is many small pieces, two fills each, so a few hundred strokes make every finished stroke cost 15 full redraws.
- **Pointer-move check** (`updateRecedingPanels`): on every pointer move it measures every panel with `getBoundingClientRect`, even with Settings → Interface → Panels thin out turned off, when the result is not used (only the brush panel needs it, to hide the cursor ring).

This is a reading of the code, not a measurement.

## 2. The idea

The settling stroke is always the newest stroke, so it sits on top of every other stroke. So:

1. When a settle starts, paint the whole canvas once without the settling stroke (one full redraw, which `renderFullScene` already does) and keep a copy of it in a spare bitmap (the backdrop).
2. Every frame of the easing: copy the backdrop onto the canvas, then draw only the settling stroke on top. That is about one stroke of work per frame, however many strokes are on the canvas.
3. The last frame draws the saved line over the same backdrop, so no final full redraw is needed.

The picture is the same as before. The settle still ends at once (with the usual full redraw) on a new stroke, a pan, a zoom, a resize, a data operation or Clear Canvas, as it does today. The 1500-stroke cap goes: it is no longer needed, so a busy canvas now eases too.

## 3. Files that may change

- `js/app/02-stores.js`
- `js/app/13-render-and-strokes.js`
- `config.js` (version bump only)
- `docs/PROJECT_OVERVIEW.md` (one fragment, section 3 Speed brush paragraph)
- `docs/ideas/performance_profile_before_webgl.txt` (one line)

Line endings: `js/app/13-render-and-strokes.js` and `docs/PROJECT_OVERVIEW.md` are CRLF; `js/app/02-stores.js`, `config.js` and the ideas file are LF. Each file keeps its own line endings (the script in section 5 takes care of this).

## 4. Changes

### 4.1 `js/app/02-stores.js`: remove the cap

Find (two lines):

```
const VARIABLE_BRUSH_SETTLE_MS = 250;
const VARIABLE_BRUSH_SETTLE_MAX_STROKES = 1500;
```

Replace with:

```
const VARIABLE_BRUSH_SETTLE_MS = 250;
```

Find (one line, the end of the comment above it):

```
// SETTLE_MS. With more than SETTLE_MAX_STROKES strokes on the canvas the line is simply replaced, because every frame is a full redraw.
```

Replace with:

```
// SETTLE_MS. The rest of the canvas is painted once into a spare bitmap when the settle starts, so each frame of the easing draws only this stroke.
```

### 4.2 `js/app/13-render-and-strokes.js`: the backdrop

**(a)** Find:

```
let strokeSettle = null; // { stroke, index, from, to, view, startMs, frame } while a stroke is settling
```

Replace with:

```
let strokeSettle = null; // { stroke, index, from, to, view, startMs, frame, building } while a stroke is settling
// Every stroke but the settling one, painted once when a settle starts and copied in under the easing stroke on every frame. The settling stroke
// is the newest, so it is on top of everything else and this is exact. Kept between settles; resized only when the canvas size changes.
let strokeSettleBackdrop = null;
```

**(b)** Find:

```
  // Every frame is a full redraw, so a very full canvas just shows the saved line.
  if (strokes.length > VARIABLE_BRUSH_SETTLE_MAX_STROKES) {
    scheduleFullRedraw();
    return;
  }
```

Replace with:

```
  // The backdrop is exact only against a valid exact frame at the live camera; otherwise just show the saved line.
  if (!canvasViewIsValid || cameraPreviewActive || !cameraStatesMatch()) {
    scheduleFullRedraw();
    return;
  }
```

**(c)** Find:

```
    startMs: performance.now(),
    frame: null
  };
  strokeSettle.frame = requestAnimationFrame(strokeSettleStep);
}
```

Replace with:

```
    startMs: performance.now(),
    frame: null,
    building: true
  };
  // Paint everything but this stroke once (drawStrokePath skips it while building) and keep a copy, then show the stroke as drawn on top of it.
  cancelFullRedraw();
  renderFullScene();
  strokeSettle.building = false;
  if (!strokeSettleBackdrop) strokeSettleBackdrop = document.createElement('canvas');
  if (strokeSettleBackdrop.width !== canvas.width || strokeSettleBackdrop.height !== canvas.height) {
    strokeSettleBackdrop.width = canvas.width;
    strokeSettleBackdrop.height = canvas.height;
  }
  const backdropCtx = strokeSettleBackdrop.getContext('2d');
  backdropCtx.globalCompositeOperation = 'copy';
  backdropCtx.drawImage(canvas, 0, 0);
  paintStrokeSettleFrame(strokeSettle.view);
  strokeSettle.frame = requestAnimationFrame(strokeSettleStep);
}

// One frame of a settle: the backdrop copied in, then `stroke` drawn on top at the live camera.
function paintStrokeSettleFrame(stroke) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'copy';
  ctx.drawImage(strokeSettleBackdrop, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.setTransform(...cameraCanvasTransform(committedCameraX, committedCameraY, committedScale, committedCameraAngle, devicePixelRatioValue));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  drawStrokePath(ctx, stroke);
  ctx.restore();
}
```

**(d)** Find:

```
  if (t >= 1) {
    strokeSettle = null;
    renderFullScene();
    return;
  }
```

Replace with:

```
  if (t >= 1) {
    // The last frame is the saved line itself, over the same backdrop.
    strokeSettle = null;
    paintStrokeSettleFrame(s.stroke);
    return;
  }
```

**(e)** Find:

```
  renderFullScene();
  s.frame = requestAnimationFrame(strokeSettleStep);
```

Replace with:

```
  paintStrokeSettleFrame(s.view);
  s.frame = requestAnimationFrame(strokeSettleStep);
```

**(f)** Find:

```
  if (strokeSettle && stroke === strokeSettle.stroke && targetCtx === ctx) stroke = strokeSettle.view;
```

Replace with:

```
  if (strokeSettle && stroke === strokeSettle.stroke && targetCtx === ctx) {
    if (strokeSettle.building) return; // the backdrop is every stroke but this one
    stroke = strokeSettle.view;
  }
```

### 4.3 `js/app/13-render-and-strokes.js`: skip the panel measuring when it is not used

Find:

```
    if (!busy && !panel.hidden && recedingPointer) {
```

Replace with:

```
    // With the setting off only the brush panel needs its rect (to hide the cursor ring over it); the others are always open.
    if (!busy && !panel.hidden && recedingPointer && (recede || panel === brushPanel)) {
```

### 4.4 `config.js`

Bump `version` by a patch (a fix: same picture, less work). Do not write the number anywhere else.

### 4.5 `docs/PROJECT_OVERVIEW.md`

Find this single-line fragment (it occurs once, inside a long line):

```
and with more than 1500 strokes on the canvas the line is simply replaced with no easing.
```

Replace with:

```
and the rest of the canvas is painted once into a spare bitmap when the settle starts, so every frame of the easing draws only the one stroke, however many strokes are on the canvas (`startStrokeSettle`, `strokeSettleStep`, `paintStrokeSettleFrame`).
```

### 4.6 `docs/ideas/performance_profile_before_webgl.txt`

Find (one line):

```
- Zoom steps, rotation, window resize and the stroke settle repaint every visible stroke (renderFullScene). Cost grows with the number of strokes in view.
```

Replace with:

```
- Zoom steps, rotation and window resize repaint every visible stroke (renderFullScene). Cost grows with the number of strokes in view. The stroke settle no longer does: it paints the rest of the canvas once into a spare bitmap and then draws only the settling stroke each frame (strokeSettleBackdrop, js/app/13-render-and-strokes.js).
```

If any Find does not occur exactly once, stop and report; do not guess.

## 5. Apply the edits with the script (do not hand-edit 4.1, 4.2, 4.3, 4.5 or 4.6)

Line endings differ by file, and a multi-line Find typed into an editing tool misses in a CRLF file. So the edits are applied by a script that reads every Find and Replace block from sections 4.1, 4.2, 4.3, 4.5 and 4.6 of this plan, matches them against the file with its own line endings, and writes the file back with the same line endings. Section 4.4 (`config.js`) is done by hand.

Save the Python below outside the repo (for example in your scratchpad folder) as `apply_cpu_plan.py`. Run it twice: first `check`, then `apply`. Use forward slashes in the path.

```
python -I apply_cpu_plan.py check C:/Users/taifalbadri/Desktop/art-trainer
python -I apply_cpu_plan.py apply C:/Users/taifalbadri/Desktop/art-trainer
```

`check` must print 11 lines, each with a count of `1`, and then `all finds match once`. If any count is not 1, or it raises an error, stop and report: do not guess and do not edit by hand. `apply` checks everything first and writes nothing unless every Find matches exactly once.

```python
import io, re, sys

mode, root = sys.argv[1], sys.argv[2]
plan_path = root + '/docs/implementation-plans/ART_TRAINER_CPU_COST_PLAN.md'
plan = io.open(plan_path, encoding='utf-8', newline='').read().replace('\r\n', '\n').split('\n')

def grab(i):
    while not plan[i].startswith('```'):
        i += 1
    j = i + 1
    buf = []
    while not plan[j].startswith('```'):
        buf.append(plan[j])
        j += 1
    return '\n'.join(buf), j + 1

pairs = []
cur = None
i = 0
while i < len(plan):
    line = plan[i]
    if line.startswith('## '):
        cur = None
    if line.startswith('### '):
        m = re.match(r'### 4\.\d .*?`([^`]+)`', line)
        cur = m.group(1) if m else None
    if cur and 'Find' in line and line.rstrip().endswith(':') and 'Replace' not in line:
        find, i = grab(i)
        while 'Replace with:' not in plan[i]:
            i += 1
        repl, i = grab(i)
        pairs.append((cur, find, repl))
        continue
    i += 1

by_file = {}
for path, find, repl in pairs:
    by_file.setdefault(path, []).append((find, repl))

out = {}
for path, items in by_file.items():
    raw = io.open(root + '/' + path, encoding='utf-8', newline='').read()
    crlf = '\r\n' in raw
    if crlf:
        assert raw.count('\r\n') == raw.count('\n'), path + ': mixed line endings'
    else:
        assert '\r' not in raw, path + ': stray carriage return'
    text = raw.replace('\r\n', '\n')
    for find, repl in items:
        n = text.count(find)
        print(path, n, find[:50].replace('\n', ' | '))
        assert n == 1, 'expected exactly one match'
        text = text.replace(find, repl)
    out[path] = text.replace('\n', '\r\n') if crlf else text

print('all finds match once' if mode == 'check' else 'writing')
if mode == 'apply':
    for path, text in out.items():
        io.open(root + '/' + path, 'w', encoding='utf-8', newline='').write(text)
        print('wrote', path)
```

After `apply`:

- Search `js/` for `VARIABLE_BRUSH_SETTLE_MAX_STROKES` and `docs/PROJECT_OVERVIEW.md` for `more than 1500 strokes`: neither may be found (the plan files in `docs/implementation-plans/` may still name them).
- `git diff --stat` should list only `js/app/02-stores.js`, `js/app/13-render-and-strokes.js`, `config.js`, `docs/PROJECT_OVERVIEW.md` and `docs/ideas/performance_profile_before_webgl.txt` as changed by this task (other files were already modified by the hotkeys work).

## 6. Do not

- Do not commit.
- Do not change `fillTaperedSegment`, `smoothVariableStroke`, the stroke data, recognition, prompts or statistics.
- Do not add scores, thresholds or any quality feedback.
- Do not add a new setting, storage key or design value.
- Do not edit any file not listed in section 3.

## 7. Hand tests

- Settings → Brush → Speed brush on. Draw 300+ strokes, then keep drawing one after another and watch the fans (or Task Manager's CPU for the browser): the load should be clearly lower than before this change.
- After each release the stroke still eases from the line as drawn into its smooth shape over about a quarter of a second, the same look as before. The start and end of the line stay in place, and nothing flashes or jumps at the end of the easing (the last frame is the saved line).
- The same on a canvas with 1500+ strokes: it now eases too, with no hitch.
- Draw a stroke that crosses older strokes: the settling stroke stays on top of them throughout, and the older strokes do not shift.
- Start a new stroke during a settle: it starts normally. Wheel-zoom, pan with Space, resize the window and press Clear Canvas during a settle: each ends it at once with the correct picture and nothing left over.
- Save as PNG right after a release: the file shows the smooth line. Reload (Ctrl+F5): the drawing is the same as it was on screen.
- Pen pressure on with a pen, and both settings on: the same.
- Move the mouse over the brush panel with Settings → Interface → Panels thin out off: the brush ring still hides over the panel and comes back on the canvas.
- Turn Panels thin out on: Save, Clear, the HUD, the prompt card and the brush panel still open when the mouse comes near and close when it leaves.
- No error in the console.

## 8. If the fans are still loud

Do the profile in `docs/ideas/performance_profile_before_webgl.txt` (record Drawing, Panning, Zooming, then 10 seconds idle) and report which of scripting, painting or workers dominates. Candidate next steps, only for what the profile shows: reuse the cached bitmap for zoom steps, and cut the pieces per variable-width stroke.
