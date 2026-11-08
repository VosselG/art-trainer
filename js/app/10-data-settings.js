function resetResultOk(result) { return result && result.ok === true; }
function beginDataOperation(kind){
  if(dataOperationInProgress)throw new Error('Another data operation is already running.');
  const status=appStorage.state?.();let locked=false;
  if(status?.readAvailable&&(status.writeAvailable||status.retryInProgress)){if(!appStorage.acquireLock?.(60000))throw new Error('Another Art Trainer tab is using the data store. Close it and retry.');locked=true;}
  const pausedNext=promptCompletionTimer!==null&&!!promptCompletionResumeCallback,remaining=pausedNext?Math.max(0,(promptCompletionDueAt||Date.now())-Date.now()):0;
  if(pausedNext){clearTimeout(promptCompletionTimer);promptCompletionTimer=null;}
  dataOperationInProgress=true;dataOperationKind=kind;document.body.classList.add('is-data-operation');
  let finished=false;
  return({discard=false}={})=>{
    if(finished)return;finished=true;dataOperationInProgress=false;dataOperationKind=null;document.body.classList.remove('is-data-operation');if(locked)appStorage.releaseLock?.();
    if(pausedNext&&promptCompletionResumeCallback&&!discard){promptCompletionDueAt=Date.now()+remaining;promptCompletionTimer=setTimeout(promptCompletionResumeCallback,remaining);}
    drainPendingTracePreferenceChange();
    if(discard){deferredRecognitionBatches=[];deferredFormResults=[];return;}
    const batches=deferredRecognitionBatches;deferredRecognitionBatches=[];for(const batch of batches)applyRecognitionResults(batch);
    const forms=deferredFormResults;deferredFormResults=[];for(const message of forms)applyFormRecognitionResult(message);
  };
}

function performResetDomain(domain) {
  if(dataOperationInProgress){statsDrawerState.resetMessage='Wait for the current data operation to finish.';renderStatsDrawer();return{ok:false,error:new Error('Data operation is active.')};}
  let result = {ok:true};
  if (domain === 'triangle-count') result = shapeCountsStore.resetShape('Triangle');
  else if (domain === 'square-count') result = shapeCountsStore.resetShape('Square');
  else if (domain === 'circle-count') result = shapeCountsStore.resetShape('Circle');
  else if (domain === 'stroke-count') result = practiceStats.resetStrokeCount();
  else if (domain === 'stroke-distance') result = practiceStats.resetStrokeDistance();
  else if (domain === 'corners') result = practiceStats.resetCorners();
  else if (domain === 'direction') result = strokeDirectionStats.resetAll();
  else if (domain === 'triangle-variation') result = shapeVariationStats.resetShape('Triangle');
  else if (domain === 'square-variation') result = shapeVariationStats.resetShape('Square');
  else if (domain === 'circle-variation') result = shapeVariationStats.resetShape('Circle');
  else if (domain === 'history') result = historyStats.resetAll(currentTelemetrySnapshot());
  else if (domain === 'relationships') {
    result = shapeRelationshipStats.resetAll();
    if (resetResultOk(result)) result = historyStats.resetDomain('relationships', currentTelemetrySnapshot());
  } else if (domain === 'prompts') {
    result = promptStats.reset();
    if (resetResultOk(result)) result = historyStats.resetDomain('prompts', currentTelemetrySnapshot());
    if (resetResultOk(result) && promptSession.snapshot().state === 'active') rebaseActivePromptEvidence(true, true);
  } else if (domain === 'forms') {
    result = formPracticeStats.reset();
    if (resetResultOk(result)) result = historyStats.resetDomain('forms', currentTelemetrySnapshot());
    if (resetResultOk(result) && ['form','formComposition'].includes(promptSession.snapshot().active?.target?.family)) rebaseActivePromptEvidence(false, false);
  } else if (domain === 'all-telemetry') {
    const sessionClean=promptSession.discardPendingTerminal();
    if(!sessionClean)result={ok:false,error:new Error('The pending prompt outcome could not be durably cleared; telemetry was not reset.')};
    else {
      adaptivePracticeStats?.cancelPendingWrites?.();
      const results = [shapeCountsStore.resetAll(), practiceStats.resetAll(), strokeDirectionStats.resetAll(), shapeVariationStats.resetAll(), shapeRelationshipStats.resetAll(), promptStats.reset(), formPracticeStats.reset()];
      if(adaptivePracticeStats)results.push({ok:adaptivePracticeStats.resetLearning()});
      result = results.find(r => !resetResultOk(r)) || {ok:true};
    }
    if (resetResultOk(result)) result = historyStats.resetAll(currentTelemetrySnapshot());
    if (resetResultOk(result) && promptSession.snapshot().state === 'active') rebaseActivePromptEvidence(true, true);
  } else if (domain === 'adaptive-learning') {
    result = adaptivePracticeStats ? { ok: adaptivePracticeStats.resetLearning() } : { ok:false, error:new Error('Adaptive practice is unavailable.') };
    if (resetResultOk(result) && promptSession.snapshot().state === 'active') {
      rebaseActivePromptEvidence(true, false);
      const active=promptSession.snapshot().active;
      adaptivePracticeStats.recordShown({assistance:active?.assistance||'freehand',category:active?.target?.category||'shape',descriptor:active?.target?.learningDescriptor||PromptGeometry.descriptor(active?.target,active?.effectiveTransform?.displayScale||1),noveltyDescriptor:compactPromptNoveltyDescriptor(active?.target)});
    }
  } else if (domain === 'trace-preferences') {
    const wasVisible=!!practicePreferences?.snapshot().trace.enabled;
    result = practicePreferences ? { ok: practicePreferences.resetTracePreferences() } : { ok:false, error:new Error('Tracing preferences are unavailable.') };
    if (resetResultOk(result)) {
      const active=promptSession.snapshot();
      if(active.state==='active'&&active.active&&wasVisible){interruptActivePromptAttempt(false);promptSession.setAssessmentContext({visibleTrace:false,effectiveTransform:active.active.effectiveTransform});}
      renderPromptCard();
    }
  }
  if (resetResultOk(result) && !['history','relationships','prompts','forms','all-telemetry','adaptive-learning','trace-preferences'].includes(domain)) {
    const historyResult = historyStats.resetDomain(domain, currentTelemetrySnapshot());
    if (!resetResultOk(historyResult)) result = historyResult;
  }
  if (resetResultOk(result)) {
    updateShapeHUD(); updatePracticeHUD();
    statsDrawerState.resetMessage = domain === 'all-telemetry' ? 'All counters and telemetry reset. Drawing preserved.' : domain==='adaptive-learning' ? 'Adaptive learning reset. Practice history and your drawing were preserved.' : domain==='trace-preferences' ? 'Tracing reset to off with the default opacity and size.' : 'Reset complete.';
  } else {
    statsDrawerState.resetMessage = 'Reset could not be fully saved. Check browser storage.';
    console.warn('Telemetry reset failed:', result && result.error);
  }
  statsDrawerState.pendingResetDomain = null;
  renderStatsDrawer();
  return result;
}

