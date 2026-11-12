# Art Trainer — Rules & notes, part 1: the current rule

## Why (user)
The user practises by giving themself a rule ("only start a line from the end of another line, never cross lines"), draws thousands of strokes under
it, then changes the rule. They want the app to remember the current rule, show it on the canvas, and count how many strokes were drawn under it,
so "4k strokes under rule X" is a number they can look back at. Nothing here judges the drawing. Part 2 (separate plan, later) adds an insights log
to the same panel.

## Design decisions (already made, do not revisit)
- **Storage:** inside the existing practice-preferences record (`art-trainer-practice-preferences`, `js/practice/practice-preferences.js`). That
  record is already part of Export all / Import all, so NO backup code changes. A new store would need four dense core files changed; do not create one.
  Rule text is limited to 400 characters (the backup validator rejects strings over 512).
- **Counting:** each completed stroke that the app counts for the HUD "Strokes" total also adds 1 to the current rule's `strokes`.
  It does not depend on the lifetime stroke count, so "Reset data → Stroke count" does not change a rule's number.
- **Model:** `rules: { nextId, items: [ { id, text, startedAtMs, endedAtMs|null, strokes } ] }`. The current rule is the last item with
  `endedAtMs === null` (there is at most one, and it is always the last item). Starting a new rule closes the old one (keeps its final count).
- **UI:** a slim button at the top-centre of the canvas ("Rule: ... · 1,240", or a faint "Set a rule" when none). Clicking it toggles a new
  drawer view "Rules & notes" in the existing side drawer. No new HUD button.
- Old saved data has no `rules` field. It must keep loading, as an empty list.

## Changes

### 1. `js/practice/practice-preferences.js`
- Add constants `MAX_RULE_TEXT = 400`, `MAX_RULES = 1000`.
- `DEFAULTS`: add `rules: Object.freeze({ nextId: 1, items: Object.freeze([]) })`.
- Add a helper `validateRules(value)` above `validate`:
  - `undefined` → return `{ nextId: 1, items: [] }` (old records).
  - Otherwise require: plain object; `nextId` a safe integer >= 1; `items` an array with length <= MAX_RULES; for each item: `id` a safe integer
    >= 1 and < nextId and unique; `text` a string whose trimmed length is 1..MAX_RULE_TEXT; `startedAtMs` finite >= 0; `endedAtMs` null or finite
    >= startedAtMs; `strokes` a safe integer >= 0; at most one item has `endedAtMs === null` and, if one does, it is the last item.
  - Return a clean copy (`{ nextId, items: items.map(i => ({ id, text, startedAtMs, endedAtMs, strokes })) }`), or `null` if anything fails.
- `validate`: call `validateRules(value.rules)`; if `null`, return `null`; include `rules` in the returned object.
- Inside `create`, add (all follow the existing pattern: change `data`, set `dirty = true`, call `queue()`, return `true`/`false`; none may throw):
  - `normalizeRuleText(text)`: `String(text).replace(/\s+/g, ' ').trim()`; return `null` if empty or longer than MAX_RULE_TEXT.
  - `startRule(text, nowMs = Date.now())`: normalise the text; copy `data.rules`; if the last item is open, set its `endedAtMs` to
    `Math.max(nowMs, its startedAtMs)`; push `{ id: nextId, text, startedAtMs: nowMs, endedAtMs: null, strokes: 0 }` and increment `nextId`;
    run the whole candidate (`{ ...data, rules }`) through `validate`; if it fails return `false`; otherwise store the checked result.
  - `setCurrentRuleText(text)`: only if a current rule exists; replace its `text`; validate the candidate the same way.
  - `endRule(nowMs = Date.now())`: only if a current rule exists; set its `endedAtMs` as above; validate the same way.
  - `addRuleStroke()`: if there is a current rule, add 1 to its `strokes`, set `dirty = true`, call `queue()`, return `true`; otherwise return `false`.
    (No validation here; it runs once per stroke.)
- Export the four new functions from `create`'s return object. Do not change `setTrace`, `resetTracePreferences`, `replaceValidated`, or any storage-key logic.
  `snapshot()` already clones `data`, so it now includes `rules`.

