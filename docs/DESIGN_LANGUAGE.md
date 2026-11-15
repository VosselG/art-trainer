# Art Trainer — Design language

## 1. How to use this file

New UI and animation must follow this file. Every colour, opacity level, text size and shadow in the CSS is a variable from this file, defined on `:root` in `css/base-and-toolbar.css`. Do not type a new value into a rule: use a variable from here. If nothing fits, ask the user before adding a variable. If a value here and the CSS disagree, tell the user.

Section 8 lists the few places that keep their own values on purpose.

## 2. Colours

| Variable | Value | Use |
|---|---|---|
| `--bg-color` | `#000000` | canvas background; the number on top of the white brush fill |
| `--text-color` | `#ffffff` | text, icons, chart marks, the brush fill, the trace guide, slider and checkbox accents |
| `--panel-bg` | `rgba(20, 20, 20, 0.88)` | panels that float on the canvas: brush panel, Save, Clear, HUD, zoom readout, rule line, rotation reset, the prompt card |
| `--panel-bg-solid` | `rgba(18, 18, 18, 0.97)` | panels with text to read, so strokes never show through: stats drawer, chart tooltip, the notes box |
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

**Font families** (defined on `:root` in `css/base-and-toolbar.css`). The font files live in `fonts/` and are loaded by `@font-face` at the top of that file (Latin subset only, so the app still works from `file://`).

| Variable | Font | Use |
|---|---|---|
| `--font-body` | Manrope (variable weight) | all regular text: rows, buttons, the rule line, chips, settings text, notes and values, and the notes box |
| `--font-title` | Passion One, always uppercase | the titles: the prompt card title (`.prompt-title`), the drawer title (`.variation-title`), the drawer eyebrow (`.variation-eyebrow`), the drawer section heads (the first child of `.variation-section-head`) and the HUD group labels (`.hud-group-label`) |

The Passion One Regular file is loaded by `@font-face`. The cutout title in the notes box (section 10) is set in Fascinate, but only as a drawn path: Fascinate has no `@font-face`, and its file in `fonts/` is only the source for redrawing that path.

**Sizes**

| Variable | Value | Use |
|---|---|---|
| `--font-xs` | `10px` | labels, chips, small buttons, notes, counts in chips |
| `--font-sm` | `11px` | body text in panels: rows, text boxes, the rule line, the zoom readout |
| `--font-md` | `13px` | values, card and section titles, HUD counts |
| `--font-lg` | `19px` | the brush number, the drawer title, the close mark, the text of the notes box |
| `--font-xl` | `30px` | the headline number of a stats view |

**Weights:** `400` for text, `600` for values, titles and buttons. No other weight.

Exception: titles set in Passion One use `400` (Regular), never `600`: only the Regular file is loaded, so a heavier weight would be a faked bold. Cutout titles (section 10) use Fascinate instead, as a drawn path, not text. The 600 rule stays for everything else.

**Uppercase labels** (HUD group labels, drawer section heads, the drawer eyebrow) use `--font-xs` with `letter-spacing: 0.1em`.

**Strength.** White text is dimmed with `opacity`, using one of these levels:

| Level | Value | Use |
|---|---|---|
| full | `1` | values, titles, anything hovered, pressed or selected |
| `--opacity-secondary` | `0.85` | supporting text that should still read easily: icons, messages, a set rule |
| `--opacity-muted` | `0.6` | labels beside values, idle buttons, meta lines |
| `--opacity-faint` | `0.4` | hints, notes, group labels, disabled buttons |
| `--opacity-dim` | `0.6` | the dim behind the notes box, and the strength of the cutout title (a `--bg-color` layer fading to this strength) |
| `--opacity-dim-deep` | `0.75` | the dim outside the notes title: a second `--bg-color` layer over the `--opacity-dim` layer (about 0.375 alpha at the current `--opacity-dim`, worked out with `calc`) |

Chart marks use two levels of their own: `--opacity-mark` (`0.5`) for bars and meter fills, and `--opacity-mark-faint` (`0.12`) for guide lines. A mark goes to full strength on hover.

`--opacity-rest` (`0.25`) is the strength of a dimmed panel at rest: Save, Clear, the HUD, the idle prompt card, the brush panel and the rotation reset when the mouse is away (section 9). The zoom readout rests at `--opacity-muted` (`0.6`), the same as the rule line when no rule is set.

