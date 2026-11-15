# Art Trainer — remove the X button from the Settings modal and move everything up

One markdown plan, one task. Implementer: Haiku. Do not commit. No tests added. Independent of the other open plans (different lines); if another plan has already changed a doc sentence quoted below, match on the quoted words and report what you found.

## What the user asked for (their words)

"nvm remove the X button from the settings modal and shift everything up to fit properly"

## Design (decided)

- The Settings modal has **no close button**. It still closes with Escape, a press outside it, and the HUD Settings button (all unchanged).
- The space the X needed is gone: the scrolling area starts at the modal's top edge, with the same 24px inner space at the top as at the bottom, so the first card sits 24px from the top edge (as the sides and bottom already are). Nothing else about the modal changes (size, fill, border, radius, shadow, fade).
- Scrolling content runs to the modal's top edge instead of being cut 52px lower. The 24px of top space is padding inside the scroll area, so it scrolls away like the bottom space does.

## Facts (verified 2026-11-15; if any is false, stop and report)

1. `index.html` line 154 is `<button id="settings-close" class="variation-close settings-close" type="button" aria-label="Close settings">&times;</button>`, the first child of `#settings-modal` (line 153), before `<div id="settings-content" class="settings-scroll"></div>` (line 155).
2. `js/app/23-settings-modal.js` line 7 is `const settingsCloseButton = document.getElementById('settings-close');` and line 62 is `settingsCloseButton?.addEventListener('click', closeSettingsModal);`. Nothing else in `js/` uses either name.
3. `css/utility-views.css` line 247 is `.settings-close { position:absolute; top:12px; right:12px; z-index:1; }`. Line 248 is `.settings-scroll { flex:1 1 auto; min-height:0; margin-top:52px; padding:0 20px 24px 24px; overflow-y:auto; ... }`. `.variation-close` is shared with the stats drawer and must stay.
4. `docs/DESIGN_LANGUAGE.md` line 195 (section 12, first bullet) contains "It has no title and no buttons but a close X at its top right." `docs/PROJECT_OVERVIEW.md`: line 66 (section 2, Settings modal bullet) contains "No title, only a close X"; line 161 (section 3) contains "closes with the X, Escape, a press outside it or the button again"; the section 8 "Settings modal (" row (about line 521) contains "with only an X at its top right" and "Close with the X, Escape, the HUD button, or a press outside".
5. `rg -n "settings-close|settingsCloseButton"` finds only the lines of facts 1 to 3.

## Changes

### A. `index.html`

Delete line 154 (the whole `settings-close` button). Nothing else.

### B. `js/app/23-settings-modal.js`

Delete line 7 (`const settingsCloseButton = ...`) and line 62 (`settingsCloseButton?.addEventListener(...)`). Nothing else in the file.

### C. `css/utility-views.css`

1. Delete line 247 (the `.settings-close` rule).
2. In the `.settings-scroll` rule, change `margin-top:52px; padding:0 20px 24px 24px;` to `margin-top:0; padding:24px 20px 24px 24px;`. Nothing else in that rule.
3. Do not touch `.variation-close` or any other rule.

### D. Docs (same task)

- `docs/DESIGN_LANGUAGE.md` section 12, first bullet: replace "It has no title and no buttons but a close X at its top right." with "It has no title and no buttons; it closes with Escape, a press outside it or the HUD Settings button."
- `docs/PROJECT_OVERVIEW.md`:
  - Section 2, Settings modal bullet: replace "No title, only a close X" with "No title and no buttons". Keep the rest of the sentence and fix its punctuation if needed.
  - Section 3, the Settings modal line: replace "closes with the X, Escape, a press outside it or the button again" with "closes with Escape, a press outside it or the HUD Settings button again".
  - Section 8, the `Settings modal (` row: replace "with only an X at its top right" with "with no buttons"; replace "Close with the X, Escape, the HUD button, or a press outside" with "Close with Escape, the HUD button, or a press outside"; add: "the first card sits 24px below the modal's top edge, the same space as at the sides and bottom, and scrolling runs up to the top edge".
- Search the two docs for any other mention of the Settings modal's X or close button (`rg -n "close X|the X\b|an X\b|X at its|Close settings" docs/PROJECT_OVERVIEW.md docs/DESIGN_LANGUAGE.md`); change each one that is about the Settings modal the same way, and report each. Leave mentions of the stats drawer's `#stats-close` alone.
- If a quoted text is not found, report it and change nothing for it.

## Do NOT change

`.variation-close`, the stats drawer, the notes box, Escape and outside-press handling, the modal's size, fill, border, radius, shadow or fade, the title layers, `10-data-settings.js`, older plan files. No new element, variable or colour. No `backdrop-filter`. No tests, no commits.

## Rules for Haiku

Allowed files: `index.html`, `js/app/23-settings-modal.js`, `css/utility-views.css`, `docs/PROJECT_OVERVIEW.md`, `docs/DESIGN_LANGUAGE.md`. Check the Facts first (match on text if line numbers moved); stop and report if quoted text is not found. Afterwards run `rg -n "settings-close|settingsCloseButton|Close settings" index.html js css` (it must print nothing), `rg -n "\.settings-scroll \{" css | cut -c1-200`, and `rg -n "close X|the X\b|an X\b|X at its" docs/PROJECT_OVERVIEW.md docs/DESIGN_LANGUAGE.md | cut -c1-200`, and report the outputs and every line changed.

## Hand test (user)

1. Open Settings: no X anywhere. The first card (Backups & restore) starts 24px below the modal's top edge, the same space as at the left and below the last card; nothing floats in a blank strip at the top.
2. Escape closes it. A click outside closes it. The HUD Settings button closes it. A right or middle drag outside still behaves as set by the right-drag plan.
3. Scroll to the bottom and back to the top: the cards scroll right up to the rounded top edge, and at the very top the 24px space is back. The scrollbar still sits on the right.
4. At a window about 400 px wide and about 400 px high, nothing overlaps or is cut off at the top. The SETTINGS title behind the modal is unchanged. The stats drawer's own X still works.
