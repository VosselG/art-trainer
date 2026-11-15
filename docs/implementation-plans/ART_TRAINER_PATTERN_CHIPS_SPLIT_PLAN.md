# Art Trainer — one chip per new shape (replace the "Pattern" chip)

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests. Follows `ART_TRAINER_NEW_PROMPT_SHAPES_PLAN.md` (already implemented).

## Why (user)

The last plan put S-curve, Spiral, Figure-8 and Parallel lines behind one chip called "Pattern". The owner wants **one chip per shape**, and the name "Pattern" is not wanted on any button.

## Decisions

1. The **Pattern** chip is removed. Four chips replace it, in this order in the grid: **Line, Corner, Arch, S-curve, Spiral, Figure-8, Parallel lines, 2D Shape, 3D Form, Mixed**. That is 10 chips in 2 columns, so Mixed no longer needs to span the full width (remove the rule added last time).
2. Four new stored categories: `scurve`, `spiral`, `figure8`, `parallel`. Their visible names are **S-curve**, **Spiral**, **Figure-8**, **Parallel lines**.
3. The old category `pattern` **stays valid** (in the validator lists and in the generator) because **Mixed** still uses it to mix in the four shapes, and so a saved selection of `pattern` still loads. It just has no chip any more. If the saved category is `pattern`, no chip shows as pressed; that is acceptable.
4. Everything else from the last plan stays: no adaptive learning, ordinary `primitive` targets, `OUTLINE_CURVE`, the tally rows, the title mappings.

## Facts (verified 2026-11-14; if any is false, stop and report)

1. `index.html` line ~83: the button `prompt-category-pattern` with `<span id="prompt-count-pattern">`.
2. `css/prompt-card.css` line ~36: `.prompt-category-selector #prompt-category-mixed { grid-column:1 / -1; }`.
3. `js/practice/prompt-session.js` line 13 and `js/core/telemetry-codecs.js` lines 73 and 191 each hold the list `['line','shape','angle','arch','pattern','mixed']` (the session one has spaces).
4. `js/practice/prompt-generator.js` `chooseStructure` (one long line, ~228) has a category whitelist containing `'pattern'` and the line `if(category==='pattern')return{mode:'2d',family:'primitive',category:'shape',targetType:pick(rBase,PATTERNS),features:options.features||{}};`.
5. `js/app/05-prompt-card.js`: line 133 `effectiveMode` includes `category==='pattern'`; lines 135–137 are `patternPrompt` and its two uses; line 276 `promptCategoryCounts` has `pattern:` ; line 306 is the chip-pressed loop with `'pattern'`.
6. `js/app/06-prompt-lifecycle.js` lines 244–245: `promptChipChoices` has `pattern:['pattern',null]` and the chip loop array holds `'pattern'`.

## Changes

### 1. `js/practice/prompt-session.js` and `js/core/telemetry-codecs.js`

In all three lists, add `'scurve','spiral','figure8','parallel'` right after `'pattern'`. **Keep `'pattern'`.**

### 2. `js/practice/prompt-generator.js` — `chooseStructure`

