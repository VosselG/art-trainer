# Art Trainer — insights log (inside Rules & notes)

## Why (user)
The user draws thousands of strokes under one self-made rule, then relaxes it. Sometimes an insight comes up ("the corner of every 3D shape has 3 lines"). They want to write it down in words at that moment, stamped with the rule they were drawing under and how many strokes they had drawn under it, so later they can see what each rule produced. No scoring, no feedback on drawings. Just a notebook.

## What it looks like
In the existing **Rules & notes** drawer view (`19-rules-notes.js`), between the rule buttons and **Past rules**, add an **Insights** section:
- A textarea (placeholder `What did you notice?`, max 500 characters) and an **Add insight** button.
- Below, the list of insights, newest first. Each row: the insight text, then a small grey line `<date> · <rule text> at <n> strokes`, or `<date> · no rule` when no rule was running. A small **Delete** button on the row: first click turns it into **Confirm delete** (red, `is-danger`), second click deletes. It reverts to **Delete** after 4 seconds if not clicked.
- With none: a single `div.rules-past-meta` reading `No data yet`.
- The section header count is the number of insights (like Past rules).

Behaviour details:
- An insight is stamped at the moment it is added: the id of the running rule and that rule's stroke count right then (both `null` if no rule is running). The stamp never changes afterwards. The rule text shown in the row is the rule's *current* wording (looked up by id), so a later "Save wording" edit shows there too. That is fine.
- An unfinished draft in the insight textarea must survive the drawer re-rendering (Start rule, Stop rule and Save wording re-render the whole view). Keep the draft in a module-level `let insightDraft = ''`, update it on the textarea `input` event, restore it into the textarea on render, and clear it (to `''`) after a successful Add.
- Typing in the textarea must not trigger any app shortcuts. That is already handled (`isInteractiveKeyboardTarget` covers TEXTAREA). Do not touch input code.
- No editing of insights (delete and re-add). No export-as-text button. Not needed.

## Storage (do not create a new store)
Insights live in the practice-preferences record next to `rules`, so Export all / Import all already include them. **File: `js/practice/practice-preferences.js`.**
- Constants: `MAX_INSIGHT_TEXT = 500`, `MAX_INSIGHTS = 5000`.
- `DEFAULTS.insights = Object.freeze({ nextId: 1, items: Object.freeze([]) })`.
- `validateInsights(value, rules)` modelled on `validateRules`:
  - `undefined` → `{ nextId: 1, items: [] }` (old records without insights still load).
  - Must be a plain object with integer `nextId >= 1` and an `items` array of at most `MAX_INSIGHTS`.
  - Each item `{ id, text, atMs, ruleId, ruleStrokes }`: `id` safe integer, `1 <= id < nextId`, unique; `text` string with `text.trim().length` between 1 and `MAX_INSIGHT_TEXT`; `atMs` finite and `>= 0`; either both `ruleId` and `ruleStrokes` are `null`, or `ruleId` is the id of an existing item in the validated `rules.items` and `ruleStrokes` is a safe integer `>= 0`.
  - Return a cleaned copy (only those five fields).
- `validate(value)`: validate `rules` first (as now), then `const insights = validateInsights(value.insights, rules); if (!insights) return null;` and include `insights` in the returned object.
- In `create`, add and export (alongside `startRule` etc.):
  - `addInsight(text, nowMs = Date.now())`: trim the text (keep line breaks, do NOT collapse whitespace; reject empty or longer than `MAX_INSIGHT_TEXT`); find the open rule via `currentRuleIndex()`; build the item with `ruleId`/`ruleStrokes` from it (or `null`/`null`); commit through a `commitInsights(insights)` helper that does `validate({ ...data, insights })`, assigns `data`, sets `dirty = true`, calls `queue()` and returns true/false (same pattern as `commitRules`). Clone items before changing them (follow the existing `commitRules` style). Increment `nextId`.
  - `deleteInsight(id)`: remove the item with that id; return false if not found.
- Existing functions that build the data object (`commitRules`, `setTrace`, the `DEFAULTS` clone, `replaceValidated`) must keep carrying `insights` along. `commitRules` uses `{ ...data, rules }`, which already keeps `insights`; check `setTrace` too. `resetTracePreferences` must not touch rules or insights (it only resets `data.trace`; leave it).
- Do not touch `telemetry-codecs.js` or `data-backup.js`. Check one thing and report it: `normalizeSection('preferences', ...)` goes through `PracticePreferences.validate`, so `insights` must come out in the cleaned object. If that function copies fields by name somewhere and would drop `insights`, stop and report instead of editing.

