function resetResultOk(result) {
  return result && result.ok === true;
}
function beginDataOperation(kind) {
  if (dataOperationInProgress) throw new Error('Another data operation is already running.');
  const status = appStorage.state?.();
  let locked = false;
  if (status?.readAvailable && (status.writeAvailable || status.retryInProgress)) {
    if (!appStorage.acquireLock?.(60000))
      throw new Error('Another Art Trainer tab is using the data store. Close it and retry.');
    locked = true;
  }
  const pausedNext = promptCompletionTimer !== null && !!promptCompletionResumeCallback, remaining = pausedNext ? Math.max(
      0, (promptCompletionDueAt || Date.now()) - Date.now()) : 0;
  if (pausedNext) {
    clearTimeout(promptCompletionTimer);
    promptCompletionTimer = null;
  }
  dataOperationInProgress = true;
  dataOperationKind = kind;
  document.body.classList.add('is-data-operation');
  let finished = false;
  return ({discard = false} = {}) => {
    if (finished) return;
    finished = true;
    dataOperationInProgress = false;
    dataOperationKind = null;
    document.body.classList.remove('is-data-operation');
    if (locked) appStorage.releaseLock?.();
    if (pausedNext && promptCompletionResumeCallback && !discard) {
      promptCompletionDueAt = Date.now() + remaining;
      promptCompletionTimer = setTimeout(promptCompletionResumeCallback, remaining);
    }
    drainPendingTracePreferenceChange();
    if (discard) {
      deferredRecognitionBatches = [];
      deferredFormResults = [];
      return;
    }
    const batches = deferredRecognitionBatches;
    deferredRecognitionBatches = [];
    for (const batch of batches) applyRecognitionResults(batch);
    const forms = deferredFormResults;
    deferredFormResults = [];
    for (const message of forms) applyFormRecognitionResult(message);
  };
}
function performResetDomain(domain) {
  if (dataOperationInProgress) {
    statsDrawerState.resetMessage = 'Wait for the current data operation to finish.';
    refreshSettingsView();
    return {ok: false, error: new Error('Data operation is active.')};
  }
  let result = {ok: true};
  if (domain === 'triangle-count') result = shapeCountsStore.resetShape('Triangle');
  else if (domain === 'square-count') result = shapeCountsStore.resetShape('Square');
  else if (domain === 'circle-count') result = shapeCountsStore.resetShape('Circle');
  else if (domain === 'stroke-count') result = practiceStats.resetStrokeCount();
  else if (domain === 'stroke-distance') result = practiceStats.resetStrokeDistance();
  else if (domain === 'corners') result = practiceStats.resetCorners();
  else if (domain === 'direction') result = strokeDirectionStats.resetAll();
  else if (domain === 'triangle-variation')
    result = shapeVariationStats.resetShape('Triangle');
  else if (domain === 'square-variation') result = shapeVariationStats.resetShape('Square');
  else if (domain === 'circle-variation') result = shapeVariationStats.resetShape('Circle');
  else if (domain === 'history')
    result = historyStats.resetAll(currentTelemetrySnapshot());
  else if (domain === 'relationships') {
    result = shapeRelationshipStats.resetAll();
    if (resetResultOk(result))
      result = historyStats.resetDomain('relationships', currentTelemetrySnapshot());
  } else if (domain === 'prompts') {
    result = promptStats.reset();
    if (resetResultOk(result))
      result = historyStats.resetDomain('prompts', currentTelemetrySnapshot());
    if (resetResultOk(result) && promptSession.snapshot().state === 'active')
      rebaseActivePromptEvidence(true, true);
  } else if (domain === 'forms') {
    result = formPracticeStats.reset();
    if (resetResultOk(result))
      result = historyStats.resetDomain('forms', currentTelemetrySnapshot());
    if (resetResultOk(result) && ['form', 'formComposition'].includes(promptSession.snapshot().active?.target?.family))
      rebaseActivePromptEvidence(false, false);
  } else if (domain === 'all-telemetry') {
    const sessionClean = promptSession.discardPendingTerminal();
    if (!sessionClean)
      result = {ok: false, error: new Error(
        'The pending prompt outcome could not be durably cleared; telemetry was not reset.')};
    else {
      adaptivePracticeStats?.cancelPendingWrites?.();
      const results = [shapeCountsStore.resetAll(), practiceStats.resetAll(), strokeDirectionStats.resetAll(),
          shapeVariationStats.resetAll(), shapeRelationshipStats.resetAll(), promptStats.reset(), formPracticeStats.reset(
          )];
      if (adaptivePracticeStats)
        results.push({ok: adaptivePracticeStats.resetLearning()});
      result = results.find(r => !resetResultOk(r)) || {ok: true};
    }
    if (resetResultOk(result)) result = historyStats.resetAll(currentTelemetrySnapshot());
    if (resetResultOk(result) && promptSession.snapshot().state === 'active')
      rebaseActivePromptEvidence(true, true);
  } else if (domain === 'adaptive-learning') {
    result = adaptivePracticeStats ? {ok: adaptivePracticeStats.resetLearning()} : {ok: false, error: new Error(
        'Adaptive practice is unavailable.')};
    if (resetResultOk(result) && promptSession.snapshot().state === 'active') {
      rebaseActivePromptEvidence(true, false);
      const active = promptSession.snapshot().active;
      adaptivePracticeStats.recordShown({assistance: active?.assistance || 'freehand', category: active?.target?.category ||
          'shape', descriptor: active?.target?.learningDescriptor || PromptGeometry.descriptor(active?.target, active?.effectiveTransform?.displayScale ||
          1), noveltyDescriptor: compactPromptNoveltyDescriptor(active?.target)});
    }
  } else if (domain === 'trace-preferences') {
    const wasVisible = !!practicePreferences?.snapshot().trace.enabled;
    result = practicePreferences ? {ok: practicePreferences.resetTracePreferences()} : {ok: false, error: new Error(
        'Tracing preferences are unavailable.')};
    if (resetResultOk(result)) {
      const active = promptSession.snapshot();
      if (active.state === 'active' && active.active && wasVisible) {
        interruptActivePromptAttempt(false);
        promptSession.setAssessmentContext({visibleTrace: false, effectiveTransform: active.active.effectiveTransform});
      }
      renderPromptCard();
    }
  } else if (domain === 'hotkeys') {
    statsDrawerState.backupMessage = '';
    result = practicePreferences ? {ok: practicePreferences.resetHotkeys() && practicePreferences.flush()} : {ok: false, error: new Error(
        'Hotkeys are unavailable.')};
  } else if (domain === 'release-lock') {
    result = practicePreferences ? {ok: practicePreferences.releaseLock() && practicePreferences.flush()} : {ok: false, error: new Error(
        'Preferences are unavailable.')};
    if (resetResultOk(result) && typeof syncLockControls === 'function') syncLockControls();
  }
  if (resetResultOk(result) && !['history', 'relationships', 'prompts', 'forms', 'all-telemetry', 'adaptive-learning',
      'trace-preferences', 'hotkeys', 'release-lock'].includes(domain)) {
    const historyResult = historyStats.resetDomain(domain, currentTelemetrySnapshot());
    if (!resetResultOk(historyResult)) result = historyResult;
  }
  if (resetResultOk(result)) {
    statsDrawerState.resetMessage = domain === 'all-telemetry' ? 'All counters and telemetry reset. Drawing preserved.' :
        domain === 'adaptive-learning' ? 'Adaptive learning reset. Practice history and your drawing were preserved.' :
        domain === 'trace-preferences' ? 'Tracing reset to off, behind the strokes, with the default opacity and size.' :
        domain === 'hotkeys' ? 'Hotkeys reset to their defaults.' :
        domain === 'release-lock' ? 'Lock released. The rule stays in Past rules, marked as not counted.' : 'Reset complete.';
  } else {
    statsDrawerState.resetMessage = 'Reset could not be fully saved. Check browser storage.';
    console.warn('Telemetry reset failed:', result && result.error);
  }
  statsDrawerState.pendingResetDomain = null;
  refreshSettingsView();
  return result;
}
function appendResetRow(container, labelText, domain, description = '') {
  const row = createStatsElement('div', `settings-reset-row${statsDrawerState.pendingResetDomain === domain ? ' is-confirming' : ''}`);
  const copy = createStatsElement('div', 'settings-reset-copy');
  copy.appendChild(createStatsElement('div', 'settings-reset-label', labelText));
  if (description)
    copy.appendChild(createStatsElement('div', 'settings-reset-description', description));
  row.appendChild(copy);
  if (statsDrawerState.pendingResetDomain === domain) {
    const actions = createStatsElement('div', 'settings-reset-actions');
    const cancel = createStatsElement('button', 'settings-button', 'Cancel');
    cancel.type = 'button';
    cancel.addEventListener('click', () => {
      statsDrawerState.pendingResetDomain = null;
      refreshSettingsView();
    });
    const confirm = createStatsElement('button', 'settings-button is-danger', domain === 'all-telemetry' ?
        'Reset everything' : domain === 'release-lock' ? 'Release lock' : 'Reset');
    confirm.type = 'button';
    confirm.addEventListener('click', () => performResetDomain(domain));
    actions.appendChild(cancel);
    actions.appendChild(confirm);
    row.appendChild(actions);
  } else {
    const button = createStatsElement('button', 'settings-button', 'Reset');
    button.type = 'button';
    button.addEventListener('click', () => {
      statsDrawerState.pendingResetDomain = domain;
      statsDrawerState.resetMessage = '';
      refreshSettingsView();
    });
    row.appendChild(button);
  }
  container.appendChild(row);
}
function flushAppDataForBackup() {
  if (isDrawing || currentStroke)
    throw new Error('Finish the stroke to export or restore data.');
  promptSession.commitVisible();
  for (const store of [shapeCountsStore, practiceStats, strokeDirectionStats, shapeVariationStats, historyStats,
      shapeRelationshipStats, promptStats, formPracticeStats])
        if (store && typeof store.flush === 'function')
          try {
    store.flush();
  } catch (_) {}
  if (practicePreferences) practicePreferences.flush();
  if (adaptivePracticeStats) adaptivePracticeStats.flush();
  promptSession.persist();
  try {
    window.saveSession();
  } catch (_) {}
}
function currentBackupStores() {
  return {shapeCounts: shapeCountsStore.snapshot(), practice: practiceStats.snapshot(), direction: strokeDirectionStats.snapshot(
      ), variation: shapeVariationStats.snapshot(), history: historyStats.snapshot(), relationships:
      shapeRelationshipStats.snapshot(), relationshipCanvas: shapeRelationshipStats.canvasSnapshot(), prompts:
      promptStats.snapshot(), forms: formPracticeStats.snapshot()};
}
function backupDiagnostics() {
  const diagnostics = [];
  for (const [name, result] of Object.entries({shapeCounts: shapeCountsLoadResult, practice: practiceLoadResult,
      direction: strokeDirectionLoadResult, variation: shapeVariationLoadResult, history: historyLoadResult,
      relationships: relationshipLoadResult, prompts: promptStatsLoadResult, forms: formPracticeLoadResult, preferences:
      practicePreferencesLoadResult, adaptive: adaptivePracticeLoadResult, promptSession: promptSessionLoadResult}))
        if (result && !result.ok)
          diagnostics.push({domain: name, key: '', code: 'load-blocked', message: String(result.error?.message || result.error ||
      'Stored data could not be loaded safely.')});
  return diagnostics;
}
function makeLiveBackupSnapshot(includeDrawing) {
  const unavailable = backupDiagnostics();
  if (unavailable.length)
    throw new Error(`A complete ordinary backup is unavailable because these domains could not be trusted: ${unavailable.map(x => x.domain).join(', ')}. Export recovery data to preserve their raw stored values.`);
  if (includeDrawing && persistenceLoadBlocked)
    throw new Error(
      'The drawing store could not be loaded safely. Export recovery data instead of claiming a complete drawing backup.');
  const session = promptSession.snapshot();
  if (session.pendingTerminal) {
    const id = session.pendingTerminal.terminalEventId;
    if (!volatileTerminalIds.has(id))
      throw new Error(
        'A durable prompt outcome is still awaiting recovery. Resolve it before creating an ordinary backup; use Export recovery data to preserve current values.');
    session.pendingTerminal = null;
  }
  if (session.active && volatileTerminalIds.has(session.active.terminalEventId)) {
    session.active.terminalEventId = null;
    session.active.terminalOutcome = null;
  }
  return DataBackup.createSnapshot({stores: currentBackupStores(), adaptivePractice: adaptivePracticeStats.snapshot(),
      preferences: practicePreferences.snapshot(), session, strokes: includeDrawing ? strokes.slice(0,
      completedStrokeCount()) : [], includeDrawing});
}
function downloadJsonText(text, filename) {
  const blob = new Blob([text], {type: 'application/json;charset=utf-8'}), url = URL.createObjectURL(blob), anchor =
      document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
async function exportArtTrainerBackup() {
  let finishOperation = null;
  try {
    drainPendingTracePreferenceChange();
    finishOperation = beginDataOperation('export');
    flushAppDataForBackup();
    const includeDrawing = false;
    practicePreferences.setLastExportRequestedAt(Date.now());
    practicePreferences.flush();
    const snapshot = await makeLiveBackupSnapshot(includeDrawing), text = await DataBackup.exportText(snapshot), env =
        JSON.parse(text);
    downloadJsonText(text, DataBackup.filename('backup', env.createdAtMs, env.exportId));
    statsDrawerState.backupMessage =
        'Backup download requested. Check your browser downloads; Art Trainer cannot verify the save location.';
  } catch (error) {
    statsDrawerState.backupMessage = `Backup could not be created: ${error.message || error}`;
  } finally {
    finishOperation?.();
  }
  refreshSettingsView();
}
function chooseAndRestoreBackup() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.hidden = true;
  input.addEventListener('change', async() => {
    const file = input.files && input.files[0];
    if (!file) return;
    try {
      if (file.size > DataBackup.MAX_BYTES)
        throw new Error('Backup is larger than the 64 MiB import limit.');
      const checked = await DataBackup.parse(await file.text(), {fileSize: file.size});
      if (checked.errors.length) {
        statsDrawerState.backupMessage = `This file cannot be imported: ${checked.errors.join(' ')}`;
        refreshSettingsView();
        return;
      }
      const inc = checked.normalized.included, valid = checked.normalized.validSections;
      const selection = {telemetry: !!inc.telemetry && valid.telemetry, learning: !!inc.learning && valid.learning,
          preferences: !!inc.preferences && valid.preferences, drawing: false, activePrompt: false};
      if (!selection.telemetry && !selection.learning && !selection.preferences) {
        statsDrawerState.backupMessage = 'This file has no stats or settings to import.';
        refreshSettingsView();
        return;
      }
      statsDrawerState.importPreview = checked;
      statsDrawerState.importSelection = selection;
      await replaceSelectedBackupData();
    } catch (error) {
      statsDrawerState.backupMessage = `Restore failed: ${error.message || error}`;
      refreshSettingsView();
    } finally {
      input.remove?.();
    }
  });
  document.body.appendChild(input);
  input.click();
}
async function exportRecoveryData() {
  try {
    const text = await DataBackup.exportRecoveryText(appStorage, {diagnostics: backupDiagnostics(), liveSnapshots: {telemetry:
        currentBackupStores(), adaptivePractice: adaptivePracticeStats.snapshot(), preferences: practicePreferences.snapshot(
        ), activePrompt: promptSession.snapshot()}}), env = JSON.parse(text);
    downloadJsonText(text, DataBackup.filename('recovery', env.createdAtMs, env.exportId));
    statsDrawerState.backupMessage =
        'Recovery data download requested. It preserves allowlisted raw values for diagnosis and cannot be imported as an ordinary backup.';
  } catch (error) {
    statsDrawerState.backupMessage = `Recovery export failed: ${error.message || error}`;
  }
  refreshSettingsView();
}
function reloadSessionSectionsFromStorage(selection) {
  if (selection.telemetry) {
    shapeCountsLoadResult = shapeCountsStore.load();
    practiceLoadResult = practiceStats.load();
    strokeDirectionLoadResult = strokeDirectionStats.load();
    shapeVariationLoadResult = shapeVariationStats.load();
    promptStatsLoadResult = promptStats.load();
    formPracticeLoadResult = formPracticeStats.load();
    if (shapeCountsLoadResult.ok === false || practiceLoadResult.ok === false || strokeDirectionLoadResult.ok === false ||
        shapeVariationLoadResult.ok === false || promptStatsLoadResult.ok === false || formPracticeLoadResult.ok ===
        false)
          throw new Error('A selected telemetry section could not be loaded into the live stores.');
    historyLoadResult = historyStats.load(currentTelemetrySnapshot());
    if (!historyLoadResult.ok)
      throw new Error('The selected history section could not be loaded into the live store.');
  }
  if (selection.learning) {
    adaptivePracticeLoadResult = adaptivePracticeStats.load();
    if (!adaptivePracticeLoadResult.ok)
      throw new Error('The selected learning section could not be loaded into the live store.');
  }
  if (selection.preferences) {
    practicePreferencesLoadResult = practicePreferences.load();
    if (!practicePreferencesLoadResult.ok)
      throw new Error('The selected preferences section could not be loaded into the live store.');
  }
  if (selection.drawing || selection.telemetry && !selection.drawing) {
    relationshipLoadResult = shapeRelationshipStats.load();
    if (selection.drawing && shapeRelationshipStats.state().blockedCanvas)
      throw new Error('The selected drawing relationship registry could not be loaded.');
    if (selection.telemetry && shapeRelationshipStats.state().blockedStats)
      throw new Error('The selected relationship telemetry could not be loaded.');
  }
  if (selection.drawing) {
    initialLoadResult = strokePersistence.load();
    if (!initialLoadResult.ok)
      throw new Error(`The selected drawing could not be loaded: ${initialLoadResult.error || 'invalid drawing data'}`);
    strokes = initialLoadResult.strokes;
    persistenceLoadBlocked = false;
    hasUnsavedChanges = false;
    isStorageFull = false;
    hideStorageWarning();
    spatialGrid.rebuild(strokes);
  }
  if (selection.drawing) {
    recognitionStrokeId++;
    recognitionEngine.reset();
    formRecognitionEngine.reset();
    clearPromptCandidateEvidence();
    if (promptSession.snapshot().state === 'active')
      promptSession.rebase(recognitionStrokeId, false);
  }
  renderFullScene();
  renderTraceReference();
  renderPromptCard();
}
async function retryStoragePersistence() {
  let finishOperation = null, retryPrepared = false, retryCommitted = false;
  try {
    if (dataOperationInProgress) throw new Error('Another data operation is already running.');
    if (isDrawing || currentStroke)
      throw new Error('Finish the active stroke before retrying storage.');
    drainPendingTracePreferenceChange();
    const access = appStorage.prepareDurableRetry?.();
    if (!access?.ok)
      throw access?.error || new Error('Native browser storage is still unavailable.');
    retryPrepared = true;
    finishOperation = beginDataOperation('retry-storage');
    const snapshot = await makeLiveBackupSnapshot(true);
    const result = dataTransaction.persistCurrent(snapshot, {pause: () => document.body.classList.add('is-restoring'),
        resume: () => document.body.classList.remove('is-restoring')}, promptSession.snapshot());
    if (!result.ok) {
      if (result.status === 'recovery-required')
        throw new Error('The durable journal needs recovery before retry can continue.');
      throw result.error || new Error('Current session data could not be saved durably.');
    }
    retryCommitted = true;
    reloadSessionSectionsFromStorage({telemetry: true, learning: true, preferences: true, drawing: true, activePrompt:
        false});
    statsDrawerState.backupMessage = 'Current session data was validated and saved to browser storage.';
  } catch (error) {
    statsDrawerState.backupMessage = `Storage retry did not complete: ${error.message || error}`;
  } finally {
    try {
      finishOperation?.();
    } finally {
      if (retryPrepared && !retryCommitted) appStorage.endDurableRetry?.();
      refreshSettingsView();
    }
  }
}
async function replaceSelectedBackupData() {
  const preview = statsDrawerState.importPreview, selection = statsDrawerState.importSelection;
  if (!preview || !selection) return;
  statsDrawerState.importPreview = null;
  statsDrawerState.importSelection = null;
  let finishOperation = null;
  try {
    const storage = appStorage.state?.() || {};
    if (!storage.readAvailable || !storage.writeAvailable || storage.sessionOnlyMode)
      throw new Error(
        'Durable import is unavailable until readable and writable browser storage is restored. Use Retry storage or Export recovery data.');
    drainPendingTracePreferenceChange();
    if (!Object.values(selection).some(Boolean))
      throw new Error('Select at least one valid section.');
    finishOperation = beginDataOperation('restore');
    flushAppDataForBackup();
    try {
      const current = await makeLiveBackupSnapshot(selection.drawing), text = await DataBackup.exportText(current), env =
          JSON.parse(text);
      downloadJsonText(text, DataBackup.filename('recovery', env.createdAtMs, env.exportId));
    } catch (_) {
      const recovery = await DataBackup.exportRecoveryText(appStorage, {diagnostics: backupDiagnostics(), liveSnapshots:
          {telemetry: currentBackupStores(), adaptivePractice: adaptivePracticeStats.snapshot(), preferences:
          practicePreferences.snapshot()}}), env = JSON.parse(recovery);
      downloadJsonText(recovery, DataBackup.filename('recovery', env.createdAtMs, env.exportId));
    }
    const yes = window.confirm(
        'Replace your current stats, adaptive practice data and settings with this backup? Your drawing is not changed. A safety copy of your current data downloads first, and the page reloads when done.');
    if (!yes) return;
    const result = dataTransaction.restore(preview.normalized, selection, {pause: () => document.body.classList.add(
        'is-restoring'), resume: () => document.body.classList.remove('is-restoring')});
    if (!result.ok) {
      if (result.status === 'recovery-required') {
        window.alert('Restore needs recovery. Art Trainer will reload and replay its restore journal.');
        finishOperation({discard: true});
        finishOperation = null;
        window.location.reload();
        return;
      }
      throw result.error || new Error('Restore failed.');
    }
    finishOperation({discard: true});
    finishOperation = null;
    promptCompletionTimer = null;
    promptCompletionDueAt = null;
    promptCompletionResumeCallback = null;
    recognitionEngine.reset();
    formRecognitionEngine.reset();
    clearPromptCandidateEvidence();
    window.alert('Backup imported. Art Trainer will reload now.');
    window.location.reload();
  } catch (error) {
    statsDrawerState.backupMessage = `Restore did not complete: ${error.message || error}`;
    refreshSettingsView();
  } finally {
    finishOperation?.();
  }
}
function describeBackupAge(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return {text: 'Never', stale: true};
  const days = Math.max(0, Math.floor((Date.now() - ms) / 86400000));
  const text = days === 0 ? 'Today' : days === 1 ? 'Yesterday' : `${days} days ago`;
  return {text, stale: days >= 14};
}
// Settings now lives in the Settings modal (23-settings-modal.js), so changes redraw that, not the stats drawer.
function refreshSettingsView() {
  if (typeof renderSettingsModal === 'function') renderSettingsModal();
}
function renderSettingsView(container) {
  if (statsDrawerState.resetMessage)
    container.appendChild(createStatsElement('div', 'settings-message', statsDrawerState.resetMessage));
  if (statsDrawerState.backupMessage)
    container.appendChild(createStatsElement('div', 'settings-message', statsDrawerState.backupMessage));
  const status = appStorage.state?.() || {}, storageLabel = !status.readAvailable || status.sessionOnlyMode ?
      'Session-only: export a backup before closing' : status.status === 'unsaved-changes' ?
      'Unsaved changes · export a backup before closing' : status.readAvailable && status.writeAvailable ?
      'Saved locally' : 'Storage error';
  let section = createStatsSection('Backups & restore', storageLabel);
  appendStatsTotal(section, 'Storage status', storageLabel);
  if (terminalAccountingMessage)
    section.appendChild(createStatsElement('div', 'settings-message', terminalAccountingMessage));
  const lastExport = practicePreferences?.snapshot().lastExportRequestedAtMs;
  const backupAge = describeBackupAge(lastExport);
  const backupRow = appendStatsTotal(section, 'Last backed up',
      backupAge.stale ? `${backupAge.text} · export a backup soon` : backupAge.text);
  backupRow.title = Number.isFinite(lastExport) && lastExport > 0
    ? `Export requested ${new Date(lastExport).toLocaleString()}. The app cannot confirm where or whether the file was saved.`
    : 'No backup has been exported from this browser yet.';
  const actions = createStatsElement('div', 'settings-backup-actions');
  const exportButton = createStatsElement('button', 'settings-button', 'Export all');
  exportButton.type = 'button';
  exportButton.disabled = !!statsDrawerState.importPreview;
  exportButton.addEventListener('click', exportArtTrainerBackup);
  const importButton = createStatsElement('button', 'settings-button', 'Import all');
  importButton.type = 'button';
  importButton.disabled = !!statsDrawerState.importPreview;
  importButton.addEventListener('click', chooseAndRestoreBackup);
  actions.appendChild(exportButton);
  actions.appendChild(importButton);
  if (!status.readAvailable || !status.writeAvailable || status.sessionOnlyMode || status.retryFence || status.dirtyKeyCount >
      0) {
    const retry = createStatsElement('button', 'settings-button', 'Retry storage');
    retry.type = 'button';
    retry.disabled = !!statsDrawerState.importPreview;
    retry.addEventListener('click', retryStoragePersistence);
    actions.appendChild(retry);
    const recoveryButton = createStatsElement('button', 'settings-button', 'Export recovery data');
    recoveryButton.type = 'button';
    recoveryButton.disabled = !!statsDrawerState.importPreview;
    recoveryButton.addEventListener('click', exportRecoveryData);
    actions.appendChild(recoveryButton);
  }
  section.appendChild(actions);
  container.appendChild(section);
  section = createStatsSection('Tracing', 'Reference assistance');
  const trace = practicePreferences?.snapshot().trace || {enabled: false, opacity: 0.15, widthCssPx: 320, inFront: false};
  const traceOption = createStatsElement('label', 'settings-option-row');
  const traceToggle = createStatsElement('input', 'settings-option-checkbox');
  traceToggle.type = 'checkbox';
  traceToggle.checked = !!trace.enabled;
  traceToggle.disabled = !!(practicePreferences && practicePreferences.getLock());
  traceOption.classList.toggle('is-locked', traceToggle.disabled);
  traceToggle.addEventListener('change', () => {
    changeTracePreferences({enabled: !!traceToggle.checked});
    statsDrawerState.backupMessage = 'Tracing preference updated. Storage status is shown above.';
    refreshSettingsView();
  });
  traceOption.appendChild(traceToggle);
  traceOption.appendChild(createStatsElement('span', '', 'Enable tracing by default'));
  section.appendChild(traceOption);
  const inFrontOption = createStatsElement('label', 'settings-option-row');
  const inFrontToggle = createStatsElement('input', 'settings-option-checkbox');
  inFrontToggle.type = 'checkbox';
  inFrontToggle.checked = !!trace.inFront;
  inFrontToggle.addEventListener('change', () => {
    changeTracePreferences({inFront: !!inFrontToggle.checked});
    statsDrawerState.backupMessage = 'Tracing preference updated. Storage status is shown above.';
    refreshSettingsView();
  });
  inFrontOption.appendChild(inFrontToggle);
  inFrontOption.appendChild(createStatsElement('span', '', 'Guide in front of strokes'));
  section.appendChild(inFrontOption);
  const addTraceSlider = (key, title, min, max, step, value, format) => {
    const row = createStatsElement('div', 'settings-slider-row');
    row.appendChild(createStatsElement('span', 'settings-slider-label', title));
    row.appendChild(createMiniSlider({
      label: title, min, max, step, value, format, dataKey: key, disabled: !!isDrawing,
      onInput: (n) => queueTracePreferenceChange({[key]: n})
    }));
    section.appendChild(row);
  };
  addTraceSlider('opacity', 'Guide opacity', 0, 1, 0.01, trace.opacity, (n) => `${Math.round(n * 100)}%`);
  addTraceSlider('widthCssPx', 'Preferred guide width', 64, PracticePreferences.MAX_TRACE_WIDTH_CSS_PX, 1, trace.widthCssPx,
      (n) => `${n} px`);
  appendResetRow(section, 'Reset tracing preferences', 'trace-preferences',
      'Returns tracing to off, 15% opacity, 320 px, and behind the strokes.');
  container.appendChild(section);
  section = createStatsSection('Interface', 'Visual only');
  const panelsOption = createStatsElement('label', 'settings-option-row');
  const panelsToggle = createStatsElement('input', 'settings-option-checkbox');
  panelsToggle.type = 'checkbox';
  panelsToggle.checked = practicePreferences ? practicePreferences.getPanelsRecede() : false;
  panelsToggle.addEventListener('change', () => {
    if (practicePreferences) practicePreferences.setPanelsRecede(!!panelsToggle.checked);
    if (typeof updateRecedingPanels === 'function') updateRecedingPanels();
    statsDrawerState.backupMessage = 'Interface preference updated. Storage status is shown above.';
    refreshSettingsView();
  });
  panelsOption.appendChild(panelsToggle);
  panelsOption.appendChild(createStatsElement('span', '', 'Panels thin out when the mouse is away'));
  section.appendChild(panelsOption);
  container.appendChild(section);
  section = createStatsSection('Canvas', 'Visual only');
  const rippleOption = createStatsElement('label', 'settings-option-row');
  const rippleToggle = createStatsElement('input', 'settings-option-checkbox');
  rippleToggle.type = 'checkbox';
  rippleToggle.checked = practicePreferences ? practicePreferences.getStrokeRipple() : false;
  rippleToggle.addEventListener('change', () => {
    if (practicePreferences) practicePreferences.setStrokeRipple(!!rippleToggle.checked);
    statsDrawerState.backupMessage = 'Canvas preference updated. Storage status is shown above.';
    refreshSettingsView();
  });
  rippleOption.appendChild(rippleToggle);
  rippleOption.appendChild(createStatsElement('span', '', 'Ripple when a prompt is completed'));
  section.appendChild(rippleOption);
  container.appendChild(section);
  section = createStatsSection('Brush', 'Visual only');
  const speedOption = createStatsElement('label', 'settings-option-row');
  const speedToggle = createStatsElement('input', 'settings-option-checkbox');
  speedToggle.type = 'checkbox';
  speedToggle.checked = practicePreferences ? practicePreferences.getSpeedBrush() : false;
  speedToggle.addEventListener('change', () => {
    if (practicePreferences) practicePreferences.setSpeedBrush(!!speedToggle.checked);
    statsDrawerState.backupMessage = 'Brush preference updated. Storage status is shown above.';
    refreshSettingsView();
  });
  speedOption.appendChild(speedToggle);
  speedOption.appendChild(createStatsElement('span', '', 'Speed brush: thinner the faster you draw'));
  section.appendChild(speedOption);
  const pressureOption = createStatsElement('label', 'settings-option-row');
  const pressureToggle = createStatsElement('input', 'settings-option-checkbox');
  pressureToggle.type = 'checkbox';
  pressureToggle.checked = practicePreferences ? practicePreferences.getPenPressure() : false;
  pressureToggle.addEventListener('change', () => {
    if (practicePreferences) practicePreferences.setPenPressure(!!pressureToggle.checked);
    statsDrawerState.backupMessage = 'Brush preference updated. Storage status is shown above.';
    refreshSettingsView();
  });
  pressureOption.appendChild(pressureToggle);
  pressureOption.appendChild(createStatsElement('span', '', 'Pen pressure: press harder for a thicker line (pen only)'));
  section.appendChild(pressureOption);
  const thinnestRow = createStatsElement('div', 'settings-slider-row');
  thinnestRow.appendChild(createStatsElement('span', 'settings-slider-label', 'Thinnest line'));
  thinnestRow.appendChild(createMiniSlider({
    label: 'Thinnest line',
    min: PracticePreferences.MIN_THINNEST_LINE, max: PracticePreferences.MAX_THINNEST_LINE, step: 1,
    value: practicePreferences ? practicePreferences.getThinnestLine() : PracticePreferences.DEFAULTS.thinnestLine,
    format: (n) => `${n}%`, disabled: !!isDrawing,
    onInput: (n) => { if (practicePreferences) practicePreferences.setThinnestLine(n); }
  }));
  section.appendChild(thinnestRow);
  container.appendChild(section);
  if (typeof appendGuidesCard === 'function') appendGuidesCard(container);
  if (typeof appendHotkeysCard === 'function') appendHotkeysCard(container);
  const resetGroup = createStatsElement('details', 'settings-reset-group');
  resetGroup.open = !!statsDrawerState.resetGroupOpen || !!statsDrawerState.pendingResetDomain;
  resetGroup.addEventListener('toggle', () => { statsDrawerState.resetGroupOpen = resetGroup.open; });
  resetGroup.appendChild(createStatsElement('summary', '', 'Reset data'));
  section = createStatsSection('Stroke lock', 'Ends a lock early');
  const strokeLock = practicePreferences ? practicePreferences.getLock() : null;
  if (strokeLock) {
    const confirmingRelease = statsDrawerState.pendingResetDomain === 'release-lock';
    appendResetRow(section, 'Release lock', 'release-lock', confirmingRelease ?
        `Are you sure? The rule moves to Past rules, marked as not counted (reset at ${strokeLock.done.toLocaleString()}/${strokeLock.goal.toLocaleString()}). The Strokes total and your drawing stay as they are.` :
        `Ends the lock now (${strokeLock.done.toLocaleString()} of ${strokeLock.goal.toLocaleString()} strokes drawn). The rule stays in Past rules, marked as not counted.`);
  } else {
    section.appendChild(createStatsElement('div', 'settings-reset-description', 'No lock is running.'));
  }
  resetGroup.appendChild(section);
  section = createStatsSection('Adaptive practice', 'Clears what the app has learned');
  appendResetRow(section, 'Reset adaptive learning', 'adaptive-learning',
      'Clears the adaptive model and summaries; keeps history, telemetry, settings, and drawing.');
  resetGroup.appendChild(section);
  section = createStatsSection('Shape counts', 'Independent lifetime counters');
  appendResetRow(section, 'Triangle count', 'triangle-count');
  appendResetRow(section, 'Rectangle count', 'square-count');
  appendResetRow(section, 'Circle count', 'circle-count');
  resetGroup.appendChild(section);
  section = createStatsSection('Practice telemetry', 'Observed drawing gestures');
  appendResetRow(section, 'Stroke count', 'stroke-count');
  appendResetRow(section, 'Stroke distance', 'stroke-distance');
  appendResetRow(section, 'Corners & angle distribution', 'corners');
  appendResetRow(section, 'Stroke direction', 'direction');
  resetGroup.appendChild(section);
  section = createStatsSection('Shape variation', 'Size, rotation, proportion and maps');
  appendResetRow(section, 'Triangle variation', 'triangle-variation');
  appendResetRow(section, 'Rectangle variation', 'square-variation');
  appendResetRow(section, 'Circle variation', 'circle-variation');
  resetGroup.appendChild(section);
  section = createStatsSection('History & relationships', 'Historical and relationship tracking');
  appendResetRow(section, 'Historical statistics', 'history',
      'Keeps current lifetime totals as the new history baseline.');
  appendResetRow(section, 'Shape relationships', 'relationships',
      'Keeps the visible drawing, but clears the tracked relationship baseline.');
  resetGroup.appendChild(section);
  section = createStatsSection('Prompts', 'Tracking added with randomized practice');
  appendResetRow(section, 'Prompt statistics', 'prompts',
      'Keeps an active target visible and rebases its completion evidence.');
  appendResetRow(section, '3D Form Practice statistics', 'forms',
      'Clears all six prompted form counts and form-pair practice.');
  resetGroup.appendChild(section);
  section = createStatsSection('All telemetry', 'Drawing strokes are not affected');
  appendResetRow(section, 'Reset all counters and telemetry', 'all-telemetry',
      'Your drawing and any active prompt remain visible.');
  resetGroup.appendChild(section);
  resetGroup.appendChild(createStatsElement('div', 'stats-overview-note',
      'Coverage has no separate reset because it is calculated directly from the telemetry above.'));
  container.appendChild(resetGroup);
  const appVersion = window.ArtTrainerConfig && window.ArtTrainerConfig.version;
  if (typeof appVersion === 'string' && /^\d+\.\d+\.\d+$/.test(appVersion))
    container.appendChild(createStatsElement('div', 'settings-version', `Art Trainer v${appVersion}`));
}
