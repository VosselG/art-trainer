const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const root=path.join(__dirname,'..');
const FR=require('../js/form-reference'),FAM=require('../js/form-attempt-matcher'),PG=require('../js/prompt-generator');
let posted=null;const sandbox={console,postMessage:m=>posted=m};sandbox.self=sandbox;sandbox.global=sandbox;vm.createContext(sandbox);
sandbox.importScripts=(...names)=>{for(const name of names)vm.runInContext(fs.readFileSync(path.join(root,'js',name),'utf8'),sandbox,{filename:name});};
vm.runInContext(fs.readFileSync(path.join(root,'js/form-detector.worker.js'),'utf8'),sandbox,{filename:'form-detector.worker.js'});
function run(target,strokes,revision){
  const direct=FAM.analyze(target,strokes);posted=null;
  sandbox.self.onmessage({data:{type:'analyze-form',promptId:'p-'+revision,generation:11,revision,target,strokes}});
  assert(posted&&posted.type==='form-result');
  assert.strictEqual(posted.promptId,'p-'+revision);assert.strictEqual(posted.generation,11);assert.strictEqual(posted.revision,revision);
  assert.strictEqual(posted.result.accepted,direct.accepted);assert.strictEqual(posted.result.form,direct.form);
  assert.strictEqual(posted.result.similarity,direct.similarity);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(posted.result.groups||[])),JSON.parse(JSON.stringify(direct.groups||[])));
  assert.deepStrictEqual(JSON.parse(JSON.stringify(posted.result.completion&&posted.result.completion.strokeIds||[])),JSON.parse(JSON.stringify(direct.completion&&direct.completion.strokeIds||[])));
}
let rev=1;
for(const form of FR.FORMS){for(const seed of [1,17,77,291]){const template=FR.generate(form,seed);const target={family:'form',targetType:form,match:{form,template}};const strokes=FR.templateStrokes(template).map((coords,i)=>({id:i+1,coords}));run(target,strokes,rev++);}}
let pairs=0;
for(let seed=0;seed<300&&pairs<30;seed++){const target=PG.generate({mode:'3d',profile:'full',seed});if(target.family!=='formComposition')continue;const strokes=target.items.flatMap((it,ii)=>FR.templateStrokes(it.match.template).map((coords,j)=>({id:ii*100+j+1,coords})));run(target,strokes,rev++);pairs++;}
assert(pairs>=20);
console.log('Phase 9.1 worker/main-thread parity passed for all six forms and',pairs,'two-form prompts');
