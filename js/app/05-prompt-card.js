// --- Phase 9.1 Prompt Randomizer -----------------------------------------------

const recentPromptDescriptors = [];
let promptCardOpen = false;

function promptTelemetryContext() {
  const relation = shapeRelationshipStats.snapshot();
  const forms = formPracticeStats.snapshot();
  return {
    shapeCounts: shapeCountsStore.snapshot(),
    practice: practiceStats.snapshot(),
    direction: strokeDirectionStats.snapshot(),
    variation: shapeVariationStats.snapshot(),
    relationships: relation,
    completed3D: forms.total || 0,
    formCounts: forms.forms || {}
  };
}

function rememberPromptDescriptor(target) {
  const descriptor = window.PromptDiversity && typeof window.PromptDiversity.describe === 'function'
    ? window.PromptDiversity.describe(target)
    : null;
  if (!descriptor) return;
  recentPromptDescriptors.push(descriptor);
  while (recentPromptDescriptors.length > 16) recentPromptDescriptors.shift();
}

function compactPromptNoveltyDescriptor(target){
  const d=window.PromptDiversity?.describe?.(target);if(!d)return null;
  return{family:d.family||'',targetType:d.targetType||null,itemCount:d.itemCount||0,relation:d.relation||null,relationTopology:(d.relationTopology||[]).slice(0,3),formPair:(d.formPair||[]).slice(0,2),items:(d.items||[]).slice(0,3).map(x=>({type:x.type||'',size:Number.isFinite(x.size)?x.size:null,proportion:Number.isFinite(x.proportion)?x.proportion:null,rotation:Number.isFinite(x.rotation)?x.rotation:null,rotationPeriod:Number.isFinite(x.rotationPeriod)?x.rotationPeriod:null,formAxis:Number.isFinite(x.formAxis)?x.formAxis:null,scale:Number.isFinite(x.scale)?x.scale:null})),layoutVectors:(d.layoutVectors||[]).slice(0,3).map(x=>({angle:x.angle,dist:x.dist}))};
}

function featureKeyNovelty(descriptor,recent){
  const keys=new Set(descriptor?.featureKeys||[]);if(!keys.size||!recent?.length)return 1;
  let nearest=1;for(const prior of recent){const old=new Set(prior?.featureKeys||[]);if(!old.size)continue;let overlap=0;for(const key of keys)if(old.has(key))overlap++;const distance=1-overlap/Math.max(1,new Set([...keys,...old]).size);nearest=Math.min(nearest,distance);}return nearest;
}

const PATTERN_CHIPS=['scurve','spiral','figure8','parallel'];
function promptSeed() { if (window.crypto?.getRandomValues) { const value=new Uint32Array(1); window.crypto.getRandomValues(value); return value[0]>>>0; } return (Math.random()*0xffffffff)>>>0; }

