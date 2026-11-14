# Art Trainer — Light and type scale plan

Plan 1 of 3 in the "design it better" round. Do this one first.
Next: `ART_TRAINER_RECEDING_PANELS_PLAN.md` (it uses two variables this plan adds), then `ART_TRAINER_NAMING_CONSISTENCY_PLAN.md`.

## Why (user)

"Yes let's collapse them to ensure consistency. When collapsing them let's note down what those consistencies are in the document that highlights the current consistencies."

The stylesheets use about 25 different white fills and borders, about 30 different opacity values, 10 font sizes and 7 shadows, each typed by hand. This plan collapses them into a small set of named variables and writes the set down in `docs/DESIGN_LANGUAGE.md`.

This is CSS and docs only. No JavaScript changes. No new features.

## Facts (verified 2026-11-13)

- All variables live on `:root` at the top of `css/base-and-toolbar.css` (lines 1–7). Today there are five: `--bg-color`, `--text-color`, `--panel-bg`, `--panel-border`, `--ease-out-quart`.
- The other stylesheets load after `css/base-and-toolbar.css`, so they can use its variables.
- These class names appear in the CSS and nowhere in `index.html` or `js/` (searched): `tool-label`, `variation-inspector`, `variation-inspector-header`, `variation-samples`, `practice-secondary-total`, `hud-rows`, `variation-heatmaps`. No class name is built from pieces in the JavaScript. Their rules are unused.
- `js/app/07-stats-distributions.js` line 144 sets `bar.style.opacity` from data. That is why `.variation-bar-slot:hover .variation-bar` uses `opacity: 1 !important`. Leave both.
- `css/cursor-and-glide.css` has its own white and black values for the cursor ring and the glide indicator. They must stay readable over any drawing. This file is not changed.
- The green count flash (`@keyframes hud-count-flash` and `.hud-flash .hud-count` in `css/hud.css`) is not part of this plan. Leave it.

## Design: the scale

Everything below is one variable on `:root`. A rule may only use these.

**Fills and lines**

| Variable | Value | Replaces |
|---|---|---|
| `--panel-bg` (exists) | `rgba(20, 20, 20, 0.88)` | — |
| `--panel-bg-solid` | `rgba(18, 18, 18, 0.97)` | `rgba(18,18,18,.97)`, `rgba(8,8,8,0.96)` |
| `--surface-1` | `rgba(255, 255, 255, 0.04)` | white at .025, .035, .04, .045, .05 |
| `--surface-2` | `rgba(255, 255, 255, 0.08)` | white at .06, .07, .08, .085, .09, .095, .1, .11 (as a fill) |
| `--surface-3` | `rgba(255, 255, 255, 0.14)` | white at .12, .14 (as a fill) |
| `--divider` | `rgba(255, 255, 255, 0.06)` | white at .055, .06, .07 (row hairlines) |
| `--panel-border` (exists) | `rgba(255, 255, 255, 0.1)` | white at .07, .08, .09, .1, .12, .14 (as a border) |
| `--border-strong` | `rgba(255, 255, 255, 0.2)` | white at .16, .18, .3 |
| `--danger` | `#ff5555` | — |
| `--danger-surface` | `rgba(255, 85, 85, 0.12)` | `rgba(255,70,70,0.08)` |
| `--danger-surface-strong` | `rgba(255, 85, 85, 0.2)` | `rgba(255,50,50,0.2)`, `rgba(255,70,70,0.15)` |
| `--danger-border` | `rgba(255, 85, 85, 0.3)` | `rgba(255,50,50,0.3)`, `rgba(255,100,100,0.24)` |

**Opacity levels** (each old value goes to the nearest level)

| Variable | Value | Replaces |
|---|---|---|
| (none) | `1` | full strength; hover and selected states |
| `--opacity-secondary` | `0.85` | .75, .8, .85, .92 |
| `--opacity-muted` | `0.6` | .5, .55, .58, .6, .62, .64, .65, .68, .7, .72 |
| `--opacity-faint` | `0.4` | .3, .4, .42, .43, .45 (text) |
| `--opacity-mark` | `0.5` | .45, .55, .6 on chart bars and meter fills |
| `--opacity-mark-faint` | `0.12` | .12 on chart guide lines |
| `--opacity-rest` | `0.25` | the brush panel at rest |

**Text sizes**

| Variable | Value | Replaces |
|---|---|---|
| `--font-xs` | `10px` | 9px, 10px |
| `--font-sm` | `11px` | 11px, 12px |
| `--font-md` | `13px` | 13px, 14px |
| `--font-lg` | `19px` | 18px, 19px, 20px |
| `--font-xl` | `30px` | 30px |

