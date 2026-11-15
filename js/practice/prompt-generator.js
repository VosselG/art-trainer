(function(root,factory){
  let fr=root&&root.FormReference,ra=root&&root.ShapeRelationshipAnalysis,pd=root&&root.PromptDiversity;
  if(typeof module==='object'&&module.exports){
    try{fr=fr||require('./form-reference');}catch(_){}
    try{ra=ra||require('./shape-relationship-analysis');}catch(_){}
    try{pd=pd||require('./prompt-diversity');}catch(_){}
  }
  const api=factory(fr,ra,pd);
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.PromptGenerator=api;
})(typeof self!=='undefined'?self:this,function(FormReference,ShapeRelationshipAnalysis,PromptDiversity){'use strict';
  const STAGE={width:220,height:180,pad:22};
  const FORMS=['Box','TriangularPrism','Cylinder','Pyramid','Cone','Sphere'];
  const SHAPES=['Triangle','Square','Circle'];
  const PRIMITIVES=[...SHAPES,'Arch']; // arches are single-prompt primitives; relationships and compositions keep SHAPES
  const PATTERNS=['SCurve','Spiral','Figure8','ParallelLines']; // pattern prompts are separate from PRIMITIVES, so shape, relationship and composition prompts do not change
  const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
  function mulberry32(seed){let a=seed>>>0;return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
  const rnd=(r,a,b)=>a+(b-a)*r();
  const pick=(r,a)=>a[Math.min(a.length-1,Math.floor(r()*a.length))];
  const norm=(a,p)=>{a%=p;if(a<0)a+=p;return a;};
  const logUniform=(r,min,max)=>Math.exp(rnd(r,Math.log(min),Math.log(max)));
  const degToRad=d=>d*Math.PI/180;
  function hashString(str){let h=2166136261>>>0;for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
  function mixSeed(a,b){let x=(a^b)>>>0;x^=x>>>16;x=Math.imul(x,0x7feb352d);x^=x>>>15;x=Math.imul(x,0x846ca68b);x^=x>>>16;return x>>>0;}
  function randomStreams(seed){return function(label,offset=0){return mulberry32(mixSeed(seed>>>0,mixSeed(hashString(String(label)),offset>>>0)));};}
  function id(){if(typeof crypto!=='undefined'&&crypto.getRandomValues){const a=new Uint32Array(4);crypto.getRandomValues(a);return Array.from(a,x=>x.toString(16).padStart(8,'0')).join('');}return`${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;}
  function seedNow(){if(typeof crypto!=='undefined'&&crypto.getRandomValues){const a=new Uint32Array(1);crypto.getRandomValues(a);return a[0]>>>0;}return(Math.random()*0xffffffff)>>>0;}
  const svgWrap=body=>`<svg class="prompt-reference-svg" viewBox="0 0 ${STAGE.width} ${STAGE.height}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Drawing reference"><g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`;
  const pathPoly=pts=>`<path d="M ${pts.map(p=>`${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' L ')} Z"/>`;
  function rotatedRect(cx,cy,w,h,deg){const th=degToRad(deg),c=Math.cos(th),s=Math.sin(th);return[[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]].map(([x,y])=>({x:cx+x*c-y*s,y:cy+x*s+y*c}));}
  function ellipsePolygon(cx,cy,major,minor,rotation,steps=48){const th=degToRad(rotation),c=Math.cos(th),si=Math.sin(th),pts=[];for(let i=0;i<steps;i++){const a=Math.PI*2*i/steps,x=Math.cos(a)*major/2,y=Math.sin(a)*minor/2;pts.push({x:cx+x*c-y*si,y:cy+x*si+y*c});}return pts;}
  function polygonArea(pts){let a=0;for(let i=0;i<pts.length;i++){const p=pts[i],q=pts[(i+1)%pts.length];a+=p.x*q.y-q.x*p.y;}return Math.abs(a)/2;}
  function triangleSideRatio(pts){const ls=[Math.hypot(pts[1].x-pts[0].x,pts[1].y-pts[0].y),Math.hypot(pts[2].x-pts[1].x,pts[2].y-pts[1].y),Math.hypot(pts[0].x-pts[2].x,pts[0].y-pts[2].y)].sort((a,b)=>a-b);return ls[2]/Math.max(1e-9,ls[0]);}
  function relDiff(a,b){const m=(Math.abs(a)+Math.abs(b))/2;return m>1e-9?Math.abs(a-b)/m:0;}
  function triangleRotationDescriptor(v){const[a,b,c]=v,ab=Math.hypot(b.x-a.x,b.y-a.y),bc=Math.hypot(c.x-b.x,c.y-b.y),ca=Math.hypot(a.x-c.x,a.y-c.y),lengths=[ab,bc,ca],min=Math.min(...lengths),max=Math.max(...lengths),tol=.08,ratio=max/Math.max(1e-9,min);let apex,baseA,baseB,period,mode;if(ratio<=1+tol){const longest=lengths.indexOf(max);if(longest===0){baseA=a;baseB=b;apex=c;}else if(longest===1){baseA=b;baseB=c;apex=a;}else{baseA=c;baseB=a;apex=b;}period=120;mode='triangle-equilateral-120';}else if(relDiff(ab,ca)<=tol){apex=a;baseA=b;baseB=c;period=360;mode='triangle-apex-360';}else if(relDiff(ab,bc)<=tol){apex=b;baseA=a;baseB=c;period=360;mode='triangle-apex-360';}else if(relDiff(bc,ca)<=tol){apex=c;baseA=a;baseB=b;period=360;mode='triangle-apex-360';}else{const longest=lengths.indexOf(max);if(longest===0){baseA=a;baseB=b;apex=c;}else if(longest===1){baseA=b;baseB=c;apex=a;}else{baseA=c;baseB=a;apex=b;}period=360;mode='triangle-apex-360';}const mx=(baseA.x+baseB.x)/2,my=(baseA.y+baseB.y)/2,degrees=norm(Math.atan2(apex.y-my,apex.x-mx)*180/Math.PI,period);return{defined:true,degrees,periodDegrees:period,mode};}
  const friendly=t=>t==='Square'?'rectangle':t.toLowerCase();
  function profileValue(profile, simple, varied, full){return profile==='simple'?simple:profile==='full'?full:varied;}
  function rangeFromBand(r,bands){const b=pick(r,bands);return rnd(r,b[0],b[1]);}
  function makeTriangleLocal(r,size,rotation,profile,forcedSubtype){
    const sub=forcedSubtype||pick(r,['equilateral','narrowIso','broadIso','tallIso','flatIso']);
    let pts;
    if(sub==='equilateral'){
      const h=size*0.88, half=h/Math.sqrt(3);
      pts=[{x:0,y:-h*0.58},{x:-half,y:h*0.42},{x:half,y:h*0.42}];
    }else if(sub==='narrowIso' || sub==='tallIso'){
      const h=size*rnd(r,0.92,1.24),half=size*rnd(r,0.18,0.34); pts=[{x:0,y:-h*0.56},{x:-half,y:h*0.44},{x:half,y:h*0.44}];
    }else{
      const h=size*rnd(r,0.62,0.92),half=size*rnd(r,0.46,0.82); pts=[{x:0,y:-h*0.62},{x:-half,y:h*0.38},{x:half,y:h*0.38}];
    }
    return rotatePts(pts,0,0,rotation);
  }
  function rotatePts(pts,cx,cy,deg){const th=degToRad(deg),c=Math.cos(th),s=Math.sin(th);return pts.map(p=>({x:cx+(p.x-cx)*c-(p.y-cy)*s,y:cy+(p.x-cx)*s+(p.y-cy)*c}));}
  function shapeSpec(r,type,cx,cy,size,rotation=0,opts={}){
    if(type==='Circle'){
      const aspect=opts.aspect||1, major=size*Math.sqrt(aspect), minor=major/aspect, pts=ellipsePolygon(cx,cy,major,minor,rotation,56);
      return {type,kind:'ellipse',cx,cy,major,minor,rotation,pts,svg:`<ellipse cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" rx="${(major/2).toFixed(2)}" ry="${(minor/2).toFixed(2)}" transform="rotate(${rotation.toFixed(2)} ${cx.toFixed(2)} ${cy.toFixed(2)})"/>`};
    }
    if(type==='Triangle'){
      const pts=makeTriangleLocal(r,size,rotation,opts.profile||'varied').map(p=>({x:p.x+cx,y:p.y+cy}));
      return {type,kind:'poly',cx,cy,rotation,pts,svg:pathPoly(pts)};
    }
    const aspect=opts.aspect||1,w=size*Math.sqrt(aspect),h=size/Math.sqrt(aspect),pts=rotatedRect(cx,cy,w,h,rotation);
    return {type,kind:'poly',cx,cy,rotation,aspect,pts,svg:pathPoly(pts)};
  }
  function refreshSpec(spec){
    if(spec.kind==='ellipse') spec.svg=`<ellipse cx="${spec.cx.toFixed(2)}" cy="${spec.cy.toFixed(2)}" rx="${(spec.major/2).toFixed(2)}" ry="${(spec.minor/2).toFixed(2)}" transform="rotate(${Number(spec.rotation||0).toFixed(2)} ${spec.cx.toFixed(2)} ${spec.cy.toFixed(2)})"/>`;
    else spec.svg=pathPoly(spec.pts);
    return spec;
  }
  function cloneSpec(spec){return JSON.parse(JSON.stringify(spec));}
  function boundsOfPts(pts){let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;for(const p of pts){if(p.x<minX)minX=p.x;if(p.y<minY)minY=p.y;if(p.x>maxX)maxX=p.x;if(p.y>maxY)maxY=p.y;}return{minX,minY,maxX,maxY,width:maxX-minX,height:maxY-minY};}
  function groupBounds(specs){let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;for(const s of specs){const b=boundsOfPts(s.pts);if(b.minX<minX)minX=b.minX;if(b.minY<minY)minY=b.minY;if(b.maxX>maxX)maxX=b.maxX;if(b.maxY>maxY)maxY=b.maxY;}return{minX,minY,maxX,maxY,width:maxX-minX,height:maxY-minY};}
  function translateSpec(spec,dx,dy){spec.cx+=dx;spec.cy+=dy;spec.pts=spec.pts.map(p=>({x:p.x+dx,y:p.y+dy}));return refreshSpec(spec);}
  function rotateSpecProper(spec,cx,cy,deg){const th=degToRad(deg),c=Math.cos(th),s=Math.sin(th);const ocx=spec.cx, ocy=spec.cy; spec.cx=cx+(ocx-cx)*c-(ocy-cy)*s; spec.cy=cy+(ocx-cx)*s+(ocy-cy)*c; spec.pts=spec.pts.map(p=>({x:cx+(p.x-cx)*c-(p.y-cy)*s,y:cy+(p.x-cx)*s+(p.y-cy)*c})); if(Number.isFinite(spec.rotation)) spec.rotation=norm(spec.rotation+deg,360); return refreshSpec(spec); }
  function scaleSpec(spec,s,originX=0,originY=0){spec.cx=originX+(spec.cx-originX)*s;spec.cy=originY+(spec.cy-originY)*s;spec.pts=spec.pts.map(p=>({x:originX+(p.x-originX)*s,y:originY+(p.y-originY)*s}));if(Number.isFinite(spec.major))spec.major*=s;if(Number.isFinite(spec.minor))spec.minor*=s;return refreshSpec(spec);}
  function fitSpecsToStage(specs,pad=STAGE.pad,minDim=18){const b=groupBounds(specs),availW=Math.max(1,STAGE.width-2*pad),availH=Math.max(1,STAGE.height-2*pad);const s=Math.min(availW/Math.max(1e-6,b.width),availH/Math.max(1e-6,b.height));const tx=STAGE.width/2-s*(b.minX+b.maxX)/2, ty=STAGE.height/2-s*(b.minY+b.maxY)/2; for(const spec of specs){ scaleSpec(spec,s,0,0); translateSpec(spec,tx,ty); } let okay=true; for(const spec of specs){ const bb=boundsOfPts(spec.pts); if(Math.min(bb.width,bb.height)<minDim) okay=false; } return {specs, scale:s, ok:okay}; }
  function applyGroupRotation(specs,deg){const b=groupBounds(specs),cx=(b.minX+b.maxX)/2,cy=(b.minY+b.maxY)/2; for(const s of specs) rotateSpecProper(s,cx,cy,deg); return specs; }
  function specGeometry(spec){return{polygonWorld:spec.pts.flatMap(p=>[p.x,p.y]),centroidWorld:{x:spec.cx,y:spec.cy},areaWorld:polygonArea(spec.pts),diagonalWorld:Math.hypot(Math.max(...spec.pts.map(p=>p.x))-Math.min(...spec.pts.map(p=>p.x)),Math.max(...spec.pts.map(p=>p.y))-Math.min(...spec.pts.map(p=>p.y)))};}
  function relationResult(a,b){return ShapeRelationshipAnalysis&&ShapeRelationshipAnalysis.classifyPair?ShapeRelationshipAnalysis.classifyPair(specGeometry(a),specGeometry(b)):null;}
  function itemFromSpec(spec,itemId){const area=polygonArea(spec.pts),match={sizeCssPx:Math.sqrt(area),referencePolygon:spec.pts,referenceCenter:{x:spec.cx,y:spec.cy}}; if(spec.type==='Circle'){const aspect=spec.major/spec.minor; match.aspectRatio=aspect; match.rotation=aspect>=1.12?{defined:true,degrees:norm(spec.rotation,180),periodDegrees:180,mode:'ellipse-long-axis-180'}:{defined:false,degrees:null,periodDegrees:null,mode:'round'}; } else if(spec.type==='Square'){ const aspect=spec.aspect||1; match.aspectRatio=aspect; const period=aspect>1.12?180:90; match.rotation={defined:true,degrees:norm(spec.rotation||0,period),periodDegrees:period,mode:period===180?'rectangle-long-axis-180':'square-side-axis-90'}; } else { match.aspectRatio=null; match.triangleSideRatio=triangleSideRatio(spec.pts); match.rotation=triangleRotationDescriptor(spec.pts); } return {itemId,targetType:spec.type,match,referenceCenter:{x:spec.cx,y:spec.cy}}; }
  function weighted(r,items,weightFn){let total=0;const ws=items.map(x=>{const w=Math.max(.0001,Number(weightFn(x))||1);total+=w;return w;});let q=r()*total;for(let i=0;i<items.length;i++){q-=ws[i];if(q<=0)return items[i];}return items[items.length-1];}
  function countFrom(o,path){let x=o;for(const p of path){if(!x)return 0;x=x[p];}return Number(x)||0;}
  function coverageContext(ctx){ctx=ctx||{};return { shapeCounts:ctx.shapeCounts||{}, practice:ctx.practice||{}, direction:ctx.direction||{}, relationships:ctx.relationships||{}, completed3D:Number(ctx.completed3D)||0, formCounts:ctx.formCounts||{} };}
  function choose2DFamily(r,ctx,profile){ const items=profile==='simple'?['primitive','direction','corner']:profile==='varied'?['primitive','relationship','direction','corner','composition2d']:['primitive','relationship','direction','corner','composition2d']; return weighted(r,items,f=>{ let under=1; if(f==='direction') under=1/(1+countFrom(ctx,['direction','runCount'])/50); else if(f==='corner') under=1/(1+countFrom(ctx,['practice','cornerCount'])/30); else if(f==='relationship'||f==='composition2d') under=1/(1+countFrom(ctx,['relationships','totalRelationships'])/20); else under=1/(1+(countFrom(ctx,['shapeCounts','Triangle'])+countFrom(ctx,['shapeCounts','Square'])+countFrom(ctx,['shapeCounts','Circle']))/120); return .7+.6*under; }); }
  function primitiveSize(r,profile){ const bands=profile==='simple'?[[44,66],[64,92],[90,116]]:profile==='full'?[[24,46],[44,80],[78,116],[112,150]]:[[34,58],[56,92],[90,128]]; return rangeFromBand(r,bands); }
  function primitiveAspectMax(profile,type){ if(type==='Square') return profileValue(profile,2,3,4); if(type==='Circle') return profileValue(profile,1.8,2.5,3.3); return 1; }
  function primitiveTarget(r,profile='varied',forcedType,features={}){ if(forcedType==='Arch')return archTarget(r,profile,features); if(forcedType==='SCurve')return sCurveTarget(r,profile,features); if(forcedType==='Spiral')return spiralTarget(r,profile,features); if(forcedType==='Figure8')return figureEightTarget(r,profile,features); if(forcedType==='ParallelLines')return parallelLinesTarget(r,profile,features); const targetType=forcedType||pick(r,SHAPES), size=Number.isFinite(features.sizeCssPx)?features.sizeCssPx:primitiveSize(r,profile); let svg='', match={sizeCssPx:size}, label=''; if(targetType==='Square'){ const aspect=Number.isFinite(features.aspectRatio)?Math.max(1,Math.min(primitiveAspectMax(profile,'Square'),features.aspectRatio)):logUniform(r,1,primitiveAspectMax(profile,'Square')), rotation=Number.isFinite(features.rotationDeg)?features.rotationDeg:rnd(r,0,180), pts=rotatedRect(110,90,size*Math.sqrt(aspect),size/Math.sqrt(aspect),rotation), period=aspect>1.12?180:90; match.sizeCssPx=Math.sqrt(polygonArea(pts)); match.aspectRatio=aspect; match.rotation={defined:true,degrees:norm(rotation,period),periodDegrees:period,mode:period===180?'rectangle-long-axis-180':'square-side-axis-90'}; match.referencePolygon=pts; svg=svgWrap(pathPoly(pts)); label=aspect>1.14?'Draw this rectangle':'Draw this square'; }
    else if(targetType==='Circle'){ const aspect=Number.isFinite(features.aspectRatio)?Math.max(1,Math.min(primitiveAspectMax(profile,'Circle'),features.aspectRatio)):logUniform(r,1,primitiveAspectMax(profile,'Circle')), major=size*Math.sqrt(aspect), minor=major/aspect, rotation=aspect>=1.08?(Number.isFinite(features.rotationDeg)?features.rotationDeg:rnd(r,0,180)):0; match.sizeCssPx=Math.sqrt(Math.PI*(major/2)*(minor/2)); match.aspectRatio=aspect; match.rotation=aspect>=1.12?{defined:true,degrees:norm(rotation,180),periodDegrees:180,mode:'ellipse-long-axis-180'}:{defined:false,degrees:null,periodDegrees:null,mode:'round'}; match.referencePolygon=ellipsePolygon(110,90,major,minor,rotation,64); svg=svgWrap(`<ellipse cx="110" cy="90" rx="${(major/2).toFixed(2)}" ry="${(minor/2).toFixed(2)}" transform="rotate(${rotation.toFixed(2)} 110 90)"/>`); label=aspect>=1.12?'Draw this ellipse':'Draw this circle'; }
    else { const rotation=Number.isFinite(features.rotationDeg)?features.rotationDeg:rnd(r,0,360), subtype=features.subtype==='equilateral'?'equilateral':features.subtype==='narrow-tall'?'narrowIso':features.subtype==='broad-flat'?'broadIso':undefined; const pts=makeTriangleLocal(r,size,rotation,profile,subtype).map(p=>({x:p.x+110,y:p.y+90})); match.sizeCssPx=Math.sqrt(polygonArea(pts)); match.aspectRatio=null; match.triangleSideRatio=triangleSideRatio(pts); match.rotation=triangleRotationDescriptor(pts); match.referencePolygon=pts; svg=svgWrap(pathPoly(pts)); label='Draw this triangle'; }
    return {family:'primitive',targetType,reference:{stage:STAGE,svg,contours:[{closed:true,points:match.referencePolygon}]},match,instruction:label}; }
  // Arch: one open curve. rise <= .5 span is a circular segment (shallow arc up to a semicircle);
  // taller arches are a semicircle on straight legs. Rotation 0 has the apex pointing up.
  const ARCH_MAX_HEIGHT=125,ARCH_SAMPLE_STEP=2.5;
  function resamplePath(pts,step){const out=[pts[0]];let carry=0;for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],len=Math.hypot(b.x-a.x,b.y-a.y);if(len<1e-9)continue;let at=step-carry;while(at<=len+1e-9){const t=at/len;out.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});at+=step;}carry=len-(at-step);}const last=pts[pts.length-1],tail=out[out.length-1];if(Math.hypot(last.x-tail.x,last.y-tail.y)>1e-6)out.push({x:last.x,y:last.y});return out;}
  function archPath(span,riseRatio){
    const c=span/2,h=riseRatio*span,raw=[];
    if(riseRatio<=.5){const R=(c*c+h*h)/(2*h),a=Math.asin(Math.min(1,c/R)),n=Math.max(12,Math.ceil(2*a*R/ARCH_SAMPLE_STEP));for(let i=0;i<=n;i++){const t=-a+2*a*i/n;raw.push({x:R*Math.sin(t),y:(R-h)-R*Math.cos(t)});}}
    else{const legs=h-c,n=Math.max(12,Math.ceil(Math.PI*c/ARCH_SAMPLE_STEP));raw.push({x:-c,y:0});for(let i=0;i<=n;i++){const u=Math.PI-Math.PI*i/n;raw.push({x:c*Math.cos(u),y:-legs-c*Math.sin(u)});}raw.push({x:c,y:0});}
    return resamplePath(raw,ARCH_SAMPLE_STEP);
  }
  function archSizeBands(profile){return profileValue(profile,[[60,84],[84,108],[108,132]],[[44,70],[70,104],[104,136]],[[34,62],[62,100],[100,142]]);}
  function archRiseRange(profile){return profileValue(profile,[.22,.55],[.14,.8],[.12,.95]);}
  function archTarget(r,profile='varied',features={}){
    const span=Number.isFinite(features.sizeCssPx)?features.sizeCssPx:rangeFromBand(r,archSizeBands(profile));
    const range=archRiseRange(profile),wanted=Number.isFinite(features.riseRatio)?features.riseRatio:logUniform(r,range[0],range[1]);
    const rise=Math.max(.08,Math.min(wanted,ARCH_MAX_HEIGHT/span)),rotation=norm(Number.isFinite(features.rotationDeg)?features.rotationDeg:rnd(r,0,360),360);
    const local=archPath(span,rise),b0=boundsOfPts(local),mid={x:(b0.minX+b0.maxX)/2,y:(b0.minY+b0.maxY)/2};
    const turned=rotatePts(local.map(p=>({x:p.x-mid.x,y:p.y-mid.y})),0,0,rotation),b1=boundsOfPts(turned),cx=(b1.minX+b1.maxX)/2,cy=(b1.minY+b1.maxY)/2;
    // Like straight lines, an arch has a start: the dot marks the foot to begin from.
    const reversed=typeof features.reverse==='boolean'?features.reverse:r()<.5;
    const points=turned.map(p=>({x:p.x-cx+110,y:p.y-cy+90})),height=rise*span;
    if(reversed)points.reverse();
    const start=points[0],marker=`<circle cx="${start.x.toFixed(2)}" cy="${start.y.toFixed(2)}" r="4" fill="currentColor" stroke="none"/>`;
    const svg=svgWrap(`<path d="M ${points.map(p=>`${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' L ')}"/>${marker}`);
    return {family:'primitive',targetType:'Arch',reference:{stage:STAGE,svg,contours:[{closed:false,points},{closed:false,marker:true,points:[{x:start.x,y:start.y}]}]},match:{sizeCssPx:span,riseRatio:rise,aspectRatio:Math.max(span,height)/Math.min(span,height),rotation:{defined:true,degrees:rotation,periodDegrees:360,mode:'arch-apex-360'},referenceCenter:{x:110,y:90}},instruction:'Draw this arch from the dot'};
  }
  // Pattern prompts (S-curve, spiral, figure-8, parallel lines). A raw path is resampled like an arch, then centred on the
  // stage centre and shrunk only if it is larger than the padded stage (176 x 136).
  function fitPatternPoints(raw){const b=boundsOfPts(raw),cx=(b.minX+b.maxX)/2,cy=(b.minY+b.maxY)/2,scale=Math.min(1,176/Math.max(1e-9,b.width),136/Math.max(1e-9,b.height));return raw.map(p=>({x:110+(p.x-cx)*scale,y:90+(p.y-cy)*scale}));}
  function pathD(points){return `M ${points.map(p=>`${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' L ')}`;}
  function dotSvg(p){return `<circle cx="${p.x.toFixed(2)}" cy="${p.y.toFixed(2)}" r="4" fill="currentColor" stroke="none"/>`;}
  // S-curve: two round arcs of equal curvature joined in the middle (like the letter S). The heading turns from +bend to -bend
  // over the first half and back over the second half, so the bend radius never gets small: it reads as a curve, not a Z.
  // Like an arch, it has a start dot at one end.
  function sCurveRaw(bendDeg){
    const t0=degToRad(bendDeg),n=120;let x=0,y=0;const raw=[{x,y}];
    for(let i=0;i<n;i++){const u=(i+.5)/n,th=u<=.5?t0*(1-4*u):t0*(4*u-3);x+=Math.cos(th)/n;y+=Math.sin(th)/n;raw.push({x,y});}
    return raw;
  }
  function sCurveTarget(r,profile='varied',features={}){
    const L=Number.isFinite(features.sizeCssPx)?features.sizeCssPx:rnd(r,56,176);
    let bend=Number.isFinite(features.bendDeg)?features.bendDeg:rnd(r,30,110);
    const rotation=norm(Number.isFinite(features.rotationDeg)?features.rotationDeg:rnd(r,0,360),360), reversed=typeof features.reverse==='boolean'?features.reverse:r()<.5;
    // Scale the curve to width L and report its depth. A curve shallower than 24 px is bent further (a plain line would pass).
    const shape=b=>{const raw=sCurveRaw(b),bb=boundsOfPts(raw),k=L/Math.max(1e-9,bb.width);return{raw:raw.map(p=>({x:p.x*k,y:p.y*k})),depth:bb.height*k};};
    let built=shape(bend);
    while(built.depth<24&&bend<110&&!Number.isFinite(features.bendDeg)){bend+=3;built=shape(bend);}
    const points=fitPatternPoints(rotatePts(resamplePath(built.raw,ARCH_SAMPLE_STEP),0,0,rotation));
    if(reversed)points.reverse();
    const start=points[0];
    return {family:'primitive',targetType:'SCurve',reference:{stage:STAGE,svg:svgWrap(`<path d="${pathD(points)}"/>${dotSvg(start)}`),contours:[{closed:false,points},{closed:false,marker:true,points:[{x:start.x,y:start.y}]}]},match:{sizeCssPx:L,bendDeg:bend,depthRatio:built.depth/L,rotation:{defined:true,degrees:rotation,periodDegrees:360,mode:'scurve-axis-360'},referenceCenter:{x:110,y:90}},instruction:'Draw this S-curve from the dot'};
  }
  // Spiral: an Archimedean spiral from an inner ring out to an outer ring. The dot marks one end.
  function spiralTarget(r,profile='varied',features={}){
    const R=Number.isFinite(features.sizeCssPx)?features.sizeCssPx/2:rnd(r,26,68);
    // The ring gap scales with size (at least 16 px). The inner radius is pulled in so that at least one turn fits,
    // and turns are clamped so the gap between rings never drops below that gap; a wrong ring then cannot pass.
    const gap=Math.max(16,0.4*R), r0=Math.min(rnd(r,4,14),R-gap);
    const turns=Math.min(rnd(r,1.0,4.0),(R-r0)/gap);
    const dir=r()<.5?1:-1, theta0=rnd(r,0,360), reversed=typeof features.reverse==='boolean'?features.reverse:r()<.5;
    const raw=[];for(let i=0;i<=160;i++){const u=i/160,rad=r0+(R-r0)*u,th=degToRad(theta0)+dir*turns*2*Math.PI*u;raw.push({x:rad*Math.cos(th),y:rad*Math.sin(th)});}
    const points=fitPatternPoints(resamplePath(raw,ARCH_SAMPLE_STEP));
    if(reversed)points.reverse();
    const start=points[0];
    return {family:'primitive',targetType:'Spiral',reference:{stage:STAGE,svg:svgWrap(`<path d="${pathD(points)}"/>${dotSvg(start)}`),contours:[{closed:false,points},{closed:false,marker:true,points:[{x:start.x,y:start.y}]}]},match:{sizeCssPx:2*R,turns,direction:dir,rotation:{defined:false,degrees:null,periodDegrees:null,mode:'spiral'},referenceCenter:{x:110,y:90}},instruction:'Draw this spiral from the dot'};
  }
  // Figure-8: a path that crosses itself once. The dot sits on the crossing, where the stroke starts and ends.
  function figureEightTarget(r,profile='varied',features={}){
    const A=rnd(r,22,76), w=Number.isFinite(features.aspectRatio)?features.aspectRatio:logUniform(r,1.2,4.2), B=Math.max(28,2*A/w);
    const rotation=norm(Number.isFinite(features.rotationDeg)?features.rotationDeg:rnd(r,0,360),360);
    const raw=[];for(let i=0;i<=120;i++){const t=2*Math.PI*i/120;raw.push({x:A*Math.sin(t),y:(B/2)*Math.sin(2*t)});}
    const points=fitPatternPoints(rotatePts(resamplePath(raw,ARCH_SAMPLE_STEP),0,0,rotation));
    // Set the last point to the first only after all resampling, rotating and fitting, so the two are exactly equal.
    const start={x:points[0].x,y:points[0].y};
    points[points.length-1]={x:start.x,y:start.y};
    return {family:'primitive',targetType:'Figure8',reference:{stage:STAGE,svg:svgWrap(`<path d="${pathD(points)}"/>${dotSvg(start)}`),contours:[{closed:false,points},{closed:false,marker:true,points:[{x:start.x,y:start.y}]}]},match:{sizeCssPx:2*A,aspectRatio:2*A/B,rotation:{defined:true,degrees:rotation,periodDegrees:180,mode:'figure8-axis-180'},referenceCenter:{x:110,y:90}},instruction:'Draw this figure-8 from the dot'};
  }
  // Parallel lines: N separate straight strokes of equal length, evenly spaced, turned as one block. No start dot.
  // Spacing is never below 16 px and never below 14% of the block's diagonal (the scoring tolerance), so the lines stay distinct.
  function parallelBlock(n,len,gap,theta){
    const th=degToRad(theta),c=Math.cos(th),s=Math.sin(th),lines=[];
    for(let i=0;i<n;i++){const y=(i-(n-1)/2)*gap;lines.push([[-len/2,y],[len/2,y]].map(([x,yy])=>({x:x*c-yy*s,y:x*s+yy*c})));}
    const b=boundsOfPts(lines.flat());
    return {lines,fits:b.width<=176&&b.height<=136};
  }
  function parallelLinesTarget(r,profile='varied',features={}){
    const wantedN=Number.isInteger(features.lineCount)?features.lineCount:2+Math.floor(r()*6);
    let gap=rnd(r,16,52);
    const wantedLen=rnd(r,40,176), theta=norm(rnd(r,0,180),180);
    gap=Math.min(gap,112/(wantedN-1));
    let n=wantedN,len=wantedLen,block=parallelBlock(n,len,gap,theta),b=boundsOfPts(block.lines.flat());
    while(!(block.fits&&gap>=0.14*Math.hypot(b.width,b.height))){
      if(len>40)len-=4; else if(n>2)n-=1; else break;
      block=parallelBlock(n,len,gap,theta); b=boundsOfPts(block.lines.flat());
    }
    const dx=110-(b.minX+b.maxX)/2,dy=90-(b.minY+b.maxY)/2;
    const lines=block.lines.map(l=>l.map(p=>({x:p.x+dx,y:p.y+dy})));
    // N open two-point contours and no marker: the evaluator grades all the strokes together.
    return {family:'primitive',targetType:'ParallelLines',reference:{stage:STAGE,svg:svgWrap(lines.map(l=>`<path d="${pathD(l)}"/>`).join('')),contours:lines.map(points=>({closed:false,points}))},match:{sizeCssPx:len,lineCount:n,spacingCssPx:gap,rotation:{defined:true,degrees:theta,periodDegrees:180,mode:'parallel-axis-180'},referenceCenter:{x:110,y:90}},instruction:'Draw these parallel lines'};
  }
  function relationshipTarget(r,profile='varied',structure){
    const relation=structure&&structure.relation||pick(r,['contains','overlaps','touches']);
    const aType=structure&&structure.aType||pick(r,SHAPES);
    const bType=structure&&structure.bType||pick(r,SHAPES);
    const outerFirst=relation==='contains';
    let a,b,ok=false;
    const attempts=48;
    if(relation==='contains'){
      for(let i=0;i<attempts&&!ok;i++){
        const outerSize=profileValue(profile,108,116,124), innerSize=profileValue(profile,26+r()*10,28+r()*14,24+r()*24);
        a=shapeSpec(r,aType,0,0,outerSize,rnd(r,0,180),{aspect:aType==='Square'?logUniform(r,1,primitiveAspectMax(profile,'Square')):aType==='Circle'?logUniform(r,1,primitiveAspectMax(profile,'Circle')):undefined,profile});
        b=shapeSpec(r,bType,0,0,innerSize,rnd(r,0,180),{aspect:bType==='Square'?logUniform(r,1,primitiveAspectMax(profile,'Square')):bType==='Circle'?logUniform(r,1,primitiveAspectMax(profile,'Circle')):undefined,profile});
        const theta=rnd(r,0,360), radius=rnd(r,0,Math.max(6,outerSize*0.22));
        translateSpec(b,Math.cos(degToRad(theta))*radius,Math.sin(degToRad(theta))*radius);
        const fitSpecs=[cloneSpec(a),cloneSpec(b)]; fitSpecsToStage(fitSpecs,22,18);
        const got=relationResult(fitSpecs[0],fitSpecs[1]); if(got&&got.relation==='contains'&&got.container==='a'){ a=fitSpecs[0]; b=fitSpecs[1]; ok=true; }
      }
    } else {
      for(let i=0;i<attempts&&!ok;i++){
        const theta=rnd(r,0,360);
        a=shapeSpec(r,aType,0,0,primitiveSize(r,profile)*profileValue(profile,0.8,0.9,1),rnd(r,0,180),{aspect:aType==='Square'?logUniform(r,1,primitiveAspectMax(profile,'Square')):aType==='Circle'?logUniform(r,1,primitiveAspectMax(profile,'Circle')):undefined,profile});
        b=shapeSpec(r,bType,0,0,primitiveSize(r,profile)*profileValue(profile,0.8,0.9,1),rnd(r,0,180),{aspect:bType==='Square'?logUniform(r,1,primitiveAspectMax(profile,'Square')):bType==='Circle'?logUniform(r,1,primitiveAspectMax(profile,'Circle')):undefined,profile});
        const distances=[]; const maxD=relation==='touches'?120:90; const minD=relation==='touches'?10:5; for(let d=minD;d<=maxD;d+=2) distances.push(d); if(r()<0.5) distances.reverse();
        for(const d of distances){ const aa=cloneSpec(a), bb=cloneSpec(b); translateSpec(bb,Math.cos(degToRad(theta))*d,Math.sin(degToRad(theta))*d); const specs=[aa,bb]; fitSpecsToStage(specs,22,16); const got=relationResult(specs[0],specs[1]); if(!got) continue; if(got.relation===relation){ if(relation==='overlaps' && !(got.smallerAreaRatio>=0.08&&got.smallerAreaRatio<=0.76)) continue; a=specs[0]; b=specs[1]; ok=true; break; } }
      }
    }
    if(!ok){ a=shapeSpec(r,aType,80,90,80,rnd(r,0,180),{aspect:aType==='Square'?1.4:aType==='Circle'?1.4:undefined,profile}); b=shapeSpec(r,bType,140,90,60,rnd(r,0,180),{aspect:bType==='Square'?1.3:bType==='Circle'?1.25:undefined,profile}); }
    const items=[itemFromSpec(a,'i0'), itemFromSpec(b,'i1')];
    const referenceA=specGeometry(a), referenceB=specGeometry(b);
    const got=relationResult(a,b);
    const match={relation,aType,bType,referenceA,referenceB,itemMatches:[items[0].match,items[1].match],itemCenters:[items[0].referenceCenter,items[1].referenceCenter],smallerAreaRatio:got&&got.smallerAreaRatio||null,centerDistance:Math.hypot(items[0].referenceCenter.x-items[1].referenceCenter.x,items[0].referenceCenter.y-items[1].referenceCenter.y)};
    const instruction=relation==='contains'?`Draw a ${friendly(aType)} containing a ${friendly(bType)}`:relation==='overlaps'?`Draw an overlapping ${friendly(aType)} and ${friendly(bType)}`:`Draw a ${friendly(aType)} touching a ${friendly(bType)}`;
    return {family:'relationship',targetType:`${aType}|${relation}|${bType}`,items,reference:{stage:STAGE,svg:svgWrap(a.svg+b.svg)},match,instruction};
  }
  function directionTarget(r,profile='varied',features={}){ const angle=Number.isInteger(features.orientationBin)?(features.orientationBin*15+7.5):rnd(r,0,360), lengthBin=features.lengthBin, length=Number.isFinite(features.lengthCssPx)?features.lengthCssPx:(Number.isInteger(lengthBin)?rnd(r,[[52,72],[72,108],[108,profile==='simple'?112:profile==='varied'?128:150]][lengthBin][0],[[52,72],[72,108],[108,profile==='simple'?112:profile==='varied'?128:150]][lengthBin][1]):rangeFromBand(r,profile==='simple'?[[34,56],[54,80],[78,112]]:profile==='full'?[[22,44],[42,76],[74,108],[104,156]]:[[28,52],[50,94],[92,134]])), th=degToRad(angle), dx=Math.cos(th)*length/2, dy=Math.sin(th)*length/2, a={x:110-dx,y:90-dy}, b={x:110+dx,y:90+dy}, marker=`<circle cx="${a.x.toFixed(2)}" cy="${a.y.toFixed(2)}" r="4" fill="currentColor" stroke="none"/>`; return {family:'direction',category:'line',targetType:'StraightRun',reference:{stage:STAGE,svg:svgWrap(`<line x1="${a.x.toFixed(2)}" y1="${a.y.toFixed(2)}" x2="${b.x.toFixed(2)}" y2="${b.y.toFixed(2)}"/>${marker}`),contours:[{closed:false,points:[a,b]},{closed:false,marker:true,points:[a]}]},match:{angleDeg:norm(angle,360),lengthCssPx:length},instruction:'Draw this line from the dot outward'}; }
  function cornerTarget(r,profile='varied',features={}){ const angle=Number.isInteger(features.angleBin)?Math.min(160,20+features.angleBin*14+7):rnd(r,profile==='simple'?30:profile==='full'?12:20,profile==='simple'?150:profile==='full'?168:160), bands=profile==='simple'?[[0.9,1.12],[0.72,1.35]]:profile==='full'?[[0.5,0.82],[0.82,1.18],[1.18,2.1]]:[[0.6,0.9],[0.9,1.15],[1.15,1.75]], ratioRange=pick(r,bands), ratio=Number.isInteger(features.ratioBin)?[.68,1,1.5][features.ratioBin]:rnd(r,ratioRange[0],ratioRange[1]), overall=Number.isFinite(features.overallScaleCssPx)?features.overallScaleCssPx:(Number.isInteger(features.sizeBin)?[118,145,174][features.sizeBin]:rangeFromBand(r,profile==='simple'?[[128,150],[146,166]]:profile==='full'?[[90,112],[108,134],[130,168],[166,196]]:[[104,128],[122,150],[146,172],[164,184]])), orientation=Number.isInteger(features.orientationBin)?features.orientationBin*15+7.5:rnd(r,0,360), theta=degToRad(orientation), l1=overall*(ratio/(1+ratio)), l2=overall*(1/(1+ratio)), c={x:110,y:105}, a={x:c.x-l1*Math.cos(theta),y:c.y-l1*Math.sin(theta)}, out=theta+degToRad(angle-180), b={x:c.x+l2*Math.cos(out),y:c.y+l2*Math.sin(out)}; return {family:'corner',category:'angle',targetType:'Corner',reference:{stage:STAGE,svg:svgWrap(`<path d="M ${a.x.toFixed(2)} ${a.y.toFixed(2)} L ${c.x.toFixed(2)} ${c.y.toFixed(2)} L ${b.x.toFixed(2)} ${b.y.toFixed(2)}"/><circle cx="${a.x.toFixed(2)}" cy="${a.y.toFixed(2)}" r="4" fill="currentColor" stroke="none"/>`),contours:[{closed:false,points:[a,c,b]},{closed:false,marker:true,points:[{x:a.x,y:a.y}]}]},match:{angleDeg:angle,orientationDeg:norm(orientation,360),leftLegCssPx:l1,rightLegCssPx:l2,legRatio:l1/l2,overallScaleCssPx:overall,legLengths:[l1,l2]},instruction:'Draw this corner in one continuous stroke from the dot'}; }
  function makePairLocal(r,types,profile,options={}){ const [aType,bType]=types; const sizeA=primitiveSize(r,profile), sizeB=primitiveSize(r,profile), a=shapeSpec(r,aType,0,0,sizeA,rnd(r,0,180),{aspect:aType==='Square'?logUniform(r,1,primitiveAspectMax(profile,'Square')):aType==='Circle'?logUniform(r,1,primitiveAspectMax(profile,'Circle')):undefined,profile}), b=shapeSpec(r,bType,0,0,sizeB,rnd(r,0,180),{aspect:bType==='Square'?logUniform(r,1,primitiveAspectMax(profile,'Square')):bType==='Circle'?logUniform(r,1,primitiveAspectMax(profile,'Circle')):undefined,profile}); const theta=rnd(r,0,360), sep=rangeFromBand(r,[[70,92],[92,118],[118,150]]); translateSpec(a,-Math.cos(degToRad(theta))*sep/2,-Math.sin(degToRad(theta))*sep/2); translateSpec(b,Math.cos(degToRad(theta))*sep/2,Math.sin(degToRad(theta))*sep/2); return [a,b]; }
  function composition2DTarget(r,profile='full',structure){
    const triple=structure&&structure.count===3 || (!structure && profile==='full' && r()<0.62);
    const recipe=structure&&structure.recipe || (triple?pick(r,['three-mixed','three-repeat','linear-sweep','bent-chain','outer-two-inner','nested-external']):pick(r,['pair-contrast','pair-repeat','pair-touch','pair-overlap','pair-contains']));
    let specs=[], constraints=[], instruction='Draw these shapes';
    function finalize(specs,pad=20){ if((specs||[]).length>1 && recipe!=='outer-two-inner') applyGroupRotation(specs,rnd(r,0,360)); fitSpecsToStage(specs,pad,14); const items=specs.map((s,i)=>itemFromSpec(s,`i${i}`)); return {specs,items}; }
    if(recipe==='pair-repeat' || recipe==='pair-contrast'){ const same=recipe==='pair-repeat', t0=pick(r,SHAPES), t1=same?t0:pick(r,SHAPES.filter(x=>x!==t0)); specs=makePairLocal(r,[t0,t1],profile); const done=finalize(specs); specs=done.specs; instruction=same?`Draw 2 ${friendly(t0)}s`:`Draw these 2 shapes`; }
    else if(recipe==='pair-touch' || recipe==='pair-overlap' || recipe==='pair-contains'){ const relation=recipe==='pair-touch'?'touches':recipe==='pair-overlap'?'overlaps':'contains'; const rel=relationshipTarget(r,profile,{relation,aType:pick(r,SHAPES),bType:pick(r,SHAPES)}); specs=(rel.items||[]).map((it,idx)=>{ if(idx===0){ return {type:it.targetType,kind:'poly',cx:0,cy:0,pts:[],rotation:0}; } return null; }); return {family:'composition2d',targetType:(rel.items||[]).map(i=>i.targetType).join('+'),items:rel.items,constraints:[{type:'relation',a:'i0',b:'i1',relation}],layout:{centers:rel.items.map(i=>({itemId:i.itemId,x:i.referenceCenter.x,y:i.referenceCenter.y}))},reference:rel.reference,match:{itemCount:2},instruction:relation==='contains'?'Draw 2 shapes · one contains the other':relation==='overlaps'?'Draw 2 overlapping shapes':'Draw 2 touching shapes'}; }
    else if(recipe==='three-repeat'){ const type=pick(r,SHAPES); const axis=rnd(r,0,360), step=rangeFromBand(r,[[34,48],[46,62],[60,80]]), base=[-1,0,1]; const sizeBands=[primitiveSize(r,profile)*0.8, primitiveSize(r,profile), primitiveSize(r,profile)*1.15]; for(let i=0;i<3;i++){ const off=base[i]*step; specs.push(shapeSpec(r,type,Math.cos(degToRad(axis))*off,Math.sin(degToRad(axis))*off,sizeBands[i],rnd(r,0,180),{aspect:type==='Square'?logUniform(r,1,primitiveAspectMax(profile,'Square')):type==='Circle'?logUniform(r,1,primitiveAspectMax(profile,'Circle')):undefined,profile})); } instruction=`Draw 3 ${friendly(type)}s with varied size/rotation`; const done=finalize(specs); specs=done.specs; }
    else if(recipe==='linear-sweep'){ const axis=rnd(r,0,360), step=rangeFromBand(r,[[38,52],[50,68],[66,88]]), types=[pick(r,SHAPES),pick(r,SHAPES),pick(r,SHAPES)]; for(let i=0;i<3;i++){ const off=(i-1)*step; specs.push(shapeSpec(r,types[i],Math.cos(degToRad(axis))*off,Math.sin(degToRad(axis))*off,primitiveSize(r,profile)*rnd(r,.72,1.12),rnd(r,0,180),{aspect:types[i]==='Square'?logUniform(r,1,primitiveAspectMax(profile,'Square')):types[i]==='Circle'?logUniform(r,1,primitiveAspectMax(profile,'Circle')):undefined,profile})); } instruction='Draw these 3 shapes'; const done=finalize(specs); specs=done.specs; }
    else if(recipe==='bent-chain'){ const bend=rnd(r,45,150)*(r()<0.5?-1:1), d1=rangeFromBand(r,[[34,50],[48,64],[62,80]]), d2=rangeFromBand(r,[[34,50],[48,64],[62,80]]), axis=rnd(r,0,360), types=[pick(r,SHAPES),pick(r,SHAPES),pick(r,SHAPES)]; const c0={x:-Math.cos(degToRad(axis))*d1,y:-Math.sin(degToRad(axis))*d1}; const c1={x:0,y:0}; const c2={x:Math.cos(degToRad(axis+bend))*d2,y:Math.sin(degToRad(axis+bend))*d2}; [c0,c1,c2].forEach((c,i)=> specs.push(shapeSpec(r,types[i],c.x,c.y,primitiveSize(r,profile)*rnd(r,.72,1.12),rnd(r,0,180),{aspect:types[i]==='Square'?logUniform(r,1,primitiveAspectMax(profile,'Square')):types[i]==='Circle'?logUniform(r,1,primitiveAspectMax(profile,'Circle')):undefined,profile}))); instruction='Draw these 3 shapes'; const done=finalize(specs); specs=done.specs; }
    else if(recipe==='outer-two-inner'){ const outer=shapeSpec(r,pick(r,['Square','Circle']),0,0,profileValue(profile,132,138,146),rnd(r,0,180),{aspect:logUniform(r,1.08,2.0),profile}); const innerA=shapeSpec(r,pick(r,SHAPES),-18,-8,primitiveSize(r,profile)*0.5,rnd(r,0,180),{aspect:1.2,profile}); const innerB=shapeSpec(r,pick(r,SHAPES),18,12,primitiveSize(r,profile)*0.48,rnd(r,0,180),{aspect:1.2,profile}); specs=[outer,innerA,innerB]; fitSpecsToStage(specs,22,14); constraints=[{type:'relation',a:'i0',b:'i1',relation:'contains'},{type:'relation',a:'i0',b:'i2',relation:'contains'}]; instruction=`Draw 3 shapes · 2 inside 1 ${friendly(outer.type)}`; }
    else { const outer=shapeSpec(r,pick(r,['Square','Circle']),0,0,profileValue(profile,126,134,142),rnd(r,0,180),{aspect:logUniform(r,1.0,2.0),profile}); const inner=shapeSpec(r,pick(r,SHAPES),10,-6,primitiveSize(r,profile)*0.48,rnd(r,0,180),{aspect:1.25,profile}); const external=shapeSpec(r,pick(r,SHAPES),86,20,primitiveSize(r,profile)*0.64,rnd(r,0,180),{aspect:1.3,profile}); specs=[outer,inner,external]; applyGroupRotation(specs,rnd(r,0,360)); fitSpecsToStage(specs,20,14); constraints=[{type:'relation',a:'i0',b:'i1',relation:'contains'}]; instruction='Draw 3 shapes'; }
    const items=specs.map((s,i)=>itemFromSpec(s,`i${i}`)); return {family:'composition2d',targetType:items.map(x=>x.targetType).join('+'),items,constraints,layout:{centers:items.map(i=>({itemId:i.itemId,x:i.referenceCenter.x,y:i.referenceCenter.y}))},reference:{stage:STAGE,svg:svgWrap(specs.map(s=>s.svg).join(''))},match:{itemCount:items.length},instruction}; }
  function formTarget(r,seed,formChoice,profile='varied'){ const form=formChoice||pick(r,FORMS), template=FormReference.generate(form,(seed^0x9e3779b9)>>>0,{profile,single:true}), label=form==='TriangularPrism'?'triangular prism':form.toLowerCase(); return {family:'form',targetType:form,reference:{stage:FormReference.STAGE||STAGE,svg:template.svg,template},match:{form,template},instruction:`Draw this ${label}`}; }
  const ALL_FORM_PAIRS=(function(){const out=[];for(let i=0;i<FORMS.length;i++)for(let j=i;j<FORMS.length;j++)out.push([FORMS[i],FORMS[j]]);return out;})();
  function packFormPair(a,b,theta,dist,scaleA,scaleB){ const ta=FormReference.transformTemplate(a,scaleA,-Math.cos(degToRad(theta))*dist/2,-Math.sin(degToRad(theta))*dist/2), tb=FormReference.transformTemplate(b,scaleB,Math.cos(degToRad(theta))*dist/2,Math.sin(degToRad(theta))*dist/2); return [ta,tb]; }
  function formCompositionTarget(r,seed,profile='full',structure){ const pair=structure&&structure.forms||pick(r,ALL_FORM_PAIRS), samePair=pair[0]===pair[1], hasPrism=pair.includes('TriangularPrism'), theta=rnd(r,0,360); let dist=rangeFromBand(r,samePair||hasPrism?[[82,98],[98,118],[118,136]]:[[62,78],[78,98],[98,122]]), scaleRel=pick(r,['balanced','a-larger','b-larger','strong-a','strong-b']); let scaleA=profileValue(profile,.54,.52,.48), scaleB=profileValue(profile,.54,.52,.48); if(scaleRel==='a-larger'){scaleA*=1.18;scaleB*=0.92;} else if(scaleRel==='b-larger'){scaleA*=0.92;scaleB*=1.18;} else if(scaleRel==='strong-a'){scaleA*=1.28;scaleB*=0.82;} else if(scaleRel==='strong-b'){scaleA*=0.82;scaleB*=1.28;} if(samePair){scaleA*=0.92;scaleB*=0.92;} if(hasPrism){scaleA*=0.94;scaleB*=0.94;} const baseA=FormReference.generate(pair[0],(seed^0xA511E9B3)>>>0,{profile,pair:true}), baseB=FormReference.generate(pair[1],(seed^0x63D83595)>>>0,{profile,pair:true}); const [ta,tb]=packFormPair(baseA,baseB,theta,dist,scaleA,scaleB); const items=[{itemId:'f0',form:pair[0],targetType:pair[0],match:{form:pair[0],template:ta},referenceCenter:{x:110-Math.cos(degToRad(theta))*dist/2,y:90-Math.sin(degToRad(theta))*dist/2}},{itemId:'f1',form:pair[1],targetType:pair[1],match:{form:pair[1],template:tb},referenceCenter:{x:110+Math.cos(degToRad(theta))*dist/2,y:90+Math.sin(degToRad(theta))*dist/2}}], dx=items[1].referenceCenter.x-items[0].referenceCenter.x, dy=items[1].referenceCenter.y-items[0].referenceCenter.y; return {family:'formComposition',targetType:`${pair[0]}+${pair[1]}`,items,layout:{dx,dy,angleDeg:theta,separation:dist},reference:{stage:FormReference.STAGE||STAGE,svg:svgWrap(FormReference.renderBody(ta)+FormReference.renderBody(tb))},match:{itemCount:2},instruction:`Draw these 2 forms · ${pair[0]} + ${pair[1]}`}; }
  function chooseStructure(options={}){ const seed=Number.isInteger(options.seed)?options.seed>>>0:seedNow(); const stream=randomStreams(seed); const rBase=stream('family'); const mode=['2d','mixed','3d'].includes(options.mode)?options.mode:'mixed'; const profile=['simple','varied','full'].includes(options.profile)?options.profile:'varied'; const category=['line','shape','angle','arch','pattern','scurve','spiral','figure8','parallel','mixed'].includes(options.category)?options.category:null; const ctx=coverageContext(options.telemetry||{}); if(category==='arch')return{mode:'2d',family:'primitive',category:'shape',targetType:'Arch',features:options.features||{}}; if(category==='pattern')return{mode:'2d',family:'primitive',category:'shape',targetType:pick(rBase,PATTERNS),features:options.features||{}}; const PATTERN_BY_CATEGORY={scurve:'SCurve',spiral:'Spiral',figure8:'Figure8',parallel:'ParallelLines'}; if(PATTERN_BY_CATEGORY[category])return{mode:'2d',family:'primitive',category:'shape',targetType:PATTERN_BY_CATEGORY[category],features:options.features||{}}; if(category==='line')return{mode:'2d',family:'direction',category:'line',features:options.features||{}}; if(category==='angle')return{mode:'2d',family:'corner',category:'angle',features:options.features||{}}; let use3d=mode==='3d'; if(mode==='mixed'){ const completed=Number(ctx.completed3D)||0, base=profile==='simple'?.10:profile==='varied'?.17:.22, p=Math.min(.38, base+.12*(1-Math.exp(-completed/12))); use3d=rBase()<p; } if(category==='shape'&&mode==='2d')use3d=false; if(category==='shape'&&mode==='mixed')use3d=rBase()<0.18; if(category==='mixed'&&mode==='2d')use3d=false; if(use3d){ const forms=profile==='simple'?['Box','TriangularPrism','Cylinder']:FORMS; if(profile==='full'&&rBase()<.28) return {mode:'3d',family:'formComposition',category:'shape',forms:pick(rBase,ALL_FORM_PAIRS),count:2}; const form=weighted(rBase,forms,f=>.75+1/(1+(Number(ctx.formCounts&&ctx.formCounts[f])||0))); return {mode:'3d',family:'form',category:'shape',form}; } let family; if(category==='shape')family=weighted(rBase,profile==='simple'?['primitive']:profile==='varied'?['primitive','relationship','composition2d']:['primitive','relationship','composition2d'],f=>f==='primitive'?1.2:.7); else if(category==='mixed')family=weighted(rBase,profile==='simple'?['direction','corner','primitive']:['direction','corner','primitive','relationship','composition2d'],f=>f==='direction'||f==='corner'?1:0.72); else family=choose2DFamily(rBase,ctx,profile); if(family==='relationship') return {mode:'2d',family:'relationship',category:'shape',relation:pick(rBase,['contains','overlaps','touches']),aType:pick(rBase,SHAPES),bType:pick(rBase,SHAPES)}; if(family==='direction') return {mode:'2d',family:'direction',category:'line',features:options.features||{}}; if(family==='corner') return {mode:'2d',family:'corner',category:'angle',features:options.features||{}}; if(family==='composition2d'){ const count=profile==='full'&&rBase()<.5?3:2; return {mode:'2d',family:'composition2d',category:'shape',count}; } const shape=weighted(rBase,category==='shape'?SHAPES:PRIMITIVES,s=>.82+1/(1+(Number(ctx.shapeCounts&&ctx.shapeCounts[s])||0))); return {mode:'2d',family:'primitive',category:'shape',targetType:shape,features:options.features||{}}; }
  function structuredContours(core){if(core.reference?.contours)return core.reference.contours;const out=[];const addItems=items=>{for(const item of items||[]){if(Array.isArray(item.match?.referencePolygon))out.push({closed:true,points:item.match.referencePolygon});else if(item.match?.template?.vertices&&item.match?.template?.edges)for(const e of item.match.template.edges)out.push({closed:false,points:e.map(i=>item.match.template.vertices[i])});}};if(core.family==='form'&&core.reference?.template){const t=core.reference.template;for(const e of t.edges||[])out.push({closed:false,points:e.map(i=>t.vertices[i])});}else if(core.family==='relationship'||core.family==='composition2d'||core.family==='formComposition')addItems(core.items);return out.length?out:null;}
  function realizeStructure(structure, options={}){ const seed=Number.isInteger(options.seed)?options.seed>>>0:seedNow(); const profile=['simple','varied','full'].includes(options.profile)?options.profile:'varied'; const r=mulberry32(seed), features=structure.features||options.features||{}; let core; if(structure.family==='formComposition') core=formCompositionTarget(r,seed,profile,structure); else if(structure.family==='form') core=formTarget(r,seed,structure.form,profile); else if(structure.family==='relationship') core=relationshipTarget(r,profile,structure); else if(structure.family==='direction') core=directionTarget(r,profile,features); else if(structure.family==='corner') core=cornerTarget(r,profile,features); else if(structure.family==='composition2d') core=composition2DTarget(r,profile,structure); else core=primitiveTarget(r,profile,structure.targetType,features); core.category=structure.category||(['direction'].includes(core.family)?'line':['corner'].includes(core.family)?'angle':'shape'); const contours=structuredContours(core); if(contours)core.reference=Object.assign({},core.reference,{contours});core.mode=structure.mode||core.mode||(core.family==='form'||core.family==='formComposition'?'3d':'2d'); core.generation={version:3,rootSeed:options.rootSeed!=null?options.rootSeed>>>0:seed,realizationSeed:seed>>>0,structure:JSON.parse(JSON.stringify(structure))}; return Object.assign({schemaVersion:3,promptId:id(),seed:options.rootSeed!=null?options.rootSeed>>>0:seed,mode:core.mode,category:core.category,profile,generatedAtMs:Date.now()},core); }
  function generate(options={}){ const seed=Number.isInteger(options.seed)?options.seed>>>0:seedNow(); const profile=['simple','varied','full'].includes(options.profile)?options.profile:'varied'; const mode=['2d','mixed','3d'].includes(options.mode)?options.mode:'mixed'; const structure=options.structure||chooseStructure({seed,mode,profile,telemetry:options.telemetry||{}}); const batchSize=Number.isFinite(options.batchSize)?Math.max(1,Math.min(12,Math.round(options.batchSize))):8; const stream=randomStreams(seed); const candidates=[]; for(let i=0;i<batchSize;i++){ const realizationSeed=mixSeed(seed,mixSeed(hashString('realization'),i+1)); candidates.push(realizeStructure(structure,{seed:realizationSeed,rootSeed:seed,mode,profile})); }
    let selected={target:candidates[0],descriptor:PromptDiversity&&PromptDiversity.describe?PromptDiversity.describe(candidates[0]):null};
    if(PromptDiversity&&PromptDiversity.selectRealization){ const picked=PromptDiversity.selectRealization(candidates,options.recentDescriptors||[],stream('novelty')); if(picked) selected=picked; }
    return selected.target||candidates[0]; }
  return {STAGE,FORMS,PATTERNS,mulberry32,generate,chooseStructure,realizeStructure,primitiveTarget,archTarget,sCurveTarget,spiralTarget,figureEightTarget,parallelLinesTarget,relationshipTarget,directionTarget,cornerTarget,composition2DTarget,formTarget,formCompositionTarget,itemFromSpec};
});
