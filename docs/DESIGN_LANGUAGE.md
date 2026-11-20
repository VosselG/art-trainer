# Art Trainer — Design language

## 1. How to use this file

New UI and animation must follow this file. Every colour, opacity level, text size and shadow in the CSS is a variable from this file, defined on `:root` in `css/base-and-toolbar.css`. Do not type a new value into a rule: use a variable from here. If nothing fits, ask the user before adding a variable. If a value here and the CSS disagree, tell the user.

Section 8 lists the few places that keep their own values on purpose.

## 2. Colours

| Variable | Value | Use |
|---|---|---|
| `--bg-color` | `#000000` | canvas background; the number on top of the white brush fill; the number over a mini slider's fill |
| `--text-color` | `#ffffff` | text, icons, chart marks, the brush fill, the trace guide, slider and checkbox accents; the line on the outer edge of a resting bar; the fill of a mini slider |
| `--panel-bg` | `rgba(20, 20, 20, 0.88)` | panels that float on the canvas: brush panel, Save, Clear, HUD, zoom readout, rule line, rotation reset, the prompt card |
| `--panel-bg-solid` | `rgba(18, 18, 18, 0.97)` | panels with text to read, so strokes never show through: stats modal, chart tooltip, the notes box |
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
| `--font-title` | Passion One, always uppercase | the titles: the prompt card title (`.prompt-title`), the stats rail group labels (`.stats-rail-label`), the stats section heads (the first child of `.variation-section-head`) |

The Passion One Regular file is loaded by `@font-face`. The cutout title in the notes box (section 10) is set in Fascinate, but only as a drawn path: Fascinate has no `@font-face`, and its file in `fonts/` is only the source for redrawing that path. The cutout title SETTINGS in the Settings modal (section 12) is set in Passion One, also only as a drawn path, so it needs no font to load.

**Sizes**

| Variable | Value | Use |
|---|---|---|
| `--font-xs` | `10px` | labels, chips, small buttons, notes, counts in chips |
| `--font-sm` | `11px` | body text in panels: rows, text boxes, the rule line, the zoom readout |
| `--font-md` | `13px` | values, card and section titles, HUD counts |
| `--font-lg` | `19px` | the brush number, the close mark, the text of the notes box |
| `--font-xl` | `30px` | the headline number of a stats view |

**Weights:** `400` for text, `600` for values, titles and buttons. No other weight.

Exception: titles set in Passion One use `400` (Regular), never `600`: only the Regular file is loaded, so a heavier weight would be a faked bold. Cutout titles (section 10) use Fascinate instead, as a drawn path, not text. The 600 rule stays for everything else.

**Uppercase labels** and section heads (the stats rail group labels, and the section heads in the stats modal and in Settings) use twice `--font-xs` (`calc(var(--font-xs) * 2)`, 20px) with `letter-spacing: 0.1em`. The rail group labels are dimmer than the section heads: half of `--opacity-faint` (`calc(var(--opacity-faint) / 2)`, 0.2), a level derived from the named one, not a variable of its own.

**Strength.** White text is dimmed with `opacity`, using one of these levels:

| Level | Value | Use |
|---|---|---|
| full | `1` | values, titles, anything hovered, pressed or selected |
| `--opacity-secondary` | `0.85` | supporting text that should still read easily: icons, messages, a set rule |
| `--opacity-muted` | `0.6` | labels beside values, idle buttons, meta lines |
| `--opacity-faint` | `0.4` | hints, notes, disabled buttons |
| `--opacity-dim` | `0.5` | the strength of the title in the notes box: the letters are the inverse of the dimmed picture, faded toward black to this strength; 1 is the full inverse, lower is dimmer |
| `--opacity-dim-deep` | `0.75` | the dim over the whole screen behind the notes box (`.notes-dim`) |
| `--opacity-dim-faint` | `0.25` | the strength of the title in the Settings modal (same method as `--opacity-dim`, but fainter) |

Chart marks use two levels of their own: `--opacity-mark` (`0.5`) for bars and meter fills, and `--opacity-mark-faint` (`0.12`) for guide lines. A mark goes to full strength on hover.

