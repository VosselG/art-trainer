# Art Trainer — zoom limits, zoom readout dimming, built-in rules, remove S-curve, brush ring over panels

One markdown plan, one task, five changes. Implementer: Haiku. Do not commit. No tests added to the repo. The rule creator is NOT part of this task (it is only written down in `docs/ideas/rule_creator.txt`, already done by the planner).

## What the user asked for

1. Maximum zoom 3000%.
2. Minimum zoom 25%.
3. The zoom readout's dimmed state matches the "Set a rule" line's dimmed state.
4. Built-in rules with better wording (two given, one more proposed).
5. Remove the S-curve prompt ("it's just 2 arches").
6. The brush circle stays visible while the mouse is over panels (where the system cursor changes to a pointer or arrow). Hide it there.

## Decisions (planner; the user can change them afterwards)

- Zoom limits are **clamped**: wheel, `[ ] - + =` keys and pinch stop at 25% and 3000%. A saved view outside the range (older saves had no limit) is brought into the range on load; the camera offset is kept.
- The zoom readout rests at `--opacity-muted` (0.6), exactly what the rule line uses when no rule is set. When the mouse is near it, it goes to its normal strength as before. The **rotation reset keeps `--opacity-rest`** (0.25); only the zoom readout changes.
- Built-in rules are three preset wordings in the Rules & notes view. Clicking one **fills the wording box** (it does not start the rule), so the user can edit it and press Start rule. No new storage key, nothing persisted.
- S-curve removal keeps old data loadable (details below). After removal there are 9 chips; **Mixed spans both columns** on the last row.
- No percentage, score or gate is added anywhere.

## Facts (verified 2026-11-14; if any is false, stop and report)

