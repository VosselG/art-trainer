const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.join(__dirname, '..');
const messages = [];
const sandbox = { console,Math,JSON,Array,Number,Infinity,Float64Array,Uint8Array,Uint32Array,setTimeout,clearTimeout,RecognitionCore:require('../js/recognition-core'),postMessage(msg){messages.push(msg);},importScripts(){} };
sandbox.self=sandbox; sandbox.global=sandbox; vm.createContext(sandbox);
for(const file of ['lib/pdollar.js','js/shape-classifier.js','js/recognizer.worker.js']) vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),sandbox,{filename:file});

function squareCoords(cx,cy,r){
  const corners=[[cx-r,cy-r],[cx+r,cy-r],[cx+r,cy+r],[cx-r,cy+r],[cx-r,cy-r]],out=[];
  for(let e=0;e<4;e++){const a=corners[e],b=corners[e+1];for(let i=0;i<24;i++){const t=i/24;out.push(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t);}}
  out.push(corners[4][0],corners[4][1]); return out;
}
function stroke(id,cx,cy,r){const coords=squareCoords(cx,cy,r);return{id,startTime:id*10,endTime:id*10+5,scale:1,scaleMin:1,scaleMax:1,bbox:{minX:cx-r,minY:cy-r,maxX:cx+r,maxY:cy+r},coords};}
function cloudFromCoords(coords,id){const out=[];for(let i=0;i+1<coords.length;i+=2)out.push(new sandbox.Point(coords[i],coords[i+1],id));return out;}

// Fast-path worker result preserves relationship metadata and matches direct fallback geometry.
{
  const st=stroke(7,0,0,40); messages.length=0; sandbox.onmessage({data:{type:'add-stroke',stroke:st}}); assert.strictEqual(messages.length,1);
  const worker=messages[0].results[0]; assert(worker&&worker.relationship); assert(worker.variation); assert(worker.relationship.polygonWorld.length<=48);
  const direct=sandbox.ShapeClassifier.classifyShape(cloudFromCoords(st.coords,st.id),sandbox.ShapeClassifier.createPrimitiveRecognizer(),false,{scale:st.scale,sourceScaleSummary:sandbox.ShapeClassifier.summarizeSourceScales([st],st.scale)});
  assert.strictEqual(worker.name,direct.name); assert.deepStrictEqual(JSON.parse(JSON.stringify(worker.relationship)),JSON.parse(JSON.stringify(direct.relationship)));
}

// Ensemble cluster results preserve each recognized shape's own compact geometry.
{
  const a=stroke(1,0,0,50),b=stroke(2,250,0,25);
  const results=sandbox.ShapeClassifier.classifyClusters([a,b],{eps:500,minPts:1,maxTimeGapMs:4000,recognizer:sandbox.ShapeClassifier.createPrimitiveRecognizer(),scale:1});
  assert(results.length>=2,'two clean solo shapes in one cluster should be returned separately');
  for(const r of results){assert(r.relationship,`${r.name} should carry relationship geometry`);assert(r.variation,`${r.name} should carry variation metadata`);assert(r.relationship.polygonWorld.length<=48);}
  const areas=results.map(r=>r.relationship.areaWorld).sort((x,y)=>x-y);assert(areas[0]<areas[areas.length-1],'nested/ensemble results must not share one whole-cluster geometry');
}

console.log('recognition-relationship-worker: PASS');
