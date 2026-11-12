# Art Trainer — design language doc, CLAUDE.md that loads it, ease-out quart everywhere

## Why (user)
- There is no single place that records the app's look: corner radii, border style, font, easing. Create one.
- Add a new rule: animations use ease-out quart.
- Make Claude read it automatically (CLAUDE.md).
- Decisions (asked): the curve is ease-out quart `cubic-bezier(0.25, 1, 0.5, 1)`; the rule is documented AND the existing CSS easings are migrated to it.

## Facts (verified)
- No `CLAUDE.md` exists anywhere in the repo. `docs/PROJECT_OVERVIEW.md` is the architecture overview; it has no design-language section. `.agents/AGENTS.md` holds the offline-first constraints (no ES modules, no fetch/XHR saving, no File System Access API; localStorage/IndexedDB; download-link exports). Claude Code does not load `.agents/AGENTS.md` by itself, so those constraints are currently not read automatically either.
- Values today (from the CSS), to be recorded as they are, not invented:
  - Colours: `--bg-color:#000000; --text-color:#ffffff; --panel-bg:rgba(20,20,20,0.88); --panel-border:rgba(255,255,255,0.1)` (`css/base-and-toolbar.css` lines 2–5). Panels are dark translucent with a 1px `--panel-border`.
  - Font: `Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif` (`css/base-and-toolbar.css` line 15). Sizes in use: 9–14px for UI text, 18px brush number, 19/20/30px in stats views and drawer.
  - Radii: 12px for the big floating surfaces and square buttons (brush panel, Save, Clear, stats drawer), 10px for cards and the HUD (prompt card, HUD, some stats panels), 8px for small panels and previews (zoom readout, rule line, prompt preview, stats tooltips), 6px for chips and buttons inside panels, 5px/7px/9px for a few small inner items, 50% for circles (cursor), 999px for pills. Keep to this scale: 12 / 10 / 8 / 6 for new work.
  - Shadows: `0 8px 32px rgba(0,0,0,0.1)` brush panel, `0 4px 16px rgba(0,0,0,0.1)` square buttons (`0 6px 20px rgba(0,0,0,0.15)` on hover), `0 4px 12px rgba(0,0,0,0.2)` HUD/zoom/rotation reset, `0 10px 30px rgba(0,0,0,0.35)` stats drawer.
  - Spacing: panels sit 24px from the screen edges (`left:24px`, `bottom:24px`, `right:24px`, `top:24px`).
  - Motion today: `transition: … 0.2s ease` (buttons), `0.3s ease` (`.ui-element`, `.toolbar`, via `!important`), `width 0.2s ease`, `90ms ease` (small hovers), `0.2s ease` (brush number), `animation: hud-count-flash 0.6s ease-out`, `animation: stats-drawer-enter 130ms ease-out`, and `cubic-bezier(0.22, 1, 0.36, 1)` at 1000ms (trace fade `css/base-and-toolbar.css` line 50, prompt slide `css/prompt-card.css` line 44). No JS file uses a CSS easing.
  - Other house rules already decided (record them): animations are neutral and identical every time; do NOT add `prefers-reduced-motion` handling (the user keeps Windows animation effects off; see `ART_TRAINER_IGNORE_SYSTEM_REDUCED_MOTION_PLAN.md`); no correctness feedback or progress gating in the UI.

## Changes

### 1. New file `docs/DESIGN_LANGUAGE.md`
Short, scannable (tables, not prose). Sections:
1. **How to use this file** — one line: new UI and animation must follow it; if a value here and the CSS disagree, tell the user.
2. **Colours** — the four variables above.
3. **Font** — the font stack and the sizes in use.
4. **Corner radii** — the scale 12 / 10 / 8 / 6 (+ 50% circles, 999px pills) with which surface uses which.
5. **Borders and surfaces** — dark translucent `--panel-bg`, 1px `--panel-border`, the shadows list, the 24px edge margin.
6. **Motion** — the rule in bold: **all animations and transitions use ease-out quart, `cubic-bezier(0.25, 1, 0.5, 1)`.** Define it once as a CSS custom property `--ease-out-quart` on `:root` (see change 2) and use `var(--ease-out-quart)`. Durations stay as chosen per element (90ms small hovers, 130ms popovers, 200ms panel/button changes, 300ms fades, 1000ms prompt slide and trace fade). Exception: `transition: none` for instant resets. Animations are identical every time; no `prefers-reduced-motion` handling.
7. **Layout notes worth keeping** — floating panels use the same border/radius/background; ui-hidden (F12) hides `.ui-element`s.
Do not add anything that is not true in the CSS today other than the ease-out quart rule.

