'use strict';
const assert=require('assert');
const Storage=require('../js/storage-adapter');
const Transaction=require('../js/data-transaction');
const Codecs=require('../js/telemetry-codecs');
const Backup=require('../js/data-backup');
const Session=require('../js/prompt-session');
const Preferences=require('../js/practice-preferences');
const Adaptive=require('../js/adaptive-practice-stats');
const PromptStats=require('../js/prompt-stats');
const History=require('../js/history-stats');
const ShapeCounts=require('../js/shape-counts');
const Practice=require('../js/practice-stats');
const Direction=require('../js/stroke-direction-stats');
const Variation=require('../js/shape-variation-stats');
const Relationships=require('../js/shape-relationship-stats');
const Forms=require('../js/form-practice-stats');
const StrokeStore=require('../js/stroke-store');
let getterDeniedStorage=null;

function nativeStore(seed={}){
  const map=new Map(Object.entries(seed));let failure=null;
  const localStorage={get length(){return map.size;},key:i=>Array.from(map.keys())[i]??null,
    getItem(key){if(failure?.('get',String(key)))throw new Error('injected read failure');return map.has(String(key))?map.get(String(key)):null;},
    setItem(key,value){if(failure?.('set',String(key),String(value)))throw new Error('injected quota failure');map.set(String(key),String(value));},
    removeItem(key){if(failure?.('remove',String(key)))throw new Error('injected remove failure');map.delete(String(key));}};
  return{map,localStorage,failWhen(fn){failure=fn;},clearFailure(){failure=null;}};
}
const adapter=host=>Storage.create({localStorage:host.localStorage},{tabId:'session-only-test'});
function makeStores(storage){
  const shapeCounts=ShapeCounts.create(storage),practice=Practice.create(storage),direction=Direction.create(storage),variation=Variation.create(storage),relationships=Relationships.create(storage),prompts=PromptStats.create(storage),forms=Forms.create(storage),adaptive=Adaptive.create(storage);
  assert(shapeCounts.load().ok);assert(practice.load().ok);assert(direction.load().ok);assert(variation.load().ok);assert(relationships.load().ok);assert(prompts.load().ok);assert(forms.load().ok);assert(adaptive.load().ok);
  const history=History.create(storage);assert(history.load({shapeCounts:shapeCounts.snapshot(),practice:practice.snapshot(),direction:direction.snapshot(),prompts:prompts.snapshot(),forms:forms.snapshot()}).ok);
  return{shapeCounts,practice,direction,variation,relationships,prompts,forms,adaptive,history};
}
function backupInput(storeSet,session,strokes=[]){return{stores:{shapeCounts:storeSet.shapeCounts.snapshot(),practice:storeSet.practice.snapshot(),direction:storeSet.direction.snapshot(),variation:storeSet.variation.snapshot(),relationships:storeSet.relationships.snapshot(),relationshipCanvas:storeSet.relationships.canvasSnapshot(),history:storeSet.history.snapshot(),prompts:storeSet.prompts.snapshot(),forms:storeSet.forms.snapshot()},adaptivePractice:storeSet.adaptive.snapshot(),preferences:Preferences.DEFAULTS,session,strokes,includeDrawing:true};}

// A denied localStorage getter is a clean session-only baseline, while a
// readable existing value that cannot be written remains intact.
{
  const host={};Object.defineProperty(host,'localStorage',{get(){throw new Error('permission denied');}});
  const storage=Storage.create(host),counts=ShapeCounts.create(storage),loaded=counts.load();getterDeniedStorage=storage;
  assert(loaded.ok);assert.deepStrictEqual(counts.snapshot(),{Triangle:0,Square:0,Circle:0});
  const history=History.create(storage);const baseline=history.load({});assert(baseline.ok&&baseline.created&&baseline.sessionOnly,'a new session-only history baseline remains trustworthy without native writes');
  counts.record('Circle');counts.flush();assert.strictEqual(counts.snapshot().Circle,1);assert.strictEqual(storage.state().status,'session-only');
}
{
  const raw=JSON.stringify({Triangle:7,Square:8,Circle:9}),host=nativeStore({[ShapeCounts.STORAGE_KEY]:raw}),storage=adapter(host),counts=ShapeCounts.create(storage);
  assert(counts.load().ok);host.failWhen((op,key)=>op==='set'&&key===ShapeCounts.STORAGE_KEY);
  counts.record('Circle');counts.flush();assert.strictEqual(counts.snapshot().Circle,10);assert.strictEqual(host.map.get(ShapeCounts.STORAGE_KEY),raw,'failed fallback writes must preserve the readable native value');
  assert.strictEqual(storage.getItem(ShapeCounts.STORAGE_KEY),JSON.stringify({Triangle:7,Square:8,Circle:10}),'the live overlay should remain coherent');
}
{
  const host=nativeStore({[ShapeCounts.STORAGE_KEY]:JSON.stringify({Triangle:2,Square:3,Circle:4})});host.failWhen((op,key)=>op==='get'&&key===ShapeCounts.STORAGE_KEY);
  const storage=adapter(host),counts=ShapeCounts.create(storage);assert.strictEqual(counts.load().ok,false,'existing unreadable data must not be replaced with trusted zeroes');
  assert.strictEqual(JSON.parse(host.map.get(ShapeCounts.STORAGE_KEY)).Circle,4);
}

