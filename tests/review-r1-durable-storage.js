'use strict';
const assert = require('assert');
const Storage = require('../js/storage-adapter');
const Transaction = require('../js/data-transaction');
const Codecs = require('../js/telemetry-codecs');
const Session = require('../js/prompt-session');
const PromptStats = require('../js/prompt-stats');
const FormStats = require('../js/form-practice-stats');
const History = require('../js/history-stats');
const Adaptive = require('../js/adaptive-practice-stats');
const Backup = require('../js/data-backup');

function nativeStore(seed = {}) {
  const map = new Map(Object.entries(seed));
  let fault = null;
  const localStorage = {
    get length() { return map.size; },
    key: i => Array.from(map.keys())[i] ?? null,
    getItem: key => map.has(key) ? map.get(key) : null,
    setItem(key, value) {
      value = String(value);
      if (fault?.('set', String(key), value)) throw new Error('injected quota failure');
      map.set(String(key), value);
    },
    removeItem(key) {
      if (fault?.('remove', String(key), null)) throw new Error('injected remove failure');
      map.delete(String(key));
    },
    clear: () => map.clear()
  };
  return { map, localStorage, failWhen(rule) { fault = rule; }, clearFailure() { fault = null; } };
}
function createAdapter(host, tabId = 'r1') { return Storage.create({ localStorage:host.localStorage }, { tabId }); }
function preferencesBackup() {
  return {
    format:'art-trainer-backup', backupVersion:1,
    included:{telemetry:false,learning:false,preferences:true,drawing:false,activePrompt:false,canvasRelationships:false},
    validSections:{preferences:true},
    payload:{preferences:{version:1,trace:{enabled:false,opacity:0.25,widthCssPx:450},includeDrawingInBackup:false,lastExportRequestedAtMs:null},promptSelection:{category:'mixed',mode:'3d',profile:'full'}}
  };
}
function initialRestoreHost() {
  return nativeStore({
    [Codecs.KEYS.preferences]:JSON.stringify({version:1,trace:{enabled:false,opacity:0.25,widthCssPx:320},includeDrawingInBackup:false,lastExportRequestedAtMs:null}),
    [Codecs.KEYS.promptMode]:'mixed', [Codecs.KEYS.promptProfile]:'varied',
    [Codecs.KEYS.promptSession]:JSON.stringify({version:3,mode:'mixed',profile:'varied',category:'mixed',state:'idle',generation:4,active:null,pendingTerminal:null})
  });
}
function restore(host) { return Transaction.create(createAdapter(host)).restore(preferencesBackup(),{preferences:true}); }

// Record the audited failures before the repair. The checks are all exercised
// in one run so a failure in one phase does not hide the other reproductions.
const failures = [];
function check(name, fn) { try { fn(); console.log(`PASS ${name}`); } catch (error) { failures.push({name,error}); console.log(`REPRO ${name}: ${error.message}`); } }

check('adapter exposes durable storage operations', () => {
  const host=nativeStore(),storage=createAdapter(host);
  assert.strictEqual(typeof storage.setItemDurable,'function');
  assert.strictEqual(typeof storage.getDurableItem,'function');
});

check('committed-marker quota failure is not announced as a saved restore', () => {
  const host=initialRestoreHost();
  host.failWhen((op,key,value)=>op==='set'&&key===Transaction.JOURNAL&&JSON.parse(value||'{}').phase==='committed');
  const result=restore(host);
  assert.strictEqual(result.ok,false);
  host.clearFailure();
  const fresh=Transaction.create(createAdapter(host,'restart-commit-marker'));
  assert.strictEqual(fresh.recoverOnStartup().ok,true);
  assert.strictEqual(JSON.parse(host.map.get(Codecs.KEYS.preferences)).trace.widthCssPx,320,'reload rolls back a failed commit marker');
});

check('committed-journal cleanup failure rolls forward after reload', () => {
  const host=initialRestoreHost();
  host.failWhen((op,key)=>op==='remove'&&key===Transaction.JOURNAL);
  const result=restore(host);
  assert.strictEqual(result.ok,true);
  assert.strictEqual(result.status,'committed-cleanup-pending');
  assert.strictEqual(JSON.parse(host.map.get(Transaction.JOURNAL)).phase,'committed');
  host.clearFailure();
  const fresh=Transaction.create(createAdapter(host,'restart-cleanup'));
  assert.strictEqual(fresh.recoverOnStartup().phase,'committed');
  assert.strictEqual(JSON.parse(host.map.get(Codecs.KEYS.preferences)).trace.widthCssPx,450);
});

check('every selected restore key failure is recoverable by a fresh adapter', () => {
  const selected={preferences:true};
  const encoded=Codecs.encodeSelected(preferencesBackup().payload,selected,{});
  for (const key of Object.keys(encoded)) {
    const host=initialRestoreHost();
    host.failWhen((op,attempted)=>op==='set'&&attempted===key);
    const result=restore(host);
    assert.strictEqual(result.ok,false,`${key} failure was reported as success`);
    host.clearFailure();
    const recovered=Transaction.create(createAdapter(host,`restart-${key}`)).recoverOnStartup();
    assert.strictEqual(recovered.ok,true,`${key} failure did not recover`);
    assert.strictEqual(JSON.parse(host.map.get(Codecs.KEYS.preferences)).trace.widthCssPx,320,`${key} failure changed the original preference`);
  }
});

