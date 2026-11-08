(function (root, factory) {
  const dep = (typeof module === 'object' && module.exports)
    ? require('./shape-relationship-analysis.js')
    : root.ShapeRelationshipAnalysis;
  const api = factory(dep);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ShapeRelationshipStats = api;
})(typeof self !== 'undefined' ? self : this, function (Analysis) {
  'use strict';

  const STORAGE_KEY = 'art-trainer-shape-relationship-stats';
  const CANVAS_STORAGE_KEY = 'art-trainer-shape-relationship-canvas';
  const STORAGE_VERSION = 1;
  const DEFAULT_DEBOUNCE_MS = 1500;
  const SHAPES = Object.freeze(['Triangle','Square','Circle']);
  const RELATIONS = Object.freeze(['contains','overlaps','touches','nearby']);
  const CELL_SIZE = 1024;
  const MAX_INDEX_CELLS = 256;

  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function isPlainObject(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function intNonNegative(v) { return Number.isInteger(v) && v >= 0; }
  function pairKey(a,b) { return [a,b].sort().join('|'); }
  function freshStats() {
    return { version:STORAGE_VERSION,totalRelationships:0,relationTotals:{contains:0,overlaps:0,touches:0,nearby:0},pairTotals:{},pairRelations:{},containmentDirections:{} };
  }
  function freshCanvas() { return { version:STORAGE_VERSION,nextInstanceId:1,instances:[],edges:[] }; }

  function validCounterMap(source) {
    if(!isPlainObject(source)) return null; const out={};
    for(const [k,v] of Object.entries(source)){ if(!intNonNegative(v)) return null; if(v>0) out[String(k)]=v; }
    return out;
  }
  function normalizeStats(source) {
    if(!isPlainObject(source)||source.version!==STORAGE_VERSION||!intNonNegative(source.totalRelationships)||!isPlainObject(source.relationTotals)) return null;
    const relationTotals={}; for(const r of RELATIONS){ const v=source.relationTotals[r]; if(!intNonNegative(v)) return null; relationTotals[r]=v; }
    const pairTotals=validCounterMap(source.pairTotals||{}), containmentDirections=validCounterMap(source.containmentDirections||{});
    if(pairTotals===null||containmentDirections===null||!isPlainObject(source.pairRelations)) return null;
    const validPairs=new Set();for(let i=0;i<SHAPES.length;i++)for(let j=i;j<SHAPES.length;j++)validPairs.add(pairKey(SHAPES[i],SHAPES[j]));
    for(const pair of Object.keys(pairTotals))if(!validPairs.has(pair))return null;
    const pairRelations={};
    for(const [pair,data] of Object.entries(source.pairRelations)){
      if(!validPairs.has(pair)||!isPlainObject(data)) return null; const row={};
      for(const r of RELATIONS){ const v=data[r]===undefined?0:data[r]; if(!intNonNegative(v)) return null; row[r]=v; }
      if(Object.values(row).reduce((a,b)=>a+b,0)!==(pairTotals[pair]||0))return null;
      pairRelations[pair]=row;
    }
    for(const pair of Object.keys(pairTotals))if(!pairRelations[pair])return null;
    const relationSum=Object.values(relationTotals).reduce((a,b)=>a+b,0);
    const pairSum=Object.values(pairTotals).reduce((a,b)=>a+b,0);
    const containmentSum=Object.values(containmentDirections).reduce((a,b)=>a+b,0);
    if(relationSum!==source.totalRelationships||pairSum!==source.totalRelationships||containmentSum!==relationTotals.contains)return null;
    for(const key of Object.keys(containmentDirections)){
      const parts=String(key).split('>');if(parts.length!==2||!SHAPES.includes(parts[0])||!SHAPES.includes(parts[1]))return null;
    }
    return {version:STORAGE_VERSION,totalRelationships:source.totalRelationships,relationTotals,pairTotals,pairRelations,containmentDirections};
  }
  function normalizeGeometry(g) {
    const validated=Analysis&&Analysis.validateGeometry?Analysis.validateGeometry(g):null; if(!validated) return null;
    const poly=[]; for(const p of validated.polygon) poly.push(p.x,p.y);
    return {centroidWorld:{x:validated.centroid.x,y:validated.centroid.y},bboxWorld:{...validated.bbox},areaWorld:validated.area,diagonalWorld:validated.diagonal,polygonWorld:poly,sourceStrokeIds:Array.isArray(g&&g.sourceStrokeIds)?g.sourceStrokeIds.filter(Number.isFinite).slice(0,16):[]};
  }
  function normalizeCanvas(source) {
    if(!isPlainObject(source)||source.version!==STORAGE_VERSION||!Number.isInteger(source.nextInstanceId)||source.nextInstanceId<1||!Array.isArray(source.instances)||!Array.isArray(source.edges)) return null;
    const instances=[]; const ids=new Set(), shapeById=new Map(); let maxId=0;
    for(const item of source.instances){ if(!isPlainObject(item)||!Number.isInteger(item.id)||item.id<1||!SHAPES.includes(item.shape)||ids.has(item.id)) return null; const geometry=normalizeGeometry(item.geometry); if(!geometry) return null; ids.add(item.id);shapeById.set(item.id,item.shape);maxId=Math.max(maxId,item.id);instances.push({id:item.id,shape:item.shape,geometry}); }
    if(source.nextInstanceId<=maxId)return null;
    const edges=[]; const seen=new Set();
    for(const e of source.edges){
      if(!isPlainObject(e)||!Number.isInteger(e.a)||!Number.isInteger(e.b)||e.a===e.b||!ids.has(e.a)||!ids.has(e.b)||!RELATIONS.includes(e.relation)||typeof e.pair!=='string') return null;
      const lo=Math.min(e.a,e.b),hi=Math.max(e.a,e.b),key=`${lo}|${hi}`; if(seen.has(key)) return null; seen.add(key);
      if(e.pair!==pairKey(shapeById.get(lo),shapeById.get(hi)))return null;
      let container=null;
      if(e.relation==='contains'){
        if(!Number.isInteger(e.container)||(e.container!==lo&&e.container!==hi))return null;
        container=e.container;
      }else if(e.container!==null&&e.container!==undefined)return null;
      edges.push({a:lo,b:hi,pair:e.pair,relation:e.relation,container});
    }
    return {version:STORAGE_VERSION,nextInstanceId:source.nextInstanceId,instances,edges};
  }

  function create(storage, options={}) {
    if(!storage||typeof storage.getItem!=='function'||typeof storage.setItem!=='function') throw new Error('ShapeRelationshipStats requires storage.');
    const debounceMs=Number.isFinite(options.debounceMs)&&options.debounceMs>=0?options.debounceMs:DEFAULT_DEBOUNCE_MS;
    const schedule=typeof options.setTimeout==='function'?options.setTimeout:(typeof setTimeout==='function'?setTimeout:null);
    const cancel=typeof options.clearTimeout==='function'?options.clearTimeout:(typeof clearTimeout==='function'?clearTimeout:null);
    const onError=typeof options.onError==='function'?options.onError:null;
    let stats=freshStats(), canvas=freshCanvas(), loaded=false, dirtyStats=false, dirtyCanvas=false, blockedStats=false, blockedCanvas=false, lastError=null, timer=null;
    let grid=new Map(), largeIds=new Set(), byId=new Map();

    function cancelFlush(){ if(timer!==null&&cancel) cancel(timer); timer=null; }
    function cellRange(b){ return {x0:Math.floor(b.minX/CELL_SIZE),x1:Math.floor(b.maxX/CELL_SIZE),y0:Math.floor(b.minY/CELL_SIZE),y1:Math.floor(b.maxY/CELL_SIZE)}; }
    function insertGrid(instance){ const b=instance.geometry.bboxWorld,r=cellRange(b),cells=(r.x1-r.x0+1)*(r.y1-r.y0+1); if(cells>MAX_INDEX_CELLS){largeIds.add(instance.id);return;} for(let x=r.x0;x<=r.x1;x++)for(let y=r.y0;y<=r.y1;y++){const k=`${x},${y}`;if(!grid.has(k))grid.set(k,new Set());grid.get(k).add(instance.id);} }
    function rebuildGrid(){ grid=new Map();largeIds=new Set();byId=new Map();for(const item of canvas.instances){byId.set(item.id,item);insertGrid(item);} }
    function candidateIds(geometry){ const d=Math.max(1,Number(geometry.diagonalWorld)||1),pad=d*(Analysis.THRESHOLDS?.nearbyGapRatio||0.35);const b=geometry.bboxWorld,r=cellRange({minX:b.minX-pad,minY:b.minY-pad,maxX:b.maxX+pad,maxY:b.maxY+pad});const out=new Set(largeIds);let cells=0;for(let x=r.x0;x<=r.x1;x++)for(let y=r.y0;y<=r.y1;y++){if(++cells>1024){for(const i of canvas.instances)out.add(i.id);return out;}const set=grid.get(`${x},${y}`);if(set)for(const id of set)out.add(id);}return out; }

    function loadKey(key, normalizer, fresh, blockedSetter){
      let raw; try{raw=storage.getItem(key);}catch(error){blockedSetter(true);lastError=error;return {ok:false,value:fresh(),error};}
      if(typeof raw!=='string'||raw.length===0)return {ok:true,value:fresh(),error:null};
      let parsed;try{parsed=JSON.parse(raw);}catch(error){blockedSetter(true);lastError=error;return {ok:false,value:fresh(),error};}
      const value=normalizer(parsed);if(!value){const error=new Error(`Invalid ${key} format.`);blockedSetter(true);lastError=error;return {ok:false,value:fresh(),error};}
      return {ok:true,value,error:null};
    }
    function load(){ cancelFlush();dirtyStats=false;dirtyCanvas=false;blockedStats=false;blockedCanvas=false;lastError=null;
      const a=loadKey(STORAGE_KEY,normalizeStats,freshStats,v=>blockedStats=v); stats=a.value;
      const b=loadKey(CANVAS_STORAGE_KEY,normalizeCanvas,freshCanvas,v=>blockedCanvas=v); canvas=b.value;
      loaded=true;rebuildGrid();return {ok:a.ok&&b.ok,statsOk:a.ok,canvasOk:b.ok,blocked:blockedStats||blockedCanvas,error:a.error||b.error,stats:clone(stats),canvas:clone(canvas)};
    }
    function scheduleFlush(){ if(!loaded||timer!==null||!schedule||(!dirtyStats&&!dirtyCanvas))return false;timer=schedule(()=>{timer=null;flush();},debounceMs);return true; }
    function writeOne(key,value,blocked){ if(blocked)return false;try{storage.setItem(key,JSON.stringify(value));return true;}catch(error){lastError=error;if(onError)onError(error);return false;} }
    function flush(){cancelFlush();let ok=true;if(dirtyStats){if(writeOne(STORAGE_KEY,stats,blockedStats))dirtyStats=false;else{blockedStats=true;ok=false;}}if(dirtyCanvas){if(writeOne(CANVAS_STORAGE_KEY,canvas,blockedCanvas))dirtyCanvas=false;else{blockedCanvas=true;ok=false;}}return ok;}
    function increment(map,key){map[key]=(map[key]||0)+1;}

    function recordRecognizedShape(shape, rawGeometry){
      if(!loaded||!SHAPES.includes(shape))return {ok:false,events:[],error:new Error('Invalid relationship shape.')};
      const geometry=normalizeGeometry(rawGeometry);if(!geometry)return {ok:false,events:[],error:new Error('Invalid relationship geometry.')};
      const id=canvas.nextInstanceId++, item={id,shape,geometry}, events=[];
      for(const otherId of candidateIds(geometry)){
        const other=byId.get(otherId);if(!other)continue;
        const classified=Analysis.classifyPair(other.geometry,geometry);if(!classified)continue;
        const pair=pairKey(other.shape,shape);let containerId=null,containmentDirection=null;
        if(classified.relation==='contains'){
          containerId=classified.container==='a'?other.id:id;
          const containerShape=classified.container==='a'?other.shape:shape;
          const containedShape=classified.container==='a'?shape:other.shape;
          containmentDirection=`${containerShape}>${containedShape}`;
        }
        canvas.edges.push({a:Math.min(other.id,id),b:Math.max(other.id,id),pair,relation:classified.relation,container:containerId});
        stats.totalRelationships+=1;stats.relationTotals[classified.relation]+=1;increment(stats.pairTotals,pair);
        if(!stats.pairRelations[pair])stats.pairRelations[pair]={contains:0,overlaps:0,touches:0,nearby:0};stats.pairRelations[pair][classified.relation]+=1;
        if(containmentDirection)increment(stats.containmentDirections,containmentDirection);
        events.push({pair,relation:classified.relation,containmentDirection,a:other.id,b:id,aId:other.id,bId:id,aShape:other.shape,bShape:shape,container:containerId,containerType:classified.relation==='contains'?(classified.container==='a'?other.shape:shape):null,containedType:classified.relation==='contains'?(classified.container==='a'?shape:other.shape):null});
      }
      canvas.instances.push(item);byId.set(item.id,item);insertGrid(item);dirtyCanvas=true;if(events.length)dirtyStats=true;scheduleFlush();return {ok:true,instanceId:id,events};
    }
    function clearCanvas(){ cancelFlush();canvas=freshCanvas();rebuildGrid();dirtyCanvas=true;try{storage.setItem(CANVAS_STORAGE_KEY,JSON.stringify(canvas));dirtyCanvas=false;blockedCanvas=false;return{ok:true};}catch(error){blockedCanvas=true;lastError=error;if(onError)onError(error);return{ok:false,error};} }
    function resetAll(){ if(!loaded)return{ok:false,error:new Error('ShapeRelationshipStats is not loaded.')};cancelFlush();stats=freshStats();canvas=freshCanvas();rebuildGrid();dirtyStats=dirtyCanvas=true;let firstError=null;try{storage.setItem(STORAGE_KEY,JSON.stringify(stats));dirtyStats=false;blockedStats=false;}catch(error){blockedStats=true;firstError=error;}try{storage.setItem(CANVAS_STORAGE_KEY,JSON.stringify(canvas));dirtyCanvas=false;blockedCanvas=false;}catch(error){blockedCanvas=true;firstError=firstError||error;}lastError=firstError;if(firstError&&onError)onError(firstError);return firstError?{ok:false,error:firstError}:{ok:true}; }
    function connectedGroups(){ const ids=canvas.instances.map(i=>i.id),adj=new Map(ids.map(id=>[id,new Set()]));for(const e of canvas.edges){adj.get(e.a)?.add(e.b);adj.get(e.b)?.add(e.a);}const seen=new Set(),groups=[];for(const id of ids){if(seen.has(id)||!(adj.get(id)?.size))continue;const stack=[id],members=[],edgeKeys=new Set();seen.add(id);while(stack.length){const cur=stack.pop();members.push(cur);for(const n of adj.get(cur)||[]){edgeKeys.add(`${Math.min(cur,n)}|${Math.max(cur,n)}`);if(!seen.has(n)){seen.add(n);stack.push(n);}}}const composition={Triangle:0,Square:0,Circle:0};for(const mid of members){const it=byId.get(mid);if(it)composition[it.shape]++;}groups.push({members,composition,relationshipCount:edgeKeys.size});}return groups.sort((a,b)=>b.relationshipCount-a.relationshipCount); }
    function snapshot(){return clone(stats);}function canvasSnapshot(){return clone(canvas);}function state(){return{loaded,dirtyStats,dirtyCanvas,blockedStats,blockedCanvas,lastError,flushScheduled:timer!==null};}
    return {load,recordRecognizedShape,clearCanvas,resetAll,flush,scheduleFlush,snapshot,canvasSnapshot,connectedGroups,state};
  }

  return {STORAGE_KEY,CANVAS_STORAGE_KEY,STORAGE_VERSION,DEFAULT_DEBOUNCE_MS,SHAPES,RELATIONS,pairKey,freshStats,freshCanvas,normalizeStats,normalizeCanvas,create};
});