function adaptivePromptCells(category, mode, profile, seed, displayScale, recentDescriptors=[]) {
  const candidates=[];
  const recentNovelty=recentDescriptors.map(x=>x?.noveltyDescriptor).filter(Boolean);
  const cell=(target,descriptor,factory=null)=>{const visual=target?.match||target?.items?.length?compactPromptNoveltyDescriptor(target):null;const novelty=visual&&recentNovelty.length?PromptDiversity.minRecentDistance(visual,recentNovelty):featureKeyNovelty(descriptor,recentDescriptors);candidates.push({target,descriptor,leafKey:descriptor.leafKey,factory,novelty});};
  const effectiveMode=(category==='line'||category==='angle'||category==='arch')?'2d':mode;
  const archOnly=category==='arch',archAllowed=archOnly||(category==='mixed'&&effectiveMode!=='3d');
  const lineAllowed=category==='line'||(category==='mixed'&&effectiveMode!=='3d');
  const angleAllowed=category==='angle'||(category==='mixed'&&effectiveMode!=='3d');
  const shapeAllowed=category==='shape'||category==='mixed'||mode==='3d'||archOnly;
  if(lineAllowed){
    for(let o=0;o<24;o++)for(let l=0;l<3;l++){
      const descriptor={category:'line',family:'direction',orientationBin:o,lengthBin:l,featureKeys:[`line|orientation|${o}`,`line|length|${l}`],jointKey:`joint|line|orientation=${o}|length=${l}`,leafKey:`line|orientation|${o}|length|${l}`};
      cell({category:'line',family:'direction'},descriptor,{kind:'line',orientationBin:o,lengthBin:l});
    }
  }
  if(angleAllowed){
    const sizeBins=profile==='simple'?[1,2]:[0,1,2];
    const ratioBins=[0,1,2];
    for(let o=0;o<24;o++)for(let a=0;a<10;a++)for(const r of ratioBins)for(const z of sizeBins){
      const descriptor={category:'angle',family:'corner',orientationBin:o,angleBin:a,ratioBin:r,sizeBin:z,featureKeys:[`angle|interior|${a}`,`angle|orientation|${o}`,`angle|ratio|${r}`,`angle|size|${z}`],jointKey:`joint|angle|interior=${a}|orientation=${o}|ratio=${r}`,leafKey:`angle|interior|${a}|orientation|${o}|ratio|${r}|size|${z}`};
      cell({category:'angle',family:'corner'},descriptor,{kind:'angle',orientationBin:o,angleBin:a,ratioBin:r,sizeBin:z});
    }
  }
  if(shapeAllowed&&!archOnly&&mode!=='3d'){
    const sizeValues=[56,78,112];
    const typeData={
      Triangle:{proportions:[{key:'equilateral',subtype:'equilateral',period:120},{key:'narrow-tall',subtype:'narrow-tall',period:360},{key:'broad-flat',subtype:'broad-flat',period:360}]},
      Square:{proportions:[{key:0,aspect:1.1,period:90},{key:1,aspect:1.45,period:180},{key:2,aspect:2.1,period:180},{key:3,aspect:2.8,period:180}]},
      Circle:{proportions:[{key:0,aspect:1.1,period:null},{key:1,aspect:1.4,period:180},{key:2,aspect:2.1,period:180},{key:3,aspect:2.8,period:180}]}
    };
    for(const type of ['Triangle','Square','Circle'])for(let z=0;z<3;z++)for(const proportion of typeData[type].proportions){
      if(type!=='Triangle'&&proportion.aspect>({simple:type==='Square'?1.8:1.7,varied:type==='Square'?2.8:2.3,full:type==='Square'?3.6:3.1}[profile]))continue;
      const rotationBins=proportion.period?proportion.period/15:1;
      for(let rb=0;rb<rotationBins;rb++){
        const featureKeys=[`shape|${type}|size|${z}`];
        if(type==='Triangle')featureKeys.push(`shape|Triangle|subtype|${proportion.key}`);else featureKeys.push(`shape|${type}|proportion|${proportion.key}`);
        if(proportion.period)featureKeys.push(`shape|${type}|rotation|${proportion.period}|${rb}`);
        const jointKey=`joint|shape|${type}|size=${z}${proportion.period?`|rotation=${proportion.period}:${rb}`:''}${type==='Triangle'?`|subtype=${proportion.key}`:`|proportion=${proportion.key}`}`;
        const descriptor={category:'shape',family:'primitive',type,sizeBin:z,proportionBin:proportion.key,rotationPeriod:proportion.period,rotationBin:proportion.period?rb:null,featureKeys,jointKey,leafKey:featureKeys.slice().sort().join('|')};
        const goal=sizeValues[z], rotationDeg=proportion.period?rb*15+7.5:0;
        const features={sizeCssPx:goal,aspectRatio:proportion.aspect,rotationDeg,subtype:proportion.subtype,rotationPeriod:proportion.period,rotationBin:rb};
        cell({category:'shape',family:'primitive',targetType:type},descriptor,{kind:'primitive',type,features});
      }
    }
  }
  if(archAllowed){
    // Arch cells: size (span) x rise bin x apex direction. The tallest rise is held back from Simple.
    const archRise=[.18,.35,.5,.78],archSpan=[56,78,112];
    for(let z=0;z<3;z++)for(let rb=0;rb<(profile==='simple'?3:4);rb++)for(let rot=0;rot<24;rot++){
      const featureKeys=[`shape|Arch|size|${z}`,`shape|Arch|proportion|${rb}`,`shape|Arch|rotation|360|${rot}`];
      const descriptor={category:'shape',family:'primitive',type:'Arch',sizeBin:z,proportionBin:rb,rotationPeriod:360,rotationBin:rot,featureKeys,jointKey:`joint|shape|Arch|size=${z}|rotation=360:${rot}|proportion=${rb}`,leafKey:featureKeys.slice().sort().join('|')};
      cell({category:'shape',family:'primitive',targetType:'Arch'},descriptor,{kind:'primitive',type:'Arch',features:{sizeCssPx:archSpan[z],riseRatio:archRise[rb],rotationDeg:rot*15+7.5}});
    }
  }
  if(shapeAllowed&&!archOnly){
    const rng=PromptGenerator.mulberry32((seed^0xA5A5A5A5)>>>0);
    const count=mode==='3d'?96:48;
    for(let i=0;i<count;i++){
      const s=(seed+Math.imul(i+1,0x9e3779b1))>>>0;
      const structure=PromptGenerator.chooseStructure({seed:s,mode,profile,category:'shape',telemetry:promptTelemetryContext()});
      const target=PromptGenerator.realizeStructure(structure,{seed:s,rootSeed:seed,mode:structure.mode,profile});
      const descriptor=PromptGeometry.descriptor(target,displayScale);
      if(descriptor)cell(target,descriptor,{kind:'realized',target});
    }
    void rng;
  }
  return candidates;
}