Weights: only `400` and `600` (500 becomes 400; 650 becomes 600).

**Shadows**

| Variable | Value | Replaces |
|---|---|---|
| `--shadow-panel` | `0 4px 12px rgba(0, 0, 0, 0.2)` | the brush panel, Save, Clear, HUD, zoom readout, rotation reset, tooltip and storage warning shadows |
| `--shadow-raised` | `0 10px 30px rgba(0, 0, 0, 0.35)` | the stats drawer and prompt card shadows |

**Radii** stay as plain numbers on the scale 12 / 10 / 8 / 6. The strays move onto it: 5px → 6px, 7px → 6px, 9px → 8px.

**Left as they are (exceptions, written into the design doc in Change 8):** `css/cursor-and-glide.css`; the green count flash; the empty heatmap cell (`opacity: 0.055`); the red storage warning background; opacities set from data (`var(--heat-opacity, 0.25)`, `var(--direction-opacity, 0.45)`, and the inline bar opacity); values drawn by JavaScript on the canvas or in SVG.

## Changes

Do the changes in order, one file at a time. In every table, the left column is the exact text that is in the file now (inside the named rule), and the right column is what it becomes. Change nothing else in the rule.

### 1. `css/base-and-toolbar.css`

**1a.** Replace the whole `:root { … }` block (lines 1–7) with:

```css
:root {
  /* Colours */
  --bg-color: #000000;
  --text-color: #ffffff;
  --panel-bg: rgba(20, 20, 20, 0.88);
  --panel-bg-solid: rgba(18, 18, 18, 0.97);
  --surface-1: rgba(255, 255, 255, 0.04);
  --surface-2: rgba(255, 255, 255, 0.08);
  --surface-3: rgba(255, 255, 255, 0.14);
  --divider: rgba(255, 255, 255, 0.06);
  --panel-border: rgba(255, 255, 255, 0.1);
  --border-strong: rgba(255, 255, 255, 0.2);
  --danger: #ff5555;
  --danger-surface: rgba(255, 85, 85, 0.12);
  --danger-surface-strong: rgba(255, 85, 85, 0.2);
  --danger-border: rgba(255, 85, 85, 0.3);
  /* Opacity levels */
  --opacity-secondary: 0.85;
  --opacity-muted: 0.6;
  --opacity-faint: 0.4;
  --opacity-mark: 0.5;
  --opacity-mark-faint: 0.12;
  --opacity-rest: 0.25;
  /* Text sizes */
  --font-xs: 10px;
  --font-sm: 11px;
  --font-md: 13px;
  --font-lg: 19px;
  --font-xl: 30px;
  /* Shadows */
  --shadow-panel: 0 4px 12px rgba(0, 0, 0, 0.2);
  --shadow-raised: 0 10px 30px rgba(0, 0, 0, 0.35);
  /* Motion */
  --ease-out-quart: cubic-bezier(0.25, 1, 0.5, 1);
}
```

**1b.** Edits:

| Rule | Now | Becomes |
|---|---|---|
| `#trace-reference-layer` | `color: #ffffff;` | `color: var(--text-color);` |
| `#trace-reference-layer.trace-in-front` | `color: #ffffff;` | `color: var(--text-color);` |
| `.toolbar` | `box-shadow: 0 8px 32px rgba(0, 0, 0, 0.1);` | `box-shadow: var(--shadow-panel);` |
| `.top-left-save` | `box-shadow: 0 4px 16px rgba(0, 0, 0, 0.1);` | `box-shadow: var(--shadow-panel);` |
| `.top-left-save:hover` | `background: rgba(255, 255, 255, 0.1);` | `background: var(--surface-2);` |
| `.top-left-save:hover` | `box-shadow: 0 6px 20px rgba(0, 0, 0, 0.15);` | delete this line |
| `.top-left-clear` | `box-shadow: 0 4px 16px rgba(0, 0, 0, 0.1);` | `box-shadow: var(--shadow-panel);` |
| `.top-left-clear:hover` | `background: rgba(255, 50, 50, 0.2);` | `background: var(--danger-surface-strong);` |
| `.top-left-clear:hover` | `color: #ff5555;` | `color: var(--danger);` |
| `.top-left-clear:hover` | `border-color: rgba(255, 50, 50, 0.3);` | `border-color: var(--danger-border);` |
| `.top-left-clear:hover` | `box-shadow: 0 6px 20px rgba(0, 0, 0, 0.15);` | delete this line |

**1c.** Delete the whole unused rule `.tool-label { … }` (8 lines, between `.tool-group` and `.top-left-save`).

