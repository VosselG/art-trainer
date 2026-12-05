# Art Trainer: slider hold-to-repeat plan (the step buttons repeat while held)

Written 2026-12-04 by the planner (Sonnet). The implementer (Haiku) applies it and does not commit.

## 1. Why

The stepped mini slider (today only the stroke lock goal in the Rules view, `createSteppedMiniSlider`) has a step button on each side. Moving it a long way means tapping a button many times. The owner wants to hold the button instead.

Behaviour:

- A press on a step button steps once at once (a single click is still one step).
- If the button is still held after 350ms, it steps again every 40ms (25 steps a second) until released. The rate is fixed: it never speeds up.
- It stops on release, when the press is cancelled, when the pointer leaves the button, when the button loses focus, when the slider becomes disabled, and if the button is removed from the page (the Rules view redraws).
- Only the primary mouse button, a pen or a finger starts it.
- The keyboard is unchanged. Enter or Space on a focused step button still steps once per press (and the operating system's own key repeat applies while held). The arrow keys on the slider itself already repeat at the system key-repeat rate because the key handler does not ignore repeated key events; that is left as it is.
- The wheel and the plain mini slider (Settings) are unchanged.

## 2. Version

By hand in `config.js`: raise the minor number by one and set the patch to 0 (a behaviour change), whatever it is when you apply this plan (for example `0.20.0` becomes `0.21.0`; if the Trace at rest plan was applied first it becomes `0.22.0`). Name the new version in the completion summary. Write the number nowhere else.

## 3. Files that may change

- `js/app/22-mini-slider.js`
- `docs/DESIGN_LANGUAGE.md`
- `docs/PROJECT_OVERVIEW.md`
- `config.js` (by hand, section 2)

## 4. Edits

Apply in order. Every Find must match exactly once.

### 4.1 The step buttons `js/app/22-mini-slider.js`

Find:
```
// A mini slider with a step button on each side (left: one step less, right: one step more) and the wheel over the slider stepping it too.
// Takes the options of createMiniSlider. Returns a wrapper (.mini-stepper); its .miniSlider is the slider's own (set, nudge).
function createSteppedMiniSlider(options) {
```
Replace with:
```
// Holding a step button: one step at once, then after SLIDER_HOLD_DELAY_MS a step every SLIDER_HOLD_INTERVAL_MS, at a fixed rate (it never speeds up).
const SLIDER_HOLD_DELAY_MS = 350;
const SLIDER_HOLD_INTERVAL_MS = 40;

// A mini slider with a step button on each side (left: one step less, right: one step more) and the wheel over the slider stepping it too.
// Holding a step button repeats the step (see above). Takes the options of createMiniSlider. Returns a wrapper (.mini-stepper); its .miniSlider is the slider's own (set, nudge).
function createSteppedMiniSlider(options) {
```

### 4.2 The press, release and click handlers `js/app/22-mini-slider.js`

Find:
```
    button.addEventListener('click', () => slider.miniSlider.nudge(direction));
    return button;
```
Replace with:
```
    let holdDelay = null, holdRepeat = null;
    const stopHold = () => {
      if (holdDelay !== null) { clearTimeout(holdDelay); holdDelay = null; }
      if (holdRepeat !== null) { clearInterval(holdRepeat); holdRepeat = null; }
    };
    // One step. Ends the hold when the button has left the page (the view redrew) or the slider has been disabled.
    const stepOnce = () => {
      if (!button.isConnected || slider.classList.contains('is-disabled')) { stopHold(); return; }
      slider.miniSlider.nudge(direction);
    };
    button.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      stopHold();
      stepOnce();
      holdDelay = setTimeout(() => {
        holdDelay = null;
        holdRepeat = setInterval(stepOnce, SLIDER_HOLD_INTERVAL_MS);
      }, SLIDER_HOLD_DELAY_MS);
    });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave', 'blur']) button.addEventListener(type, stopHold);
    // A pointer press already stepped in pointerdown; only a keyboard activation (Enter or Space, detail 0) steps here.
    button.addEventListener('click', (e) => { if (e.detail === 0) stepOnce(); });
    return button;
```

### 4.3 The design language `docs/DESIGN_LANGUAGE.md`

Find:
```
Left lowers by one step, right raises by one.
```
Replace with:
```
Left lowers by one step, right raises by one. Holding a step button steps once at once, then repeats every 40ms after 350ms, at a fixed rate that never speeds up (`SLIDER_HOLD_DELAY_MS`, `SLIDER_HOLD_INTERVAL_MS` in `js/app/22-mini-slider.js`); it stops on release, when the pointer leaves the button or the button loses focus.
```

### 4.4 The overview, script list `docs/PROJECT_OVERVIEW.md`

Find:
```
`createSteppedMiniSlider` adds a step button each side and the wheel (the stroke lock goal).
```
Replace with:
```
`createSteppedMiniSlider` adds a step button each side (holding one repeats the step at a fixed rate) and the wheel (the stroke lock goal).
```

### 4.5 The overview, stroke lock `docs/PROJECT_OVERVIEW.md`

Find:
```
a step button on each side, the wheel over it steps too;
```
Replace with:
```
a step button on each side (hold one to repeat), the wheel over it steps too;
```

### 4.6 The version `config.js`

Raise the minor number of `version` by one and set the patch to 0, as in section 2.

## 5. What not to do

- Do not change `createMiniSlider`, its keyboard handler, its wheel handling or any Settings slider.
- Do not add acceleration, a second rate, or a new colour, radius or duration.
- Do not change `css/utility-views.css`: the step buttons look the same.
- Do not write the version number in any document.

## 6. Hand-test

1. Click the Rule button on the command bar (it opens the Rules view). With an open rule and no lock running (start a rule first if there is none), the Lock this rule for slider shows with a step button on each side.
2. Click the right button once: the goal goes up by exactly 1. Click the left button once: down by exactly 1. A quick click never steps twice.
3. Press and hold the right button: it steps once, pauses a moment, then climbs steadily at a constant speed (about 25 a second) and stops at 2000. Release: it stops at once. Hold the left button: same, down to 1.
4. Hold the right button, then slide the pointer off the button while still pressed: the climb stops. Move back on: it does not restart until you press again.
5. Hold the button and press Alt+Tab (or click another window): the climb stops.
6. Press the middle or right mouse button on a step button: nothing happens.
7. Tab to a step button and press Enter or Space: one step per press. The arrow keys on the slider still step, and holding one repeats at the system rate.
8. With the slider at the goal shown, press Lock rule: the confirm text shows the current goal. The wheel over the slider still steps one a notch.
9. Settings sliders (Guide opacity and the others) behave exactly as before. No error in the console.
