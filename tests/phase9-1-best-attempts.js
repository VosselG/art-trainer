const assert=require('assert');
const FR=require('../js/form-reference');
const PG=require('../js/prompt-generator');
const FD=require('../js/form-detector');
const FAM=require('../js/form-attempt-matcher');

function shift(coords,dx,dy){const a=Array.from(coords),out=[];for(let i=0;i<a.length;i+=2)out.push(a[i]+dx,a[i+1]+dy);return out;}
function strokesFrom(template,{idBase=1,dx=0,dy=0,timeBase=0}={}){return FR.templateStrokes(template).map((coords,i)=>({id:idBase+i,coords:shift(coords,dx,dy),sequence:idBase+i,endedAtMs:timeBase+i*90}));}
function partial(list,fraction=.5){return list.slice(0,Math.max(1,Math.floor(list.length*fraction)));}
function idsAreAtLeast(entry,min){return !!entry&&entry.strokeIds.length>0&&entry.strokeIds.every(id=>id>=min);}

for(const form of FR.FORMS){
  for(const seed of [7,77,291]){
    const template=FR.generate(form,seed),target={family:'form',targetType:form,match:{form,template}};
    const oldBad=partial(strokesFrom(template,{idBase:1,dx:-420,dy:-100,timeBase:0}));
    const good=strokesFrom(template,{idBase:100,dx:520,dy:180,timeBase:3000});
    const r=FAM.analyze(target,oldBad.concat(good));
    assert(r.accepted,`${form} should accept a good retry after a bad attempt`);
    assert(r.similarity>=90,`${form} good retry similarity too low: ${r.similarity}`);
    assert(idsAreAtLeast(r.completion,100),`${form} completion stitched old and new attempts`);

    const overlapBad=partial(strokesFrom(template,{idBase:1,timeBase:0}));
    const overlapGood=strokesFrom(template,{idBase:100,timeBase:2500});
    const overlap=FAM.analyze(target,overlapBad.concat(overlapGood));
    assert(overlap.accepted,`${form} should isolate an overlapping temporal retry`);
    assert(idsAreAtLeast(overlap.completion,100),`${form} overlapping retry used stale strokes`);

    const goodOnly=FAM.analyze(target,good);
    assert(goodOnly.accepted);
    const laterBad=partial(strokesFrom(template,{idBase:300,dx:-300,dy:350,timeBase:6000}));
    const currentBad=FAM.analyze(target,good.concat(laterBad));
    const retained=FAM.retainBest(goodOnly,currentBad);
    assert.strictEqual(retained.similarity,Math.max(goodOnly.similarity,currentBad.similarity),`${form} best score retention failed`);
    assert(retained.similarity>=goodOnly.similarity,`${form} later bad retry lowered best approximation`);

    const translated=FAM.analyze(target,strokesFrom(template,{idBase:500,dx:1800,dy:-1300,timeBase:9000}));
    assert(translated.accepted,`${form} translated ideal retry did not complete`);
    assert(Math.abs(translated.similarity-goodOnly.similarity)<=1,`${form} translation changed score ${goodOnly.similarity}->${translated.similarity}`);

    const stray=[{id:800,coords:[-900,-900,-870,-860],sequence:800,endedAtMs:12000},{id:801,coords:[950,900,990,930],sequence:801,endedAtMs:12100}];
    const withStray=FAM.analyze(target,stray.concat(good));
    assert(withStray.accepted,`${form} stray strokes poisoned a good retry`);
    assert(idsAreAtLeast(withStray.completion,100),`${form} stray strokes entered completion candidate`);
  }
}

// Two distant partial attempts must not be stitched into a fake complete form.
for(const form of FR.FORMS){
  const template=FR.generate(form,314),target={family:'form',targetType:form,match:{form,template}},raw=FR.templateStrokes(template),cut=Math.ceil(raw.length/2);
  const a=raw.slice(0,cut).map((coords,i)=>({id:i+1,coords:shift(coords,-500,0),sequence:i+1,endedAtMs:i*100}));
  const b=raw.slice(cut).map((coords,i)=>({id:100+i,coords:shift(coords,500,0),sequence:100+i,endedAtMs:3000+i*100}));
  const r=FAM.analyze(target,a.concat(b));
  assert(!r.accepted,`${form} stitched two distant partial attempts into a false completion`);
}

// Candidate count is strictly bounded even at the maximum prompt-local history.
{
  const t=FR.generate('Box',55),target={family:'form',targetType:'Box',match:{form:'Box',template:t}},base=FR.templateStrokes(t);
  const many=[];for(let i=0;i<96;i++)many.push({id:i+1,coords:shift(base[i%base.length],(i%8)*350,Math.floor(i/8)*240),sequence:i+1,endedAtMs:i*100});
  const c=FAM.buildCandidates(many,{form:'Box'});assert(c.length<=36,`single candidate explosion: ${c.length}`);
}

// Supported two-form families: bad scene followed by a good scene must select the
// coherent new scene, never cross-pair the two retries.
let pairs=0;
for(let seed=0;seed<5000&&pairs<35;seed++){
  const target=PG.generate({mode:'3d',profile:'full',seed});if(target.family!=='formComposition')continue;
  const raw=target.items.flatMap((it,ii)=>strokesFrom(it.match.template,{idBase:ii*100+1,dx:-500,dy:-180,timeBase:ii*300}));
  const bad=partial(raw,.5);
  const good=target.items.flatMap((it,ii)=>strokesFrom(it.match.template,{idBase:1000+ii*100,dx:650,dy:280,timeBase:5000+ii*300}));
  const r=FAM.analyze(target,bad.concat(good));
  assert(r.accepted,`${target.targetType} should accept good pair retry`);
  assert(r.completion&&r.completion.strokeIds.every(id=>id>=1000),`${target.targetType} cross-paired old/new scenes`);
  assert(r.similarity>=88,`${target.targetType} pair similarity too low: ${r.similarity}`);
  pairs++;
}
assert(pairs>=25);

// A good first form from retry A and a good second form from retry B must
// not be cross-paired across two distant incomplete scenes.
let crossPairCases=0;
for(let seed=0;seed<3000&&crossPairCases<24;seed++){
  const target=PG.generate({mode:'3d',profile:'full',seed});if(target.family!=='formComposition')continue;
  const a0=strokesFrom(target.items[0].match.template,{idBase:10,dx:-650,dy:0,timeBase:1000});
  const a1raw=strokesFrom(target.items[1].match.template,{idBase:100,dx:-650,dy:0,timeBase:2000});
  const b0raw=strokesFrom(target.items[0].match.template,{idBase:200,dx:650,dy:0,timeBase:4000});
  const b1=strokesFrom(target.items[1].match.template,{idBase:300,dx:650,dy:0,timeBase:5000});
  const mixed=a0.concat(partial(a1raw,.34),partial(b0raw,.34),b1);
  const r=FAM.analyze(target,mixed);
  assert(!r.accepted,`${target.targetType} cross-paired forms from separate retry scenes`);
  crossPairCases++;
}
assert(crossPairCases>=20);

// The raw detector remains unchanged and ideal references still self-detect.
for(const form of FR.FORMS){const t=FR.generate(form,991),target={family:'form',targetType:form,match:{form,template:t}},s=strokesFrom(t);assert(FD.analyze(target,s).accepted,`${form} raw detector regression`);}

console.log('Phase 9.1.1 best-attempt recognition passed for six forms and',pairs,'two-form retry scenes');
