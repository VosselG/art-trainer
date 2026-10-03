const assert = require('assert');
const Session = require('../js/prompt-session');
const PromptStats = require('../js/prompt-stats');
const FormStats = require('../js/form-practice-stats');
const History = require('../js/history-stats');
const Adaptive = require('../js/adaptive-practice-stats');

function storage(seed = {}) {
  const map = new Map(Object.entries(seed));
  return { map, getItem:key=>map.has(key)?map.get(key):null, setItem:(key,value)=>map.set(key,String(value)), removeItem:key=>map.delete(key) };
}
function stores(s, now) {
  const prompts=PromptStats.create(s,{debounceMs:100000}),forms=FormStats.create(s,{debounceMs:100000}),history=History.create(s,{now:()=>now,debounceMs:100000}),adaptive=Adaptive.create(s,{now:()=>now,debounceMs:100000});
  assert(prompts.load().ok);assert(forms.load().ok);assert(history.load({}).ok);assert(adaptive.load().ok);
  return {prompts,forms,history,adaptive};
}
function apply(st,event) {
  assert(st.prompts.applyTerminalEvent(event).ok);
  assert(st.history.applyTerminalEvent(event).ok);
  assert(st.forms.applyTerminalEvent(event).ok);
  assert(st.adaptive.recordTerminal(event.adaptiveSummary).ok);
  for(const store of Object.values(st))assert.strictEqual(store.flush(),true);
}

const now = new Date(2026, 8, 9, 1).getTime();
const s = storage(), session=Session.create(s,{now:()=>now});
assert(session.load().ok);
const target={promptId:'terminal-1',family:'form',targetType:'Box',mode:'mixed',profile:'full',category:'shape'};
session.start(target,0);session.recordStroke(400);
const id=session.nextTerminalEventId(),eventTime=new Date(2026,8,8,23,55).getTime();
const adaptiveSummary={terminalEventId:id,occurredAtMs:eventTime,eventDayKey:'2026-09-08',eventUtcOffsetMinutes:0,promptId:target.promptId,category:'shape',family:'form',dimension:'3d',type:'Box',descriptor:{featureKeys:['form|Box|size|1'],jointKey:'joint|form|Box|size=1|axis=2'},assistance:'freehand',mixedAssistance:false,outcome:'completed',quality:.75,qualityAvailable:true,train:true,components:{geometry:.75},finalizedAttemptCount:1,interruptedAttemptCount:0,totalStrokes:1,visibleMs:1000,drawingMs:400,evaluatorVersion:1,learnerVersion:1,reasonCodes:[]};
const event={terminalEventId:id,outcome:'completed',target,active:session.snapshot().active,runtime:{visibleMs:1000,drawingMs:400,strokeCount:1},dimension:'3d',occurredAtMs:eventTime,eventDayKey:'2026-09-08',eventUtcOffsetMinutes:0,formResults:[{form:'Box',actual:{sizeCssPx:140,axisDeg:30,proportion:1}}],formPairs:[],adaptiveSummary};
assert(session.prepareTerminal(event).persisted);
const first=stores(s,now);apply(first,event);
assert.strictEqual(first.prompts.snapshot().completed,1);assert.strictEqual(first.forms.snapshot().forms.Box,1);assert.strictEqual(first.history.snapshot().days['2026-09-08'].prompts.completed,1);assert.strictEqual(first.history.snapshot().days['2026-09-09'],undefined);assert.strictEqual(first.adaptive.snapshot().totals.completed,1);

// Simulate a crash after all stores saved but before the session cleared its pending event.
const recoveredSession=Session.create(s,{now:()=>now}),loaded=recoveredSession.load();
assert(loaded.ok);assert(loaded.snapshot.pendingTerminal);assert.strictEqual(loaded.snapshot.pendingTerminal.terminalEventId,id);
const replay=stores(s,now);apply(replay,loaded.snapshot.pendingTerminal);
assert.strictEqual(replay.prompts.snapshot().completed,1);assert.strictEqual(replay.forms.snapshot().forms.Box,1);assert.strictEqual(replay.history.snapshot().days['2026-09-08'].prompts.completed,1);assert.strictEqual(replay.adaptive.snapshot().totals.completed,1);assert.strictEqual(replay.adaptive.snapshot().qualityObservationCount,1);
assert(recoveredSession.markTerminalAccounted(id,true));assert.strictEqual(recoveredSession.snapshot().state,'idle');assert.strictEqual(recoveredSession.snapshot().pendingTerminal,null);

// Explicit v2 migrations preserve aggregates and do not overwrite until a flush.
{
  const old={...PromptStats.fresh(),version:2,shown:12,completed:5};delete old.appliedTerminalEventIds;delete old.recentTerminalEventId;
  const m=storage({[PromptStats.STORAGE_KEY]:JSON.stringify(old)}),p=PromptStats.create(m);assert(p.load().migrated);assert.strictEqual(m.getItem(PromptStats.STORAGE_KEY),JSON.stringify(old));assert.strictEqual(p.snapshot().completed,5);p.flush();assert.strictEqual(JSON.parse(m.getItem(PromptStats.STORAGE_KEY)).version,3);
}
{
  const old={...FormStats.fresh(),version:2,total:9,forms:{...FormStats.fresh().forms,Box:3}};delete old.appliedTerminalEventIds;delete old.recentTerminalEventId;
  const m=storage({[FormStats.STORAGE_KEY]:JSON.stringify(old)}),f=FormStats.create(m);assert(f.load().migrated);assert.strictEqual(m.getItem(FormStats.STORAGE_KEY),JSON.stringify(old));assert.strictEqual(f.snapshot().forms.Box,3);f.flush();assert.strictEqual(JSON.parse(m.getItem(FormStats.STORAGE_KEY)).version,3);
}
{
  const old=History.freshStats(now,{});old.version=2;delete old.appliedTerminalEventIds;delete old.recentTerminalEventId;
  const m=storage({[History.STORAGE_KEY]:JSON.stringify(old)}),h=History.create(m,{now:()=>now});assert(h.load({}).migrated);assert.strictEqual(m.getItem(History.STORAGE_KEY),JSON.stringify(old));h.flush();assert.strictEqual(JSON.parse(m.getItem(History.STORAGE_KEY)).version,3);
}
console.log('prompt-terminal-recovery: PASS');
