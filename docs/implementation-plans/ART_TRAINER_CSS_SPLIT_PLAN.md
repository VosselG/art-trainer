# Art Trainer — split css/style.css into seven files

## Why
`css/style.css` is 1433 lines in one file. Splitting it along its existing section comments makes each part easy to find. This is a pure cut-and-paste: no rule is edited, reordered, added or removed, and the files load in the original order, so the cascade (including the `@media` blocks inside each part) is identical. No build step; it still works from `file://`.

## Boundaries (1-based line numbers in the current `css/style.css`, which has CRLF line endings)
All six cut points are the blank line before a section comment, directly after a closing `}`, so no rule or `@media` block is cut in half.

| New file | Lines | Starts with | Contains |
|---|---|---|---|
| `css/base-and-toolbar.css` | 1–184 | `:root {` | variables, body, canvas, trace layer, toolbar, tool groups, Save PNG / Clear buttons |
| `css/hud.css` | 185–444 | `/* HUD: a compact, grouped panel.` | HUD, utility strip, sliders, zoom readout, rule line, rotation reset, F12 hide |
| `css/cursor-and-glide.css` | 445–512 | `/* Custom Cursor */` | custom cursor, glide indicator |
| `css/stats-views.css` | 513–898 | `/* Storage Warning */` | storage warning, variation inspector, coverage, heatmaps, direction rose |
| `css/stats-drawer.css` | 899–1220 | `/* Phase 7.1: one HUD-attached statistics drawer.` | drawer shell, tabs, headline figures |
| `css/utility-views.css` | 1221–1364 | `/* Phase 8: factual utility views` | history, settings, shortcuts, rules and notes, relationships |
| `css/prompt-card.css` | 1365–1433 | `/* Phase 9.1 Prompt Randomizer` | prompt card |

Before cutting, check each boundary: the line just before each "Starts with" line must be blank, and the line before that must END a rule or `@media` block: either a bare `}` at column 0, or a one-line rule whose last character is `}` (this is the case at the prompt-card boundary, where line 1363 is a one-line `.relationship-composition { ... }`). Braces must balance to zero at the cut. The cut lines stay exactly as in the table (the prompt-card file still starts at line 1365). If any boundary does not match, stop and report.

## How (copy, do not retype)
Do NOT retype or paste CSS. Use a small throwaway Node script (run with `node -e` or a temp file OUTSIDE the repo, e.g. in the system temp folder) that reads `css/style.css` as a Buffer or latin1/utf8 string, splits it into lines keeping each line's original `\r\n`, and writes the seven line ranges above to the seven new files unchanged.

Then verify before touching anything else: concatenate the seven new files in table order and compare with `css/style.css` byte for byte (for example in Node: `Buffer.concat(parts).equals(fs.readFileSync('css/style.css'))`). It must be `true`. If it is not, delete the new files and report.

Only after that matches:
1. Delete `css/style.css`.
2. In `index.html`, replace the single line `<link rel="stylesheet" href="css/style.css">` with seven lines in this exact order:

       <link rel="stylesheet" href="css/base-and-toolbar.css">
       <link rel="stylesheet" href="css/hud.css">
       <link rel="stylesheet" href="css/cursor-and-glide.css">
       <link rel="stylesheet" href="css/stats-views.css">
       <link rel="stylesheet" href="css/stats-drawer.css">
       <link rel="stylesheet" href="css/utility-views.css">
       <link rel="stylesheet" href="css/prompt-card.css">

   Keep the indentation of the existing line.
3. `docs/PROJECT_OVERVIEW.md`:
   - Line 19 area, the tree entry `├── css/style.css`: replace with `├── css/                    seven stylesheets, loaded in order from index.html (base-and-toolbar, hud, cursor-and-glide, stats-views, stats-drawer, utility-views, prompt-card)`. Match the column alignment of the neighbouring tree lines as well as possible.
   - Line ~86, "`mix-blend-mode: difference` in `css/style.css`": change `css/style.css` to `css/base-and-toolbar.css`.
4. Grep the repo (excluding `docs/implementation-plans/`) for `style.css`. Nothing may remain.

## Do NOT change
Any CSS content, any JS, any other HTML. No renaming of selectors. No tests, no commits.

## Rules for Haiku
Allowed files: the seven new CSS files, `css/style.css` (deleted only after the byte check passes), `index.html`, `docs/PROJECT_OVERVIEW.md`. If anything does not match this plan, stop and report instead of guessing. Report the byte-compare result and the line count of each new file (they must add up to 1433).

## Hand test (user)
Open `index.html` from the file (double-click). The app must look exactly the same as before. Check:
1. Toolbar, Save PNG and Clear buttons, the HUD with its buttons, zoom readout and the rule line at the top centre.
2. Open a stats view (e.g. Shapes), Settings, Shortcuts and Rules & notes: layout and colours unchanged.
3. The prompt card: idle, active, trace on.
4. Glide mode (middle click): crosshair cursor looks as before. F12 hides and shows the interface.
5. Shrink the window narrow and short: the layout still adapts as before.
6. Press F12 in the browser's developer tools, Console/Network tab: no failed (red) CSS requests.
