# Art Trainer — Design language

## 1. How to use this file

New UI and animation must follow this file. Every colour, opacity level, text size and shadow in the CSS is a variable from this file, defined on `:root` in `css/base-and-toolbar.css`. Do not type a new value into a rule: use a variable from here. If nothing fits, ask the user before adding a variable. If a value here and the CSS disagree, tell the user.

Section 8 lists the few places that keep their own values on purpose.

## 2. Colours

| Variable | Value | Use |
|---|---|---|
| `--bg-color` | `#000000` | canvas background; the number on top of the white brush fill; the number over a mini slider's fill |
| `--text-color` | `#ffffff` | text, icons, chart marks, the brush fill, the trace guide, slider and checkbox accents; the line on the outer edge of a resting bar; the fill of a mini slider |
| `--panel-bg` | `rgba(20, 20, 20, 0.88)` | panels that float on the canvas: brush panel, Save, Clear, HUD, zoom readout, command bar, rotation reset, the prompt card |
| `--panel-bg-solid` | `rgba(18, 18, 18, 0.97)` | panels with text to read, so strokes never show through: stats modal, chart tooltip, the notes box |
| `--surface-1` | `rgba(255, 255, 255, 0.04)` | resting fill of buttons, tiles, text boxes and inset areas |
| `--surface-2` | `rgba(255, 255, 255, 0.08)` | hover, pressed and selected fill; meter tracks |
| `--surface-3` | `rgba(255, 255, 255, 0.14)` | the selected tab |
| `--divider` | `rgba(255, 255, 255, 0.06)` | hairlines between rows |
| `--panel-border` | `rgba(255, 255, 255, 0.1)` | 1px border of panels, buttons and text boxes; chart baselines |
| `--border-strong` | `rgba(255, 255, 255, 0.2)` | focused text box, tooltip border, scrollbar thumb |
| `--danger` | `#ff5555` | Clear icon on hover |
| `--danger-surface` | `rgba(255, 85, 85, 0.12)` | resting fill of a confirming Reset or Delete button |
| `--danger-surface-strong` | `rgba(255, 85, 85, 0.2)` | hover fill of Clear and of a confirming button |
| `--danger-border` | `rgba(255, 85, 85, 0.3)` | border of Clear on hover and of a confirming button |
| `--notice` | `#FCCF22` | the goal notice only (section 9): the glow on a resting command bar and the starting colour of the Rule button's text |

There is no accent colour, with one quiet exception: `--notice` (yellow), used only for the goal notice (section 9). Otherwise the interface is white on black; red is used only for destructive actions.

## 3. Text

**Font families** (defined on `:root` in `css/base-and-toolbar.css`). The font files live in `fonts/` and are loaded by `@font-face` at the top of that file (Latin subset only, so the app still works from `file://`).

| Variable | Font | Use |
|---|---|---|
| `--font-body` | Manrope (variable weight) | all regular text: rows, buttons, the command bar, chips, settings text, notes and values, and the notes box |
| `--font-title` | Passion One, always uppercase | the titles: the prompt card title (`.prompt-title`), the stats rail group labels (`.stats-rail-label`), the stats section heads (the first child of `.variation-section-head`) |

The Passion One Regular file is loaded by `@font-face`. The cutout title in the notes box (section 10) is set in Fascinate, but only as a drawn path: Fascinate has no `@font-face`, and its file in `fonts/` is only the source for redrawing that path. The cutout title SETTINGS in the Settings modal (section 12) is set in Passion One, also only as a drawn path, so it needs no font to load.

**Sizes**

| Variable | Value | Use |
|---|---|---|
| `--font-xs` | `10px` | labels, chips, small buttons, notes, counts in chips |
| `--font-sm` | `11px` | body text in panels: rows, text boxes, the command bar, the zoom readout |
| `--font-md` | `13px` | values, card and section titles |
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

`--opacity-rest` (`0.25`) is the strength of a dimmed panel at rest: Save, Clear, the HUD, the command bar, the idle prompt card, the brush panel and the rotation reset when the mouse is away (section 9). The zoom readout rests at `--opacity-muted` (`0.6`), the same as an idle command-bar button.

## 4. Corner radii

