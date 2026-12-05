# Art Trainer: Randomize can put vanishing points inside the view (odds set in config.js)

Written 2026-12-05 by the planner (Sonnet). The implementer (Haiku) applies it and does not commit. Apply it after the Rule lock flow plan and the Graph cursor fix plan (or any time after the Notes overhaul plan: its Finds do not depend on them).

## 1. Why

The Randomize button in the perspective panel keeps the points off screen almost every time. In 2-point and 3-point mode the two horizon points sit at least about 0.9 of a window width apart, so in practice both are outside the window, and the third point is 0.8 to 5 window heights above or below the horizon, so it is outside too. Only 1-point puts its point inside the view. The owner wants points to be able to land inside the view as well, up to the middle of the screen, and wants to tune how often.

The owner's words: keep the current system, just allow points to show up inside the view rather than strictly outside; expose the odds as variables in `config.js`; the planner picks the first numbers.

What changes:

1. Each time Randomize gives new points in 2-point or 3-point mode, each of the two horizon points independently has a chance (default 25%) to be placed inside the window instead of where the current system would put it. In 3-point mode the third point has its own chance (default 25%) to be placed inside the window.
2. The two chances are two numbers in `config.js`, from 0 (nothing is forced inside: exactly the old behaviour, where points are far outside the window except for the odd roll, about 1 in 11, that lands one near the middle anyway) to 1 (every point inside). Missing or invalid values fall back to the defaults; a number outside 0 to 1 is cut to the nearest end.
3. Everything else is as before: 1-point, the first placement of a mode (`placePerspectiveSet`), Edit points, the lines, the counts and the saving.

Why 25% for each. With 25% per horizon point, about half of the 2-point rolls show at least one point inside the window (about 7% show both; measured on a test run), so the old far-away look is still as common as the new one. The third point has the same 25%, so a 3-point roll is a mix too. These are a starting guess: the owner changes them in `config.js`.

How an inside point is placed (all in screen terms, so it holds when the canvas is rotated or zoomed):

- Inside means within the middle 80% of the window in each direction (0.4 of the width or height each side of the centre), so its handle is not cut off by the window edge.
- If any point of the roll is placed inside, the horizon is also drawn inside the window (the same draw the current system uses for the usual case), so an inside horizon point really is on screen. The old 25% "horizon high or low" case is used only when no point of the roll is placed inside.
- Two horizon points that would end up closer than 0.3 of the window width are moved apart to that distance (the second one is moved toward the middle of the window, so it stays inside), so they never sit on top of each other. With both chances at 0 this never happens, so the old behaviour is untouched.
- An inside third point is placed 0.2 to 0.4 of the window height from the horizon, on the side toward the middle of the window, and 0.4 of the window width at most left or right of the centre. It is never on the horizon.

## 2. Version

By hand in `config.js`: raise the minor number by one and set the patch to 0 (a behaviour change), whatever it is when you apply this plan (for example `0.26.1` becomes `0.27.0`). Name the new version in the completion summary. Write the number nowhere else.

## 3. Files that may change

- `js/app/26-perspective-guides.js`
- `config.js`
- `docs/PROJECT_OVERVIEW.md`

## 4. Edits

Apply in order. Every Find must match exactly once. Match the file's line endings (the repo uses CRLF).

### 4.1 Read the two odds `js/app/26-perspective-guides.js`

Find:
```
const PERSPECTIVE_MAX_LATTICE_POWER = 24;
```
Replace with:
```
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
```

### 4.2 Let Randomize place points inside the window `js/app/26-perspective-guides.js`

Find:
```
// New points for a mode. 1-point: inside the view. 2-point: two points on a horizon that is usually inside the view (sometimes high or low),
// the box between them nearer the middle than an end, from fairly close (about a screen apart) to very far (about six screens).
// 3-point: the same pair, and a third point well above or below the horizon.
function randomPerspectiveSet(mode) {
  const f = perspectiveFrame(), c = perspectiveViewCentre();
  const W = window.innerWidth * f.unit, H = window.innerHeight * f.unit;
  const rand = (a, b) => a + Math.random() * (b - a);
  const at = (a, b) => ({ x: c.x + f.ux * a + f.wx * b, y: c.y + f.uy * a + f.wy * b });
  if (mode === 1) return [at(rand(-0.35, 0.35) * W, rand(-0.3, 0.3) * H)];
  let horizon = rand(-0.35, 0.35) * H;
  if (Math.random() < 0.25) horizon = (Math.random() < 0.5 ? -1 : 1) * rand(0.6, 1.4) * H;
  const span = W * Math.exp(rand(Math.log(0.9), Math.log(6)));
  const split = rand(0.3, 0.7);
  const mid = rand(-0.25, 0.25) * W;
  const pair = [at(mid - split * span, horizon), at(mid + (1 - split) * span, horizon)];
  if (mode === 2) return pair;
  const height = H * Math.exp(rand(Math.log(0.8), Math.log(5)));
  return [...pair, at(mid + rand(-0.1, 0.1) * span, horizon + (Math.random() < 0.5 ? -height : height))];
}
```
Replace with:
```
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
```

### 4.3 The two options `config.js`

Find:
```
// Use only `true` or `false` for the settings below. Missing or invalid values fall back to the built-in defaults.
```
Replace with:
```
// Use `true` or `false` for the on/off settings and a plain number for the numeric ones. Missing or invalid values fall back to the built-in defaults.
```

