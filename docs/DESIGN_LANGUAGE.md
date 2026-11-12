# Art Trainer — Design language

## 1. How to use this file

New UI and animation must follow this file. If a value here and the CSS disagree, tell the user.

## 2. Colours

Defined on `:root` in `css/base-and-toolbar.css`.

| Variable | Value | Use |
|---|---|---|
| `--bg-color` | `#000000` | canvas background |
| `--text-color` | `#ffffff` | text |
| `--panel-bg` | `rgba(20, 20, 20, 0.88)` | panel fill (dark, translucent) |
| `--panel-border` | `rgba(255, 255, 255, 0.1)` | 1px panel border |

## 3. Font

Stack (`css/base-and-toolbar.css`): `Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`

Sizes in use: 9–14px for UI text; 18px for the brush number; 19, 20 and 30px in the stats views and the drawer.

## 4. Corner radii

Keep to the scale 12 / 10 / 8 / 6 for new work.

| Radius | Used for |
|---|---|
| 12px | big floating surfaces and square buttons: brush panel, Save, Clear, stats drawer |
| 10px | cards and the HUD: prompt card, HUD, some stats panels |
| 8px | small panels and previews: zoom readout, rule line, prompt preview, stats tooltips |
| 6px | chips and buttons inside panels |
| 5px, 7px, 9px | a few small inner items |
| 50% | circles (cursor) |
| 999px | pills |

## 5. Borders and surfaces

- Panels are dark and translucent (`--panel-bg`) with a 1px `--panel-border`.
- Shadows:

| Surface | Shadow |
|---|---|
| Brush panel | `0 8px 32px rgba(0,0,0,0.1)` |
| Square buttons | `0 4px 16px rgba(0,0,0,0.1)`; on hover `0 6px 20px rgba(0,0,0,0.15)` |
| HUD, zoom readout, rotation reset | `0 4px 12px rgba(0,0,0,0.2)` |
| Stats drawer | `0 10px 30px rgba(0,0,0,0.35)` |

- Floating panels sit 24px from the screen edges (`left`, `right`, `top` or `bottom` of 24px).

## 6. Motion

**All animations and transitions use ease-out quart, `cubic-bezier(0.25, 1, 0.5, 1)`.** It is defined once as `--ease-out-quart` on `:root` (`css/base-and-toolbar.css`), and every use is `var(--ease-out-quart)`.

Durations stay as chosen per element:

| Duration | Used for |
|---|---|
| 90ms | small hovers |
| 130ms | popovers (stats drawer open) |
| 200ms | panel and button changes |
| 300ms | fades |
| 1000ms | prompt slide and trace fade |

Exception: `transition: none` for instant resets.

Animations are the same every time. Do not add `prefers-reduced-motion` handling (the owner keeps Windows animation effects off; see `docs/implementation-plans/ART_TRAINER_IGNORE_SYSTEM_REDUCED_MOTION_PLAN.md`). The UI shows no correctness feedback and does not gate progress.

## 7. Layout notes

- Floating panels share the same border, radius and background.
- F12 (`body.ui-hidden`) hides the `.ui-element`s.
