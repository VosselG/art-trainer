(function(root,factory){let codecs=root.TelemetryCodecs;if(typeof module==='object'&&module.exports){try{codecs=codecs||require('./telemetry-codecs');}catch(_){}}const api=factory(codecs);if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.DataBackup=api;})(typeof self!=='undefined'?self:this,function(TelemetryCodecs){
  'use strict';
  const FORMAT='art-trainer-backup',VERSION=1,MAX_BYTES=64*1024*1024;
  const stable=value=>{
    if(Array.isArray(value))return`[${value.map(stable).join(',')}]`;
    if(value&&typeof value==='object')return`{${Object.keys(value).sort().map(k=>`${JSON.stringify(k)}:${stable(value[k])}`).join(',')}}`;
    return JSON.stringify(typeof value==='number'&&Object.is(value,-0)?0:value);
  };
  function bytesOf(text){if(typeof TextEncoder!=='undefined')return new TextEncoder().encode(text);const encoded=unescape(encodeURIComponent(text)),out=new Uint8Array(encoded.length);for(let i=0;i<encoded.length;i++)out[i]=encoded.charCodeAt(i);return out;}
  function sha256(text){
    const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
    const H=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19],bytes=bytesOf(text),bitLen=bytes.length*8,total=Math.ceil((bytes.length+9)/64)*64,msg=new Uint8Array(total);msg.set(bytes);msg[bytes.length]=0x80;const view=new DataView(msg.buffer);view.setUint32(total-8,Math.floor(bitLen/0x100000000));view.setUint32(total-4,bitLen>>>0);
    const w=new Uint32Array(64),rotr=(x,n)=>(x>>>n)|(x<<(32-n));
    for(let offset=0;offset<total;offset+=64){for(let i=0;i<16;i++)w[i]=view.getUint32(offset+i*4);for(let i=16;i<64;i++){const a=w[i-15],b=w[i-2],s0=rotr(a,7)^rotr(a,18)^(a>>>3),s1=rotr(b,17)^rotr(b,19)^(b>>>10);w[i]=(w[i-16]+s0+w[i-7]+s1)>>>0;}
      let[a,b,c,d,e,f,g,h]=H;for(let i=0;i<64;i++){const S1=rotr(e,6)^rotr(e,11)^rotr(e,25),ch=(e&f)^(~e&g),t1=(h+S1+ch+K[i]+w[i])>>>0,S0=rotr(a,2)^rotr(a,13)^rotr(a,22),maj=(a&b)^(a&c)^(b&c),t2=(S0+maj)>>>0;h=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;}H[0]=(H[0]+a)>>>0;H[1]=(H[1]+b)>>>0;H[2]=(H[2]+c)>>>0;H[3]=(H[3]+d)>>>0;H[4]=(H[4]+e)>>>0;H[5]=(H[5]+f)>>>0;H[6]=(H[6]+g)>>>0;H[7]=(H[7]+h)>>>0;}
    return H.map(x=>x.toString(16).padStart(8,'0')).join('');
  }
  async function digest(value,cryptoObject){const canonical=stable(value),c=cryptoObject||(typeof crypto!=='undefined'?crypto:null);if(c?.subtle&&typeof TextEncoder!=='undefined'){try{const result=await c.subtle.digest('SHA-256',new TextEncoder().encode(canonical));return Array.from(new Uint8Array(result),x=>x.toString(16).padStart(2,'0')).join('');}catch(_){}}return sha256(canonical);}
  const clone=x=>JSON.parse(JSON.stringify(x));
  function removeSvg(value){if(Array.isArray(value))return value.map(removeSvg);if(!value||typeof value!=='object')return value;const out={};for(const[k,v]of Object.entries(value))if(k!=='svg')out[k]=removeSvg(v);return out;}
  function exportId(){const n=Math.floor(Math.random()*0xffffffffff);return n.toString(16).padStart(10,'0');}
  function timezone(){try{return Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';}catch(_){return'UTC';}}
  function normalizeLiveDrawing(strokes){const m=typeof StrokeStore!=='undefined'?StrokeStore:require('./stroke-store');const out=[];for(const source of strokes||[]){const b=m.computeVisualBounds(source.coords,source.width);if(!b)throw new Error('A drawing stroke could not be normalized.');const one=m.serializeStroke({...source,minX:b[0],minY:b[1],maxX:b[2],maxY:b[3]});if(!one)throw new Error('A drawing stroke could not be normalized.');out.push(one);}return{version:2,strokes:out};}
  async function createSnapshot(input={}){
    const now=Number.isFinite(input.now)?input.now:Date.now(),full=input.includeDrawing===true;
    const stores=input.stores||{},preferences=clone(input.preferences||{}),session=clone(input.session||{version:3,mode:'mixed',profile:'varied',category:'mixed',state:'idle',active:null,generation:0});
    if(session.pendingTerminal)throw new Error('A prompt outcome is awaiting durable recovery. Resolve it before creating an ordinary backup; use Export recovery data to preserve current values.');
    const hasActive=full&&session.state==='active'&&session.active?.target;
    const activePrompt=hasActive?{...session,active:{...session.active,target:removeSvg(session.active.target)},state:'active',pendingTerminal:null}:null;
    const drawing=full?normalizeLiveDrawing(input.strokes||[]):null;
    const payload={telemetry:{shapeCounts:stores.shapeCounts,practice:stores.practice,direction:stores.direction,variation:stores.variation,history:stores.history,relationships:stores.relationships,prompts:stores.prompts,forms:stores.forms},adaptivePractice:input.adaptivePractice,preferences,promptSelection:{category:session.category||'mixed',mode:session.mode||'mixed',profile:session.profile||'varied'},drawing,canvasRelationships:null,activePrompt};
    const included={telemetry:true,learning:true,preferences:true,drawing:full,activePrompt:!!activePrompt,canvasRelationships:full};
    if(full){const rel=stores.relationshipCanvas;payload.canvasRelationships={drawingDigest:await digest(drawing,input.crypto),registry:clone(rel||{version:1,nextInstanceId:1,instances:[],edges:[]})};}
    let checked=TelemetryCodecs.validatePayload(payload,included);
    if(!checked.ok&&included.activePrompt&&checked.errors.length&&checked.errors.every(message=>message==='Active prompt is not a safe, resumable target.')){
      // Active-session resumption is optional. A malformed or unsupported
      // target must not prevent a coherent telemetry-and-drawing backup.
      payload.activePrompt=null;included.activePrompt=false;checked=TelemetryCodecs.validatePayload(payload,included);
    }
    if(!checked.ok)throw new Error(checked.errors.join(' '));
    const id=exportId(),env={format:FORMAT,backupVersion:VERSION,exportId:id,createdAtMs:now,createdAtIso:new Date(now).toISOString(),timezone:input.timezone||timezone(),app:{name:'Art Trainer',schemaRelease:'adaptive-practice-v1'},included,payload:checked.normalized};
    env.integrity={algorithm:'SHA-256',payloadDigest:await digest(env.payload,input.crypto)};
    return env;
  }
  function makePreview(env,normalized){
    const t=normalized.telemetry||{},l=normalized.adaptivePractice,inc=env.included;
    let strokeCount=0;if(normalized.drawing)strokeCount=normalized.drawing.strokes.length;
    return{createdAtIso:env.createdAtIso,timezone:env.timezone,backupVersion:env.backupVersion,included:clone(env.included),shapeCounts:t.shapeCounts,promptTotals:t.prompts?{shown:t.prompts.shown,completed:t.prompts.completed,skipped:t.prompts.skipped,stopped:t.prompts.stopped}:null,learning:l?{qualityObservationCount:l.qualityObservationCount,freehand:l.totals.observationsByAssistance.freehand,traced:l.totals.observationsByAssistance.traced}:null,drawingStrokeCount:inc.drawing?strokeCount:null,tracePreferences:normalized.preferences?.trace||null,activePromptCanResume:!!normalized.activePrompt};
  }
  async function validate(parsed,options={}){
    const errors=[],warnings=[];
    if(!parsed||typeof parsed!=='object'||parsed.format!==FORMAT||parsed.backupVersion!==VERSION||typeof parsed.exportId!=='string'||!/[a-z0-9]{6,16}/i.test(parsed.exportId)||!Number.isFinite(parsed.createdAtMs)||parsed.createdAtMs<0||new Date(parsed.createdAtMs).toISOString()!==parsed.createdAtIso||typeof parsed.timezone!=='string'||parsed.timezone.length>128||!parsed.app||parsed.app.name!=='Art Trainer'||parsed.app.schemaRelease!=='adaptive-practice-v1'||!parsed.included||!parsed.integrity||parsed.integrity.algorithm!=='SHA-256'||!/^[a-f0-9]{64}$/.test(parsed.integrity.payloadDigest||''))return{ok:false,errors:['Unsupported or malformed Art Trainer backup envelope.'],warnings:[]};
    if(options.fileSize>MAX_BYTES)return{ok:false,errors:['Backup is larger than the 64 MiB import limit.'],warnings:[]};
    const actual=await digest(parsed.payload,options.crypto);if(actual!==parsed.integrity.payloadDigest)return{ok:false,errors:['Backup integrity check failed. The file may be damaged or modified.'],warnings:[]};
    const result=TelemetryCodecs.validatePayload(parsed.payload,parsed.included);if(!result.ok)errors.push(...result.errors);
    if(parsed.included.canvasRelationships&&parsed.included.drawing&&result.normalized.drawing){const actualDrawing=await digest(result.normalized.drawing,options.crypto);if(parsed.payload.canvasRelationships?.drawingDigest!==actualDrawing){result.normalized.canvasRelationships=null;warnings.push('Current-canvas relationships were not bound to this drawing and cannot be restored.');}}
    const validSections={telemetry:!!result.normalized.telemetry&&TelemetryCodecs.TELEMETRY_FIELDS.every(k=>!!result.normalized.telemetry[k]),learning:!!result.normalized.adaptivePractice,preferences:!!result.normalized.preferences&&!!result.normalized.promptSelection,drawing:!!result.normalized.drawing,canvasRelationships:!!result.normalized.canvasRelationships,activePrompt:!!result.normalized.activePrompt};
    const normalized={...clone(parsed),payload:result.normalized,validSections};
    if(parsed.included.drawing&&!validSections.drawing)warnings.push('Drawing data is unavailable; telemetry can still be selected if valid.');
    if(parsed.included.activePrompt&&!validSections.activePrompt)warnings.push('The active prompt cannot be resumed from this file.');
    return{ok:true,normalized,errors,warnings,preview:makePreview(parsed,result.normalized)};
  }
  async function parse(text,options={}){if(typeof text!=='string'||text.length===0||bytesOf(text).length>MAX_BYTES)throw new Error('Backup file is empty or exceeds the 64 MiB limit.');let value;try{value=JSON.parse(text);}catch(_){throw new Error('Backup file is not valid JSON.');}const result=await validate(value,{...options,fileSize:options.fileSize??bytesOf(text).length});if(!result.ok)throw new Error(result.errors.join(' '));return result;}
  async function exportText(snapshot,options={}){const env=snapshot&&snapshot.format===FORMAT?snapshot:await createSnapshot(snapshot);const text=JSON.stringify(env,null,2);if(bytesOf(text).length>MAX_BYTES)throw new Error('Backup exceeds the 64 MiB download limit; export without the drawing.');return text;}
  async function exportRecovery(storage,options={}){
    const status=storage?.state?.()||{},keys=storage?.keys?.()||[],persistedRaw=Object.create(null),diagnostics=(options.diagnostics||[]).map(d=>({domain:String(d.domain||'storage').slice(0,80),key:String(d.key||'').slice(0,180),code:String(d.code||'error').slice(0,80),message:String(d.message||'').slice(0,512)}));
    if(status.readAvailable)for(const key of keys)if(TelemetryCodecs.FIXED_KEYS.includes(key)||TelemetryCodecs.chunkIndex(key)!==null||key==='art-trainer-import-journal')try{persistedRaw[key]=typeof storage.getDurableItem==='function'?storage.getDurableItem(key):storage.getItem(key);}catch(_){diagnostics.push({domain:'storage',key,code:'read-failed',message:'This allowlisted key could not be read.'});}
    const now=Number.isFinite(options.now)?options.now:Date.now(),id=exportId();return{format:'art-trainer-recovery',recoveryVersion:1,exportId:id,createdAtMs:now,createdAtIso:new Date(now).toISOString(),timezone:options.timezone||timezone(),storageStatus:!status.readAvailable?'unreadable':!status.writeAvailable?'read-only':status.status==='recovery-blocked'?'recovery-blocked':'readable',persistedRaw,liveSnapshots:options.liveSnapshots||{},diagnostics};
  }
  async function exportRecoveryText(storage,options={}){const text=JSON.stringify(await exportRecovery(storage,options),null,2);if(text.length>MAX_BYTES)throw new Error('Recovery export exceeds the 64 MiB limit.');return text;}
  function filename(kind='backup',date=Date.now(),id=exportId()){const stamp=new Date(date).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');return`art-trainer-${kind}-${stamp}-${String(id).replace(/[^a-z0-9]/gi,'').slice(0,16)}.json`;}
  return{FORMAT,VERSION,MAX_BYTES,sha256,digest,createSnapshot,validate,parse,exportText,exportRecovery,exportRecoveryText,filename};
});
