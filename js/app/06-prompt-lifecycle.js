function promptEvidenceSnapshot() {
  return {
    shapes: promptShapeCandidates,
    directions: promptDirectionCandidates,
    corners: promptCornerCandidates,
    relationships: promptRelationshipEvents,
    formResult: promptBestFormResult || promptFormResult
  };
}

function updatePromptApproximation() {
  const snap = promptSession.snapshot();
  if (snap.state !== 'active' || !snap.active) {
    promptApproximationResult = null;
    renderPromptApproximation();
    return null;
  }
  const active=snap.active,scaleValue=active.effectiveTransform?.displayScale||active.target.referenceScale||1;
  const evaluatorTarget=typeof PromptGeometry!=='undefined'?PromptGeometry.scaleTarget(active.target,scaleValue):active.target;
  const isForm=['form','formComposition'].includes(active.target.family),formResult=promptFormResult;
  const rawResult=isForm&&typeof AttemptEvaluator!=='undefined'
    ?AttemptEvaluator.adaptFormResult(formResult)
    :typeof AttemptEvaluator!=='undefined'&&promptRawCandidates.length&&!promptAttemptTruncated
      ?AttemptEvaluator.evaluate({target:evaluatorTarget,candidates:promptRawCandidates,assistance:active.assessmentMode==='fixed-screen'?'traced':'freehand',anchor:{x:window.innerWidth/2,y:window.innerHeight/2}}):null;
  const rawEvaluatorSupported=isForm||['direction','corner','primitive','relationship','composition2d'].includes(active.target.family);
  promptApproximationResult=rawEvaluatorSupported?rawResult:(typeof PromptSimilarity!=='undefined'&&PromptSimilarity&&typeof PromptSimilarity.score==='function'?PromptSimilarity.score(active.target,promptEvidenceSnapshot()):null);
  renderPromptApproximation();
  return promptApproximationResult;
}

function activePromptRuntimeSnapshot() {
  const snap = promptSession.snapshot();
  if (!snap.active) return null;
  return { target:snap.active.target, visibleMs:snap.active.accumulatedVisibleMs || 0, drawingMs:snap.active.accumulatedDrawingMs || 0, strokeCount:snap.active.strokeCount || 0, generation:snap.generation };
}

function clearPromptCandidateEvidence() {
  promptFormStrokes = [];
  promptShapeCandidates = [];
  promptRawCandidates = [];
  promptRawCoordinatePairs = 0;
  promptAttemptTruncated = false;
  promptDirectionCandidates = [];
  promptCornerCandidates = [];
  promptRelationshipEvents = [];
  promptFormResult = null;
  promptBestFormResult = null;
  promptFormStrokeSequence = 0;
  promptApproximationResult = null;
  if (promptFormDebounceTimer !== null) clearTimeout(promptFormDebounceTimer);
  promptFormDebounceTimer = null;
  formRecognitionEngine.reset();
  renderPromptApproximation();
}

function capturePromptRawEvidence(meta,practiceStroke){
  const snap=promptSession.snapshot();if(snap.state!=='active'||!snap.active||!practiceStroke)return false;
  const id=meta?.id??recognitionStrokeId,paths=practiceStroke.directionSubpaths||[],start=Number.isInteger(practiceStroke.promptBoundarySubpathIndex)?practiceStroke.promptBoundarySubpathIndex:0;
  const usable=paths.slice(start).map(flat=>{const points=[];for(let i=0;i+1<flat.length;i+=2)if(Number.isFinite(flat[i])&&Number.isFinite(flat[i+1]))points.push({x:flat[i],y:flat[i+1]});return points;}).filter(points=>points.length>=2);
  if(!usable.length)return false;
  const pairCount=usable.reduce((n,p)=>n+p.length,0);
  if(promptRawCandidates.length+usable.length>96||promptRawCoordinatePairs+pairCount>12288){promptAttemptTruncated=true;return false;}
  for(const points of usable)promptRawCandidates.push({id:`${id}:${promptRawCandidates.length}`,sourceStrokeIds:[id],points});
  promptRawCoordinatePairs+=pairCount;
  return true;
}

