# Art Trainer — prompt card: remove the instruction line, put the approximation number in the preview's corner

## Why (user)
In the active prompt card, the line under the reference preview ("Draw this line from the dot outward.") is clutter, and so is the separate
"Approximation: —" line. Remove the instruction line entirely. Remove the word "Approximation" and show only the number, small, in the bottom-right
corner of the reference preview box. The card gets shorter and cleaner. Nothing else about prompts changes.

## Changes

### 1. `index.html` (inside `#prompt-active`, lines ~84-86)
Replace these three lines:

    <div id="prompt-reference" class="prompt-reference"></div>
    <div id="prompt-instruction" class="prompt-instruction"></div>
    <div id="prompt-approximation" class="prompt-approximation">Approximation: —</div>

with:

    <div class="prompt-reference-frame">
      <div id="prompt-reference" class="prompt-reference"></div>
      <div id="prompt-approximation" class="prompt-approximation" title="Approximation">—</div>
    </div>

(The frame is needed because `renderPromptCard` replaces the contents of `#prompt-reference` on every render, so the number cannot live inside it.)

### 2. `css/style.css` (prompt rules, ~lines 1392-1395 and 1415)
- Add before `.prompt-reference`:

      .prompt-reference-frame { position:relative; width:min(220px, 100%); justify-self:center; }

- In `.prompt-reference` replace `width:min(220px, 100%);` with `width:100%;` and delete `justify-self:center;`. Keep every other property.
- Delete the `.prompt-instruction { ... }` rule.
- Replace the `.prompt-approximation { ... }` rule with:

      .prompt-approximation { position:absolute; right:7px; bottom:5px; font-size:10px; line-height:1; opacity:.55; font-variant-numeric:tabular-nums; white-space:nowrap; pointer-events:none; }

- In the `@media (max-height:430px)` block change `.prompt-reference { width:min(160px, 100%); }` to `.prompt-reference-frame { width:min(160px, 100%); }`.

### 3. `js/app/05-prompt-card.js`
- Delete the whole `promptInstructionText(target)` function (~lines 198-202).
- `renderPromptApproximation` (~lines 205-211): delete the `hint` line and make the text only the number:

      el.textContent = Number.isInteger(value) ? `${value}%` : '—';

- `renderPromptCard`: delete the line `const instruction = document.getElementById('prompt-instruction');`, the line
  `if (instruction) instruction.textContent = promptInstructionText(snap.active.target);` and the line `if (instruction) instruction.textContent = '';`.
  Keep the `if (reference) ...` lines exactly as they are.
- Do NOT touch `target.instruction` in `js/practice/prompt-generator.js` (it is stored data; leave it).

### 4. Docs
- `docs/PROJECT_OVERVIEW.md`, "Active prompt" bullet: change "the instruction, the reference preview, one approximation line, then a row with ..." to
  "the reference preview with the approximation percentage in its bottom-right corner, then a row with ...".
- `docs/WORDING_GLOSSARY.md`: grep for "Approximation" and "instruction"; only edit a line if it describes the removed text. If nothing matches, leave the file alone.

## Do NOT change
Approximation calculation, completion logic, the trace guide on the canvas, other prompt-card states (idle, complete), anything else in the CSS. No tests, no commits.

## Rules for Haiku
Allowed files: `index.html`, `css/style.css`, `js/app/05-prompt-card.js`, `docs/PROJECT_OVERVIEW.md`, `docs/WORDING_GLOSSARY.md`.
If the code does not match this description, stop and report instead of guessing. Afterwards grep the repo for `prompt-instruction` and `promptInstructionText`;
there must be no matches left.

## Hand test (user)
1. Start a Line prompt: under the preview there is no sentence any more. The card is shorter.
2. Bottom-right corner of the preview box shows `—`. Draw: it changes to a percentage (e.g. `62%`). Hovering shows "Approximation".
3. Try Corner, Arch, 2D Shape and 3D Form prompts: the same layout, and the number stays inside the box corner and never overlaps the Trace / Try again / Skip / Stop row.
4. Skip and Stop still work; the preview clears; the completed message still appears.
