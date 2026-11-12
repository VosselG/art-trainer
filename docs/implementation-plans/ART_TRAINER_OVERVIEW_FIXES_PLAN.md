# Art Trainer — small fixes to the new project overview (and one stale README)

Docs only. No code, CSS or HTML. No tests, no commits.
Allowed files: `docs/PROJECT_OVERVIEW.md`, `docs/telemetry/backups/README.md`.

## Found in review of `docs/PROJECT_OVERVIEW.md`
1. **Section 2 diagram is wrong.** It draws the rotation reset button on the right side, but the text (correct, matches the code) says it sits above the zoom readout at the BOTTOM LEFT and only shows while the canvas is turned. Redraw the diagram so that: top-left has Save as PNG / Clear Canvas; top-centre has the rule line; top-right has the prompt card; left-middle has the toolbar; bottom-left has the rotation reset (marked "only when turned") directly above the zoom readout; bottom-right has the stats drawer to the LEFT of the HUD. Keep the box edges and column alignment tidy (every line the same width). Keep the bullet list under it unchanged.
2. **Dangling references.** The text says "(exact position not re-checked; see Not verified)" in section 2 and "(its internals were not re-checked; see Not verified)" in section 4, but the document has no "Not verified" section. Remove those two parenthetical remarks (keep the rest of each sentence). Do the same for any other "see Not verified" text if you find one (search for `Not verified`).
3. **Report wording.** In section 9, remove the trailing "(Found in this pass; not edited.)" from the README bullet, and replace it with: "Fix it when next touching backups docs." Leave the rest of the bullet. (If you complete item 4 below, instead change that whole bullet to say the README was updated to match the app, and remove the matching mention in section 10's `docs/telemetry/` line.)

## Item 4: fix the stale README (small)
`docs/telemetry/backups/README.md` says to use **Settings → Export backup** and describes an option **Include drawing and resumable active prompt**. The app has **Settings → Export all** (and **Import all**), and the export never includes the drawing or the active prompt (hard-coded, `const includeDrawing = false` in `js/app/10-data-settings.js`). Edit only the wrong sentences in that README: say **Export all**, say the drawing and active prompt are not included, and delete the sentence about enabling the include option. Do not rewrite anything else in it. If the README says other things you cannot verify in the code, leave them alone and list them in your report.

## Rules for Haiku
Make exactly these edits. If something does not match this description, stop and report instead of guessing. Report what you changed.