### 2. `index.html`
- After the `#zoom-indicator` div add:

      <button id="rule-line" class="rule-line ui-element" type="button" title="Rules &amp; notes" aria-label="Rules and notes"><span id="rule-line-text" class="rule-line-text">Set a rule</span><span id="rule-line-count" class="rule-line-count" hidden></span></button>

- Add `<script src="js/app/19-rules-notes.js"></script>` after the `18-autosave-export.js` script tag.

### 3. `css/style.css` (add near the `.zoom-indicator` rules, and one block near the other drawer-view styles)

    .rule-line { position:absolute; top:24px; left:50%; transform:translateX(-50%); z-index:100; display:flex; align-items:baseline; gap:8px; min-width:0; max-width:min(520px, max(160px, calc(100vw - 800px))); padding:6px 12px; background:var(--panel-bg); border:1px solid var(--panel-border); border-radius:8px; color:var(--text-color); font:inherit; font-size:12px; cursor:pointer; opacity:.5; }
    .rule-line.has-rule { opacity:.85; }
    .rule-line:hover, .rule-line:focus-visible { opacity:1; }
    .rule-line-text { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .rule-line-count { flex:0 0 auto; font-variant-numeric:tabular-nums; opacity:.7; }
    .rule-line-count[hidden] { display:none; }
    .rules-textarea { width:100%; box-sizing:border-box; min-height:84px; resize:vertical; padding:8px; border:1px solid rgba(255,255,255,.12); border-radius:6px; background:rgba(255,255,255,.04); color:var(--text-color); font:inherit; font-size:11px; line-height:1.4; }
    .rules-textarea:focus { outline:none; border-color:rgba(255,255,255,.3); }
    .rules-past-row { display:grid; gap:2px; padding:7px 0; border-top:1px solid rgba(255,255,255,.06); }
    .rules-past-text { font-size:11px; line-height:1.35; overflow-wrap:anywhere; }
    .rules-past-meta { font-size:9px; opacity:.5; font-variant-numeric:tabular-nums; }

(`body.ui-hidden .ui-element` already hides the rule line with F12; add no other rule for that.)

### 4. NEW `js/app/19-rules-notes.js` (plain script, global scope, no modules; keep the code readable, normal line breaks)
Contents:
- `function currentRuleOf(prefs)`: returns the last item of `prefs.rules.items` if its `endedAtMs === null`, else `null`.
- `function updateRuleLine()`: reads `practicePreferences?.snapshot()`. Sets `#rule-line-text` to `Rule: <text>` and shows `#rule-line-count` with
  `strokes.toLocaleString()`; with no current rule the text is `Set a rule`, the count is hidden. Toggle class `has-rule` on `#rule-line`.
  Set the button `title` to the full rule text when there is one, else `Rules & notes`.
- `function renderRulesView(container)`:
  - Section `createStatsSection('Current rule', current ? 'since <date>' : '')` (date via `toLocaleDateString(undefined, {day:'numeric', month:'short', year:'numeric'})`).
    If there is a current rule: `appendStatsTotal(section, 'Strokes', count.toLocaleString())`.
  - A `<textarea class="rules-textarea" maxlength="400">` prefilled with the current rule text (empty when none), placeholder
    `e.g. Start only from the end of another line. Never cross lines.`, `aria-label="Rule"`.
  - A button row with class `settings-backup-actions`, buttons with class `settings-button` (`type="button"`):
    - With a current rule: **Save wording**, **Start new rule**, **Stop rule**. Without one: **Start rule**.
    - Save wording → `practicePreferences.setCurrentRuleText(textarea.value)`. Start new rule / Start rule → `practicePreferences.startRule(textarea.value)`.
      Stop rule → `practicePreferences.endRule()`.
    - If the textarea is blank (after trimming) the Save / Start buttons do nothing except focus the textarea.
    - After any successful action: `practicePreferences.flush()`, `updateRuleLine()`, `renderStatsDrawer()`.
  - Section `createStatsSection('Past rules', String(pastCount))`: closed items newest first. Each is a `div.rules-past-row` with a `div.rules-past-text`
    (the rule text) and a `div.rules-past-meta` reading `<strokes> strokes · <start date> – <end date>`. With none, show a single `div.rules-past-meta` with the text `No data yet`.
  - All text goes in with `textContent` (use `createStatsElement`); never `innerHTML`.
- At the bottom of the file:
  `document.getElementById('rule-line')?.addEventListener('click', () => openUtilityStatsDrawer('rules'));` and a call to `updateRuleLine();`.

### 5. `js/app/11-stats-drawer.js`
- `openUtilityStatsDrawer`: add `'rules'` to the allowed list.
- `renderStatsDrawer`: add one more branch after the `shortcuts` branch:

      } else if (statsDrawerState.mode === 'rules') {
        if (eyebrow) eyebrow.textContent = 'Practice';
        title.textContent = 'Rules & notes';
        panel.setAttribute?.('aria-label', 'Rules and notes');
        renderRulesView(content);
      }

