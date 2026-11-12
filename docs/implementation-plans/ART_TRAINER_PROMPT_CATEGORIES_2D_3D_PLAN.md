# Art Trainer — one category row (Line, Corner, Arch, 2D Shape, 3D Form, Mixed); remove the Options block

## Goal (user)
Replace the two overlapping controls (the category chips and the Options drawer with 2D / Mixed / 3D and Simple / Varied / Full)
with ONE row of six chips: **Line, Corner, Arch, 2D Shape, 3D Form, Mixed** (Mixed = everything). Delete the Options block.
The Simple / Varied / Full toggle is removed; prompts always use today's default, **varied**.

## How it works now (read before editing)
- `PromptSession` (`js/practice/prompt-session.js`) stores a `category` (`line|shape|angle|arch|mixed`), a `mode` (`2d|mixed|3d`)
  and a `profile` (`simple|varied|full`). `PromptSession.CATEGORIES` is also used for validation and saved-data checks: it must NOT change.
- The prompt generator already understands "category `shape` + mode `2d`" = 2D shapes only, "category `shape` + mode `3d`" =
  3D forms only, and "category `mixed` + mode `mixed`" = everything (`05-prompt-card.js` `adaptivePromptCells` /
  `generatePromptForCurrentMode`). So the new chips are a UI mapping on top of the existing pair; no generator, scoring, stats
  or storage change is needed.
- Chips: `index.html:69-75`. Wiring: `js/app/06-prompt-lifecycle.js` ~256-268. Rendering: `js/app/05-prompt-card.js` ~284-312
  (pressed states, counts) and ~268-272 (`PROMPT_CATEGORY_LABELS`, `promptCategoryCounts`).

## Design: the "form" chip is UI-only
Add a chip with id `prompt-category-form`, `data-category="form"`. It is NOT a session category. Mapping (chip → session state):

| chip | `setCategory` | `setMode` |
|---|---|---|
| line | `line` | (unchanged) |
| angle (label "Corner") | `angle` | (unchanged) |
| arch | `arch` | (unchanged) |
| shape (label "2D Shape") | `shape` | `2d` |
| form (label "3D Form") | `shape` | `3d` |
| mixed | `mixed` | `mixed` |

Pressed state of a chip: `line/angle/arch`: `snap.category === that`; `shape`: `snap.category==='shape' && snap.mode!=='3d'`;
`form`: `snap.category==='shape' && snap.mode==='3d'`; `mixed`: `snap.category==='mixed'`.

## Changes

### 1. `index.html`
- Category row (lines ~69-75): keep order Line, Corner(angle), Arch; change the shape chip text `Shape` → `2D Shape`;
  add after it `<button id="prompt-category-form" class="prompt-mode-button prompt-category-chip" type="button" data-category="form" aria-pressed="false">3D Form <span id="prompt-count-form" class="prompt-chip-count">0</span></button>`;
  then Mixed last (unchanged). Final order: Line, Corner, Arch, 2D Shape, 3D Form, Mixed. Keep ids/classes of the existing buttons.
- Delete the whole `<details id="prompt-options" ...> ... </details>` block (summary "Options", the `#prompt-mode-selector`
  with the three mode buttons, and `#prompt-profile-selector` with the three profile buttons).

### 2. `css/style.css`
- `.prompt-category-selector { grid-template-columns:repeat(5,1fr); }` → `repeat(3,1fr)` (two rows of three; six chips do not fit in one row).
- Delete `.prompt-profile-selector { margin-top:1px; }`.
- `.prompt-options summary, .prompt-completed summary {...}` → keep only `.prompt-completed summary {...}` (same declarations).
- Keep `.prompt-mode-selector`, `.prompt-mode-button` (the category chips use these classes).

### 3. `js/app/06-prompt-lifecycle.js` (wiring, ~256-268)
- Replace the category listener loop so it iterates `['line','angle','arch','shape','form','mixed']` and applies the table above
  (only when `promptSession.snapshot().state==='idle'`, as now), then `renderPromptCard()`.
