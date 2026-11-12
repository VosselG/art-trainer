# Art Trainer — "?" shortcuts panel

## Why (user)
Pan (Space / E), glide mode, zoom keys, F12 and Ctrl/Cmd+Z are invisible. Add a "?" button and a `?` key that open a short Shortcuts list.
Placement decision: a fifth button at the end of the HUD utility strip (next to Settings) that opens a **Shortcuts** view in the existing
stats drawer. No new overlay, no new script file, no new CSS beyond the strip's column count. Every row below was checked against the real handlers
(`js/app/17-view-controls.js`, `14-glide-and-pan.js`, `15-input-touch.js`, `16-input-pointer.js`).

## Changes

### 1. `index.html` (the `.hud-utility-strip`, ~line 113-118)
After the `#utility-settings` button add:

    <button id="utility-shortcuts" class="hud-utility-button" type="button" aria-label="Show shortcuts" aria-pressed="false" title="Shortcuts (?)"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M9.7 9.6a2.4 2.4 0 1 1 3.4 2.2c-.7.4-1.1.9-1.1 1.8"/><circle cx="12" cy="16.6" r="0.6" fill="currentColor"/></svg></button>

### 2. `css/style.css` (~line 208)
In `.hud-utility-strip` change `grid-template-columns: repeat(4, 1fr);` to `repeat(5, 1fr);`. Nothing else.

### 3. `js/app/11-stats-drawer.js`
- `updateStatsHudSelection` (~line 43): add `['utility-shortcuts','shortcuts']` to the array of `[id, mode]` pairs.
- `renderStatsDrawer`: add one more branch after the `settings` branch (same pattern as the others):

      } else if (statsDrawerState.mode === 'shortcuts') {
        if (eyebrow) eyebrow.textContent = 'Help';
        title.textContent = 'Shortcuts';
        panel.setAttribute?.('aria-label', 'Shortcuts');
        renderShortcutsView(content);
      }

- `openUtilityStatsDrawer` (~line 167): add `'shortcuts'` to the allowed list `['history','relationships','settings','shortcuts']`.
- Add near the other listeners (~line 186):
  `document.getElementById('utility-shortcuts')?.addEventListener('click', () => openUtilityStatsDrawer('shortcuts'));`
- Add this function above `renderStatsDrawer` (it uses only existing helpers `createStatsSection`, `appendStatsTotal`):

      function renderShortcutsView(container) {
        const groups = [
          ['Drawing', [
            ['Draw', 'Mouse or pen drag'],
            ['Draw (touch)', 'One finger'],
            ['Clear canvas', 'Ctrl/Cmd + Z (no undo)']
          ]],
          ['Move around', [
            ['Pan', 'Hold Space or E and drag'],
            ['Pan with mouse', 'Drag with middle or right button'],
            ['Zoom', 'Mouse wheel, [ ], or - +'],
            ['Glide mode', 'Middle or right click · Esc leaves'],
            ['Touch', 'Two fingers pan, pinch and twist']
          ]],
          ['Interface', [
            ['Hide or show interface', 'F12'],
            ['Close a panel', 'Esc'],
            ['This list', '?']
          ]]
        ];
        for (const [heading, rows] of groups) {
          const section = createStatsSection(heading, '');
          for (const [action, keys] of rows) appendStatsTotal(section, action, keys);
          container.appendChild(section);
        }
      }

  Row texts exactly as above (they are verified; do not add rows).

### 4. `js/app/17-view-controls.js`
In the FIRST `keydown` listener (the one that handles F12, Escape, Space, E; ~line 66) add, directly after the F12 block (before the Escape lines):

      if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (dataOperationInProgress || isInteractiveKeyboardTarget(e.target)) return;
        e.preventDefault();
        if (!e.repeat) openUtilityStatsDrawer('shortcuts');
        return;
      }

(`openUtilityStatsDrawer` toggles, so `?` again closes it. Escape already closes any open drawer.) Also update the file's top comment line only if
it lists key features; otherwise leave it.

### 5. Docs
- `docs/PROJECT_OVERVIEW.md` section 3 (after the "**F12**" bullet ~line 61): add "- **Shortcuts:** the **?** button at the end of the top-left button strip, or the `?` key, opens a Shortcuts list in the side drawer (`renderShortcutsView` in `js/app/11-stats-drawer.js`). If you add or change a key, update that list."
  and change the `11-stats-drawer.js` bullet in the file list (if present) to mention Shortcuts, and the `17-view-controls.js` bullet to "zoom readout, F12 interface toggle, zoom and pan keys, `?` shortcuts key, Ctrl/Cmd+Z."
- `docs/WORDING_GLOSSARY.md`: no change.

## Do NOT change
Any input handler logic other than the one new `?` block, other drawer views, storage, other CSS. No tests, no commits.

## Rules for Haiku
Allowed files: `index.html`, `css/style.css`, `js/app/11-stats-drawer.js`, `js/app/17-view-controls.js`, `docs/PROJECT_OVERVIEW.md`.
If the code does not match this description, stop and report instead of guessing.

## Hand test (user)
1. The top-left button strip now has five equal buttons; the last is a "?" circle. Hover shows "Shortcuts (?)".
2. Click it: the side drawer opens with the title Shortcuts and three groups (Drawing, Move around, Interface). Click it again or press Esc: it closes.
3. Press `?` (Shift + /) on the canvas: the drawer toggles. Pressing `?` while the Settings backup file picker or a slider has focus does nothing odd, and typing never draws.
4. Space / E pan, `[` `]` zoom, F12 and Ctrl/Cmd+Z still work as before. History, Relationships and Settings buttons still open their views.