### 2. `css/base-and-toolbar.css` — define the variable
In the existing `:root` block (lines 2–5) add `--ease-out-quart: cubic-bezier(0.25, 1, 0.5, 1);`.

### 3. Migrate existing easings (durations unchanged)
Replace the easing word or curve with `var(--ease-out-quart)` in exactly these places (grep first and report every line you change; there should be 17 occurrences across 6 files, minus `transition: none`):
- `css/base-and-toolbar.css`: line 50 (`cubic-bezier(0.22, 1, 0.36, 1)`), line 65 (`opacity 0.3s ease, transform 0.3s ease`), line 124 (`… width 0.2s ease`), lines 159 and 188 (the five-property button transitions).
- `css/prompt-card.css` line 44 (both `cubic-bezier(0.22, 1, 0.36, 1)` in the reference-frame transition).
- `css/hud.css`: line 42 (`90ms ease`), line 83 (`90ms ease`), line 151 (`0.6s ease-out`), line 156 (`opacity 0.2s ease`).
- `css/stats-drawer.css` line 42 (`130ms ease-out`).
- `css/stats-views.css` lines 75 and 130 (`90ms ease`).
- `css/utility-views.css` line 45 (`90ms ease`).
- Any other `ease`, `ease-out`, `ease-in-out` or `cubic-bezier` found by `grep -n "ease\|cubic-bezier" css/*.css index.html` (other than the new variable definition): change it the same way and report it. Leave `transition: none`, `animation: none` and `transition: none !important` alone.
- `@keyframes` keep their content; only `animation:` shorthand timing functions change.
Because custom properties are defined on `:root`, they work inside `!important` transition lines and `@media` blocks; the JS does not need changing. Do not touch JS.

### 4. `CLAUDE.md` (new, repo root)
Short file that makes Claude load the rules every session:
```
# Art Trainer

Offline-first vanilla-JS Canvas 2D drawing trainer. Runs by double-clicking index.html (file://). Classic scripts in a shared global scope, no ES modules, no build step.

@docs/DESIGN_LANGUAGE.md
@.agents/AGENTS.md
@docs/PROJECT_OVERVIEW.md

- New UI and animation must follow `docs/DESIGN_LANGUAGE.md` (radii, borders, font, ease-out quart for all motion).
- When you change a design value (radius, font, easing, colour, shadow), update `docs/DESIGN_LANGUAGE.md` in the same task.
- Plans live in `docs/implementation-plans/`.
```
(`@path` lines are Claude Code's file imports. `docs/PROJECT_OVERVIEW.md` is large; if the user does not want it loaded every session they can delete that line. Mention this in the report, do not decide it.)

### 5. `docs/PROJECT_OVERVIEW.md`
Add one line near the top (in the file's existing orientation/index area): "Design values (radii, font, borders, easing) live in `docs/DESIGN_LANGUAGE.md`." Report the line number. No other edits.

## Do NOT change
Durations, delays, `transition: none`, any JS, any selector, layout or colour. No tests, no commits.

## Rules for Haiku
Allowed files: `docs/DESIGN_LANGUAGE.md` (new), `CLAUDE.md` (new), `css/base-and-toolbar.css`, `css/prompt-card.css`, `css/hud.css`, `css/stats-drawer.css`, `css/stats-views.css`, `css/utility-views.css`, `docs/PROJECT_OVERVIEW.md`. If the CSS lines do not match the Facts, report the real lines and fix those instead; stop and report if something is unclear. Finish by pasting `grep -n "ease\|cubic-bezier" css/*.css` (the only remaining matches should be the variable definition and `var(--ease-out-quart)` uses).

## Hand test (user)
1. Everything animates as before in timing but with a quicker start and softer landing: brush panel width/dim, button hovers, prompt card slide, trace fade, stats drawer open, HUD count flash.
2. F12 still hides and shows the interface.
3. Open a new Claude session in the repo: it should know the design rules without being told (CLAUDE.md loaded).