`--opacity-rest` (`0.25`) is the strength of a dimmed panel at rest: Save, Clear, the HUD, the idle prompt card, the brush panel and the rotation reset when the mouse is away (section 9). The zoom readout rests at `--opacity-muted` (`0.6`), the same as the rule line when no rule is set.

## 4. Corner radii

Radii are plain numbers on the scale 12 / 10 / 8 / 6. Nothing else for new work.

| Radius | Used for |
|---|---|
| 12px | big floating surfaces and square buttons: brush panel, Save, Clear, stats modal, notes box, the Settings modal |
| 10px | cards and the HUD: prompt card, HUD, rotation reset |
| 8px | small panels and insets: zoom readout, rule line, prompt preview, the tab strip, storage warning, the cards inside the Settings modal and the cards inside the stats modal |
| 6px | buttons, chips, tiles, rows, text boxes, tooltips inside panels, the mini slider, the strip buttons, the list buttons |
| 50% | circles (cursor, close button) |
| 999px | pills (meter tracks) |
| 2px, 1px | chart marks only (bar tops, heatmap cells) |

## 5. Borders and surfaces

- A floating panel has a fill (`--panel-bg` or `--panel-bg-solid`), a 1px `--panel-border` and one shadow.
Every panel has one shadow, `--shadow-panel`.

| Variable | Value | Used for |
|---|---|---|
| `--shadow-panel` | `0 4px 12px rgba(0, 0, 0, 0.2)` | every panel and card: brush panel, Save, Clear, HUD, zoom readout, rotation reset, tooltip, storage warning, stats modal, prompt card, notes box |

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
| 200ms | panel and button changes |
| 300ms | fades |
| 400ms | panels at rest: shrinking, opening, dimming (every panel the same); the zoom readout's jump to 100% and back (drawn by JS, same curve) |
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
- **Drawn by JavaScript:** colours and sizes used on the canvas and inside generated SVG (prompt previews, charts, the stroke ripple) are set in the scripts, not by these variables. So are bar heights (62px at most, in a 64px plot).
- **Zoom reset curve:** the zoom readout button animates the zoom in JavaScript (`animateZoomTo`, `js/app/17-view-controls.js`), which cannot read a CSS easing, so the numbers of `--ease-out-quart` (0.25, 1, 0.5, 1) are written once there as `zoomEase`. If the easing variable changes, change it there too.
- **Stroke settle:** after a speed-brush or pen-pressure stroke is released, the screen eases from the line as drawn to its smoothed line (`startStrokeSettle`, `js/app/13-render-and-strokes.js`) over 250 ms (`VARIABLE_BRUSH_SETTLE_MS`, `js/app/02-stores.js`). It is drawn by JavaScript on the canvas and uses `zoomEase` (the numbers of `--ease-out-quart`), so the note above applies to it too.
- **Notes box:** dashed border.
- **Notes title cutout:** the glyph path and its size and place (700px, centred) are set in `css/utility-views.css`, not by variables. The dim, inverted and fade layers (`.notes-dim`, `.notes-title-invert`, `.notes-title-fade`) are extra elements in `index.html` for the reason in section 10.
- **Settings title cutout:** the glyph path (`--settings-title-mask`), its width (76% of the window width, at most 400% of its height) and its place (centred on the screen, the same centre as the modal, which hides the middle of the word) are set in `css/utility-views.css`, not by variables. The dim, inverted and fade layers (`.settings-dim`, `.settings-title-invert`, `.settings-title-fade`) are extra elements in `index.html` for the reason in section 10.

- **Stats title cutout:** the glyph path (`--stats-title-mask`), its width (88% of the window width, at most 300% of its height) and its place (centred on the screen, the same centre as the modal, which hides the middle of the word) are set in `css/stats-modal.css`, not by variables. The dim, inverted and fade layers (`.stats-dim`, `.stats-title-invert`, `.stats-title-fade`) are extra elements in `index.html` for the reason in section 10.

## 9. Panels at rest

