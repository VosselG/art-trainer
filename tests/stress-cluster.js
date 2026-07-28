const H=require('./harness');
const {SC,setSeed,samplePath,circleVerts,rectVerts,triVerts,mkStroke,toCloud}=H;
const rec=SC.createPrimitiveRecognizer();
const EPS=130, MINPTS=1, MAXT=4000;

function evaluate(strokes){
  const clusters=SC.clusterStrokes(strokes,EPS,MINPTS,MAXT);
  return clusters.map(c=>{
    const cloud=toCloud(c.map(s=>s.points));
    const r=SC.classifyShape(cloud,rec);
    return `${c.length}str->${r?r.name+'@'+r.score.toFixed(2):'null'}`;
  });
}
function scenario(name, strokes, expect){
  const got=evaluate(strokes);
  console.log(name.padEnd(52), 'expect:',expect.padEnd(24),'got:',got.join(' | '));
}
setSeed(5);
const S=(v,t,d=300)=>mkStroke(samplePath(v,{step:4,jitter:1}),t,d);

console.log("=== CLUSTERING ===");
scenario('2 squares 400px apart, drawn back to back',
  [S(rectVerts(200,400,150,150),0),S(rectVerts(700,400,150,150),500)],'2 squares');
scenario('2 squares 150px gap (edge-to-edge ~150)',
  [S(rectVerts(300,400,150,150),0),S(rectVerts(600,400,150,150),500)],'2 squares');
scenario('2 squares 100px gap  <-- EPS=130',
  [S(rectVerts(300,400,150,150),0),S(rectVerts(550,400,150,150),500)],'2 squares');
scenario('2 squares 50px gap',
  [S(rectVerts(300,400,150,150),0),S(rectVerts(500,400,150,150),500)],'2 squares');
scenario('2 squares touching',
  [S(rectVerts(300,400,150,150),0),S(rectVerts(450,400,150,150),500)],'2 squares');

console.log("\n--- chaining / transitive over-merge ---");
scenario('row of 5 squares each 60px apart',
  [0,1,2,3,4].map(i=>S(rectVerts(200+i*210,400,150,150),i*400)),'5 squares');

console.log("\n--- multi-stroke shape split risk ---");
scenario('big square 600px, 4 separate sides',
  (()=>{const v=rectVerts(400,400,600,600);return [0,1,2,3].map(i=>mkStroke(samplePath([v[i],v[i+1]],{step:4,jitter:1}),i*400,300));})(),'1 square');
scenario('huge square 1200px, 4 separate sides',
  (()=>{const v=rectVerts(700,700,1200,1200);return [0,1,2,3].map(i=>mkStroke(samplePath([v[i],v[i+1]],{step:4,jitter:1}),i*400,300));})(),'1 square');

console.log("\n--- temporal gate ---");
scenario('square, pause 5s, then finish last side',
  (()=>{const v=rectVerts(400,400,200,200);const a=[0,1,2].map(i=>mkStroke(samplePath([v[i],v[i+1]],{step:4,jitter:1}),i*300,250));
    a.push(mkStroke(samplePath([v[3],v[4]],{step:4,jitter:1}),9000,250));return a;})(),'1 square (slow drawer)');

console.log("\n--- nested / overlapping ---");
scenario('circle inside a square (both intended)',
  [S(rectVerts(400,400,300,300),0),S(circleVerts(400,400,80,80),600)],'square + circle');
scenario('shading strokes next to a square',
  (()=>{const a=[S(rectVerts(300,400,150,150),0)];
    for(let i=0;i<6;i++)a.push(mkStroke(samplePath([{x:500+i*15,y:340},{x:500+i*15,y:460}],{step:4,jitter:1}),600+i*120,100));
    return a;})(),'1 square + noise');

console.log("\n--- DBSCAN correctness: minPts=1 means every point is core ---");
console.log('  -> noise concept disabled; every stray mark forms its own cluster and gets classified.');

console.log("\n=== DEBOUNCE / RACE (700ms) ===");
console.log('A slow drawer taking >700ms between the 4 sides of a square gets the buffer');
console.log('flushed mid-shape. Simulating: buffer flushes after each stroke ->');
const v=rectVerts(400,400,200,200);
for(let i=0;i<4;i++){
  const st=mkStroke(samplePath([v[i],v[i+1]],{step:4,jitter:1}),0,250);
  console.log('   side',i,'alone ->',evaluate([st]).join(''));
}
