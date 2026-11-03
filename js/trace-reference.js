(function(root,factory){
  let geometry=root.PromptGeometry,preferences=root.PracticePreferences;
  if(typeof module==='object'&&module.exports){
    try{geometry=geometry||require('./prompt-geometry');}catch(_){}
    try{preferences=preferences||require('./practice-preferences');}catch(_){}
  }
  const api=factory(geometry,preferences);
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.TraceReference=api;
})(typeof self!=='undefined'?self:this,function(PromptGeometry,PracticePreferences){
  'use strict';
  const STAGE={width:220,height:180,center:{x:110,y:90}};
  const MAX_TRACE_WIDTH_CSS_PX=PracticePreferences?.MAX_TRACE_WIDTH_CSS_PX||2400;
  const CONTENT_PADDING=.9,MIN_CONTENT_SCALE=.1;

  // Never enlarges: a short target keeps its real size relative to longer ones, and only overflow shrinks it.
  function contentScale(target){
    const contours=PromptGeometry?.targetContours(target),points=(contours||[]).flatMap(contour=>contour.points||[]);
    if(!points.length)return 1;
    const minX=Math.min(...points.map(point=>point.x)),maxX=Math.max(...points.map(point=>point.x));
    const minY=Math.min(...points.map(point=>point.y)),maxY=Math.max(...points.map(point=>point.y));
    const width=Math.max(1,maxX-minX),height=Math.max(1,maxY-minY);
    return Math.max(MIN_CONTENT_SCALE,Math.min(1,CONTENT_PADDING*STAGE.width/width,CONTENT_PADDING*STAGE.height/height));
  }

  function targetViewBox(target){
    const scale=contentScale(target),width=STAGE.width/scale,height=STAGE.height/scale;
    return `${STAGE.center.x-width/2} ${STAGE.center.y-height/2} ${width} ${height}`;
  }

  function fit(preferredWidth,viewportWidth,viewportHeight,target){
    const width=Math.max(64,Math.min(MAX_TRACE_WIDTH_CSS_PX,Number(preferredWidth)||320));
    const stageScale=width/STAGE.width,contentFitScale=contentScale(target);
    return {
      preferredWidthCssPx:width,
      actualWidthCssPx:width,
      actualHeightCssPx:STAGE.height*stageScale,
      displayScale:stageScale*contentFitScale,
      contentFitScale,
      screenAnchor:{x:(Number(viewportWidth)||innerWidth)/2,y:(Number(viewportHeight)||innerHeight)/2}
    };
  }

  function render(layer,target,preferences,viewport={}){
    if(!layer)return null;
    const enabled=!!(preferences&&preferences.enabled&&preferences.opacity>0&&target);
    if(!enabled){layer.hidden=true;layer.setAttribute('aria-hidden','true');layer.replaceChildren();return null;}
    const contours=PromptGeometry.targetContours(target);
    if(!contours){layer.hidden=true;layer.setAttribute('aria-hidden','true');layer.replaceChildren();return null;}
    const transform=fit(preferences.widthCssPx,viewport.width||innerWidth,viewport.height||innerHeight,target);
    const svg=layer.ownerDocument.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox',targetViewBox(target));
    svg.setAttribute('width',String(STAGE.width));svg.setAttribute('height',String(STAGE.height));svg.setAttribute('aria-hidden','true');
    const group=layer.ownerDocument.createElementNS('http://www.w3.org/2000/svg','g');
    group.setAttribute('fill','none');group.setAttribute('stroke','currentColor');group.setAttribute('stroke-width','2.4');
    group.setAttribute('stroke-linecap','round');group.setAttribute('stroke-linejoin','round');
    group.setAttribute('opacity',String(Math.max(0,Math.min(1,preferences.opacity))));
    for(const contour of contours){
      if(contour.marker){
        const node=layer.ownerDocument.createElementNS('http://www.w3.org/2000/svg','circle');
        node.setAttribute('cx',String(contour.points[0].x));node.setAttribute('cy',String(contour.points[0].y));
        node.setAttribute('r','4');node.setAttribute('fill','currentColor');node.setAttribute('stroke','none');group.appendChild(node);continue;
      }
      const path=layer.ownerDocument.createElementNS('http://www.w3.org/2000/svg','path');
      path.setAttribute('d',contour.points.map((point,index)=>`${index?'L':'M'} ${point.x.toFixed(3)} ${point.y.toFixed(3)}`).join(' ')+(contour.closed?' Z':''));
      group.appendChild(path);
    }
    svg.appendChild(group);layer.replaceChildren(svg);layer.hidden=false;layer.setAttribute('aria-hidden','true');
    layer.style.width=`${transform.actualWidthCssPx}px`;layer.style.height=`${transform.actualHeightCssPx}px`;
    return Object.assign(transform,{assessmentMode:'fixed-screen',contours});
  }

  return{STAGE,fit,contentScale,targetViewBox,render};
});