// Three consecutive terminal outcomes remain usable and deduplicate by event
// ID even when neither the terminal journal nor aggregate writes can persist.
const terminalHost=nativeStore(),terminalStorage=adapter(terminalHost),terminalStores=makeStores(terminalStorage),terminalSession=Session.create(terminalStorage,{now:()=>1700000000000});
assert(terminalSession.load().ok);terminalSession.start({promptId:'offline-0',mode:'2d',profile:'varied',family:'primitive',category:'shape',targetType:'Circle'},0);
terminalHost.failWhen(op=>op==='set');
for(let i=0;i<3;i++){
  const state=terminalSession.snapshot(),id=terminalSession.nextTerminalEventId(),target=state.active.target,occurredAtMs=1700000000000+i;
  const adaptiveSummary={terminalEventId:id,occurredAtMs,outcome:'skipped',promptId:target.promptId,category:'shape',family:'primitive',dimension:'2d',assistance:'freehand',mixedAssistance:false,qualityAvailable:false,train:false};
  const event={terminalEventId:id,outcome:'skipped',target,active:state.active,runtime:{visibleMs:10,drawingMs:0,strokeCount:0},dimension:'2d',eventDayKey:'2023-11-14',occurredAtMs,formResults:[],formPairs:[],adaptiveSummary};
  const prepared=terminalSession.prepareTerminal(event);assert(prepared.ok);assert.strictEqual(prepared.persisted,false);
  assert(terminalStores.prompts.applyTerminalEvent(event).ok);assert(terminalStores.history.applyTerminalEvent(event).ok);assert(terminalStores.adaptive.recordTerminal(adaptiveSummary).ok);
  assert.strictEqual(terminalStores.prompts.applyTerminalEvent(event).duplicate,true);assert.strictEqual(terminalStores.history.applyTerminalEvent(event).duplicate,true);assert.strictEqual(terminalStores.adaptive.recordTerminal(adaptiveSummary).duplicate,true);
  terminalStores.prompts.flush();terminalStores.history.flush();terminalStores.adaptive.flush();
  assert(terminalSession.markTerminalAccountedVolatile(id));
  if(i<2)assert(terminalSession.replace({promptId:`offline-${i+1}`,mode:'2d',profile:'varied',family:'primitive',category:'shape',targetType:'Circle'},i+1));
}
assert.strictEqual(terminalStores.prompts.snapshot().skipped,3);assert.strictEqual(terminalStores.history.snapshot().days['2023-11-14'].prompts.skipped,3);assert.strictEqual(terminalStores.adaptive.snapshot().totals.skipped,3);
assert.strictEqual(terminalSession.snapshot().pendingTerminal,null);assert.strictEqual(terminalStorage.state().writeAvailable,false);

