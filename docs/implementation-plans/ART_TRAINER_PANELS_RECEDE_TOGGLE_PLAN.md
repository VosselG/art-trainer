# Art Trainer — Settings toggle for panels getting out of the way (off by default)

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added. Independent of the other open plans (`ART_TRAINER_PANEL_REAL_WIDTH_PLAN.md`, `ART_TRAINER_TOP_LEFT_NO_MOVEMENT_PLAN.md`): match on text, and do not touch anything those plans own.

## What the user asked for

"Add a toggle to disable UI hiding, with hiding being off by default."

## Reading of the request (planner; the user can correct it)

"UI hiding" is the receding panels (section 9 of `docs/DESIGN_LANGUAGE.md`): the brush panel, Save, Clear, the HUD and the prompt card thin out to bars, and the zoom readout and rotation reset dim, while the mouse is away. It is NOT the F12 key (`body.ui-hidden`), which stays as it is.

- New setting **`panelsRecede`**, a boolean, **default `false`** (off). Off means every panel stays fully open and at full strength all the time. On means the current receding behaviour.
- Because the default is off, a fresh start and every old save or backup (which has no such field) load with panels always open. Existing users will see panels stop receding after this change; that is what the user asked for.
- Toggling takes effect at once (the panels animate open or closed at the usual 0.4s).

## Design (decisions made)

Follow the `strokeRipple` setting exactly; it already does everything needed, including backups (backups run the same `validate()`, so no backup code changes).

**Mechanism:** with the setting off, `updateRecedingPanels()` treats every panel as expanded. All rest rules in the CSS are keyed to `:not(.is-expanded)`, so no CSS change is needed. This also covers the prompt card while a prompt runs: with the setting off it shows the full card (frame, title, buttons) all the time.

## Facts (verified 2026-11-15; if any is false, stop and report)

1. `js/practice/practice-preferences.js`:
   - line 14: `DEFAULTS` contains `strokeRipple: false,`
   - line 71: `if (value.strokeRipple !== undefined && typeof value.strokeRipple !== 'boolean') return null;`
   - line 78: the return of `validate` contains `strokeRipple: value.strokeRipple === true,`
   - lines 112-117: `setStrokeRipple(enabled)` and `getStrokeRipple()`
   - line 200: the returned object lists `setStrokeRipple, getStrokeRipple,`
2. `js/app/10-data-settings.js` lines 573-586: the "Canvas" section (`createStatsSection('Canvas', 'Visual only')`) with the checkbox `rippleToggle` (class `settings-option-row`, `settings-option-checkbox`).
3. `js/app/13-render-and-strokes.js` lines 608-622: `updateRecedingPanels()`; line 619 is `panel.classList.toggle('is-expanded', dragging || near || heldOpenPanels.has(panel));`
4. `practicePreferences` is a global created before `13-render-and-strokes.js` runs; the file already uses `typeof` guards for optional globals.

## Changes

### A. `js/practice/practice-preferences.js`

- `DEFAULTS`: add `panelsRecede: false,` right after `strokeRipple: false,`.
- `validate`: add `if (value.panelsRecede !== undefined && typeof value.panelsRecede !== 'boolean') return null;` after the strokeRipple check; add `panelsRecede: value.panelsRecede === true,` to the returned object, right after `strokeRipple: value.strokeRipple === true,`.
- Add, after `getStrokeRipple`:
  ```js
  function setPanelsRecede(enabled) {
    if (typeof enabled !== 'boolean') return false;
    const checked = validate({ ...data, panelsRecede: enabled }); if (!checked) return false;
    data = checked; dirty = true; queue(); return true;
  }
  function getPanelsRecede() { return data.panelsRecede === true; }
  ```
- Add `setPanelsRecede, getPanelsRecede,` to the returned object next to `setStrokeRipple, getStrokeRipple,`.
- Nothing else. Do not touch `resetTracePreferences`, `replaceValidated`, or the backup files.

### B. `js/app/13-render-and-strokes.js`

- In `updateRecedingPanels()`, compute once before the loop: `const recede = typeof practicePreferences !== 'undefined' && !!practicePreferences && practicePreferences.getPanelsRecede();`
- Change line 619 to `panel.classList.toggle('is-expanded', !recede || dragging || near || heldOpenPanels.has(panel));`
- Nothing else changes (the near and inside logic, the held-open set and the brush-cursor class stay as they are, so the brush ring is still hidden over the brush panel).