Find:
```
  startUiHidden: false
};
```
Replace with:
```
  startUiHidden: false,
  // Perspective guides, Randomize in 2-point and 3-point mode. The chance (0 to 1) that a point is placed inside the window instead of far outside it.
  // 0 forces nothing inside (the old behaviour: points are far outside the window), 1 puts every point inside. Each of the two horizon points rolls on its own.
  perspectivePairInsideChance: 0.25,
  // The same for the third point in 3-point mode.
  perspectiveThirdInsideChance: 0.25
};
```

### 4.4 Overview, Randomize description `docs/PROJECT_OVERVIEW.md`

Find:
```
**Randomize** gives the current mode new points: a horizon mostly inside the view (sometimes high or low), two points on it spread so the box between them is not extreme, a third well above or below, at a distance from about one to about six screens.
```
Replace with:
```
**Randomize** gives the current mode new points: a horizon mostly inside the view (sometimes high or low), two points on it spread so the box between them is not extreme, a third well above or below, at a distance from about one to about six screens. In 2-point and 3-point mode each horizon point, and the third point, also has a chance to land inside the window instead (within the middle 80%, and the horizon is then inside the window too); the chances are `perspectivePairInsideChance` and `perspectiveThirdInsideChance` in `config.js` (0 to 1, both 0.25 by default, 0 gives the old behaviour; `PERSPECTIVE_INSIDE_CHANCE`, `randomPerspectiveSet`, `js/app/26-perspective-guides.js`).
```

### 4.5 Overview, the options bullet `docs/PROJECT_OVERVIEW.md`

Find:
```
- **`config.js`** sets two defaults: `showZoomIndicator` (the zoom readout, default on) and `startUiHidden` (default off). It also holds `version`
```
Replace with:
```
- **`config.js`** sets four defaults: `showZoomIndicator` (the zoom readout, default on), `startUiHidden` (default off) and two numbers from 0 to 1 for Randomize in the perspective guides, `perspectivePairInsideChance` and `perspectiveThirdInsideChance` (default 0.25 each: the chance that a vanishing point is placed inside the window; a number outside 0 to 1 is cut to the nearest end). It also holds `version`
```

### 4.6 Overview, folder map `docs/PROJECT_OVERVIEW.md`

Find:
```
├── config.js                display defaults (zoom readout, start with interface hidden) and the app version
```
Replace with:
```
├── config.js                display defaults (zoom readout, start with interface hidden), the Randomize odds for the perspective points and the app version
```

### 4.7 Overview, hand-test rows `docs/PROJECT_OVERVIEW.md`

Find:
```
| F12 and `config.js` | press F12 with and without a prompt active; the trace guide stays visible; set `startUiHidden: true` and reload. |
```
Replace with:
```
| F12 and `config.js` | press F12 with and without a prompt active; the trace guide stays visible; set `startUiHidden: true` and reload. |
| Perspective Randomize odds (`26-perspective-guides.js`, `config.js`) | in 2-point mode press Randomize 30 times with Edit points on: most rolls have both points off screen as before, and about half of the rolls show at least one handle inside the window, sometimes both (never on top of each other); an inside point is never cut off by the window edge. In 3-point mode the third handle also lands inside the window now and then, clearly below or above the horizon. Set both numbers to `0` in `config.js` and reload: the old behaviour (a handle is inside only on the odd roll, about 1 in 11); set both to `1`: every roll puts every point inside the window; set one to `abc` or `5`: it falls back to 0.25 or is cut to 1. Rotate and zoom the canvas, then Randomize: the inside points are still inside the window. 1-point mode, the first placement of a mode and dragging a handle are unchanged. |
```

## 5. What not to do

- Do not change `placePerspectiveSet`, the 1-point branch of `randomPerspectiveSet`, `randomizePerspective`, the lines, the counts, the saving, or the Settings → Guides sliders.
- Do not add a setting in the Settings modal for these numbers: they are `config.js` options on purpose, so the owner can tune them by editing the file.
- Do not read the config in `js/app/17-view-controls.js` or change `DISPLAY_CONFIG`.
- Do not write the version number anywhere except `config.js`. Do not commit. Do not add tests.

## 6. Hand-test

After `node --check js/app/26-perspective-guides.js config.js`, open `index.html` by double-click and check:

1. 2-point mode, Edit points (`G`) on, press Randomize about 30 times: most rolls have both points far outside the window as before; about half of the rolls show one handle (X or Y) inside the window, sometimes both, and the two never sit on top of each other. Inside handles are never cut by the window edge.
2. 3-point mode, the same: the Z handle sometimes lands inside the window, always clearly above or below the line of the horizon. The lines (the web) look normal with an inside point.
3. Rotate the canvas and zoom in and out, then Randomize: the inside points are inside the window as seen on screen.
4. 1-point mode, switching a mode on for the first time, dragging a handle and Edit points behave as before.
5. In `config.js` set both numbers to `0` and reload: the old behaviour (a handle is inside only on the odd roll). Set both to `1`: every roll puts every point inside the window. Set one to `'abc'`: it behaves as 0.25. Set one to `5`: it behaves as 1. Put them back to `0.25` (or your own numbers).
6. No error in the console.
