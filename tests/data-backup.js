'use strict';
const assert=require('assert');
const Storage=require('../js/storage-adapter');
const Backup=require('../js/data-backup');
const Transaction=require('../js/data-transaction');
const S=require('../js/shape-counts'),P=require('../js/practice-stats'),D=require('../js/stroke-direction-stats'),V=require('../js/shape-variation-stats'),H=require('../js/history-stats'),R=require('../js/shape-relationship-stats'),Q=require('../js/prompt-stats'),F=require('../js/form-practice-stats'),A=require('../js/adaptive-practice-stats'),Pref=require('../js/practice-preferences');
function freshStores(){const practice=P.normalizeParsed({version:2,strokeCount:0,strokeDistanceCssPx:0,cornerCount:0,angleBins:{'0-30':0,'30-60':0,'60-90':0,'90-120':0,'120-150':0,'150-180':0}}).stats;return{shapeCounts:S.freshCounts(),practice,direction:D.freshStats(),variation:V.freshStats(),history:H.freshStats(Date.now(),{}),relationships:R.freshStats(),relationshipCanvas:R.freshCanvas(),prompts:Q.fresh(),forms:F.fresh()};}
function host(seed={},failKey=null){const map=new Map(Object.entries(seed));let fail=failKey;const localStorage={get length(){return map.size;},key:i=>Array.from(map.keys())[i]??null,getItem:k=>map.has(k)?map.get(k):null,setItem(k,v){if(fail===k)throw new Error('simulated quota');map.set(String(k),String(v));},removeItem:k=>map.delete(String(k))};return{map,localStorage,storage:Storage.create({localStorage},{tabId:'backup-test'}),fail(value){fail=value;}};}
const preferences=()=>({version:1,trace:{enabled:false,opacity:0.25,widthCssPx:320},includeDrawingInBackup:false,lastExportRequestedAtMs:null});
const session=()=>({version:3,mode:'mixed',profile:'varied',category:'mixed',state:'idle',generation:0,active:null,pendingTerminal:null});
async function snapshot(full,shapeCounts=S.freshCounts()){
  const stores=freshStores();stores.shapeCounts=shapeCounts;
  return Backup.createSnapshot({stores,adaptivePractice:A.fresh(),preferences:preferences(),session:session(),strokes:full?[{width:4,color:'#fff',coords:[0,0,10,10],minX:0,minY:0,maxX:10,maxY:10}]:[],includeDrawing:full,now:1790980000000,crypto:{}});
}
(async()=>{
  assert.strictEqual(Backup.sha256('abc'),'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad','portable SHA-256 fallback matches the published abc vector');
  const telemetry=await snapshot(false,{Triangle:2,Square:1,Circle:0}),text=await Backup.exportText(telemetry),checked=await Backup.parse(text,{crypto:{}});
  assert.strictEqual(checked.normalized.included.drawing,false);
  assert.strictEqual(checked.preview.shapeCounts.Triangle,2);
  assert.strictEqual(checked.normalized.payload.drawing,null);
  assert.match(checked.normalized.integrity.payloadDigest,/^[a-f0-9]{64}$/);
  const damaged=JSON.parse(text);damaged.payload.telemetry.shapeCounts.Triangle=9;
  await assert.rejects(()=>Backup.parse(JSON.stringify(damaged),{crypto:{}}),/integrity check/i);
  const unsupported=JSON.parse(text);unsupported.backupVersion=2;
  await assert.rejects(()=>Backup.parse(JSON.stringify(unsupported),{crypto:{}}),/unsupported or malformed/i);

  const full=await snapshot(true,{Triangle:5,Square:3,Circle:8}),fullText=await Backup.exportText(full),fullParsed=await Backup.parse(fullText,{crypto:{}});
  assert.strictEqual(fullParsed.preview.drawingStrokeCount,1);
  assert.strictEqual(fullParsed.normalized.included.canvasRelationships,true);
  assert.strictEqual(fullParsed.normalized.payload.drawing.version,2);
  assert.strictEqual(fullParsed.normalized.payload.canvasRelationships.registry.instances.length,0);

  const invalidActive=await Backup.createSnapshot({stores:freshStores(),adaptivePractice:A.fresh(),preferences:preferences(),session:{...session(),state:'active',generation:1,active:{target:{promptId:'unsupported-active',family:'unknown'}}},strokes:[{width:4,color:'#fff',coords:[0,0,10,10]}],includeDrawing:true,crypto:{}});
  assert.strictEqual(invalidActive.included.drawing,true,'an unsupported resumable prompt should not block a drawing backup');
  assert.strictEqual(invalidActive.included.activePrompt,false,'only the unsupported prompt section should be omitted');

  const target=host({'art-trainer-shape-counts':JSON.stringify({Triangle:100,Square:0,Circle:0}),'unrelated-site-data':'private'});
  const restored=Transaction.create(target.storage).restore(checked.normalized,{telemetry:true,learning:true,preferences:true,drawing:false,activePrompt:false});
  assert.strictEqual(restored.ok,true);
  assert.strictEqual(JSON.parse(target.map.get('art-trainer-shape-counts')).Triangle,2);
  assert.strictEqual(target.map.get('unrelated-site-data'),'private','restore leaves unrelated browser keys untouched');
  assert.strictEqual(target.map.has('art-trainer-data-operation-lock'),false,'restore lock is released');
  assert.strictEqual(target.map.has('art-trainer-strokes'),false,'telemetry-only restore leaves absent drawing absent');

  const manifest=JSON.stringify({version:3,format:'chunked',strokeCount:1,chunkCount:1,chunkSize:256,tailCount:1}),chunk=JSON.stringify({version:3,index:0,strokes:[{width:4,color:'#fff',coords:[0,0,5,5],bounds:[-2,-2,7,7]}]});
  const preserve=host({'art-trainer-strokes':manifest,'art-trainer-strokes:v3:chunk:0':chunk});
  assert.strictEqual(Transaction.create(preserve.storage).restore(checked.normalized,{telemetry:true,learning:false,preferences:false,drawing:false,activePrompt:false}).ok,true);
  assert.strictEqual(preserve.map.get('art-trainer-strokes'),manifest,'telemetry restore keeps existing drawing');

  const rollbackHost=host({'art-trainer-shape-counts':JSON.stringify({Triangle:100,Square:0,Circle:0})},'art-trainer-practice-preferences');
  const failure=Transaction.create(rollbackHost.storage).restore(checked.normalized,{telemetry:true,learning:false,preferences:true,drawing:false,activePrompt:false});
  assert.strictEqual(failure.ok,false);
  assert.strictEqual(failure.status,'recovery-required','a write failure retains the journal for startup rollback');
  assert(rollbackHost.map.has('art-trainer-import-journal'));
  rollbackHost.fail(null);
  const restarted=Storage.create({localStorage:rollbackHost.localStorage},{tabId:'restart-test'});
  const recovery=Transaction.create(restarted).recoverOnStartup();
  assert.strictEqual(recovery.ok,true);
  assert.strictEqual(JSON.parse(rollbackHost.map.get('art-trainer-shape-counts')).Triangle,100,'prepared journal recovery restores original bytes');
  assert.strictEqual(rollbackHost.map.has('art-trainer-import-journal'),false);
  console.log('data-backup: PASS');
})().catch(error=>{console.error(error);process.exitCode=1;});