## 4. Corner radii

Radii are plain numbers on the scale 12 / 10 / 8 / 6. Nothing else for new work.

| Radius | Used for |
|---|---|
| 12px | big floating surfaces and square buttons: brush panel, Save, Clear, stats drawer, notes box |
| 10px | cards and the HUD: prompt card, HUD, rotation reset |
| 8px | small panels and insets: zoom readout, rule line, prompt preview, the tab strip, storage warning |
| 6px | buttons, chips, tiles, rows, text boxes and tooltips inside panels |
| 50% | circles (cursor, close button) |
| 999px | pills (meter tracks) |
| 2px, 1px | chart marks only (bar tops, heatmap cells) |

## 5. Borders and surfaces

- A floating panel has a fill (`--panel-bg` or `--panel-bg-solid`), a 1px `--panel-border` and one shadow.
Every panel has one shadow, `--shadow-panel`.

| Variable | Value | Used for |
|---|---|---|
| `--shadow-panel` | `0 4px 12px rgba(0, 0, 0, 0.2)` | every panel and card: brush panel, Save, Clear, HUD, zoom readout, rotation reset, tooltip, storage warning, stats drawer, prompt card, notes box |

Rings and outlines made with `box-shadow` (the chart mark ring) and the cursor shadows in section 8 are not panel shadows.

- A shadow does not change on hover.
- Panels and buttons do not move on hover or press (no lift, no nudge); hover only changes fill, colour or opacity.
- A control inside a panel rests on `--surface-1`, goes to `--surface-2` when hovered, pressed or selected, and to `--surface-3` only where a selected item must stand out from a hovered one.
- Floating panels sit 24px from the screen edges (`left`, `right`, `top` or `bottom` of 24px).
- No `backdrop-filter`.
- The notes box uses a dashed 1px `--panel-border` instead of a solid one.
- A floating panel keeps its dark `--panel-bg` fill on hover; a hover tint is laid on top as a `linear-gradient` background image, never as a replacement fill (a replacement is see-through over a white canvas).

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

The notes box and the dim behind it fade in and out over 300ms, opacity only (`var(--ease-out-quart)`); the box is hidden 300ms after it closes. The title layer fades with them.

**Things that change size really change size.** A panel opens or closes by animating its real `width` or `height` (constant corner radius, `overflow: hidden`), never by sliding a mask (`clip-path`) over a box that is already full size. A mask hides the border, shadow and corners until it reaches them and reads as a cutout; a real box edge carries them along. The brush panel, Save, Clear, the HUD and the prompt card all work this way (section 9).

Animations are the same every time. Do not add `prefers-reduced-motion` handling (the owner keeps Windows animation effects off; see `docs/implementation-plans/ART_TRAINER_IGNORE_SYSTEM_REDUCED_MOTION_PLAN.md`). The UI shows no correctness feedback and does not gate progress.

## 7. Layout notes

- Floating panels share the same border, radius and background.
- F12 (`body.ui-hidden`) hides the `.ui-element`s.
- The notes box is not a fixed size: it starts small (about three words wide) and grows with its text up to 772px square (or the window, minus 24px a side), then scrolls.

## 8. Exceptions

These keep their own values on purpose. Do not copy them into new work.

- **Cursor and glide indicator** (`css/cursor-and-glide.css`): their own white and black values, so they stay readable over any drawing.
- **Count flash** (`@keyframes hud-count-flash` in `css/hud.css`): green `#4ade80`, 0.6s.
- **Storage warning:** red background `rgba(255, 50, 50, 0.9)`.
- **Empty heatmap cell:** `opacity: 0.055`.
- **Opacity set from data:** heatmap cells (`--heat-opacity`), direction spokes (`--direction-opacity`) and distribution bars (set in `js/app/07-stats-distributions.js`).
- **Drawn by JavaScript:** colours and sizes used on the canvas and inside generated SVG (prompt previews, charts, the stroke ripple) are set in the scripts, not by these variables.
- **Notes box:** dashed border.
- **Notes title cutout:** the glyph path and its size and place (700px, centred) are set in `css/utility-views.css`, not by variables.