### C. `js/app/10-data-settings.js`

- Add a new section just before the "Canvas" section (before line 573): `section = createStatsSection('Interface', 'Visual only');` containing one checkbox row built exactly like `rippleToggle`:
  - `checked = practicePreferences ? practicePreferences.getPanelsRecede() : false`
  - on `change`: `practicePreferences.setPanelsRecede(!!toggle.checked)`; call `updateRecedingPanels()` if `typeof updateRecedingPanels === 'function'`; then set `statsDrawerState.backupMessage = 'Interface preference updated. Storage status is shown above.';` and `renderStatsDrawer();`
  - label text: `Panels thin out when the mouse is away`
  - `container.appendChild(section);` after adding the row.
- Do not add a reset row (the ripple toggle has none either).

### D. Docs (same task)

- `docs/DESIGN_LANGUAGE.md` section 9: after the first paragraph (the one ending "Nothing opens during a stroke or a pan."), add: "The behaviour is a setting, **Settings → Interface → Panels thin out when the mouse is away**, off by default. While it is off every panel is treated as open (`is-expanded` always set), so all panels sit at full size and full strength." Add to the "Touch-only screens" bullet nothing.
- `docs/PROJECT_OVERVIEW.md`:
  - Section 3 "Interface" bullet "Receding panels": start with "Off by default; switch on in Settings → Interface." and keep the rest of the bullet.
  - Section 3 "Stats drawer" list: next to the Canvas ripple setting bullet, add "**Settings → Interface** (heading "Visual only") has the checkbox **Panels thin out when the mouse is away** (off by default). It is stored in the practice-preferences record."
  - Section 5 record shape: add `panelsRecede: false,   // optional on load: saves and backups without it load as false (off)` below the `strokeRipple` line, and add `setPanelsRecede`, `getPanelsRecede` to the "Methods used by the app" list. In the paragraph after it, add "`panelsRecede` is not changed by any reset row either."
  - Section 2 screen map and section 3: the sentences that say panels "rest as thin bars when the mouse is away" may stay, but where they describe default behaviour (for example the Top left, Left middle, Top right and Bottom right bullets), append "(when Settings → Interface → Panels thin out is on)" only to the first such mention in each bullet; keep it short.
  - Section 8: add to the "Receding panels" row at the start: "turn on Settings → Interface → Panels thin out when the mouse is away first; with it off (the default) every panel stays fully open and at full strength, including the prompt card while a prompt runs, and toggling it opens or closes the panels at once; after a reload the choice is kept;". Add a new row "Interface setting": "off by default on a fresh start and after importing an old backup; on: panels recede as described; off: all panels full size and full opacity (brush panel 48px wide, zoom readout and rotation reset at full strength); Export all then Import all keeps the choice".

## Do NOT change

Any other JS, `index.html`, any CSS, F12 behaviour, `config.js`, the backup, codec and transaction files, colours, durations, easing, other settings. No tests, no commits.

## Rules for Haiku

Allowed files: `js/practice/practice-preferences.js`, `js/app/10-data-settings.js`, `js/app/13-render-and-strokes.js`, `docs/DESIGN_LANGUAGE.md`, `docs/PROJECT_OVERVIEW.md`. Check the Facts first (match on text if line numbers moved); stop and report if a quoted text is not found. Use exact string replacement. Afterwards run `rg -n "panelsRecede|PanelsRecede" js docs/DESIGN_LANGUAGE.md docs/PROJECT_OVERVIEW.md` and report the output. Report every line changed and every deviation.

## Hand test (user)

1. Fresh start (or after clearing site data): all panels are fully open and at full strength with the mouse away: brush panel 48px wide, Save, Clear, HUD and prompt card full size, zoom readout bright. Start a prompt: the whole card (frame, title, buttons) stays visible.
2. Settings → Interface: the checkbox "Panels thin out when the mouse is away" is unchecked. Check it: panels thin out and dim over 0.4s with the mouse away, and open when it comes near, as before. Uncheck: they open again.
3. Reload: the choice is kept. Export all, change the checkbox, Import all: the exported choice comes back. Importing an older backup file leaves it off.
4. F12 still hides and shows the whole interface in both settings. The brush ring is still hidden over every panel.
