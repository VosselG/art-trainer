// --- Perspective guides: a horizon and 1, 2 or 3 vanishing points (VPs), drawn as a web of faint lines under the strokes ---
// A sandbox for practising perspective. The guides never snap, never score and never change with practice.
// - perspectiveState.mode is 0 (off) to 3. Each mode keeps its own points (sets[1], sets[2], sets[3]), in world space, so the guides
//   pan, zoom and rotate with the drawing. They are saved with the view (art-trainer-view, see saveViewNow in 01-state.js and js/core/view-zoom.js).
// - The guides are drawn on #perspective-guide-layer, under the strokes, and redrawn in a frame after any camera change.
// - Edit points shows a round handle on each point that is inside the window; dragging a handle moves the point.
// - The per-mode stroke counts are in the preferences record (practicePreferences.getPerspective), and the line counts and strength are
//   set in Settings -> Guides (appendGuidesCard, called by renderSettingsView in 10-data-settings.js).
// The panel is the top section of the bottom box (#shape-hud, index.html). The element (perspectivePanel) is looked up in js/app/13-render-and-strokes.js, which also decides when the whole box rests.

const PERSPECTIVE_STROKE_KEYS = ['off', 'one', 'two', 'three'];
const PERSPECTIVE_AXES = ['x', 'y', 'z'];
const PERSPECTIVE_MAX_COORD = 1e9;
const PERSPECTIVE_MAX_LATTICE_POWER = 24;
// The chances that Randomize puts a point inside the window (2 and 3 points). They are set in config.js (window.ArtTrainerConfig);
// a missing or invalid value falls back to the number below, and a number outside 0 to 1 is cut to the nearest end.
const PERSPECTIVE_INSIDE_CHANCE = (() => {
  const user = window.ArtTrainerConfig || {};
  const chance = (value, fallback) => (typeof value === 'number' && isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback);
  return {
    pair: chance(user.perspectivePairInsideChance, 0.25),
    third: chance(user.perspectiveThirdInsideChance, 0.25)
  };
})();

const perspectiveGuideCanvas = document.getElementById('perspective-guide-layer');
const perspectiveHandleLayer = document.getElementById('perspective-handle-layer');
const perspectiveGuideCtx = perspectiveGuideCanvas ? perspectiveGuideCanvas.getContext('2d') : null;
const perspectiveGuideColor = (getComputedStyle(document.documentElement).getPropertyValue('--text-color') || '').trim() || '#ffffff';
const perspectiveHandles = [];
let perspectiveRedrawFrame = null;

const perspectiveState = (() => {
  const saved = typeof ViewZoom !== 'undefined' ? ViewZoom.cleanPerspective(savedView.perspective) : { mode: 0, sets: {} };
  return { mode: saved.mode, sets: saved.sets, editing: false };
})();

// A copy of the mode and the points, for saveViewNow.
function getPerspectiveState() {
  const sets = {};
  for (const n of [1, 2, 3]) {
    if (perspectiveState.sets[n]) sets[n] = perspectiveState.sets[n].map(p => ({ x: p.x, y: p.y }));
  }
  return { mode: perspectiveState.mode, sets };
}

function currentPerspectivePoints() {
  return perspectiveState.mode ? perspectiveState.sets[perspectiveState.mode] || null : null;
}

// screen = camera + scale * R(angle) * world
function perspectiveWorldToScreen(p) {
  const c = Math.cos(cameraAngle), s = Math.sin(cameraAngle);
  return { x: cameraX + scale * (p.x * c - p.y * s), y: cameraY + scale * (p.x * s + p.y * c) };
}

// Screen-right and screen-down as unit vectors in world space, and the size of a screen pixel in world units.
function perspectiveFrame() {
  const c = Math.cos(cameraAngle), s = Math.sin(cameraAngle);
  return { ux: c, uy: -s, wx: s, wy: c, unit: 1 / scale };
}

// --- Placing and randomizing the points ---

function perspectiveViewCentre() {
  return toWorld(window.innerWidth / 2, window.innerHeight / 2);
}

