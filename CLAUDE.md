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
- The bump is an edit in the working tree like any other. Do not commit unless the owner asks; when asked, commit as the owner.

## Who does what

- Work is split in two: the **planner** (Sonnet) writes plans, and the **implementer** (Haiku) writes the code. The point of the split is that the planner does not code.
- The planner never edits the app's source files (`index.html`, `css/`, `js/`, `config.js`, `lib/`) and never applies a plan to the repo. It may write plans in `docs/implementation-plans/`, edit documentation and this file, and hand the owner a prompt for the implementer.
- A plan is not finished by being applied. The planner ends with the plan and the implementer prompt, and the owner decides when to run it.
- When the owner asks to talk a design through, the planner only talks (no plan, no edits) until the owner says to write it.