function materializeAdaptiveCells(candidates,seed,profile){
  const out=[];for(let index=0;index<candidates.length;index++){
    const cell=candidates[index],factory=cell.factory;if(factory?.kind!=='primitive'){out.push(cell);continue;}
    const type=factory.type,z=Number(cell.descriptor?.sizeBin)||0,targetSize=[56,78,112][z];let features=Object.assign({},factory.features||{});
    if(type==='Circle')features.sizeCssPx=targetSize/(Math.sqrt(Math.PI)/2*.999);
    else if(type==='Triangle')features.sizeCssPx=targetSize/({equilateral:.669,'narrow-tall':.47,'broad-flat':.53}[features.subtype]||.55);
    else features.sizeCssPx=targetSize;
    // Triangle target rotation describes its apex ray; local geometry starts
    // with that ray at -90 degrees, so account for the quarter turn here.
    features.rotationDeg=(Number(features.rotationDeg)||0)+(type==='Triangle'?90:0);
    const expected=new Set(cell.descriptor.featureKeys||[]);
    for(let attempt=0;attempt<16;attempt++){
      const realizationSeed=(seed^Math.imul(index+1,0x9e3779b1)^Math.imul(attempt+1,0x85ebca6b))>>>0;
      const target=PromptGenerator.realizeStructure({mode:'2d',family:'primitive',category:'shape',targetType:type,features},{seed:realizationSeed,rootSeed:realizationSeed,mode:'2d',profile});
      const descriptor=PromptGeometry.descriptor(target,1);
      if(descriptor&&descriptor.featureKeys.length===expected.size&&descriptor.featureKeys.every(key=>expected.has(key))){out.push({...cell,target,descriptor,leafKey:descriptor.leafKey,factory:{kind:'materialized',target}});break;}
    }
  }return out;
}