// The first placement of a mode: around the middle of the view, about 0.9 of a screen-width out.
function placePerspectiveSet(mode) {
  const f = perspectiveFrame(), c = perspectiveViewCentre();
  const d = Math.max(window.innerWidth, 400) * f.unit;
  const at = (a, b) => ({ x: c.x + f.ux * a + f.wx * b, y: c.y + f.uy * a + f.wy * b });
  if (mode === 1) return [at(0, 0)];
  if (mode === 2) return [at(-0.9 * d, 0), at(0.9 * d, 0)];
  const two = perspectiveState.sets[2];
  if (two) {
    const mid = { x: (two[0].x + two[1].x) / 2, y: (two[0].y + two[1].y) / 2 };
    return [{ x: two[0].x, y: two[0].y }, { x: two[1].x, y: two[1].y }, { x: mid.x + f.wx * 0.8 * d, y: mid.y + f.wy * 0.8 * d }];
  }
  return [at(-0.9 * d, 0), at(0.9 * d, 0), at(0, 0.8 * d)];
}

// New points for a mode. 1-point: inside the view. 2-point: two points on a horizon that is usually inside the view (sometimes high or low),
// the box between them nearer the middle than an end, from fairly close (about a screen apart) to very far (about six screens).
// 3-point: the same pair, and a third point well above or below the horizon.
// Each horizon point, and the third point, also has a chance (PERSPECTIVE_INSIDE_CHANCE, set in config.js) to be placed inside the window
// (within 0.4 of the width or height each side of the centre) instead. When any point is placed inside, the horizon is drawn inside the window too.
function randomPerspectiveSet(mode) {
  const f = perspectiveFrame(), c = perspectiveViewCentre();
  const W = window.innerWidth * f.unit, H = window.innerHeight * f.unit;
  const rand = (a, b) => a + Math.random() * (b - a);
  const at = (a, b) => ({ x: c.x + f.ux * a + f.wx * b, y: c.y + f.uy * a + f.wy * b });
  if (mode === 1) return [at(rand(-0.35, 0.35) * W, rand(-0.3, 0.3) * H)];
  const pullA = Math.random() < PERSPECTIVE_INSIDE_CHANCE.pair;
  const pullB = Math.random() < PERSPECTIVE_INSIDE_CHANCE.pair;
  const pullThird = mode === 3 && Math.random() < PERSPECTIVE_INSIDE_CHANCE.third;
  let horizon = rand(-0.35, 0.35) * H;
  if (!(pullA || pullB || pullThird) && Math.random() < 0.25) horizon = (Math.random() < 0.5 ? -1 : 1) * rand(0.6, 1.4) * H;
  const span = W * Math.exp(rand(Math.log(0.9), Math.log(6)));
  const split = rand(0.3, 0.7);
  const mid = rand(-0.25, 0.25) * W;
  let xa = mid - split * span, xb = mid + (1 - split) * span;
  if (pullA) xa = rand(-0.4, 0.4) * W;
  if (pullB) xb = rand(-0.4, 0.4) * W;
  if (Math.abs(xb - xa) < 0.3 * W) xb = xa + (xa > 0 ? -1 : 1) * 0.3 * W;
  const pair = [at(xa, horizon), at(xb, horizon)];
  if (mode === 2) return pair;
  if (pullThird) return [...pair, at(rand(-0.4, 0.4) * W, horizon + (horizon > 0 ? -1 : 1) * rand(0.2, 0.4) * H)];
  const height = H * Math.exp(rand(Math.log(0.8), Math.log(5)));
  return [...pair, at(mid + rand(-0.1, 0.1) * span, horizon + (Math.random() < 0.5 ? -height : height))];
}

// --- The web of lines ---

// The world angle each VP's lattice is anchored at. 1-point: level. 2 and 3 points: along the horizon (through the first two points).
// The third point: toward the middle of the horizon.
function perspectiveBaseAngles(points) {
  if (points.length === 1) return [0];
  const a = Math.atan2(points[1].y - points[0].y, points[1].x - points[0].x);
  if (points.length === 2) return [a, a];
  const mid = { x: (points[0].x + points[1].x) / 2, y: (points[0].y + points[1].y) / 2 };
  return [a, a, Math.atan2(mid.y - points[2].y, mid.x - points[2].x)];
}

