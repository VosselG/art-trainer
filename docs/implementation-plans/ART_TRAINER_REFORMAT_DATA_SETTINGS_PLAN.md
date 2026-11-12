# Art Trainer — reformat `js/app/10-data-settings.js` (whitespace only)

## Why
The file has 40 lines over 200 characters (whole functions on one line, e.g. `exportRecoveryData`, `reloadSessionSectionsFromStorage`,
`replaceSelectedBackupData`, most of `renderSettingsView`). The next jobs (backup reminder, grouped "Reset data" section) edit this file,
and that is much safer on readable code. This job changes **layout only**. The program must stay token-for-token identical.

## What to do
Reformat the file so no line is longer than about 120 characters and every statement is readable, using these rules and nothing else:

1. Put each statement on its own line. Break after `;` and after `{`, put the closing `}` on its own line, indent with 2 spaces per level.
   `try{...}catch(e){...}finally{...}` becomes the usual multi-line try / catch / finally layout.
2. A single-statement `if(cond)stmt;` or `else stmt;` WITHOUT braces stays WITHOUT braces. Put the statement on the next line, indented one level
   (or keep the whole short `if` on one line if it is under about 100 characters). Never add or remove braces.
3. Long chains (`a&&b&&c`, `.map(...).filter(...)`, long argument lists, long template strings) may be broken after an operator or comma
   with an extra indent. Never break a line directly after `return`, `throw`, `break`, `continue`, or before `++`/`--`.
   Never split inside a string, template literal, or regular expression.
4. Declarations like `const a=1,b=2,c=3;` that are very long may be split one name per line after the commas.
5. Add spaces after commas and around `=`, `&&`, `||`, `?`, `:`, `===`, `!==` where it is clearly more readable. Spaces only.
6. Keep function order. Do NOT add, remove, rename or reorder anything, do not add comments, do not add or remove semicolons, do not change
   quote style, number formats, names, or any text inside strings (user-visible wording must stay exactly the same).

## Forbidden
No logic change, no new helper functions, no variable renames, no "while I am here" fixes. Allowed file: `js/app/10-data-settings.js` only.
No tests, no commits. If a construct is unclear and splitting it might change meaning, leave that line as it is.

## How it will be checked (by the planner, not Haiku)
Removing all whitespace from the old and the new file must give identical text, and the file must parse with node. So only whitespace
(spaces, tabs, line breaks) may differ.

## Hand test (user)
1. Reload: no console errors. Open Settings: the page looks identical to before.
2. Export all and Import all still work; each Reset row in Settings still works.