function generatePromptForCurrentMode() {
  normalizePromptChoice();
  const state=promptSession.state(),mode=state.mode,profile=state.profile,category=state.category||'mixed';
  const effectiveMode=(category==='line'||category==='angle'||category==='arch'||category==='pattern'||PATTERN_CHIPS.includes(category))?'2d':mode;
  const fallback=()=>{const fallbackSeed=promptSeed(),structure=PromptGenerator.chooseStructure({seed:fallbackSeed,mode:effectiveMode,profile,category,telemetry:promptTelemetryContext()});return PromptGenerator.realizeStructure(structure,{seed:fallbackSeed,rootSeed:fallbackSeed,mode:structure.mode,profile});};
  const patternPrompt=(cat='pattern')=>{const s=promptSeed(),structure=PromptGenerator.chooseStructure({seed:s,mode:'2d',profile,category:cat,telemetry:promptTelemetryContext()});return PromptGenerator.realizeStructure(structure,{seed:s,rootSeed:s,mode:'2d',profile});};
  if(category==='pattern'||PATTERN_CHIPS.includes(category))return patternPrompt(category);
  if(category==='mixed'&&effectiveMode!=='3d'&&(promptSeed()%100)<14)return patternPrompt();
  if(!adaptivePracticeStats||typeof AdaptiveSelector==='undefined'||typeof PromptGeometry==='undefined')return fallback();
  const preferences=practicePreferences?.snapshot(),traceExpected=!!(preferences?.trace.enabled&&preferences.trace.opacity>0),fit=traceExpected?TraceReference.fit(preferences.trace.widthCssPx,window.innerWidth,window.innerHeight):{displayScale:1};
  const seed=promptSeed(),model=adaptivePracticeStats.snapshot(),cells=materializeAdaptiveCells(adaptivePromptCells(category,effectiveMode,profile,seed,fit.displayScale,model.recentDescriptors),seed,profile);
  const selected=AdaptiveSelector.select({candidates:cells,model,assistance:traceExpected?'traced':'freehand',seed,category:category==='arch'?'shape':category,recent:model.recentDescriptors});
  if(!selected)return fallback();
  const selectedCell=cells.find(c=>c.leafKey===selected.reasonDetails.leafKey);
  let target;
  if(selectedCell?.factory?.kind==='realized'||selectedCell?.factory?.kind==='materialized')target=selectedCell.factory.target||selected.target;
  else if(selected.target.category==='line'){
    const chosen=selectedCell?.factory||{};
    const len=chosen.lengthBin===0?61:chosen.lengthBin===1?90:(profile==='simple'?110:profile==='varied'?118:129);
    target=PromptGenerator.realizeStructure({mode:'2d',family:'direction',category:'line',features:{orientationBin:chosen.orientationBin,lengthCssPx:len}},{seed,rootSeed:seed,mode:'2d',profile});
  } else if(selected.target.category==='angle'){
    const chosen=selectedCell?.factory||{};
    const targetSize=chosen.sizeBin===0?124:chosen.sizeBin===1?(profile==='simple'?147:145):(profile==='simple'?165:174);
    target=PromptGenerator.realizeStructure({mode:'2d',family:'corner',category:'angle',features:{orientationBin:chosen.orientationBin,angleBin:chosen.angleBin,ratioBin:chosen.ratioBin,overallScaleCssPx:targetSize}},{seed,rootSeed:seed,mode:'2d',profile});
  } else if(selected.target.family==='primitive'&&selected.target.targetType){
    const chosen=selectedCell?.factory||{};
    const feature=Object.assign({},chosen.features||{}),type=chosen.type||selected.target.targetType,z=selectedCell?.descriptor?.sizeBin??0;
    const targetSize=[56,78,112][z];
    if(type==='Circle')feature.sizeCssPx=targetSize/(Math.sqrt(Math.PI)/2*0.999);
    else if(type==='Triangle')feature.sizeCssPx=targetSize/({equilateral:.669,'narrow-tall':.47,'broad-flat':.53}[feature.subtype]||.55);
    else feature.sizeCssPx=targetSize;
    if(Number.isFinite(feature.aspectRatio))feature.aspectRatio=feature.aspectRatio;
    feature.rotationDeg=(Number.isFinite(feature.rotationDeg)?feature.rotationDeg:0)+(type==='Triangle'?90:0);
    target=PromptGenerator.realizeStructure({mode:'2d',family:'primitive',category:'shape',targetType:type,features:feature},{seed,rootSeed:seed,mode,profile});
  } else target=selected.target;
  if(!target)return null;
  if((category==='line'&&target.family!=='direction')||(category==='angle'&&target.family!=='corner')||(category==='arch'&&target.targetType!=='Arch'))return fallback();
  const actualCategory=target.category||selected.target.category||'shape',selectedFactoryKind=selectedCell?.factory?.kind,descriptorScale=['materialized','line','angle'].includes(selectedFactoryKind)?1:fit.displayScale,descriptor=PromptGeometry.descriptor(target,descriptorScale);
  const detail=Object.assign({},selected.reasonDetails,{category:actualCategory,leafKey:descriptor?.leafKey||selected.reasonDetails.leafKey,actualFeatureKeys:descriptor?.featureKeys||[]});
  const targetDisplayScale=traceExpected?TraceReference.fit(preferences.trace.widthCssPx,window.innerWidth,window.innerHeight,target).displayScale:fit.displayScale;
  target.configuredCategory=category;target.configuredMode=mode;target.learningDescriptor=descriptor;target.selection={learnerVersion:1,reasonCode:selected.reasonCode,reason:AdaptiveSelector.reasonText({reasonCode:selected.reasonCode,reasonDetails:detail}),reasonDetails:detail,targetedLeafKey:selected.reasonDetails.leafKey,seed,selectionMetadata:selected.selectionMetadata,displayScale:targetDisplayScale};
  if(traceExpected)target.referenceScale=targetDisplayScale;
  return target;
}

