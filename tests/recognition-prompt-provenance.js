const assert=require('assert');const {SC,mkStroke}=require('./harness');
function circle(cx,cy,r,n=64){const p=[];for(let i=0;i<=n;i++){const t=2*Math.PI*i/n;p.push({x:cx+r*Math.cos(t),y:cy+r*Math.sin(t)});}return p;}
const p=circle(100,100,60);const s=mkStroke(p,0,100);s.id=123;s.scale=1;s.scaleMin=1;s.scaleMax=1;const r=SC.classifyClusters([s],{scale:1});assert(r.length&&r[0].name==='Circle');assert.strictEqual(JSON.stringify(r[0].sourceStrokeIds),'[123]');
const p2=circle(250,100,50);const s2=mkStroke(p2,200,100);s2.id=124;s2.scale=1;s2.scaleMin=1;s2.scaleMax=1;const rs=SC.classifyClusters([s,s2],{scale:1,eps:10});for(const x of rs)assert(Array.isArray(x.sourceStrokeIds)&&x.sourceStrokeIds.length>0);console.log('Recognition prompt provenance passed');
