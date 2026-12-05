# Art Trainer — History tracker (active time and completed prompts per type)

## 1. Why

The new History graphs (see `docs/ideas/hud_overhaul_decisions.md` section 5 and `ART_TRAINER_HISTORY_GRAPHS_PLAN.md`) need two numbers per day that the app does not record today:

- **Active time on app.** There is no time-on-app number anywhere. (`prompts.visibleMs` and `prompts.drawingMs` only cover time a prompt was on screen.)
- **Completed prompts per type.** `HistoryStats` keeps `prompts.completed`, `completed2D` and `completed3D` per day, but not Line, Corner, Triangle, and so on. The all-time tally by type exists (`PromptStats.completedTally`), the per-day split does not.

Neither can be backfilled, so this small plan ships first and the data starts piling up. It collects data only: no screen changes. The graphs come later.

**What is added** (all inside `HistoryStats`, in the existing day bucket, so no new storage key and the backup code needs no change):

- `activeMs` on each day: milliseconds of active time. Rule (agreed): the time between two inputs counts only when it is 60 seconds or less (an idle gap longer than that counts as nothing), and inputs closer than 250 ms are folded together so a fast mouse costs almost nothing. Inputs are pointer down and move, the wheel and key presses, anywhere in the window.
- `promptTypes` on each day: a map from a type key to the number of prompts of that type completed that day. The 12 keys are the rows of the tally, in the tally's order: `line`, `corner`, `triangle`, `rectangle`, `circle`, `arch`, `spiral`, `figure8`, `parallel`, `relationship`, `composition`, `form` (the last is 3D form, both `form` and `formComposition` families). A key is only present once it is above zero.

**Old saves and backups** have neither field: they load as `activeMs` 0 and `promptTypes` `{}`. A bad value in either (negative, a string) loads as 0 or `{}`; it never refuses the file. The storage version stays at 3 because the new fields are optional.

**Resets.** The reset of prompt statistics (`resetDomain('prompts')`) also empties `promptTypes`. The Historical statistics reset and Reset all counters already rebuild every day, so they clear `activeMs` too. No other reset touches either field.

**Known limit** (goes in `docs/PROJECT_OVERVIEW.md` section 9): days from before this version have no active time and no per-type split. The totals in `prompts.completed` still include them.

## 2. Version

Minor bump (a behaviour change: the app now records new data): `version` in `config.js`: raise the minor number by one and set the patch to 0, whatever it is when you apply this plan. By hand, section 4.12. The docs never write the number.

## 3. Files that may change

- `js/stats/history-stats.js` (4.1 to 4.8)
- `js/app/18-autosave-export.js` (4.9)
- `docs/PROJECT_OVERVIEW.md` (4.10, 4.11)
- `config.js` (4.12, by hand)

Nothing else. No new script file, no new storage key, no change to `telemetry-codecs.js`, `data-backup.js` or `data-transaction.js` (they validate history through `HistoryStats.normalizeParsed`, which now accepts the new fields).

## 4. Edits

All Finds are within one line and match once. Keep each file's line endings (`js/stats/history-stats.js` and `js/app/18-autosave-export.js` are LF, `docs/PROJECT_OVERVIEW.md` is CRLF).

### 4.1 Constants and the type list: `js/stats/history-stats.js`

Find:
```
  const ANGLE_KEYS=Object.freeze(['0-30','30-60','60-90','90-120','120-150','150-180']);
```
Replace with:
```
  const ANGLE_KEYS=Object.freeze(['0-30','30-60','60-90','90-120','120-150','150-180']);
  // The twelve prompt types of the completed tally, in the tally's order (PromptStats.completedTally, promptTallyRows in 05-prompt-card.js).
  const PROMPT_TYPES=Object.freeze(['line','corner','triangle','rectangle','circle','arch','spiral','figure8','parallel','relationship','composition','form']);
  const FAMILY_TYPE=Object.freeze({direction:'line',corner:'corner',relationship:'relationship',composition2d:'composition',form:'form',formComposition:'form'}), TARGET_TYPE=Object.freeze({Triangle:'triangle',Square:'rectangle',Circle:'circle',Arch:'arch',Spiral:'spiral',Figure8:'figure8',ParallelLines:'parallel'});
  // Active time: the gap between two inputs counts when it is at most a minute; inputs closer than 250 ms are folded together; the day is written at most every 15 s from input alone (strokes and the page hide write it too).
  const ACTIVITY_IDLE_CAP_MS=60000, ACTIVITY_MIN_STEP_MS=250, ACTIVITY_FLUSH_MS=15000;
```

### 4.2 A new day starts with the two fields: `js/stats/history-stats.js`