### 2. `css/hud.css`

| Rule | Now | Becomes |
|---|---|---|
| `.shape-hud` | `box-shadow: 0 4px 12px rgba(0,0,0,0.2);` | `box-shadow: var(--shadow-panel);` |
| `.hud-utility-button` | `opacity: 0.55;` | `opacity: var(--opacity-muted);` |
| `.hud-utility-button:hover, …:focus-visible, ….is-selected` | `background: rgba(255,255,255,0.07);` | `background: var(--surface-2);` |
| same rule | `border-color: rgba(255,255,255,0.08);` | `border-color: var(--panel-border);` |
| `.hud-group-label` | `font-size: 9px;` | `font-size: var(--font-xs);` |
| `.hud-group-label` | `letter-spacing: 0.09em;` | `letter-spacing: 0.1em;` |
| `.hud-group-label` | `opacity: 0.4;` | `opacity: var(--opacity-faint);` |
| `.hud-tile, .hud-row` | `border-radius: 7px;` | `border-radius: 6px;` |
| `.hud-tile, .hud-row` | `background: rgba(255,255,255,0.035);` | `background: var(--surface-1);` |
| `.hud-tile .hud-count { font-size: 14px; }` | the whole rule | delete the rule |
| `.hud-rows, .hud-group > .hud-row { width: 100%; }` | the selector `.hud-rows,` (and the line break after it) | selector becomes `.hud-group > .hud-row` only |
| `.hud-row-label` | `font-size: 11px; opacity: 0.6;` | `font-size: var(--font-sm); opacity: var(--opacity-muted);` |
| `.hud-icon` | `opacity: 0.85;` | `opacity: var(--opacity-secondary);` |
| `.hud-count` | `font-size: 13px;` | `font-size: var(--font-md);` |
| `.shape-stat-button:hover, …:focus-visible, ….is-selected` | `background: rgba(255,255,255,0.08);` | `background: var(--surface-2);` |
| same rule | `border-color: rgba(255,255,255,0.08);` | `border-color: var(--panel-border);` |
| `.shape-stat-button.is-selected` | `background: rgba(255,255,255,0.12);` | `background: var(--surface-3);` |
| `.shape-stat-button.is-selected` | `border-color: rgba(255,255,255,0.14);` | `border-color: var(--panel-border);` |
| `.size-fill` | `background:#ffffff;` | `background:var(--text-color);` |
| `.size-display-inverted` | `color:#000000;` | `color:var(--bg-color);` |
| `.size-number` | `font-size:18px;` | `font-size:var(--font-lg);` |
| `.size-unit` | `font-size:11px; font-weight:500;` | `font-size:var(--font-sm); font-weight:400;` |
| `.size-unit` | `opacity:.75;` | `opacity:var(--opacity-secondary);` |
| `body:not(.ui-hidden) .toolbar:not(.is-expanded)` (inside `@media (hover: hover)`) | `opacity:0.25;` | `opacity:var(--opacity-rest);` |
| `.zoom-indicator` | `font-size: 12px;` | `font-size: var(--font-sm);` |
| `.zoom-indicator` | `opacity: 0.8;` | `opacity: var(--opacity-secondary);` |
| `.zoom-indicator` | `box-shadow: 0 4px 12px rgba(0,0,0,0.2);` | `box-shadow: var(--shadow-panel);` |
| `.rule-line` (one long line) | `font-size:12px;` | `font-size:var(--font-sm);` |
| `.rule-line` (same line) | `opacity:.5;` | `opacity:var(--opacity-muted);` |
| `.rule-line.has-rule` | `opacity:.85;` | `opacity:var(--opacity-secondary);` |
| `.rule-line-count` | `opacity:.7;` | `opacity:var(--opacity-muted);` |
| `.rotation-reset-btn` | `box-shadow: 0 4px 12px rgba(0,0,0,0.2);` | `box-shadow: var(--shadow-panel);` |
| `.rotation-reset-btn:hover` | `background: rgba(255, 255, 255, 0.1);` | `background: var(--surface-2);` |

Do not touch `@keyframes hud-count-flash` or `.hud-flash .hud-count`.

### 3. `css/prompt-card.css`

