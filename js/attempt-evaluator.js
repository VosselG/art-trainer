(function (root, factory) {
  let geometry=root.PromptGeometry;if(typeof module==='object'&&module.exports){try{geometry=geometry||require('./prompt-geometry');}catch(_){}}
  const api=factory(geometry); if(typeof module==='object'&&module.exports)module.exports=api; if(root)root.AttemptEvaluator=api;
})(typeof self!=='undefined'?self:this,function(PromptGeometry){
  'use strict';
  const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const angle=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI,norm=(x,p=360)=>((x%p)+p)%p;
  const angular=(a,b,p)=>{const d=Math.abs(norm(a,p)-norm(b,p));return Math.min(d,p-d);},exp=(e,t)=>Math.exp(-Math.max(0,e)/Math.max(1e-8,t));
  function pointsOf(c){if(Array.isArray(c?.points))return c.points;if(Array.isArray(c))return c;return[];}
  function flatten(candidates){const out=[];for(const c of candidates||[]){const ps=pointsOf(c);if(ps.length>=2)out.push({id:c.id??out.length,points:ps.filter(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)).map(p=>({x:p.x,y:p.y})),sourceStrokeIds:c.sourceStrokeIds||[]});}return out;}
  function pathMetrics(strokes){const pts=strokes.flatMap(s=>s.points);let span=0,path=0;if(pts.length)span=Math.hypot(Math.max(...pts.map(p=>p.x))-Math.min(...pts.map(p=>p.x)),Math.max(...pts.map(p=>p.y))-Math.min(...pts.map(p=>p.y)));for(const s of strokes)for(let i=1;i<s.points.length;i++)path+=dist(s.points[i-1],s.points[i]);return{pts,span,path};}
  function pointSegmentDistance(p,a,b){const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy;if(!l)return dist(p,a);const t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/l);return dist(p,{x:a.x+t*dx,y:a.y+t*dy});}
  function segmentsOf(strokes){const out=[];for(const s of strokes)for(let i=1;i<s.points.length;i++)out.push([s.points[i-1],s.points[i]]);return out;}
  function nearestDistance(p,segs){let best=Infinity;for(const s of segs)best=Math.min(best,pointSegmentDistance(p,s[0],s[1]));return best;}
  function samplePolyline(points,step=4,closed=false){
    if(!points?.length)return[];const ps=points.slice();if(closed&&dist(ps[0],ps[ps.length-1])>1e-6)ps.push(ps[0]);
    const out=[ps[0]];let carry=0;
    for(let i=1;i<ps.length;i++){const a=ps[i-1],b=ps[i],d=dist(a,b);if(d<=1e-8)continue;let at=step-carry;while(at<d){const t=at/d;out.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});at+=step;}carry=(carry+d)%step;}
    const last=ps[ps.length-1];if(dist(out[out.length-1],last)>step*.35)out.push(last);return out;
  }
  function translateContours(contours,dx,dy){return contours.map(c=>({closed:c.closed,points:c.points.map(p=>({x:p.x+dx,y:p.y+dy}))}));}
  function boundsOf(points){return{minX:Math.min(...points.map(p=>p.x)),minY:Math.min(...points.map(p=>p.y)),maxX:Math.max(...points.map(p=>p.x)),maxY:Math.max(...points.map(p=>p.y))};}
  function bestLine(target,strokes,assistance,anchor){
    const m=target.match||{},length=Number(m.lengthCssPx)||0,orientation=Number(m.angleDeg)||0;if(length<=0)return null;
    const targetA={x:110-Math.cos(orientation*Math.PI/180)*length/2,y:90-Math.sin(orientation*Math.PI/180)*length/2},targetB={x:110+Math.cos(orientation*Math.PI/180)*length/2,y:90+Math.sin(orientation*Math.PI/180)*length/2};let best=null;
    for(const s of strokes){const p=s.points,first=p[0],last=p[p.length-1],chord=dist(first,last),path=p.reduce((sum,x,i)=>sum+(i?dist(p[i-1],x):0),0),actual=angle(first,last),deviations=p.map(q=>Math.abs((last.y-first.y)*q.x-(last.x-first.x)*q.y+last.x*first.y-last.y*first.x)/Math.max(1e-9,chord)),rms=Math.sqrt(deviations.reduce((a,b)=>a+b*b,0)/Math.max(1,deviations.length));let aerr=angular(actual,orientation,360),endError=0;
      if(assistance==='fixed-screen'){const ta={x:anchor.x+targetA.x-110,y:anchor.y+targetA.y-90},tb={x:anchor.x+targetB.x-110,y:anchor.y+targetB.y-90};endError=(dist(first,ta)+dist(last,tb))/2;}
      else endError=dist(last,{x:first.x+targetB.x-targetA.x,y:first.y+targetB.y-targetA.y});
      const lenQ=exp(Math.abs(Math.log(Math.max(1,chord)/length)),.30),dirQ=exp(aerr,20),straightQ=exp(rms/length,.025),endQ=exp(endError/length,.1),q=.35*dirQ+.25*lenQ+.30*straightQ+.10*endQ;
      const accepted=aerr<=10&&chord/length>=.75&&chord/length<=1.25&&rms<=Math.max(2,.035*length)&&path/Math.max(1,chord)<=1.12&&(assistance!=='fixed-screen'||(dist(first,{x:anchor.x+targetA.x-110,y:anchor.y+targetA.y-90})<=Math.max(4,.06*length)&&dist(last,{x:anchor.x+targetB.x-110,y:anchor.y+targetB.y-90})<=Math.max(4,.06*length)))&&q>=.8;
      if(!best||q>best.quality)best={quality:q,accepted,components:{direction:dirQ,length:lenQ,straightness:straightQ,endpoints:endQ},metrics:{angleError:aerr,chordLength:chord,targetLength:length,rmsDeviation:rms,pathLength:path}};
    }return best;
  }
  function outlineMetrics(target,strokes,assistance,anchor){
    const source=PromptGeometry?.targetContours(target);if(!source?.length)return null;
    const userStrokes=strokes.filter(s=>s.points.length>=2),userPoints=userStrokes.flatMap(s=>s.points);if(userPoints.length<3)return null;
    const sourcePoints=source.flatMap(c=>c.points);let dx=0,dy=0;
    if(assistance!=='fixed-screen'){const ux=userPoints.reduce((n,p)=>n+p.x,0)/userPoints.length,uy=userPoints.reduce((n,p)=>n+p.y,0)/userPoints.length,tx=sourcePoints.reduce((n,p)=>n+p.x,0)/sourcePoints.length,ty=sourcePoints.reduce((n,p)=>n+p.y,0)/sourcePoints.length;dx=ux-tx;dy=uy-ty;}
    else{dx=anchor.x-110;dy=anchor.y-90;}
    const contours=translateContours(source,dx,dy),targetSamples=contours.map(c=>samplePolyline(c.points,4,c.closed)),targetSegs=segmentsOf(targetSamples.map((points,i)=>({points:targetSamples[i],id:i,sourceStrokeIds:[]}))),userSamples=userStrokes.flatMap(s=>samplePolyline(s.points,3,false)),userSegs=segmentsOf(userStrokes);
    if(!targetSegs.length||!userSegs.length)return null;
    const targetFlat=targetSamples.flat(),targetBounds=PromptGeometry.bounds(contours),diag=Math.max(1,Math.hypot(targetBounds.maxX-targetBounds.minX,targetBounds.maxY-targetBounds.minY)),tol=Math.max(3,.035*diag);
    const targetCovered=targetFlat.filter(p=>nearestDistance(p,userSegs)<=tol).length/Math.max(1,targetFlat.length),userCovered=userSamples.filter(p=>nearestDistance(p,targetSegs)<=tol).length/Math.max(1,userSamples.length);
    const eachCoverage=targetSamples.map(samples=>samples.filter(p=>nearestDistance(p,userSegs)<=tol).length/Math.max(1,samples.length)),minContourCoverage=Math.min(...eachCoverage);
    const distances=targetFlat.map(p=>nearestDistance(p,userSegs)).concat(userSamples.map(p=>nearestDistance(p,targetSegs))),rms=Math.sqrt(distances.reduce((a,b)=>a+b*b,0)/Math.max(1,distances.length));
    const targetLength=contours.reduce((sum,c)=>sum+c.points.reduce((n,p,i)=>n+(i?dist(c.points[i-1],p):0),0)+(c.closed?dist(c.points[c.points.length-1],c.points[0]):0),0),userLength=pathMetrics(userStrokes).path,lengthRatio=userLength/Math.max(1,targetLength);
    const coverage=.58*targetCovered+.42*userCovered,boundaryQ=exp(rms/diag,.035),coverageQ=clamp(coverage),lengthQ=exp(Math.abs(Math.log(Math.max(.01,lengthRatio))),.34),quality=.45*boundaryQ+.35*coverageQ+.20*lengthQ;
    const accepted=targetCovered>=.82&&userCovered>=.78&&minContourCoverage>=.72&&lengthRatio>=.70&&lengthRatio<=1.35&&rms<=.045*diag&&quality>=.78;
    return{quality,accepted,components:{boundary:boundaryQ,coverage:coverageQ,targetCoverage:targetCovered,userCoverage:userCovered,perContourCoverage:eachCoverage,length:lengthQ},metrics:{boundaryRms:rms,targetCoverage:targetCovered,userCoverage:userCovered,minContourCoverage,lengthRatio,targetLength,userLength,span:pathMetrics(userStrokes).span}};
  }
  function arcSample(points,step=2.5){
    const raw=samplePolyline(points,step,false);if(raw.length>2048){const stride=Math.ceil(raw.length/2048);return raw.filter((_,i)=>i%stride===0||i===raw.length-1);}return raw;
  }
  function fitLine(points){if(points.length<2)return null;let mx=0,my=0;for(const p of points){mx+=p.x;my+=p.y;}mx/=points.length;my/=points.length;let xx=0,yy=0,xy=0;for(const p of points){const x=p.x-mx,y=p.y-my;xx+=x*x;yy+=y*y;xy+=x*y;}const theta=.5*Math.atan2(2*xy,xx-yy),vx=Math.cos(theta),vy=Math.sin(theta),rms=Math.sqrt(points.reduce((sum,p)=>{const d=(p.x-mx)*(-vy)+(p.y-my)*vx;return sum+d*d;},0)/points.length);return{mx,my,vx,vy,rms};}
  function orientFit(fit,from,to){let vx=fit.vx,vy=fit.vy;if(vx*(to.x-from.x)+vy*(to.y-from.y)<0){vx=-vx;vy=-vy;}return norm(Math.atan2(vy,vx)*180/Math.PI);}
  function pathPoint(points,at){let used=0;for(let i=1;i<points.length;i++){const d=dist(points[i-1],points[i]);if(used+d>=at){const t=(at-used)/Math.max(d,1e-9);return{x:points[i-1].x+(points[i].x-points[i-1].x)*t,y:points[i-1].y+(points[i].y-points[i-1].y)*t};}used+=d;}return points[points.length-1];}
  function bestCorner(target,strokes,assistance,anchor){
    const m=target.match||{},expected=Number(m.angleDeg)||90,orientation=Number(m.orientationDeg)||0,lengths=Array.isArray(m.legLengths)?m.legLengths:[m.leftLegCssPx,m.rightLegCssPx],leftTarget=Number(lengths[0])||0,rightTarget=Number(lengths[1])||0,sum=leftTarget+rightTarget,reference=PromptGeometry?.targetContours(target)?.[0]?.points;if(!leftTarget||!rightTarget)return null;
    let best=null;
    for(const stroke of strokes){const p=arcSample(stroke.points),cum=[0];for(let i=1;i<p.length;i++)cum.push(cum[i-1]+dist(p[i-1],p[i]));
      for(let i=1;i<p.length-1;i++){
        const at=cum[i],before=at-cum[0],after=cum[cum.length-1]-at,windowA=Math.min(leftTarget*.85,before),windowB=Math.min(rightTarget*.85,after);
        if(windowA<leftTarget*.72||windowB<rightTarget*.72)continue;
        const a=pathPoint(p,at-windowA),v=p[i],b=pathPoint(p,at+windowB),prior=p.filter((_,j)=>cum[j]>=at-windowA&&cum[j]<=at),post=p.filter((_,j)=>cum[j]>=at&&cum[j]<=at+windowB),fitA=fitLine(prior),fitB=fitLine(post);if(!fitA||!fitB)continue;
        // Fit only local windows for direction, but retain the actual stroke
        // endpoints for leg size, placement, and score. Using the window ends
        // here cropped long strokes to roughly the target size and made exact
        // traced endpoints look too short.
        const actualA=p[0],actualB=p[p.length-1],inAngle=orientFit(fitA,a,v),outAngle=orientFit(fitB,v,b),interior=angular(inAngle+180,outAngle,360),aLen=dist(actualA,v),bLen=dist(v,actualB),ratio=Math.min(aLen,bLen)/Math.max(aLen,bLen),targetRatio=Math.min(leftTarget,rightTarget)/Math.max(leftTarget,rightTarget),size=aLen+bLen,angleError=Math.abs(interior-expected),orientationError=angular(inAngle,orientation,180);
        const angleQ=exp(angleError,22),orientQ=exp(orientationError,22),ratioQ=exp(Math.abs(Math.log(Math.max(.01,ratio/targetRatio))),.34),sizeQ=exp(Math.abs(Math.log(Math.max(1,size)/sum)),.30),straightQ=exp((fitA.rms+fitB.rms)/2,.035),endpointErrors=[];
        if(assistance==='fixed-screen'&&reference?.length===3){const expectedPoints=reference.map(q=>({x:anchor.x+q.x-110,y:anchor.y+q.y-90}));endpointErrors.push(dist(actualA,expectedPoints[0]),dist(v,expectedPoints[1]),dist(actualB,expectedPoints[2]));}
        const q=.30*angleQ+.20*orientQ+.17*ratioQ+.15*sizeQ+.12*straightQ+.06*(endpointErrors.length?exp(Math.max(...endpointErrors),8):1),endpointGate=!endpointErrors.length||endpointErrors.every(e=>e<=Math.max(4,.06*Math.min(leftTarget,rightTarget)));
        const accepted=angleError<=12&&orientationError<=15&&ratio/targetRatio>=1/1.35&&ratio/targetRatio<=1.35&&size/sum>=.70&&size/sum<=1.30&&aLen>=12&&bLen>=12&&(fitA.rms+fitB.rms)/2<=Math.max(2,.04*sum)&&endpointGate&&q>=.78;
        if(!best||q>best.quality)best={quality:q,accepted,components:{interiorAngle:angleQ,orientation:orientQ,legRatio:ratioQ,size:sizeQ,straightness:straightQ,...(endpointErrors.length?{tracedEndpoints:exp(Math.max(...endpointErrors),8)}:{})},metrics:{interiorAngle:interior,angleError,orientationError,legRatio:ratio,totalSize:size,legLengths:[aLen,bLen],actualEndpoints:[actualA,actualB],fitRms:(fitA.rms+fitB.rms)/2,endpointErrors}};
      }
    }return best;
  }
  function unavailable(sourceStrokeIds,error){return{evidenceAvailable:false,candidateId:null,sourceStrokeIds,percent:null,quality:null,components:{},errors:[error],gates:{accepted:false},accepted:false,reasonCodes:[error==='insufficient-evidence'?'insufficient-evidence':'unavailable-quality']};}
  function evaluate({target,candidates,assistance='freehand',anchor={x:typeof innerWidth==='number'?innerWidth/2:0,y:typeof innerHeight==='number'?innerHeight/2:0}}={}){
    const strokes=flatten(candidates),pm=pathMetrics(strokes),sourceStrokeIds=Array.from(new Set(strokes.flatMap(s=>s.sourceStrokeIds||[])));if(pm.span<12)return unavailable(sourceStrokeIds,'insufficient-evidence');
    let best=null;if(target?.family==='direction')best=bestLine(target,strokes,assistance==='traced'?'fixed-screen':'translation-aligned',anchor);else if(target?.family==='corner')best=bestCorner(target,strokes,assistance==='traced'?'fixed-screen':'translation-aligned',anchor);else if(['primitive','relationship','composition2d'].includes(target?.family))best=outlineMetrics(target,strokes,assistance==='traced'?'fixed-screen':'translation-aligned',anchor);
    if(!best)return unavailable(sourceStrokeIds,'unsupported-or-unavailable');
    return{evidenceAvailable:true,candidateId:strokes[0]?.id??null,sourceStrokeIds,percent:Math.round(clamp(best.quality)*100),quality:clamp(best.quality),components:best.components,metrics:best.metrics,errors:[],gates:{accepted:best.accepted},accepted:best.accepted,reasonCodes:best.accepted?[]:['correspondence-below-gate']};
  }
  function adaptFormResult(result){const groups=Array.isArray(result?.groups)?result.groups:[],sourceStrokeIds=Array.from(new Set([...(result?.strokeIds||[]),...groups.flat()].filter(x=>typeof x==='number'||typeof x==='string'))),hasEvidence=!!result&&Number.isFinite(result.similarity)&&!(result.candidateCount===0&&sourceStrokeIds.length===0);if(!hasEvidence)return unavailable(sourceStrokeIds,'unavailable-form-measurement');const quality=clamp(result.similarity/100),accepted=!!result.accepted;return{evidenceAvailable:true,candidateId:sourceStrokeIds.join(',')||null,sourceStrokeIds,percent:Math.round(quality*100),quality,components:result.components||{},metrics:result.metrics||null,errors:[],gates:{accepted},accepted,reasonCodes:accepted?[]:['form-matcher-gate']};}
  return{VERSION:2,evaluate,adaptFormResult,pointSegmentDistance};
});
