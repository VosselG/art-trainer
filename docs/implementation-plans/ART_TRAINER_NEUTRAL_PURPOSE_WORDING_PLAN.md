# Art Trainer — purpose section: do not name who uses the app

## Why (user)
Section 1 of the overview says the app is for "the owner and their sister". Who uses it does not matter; it should describe how the app is used, not by whom.

## Facts (verified)
- `docs/PROJECT_OVERVIEW.md` line 13: "Art Trainer is a private practice tool for two people: the owner and their sister. They use it to work on the absolute foundations of drawing, starting with lines. It is not a course, a game, or a product for other users."
- `docs/PROJECT_OVERVIEW.md` line 15 (the "**How it is used.**" paragraph) begins "The owner invents a *rule* for a kind of drawing…" and says "They then draw…".
- Other "owner" mentions (lines ~423, 429, 478, 518, 524, 532) name the person who tests, commits or decides, not who uses the app; leave them.
- `CLAUDE.md` imports this file, so the change reaches every session.

## Changes (only `docs/PROJECT_OVERVIEW.md`, section 1)
1. Line 13 becomes: "Art Trainer is a private practice tool for working on the absolute foundations of drawing, starting with lines. It is not a course, a game, or a product for other users." (No mention of two people, the owner or a sister.)
2. Line 15: replace "The owner invents a *rule*" with "A *rule* is invented", and fix the grammar of the rest of that sentence and of "They then draw thousands of strokes…" so the paragraph reads naturally in the passive or with "you" (for example "You invent a *rule* … You then draw thousands of strokes …"). Prefer "you". Change nothing else in the paragraph: keep the insights, examples and every other sentence word for word.
3. In section 1 only, if any other sentence names the owner, a sister, or "two people", reword it the same way. Report each edit with its line number.

## Do NOT change
Any other section or file. No tests, no commits.

## Rules for Haiku
Allowed file: `docs/PROJECT_OVERVIEW.md`. After editing run `grep -n "sister\|two people" docs/PROJECT_OVERVIEW.md CLAUDE.md docs/DESIGN_LANGUAGE.md` and report the output (expected: none).
