(function(root,factory){
  const api=factory(root);
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.TelemetryCodecs=api;
})(typeof self!=='undefined'?self:this,function(root){
  'use strict';
  const KEYS={
    strokes:'art-trainer-strokes',shapeCounts:'art-trainer-shape-counts',practice:'art-trainer-practice-stats',
    direction:'art-trainer-stroke-direction-stats',variation:'art-trainer-shape-variation-stats',
    relationships:'art-trainer-shape-relationship-stats',relationshipCanvas:'art-trainer-shape-relationship-canvas',
    history:'art-trainer-history-stats',prompts:'art-trainer-prompt-stats',forms:'art-trainer-form-practice-stats',
    promptSession:'art-trainer-prompt-session',promptMode:'art-trainer-prompt-mode',promptProfile:'art-trainer-prompt-profile',
    preferences:'art-trainer-practice-preferences',adaptive:'art-trainer-adaptive-practice'
  };
  const ROOT=KEYS.strokes, CHUNK_PREFIX=ROOT+':v3:chunk:';
  const FIXED_KEYS=Object.freeze(Object.values(KEYS));
  const isObj=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
  const parse=raw=>{if(typeof raw!=='string'||raw.length>50*1024*1024)throw new Error('Backup data is missing or too large.');return JSON.parse(raw);};
  const modules=()=>({
    StrokeStore:root.StrokeStore||safeRequire('./stroke-store'), ShapeCounts:root.ShapeCounts||safeRequire('./shape-counts'),
    PracticeStats:root.PracticeStats||safeRequire('./practice-stats'), Direction:root.StrokeDirectionStats||safeRequire('./stroke-direction-stats'),
    Variation:root.ShapeVariationStats||safeRequire('./shape-variation-stats'), Relationships:root.ShapeRelationshipStats||safeRequire('./shape-relationship-stats'),
    History:root.HistoryStats||safeRequire('./history-stats'), Prompts:root.PromptStats||safeRequire('./prompt-stats'),
    Preferences:root.PracticePreferences||safeRequire('./practice-preferences'), Adaptive:root.AdaptivePracticeStats||safeRequire('./adaptive-practice-stats'),
    Forms:root.FormPracticeStats||safeRequire('./form-practice-stats')
  });
  function safeRequire(name){try{return require(name);}catch(_){return null;}}
  function safeSvg(svg){
    if(typeof svg!=='string'||svg.length>100000||/<!|script|foreignObject|(?:href|src)\s*=|\bon[a-z]+\s*=|url\s*\(|style\s*=|javascript:/i.test(svg))return false;
    const tokens=svg.match(/<[^>]*>|[^<]+/g)||[];
    if(!tokens.length||tokens.join('')!==svg||tokens.some(token=>!token.startsWith('<')))return false;
    const tags=new Set(['svg','g','path','line','circle','ellipse','polygon','polyline','rect']);
    const attrs=new Set(['class','viewBox','xmlns','role','aria-label','d','cx','cy','r','fill','stroke','stroke-width','stroke-linecap','stroke-linejoin','rx','ry','transform','x','y','x1','y1','x2','y2','width','height','points']);
    const stack=[];
    for(const token of tokens){
      const tag=/^<(\/)?([A-Za-z][\w-]*)/.exec(token);if(!tag||!tags.has(tag[2]))return false;
      const closing=!!tag[1],selfClosing=/\/$/.test(token.slice(0,-1));
      if(closing){if(token!==`</${tag[2]}>`||stack.pop()!==tag[2])return false;continue;}
      const attrText=token.slice(tag[0].length,-1).replace(/\/$/,'');
      const re=/\s+([A-Za-z][\w:-]*)\s*=\s*("[^"]*"|'[^']*')/g;let match,last=0;
      while((match=re.exec(attrText))){if(!attrs.has(match[1])||attrText.slice(last,match.index).trim())return false;last=re.lastIndex;}
      if(attrText.slice(last).trim())return false;
      if(!selfClosing)stack.push(tag[2]);
    }
    return stack.length===0;
  }
  function validateTargetSvg(value,depth=0){
    if(depth>12)return false;
    if(Array.isArray(value))return value.every(v=>validateTargetSvg(v,depth+1));
    if(!isObj(value))return true;
    for(const [k,v] of Object.entries(value)){
      if(k==='svg'&&!safeSvg(v))return false;
      if((isObj(v)||Array.isArray(v))&&!validateTargetSvg(v,depth+1))return false;
      if(typeof v==='string'&&v.length>200000)return false;
    }
    return true;
  }
  function validateFormStats(p){
    const api=modules().Forms;if(api&&typeof api.normalizeParsed==='function')return !!api.normalizeParsed(p).ok;
    if(!isObj(p)||![1,2].includes(p.version)||!Number.isSafeInteger(p.total)||p.total<0||!isObj(p.forms))return false;
    const forms=['Box','TriangularPrism','Cylinder','Pyramid','Cone','Sphere'];
    if(forms.some(f=>!Number.isSafeInteger(p.forms[f])||p.forms[f]<0))return false;
    for(const k of ['pairCombinations','sizeBins','directionBins','proportionBins','capFlatteningBins','poseCells']){
      if(p[k]===undefined)continue;if(!isObj(p[k]))return false;
      const entries=Object.entries(p[k]);if(entries.length>20000)return false;
      for(const [key,n] of entries)if(key.length>180||!Number.isSafeInteger(n)||n<0)return false;
    }
    return Number.isSafeInteger(p.sizeUnavailable||0)&&(p.sizeUnavailable||0)>=0;
  }
  function validateSession(p){
    if(!isObj(p)||![1,2,3].includes(p.version)||!['2d','mixed','3d'].includes(p.mode)||!['idle','active','completing'].includes(p.state))return false;
    if(p.version>=2&&!['simple','varied','full'].includes(p.profile))return false;
    // 'scurve' stays valid so older backups still import; the prompt session falls back to 'mixed'.
    if(p.version>=3&&!['line','shape','angle','arch','pattern','scurve','spiral','figure8','parallel','mixed'].includes(p.category))return false;
    if(p.state!=='idle'&&(!isObj(p.active)||!isObj(p.active.target)||typeof p.active.target.promptId!=='string'||p.active.target.promptId.length>180))return false;
    if(p.version===3){
      if(Object.keys(p).some(k=>!['version','mode','profile','category','state','generation','active','pendingTerminal','terminalSequence','recentTerminalEventId'].includes(k))||!Number.isSafeInteger(p.generation)||p.generation<0||!Number.isSafeInteger(p.terminalSequence)||p.terminalSequence<0||!(p.recentTerminalEventId===null||typeof p.recentTerminalEventId==='string'&&p.recentTerminalEventId.length<=180))return false;
      if(p.state==='idle'&&p.active!==null)return false;
      if(p.pendingTerminal!==null&&(!isObj(p.pendingTerminal)||typeof p.pendingTerminal.terminalEventId!=='string'||p.pendingTerminal.terminalEventId.length>180||!['completed','skipped','stopped'].includes(p.pendingTerminal.outcome)||!isObj(p.pendingTerminal.target)||!Number.isFinite(p.pendingTerminal.occurredAtMs)||!safeTree(p.pendingTerminal)))return false;
      if(p.active){const a=p.active;if(!Number.isFinite(a.shownAtMs)||a.shownAtMs<0||!Number.isSafeInteger(a.recognitionBoundaryId)||a.recognitionBoundaryId<0||!['freehand','traced'].includes(a.assistance)||typeof a.mixedAssistance!=='boolean'||!['translation-aligned','fixed-screen'].includes(a.assessmentMode)||!Number.isSafeInteger(a.strokeCount)||a.strokeCount<0||!Number.isSafeInteger(a.candidateRevision)||a.candidateRevision<0)return false;}
    }
    if(!validateTargetSvg(p.active))return false;
    return true;
  }
  function validateFixed(key,value){
    const m=modules();
    if(key===KEYS.strokes){
      if(isObj(value)&&value.version===3)return value.format==='chunked'&&Number.isSafeInteger(value.strokeCount)&&value.strokeCount>=0&&Number.isSafeInteger(value.chunkCount)&&value.chunkCount===Math.ceil(value.strokeCount/(value.chunkSize||256))&&Number.isInteger(value.chunkSize)&&value.chunkSize>=32&&value.chunkSize<=2048&&value.tailCount===(value.strokeCount?((value.strokeCount-1)%value.chunkSize)+1:0);
      const result=m.StrokeStore.loadFromParsed(value);return result.ok&&result.skipped===0;
    }
    if(key===KEYS.shapeCounts)return !!m.ShapeCounts.normalizeParsed(value).ok;
    if(key===KEYS.practice)return !!m.PracticeStats.normalizeParsed(value).ok;
    if(key===KEYS.direction)return !!m.Direction.normalizeParsed(value).ok;
    if(key===KEYS.variation)return !!m.Variation.normalizeParsed(value).ok;
    if(key===KEYS.relationships)return !!m.Relationships.normalizeStats(value);
    if(key===KEYS.relationshipCanvas)return !!m.Relationships.normalizeCanvas(value);
    if(key===KEYS.history)return !!m.History.normalizeParsed(value).ok;
    if(key===KEYS.prompts)return !!m.Prompts.normalize(value);
    if(key===KEYS.forms)return validateFormStats(value);
    if(key===KEYS.promptMode)return ['2d','mixed','3d'].includes(value);
    if(key===KEYS.promptProfile)return ['simple','varied','full'].includes(value);
    if(key===KEYS.preferences)return !!m.Preferences.validate(value);
    if(key===KEYS.adaptive)return !!m.Adaptive.validateState(value);
    if(key===KEYS.promptSession)return validateSession(value);
    return false;
  }
  function chunkIndex(key){if(typeof key!=='string'||!key.startsWith(CHUNK_PREFIX))return null;const s=key.slice(CHUNK_PREFIX.length);if(!/^(0|[1-9]\d{0,7})$/.test(s))return null;return Number(s);}
  function validateEntries(entries,{includeDrawing=false}={}){
    if(!isObj(entries)||Object.keys(entries).length>20050)return{ok:false,error:'Backup contains too many data entries.'};
    const clean=Object.create(null);let hasDrawing=false;
    for(const [key,raw] of Object.entries(entries)){
      if(typeof raw!=='string'||raw.length>50*1024*1024)return{ok:false,error:`Invalid or oversized value for ${key}.`};
      const index=chunkIndex(key),known=FIXED_KEYS.includes(key);
      if(!known&&index===null)return{ok:false,error:`Backup contains an unsupported data key: ${key}.`};
      if(index!==null&&!includeDrawing)return{ok:false,error:'Backup includes drawing chunks without drawing consent.'};
      if(key===KEYS.promptMode||key===KEYS.promptProfile){const valid=key===KEYS.promptMode?['2d','mixed','3d'].includes(raw):['simple','varied','full'].includes(raw);if(!valid)return{ok:false,error:`Data for ${key} failed validation.`};clean[key]=raw;continue;}
      let parsed;try{parsed=parse(raw);}catch(_){return{ok:false,error:`Data for ${key} is not valid JSON.`};}
      if(index!==null){
        const store=root.StrokeStore||safeRequire('./stroke-store');
        if(!isObj(parsed)||parsed.version!==3||parsed.index!==index||!Array.isArray(parsed.strokes)||parsed.strokes.length>2048||!store||parsed.strokes.some(s=>!store.normalizeV2Stroke(s)))return{ok:false,error:`Drawing chunk ${index} failed validation.`};
      }else if(!validateFixed(key,parsed))return{ok:false,error:`Data for ${key} failed validation.`};
      clean[key]=raw;if(key===ROOT||index!==null)hasDrawing=true;
    }
    if(hasDrawing){
      if(!includeDrawing||!Object.prototype.hasOwnProperty.call(clean,ROOT))return{ok:false,error:'Drawing data is incomplete.'};
      let rootValue;try{rootValue=JSON.parse(clean[ROOT]);}catch(_){return{ok:false,error:'Drawing manifest is invalid.'};}
      if(rootValue&&rootValue.version===3){
        const count=rootValue.chunkCount;
        for(let i=0;i<count;i++)if(!Object.prototype.hasOwnProperty.call(clean,chunkKey(i)))return{ok:false,error:`Drawing chunk ${i} is missing.`};
        for(const key of Object.keys(clean)){const i=chunkIndex(key);if(i!==null&&i>=count)return{ok:false,error:'Backup contains an unreferenced drawing chunk.'};}
        if(Object.keys(clean).filter(k=>chunkIndex(k)!==null).length!==count)return{ok:false,error:'Drawing chunks do not match the manifest.'};
      }else if(Object.keys(clean).some(k=>chunkIndex(k)!==null))return{ok:false,error:'Legacy drawing backup unexpectedly contains chunks.'};
    }
    if(!Object.keys(clean).length)return{ok:false,error:'Backup has no Art Trainer data.'};
    return{ok:true,entries:clean,hasDrawing};
  }
  const TELEMETRY_FIELDS=['shapeCounts','practice','direction','variation','history','relationships','prompts','forms'];
  function safeTree(value,depth=0){
    if(depth>32)return false;
    if(value===null||typeof value==='boolean')return true;
    if(typeof value==='number')return Number.isFinite(value)&&!Object.is(value,-0)&&(!Number.isInteger(value)||Number.isSafeInteger(value));
    if(typeof value==='string')return value.length<=512;
    if(Array.isArray(value))return value.length<=2000000&&value.every(v=>safeTree(v,depth+1));
    if(!isObj(value))return false;
    for(const[k,v]of Object.entries(value))if(['__proto__','prototype','constructor'].includes(k)||k.length>512||!safeTree(v,depth+1))return false;
    return true;
  }
  function validColor(value){
    if(typeof value!=='string'||value.length>64||/[<>\u0000-\u001f]|url\s*\(|var\s*\(/i.test(value))return false;
    return /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value)||/^(?:rgba?|hsla?)\(\s*[\d.%+\-,\s/]+\)$/i.test(value)||/^(?:black|white|red|green|blue|yellow|orange|purple|pink|gray|grey|transparent)$/i.test(value);
  }
  function strictDrawing(input){
    const rawStrokes=Array.isArray(input)?input:isObj(input)&&Array.isArray(input.strokes)?input.strokes:null;
    if(!rawStrokes||rawStrokes.length>200000)return null;
    const m=modules(),result=m.StrokeStore.loadFromParsed(input);
    if(!result.ok||result.skipped)return null;
    let pairs=0;const strokes=[];
    for(const s of result.strokes){
      pairs+=s.coords.length/2;if(pairs>2000000||strokes.length>=200000)return null;
      if(s.coords.some(v=>Math.abs(v)>1e12)||!validColor(s.color))return null;
      const b=m.StrokeStore.computeVisualBounds(s.coords,s.width);if(!b)return null;
      strokes.push(m.StrokeStore.serializeStroke({...s,minX:b[0],minY:b[1],maxX:b[2],maxY:b[3]}));
    }
    return{version:2,strokes};
  }
  function normalizeSection(name,value){
    if(!safeTree(value))return null;
    const m=modules(),key=KEYS[name];if(!key)return null;
    if(name==='shapeCounts')return m.ShapeCounts.normalizeParsed(value).ok?value:null;
    if(name==='practice')return m.PracticeStats.normalizeParsed(value).ok?value:null;
    if(name==='direction')return m.Direction.normalizeParsed(value).ok?value:null;
    if(name==='variation')return m.Variation.normalizeParsed(value).ok?value:null;
    if(name==='relationships')return m.Relationships.normalizeStats(value);
    if(name==='history')return m.History.normalizeParsed(value).ok?value:null;
    if(name==='prompts')return m.Prompts.normalize(value);
    if(name==='forms')return validateFormStats(value)?value:null;
    if(name==='adaptive')return m.Adaptive.validateState(value);
    if(name==='preferences')return m.Preferences.validate(value);
    return null;
  }
  function hasSvgString(value,depth=0){if(depth>32)return true;if(Array.isArray(value))return value.some(v=>hasSvgString(v,depth+1));if(!isObj(value))return false;return Object.entries(value).some(([k,v])=>k==='svg'||((isObj(v)||Array.isArray(v))&&hasSvgString(v,depth+1)));}
  function validatePayload(payload,included){
    if(!isObj(payload)||!isObj(included)||!isObj(payload.telemetry))return{ok:false,errors:['Backup payload is incomplete.']};
    const errors=[],clean={telemetry:{},adaptivePractice:null,preferences:null,promptSelection:null,drawing:null,canvasRelationships:null,activePrompt:null};
    const payloadFields=['telemetry','adaptivePractice','preferences','promptSelection','drawing','canvasRelationships','activePrompt'],includedFields=['telemetry','learning','preferences','drawing','activePrompt','canvasRelationships'];
    if(Object.keys(payload).some(k=>!payloadFields.includes(k)))errors.push('Backup payload contains unsupported fields.');
    if(Object.keys(included).length!==includedFields.length||includedFields.some(k=>typeof included[k]!=='boolean')||Object.keys(included).some(k=>!includedFields.includes(k)))errors.push('Backup section flags are malformed.');
    if(Object.keys(payload.telemetry).some(k=>!TELEMETRY_FIELDS.includes(k)))errors.push('Backup telemetry contains an unsupported domain.');
    for(const name of TELEMETRY_FIELDS){const value=normalizeSection(name,payload.telemetry[name]);if(!value)errors.push(`Telemetry section “${name}” is invalid.`);else clean.telemetry[name]=value;}
    clean.adaptivePractice=normalizeSection('adaptive',payload.adaptivePractice);if(!clean.adaptivePractice)errors.push('Learning section is invalid or uses an unsupported learner version.');
    clean.preferences=normalizeSection('preferences',payload.preferences);if(!clean.preferences)errors.push('Preferences section is invalid.');
    // 'scurve' stays valid so older backups still import; the prompt session falls back to 'mixed'.
    const s=payload.promptSelection;if(!isObj(s)||!['line','shape','angle','arch','pattern','scurve','spiral','figure8','parallel','mixed'].includes(s.category)||!['2d','mixed','3d'].includes(s.mode)||!['simple','varied','full'].includes(s.profile))errors.push('Prompt selection preferences are invalid.');else clean.promptSelection={category:s.category,mode:s.mode,profile:s.profile};
    if(included.drawing){clean.drawing=strictDrawing(payload.drawing);if(!clean.drawing)errors.push('Drawing section is invalid.');}else if(payload.drawing!==null)errors.push('Drawing data is present while marked excluded.');
    if(included.canvasRelationships){const rel=payload.canvasRelationships,m=modules();if(!included.drawing||!isObj(rel)||!safeTree(rel)||typeof rel.drawingDigest!=='string'||!isObj(rel.registry)||!m.Relationships.normalizeCanvas(rel.registry))errors.push('Current-canvas relationships are invalid or unbound.');else clean.canvasRelationships={drawingDigest:rel.drawingDigest,registry:m.Relationships.normalizeCanvas(rel.registry)};}else if(payload.canvasRelationships!==null)errors.push('Canvas registry is present while marked excluded.');
    if(included.activePrompt){const a=payload.activePrompt,g=root.PromptGeometry||safeRequire('./prompt-geometry');if(!included.drawing||!isObj(a)||!safeTree(a)||a.version!==3||!['2d','mixed','3d'].includes(a.mode)||!['simple','varied','full'].includes(a.profile)||!['line','shape','angle','mixed'].includes(a.category)||a.state!=='active'||a.pendingTerminal!==null||!isObj(a.active)||a.active.terminalEventId!=null||!isObj(a.active.target)||!['direction','corner','primitive','relationship','composition2d','form','formComposition'].includes(a.active.target.family)||typeof a.active.target.promptId!=='string'||!g||!g.targetContours(a.active.target)||hasSvgString(a.active.target))errors.push('Active prompt is not a safe, resumable target.');else clean.activePrompt=a;}else if(payload.activePrompt!==null)errors.push('Active prompt is present while marked excluded.');
    return errors.length?{ok:false,normalized:clean,errors,warnings:[]}:{ok:true,normalized:clean,errors:[],warnings:[]};
  }
  function encodeSelected(normalized,selected,currentRaw={},options={}){
    const out=Object.create(null),put=(key,value)=>{out[key]=JSON.stringify(value);},sections=selected||{telemetry:true,learning:true,preferences:true,drawing:true,activePrompt:true};
    if(sections.telemetry)for(const name of TELEMETRY_FIELDS)put(KEYS[name],normalized.telemetry[name]);
    if(sections.learning)put(KEYS.adaptive,normalized.adaptivePractice);
    if(sections.preferences){put(KEYS.preferences,normalized.preferences);out[KEYS.promptMode]=normalized.promptSelection.mode;out[KEYS.promptProfile]=normalized.promptSelection.profile;}
    if(sections.drawing){const d=normalized.drawing||{version:2,strokes:[]},size=256,n=d.strokes.length,count=n?Math.ceil(n/size):0;put(ROOT,{version:3,format:'chunked',strokeCount:n,chunkCount:count,chunkSize:size,tailCount:n?((n-1)%size)+1:0});for(let i=0;i<count;i++)put(chunkKey(i),{version:3,index:i,strokes:d.strokes.slice(i*size,(i+1)*size)});const m=root.ShapeRelationshipStats||safeRequire('./shape-relationship-stats');put(KEYS.relationshipCanvas,normalized.canvasRelationships?.registry||m.freshCanvas());}
    let session;if(sections.activePrompt&&sections.drawing&&normalized.activePrompt){session=JSON.parse(JSON.stringify(normalized.activePrompt));const target=session.active.target,g=root.PromptGeometry||safeRequire('./prompt-geometry'),contours=g.targetContours(target);target.reference=target.reference||{};target.reference.svg=g.svg(contours,{opacity:1});}else{let mode=normalized.promptSelection.mode,profile=normalized.promptSelection.profile,category=normalized.promptSelection.category;if(!sections.preferences){try{const old=JSON.parse(currentRaw[KEYS.promptSession]||'null');if(old){mode=old.mode||mode;profile=old.profile||profile;category=old.category||category;}}catch(_){}}session={version:3,mode,profile,category,state:'idle',generation:0,active:null,pendingTerminal:null};}
    if(!session.terminalSequence)session.terminalSequence=0;if(session.recentTerminalEventId===undefined)session.recentTerminalEventId=null;
    if(options.includePromptSession!==false)put(KEYS.promptSession,session);return out;
  }
  function chunkKey(i){return CHUNK_PREFIX+i;}
  function keys(options={}){return FIXED_KEYS.filter(k=>options.includeDrawing||k!==ROOT);}
  function validateRawValue(key,raw){const result=validateEntries({[key]:raw},{includeDrawing:key===ROOT||chunkIndex(key)!==null});return result.ok;}
  return{KEYS,FIXED_KEYS,ROOT,CHUNK_PREFIX,keys,chunkIndex,validateEntries,validateRawValue,safeSvg,validatePayload,encodeSelected,strictDrawing,validColor,TELEMETRY_FIELDS};
});
