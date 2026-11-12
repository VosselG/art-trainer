# Art Trainer — Shortcuts panel: dimmer titles, dim separators instead of "or"

## Why (user, from a screenshot)
The Shortcuts list is too busy. Make the section titles (Drawing, Move around, Interface) dimmer, and replace the word "or" with a quiet
separator so the actual keys stand out. Layout, rows and behaviour stay the same.

## Changes

### 1. `js/app/11-stats-drawer.js` — `renderShortcutsView` and its renderStatsDrawer branch
- In the `shortcuts` branch of `renderStatsDrawer` add `content.classList.add('shortcuts-view');` (before `renderShortcutsView(content)`).
  (`content.className` is reset on every render, so the class never leaks to other views.)
- Replace the row texts and the row builder. New data (same three groups, same order):

      ['Drawing', [
        ['Draw', 'Mouse / pen drag'],
        ['Draw (touch)', 'One finger'],
        ['Clear canvas', 'Ctrl/Cmd + Z (no undo)']
      ]],
      ['Move around', [
        ['Pan', 'Space / E + drag'],
        ['Pan with mouse', 'Middle / right button + drag'],
        ['Zoom', 'Wheel / [ ] / - +'],
        ['Glide mode', 'Middle / right click (Esc leaves)'],
        ['Touch', 'Two fingers · pan, pinch, twist']
      ]],
      ['Interface', [
        ['Hide or show interface', 'F12'],
        ['Close a panel', 'Esc'],
        ['This list', '?']
      ]]

- Add a small helper above `renderShortcutsView`:

      function appendShortcutRow(section, action, keys) {
        const row = createStatsElement('div', 'stats-total-row');
        row.appendChild(createStatsElement('span', 'stats-total-label', action));
        const value = createStatsElement('strong', 'stats-total-value');
        for (const part of String(keys).split(/( [\/+·] |\([^)]*\))/)) {
          if (!part) continue;
          value.appendChild(/^( [\/+·] |\()/.test(part) ? createStatsElement('span', 'shortcut-dim', part) : document.createTextNode(part));
        }
        row.appendChild(value);
        section.appendChild(row);
      }

  (The regular expression splits on a spaced `/`, `+` or `·`, and on a `( ... )` note; those pieces become dim spans, everything else stays normal text.)
  In `renderShortcutsView` replace `appendStatsTotal(section, action, keys)` with `appendShortcutRow(section, action, keys)`. Nothing else in the file changes.

### 2. `css/style.css` (add next to the `.settings-reset-group` rules)

    .shortcuts-view .variation-section-head { opacity: 0.4; }
    .shortcuts-view .shortcut-dim { opacity: 0.4; font-weight: 400; }

(Section titles drop to 40% brightness; separators and the "(no undo)" / "(Esc leaves)" notes go to 40% and normal weight. Keys keep the current bold, bright look.)

### 3. Docs
`docs/PROJECT_OVERVIEW.md`: no change needed. If it quotes the old shortcut wording, update that line to match.

## Do NOT change
Any other drawer view, the `?` key handler, the HUD button, other CSS. No tests, no commits.

## Rules for Haiku
Allowed files: `js/app/11-stats-drawer.js`, `css/style.css`, `docs/PROJECT_OVERVIEW.md`. If the code does not match this description, stop and report instead of guessing.

## Hand test (user)
1. Open Shortcuts: the three group titles are clearly dimmer than before.
2. Rows read like `Mouse / pen drag`, `Space / E + drag`, `Ctrl/Cmd + Z (no undo)`, `Wheel / [ ] / - +`: the keys bright, the `/`, `+` and `( )` notes dim. No word "or" left.
3. Other drawer views (Settings, History, shape stats) look exactly as before.
