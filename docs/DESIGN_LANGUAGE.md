# Art Trainer — Design language

## 1. How to use this file

New UI and animation must follow this file. Every colour, opacity level, text size and shadow in the CSS is a variable from this file, defined on `:root` in `css/base-and-toolbar.css`. Do not type a new value into a rule: use a variable from here. If nothing fits, ask the user before adding a variable. If a value here and the CSS disagree, tell the user.

Section 8 lists the few places that keep their own values on purpose.

## 2. Colours

| Variable | Value | Use |
|---|---|---|
| `--bg-color` | `#000000` | canvas background; the number on top of the white brush fill |
| `--text-color` | `#ffffff` | text, icons, chart marks, the brush fill, the trace guide, slider and checkbox accents |
| `--panel-bg` | `rgba(20, 20, 20, 0.88)` | panels that float on the canvas: brush panel, Save, Clear, HUD, zoom readout, rule line, rotation reset |
| `--panel-bg-solid` | `rgba(18, 18, 18, 0.97)` | panels with text to read, so strokes never show through: prompt card, stats drawer, chart tooltip |
| `--surface-1` | `rgba(255, 255, 255, 0.04)` | resting fill of buttons, tiles, text boxes and inset areas |
| `--surface-2` | `rgba(255, 255, 255, 0.08)` | hover, pressed and selected fill; meter tracks |
| `--surface-3` | `rgba(255, 255, 255, 0.14)` | the selected HUD row and the selected tab |
| `--divider` | `rgba(255, 255, 255, 0.06)` | hairlines between rows |
| `--panel-border` | `rgba(255, 255, 255, 0.1)` | 1px border of panels, buttons and text boxes; chart baselines |
| `--border-strong` | `rgba(255, 255, 255, 0.2)` | focused text box, tooltip border, scrollbar thumb |
| `--danger` | `#ff5555` | Clear icon on hover |
| `--danger-surface` | `rgba(255, 85, 85, 0.12)` | resting fill of a confirming Reset or Delete button |
| `--danger-surface-strong` | `rgba(255, 85, 85, 0.2)` | hover fill of Clear and of a confirming button |
| `--danger-border` | `rgba(255, 85, 85, 0.3)` | border of Clear on hover and of a confirming button |

There is no accent colour. The interface is white on black; red is used only for destructive actions.

## 3. Text

Font stack (`css/base-and-toolbar.css`): `Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`

**Sizes**

| Variable | Value | Use |
|---|---|---|
| `--font-xs` | `10px` | labels, chips, small buttons, notes, counts in chips |
| `--font-sm` | `11px` | body text in panels: rows, text boxes, the rule line, the zoom readout |
| `--font-md` | `13px` | values, card and section titles, HUD counts |
| `--font-lg` | `19px` | the brush number, the drawer title, the close mark |
| `--font-xl` | `30px` | the headline number of a stats view |

**Weights:** `400` for text, `600` for values, titles and buttons. No other weight.

**Uppercase labels** (HUD group labels, drawer section heads, the drawer eyebrow) use `--font-xs` with `letter-spacing: 0.1em`.

**Strength.** White text is dimmed with `opacity`, using one of these levels:

| Level | Value | Use |
|---|---|---|
| full | `1` | values, titles, anything hovered, pressed or selected |
| `--opacity-secondary` | `0.85` | supporting text that should still read easily: icons, messages, a set rule |
| `--opacity-muted` | `0.6` | labels beside values, idle buttons, meta lines |
| `--opacity-faint` | `0.4` | hints, notes, group labels, disabled buttons |

Chart marks use two levels of their own: `--opacity-mark` (`0.5`) for bars and meter fills, and `--opacity-mark-faint` (`0.12`) for guide lines. A mark goes to full strength on hover.

`--opacity-rest` (`0.25`) is the strength of a dimmed panel at rest: Save, Clear, the HUD, the idle prompt card, the brush panel and the rotation reset when the mouse is away (section 9). The zoom readout rests at `--opacity-muted` (`0.6`), the same as the rule line when no rule is set.

## 4. Corner radii

Radii are plain numbers on the scale 12 / 10 / 8 / 6. Nothing else for new work.

| Radius | Used for |
|---|---|
| 12px | big floating surfaces and square buttons: brush panel, Save, Clear, stats drawer |
| 10px | cards and the HUD: prompt card, HUD, rotation reset |
| 8px | small panels and insets: zoom readout, rule line, prompt preview, the tab strip, storage warning |
| 6px | buttons, chips, tiles, rows, text boxes and tooltips inside panels |
| 50% | circles (cursor, close button) |
| 999px | pills (meter tracks) |
| 2px, 1px | chart marks only (bar tops, heatmap cells) |

## 5. Borders and surfaces