- Add `'scurve','spiral','figure8','parallel'` to the category whitelist (next to `'pattern'`).
- Right after the existing `pattern` line add:

  ```js
  const PATTERN_BY_CATEGORY={scurve:'SCurve',spiral:'Spiral',figure8:'Figure8',parallel:'ParallelLines'};
  if(PATTERN_BY_CATEGORY[category])return{mode:'2d',family:'primitive',category:'shape',targetType:PATTERN_BY_CATEGORY[category],features:options.features||{}};
  ```

  (Declare the const at the top of the generator's closure next to `PATTERNS` instead if `chooseStructure` is a single-expression line where a `const` inside would be awkward; either way the behaviour is the same.) The stored `category` stays `'shape'`, as for Arch and Pattern.

### 3. `js/app/05-prompt-card.js`

- Line 133: replace `category==='pattern'` in `effectiveMode` with `category==='pattern'||PATTERN_CHIPS.includes(category)`, and define once, near the top of the file next to `promptSeed`: `const PATTERN_CHIPS=['scurve','spiral','figure8','parallel'];`.
- `patternPrompt` takes the category: `const patternPrompt=(cat='pattern')=>{...category:cat...}` (pass `cat` to `chooseStructure` instead of the literal `'pattern'`).
- Replace line 136 with `if(category==='pattern'||PATTERN_CHIPS.includes(category))return patternPrompt(category);`. Leave the Mixed line (137) as it is (it calls `patternPrompt()` with the default `'pattern'`, which picks one of the four at random).
- `promptCategoryCounts`: remove the `pattern:` entry and add `scurve:tally.pattern.scurve,spiral:tally.pattern.spiral,figure8:tally.pattern.figure8,parallel:tally.pattern.parallel`.
- Chip-pressed loop (line 306): replace `'pattern'` with `'scurve','spiral','figure8','parallel'`.

### 4. `js/app/06-prompt-lifecycle.js`

- `promptChipChoices`: replace `pattern:['pattern',null]` with `scurve:['scurve',null],spiral:['spiral',null],figure8:['figure8',null],parallel:['parallel',null]`.
- The chip loop array: replace `'pattern'` with `'scurve','spiral','figure8','parallel'` (order `line, angle, arch, scurve, spiral, figure8, parallel, shape, form, mixed`).

### 5. `index.html`

Replace the one Pattern button with four buttons, same markup as the others, in this order, directly after the Arch chip:

```html
<button id="prompt-category-scurve" class="prompt-mode-button prompt-category-chip" type="button" data-category="scurve" aria-pressed="false">S-curve <span id="prompt-count-scurve" class="prompt-chip-count">0</span></button>
<button id="prompt-category-spiral" class="prompt-mode-button prompt-category-chip" type="button" data-category="spiral" aria-pressed="false">Spiral <span id="prompt-count-spiral" class="prompt-chip-count">0</span></button>
<button id="prompt-category-figure8" class="prompt-mode-button prompt-category-chip" type="button" data-category="figure8" aria-pressed="false">Figure-8 <span id="prompt-count-figure8" class="prompt-chip-count">0</span></button>
<button id="prompt-category-parallel" class="prompt-mode-button prompt-category-chip" type="button" data-category="parallel" aria-pressed="false">Parallel lines <span id="prompt-count-parallel" class="prompt-chip-count">0</span></button>
```

### 6. `css/prompt-card.css`

Delete the line `.prompt-category-selector #prompt-category-mixed { grid-column:1 / -1; }` (ten chips fill two columns evenly). Change nothing else. If "Parallel lines" does not fit on one line in a chip at the normal card width, report it and do not change any size or font.

### 7. Docs

- `docs/WORDING_GLOSSARY.md`: replace the Pattern-chip row with: `The four new prompt chips | **S-curve**, **Spiral**, **Figure-8**, **Parallel lines** (one chip each). Internal keys `scurve`, `spiral`, `figure8`, `parallel`, `SCurve`, `Spiral`, `Figure8`, `ParallelLines` are unchanged. "Pattern" is not shown anywhere; the key `pattern` is only the internal name for "any of the four" (used by Mixed) | —`.
- `docs/PROJECT_OVERVIEW.md`: run `grep -n -i "pattern" docs/PROJECT_OVERVIEW.md` and fix every line: **ten chips** (Line, Corner, Arch, S-curve, Spiral, Figure-8, Parallel lines, 2D Shape, 3D Form, Mixed); delete the "**Pattern** draws only…" bullet and replace it with one bullet saying each of the four chips draws only its own shape (S-curve, Spiral and Figure-8 start from a dot; Parallel lines is 3 to 5 strokes with no dot, graded together); in the Mixed bullet keep "about 1 in 7 of Mixed's 2D prompts is one of these four"; in the hand-test row replace the Pattern wording with the ten chips and "press each of the four chips and Start practice: each gives only its own shape". Report every line you change.

## Do NOT change

Any other file. The builders, the evaluator, `prompt-stats.js` (the tally already has the four numbers), the `train:` exclusion, the ripple, the hand-over, any CSS value. No new variables. No tests, no commits.

## Rules for Haiku

Allowed files: `js/practice/prompt-session.js`, `js/core/telemetry-codecs.js`, `js/practice/prompt-generator.js`, `js/app/05-prompt-card.js`, `js/app/06-prompt-lifecycle.js`, `index.html`, `css/prompt-card.css`, `docs/WORDING_GLOSSARY.md`, `docs/PROJECT_OVERVIEW.md`. Classic scripts only. Check the Facts first and stop and report if one is wrong. Before finishing, run `node --check` on every changed `.js` file, and `grep -n "pattern" index.html js/app/05-prompt-card.js js/app/06-prompt-lifecycle.js` and report what is left (only the Mixed use and the internal `pattern` category should remain; no chip).

## Hand test (user)

1. The card shows ten chips in five rows of two: Line, Corner / Arch, S-curve / Spiral, Figure-8 / Parallel lines, 2D Shape / 3D Form, Mixed. No chip says Pattern. All counts are 0 for the new ones.
2. Press **S-curve**, Start practice, Skip a few times: only S-curves. Repeat for Spiral, Figure-8 and Parallel lines: each gives only its own shape.
3. Complete one of each: its own chip count goes up by one, the Completed list rows and the Total go up, Mixed goes up.
4. Mixed still gives an occasional one of the four. Reload: the chosen chip is still pressed.
5. Narrow window (about 400 px): chips do not overflow or overlap.

## Prompt for Haiku

```text
You are working in the repo at C:\Users\taifalbadri\Desktop\art-trainer (Art Trainer: vanilla JS, classic scripts, no ES modules, no build step, runs from file://).

Follow the plan in docs/implementation-plans/ART_TRAINER_PATTERN_CHIPS_SPLIT_PLAN.md exactly.

- Read the whole plan first and check its Facts against the code. If they do not match, stop and report.
- Change only the files the plan allows (listed under "Rules for Haiku"). No tests, no commits, no unrelated changes.
- If anything is unclear, stop and report instead of guessing.
- When done, report: every doc line you changed, the node --check results, the grep result the plan asks for, and anything you could not do.
```