| Rule | Now | Becomes |
|---|---|---|
| `.prompt-card` | `background: rgba(18,18,18,.97);` | `background: var(--panel-bg-solid);` |
| `.prompt-card` | `box-shadow: 0 12px 38px rgba(0,0,0,.3);` | `box-shadow: var(--shadow-raised);` |
| `.prompt-title` | `font-size:13px;` | `font-size:var(--font-md);` |
| `.prompt-mode-button, .prompt-primary-button, .prompt-secondary-button` | `border:1px solid rgba(255,255,255,.09);` | `border:1px solid var(--panel-border);` |
| same rule | `background:rgba(255,255,255,.045);` | `background:var(--surface-1);` |
| `.prompt-mode-button` | `font-size:10px;` | `font-size:var(--font-xs);` |
| `.prompt-mode-button` | `opacity:.58;` | `opacity:var(--opacity-muted);` |
| `.prompt-mode-button[aria-pressed="true"], …:hover, …:focus-visible` | `background:rgba(255,255,255,.09);` | `background:var(--surface-2);` |
| `.prompt-primary-button` | `font-size:11px;` | `font-size:var(--font-sm);` |
| `.prompt-secondary-button` | `font-size:10px; opacity:.65;` | `font-size:var(--font-xs); opacity:var(--opacity-muted);` |
| `.prompt-primary-button:hover, … .prompt-secondary-button:focus-visible` | `background:rgba(255,255,255,.095);` | `background:var(--surface-2);` |
| `.prompt-reference` | `background:rgba(255,255,255,.025);` | `background:var(--surface-1);` |
| `.prompt-approximation` | `font-size:10px;` | `font-size:var(--font-xs);` |
| `.prompt-approximation` | `opacity:.55;` | `opacity:var(--opacity-muted);` |
| `.prompt-trace-toggle[aria-pressed="true"]` | `background:rgba(255,255,255,.1);` | `background:var(--surface-2);` |
| `.prompt-chip-count` | `font-size:9px;` | `font-size:var(--font-xs);` |
| `.prompt-chip-count` | `opacity:.62;` | `opacity:var(--opacity-muted);` |
| `.prompt-completed summary` | `font-size:10px;` | `font-size:var(--font-xs);` |
| `.prompt-completed summary` | `opacity:.7;` | `opacity:var(--opacity-muted);` |
| `.prompt-tally` | `font-size:10px;` | `font-size:var(--font-xs);` |
| `.prompt-tally-row` | `opacity:.8;` | `opacity:var(--opacity-secondary);` |
| `.prompt-secondary-button:disabled` | `opacity:.3;` | `opacity:var(--opacity-faint);` |
| `#utility-randomizer { font-size:14px; }` | the whole rule | delete the rule (the button holds only an icon with a fixed size) |

### 4. `css/stats-drawer.css`

| Rule | Now | Becomes |
|---|---|---|
| `.stats-drawer` | `background: rgba(18, 18, 18, 0.97);` | `background: var(--panel-bg-solid);` |
| `.stats-drawer` | `box-shadow: 0 10px 30px rgba(0,0,0,0.35);` | `box-shadow: var(--shadow-raised);` |
| `.stats-drawer-header` | `border-bottom: 1px solid rgba(255,255,255,0.07);` | `border-bottom: 1px solid var(--divider);` |
| `.stats-subnav` | `border-radius: 9px;` | `border-radius: 8px;` |
| `.stats-subnav` | `background: rgba(255,255,255,0.05);` | `background: var(--surface-1);` |
| `.stats-subnav-button, .stats-map-mode-button` | `background: rgba(255,255,255,0.035);` | `background: var(--surface-1);` |
| same rule | `font-size: 10px;` | `font-size: var(--font-xs);` |
| same rule | `opacity: 0.62;` | `opacity: var(--opacity-muted);` |
| `.stats-subnav-button:hover, … .stats-map-mode-button.is-selected` (six selectors) | `background: rgba(255,255,255,0.08);` | `background: var(--surface-2);` |
| same rule | `border-color: rgba(255,255,255,0.08);` | `border-color: var(--panel-border);` |
| `.stats-subnav .stats-subnav-button` | `border-radius: 7px;` | `border-radius: 6px;` |
| same rule | `font-size: 11px;` | `font-size: var(--font-sm);` |
| same rule | `opacity: 0.55;` | `opacity: var(--opacity-muted);` |
| `.stats-subnav .stats-subnav-button:hover, …:focus-visible` | `opacity: 0.9; background: rgba(255,255,255,0.06);` | `opacity: 1; background: var(--surface-2);` |
| `.stats-subnav .stats-subnav-button.is-selected` | `background: rgba(255,255,255,0.14);` | `background: var(--surface-3);` |
| `.stats-drawer-content` | `scrollbar-color: rgba(255,255,255,0.18) transparent;` | `scrollbar-color: var(--border-strong) transparent;` |
| `.stats-total-row` | `border-bottom: 1px solid rgba(255,255,255,0.06);` | `border-bottom: 1px solid var(--divider);` |
| `.stats-total-row` | `font-size: 12px;` | `font-size: var(--font-sm);` |
| `.stats-total-label` | `opacity: 0.62;` | `opacity: var(--opacity-muted);` |
| `.stats-total-value` | `font-size: 14px;` | `font-size: var(--font-md);` |
| `.stats-total-row.is-hero .stats-total-value` | `font-size: 30px;` | `font-size: var(--font-xl);` |
| same rule | `font-weight: 650;` | `font-weight: 600;` |
| `.stats-drawer .variation-section-head` | `font-size: 10px;` | `font-size: var(--font-xs);` |
| `.stats-drawer .variation-section-head > :first-child` | `opacity: 0.58;` | `opacity: var(--opacity-muted);` |
| `.stats-drawer .variation-range` | `font-size: 10px;` | `font-size: var(--font-xs);` |
| `.stats-drawer .variation-range` | `opacity: 0.4;` | `opacity: var(--opacity-faint);` |
| `.stats-overview-note` | `font-size: 10px;` | `font-size: var(--font-xs);` |
| `.stats-overview-note` | `opacity: 0.42;` | `opacity: var(--opacity-faint);` |
| `.stats-map-header` | `font-size: 10px;` | `font-size: var(--font-xs);` |
| `.stats-map-header` | `opacity: 0.64;` | `opacity: var(--opacity-muted);` |