- A floating panel has a fill (`--panel-bg` or `--panel-bg-solid`), a 1px `--panel-border` and one shadow.
- Shadows:

| Variable | Value | Used for |
|---|---|---|
| `--shadow-panel` | `0 4px 12px rgba(0, 0, 0, 0.2)` | everything that sits on the canvas: brush panel, Save, Clear, HUD, zoom readout, rotation reset, tooltip, storage warning |
| `--shadow-raised` | `0 10px 30px rgba(0, 0, 0, 0.35)` | the two panels that open on request: stats drawer, prompt card |

- A shadow does not change on hover.
- A control inside a panel rests on `--surface-1`, goes to `--surface-2` when hovered, pressed or selected, and to `--surface-3` only where a selected item must stand out from a hovered one.
- Floating panels sit 24px from the screen edges (`left`, `right`, `top` or `bottom` of 24px).
- No `backdrop-filter`.

## 6. Motion

**All animations and transitions use ease-out quart, `cubic-bezier(0.25, 1, 0.5, 1)`.** It is defined once as `--ease-out-quart` on `:root` (`css/base-and-toolbar.css`), and every use is `var(--ease-out-quart)`.

Durations stay as chosen per element:

| Duration | Used for |
|---|---|
| 90ms | small hovers |
| 130ms | popovers (stats drawer open) |
| 200ms | panel and button changes |
| 300ms | fades |
| 400ms | panels at rest: shrinking, opening, dimming (every panel the same) |
| 1000ms | prompt slide and trace fade |

Exception: `transition: none` for instant resets.

Animations are the same every time. Do not add `prefers-reduced-motion` handling (the owner keeps Windows animation effects off; see `docs/implementation-plans/ART_TRAINER_IGNORE_SYSTEM_REDUCED_MOTION_PLAN.md`). The UI shows no correctness feedback and does not gate progress.

## 7. Layout notes

- Floating panels share the same border, radius and background.
- F12 (`body.ui-hidden`) hides the `.ui-element`s.

## 8. Exceptions

These keep their own values on purpose. Do not copy them into new work.

- **Cursor and glide indicator** (`css/cursor-and-glide.css`): their own white and black values, so they stay readable over any drawing.
- **Count flash** (`@keyframes hud-count-flash` in `css/hud.css`): green `#4ade80`, 0.6s.
- **Storage warning:** red background `rgba(255, 50, 50, 0.9)`.
- **Empty heatmap cell:** `opacity: 0.055`.
- **Opacity set from data:** heatmap cells (`--heat-opacity`), direction spokes (`--direction-opacity`) and distribution bars (set in `js/app/07-stats-distributions.js`).
- **Drawn by JavaScript:** colours and sizes used on the canvas and inside generated SVG (prompt previews, charts, the stroke ripple) are set in the scripts, not by these variables.

## 9. Panels at rest

On a screen with a mouse or pen, a panel gets out of the way while the pointer is away and opens when the pointer comes within 48px of it. One routine does this for every panel (`updateRecedingPanels` in `js/app/13-render-and-strokes.js`): it sets the class `is-expanded` on a panel that should be open. Nothing opens during a stroke or a pan.

| Panel | At rest |
|---|---|
| Save, Clear | a 12px bar on the left edge, kept at its normal dark fill without a border and dimmed to `--opacity-rest`, the same as the brush panel; the icon is hidden |
| HUD | a 12px bar on the right edge, kept at its normal dark fill without a border and dimmed to `--opacity-rest`, the same as the brush panel; the content is hidden. It stays open while the stats drawer is open |
| Prompt card, no prompt running | a 12px bar on the right edge, kept at its normal dark fill without a border and dimmed to `--opacity-rest`, the same as the brush panel; the content is hidden |
| Prompt card, prompt running | only the preview, not dimmed; the frame, title and buttons fade out and the preview glides up to the card's top edge |
| Brush panel | 12px wide and dimmed to `--opacity-rest`; its white fill still shows the size |
| Zoom readout | dimmed to `--opacity-muted`, the same as the rule line |
| Rotation reset | dimmed to `--opacity-rest` |
| Rule line, stats drawer, storage warning | do not recede |

- A bar is cut with `clip-path` (the panel keeps its size and place), has 6px corners and no border. The brush panel is the one panel that changes its real width.
- Opening, closing and dimming all take 400ms, the same for every panel; it is typed as `0.4s` in each rule (no variable).
- A resting bar does not change colour: only its shape and its opacity animate, so there is no flash when it opens.
- Content that is hidden cannot be clicked.
- A panel that was just shown (the prompt card) stays open until the pointer has visited it or a stroke starts.
- Touch-only screens do not recede: every rest rule is inside `@media (hover: hover)`.
- A new floating panel joins in: add it to `recedingPanels` and give it a rest rule inside `@media (hover: hover)`.
