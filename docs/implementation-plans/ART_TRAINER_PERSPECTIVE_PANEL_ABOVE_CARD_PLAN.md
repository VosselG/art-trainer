# Art Trainer — Perspective panel above the prompt card

## 1. Why

The perspective panel sits under the prompt card. The card changes height all the time (a prompt starts, the preview slides, the frame and buttons fade when the mouse leaves), so the panel under it moves while you try to click its buttons. The fix: put the panel ABOVE the card. The panel has a fixed height, so it never moves. The card hangs below it and moves instead (nothing in the card needs a steady position).

Two things go with this, found while testing on a scratch copy:

- A resting card (12px bar) next to an open panel (244px) sat at the left of the station instead of the right edge. The station now right-aligns its children.
- With the panel above, the card has less room. The station is capped to the window and the card shrinks and scrolls inside it, so it never runs off the bottom.

Checked on a scratch copy at 1024x768 and 1100x520: the panel stays at y=24 with the card closed, idle and running; the card sits 8px under it; at 520px high the card ends 24px above the bottom and scrolls.

## 2. Version

Patch bump (a fix): `version` in `config.js` from the current value to the next patch (0.13.0 to 0.13.1). By hand, section 4.5. Never write the number in the docs.

## 3. Files that may change

- `css/prompt-card.css` (4.1 to 4.5)
- `docs/PROJECT_OVERVIEW.md`, `docs/DESIGN_LANGUAGE.md` (4.6 to 4.8)
- `config.js` (4.9, by hand)

Nothing else. `index.html` and the scripts do not change (the order is set with CSS `order`, so the DOM stays as it is).

## 4. Edits

All Finds are single lines and match once. Keep the file's line endings (CRLF).

### 4.1 The station is a right-aligned column: `css/prompt-card.css`

Find:
```
  max-width: calc(100vw - 32px);
```
Replace with:
```
  max-width: calc(100vw - 32px);
  max-height: calc(100vh - 48px);
  display: flex;
  flex-direction: column;
  align-items: flex-end;
```

### 4.2 Narrow window: `css/prompt-card.css`

Find:
```
  .prompt-station { top:16px; right:16px; }
```
Replace with:
```
  .prompt-station { top:16px; right:16px; max-height:calc(100vh - 32px); }
```

### 4.3 Short window: `css/prompt-card.css`

Find:
```
  .prompt-station { top:12px; right:12px; }
```
Replace with:
```
  .prompt-station { top:12px; right:12px; max-height:calc(100vh - 24px); }
```

### 4.4 The panel goes first, with a gap below it: `css/prompt-card.css`

Find:
```
.prompt-card:not([hidden]) + .perspective-panel { margin-top: 8px; }
```
Replace with:
```
.perspective-panel { order: -1; flex: none; margin-bottom: 8px; }
```

### 4.5 Comment: `css/prompt-card.css`

Find:
```
/* Its own panel under the prompt card, the same width as the card.
```
Replace with:
```
/* Its own panel above the prompt card (the station is a column and the panel has order: -1, so it stays still while the card changes size), the same width as the card.
```

### 4.6 `docs/PROJECT_OVERVIEW.md` (section 2, top right)

Find:
```
Under the card sits the **perspective panel** (
```
Replace with:
```
Above the card sits the **perspective panel**, so it stays still while the card changes size (
```

### 4.7 `docs/PROJECT_OVERVIEW.md` (Perspective guides)

Find:
```
the panel in `index.html` under the prompt card,
```
Replace with:
```
the panel in `index.html` (drawn above the prompt card),
```

### 4.8 `docs/DESIGN_LANGUAGE.md` (section 9 table)

Find:
```
a 12px bar on the right edge under the card, with
```
Replace with:
```
a 12px bar on the right edge above the card, with
```

### 4.9 `config.js` (by hand)

Change `version` to the next patch (0.13.0 to 0.13.1). Edit only that value.

## 5. Do not

- Do not edit `index.html` or any script.
- Do not add a variable, a colour or a new value other than the ones above.
- Do not commit.

## 6. Hand tests

1. Open Prompts (HUD) with the panel visible: the panel is at the top right, the card 8px under it. Press Start practice: the panel does not move. Let the preview slide in, complete a prompt, Skip, Stop: the panel stays exactly where it is the whole time, so its buttons can be clicked at any moment.
2. Close the prompt card: the panel does not move.
3. Turn on Settings → Interface → Panels thin out. Move the mouse away: the card and the panel are both thin bars on the right edge, one above the other, lined up on the same edge. Move near the panel: only it opens, the card bar stays on the right edge (not on the left of the panel).
4. Make the window about 520px high, open the card and expand Completed: the card stops 24px above the bottom and scrolls inside, and the panel stays at the top.
5. A window about 400px wide: nothing overflows.
6. F12 hides both; F12 again brings both back.
7. Tab order: not changed by this plan (the panel is still after the card in the page, only drawn above it); report if it feels wrong.
