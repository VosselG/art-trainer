/* Mini slider: a small horizontal copy of the brush panel slider. The fill grows from the left with the value and the
   number sits in the middle, turning black where the fill is behind it. Press or drag to set the value.
   Keys: arrows, PageUp/PageDown, Home/End. No wheel handling, so a scrolling panel keeps scrolling, unless the option wheel is true (only the stepped slider below sets it).
   createMiniSlider({ label, min, max, step, value, format, disabled, onInput, dataKey }) returns the element.
   format(n) gives the text shown (for example n => n + ' px'). onInput(n) is called on every change by the user. */
function createMiniSlider(options) {
  const o = options || {};
  const min = Number(o.min), max = Number(o.max), step = Number(o.step) > 0 ? Number(o.step) : 1;
  const format = typeof o.format === 'function' ? o.format : (n) => String(n);
  const decimals = (String(step).split('.')[1] || '').length;
  const span = max - min;
  let value = Math.min(max, Math.max(min, Number(o.value)));
  const root = document.createElement('div');
  root.className = 'mini-slider';
  root.setAttribute('role', 'slider');
  root.setAttribute('aria-label', o.label || '');
  root.setAttribute('aria-valuemin', String(min));
  root.setAttribute('aria-valuemax', String(max));
  if (o.dataKey) root.setAttribute('data-trace-setting', o.dataKey);
  const fill = document.createElement('div');
  fill.className = 'mini-slider-fill';
  const text = document.createElement('div');
  text.className = 'mini-slider-text';
  const textInverted = document.createElement('div');
  textInverted.className = 'mini-slider-text mini-slider-text-inverted';
  textInverted.setAttribute('aria-hidden', 'true');
  root.appendChild(fill);
  root.appendChild(text);
  root.appendChild(textInverted);
  function setDisabled(isDisabled) {
    root.classList.toggle('is-disabled', isDisabled);
    if (isDisabled) {
      root.setAttribute('aria-disabled', 'true');
      root.removeAttribute('tabindex');
      root.classList.remove('is-dragging');
    } else {
      root.removeAttribute('aria-disabled');
      root.tabIndex = 0;
    }
  }
  setDisabled(!!o.disabled);

  function snap(n) {
    const stepped = min + Math.round((n - min) / step) * step;
    return Math.min(max, Math.max(min, Number(stepped.toFixed(decimals))));
  }
  function paint() {
    const fraction = span > 0 ? (value - min) / span : 0;
    root.style.setProperty('--slider-fill', (fraction * 100) + '%');
    const label = format(value);
    text.textContent = label;
    textInverted.textContent = label;
    root.setAttribute('aria-valuenow', String(value));
    root.setAttribute('aria-valuetext', label);
  }
  function setValue(n, notify) {
    const next = snap(n);
    if (next === value) return;
    value = next;
    paint();
    if (notify && typeof o.onInput === 'function') o.onInput(value);
  }
  function setFromPointer(e) {
    const rect = root.getBoundingClientRect();
    if (!(rect.width > 0)) return;
    const fraction = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    setValue(min + fraction * span, true);
  }
  paint();

  // Outside code (syncTracePreferenceControls in 05-prompt-card.js) sets the value and the disabled state without calling onInput.
  root.miniSlider = {
    set(n, isDisabled) {
      // While the user is dragging, the pointer is the truth: a late echo of an older value must not make the fill jump back.
      if (!root.classList.contains('is-dragging')) {
        value = snap(Math.min(max, Math.max(min, Number(n))));
        paint();
      }
      setDisabled(!!isDisabled);
    },
    // One step up (direction 1) or down (-1), as if by the arrow keys. Calls onInput. Used by the step buttons and the wheel.
    nudge(direction) {
      if (root.classList.contains('is-disabled')) return;
      setValue(value + (direction < 0 ? -step : step), true);
    }
  };

  root.addEventListener('pointerdown', (e) => {
    if (root.classList.contains('is-disabled')) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    root.focus({ preventScroll: true });
    try { root.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ }
    root.classList.add('is-dragging');
    setFromPointer(e);
  });
  root.addEventListener('pointermove', (e) => {
    if (root.classList.contains('is-dragging')) setFromPointer(e);
  });
  const endDrag = (e) => {
    if (!root.classList.contains('is-dragging')) return;
    root.classList.remove('is-dragging');
    try { root.releasePointerCapture(e.pointerId); } catch (err) { /* already released */ }
    root.blur();
  };
  root.addEventListener('pointerup', endDrag);
  root.addEventListener('pointercancel', endDrag);
  root.addEventListener('keydown', (e) => {
    if (root.classList.contains('is-disabled')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    let next = null;
    const page = Math.max(step, span / 10);
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = value - step;
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = value + step;
    else if (e.key === 'PageDown') next = value - page;
    else if (e.key === 'PageUp') next = value + page;
    else if (e.key === 'Home') next = min;
    else if (e.key === 'End') next = max;
    if (next === null) return;
    e.preventDefault();
    e.stopPropagation();
    setValue(next, true);
  });
  if (o.wheel) {
    // The wheel steps the value while the pointer is over the slider (one step a notch). The panel does not scroll there.
    root.addEventListener('wheel', (e) => {
      if (root.classList.contains('is-disabled') || !e.deltaY) return;
      e.preventDefault();
      e.stopPropagation();
      root.miniSlider.nudge(e.deltaY < 0 ? 1 : -1);
    }, { passive: false });
  }
  return root;
}

// Holding a step button: one step at once, then after SLIDER_HOLD_DELAY_MS a step every SLIDER_HOLD_INTERVAL_MS, at a fixed rate (it never speeds up).
const SLIDER_HOLD_DELAY_MS = 350;
const SLIDER_HOLD_INTERVAL_MS = 40;

// A mini slider with a step button on each side (left: one step less, right: one step more) and the wheel over the slider stepping it too.
// Holding a step button repeats the step (see above). Takes the options of createMiniSlider. Returns a wrapper (.mini-stepper); its .miniSlider is the slider's own (set, nudge).
function createSteppedMiniSlider(options) {
  const slider = createMiniSlider(Object.assign({}, options, { wheel: true }));
  const wrap = document.createElement('div');
  wrap.className = 'mini-stepper';
  const makeStep = (direction, label) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `mini-step ${direction < 0 ? 'mini-step-down' : 'mini-step-up'}`;
    button.title = label;
    button.setAttribute('aria-label', label);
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
  };
  wrap.appendChild(makeStep(-1, 'One less'));
  wrap.appendChild(slider);
  wrap.appendChild(makeStep(1, 'One more'));
  wrap.miniSlider = slider.miniSlider;
  return wrap;
}