// A coherent ordinary backup includes the live terminal aggregates and drawing,
// and remains importable through the journaled durable transaction.
(async()=>{
  const getterDeniedStores=makeStores(getterDeniedStorage),getterDeniedSession=Session.create(getterDeniedStorage);assert(getterDeniedSession.load().ok);
  const cleanSessionOnlyBackup=await Backup.createSnapshot(backupInput(getterDeniedStores,getterDeniedSession.snapshot(),[]));assert(cleanSessionOnlyBackup.included.telemetry,'getter-denied startup can export its clean session-only baseline');
  const cleanHost=nativeStore(),cleanStorage=adapter(cleanHost),baseStores=makeStores(cleanStorage);
  const session=Session.create(cleanStorage);assert(session.load().ok);
  const stroke=StrokeStore.normalizeV2Stroke({width:4,color:'#fff',coords:[0,0,20,20]});assert(stroke);
  const storeSnapshots={...baseStores,prompts:terminalStores.prompts,history:terminalStores.history,adaptive:terminalStores.adaptive};
  const live=await Backup.createSnapshot(backupInput(storeSnapshots,session.snapshot(),[stroke]));
  const text=await Backup.exportText(live),parsed=await Backup.parse(text,{fileSize:text.length});
  assert.strictEqual(parsed.normalized.payload.telemetry.prompts.skipped,3);assert.strictEqual(parsed.normalized.payload.drawing.strokes.length,1);
  const restoredHost=nativeStore(),restoredStorage=adapter(restoredHost),transaction=Transaction.create(restoredStorage);
  const restored=transaction.restore(parsed.normalized,{telemetry:true,learning:true,preferences:true,drawing:true});assert(restored.ok);
  assert.strictEqual(JSON.parse(restoredHost.map.get(Codecs.KEYS.prompts)).skipped,3);
  assert.strictEqual(JSON.parse(restoredHost.map.get(Codecs.ROOT)).strokeCount,1);
  assert.strictEqual(JSON.parse(restoredHost.map.get(`${Codecs.CHUNK_PREFIX}0`)).strokes.length,1);

  // Selected session import stages only its own keys and immediately reloads
  // that store; unselected lifetime telemetry remains untouched in the tab.
  const importHost=nativeStore({[Codecs.KEYS.shapeCounts]:JSON.stringify({Triangle:10,Square:20,Circle:30})}),importStorage=adapter(importHost),importCounts=ShapeCounts.create(importStorage),importAdaptive=Adaptive.create(importStorage);
  assert(importCounts.load().ok);assert(importAdaptive.load().ok);const countsBefore=importCounts.snapshot();
  importStorage.enableSessionOnlyMode();const selected={telemetry:false,learning:true,preferences:false,drawing:false,activePrompt:false};
  const staged=Codecs.encodeSelected(parsed.normalized.payload,selected,{}, {includePromptSession:false});for(const [key,value]of Object.entries(staged))importStorage.stageSessionItem(key,value);
  assert(importAdaptive.load().ok);assert.strictEqual(importCounts.snapshot().Circle,countsBefore.Circle);
  assert.strictEqual(importHost.map.has(Codecs.KEYS.adaptive),false,'session-only import must not write selected data to native storage');
  assert.strictEqual(importStorage.state().sessionOnlyMode,true);assert.strictEqual(Transaction.create(importStorage).restore(parsed.normalized,selected).ok,false,'durable import must stay disabled in session-only mode');

  // Retry writes the complete current dataset in the same journal. If any
  // durable write fails, the prepared journal remains recoverable on reload.
  const retryAccess=importStorage.prepareDurableRetry();assert(retryAccess.ok);
  const retryBackup=await Backup.createSnapshot(backupInput(storeSnapshots,session.snapshot(),[stroke]));
  const retried=Transaction.create(importStorage).persistCurrent(retryBackup);assert(retried.ok);
  assert.strictEqual(importStorage.state().status,'saved-locally');assert.strictEqual(importStorage.state().dirtyKeyCount,0);
  assert.strictEqual(JSON.parse(importHost.map.get(Codecs.KEYS.prompts)).skipped,3);assert.strictEqual(JSON.parse(importHost.map.get(Codecs.ROOT)).strokeCount,1);

  const failingHost=nativeStore({[Preferences.STORAGE_KEY]:JSON.stringify({...Preferences.DEFAULTS,trace:{...Preferences.DEFAULTS.trace,widthCssPx:320}})}),failingStorage=adapter(failingHost);
  failingStorage.enableSessionOnlyMode();failingStorage.prepareDurableRetry();
  const failingBackup=await Backup.createSnapshot(backupInput(storeSnapshots,session.snapshot(),[stroke]));
  failingHost.failWhen((op,key)=>op==='set'&&key===Codecs.KEYS.history);
  const failed=Transaction.create(failingStorage).persistCurrent(failingBackup);assert.strictEqual(failed.ok,false);assert.strictEqual(failed.status,'rolled-back');
  assert.strictEqual(failingHost.map.has(Transaction.JOURNAL),false,'retry should restore every native before-value when rollback writes succeed');
  failingHost.clearFailure();assert.strictEqual(JSON.parse(failingHost.map.get(Preferences.STORAGE_KEY)).trace.widthCssPx,320);

  const fencedHost=nativeStore({[Preferences.STORAGE_KEY]:JSON.stringify({...Preferences.DEFAULTS,trace:{...Preferences.DEFAULTS.trace,widthCssPx:320}})}),fencedStorage=adapter(fencedHost);
  assert(fencedStorage.prepareDurableRetry().ok);fencedStorage.endDurableRetry();
  assert.strictEqual(fencedStorage.state().retryFence,true,'ending an uncommitted retry must keep normal writes overlaid');
  assert.strictEqual(Transaction.create(fencedStorage).restore(parsed.normalized,{preferences:true}).ok,false,'durable restore must stay disabled while an uncommitted retry fence is active');

  // A still-pending durable terminal event cannot be represented as an
  // ordinary backup that falsely omits its unaccounted outcome.
  const pending=Session.create(cleanStorage);pending.load();pending.start({promptId:'pending-durable',mode:'2d',profile:'varied',family:'primitive',category:'shape',targetType:'Circle'});
  const pendingId=pending.nextTerminalEventId();assert(pending.prepareTerminal({terminalEventId:pendingId,outcome:'completed',target:pending.snapshot().active.target}).persisted);
  await assert.rejects(()=>Backup.createSnapshot(backupInput(baseStores,pending.snapshot(),[])),/awaiting durable recovery/);
  console.log('session-only-storage: PASS');
})().catch(error=>{console.error(error);process.exitCode=1;});