function setPromptCardOpen(open) {
  const snap = promptSession.snapshot();
  const sessionRunning = snap.state === 'active' || snap.state === 'completing';
  if (sessionRunning && !open) open = true;
  promptCardOpen = !!open;
  const card = document.getElementById('prompt-card');
  const button = document.getElementById('utility-randomizer');
  if (card) card.hidden = !promptCardOpen;
  if (button) {
    button.classList.toggle('is-selected', promptCardOpen);
    button.setAttribute('aria-pressed', promptCardOpen ? 'true' : 'false');
  }
  if (promptCardOpen) renderPromptCard();
  return promptCardOpen;
}

function promptTitleText(target) {
  if (!target) return 'Prompts';
  if (target.family === 'composition2d') return `${target.items?.length || 0} shapes`;
  if (target.family === 'formComposition') return '2 forms';
  if (target.targetType === 'TriangularPrism') return 'Triangular prism';
  if (target.targetType === 'StraightRun') return 'Line';
  if (target.targetType === 'Square') return 'Rectangle';
  if (target.targetType === 'SCurve') return 'S-curve';
  if (target.targetType === 'Figure8') return 'Figure-8';
  if (target.targetType === 'ParallelLines') return 'Parallel lines';
  return String(target.targetType || 'Prompt').replace(/\+/g, ' + ');
}

function renderPromptApproximation() {
  const el = document.getElementById('prompt-approximation');
  if (!el) return;
  const value = promptApproximationResult && promptApproximationResult.evidenceAvailable ? promptApproximationResult.percent : null;
  el.textContent = Number.isInteger(value) ? `${value}%` : '—';
}

function traceTransformChanged(a,b){if(!a||!b)return true;return Math.abs(a.displayScale-b.displayScale)>1e-6||Math.abs(a.screenAnchor?.x-b.screenAnchor?.x)>0.5||Math.abs(a.screenAnchor?.y-b.screenAnchor?.y)>0.5;}

function traceGuideShowing(){const layer=document.getElementById('trace-reference-layer');return !!(layer&&!layer.hidden&&layer.firstChild);}

function renderTraceReference(snapshot=promptSession.snapshot()){
  const layer=document.getElementById('trace-reference-layer'),prefs=practicePreferences?.snapshot();
  if(!layer||!prefs||typeof TraceReference==='undefined')return null;
  layer.classList.toggle('trace-in-front',!!prefs.trace.inFront);
  if(snapshot.state==='completing'&&promptCompletionAck&&traceGuideShowing()){layer.classList.add('trace-fade-out');return null;}
  const active=snapshot.state==='active'?snapshot.active:null;
  if(!active){layer.classList.remove('trace-fade-out','trace-fade-in-start');layer.hidden=true;layer.replaceChildren();return null;}
  const visible=!!(prefs.trace.enabled&&prefs.trace.opacity>0),fit=visible?TraceReference.fit(prefs.trace.widthCssPx,window.innerWidth,window.innerHeight,active?.target):null;
  let targetChanged=false;
  if(visible){targetChanged=traceTransformChanged(active.effectiveTransform,fit);const contextChanged=active.assessmentMode!=='fixed-screen'||targetChanged;const alreadyRebased=targetChanged&&!!active.effectiveTransform&&promptRawCandidates.length?interruptActivePromptAttempt(true):false;if(contextChanged)promptSession.setAssessmentContext({visibleTrace:true,effectiveTransform:{displayScale:fit.displayScale,screenAnchor:fit.screenAnchor,actualWidthCssPx:fit.actualWidthCssPx,preferredWidthCssPx:fit.preferredWidthCssPx},targetChanged:targetChanged&&!!active.effectiveTransform&&!alreadyRebased});}
  else if(active.assessmentMode==='fixed-screen')promptSession.setAssessmentContext({visibleTrace:false,effectiveTransform:active.effectiveTransform});
  const fadeIn=layer.classList.contains('trace-fade-out');
  if(fadeIn){layer.classList.add('trace-fade-in-start');layer.classList.remove('trace-fade-out');}
  const result=TraceReference.render(layer,active.target,prefs.trace,{width:window.innerWidth,height:window.innerHeight});
  if(fadeIn&&result!==null){void layer.offsetWidth;layer.classList.remove('trace-fade-in-start');}
  else layer.classList.remove('trace-fade-out','trace-fade-in-start');
  return result;
}