1. `js/core/view-zoom.js` has `MIN_SCALE = 1e-12`, `MAX_SCALE = 1e12`, `isValidScale`, `loadView`, `saveView`, and returns `{ KEY, LEGACY_ZOOM_KEY, DEFAULT_VIEW, loadView, saveView }`. `js/app/01-state.js:28` reads the saved view with `ViewZoom.loadView(appStorage)`.
2. Zoom happens in two places: `zoomByFactorAt` in `js/app/14-glide-and-pan.js` (line ~276, used by wheel and keys) and `applyTouchGestureMove` in `js/app/15-input-touch.js` (line ~141). Both only reject `proposedScale <= 1e-12`.
3. `css/hud.css` line ~242-243 has `body:not(.ui-hidden) .zoom-indicator:not(.is-expanded), body:not(.ui-hidden) .rotation-reset-btn:not(.is-expanded) { opacity: var(--opacity-rest); }`. The rule line is at line ~194-196 (`--opacity-muted` with no rule).
4. The ring is `#custom-cursor` (`.custom-cursor`). `css/hud.css:173` has `.custom-cursor.is-over-brush-panel { visibility:hidden; }`. The pointermove handler that moves it is in `js/app/16-input-pointer.js` (line ~85, `if (customCursor) { customCursor.style.transform = ... }`). The panels are `.ui-element` (`#download-btn`, `#clear-btn`, `.toolbar`, `#zoom-indicator`, `#rule-line`, `#rotation-reset-btn`, `#prompt-card`, `#stats-drawer`, `#shape-hud`) and `#storage-warning`.
5. S-curve appears in these files (outside plans and the owner's `docs/fundamentals.txt`): `index.html` (chip `#prompt-category-scurve`, line ~83), `js/practice/prompt-generator.js`, `js/practice/attempt-evaluator.js`, `js/practice/prompt-session.js`, `js/core/telemetry-codecs.js`, `js/stats/prompt-stats.js`, `js/app/05-prompt-card.js`, `js/app/06-prompt-lifecycle.js`, `css/prompt-card.css` (grid), `docs/WORDING_GLOSSARY.md`, `docs/PROJECT_OVERVIEW.md`.

## Changes

### A. Zoom limits 25% to 3000%

**`js/core/view-zoom.js`**
- After `MAX_SCALE`, add `const MIN_ZOOM = 0.25;` and `const MAX_ZOOM = 30;` with a comment: `// The zoom range the app allows: 25% to 3000%. Older saves had no limit, so a saved scale outside it is clamped on load.`
- Add `function clampScale(value) { return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value)); }`.
- In `loadView`, where a valid saved scale is returned, return `scale: clampScale(parsed.scale)`. For the legacy key, return `scale: isValidScale(scale) ? clampScale(scale) : DEFAULT_VIEW.scale`. Leave `isValidScale`, `saveView` and the `1e-12`/`1e12` guards alone (they only decide validity).
- Add `MIN_ZOOM, MAX_ZOOM, clampScale` to the returned object.

**`js/app/14-glide-and-pan.js`, `zoomByFactorAt`**
- Replace `const proposedScale = oldScale * zoomFactor;` and the following guard so it reads:
  `const proposedScale = ViewZoom.clampScale(oldScale * zoomFactor);`
  `if (!Number.isFinite(proposedScale) || proposedScale <= 1e-12 || proposedScale === oldScale) return;`
- `ViewZoom` is always defined here (loaded before the app scripts). Nothing else changes in the function.

**`js/app/15-input-touch.js`, `applyTouchGestureMove`**
- Change `const proposedScale = oldScale * factor;` to `const proposedScale = ViewZoom.clampScale(oldScale * factor);` and the condition `if (factor !== 1 && Number.isFinite(proposedScale) && proposedScale > 1e-12) {` to `if (factor !== 1 && Number.isFinite(proposedScale) && proposedScale > 1e-12 && proposedScale !== oldScale) {`.

### B. Zoom readout dims like the rule line

**`css/hud.css`** (the block at line ~242-243): replace the two-selector rule with two rules:
```css
  body:not(.ui-hidden) .zoom-indicator:not(.is-expanded) { opacity: var(--opacity-muted); }
  body:not(.ui-hidden) .rotation-reset-btn:not(.is-expanded) { opacity: var(--opacity-rest); }
```
Leave the transition rule below it as is. Update the comment above (`The zoom readout and the rotation reset are too small...`) so it says the zoom readout rests at `--opacity-muted`, the same as the rule line, and the rotation reset at `--opacity-rest`.

**Docs (same task, required by CLAUDE.md):**
- `docs/DESIGN_LANGUAGE.md` line ~59: remove "the zoom readout" from the `--opacity-rest` list and add one sentence: the zoom readout rests at `--opacity-muted`, the same as the rule line when no rule is set. Section 9 table, row `Zoom readout, rotation reset`: split into `Zoom readout | dimmed to `--opacity-muted`, the same as the rule line` and `Rotation reset | dimmed to `--opacity-rest``.- `docs/PROJECT_OVERVIEW.md`: where it says the zoom readout and rotation reset are dimmed (section 2 "Bottom left", section 3 "Receding panels", hand-test row "Receding panels"), say the zoom readout is dimmed to the rule line's level (60%) and the rotation reset to 25%. Do not rewrite anything else in those lines.

### C. Built-in rules

**`js/app/19-rules-notes.js`**
- Above `renderRulesView`, add:
```js
// Preset wordings. Clicking one fills the wording box; the rule only starts when the user presses Start rule.
const BUILT_IN_RULES = [
  'Start every line from the end of another line. No more than 3 lines may branch from one end. Lines may not cross.',
  'Start every line from the end of another line. No more than 3 lines may branch from one end. Lines may cross.',
  'Start every line from the end of the line before it, so the lines form one chain. No branching. Lines may cross.'
];
```
- In `renderRulesView`, after the textarea is appended (`container.appendChild(textarea);`) and before `const runAction`, add a small block:
```js
  const presets = createStatsSection('Built-in rules', '');
  for (const wording of BUILT_IN_RULES) {
    const preset = createStatsElement('button', 'rules-preset', wording);
    preset.type = 'button';
    preset.addEventListener('click', () => { textarea.value = wording; textarea.focus?.(); });
    presets.appendChild(preset);
  }
  container.appendChild(presets);
```
  (If `createStatsSection` with an empty second argument renders an odd empty label, pass `String(BUILT_IN_RULES.length)` instead; report which you used.) Each wording is under the 400-character limit.
- Keep everything else in the view and the actions unchanged.

**`css/utility-views.css`** (this file owns the Rules & notes view; put the rule next to the existing `.rules-textarea` / `.rules-past-row` rules): add `.rules-preset` using only existing variables: `display:block; width:100%; text-align:left; padding:6px 8px; margin-top:4px; background:var(--surface-1); border:1px solid var(--panel-border); border-radius:6px; color:var(--text-color); font:inherit; font-size:var(--font-sm); line-height:1.35; opacity:var(--opacity-secondary); cursor:pointer; transition:background 0.2s var(--ease-out-quart), opacity 0.2s var(--ease-out-quart);` and `.rules-preset:hover, .rules-preset:focus-visible { background:var(--surface-2); opacity:1; }`. No new variables, no new colours.

**Docs:** `docs/PROJECT_OVERVIEW.md` section 3 "Rules and notes", "Rules & notes view": add a bullet `**Built-in rules** section: three preset wordings; clicking one fills the wording box (it does not start the rule). They are a constant in `js/app/19-rules-notes.js` (`BUILT_IN_RULES`), not stored.` and add to the Rules and insights hand-test row: "click each built-in rule: its wording fills the box and the rule does not start until Start rule". `docs/WORDING_GLOSSARY.md`: add a row **Built-in rules** (the preset rule wordings).

### D. Remove the S-curve

Remove the S-curve chip, generator, evaluator mention, count and tally row. Keep old saved data loadable.

- `index.html`: delete the `#prompt-category-scurve` button (with its `#prompt-count-scurve` span).
- `css/prompt-card.css`: the category grid is 2 columns. With 9 chips, make the last chip span both: add `.prompt-category-selector #prompt-category-mixed { grid-column:1 / -1; }` next to line ~35. (Rows are then: Line Corner / Arch Spiral / Figure-8 Parallel lines / 2D Shape 3D Form / Mixed full width.)
- `js/practice/prompt-generator.js`: delete `sCurveRaw` and `sCurveTarget` (the whole block from the `// S-curve:` comment to the closing brace of `sCurveTarget`, lines ~123-143); in line 16 change `PATTERNS=['SCurve','Spiral','Figure8','ParallelLines']` to `['Spiral','Figure8','ParallelLines']`; in `primitiveTarget` (line 88) delete `if(forcedType==='SCurve')return sCurveTarget(r,profile,features);`; in `chooseStructure` (line 246) remove `'scurve'` from the category list and delete `scurve:'SCurve',` from `PATTERN_BY_CATEGORY`; in the return object (line 253) remove `sCurveTarget,`. Update the comments that list "S-curve," (lines ~29 in the evaluator and ~118 here) to drop it.
- `js/practice/attempt-evaluator.js` line ~398 and the comment at line ~29: remove `'SCurve'` from the list `['SCurve','Spiral','Figure8','ParallelLines']`.
- `js/practice/prompt-session.js` line 13: remove `'scurve'` from `CATEGORIES`. (A saved `scurve` category then falls back to `'mixed'` through the existing `validCategory(...) ? ... : 'mixed'` at line ~79. Check that line and report if it does not.)
- `js/core/telemetry-codecs.js` lines ~73 and ~191: **leave `'scurve'` in both lists on purpose**, so an older backup with that category still imports. Add one comment line above each of those two lines: `// 'scurve' stays valid so older backups still import; the prompt session falls back to 'mixed'.` Report if you cannot add the comment without breaking the surrounding code.
- `js/stats/prompt-stats.js` lines ~87-89: remove `scurve: done(types.SCurve),` from `pattern` and `pattern.scurve +` from `tally.total`. Old stored `byTargetType.SCurve` counts stay in storage unread (harmless); the total no longer counts them.
- `js/app/05-prompt-card.js`: line 39 `PATTERN_CHIPS=['spiral','figure8','parallel']`; delete line ~199 `if (target.targetType === 'SCurve') return 'S-curve';`; in `promptCategoryCounts` delete `scurve:tally.pattern.scurve,`; in `promptTallyRows` delete `['S-curve',tally.pattern.scurve],`; in the chip loop at line ~307 remove `'scurve',`. Also search the file for any other `scurve` text (for example a chip count loop) and remove it.
- `js/app/06-prompt-lifecycle.js` line ~76: remove `'SCurve',` from `['SCurve','Spiral','Figure8','ParallelLines']`; lines ~244-245: remove `scurve:['scurve',null],` from `promptChipChoices` and `'scurve',` from the chip loop.
- Afterwards run `rg -n "scurve|SCurve|sCurve|S-curve"` over `js index.html css`: the only hits left must be the two `telemetry-codecs.js` lists. Report the output.

**Docs:**
- `docs/PROJECT_OVERVIEW.md`: section 3 Prompt card: "ten chips" → "nine chips" and remove **S-curve** from the chip list; "these four (S-curve, Spiral, Figure-8 or Parallel lines)" → "these three (Spiral, Figure-8 or Parallel lines)"; "Each of the four chips (…)" → "Each of the three chips (**Spiral**, **Figure-8**, **Parallel lines**)"; "**S-curve**, **Spiral** and **Figure-8** start from a dot" → "**Spiral** and **Figure-8** start from a dot"; remove `S-curve,` from the Completed list. The very long hand-test row about "The four shape chips and their prompts" (line ~497): change to three chips, nine chips in rows Line Corner / Arch Spiral / Figure-8 Parallel lines / 2D Shape 3D Form / Mixed full width, drop every S-curve mention. Add to the Zoom bullet: "The zoom is limited to 25% to 3000%; an older saved zoom outside that range is brought into it on load (`js/core/view-zoom.js`)."- `docs/WORDING_GLOSSARY.md` line ~32: "The four new prompt chips" → "The three new prompt chips" with **Spiral**, **Figure-8**, **Parallel lines**, and a note that `scurve` and `SCurve` are kept only so old saves and backups load.
- Do **not** touch `docs/fundamentals.txt` or any file in `docs/implementation-plans/`.

### E. Brush ring hides over panels

**`js/app/16-input-pointer.js`**, in the `pointermove` handler, inside `if (customCursor) {...}` after the transform line, add:
```js
    // Hide the ring over any panel: the system cursor takes over there. While a stroke or a pan holds the pointer, the target is the input surface, so the ring stays.
    customCursor.classList.toggle('is-over-ui', !!(e.target && e.target.closest && e.target.closest('.ui-element, #storage-warning')));
```
**`css/hud.css`** line 173: next to `.custom-cursor.is-over-brush-panel { visibility:hidden; }` add `.custom-cursor.is-over-ui { visibility:hidden; }`. Keep the brush-panel rule (it also covers the thin panel's hit area).

Update `docs/PROJECT_OVERVIEW.md` section 2 brush bullet / section 8: after "The brush cursor ring is hidden while the pointer is over the panel." add "The ring is hidden over every panel (anything with `.ui-element`, and the storage warning)." and extend the "Receding panels" hand-test row with "the brush ring disappears over every panel and returns on the canvas". Do not add a design-language entry (no design value changes).

## Do NOT change

Anything not listed. In particular: the rotation reset's dimming, the receding-panel logic (`updateRecedingPanels`), `isValidScale`/`saveView` validity ranges, the rules storage and validators in `practice-preferences.js`, the rule line, the form detector, Spiral / Figure-8 / Parallel lines generation, adaptive learning. No new files, no tests, no commits.

## Rules for Haiku

Allowed files: `js/core/view-zoom.js`, `js/app/14-glide-and-pan.js`, `js/app/15-input-touch.js`, `js/app/16-input-pointer.js`, `js/app/19-rules-notes.js`, `js/app/05-prompt-card.js`, `js/app/06-prompt-lifecycle.js`, `js/practice/prompt-generator.js`, `js/practice/attempt-evaluator.js`, `js/practice/prompt-session.js`, `js/core/telemetry-codecs.js`, `js/stats/prompt-stats.js`, `css/hud.css`, `css/utility-views.css`, `css/prompt-card.css`, `index.html`, `docs/DESIGN_LANGUAGE.md`, `docs/PROJECT_OVERVIEW.md`, `docs/WORDING_GLOSSARY.md`. Check the Facts first; stop and report if one is wrong or a text to change is not found as written (do not guess a different match). Edit with exact string replacement, not by retyping files (several files have very long lines). Run `node --check` on every changed `.js` file. Run the `rg` check from change D and report its output. Report every doc line you changed and every place where you had to deviate from this plan.

## Hand test (user)

1. Zoom: wheel in until the readout says 3000% and stops; wheel out until 25% and stops; `[ ] - +` keys do the same; pinch on a touch screen also stops there. Reload at either end: it stays. Drawing still works at both ends.
2. Zoom readout with the mouse away is as dim as the "Set a rule" line (about 60%); it brightens when the mouse is near. The rotation reset (turn the canvas) is still very dim.
3. Rules & notes: three built-in rules are listed; clicking one fills the wording box and does not start a rule; Start rule then starts it; the wording fits in the box.
4. Prompt card: nine chips, no S-curve; Mixed is full width on its own row; Completed list has no S-curve row; Mixed, Spiral, Figure-8, Parallel lines, arches and the rest still work. A browser that had S-curve selected loads on Mixed without errors.
5. Brush ring: move the mouse from the canvas over Save, Clear, the brush panel, the rule line, the zoom readout, the prompt card, the HUD and the stats drawer: the ring disappears over each and returns on the canvas; a stroke that passes over a panel still shows the ring.

## Prompt for Haiku

```text
You are working in the repo at C:\Users\taifalbadri\Desktop\art-trainer (Art Trainer: vanilla JS, classic scripts, no ES modules, no build step, runs from file://).

Follow the plan in docs/implementation-plans/ART_TRAINER_ZOOM_RULES_CURSOR_PLAN.md exactly.

- Read the whole plan first and check its Facts against the code. If they do not match, stop and report.
- Change only the files the plan allows (listed under "Rules for Haiku"). Use exact string replacement for the edits (several files have very long lines). No test files, no commits, no unrelated changes.
- If anything is unclear, or a text to change is not found exactly as written, stop and report instead of guessing.
- When done, report: every doc line you changed, the node --check results, the rg check output from change D, any deviation from the plan, and anything you could not do.
```