function appendResetRow(container,labelText,domain,description='') {
  const row=createStatsElement('div',`settings-reset-row${statsDrawerState.pendingResetDomain===domain?' is-confirming':''}`);
  const copy=createStatsElement('div','settings-reset-copy');copy.appendChild(createStatsElement('div','settings-reset-label',labelText));if(description)copy.appendChild(createStatsElement('div','settings-reset-description',description));row.appendChild(copy);
  if(statsDrawerState.pendingResetDomain===domain){
    const actions=createStatsElement('div','settings-reset-actions');const cancel=createStatsElement('button','settings-button','Cancel');cancel.type='button';cancel.addEventListener('click',()=>{statsDrawerState.pendingResetDomain=null;renderStatsDrawer();});
    const confirm=createStatsElement('button','settings-button is-danger',domain==='all-telemetry'?'Reset everything':'Reset');confirm.type='button';confirm.addEventListener('click',()=>performResetDomain(domain));actions.appendChild(cancel);actions.appendChild(confirm);row.appendChild(actions);
  }else{const button=createStatsElement('button','settings-button','Reset');button.type='button';button.addEventListener('click',()=>{statsDrawerState.pendingResetDomain=domain;statsDrawerState.resetMessage='';renderStatsDrawer();});row.appendChild(button);}container.appendChild(row);
}

function flushAppDataForBackup(){
  if(isDrawing||currentStroke)throw new Error('Finish the stroke to export or restore data.');
  promptSession.commitVisible();
  for(const store of [shapeCountsStore,practiceStats,strokeDirectionStats,shapeVariationStats,historyStats,shapeRelationshipStats,promptStats,formPracticeStats])if(store&&typeof store.flush==='function')try{store.flush();}catch(_){}
  if(practicePreferences)practicePreferences.flush();
  if(adaptivePracticeStats)adaptivePracticeStats.flush();
  promptSession.persist();
  try{window.saveSession();}catch(_){}
}

