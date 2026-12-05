# Art Trainer — Project Overview

Updated 2026-11-15

Design values (radii, font, borders, easing) live in `docs/DESIGN_LANGUAGE.md`.

Contents: 1 Purpose and philosophy · 2 Screen map · 3 How you use it · 4 Architecture · 5 Data and storage · 6 Main flows · 7 Conventions for changing the code · 8 Hand-test map · 9 Known limits and loose ends · 10 Other documents

---

## 1. Purpose and philosophy

Art Trainer is a private practice tool for working on the absolute foundations of drawing, starting with lines. It is not a course, a game, or a product for other users.

**How it is used.** You invent a *rule* for a kind of drawing, for example "only start a line from the end of another line, never branch more than three times, never cross lines". You then draw thousands of strokes under that rule, usually by tracing prompts, and watch what happens. After a long run you relax one part of the rule (say, allow crossing) and repeat. Sometimes a run ends with an *insight*. Much of the learning is pre-verbal: it comes from direct observation of many strokes, not from being told something. Insights that can be put into words are written down. Examples so far: the corner of every 3D shape has exactly three lines meeting; any small deviation in a line gives it a unique shape, so a line is itself a shape; two lines meeting at a sharper angle feel more like one shape than two lines meeting at a wide angle.

**Why small variations matter.** Tiny differences between strokes are the raw material of insight. So the app never judges a stroke as right or wrong.

**Things this app deliberately does NOT do, and must not be changed to do:**

- no correctness or quality feedback on a drawing (no line-quality readout, no "good/bad" marks);
- no progress-gating: no levels, unlocks, scores, streaks, goals or thresholds that must be met;
- no trace guide that fades or withdraws as the user improves;
- no accounts, servers, analytics or network use of any kind.

The small approximation percentage on the prompt card already exists. Keep it a plain number; do not build pass/fail, thresholds or unlocks on it.

The stroke ripple plays once when a prompt is completed, and is the same every time. It is a plain "a prompt was completed" moment and must not be tied to how well the stroke was drawn, a score, a streak or any other progress measure.

**The one carve-out: the stroke lock.** The owner may commit to a rule on purpose. From the Rules view the owner writes a rule, chooses the prompt category, the perspective mode and Trace, picks how many strokes (1 to 2000) to lock it for and presses Lock rule: a rule exists only as a locked rule, and its one counter runs from that press. Until that many strokes have been drawn under it, the rule wording, the prompt category, the perspective mode and Trace are frozen (Skip on a running prompt stays free; Stop is frozen too). The owner sets the rule and the goal; the app never suggests, sets or raises a threshold. Reaching the goal is never rewarded: the lock lifts and the rule moves to Past rules, with no sound, score or streak, and the only reward is the stroke count. The one mark is a quiet notice that the rule is done (the Rule button reads `Rule done · 100/100` with its text fading from yellow, or, if the command bar is resting, its top line glows yellow for a second); it says nothing about how well you drew, is not stored, and goes when you open Rules or lock a new rule. Release lock gives none. It is a commitment the owner makes, not a level the app gates: the owner can always end it early with Release lock (Settings, under Reset data), which keeps the rule in Past rules, marked as not counted.

What the app **does** do for this practice: infinite pan/zoom canvas, prompts to trace or draw (lines, corners, arches, shapes, 3D forms), counts and statistics of what was drawn (descriptive only), a **current rule** with a per-rule stroke count, and an **insights log** stamped with the rule and stroke count at the time.

**Runtime.** Plain JavaScript loaded as classic `<script>` tags, Canvas 2D, `localStorage` for saved data, and Web Workers for recognition with a main-thread fallback. There is no build step, no server and no ES modules. Double-click `index.html` to run it (`file://`).

---

## 2. Screen map

Positions come from `index.html` and the stylesheets. The screen is a full-window canvas with panels on top of it.

```text
+--------------------------------------------------------------------+
| [Save as PNG]     [Rule  Stats  Settings  Notes]  +----------------+ |
| [Clear Canvas]                                  |  PROMPT CARD   | |
|                                                 |  categories    | |
|                                                 |  active prompt | |
|                                                 +----------------+ |
|                                                                    |
| +---------+                                     +----------------+ |
| | brush   |                                     |  perspective   | |
| | size    |                                     |  counts        | |
| +---------+                                     |  Strokes etc.  | |
| [reset rotation]                                +----------------+ |
| (only when turned)                                                 |
| [zoom 100%]                                                        |
+--------------------------------------------------------------------+
```

The statistics modal opens in the middle of the screen, over the canvas (it is not drawn above).

