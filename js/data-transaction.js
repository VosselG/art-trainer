(function(root,factory){let codecs=root.TelemetryCodecs;if(typeof module==='object'&&module.exports){try{codecs=codecs||require('./telemetry-codecs');}catch(_){}}const api=factory(codecs);if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.DataTransaction=api;})(typeof self!=='undefined'?self:this,function(TelemetryCodecs){
  'use strict';
  const JOURNAL='art-trainer-import-journal',VERSION=1,MAX_JOURNAL_BYTES=64*1024*1024;
  const allowed=key=>TelemetryCodecs.FIXED_KEYS.includes(key)||TelemetryCodecs.chunkIndex(key)!==null;
  const same=(a,b)=>a===b;
  function create(storage,options={}){
    if(!storage||typeof storage.getItem!=='function'||typeof storage.setItem!=='function'||typeof storage.removeItem!=='function')throw new Error('DataTransaction requires writable storage.');
    const now=options.now||(()=>Date.now());
    function acquire(){return typeof storage.acquireLock==='function'&&storage.acquireLock(options.lockTtlMs||60000);}
    function readDurable(key){return typeof storage.getDurableItem==='function'?storage.getDurableItem(key):storage.getItem(key);}
    function writeDurable(key,value){
      if(value===null){if(typeof storage.removeItemDurable==='function')storage.removeItemDurable(key);else storage.removeItem(key);}
      else if(typeof storage.setItemDurable==='function')storage.setItemDurable(key,value);
      else storage.setItem(key,value);
      if(storage.state?.().writeAvailable===false)throw new Error('Browser storage accepted only an in-memory fallback write.');
      if(readDurable(key)!==value)throw new Error(`Could not durably verify ${key}.`);
    }
    function validateJournal(j){
      if(!j||j.version!==VERSION||typeof j.transactionId!=='string'||!Number.isFinite(j.createdAtMs)||!['prepared','committed'].includes(j.phase)||!Array.isArray(j.changes)||j.changes.length>20050)return false;
      const seen=new Set();for(const c of j.changes){if(!c||!allowed(c.key)||seen.has(c.key)||(c.before!==null&&typeof c.before!=='string')||(c.after!==null&&typeof c.after!=='string'))return false;seen.add(c.key);}
      return Array.isArray(j.selectedSections)&&JSON.stringify(j).length<=MAX_JOURNAL_BYTES;
    }
    function commit(next,targets,selectedSections,lifecycle={}){
      let paused=false,journal=null,preparedDurable=false,committedDurable=false;
      try{
        if(lifecycle.pause){lifecycle.pause();paused=true;}
        if(readDurable(JOURNAL)!==null)throw new Error('An earlier restore journal needs recovery before another import.');
        const changes=[];for(const key of targets){if(!allowed(key))throw new Error('Restore attempted to touch an unsupported key.');const before=readDurable(key),after=Object.prototype.hasOwnProperty.call(next,key)?next[key]:null;if(!same(before,after))changes.push({key,before,after});}
        journal={version:VERSION,transactionId:Math.random().toString(36).slice(2,12),createdAtMs:now(),phase:'prepared',changes,selectedSections};
        const journalRaw=JSON.stringify(journal);if(journalRaw.length>MAX_JOURNAL_BYTES)throw new Error('Restore journal exceeds its safety limit. Deselect drawing or export current data before retrying.');
        writeDurable(JOURNAL,journalRaw);preparedDurable=true;
        try{
          for(const c of changes)writeDurable(c.key,c.after);
          journal.phase='committed';writeDurable(JOURNAL,JSON.stringify(journal));committedDurable=true;
        }catch(error){
          let rollbackError=null;for(let i=changes.length-1;i>=0;i--)try{writeDurable(changes[i].key,changes[i].before);}catch(e){rollbackError=rollbackError||e;}
          if(!rollbackError)try{writeDurable(JOURNAL,null);}catch(e){rollbackError=e;}
          if(rollbackError)return{ok:false,status:'recovery-required',transactionId:journal.transactionId,error:new Error(`${error.message||error}. Restore journal retained for recovery: ${rollbackError.message||rollbackError}`)};
          return{ok:false,status:'rolled-back',transactionId:journal.transactionId,rolledBack:true,error:new Error(`${error.message||error}. Original selected data was restored.`)};
        }
        if(!committedDurable)throw new Error('Restore did not reach its durable commit point.');
        try{writeDurable(JOURNAL,null);}catch(error){return{ok:true,status:'committed-cleanup-pending',transactionId:journal.transactionId,changedKeyCount:changes.length,selectedSections,warning:new Error(`Restore committed, but journal cleanup is pending: ${error.message||error}`)};}
        return{ok:true,status:'committed',transactionId:journal.transactionId,changedKeyCount:changes.length,selectedSections};
      }catch(error){return{ok:false,status:preparedDurable?'recovery-required':'not-started',transactionId:journal?.transactionId,error};}
      finally{if(paused&&lifecycle.resume)lifecycle.resume();storage.releaseLock?.();}
    }
    function recoverOnStartup(){
      const status=storage.state?.();if(status&&!status.readAvailable)return{ok:true,sessionOnly:true};
      let raw;try{raw=readDurable(JOURNAL);}catch(error){return{ok:false,recoveryBlocked:true,error};}
      if(raw===null)return{ok:true,recovered:false};
      let journal;try{journal=JSON.parse(raw);}catch(error){return{ok:false,recoveryBlocked:true,error:new Error('The restore journal is damaged and must be preserved for recovery.')};}
      if(!validateJournal(journal))return{ok:false,recoveryBlocked:true,error:new Error('The restore journal failed validation and remains preserved.')};
      if(!acquire())return{ok:false,recoveryBlocked:true,error:new Error('A restore is still active in another tab. Close other Art Trainer tabs and retry after its lock expires.')};
      try{
        const field=journal.phase==='committed'?'after':'before';
        for(const change of journal.changes)writeDurable(change.key,change[field]);
        writeDurable(JOURNAL,null);
        return{ok:true,recovered:true,phase:journal.phase,transactionId:journal.transactionId};
      }catch(error){return{ok:false,recoveryBlocked:true,error:new Error(`Restore recovery could not finish: ${error.message||error}. The journal is retained.`)};}
      finally{storage.releaseLock?.();}
    }
    function restore(backup,selectedSections={},lifecycle={}){
      if(!backup||backup.format!=='art-trainer-backup'||backup.backupVersion!==1||!backup.payload||!backup.included)return{ok:false,error:new Error('Backup has not passed validation.')};
      const valid=backup.validSections||{};
      const selection={telemetry:!!selectedSections.telemetry,learning:!!selectedSections.learning,preferences:!!selectedSections.preferences,drawing:!!selectedSections.drawing,activePrompt:!!selectedSections.activePrompt};
      if(selection.telemetry&&(!backup.included.telemetry||valid.telemetry===false))return{ok:false,error:new Error('Telemetry is not valid or was not included.')};
      if(selection.learning&&(!backup.included.learning||valid.learning===false))return{ok:false,error:new Error('Learning data is not valid or was not included.')};
      if(selection.preferences&&(!backup.included.preferences||valid.preferences===false))return{ok:false,error:new Error('Preferences are not valid or were not included.')};
      if(selection.drawing&&(!backup.included.drawing||valid.drawing===false))return{ok:false,error:new Error('Drawing is not valid or was not included.')};
      if(selection.activePrompt&&(!selection.drawing||!selection.preferences||!backup.included.activePrompt||valid.activePrompt===false))return{ok:false,error:new Error('Resuming the active prompt requires valid drawing, preferences, and active-prompt data.')};
      const status=storage.state?.();if(status&&(!status.readAvailable||!status.writeAvailable||status.sessionOnlyMode||status.retryFence))return{ok:false,error:new Error('Storage is not readable and durably writable enough for a safe restore.')};
      if(!acquire())return{ok:false,error:new Error('Another tab is restoring data, or browser storage cannot lock the operation safely.')};
      try{
        if(readDurable(JOURNAL)!==null)throw new Error('An earlier restore journal needs recovery before another import.');
        const currentRaw=Object.create(null);for(const k of TelemetryCodecs.FIXED_KEYS)currentRaw[k]=readDurable(k);
        const next=TelemetryCodecs.encodeSelected(backup.payload,selection,currentRaw),targets=new Set(Object.keys(next));
        if(selection.drawing){for(const key of (typeof storage.durableKeys==='function'?storage.durableKeys():storage.keys()))if(TelemetryCodecs.chunkIndex(key)!==null)targets.add(key);}
        targets.add(TelemetryCodecs.KEYS.promptSession);
        return commit(next,targets,Object.keys(selection).filter(k=>selection[k]),lifecycle);
      }catch(error){storage.releaseLock?.();return{ok:false,status:'not-started',error};}
    }
    function persistCurrent(snapshot,lifecycle={},sessionSnapshot=null){
      if(!snapshot||snapshot.format!=='art-trainer-backup'||snapshot.backupVersion!==1||!snapshot.payload||!snapshot.included)return{ok:false,error:new Error('Current data snapshot has not passed validation.')};
      const status=storage.state?.();if(status&&(!status.readAvailable||(!status.writeAvailable&&!status.retryInProgress)))return{ok:false,error:new Error('Storage is not readable and durably writable enough to retry.')};
      if(!acquire())return{ok:false,error:new Error('Another tab is restoring data, or browser storage cannot lock the operation safely.')};
      try{
        if(readDurable(JOURNAL)!==null)return{ok:false,status:'recovery-required',error:new Error('An earlier restore journal needs recovery before storage can be retried.')};
        const currentRaw=Object.create(null);for(const k of TelemetryCodecs.FIXED_KEYS)currentRaw[k]=readDurable(k);
        const selection={telemetry:true,learning:true,preferences:true,drawing:true,activePrompt:true};
        const next=TelemetryCodecs.encodeSelected(snapshot.payload,selection,currentRaw);
        if(sessionSnapshot)next[TelemetryCodecs.KEYS.promptSession]=JSON.stringify(sessionSnapshot);
        const valid=TelemetryCodecs.validateEntries(next,{includeDrawing:true});if(!valid.ok)return{ok:false,error:new Error(`Current in-memory data failed validation: ${valid.error}`)};
        const targets=new Set([...TelemetryCodecs.FIXED_KEYS,...Object.keys(next)]);
        for(const key of (typeof storage.durableKeys==='function'?storage.durableKeys():storage.keys()))if(TelemetryCodecs.chunkIndex(key)!==null)targets.add(key);
        const result=commit(next,targets,['current-session'],lifecycle);
        if(result.ok){storage.clearOverlay?.(targets);storage.completeDurableRetry?.();}
        return result;
      }catch(error){return{ok:false,status:'not-started',error};}
      finally{storage.releaseLock?.();}
    }
    return{restore,apply:(backup,sections)=>restore(backup,sections),persistCurrent,recoverOnStartup,JOURNAL};
  }
  return{JOURNAL,VERSION,create};
});