check('prepared-marker failure does not change selected data', () => {
  const host=initialRestoreHost();
  host.failWhen((op,key,value)=>op==='set'&&key===Transaction.JOURNAL&&JSON.parse(value||'{}').phase==='prepared');
  assert.strictEqual(restore(host).ok,false);
  assert.strictEqual(JSON.parse(host.map.get(Codecs.KEYS.preferences)).trace.widthCssPx,320);
  assert.strictEqual(host.map.has(Transaction.JOURNAL),false,'a failed native prepared-marker write must not become a fake journal');
});

check('terminal preparation and acknowledgement require durable session writes', () => {
  const host=nativeStore(),storage=createAdapter(host),session=Session.create(storage,{now:()=>1000});
  assert(session.load().ok);session.start({promptId:'r1-terminal'},0);
  const terminalEvent={terminalEventId:'r1-terminal:terminal:1',outcome:'completed',target:{promptId:'r1-terminal'}};
  host.failWhen((op,key,value)=>op==='set'&&key===Session.STORAGE_KEY&&value.includes('r1-terminal:terminal:1'));
  const prepared=session.prepareTerminal(terminalEvent);
  assert.strictEqual(prepared.persisted,false);
  assert.strictEqual(session.markTerminalAccounted(terminalEvent.terminalEventId),false);
  assert.strictEqual(session.snapshot().pendingTerminal.terminalEventId,terminalEvent.terminalEventId);
  host.clearFailure();
  const fresh=Session.create(createAdapter(host,'restart-terminal'));assert(fresh.load().ok);
  assert.strictEqual(fresh.snapshot().pendingTerminal,null,'a never-durable preparation must not appear after reload');
});

check('terminal acknowledgement failure leaves the durably prepared event for restart recovery', () => {
  const host=nativeStore(),storage=createAdapter(host),session=Session.create(storage,{now:()=>1000});
  assert(session.load().ok);session.start({promptId:'r1-ack'},0);
  const event={terminalEventId:'r1-ack:terminal:1',outcome:'completed',target:{promptId:'r1-ack'}};
  assert.strictEqual(session.prepareTerminal(event).persisted,true);
  host.failWhen((op,key,value)=>op==='set'&&key===Session.STORAGE_KEY&&JSON.parse(value).pendingTerminal===null);
  assert.strictEqual(session.markTerminalAccounted(event.terminalEventId),false);
  host.clearFailure();
  const fresh=Session.create(createAdapter(host,'restart-terminal-ack'));assert(fresh.load().ok);
  assert.strictEqual(fresh.snapshot().pendingTerminal.terminalEventId,event.terminalEventId);
});

check('prompt, form, history, and adaptive flushes report overlay-only writes', () => {
  const cases=[
    [PromptStats,store=>store.shown({family:'direction',mode:'2d',profile:'varied'})],
    [FormStats,store=>store.record('Box')],
    [History,store=>store.recordStroke({distanceCssPx:40})],
    [Adaptive,store=>store.recordShown({descriptor:{featureKeys:['line|orientation|0']}})]
  ];
  for (const [module,mutate] of cases) {
    const host=nativeStore(),storage=createAdapter(host),store=module.create(storage,{debounceMs:100000});
    const loaded=module===History?store.load({}):store.load();assert(loaded.ok);
    mutate(store);host.failWhen((op,key)=>op==='set'&&key===module.STORAGE_KEY);
    assert.strictEqual(store.flush(),false,`${module.STORAGE_KEY} claimed an overlay write was durable`);
    assert.strictEqual(storage.state().writeAvailable,false,`${module.STORAGE_KEY} fault did not reach native storage`);
  }
});

console.log(`review-r1-durable-storage: ${failures.length ? `${failures.length} reproduced defect(s)` : 'PASS'}`);
if (failures.length) process.exitCode=1;

(async()=>{
  const host=nativeStore(),storage=createAdapter(host),store=PromptStats.create(storage,{debounceMs:100000});
  assert(store.load().ok);const persisted=host.map.get(PromptStats.STORAGE_KEY);store.shown({family:'direction',mode:'2d',profile:'varied'});
  host.failWhen((op,key)=>op==='set'&&key===PromptStats.STORAGE_KEY);assert.strictEqual(store.flush(),false);
  const live={prompts:store.snapshot()},recovery=await Backup.exportRecovery(storage,{liveSnapshots:live});
  assert.strictEqual(recovery.persistedRaw[PromptStats.STORAGE_KEY]??null,persisted??null,'recovery export must label only native durable bytes as persisted');
  assert.strictEqual(recovery.liveSnapshots.prompts.shown,1,'recovery export must retain the coherent in-memory snapshot');
  console.log('review-r1-recovery-export: PASS');
})().catch(error=>{console.error(error);process.exitCode=1;});