function finalizeAdaptivePrompt(outcome,evaluation,terminalEventId,runtime={}){
  if(!adaptivePracticeStats)return null;
  const before=promptSession.snapshot();if(!before.active)return null;
  if(promptRawCandidates.length){const measured=evaluation||promptApproximationResult,quality=Number.isFinite(measured?.quality)?measured.quality:(measured?.evidenceAvailable&&Number.isFinite(measured?.percent)?measured.percent/100:null);promptSession.recordFinalizedAttempt({quality,percent:measured?.percent??null,components:measured?.components||{},metrics:measured?.metrics||{},candidateId:measured?.candidateId||null,evidenceAvailable:!!measured?.evidenceAvailable,finalizedAtMs:Date.now(),attemptSequence:before.active.attemptSequence||0});}
  const current=promptSession.snapshot(),active=current.active||before.active,first=active.firstFinalizedAttempt,best=active.bestFinalizedAttempt,measured=evaluation||promptApproximationResult,chosen=first||(measured?.evidenceAvailable?measured:null),occurredAtMs=Date.now(),now=new Date(occurredAtMs),eventDayKey=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  const quality=chosen?(Number.isFinite(chosen.quality)?chosen.quality:(Number.isFinite(chosen.percent)?chosen.percent/100:null)):null;
  const category=['line','angle','shape'].includes(active.target.category)?active.target.category:active.target.family==='direction'?'line':active.target.family==='corner'?'angle':'shape';
  const qualityAvailable=!!chosen&&!promptAttemptTruncated&&Number.isFinite(quality);
  return{terminalEventId,occurredAtMs,eventDayKey,eventUtcOffsetMinutes:-now.getTimezoneOffset(),promptId:active.target.promptId,category,family:active.target.family,dimension:['form','formComposition'].includes(active.target.family)?'3d':'2d',type:active.target.targetType||null,descriptor:active.target.learningDescriptor||PromptGeometry.descriptor(active.target,active.effectiveTransform?.displayScale||1),assistance:active.assistance||'freehand',mixedAssistance:!!active.mixedAssistance,outcome,quality,qualityAvailable,train:qualityAvailable&&!active.mixedAssistance,components:first?.components||chosen?.components||{},firstFinalizedAttempt:first||null,bestFinalizedAttempt:best||null,finalizedAttemptCount:active.attemptCount||0,interruptedAttemptCount:active.interruptedAttemptCount||0,totalStrokes:active.strokeCount||0,visibleMs:Math.max(0,Number(runtime.visibleMs)||0),drawingMs:Math.max(0,Number(runtime.drawingMs)||0),evaluatorVersion:1,learnerVersion:1,reasonCodes:measured?.reasonCodes||[]};
}

