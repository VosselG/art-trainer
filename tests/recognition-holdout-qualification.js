'use strict';
const fs=require('fs'),path=require('path');
const H=require('./harness');
console.log('=== FROZEN REGRESSION AND VALIDATION CORPORA ===');
const corpusFiles=['recognition-holdout-corpus.json','recognition-independent-corpus.json','recognition-qualification-corpus.json'].map(name=>({name,path:path.join(__dirname,'fixtures',name)}));
const corpora=corpusFiles.map(file=>({name:file.name,bytes:fs.readFileSync(file.path),data:JSON.parse(fs.readFileSync(file.path,'utf8'))}));
const counts=new Map();
for(const corpus of corpora)for(const sample of corpus.data.samples){
  const family=sample.family||sample.expected||'negative';
  const key=`${sample.condition}|${family}`;
  const row=counts.get(key)||{condition:sample.condition,family,expected:sample.expected,corpus:corpus.name,samples:0,correct:0,falsePositive:0,labels:{}};
  const strokes=sample.strokes.map(stroke=>stroke.map(([x,y])=>({x,y}))),result=H.classify(strokes),actual=result?.name||null;
  row.samples++;if(sample.expected){if(actual===sample.expected)row.correct++;}else if(actual)row.falsePositive++;
  row.labels[actual||'none']=(row.labels[actual||'none']||0)+1;counts.set(key,row);
}
const rows=Array.from(counts.values()).sort((a,b)=>a.condition.localeCompare(b.condition)||String(a.family).localeCompare(String(b.family)));
for(const row of rows){const metric=row.expected?`${row.correct}/${row.samples} ${(100*row.correct/row.samples).toFixed(1)}% recall`:`${row.falsePositive}/${row.samples} ${(100*row.falsePositive/row.samples).toFixed(1)}% false positives`;console.log(`${row.condition.padEnd(24)} ${String(row.family).padEnd(12)} ${metric}`);}
const report={version:3,corpusSamples:corpora.reduce((n,c)=>n+c.data.samples.length,0),corpora:corpora.map(c=>({name:c.name,samples:c.data.samples.length,sha256:require('crypto').createHash('sha256').update(c.bytes).digest('hex'),qualificationRole:c.data.qualificationRole||'frozen regression corpus',classifierSha256:c.data.classifierSha256||null,generatorSha256:c.data.generatorSha256||null,generationOrder:c.data.generationOrder||null})),rows};
if(process.argv.includes('--save-baseline')){const p=path.join(__dirname,'fixtures','recognition-holdout-baseline.json');fs.writeFileSync(p,JSON.stringify(report,null,2)+'\n');console.log(`baseline saved: ${p}`);}
if(process.argv.includes('--save-proposed')){const p=path.join(__dirname,'fixtures','recognition-holdout-proposed.json');fs.writeFileSync(p,JSON.stringify(report,null,2)+'\n');console.log(`proposed saved: ${p}`);}
const failures=rows.filter(r=>r.expected?(r.condition.includes('clean')?r.correct/r.samples<.995:r.condition.includes('small-jitter1')?r.correct/r.samples<.85:r.condition.includes('jitter')?r.correct/r.samples<.98:false):(r.condition.includes('blob')?r.falsePositive/r.samples>.05:r.falsePositive/r.samples>.01));
if(failures.length){console.error(`${failures.length} qualification gate(s) failed: ${failures.map(r=>`${r.condition}/${r.family}`).join(', ')}`);if(!process.argv.includes('--diagnostic'))process.exitCode=1;}