- Do not touch `updateStatsHudSelection` (there is no HUD button).

### 6. `js/app/13-render-and-strokes.js` (~line 491)
Change

    if (practiceStats.recordStroke({
      distanceCssPx: completedPracticeDistance,
      cornerAnglesDeg: cornerAnalysis.anglesDeg
    })) updatePracticeHUD();

to

    if (practiceStats.recordStroke({
      distanceCssPx: completedPracticeDistance,
      cornerAnglesDeg: cornerAnalysis.anglesDeg
    })) {
      updatePracticeHUD();
      if (practicePreferences && practicePreferences.addRuleStroke()) updateRuleLine();
    }

Nothing else in this file changes.

### 7. Docs
- `docs/PROJECT_OVERVIEW.md`: change "18 plain scripts" / "app scripts 01–18" to 19 / 01–19 and add the bullet
  "`19-rules-notes.js` — the current-rule line on the canvas and the Rules & notes drawer view." Add a short section "Rules and notes" under section 5
  explaining: the rule line (top centre), the drawer view, that strokes under the rule are counted, and that rules live in the practice-preferences record
  (so Export all / Import all include them; the "Reset tracing preferences" button does not touch them). In the storage-keys list change the
  `art-trainer-practice-preferences` description to "trace settings, rules and preferences".
- `docs/WORDING_GLOSSARY.md`: add the terms **Rule**, **Rules & notes** and **Past rules** in the file's existing format. Use "strokes" for the count.
- `.agents/AGENTS.md`: only if it states the number of app scripts or lists them, update it to include `19-rules-notes.js`. Otherwise leave it.

## Do NOT change
`js/core/*` (backup, codecs, transaction), any other store, trace or prompt behaviour, other drawer views, `10-data-settings.js` reset rows,
the HUD button strip. No tests, no commits. Do not add insights yet (part 2).

## Rules for Haiku
Allowed files: `js/practice/practice-preferences.js`, `index.html`, `css/style.css`, `js/app/19-rules-notes.js` (new), `js/app/11-stats-drawer.js`,
`js/app/13-render-and-strokes.js`, `docs/PROJECT_OVERVIEW.md`, `docs/WORDING_GLOSSARY.md`, `.agents/AGENTS.md`.
If the code does not match this description, stop and report instead of guessing. When finished run `node --check` on the two JS files you edited
and on the new file and report the result.

## Hand test (user)
1. Start the app with existing data: it loads, no console errors, and the top-centre shows a faint "Set a rule". F12 hides it with the rest of the interface.
2. Click it: the drawer opens as "Rules & notes" with an empty box and a "Start rule" button. Click it again or press Esc: it closes. Typing in the box
   (spaces, the letter e, brackets, ?) never pans, zooms, or opens other panels.
3. Type a rule, press Start rule: the top line reads "Rule: ... · 0". Draw 10 strokes: it counts 10 (also when the drawer is closed).
4. Reload the page: the rule and the 10 are still there. Reset data → Stroke count does not change the 10.
5. Edit the wording and press Save wording: the line updates, the count stays. Press Start new rule with a new text: the old rule appears under "Past rules" with
   its final count and dates; the new one starts at 0. Stop rule: the line goes back to "Set a rule".
6. Export all, make a different rule, then Import all with that file: the earlier rules come back.
7. A very long rule (400 characters) is cut with "…" in the top line and shown in full in the drawer.
