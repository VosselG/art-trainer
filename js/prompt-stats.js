(function (root, factory) {
  const api=factory(); if(typeof module==='object'&&module.exports)module.exports=api; if(root)root.PromptStats=api;
})(typeof self!=='undefined'?self:this,function(){'use strict';
  const STORAGE_KEY='art-trainer-prompt-stats', STORAGE_VERSION=2;
  const MODES=['2d','mixed','3d'], PROFILES=['simple','varied','full'];
  const clone=v=>JSON.parse(JSON.stringify(v));
  function counter(){return{shown:0,completed:0,skipped:0,stopped:0};}
  function fresh(){return{version:2,shown:0,completed:0,skipped:0,stopped:0,byMode:{},byProfile:{},byFamily:{},byTargetType:{},completedVisibleMs:0,skippedVisibleMs:0,stoppedVisibleMs:0,completedDrawingMs:0,skippedDrawingMs:0,stoppedDrawingMs:0,completedStrokes:0,skippedStrokes:0,stoppedStrokes:0,targetExposure:{primitive:{},form:{},relationship:{},composition2d:{},formComposition:{},direction:{},corner:{},sizeBins:{},rotationBins:{},proportionBins:{},directionBins:{},cornerBins:{},relationBins:{},formPoseBins:{}}};}
  const validCount=v=>Number.isInteger(v)&&v>=0;
  function normalizeCounterMap(o){if(!o||typeof o!=='object'||Array.isArray(o))return{};const r={};for(const[k,v]of Object.entries(o)){if(!v||typeof v!=='object')continue;const row=counter();for(const f of Object.keys(row))if(validCount(v[f]))row[f]=v[f];r[k]=row;}return r;}
  function normalize(p){if(!p||![1,2].includes(p.version))return null;const s=fresh();for(const k of ['shown','completed','skipped','stopped','completedStrokes','skippedStrokes','stoppedStrokes'])if(validCount(p[k]))s[k]=p[k];for(const k of ['completedVisibleMs','skippedVisibleMs','stoppedVisibleMs','completedDrawingMs','skippedDrawingMs','stoppedDrawingMs'])if(Number.isFinite(p[k])&&p[k]>=0)s[k]=p[k];s.byMode=normalizeCounterMap(p.byMode);s.byProfile=normalizeCounterMap(p.byProfile);s.byFamily=normalizeCounterMap(p.byFamily);s.byTargetType=normalizeCounterMap(p.byTargetType);if(p.targetExposure&&typeof p.targetExposure==='object'){for(const[k,v]of Object.entries(p.targetExposure))if(v&&typeof v==='object')s.targetExposure[k]=clone(v);}return s;}
  function create(storage,options={}){let s=fresh(),timer=null,blocked=false,lastError=null;const debounce=Number.isFinite(options.debounceMs)?options.debounceMs:1200,onError=typeof options.onError==='function'?options.onError:null;
    const persist=()=>{if(blocked)return false;try{storage.setItem(STORAGE_KEY,JSON.stringify(s));blocked=false;lastError=null;return true;}catch(e){blocked=true;lastError=e;if(onError)onError(e);return false;}};
    const schedule=()=>{if(timer!==null||blocked)return;if(typeof setTimeout==='function')timer=setTimeout(()=>{timer=null;persist();},debounce);};
    function load(){let raw;try{raw=storage.getItem(STORAGE_KEY);}catch(e){blocked=true;lastError=e;return{ok:false,error:e};}if(!raw){s=fresh();return{ok:true,created:true,stats:clone(s)}}try{const p=JSON.parse(raw),n=normalize(p);if(!n)throw new Error('Unsupported prompt-stats format.');s=n;if(p.version!==2)persist();return{ok:true,created:false,migrated:p.version!==2,stats:clone(s)}}catch(e){blocked=true;lastError=e;s=fresh();return{ok:false,blocked:true,error:e,stats:clone(s)}}}
    function incBucket(group,key,field){key=String(key||'unknown');group[key]=group[key]||counter();group[key][field]++;}
    function exposure(target){const family=String(target.family||'other'),ex=s.targetExposure[family]||(s.targetExposure[family]={}),key=String(target.targetType||target.match&&target.match.relation||'unknown');ex[key]=(Number(ex[key])||0)+1;const m=target.match||{};const inc=(map,k)=>{if(k===null||k===undefined)return;map[String(k)]=(Number(map[String(k)])||0)+1;};
      if(Number.isFinite(m.sizeCssPx)&&m.sizeCssPx>0)inc(s.targetExposure.sizeBins,Math.floor(Math.log2(m.sizeCssPx)*4));
      if(Number.isFinite(m.aspectRatio)&&m.aspectRatio>0)inc(s.targetExposure.proportionBins,Math.floor(Math.log2(Math.max(1,m.aspectRatio))*8));
      if(m.rotation&&m.rotation.defined&&Number.isFinite(m.rotation.degrees))inc(s.targetExposure.rotationBins,`${m.rotation.periodDegrees||360}:${Math.floor(m.rotation.degrees/5)}`);
      if(family==='direction'&&Number.isFinite(m.angleDeg))inc(s.targetExposure.directionBins,Math.floor((((m.angleDeg%360)+360)%360)/5));
      if(family==='corner'&&Number.isFinite(m.angleDeg))inc(s.targetExposure.cornerBins,Math.floor(m.angleDeg/15));
      if(family==='relationship')inc(s.targetExposure.relationBins,`${m.aType}|${m.relation}|${m.bType}`);
      if(family==='composition2d')for(const c of target.constraints||[])if(c.type==='relation')inc(s.targetExposure.relationBins,`${c.a}|${c.relation}|${c.b}`);
      if(family==='form'||family==='formComposition'){const items=family==='form'?[target]:(target.items||[]);for(const item of items){const t=item.match&&item.match.template||item.template||{};const form=item.targetType||item.form;const axis=Number.isFinite(t.axisDeg)?t.axisDeg:Number.isFinite(t.extrusionAxisDeg)?t.extrusionAxisDeg:(t.families&&t.families[0]&&t.families[0].angleDeg);if(Number.isFinite(axis))inc(s.targetExposure.formPoseBins,`${form}:${Math.floor((((axis%180)+180)%180)/15)}`);if(Number.isFinite(t.hullSize)&&t.hullSize>0)inc(s.targetExposure.sizeBins,Math.floor(Math.log2(t.hullSize)*4));}}
    }
    function shown(target){s.shown++;incBucket(s.byMode,target.mode,'shown');incBucket(s.byProfile,target.profile||'varied','shown');incBucket(s.byFamily,target.family,'shown');incBucket(s.byTargetType,target.targetType,'shown');exposure(target);schedule();return true;}
    function terminal(kind,target,runtime={}){if(!['completed','skipped','stopped'].includes(kind))return false;s[kind]++;incBucket(s.byMode,target.mode,kind);incBucket(s.byProfile,target.profile||'varied',kind);incBucket(s.byFamily,target.family,kind);incBucket(s.byTargetType,target.targetType,kind);s[kind+'VisibleMs']+=Math.max(0,Number(runtime.visibleMs)||0);s[kind+'DrawingMs']+=Math.max(0,Number(runtime.drawingMs)||0);s[kind+'Strokes']+=Math.max(0,Math.floor(Number(runtime.strokeCount)||0));schedule();return true;}
    function reset(){s=fresh();blocked=false;lastError=null;if(timer!==null&&typeof clearTimeout==='function')clearTimeout(timer);timer=null;return{ok:persist(),error:lastError};}
    function flush(){if(timer!==null&&typeof clearTimeout==='function')clearTimeout(timer);timer=null;return persist();}
    return{load,shown,terminal,reset,flush,snapshot:()=>clone(s),state:()=>({blocked,lastError})};
  }
  return{STORAGE_KEY,STORAGE_VERSION,MODES,PROFILES,create,fresh,normalize};
});