On a screen with a mouse or pen, a panel gets out of the way while the pointer is away and opens when the pointer comes within 48px of it. One routine does this for every panel (`updateRecedingPanels` in `js/app/13-render-and-strokes.js`): it sets the class `is-expanded` on a panel that should be open. Nothing opens during a stroke or a pan. The behaviour is a setting, **Settings → Interface → Panels thin out when the mouse is away**, off by default. While it is off every panel is treated as open (`is-expanded` always set), so all panels sit at full size and full strength.

| Panel | At rest |
|---|---|
| Save, Clear | a 12px bar on the left edge, kept at its normal dark fill without a border and with a straight `--text-color` line down its outer edge (left for Save and Clear, right for the HUD and the prompt card), dimmed to `--opacity-rest`, the same as the brush panel; the icon is hidden |
| HUD | a 12px bar on the right edge, kept at its normal dark fill without a border and with a straight `--text-color` line down its outer edge (left for Save and Clear, right for the HUD and the prompt card), dimmed to `--opacity-rest`, the same as the brush panel; the content is hidden |
| Prompt card, no prompt running | a 12px bar on the right edge, kept at its normal dark fill without a border and with a straight `--text-color` line down its outer edge (left for Save and Clear, right for the HUD and the prompt card), dimmed to `--opacity-rest`, the same as the brush panel; the content is hidden |
| Prompt card, prompt running | only the preview, not dimmed; the frame, title and buttons fade out and the preview glides up to the card's top edge |
| Brush panel | 12px wide and dimmed to `--opacity-rest`; its white fill still shows the size and a straight `--text-color` line down its left edge |
| Zoom readout | dimmed to `--opacity-muted`, the same as the rule line |
| Rotation reset | dimmed to `--opacity-rest` |
| Rule line, storage warning, notes box | do not recede |

- A bar is a real narrow box, not a cut: its width shrinks to 12px with `overflow: hidden`, a constant corner radius (12px for Save and Clear, 10px for the HUD and prompt card, which the browser draws shrunk to 6px while the box is 12px wide) and a transparent border. Like the brush panel, its border, shadow and corners travel with the opening edge. The brush panel, Save, Clear, the HUD and the prompt card all work this way. At rest each bar's own border draws the line: a border image (`border-image`) on the edge nearest the window border (left for Save, Clear and the brush panel, right for the HUD and the prompt card). It is a straight 1px `--text-color` line, inset 6px from each end so the rounded corners are not touched. A plain border colour cannot do this, because a border follows the corner curve; while the border image shows, the normal border is not drawn. The brush panel's own border is transparent at rest, like the others, so only the line shows. The panel's own dimming makes the line soft. Its colour is the registered property `--edge-line` (`@property` in `css/base-and-toolbar.css`). Opening, the border image is removed on the first frame (no delay: a delayed swap of a border image holds the line at full white while the panel brightens, which shows as a flash), which brings back the normal 1px `--panel-border`, whose own 0.4s fade-in grows from nothing; closing, the border image is switched on after 200ms, when the normal border has already faded, and its colour fades in over 200ms. So the line never brightens while a panel opens: it is gone from the first frame, and it only gets brighter while a panel closes.
- Opening, closing and dimming all take 400ms, the same for every panel; it is typed as `0.4s` in each rule (no variable).
- A resting bar does not change fill: only its shape, its opacity and its edge line animate, so there is no flash when it opens.
- Content that is hidden cannot be clicked.
- A panel that was just shown (the prompt card) stays open until the pointer has visited it or a stroke starts.
- Touch-only screens do not recede: every rest rule is inside `@media (hover: hover)`.
- A new floating panel joins in: add it to `recedingPanels` and give it a rest rule inside `@media (hover: hover)`.
- Every panel opens and closes with the same time and curve as the brush panel (400ms, ease-out quart), by a `width` transition (Save and Clear grow to the right; the HUD and prompt card grow to the left). Their contents keep a fixed width and are anchored to the edge that does not move, so nothing re-wraps or slides while the panel opens. The HUD and the prompt card carry their horizontal padding as a right margin on their children (a 12px-wide box cannot hold padding). A panel's full width is in `--panel-open-width` on the panel; `panelOpenRect` measures it so the near zone does not shrink with the bar.
- Every panel that is open (`is-expanded`) is at full opacity (1) over `--panel-bg`, the same as the brush panel.