function currentBackupStores(){return{shapeCounts:shapeCountsStore.snapshot(),practice:practiceStats.snapshot(),direction:strokeDirectionStats.snapshot(),variation:shapeVariationStats.snapshot(),history:historyStats.snapshot(),relationships:shapeRelationshipStats.snapshot(),relationshipCanvas:shapeRelationshipStats.canvasSnapshot(),prompts:promptStats.snapshot(),forms:formPracticeStats.snapshot()};}
function backupDiagnostics(){const diagnostics=[];for(const[name,result]of Object.entries({shapeCounts:shapeCountsLoadResult,practice:practiceLoadResult,direction:strokeDirectionLoadResult,variation:shapeVariationLoadResult,history:historyLoadResult,relationships:relationshipLoadResult,prompts:promptStatsLoadResult,forms:formPracticeLoadResult,preferences:practicePreferencesLoadResult,adaptive:adaptivePracticeLoadResult,promptSession:promptSessionLoadResult}))if(result&&!result.ok)diagnostics.push({domain:name,key:'',code:'load-blocked',message:String(result.error?.message||result.error||'Stored data could not be loaded safely.')});return diagnostics;}
function makeLiveBackupSnapshot(includeDrawing){
  const unavailable=backupDiagnostics();if(unavailable.length)throw new Error(`A complete ordinary backup is unavailable because these domains could not be trusted: ${unavailable.map(x=>x.domain).join(', ')}. Export recovery data to preserve their raw stored values.`);
  if(includeDrawing&&persistenceLoadBlocked)throw new Error('The drawing store could not be loaded safely. Export recovery data instead of claiming a complete drawing backup.');
  const session=promptSession.snapshot();
  if(session.pendingTerminal){const id=session.pendingTerminal.terminalEventId;if(!volatileTerminalIds.has(id))throw new Error('A durable prompt outcome is still awaiting recovery. Resolve it before creating an ordinary backup; use Export recovery data to preserve current values.');session.pendingTerminal=null;}
  if(session.active&&volatileTerminalIds.has(session.active.terminalEventId)){session.active.terminalEventId=null;session.active.terminalOutcome=null;}
  return DataBackup.createSnapshot({stores:currentBackupStores(),adaptivePractice:adaptivePracticeStats.snapshot(),preferences:practicePreferences.snapshot(),session,strokes:includeDrawing?strokes.slice(0,completedStrokeCount()):[],includeDrawing});
}
function downloadJsonText(text,filename){const blob=new Blob([text],{type:'application/json;charset=utf-8'}),url=URL.createObjectURL(blob),anchor=document.createElement('a');anchor.href=url;anchor.download=filename;document.body.appendChild(anchor);anchor.click();document.body.removeChild(anchor);setTimeout(()=>URL.revokeObjectURL(url),60000);}

async function exportArtTrainerBackup(){
  let finishOperation=null;
  try{
    drainPendingTracePreferenceChange();
    finishOperation=beginDataOperation('export');
    flushAppDataForBackup();
    const includeDrawing=!!practicePreferences?.snapshot().includeDrawingInBackup;
    practicePreferences.setLastExportRequestedAt(Date.now());practicePreferences.flush();
    const snapshot=await makeLiveBackupSnapshot(includeDrawing),text=await DataBackup.exportText(snapshot),env=JSON.parse(text);
    downloadJsonText(text,DataBackup.filename('backup',env.createdAtMs,env.exportId));
    statsDrawerState.backupMessage=`Backup download requested. ${includeDrawing?'Drawing and a resumable prompt were included where available.':'Drawing and the active prompt were excluded.'} Check browser downloads; Art Trainer cannot verify the save location.`;
  }catch(error){statsDrawerState.backupMessage=`Backup could not be created: ${error.message||error}. Use Export recovery data to preserve readable raw values.`;}
  finally{finishOperation?.();}
  renderStatsDrawer();
}

function chooseAndRestoreBackup(){
  const input=document.createElement('input');input.type='file';input.accept='.json,application/json';input.hidden=true;
  input.addEventListener('change',async()=>{
    const file=input.files&&input.files[0];if(!file)return;
    try{
      if(file.size>DataBackup.MAX_BYTES)throw new Error('Backup is larger than the 64 MiB import limit.');
      const checked=await DataBackup.parse(await file.text(),{fileSize:file.size});
      statsDrawerState.importPreview=checked;const inc=checked.normalized.included,valid=checked.normalized.validSections;
      statsDrawerState.importSelection={telemetry:!!inc.telemetry&&valid.telemetry,learning:!!inc.learning&&valid.learning,preferences:!!inc.preferences&&valid.preferences,drawing:!!inc.drawing&&valid.drawing,activePrompt:!!inc.activePrompt&&valid.activePrompt&&valid.drawing&&valid.preferences};
      statsDrawerState.backupMessage=checked.errors.length?`Some sections are invalid and will need to be deselected: ${checked.errors.join(' ')}`:'';renderStatsDrawer();
    }catch(error){statsDrawerState.backupMessage=`Restore failed: ${error.message||error}`;renderStatsDrawer();}
    finally{input.remove?.();}
  });
  document.body.appendChild(input);input.click();
}