Do not touch the `@media (prefers-reduced-motion: reduce)` block in this file (see "Do NOT change").

### 5. `css/stats-views.css`

**5a. Remove unused rules.**

- Delete the rule `.variation-inspector { … }` and the rule `.variation-inspector[hidden] { display: none; }`.
- In the grouped rule that starts `.variation-inspector-header,` / `.variation-section-head,` / `.variation-samples {`, keep only `.variation-section-head {` as the selector. Keep its four declarations.
- Delete the rule `.variation-samples { … }` (the one with `margin-top: 12px;`).
- Delete the first `@media (max-width: 640px) { .variation-inspector { … } }` block (it holds only `.variation-inspector`). Keep the second `@media (max-width: 640px)` block at the end of the file (it holds `.direction-rose`).
- Delete the rule `.practice-secondary-total { … }`. Keep the comment above it.
- Delete the rule `.variation-heatmaps { … }`.

**5b. Edits.**

| Rule | Now | Becomes |
|---|---|---|
| `.storage-warning` | `color: white;` | `color: var(--text-color);` |
| `.storage-warning` | `font-size: 14px;` | `font-size: var(--font-md);` |
| `.storage-warning` | `box-shadow: 0 4px 12px rgba(0,0,0,0.3);` | `box-shadow: var(--shadow-panel);` |
| `.variation-eyebrow` | `font-size: 10px;` | `font-size: var(--font-xs);` |
| `.variation-eyebrow` | `opacity: 0.45;` | `opacity: var(--opacity-faint);` |
| `.variation-title` | `font-size: 19px;` | `font-size: var(--font-lg);` |
| `.variation-title` | `font-weight: 650;` | `font-weight: 600;` |
| `.variation-close` | `background: transparent;` (the first of its two `background` lines) | delete this line |
| `.variation-close` | `opacity: 0.65;` | `opacity: var(--opacity-muted);` |
| `.variation-close` | `font-size: 20px;` | `font-size: var(--font-lg);` |
| `.variation-close` | `background: rgba(255,255,255,0.05);` | `background: var(--surface-1);` |
| `.variation-close:hover, .variation-close:focus-visible` | `background: rgba(255,255,255,0.11);` | `background: var(--surface-2);` |
| `.variation-section-head` (the rule with `align-items: baseline;`) | `font-size: 13px;` | `font-size: var(--font-md);` |
| `.variation-range` | `font-size: 11px;` | `font-size: var(--font-sm);` |
| `.variation-range` | `opacity: 0.6;` | `opacity: var(--opacity-muted);` |
| `.variation-bars` | `border-bottom: 1px solid rgba(255,255,255,0.1);` | `border-bottom: 1px solid var(--panel-border);` |
| `.variation-bar` | `opacity: 0.45;` | `opacity: var(--opacity-mark);` |
| `.variation-bar-tooltip` | `border-radius: 5px;` | `border-radius: 6px;` |
| `.variation-bar-tooltip` | `background: rgba(8, 8, 8, 0.96);` | `background: var(--panel-bg-solid);` |
| `.variation-bar-tooltip` | `border: 1px solid rgba(255,255,255,0.16);` | `border: 1px solid var(--border-strong);` |
| `.variation-bar-tooltip` | `font-size: 11px;` | `font-size: var(--font-sm);` |
| `.variation-bar-tooltip` | `box-shadow: 0 4px 12px rgba(0,0,0,0.28);` | `box-shadow: var(--shadow-panel);` |
| `.variation-empty` | `font-size: 11px;` | `font-size: var(--font-sm);` |
| `.variation-empty` | `opacity: 0.45;` | `opacity: var(--opacity-faint);` |
| `.variation-rotation-mode-label` | `font-size: 11px;` | `font-size: var(--font-sm);` |
| `.variation-rotation-mode-label` | `opacity: 0.65;` | `opacity: var(--opacity-muted);` |
| `.coverage-row` | `font-size: 12px;` | `font-size: var(--font-sm);` |
| `.coverage-meter` | `background: rgba(255,255,255,0.07);` | `background: var(--surface-2);` |
| `.coverage-meter > i` | `opacity: 0.6;` | `opacity: var(--opacity-mark);` |
| `.coverage-row-label` | `opacity: 0.72;` | `opacity: var(--opacity-muted);` |
| `.coverage-row-value` | `opacity: 0.92;` | `opacity: var(--opacity-secondary);` |
| `.coverage-note` | `font-size: 10px;` | `font-size: var(--font-xs);` |
| `.coverage-note` | `opacity: 0.42;` | `opacity: var(--opacity-faint);` |
| `.heatmap-label` | `font-size: 10px;` | `font-size: var(--font-xs);` |
| `.heatmap-label` | `opacity: 0.62;` | `opacity: var(--opacity-muted);` |
| `.direction-rose-baseline` | `opacity: 0.12;` | `opacity: var(--opacity-mark-faint);` |
| `.direction-spoke` | `opacity: 0.12;` | `opacity: var(--opacity-mark-faint);` |
| `.angle-coverage-row` | `font-size: 11px;` | `font-size: var(--font-sm);` |
| `.angle-coverage-label` | `opacity: 0.6;` | `opacity: var(--opacity-muted);` |
| `.angle-coverage-track` | `background: rgba(255,255,255,0.07);` | `background: var(--surface-2);` |
| `.angle-coverage-fill` | `opacity: 0.55;` | `opacity: var(--opacity-mark);` |
| `.angle-coverage-count` | `opacity: 0.72;` | `opacity: var(--opacity-muted);` |

