const assert=require('assert');
const PG=require('../js/prompt-generator'),S=require('../js/prompt-similarity'),FR=require('../js/form-reference'),FD=require('../js/form-detector');

function candidateFromPrimitive(t,name=t.targetType,sizeScale=1,rotationOffset=0,propScale=1,id=1,dx=0,dy=0){
  const m=t.match||{},rot=m.rotation&&m.rotation.defined?{...m.rotation,degrees:m.rotation.degrees+rotationOffset}:m.rotation;
  const poly=(m.referencePolygon||[]).map(p=>({x:p.x+dx,y:p.y+dy}));
  const c=m.referenceCenter||{x:110,y:90};
  return{name,instanceId:id,sourceStrokeIds:[100+id],variation:{sizeCssPx:(m.sizeCssPx||80)*sizeScale,aspectRatio:Number.isFinite(m.aspectRatio)?m.aspectRatio*propScale:m.aspectRatio,triangleSideRatio:Number.isFinite(m.triangleSideRatio)?m.triangleSideRatio*propScale:m.triangleSideRatio,rotation:rot},geometry:{polygonWorld:poly.flatMap(p=>[p.x,p.y]),centroidWorld:{x:c.x+dx,y:c.y+dy}}};
}

// Ideal single primitives, wrong-class cap, best-attempt behavior, size falloff.
for(let seed=0;seed<300;seed++){
  const t=PG.primitiveTarget(PG.mulberry32(seed)),good=candidateFromPrimitive(t),ideal=S.score(t,{shapes:[good]});
  assert(ideal.percent>=98,`${t.targetType} ideal ${ideal.percent}`);
  const wrongCandidate=candidateFromPrimitive(t,t.targetType==='Circle'?'Square':'Circle',1,0,1,2);
  const wrong=S.score(t,{shapes:[wrongCandidate]});assert(wrong.percent<=22,`wrong type ${wrong.percent}`);
  const half=S.score(t,{shapes:[candidateFromPrimitive(t,t.targetType,.5)]});assert(half.percent<ideal.percent);
  const best=S.score(t,{shapes:[wrongCandidate,good]});assert.strictEqual(best.percent,ideal.percent,'failed first attempt must not ruin best attempt');
}

// Controlled size perturbation peaks at target size.
const sizeTarget={family:'primitive',targetType:'Square',match:{sizeCssPx:100,aspectRatio:1,rotation:{defined:true,degrees:10,periodDegrees:90}}};
function sq(size=100,rot=10,aspect=1,id=1){return{name:'Square',instanceId:id,sourceStrokeIds:[id],variation:{sizeCssPx:size,aspectRatio:aspect,rotation:{defined:true,degrees:rot,periodDegrees:90}}};}
const sizeScores=[.5,.75,1,1.25,1.5].map(k=>S.score(sizeTarget,{shapes:[sq(100*k)]}).percent);
assert(sizeScores[2]===Math.max(...sizeScores),sizeScores);assert(sizeScores[0]<sizeScores[1]&&sizeScores[4]<sizeScores[3],sizeScores);

// Symmetry-aware rotation + smooth degradation away from an equivalent orientation.
const r0=S.score(sizeTarget,{shapes:[sq(100,10)]}).percent,r90=S.score(sizeTarget,{shapes:[sq(100,100)]}).percent,r20=S.score(sizeTarget,{shapes:[sq(100,30)]}).percent;
assert.strictEqual(r0,r90);assert(r20<r0);

// Proportion perturbation must lower similarity while keeping class correct.
const propIdeal=S.score(sizeTarget,{shapes:[sq(100,10,1)]}).percent,propWrong=S.score(sizeTarget,{shapes:[sq(100,10,1.8)]}).percent;assert(propWrong<propIdeal);

