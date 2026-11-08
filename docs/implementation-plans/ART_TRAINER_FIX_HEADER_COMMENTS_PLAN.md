# Art Trainer — Fix two stale header comments

## Goal
After the `js/` folder reorganization, two files still start with a comment naming the old flat path. Update the comments only.

## Changes (line 1 of each file, comment text only)
- `js/recognition/recognizer.worker.js`: `// js/recognizer.worker.js` → `// js/recognition/recognizer.worker.js`
- `js/recognition/shape-classifier.js`: `// js/shape-classifier.js` → `// js/recognition/shape-classifier.js`

## Rules
- Change nothing else in those files (no code, no other lines, no line-ending changes).
- Before finishing, grep `js/` for any other comment of the form `// js/<name>.js` or `js/<name>.worker.js` that names a path that no longer exists, and report any you find. Do not fix extras without listing them.
- Do not touch tests, docs or `index.html`. No commits.

## Check
`git diff --stat` shows exactly 2 files changed, 1 line each.