async function exportRecoveryData(){
  try{const text=await DataBackup.exportRecoveryText(appStorage,{diagnostics:backupDiagnostics(),liveSnapshots:{telemetry:currentBackupStores(),adaptivePractice:adaptivePracticeStats.snapshot(),preferences:practicePreferences.snapshot(),activePrompt:promptSession.snapshot(),sessionRecoverySnapshots}}),env=JSON.parse(text);downloadJsonText(text,DataBackup.filename('recovery',env.createdAtMs,env.exportId));statsDrawerState.backupMessage='Recovery data download requested. It preserves allowlisted raw values for diagnosis and cannot be imported as an ordinary backup.';}
  catch(error){statsDrawerState.backupMessage=`Recovery export failed: ${error.message||error}`;}
  renderStatsDrawer();
}

async function preserveSessionRecoverySnapshot(){
  const allow=new Set([...TelemetryCodecs.FIXED_KEYS,DataTransaction.JOURNAL]);
  for(const key of appStorage.keys?.()||[])if(TelemetryCodecs.chunkIndex(key)!==null)allow.add(key);
  const raw=Object.create(null);for(const key of allow)try{raw[key]=appStorage.getItem(key);}catch(error){raw[key]={readError:String(error?.message||error)};}
  const snapshot={capturedAtMs:Date.now(),storageStatus:appStorage.state?.()||{},raw,liveSnapshots:{telemetry:currentBackupStores(),adaptivePractice:adaptivePracticeStats.snapshot(),preferences:practicePreferences.snapshot(),promptSession:promptSession.snapshot(),strokes:strokes.slice(0,completedStrokeCount())},coherentBackup:null};
  let coherent=Promise.resolve(null);
  if(!backupDiagnostics().length)try{coherent=makeLiveBackupSnapshot(true).catch(()=>null);}catch(_){}
  appStorage.enableSessionOnlyMode();
  try{snapshot.coherentBackup=await coherent;}catch(_){}
  sessionRecoverySnapshots.push(snapshot);
}

function reloadSessionSectionsFromStorage(selection,promptSelection=null){
  if(selection.telemetry){
    shapeCountsLoadResult=shapeCountsStore.load();practiceLoadResult=practiceStats.load();strokeDirectionLoadResult=strokeDirectionStats.load();shapeVariationLoadResult=shapeVariationStats.load();
    promptStatsLoadResult=promptStats.load();formPracticeLoadResult=formPracticeStats.load();
    if(shapeCountsLoadResult.ok===false||practiceLoadResult.ok===false||strokeDirectionLoadResult.ok===false||shapeVariationLoadResult.ok===false||promptStatsLoadResult.ok===false||formPracticeLoadResult.ok===false)throw new Error('A selected telemetry section could not be loaded into the live stores.');
    historyLoadResult=historyStats.load(currentTelemetrySnapshot());
    if(!historyLoadResult.ok)throw new Error('The selected history section could not be loaded into the live store.');
  }
  if(selection.learning){adaptivePracticeLoadResult=adaptivePracticeStats.load();if(!adaptivePracticeLoadResult.ok)throw new Error('The selected learning section could not be loaded into the live store.');}
  if(selection.preferences){practicePreferencesLoadResult=practicePreferences.load();if(!practicePreferencesLoadResult.ok)throw new Error('The selected preferences section could not be loaded into the live store.');}
  if(selection.drawing||selection.telemetry&&!selection.drawing){
    relationshipLoadResult=shapeRelationshipStats.load();
    if(selection.drawing&&shapeRelationshipStats.state().blockedCanvas)throw new Error('The selected drawing relationship registry could not be loaded.');
    if(selection.telemetry&&shapeRelationshipStats.state().blockedStats)throw new Error('The selected relationship telemetry could not be loaded.');
  }
  if(selection.drawing){
    initialLoadResult=strokePersistence.load();if(!initialLoadResult.ok)throw new Error(`The selected drawing could not be loaded: ${initialLoadResult.error||'invalid drawing data'}`);
    strokes=initialLoadResult.strokes;persistenceLoadBlocked=false;hasUnsavedChanges=false;isStorageFull=false;hideStorageWarning();spatialGrid.rebuild(strokes);
  }
  if(selection.activePrompt){
    if(promptCompletionTimer!==null)clearTimeout(promptCompletionTimer);promptCompletionTimer=null;promptCompletionDueAt=null;promptCompletionResumeCallback=null;promptCompletionAck=null;
    promptSessionLoadResult=promptSession.load();if(!promptSessionLoadResult.ok)throw new Error('The selected active prompt could not be loaded into the live session.');
  }else if(selection.preferences&&promptSelection){
    const selected=promptSelection;
    promptSession.setMode(selected.mode);promptSession.setProfile(selected.profile);promptSession.setCategory(selected.category);
  }
  if(selection.drawing||selection.activePrompt){
    recognitionStrokeId++;recognitionEngine.reset();formRecognitionEngine.reset();clearPromptCandidateEvidence();
    if(promptSession.snapshot().state==='active')promptSession.rebase(recognitionStrokeId,false);
  }
  renderFullScene();renderTraceReference();renderPromptCard();
}

