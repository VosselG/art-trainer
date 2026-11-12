# Art Trainer — category chips two per row

## Why (user)
The six category chips on the idle prompt card (Line, Corner, Arch, 2D Shape, 3D Form, Mixed) sit three per row. Make them two per row, so they are wider and "2D Shape" no longer wraps.

## Facts (verified)
- `css/prompt-card.css`: `.prompt-mode-selector { display:grid; grid-template-columns:repeat(3,1fr); gap:4px; }` (line 33) and `.prompt-category-selector { grid-template-columns:repeat(3,1fr); }` (line 34). The chips container `#prompt-category-selector` in `index.html` has both classes. Only the category selector uses these classes (grep).
- The chips are in the order Line, Corner, Arch, 2D Shape, 3D Form, Mixed; two per row gives Line/Corner, Arch/2D Shape, 3D Form/Mixed.
- `.prompt-category-chip` (line 54) already has `padding-inline:4px`; leave it.

## Change (only `css/prompt-card.css`)
Line 34: `.prompt-category-selector { grid-template-columns:repeat(3,1fr); }` becomes `.prompt-category-selector { grid-template-columns:repeat(2,1fr); }`. Do not change line 33 or anything else.

`docs/PROJECT_OVERVIEW.md` line 104 (Category chips): only if it says the chips are laid out three per row, change it to two per row; otherwise change nothing and say so.

## Do NOT change
Any other rule or file; no order change, no HTML change. No tests, no commits.

## Rules for Haiku
Allowed files: `css/prompt-card.css`, `docs/PROJECT_OVERVIEW.md`. If the lines do not match, stop and report.

## Hand test (user)
Idle card: three rows of two chips (Line, Corner / Arch, 2D Shape / 3D Form, Mixed), "2D Shape" on one line, counts still visible, clicking each chip still selects it.