// One line, clipped to the window. From the point out (full = false) or the whole line (full = true).
function addPerspectiveLine(path, x0, y0, theta, full, w, h) {
  const dx = Math.cos(theta), dy = Math.sin(theta);
  let t0 = full ? -Infinity : 0, t1 = Infinity;
  if (Math.abs(dx) < 1e-12) {
    if (x0 < 0 || x0 > w) return;
  } else {
    let a = -x0 / dx, b = (w - x0) / dx;
    if (a > b) { const t = a; a = b; b = t; }
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
  }
  if (Math.abs(dy) < 1e-12) {
    if (y0 < 0 || y0 > h) return;
  } else {
    let a = -y0 / dy, b = (h - y0) / dy;
    if (a > b) { const t = a; a = b; b = t; }
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
  }
  if (!(t1 > t0) || !Number.isFinite(t0) || !Number.isFinite(t1)) return;
  path.moveTo(x0 + dx * t0, y0 + dy * t0);
  path.lineTo(x0 + dx * t1, y0 + dy * t1);
}

// The lines of one VP. They sit on a lattice fixed to the world: step = PI / 2^m, anchored at base (a screen angle), so they never swim while the
// view moves. m is the smallest power for which at least `count` of them cross the window, so there are between count and 2 * count visible.
// Line number k = 0 (and every 2^m-th after it) is the strong one: the horizon, or the line to the middle of it.
function addPerspectiveWeb(soft, strong, vp, base, count, w, h) {
  const inside = vp.x >= 0 && vp.x <= w && vp.y >= 0 && vp.y <= h;
  let lo = 0, hi = 0, omega = Math.PI;
  if (!inside) {
    const centre = Math.atan2(h / 2 - vp.y, w / 2 - vp.x);
    lo = Infinity; hi = -Infinity;
    for (const [px, py] of [[0, 0], [w, 0], [w, h], [0, h]]) {
      let d = Math.atan2(py - vp.y, px - vp.x) - centre;
      d -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
      lo = Math.min(lo, d); hi = Math.max(hi, d);
    }
    omega = hi - lo;
    lo += centre; hi += centre;
  }
  const power = Math.min(PERSPECTIVE_MAX_LATTICE_POWER, Math.max(0, Math.ceil(Math.log2(Math.PI * count / Math.max(omega, 1e-9)))));
  const period = Math.pow(2, power);
  const step = Math.PI / period;
  if (inside) {
    for (let k = 0; k < period; k++) addPerspectiveLine(k === 0 ? strong : soft, vp.x, vp.y, base + k * step, true, w, h);
    return;
  }
  const kMin = Math.ceil((lo - base) / step);
  const kMax = Math.min(Math.floor((hi - base) / step), kMin + 4 * count + 16);
  for (let k = kMin; k <= kMax; k++) {
    const isStrong = ((k % period) + period) % period === 0;
    addPerspectiveLine(isStrong ? strong : soft, vp.x, vp.y, base + k * step, false, w, h);
  }
}

function drawPerspectiveGuides(ctx, points, w, h) {
  const prefs = practicePreferences ? practicePreferences.getPerspective() : PracticePreferences.DEFAULTS.perspective;
  const strength = prefs.strength / 100;
  const bases = perspectiveBaseAngles(points);
  const soft = new Path2D(), strong = new Path2D();
  for (let i = 0; i < points.length; i++) {
    addPerspectiveWeb(soft, strong, perspectiveWorldToScreen(points[i]), bases[i] + cameraAngle, prefs.lines[PERSPECTIVE_AXES[i]], w, h);
  }
  ctx.lineWidth = 1;
  ctx.strokeStyle = perspectiveGuideColor;
  ctx.globalAlpha = strength;
  ctx.stroke(soft);
  ctx.globalAlpha = Math.min(1, strength * 2);
  ctx.stroke(strong);
  ctx.globalAlpha = 1;
}

// --- Drawing and the handles ---

function schedulePerspectiveRedraw() {
  if (perspectiveRedrawFrame !== null) return;
  perspectiveRedrawFrame = requestAnimationFrame(() => {
    perspectiveRedrawFrame = null;
    renderPerspective();
  });
}

function renderPerspective() {
  if (!perspectiveGuideCanvas || !perspectiveGuideCtx) return;
  const points = currentPerspectivePoints();
  perspectiveGuideCanvas.hidden = !points;
  if (perspectiveHandleLayer) perspectiveHandleLayer.hidden = !(points && perspectiveState.editing);
  if (!points) return;
  const w = window.innerWidth, h = window.innerHeight;
  const dpr = window.devicePixelRatio || 1;
  const bw = Math.max(1, Math.round(w * dpr)), bh = Math.max(1, Math.round(h * dpr));
  if (perspectiveGuideCanvas.width !== bw || perspectiveGuideCanvas.height !== bh) {
    perspectiveGuideCanvas.width = bw;
    perspectiveGuideCanvas.height = bh;
  }
  perspectiveGuideCtx.setTransform(bw / w, 0, 0, bh / h, 0, 0);
  perspectiveGuideCtx.clearRect(0, 0, w, h);
  drawPerspectiveGuides(perspectiveGuideCtx, points, w, h);
  positionPerspectiveHandles(points, w, h);
}