Find:
```
coverageSnapshot:freshCoverageSnapshot(),prompts:freshPrompts(),forms:freshForms()};}
```
Replace with:
```
coverageSnapshot:freshCoverageSnapshot(),prompts:freshPrompts(),forms:freshForms(),activeMs:0,promptTypes:{}};}
```

### 4.3 The type of a prompt, and the lenient normaliser: `js/stats/history-stats.js`

Find:
```
  function normalizeForms(src){const o=freshForms(),s=isObj(src)?src:{};for(const f of FORMS)o[f]=int(s[f])?s[f]:0;return o;}
```
Replace with:
```
  function normalizeForms(src){const o=freshForms(),s=isObj(src)?src:{};for(const f of FORMS)o[f]=int(s[f])?s[f]:0;return o;}
  // Which of the twelve types a prompt target is. The family decides for lines, corners, relationships, compositions and 3D forms; the target type decides for the shapes and the patterns. null when it is none of them.
  function promptTypeKey(target){const t=isObj(target)?target:{};if(Object.prototype.hasOwnProperty.call(FAMILY_TYPE,t.family))return FAMILY_TYPE[t.family];if(Object.prototype.hasOwnProperty.call(TARGET_TYPE,t.targetType))return TARGET_TYPE[t.targetType];return null;}
  // Optional on load: a missing or bad map is empty, a bad entry is dropped. Only known keys above zero are kept.
  function normalizePromptTypes(src){const o={},s=isObj(src)?src:{};for(const k of PROMPT_TYPES)if(int(s[k])&&s[k]>0)o[k]=s[k];return o;}
```

### 4.4 A day loads with the two fields: `js/stats/history-stats.js`

Find:
```
prompts:normalizePrompts(source.prompts),forms:normalizeForms(source.forms)};}
```
Replace with:
```
prompts:normalizePrompts(source.prompts),forms:normalizeForms(source.forms),activeMs:finite(source.activeMs)?source.activeMs:0,promptTypes:normalizePromptTypes(source.promptTypes)};}
```

### 4.5 A completed prompt counts under its type: `js/stats/history-stats.js`

Find:
```
else d.prompts.completed2D++;}d.prompts.visibleMs+=Math.max(0,Number(r.visibleMs)||0);
```
Replace with:
```
else d.prompts.completed2D++;{const type=promptTypeKey(event.target);if(type)d.promptTypes[type]=(d.promptTypes[type]||0)+1;}}d.prompts.visibleMs+=Math.max(0,Number(r.visibleMs)||0);
```

### 4.6 The prompt reset also empties the types: `js/stats/history-stats.js`

Find:
```
else if(domain==='prompts')d.prompts=freshPrompts();
```
Replace with:
```
else if(domain==='prompts'){d.prompts=freshPrompts();d.promptTypes={};}
```

### 4.7 Recording input: `js/stats/history-stats.js`

Find:
```
   function recordForm(form){if(!loaded||!FORMS.includes(form))return false;today().forms[form]++;dirty=true;scheduleFlush();return true;}
```
Replace with:
```
   function recordForm(form){if(!loaded||!FORMS.includes(form))return false;today().forms[form]++;dirty=true;scheduleFlush();return true;}
   // Called on every input (a pointer, the wheel or a key, see 18-autosave-export.js). The first input after load, and the first after more than a minute without one, add nothing; the next one adds the gap since the last. The clock going backwards re-bases without adding.
   let lastInputMs=null,lastActivityFlushMs=0;
   function recordActivity(){if(!loaded)return false;const t=now();if(lastInputMs===null||t<lastInputMs){lastInputMs=t;return false;}const gap=t-lastInputMs;if(gap<ACTIVITY_MIN_STEP_MS)return false;lastInputMs=t;if(gap>ACTIVITY_IDLE_CAP_MS)return false;today().activeMs+=gap;dirty=true;if(t-lastActivityFlushMs>=ACTIVITY_FLUSH_MS){lastActivityFlushMs=t;scheduleFlush();}return true;}
```

### 4.8 Exports: `js/stats/history-stats.js`

Find:
```
   return{load,recordStroke,recordShape,recordRelationship,recordPrompt,applyTerminalEvent,recordForm,updateCoverage,resetDomain,resetAll,flush,scheduleFlush,snapshot,
```
Replace with:
```
   return{load,recordStroke,recordShape,recordRelationship,recordPrompt,applyTerminalEvent,recordForm,recordActivity,updateCoverage,resetDomain,resetAll,flush,scheduleFlush,snapshot,
```