Radii are plain numbers on the scale 12 / 10 / 8 / 6. Nothing else for new work.

| Radius | Used for |
|---|---|
| 12px | big floating surfaces and square buttons: brush panel, Save, Clear, stats modal, notes box, the Settings modal |
| 10px | cards and the bottom box: prompt card, bottom box (the perspective guides), command bar, rotation reset |
| 8px | small panels and insets: zoom readout, prompt preview, the tab strip, storage warning, the cards inside the Settings modal and the cards inside the stats modal |
| 6px | buttons, chips, tiles, rows, text boxes, tooltips inside panels, the mini slider, the strip buttons, the list buttons |
| 50% | circles (cursor, close button, the handles of the perspective guide points) |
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
- **Frozen controls (the stroke lock).** A control the lock freezes keeps its place and does nothing (`.is-locked`): the default arrow cursor; the selected chip or button keeps its normal look, the others drop to `--opacity-faint` on `--surface-1` and ignore hover. Stop on the prompt card is frozen the same way (the button and its key); Skip stays free. While a rule is locked the nine category chips are not drawn: one plain line, `.prompt-locked-category` (for example `Line · locked by rule`), takes their place, centred, `--font-xs`, 600, `--opacity-muted`, with no fill or border. Nothing is announced, nothing animates, and nothing is dimmed beyond that. The Settings checkbox row is `--opacity-faint`.
- The notes box is always 772px wide (or the window, minus 24px a side). Its height grows with its text, from one line up to 772px (or the window, minus 24px a side), then it scrolls.
- **Notes list.** The notes box is one panel (the dashed 1px `--panel-border` box, 12px radius, `--panel-bg-solid`, `--shadow-panel`) holding the text, a strip and a list. The strip is 28px high, full width, with a `--divider` hairline above it, a chevron (the one of the Settings Reset data head: 6px, 1px line, 200ms, ease-out quart) at `--opacity-faint` (`--opacity-muted` on hover), and a `--surface-2` fill on hover and focus (90ms). Pressing it grows the panel downward, by its real height (300ms, ease-out quart), into a list that is at most 400px high and then scrolls, and never reaches closer than 24px to the bottom of the window; the top of the box stays where it was (the panel shifts by half the list's height over the same 300ms). The panel is already full width, so two or three cards fit across. It always opens collapsed. The list starts with a tools row that stays at the top while the cards scroll (`--panel-bg-solid`, `--divider` hairlines above and below, 8px 12px padding, 8px apart): a search box (28px high, `--surface-1`, 1px `--panel-border`, 6px radius, `--font-sm`; `--surface-2` on hover and `--border-strong` when focused) and, only while a rule filter is on, a chip (28px high, `--surface-2`, 1px `--panel-border`, 6px radius, `--font-xs`, 600; `--surface-3` on hover) that clears the filter. An Undo line (`--font-xs`, the word at `--opacity-muted`, a small button on `--surface-1`, 6px radius) shows in the same row while a deleted note can still be brought back. Under it is a grid of cards (`repeat(auto-fill, minmax(200px, 1fr))`, 8px apart, 12px padding). Pinned cards come first under the label Pinned and the rest under Others (labels `--font-xs` at `--opacity-faint`, sentence case, shown only while something is pinned). A card is `--surface-1` with a 1px `--panel-border` and an 8px radius; it does not change on hover. Its text is `--font-sm`, six lines and then cut, at `--opacity-secondary` (full on hover). Its footer holds the rule tag (`--font-xs`, `--opacity-faint`), Pin and a `×` delete button, all 20px high with a 6px radius, at `--opacity-faint`, going to full strength on `--surface-2` on hover and focus (90ms, ease-out quart); a pinned card's Pin stays at full strength on `--surface-2`. Delete is one press: the card goes at once and the Undo line shows for 5 seconds, after which the note is deleted for good. Clicking the text edits it in place (the card border becomes `--border-strong`) and saves as you type.

## 8. Exceptions

These keep their own values on purpose. Do not copy them into new work.

- **Cursor and glide indicator** (`css/cursor-and-glide.css`): their own white and black values, so they stay readable over any drawing.
- **Storage warning:** red background `rgba(255, 50, 50, 0.9)`.
- **Empty heatmap cell:** `opacity: 0.055`.
- **Opacity set from data:** heatmap cells (`--heat-opacity`), direction spokes (`--direction-opacity`) and distribution bars (set in `js/app/07-stats-distributions.js`).
- **Drawn by JavaScript:** colours and sizes used on the canvas and inside generated SVG (prompt previews, charts, the stroke ripple) are set in the scripts, not by these variables. So are bar heights (62px at most, in a 64px plot).
- **Zoom reset curve:** the zoom readout button animates the zoom in JavaScript (`animateZoomTo`, `js/app/17-view-controls.js`), which cannot read a CSS easing, so the numbers of `--ease-out-quart` (0.25, 1, 0.5, 1) are written once there as `zoomEase`. If the easing variable changes, change it there too.
- **Stroke settle:** after a speed-brush or pen-pressure stroke is released, the screen eases from the line as drawn to its smoothed line (`startStrokeSettle`, `js/app/13-render-and-strokes.js`) over 250 ms (`VARIABLE_BRUSH_SETTLE_MS`, `js/app/02-stores.js`). It is drawn by JavaScript on the canvas and uses `zoomEase` (the numbers of `--ease-out-quart`), so the note above applies to it too.
- **Notes box:** dashed border.
- **Perspective guides:** the lines are drawn by JavaScript on `#perspective-guide-layer` (`js/app/26-perspective-guides.js`) in `--text-color`, 1px wide, at the strength set in Settings → Guides (a plain percent, never changed by practice); the strong line (horizon) is twice that strength. The handles of the points (`.perspective-handle`, 28px circles) use `--panel-bg-solid`, `--border-strong`, `--shadow-panel` and a `--surface-2` tint laid on top on hover, and do not use `.ui-element`, so they follow the pointer without the 0.3s transform transition.
- **Goal notice glow:** `.rule-done-glow` is a 2px `--notice` line with an 8px `--notice` glow (`box-shadow`), laid by script over the resting command bar's top edge; the glow is not a panel shadow (section 9).
- **Notes title cutout:** the glyph path and its size and place (700px, centred) are set in `css/utility-views.css`, not by variables. The dim, inverted and fade layers (`.notes-dim`, `.notes-title-invert`, `.notes-title-fade`) are extra elements in `index.html` for the reason in section 10.
- **Settings title cutout:** the glyph path (`--settings-title-mask`), its width (76% of the window width, at most 400% of its height) and its place (centred on the screen, the same centre as the modal, which hides the middle of the word) are set in `css/utility-views.css`, not by variables. The dim, inverted and fade layers (`.settings-dim`, `.settings-title-invert`, `.settings-title-fade`) are extra elements in `index.html` for the reason in section 10.

- **Stats title cutout:** the glyph path (`--stats-title-mask`), its width (88% of the window width, at most 300% of its height) and its place (centred on the screen, the same centre as the modal, which hides the middle of the word) are set in `css/stats-modal.css`, not by variables. The dim, inverted and fade layers (`.stats-dim`, `.stats-title-invert`, `.stats-title-fade`) are extra elements in `index.html` for the reason in section 10.
- **History graph colours:** the line colours of the Counts graph (and the dots in its picker) are set by script in `js/app/09-history-views.js`, not by these variables. Placeholders until the owner approves a set; see section 14.

## 9. Panels at rest

On a screen with a mouse or pen, a panel gets out of the way while the pointer is away and opens when the pointer comes within 48px of it. One routine does this for every panel (`updateRecedingPanels` in `js/app/13-render-and-strokes.js`): it sets the class `is-expanded` on a panel that should be open. Nothing opens during a stroke or a pan. The behaviour is a setting, **Settings → Interface → Panels thin out when the mouse is away**, on for a fresh start (a save made before the setting existed keeps it off). While it is off every panel is treated as open (`is-expanded` always set), so all panels sit at full size and full strength. One exception: on a window 679px high or less the bottom box rests even while the setting is off (it opens on pointer proximity), so it cannot cover the prompt card (`boxShortQuery` in `js/app/13-render-and-strokes.js`).

| Panel | At rest |
|---|---|
| Save, Clear | a 12px bar on the left edge, kept at its normal dark fill without a border and with a straight `--text-color` line down its outer edge (left for Save and Clear, right for the HUD and the prompt card), dimmed to `--opacity-rest`, the same as the brush panel; the icon is hidden |
| Bottom box (the perspective section) | one 12px bar on the right edge, kept at its normal dark fill without a border and with a straight `--text-color` line down its outer edge (left for Save and Clear, right for the HUD and the prompt card), dimmed to `--opacity-rest`, the same as the brush panel; the content is hidden |
| Command bar | a 12px-high bar along the top edge, kept at its normal dark fill without a border and with a straight `--text-color` line along its top edge, dimmed to `--opacity-rest`, the same as the brush panel; the buttons are hidden |
| Prompt card, no prompt running | a 12px bar on the right edge, kept at its normal dark fill without a border and with a straight `--text-color` line down its outer edge (left for Save and Clear, right for the HUD and the prompt card), dimmed to `--opacity-rest`, the same as the brush panel; the content is hidden |
| Prompt card, prompt running with Trace off | does not recede: it stays fully open and at full strength |
| Prompt card, prompt running with Trace on | the same bar as with no prompt running: nothing is left on screen (the trace guide itself is on the canvas); the preview, title and buttons come back when the mouse is near |
| Brush panel | 12px wide and dimmed to `--opacity-rest`; its white fill still shows the size and a straight `--text-color` line down its left edge |
| Zoom readout | dimmed to `--opacity-muted`, the same as an idle command-bar button |
| Rotation reset | dimmed to `--opacity-rest` |
| Storage warning, notes box | do not recede |

- A bar is a real narrow box, not a cut: its width shrinks to 12px with `overflow: hidden`, a constant corner radius (12px for Save and Clear, 10px for the HUD and prompt card, which the browser draws shrunk to 6px while the box is 12px wide) and a transparent border. Like the brush panel, its border, shadow and corners travel with the opening edge. The brush panel, Save, Clear, the HUD and the prompt card all work this way. At rest each bar's own border draws the line: a border image (`border-image`) on the edge nearest the window border (left for Save, Clear and the brush panel, right for the HUD and the prompt card). It is a straight 1px `--text-color` line, inset 6px from each end so the rounded corners are not touched. A plain border colour cannot do this, because a border follows the corner curve; while the border image shows, the normal border is not drawn. The brush panel's own border is transparent at rest, like the others, so only the line shows. The panel's own dimming makes the line soft. Its colour is the registered property `--edge-line` (`@property` in `css/base-and-toolbar.css`). Opening, the border image is removed on the first frame (no delay: a delayed swap of a border image holds the line at full white while the panel brightens, which shows as a flash), which brings back the normal 1px `--panel-border`, whose own 0.4s fade-in grows from nothing; closing, the border image is switched on after 200ms, when the normal border has already faded, and its colour fades in over 200ms. So the line never brightens while a panel opens: it is gone from the first frame, and it only gets brighter while a panel closes.
- The command bar (`#command-bar`, top centre, 24px from the top) is 48px high open and a 12px-high bar at rest. Its edge line runs along its top edge (a `border-image` on the top border, inset 6px at each end, the same colour, fade and hand-over as the other bars), and it opens by animating its real `height`. Its buttons sit in a fixed-height box anchored to the top, so nothing moves while it opens. Its width is `min(680px, max(360px, 100vw - 600px))`, which keeps 300px free on each side. Its near zone is the open height (`--cmd-bar-height`). Buttons are `.cmd-button`: 34px high, 6px radius, `--font-sm`, 600, `--opacity-muted` idle, `--surface-2` with a `--panel-border` border on hover, focus and when selected (the Stats and Settings buttons are selected while their modal is open). The Rule button is the same button with the rule text at weight 400 and the stroke count at 600.
- **Goal notice.** When a stroke closes a rule at its goal (never on Release lock), the Rule button reads `Rule done · N/N` (the goal twice) in its normal look (`--opacity-secondary`) until Rules is opened or a new rule is locked; it is not stored. Its text fades from `--notice` to `--text-color` over 1000ms, ease-out quart. If the command bar is resting (a 12px bar, its buttons hidden) at that moment, its top line glows instead: `#rule-done-glow` is a 2px `--notice` line with an 8px `--notice` glow, inset 6px at each end like the edge line, shown all at once (not travelling) and faded out over 1000ms, ease-out quart. It is a sibling of the bar, not a child, because the bar clips its children and is dimmed at rest. F12 hides it. No sound, no score, never tied to how well a stroke was drawn.
- Opening, closing and dimming all take 400ms, the same for every panel; it is typed as `0.4s` in each rule (no variable).
- A resting bar does not change fill: only its shape, its opacity and its edge line animate, so there is no flash when it opens.
- Content that is hidden cannot be clicked.
- The bottom box now holds only the perspective section. Where this file still says "the HUD" in a list of resting panels, it means this box (its old name).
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
- **Stepped slider** (`createSteppedMiniSlider`, the stroke lock goal) is the one exception: the wheel steps it one step a notch while the pointer is over it, and a step button sits on each side, 6px away: 28px square, 6px radius, 1px `--panel-border`, `--surface-1` at rest and `--surface-2` on hover and focus (90ms, ease-out quart), a 6px chevron of 1px lines at `--opacity-muted` (full on hover, `--border-strong` on keyboard focus). Left lowers by one step, right raises by one. Holding a step button steps once at once, then repeats every 40ms after 350ms, at a fixed rate that never speeds up (`SLIDER_HOLD_DELAY_MS`, `SLIDER_HOLD_INTERVAL_MS` in `js/app/22-mini-slider.js`); it stops on release, when the pointer leaves the button or the button loses focus.

## 12. Settings modal

- It opens in the middle of the screen like the notes box, from the Settings button on the command bar. It has no title and no buttons; it closes with Escape, a press outside it or the Settings button. It fades in and out over 300ms, opacity only, ease-out quart.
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

- It opens in the middle of the screen like Settings, from the Stats and Rule buttons on the command bar and the `M` key. No title and no close button; it closes with Escape or a press outside (same rules as section 12).
- Size `min(800px, 100vw - 48px)` by `min(680px, 100vh - 200px)`; fill `--panel-bg-solid`, 1px `--panel-border`, 12px radius, `--shadow-panel`; fade 300ms, ease-out quart, opacity only.
- Left rail 176px wide with a `--divider` hairline on its right: group labels (PRACTICE, HELP) in Passion One, twice `--font-xs` (20px), uppercase, 0.1em, half of `--opacity-faint` (0.2); one button per view, 6px radius, `--font-sm`, `--opacity-muted` at rest, `--surface-2` on hover and focus, `--surface-3` when selected. Below 640px wide the rail becomes a horizontal strip and the labels are hidden.
- The cutout title STATS is Passion One, very big, centred behind the modal, at `--opacity-dim-faint` (section 10).
- Each view is drawn into the scroll area (`.stats-scroll`, same padding as `.settings-scroll`). Every view is built from the four parts below.
- **Cards.** Every top-level piece of a view is a card (`.variation-section`): `--surface-1`, 1px `--panel-border`, 8px radius, 14px 16px padding, 12px apart, the same as the Settings cards. A card has a head (Passion One, twice `--font-xs`, 0.1em, uppercase, muted, with a `--divider` hairline) or none (totals). Notes and empty messages sit inside their card.
- **Strip.** One segmented control for every selector, `.stats-subnav-button` buttons in a flex strip: 1px `--panel-border`, 8px radius, `--surface-1`, 3px padding, 2px gap; buttons 6px radius, `--font-sm`, 600, `--opacity-muted` idle, `--surface-2` hover and focus, `--surface-3` selected. The subview strip sits above the scroll area; a view-wide strip (map mode) is the first thing in the scroll area; a strip that applies to one card sits inside that card.
- **Row.** Label at `--opacity-muted`, value 600 `--font-md`, `--divider` hairline between rows and none after the last. The headline number of a view is `--font-xl` (600).
- **List button.** `--surface-1`, 1px `--panel-border`, 6px radius, `--font-sm`; hover `--surface-2`; selected `--surface-3`; 4px apart.
- **Chart.** Bar plots are 64px high with a `--panel-border` baseline; bars are at most 62px high; History is drawn as graphs, see section 14; marks use `--opacity-mark`, and go to full strength on hover. Meters and tracks are 6px pills on `--surface-2`. The direction rose is 200px (160px under 640px wide).
- **Rules view.** One card above Past rules. With no rule running it is the Lock a rule card: the wording box (the Rules text box: `--surface-1`, 1px `--panel-border`, 6px radius), then a row for each choice (Prompts, Perspective, Trace: a label at `--opacity-muted` over a strip, section 13 Strip), the goal slider (section 11) and the Lock rule button. The three strips only choose the rule's settings: nothing on the screen (the prompt card, the perspective guides, the trace guide) changes until Lock rule is pressed, and each strip shows the real choice until one is picked here. The Prompts strip takes the frozen look of section 7 (selected keeps its look, the others `--opacity-faint` on `--surface-1`, no hover) while a prompt runs, because the category cannot change then. While a rule runs it is the Current rule card: the wording, a Strokes row reading `done/goal` and a note. A Past rules row shows its count as `done/goal strokes` (`N strokes` for rules from before goals); a released rule shows `Not counted · reset at 24/100` and its wording at `--opacity-muted`. No new values.

## 14. History graphs

The History view is three stacked cards, Counts, Distance and Time on app (the card spec of section 13). Each plots a lifetime total that only grows: one point per day, joined by a line, on a grid. Code: `js/app/09-history-views.js`; styles: `css/utility-views.css`.

- **Plot.** Heights 260px (Counts) and 150px (Distance, Time). Padding inside the plot: 54px left (axis labels), 76px right (end labels), 8px top, 20px bottom (day labels). The y axis starts at the lowest value in the visible window; the unit of Distance and Time is chosen from the largest value on the axis.
- **Marks.** Lines are 1.5px at `--opacity-secondary`. Dots show only when 120 days or fewer are visible: radius 3px up to 31 days, 2px up to 60, 1.5px above. Grid lines are `--divider`, the baseline is `--panel-border`, the hover crosshair is `--border-strong`, and the ring on a hovered point is filled `--surface-2` with the line colour as its stroke. Axis labels are `--font-xs` at `--opacity-faint`; the end label of a line is `--font-xs`, 600, in the line's colour.
- **Hover.** The tooltip is the chart tooltip of section 13 (`--panel-bg-solid`, `--border-strong`, `--shadow-panel`, 6px radius, `--font-xs`): the day, then one row per visible line (dot, name, total, `+gain` at `--opacity-faint`). It flips to the left of the crosshair past 60% of the width.
- **Range switch.** Plain text at the top right of the view, `--font-xs`, 600: `--opacity-faint` idle, `--opacity-muted` on hover and focus, full when selected, 90ms ease-out quart. It is the one selector that is not a strip (the owner chose the quieter look). No button is selected once a graph has been zoomed or panned on its own.
- **Picker.** Three columns (one under 640px wide). A button follows the list-button spec of section 13 (`--surface-1`, 1px `--panel-border`, 6px radius, `--font-sm`, 4px apart, `--surface-2` on hover, `--surface-3` when on). It holds a dot, the name and the all-time total (`--opacity-faint`). The dot is a ring in the line's colour when off and filled when on. Group labels are `--font-xs` at `--opacity-faint` in sentence case (a deliberate exception to the uppercase labels).
- **Colours.** The line colours are set by script (`HISTORY_COUNT_SERIES`, `HISTORY_PROMPT_SERIES`, `HISTORY_SHAPE_SERIES`, `HISTORY_FORM_SERIES` in `js/app/09-history-views.js`), like the other drawn colours in section 8. Strokes, Distance and Time on app are `--text-color` white. The other colours are placeholders until the owner approves a set; several are reused between groups, and the tooltip names every line.
- **Motion.** Only the 90ms hover changes above. The graph itself never animates.
- **Wheel and drag.** The wheel over a graph zooms that graph (it does not scroll the panel) and a primary-button drag pans it. The graph sets `touch-action: none`. The marks drawn inside the graph take no pointer events (the graph redraws them on every move), so the pointer target, and with it the brush ring (hidden over the stats modal), stays steady over the plot.