## 10. Dim with a cutout title

- A modal that dims the screen may name itself with a title that is a cutout in the dim instead of text on top of it. Used by the notes box (NOTES, Fascinate, centred) and the Settings modal (SETTINGS, Passion One, very big and centred on the screen behind the modal, at the fainter strength `--opacity-dim-faint`).
- The screen is dimmed to `--opacity-dim-deep` by `.notes-dim` (a `--bg-color` layer over everything, with no hole). On top of it, `.notes-title-invert` shows the full inverse of what is on screen: white with `mix-blend-mode: difference`, masked to the letters, at full opacity. `.notes-title-fade` then lays the same letters in `--bg-color` over it at `1 - --opacity-dim`, so the letters are `--opacity-dim` times the inverse of the dimmed picture. It reads about the same over black and over strokes (the stroke is as strong as the dim lets it be). No `backdrop-filter`.
- `.notes-dim`, `.notes-title-invert` and `.notes-title-fade` are siblings placed right after `.notes-overlay`, not children, because a blend mode only mixes inside its own stacking context and the overlay is one. They sit at `z-index: 197`, `198` and `199`, just under the overlay (200), so the modal's box is still drawn above them.
- The title is the word (Fascinate, capitals; the cutout is the one place Fascinate is used, the modal titles stay Passion One), drawn as an SVG path in a data-URI mask kept once in `--notes-title-mask` and used by both layers, not as text, because a mask image cannot load web fonts. If the word or the font changes, redraw the path from the font file `fonts/fascinate-latin-400-normal.woff2` (Python fontTools: outline the glyphs, scale the ink to 700 units wide, flip the y axis).
- It is narrower than the modal's maximum width (700px against 772px), centred on the screen, in the same centre as the modal, behind it. The box is drawn above it, so a long text covers it.
- All three layers fade with the rest of the modal: opacity only, 300ms, ease-out quart. None is shown while the overlay is hidden.
- The Settings modal uses its own layers, `.settings-dim`, `.settings-title-invert` and `.settings-title-fade`, with the same z-indexes (197, 198, 199), the overlay at 200 and the same fade (300ms, ease-out quart). The stats modal uses its own layers, `.stats-dim`, `.stats-title-invert` and `.stats-title-fade`, with the same z-indexes and fade, and its title STATS is Passion One at `--opacity-dim-faint`.

## 11. Mini slider

- It is the slider for every setting: a small horizontal copy of the brush panel slider (`createMiniSlider`, `js/app/22-mini-slider.js`). Do not use a native range input for a setting.
- 160px by 28px. A `1px` `--panel-border` box with a 6px radius, `--surface-1` at rest and `--surface-2` on hover (90ms, ease-out quart).
- A `--text-color` fill grows from the left and follows the pointer with no transition. There is no knob.
- The number is centred in `--font-sm`, weight 600, tabular numerals: `--text-color` over the empty part and `--bg-color` over the fill (two stacked copies, the top one clipped to the fill, as in the brush slider).
- Disabled is `--opacity-faint` with no pointer. Keyboard focus shows `--border-strong`.
- Arrows, PageUp/PageDown and Home/End work. There is no mouse-wheel handling on purpose, so a scrolling panel keeps scrolling.

## 12. Settings modal

