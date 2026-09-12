const assert=require('assert');const FR=require('../js/form-reference');const FD=require('../js/form-detector');
function target(form,seed){const template=FR.generate(form,seed);return{family:'form',targetType:form,match:{form,template}}}
function rng(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function noisy(strokes,seed,amp=1.1){const r=rng(seed);return strokes.map((coords,i)=>({id:i+1,coords:coords.map(v=>v+(r()+r()+r()-1.5)*amp)}));}
for(const form of ['Box','TriangularPrism','Cylinder']){let ok=0;for(let i=0;i<300;i++){const t=target(form,i),st=noisy(FR.templateStrokes(t.match.template),i+991);if(FD.analyze(t,st).accepted)ok++;}assert.strictEqual(ok,300,`${form} noisy positives ${ok}/300`);}
for(const [src,dst] of [['TriangularPrism','Box'],['Box','TriangularPrism']]){let falseAccept=0;for(let i=0;i<3000;i++){const st=FR.templateStrokes(FR.generate(src,i)).map((coords,j)=>({id:j+1,coords}));if(FD.analyze(target(dst,i),st).accepted)falseAccept++;}assert.strictEqual(falseAccept,0,`${src} should not pass ${dst}`);}
console.log('Form detector passed: 900/900 noisy positives, 6000 cross-form negatives');