async function loadSelectedBackupForSession(){
  const preview=statsDrawerState.importPreview,selection=statsDrawerState.importSelection;if(!preview||!selection)return;
  let finishOperation=null;
  try{
    if(!Object.values(selection).some(Boolean))throw new Error('Select at least one valid section.');
    if(selection.activePrompt&&(!selection.drawing||!selection.preferences))throw new Error('Resuming an active prompt requires Drawing and Preferences & practice selection.');
    const next=TelemetryCodecs.encodeSelected(preview.normalized.payload,selection,{}, {includePromptSession:!!selection.activePrompt});
    const checked=TelemetryCodecs.validateEntries(next,{includeDrawing:!!selection.drawing});if(!checked.ok)throw new Error(`The selected data failed a final validation check: ${checked.error}`);
    const targets=new Set(Object.keys(next));
    if(selection.drawing)for(const key of appStorage.keys?.()||[])if(TelemetryCodecs.chunkIndex(key)!==null)targets.add(key);
    drainPendingTracePreferenceChange();
    if(!window.confirm('Load the selected sections for this session only? They will replace those sections in this tab. Export a backup before closing to keep them.'))return;
    finishOperation=beginDataOperation('session-import');
    await preserveSessionRecoverySnapshot();
    appStorage.enableSessionOnlyMode();
    for(const key of targets)appStorage.stageSessionItem(key,Object.prototype.hasOwnProperty.call(next,key)?next[key]:null);
    reloadSessionSectionsFromStorage(selection,preview.normalized.payload.promptSelection);
    statsDrawerState.importPreview=null;statsDrawerState.importSelection=null;
    statsDrawerState.backupMessage='Selected sections are loaded for this session only. Previous session data is retained in recovery snapshots; export a backup before closing.';
    finishOperation();finishOperation=null;
  }catch(error){statsDrawerState.backupMessage=`Session-only import did not complete: ${error.message||error}`;}
  finally{finishOperation?.();renderStatsDrawer();}
}

async function retryStoragePersistence(){
  let finishOperation=null,retryPrepared=false,retryCommitted=false;
  try{
    if(dataOperationInProgress)throw new Error('Another data operation is already running.');
    if(isDrawing||currentStroke)throw new Error('Finish the active stroke before retrying storage.');
    drainPendingTracePreferenceChange();
    const access=appStorage.prepareDurableRetry?.();if(!access?.ok)throw access?.error||new Error('Native browser storage is still unavailable.');
    retryPrepared=true;
    finishOperation=beginDataOperation('retry-storage');
    const snapshot=await makeLiveBackupSnapshot(true);
    const result=dataTransaction.persistCurrent(snapshot,{pause:()=>document.body.classList.add('is-restoring'),resume:()=>document.body.classList.remove('is-restoring')},promptSession.snapshot());
    if(!result.ok){if(result.status==='recovery-required')throw new Error('The durable journal needs recovery before retry can continue.');throw result.error||new Error('Current session data could not be saved durably.');}
    retryCommitted=true;
    reloadSessionSectionsFromStorage({telemetry:true,learning:true,preferences:true,drawing:true,activePrompt:false});
    statsDrawerState.backupMessage='Current session data was validated and saved to browser storage.';
  }catch(error){statsDrawerState.backupMessage=`Storage retry did not complete: ${error.message||error}`;}
  finally{try{finishOperation?.();}finally{if(retryPrepared&&!retryCommitted)appStorage.endDurableRetry?.();renderStatsDrawer();}}
}