- It opens in the middle of the screen like the notes box, from the HUD Settings button. It has no title and no buttons; it closes with Escape, a press outside it or the HUD Settings button. It fades in and out over 300ms, opacity only, ease-out quart.
- Size: `min(560px, 100vw - 48px)` by `min(680px, 100vh - 200px)`, scrolling inside. Fill `--panel-bg-solid`, 1px `--panel-border`, 12px radius, `--shadow-panel`.
- Its sections are cards: `--surface-1` fill, 1px `--panel-border`, 8px radius, 14px 16px padding, 12px apart.
- Section heads are Passion One uppercase, twice `--font-xs` (`calc(var(--font-xs) * 2)`, 20px), 0.1em spacing, muted, with a `--divider` hairline below. The Reset data summary uses the same size; its range text stays at `--font-xs`.
- Reset data is a `<details>` card. Its summary looks like a section head with a small 1px chevron that turns over in 200ms, ease-out quart. Its sub-sections are separated by hairlines, not nested cards.
- The title SETTINGS is a cutout in the dim, Passion One capitals, very big and centred on the screen behind the modal, at `--opacity-dim-faint` strength (section 10).
- Sliders are mini sliders (section 11).
- A press outside the modal closes it: a left press is used up (it starts no stroke, no pan and no glide, and presses no button); a middle or right press closes it and carries on to the canvas as a pan press: dragging pans at once, and a quick click only closes it (no glide, no browser menu).
- The Hotkeys card has one row per action in the slider-row layout (label at `--opacity-muted` on the left) with two key boxes on the right. A key box is a `.settings-button` (`.hotkey-slot`, at least 78px wide): `--opacity-faint` when empty (it shows None), `--surface-3` with `--border-strong` and full strength while it waits for a key. No new values.
- The version line at the bottom (`.settings-version`) is centred `--font-xs` text at `--opacity-faint`, not a card.

## 13. Stats modal

- It opens in the middle of the screen like Settings, from the HUD rows and buttons, the rule line and the `M` key. No title and no close button; it closes with Escape or a press outside (same rules as section 12).
- Size `min(800px, 100vw - 48px)` by `min(680px, 100vh - 200px)`; fill `--panel-bg-solid`, 1px `--panel-border`, 12px radius, `--shadow-panel`; fade 300ms, ease-out quart, opacity only.
- Left rail 176px wide with a `--divider` hairline on its right: group labels (PRACTICE, HELP) in Passion One, twice `--font-xs` (20px), uppercase, 0.1em, half of `--opacity-faint` (0.2); one button per view, 6px radius, `--font-sm`, `--opacity-muted` at rest, `--surface-2` on hover and focus, `--surface-3` when selected. Below 640px wide the rail becomes a horizontal strip and the labels are hidden.
- The cutout title STATS is Passion One, very big, centred behind the modal, at `--opacity-dim-faint` (section 10).
- Each view is drawn into the scroll area (`.stats-scroll`, same padding as `.settings-scroll`). Every view is built from the four parts below.
- **Cards.** Every top-level piece of a view is a card (`.variation-section`): `--surface-1`, 1px `--panel-border`, 8px radius, 14px 16px padding, 12px apart, the same as the Settings cards. A card has a head (Passion One, twice `--font-xs`, 0.1em, uppercase, muted, with a `--divider` hairline) or none (totals). Notes and empty messages sit inside their card.
- **Strip.** One segmented control for every selector, `.stats-subnav-button` buttons in a flex strip: 1px `--panel-border`, 8px radius, `--surface-1`, 3px padding, 2px gap; buttons 6px radius, `--font-sm`, 600, `--opacity-muted` idle, `--surface-2` hover and focus, `--surface-3` selected. The subview strip sits above the scroll area; a view-wide strip (History range, map mode) is the first thing in the scroll area; a strip that applies to one card sits inside that card.
- **Row.** Label at `--opacity-muted`, value 600 `--font-md`, `--divider` hairline between rows and none after the last. The headline number of a view is `--font-xl` (600).
- **List button.** `--surface-1`, 1px `--panel-border`, 6px radius, `--font-sm`; hover `--surface-2`; selected `--surface-3`; 4px apart.
- **Chart.** Bar plots are 64px high with a `--panel-border` baseline; bars are at most 62px high; History bars have no width cap: they share the plot width, so fewer bars (7D) are wider than many (All); marks use `--opacity-mark`, and go to full strength on hover. Meters and tracks are 6px pills on `--surface-2`. The direction rose is 200px (160px under 640px wide).
