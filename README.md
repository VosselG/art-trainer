# Art Trainer

A private, offline drawing trainer for practising the absolute foundations of drawing, starting with lines. It is an infinite pan-and-zoom canvas with prompts to trace or draw, descriptive counts of what you drew, and a place to write down the rule you are practising under and what you notice.

It is built with plain JavaScript and Canvas 2D. There is no build step, no server, no dependencies to install and no network use at all.

## Run it

Download or clone the repository and double-click `index.html`. It runs straight from `file://` in any modern desktop browser.

```bash
git clone https://github.com/VosselG/art-trainer.git
```

Everything you draw and every statistic is stored in your browser's `localStorage`. Nothing leaves your machine. Use **Settings → Backups & restore → Export all** to keep a copy of your stats and settings.

## What it is for

You invent a **rule** for a kind of drawing, for example "only start a line from the end of another line, never cross lines", then draw thousands of strokes under that rule, usually by tracing prompts. After a long run you relax one part of the rule and repeat. Small differences between strokes are the raw material for insight, so the app never judges a stroke.

By design, the app has:

- no scores, grades, streaks, levels or unlocks;
- no "good" or "bad" feedback on a drawing;
- no trace guide that fades away as you improve;
- no accounts, servers or analytics.

The percentage shown on a prompt is a plain number, not a pass or fail mark.

## Features

- **Infinite canvas.** Pan with Space/E or the middle and right buttons, zoom from 25% to 3000%, rotate the view, and glide with a quick middle or right click.
- **Prompts.** Line, Corner, Arch, Spiral, Figure-8, Parallel lines, 2D shapes (triangle, rectangle, circle), 3D forms (box, prism, pyramid, cylinder, cone, sphere) and a Mixed mode. Each can be freehand or traced over an optional guide.
- **Recognition.** Triangles, rectangles and circles are recognised and counted, and 3D forms are detected from your own strokes. Recognition runs in Web Workers with a main-thread fallback.
- **Statistics (descriptive only).** Line directions, corner angles, history over 7 days, 30 days or all time, and counts of every prompt type.
- **Rules and notes.** One current rule with its own stroke count, a list of past rules, and a notes box (hold the right button still for half a second) that stamps each note with the rule and stroke count at the time.
- **Brush.** Size from 1 to 100, optional speed brush (thinner the faster you draw) and optional pen pressure. Finished variable-width strokes ease into a smoothed shape.
- **Customisable keys.** Every key action can be rebound in Settings → Hotkeys.
- **Save as PNG, autosave, and full backup and restore** of stats, rules, notes and settings.

## Keys

| Key | Action |
|---|---|
| Space or E, drag | Pan |
| `[` `]`, `-` `+`, mouse wheel | Zoom |
| N | Next prompt |
| B | Stop prompt |
| Ctrl+Z | Clear the canvas (there is no undo) |
| F12 | Hide or show the interface |
| M | Open the shortcuts list |
| Esc | Leave glide mode, close a modal |

All of these can be changed in Settings → Hotkeys.

## Project layout

```text
index.html     the page; scripts are classic <script> tags, loaded in order
config.js      display defaults and the app version
css/           seven stylesheets
js/app/        the app, split into numbered scripts that share one global scope
js/core/       storage, strokes, camera maths, backups, hotkeys
js/recognition/  shape and 3D form recognition, including the workers
js/practice/   prompt generator, evaluator, adaptive selector, preferences
js/stats/      telemetry stores
lib/pdollar.js vendored $P recogniser
fonts/         Manrope, Passion One and Fascinate (woff2)
docs/          design language, project overview, plans and ideas
```

Because it has to run from `file://`, the project uses classic scripts in one shared global scope: no ES modules, no `fetch` for saving, no File System Access API, and no build tooling. The order of the script tags in `index.html` matters.

## Documentation

- [Project overview](docs/PROJECT_OVERVIEW.md): purpose, screen map, architecture, storage, flows and a hand-test map.
- [Design language](docs/DESIGN_LANGUAGE.md): colours, type, radii, motion and panel behaviour.
- [Wording glossary](docs/WORDING_GLOSSARY.md): the words the interface uses.
- [Architecture rules](.agents/AGENTS.md): the offline-first constraints.
- `docs/implementation-plans/`: one plan per change, and `docs/ideas/` for things not built yet.

## Testing

There is no automated test suite. Changes are checked by hand; the hand-test map in section 8 of the project overview lists what to check after each kind of change.

## Credits

- Stroke shape matching uses the [$P point-cloud recogniser](https://depts.washington.edu/acelab/proj/dollar/pdollar.html) by Radu-Daniel Vatavu, Lisa Anthony and Jacob O. Wobbrock, vendored in `lib/pdollar.js`.
- Fonts: [Manrope](https://fonts.google.com/specimen/Manrope), [Passion One](https://fonts.google.com/specimen/Passion+One) and [Fascinate](https://fonts.google.com/specimen/Fascinate), all under the SIL Open Font License.