function finalizePrompt(outcome,detail={}){
  const snap=promptSession.snapshot();if(snap.pendingTerminal)return snap.pendingTerminal.outcome===outcome?settleTerminalEvent(snap.pendingTerminal):{ok:false,durable:false,error:new Error('Another prompt outcome is awaiting recovery.')};
  if(snap.state!=='active'||!snap.active)return{ok:false,durable:false,error:new Error('There is no active prompt to finalize.')};
  const target=snap.active.target,runtime=activePromptRuntimeSnapshot()||{},eventId=promptSession.nextTerminalEventId(),evaluation=detail.evaluatorResult||promptApproximationResult,adaptiveSummary=finalizeAdaptivePrompt(outcome,evaluation,eventId,runtime),nowMs=adaptiveSummary?.occurredAtMs||Date.now(),now=new Date(nowMs),eventDayKey=adaptiveSummary?.eventDayKey||`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  const formResults=[];
  if(outcome==='completed'&&target.family==='form')formResults.push({form:target.targetType,actual:detail.formResult?.actual||{}});
  else if(outcome==='completed'&&target.family==='formComposition')for(let i=0;i<(target.items||[]).length;i++){const item=target.items[i],form=item.form||item.targetType,result=(detail.formResult?.items||[])[i];if(form)formResults.push({form,actual:result?.actual||{}});}
  const formPairs=outcome==='completed'&&target.family==='formComposition'&&target.items?.length===2?[[target.items[0].form||target.items[0].targetType,target.items[1].form||target.items[1].targetType]]:[];
  const event={terminalEventId:eventId,outcome,target,active:snap.active,runtime:{visibleMs:Math.max(0,Number(runtime.visibleMs)||0),drawingMs:Math.max(0,Number(runtime.drawingMs)||0),strokeCount:Math.max(0,Number(runtime.strokeCount)||0)},dimension:['form','formComposition'].includes(target.family)?'3d':'2d',eventDayKey,eventUtcOffsetMinutes:-now.getTimezoneOffset(),occurredAtMs:nowMs,formResults,formPairs,adaptiveSummary,affectedDomains:['prompt-stats','history-stats','adaptive-practice'].concat(['form','formComposition'].includes(target.family)?['form-practice-stats']:[])};
  const prepared=promptSession.prepareTerminal(event);if(!prepared.ok){terminalAccountingMessage=prepared.error?.message||'The prompt outcome could not be prepared safely.';return{ok:false,durable:false,error:prepared.error||new Error(terminalAccountingMessage)};}
  return settleTerminalEvent(prepared.event);
}

function logPromptShown(target) {
  promptStats.shown(target);
  historyStats.recordPrompt({ kind:'shown', mode:target.mode, family:target.family });
  rememberPromptDescriptor(target);
  if(adaptivePracticeStats){const active=promptSession.snapshot().active;adaptivePracticeStats.recordShown({assistance:active?.assistance||'freehand',category:target.category||'shape',descriptor:target.learningDescriptor||PromptGeometry.descriptor(target,active?.effectiveTransform?.displayScale||1),noveltyDescriptor:compactPromptNoveltyDescriptor(target)});}
}

function activateGeneratedPrompt(replaceExisting) {
  if(dataOperationInProgress||promptSession.snapshot().pendingTerminal)return false;
  const target = generatePromptForCurrentMode();
  if (!target) return false;
  clearPromptCandidateEvidence();
  const hasCurrent=!!promptSession.snapshot().active;
  const next = replaceExisting&&hasCurrent ? promptSession.replace(target, recognitionStrokeId) : promptSession.start(target, recognitionStrokeId);
  if (!next) return false;
  const prefs=practicePreferences?.snapshot(),visibleTrace=!!(prefs?.trace.enabled&&prefs.trace.opacity>0),traceFit=visibleTrace?TraceReference.fit(prefs.trace.widthCssPx,window.innerWidth,window.innerHeight,target):null;
  promptSession.setAssessmentContext({visibleTrace,effectiveTransform:traceFit?{displayScale:traceFit.displayScale,screenAnchor:traceFit.screenAnchor,actualWidthCssPx:traceFit.actualWidthCssPx,preferredWidthCssPx:traceFit.preferredWidthCssPx}:null});
  logPromptShown(target);
  setPromptCardOpen(true);
  renderPromptCard();
  if (statsDrawerState.mode === 'history' && statsDrawerState.historyView === 'prompts') renderStatsDrawer();
  return true;
}

function startRandomPrompt() {
  if (isDrawing || isPanning || dataOperationInProgress) return false;
  if (promptSession.snapshot().state !== 'idle'||promptSession.snapshot().pendingTerminal) return false;
  if (promptCompletionTimer !== null) clearTimeout(promptCompletionTimer);
  promptCompletionTimer = null; promptCompletionAck = null;
  return activateGeneratedPrompt(false);
}

function completeActivePrompt(detail = {}) {
  if(dataOperationInProgress)return false;
  const before = promptSession.snapshot();
  let replayedCompletion=false;
  if (before.pendingTerminal) { if(before.pendingTerminal.outcome!=='completed')return false;const replay=settleTerminalEvent(before.pendingTerminal);if(!replay.ok)return false;replayedCompletion=true; }
  const ready=promptSession.snapshot();
  if ((!replayedCompletion&&ready.state !== 'active')||(replayedCompletion&&ready.state!=='completing')||!ready.active) return false;
  const target = ready.active.target;
  const accounting=replayedCompletion?{ok:true,durable:false,volatile:volatileTerminalIds.has(before.pendingTerminal.terminalEventId)}:finalizePrompt('completed',detail);
  if(!accounting.ok)return false;
  if (!promptSession.beginComplete()) return false;
  clearPromptCandidateEvidence();
  promptCompletionAck = { target, promptId:target.promptId };
  renderPromptCard();
  if (promptCompletionTimer !== null) clearTimeout(promptCompletionTimer);
  promptCompletionResumeCallback = () => {
    promptCompletionTimer = null;
    promptCompletionDueAt = null;
    promptCompletionResumeCallback = null;
    const current = promptSession.snapshot();
    if (current.state !== 'completing' || !current.active || current.active.target.promptId !== target.promptId) return;
    promptCompletionAck = null;
    activateGeneratedPrompt(true);
  };
  promptCompletionDueAt = Date.now()+550;promptCompletionTimer = setTimeout(promptCompletionResumeCallback, 550);
  if (statsDrawerState.mode === 'history') renderStatsDrawer();
  return true;
}

function skipActivePrompt() {
  if(dataOperationInProgress)return false;
  const snap = promptSession.snapshot();let alreadySkipped=false;
  if (snap.pendingTerminal) { if(snap.pendingTerminal.outcome!=='skipped')return false;const replay=settleTerminalEvent(snap.pendingTerminal);if(!replay.ok)return false;alreadySkipped=true; }
  const ready=promptSession.snapshot();if (ready.state !== 'active' || !ready.active) return false;
  const accounting=alreadySkipped?{ok:true}:finalizePrompt('skipped',{});if(!accounting.ok){renderPromptCard();return false;}
  if (promptCompletionTimer !== null) clearTimeout(promptCompletionTimer);
  promptCompletionTimer = null; promptCompletionAck = null;
  const ok = activateGeneratedPrompt(true);
  if (statsDrawerState.mode === 'history') renderStatsDrawer();
  return ok;
}

function stopActivePrompt() {
  if(dataOperationInProgress)return false;
  let snap = promptSession.snapshot();
  if (snap.state === 'idle') return false;
  if (promptCompletionTimer !== null) clearTimeout(promptCompletionTimer);
  promptCompletionTimer = null;
  let replayedOutcome=false;
  if(snap.pendingTerminal){const replay=settleTerminalEvent(snap.pendingTerminal);if(!replay.ok){renderPromptCard();return false;}replayedOutcome=true;snap=promptSession.snapshot();}
  if (snap.state === 'active' && snap.active) {
    if(replayedOutcome)promptSession.clearActive();
    else {const accounting=finalizePrompt('stopped',{});if(!accounting.ok){renderPromptCard();return false;}}
  } else {
    // A recognized prompt was already accounted as completed. Stop only cancels auto-next.
    promptSession.clearActive();
  }
  promptCompletionAck = null;
  clearPromptCandidateEvidence();
  setPromptCardOpen(true);
  renderPromptCard();
  if (statsDrawerState.mode === 'history') renderStatsDrawer();
  return true;
}

function tryAgainActivePrompt(){
  if(dataOperationInProgress)return false;
  const snap=promptSession.snapshot();if(snap.state!=='active'||!snap.active||isDrawing||isPanning)return false;
  const evaluation=updatePromptApproximation();
  if(promptRawCandidates.length){
    const quality=Number.isFinite(evaluation?.quality)?evaluation.quality:(Number.isFinite(evaluation?.percent)?evaluation.percent/100:null);
    promptSession.recordFinalizedAttempt({quality,percent:evaluation?.percent??null,components:evaluation?.components||{},metrics:evaluation?.metrics||{},candidateId:evaluation?.candidateId||null,finalizedAtMs:Date.now(),attemptSequence:snap.active.attemptSequence||0,evidenceAvailable:!!evaluation?.evidenceAvailable});
  }
  promptSession.beginAttempt(recognitionStrokeId,false);
  clearPromptCandidateEvidence();
  const note=document.getElementById('prompt-attempt-note');if(note)note.textContent='Attempt recorded. The next lines start a fresh attempt for this prompt.';
  renderPromptCard();return true;
}

function queueFormPromptAnalysis() {
  const snap = promptSession.snapshot();
  if (snap.state !== 'active' || !snap.active || !['form','formComposition'].includes(snap.active.target.family)) return;
  const target = snap.active.target;
  // Single-form approximation should become informative after the first
  // structural stroke (for example one cylinder cap or the sphere silhouette).
  // Two-form prompts need at least two strokes before a partition is meaningful.
  let minimum = target.family === 'formComposition' ? 2 : 1;
  if (promptFormStrokes.length < minimum) return;
  if (promptFormDebounceTimer !== null) clearTimeout(promptFormDebounceTimer);
  const revision = promptSession.bumpCandidateRevision();
  const fresh = promptSession.snapshot();
  promptFormDebounceTimer = setTimeout(() => {
    promptFormDebounceTimer = null;
    const latest = promptSession.snapshot();
    if (latest.state !== 'active' || !latest.active || latest.active.target.promptId !== fresh.active.target.promptId || latest.generation !== fresh.generation || latest.active.candidateRevision !== revision) return;
    const transform=latest.active.effectiveTransform||{},scale=Number(transform.displayScale)||1,anchor=transform.screenAnchor||{x:window.innerWidth/2,y:window.innerHeight/2};
    // Hiding the guide changes placement alignment, not the size the learner
    // has already seen. Keep the retained scale in translation-aligned mode;
    // only a visible guide fixes the target to its recorded screen anchor.
    const analyzedTarget=latest.active.assessmentMode==='fixed-screen'?PromptGeometry.transformTarget(latest.active.target,scale,anchor):PromptGeometry.scaleTarget(latest.active.target,scale);
    formRecognitionEngine.analyze({ promptId:latest.active.target.promptId, generation:latest.generation, revision, targetRevision:latest.active.targetRevision, assessmentMode:latest.active.assessmentMode, target:analyzedTarget, strokes:promptFormStrokes.slice(-96) });
  }, 120);
}

function rebaseActivePromptEvidence(resetAccounting, countAsShown) {
  const before = promptSession.snapshot();
  if (before.state !== 'active' || !before.active) return false;
  promptSession.rebase(recognitionStrokeId, !!resetAccounting);
  clearPromptCandidateEvidence();
  if (countAsShown) logPromptShown(promptSession.snapshot().active.target);
  renderPromptCard();
  return true;
}

function initializePromptRandomizerUI() {
  const restored = promptSession.snapshot();
  if (restored.state === 'active') {
    promptSession.rebase(recognitionStrokeId, false);
    clearPromptCandidateEvidence();
    promptCardOpen = true;
  }
  document.getElementById('utility-randomizer')?.addEventListener('click', () => {
    const state = promptSession.snapshot().state;
    if (state === 'active' || state === 'completing') setPromptCardOpen(true);
    else setPromptCardOpen(!promptCardOpen);
  });
  document.getElementById('prompt-close')?.addEventListener('click', () => { if (promptSession.snapshot().state === 'idle') setPromptCardOpen(false); });
  document.getElementById('prompt-randomize')?.addEventListener('click', startRandomPrompt);
  document.getElementById('prompt-try-again')?.addEventListener('click',tryAgainActivePrompt);
  document.getElementById('prompt-skip')?.addEventListener('click', skipActivePrompt);
  document.getElementById('prompt-stop')?.addEventListener('click', stopActivePrompt);
  document.getElementById('prompt-stop-ack')?.addEventListener('click', stopActivePrompt);
  for(const category of PromptSession.CATEGORIES||['line','shape','angle','arch','mixed'])document.getElementById(`prompt-category-${category}`)?.addEventListener('click',()=>{if(promptSession.snapshot().state!=='idle')return;promptSession.setCategory(category);renderPromptCard();});
  for (const mode of PromptSession.MODES) {
    document.getElementById(`prompt-mode-${mode}`)?.addEventListener('click', () => {
      if (promptSession.snapshot().state !== 'idle') return;
      promptSession.setMode(mode); renderPromptCard();
    });
  }
  for (const profile of PromptSession.PROFILES) {
    document.getElementById(`prompt-profile-${profile}`)?.addEventListener('click', () => {
      if (promptSession.snapshot().state !== 'idle') return;
      promptSession.setProfile(profile); renderPromptCard();
    });
  }
  document.getElementById('prompt-trace-toggle')?.addEventListener('click',()=>{if(isDrawing)return;const current=practicePreferences?.snapshot().trace;if(current)changeTracePreferences({enabled:!current.enabled});});
  document.getElementById('trace-opacity')?.addEventListener('input',e=>{const value=Math.max(0,Math.min(1,Number(e.target.value)));const label=document.getElementById('trace-opacity-value');if(label)label.textContent=`${Math.round(value*100)}%`;queueTracePreferenceChange({opacity:value});});
  document.getElementById('trace-width')?.addEventListener('input',e=>{const value=Math.max(64,Math.min(PracticePreferences.MAX_TRACE_WIDTH_CSS_PX,Math.round(Number(e.target.value))));const label=document.getElementById('trace-width-value');if(label)label.textContent=`${value} px`;queueTracePreferenceChange({widthCssPx:value});});
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') promptSession.commitVisible();
    else promptSession.resumeVisible();
  });
  setPromptCardOpen(promptCardOpen);
  renderPromptCard();
}

