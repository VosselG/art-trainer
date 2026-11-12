# Art Trainer — Rules & notes: spacing, scrollbar and "No data yet" fixes

## Why (user, from a screenshot of the Rules & notes drawer)
1. The "Current rule" and "Insights" headings sit directly on top of their text boxes (no gap).
2. The drawer's scrollbar runs right against the content, so it looks like a vertical line cutting through the heading counts (`0`, `1`), the boxes and the list rows.
3. "No data yet" hangs as a separate small line under the Add insight button. Every other drawer view shows it at the right end of the section heading instead (for example Size, Proportion), so this one looks misaligned.

## Changes

### 1. `css/utility-views.css`
- In the existing `.rules-textarea { ... }` rule, add `display:block; margin-top:8px;` (a textarea is inline by default, which also leaves a small gap underneath). Do not change anything else in that rule.
- Add on a new line after `.rules-textarea:focus { ... }`:

      .stats-drawer-content.rules-view { padding-right:14px; }

  (The base `.stats-drawer-content` rule in `css/stats-drawer.css` has `padding-right:4px` and a stable scrollbar gutter. This view-only rule moves the content away from the scrollbar. Do NOT edit `stats-drawer.css`; other views stay exactly as they are.)

### 2. `js/app/11-stats-drawer.js`
In the `'rules'` branch of `renderStatsDrawer`, add one line before `renderRulesView(content);`:

      content.classList.add('rules-view');

(Same pattern as the `'shortcuts'` branch right above it, which adds `shortcuts-view`.)

### 3. `js/app/19-rules-notes.js`
- Insights section: change `createStatsSection('Insights', String(insights.length))` so the right-hand heading text is the count when there are insights and `No data yet` when there are none:
  `createStatsSection('Insights', insights.length ? String(insights.length) : 'No data yet')`.
  Then delete the line `if (!insights.length) insightSection.appendChild(createStatsElement('div', 'rules-past-meta', 'No data yet'));`.
- Past rules section: same change: `createStatsSection('Past rules', past.length ? String(past.length) : 'No data yet')`, and delete the line `if (!past.length) pastSection.appendChild(createStatsElement('div', 'rules-past-meta', 'No data yet'));`.
- Do not change anything else in this file.

## Do NOT change
Other drawer views, `stats-drawer.css`, any other CSS rule, rules/insights logic or storage, any other JS. No tests, no commits.

## Rules for Haiku
Allowed files: `css/utility-views.css`, `js/app/11-stats-drawer.js`, `js/app/19-rules-notes.js`. If the code does not match this description, stop and report instead of guessing. Run `node --check` on the two JS files and report.

## Hand test (user)
1. Open Rules & notes with no rule and no insights: there is a visible gap between "Current rule" and its box, and between "Insights" and its box. The right end of the Insights and Past rules headings says `No data yet` (dim), and there are no extra "No data yet" lines under them.
2. The scrollbar (shown when the drawer is tall enough to scroll) no longer touches the boxes, headings or counts. Content has a clear gap before it.
3. Add an insight and stop a rule: the headings show the counts (`1`, `1`) at the right end as before.
4. Open Settings, Shape stats and Shortcuts: they look exactly as before (no change in their widths or spacing).