Leave as they are: `.storage-warning` `background-color`, `.heatmap-cell` `opacity: 0.055`, `.heatmap-cell.has-data`, `.direction-spoke.has-data`, `.variation-bar-slot:hover .variation-bar`, and every `border-radius` of `2px 2px 0 0`, `1px`, `50%` or `999px`.

### 6. `css/utility-views.css`

| Rule | Now | Becomes |
|---|---|---|
| `.history-bar` | `opacity: 0.45;` | `opacity: var(--opacity-mark);` |
| `.history-bar-slot:hover .history-bar` | `opacity: 0.9;` | `opacity: 1;` |
| `.settings-message` | `background: rgba(255,255,255,0.05);` | `background: var(--surface-1);` |
| `.settings-message` | `font-size: 10px;` | `font-size: var(--font-xs);` |
| `.settings-message` | `opacity: 0.75;` | `opacity: var(--opacity-secondary);` |
| `.settings-reset-row` | `border-bottom: 1px solid rgba(255,255,255,0.055);` | `border-bottom: 1px solid var(--divider);` |
| `.settings-reset-label` | `font-size: 11px;` | `font-size: var(--font-sm);` |
| `.settings-reset-description` | `font-size: 9px;` | `font-size: var(--font-xs);` |
| `.settings-reset-description` | `opacity: 0.43;` | `opacity: var(--opacity-faint);` |
| `.settings-reset-group > summary` | `font-size: 13px;` | `font-size: var(--font-md);` |
| `.settings-reset-group > summary` | `opacity: 0.85;` | `opacity: var(--opacity-secondary);` |
| `.shortcuts-view .variation-section-head` | `opacity: 0.4;` | `opacity: var(--opacity-faint);` |
| `.shortcuts-view .shortcut-dim` | `opacity: 0.4;` | `opacity: var(--opacity-faint);` |
| `.rules-textarea` | `border:1px solid rgba(255,255,255,.12);` | `border:1px solid var(--panel-border);` |
| `.rules-textarea` | `background:rgba(255,255,255,.04);` | `background:var(--surface-1);` |
| `.rules-textarea` | `font-size:11px;` | `font-size:var(--font-sm);` |
| `.rules-textarea:focus` | `border-color:rgba(255,255,255,.3);` | `border-color:var(--border-strong);` |
| `.rules-past-row` | `border-top:1px solid rgba(255,255,255,.06);` | `border-top:1px solid var(--divider);` |
| `.rules-past-text` | `font-size:11px;` | `font-size:var(--font-sm);` |
| `.rules-past-meta` | `font-size:9px; opacity:.5;` | `font-size:var(--font-xs); opacity:var(--opacity-muted);` |
| `.settings-option-row` | `font-size:10px;` | `font-size:var(--font-xs);` |
| `.settings-trace-slider-copy` | `font-size:10px;` | `font-size:var(--font-xs);` |
| `.settings-trace-slider-copy output` | `opacity:.68;` | `opacity:var(--opacity-muted);` |
| `.settings-trace-slider` | `accent-color:#b59cff;` | `accent-color:var(--text-color);` |
| `.settings-button` | `border: 1px solid rgba(255,255,255,0.09);` | `border: 1px solid var(--panel-border);` |
| `.settings-button` | `border-radius: 5px;` | `border-radius: 6px;` |
| `.settings-button` | `background: rgba(255,255,255,0.045);` | `background: var(--surface-1);` |
| `.settings-button` | `font-size: 9px;` | `font-size: var(--font-xs);` |
| `.settings-button` | `opacity: 0.62;` | `opacity: var(--opacity-muted);` |
| `.settings-button:hover, .settings-button:focus-visible` | `background: rgba(255,255,255,0.085);` | `background: var(--surface-2);` |
| `.settings-button.is-danger` | `border-color: rgba(255,100,100,0.24);` | `border-color: var(--danger-border);` |
| `.settings-button.is-danger` | `background: rgba(255,70,70,0.08);` | `background: var(--danger-surface);` |
| `.settings-button.is-danger:hover, …:focus-visible` | `background: rgba(255,70,70,0.15);` | `background: var(--danger-surface-strong);` |
| `.relationship-pair-row` | `border-radius: 5px;` | `border-radius: 6px;` |
| `.relationship-pair-row` | `font-size: 10px;` | `font-size: var(--font-xs);` |
| `.relationship-pair-row` | `opacity: 0.62;` | `opacity: var(--opacity-muted);` |
| `.relationship-pair-row:hover, …:focus-visible, ….is-selected` | `background: rgba(255,255,255,0.06);` | `background: var(--surface-2);` |
| same rule | `border-color: rgba(255,255,255,0.07);` | `border-color: var(--panel-border);` |
| `.relationship-composition` | `font-size: 12px;` | `font-size: var(--font-sm);` |