- Delete the two loops that wire `prompt-mode-*` and `prompt-profile-*` buttons.
- Add (and call once right after the session is loaded / at the start of the prompt-card init, before the first `renderPromptCard()`):

      // Legacy saved combinations that the single chip row cannot show map onto a chip.
      function normalizePromptChoice(){const s=promptSession.state();if(s.category==='shape'&&s.mode==='mixed')promptSession.setMode('2d');else if(s.category==='mixed'&&s.mode!=='mixed')promptSession.setMode('mixed');}

  (Declare it where the other prompt helpers live; `05-prompt-card.js` is a good place since 06 loads after it and both are global.)

### 4. `js/app/05-prompt-card.js`
- `PROMPT_CATEGORY_LABELS`: `shape:'Shape'` → `shape:'2D Shape'`; add `form:'3D Form'`.
- `promptCategoryCounts(tally)`: add `form: tally.form`.
- Pressed-state loop (line ~304): iterate `['line','angle','arch','shape','form','mixed']` and use the pressed rule above
  (use `snap.mode` from the same snapshot).
- Delete the lines for `dimensionSelector` (the `#prompt-mode-selector` lookup and `.hidden` line), the `PromptSession.MODES` loop,
  and the `PromptSession.PROFILES` loop in `renderPromptCard`.
- Counts loop already fills `prompt-count-<key>` for every key of `counts`, so the new `form` chip gets its number automatically.
- Completion text (line ~319): choose the label key like this:
  `const requested=promptCompletionAck?.target?.configuredCategory; const key=requested==='shape'&&promptCompletionAck?.target?.configuredMode==='3d'?'form':requested;`
  then use `key` instead of `requested` in the existing "has own property of counts, else mixed" check and label lookup
  (so a 3D form prompt says "Completed - 3D Form 4").
- At the start of `generatePromptForCurrentMode()` call `normalizePromptChoice()` before reading `promptSession.state()`.

### 5. `js/practice/prompt-session.js` — lock the profile to `varied`
- In `load()`: the profile is always `'varied'`: replace the `profile` read from storage with `'varied'`
  (`let mode='mixed', profile='varied'` stays; delete the `PROFILE_KEY` read), and in the parsed-data branch set `profile:'varied'`
  instead of reading `p.profile`.
- Keep `setProfile`, `PROFILES`, `PROFILE_KEY`, `MODE_KEY`, `fresh`, and the exports exactly as they are (other modules, backup
  and telemetry codecs reference them). Do not touch `CATEGORIES`.
- Do not remove the `simple`/`full` branches inside `prompt-generator.js` or `05-prompt-card.js`; they simply never run.

## Do NOT change
`PromptSession.CATEGORIES`, `prompt-stats.js`, `adaptive-*`, `prompt-generator.js`, `telemetry-codecs.js`, backup/settings code
(`10-data-settings.js`), `Completed` list rows, the trace card, wording elsewhere. No tests, no commits.

## Rules for Haiku
Allowed files: `index.html`, `css/style.css`, `js/app/05-prompt-card.js`, `js/app/06-prompt-lifecycle.js`,
`js/practice/prompt-session.js`. If code does not match this description, stop and report instead of guessing.

## Hand test (user)
1. Open the prompt card: two rows of chips: Line, Corner, Arch / 2D Shape, 3D Form, Mixed; no Options drawer. Counts show on each chip.
2. 2D Shape: only triangles, rectangles, circles. 3D Form: only 3D forms. Mixed: everything, including lines/corners/arches.
   Line / Corner / Arch: only those.
3. Selecting a chip highlights it; reload keeps the selection (including 3D Form and 2D Shape).
4. Finishing prompts says e.g. "Completed - 3D Form 4" / "Completed - 2D Shape 5"; the Completed list and history counts still add up.
5. Prompts look like the old "Varied" ones; a previously saved Simple/Full choice no longer matters.
6. Trace, Try again, Skip, Stop, adaptive picks and the stats drawers behave as before.