function perspectiveHandleFor(index) {
  if (perspectiveHandles[index]) return perspectiveHandles[index];
  const el = document.createElement('div');
  el.className = 'perspective-handle';
  el.textContent = PERSPECTIVE_AXES[index].toUpperCase();
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  attachPerspectiveHandleDrag(el, index);
  perspectiveHandleLayer.appendChild(el);
  perspectiveHandles[index] = el;
  return el;
}

// A handle shows only while Edit points is on and its point is inside the window (zoom out or pan to reach the others).
function positionPerspectiveHandles(points, w, h) {
  if (!perspectiveHandleLayer) return;
  for (let i = 0; i < 3; i++) {
    const show = perspectiveState.editing && i < points.length;
    const s = show ? perspectiveWorldToScreen(points[i]) : null;
    const visible = !!s && s.x >= -14 && s.x <= w + 14 && s.y >= -14 && s.y <= h + 14;
    if (!visible) {
      if (perspectiveHandles[i]) perspectiveHandles[i].hidden = true;
      continue;
    }
    const el = perspectiveHandleFor(i);
    el.hidden = false;
    el.style.transform = `translate(${s.x}px, ${s.y}px)`;
  }
}

function attachPerspectiveHandleDrag(el, index) {
  let dragging = false;
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !perspectiveState.editing) return;
    if (dataOperationInProgress || isDrawing || isPanning) return;
    e.preventDefault();
    dragging = true;
    el.classList.add('is-dragging');
    try { el.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ }
  });
  el.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const points = currentPerspectivePoints();
    if (!points || !points[index]) return;
    const next = toWorld(e.clientX, e.clientY);
    if (!(Math.abs(next.x) <= PERSPECTIVE_MAX_COORD && Math.abs(next.y) <= PERSPECTIVE_MAX_COORD)) return;
    points[index].x = next.x;
    points[index].y = next.y;
    renderPerspective();
  });
  const end = (e) => {
    if (!dragging) return;
    dragging = false;
    el.classList.remove('is-dragging');
    try { el.releasePointerCapture(e.pointerId); } catch (err) { /* already released */ }
    saveViewNow();
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}

// --- Changing the mode ---

function afterPerspectiveChange() {
  saveViewNow();
  updatePerspectivePanel();
  renderPerspective();
}

// mode 0 hides the guides and keeps every point. A mode that has no points yet gets them placed around the middle of the view.
function setPerspectiveMode(mode) {
  if (!Number.isInteger(mode) || mode < 0 || mode > 3 || dataOperationInProgress) return false;
  if (practicePreferences && practicePreferences.getLock()) return false; // the stroke lock freezes the mode
  if (mode > 0 && !perspectiveState.sets[mode]) perspectiveState.sets[mode] = placePerspectiveSet(mode);
  perspectiveState.mode = mode;
  if (mode === 0) perspectiveState.editing = false;
  afterPerspectiveChange();
  return true;
}

function setPerspectiveEditing(on) {
  const next = !!on && perspectiveState.mode !== 0;
  if (perspectiveState.editing === next) return false;
  perspectiveState.editing = next;
  updatePerspectivePanel();
  renderPerspective();
  return true;
}

// Returns true when a mode is on (so the key press is used up), false when there is nothing to edit.
function togglePerspectiveEditing() {
  if (perspectiveState.mode === 0) return false;
  setPerspectiveEditing(!perspectiveState.editing);
  return true;
}

// New points for the current mode only. The other modes keep theirs.
function randomizePerspective() {
  const mode = perspectiveState.mode;
  if (!mode || dataOperationInProgress || isDrawing || isPanning) return false;
  perspectiveState.sets[mode] = randomPerspectiveSet(mode);
  afterPerspectiveChange();
  return true;
}