## View (`js/app/19-rules-notes.js`)
- Add `let insightDraft = '';` at the top.
- In `renderRulesView(container)`, after `container.appendChild(actions);` and before the Past rules section, build the Insights section:
  - `const items = prefs ? prefs.insights.items : []` (newest first: copy and reverse).
  - `createStatsSection('Insights', String(items.length))`.
  - Textarea (class `rules-textarea`, `maxLength = 500`, `aria-label` `Insight`, placeholder as above, value `insightDraft`, `input` listener updating `insightDraft`). Append it to the container, not inside the section, or inside the section if `createStatsSection` returns an element that accepts children (the file already appends elements to sections). Follow how the Current rule textarea is placed and keep the same look.
  - **Add insight** button (`settings-button`): if the textarea is empty after trimming, focus it and return; call `practicePreferences.addInsight(textarea.value)`; if false, return; `insightDraft = ''`; `practicePreferences.flush()`; `renderStatsDrawer()`.
  - The list: for each insight a row `div.rules-past-row` with `div.rules-past-text` (insight text) and `div.rules-past-meta` (`formatRuleDate(atMs)` plus the rule part as described above, strokes via `toLocaleString()`), then the two-click Delete button. Look up the rule by `prefs.rules.items.find(r => r.id === item.ruleId)`.
  - Delete button logic: closure variable `armed`; first click sets `armed = true`, changes the label to `Confirm delete`, adds class `is-danger`, and starts a 4000 ms `setTimeout` that undoes this if still armed; second click calls `practicePreferences.deleteInsight(item.id)`, `flush()`, `renderStatsDrawer()`.
- Do not change `updateRuleLine`, `currentRuleOf`, or the rule buttons. Do not add anything to the canvas rule line.

## CSS (`css/style.css`)
Next to the existing `.rules-*` rules add only what is needed, for example:
`.rules-insight-row { display:grid; gap:4px; }` is NOT needed if `.rules-past-row` suffices. Add only:
`.rules-past-text { white-space:pre-wrap; }` (as a modification of the existing `.rules-past-text` rule, so line breaks in insights show), and
`.rules-delete-button { justify-self:start; }` (give the Delete button the classes `settings-button rules-delete-button`).
If `.settings-button.is-danger` is already styled (it is used by the Reset confirm), do not add a duplicate.

## Docs
- `docs/PROJECT_OVERVIEW.md`, section "Rules and notes": add a bullet: "**Insights** are short notes you add in the same view. Each is stamped with the running rule and that rule's stroke count at the time (or 'no rule'). Delete asks for a second click. Insights are stored in the practice-preferences record with the rules, so Export all and Import all include them, and Reset tracing preferences does not touch them."
- `docs/WORDING_GLOSSARY.md`: add a row in the same table as the rules rows: `| A short note the user writes about something noticed | **Insight** | — |`. Keep the table format used by the neighbouring rows.

## Do NOT change
Rules logic, the rule line on the canvas, the stroke counter, backup/export code, canvas input handling, any other drawer view. No tests, no commits.

## Rules for Haiku
Allowed files: `js/practice/practice-preferences.js`, `js/app/19-rules-notes.js`, `css/style.css`, `docs/PROJECT_OVERVIEW.md`, `docs/WORDING_GLOSSARY.md`.
If the code does not match this description, or the backup check above fails, stop and report instead of guessing. When done run `node --check` on the two JS files and report what changed.

## Hand test (user)
1. Rules & notes now shows an Insights section with `No data yet`.
2. With a rule running and some strokes drawn, write an insight and press Add insight. It appears on top with today's date, the rule text and the stroke count at that moment. Draw more strokes, reopen the view: the insight's count did not change.
3. Type half an insight, then press Stop rule (or Start new rule). The half-written text is still in the box.
4. Stop the rule, add another insight: it says `no rule`.
5. Delete: first click asks for confirmation; waiting 4 seconds puts it back; second click removes it. Reload the page: the remaining insights are still there.
6. Export all, then Import all (or reload): insights and rules are still present. Reset tracing preferences does not remove them.
7. Typing in the insight box does not pan, zoom, or clear the canvas (try the letters e and space, plus `[` and `]`, and Ctrl+Z).