Find:
```
 return{STORAGE_KEY,STORAGE_VERSION,DEFAULT_DEBOUNCE_MS,SHAPES,FORMS,ANGLE_KEYS,dayKeyFromMs,freshDay,freshStats,normalizeParsed,create};
```
Replace with:
```
 return{STORAGE_KEY,STORAGE_VERSION,DEFAULT_DEBOUNCE_MS,SHAPES,FORMS,ANGLE_KEYS,PROMPT_TYPES,promptTypeKey,dayKeyFromMs,freshDay,freshStats,normalizeParsed,create};
```

### 4.9 Listen for input: `js/app/18-autosave-export.js`

Find:
```
window.addEventListener('beforeunload', flushSessionDataForLifecycle);
```
Replace with:
```
window.addEventListener('beforeunload', flushSessionDataForLifecycle);
// Active time on the app (History): any input counts, anywhere in the window. The window is the target so a modal, a panel and the canvas are all covered; capture and passive so nothing can stop it and it never delays scrolling.
['pointerdown', 'pointermove', 'wheel', 'keydown'].forEach((type) => {
  window.addEventListener(type, () => { historyStats.recordActivity(); }, { capture: true, passive: true });
});
```

### 4.10 `docs/PROJECT_OVERVIEW.md` (section 5, storage keys)

Find:
```
art-trainer-history-stats              local-day history
```
Replace with:
```
art-trainer-history-stats              local-day history (per day: counts, distance, active time on app, completed prompts per type)
```

### 4.11 `docs/PROJECT_OVERVIEW.md` (section 9, known limits)

Find:
```
- **No automated tests.** The owner tests by hand.
```
Replace with:
```
- **No automated tests.** The owner tests by hand.
- **History has no active time or per-type prompt split before the version that added them.** `activeMs` (a gap between two inputs of a minute or less counts; `recordActivity`, `js/stats/history-stats.js`, fed by a window listener in `js/app/18-autosave-export.js`) and `promptTypes` (completed prompts per day under the twelve tally types) start at 0 on older days and in older backups. `prompts.completed` still includes the older days.
```

### 4.12 `config.js` (by hand)

Raise the minor number by one and set the patch to 0, whatever it is now. Edit only that value.

## 5. Do not

- Do not add a storage key, a script file or a Settings row.
- Do not change `telemetry-codecs.js`, `data-backup.js`, `data-transaction.js` or any validator other than `normalizeDay` and the new `normalizePromptTypes`.
- Do not make `normalizeDay` reject a day because of the new fields (old saves must load).
- Do not show the numbers anywhere yet.
- Do not bump `STORAGE_VERSION`.
- Do not commit.

## 6. Hand tests

Open the app from `index.html` and the browser console (F12 is the app's own key: use the browser's menu or Ctrl+Shift+I). The first checks read `historyStats` (a global of the app).

1. Reload, then move the mouse around the window for about 5 seconds and stop. In the console run `historyStats.snapshot().days[HistoryStats.dayKeyFromMs(Date.now())].activeMs`. It is a number of about 4000 to 5000 (milliseconds). Wait 70 seconds without touching anything, then move the mouse once and run it again: it has not grown by 70000 (an idle gap counts as nothing; it is within a second or so of the value before).
2. Draw for about 10 seconds with short pauses, then run the same line: it has grown by about the time you were drawing and pausing, not by the time you were away.
3. Press and hold a key (Shift) for 5 seconds without moving the mouse: only a little is added (a held key repeats `keydown` only on some keys; this is expected to be small).
4. Complete one Line prompt, one Corner prompt and one Circle prompt (or Skip the others: Skip adds nothing here). Run `historyStats.snapshot().days[HistoryStats.dayKeyFromMs(Date.now())].promptTypes`: it shows `line: 1`, `corner: 1`, `circle: 1`. Complete a 3D form prompt: `form` goes up by 1. Skip and Stop add nothing to it.
5. Reload (the page saves history on its way out), and run the lines of steps 1 and 4: the values are still there. Settings → Export all, then open the JSON file: inside `telemetry.history.days` the day has `activeMs` and `promptTypes`.
6. Import that same file (Settings → Import all): it is accepted, the page reloads, the values are as in the file. Import an older backup file (one without these fields): accepted, and today's `activeMs` is 0 and `promptTypes` `{}` until you draw.
7. Settings → Reset data → Prompt statistics: `promptTypes` for every day is `{}`, `activeMs` is unchanged. Settings → Reset data → Historical statistics (or Reset all counters): `activeMs` is 0 and `promptTypes` is `{}`. Strokes, Corners and the other counts behave exactly as before in History.
8. Open History (HUD → Stats) and the other views: nothing looks different; no error in the console.
9. With the page open in a background tab for a minute, no time is added (no input arrives).
