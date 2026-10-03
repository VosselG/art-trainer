// Exercises the new end-to-end ShapeClassifier.classifyClusters() path
// (adaptive eps + per-stroke ensemble), not just raw clusterStrokes.
const fs=require('fs'),vm=require('vm'),path=require('path');
const root=path.join(__dirname,'..');
const sb={self:{},console};vm.createContext(sb);
vm.runInContext(fs.readFileSync(path.join(root,'lib/pdollar.js'),'utf8'),sb);
vm.runInContext(fs.readFileSync(path.join(root,'js/shape-classifier.js'),'utf8'),sb);
const SC=sb.self.ShapeClassifier;
const H=require('./harness');
const {setSeed,samplePath,circleVerts,rectVerts,triVerts,mkStroke}=H;
const rec=SC.createPrimitiveRecognizer();

function run(strokes){
  return SC.classifyClusters(strokes,{recognizer:rec}).map(r=>r.name);
}
function scenario(name,strokes,expect){
  const got=run(strokes).sort().join(',')||'(none)';
  const exp=expect.slice().sort().join(',')||'(none)';
  console.log(`${(got===exp?'  PASS':'  FAIL').padEnd(7)} ${name.padEnd(46)} expect[${exp}] got[${got}]`);
  return got===exp;
}
setSeed(5);
const S=(v,t,d=300)=>mkStroke(samplePath(v,{step:4,jitter:1}),t,d);
let pass=0,total=0;
const t=(...a)=>{total++;if(scenario(...a))pass++;};

console.log('=== SEPARATION ===');
t('2 squares 400px apart',[S(rectVerts(200,400,150,150),0),S(rectVerts(700,400,150,150),500)],['Square','Square']);
t('2 squares 100px gap',[S(rectVerts(300,400,150,150),0),S(rectVerts(550,400,150,150),500)],['Square','Square']);
t('2 squares 50px gap',[S(rectVerts(300,400,150,150),0),S(rectVerts(500,400,150,150),500)],['Square','Square']);
t('row of 5 squares 60px apart',[0,1,2,3,4].map(i=>S(rectVerts(200+i*210,400,150,150),i*400)),
  ['Square','Square','Square','Square','Square']);

console.log('\n=== NESTED / MIXED (the ensemble path) ===');
t('circle inside a square',[S(rectVerts(400,400,300,300),0),S(circleVerts(400,400,80,80),600)],['Square','Circle']);
t('triangle inside a circle',[S(circleVerts(400,400,160,160),0),S(triVerts(400,410,150,130),600)],['Circle','Triangle']);
t('square + circle + triangle spread',[S(rectVerts(200,200,150,150),0),S(circleVerts(600,200,80,80),500),S(triVerts(1000,200,160,150),1000)],
  ['Square','Circle','Triangle']);

console.log('\n=== MULTI-STROKE SHAPES STAY WHOLE ===');
t('square as 4 strokes',(()=>{const v=rectVerts(400,400,200,200);return[0,1,2,3].map(i=>mkStroke(samplePath([v[i],v[i+1]],{step:4,jitter:1}),i*200,150));})(),['Square']);
t('big square 600px as 4 strokes',(()=>{const v=rectVerts(400,400,600,600);return[0,1,2,3].map(i=>mkStroke(samplePath([v[i],v[i+1]],{step:4,jitter:1}),i*200,150));})(),['Square']);
t('circle as 2 arcs',(()=>{const v=circleVerts(400,400,120,120);return[mkStroke(samplePath(v.slice(0,34),{step:4,jitter:1}),0,200),mkStroke(samplePath(v.slice(32),{step:4,jitter:1}),300,200)];})(),['Circle']);

console.log('\n=== NOISE REJECTION ===');
t('square + hatching nearby',(()=>{const a=[S(rectVerts(300,400,150,150),0)];
  for(let i=0;i<6;i++)a.push(mkStroke(samplePath([{x:500+i*15,y:340},{x:500+i*15,y:460}],{step:4,jitter:1}),600+i*120,100));
  return a;})(),['Square']);
t('pure scribble session',(()=>{const a=[];
  for(let i=0;i<5;i++)a.push(mkStroke(samplePath([{x:200+i*30,y:300},{x:400+i*30,y:500}],{step:4,jitter:1}),i*300,200));
  return a;})(),[]);
t('slow square: each side >700ms apart stays whole',(()=>{const v=rectVerts(400,400,200,200);
  return [0,1,2,3].map(i=>mkStroke(samplePath([v[i],v[i+1]],{step:4,jitter:1}),i*800,i*800+200));})(),['Square']);

console.log(`\n${pass}/${total} passed`);
process.exit(pass===total?0:1);