function interruptActivePromptAttempt(targetChanged=false){
  const snap=promptSession.snapshot();if(snap.state!=='active'||!snap.active)return false;
  const hasInk=promptRawCandidates.length>0||promptFormStrokes.length>0||!!(isDrawing&&currentStroke&&currentStroke.coords.length>2);
  promptSession.recordInterruptedAttempt(hasInk);
  if(hasInk)promptSession.beginAttempt(recognitionStrokeId,targetChanged);
  clearPromptCandidateEvidence();
  return hasInk;
}

function syncTracePreferenceControls(trace=practicePreferences?.snapshot().trace){
  if(!trace)return;
  for(const input of document.querySelectorAll?.('[data-trace-setting="opacity"]')||[]){input.value=String(trace.opacity);input.disabled=!!isDrawing;const output=input.parentElement?.querySelector?.('output');if(output)output.textContent=`${Math.round(trace.opacity*100)}%`;}
  for(const input of document.querySelectorAll?.('[data-trace-setting="widthCssPx"]')||[]){input.value=String(trace.widthCssPx);input.disabled=!!isDrawing;const output=input.parentElement?.querySelector?.('output');if(output)output.textContent=`${trace.widthCssPx} px`;}
}

function changeTracePreferences(patch){
  if(!practicePreferences||isDrawing||dataOperationInProgress)return false;
  const before=practicePreferences.snapshot().trace,wasVisible=before.enabled&&before.opacity>0;
  if(!practicePreferences.setTrace(patch))return false;
  const after=practicePreferences.snapshot().trace,isVisible=after.enabled&&after.opacity>0,snap=promptSession.snapshot();
  if(snap.state==='active'&&snap.active){
    const modeChanged=wasVisible!==isVisible,widthChanged=before.widthCssPx!==after.widthCssPx;
    const nextTransform=isVisible?TraceReference.fit(after.widthCssPx,window.innerWidth,window.innerHeight,snap.active.target):snap.active.effectiveTransform;
    const geometryChanged=widthChanged||(isVisible&&traceTransformChanged(snap.active.effectiveTransform,nextTransform));
    if(modeChanged||geometryChanged){const interrupted=interruptActivePromptAttempt(geometryChanged);promptSession.setAssessmentContext({visibleTrace:isVisible,effectiveTransform:nextTransform?{displayScale:nextTransform.displayScale,screenAnchor:nextTransform.screenAnchor,actualWidthCssPx:nextTransform.actualWidthCssPx,preferredWidthCssPx:nextTransform.preferredWidthCssPx}:snap.active.effectiveTransform,targetChanged:geometryChanged&&!interrupted});}
  }
  renderPromptCard();
  syncTracePreferenceControls(after);
  return true;
}

let tracePreferenceFrame=null;
let pendingTracePreferencePatch=null;
function queueTracePreferenceChange(patch){pendingTracePreferencePatch=Object.assign(pendingTracePreferencePatch||{},patch);if(tracePreferenceFrame!==null)return;tracePreferenceFrame=requestAnimationFrame(()=>{tracePreferenceFrame=null;const next=pendingTracePreferencePatch;pendingTracePreferencePatch=null;if(next)changeTracePreferences(next);});}
function drainPendingTracePreferenceChange(){
  if(tracePreferenceFrame!==null){cancelAnimationFrame(tracePreferenceFrame);tracePreferenceFrame=null;}
  const patch=pendingTracePreferencePatch;pendingTracePreferencePatch=null;
  if(!patch)return true;
  if(isDrawing||dataOperationInProgress){pendingTracePreferencePatch=Object.assign(pendingTracePreferencePatch||{},patch);return false;}
  return changeTracePreferences(patch);
}

