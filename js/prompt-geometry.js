(function (root, factory) {
  const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; if (root) root.PromptGeometry = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const STAGE = Object.freeze({ width:220, height:180, center:{x:110,y:90} });
  const finitePoint = p => p && Number.isFinite(p.x) && Number.isFinite(p.y) && Math.abs(p.x) <= 1e12 && Math.abs(p.y) <= 1e12;
  function validateContours(contours) {
    if (!Array.isArray(contours) || contours.length > 256) return null;
    const out = [];
    for (const c of contours) {
      const minPoints = c && c.marker ? 1 : 2;
      if (!c || typeof c.closed !== 'boolean' || !Array.isArray(c.points) || c.points.length < minPoints || c.points.length > 4096 || !c.points.every(finitePoint)) return null;
      out.push({ closed:c.closed, marker:!!c.marker, points:c.points.map(p => ({x:p.x,y:p.y})) });
    }
    return out;
  }
  function ellipsePoints(center, major, minor, angleDeg=0, count=48) {
    if (!finitePoint(center) || !Number.isFinite(major) || !Number.isFinite(minor) || major<=0 || minor<=0) return null;
    const a=major/2,b=minor/2,th=angleDeg*Math.PI/180,c=Math.cos(th),s=Math.sin(th),out=[];
    for(let i=0;i<count;i++){const t=i/count*Math.PI*2,x=a*Math.cos(t),y=b*Math.sin(t);out.push({x:center.x+x*c-y*s,y:center.y+x*s+y*c});}
    return out;
  }
  function targetContours(target) {
    if (!target || typeof target !== 'object') return null;
    if (target.reference?.contours) return validateContours(target.reference.contours);
    const match = target.match || {};
    if (target.family === 'direction') {
      const a = (Number(match.angleDeg) || 0) * Math.PI / 180, len = Number(match.lengthCssPx) || 0;
      if (!(len > 0)) return null;
      const start = {x:110-Math.cos(a)*len/2,y:90-Math.sin(a)*len/2}, end = {x:110+Math.cos(a)*len/2,y:90+Math.sin(a)*len/2};
      return [{closed:false,points:[start,end]},{closed:false,marker:true,points:[start]}];
    }
    if (target.family === 'corner') {
      const a = (Number(match.orientationDeg) || 0) * Math.PI / 180, internal = Number(match.angleDeg) || 90, lengths = match.legLengths || [match.leftLegCssPx, match.rightLegCssPx];
      const center = {x:110,y:105}, first = {x:center.x-Math.cos(a)*lengths[0],y:center.y-Math.sin(a)*lengths[0]}, b = a + (180-internal)*Math.PI/180, second = {x:center.x+Math.cos(b)*lengths[1],y:center.y+Math.sin(b)*lengths[1]};
      return [{closed:false,points:[first,center,second]}];
    }
    if (target.family === 'primitive' && Array.isArray(match.referencePolygon)) return [{closed:true,points:match.referencePolygon}];
    if (target.family === 'relationship' || target.family === 'composition2d') {
      const out=[]; for (const item of target.items || []) if (Array.isArray(item.match?.referencePolygon)) out.push({closed:true,points:item.match.referencePolygon}); return out.length ? out : null;
    }
    if (target.family === 'form') return templateContours(target.reference?.template || match.template);
    if (target.family === 'formComposition') { const out=[]; for(const item of target.items||[]) out.push(...(templateContours(item.match?.template)||[])); return out.length ? out : null; }
    return null;
  }
  function templateContours(template) {
    if (!template || typeof template!=='object') return null;
    const out=[];
    if(Array.isArray(template.vertices)&&Array.isArray(template.edges))for(const e of template.edges)if(Array.isArray(e)&&e.length===2&&Number.isInteger(e[0])&&Number.isInteger(e[1])&&finitePoint(template.vertices[e[0]])&&finitePoint(template.vertices[e[1]]))out.push({closed:false,points:[template.vertices[e[0]],template.vertices[e[1]]]});
    const addEllipse=(center,major,minor,angle)=>{const points=ellipsePoints(center,major,minor,angle);if(points)out.push({closed:true,points});};
    if(template.form==='Cylinder'&&Array.isArray(template.capCenters)){for(const c of template.capCenters)addEllipse(c,template.capMajor,template.capMinor,template.capAngleDeg);}
    else if(template.form==='Cone')addEllipse(template.baseCenter,template.baseMajor,template.baseMinor,template.baseAngleDeg);
    else if(template.form==='Sphere'){addEllipse(template.center,template.outerDiameter,template.outerDiameter,0);addEllipse(template.center,template.contourMajor,template.contourMinor,template.contourAngleDeg);}
    if(Array.isArray(template.sideLines))for(const line of template.sideLines)if(Array.isArray(line)&&line.length===2&&line.every(finitePoint))out.push({closed:false,points:line});
    return out.length ? out : null;
  }
  function transformContours(contours, scale, anchor = STAGE.center) {
    if (!Number.isFinite(scale) || scale <= 0 || !finitePoint(anchor)) return null;
    const clean=validateContours(contours); if(!clean)return null;
    return clean.map(c=>({closed:c.closed,marker:!!c.marker,points:c.points.map(p=>({x:anchor.x+(p.x-110)*scale,y:anchor.y+(p.y-90)*scale}))}));
  }
  function scaleTemplate(template,scale) {
    if(!template||typeof template!=='object')return;
    const around=p=>finitePoint(p)?{x:110+(p.x-110)*scale,y:90+(p.y-90)*scale}:p;
    for(const key of ['vertices','capCenters'])if(Array.isArray(template[key]))template[key]=template[key].map(around);
    for(const key of ['baseCenter','apex','center'])if(template[key])template[key]=around(template[key]);
    if(Array.isArray(template.sideLines))template.sideLines=template.sideLines.map(line=>Array.isArray(line)?line.map(around):line);
    for(const key of ['hullSize','capMajor','capMinor','capSeparation','baseMajor','baseMinor','height','outerDiameter','contourMajor','contourMinor'])if(Number.isFinite(template[key]))template[key]*=scale;
    if(Array.isArray(template.families))for(const f of template.families)if(Number.isFinite(f.length))f.length*=scale;
  }
  function scaleTarget(target, scale) {
    if (!target || !Number.isFinite(scale) || scale <= 0) return null;
    const out=JSON.parse(JSON.stringify(target));
    const aroundCenter=p=>({x:110+(p.x-110)*scale,y:90+(p.y-90)*scale});
    const scaleItem=item=>{if(item?.match?.referencePolygon)item.match.referencePolygon=item.match.referencePolygon.map(aroundCenter);if(item?.match?.referenceCenter)item.match.referenceCenter=aroundCenter(item.match.referenceCenter);if(item?.referenceCenter)item.referenceCenter=aroundCenter(item.referenceCenter);if(item?.match?.sizeCssPx!=null)item.match.sizeCssPx*=scale;if(item?.match?.leftLegCssPx!=null)item.match.leftLegCssPx*=scale;if(item?.match?.rightLegCssPx!=null)item.match.rightLegCssPx*=scale;if(Array.isArray(item?.match?.legLengths))item.match.legLengths=item.match.legLengths.map(v=>Number.isFinite(v)?v*scale:v);if(item?.match?.overallScaleCssPx!=null)item.match.overallScaleCssPx*=scale;if(item?.match?.template)scaleTemplate(item.match.template,scale);};
    if(out.match){if(out.match.referencePolygon)out.match.referencePolygon=out.match.referencePolygon.map(aroundCenter);if(out.match.referenceCenter)out.match.referenceCenter=aroundCenter(out.match.referenceCenter);for(const k of ['lengthCssPx','leftLegCssPx','rightLegCssPx','overallScaleCssPx','sizeCssPx'])if(Number.isFinite(out.match[k]))out.match[k]*=scale;if(Array.isArray(out.match.legLengths))out.match.legLengths=out.match.legLengths.map(v=>Number.isFinite(v)?v*scale:v);if(out.match.template)scaleTemplate(out.match.template,scale);}
    for(const item of out.items||[])scaleItem(item);
    if(Array.isArray(out.reference?.contours))out.reference.contours=out.reference.contours.map(c=>({...c,points:c.points.map(aroundCenter)}));
    if(out.reference?.template)scaleTemplate(out.reference.template,scale);
    return out;
  }
  function transformTarget(target, scale, anchor=STAGE.center) {
    if(!finitePoint(anchor))return null;
    const out=scaleTarget(target,scale);if(!out)return null;
    const dx=anchor.x-STAGE.center.x,dy=anchor.y-STAGE.center.y,seen=new Set();
    const shift=value=>{
      if(!value||typeof value!=='object'||seen.has(value))return;
      seen.add(value);
      if(Number.isFinite(value.x)&&Number.isFinite(value.y)){value.x+=dx;value.y+=dy;return;}
      if(Array.isArray(value)){for(const item of value)shift(item);return;}
      for(const child of Object.values(value))shift(child);
    };
    shift(out);return out;
  }
  function bounds(contours) { const pts=(contours||[]).flatMap(c=>c.points||[]); if(!pts.length)return null; return {minX:Math.min(...pts.map(p=>p.x)),minY:Math.min(...pts.map(p=>p.y)),maxX:Math.max(...pts.map(p=>p.x)),maxY:Math.max(...pts.map(p=>p.y))}; }
  function svg(contours, options={}) {
    const cs=validateContours(contours); if(!cs)return '';
    const width=Math.max(1,Number(options.width)||220),height=Math.max(1,Number(options.height)||180),opacity=Math.max(0,Math.min(1,Number(options.opacity)||0));
    const paths=cs.map(c=>{
      if(c.marker)return `<circle cx="${c.points[0].x}" cy="${c.points[0].y}" r="${Math.max(2,Number(options.markerRadius)||4)}" fill="currentColor" stroke="none"/>`;
      const d=c.points.map((p,i)=>`${i?'L':'M'} ${p.x.toFixed(3)} ${p.y.toFixed(3)}`).join(' ')+(c.closed?' Z':'');
      return `<path d="${d}"/>`;
    }).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" opacity="${opacity}">${paths}</g></svg>`;
  }
  const bin = (v, step, n, period=360) => Math.max(0,Math.min(n-1,Math.floor((((v%period)+period)%period)/step)));
  function boundsOfPoints(points){if(!points?.length)return null;return{minX:Math.min(...points.map(p=>p.x)),minY:Math.min(...points.map(p=>p.y)),maxX:Math.max(...points.map(p=>p.x)),maxY:Math.max(...points.map(p=>p.y))};}
  function primitiveFeatures(type,match,featureKeys,d,effectiveScale=1){
    if(!['Triangle','Square','Circle','Arch'].includes(type))return;
    const size=(Number(match.sizeCssPx)||0)*effectiveScale,sb=size<60?0:size<100?1:2;featureKeys.push(`shape|${type}|size|${sb}`);d.type=type;d.sizeBin=sb;
    if(type==='Arch'){
      // Rise bins: shallow arc, moderate arc, semicircle, tall doorway arch.
      const rise=Number(match.riseRatio)||0,pb=rise<.25?0:rise<.45?1:rise<.6?2:3;featureKeys.push(`shape|Arch|proportion|${pb}`);d.proportionBin=pb;
    } else if(type==='Triangle'){
      // Side ratios survive rotation; an axis-aligned width/height ratio does not.
      // The generator's narrow isosceles family has side ratios >= about 1.6,
      // while broad triangles remain below that boundary.
      const side=Number(match.triangleSideRatio)||1;
      const subtype=side<=1.12?'equilateral':side<1.55?'broad-flat':'narrow-tall';
      featureKeys.push(`shape|Triangle|subtype|${subtype}`);d.subtype=subtype;
    } else if(Number.isFinite(match.aspectRatio)){
      const p=match.aspectRatio,pb=p<1.2?0:p<1.75?1:p<2.5?2:3;featureKeys.push(`shape|${type}|proportion|${pb}`);d.proportionBin=pb;
    }
    let rot='';const r=match.rotation;
    if(r?.defined&&Number.isFinite(r.degrees)&&[90,120,180,360].includes(r.periodDegrees)){
      const period=r.periodDegrees,n=period/15,rb=bin(r.degrees,15,n,period);rot=`${period}:${rb}`;featureKeys.push(`shape|${type}|rotation|${period}|${rb}`);d.rotationBin=rb;d.rotationPeriod=period;
    }
    d.jointKey=`joint|shape|${type}|size=${sb}${rot?`|rotation=${rot}`:''}${d.subtype?`|subtype=${d.subtype}`:d.proportionBin!==undefined?`|proportion=${d.proportionBin}`:''}`;
  }
  function formFeatures(type,template,effectiveScale,featureKeys,d){
    if(!['Box','TriangularPrism','Cylinder','Pyramid','Sphere','Cone'].includes(type)||!template)return;
    const size=(Number(template.hullSize)||100)*effectiveScale,sb=size<80?0:size<140?1:2;
    const axis=Number.isFinite(template.axisDeg)?template.axisDeg:Number.isFinite(template.extrusionAxisDeg)?template.extrusionAxisDeg:Number.isFinite(template.baseAxisDeg)?template.baseAxisDeg:Number(template.families?.[0]?.angleDeg)||0;
    const ab=bin(axis,15,12,180);
    const ratio=Number(template.lengthToCap||template.heightToBase||template.proportion||(Array.isArray(template.dimensionRatios)?Math.max(...template.dimensionRatios):1))||1;
    const pb=ratio<.75?0:ratio<1.25?1:ratio<1.75?2:3;
    featureKeys.push(`form|${type}|size|${sb}`,`form|${type}|axis|${ab}`,`form|${type}|proportion|${pb}`);
    const summary={type,sizeBin:sb,axisBin:ab,proportionBin:pb};if(!d.formItems)d.formItems=[];d.formItems.push(summary);d.jointKey=`joint|form|${type}|size=${sb}|axis=${ab}`;
  }
  function itemCenter(item){return item?.referenceCenter||item?.match?.referenceCenter||item?.match?.template?.center||item?.match?.template?.baseCenter||null;}
  function itemFootprint(item){const contours=item?.match?.template?templateContours(item.match.template):null;const pts=Array.isArray(item?.match?.referencePolygon)?item.match.referencePolygon:(contours||[]).flatMap(c=>c.points);const b=boundsOfPoints(pts);return b?Math.max(1,Math.hypot(b.maxX-b.minX,b.maxY-b.minY)):Number(item?.match?.sizeCssPx)||80;}
  function separationBin(items){const centers=(items||[]).map(itemCenter);if(centers.length<2||centers.some(p=>!finitePoint(p)))return'near';const ds=[];for(let i=0;i<centers.length;i++)for(let j=i+1;j<centers.length;j++)ds.push(Math.hypot(centers[i].x-centers[j].x,centers[i].y-centers[j].y));const avgDist=ds.reduce((a,b)=>a+b,0)/ds.length,avgFoot=items.reduce((a,item)=>a+itemFootprint(item),0)/items.length,r=avgDist/Math.max(1,avgFoot);return r<.72?'near':r<1.35?'medium':'far';}
  function descriptor(target, effectiveScale=1) {
    if(!target || !Number.isFinite(effectiveScale) || effectiveScale<=0)return null;
    const m=target.match||{}, featureKeys=[], d={category:target.category || (target.family==='direction'?'line':target.family==='corner'?'angle':'shape'),family:target.family,dimension:target.mode==='3d'||target.family==='form'||target.family==='formComposition'?'3d':'2d'};
    if(target.family==='direction') { const o=bin(m.angleDeg||0,15,24), length=(Number(m.lengthCssPx)||0)*effectiveScale; d.orientationBin=o; d.lengthBin=length<72?0:length<108?1:2; featureKeys.push(`line|orientation|${o}`,`line|length|${d.lengthBin}`); d.jointKey=`joint|line|orientation=${o}|length=${d.lengthBin}`; }
    else if(target.family==='corner') { const a=Math.max(0,Math.min(9,Math.floor(((Number(m.angleDeg)||90)-20)/14))),o=bin(m.orientationDeg||0,15,24),ratio=(Number(m.legRatio)||1),rb=ratio<.8?0:ratio<=1.25?1:2,size=(Number(m.overallScaleCssPx)||0)*effectiveScale,sb=size<130?0:size<165?1:2; Object.assign(d,{angleBin:a,orientationBin:o,ratioBin:rb,sizeBin:sb}); featureKeys.push(`angle|interior|${a}`,`angle|orientation|${o}`,`angle|ratio|${rb}`,`angle|size|${sb}`); d.jointKey=`joint|angle|interior=${a}|orientation=${o}|ratio=${rb}`; }
    else if(target.family==='primitive') primitiveFeatures(target.targetType,m,featureKeys,d,effectiveScale);
    else if(target.family==='form') formFeatures(target.targetType,m.template||target.reference?.template,effectiveScale,featureKeys,d);
    else if(target.family==='relationship') {const items=target.items||[],pair=`${items[0]?.targetType}+${items[1]?.targetType}`,relation=target.constraints?.[0]?.relation||target.match?.relation||'overlaps';featureKeys.push(`relationship|${pair}|${relation}`);d.relation=relation;for(const item of items)primitiveFeatures(item.targetType,item.match||{},featureKeys,d,effectiveScale);}
    else if(target.family==='composition2d'||target.family==='formComposition') {const items=target.items||[],count=items.length||2,sep=separationBin(items);featureKeys.push(`composition|${count}|${sep}`);d.itemCount=count;d.separation=sep;for(const item of items){if(item.match?.template)formFeatures(item.targetType,item.match.template,effectiveScale,featureKeys,d);else primitiveFeatures(item.targetType,item.match||{},featureKeys,d,effectiveScale);}for(const c of target.constraints||[])if(c.type==='relation'){const a=items.find(i=>i.itemId===c.a),b=items.find(i=>i.itemId===c.b);if(a&&b&&['Triangle','Square','Circle'].includes(a.targetType)&&['Triangle','Square','Circle'].includes(b.targetType)&&['contains','overlaps','touches'].includes(c.relation))featureKeys.push(`relationship|${a.targetType}+${b.targetType}|${c.relation}`);}}
    d.featureKeys=featureKeys;d.leafKey=featureKeys.slice().sort().join('|');return d;
  }
  return { STAGE, validateContours, targetContours, templateContours, transformContours, scaleTarget, transformTarget, bounds, svg, descriptor };
});
