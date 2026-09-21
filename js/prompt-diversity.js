(function(root,factory){const api=factory(root&&root.PromptMatcher);if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.PromptDiversity=api;})(typeof self!=='undefined'?self:this,function(PromptMatcher){'use strict';
  const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
  function normAngle(a,p=360){a%=p;if(a<0)a+=p;return a;}
  function angleDist(a,b,p=360){const d=Math.abs(normAngle(a,p)-normAngle(b,p));return Math.min(d,p-d)/(p/2);}
  function logDist(a,b,spread=Math.log(2.5)){if(!(Number.isFinite(a)&&a>0&&Number.isFinite(b)&&b>0))return 0;return clamp(Math.abs(Math.log(a/b))/spread);}
  function quant(v,step){return Math.round((Number(v)||0)/step)*step;}
  function itemGeomDescriptor(item){
    const m=item&&item.match||{};
    const type=item&&item.targetType||item&&item.form||'';
    const rotation=m.rotation&&m.rotation.defined?normAngle(m.rotation.degrees,m.rotation.periodDegrees||360):null;
    return {
      type,
      size:Number(m.sizeCssPx)||Number(m.hullSize)||0,
      proportion:Number.isFinite(m.aspectRatio)?m.aspectRatio:Number.isFinite(m.triangleSideRatio)?m.triangleSideRatio:Number.isFinite(m.legRatio)?m.legRatio:Number.isFinite(m.dimensionRatios&&m.dimensionRatios[0])?m.dimensionRatios[0]:Number.isFinite(m.proportion)?m.proportion:null,
      rotation,
      rotationPeriod:m.rotation&&m.rotation.periodDegrees||180,
      formAxis:Number.isFinite(m.template&&m.template.axisDeg)?normAngle(m.template.axisDeg,180):Number.isFinite(m.template&&m.template.extrusionAxisDeg)?normAngle(m.template.extrusionAxisDeg,180):null,
      scale:Number.isFinite(m.template&&m.template.hullSize)?m.template.hullSize:Number.isFinite(m.hullSize)?m.hullSize:null
    };
  }
  function relativeCenters(items){
    const pts=(items||[]).map(i=>i&&i.referenceCenter||i&&i.match&&i.match.referenceCenter).filter(Boolean);
    if(!pts.length)return [];
    const cx=pts.reduce((s,p)=>s+p.x,0)/pts.length, cy=pts.reduce((s,p)=>s+p.y,0)/pts.length;
    const r=Math.sqrt(pts.reduce((s,p)=>s+(p.x-cx)*(p.x-cx)+(p.y-cy)*(p.y-cy),0)/pts.length)||1;
    return pts.map(p=>({x:(p.x-cx)/r,y:(p.y-cy)/r}));
  }
  function canonicalizeLayout(target){
    const items=((target&&target.items)||[]).map((it,idx)=>({
      key:`${it.targetType||it.form||''}|${idx}`,
      sortKey:`${it.targetType||it.form||''}|${Number(it.match&&it.match.sizeCssPx||it.match&&it.match.template&&it.match.template.hullSize||0).toFixed(2)}`,
      geom:itemGeomDescriptor(it),
      center:it.referenceCenter||it.match&&it.match.referenceCenter||null
    }));
    if(items.length<=1)return {geometry:items.map(x=>x.geom), centers:items.map(x=>x.center)};
    const duplicateTyped=items.every(x=>x.geom.type===items[0].geom.type);
    if(duplicateTyped){
      items.sort((a,b)=> (a.center&&b.center? a.center.x-b.center.x || a.center.y-b.center.y : 0));
    }
    return {geometry:items.map(x=>x.geom), centers:items.map(x=>x.center)};
  }
  function describe(target){
    if(!target)return null;
    const family=target.family||'';
    const itemSource=target.items&&target.items.length?target.items:(target.family==='primitive'||target.family==='corner'||target.family==='direction'||target.family==='form'?[{targetType:target.targetType,match:target.match,referenceCenter:target.match&&target.match.referenceCenter||{x:110,y:90}}]:[]);
    const canon=canonicalizeLayout({items:itemSource});
    const items=canon.geometry;
    const centers=canon.centers;
    const layoutVectors=[];
    for(let i=0;i<centers.length;i++)for(let j=i+1;j<centers.length;j++){
      const a=centers[i],b=centers[j]; if(!(a&&b)) continue;
      const dx=b.x-a.x, dy=b.y-a.y; layoutVectors.push({angle:normAngle(Math.atan2(dy,dx)*180/Math.PI,360), dist:Math.hypot(dx,dy)});
    }
    layoutVectors.sort((a,b)=>a.angle-b.angle || a.dist-b.dist);
    return {
      family,
      profile:target.profile||null,
      targetType:target.targetType||null,
      itemCount:itemSource.length,
      relationTopology:(target.constraints||[]).filter(c=>c.type==='relation').map(c=>`${c.a}:${c.relation}:${c.b}`).sort(),
      relation:target.match&&target.match.relation||null,
      items,
      layoutVectors,
      formPair: family==='formComposition' ? (target.items||[]).map(i=>i.form).sort() : null,
      generation: target.generation || null
    };
  }
  function itemDistance(a,b){
    if(!a||!b)return 1;
    let dist=0;
    if(a.type!==b.type) dist+=0.45;
    dist+=0.18*logDist(a.size,b.size,Math.log(2.8));
    if(Number.isFinite(a.proportion)&&Number.isFinite(b.proportion)) dist+=0.17*logDist(a.proportion,b.proportion,Math.log(3.2));
    if(Number.isFinite(a.rotation)&&Number.isFinite(b.rotation)) dist+=0.12*angleDist(a.rotation,b.rotation,a.rotationPeriod||b.rotationPeriod||180);
    if(Number.isFinite(a.formAxis)&&Number.isFinite(b.formAxis)) dist+=0.08*angleDist(a.formAxis,b.formAxis,180);
    if(Number.isFinite(a.scale)&&Number.isFinite(b.scale)) dist+=0.08*logDist(a.scale,b.scale,Math.log(2.4));
    return clamp(dist);
  }
  function vectorDistance(a,b){
    if(!a||!b)return 1;
    return clamp(0.55*angleDist(a.angle,b.angle,360)+0.45*logDist(Math.max(1e-6,a.dist),Math.max(1e-6,b.dist),Math.log(3.5)));
  }
  function distance(a,b){
    if(!a||!b)return 1;
    let dist=0;
    if(a.family!==b.family) dist+=0.38;
    if(a.targetType!==b.targetType) dist+=0.18;
    if((a.itemCount||0)!==(b.itemCount||0)) dist+=0.15;
    if(JSON.stringify(a.formPair||null)!==JSON.stringify(b.formPair||null)) dist+=0.18;
    if((a.relation||null)!==(b.relation||null)) dist+=0.12;
    if(JSON.stringify(a.relationTopology||[])!==JSON.stringify(b.relationTopology||[])) dist+=0.12;
    const itemLen=Math.max(a.items.length,b.items.length,1);
    let itemAccum=0;
    for(let i=0;i<itemLen;i++) itemAccum+=itemDistance(a.items[i],b.items[i]);
    dist+=0.42*(itemAccum/itemLen);
    const vecLen=Math.max(a.layoutVectors.length,b.layoutVectors.length,1);
    let vecAccum=0;
    for(let i=0;i<vecLen;i++) vecAccum+=vectorDistance(a.layoutVectors[i],b.layoutVectors[i]);
    dist+=0.28*(vecAccum/vecLen);
    return clamp(dist);
  }
  function minRecentDistance(desc,recent){
    if(!desc||!Array.isArray(recent)||!recent.length) return 1;
    let best=1;
    for(const r of recent){ const d=distance(desc,r); if(d<best) best=d; }
    return best;
  }
  function weightedPick(entries,rng){
    let total=0; for(const e of entries) total+=Math.max(0.0001,e.weight||0);
    let q=(rng?rng():Math.random())*total;
    for(const e of entries){ q-=Math.max(0.0001,e.weight||0); if(q<=0) return e; }
    return entries[entries.length-1];
  }
  function selectRealization(candidates,recentDescriptors,rng){
    const recent=(recentDescriptors||[]).filter(Boolean).slice(-24);
    const withDesc=(candidates||[]).map(target=>({target, descriptor:describe(target)})).filter(x=>x.descriptor);
    if(!withDesc.length) return null;
    const hardWindow=recent.slice(-4);
    let kept=withDesc.filter(entry=>minRecentDistance(entry.descriptor,hardWindow)>=0.12);
    if(!kept.length) kept=withDesc;
    const weighted=kept.map(entry=>{
      const novelty=minRecentDistance(entry.descriptor,recent);
      entry.novelty=novelty;
      entry.weight=0.8+1.2*novelty;
      return entry;
    });
    return weightedPick(weighted,rng||Math.random);
  }
  return {describe,distance,minRecentDistance,selectRealization};
});
