# Art Trainer

Offline-first vanilla-JS Canvas 2D drawing trainer. Runs by double-clicking index.html (file://). Classic scripts in a shared global scope, no ES modules, no build step.

@docs/DESIGN_LANGUAGE.md
@.agents/AGENTS.md
@docs/PROJECT_OVERVIEW.md

- New UI and animation must follow `docs/DESIGN_LANGUAGE.md` (radii, borders, font, ease-out quart for all motion).
- When you change a design value (radius, font, easing, colour, shadow), update `docs/DESIGN_LANGUAGE.md` in the same task.
- Plans live in `docs/implementation-plans/`.

## Versioning

- The app version lives in one place: `version` in `config.js`. Settings reads it from there. Never write the number anywhere else (docs say "the version in `config.js`", never the literal number).
- After every implemented code or behaviour change, bump it in the same task, without waiting to be asked. Minor (0.10.0 to 0.11.0) for new features or behaviour changes, patch (0.10.0 to 0.10.1) for fixes only. No major bump without an explicit request. Changes to documentation or plans only need no bump. A task may change `config.js` for this bump even when its plan does not list it.
- Name the new version in the completion summary.
- The bump is an edit in the working tree like any other. Do not commit unless the owner asks; when asked, commit as the owner, with no `Co-Authored-By` trailer and no other mention of Claude.