- **Top left:** **Save as PNG** and **Clear Canvas** (`#download-btn`, `#clear-btn` in `index.html`). Both are `.ui-element`. When the mouse is away each rests as a thin bar on its left edge (when Settings → Interface → Panels thin out is on), and opens when the mouse is near (see Receding panels in section 3).
- **Left middle:** the toolbar (`.toolbar.ui-element`, `left: 24px`, vertically centred) is a 48 px wide, 280 px tall panel, as wide as the Save and Clear buttons. It is the brush-size slider (`#brush-size`, 1 to 100): a white fill rises from the bottom with the value, and pressing or dragging anywhere on the panel sets the size. The number with "px" under it is centred in the panel and inverts where the fill is behind it (`.size-display`, `.size-display-inverted`, `--size-fill`). The mouse wheel over the panel still changes the size by 1. When the mouse is away the panel is thin (12 px, a quarter of its width, when Settings → Interface → Panels thin out is on) with the number faded out. It grows to 48 px, and the number fades in, when the mouse is within about 48 px of it or while the slider is dragged. It never opens during a stroke or a pan, even when the stroke passes over it, and it stays full width on touch-only screens. The brush cursor ring is hidden while the pointer is over the panel. The ring is hidden over every panel (anything with `.ui-element`, and the storage warning). The thin panel is also dimmed to 25% opacity and returns to full opacity when the mouse is near. The chosen size is saved as you change it and comes back after a reload.
- **Top centre:** the **command bar** (`#command-bar`, `.command-bar.ui-element`, 48px high, centred, 24px from the top). Its buttons: **Rule** (`#rule-line`: the rule text, or `Set a rule`, and the progress `done/goal` (for example `0/100`) in `#rule-line-count`; it opens the Rules view in the stats modal), **Stats** (`#utility-stats`, opens the stats modal on History), **Settings** (`#utility-settings`, opens the Settings modal) and **Notes** (`#command-notes`, opens the notes box, the same as holding the right button). Prompts and Guides buttons are planned (`docs/implementation-plans/ART_TRAINER_HUD_OVERHAUL_BRIEF.md`). When the mouse is away the bar rests as a 12px bar along the top edge (when Settings → Interface → Panels thin out is on) and opens when the mouse comes near.
- **Top right:** the **prompt station** (`.prompt-station`, `top: 24px; right: 24px`) containing the prompt card (`#prompt-card`). The card is always shown (it has no close button). It holds the category chips and **Start practice**, or, while a prompt runs, the active prompt with its buttons. When the mouse is away the card rests as a thin bar on its right edge (when Settings → Interface → Panels thin out is on); while a prompt is running with Trace on it rests the same way (nothing is left on screen), and with Trace off the card does not rest at all.
- **Bottom right:** the **bottom box** (`#shape-hud`, holding only the perspective panel, `#perspective-panel`, see Perspective guides in section 3). It has no shape counts and no Strokes, Distance or Corners rows (the totals are in Stats → History): the Stats and Settings buttons are on the command bar (Stats opens the stats modal on History, and the modal's rail reaches every other view; Settings opens a modal in the middle of the screen). Shortcuts opens with the `M` key or from the rail. The statistics modal (`#stats-overlay`) opens in the middle of the screen too. When the mouse is away, the whole box rests as one thin bar on its right edge (when Settings → Interface → Panels thin out is on); on a window 679 px high or less it rests even with that setting off, so it cannot cover the prompt card, and it opens when the mouse comes near.
- **Bottom left:** the zoom readout (`#zoom-indicator`). It is a button: a click zooms to 100% and a second click zooms back to the zoom it was at before (400 ms, ease-out quart, around the centre of the window; the pan position is not restored). The **rotation reset** button (`#rotation-reset-btn`) sits above it and is shown only while the canvas is turned. While the mouse is away, the zoom readout is dimmed to the rule line's level (60%) and the rotation reset to 25%.
- **Storage warning:** `#storage-warning` appears when browser storage cannot be used.
- **Notes box:** holding the right mouse button still for half a second opens a clean text box in the middle of the screen (`#notes-overlay`). The box is always full width (772 px, shrunk to fit a small window) and starts one line high, growing downward as you type, up to about 772 px high, and then scrolls. It has a dashed outline and large Manrope text, and a black dim fades in behind it to 75% (`--opacity-dim-deep`), with the word NOTES cut out of it, centred behind the box, showing the inverse of the dimmed picture behind it, faded toward black to the strength `--opacity-dim` sets; a long note covers the title. It has no title; a short strip with a chevron at the bottom of the box expands it downward into a list of your other notes (see Notes list in section 3). It closes with Escape or with a press outside it (the strip and the list are part of the box): a left press outside only closes it (the press is used up: it starts no stroke and presses no button); a middle or right press outside closes it and carries on to the canvas as a pan press: dragging pans at once, and a quick click only closes it (no glide, no browser menu). The same right-button hold that opens it does not close it.
- **Settings modal:** the Settings button opens a modal in the middle of the screen, like the notes box, with a black dim at 75% and the word SETTINGS cut out very big and centred on the screen behind it (the modal hides its middle), very faint (25% strength, `--opacity-dim-faint`). No title and no buttons. Cards for Backups & restore, Tracing, Interface, Canvas, Brush, Hotkeys and Reset data (expandable). A faint `Art Trainer v<version>` line sits at the very bottom. A press outside closes it: a left press is used up, and a middle or right press carries on to the canvas as a pan press (dragging pans at once; a quick click only closes it).

- **Stats modal:** opens in the middle of the screen, like Settings, from the Stats and Rule buttons on the command bar and `M`. It has a black dim at 75%, with the word STATS cut out very big and very faint behind it. A left rail lists the groups PRACTICE (Line directions, Corner angles, History, Rules) and HELP (Shortcuts). It has no title and no buttons. Escape or a press outside closes it, with the same outside-press rules as Settings.

**F12** hides the interface: it adds `body.ui-hidden`, which hides the `.ui-element` controls, the prompt station and the stats cluster. The trace guide is never hidden by F12. `config.js` can start the app with the interface hidden (`startUiHidden`).

---

## 3. How you use it (feature tour)

### Drawing

- **Mouse and pen** draw by dragging with the primary button or the pen. Between two frames the mouse or pen reports more positions than the one the browser's `pointermove` carries; the stroke is drawn through all of them (`getCoalescedEvents`, `js/app/16-input-pointer.js`), each with its own pressure and time, so a fast curve is not cut into a few long straight pieces. Touch drawing is unchanged.
- **Touch:** one finger draws after a short delay (`TOUCH_DRAW_DELAY_MS = 60`) or after a small move. Two fingers pan, pinch-zoom and twist the view (`js/app/15-input-touch.js`). Once a pen has been seen, a finger no longer draws.
- A drag captures its pointer. If the `pointerup` is lost, the drag is ended (`js/app/16-input-pointer.js`).
- **Clear Canvas** (top left) clears the drawing. **Ctrl/Cmd + Z** does the same thing. **There is no undo.** Both are ignored while a stroke, a pan or a data operation is in progress. Lifetime counts and telemetry are kept.
- **Save as PNG** (top left) downloads the drawing as `art-trainer-<timestamp>.png`.
- **Stroke ripple:** when a prompt is completed, six soft rings, close together, travel out one right after another from where the completing stroke was released (about 0.15 seconds apart), each weaker than the one before and fading as it travels (about 3 seconds each, about 4 seconds in all), dimming the strokes they pass. It is the same every time and is visual only (it changes no drawing or data). Ordinary strokes, Skip and Stop make no ripple, a new stroke stops a running ripple, and it ignores the system reduced-motion setting on purpose. The only off switch is **Settings → Canvas → Ripple when a prompt is completed** (off by default).

### Navigation

- **Pan:** hold **Space** or **E** and drag with the primary button or pen. A drag with the **middle or right button** also pans. Neither the Space/E drag nor the middle/right drag draws.
- **Glide mode:** a quick middle or right click (up to 250 ms, `PAN_CLICK_MAX_MS`) toggles glide mode, which moves the view with a stick-style velocity (`js/app/14-glide-and-pan.js`). Glide asks the browser for pointer lock on the input surface and releases it when glide ends. **Escape** leaves glide mode. A double middle or right click (a second click of the same button within 400 ms, `PAN_DOUBLE_CLICK_MS` in `js/app/16-input-pointer.js`, of the click that entered glide) leaves glide again and does what clicking the zoom readout does: it zooms to 100%, and the next double click zooms back. The first click still enters glide for that moment, so the glide indicator shows briefly.
- **Zoom:** the mouse wheel, `[` and `]`, `-` and `+` (also `=` and `_`, and the numpad add and subtract keys). Each key step is a factor of 1.1. Wheel zoom is saved immediately. The zoom is limited to 25% to 3000%; an older saved zoom outside that range is brought into it on load (`js/core/view-zoom.js`). Clicking the zoom readout zooms to 100% and back (`animateZoomTo`, `js/app/17-view-controls.js`); anything else that zooms in between (wheel, keys, a stroke) stops it and forgets the zoom to go back to. A double middle or right click does the same as clicking the readout (see Glide mode).
- **Rotation:** the canvas can be turned. The rotation reset button (bottom left) appears while it is turned.
- **Right-click menu:** a right button press that pans does not open the browser context menu (a short grace period, `RIGHT_PAN_CONTEXT_MENU_GRACE_MS = 400`, is used for this).
- **`M`** opens the Shortcuts view in the stats modal. **Escape** leaves glide mode, or closes the Settings or statistics modal (`js/app/17-view-controls.js`).

### Interface

- **Hotkeys.** Settings → **Hotkeys** lists every key action with two key boxes: Pan (Space, E), Zoom in (`]`, `+`), Zoom out (`[`, `-`), Clear canvas (Ctrl+Z), Next prompt (N), Stop prompt (B), Toggle trace (T, only while a prompt runs), Hide or show interface (F12), the Shortcuts list (`M`) and Edit guide points (`G`). Click a box and press a key to set it; Esc cancels, Backspace or Delete empties the box; a key already used by another action moves to the new one. Escape, Tab, Backspace and Delete cannot be bound. Next prompt and Stop prompt do what the Skip and Stop buttons on the prompt card do, and nothing when no prompt is running. The keys are stored by key position (`event.code`) in the preferences record (`hotkeys`, only the actions that were changed), so a US key name is shown on other layouts. The actions, defaults and matching are in `js/core/hotkeys.js`, the key handler in `js/app/17-view-controls.js`, the card and recorder in `js/app/25-hotkeys-settings.js`. **Reset hotkeys** (in the card, two clicks) returns all of them to the defaults; no other reset row touches them.
- **F12** hides or shows the interface (`js/app/17-view-controls.js`) by default; the key can be changed in Settings → Hotkeys.
- **Receding panels:** On for a fresh start (a save made before the setting existed keeps it off); switch in Settings → Interface. On a screen with a mouse or pen, the panels get out of the way while the mouse is away and open when it comes within about 48 px (`updateRecedingPanels`, `js/app/13-render-and-strokes.js`). Save, Clear, the bottom box, the command bar (a bar along the top edge, with its line on the top edge) and the prompt card (when no prompt is running) rest as thin bars, and each is dimmed as well as shrunk. Each resting bar keeps a bright line on the edge nearest the window (left for Save, Clear and the brush panel, right for the HUD and the prompt card); the line is straight (it does not follow the rounded corners; it is drawn by the panel's own border as a border image, not by a separate layer, and the brush panel's faint border also fades away at rest), disappears on the first frame as the panel opens and fades in as it closes, and never brightens while the panel opens. The brush panel is thin and dimmed. The zoom readout is dimmed to 60% (`--opacity-muted`, the level of an idle command-bar button) and the rotation reset to 25%. Every panel opens and closes at the same speed, about 0.4 seconds. While a prompt is running with Trace on, the card rests as the same thin bar as an idle card (the preview, title, buttons and the approximation percentage are hidden until the mouse is near; a completion's hand-over happens inside the hidden card and is not seen). With Trace off the card stays fully open. Nothing opens during a stroke or a pan. The storage warning does not recede, and touch-only screens do not recede at all. The values are in `docs/DESIGN_LANGUAGE.md`, section 9.
- **`config.js`** sets four defaults: `showZoomIndicator` (the zoom readout, default on), `startUiHidden` (default off) and two numbers from 0 to 1 for Randomize in the perspective guides, `perspectivePairInsideChance` and `perspectiveThirdInsideChance` (default 0.25 each: the chance that a vanishing point is placed inside the window; a number outside 0 to 1 is cut to the nearest end). It also holds `version`, the app version (three whole numbers; Settings shows it at the bottom as `Art Trainer v<version>`; it is not a setting, is not stored or exported, and is bumped with every code or behaviour change, see Versioning in `CLAUDE.md`). Invalid values fall back to the defaults. Edit the file and reload.
- The zoom and camera are saved under `art-trainer-view`. A zoom saved by an older version (`art-trainer-view-zoom`) is migrated once (`js/core/view-zoom.js`).

### Shapes

- The app recognises **triangles**, **rectangles** (stored internally as `Square`) and **circles** (`js/recognition/shape-classifier.js`). Recognition covers only these three.
- Each recognised shape is counted (lifetime, and per day in Stats → History, Counts). The bottom box no longer shows the counts. The per-shape statistics views (Overview, Distribution, Map) were taken out of the interface; the data is still collected (see section 9).
- The Strokes, Distance and Corners totals are no longer on screen as rows: Stats → History draws them as graphs, and the **Line directions** and **Corner angles** views are opened from the stats modal's rail.

### Prompt card

Prompts are generated and tracked by the prompt card (`js/app/05-prompt-card.js`) and its lifecycle (`js/app/06-prompt-lifecycle.js`). In the interface the card is called **Prompts**: that is its title when no prompt is running. The card is always shown: it has no close button, and the bottom box has no Prompts button.

- **Category chips:** nine chips, each with its completed count: **Line**, **Corner**, **Arch**, **Spiral**, **Figure-8**, **Parallel lines**, **2D Shape**, **3D Form**, **Mixed**. The default is **Mixed** (`aria-pressed="true"`). The chip for "Corner" uses the internal category `angle`, and "2D Shape" uses `shape`.
- **Mixed** draws from every category. Arch prompts are counted as shape prompts for adaptive selection. About 1 in 7 of Mixed's 2D prompts is one of these three (Spiral, Figure-8 or Parallel lines). These prompts are made directly by the generator, outside adaptive selection, and record prompt statistics only.
- Each of the three chips (**Spiral**, **Figure-8**, **Parallel lines**) draws only its own shape: **Spiral** and **Figure-8** start from a dot at one end (like Arch); **Parallel lines** is 2 to 7 straight strokes with no dot, graded on all strokes together.
- **Start practice** (`#prompt-randomize`) starts a prompt. It is refused while a stroke is being drawn, while the canvas is panning, or during a data operation.
- **Completed tally.** The card does not list completed counts, and the stats modal no longer shows the tally as a list: the History tab graphs the same counts per day (Counts → Prompts completed, one line per type). The chips still show their own counts. `promptTallyRows` (`js/app/05-prompt-card.js`) is no longer called.
- **Active prompt:** a reference preview (`#prompt-reference`) with the approximation percentage (`#prompt-approximation`). The percentage is a plain number and is not a pass or fail mark. Lines, arches and corners show a start dot in the preview and the trace guide, and the stroke must begin at the dot: a corner drawn from the other end does not complete the prompt and shows no message, the same as a line drawn the wrong way.
- **Buttons:** left to right, **Trace** at the far left, **Stop** in the middle and **Skip** at the far right. The button row is exactly as wide as the preview square, so Trace and Skip line up with its edges.
  - **Trace** (`#prompt-trace-toggle`) shows or hides the trace guide (behind the strokes, or in front if **Guide in front of strokes** is on).
  - **Skip** (`#prompt-skip`, a skip-track icon at the far right, tooltip "Skip") records the prompt as skipped and starts the next one.
  - **Stop** (`#prompt-stop`, a square icon in the middle, tooltip "Stop") ends the prompt. While a rule is locked Stop does nothing (the button and its key) and the category chips are replaced by one line such as `Line · locked by rule`; Skip still works. If the prompt was already recognised as completed, Stop only cancels the automatic next prompt.
### Trace reference

- The trace guide is drawn behind the strokes by default (`js/practice/trace-reference.js`). Its layer (`#trace-reference-layer`, `css/base-and-toolbar.css`) sits between the background and the canvas, `z-index: 1`, in plain white (the same brightness as the in-front guide at the same opacity), so drawn strokes cover it and keep the attention.
- With **Guide in front of strokes** on, the layer gets the class `trace-in-front` (`z-index: 3`, white, `mix-blend-mode: difference`), so it shows the inverse of whatever strokes lie beneath it, as it did before this setting existed.
- Defaults: tracing **off**, **15%** opacity, **320 px** width, guide **behind** the strokes (`js/practice/practice-preferences.js`).
- Settings → **Tracing** (heading "Reference assistance") has the checkboxes **Enable tracing by default** and **Guide in front of strokes** (off by default), the mini sliders **Guide opacity** (0 to 1) and **Preferred guide width** (64 px up to `MAX_TRACE_WIDTH_CSS_PX`, which is 2400; a small bar with a white fill and the value inside, set by pressing or dragging on it, with the arrow keys working), and the reset row **Reset tracing preferences**.
- **Hand-over on completion:** when a prompt is completed, the finished preview slides 80 px to the right while it fades out over 1 second (ease-out quint). After a 0.1 s gap, the next preview slides in from the left while it fades in over 1 second, settling in its normal place. It is the same every time and is not a success signal. The title changes at the swap. The card waits 1100 ms (`PROMPT_COMPLETION_DELAY_MS` in `js/app/06-prompt-lifecycle.js`) before the next prompt starts, with tracing on or off. When the trace guide is showing, it fades out over 1 second and fades in over 1 second with the next prompt, and it does not move. The ripple from the completing stroke keeps running past the pause, into the next prompt. The hand-over ignores the system reduced-motion setting on purpose. Skip, Stop, a first Start and the tracing toggles stay instant. The layer classes are `trace-fade-out` and `trace-fade-in-start` (`css/base-and-toolbar.css`); the preview classes are `is-leaving` and `is-entering-start` (`css/prompt-card.css`).
- The guide does not fade or move away as you improve. This is intentional (see section 1).

### Adaptive practice

- `js/practice/adaptive-selector.js` chooses prompts using the learned data. Learning is kept separately for **freehand** and **traced** prompts (`ASSISTANCE = ['freehand', 'traced']`, `js/stats/adaptive-practice-stats.js`).
- The learning model covers the categories `line`, `shape` and `angle`.
- Settings → Adaptive practice shows what has been learned, and the reset row **Reset adaptive learning** clears it.

### 3D forms

- 3D Form prompts are tracked separately in `art-trainer-form-practice-stats` (`js/stats/form-practice-stats.js`). Recognition for forms runs in `js/recognition/form-detector.js`, with its own worker (see section 4).
- Detection of line forms (Box, Triangular prism, Pyramid) takes each nearly straight stroke as one edge, joins edge ends that are close but not touching, and matches the drawn edges to the form's edges best fit first, so edges drawn one at a time are recognised even when slightly wobbly. A form is accepted only when every edge is matched (Box 12 of 12, Triangular prism 9 of 9, Pyramid 8 of 8), and one stroke can supply at most half of that number, so a drawing with two or more edges missing, or a single stroke on its own, is never accepted (`requiredEdges`, `extractSegments`, `graphStats`, `lineTemplateScore` in `js/recognition/form-detector.js`).
- Detection of Cylinder, Cone and Sphere finds each ellipse in a single stroke. An ellipse counts if the stroke goes around its centre at least four fifths of a turn and its length is 0.7 to 2.6 times the ellipse's perimeter, so a loop that overshoots its start, or is drawn twice round, still counts; it does not have to close (`loopDescriptor` in `js/recognition/form-detector.js`). A Pyramid needs two triangles that share the apex corner, and all 8 of its edges must be matched.
- Settings → Reset data → **3D Form Practice statistics** clears all six prompted form counts and the form-pair practice.
- Leniency (lab-tuned): a line is still one straight edge up to 16% bow; nearly collinear neighbouring pieces are also offered as one longer edge, so an edge drawn as two strokes matches; the length gate is 1.5 times looser (the angle and midpoint gates are unchanged); a form is accepted from 0.4 to 2.6 times the guide size; a traced drawing may sit up to 12% of its diagonal from the guide, and the shown percentage is lowered by at most 25% for distance, not exponentially. Cylinder, Sphere and Cone have looser ellipse and score limits, and a Cone's side lines must end near its base ellipse (`coneScore` in `js/recognition/form-detector.js`).

### Perspective guides

A sandbox for practising perspective (`js/app/26-perspective-guides.js`, the section at the top of the bottom box in `index.html` (`#perspective-panel`, inside `#shape-hud`), styles in `css/hud.css`, the guide layer and handles in `css/base-and-toolbar.css`). It is a guide, never a judge: the lines never snap, nothing is scored, and the strength never changes with practice.

- **Modes.** The panel's mode strip is **Off**, **1**, **2**, **3** (points). The guides are a horizon and vanishing points (VPs) in world space, drawn on `#perspective-guide-layer` under the strokes, so they pan, zoom and rotate with the drawing. Each mode keeps its own points; Off hides the guides and keeps every point; Clear Canvas leaves them alone. When a mode is first switched on its points are placed around the middle of the view (1-point in the middle, 2-point about 0.9 of a screen-width out on each side, 3-point the 2-point pair plus a third below).
- **The web.** Each VP shows lines on a lattice fixed to the world (a step of PI / 2^m, anchored at the horizon, or for the third point at the line to the middle of the horizon), so lines do not swim while panning. m is the smallest power for which at least N lines cross the window, so between N and 2N are visible even for a VP far off screen. One line per VP is stronger: the horizon (the line through the first two points; in 1-point a world-level line), and for the third point the line to the middle of the horizon.
- **Edit points** (a toggle, default key `G`, the action `editPerspective`, only while a mode is on) shows a round handle (X, Y, Z) on each point that is inside the window; dragging moves the point. **Randomize** gives the current mode new points: a horizon mostly inside the view (sometimes high or low), two points on it spread so the box between them is not extreme, a third well above or below, at a distance from about one to about six screens. In 2-point and 3-point mode each horizon point, and the third point, also has a chance to land inside the window instead (within the middle 80%, and the horizon is then inside the window too); the chances are `perspectivePairInsideChance` and `perspectiveThirdInsideChance` in `config.js` (0 to 1, both 0.25 by default, 0 gives the old behaviour; `PERSPECTIVE_INSIDE_CHANCE`, `randomPerspectiveSet`, `js/app/26-perspective-guides.js`).
- **Counts.** Under each mode button is a plain count of the strokes drawn in that mode (Off too). A stroke counts only when it also counts in the Strokes total (`recordPerspectiveStroke`, called by `finishStroke`). It is descriptive: no goals or thresholds.
- **Settings → Guides** (after Brush): mini sliders for the lines from the X, Y and Z points (2 to 40, default 8) and the guide strength (5% to 100%, default 25%).
- **Storage.** The mode and every mode's points are saved in `art-trainer-view` (`ViewZoom`, written by `saveViewNow`) and are not in backups. The counts, line counts and strength are in the `perspective` field of the preferences record and are carried by Export all and Import all.
- **The section** is the whole bottom box (`#shape-hud`; the shape counts and practice rows that used to sit below it are gone). It has one layout at every window height (no compact form), and it recedes with the box as one bar; on windows 679px high or less the box always rests as a bar (`boxShortQuery` in `js/app/13-render-and-strokes.js`).
- **Not built yet:** 4-point (fisheye), 5-point, perspective prompts and rotating objects; see `docs/ideas/perspective_tools.txt`.

### Stats modal

The stats modal (`#stats-modal`) opens from the command bar and the rail. Each view is a *mode* in `statsDrawerState.mode`:

| Mode | Opened from | Title |
| --- | --- | --- |
| `stroke-direction` | the rail | Line directions |
| `corner-angles` | the rail | Corner angles |
| `history` | Stats button, or the rail | History (three graphs: Counts, Distance, Time on app) |
| `shortcuts` | `M` key or the rail | Shortcuts |
| `rules` | Rule button, command bar | Rules |

- **Line directions** shows 72 bins of 5° each (`js/recognition/stroke-direction-analysis.js`, `directionBin`), with a rose and a spoke view.
- **Corner angles** shows the distribution of corner angles recorded from strokes.
- **History** (`js/app/09-history-views.js`) is three stacked graphs, each a lifetime total with one point per day: **Counts** (a picker of lines: Strokes by default; Corners, Relationships, Skipped, Stopped, Prompts completed in total and per type, shapes and 3D forms; all on one shared y axis), **Distance** (cm, m or km) and **Time on app** (min, h or d, active time). A plain-text **7D / 30D / All** switch sets the three windows; then the wheel zooms and a drag pans each graph on its own. Hovering snaps to the nearest day and shows every visible line's total and its gain (`+gain`). The y axis starts at the lowest value in the visible window. The picked lines and the windows are kept until the page is reloaded and are not stored. Values: `docs/DESIGN_LANGUAGE.md` section 14.
- **Settings → Canvas** (in the Settings modal; heading "Visual only") has the checkbox **Ripple when a prompt is completed** (off by default). It is stored in the practice-preferences record.
- **Settings → Brush** (in the Settings modal; heading "Visual only") has two checkboxes, both off by default and both stored in the practice-preferences record: **Speed brush: thinner the faster you draw** (`speedBrush`) and **Pen pressure: press harder for a thicker line (pen only)** (`penPressure`). Under them is a mini slider, **Thinnest line** (`thinnestLine`, 5% to 100% of the brush size in whole numbers, default 25%), which sets how thin a line gets at its thinnest, for speed and pressure alike; it applies to strokes drawn after it is changed and is dimmed while a stroke is being drawn. With Speed brush on, a new stroke's width follows the pointer speed: the selected brush size when slow, down to the Thinnest line setting (a quarter of it by default, never below 1 px) when fast. With Pen pressure on, a stroke drawn with a pen follows `PointerEvent.pressure` the same way (full pressure is the selected size, light pressure the Thinnest line setting); a mouse or finger stroke ignores it, and a pressure of 0 counts as not available. With both on the two multiply. Speed and pressure are smoothed by time and distance, not per point, so the line is equally smooth at any zoom (`nextBrushWidth`, `js/app/13-render-and-strokes.js`): the speed is measured over the last 150 ms, the pressure is averaged over about 40 ms, and the width moves toward its target over about 60 screen pixels of line; the numbers are the `SPEED_BRUSH_*`, `PEN_PRESSURE_WINDOW_MS` and `VARIABLE_BRUSH_*` constants in `js/app/02-stores.js`. A finished stroke then settles: while you draw, the line stays as you draw it, and on release a smoothing pass (`StrokeOptimizer.smoothVariableStroke`, `js/core/stroke-optimizer.js`, called from `finishStroke`) averages each point with the line within about 80 screen pixels for the width and about 10 for the path, the first and last point never moving, and the screen eases from the drawn line to the smooth one over 250 ms (`startStrokeSettle`, `js/app/13-render-and-strokes.js`; the `VARIABLE_BRUSH_SETTLE_*` constants). The smooth line is what is saved. Recognition, prompts and statistics have already read the line as you drew it. A new stroke, a pan, a zoom or Clear Canvas ends the settle at once, and the rest of the canvas is painted once into a spare bitmap when the settle starts, so every frame of the easing draws only the one stroke, however many strokes are on the canvas (`startStrokeSettle`, `strokeSettleStep`, `paintStrokeSettleFrame`). The stroke keeps an optional `widths` array, one number per point, saved next to `coords` in the same drawing chunks (no new key; old saves have none and load as before), kept through simplification (`StrokeOptimizer.simplifyRDPFlatWithWidths`) and drawn as joined round-ended pieces (`fillTaperedSegment`), also in Save as PNG. `stroke.width` stays the maximum, so bounds and culling are unchanged. The settings apply to strokes drawn after they are switched on; earlier strokes stay as they were. They change no recognition, prompt or statistic: those read only the coordinates.
- **Settings → Interface** (in the Settings modal; heading "Visual only") has the checkbox **Panels thin out when the mouse is away** (off by default). It is stored in the practice-preferences record.
- There is no close button. Escape or a press outside closes the modal. A command bar button opens the modal on its view, and the rail switches views while it is open; every view can also be reached from the rail.
- **Settings modal** (`js/app/23-settings-modal.js`): opens from the Settings button on the command bar, closes with Escape, a press outside it or that button again; it draws `renderSettingsView` (`js/app/10-data-settings.js`) and redraws it after every settings action (`refreshSettingsView`). The Adaptive practice statistics block and the Backups description are gone (the Reset adaptive learning row remains under Reset data).

### Rules and notes

- **Current rule.** The Rule button on the command bar shows the locked rule and its progress as `done/goal` (for example `0/100`). Clicking it opens **Rules**. When the goal is reached it reads `Rule done · 100/100` (text fading from yellow `--notice` over a second) until Rules is opened or a new rule is locked; if the bar is resting, its top line glows yellow once instead (`announceRuleDone`, `js/app/19-rules-notes.js`). Release lock shows none.
- **Stroke counting.** A stroke counts toward the current rule only when it is also counted in the **Strokes** total (a successful practice stroke with a distance above zero, see section 6). Resetting the stroke count does not change a rule's count.
- **Rules view** (`renderRulesView`, `js/app/19-rules-notes.js`):
  - **Current rule** section (while a rule runs): the wording, read-only, a Strokes row reading `done/goal` and a note. With no rule running the view shows the **Lock a rule** card instead (see Stroke lock below).
  - **Rule suggestions:** while the wording box is empty it shows a suggested rule as ghost text (the placeholder). There are 24, a constant in `js/app/19-rules-notes.js` (`RULE_SUGGESTIONS`), not stored. The suggestion steps to the next one each time the stats modal is shown (`advanceRuleSuggestion`, called by `openStatsModal` in `js/app/24-stats-modal.js`) and starts at a random place after each page load. It does not change when the view redraws (Save wording, Start rule, Stop rule) or when you switch views inside the open modal. The ghost text is not clickable; it goes away as soon as you type.
  - There are no Start rule, Start new rule, Stop rule or Save wording buttons: a rule is made by Lock rule and ends by itself at its goal, or by Release lock.
  - **Past rules** section: each closed rule with its wording and its count (`done/goal strokes`; `N strokes` for rules from before goals) and start and end dates. A rule ended with Release lock shows `Not counted · reset at 24/100`.
  - **Stroke lock** (`renderLockRuleCard`, `renderLockedRuleCard`, `syncLockControls`, `js/app/19-rules-notes.js`; the data is the `goal` and `released` fields of the rule in the preferences record): with no rule running the **Lock a rule** card has the wording box (400 characters at most, with the ghost suggestion), a strip each for the prompt category, the perspective mode and Trace (the strips only choose; nothing on the screen changes until Lock rule is pressed, and the Prompts strip is frozen while a prompt runs; where the perspective points sit is not part of the rule: Edit points and Randomize stay free), a stepped mini slider (1 to 2000 strokes, a step button on each side (hold one to repeat), the wheel over it steps too; it starts at 100 because it has to start somewhere) and a Lock rule button that asks once more (Cancel, or Lock for N strokes, with a line naming the choices that get frozen). Locking makes the rule and the lock in one step, and its one counter (`strokes`, from the press) is shown as `done/goal`. While locked: the wording is read-only and there is no way to edit, stop or replace the rule, the prompt category chips (replaced on the card by one plain line such as `Line · locked by rule`), Stop on the prompt card and its key, the Trace button, the Settings Enable tracing by default checkbox and the perspective Off, 1, 2 and 3 buttons do nothing (the ones not selected are faint). Trace opacity and width, Edit points, Randomize and Skip stay free. Each stroke that counts in Strokes also counts toward the goal; at the goal the rule closes into Past rules and the goal notice shows (see Current rule). **Release lock** (Settings, Reset data, Stroke lock; two presses) ends it early: the rule stays in Past rules with its wording, tagged `Not counted · reset at 24/100`; the Strokes total, the perspective counts, the history and the drawing are not changed.
- The headings show a count when there is something to count, and **No data yet** otherwise.
- **Notes (the notes box).** Holding the right mouse button still for half a second (`NOTES_HOLD_MS` = 500; moving 5 px or more from where the button went down cancels the hold for that press, so a pan that pauses while the button is still held does not open the box) opens a clean text box in the middle of the screen (`#notes-overlay`, `js/app/21-notes-modal.js`). It has no title and no buttons. Its outline is dashed and its text is Manrope (the app font). Each opening starts a new, empty note. What is typed is saved as you type: the preferences record writes after a 250 ms debounce and is flushed when the box closes. Emptying a note removes it. The box is always full width (772 px, shrunk to fit a small window) and starts one line high, growing downward as you type, up to about 772 px high, and then scrolls. It has large text, and a black dim fades in behind it to 75% (`--opacity-dim-deep`), with the word NOTES cut out of it, centred behind the box, showing the inverse of the dimmed picture behind it, faded toward black to the strength `--opacity-dim` sets; a long note covers the title. Escape closes it (while a note is being edited in the list, the first Escape only ends that edit), and so does a press outside the box (the strip and the list are part of the box): a left press outside only closes it (the press is used up: it starts no stroke and presses no button); a middle or right press outside closes it and carries on to the canvas as a pan press: dragging pans at once, and a quick click only closes it (no glide, no browser menu). The same right-button hold that opens it does not close it. The box and the dim fade in and out over 300 ms.
- A note is stored in the `insights` list of the practice-preferences record, with the rule that is running and its stroke count (or `no rule`), so **Export all** and **Import all** carry it. A note is 8000 characters at most.
- **Notes list.** A strip at the bottom of the notes box (28 px high, a chevron) expands the box downward into a search row and a grid of cards, one card per other note: it opens collapsed each time, grows to at most 400 px (and never closer than 24 px to the bottom of the window), then scrolls, and the top of the box stays where it was. The box is already full width, so two or three cards fit across. The note you are writing in the box is not listed until you reopen the box. Pinned notes come first under the label Pinned, the rest under Others (the labels show only while something is pinned); newest first inside each group. A card shows the note's text (six lines, then cut) and a footer: the rule tag (`Rule · 24/100`: the rule's count when the note was written over its goal; `Rule · 24` for an old rule without a goal; `No rule` when none was running; hover for the rule's wording; pressing it shows only the notes written under that rule, and a chip next to the search box, or pressing the tag again, clears the filter), **Pin** and a delete button. **Search:** the text box at the top filters the cards by their text as you type (Escape in it clears it first). **Edit:** click the text; it becomes a text box in place, saves as you type, and ends on a click elsewhere or Escape (the first Escape only ends the edit); emptying it and leaving puts the old text back. **Delete:** one press on the `×` removes the card at once and an Undo line shows for 5 seconds; the note is deleted for good when the line goes away, when another note is deleted, or when the box closes, and Undo brings it back before that. A note's `pinned` field is optional on load (a save or backup without it loads as not pinned). Code: `js/app/21-notes-modal.js` (`setNotesList`, `renderNotesList`, `buildNotesCard`, `startNotesRowEdit`, `finishNotesRowEdit`, `deleteNoteWithUndo`, `commitPendingDelete`). Notes are still not shown anywhere else.

---

## 4. Architecture

### Classic scripts, one global scope

- Every script is a classic `<script>` tag in `index.html`. There are no ES modules (`type="module"` is not used), no bundler and no build step. The app works from `file://` and needs no server.
- All app scripts share one global scope. A later script can call any global defined by an earlier one, so **the order of the tags in `index.html` matters**.
- The stylesheets are linked in this order: `base-and-toolbar.css`, `hud.css`, `cursor-and-glide.css`, `stats-views.css`, `stats-modal.css`, `utility-views.css`, `prompt-card.css`.

### Script load order (`index.html`)

1. **Config and vendored library:** `config.js`, `lib/pdollar.js`.
2. **Storage and preferences (core and practice):** `js/core/storage-adapter.js`, `js/practice/practice-preferences.js`.
3. **Adaptive learning:** `js/stats/adaptive-practice-stats.js`, `js/practice/adaptive-selector.js`.
4. **Prompt geometry and evaluation:** `js/practice/prompt-geometry.js`, `js/practice/attempt-evaluator.js`.
5. **Recognition and stroke handling (core):** `js/recognition/shape-classifier.js`, `js/recognition/recognition-core.js`, `js/core/stroke-optimizer.js`, `js/core/stroke-store.js`, `js/core/stroke-persistence.js`, `js/core/spatial-index.js`, `js/core/viewport-math.js`, `js/core/view-zoom.js`, `js/core/glide-math.js`, `js/core/hotkeys.js`.
6. **Corner, direction and relationship analysis:** `js/recognition/corner-analysis.js`, `js/recognition/stroke-direction-analysis.js`, `js/recognition/shape-relationship-analysis.js`.
7. **Telemetry stores:** `js/stats/shape-counts.js`, `practice-stats.js`, `stroke-direction-stats.js`, `shape-variation-stats.js`, `coverage-analysis.js`, `history-stats.js`, `shape-relationship-stats.js`, `prompt-stats.js`, `form-practice-stats.js`.
8. **Prompts:** `js/practice/prompt-session.js`, `js/recognition/form-reference.js`, `js/practice/prompt-diversity.js`, `js/practice/prompt-generator.js`, `js/practice/prompt-matcher.js`, `js/recognition/form-detector.js`, `js/recognition/form-attempt-matcher.js`, `js/practice/prompt-similarity.js`.
9. **Backup:** `js/core/telemetry-codecs.js`, `js/core/data-backup.js`, `js/core/data-transaction.js`.
10. **Trace guide:** `js/practice/trace-reference.js`.
11. **App scripts 01 to 26**, in numeric order (section 2 of this file lists them).

Why the order matters: the app scripts call functions and constants defined in the module folders (for example `AdaptiveSelector`, `PromptStats`, `DataBackup`), and `01-state.js` runs first to set up the state that the later app scripts read.

### How the module folders are written

- The modules in `js/core`, `js/practice`, `js/stats` and `js/recognition` use a root-global wrapper. For example, `js/practice/practice-preferences.js` and `js/practice/prompt-diversity.js` both start with:

  ```js
  (function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.X = api;
  })(typeof self !== 'undefined' ? self : this, function () { ... });
  ```

  This exposes the module as a global (for example `PromptDiversity`) in the browser and as a `module.exports` value when the file is loaded by Node. The name is the one the module assigns to `root`.
- The app scripts in `js/app` use the globals these modules expose. The module folders do not reach into `js/app`: a search for the app-only names in those folders found none. `prompt-session.js` touches `document` only behind `typeof` checks.
- Because the app scripts share one global scope, a module must not depend on a name that only an app script defines.

### Recognition and Web Workers

- Shape recognition runs in a Web Worker, `js/recognition/recognizer.worker.js`, created by `js/app/03-recognition-engine.js`.
- Form detection runs in a second worker, `js/recognition/form-detector.worker.js`, created by the same engine (`03-recognition-engine.js`). The detector module is `js/recognition/form-detector.js`.
- If a worker crashes, `03-recognition-engine.js` switches to a **main-thread fallback** and keeps recognising strokes, so recognition does not stop.

### Strokes and rendering

- **Capture:** `js/app/12-stroke-capture.js` converts pointer coordinates into canvas coordinates and records the points of a stroke.
- **Storage:** `js/core/stroke-store.js` holds the strokes. Saved drawing data lives in `art-trainer-strokes` (a manifest) and `art-trainer-strokes:v3:chunk:N` (chunks). `js/core/stroke-persistence.js` handles the saving.
- **Simplification:** `js/core/stroke-optimizer.js` simplifies a finished stroke (`simplifyCurrentStroke` in `13-render-and-strokes.js`).
- **Culling:** `js/core/spatial-index.js` is a spatial grid, so only strokes near the visible area are drawn.
- **Drawing:** `js/app/13-render-and-strokes.js` draws the canvas. It finishes each stroke (`finishStroke`), runs the corner and direction analysis, and sends the stroke on to recognition and the stores (section 6).
- **Camera:** `js/core/viewport-math.js` converts between screen and canvas coordinates. `js/core/view-zoom.js` holds the zoom and saves it. `js/core/glide-math.js` holds the velocity and stick maths for glide. The glide and pan controls are in `js/app/14-glide-and-pan.js`.

### Dependency direction

- App scripts call into the module folders. The module folders are written so they can run without `js/app`.
- A search for app-only identifiers in `js/core`, `js/practice`, `js/stats` and `js/recognition` found none. This is a search result, not a formal check; a new module that reads a global from `js/app` would break this.

---

## 5. Data and storage

### Persistence in general

- **Storage adapter** (`js/core/storage-adapter.js`). The saved data goes through this adapter. It keeps an in-memory overlay for values whose write failed, so the page keeps working. Its status is one of:
  - `saved-locally`: the data is in browser storage;
  - `unsaved-changes`: some data is only in memory;
  - `session-only`: browser storage cannot be used, so data lasts only for this page session.
  The adapter reads and writes durably (a write is checked by reading it back), and it uses a cross-tab lock, `art-trainer-data-operation-lock`, so another tab's restore blocks writes.
- **Autosave** (`js/app/18-autosave-export.js`). The drawing is saved after a completed stroke. Writes are batched: a save happens after **10 seconds** without a new stroke (`AUTOSAVE_IDLE_MS`), and at the latest **2 minutes** after the first unsaved change (`AUTOSAVE_MAX_DIRTY_MS`). Page hide and wheel zoom write immediately.
- **Debounced preferences.** The practice-preferences record writes after a **250 ms** debounce (`js/practice/practice-preferences.js`). `flush()` writes at once; the app calls it after every rule or insight change and before every export.
- **Blocked, dirty and in-memory states.**
  - *Blocked:* if the saved record cannot be read or parsed when the app loads, the preferences record is marked blocked (`load()` in `practice-preferences.js`).
  - *Dirty:* a change is in memory and not yet written.
  - *Not durably saved:* if a write fails, the record keeps its changes in memory and shows the message **Preferences are in memory but not durably saved.** The dirty flag stays on until a write succeeds.
- **Settings storage label** (`renderSettingsView`) shows one of: **Session-only: export a backup before closing**; **Unsaved changes · export a backup before closing**; **Saved locally**; or **Storage error**.
- **Retry storage** and **Export recovery data** are shown when storage cannot be read or written, when the session is session-only, when a retry is pending, or when some data is unsaved.
- **Storage full.** The drawing autosave pauses and the page shows: *Browser storage is full. Drawing autosave is paused. Use Settings → Export all to save practice data, or Clear Canvas to free drawing storage.* (`#storage-warning`.)

### Why rules and insights live in the preferences record

Rules and insights are stored **inside** the `art-trainer-practice-preferences` record, not in a new store. The backup pipeline is strict: a fixed list of keys (`TelemetryCodecs.TELEMETRY_FIELDS`, `js/core/telemetry-codecs.js`) and a field whitelist in `js/core/data-backup.js`. A new store would need matching changes in several places, and each change is a risk to backups. Putting rules and insights in the preferences record means Export all and Import all already carry them, with the same validation.

### The practice-preferences record

Key: `art-trainer-practice-preferences`. Version 1.

```text
{
  version: 1,
  trace: { enabled: false, opacity: 0.15, widthCssPx: 320, inFront: false },   // inFront is optional on load: saves and backups without it load as false
  includeDrawingInBackup: false,      // stored and validated, but not read by Export all (see section 9)
  strokeRipple: true,                 // optional on load: saves and backups without it load as false (off)
  panelsRecede: false,   // optional on load: saves and backups without it load as false (off)
  speedBrush: false,     // optional on load: saves and backups without it load as false (off)
  penPressure: false,    // optional on load: saves and backups without it load as false (off)
  thinnestLine: 25,      // how thin a fast or light stroke gets, as a percent of the brush size (5 to 100); optional on load: saves and backups without it load as 25
  brushSize: 1,          // the brush size (1 to 100); optional on load: saves and backups without it load as 1
  hotkeys: {},           // only the key actions the owner changed, for example { zoomIn: ['KeyI', null] } (two boxes each, null = empty); optional on load: saves and backups without it load as {} (all defaults)
  perspective: { strokes: { off: 0, one: 0, two: 0, three: 0 }, lines: { x: 8, y: 8, z: 8 }, strength: 25 },   // perspective guides: strokes drawn in each mode, lines from each point, strength in percent; optional on load: saves and backups without it load as these defaults
  lastExportRequestedAtMs: null,
  rules: { nextId: 1, items: [ { id, text, startedAtMs, endedAtMs, strokes, goal, released } ] },   // a rule is a locked rule: goal 1 to 2000 (null on rules from before goals), strokes counted from the press, released true when ended with Release lock; the open rule is the stroke lock
  insights: { nextId: 1, items: [ { id, text, atMs, ruleId, ruleStrokes, pinned } ] }   // pinned is optional on load: saves and backups without it load as false
}
```

Limits and checks (`validateRules`, `validateInsights`, `js/practice/practice-preferences.js`):

- **Rule text:** 1 to 400 characters. **Insight text:** 1 to 8000 characters.
- At most **1000 rules** and **5000 insights**.
- Rule ids are unique and below `nextId`.
- `endedAtMs` is `null` while a rule is open. **At most one rule is open, and it must be the last one.**
- `strokes` is a non-negative whole number. `goal` is `null` or a whole number from 1 to 2000, and `released` is a boolean (`true` only on a closed rule with a goal); both are optional on load (missing = `null` and `false`).
- An open rule must have a goal and fewer strokes than it. A record that breaks this is repaired on load, not refused: an open rule with no goal, or at its goal, is closed.
- **Old `lock` field.** A save or backup made before rules and the lock became one step may carry `lock: { ruleId, goal, done }`. It is read once and folded into its open rule (goal = the lock goal, strokes = `done`) and is never written again; a `lock` that does not match the open rule makes the record invalid, as before.
- An insight's `ruleId` is either `null` (no rule) or the id of an existing rule. `ruleStrokes` is the rule's count at the time.
- **Old saves** that have no `rules` or `insights` load as empty lists. Nothing is lost and nothing is written until the next change.

Methods used by the app: `lockRule`, `addRuleStroke`, `getLock` (derived from the open rule), `releaseLock`, `addInsight`, `deleteInsight`, `updateInsight`, `setInsightPinned`, `setTrace`, `setStrokeRipple`, `getStrokeRipple`, `setPanelsRecede`, `getPanelsRecede`, `setSpeedBrush`, `getSpeedBrush`, `setPenPressure`, `getPenPressure`, `setThinnestLine`, `getThinnestLine`, `setBrushSize`, `getBrushSize`, `setHotkeys`, `getHotkeys`, `resetHotkeys`, `getPerspective`, `setPerspectiveLines`, `setPerspectiveStrength`, `addPerspectiveStroke`, `setLastExportRequestedAt`, `resetTracePreferences`, `replaceValidated`, `flush`, `cancelPendingWrites`, `state`, `snapshot`.

`resetTracePreferences` changes only the `trace` field. Rules and insights are not touched by any reset row. The **Ripple when a prompt is completed** setting (`strokeRipple`) is not changed by any reset row either. `panelsRecede` is not changed by any reset row either. `speedBrush` and `penPressure` are not changed by any reset row either. The brush size (`brushSize`) is not changed by any reset row either. `thinnestLine` is not changed by any reset row either. `perspective` is not changed by any reset row either. The stroke lock is changed only by Release lock; while it runs, Reset tracing preferences leaves Trace on or off as it is.

### Backups: Export all and Import all

Settings → **Backups & restore** has **Export all** and **Import all**. Settings → **Last backed up** shows *Never*, *Today*, *Yesterday* or *N days ago*. After 14 days, or when there is no backup, it adds *export a backup soon*.

**Export all** (`exportArtTrainerBackup`, `js/app/10-data-settings.js`):

- Writes a JSON file named `art-trainer-backup-…json` (`DataBackup.filename`).
- **Includes:** all stats (shape counts, practice, stroke direction, shape variation, history, relationships, prompt stats, form practice), adaptive practice data, settings (the preferences record, including rules and insights), and the prompt category, mode and profile (`promptSelection`).
- **Excludes:** the drawing, the canvas relationship registry and the active prompt. The drawing exclusion is hard-coded (`const includeDrawing = false`).
- Records the export time (`lastExportRequestedAtMs`) and shows *Backup download requested* in Settings. The app cannot confirm where the file was saved.

**Import all** (`chooseAndRestoreBackup`, `replaceSelectedBackupData`):

1. Choose a file. It is parsed and validated at once (`DataBackup.parse`). The format is `art-trainer-backup`, version 1, up to 64 MiB.
2. The app checks that storage can be read and written and that no other tab is restoring.
3. A **safety copy** of the current data downloads first. If the live copy cannot be made, a recovery export is used.
4. One confirmation: *Replace your current stats, adaptive practice data and settings with this backup? Your drawing is not changed. A safety copy of your current data downloads first, and the page reloads when done.*
5. The data is written by `DataTransaction.restore`: a journal (`art-trainer-import-journal`) is written first, each changed key is written durably and checked, and if a write fails the earlier values are restored. The journal is cleared at the end.
6. An alert says *Backup imported. Art Trainer will reload now.* and the page reloads.
7. If the page was closed during step 5, the next start-up replays or rolls back the journal (`recoverOnStartup`, called from `01-state.js`).

**Import never restores the drawing or the active prompt.** The import selection is always `drawing: false` and `activePrompt: false`. The import restores the telemetry, the adaptive learning and the preferences (including rules and insights), and the prompt category, mode and profile that come with them.

### Storage keys

The keys the app writes (from the code):

```text
art-trainer-strokes                    drawing manifest (chunks: art-trainer-strokes:v3:chunk:N)
art-trainer-shape-counts               triangle, rectangle and circle counts
art-trainer-practice-stats             stroke count, distance, corners
art-trainer-stroke-direction-stats     line direction bins
art-trainer-shape-variation-stats      size, rotation and proportion per shape
art-trainer-history-stats              local-day history (per day: counts, distance, active time on app, completed prompts per type)
art-trainer-shape-relationship-stats   lifetime relationship totals
art-trainer-shape-relationship-canvas  current-canvas relationship registry
art-trainer-prompt-stats               completed prompt counts
art-trainer-prompt-session             prompt session state
art-trainer-prompt-mode                prompt mode choice
art-trainer-prompt-profile             prompt breadth (locked to varied)
art-trainer-form-practice-stats        3D form practice
art-trainer-adaptive-practice          adaptive learning
art-trainer-practice-preferences       trace settings, rules, insights, backup timestamp
art-trainer-view                       zoom, camera and perspective guide points (a viewing preference)
```

Transient keys used only during a restore or a recovery:

```text
art-trainer-import-journal             restore journal (cleared after a successful restore)
art-trainer-data-operation-lock        cross-tab lock for data operations
art-trainer-recovery                    recovery export format (a downloaded file, not a stored key)
```

Note: `art-trainer-recovery` is the `format` name of the recovery export file produced by `js/core/data-backup.js`, not a key the app stores. It is listed so the name is not mistaken for a key.

### Settings resets

Settings → **Reset data** is a collapsed section at the bottom. Each reset asks for a second click (**Reset**, then **Reset** again, or **Cancel**). The rows and what they touch:

| Row | What it clears | What it keeps |
| --- | --- | --- |
| Triangle count, Rectangle count, Circle count | that shape's lifetime count | everything else |
| Stroke count | the Strokes total | rule counts are not changed |
| Stroke distance | the Distance total | |
| Corners & angle distribution | corner counts and angles | |
| Stroke direction | direction bins | |
| Triangle variation, Rectangle variation, Circle variation | size, rotation, proportion and maps for that shape | |
| Historical statistics | the history totals | keeps the current lifetime totals as the new history baseline |
| Shape relationships | the lifetime relationship totals and the current-canvas relationship registry | the drawing itself is not changed |
| Prompt statistics | prompt completion counts | keeps an active target visible and rebases its evidence |
| 3D Form Practice statistics | the six prompted form counts and form-pair practice | |
| Reset adaptive learning | the adaptive model and summaries | history, telemetry, settings and the drawing |
| Release lock (only while a stroke lock runs) | ends the lock; the rule moves to Past rules tagged as not counted | the rule's wording and strokes, the Strokes total, perspective counts, history, the drawing, everything else |
| **Reset all counters and telemetry** | every telemetry store above, **and the adaptive learning**; pending prompt completions are discarded | the drawing and any active prompt; **rules and insights** |
| Reset tracing preferences (in the Tracing section, outside Reset data) | the trace settings: off, 15% opacity, 320 px, guide behind the strokes | rules, insights, everything else |

Notes:

- **Reset all counters and telemetry** also resets adaptive learning. Resetting only the telemetry does not.
- Reset tracing preferences touches only the `trace` field of the preferences record. It returns the guide to behind the strokes (`inFront: false`). It does not touch rules or insights.
- No reset row touches the drawing.

### Clear Canvas

**Clear Canvas** (and Ctrl/Cmd + Z) clears the drawing, the current-canvas relationship registry and the recognition state for the canvas, and it rebases the active prompt. Lifetime counts and telemetry are kept (`clearCanvasNow`, `js/app/18-autosave-export.js`). There is no undo.

---

## 6. Main flows

### A. A stroke

1. A pointer event starts a stroke: `js/app/16-input-pointer.js` (mouse and pen) or `js/app/15-input-touch.js` (touch, with the draw delay).
2. Points are converted and recorded by `js/app/12-stroke-capture.js`. A mouse or pen `pointermove` can carry several positions (its coalesced events); each goes through `appendStrokePoint` in turn.
3. A finished stroke is handled by `finishStroke` in `js/app/13-render-and-strokes.js`. It runs the corner and direction analysis, sends the stroke to recognition (`recognitionEngine.addStroke`, `03-recognition-engine.js`), simplifies it (`simplifyCurrentStroke`), and updates the stroke bounds and the spatial grid.
4. The stroke goes into the practice stats (`practiceStats.recordStroke`) when its distance is above zero. On success, `practicePreferences.addRuleStroke()` adds one to the open rule. If a rule was updated, `updateRuleLine()` refreshes the rule line.
5. The history store is updated for the stroke (`historyStats.recordStroke`).
6. `scheduleAutosaveAfterCompletedStroke()` (`js/app/18-autosave-export.js`) schedules the autosave.

### B. A prompt

1. **Start practice** (`startRandomPrompt`, `06-prompt-lifecycle.js`). Refused while drawing, panning or a data operation.
2. The generator (`js/practice/prompt-generator.js`) makes candidates and the adaptive selector (`js/practice/adaptive-selector.js`) picks one, using the learned data and the traced or freehand mode.
3. The prompt is shown on the card (`05-prompt-card.js`, `activateGeneratedPrompt`). Its state moves through `idle`, `active` and `completing` (`js/practice/prompt-session.js`).
4. While the prompt is active, each stroke adds evidence. The approximation percentage is updated from the evidence (`updatePromptApproximation`).
5. **Completion** (`completeActivePrompt`): the completion is recorded in the prompt stats and the finished preview slides out (`is-leaving`). The card waits **1100 ms** (`promptCompletionTimer`, `PROMPT_COMPLETION_DELAY_MS`). Then the next prompt starts automatically (`activateGeneratedPrompt(true)`) and its preview slides in (`is-entering-start`). When the guide is showing, it fades out at the start of the completion (`trace-fade-out`). `completeActivePrompt` also calls `playStrokeRipple` (`js/app/20-stroke-ripple.js`) from `lastStrokeReleasePoint` (the release point `finishStroke` stored for the latest stroke, in `js/app/01-state.js`), unless the completion is a replay of a restored pending event. `beginStroke` cancels a running ripple (`cancelStrokeRipple`). The ripple reads no stroke data.
6. **Skip:** records the prompt as skipped and starts the next one. **Stop:** ends the prompt. If the prompt was already recognised as completed, Stop only cancels the automatic next prompt.
7. The card counts come from the prompt tally (`PromptStats.completedTally`, `js/stats/prompt-stats.js`).

### C. Rules

1. Click the **Rule** button (`#rule-line`, on the command bar). It calls `openUtilityStatsDrawer('rules')`.
2. `renderStatsDrawer` sets the title **Rules** and calls `renderRulesView` (`js/app/19-rules-notes.js`).
3. Lock rule (after its confirm) calls `practicePreferences.lockRule(text, goal)`, which validates the change and returns `false` if it is refused. A stroke that counts calls `addRuleStroke()`, which closes the rule at its goal; Release lock calls `releaseLock()`.
4. The view calls `practicePreferences.flush()` (an immediate save), then `updateRuleLine()` and `renderStatsDrawer()`.

### D. Export all and Import all

1. **Export:** `exportArtTrainerBackup` (`10-data-settings.js`) drains the pending trace change, begins a data operation, flushes the app data, sets the export time, builds a snapshot without the drawing (`DataBackup.createSnapshot`, `js/core/data-backup.js`), encodes it (`DataBackup.exportText`), and downloads it.
2. **Import:** `chooseAndRestoreBackup` parses and validates the file (`DataBackup.parse`) and chooses the sections to restore (telemetry, learning, preferences; never the drawing or the active prompt).
3. `replaceSelectedBackupData` checks storage, starts a data operation, flushes the app data, downloads the safety copy, asks for confirmation, and calls `DataTransaction.restore`.
4. `DataTransaction.restore` (`js/core/data-transaction.js`) validates the sections and the storage state, writes the journal, writes each changed key durably, and commits. On failure it rolls back.
5. The alert, then a page reload. Start-up recovers any interrupted journal.

### E. The stats modal

1. The Stats button, the Rule button or `M` sets `statsDrawerState.mode` through an open function: `openPracticeStatsDrawer` or `openUtilityStatsDrawer` (`js/app/11-stats-drawer.js`). `openUtilityStatsDrawer` accepts only `history`, `shortcuts` and `rules`.
2. `renderStatsDrawer` opens the modal if it is closed (`openStatsModal`, `js/app/24-stats-modal.js`), updates the Stats button and rail selection (`updateStatsHudSelection`, `updateStatsRailSelection`), clears the content and calls the view's render function. When the view has not changed, it keeps the scroll position.
3. History has no subviews; it is one view of three graphs.
4. The views re-render when their data changes. The prompt flow, Export and Import, and the rules view call `renderStatsDrawer()` after a change while the modal is open.
5. Escape or a press outside calls `closeStatsDrawer`, which clears the mode and fades the modal out (`closeStatsModal`).

### F. A note

1. A right button held still for 500 ms (a capture-phase `pointerdown` timer in `js/app/21-notes-modal.js`, cancelled by a move of 5 px or more from the press point or by an early release) calls `openNotesBox` when the box is closed. The hold is ignored during a stroke, a data operation or glide mode. `dropPanPress` ends a pan in progress and stops the release from toggling glide. While the box is open, a capture-phase `pointerdown` closes it on a press outside the box (the box is `#notes-panel`: the text, the strip and the list). A left press is used up (it starts no stroke and presses no button). A middle or right press carries on to the canvas as a pan press: a bubble-phase `pointerdown` calls `markPanPressNoGlide()` (`js/app/16-input-pointer.js`) after the input surface has made its `panPress`, so a drag pans and a quick click does not enter glide.
2. `openNotesBox` empties the box, shows `#notes-overlay` and focuses the box. Each opening is a new note.
3. Typing calls `saveNote` on every `input` event. The first save adds an insight (`practicePreferences.addInsight`) and keeps its id; later saves update it (`updateInsight`). Emptying the box deletes the note (`deleteInsight`).
4. `closeNotesBox` saves, flushes the preferences and hides the box 300 ms later. It closes on a press outside the box (a left press is used up, as in step 1; a middle or right press carries on to the canvas as a pan press, as in step 1) or Escape.

### G. Settings

1. The Settings button on the command bar calls `openSettingsModal` (`js/app/23-settings-modal.js`), which closes an open stats modal first.
2. It draws `renderSettingsView` (`js/app/10-data-settings.js`) into `#settings-content`.
3. An action (checkbox, reset, import, export) calls `refreshSettingsView()`, which calls `renderSettingsModal()` and keeps the scroll position.
4. `closeSettingsModal` flushes the trace and preference changes and fades the modal out; a press outside it also closes it: a left press is used up, and a middle or right press carries on to the canvas as a pan press (the same as the notes box).

---

## 7. Conventions and rules for changing the code

These rules come from `.agents/AGENTS.md` and the owner's decisions.

- **Offline-first.** The app must run by double-clicking `index.html`. Use classic scripts only (no `type="module"`), no `fetch` or XHR for saving, and no File System Access API. Saved data uses `localStorage`; `.agents/AGENTS.md` also allows IndexedDB, but the current code does not use it. Downloads use an `<a download>` link.
- **No `backdrop-filter`** in the CSS. Panels use flat backgrounds.
- **Wording** follows `docs/WORDING_GLOSSARY.md`: **Line**, **Corner**, **Rectangle** (internally `Square`), **Circle**, **Form (3D)**, **Shape (2D)**, **Rules**, **Note**, **Rule**, **Past rules**, **Insight**. Internal keys such as `StraightRun`, `Square` and `angle` are never renamed, even though the UI shows Line, Rectangle and Corner.
- **No feedback or gating** (section 1). Do not add scores, thresholds, unlocks, streaks or correctness marks.
- **No automated tests.** The project has no test suite. The owner tests by hand and commits.

### Adding a stats view

1. In `index.html`, add a button on the command bar (`#command-bar`) (only if the view needs a button).
2. In `js/app/11-stats-drawer.js`:
   - add the name to the allowed list in `openUtilityStatsDrawer` (or add an open function, as `openPracticeStatsDrawer` does);
   - add a branch in `renderStatsDrawer` that adds any view class to `content` and calls the render function;
   - add the button to the `updateStatsHudSelection` list and the click listener at the bottom of the file.
   In `js/app/24-stats-modal.js`, add the rail button in `renderStatsRail` and its selection in `updateStatsRailSelection`.
   The functions and state keep their old "drawer" names (`renderStatsDrawer`, `statsDrawerState`, `closeStatsDrawer`, and so on); only the UI is a modal.
3. Write the render function in the matching `js/app/` file (for example `19-rules-notes.js` for the rules view). Use `createStatsSection`, `createStatsElement` and `appendStatsTotal` so the look matches the other views. Build the view from cards: use `createStatsSection(title, summary)` for a card with a head and `createStatsCard()` for a headless card (totals); put notes inside their card; use a strip (`stats-subnav-button` buttons) for any selector; use `appendStatsEmpty` for an empty message. Do not append loose rows or text straight to the view.
4. Add CSS to the stylesheet that owns the view (see below).
5. Update the Shortcuts list (`renderShortcutsView`) if the view has a key.

### Which stylesheet holds what

| File | Contents |
| --- | --- |
| `css/base-and-toolbar.css` | the design variables (`:root`, listed in `docs/DESIGN_LANGUAGE.md`), the `@font-face` rules and the font variables, base page, canvas, the left toolbar, Save/Clear buttons, the trace layer and its in-front blend, the stroke ripple layer and the guide fade |
| `css/hud.css` | the bottom box (the perspective section), the command bar, the stats cluster and the F12 hide rules |
| `css/cursor-and-glide.css` | cursors, glide indicator and pan states |
| `css/stats-views.css` | the shared stats view parts: totals, coverage, direction rose, shape maps, variation bars, the storage warning; charts and meters (64px plot, 6px meters) |
| `css/stats-modal.css` | the stats modal: overlay, dim, cutout title, rail, scroll area, and the shared view parts (totals, selectors, maps) |
| `css/utility-views.css` | History graphs, Settings parts, Shortcuts, Rules and the notes box |
| `css/prompt-card.css` | the prompt station and card: chips, reference frame and buttons |

Rule of thumb: put a rule in the file that owns the element it styles. Do not add CSS to `stats-modal.css` for a single view.

### Adding a persisted setting safely

1. Add the field to the defaults and to `validate()` in `js/practice/practice-preferences.js`. Reject bad values and fall back to the default.
2. Old saves must keep loading. A missing field should load as its default (as `rules` and `insights` do).
3. Do **not** add a new storage key unless the backup code is changed too (`telemetry-codecs.js` key list, `data-backup.js` whitelist and sections, `data-transaction.js` section keys).
4. Add a setter method that marks the record dirty and calls the debounced save. Call `flush()` where the user expects an immediate save.
5. Add a Settings row or a view control, and a reset row if the user needs one. Use `createMiniSlider` for a slider.

### Backups are strict

- Any new persisted field must pass the existing validators before it is restored.
- A value that is not validated is not restored, and an invalid value makes the whole file refuse to import.
- Changing a validator changes what old backups accept. Check older backup files still import after the change.

### Shortcuts

If you add or change a key, update the Shortcuts list in `renderShortcutsView` (`js/app/11-stats-drawer.js`) in the same change. A new key action is added to `Hotkeys.ACTIONS` in `js/core/hotkeys.js` (id, label, defaults) and handled in the key handler in `js/app/17-view-controls.js`; Settings and the Shortcuts list then pick it up (the Shortcuts list needs a row for it). The list has three groups: **Drawing**, **Move around** and **Interface**. No new key for the Settings modal, but Escape also closes it.

### Work process

- One markdown plan per task in `docs/implementation-plans/` (see section 10 for the current files).
- The implementer follows the plan, changes only the files it names, and does not commit.
- The owner tests by hand and commits.
- The app version lives in `config.js` (`version`), the only place the number is written. Every task that changes code or behaviour bumps it, by the rules in `CLAUDE.md` (Versioning): minor for features and behaviour changes, patch for fixes, none for documentation-only tasks. `config.js` is the one file a task may change even when its plan does not name it, for this bump. Name the new version in the completion summary.

---

## 8. Hand-test map

Use this after changing the area named on the left.

| If you changed… | Check by hand… |
| --- | --- |
| Drawing, canvas rendering or stroke simplification | draw a few strokes of each kind, zoom in and out, pan, and confirm the lines look smooth and are not cut off at the edges. Turn the canvas and check the strokes after a reload. |
| Stroke capture or `12-stroke-capture.js` | draw slowly and quickly, and draw near the screen edges. Check the saved drawing after a reload. Draw big fast circles and S-curves with the mouse (and a pen if you have one): the line is round and smooth with no visible straight pieces or bends at any speed, at 100% zoom and zoomed out; with Speed brush on, a fast curve still thins smoothly and a slow one stays thick (no stepped width); a very large brush (100) drawn fast stays smooth and keeps up with the pointer. |
| Pan, zoom, glide (`14-glide-and-pan.js`, `viewport-math.js`, `glide-math.js`, `view-zoom.js`) | mouse wheel, `[ ] - + = _`, Space/E drag, middle and right drag, a quick middle or right click to enter glide, Escape to leave, and reload to see the saved zoom. A quick middle or right click still enters glide; holding the right button still for half a second opens the notes box and does not enter glide. Zoom to about 250% and double-click the right button quickly: the glide indicator shows for a moment, then the zoom eases to 100% over about 0.4 seconds around the centre of the window and glide is off; double-click again: it eases back to 250%; the same with the middle button; right then middle quickly does not zoom (it only leaves glide); two slow clicks (more than about half a second apart) enter and leave glide with no zoom; the browser menu never opens on a quick right double click; a wheel zoom between two double clicks makes the next one go to 100% with nothing to go back to; the readout text and its tooltip follow; a double click does nothing while a stroke is being drawn; Shortcuts (`M`) shows the new wording. |
| Touch and pen (`15-input-touch.js`, `16-input-pointer.js`) | one finger draws after a short delay; two fingers pan, pinch and twist; once a pen is used, a finger does not draw. Lift the pointer outside the window and check the drag ends. |
| F12 and `config.js` | press F12 with and without a prompt active; the trace guide stays visible; set `startUiHidden: true` and reload. |
| Perspective Randomize odds (`26-perspective-guides.js`, `config.js`) | in 2-point mode press Randomize 30 times with Edit points on: most rolls have both points off screen as before, and about half of the rolls show at least one handle inside the window, sometimes both (never on top of each other); an inside point is never cut off by the window edge. In 3-point mode the third handle also lands inside the window now and then, clearly below or above the horizon. Set both numbers to `0` in `config.js` and reload: the old behaviour (a handle is inside only on the odd roll, about 1 in 11); set both to `1`: every roll puts every point inside the window; set one to `abc` or `5`: it falls back to 0.25 or is cut to 1. Rotate and zoom the canvas, then Randomize: the inside points are still inside the window. 1-point mode, the first placement of a mode and dragging a handle are unchanged. |
| Prompt card and categories | each chip; Start practice; a completed prompt (the preview slides out and the next one slides in); Skip; Stop after a completion (only the auto-next is cancelled). |
| Corner start dot (`prompt-generator.js`, `attempt-evaluator.js`) | with the Corner or Mixed category, the corner preview shows a dot at one end; draw from the dot, through the corner, to the other end: it completes; draw from the other end: it does not complete and shows no message; with Trace on, the same dot shows in the guide, and following the guide from the dot completes. Lines, arches and shapes behave as before. |
| The three shape chips and their prompts (`prompt-generator.js` pattern builders, `attempt-evaluator.js` `OUTLINE_CURVE`, `05-prompt-card.js`, `06-prompt-lifecycle.js`, `index.html`, `css/prompt-card.css`) | nine chips in rows: Line, Corner / Arch, Spiral / Figure-8, Parallel lines / 2D Shape, 3D Form / Mixed (full width); no chip says Pattern, and the new counts start at 0. Press each of the three chips and Start practice: each gives only its own shape. Spiral and Figure-8 show a dot to start from; Parallel lines shows 2 to 7 lines and no dot; the title names the shape. With Trace on, spiral (from either end) and figure-8 complete; the spiral rings are far enough apart that following the wrong ring does not complete it. Parallel lines completes after the last line, in any order and either direction. Completing one raises its own chip count, the Completed by type rows in Stats → History → Prompts (and Total), and Mixed; Mixed still gives an occasional one of the three. Settings → Adaptive practice shows nothing new after these prompts. Arches, lines, corners, shapes and 3D forms behave as before. At about 400 px the chip grid does not overflow. |
| Trace guide (`trace-reference.js`, Trace prompt, Settings → Tracing) | Trace on and off; the opacity and width sliders; Enable tracing by default; Guide in front of strokes off (guide behind, strokes cover it) and on (guide in front, inverted over strokes). |
| Mini slider (`22-mini-slider.js`, Settings → Tracing) | Settings → Tracing shows two small bars (Guide opacity, Preferred guide width) with the value inside, and no native sliders; press anywhere on one and the fill jumps there and the number updates and the guide follows; drag from inside and outside the bar (the pointer may leave the bar while dragging, and the value keeps following until release); the number turns black exactly at the fill edge; hover lightens the bar; Tab to it and use arrows (opacity 1% per arrow, width 1 px), PageUp/PageDown, Home and End; Space, E, `[`, `-`, `M` and Ctrl+Z do nothing to the canvas while a slider has keyboard focus; the wheel over a slider scrolls the Settings panel and does not change the value; while a stroke is being drawn the sliders are dimmed and do nothing; reloading keeps the values. |
| Settings modal (`23-settings-modal.js`, `utility-views.css`, `10-data-settings.js`) | Command bar → Settings: the screen dims to 75% and a modal fades in at the centre with no buttons; the word SETTINGS shows cut out of the dim very big and centred on the screen behind the modal, very faint (25%, much fainter than the NOTES title) and at a window about 400 px wide it stays inside the screen. Cards for Backups & restore, Tracing, Interface, Canvas, Brush, Hotkeys and Reset data; no Adaptive practice statistics block and no description under Backups. Reset data is collapsed with a chevron, opens on click, and its reset rows still need a second click. Close with Escape, the Settings button, or a press outside (a left press outside is used up: no stroke, no pan, no glide, no browser menu; a right or middle press outside and drag closes the modal and the canvas pans at once; a quick right or middle click outside only closes it: no glide, no browser menu). While open: Space, E, `[`, `-`, `M`, Ctrl+Z do nothing to the canvas, the wheel outside does nothing, and holding right still does not open the Notes box. Opening Settings closes an open stats modal; opening Notes while Settings is open is not possible. The first card sits 24px below the modal's top edge, the same space as at the sides and bottom, and scrolling runs up to the top edge. Export all, Import all and the reset rows work from the modal. The last thing in the modal, below Reset data, is a faint centred `Art Trainer v` followed by the `version` in `config.js`; with `version` removed or set to something like `abc` in `config.js`, no line shows; the Backups & restore rows look like the stats rows. |
| Brush size panel (`13-render-and-strokes.js`, `css/hud.css`) | the panel is as wide as the Save and Clear buttons, with the same left edge; click near the bottom, middle and top: the fill jumps to the click, the number changes and the brush cursor size follows (bottom is 1 with an empty fill, top is 100 with a full panel); press and drag from any point, including outside the panel, and the page does not select or scroll; the wheel over the panel changes the size by 1; the number and "px" are centred and flip colour exactly at the fill edge; move the mouse away and the panel thins to a quarter width with the number faded out, and move near and it widens with the number fading in; drag from the panel and leave it, and it stays wide until release; while drawing near it, it stays thin; no round knob or ring shows on the panel; the thin panel is dimmed to 25% opacity and returns to full when the mouse is near; F12 hides the panel and F12 again brings it back. |
| Brush size saved (`practice-preferences.js`, `13-render-and-strokes.js`) | set the brush to something like 37 (drag, or the wheel over the panel), then press Ctrl+F5 straight away: the panel and the brush cursor come back at 37; do it again with a different size; set it to 1 and to 100 and reload; Export all, change the size, Import all: the size is the one in the file; an old backup or a fresh start without the field gives 1; no reset row changes the size. |
| Bottom box and prompt card (`index.html`, `css/hud.css`, `css/prompt-card.css`, `05-prompt-card.js`, `06-prompt-lifecycle.js`, `13-render-and-strokes.js`) | the top right has only the prompt card (no close mark, no Completed section); the bottom right is one box holding only the perspective section (no shape tiles, no Strokes, Distance or Corners rows, no hairline under it); the middle of the right edge is empty; the box and the card are both 244px wide; at 680px high and more they never overlap; at 679px high or less the box rests as a thin bar even with Panels thin out off and opens near the pointer, drawing above the card; a running prompt with Trace off never recedes (also with Panels thin out on), with Trace on it recedes to the thin bar (nothing left on screen), and pressing Trace changes that at once without moving the mouse; Stats → History → Prompts shows the Completed by type card and it goes up while open; F12 hides card and box together; no error in the console. |
| Receding panels (`13-render-and-strokes.js`, the "Receding" blocks in `css/`) | on a fresh start Settings → Interface → Panels thin out when the mouse is away is already on (turn it off to test this part); with it off every panel stays fully open and at full strength, including the prompt card while a prompt runs, and toggling it opens or closes the panels at once; after a reload the choice is kept; with the mouse away, Save, Clear, the bottom box and the idle prompt card are thin dim bars, dimmed to the same level as the brush panel, and each shrinks and dims together; they, the brush panel, the zoom readout and the rotation reset all open and close at the same speed (about 0.4 seconds); each opens when the mouse comes near and closes when it leaves; press to draw near a panel and every panel closes at once, and a stroke that passes over a panel does not open it; the prompt card is always shown (no close mark, no Prompts button in the bottom box) and with the mouse away it rests as a thin bar when idle; start a prompt with Trace off and move away: the card stays fully open; turn Trace on and move away: the whole card shrinks to the same dim 12px bar as an idle card, with its edge line, and nothing of the preview, title, buttons or percentage stays on screen (the trace guide on the canvas stays); move near and the card opens with the preview and buttons; a completed prompt still slides out and the next slides in; the zoom readout is dimmed to 60% and the rotation reset to 25% until the mouse is near; the brush ring disappears over every panel and returns on the canvas; a control that is not shown cannot be clicked; F12 hides everything and F12 again brings it back; Save, Clear, the bottom box and the idle prompt card open with the same speed and ease as the brush panel (the edge follows the curve from the first frame, no early rush and no late start when closing); an open zoom readout is at full strength, like the other panels; the corners of the opening edge of Save, Clear, the bottom box and the prompt card stay round the whole way (they never flash square), like the brush panel; the edge is a real box edge, not a cut: the border and shadow travel with it, like the brush panel; the bottom box's and card's content stays still while the panel opens; each resting bar shows a soft white line on its outer edge (left for Save, Clear and the brush panel, right for the bottom box and the idle prompt card) that is straight (it stops before the rounded corners; it is the panel's own border, drawn as a border image, and the brush panel's faint border also fades away at rest), disappears on the first frame as the panel opens and fades in after a short wait once the panel has nearly finished shrinking, and never brightens while the panel opens; when a resting panel opens, the faint border grows in smoothly from nothing, with no flash of the outline. |
| Speed brush and pen pressure (`13-render-and-strokes.js`, `16-input-pointer.js`, `stroke-store.js`, `stroke-optimizer.js`, Settings → Brush) | Settings → Brush shows two checkboxes, both off by default, and a Thinnest line slider at 25% (all of them so after a fresh start or importing an old backup); both off: strokes are drawn as always. Speed brush on, brush size 30: a slow stroke is about 30 wide, a fast flick is clearly thinner (about 8), a stroke that speeds up and slows down swells and thins smoothly with no steps and no gaps or holes in the line; a stroke that starts slow starts thick; the brush ring still shows the full selected size; brush size 1 looks the same on and off; mouse, pen and touch all work; zoomed in and zoomed out the feel is the same. Pen pressure on, with a pen: light pressure gives a thin line (the Thinnest line size, a quarter of the brush size at 25%), full pressure the full size, and pressing harder part-way along a stroke thickens it smoothly; with a mouse or a finger and only Pen pressure on, strokes are ordinary even-width strokes; a pen that reports no pressure (constant, or 0) must still draw a usable line, report what it does; both on: a fast light stroke is the thinnest and a slow hard one the thickest. Thinnest line: with brush size 30 and Speed brush on, a fast flick is about 18 wide at 60%, about 1.5 wide at 5% (never below 1 px) and an even line at 100%; the slider shows the value as a percent, cannot be moved while a stroke is being drawn, keeps its value after a reload (Ctrl+F5) and after Export all then Import all, is 25% after a fresh start or an old backup, and no reset row changes it. Strokes drawn before turning a setting on stay as they were, and turning it off does not change strokes already drawn; when you lift the mouse the stroke eases into its smooth shape over about a quarter of a second (clean edges, flowing width, the start and end in the same place; a sharp corner comes out a little rounded, within about 10 screen pixels), looks the same after that and after a reload (Ctrl+F5), and a new stroke started during the settle begins normally; the drawing from an older save still loads; Save as PNG shows the tapered strokes; draw 50 or more long strokes with a setting on, then zoom and pan: it stays smooth; prompts still complete, and the approximation percentage behaves as with it off; Export all then Import all keeps both choices; no reset row changes them; no error in the console. |
| Command bar and Trace key (`index.html`, `css/hud.css`, `13-render-and-strokes.js`, `17-view-controls.js`, `21-notes-modal.js`, `hotkeys.js`) | see section 7 of `docs/implementation-plans/ART_TRAINER_HUD_FOUNDATION_PLAN.md`. |
| Interface setting | on on a fresh start (clear the site data and reload); an older save and an old backup without the field load as off; on: panels recede as described; off: all panels full size and full opacity (brush panel 48px wide, zoom readout and rotation reset at full strength); Export all then Import all keeps the choice. |
| Stroke ripple (`20-stroke-ripple.js`, Settings → Canvas) | with Settings → Canvas → Ripple when a prompt is completed on, complete a prompt by lifting the completing stroke: six soft rings travel out closely from where that stroke was released, each weaker and fading as it travels; ordinary strokes during a prompt make no ripple; Skip and Stop make no ripple; a new stroke stops a running ripple; the setting on and off (off on a fresh start, and it stays after a reload); it plays even when Windows animation effects are off. |
| Hand-over on completion (`05-prompt-card.js`, `06-prompt-lifecycle.js`, `css/prompt-card.css`) | complete a prompt with tracing off (the card has no Completed text); the preview slides right and fades out over about a second, a short pause, then the next preview slides in from the left and fades in over about a second; the title changes at the swap; the completed tally still counts every completion. With Trace prompt on, the guide fades out and in with the card and does not move. Skip and Stop are instant (Stop clears the card at once). It works even when Windows animation effects are off. |
| Shape recognition (`shape-classifier.js`, `03-recognition-engine.js`) | draw a triangle, a rectangle and a circle; open Stats → History, pick the Triangle, Rectangle and Circle lines in the Counts picker, and check each count goes up by one. Draw a few loose strokes and check how the counts respond. |
| Stats views (cards, strips, rows, charts) (`08-stats-views.js`, `09-history-views.js`, `07-stats-distributions.js`, `19-rules-notes.js`, `css/stats-views.css`, `css/utility-views.css`) | open each view (History, Line directions, Corner angles, Rules) at full width and at about 400 px: every view is cards on `--surface-1` with Passion One heads; each selector is one strip with the selected button on `--surface-3`; totals are hairline rows with the headline number at 30px; the bar plots in the other views are 64px high with bars at most 62px, and meters are 6px; nothing overflows and no number, label or order has changed. |
| Stats modal (`24-stats-modal.js`, `11-stats-drawer.js`, `css/stats-modal.css`) | the Stats button on the command bar opens the modal on History; the rail reaches Line directions and Corner angles, and the bottom box has no rows to click; the rail switches views and the content scrolls back to the top; the word STATS shows cut out very faint behind the modal; there is no close button: Escape or a press outside closes it; the rail has only the groups PRACTICE and HELP, with Line directions, Corner angles, History, Rules and Shortcuts; the modal fades in and out over 300ms. |
| Zoom readout button and HUD Stats button (`17-view-controls.js`, `11-stats-drawer.js`, `css/hud.css`, `css/stats-modal.css`) | the Stats button on the command bar opens the modal on History, shows as selected while any stats view is open, and Escape or an outside press closes it; the rail still lists History and Shortcuts; `M` still opens Shortcuts; the rail labels PRACTICE and HELP are 20px and much dimmer than the buttons; zoom to about 250% with the wheel and click the zoom readout: the zoom eases to 100% over about 0.4 seconds around the centre of the window, the text tracks it, the tooltip says `Back to 250%`; click again: it eases back to 250%; click once more: it goes to 100% again; click during the move: it turns round; wheel while it moves: it stops and the next click starts afresh; at 100% with nothing remembered a click does nothing; the readout hovers with a faint tint, shows a pointer cursor and a focus ring on Tab; it cannot be clicked while a stroke is being drawn; F12 hides it; with panels-thin-out on it still dims to 60% when the mouse is away; a reload keeps the zoom it ended on. |
| History (`09-history-views.js`, `history-stats.js`) | see section 7 of `docs/implementation-plans/ART_TRAINER_HISTORY_GRAPHS_PLAN.md` for the full list: three graphs, the picker, 7D / 30D / All, wheel zoom and drag pan per graph, hover with `+gain`, units on Distance and Time, a reset emptying a line, no error in the console. |
| Settings: Export all | export; open the file and check it has the telemetry, adaptive, preferences and prompt sections and no drawing. |
| Settings: Import all (`data-backup.js`, `data-transaction.js`) | import a file exported earlier; check the safety copy downloads first, the confirmation appears, the page reloads, and the stats, rules and insights are as in the file. Check the drawing is unchanged. |
| Settings: resets (`10-data-settings.js`) | each reset row with Cancel and with the confirming second click; check only the named data changed. Check Reset all counters keeps rules, insights and the drawing. |
| Settings: storage states (`storage-adapter.js`, `practice-preferences.js`) | the Saved locally, Unsaved changes, Session-only and Storage error labels; Retry storage and Export recovery data when they appear. |
| Rules (`19-rules-notes.js`, `practice-preferences.js`) | the Rule button's text and its `done/goal` count; the view with no rule shows only Lock a rule (wording, Prompts, Perspective, Trace, the goal slider, Lock rule) and no Start rule, Save wording, Start new rule or Stop rule; the view has no Insights section and its title is Rules; the Past rules list; with the wording box empty it shows a faint suggestion; close the modal (Escape) and open Rules again: a different suggestion shows, and it stays the same after locking a rule, choosing a strip button or releasing a lock, and when you switch to another view and back without closing; reload the page: the suggestion is different again; typing hides it and deleting everything brings it back; the 24 suggestions cycle through with no repeat until all have shown; no Built-in rules section is shown; reload and check the rules are still there. |
| Rule lock flow (`19-rules-notes.js`, `05-prompt-card.js`, `06-prompt-lifecycle.js`, `13-render-and-strokes.js`, `css/hud.css`, `css/prompt-card.css`) | the full list is in section 6 of `docs/implementation-plans/ART_TRAINER_RULE_LOCK_FLOW_PLAN.md`: the three rows of the lock card (Prompts, Perspective, Trace) change nothing on the screen until Lock rule; while locked the chips are replaced by `Name · locked by rule` and Stop (button and key) does nothing while Skip works; at the goal the Rule button reads `Rule done · N/N` with a yellow-to-white text fade, or a resting bar's top line glows yellow once; opening Rules or locking again clears it; Release lock shows none. |
| Stroke lock (`19-rules-notes.js`, `22-mini-slider.js`, `practice-preferences.js`, `10-data-settings.js`, `06-prompt-lifecycle.js`, `26-perspective-guides.js`) | the full list is in section 6 of `docs/implementation-plans/ART_TRAINER_RULE_LOCK_ONE_STEP_PLAN.md`: with no rule the Rules view is one Lock a rule card; its strips change the prompt category, perspective mode and Trace at once; Lock rule asks once more and names the choices; the Rule button then reads `0/100` and counts up with each counting stroke; while locked the chips, Trace, Settings Enable tracing and the perspective mode buttons do nothing and the wording is read-only; at the goal the rule moves to Past rules and the goal notice shows (see the rule lock flow row); Release lock keeps the rule in Past rules tagged `Not counted · reset at N/goal`; reload, Export all and Import all keep it, and an old backup with a `lock` loads. |
| Notes box (`21-notes-modal.js`, `practice-preferences.js`, `css/utility-views.css`) | hold the right button still for half a second without moving: the box fades in at the centre with the cursor in it, the brush ring is hidden, and glide does NOT start; type a few lines, left click outside the box (no stroke starts, no panel button fires): the box closes; reload and Settings → Export all: the file's preferences contain an insight with the text; open the box again: it is empty; type, empty it with Backspace, close: nothing is stored; press right or middle outside the box and drag: the box fades out and the canvas pans at once; a quick right or middle click outside only closes the box and does not enter glide, and the browser menu does not open on a right release; a second press then pans or enters glide as usual; Escape closes it; the dim fades in and out with the box; the outline is dashed; the text is Manrope; a note accepts up to 8000 characters (paste a longer text and check it is cut at 8000); the text is large; a right-click outside the box shows no browser menu, and releasing the right button after the hold shows no browser menu; while the box is open the wheel outside it does nothing, and typing Space, E, `[`, `-`, `M` or Ctrl+Z does not change the canvas; holding right while moving the mouse pans and does not open the box, and pausing for a second or more while still holding right still does not open it; the box fades in (no pop); it is full width from the first moment (772px, or the window minus 24px a side at a narrow window) and one line high when empty, grows downward as you type up to the maximum height and then scrolls, and its width never changes (not when typing, not when the list opens or closes); a very long note scrolls inside the box; a quick right click still enters glide; the notes list (the full list is in section 7 of `docs/implementation-plans/ART_TRAINER_NOTES_OVERHAUL_PLAN.md`): the strip with a chevron under the text expands the box downward into a search row and a grid of cards, the top of the box stays still, the list scrolls past 400 px, each card has text, a rule tag, Pin and a one-press delete with an Undo line, and clicking the text edits it; the hold does nothing mid-stroke; with F12 hidden the hold still works; Shortcuts (`M`) lists Write a note. The screen behind it dims to 75% with the word NOTES, in Fascinate capitals, cut out dead centre behind the box, the same centre as the box, showing the inverse of the dimmed picture behind it, faded toward black to the strength `--opacity-dim` sets (light letters over black and over strokes, a little lighter over black); the letters line up exactly with the hole in the dim, with no light or dark fringe at their edges; the page outside the letters is only dimmed, not inverted; no second inverted or dark fringe at the letter edges; the title is centred and a little narrower than the box's maximum width; as you type the box grows over the title and hides it; the title fades in and out with the box; at about 400 px wide the title shrinks and stays inside the screen; with a very short window the title stays centred. |
| Perspective guides (`26-perspective-guides.js`, the section in `index.html`, `css/hud.css`, `view-zoom.js`, `practice-preferences.js`) | Off, 1, 2 and 3 point give a horizon and points with a web of faint lines under the strokes; the guides move with the drawing and the lines do not shimmer while panning; far-off points still show about N lines; each mode keeps its points and they survive a reload; Edit points (`G`) shows handles you can drag, none start a stroke; Randomize changes only the current mode; the counts under the buttons count only strokes that also count in Strokes and survive Export all and Import all; Clear Canvas leaves the guides; Settings → Guides sliders work; the section is the top of the bottom box (see the Bottom box row), one layout at every height; no error in the console (section 7 of `docs/implementation-plans/ART_TRAINER_PERSPECTIVE_SANDBOX_PLAN.md` has the full list). |
| Hotkeys (`js/core/hotkeys.js`, `17-view-controls.js`, `25-hotkeys-settings.js`, Settings → Hotkeys, Shortcuts list) | on a fresh start the defaults all work as before: Space or E and drag pans (hold either), `]` and `[` zoom, `=`, `+`, `-` and the numpad plus and minus zoom, Ctrl+Z clears the canvas (Shift+Ctrl+Z does not), F12 hides the interface, `M` opens Shortcuts. Start a prompt: N skips to the next one, B stops it; with no prompt running N and B do nothing; N does nothing while a drawing stroke is in progress, while a button or slider has keyboard focus, or while the finished prompt is sliding out; holding N skips only once. Settings → Hotkeys has a card with ten rows and two boxes each, the Reset hotkeys row at the bottom, and a faint None in empty boxes. Click a box: it shows Press a key; press `I`: the box shows I, the Settings message says Hotkey saved, `I` now does that action and the old key does not. Press Esc while waiting: nothing changes and Settings stays open (a second Esc closes it). Click another box while waiting: that box starts waiting for its key instead. Click the dark area while waiting: the wait ends with no change. Backspace or Delete while waiting empties the box. Press Shift, Ctrl or Alt alone while waiting: it keeps waiting; Ctrl then K records Ctrl + K. Tab: a message says it cannot be used. Give an action a key another action uses: the other box becomes None and the message names it. Empty both boxes of an action: that action does nothing. Set Pan to two keys of your own and hold either: the canvas pans and stops on release. Reload (Ctrl+F5): the choices are still there; Export all, change a key, Import all: the file's keys come back; an old backup without hotkeys gives the defaults. Reset hotkeys needs a second click and brings every default back; Reset all counters and telemetry leaves the hotkeys alone. The Shortcuts list (`M`, rail) shows the real keys for Clear canvas, Next prompt, Stop prompt, Pan, Zoom in, Zoom out, Hide or show interface and This list, and shows Not set for an emptied action. Typing in the notes box or a text box never triggers a hotkey. At about 400 px wide the Hotkeys card does not overflow (rows may wrap). No error in the console. |
| Hover on Save, Clear and rotation reset | put something white behind each button (for example a big white brush mark) and hover it: the button keeps its dark fill with a faint lighter tint, it does not turn see-through; Save and Clear do not move on hover or when pressed; the icon stays readable; Clear keeps its red tint, icon and border; the rotation reset keeps its dark fill (turn the canvas first). |
| Fonts (`@font-face` and the font variables in `css/base-and-toolbar.css`, files in `fonts/`) | with the woff2 files in `fonts/` under the exact names: body text (rows, buttons, rule line, chips, settings) is Manrope, not Inter; the prompt card title, the stats rail labels and the stats section heads are Passion One in capitals and do not look faked-bold; with a long prompt name the card title ends with an ellipsis and does not overlap; each stats view (History, Settings, Shortcuts, Rules) at full width and about 400 px wide: no title runs off the panel; report any truncation rather than fixing it; the notes title is Fascinate (a different, more decorative face than the other titles). |
| Stylesheets (any `css/` file) | every panel (bottom box, stats views, Settings, Shortcuts, Rules, the notes box, the prompt card) at full width and at a narrow window (for example 400 px wide) and a short window (for example 400 px high); check no horizontal page scroll and no overlap. |
| 3D form detection (form-detector.js) | for Box, Triangular prism, Pyramid, Cylinder and Cone: draw every edge as its own stroke, a bit wobbly, ends not exactly touching: it completes. Draw it in two or three connected strokes (each tracing several edges): it still completes. Draw all of it in one single stroke: it does not complete. Leave out two or more edges: it does not complete. Draw a different form (for example a pyramid for a box): it does not complete. Leave out one edge: it does not complete. Trace on and off. Draw each ellipse of a Cylinder and the base of a Cone so that the line goes a little past where it started, and once or twice round: it still completes. Draw a Pyramid with any one edge missing: it does not complete. Must not complete: a scribble, a grid, a single line, one ellipse, two squares, a wrong form. Draw a box about twice the guide size in freehand: it completes. Trace a form 10 to 16 px off the guide: it completes. Draw lines with a clear bow: they count. Draw each line as two strokes: it completes. A cone whose side lines float beside the ellipse does not complete; a cone V in one stroke ending at the ellipse does. |
| Shortcuts list (`renderShortcutsView`) | the Drawing, Move around and Interface groups match the keys in `17-view-controls.js`, `14-glide-and-pan.js` and `16-input-pointer.js`. |
| Autosave and Save as PNG (`18-autosave-export.js`) | draw, wait 10 seconds, reload: the drawing is back. Save as PNG downloads a file named `art-trainer-<timestamp>.png`. |
| Clear Canvas and Ctrl/Cmd + Z | the canvas is empty; Clear Canvas keeps the lifetime counts; Ctrl/Cmd + Z is ignored while drawing. |

---

## 9. Known limits and loose ends

- **No undo.** Ctrl/Cmd + Z and Clear Canvas both clear the drawing at once.
- **No automated tests.** The owner tests by hand.
- **History has no active time or per-type prompt split before the version that added them.** `activeMs` (a gap between two inputs of a minute or less counts; `recordActivity`, `js/stats/history-stats.js`, fed by a window listener in `js/app/18-autosave-export.js`) and `promptTypes` (completed prompts per day under the twelve tally types) start at 0 on older days and in older backups. `prompts.completed` still includes the older days.
- **The drawing and the active prompt are not in the backup.** Export all excludes them, and Import all never restores them.
- **Recognition covers only triangles, rectangles (stored as `Square`) and circles.**
- **`includeDrawingInBackup` is stored and validated but not read.** Export all uses a fixed `false` (`const includeDrawing = false`, `10-data-settings.js`). The field has no effect yet.
- **`docs/telemetry/backups/README.md` was out of date.** It named a "Settings → Export backup" button and an option to include the drawing and active prompt. It now matches the app: **Export all**, with the drawing and active prompt not included.
- **The Reset row wording** *Keeps the visible drawing, but clears the tracked relationship baseline* describes the relationship reset loosely. The code clears the lifetime relationship totals and the current-canvas relationship registry, and it does not change the drawing (see section 5).
- **Rule counts and resets.** Resetting the Strokes total does not change a rule's stroke count. This is how the code works now; the owner should confirm it is the intended behaviour.
- **The bottom box on short touch screens.** A touch-only screen never recedes, so on a window 679px high or less the full bottom box overlaps the prompt card there.
- **Receding panels need a mouse or pen.** On a screen that has both a mouse and touch, a finger does not open a panel that is at rest. Touch-only screens never recede.
- **Notes appear only in the notes list** (the strip at the bottom of the notes box). They are not shown anywhere else, and the list has a text search and a rule filter, but no date, no archive and no trash. With a very long note in the box the list gets only the room that is left below it (down to nothing); shorten the note, or close and reopen the box.
- **Perspective guide points are not in backups.** They are saved with the view (`art-trainer-view`), like the zoom. The counts and settings are in backups.
- **Stroke lock limits.** Releasing a lock early keeps the rule in Past rules tagged as not counted (the tag is a label: the Strokes total, the perspective counts and the history keep the strokes, and the drawing is not touched). A rule cannot be edited, stopped or replaced while it runs. A save from before rules and the lock became one step loses nothing, but an old open rule that had no lock is moved to Past rules when the record loads (it has no goal). The slider's starting value (100) is only where the control starts.
- **Perspective guide handles outside the window are not shown.** Zoom out or pan to reach a far point, or press Randomize. The 1-point horizon is world-level, so it looks tilted while the canvas is rotated.
- **Unreachable stats code.** The shape Overview, Distribution and Map views and the Relationships view were taken out of the interface (no rail button, nothing that opens them). Their data is still collected and still in backups, the Settings reset rows for it still work, and their render functions (`renderShapeOverviewView`, `renderShapeDistributionView`, `renderShapeMapView`, `renderRelationshipsView` and helpers) and CSS are still in the files, unused. They go when the owner decides what the stats will track and show.
- **History graphs start at zero.** The graphs sum the days that are recorded, so a line starts at 0 on the first recorded day; the lifetime total from before the history existed is not drawn, and since the bottom box no longer shows the Strokes, Distance, Corners and shape totals, those older totals are not shown anywhere (the data is still stored and in backups). Per-type prompt history and active time exist only from the version that added them (`docs/implementation-plans/ART_TRAINER_HISTORY_TRACKER_PLAN.md`), so the Prompts completed Total line can be higher than the sum of the type lines for earlier days.
- **Coverage, the Lines total and the Completed-by-type list are no longer shown anywhere.** The data is still collected and backed up (`coverageSnapshot`, direction runs, the prompt tally). Their code in the stats files (`promptTallyRows`) is unused.

---

## 10. Other documents

- `.agents/AGENTS.md` — the architecture rules (offline-first, classic scripts, no `backdrop-filter`, storage and download rules). Read it before changing code.
- `docs/WORDING_GLOSSARY.md` — the words the UI uses (Line, Corner, Rectangle, Circle, Form (3D), Shape (2D), Rules, Note, Past rules, Insight, and more). Internal keys are never renamed.
- `docs/fundamentals.txt` — a drawing course outline, "ART FUNDAMENTALS: THE ULTIMATE GRIND LIST": golden rules (relax the hand, draw from the shoulder, confident strokes), then Part 1 straight-line exercises (ghosting, horizontal, vertical, diagonal and parallel lines). Later parts cover hatching and pressure. It is the owner's source for what to practise, not app documentation.
- `docs/ideas/` — ideas not yet built. For example `pen_and_touch_support.txt` lists pen support on Windows, pen or touch on a phone or tablet, and touch gestures (two-finger pan and pinch zoom). Nothing in it is implemented unless the code says so.
- `docs/telemetry/` — notes on the telemetry and backups.
- `docs/implementation-plans/` — one markdown plan per task. Each names the files it may change, what to do, what not to do, and how to hand-test it. The directory holds the current plans, including `ART_TRAINER_CSS_SPLIT_PLAN.md`, `ART_TRAINER_RULES_VIEW_SPACING_PLAN.md` and `ART_TRAINER_THOROUGH_OVERVIEW_PLAN.md` (the plan for this document).
- `docs/PROJECT_OVERVIEW.md` — this document.

### Folder map

```text
art-trainer/
├── .agents/AGENTS.md        architecture rules (read before changing code)
├── config.js                display defaults (zoom readout, start with interface hidden), the Randomize odds for the perspective points and the app version
├── css/                     seven stylesheets, loaded in order from index.html
│                            (base-and-toolbar, hud, cursor-and-glide, stats-views,
│                             stats-modal, utility-views, prompt-card)
├── docs/                    this overview, WORDING_GLOSSARY.md, fundamentals.txt,
│                            implementation-plans/, ideas/, telemetry/
├── fonts/                   Manrope and Passion One as woff2 files, plus Fascinate (only the source for the notes title path), loaded by
│                            `@font-face` in css/base-and-toolbar.css; both are under the SIL Open Font License
├── index.html
├── js/
│   ├── app/                 app scripts 01–26, loaded in order (below)
│   ├── core/                storage, stroke store and persistence, viewport/zoom/glide
│   │                        math, backup and transaction, telemetry codecs, spatial index
│   ├── recognition/         shape classifier, recognizer and form-detector workers,
│   │                        corner and direction analysis, shape relationships, form reference
│   ├── practice/            prompt generator, session, matcher, evaluator, adaptive
│   │                        selector, trace reference, practice preferences
│   └── stats/               telemetry stores and derived stats (counts, variation,
│                            history, relationships, prompt stats, form practice)
└── lib/pdollar.js           vendored $P recogniser
```

### `js/app/`

The app script is split into 26 plain scripts. They share one global scope, so their order in `index.html` matters.

- `01-state.js` — top-level state; runs the start-up journal recovery.
- `02-stores.js` — persistence keys and telemetry stores.
- `03-recognition-engine.js` — recognition engine (Worker-backed, main-thread fallback).
- `04-shape-hud.js` — the shape display names (`shapeDisplayName`), the stroke distance format, the stats modal state (`statsDrawerState`) and the coverage snapshot. The old HUD counts are gone.
- `05-prompt-card.js` — prompt card: rendering and controls.
- `06-prompt-lifecycle.js` — prompt attempts: evidence, approximation, completion, skip, stop.
- `07-stats-distributions.js` — stats modal: distribution views.
- `08-stats-views.js` — stats modal: shared helpers and Shapes views.
- `09-history-views.js` — stats modal: the History graphs (`renderHistoryView`, `historyGraphDraw`, the picker; the Relationships view code is no longer reachable).
- `10-data-settings.js` — Settings: resets, Export all / Import all.
- `11-stats-drawer.js` — stats modal view switching (`renderStatsDrawer`, `openShapeStatsDrawer` and the other open functions) and the Shortcuts list.
- `12-stroke-capture.js` — coordinate conversion and stroke capture.
- `13-render-and-strokes.js` — canvas rendering, spatial culling and stroke simplification; the receding panels routine (`updateRecedingPanels`).
- `14-glide-and-pan.js` — glide mode and pan (including pointer lock for glide).
- `15-input-touch.js` — touch input (pan, pinch-zoom, twist; draw delay).
- `16-input-pointer.js` — pointer buttons; ends a drag when its pointer is lost.
- `17-view-controls.js` — zoom readout (and its click to 100% and back), F12 interface toggle, zoom and pan keys, `M` shortcuts key, Ctrl/Cmd+Z.
- `18-autosave-export.js` — autosave, Save as PNG and Clear Canvas.
- `19-rules-notes.js` — the current-rule line on the canvas and the Rules view in the stats modal. It also holds the Lock a rule card and the stroke lock controls (`renderLockRuleCard`, `renderLockedRuleCard`, `syncLockControls`).
- `20-stroke-ripple.js` — the stroke ripple when a prompt is completed: visual rings, identical every time (`playStrokeRipple`, `cancelStrokeRipple`).
- `21-notes-modal.js` — the notes box: holding the right button still opens it, a press outside it closes it, notes are saved as you type (`openNotesBox`, `closeNotesBox`, `saveNote`); the strip, the search row and the grid of note cards under the text (`setNotesList`, `fitNotesList`, `renderNotesList`, `buildNotesCard`, `startNotesRowEdit`, `finishNotesRowEdit`, `deleteNoteWithUndo`, `commitPendingDelete`).
- `22-mini-slider.js` — the mini slider used for Settings sliders (`createMiniSlider`). `createSteppedMiniSlider` adds a step button each side (holding one repeats the step at a fixed rate) and the wheel (the stroke lock goal).
- `23-settings-modal.js` — the Settings modal: open, close, outside press, keys, redraw (`openSettingsModal`, `closeSettingsModal`, `renderSettingsModal`).
- `24-stats-modal.js` — the stats modal: open, close, outside press, keys, the rail (`openStatsModal`, `closeStatsModal`, `renderStatsRail`, `updateStatsRailSelection`).
- `25-hotkeys-settings.js` — the Hotkeys card in Settings and the key recorder (`appendHotkeysCard`, `assignHotkey`, `cancelHotkeyRecording`).
- `26-perspective-guides.js` — the perspective guides: the web of lines, the points, Edit points, Randomize, the panel and the Settings → Guides card (`setPerspectiveMode`, `renderPerspective`, `togglePerspectiveEditing`, `randomizePerspective`, `recordPerspectiveStroke`, `appendGuidesCard`).