function promptCategoryCounts(tally){return{line:tally.line,shape:tally.shape.triangle+tally.shape.rectangle+tally.shape.circle,form:tally.form,angle:tally.angle,arch:tally.shape.arch,scurve:tally.pattern.scurve,spiral:tally.pattern.spiral,figure8:tally.pattern.figure8,parallel:tally.pattern.parallel,mixed:tally.total};}
// Legacy saved combinations that the single chip row cannot show map onto a chip.
function normalizePromptChoice(){const s=promptSession.state();if(s.category==='shape'&&s.mode==='mixed')promptSession.setMode('2d');else if(s.category==='mixed'&&s.mode!=='mixed')promptSession.setMode('mixed');}
function promptTallyRows(tally){return[['Line',tally.line],['Corner',tally.angle],['Triangle',tally.shape.triangle],['Rectangle',tally.shape.rectangle],['Circle',tally.shape.circle],['Arch',tally.shape.arch],['S-curve',tally.pattern.scurve],['Spiral',tally.pattern.spiral],['Figure-8',tally.pattern.figure8],['Parallel lines',tally.pattern.parallel],['Relationship',tally.relationship],['Composition',tally.composition],['3D form',tally.form],['Total',tally.total]];}
function renderPromptCard() {
  const card = document.getElementById('prompt-card');
  if (!card) return;
  const snap = promptSession.snapshot();
  const idle = document.getElementById('prompt-idle');
  const active = document.getElementById('prompt-active');
  const close = document.getElementById('prompt-close');
  const title = document.getElementById('prompt-title');
  const reference = document.getElementById('prompt-reference');
  const categorySelector = document.getElementById('prompt-category-selector');
  const acknowledging = snap.state === 'completing' && !!promptCompletionAck;
  if (idle) idle.hidden = snap.state !== 'idle';
  if (active) active.hidden = !(snap.state === 'active' || acknowledging);
  card.classList.toggle('has-active-prompt', !!active && !active.hidden);
  if (close) close.hidden = snap.state !== 'idle';
  const displayTarget = snap.active?.target || promptCompletionAck?.target || null;
  if (title) title.textContent = promptTitleText(displayTarget);
  if ((snap.state === 'active' || acknowledging) && displayTarget) {
    if (reference) {
      reference.innerHTML = displayTarget.reference?.svg || '';
      const svg=reference.querySelector?.('svg.prompt-reference-svg');
      if(svg&&typeof TraceReference?.targetViewBox==='function')svg.setAttribute('viewBox',TraceReference.targetViewBox(displayTarget));
    }
  } else {
    if (reference) reference.textContent = '';
  }
  if(categorySelector)for(const chip of ['line','angle','arch','scurve','spiral','figure8','parallel','shape','form','mixed']){const button=document.getElementById(`prompt-category-${chip}`);if(!button)continue;const pressed=chip==='shape'?snap.category==='shape'&&snap.mode!=='3d':chip==='form'?snap.category==='shape'&&snap.mode==='3d':snap.category===chip;button.setAttribute('aria-pressed',pressed?'true':'false');}
  const tally=PromptStats.completedTally(promptStats.snapshot()),counts=promptCategoryCounts(tally);
  for(const category of Object.keys(counts)){const count=document.getElementById('prompt-count-'+category);if(count)count.textContent=String(counts[category]);}
  const tallyList=document.getElementById('prompt-tally');
  if(tallyList){tallyList.textContent='';for(const [label,value] of promptTallyRows(tally)){const row=document.createElement('div');row.className='prompt-tally-row';const name=document.createElement('span');name.textContent=label;const number=document.createElement('strong');number.textContent=String(value);row.appendChild(name);row.appendChild(number);tallyList.appendChild(row);}}
  const frame = document.querySelector('.prompt-reference-frame');
  if (frame) {
    if (acknowledging) {
      frame.classList.remove('is-entering-start');
      frame.classList.add('is-leaving');
    } else if (snap.state === 'active' && frame.classList.contains('is-leaving')) {
      frame.classList.add('is-entering-start');
      frame.classList.remove('is-leaving');
      void frame.offsetWidth;
      frame.classList.remove('is-entering-start');
    } else {
      frame.classList.remove('is-leaving', 'is-entering-start');
    }
  }
  for (const id of ['prompt-skip']) { const b = document.getElementById(id); if (b) b.disabled = acknowledging; }
  const prefs=practicePreferences?.snapshot();
  const traceButton=document.getElementById('prompt-trace-toggle');
  if(traceButton){traceButton.setAttribute('aria-pressed',prefs?.trace.enabled?'true':'false');traceButton.disabled=!!isDrawing;}
  renderTraceReference(snap);
  renderPromptApproximation();
}