## 9. Panels at rest

On a screen with a mouse or pen, a panel gets out of the way while the pointer is away and opens when the pointer comes within 48px of it. One routine does this for every panel (`updateRecedingPanels` in `js/app/13-render-and-strokes.js`): it sets the class `is-expanded` on a panel that should be open. Nothing opens during a stroke or a pan. The behaviour is a setting, **Settings → Interface → Panels thin out when the mouse is away**, off by default. While it is off every panel is treated as open (`is-expanded` always set), so all panels sit at full size and full strength.

| Panel | At rest |
|---|---|
| Save, Clear | a 12px bar on the left edge, kept at its normal dark fill without a border and dimmed to `--opacity-rest`, the same as the brush panel; the icon is hidden |
| HUD | a 12px bar on the right edge, kept at its normal dark fill without a border and dimmed to `--opacity-rest`, the same as the brush panel; the content is hidden. It stays open while the stats drawer is open |
| Prompt card, no prompt running | a 12px bar on the right edge, kept at its normal dark fill without a border and dimmed to `--opacity-rest`, the same as the brush panel; the content is hidden |
| Prompt card, prompt running | only the preview, not dimmed; the frame, title and buttons fade out and the preview glides up to the card's top edge |
| Brush panel | 12px wide and dimmed to `--opacity-rest`; its white fill still shows the size |
| Zoom readout | dimmed to `--opacity-muted`, the same as the rule line |
| Rotation reset | dimmed to `--opacity-rest` |
| Rule line, stats drawer, storage warning, notes box | do not recede |

- A bar is a real narrow box, not a cut: its width shrinks to 12px with `overflow: hidden`, a constant corner radius (12px for Save and Clear, 10px for the HUD and prompt card, which the browser draws shrunk to 6px while the box is 12px wide) and a transparent border. Like the brush panel, its border, shadow and corners travel with the opening edge. The brush panel, Save, Clear, the HUD and the prompt card all work this way.
- Opening, closing and dimming all take 400ms, the same for every panel; it is typed as `0.4s` in each rule (no variable).
- A resting bar does not change colour: only its shape and its opacity animate, so there is no flash when it opens.
- Content that is hidden cannot be clicked.
- A panel that was just shown (the prompt card) stays open until the pointer has visited it or a stroke starts.
- Touch-only screens do not recede: every rest rule is inside `@media (hover: hover)`.
- A new floating panel joins in: add it to `recedingPanels` and give it a rest rule inside `@media (hover: hover)`.
- Every panel opens and closes with the same time and curve as the brush panel (400ms, ease-out quart), by a `width` transition (Save and Clear grow to the right; the HUD and prompt card grow to the left). Their contents keep a fixed width and are anchored to the edge that does not move, so nothing re-wraps or slides while the panel opens. The HUD and the prompt card carry their horizontal padding as a right margin on their children (a 12px-wide box cannot hold padding). A panel's full width is in `--panel-open-width` on the panel; `panelOpenRect` measures it so the near zone does not shrink with the bar.
- Every panel that is open (`is-expanded`) is at full opacity (1) over `--panel-bg`, the same as the brush panel.

## 10. Dim with a cutout title

- A modal that dims the screen may name itself with a title that is a cutout in the dim instead of text on top of it. Used only by the notes box for now.
- The dim outside the title is `--opacity-dim-deep` (75%); the letters are dimmed only `--opacity-dim` (60%), so over a white canvas they read as a lighter title. The title is built from two `--bg-color` layers (`::before` and `::after` of `.notes-overlay`); the second has a mask that leaves the letters out.
- The title is the word (Fascinate, capitals; the cutout is the one place Fascinate is used, the modal titles stay Passion One), drawn as an SVG path in a data-URI mask, not as text, because a mask image cannot load web fonts. If the word or the font changes, redraw the path from the font file `fonts/fascinate-latin-400-normal.woff2` (Python fontTools: outline the glyphs, scale the ink to 700 units wide, flip the y axis).
- It is narrower than the modal's maximum width (700px against 772px), and is centred on the screen, in the same centre as the modal, behind it. The box is drawn above it, so a long text covers it.
- It fades with the rest of the modal: opacity only, 300ms, ease-out quart.
