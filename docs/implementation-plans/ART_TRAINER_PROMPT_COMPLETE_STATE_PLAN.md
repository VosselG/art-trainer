# Art Trainer — prompt card: no shrinking when a prompt is completed

## Why (user, from a screenshot)
When a prompt is completed, the active card (preview + button row) is replaced for about half a second by a short box that says
"Completed - Line 4178" with a Stop button, then the next prompt appears and the card grows back. The card jumps in height every time, which is
distracting when drawing thousands of strokes. The card must keep exactly the same size.

## What should happen instead
The active layout stays on screen during the completion moment (the same ~550 ms as now, same auto-next, same Stop behaviour):
- The reference preview stays in place but dims, and "Completed - Line 4178" is shown centred over it.
- The approximation number in the corner is hidden for that moment.
- The button row stays where it is. Try again and Skip are dimmed and disabled; **Stop** stays active in the same place (it cancels the automatic next prompt, exactly as the old Stop button in the short box did).
- The separate short "Completed" box and its second Stop button are removed.

Nothing about completion logic, timing, counting or statistics changes. This is display only.

## Changes

### 1. `index.html`
- Inside `.prompt-reference-frame`, after `#prompt-approximation`, add:

      <div id="prompt-complete-text" class="prompt-complete-text" hidden></div>

- Delete the whole `#prompt-complete` div (the line containing `id="prompt-complete"`, `prompt-complete-text` and `prompt-stop-ack`). Note the text span moves into the frame as above (same id, now a div).

### 2. `js/app/06-prompt-lifecycle.js`
- Delete the line `document.getElementById('prompt-stop-ack')?.addEventListener('click', stopActivePrompt);` (line ~255). Keep the `prompt-stop` line.

### 3. `js/app/05-prompt-card.js` — `renderPromptCard`
Current behaviour: `active.hidden = snap.state !== 'active'`, a separate `complete` element, and the reference is only drawn when `snap.state === 'active'`. Change to:
- Remove `const complete = document.getElementById('prompt-complete');` and the line `if (complete) complete.hidden = !acknowledging;`.
- `if (active) active.hidden = !(snap.state === 'active' || acknowledging);`
- The reference block: draw the preview when `(snap.state === 'active' || acknowledging) && displayTarget` (use `displayTarget.reference?.svg` and `displayTarget` for `TraceReference.targetViewBox`), otherwise clear it as now.
  (`displayTarget` is already defined earlier in the function as `snap.active?.target || promptCompletionAck?.target || null`.)
- Keep the existing code that fills `#prompt-complete-text` with `'Completed - ' + label + ' ' + count` (same id, same text). Right after it add:

      const frame = document.querySelector('.prompt-reference-frame');
      if (frame) frame.classList.toggle('is-completing', acknowledging);
      if (completeText) completeText.hidden = !acknowledging;
      for (const id of ['prompt-try-again', 'prompt-skip']) { const b = document.getElementById(id); if (b) b.disabled = acknowledging; }

  (If a button was disabled by other existing code, do not remove that; only add this assignment. If another line already sets `disabled` on these two buttons, combine with `||`.)
- Do not change `renderTraceReference`, `renderPromptApproximation`, or anything else.

### 4. `css/style.css`
- Delete the `.prompt-complete { ... }` rule. In the line `.prompt-complete[hidden], .prompt-idle[hidden], .prompt-active[hidden] { display:none; }` remove only the `.prompt-complete[hidden], ` part.
- Add next to the other `.prompt-reference*` rules:

      .prompt-complete-text { position:absolute; inset:0; display:grid; place-items:center; padding:0 12px; font-size:12px; font-weight:600; text-align:center; pointer-events:none; }
      .prompt-complete-text[hidden] { display:none; }
      .prompt-reference-frame.is-completing .prompt-reference { opacity:.22; }
      .prompt-reference-frame.is-completing .prompt-approximation { visibility:hidden; }

- Look for an existing `:disabled` style for `.prompt-secondary-button` (the Trace button is already disabled while drawing). If one exists, reuse it. If none exists, add
  `.prompt-secondary-button:disabled { opacity:.3; cursor:default; }`.

### 5. Docs
`docs/PROJECT_OVERVIEW.md`, the "Completion" bullet: replace "**Completion** flashes `Completed - <Category> <n>`." with
"**Completion** keeps the card the same size: the preview dims and `Completed - <Category> <n>` shows over it for a moment before the next prompt. Stop stays in the button row."

## Do NOT change
Completion/skip/stop/try-again logic, the 550 ms timer, statistics, trace guide behaviour, the idle card, other CSS. No tests, no commits.

## Rules for Haiku
Allowed files: `index.html`, `js/app/05-prompt-card.js`, `js/app/06-prompt-lifecycle.js`, `css/style.css`, `docs/PROJECT_OVERVIEW.md`.
If the code does not match this description, stop and report instead of guessing. Afterwards grep the repo for `prompt-stop-ack` and `id="prompt-complete"`;
the only `prompt-complete` matches left must be `prompt-complete-text` and `prompt-completed` (the Completed details list). Run `node --check` on the two JS files and report.

## Hand test (user)
1. Start a Line prompt with Trace on and finish it: the card does not change height. The preview dims, "Completed - Line N" appears over it, then the next prompt appears. No jump.
2. During that moment Try again and Skip look dimmed and do nothing; Stop works: it ends the practice, and the card goes back to the idle view with the category chips.
3. Repeat with a Corner, an Arch, a 2D Shape and a 3D Form prompt: same behaviour. Counts in "Completed - ..." are still right.
4. Normal Skip, Try again and Stop on an unfinished prompt still work. The approximation number is back in the corner on the next prompt.