async function replaceSelectedBackupData(){
  const preview=statsDrawerState.importPreview,selection=statsDrawerState.importSelection;if(!preview||!selection)return;
  let finishOperation=null;
  try{
    const storage=appStorage.state?.()||{};if(!storage.readAvailable||!storage.writeAvailable||storage.sessionOnlyMode)throw new Error('Durable import is unavailable until readable and writable browser storage is restored. Use Load for this session only to practice from the selected sections.');
    drainPendingTracePreferenceChange();
    if(!Object.values(selection).some(Boolean))throw new Error('Select at least one valid section.');
    if(selection.activePrompt&&(!selection.drawing||!selection.preferences))throw new Error('Resuming an active prompt requires Drawing and Preferences & practice selection.');
    finishOperation=beginDataOperation('restore');
    flushAppDataForBackup();
    try{const current=await makeLiveBackupSnapshot(selection.drawing),text=await DataBackup.exportText(current),env=JSON.parse(text);downloadJsonText(text,DataBackup.filename('recovery',env.createdAtMs,env.exportId));}
    catch(_){const recovery=await DataBackup.exportRecoveryText(appStorage,{diagnostics:backupDiagnostics(),liveSnapshots:{telemetry:currentBackupStores(),adaptivePractice:adaptivePracticeStats.snapshot(),preferences:practicePreferences.snapshot()}}),env=JSON.parse(recovery);downloadJsonText(recovery,DataBackup.filename('recovery',env.createdAtMs,env.exportId));}
    const yes=window.confirm('Replace the selected data with this backup? Existing selected counters and learning data will be replaced. Close other Art Trainer tabs before restoring. Current practice will end; selected data will be replaced.');if(!yes)return;
    const result=dataTransaction.restore(preview.normalized,selection,{pause:()=>document.body.classList.add('is-restoring'),resume:()=>document.body.classList.remove('is-restoring')});
    if(!result.ok){if(result.status==='recovery-required'){window.alert('Restore needs recovery. Art Trainer will reload and replay its restore journal.');finishOperation({discard:true});finishOperation=null;window.location.reload();return;}throw result.error||new Error('Restore failed.');}
    finishOperation({discard:true});finishOperation=null;promptCompletionTimer=null;promptCompletionDueAt=null;promptCompletionResumeCallback=null;recognitionEngine.reset();formRecognitionEngine.reset();clearPromptCandidateEvidence();
    window.alert('Backup restored. Art Trainer will reload now.');window.location.reload();
  }catch(error){statsDrawerState.backupMessage=`Restore did not complete: ${error.message||error}`;renderStatsDrawer();}
  finally{finishOperation?.();}
}

function renderImportPreview(section){
  const preview=statsDrawerState.importPreview,selected=statsDrawerState.importSelection;if(!preview||!selected)return;
  const env=preview.normalized,details=preview.preview,valid=env.validSections;
  section.appendChild(createStatsElement('div','settings-reset-description',`Backup from ${new Date(details.createdAtIso).toLocaleString()} (${details.timezone}) · format v${details.backupVersion}. Current practice will end; selected data will be replaced.`));
  const addChoice=(key,label,enabled,description)=>{const row=createStatsElement('label','settings-option-row'),box=createStatsElement('input','settings-option-checkbox');box.type='checkbox';box.checked=!!selected[key];box.disabled=!enabled;box.addEventListener('change',()=>{selected[key]=!!box.checked;if(key==='drawing'&&!box.checked)selected.activePrompt=false;if(key==='preferences'&&!box.checked)selected.activePrompt=false;renderStatsDrawer();});row.appendChild(box);row.appendChild(createStatsElement('span','',`${label}${description?` · ${description}`:''}`));section.appendChild(row);};
  const incoming=details.shapeCounts||{},current=shapeCountsStore.snapshot();
  addChoice('telemetry','Telemetry',valid.telemetry,`shapes T/S/C ${current.Triangle}/${current.Square}/${current.Circle} → ${incoming.Triangle}/${incoming.Square}/${incoming.Circle}; prompts ${promptStats.snapshot().shown} → ${details.promptTotals?.shown??'—'}`);
  addChoice('learning','Adaptive learning',valid.learning,`quality samples ${adaptivePracticeStats.snapshot().qualityObservationCount} → ${details.learning?.qualityObservationCount??'—'} (freehand ${details.learning?.freehand??'—'}, traced ${details.learning?.traced??'—'})`);
  addChoice('preferences','Preferences & practice selection',valid.preferences,`trace ${practicePreferences.snapshot().trace.enabled?'on':'off'} → ${details.tracePreferences?.enabled?'on':'off'}; mode/category are included`);
  addChoice('drawing','Drawing & matching canvas relationships',valid.drawing,`strokes ${strokes.length} → ${details.drawingStrokeCount??'—'}; registry restores with drawing`);
  addChoice('activePrompt','Active prompt',valid.activePrompt&&selected.drawing&&selected.preferences,details.activePromptCanResume?'Resumes with a fresh recognition boundary.':'No resumable active prompt is available.');
  for(const message of preview.errors.concat(preview.warnings))section.appendChild(createStatsElement('div','settings-message',message));
  const storage=appStorage.state?.()||{},durableImportAvailable=storage.readAvailable&&storage.writeAvailable&&!storage.sessionOnlyMode&&!storage.retryFence;
  const actions=createStatsElement('div','settings-backup-actions'),cancel=createStatsElement('button','settings-button','Cancel');cancel.type='button';cancel.addEventListener('click',()=>{statsDrawerState.importPreview=null;statsDrawerState.importSelection=null;statsDrawerState.backupMessage='Import canceled. No stored data was changed.';renderStatsDrawer();});const replace=createStatsElement('button','settings-button is-danger','Replace selected data');replace.type='button';replace.disabled=!Object.values(selected).some(Boolean)||!durableImportAvailable;replace.title=durableImportAvailable?'':'Durable import requires readable and writable browser storage.';replace.addEventListener('click',replaceSelectedBackupData);const sessionLoad=createStatsElement('button','settings-button','Load for this session only');sessionLoad.type='button';sessionLoad.disabled=!Object.values(selected).some(Boolean);sessionLoad.addEventListener('click',loadSelectedBackupForSession);actions.appendChild(cancel);actions.appendChild(replace);actions.appendChild(sessionLoad);section.appendChild(actions);
}

