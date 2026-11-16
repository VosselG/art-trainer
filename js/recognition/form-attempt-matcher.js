(function(root,factory){
  let fd=root&&root.FormDetector;
  let geometry=root&&root.PromptGeometry;
  if(typeof module==='object'&&module.exports){try{fd=fd||require('./form-detector');geometry=geometry||require('./prompt-geometry');}catch(_){}}
  const api=factory(fd,geometry);
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.FormAttemptMatcher=api;
})(typeof self!=='undefined'?self:this,function(FormDetector,PromptGeometry){'use strict';
  const MAX_PROMPT_STROKES=96;
  const SINGLE_LIMITS=Object.freeze({Box:28,TriangularPrism:26,Pyramid:24,Cylinder:16,Cone:14,Sphere:10});
  const COMPOSITION_LIMIT=36;
  const MAX_SINGLE_CANDIDATES=36;
  const MAX_COMPOSITION_CANDIDATES=40;

  function points(stroke){
    const raw=stroke&&stroke.coords!=null?stroke.coords:stroke;
    const a=Array.from(raw||[]),out=[];
    for(let i=0;i+1<a.length;i+=2){const x=Number(a[i]),y=Number(a[i+1]);if(Number.isFinite(x)&&Number.isFinite(y))out.push({x,y});}
    return out;
  }
  function boundsOfStroke(stroke){
    if(stroke&&stroke.bounds&&Number.isFinite(stroke.bounds.minX))return stroke.bounds;
    const p=points(stroke);if(!p.length)return{minX:0,minY:0,maxX:0,maxY:0,width:0,height:0,diagonal:0,centerX:0,centerY:0};
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    for(const q of p){minX=Math.min(minX,q.x);minY=Math.min(minY,q.y);maxX=Math.max(maxX,q.x);maxY=Math.max(maxY,q.y);}
    const width=maxX-minX,height=maxY-minY;
    return{minX,minY,maxX,maxY,width,height,diagonal:Math.hypot(width,height),centerX:(minX+maxX)/2,centerY:(minY+maxY)/2};
  }
  function unionBounds(strokes){
    if(!strokes.length)return null;let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    for(const s of strokes){const b=boundsOfStroke(s);minX=Math.min(minX,b.minX);minY=Math.min(minY,b.minY);maxX=Math.max(maxX,b.maxX);maxY=Math.max(maxY,b.maxY);}
    const width=maxX-minX,height=maxY-minY;return{minX,minY,maxX,maxY,width,height,diagonal:Math.hypot(width,height),centerX:(minX+maxX)/2,centerY:(minY+maxY)/2};
  }
  function targetBounds(target){const contours=PromptGeometry?.targetContours(target);return contours?.length?PromptGeometry.bounds(contours):null;}
  function placementScore(actual,expected){
    if(!actual||!expected)return{available:false,accepted:true,quality:1,error:0,tolerance:Infinity};
    const width=expected.width??(expected.maxX-expected.minX),height=expected.height??(expected.maxY-expected.minY),centerX=expected.centerX??(expected.minX+expected.maxX)/2,centerY=expected.centerY??(expected.minY+expected.maxY)/2;
    const error=Math.hypot(actual.centerX-centerX,actual.centerY-centerY),diagonal=Math.max(1,Math.hypot(width,height)),tolerance=Math.max(4,.12*diagonal);
    return{available:true,accepted:error<=tolerance,quality:1-.25*Math.min(1,error/Math.max(1,tolerance))**2,error,tolerance};
  }
  function boxGap(a,b){const dx=Math.max(0,a.minX-b.maxX,b.minX-a.maxX),dy=Math.max(0,a.minY-b.maxY,b.minY-a.maxY);return Math.hypot(dx,dy);}
  function connected(a,b){
    const ba=boundsOfStroke(a),bb=boundsOfStroke(b),scale=Math.max(8,Math.min(Math.max(ba.diagonal,8),Math.max(bb.diagonal,8)));
    const threshold=Math.min(42,Math.max(10,scale*.34));
    return boxGap(ba,bb)<=threshold;
  }
  function keyOf(strokes){return strokes.map(s=>String(s.id)).sort().join(',');}
  function candidate(strokes,source){return{strokes,source,key:keyOf(strokes),ids:strokes.map(s=>s.id),bounds:unionBounds(strokes)};}
  function temporalGapStarts(strokes){
    const starts=[];
    for(let i=1;i<strokes.length;i++){
      const a=Number(strokes[i-1]&&strokes[i-1].endedAtMs),b=Number(strokes[i]&&strokes[i].endedAtMs);
      if(Number.isFinite(a)&&Number.isFinite(b)&&b-a>=1400)starts.push(i);
    }
    return starts;
  }
  function spatialComponents(strokes){
    const n=strokes.length,seen=new Array(n).fill(false),out=[];
    for(let i=0;i<n;i++)if(!seen[i]){const stack=[i],idx=[];seen[i]=true;while(stack.length){const at=stack.pop();idx.push(at);for(let j=0;j<n;j++)if(!seen[j]&&connected(strokes[at],strokes[j])){seen[j]=true;stack.push(j);}}out.push(idx.sort((a,b)=>a-b).map(k=>strokes[k]));}
    return out;
  }
  function addUnique(out,seen,strokes,source,maxCount){
    if(!strokes||!strokes.length)return;const k=keyOf(strokes);if(!k||seen.has(k))return;seen.add(k);out.push(candidate(strokes,source));
    if(out.length>maxCount)out.length=maxCount;
  }
  function buildCandidates(strokes,options={}){
    const all=(Array.isArray(strokes)?strokes:[]).slice(-MAX_PROMPT_STROKES);if(!all.length)return[];
    const composition=!!options.composition,form=options.form||'',limit=Math.min(all.length,composition?COMPOSITION_LIMIT:(SINGLE_LIMITS[form]||26)),maxCandidates=composition?MAX_COMPOSITION_CANDIDATES:MAX_SINGLE_CANDIDATES;
    const out=[],seen=new Set(),start=Math.max(0,all.length-limit),recent=all.slice(start);
    // Every bounded suffix is valuable: it can isolate a complete retry even when
    // the new attempt overlaps the old one spatially.
    const minLen=composition?2:1;
    for(let len=minLen;len<=recent.length&&out.length<maxCandidates;len++)addUnique(out,seen,recent.slice(recent.length-len),`suffix:${len}`,maxCandidates);
    // Long pauses are hints only, never hard boundaries.
    for(const s of temporalGapStarts(recent).reverse()){
      addUnique(out,seen,recent.slice(s),`gap:${s}`,maxCandidates);if(out.length>=maxCandidates)break;
    }
    // Spatial components let a later attempt elsewhere be isolated without any
    // timing assumption. Include newest components first, then older components.
    const comps=spatialComponents(all).sort((a,b)=>{
      const ai=all.indexOf(a[a.length-1]),bi=all.indexOf(b[b.length-1]);return bi-ai;
    });
    for(const comp of comps){
      const clipped=comp.length>limit?comp.slice(-limit):comp;
      addUnique(out,seen,clipped,'spatial',maxCandidates);if(out.length>=maxCandidates)break;
    }
    // Always include the bounded recent scene as a final fallback.
    addUnique(out,seen,recent,'recent',maxCandidates);
    return out.slice(0,maxCandidates);
  }
  function scoreSingle(target,candidates,fixedScreen=false){
    const form=target.targetType||target.match&&target.match.form,template=target.match&&target.match.template||target.reference&&target.reference.template;
    let best=null,bestAccepted=null;
    for(const c of candidates){
      const r=FormDetector.analyzeSingle(form,template,c.strokes),placement=fixedScreen?placementScore(c.bounds,targetBounds(target)):{available:false,accepted:true,quality:1,error:0,tolerance:Infinity},similarity=Math.round((Number(r&&r.similarity)||0)*placement.quality),entry={candidate:c,result:r,placement,similarity,accepted:!!r?.accepted&&placement.accepted};
      if(!best||entry.similarity>best.similarity)best=entry;
      if(entry.accepted&&(!bestAccepted||entry.similarity>bestAccepted.similarity))bestAccepted=entry;
    }
    const display=bestAccepted||best||null,completion=bestAccepted||null;
    const base=display&&display.result?Object.assign({},display.result):{accepted:false,similarity:0,form};
    base.form=form;base.accepted=!!(display&&display.accepted);base.similarity=display?Math.round(display.similarity):0;
    base.approximation=display?{similarity:Math.round(display.similarity),strokeIds:display.candidate.ids.slice(),source:display.candidate.source,result:display.result,placement:display.placement}:null;
    base.completion=completion?{similarity:Math.round(completion.similarity),strokeIds:completion.candidate.ids.slice(),source:completion.candidate.source,result:completion.result}:null;
    base.candidateCount=candidates.length;base.groups=display?[display.candidate.ids.slice()]:[];
    if(completion&&completion.result&&completion.result.actual)base.actual=completion.result.actual;
    return base;
  }
  function expectedStrokeCount(item){
    const t=item&&item.match&&item.match.template||item&&item.template||{};
    if(Array.isArray(t.edges))return t.edges.length;
    if(t.form==='Cylinder')return 4;if(t.form==='Cone')return 3;if(t.form==='Sphere')return 2;
    return 8;
  }
  function idsDisjoint(a,b){const s=new Set(a.ids);for(const id of b.ids)if(s.has(id))return false;return true;}
  function candidateSequenceRange(c,all){
    let min=Infinity,max=-Infinity;
    for(const st of c.strokes){let q=Number(st&&st.sequence);if(!Number.isFinite(q))q=all.indexOf(st);min=Math.min(min,q);max=Math.max(max,q);}
    return Number.isFinite(min)?{min,max}:{min:0,max:0};
  }
  function targetLayoutScore(target,a,b){
    const ba=a.bounds||unionBounds(a.strokes),bb=b.bounds||unionBounds(b.strokes);if(!ba||!bb)return 0;
    const dx=bb.centerX-ba.centerX,dy=bb.centerY-ba.centerY,actualAngle=Math.atan2(dy,dx)*180/Math.PI;
    const la=target.layout||{},tdx=Number(la.dx)||1,tdy=Number(la.dy)||0,targetAngle=Math.atan2(tdy,tdx)*180/Math.PI;
    const angleErr=Math.abs(((actualAngle-targetAngle+540)%360)-180),angleScore=Math.max(0,1-angleErr/65);
    const items=target.items||[],ta=items[0]&&items[0].match&&items[0].match.template||{},tb=items[1]&&items[1].match&&items[1].match.template||{};
    const targetSep=Math.hypot(tdx,tdy)/Math.max(1,((Number(ta.hullSize)||80)+(Number(tb.hullSize)||80))/2);
    const actualSep=Math.hypot(dx,dy)/Math.max(1,(ba.diagonal+bb.diagonal)/2);
    const sepScore=Math.exp(-Math.abs(Math.log(Math.max(.05,actualSep)/Math.max(.05,targetSep)))/.85);
    return .68*angleScore+.32*sepScore;
  }
  function temporalCoherence(a,b,all){
    const ra=candidateSequenceRange(a,all),rb=candidateSequenceRange(b,all),min=Math.min(ra.min,rb.min),max=Math.max(ra.max,rb.max),count=new Set(a.ids.concat(b.ids)).size,span=Math.max(1,max-min+1),density=count/span;
    return Math.max(0,Math.min(1,density/.62));
  }
  function topSingleCandidates(item,all,fixedScreen=false){
    const form=item.form||item.targetType,template=item.match&&item.match.template||item.template,cands=buildCandidates(all,{form}),scored=[];
    for(const c of cands){const r=FormDetector.analyzeSingle(form,template,c.strokes),placement=fixedScreen?placementScore(c.bounds,targetBounds({family:'form',targetType:form,match:{template}})):{available:false,accepted:true,quality:1,error:0,tolerance:Infinity},similarity=Math.round((Number(r&&r.similarity)||0)*placement.quality);if(similarity>=8)scored.push({candidate:c,result:r,placement,similarity,accepted:!!r?.accepted&&placement.accepted});}
    scored.sort((a,b)=>b.similarity-a.similarity);
    return scored.slice(0,10);
  }
  function fallbackSceneCandidates(target,all){
    const expected=(target.items||[]).reduce((n,it)=>n+expectedStrokeCount(it),0),recent=all.slice(-COMPOSITION_LIMIT),out=[],seen=new Set();
    const lengths=new Set([expected-2,expected-1,expected,expected+1,expected+2,Math.ceil(expected*1.25),Math.ceil(expected*1.5),recent.length]);
    for(const len0 of lengths){const len=Math.max(2,Math.min(recent.length,Number(len0)||0));if(!len)continue;addUnique(out,seen,recent.slice(recent.length-len),`scene:${len}`,10);}
    for(const s of temporalGapStarts(recent).reverse()){addUnique(out,seen,recent.slice(s),'scene-gap',10);if(out.length>=10)break;}
    return out.slice(0,10);
  }
  function scoreComposition(target,candidates,allStrokes,fixedScreen=false){
    const items=target.items||[];if(items.length!==2)return{form:'formComposition',accepted:false,similarity:0,items:[],candidateCount:0};
    const all=(Array.isArray(allStrokes)?allStrokes:[]).slice(-MAX_PROMPT_STROKES),left=topSingleCandidates(items[0],all,fixedScreen),right=topSingleCandidates(items[1],all,fixedScreen);
    let best=null,bestAccepted=null,evaluated=0;
    for(const a of left)for(const b of right){
      if(!idsDisjoint(a.candidate,b.candidate))continue;evaluated++;
      const layout=targetLayoutScore(target,a.candidate,b.candidate),coherence=temporalCoherence(a.candidate,b.candidate,all),sim=Math.round(.35*a.similarity+.35*b.similarity+30*layout*coherence),accepted=!!(a.accepted&&b.accepted&&layout>=.38&&coherence>=.45),entry={similarity:sim,accepted,items:[a.result,b.result],groups:[a.candidate.ids.slice(),b.candidate.ids.slice()],layoutScore:layout,coherence,strokeIds:a.candidate.ids.concat(b.candidate.ids)};
      if(!best||entry.similarity>best.similarity)best=entry;if(entry.accepted&&(!bestAccepted||entry.similarity>bestAccepted.similarity))bestAccepted=entry;
    }
    // Detector-safe fallback for touching/overlapping forms. Crucially, partition
    // only a small plausible recent scene, never the whole prompt history.
    for(const scene of fallbackSceneCandidates(target,all)){
      const r=FormDetector.analyze(target,scene.strokes);evaluated++;let placement={accepted:true,quality:1,items:[]};
      if(fixedScreen){const byId=new Map(scene.strokes.map(st=>[String(st.id),st]));placement.items=items.map((item,index)=>{const ids=r.groups?.[index]||[],chosen=ids.map(id=>byId.get(String(id))).filter(Boolean),actual=unionBounds(chosen),expected=targetBounds({family:'form',targetType:item.form||item.targetType,match:{template:item.match?.template}});return placementScore(actual,expected);});placement.accepted=placement.items.length===items.length&&placement.items.every(p=>p.available&&p.accepted);placement.quality=placement.items.length?placement.items.reduce((n,p)=>n*p.quality,1):0;}
      const similarity=Math.round((Number(r.similarity)||0)*placement.quality),entry={similarity,accepted:!!r.accepted&&placement.accepted,items:r.items||[],groups:r.groups||[],layoutScore:r.layoutScore,coherence:1,strokeIds:scene.ids.slice(),placement,raw:r};
      if(!best||entry.similarity>best.similarity)best=entry;if(entry.accepted&&(!bestAccepted||entry.similarity>bestAccepted.similarity))bestAccepted=entry;
    }
    const display=best,completion=bestAccepted,chosen=completion||display;
    const base=chosen&&chosen.raw?Object.assign({},chosen.raw):{form:'formComposition',accepted:false,similarity:0,items:[]};
    base.form='formComposition';base.accepted=!!completion;base.similarity=chosen?Math.round(chosen.similarity):0;base.candidateCount=evaluated;
    base.approximation=display?{similarity:Math.round(display.similarity),strokeIds:display.strokeIds.slice(),source:display.raw?'scene-fallback':'pair-assignment'}:null;
    base.completion=completion?{similarity:Math.round(completion.similarity),strokeIds:completion.strokeIds.slice(),source:completion.raw?'scene-fallback':'pair-assignment'}:null;
    if(completion){base.items=completion.items||[];base.groups=completion.groups||[];base.layoutScore=completion.layoutScore;}
    else if(display){base.items=display.items||[];base.groups=display.groups||[];base.layoutScore=display.layoutScore;}
    return base;
  }
  function retainBest(previous,current){
    if(!current)return previous||null;if(!previous)return current;
    return Number(current.similarity||0)>=Number(previous.similarity||0)?current:previous;
  }
  function analyze(target,strokes,options={}){
    if(!FormDetector||!target)return{accepted:false,similarity:0,candidateCount:0};
    const fixedScreen=options.assessmentMode==='fixed-screen';
    if(target.family==='form')return scoreSingle(target,buildCandidates(strokes,{form:target.targetType||target.match&&target.match.form}),fixedScreen);
    if(target.family==='formComposition')return scoreComposition(target,buildCandidates(strokes,{composition:true}),strokes,fixedScreen);
    return{accepted:false,similarity:0,candidateCount:0,reason:'not-form'};
  }
  return{MAX_PROMPT_STROKES,SINGLE_LIMITS,COMPOSITION_LIMIT,boundsOfStroke,unionBounds,targetBounds,placementScore,boxGap,connected,spatialComponents,buildCandidates,retainBest,analyze};
});