// Called by finishStroke for a stroke that also counts in the Strokes total.
function recordPerspectiveStroke() {
  if (practicePreferences && practicePreferences.addPerspectiveStroke(perspectiveState.mode)) updatePerspectivePanel();
}

// --- The panel ---

function updatePerspectivePanel() {
  if (!perspectivePanel) return;
  const prefs = practicePreferences ? practicePreferences.getPerspective() : PracticePreferences.DEFAULTS.perspective;
  const keys = currentHotkeys().editPerspective || [];
  const keyText = keys[0] ? ` (${Hotkeys.label(keys[0])})` : '';
  for (const button of perspectivePanel.querySelectorAll('.perspective-mode-button')) {
    const mode = Number(button.dataset.mode);
    const count = prefs.strokes[PERSPECTIVE_STROKE_KEYS[mode]];
    const name = mode === 0 ? 'Guides off' : `${mode}-point perspective`;
    button.setAttribute('aria-pressed', String(mode === perspectiveState.mode));
    button.classList.toggle('is-locked', !!(practicePreferences && practicePreferences.getLock()));
    button.querySelector('.perspective-mode-count').textContent = String(count);
    button.title = `${name}: ${count} ${count === 1 ? 'stroke' : 'strokes'}`;
    button.setAttribute('aria-label', button.title);
  }
  const edit = document.getElementById('perspective-edit');
  const randomize = document.getElementById('perspective-randomize');
  if (edit) {
    edit.disabled = perspectiveState.mode === 0;
    edit.setAttribute('aria-pressed', String(perspectiveState.editing));
    edit.title = `Edit points${keyText}`;
    edit.setAttribute('aria-label', edit.title);
  }
  if (randomize) {
    randomize.disabled = perspectiveState.mode === 0;
    randomize.title = 'Randomize points';
    randomize.setAttribute('aria-label', randomize.title);
  }
}

if (perspectivePanel) {
  perspectivePanel.addEventListener('click', (e) => {
    const button = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!button || button.disabled) return;
    if (button.classList.contains('perspective-mode-button')) setPerspectiveMode(Number(button.dataset.mode));
    else if (button.id === 'perspective-edit') togglePerspectiveEditing();
    else if (button.id === 'perspective-randomize') randomizePerspective();
  });
  // The tooltips name the key, which can be changed in Settings -> Hotkeys.
  perspectivePanel.addEventListener('pointerenter', updatePerspectivePanel);
}

// --- Settings -> Guides ---

// Called by renderSettingsView (10-data-settings.js) after the Brush card.
function appendGuidesCard(container) {
  const section = createStatsSection('Guides', 'Perspective, visual only');
  const prefs = practicePreferences ? practicePreferences.getPerspective() : PracticePreferences.DEFAULTS.perspective;
  section.appendChild(createStatsElement('div', 'settings-reset-description',
      'About this many lines show from each point; up to twice as many show as you zoom and pan. The strength is fixed: it never changes with practice.'));
  PERSPECTIVE_AXES.forEach((axis) => {
    const label = `${axis.toUpperCase()} point lines`;
    const row = createStatsElement('div', 'settings-slider-row');
    row.appendChild(createStatsElement('span', 'settings-slider-label', label));
    row.appendChild(createMiniSlider({
      label,
      min: PracticePreferences.MIN_PERSPECTIVE_LINES, max: PracticePreferences.MAX_PERSPECTIVE_LINES, step: 1,
      value: prefs.lines[axis],
      format: (n) => String(n),
      onInput: (n) => { if (practicePreferences) practicePreferences.setPerspectiveLines(axis, n); schedulePerspectiveRedraw(); }
    }));
    section.appendChild(row);
  });
  const strengthRow = createStatsElement('div', 'settings-slider-row');
  strengthRow.appendChild(createStatsElement('span', 'settings-slider-label', 'Guide strength'));
  strengthRow.appendChild(createMiniSlider({
    label: 'Guide strength',
    min: PracticePreferences.MIN_PERSPECTIVE_STRENGTH, max: PracticePreferences.MAX_PERSPECTIVE_STRENGTH, step: 1,
    value: prefs.strength,
    format: (n) => `${n}%`,
    onInput: (n) => { if (practicePreferences) practicePreferences.setPerspectiveStrength(n); schedulePerspectiveRedraw(); }
  }));
  section.appendChild(strengthRow);
  container.appendChild(section);
}

updatePerspectivePanel();
renderPerspective();