// Direction is directed, not merely axis-aligned; corner score uses angle + leg ratio.
const d={family:'direction',match:{angleDeg:45,lengthCssPx:100}},idealD=S.score(d,{directions:[{angleDeg:45,lengthCssPx:100}]}),opp=S.score(d,{directions:[{angleDeg:225,lengthCssPx:100}]});assert(idealD.percent>=99&&opp.percent<50);
const c={family:'corner',match:{angleDeg:90,legRatio:1}},idealC=S.score(c,{corners:[{angleDeg:90,legRatio:1}]}),badC=S.score(c,{corners:[{angleDeg:35,legRatio:2.2}]});assert(idealC.percent>=99&&badC.percent<idealC.percent);

// Composition scoring is translation-invariant and ignores unrelated extra candidates.
let comp=null;for(let seed=0;seed<1000&&!comp;seed++){const t=PG.generate({mode:'2d',profile:'full',seed});if(t.family==='composition2d')comp=t;}
assert(comp);
const exact=comp.items.map((it,i)=>candidateFromPrimitive(it,it.targetType,1,0,1,i+1,0,0));
const shifted=comp.items.map((it,i)=>candidateFromPrimitive(it,it.targetType,1,0,1,i+1,800,-430));
const compA=S.score(comp,{shapes:exact}),compB=S.score(comp,{shapes:shifted});assert.strictEqual(compA.percent,compB.percent,`translation changed composition score ${compA.percent}/${compB.percent}`);assert(compA.percent>=95,compA);
const stray={name:'Circle',instanceId:999,sourceStrokeIds:[999],variation:{sizeCssPx:12,aspectRatio:1,rotation:{defined:false}},geometry:{polygonWorld:[-999,-999,-990,-999,-990,-990],centroidWorld:{x:-995,y:-995}}};
const withStray=S.score(comp,{shapes:[stray,...exact]});assert.strictEqual(withStray.percent,compA.percent,'stray candidate should not ruin best assignment');

// Every 3D ideal scores highly; partial construction rises as correct structure accumulates.
for(const f of FR.FORMS){
  for(let i=0;i<60;i++){
    const template=FR.generate(f,i),target={family:'form',targetType:f,match:{form:f,template}},st=FR.templateStrokes(template).map((coords,j)=>({id:j+1,coords})),det=FD.analyze(target,st),sim=S.score(target,{formResult:det});
    assert(sim.percent>=95,`${f} ideal ${sim.percent}`);
  }
  const template=FR.generate(f,42),target={family:'form',targetType:f,match:{form:f,template}},all=FR.templateStrokes(template).map((coords,j)=>({id:j+1,coords}));
  const partial=[];for(let k=1;k<=all.length;k++)partial.push(S.score(target,{formResult:FD.analyze(target,all.slice(0,k))}).percent);
  assert(partial[0]>0,`${f} first correct structural evidence should be visible: ${partial}`);
  assert(partial.at(-1)>=95,`${f} final score ${partial}`);
  assert(partial.at(-1)>partial[0],`${f} should improve from partial to complete: ${partial}`);
}

// Two-form score stays well below ideal when only one target form is present.
let pair=null;for(let seed=0;seed<1000&&!pair;seed++){const t=PG.generate({mode:'3d',profile:'full',seed});if(t.family==='formComposition')pair=t;}
assert(pair);
const fullPair=pair.items.flatMap((it,ii)=>FR.templateStrokes(it.match.template).map((coords,j)=>({id:ii*100+j+1,coords})));
const firstOnly=FR.templateStrokes(pair.items[0].match.template).map((coords,j)=>({id:j+1,coords}));
const fullPairScore=S.score(pair,{formResult:FD.analyze(pair,fullPair)}).percent,partialPairScore=S.score(pair,{formResult:FD.analyze(pair,firstOnly)}).percent;
assert(fullPairScore>=80);assert(partialPairScore<fullPairScore-15,{fullPairScore,partialPairScore});

console.log('Phase 9.1 approximation passed',{sizeScores,composition:compA.percent,fullPairScore,partialPairScore});
process.exit(0);