### 7. Check by searching

After all edits, search the `css/` folder (all seven files). Each search must give exactly the leftovers listed. If a search shows anything else, fix that line using the tables in "Design: the scale", then search again.

| Search for (regular expression) | The only matches allowed |
|---|---|
| `font-size` | every match contains `var(--font-` |
| `font-weight: ?(500\|650)` | none |
| `rgba\(255` | the nine variable lines in `:root`; four lines in `css/cursor-and-glide.css`; `.storage-warning` `background-color` |
| `rgba\((8\|18\|20),` | the two variable lines in `:root` |
| `#[0-9a-fA-F]{6}` | `--bg-color`, `--text-color` and `--danger` in `:root`; `#4ade80` in `@keyframes hud-count-flash` |
| `opacity: ?0?\.[0-9]` | `.heatmap-cell` (`opacity: 0.055`) |
| `border-radius: ?(5\|7\|9)px` | none |
| `box-shadow` | lines with `var(--shadow-`; the two `transition:` lines of `.top-left-save` and `.top-left-clear`; `box-shadow:none` on the two slider thumbs in `css/hud.css`; four lines in `css/cursor-and-glide.css`; `.heatmap-cell:hover` (`0 0 0 1px currentColor`) |
| `tool-label\|variation-inspector\|variation-samples\|practice-secondary-total\|hud-rows\|variation-heatmaps` | none |

### 8. `docs/DESIGN_LANGUAGE.md`

Replace sections 1 to 5 (from the line `## 1. How to use this file` down to the line just before `## 6. Motion`) with the text below. Leave sections 6 and 7 exactly as they are. Then add section 8 at the end of the file.

Sections 1 to 5:

```markdown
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

`--opacity-rest` (`0.25`) is the strength of a panel at rest (the brush panel when the mouse is away).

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
```

Section 8, added at the end of the file:

```markdown
## 8. Exceptions

These keep their own values on purpose. Do not copy them into new work.

- **Cursor and glide indicator** (`css/cursor-and-glide.css`): their own white and black values, so they stay readable over any drawing.
- **Count flash** (`@keyframes hud-count-flash` in `css/hud.css`): green `#4ade80`, 0.6s.
- **Storage warning:** red background `rgba(255, 50, 50, 0.9)`.
- **Empty heatmap cell:** `opacity: 0.055`.
- **Opacity set from data:** heatmap cells (`--heat-opacity`), direction spokes (`--direction-opacity`) and distribution bars (set in `js/app/07-stats-distributions.js`).
- **Drawn by JavaScript:** colours and sizes used on the canvas and inside generated SVG (prompt previews, charts, the stroke ripple) are set in the scripts, not by these variables.
```

### 9. `docs/PROJECT_OVERVIEW.md`

One edit, in section 7, the table "Which stylesheet holds what". Report it.

- Find the row that starts `| \`css/base-and-toolbar.css\` | base page, canvas,`.
- Change `base page, canvas,` to `the design variables (\`:root\`, listed in \`docs/DESIGN_LANGUAGE.md\`), base page, canvas,`. Leave the rest of the row.

## Do NOT change

- Any `.js` file, `index.html`, `config.js`.
- `css/cursor-and-glide.css`.
- `@keyframes hud-count-flash` and `.hud-flash .hud-count`.
- The two `@media (prefers-reduced-motion …)` blocks (`css/stats-drawer.css`, `css/prompt-card.css`). The design doc says not to add such handling; whether to remove these two is the owner's decision, not part of this plan.
- Any `transition`, `animation`, duration or easing.
- Any size, position, padding, gap or `z-index`.
- Any selector or declaration not named in the tables above.
- Sections 6 and 7 of `docs/DESIGN_LANGUAGE.md`.

## Rules for Haiku

- Allowed files: `css/base-and-toolbar.css`, `css/hud.css`, `css/prompt-card.css`, `css/stats-drawer.css`, `css/stats-views.css`, `css/utility-views.css`, `docs/DESIGN_LANGUAGE.md`, `docs/PROJECT_OVERVIEW.md`. Nothing else.
- Work one numbered change at a time, in order.
- If a "Now" text is not in the file exactly as written (spacing may differ slightly, e.g. `rgba(255,255,255,.09)` against `rgba(255, 255, 255, 0.09)`; that is fine), match by the rule name and the property. If the rule itself is missing or holds a different value, stop and report.
- No tests to run or add. No commits.
- Finish with the searches in Change 7 and report each result.

## Hand test (user)

Nothing should move or change size by more than a pixel or two. Look for these:

1. Open `index.html`. The brush panel, Save, Clear, HUD, zoom readout and rule line look the same as before at a glance.
2. Hover Save: it lightens and lifts; hover Clear: it turns red. Neither changes its shadow.
3. HUD: the group labels ("Shapes", "Practice") are 1px larger; the three shape counts are 1px smaller and now match the Strokes, Distance and Corners counts. Hover and select a row: selected is clearly brighter than hovered.
4. Open the prompt card: chips, Start practice and Completed read as before. Start a prompt: Trace, Stop, Skip, the percentage.
5. Open each drawer view (a shape, Line directions, Corner angles, History, Relationships, Settings, Shortcuts, Rules & notes). Text is readable everywhere; nothing wraps or overflows that did not before; row lines are all the same faint line.
6. Settings → Tracing: both sliders are white, not purple.
7. Settings → Reset data: press Reset on a row: the confirming Reset button is red-tinted; Cancel.
8. Hover a bar in a Distribution view: the tooltip has the same dark fill as the drawer.
9. Narrow the window to about 400 px wide, then make it about 400 px high: no horizontal page scroll and no overlap that was not there before.
10. F12 hides and shows everything as before.

## Prompt for Haiku

```text
You are working in the repo at C:\Users\taifalbadri\Desktop\art-trainer (Art Trainer: vanilla JS, classic scripts, no ES modules, no build step, runs from file://).

Follow the plan in docs/implementation-plans/ART_TRAINER_LIGHT_AND_TYPE_SCALE_PLAN.md exactly.

- Read the whole plan first, then do the numbered Changes in order, one at a time.
- This task is CSS and docs only. Change only the files the plan allows. Do not touch any .js file, index.html or css/cursor-and-glide.css.
- In each table, "Now" is the text inside the named rule today and "Becomes" is the replacement. Change nothing else in the rule.
- If a rule is missing or holds a different value than the plan says, stop and report it. Do not guess.
- Do not run or add tests. Do not commit. Do not make unrelated changes or clean-ups.
- When done, run the searches in Change 7 and report each result, then list every file you changed.
```