function renderSettingsView(container) {
  if(statsDrawerState.resetMessage)container.appendChild(createStatsElement('div','settings-message',statsDrawerState.resetMessage));
  if(statsDrawerState.backupMessage)container.appendChild(createStatsElement('div','settings-message',statsDrawerState.backupMessage));
  const status=appStorage.state?.()||{},storageLabel=!status.readAvailable||status.sessionOnlyMode?'Session-only: export a backup before closing':status.status==='unsaved-changes'?'Unsaved changes · export a backup before closing':status.readAvailable&&status.writeAvailable?'Saved locally':'Storage error';
  let section=createStatsSection('Backups & restore',storageLabel);
  const option=createStatsElement('label','settings-option-row');
  const checkbox=createStatsElement('input','settings-option-checkbox');checkbox.type='checkbox';checkbox.checked=!!practicePreferences?.snapshot().includeDrawingInBackup;
  checkbox.addEventListener('change',()=>{if(practicePreferences)practicePreferences.setBackupDefault(!!checkbox.checked);statsDrawerState.backupMessage=checkbox.checked?'Future backups will include your drawing and an active prompt when one is resumable.':'Future backups will exclude drawing and the active prompt.';renderStatsDrawer();});
  option.appendChild(checkbox);option.appendChild(createStatsElement('span','','Include drawing and resumable active prompt'));section.appendChild(option);
  section.appendChild(createStatsElement('div','settings-reset-description','Telemetry, lifetime learning aggregates, and preferences are included. Recent learning summaries are bounded. No raw attempt drawings are stored in the learning model. Drawing and prompt inclusion is off by default.'));
  appendStatsTotal(section,'Storage status',storageLabel);
  if(terminalAccountingMessage)section.appendChild(createStatsElement('div','settings-message',terminalAccountingMessage));
  const lastExport=practicePreferences?.snapshot().lastExportRequestedAtMs;appendStatsTotal(section,'Last export request',lastExport?`${new Date(lastExport).toLocaleString()} · request only`:'Not requested');
  const actions=createStatsElement('div','settings-backup-actions');const exportButton=createStatsElement('button','settings-button','Export backup');exportButton.type='button';exportButton.disabled=!!statsDrawerState.importPreview;exportButton.addEventListener('click',exportArtTrainerBackup);const importButton=createStatsElement('button','settings-button','Import backup');importButton.type='button';importButton.disabled=!!statsDrawerState.importPreview;importButton.addEventListener('click',chooseAndRestoreBackup);const recoveryButton=createStatsElement('button','settings-button','Export recovery data');recoveryButton.type='button';recoveryButton.disabled=!!statsDrawerState.importPreview;recoveryButton.addEventListener('click',exportRecoveryData);actions.appendChild(exportButton);actions.appendChild(importButton);if(!status.readAvailable||!status.writeAvailable||status.sessionOnlyMode||status.retryFence||status.dirtyKeyCount>0){const retry=createStatsElement('button','settings-button','Retry storage');retry.type='button';retry.disabled=!!statsDrawerState.importPreview;retry.addEventListener('click',retryStoragePersistence);actions.appendChild(retry);}actions.appendChild(recoveryButton);section.appendChild(actions);
  section.appendChild(createStatsElement('div','settings-reset-description','Repository copy: export a backup, review it, then manually save it under docs/telemetry/backups/. Keep another copy outside this repository. The browser does not save to Git automatically.'));
  if(statsDrawerState.importPreview)renderImportPreview(section);container.appendChild(section);
  section=createStatsSection('Tracing','Reference assistance');
  const trace=practicePreferences?.snapshot().trace||{enabled:false,opacity:0.25,widthCssPx:320};
  const traceOption=createStatsElement('label','settings-option-row');const traceToggle=createStatsElement('input','settings-option-checkbox');traceToggle.type='checkbox';traceToggle.checked=!!trace.enabled;traceToggle.addEventListener('change',()=>{changeTracePreferences({enabled:!!traceToggle.checked});statsDrawerState.backupMessage='Tracing preference updated. Storage status is shown above.';renderStatsDrawer();});traceOption.appendChild(traceToggle);traceOption.appendChild(createStatsElement('span','','Enable tracing by default'));section.appendChild(traceOption);
  const addTraceSlider=(key,title,min,max,step,value,text)=>{const row=createStatsElement('label','settings-trace-slider-row'),copy=createStatsElement('span','settings-trace-slider-copy',title),output=createStatsElement('output','',text),input=createStatsElement('input','settings-trace-slider');input.type='range';input.min=String(min);input.max=String(max);input.step=String(step);input.value=String(value);input.setAttribute('data-trace-setting',key);input.setAttribute('aria-label',title);input.disabled=!!isDrawing;input.addEventListener('input',()=>{const n=Number(input.value);output.textContent=key==='opacity'?`${Math.round(n*100)}%`:`${n} px`;queueTracePreferenceChange({[key]:n});});copy.appendChild(output);row.appendChild(copy);row.appendChild(input);section.appendChild(row);};
  addTraceSlider('opacity','Guide opacity',0,1,0.01,trace.opacity,`${Math.round(trace.opacity*100)}%`);addTraceSlider('widthCssPx','Preferred guide width',64,PracticePreferences.MAX_TRACE_WIDTH_CSS_PX,1,trace.widthCssPx,`${trace.widthCssPx} px`);
  appendResetRow(section,'Reset tracing preferences','trace-preferences','Returns tracing to off, 25% opacity, and 320 px.');container.appendChild(section);
  section=createStatsSection('Adaptive practice','Learning is separate for freehand and traced prompts');
  if(adaptivePracticeStats){const learner=adaptivePracticeStats.snapshot();appendStatsTotal(section,'Prompts shown',Number(learner.totals.shown||0).toLocaleString());appendStatsTotal(section,'Completed / skipped / stopped',`${learner.totals.completed||0} / ${learner.totals.skipped||0} / ${learner.totals.stopped||0}`);appendStatsTotal(section,'Freehand quality observations',Number(learner.totals.observationsByAssistance.freehand||0).toLocaleString());appendStatsTotal(section,'Traced quality observations',Number(learner.totals.observationsByAssistance.traced||0).toLocaleString());appendStatsTotal(section,'Quality unavailable',Number(learner.totals.unavailableQuality||0).toLocaleString());appendStatsTotal(section,'Interrupted attempts',Number(learner.totals.interruptedAttempts||0).toLocaleString());}
  appendResetRow(section,'Reset adaptive learning','adaptive-learning','Clears the adaptive model and summaries; keeps history, telemetry, settings, and drawing.');container.appendChild(section);
  section=createStatsSection('Primitive counts','Independent lifetime counters');
  appendResetRow(section,'Triangle count','triangle-count');appendResetRow(section,'Square count','square-count');appendResetRow(section,'Circle count','circle-count');container.appendChild(section);
  section=createStatsSection('Practice telemetry','Observed drawing gestures');appendResetRow(section,'Stroke count','stroke-count');appendResetRow(section,'Stroke distance','stroke-distance');appendResetRow(section,'Corners & angle distribution','corners');appendResetRow(section,'Stroke direction','direction');container.appendChild(section);
  section=createStatsSection('Shape variation','Size, rotation, proportion and maps');appendResetRow(section,'Triangle variation','triangle-variation');appendResetRow(section,'Square variation','square-variation');appendResetRow(section,'Circle variation','circle-variation');container.appendChild(section);
  section=createStatsSection('Phase 8 data','Historical and relationship tracking');appendResetRow(section,'Historical statistics','history','Keeps current lifetime totals as the new history baseline.');appendResetRow(section,'Shape relationships','relationships','Keeps the visible drawing, but clears the tracked relationship baseline.');container.appendChild(section);
  section=createStatsSection('Prompt Randomizer','Tracking added with randomized practice');appendResetRow(section,'Prompt Randomizer statistics','prompts','Keeps an active target visible and rebases its completion evidence.');appendResetRow(section,'3D Form Practice statistics','forms','Clears all six prompted form counts and form-pair practice.');container.appendChild(section);
  section=createStatsSection('All telemetry','Drawing strokes are not affected');appendResetRow(section,'Reset all counters and telemetry','all-telemetry','Your drawing and any active prompt remain visible.');container.appendChild(section);
  container.appendChild(createStatsElement('div','stats-overview-note','Coverage has no separate reset because it is calculated directly from the telemetry above.'));
}

