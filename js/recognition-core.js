(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.RecognitionCore=api;})(typeof self!=='undefined'?self:this,function(){
  'use strict';
  const cloneStroke=s=>({id:s.id,startTime:s.startTime,endTime:s.endTime,scale:s.scale,scaleMin:s.scaleMin,scaleMax:s.scaleMax,bbox:s.bbox?{...s.bbox}:null,coords:Array.from(s.coords||[])});
  const coordPairs=s=>Math.floor((s.coords?.length||0)/2);
  function create(options={}){
    const classifySingle=options.classifySingle||(()=>null),classifyClusters=options.classifyClusters||(()=>[]),ttlMs=Number.isFinite(options.ttlMs)?options.ttlMs:30000,maxStrokes=Number.isSafeInteger(options.maxStrokes)?options.maxStrokes:128,maxPairs=Number.isSafeInteger(options.maxPairs)?options.maxPairs:12288;
    let pending=[],latest=new Map(),epoch=0,context=null,consumed=new Set(),consumedOrder=[];
    function pairCount(){return pending.reduce((n,s)=>n+coordPairs(s),0);}
    function rememberConsumed(id){const key=String(id);if(consumed.has(key))return;consumed.add(key);consumedOrder.push(key);while(consumedOrder.length>maxStrokes){consumed.delete(consumedOrder.shift());}}
    function removeIds(ids){const set=new Set(ids.map(String));pending=pending.filter(s=>!set.has(String(s.id)));for(const id of set)latest.delete(id);}
    const bounds=s=>{const b=s&&s.bbox;if(!b)return null;return{minX:b.minX??b.x0??0,minY:b.minY??b.y0??0,maxX:b.maxX??b.x1??0,maxY:b.maxY??b.y1??0};};
    const diagonal=b=>b?Math.hypot(b.maxX-b.minX,b.maxY-b.minY):0;
    function distance(a,b){const x=bounds(a),y=bounds(b);if(!x||!y)return Infinity;return Math.hypot(Math.max(0,x.minX-y.maxX,y.minX-x.maxX),Math.max(0,x.minY-y.maxY,y.minY-x.maxY));}
    function adjacent(a,b){return distance(a,b)<=Math.max(4,.06*Math.min(diagonal(bounds(a)),diagonal(bounds(b))));}
    function connectedComponent(seed,includeSeed=true){const found=new Set(),queue=[];if(includeSeed&&seed)queue.push(seed);while(queue.length){const current=queue.pop(),key=String(current.id);if(found.has(key))continue;found.add(key);for(const candidate of pending)if(!found.has(String(candidate.id))&&adjacent(current,candidate))queue.push(candidate);}return pending.filter(s=>found.has(String(s.id)));}
    function expire(nowMs=Date.now()) {const old=[];for(const component of components()){const newest=Math.max(...component.map(s=>latest.has(String(s.id))?latest.get(String(s.id)):Number(s.endTime)||0));if(nowMs-newest>ttlMs)old.push(...component.map(s=>String(s.id)));}removeIds(old);return old;}
    function components(){const remaining=new Set(pending.map(s=>String(s.id))),out=[];while(remaining.size){const id=remaining.values().next().value,seed=pending.find(s=>String(s.id)===id),component=connectedComponent(seed);for(const s of component)remaining.delete(String(s.id));out.push(component);}return out;}
    function refreshNearby(stroke,nowMs){const connected=new Set();for(const s of pending)if(adjacent(stroke,s))for(const member of connectedComponent(s))connected.add(String(member.id));for(const id of connected)latest.set(id,nowMs);}
    function addStroke(source,nowMs=Date.now()){
      if(!source||source.id==null||consumed.has(String(source.id)))return{fastPath:false,added:false,results:[]};
      expire(nowMs);const stroke=cloneStroke(source);if(pending.some(s=>String(s.id)===String(stroke.id)))return{fastPath:false,added:false,results:[]};
      let result=null;try{result=classifySingle(stroke,context);}catch(_){result=null;}
      if(result&&result.name){rememberConsumed(stroke.id);return{fastPath:true,added:false,results:[Object.assign({},result,{sourceStrokeIds:[stroke.id],epoch})]};}
      refreshNearby(stroke,nowMs);pending.push(stroke);latest.set(String(stroke.id),nowMs);
      while(pending.length>maxStrokes||pairCount()>maxPairs){const oldest=pending[0],component=oldest?connectedComponent(oldest):[];removeIds(component.map(s=>String(s.id)));}
      return{fastPath:false,added:true,results:[]};
    }
    function analyze(nowMs=Date.now()){
      expire(nowMs);if(!pending.length)return{epoch,results:[],pendingIds:[]};
      const snapshot=pending.map(cloneStroke),scale=snapshot.reduce((m,s)=>Math.max(m,Number(s.scale)||1),1);let raw=[];try{raw=classifyClusters(snapshot,{context,scale,epoch})||[];}catch(_){raw=[];}
      const reserved=new Set(),accepted=[];
      for(const item of raw){const ids=Array.isArray(item.sourceStrokeIds)?item.sourceStrokeIds.map(String):[];if(!ids.length||ids.some(id=>reserved.has(id)||!pending.some(s=>String(s.id)===id)))continue;for(const id of ids)reserved.add(id);const originals=ids.map(id=>pending.find(s=>String(s.id)===id).id);accepted.push(Object.assign({},item,{sourceStrokeIds:originals,epoch}));}
      if(reserved.size){removeIds(Array.from(reserved));for(const id of reserved)rememberConsumed(id);}
      return{epoch,results:accepted,pendingIds:pending.map(s=>s.id)};
    }
    function clear(){pending=[];latest.clear();consumed.clear();consumedOrder=[];epoch++;}
    function setContext(next){if(JSON.stringify(context)!==JSON.stringify(next)){context=next==null?null:JSON.parse(JSON.stringify(next));pending=[];latest.clear();consumed.clear();consumedOrder=[];epoch++;}}
    function snapshotPendingIds(){return pending.map(s=>s.id);}
    function snapshotPending(){return pending.map(cloneStroke);}
    function removePendingIds(ids){const present=new Set(pending.map(s=>String(s.id)));const accepted=(ids||[]).map(String).filter(id=>present.has(id));removeIds(accepted);for(const id of accepted)rememberConsumed(id);return accepted;}
    function restorePending(strokes,nowMs=Date.now()){pending=[];latest.clear();for(const s of strokes||[]){if(s&&s.id!=null&&coordPairs(s)<=maxPairs){pending.push(cloneStroke(s));latest.set(String(s.id),nowMs);}}while(pending.length>maxStrokes||pairCount()>maxPairs){const oldest=pending[0],component=oldest?connectedComponent(oldest):[];removeIds(component.map(s=>String(s.id)));} }
    function state(){return{epoch,pendingStrokes:pending.length,pendingPairs:pairCount(),consumedCount:consumed.size};}
    return{addStroke,analyze,expire,clear,setContext,snapshotPendingIds,snapshotPending,removePendingIds,restorePending,state};
  }
  return{create,DEFAULT_TTL_MS:30000,MAX_PENDING_STROKES:128,MAX_PENDING_PAIRS:12288};
});
