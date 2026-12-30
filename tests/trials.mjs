import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sliceFrame,cameraSummary} from '../public/trial.js';
import {packs} from '../public/demo.js';
import {alerted,norm,median} from '../public/engine.js';
import {nextMonth} from '../public/verify.js';
const json=path=>JSON.parse(readFileSync(path));
const june=json('public/data/june.json').payload.records.filter(r=>r.doc==='june');
const attempts=packs.map((x,i)=>({code:x.code,position:i+1,atMs:2000*(i+1),elapsedMs:500+i*10,
 status:[0,3,5,7,9].includes(i)?'MATCH':'NOT LISTED'}));
test('The sensor crop is the exact centred viewfinder in portrait and landscape',()=>{
 for(const [w,h] of [[1920,1080],[1080,1920],[920,468],[2048,900]]){
  const [x,y,a,b]=sliceFrame(w,h);
  assert.ok(x>=-1e-6&&y>=-1e-6);
  assert.ok(Math.abs(a/b-920/468)<1e-6);
  assert.ok(Math.abs(2*x+a-w)<1e-6&&Math.abs(2*y+b-h)<1e-6)
 }
});
test('Camera timing includes framing and retries, ends on the final verdict and keeps all attempts',()=>{
 const retry={position:1,atMs:1550,elapsedMs:770,status:'RETRY',code:''};
 const x=cameraSummary([retry,...attempts],10,june,true);
 assert.equal(x.totalMs,20000);assert.equal(x.medianMs,545);assert.equal(x.retries,1);
 assert.equal(x.correct,10);assert.equal(x.verdicts.length,10);assert.equal(x.attempts.length,11);
 assert.equal(x.offline,true);
 assert.throws(()=>cameraSummary(attempts.slice(1),10,june,true));
 assert.throws(()=>cameraSummary(attempts.slice(0,4),5,june,true))
});
test('Wrong codes and inconclusive verdicts do not count as correct camera reads',()=>{
 const a=attempts.slice(0,5).map(x=>({...x}));
 a[0].code='TLL-503';a[1].status='RETRY';a[2].status='NEAR MATCH';
 assert.equal(cameraSummary(a,5,june,false).correct,2)
});
test('Monthly packets roll from December to January in order',()=>{
 assert.equal(nextMonth(202505),202506);assert.equal(nextMonth(202512),202601);
 for(const bad of [202500,202513,'202509',NaN])assert.throws(()=>nextMonth(bad))
});
test('All 180 April reference fields match the frozen PDF rows',()=>{
 const gold=readFileSync('evaluation/gold.txt','utf8').trim().split(/\r?\n/);
 const rows=json('public/data/april.json').payload.records;
 assert.equal(gold.length,60);
 gold.forEach((s,i)=>{
  const [code,...dates]=s.trim().split(/\s+/),r=rows.find(x=>x.doc==='april'&&x.row===i+1);
  assert.deepEqual([r.code,r.made,r.exp],[code,...dates.map(v=>v.slice(0,2)+'/20'+v.slice(2))])
 })
});
test('Held-out labels use 300 different codes, independent of development and repeat',()=>{
 const old=new Set(['results','repeat'].flatMap(k=>{const a=json('evaluation/'+k+'.json');return [...a.ten,...a.output].map(r=>norm(r.code))}));
 const {output}=json('evaluation/holdout.json');
 const rows=json('evaluation/ledger.json');
 for(const part of json('public/data/nsq.json').manifest.parts)rows.push(...json('public/data/'+part.name+'.json'));
 const codes=new Set(rows.map(x=>norm(x.code)));
 assert.equal(rows.length,4370);assert.equal(output.length,300);
 assert.equal(new Set(output.map(r=>norm(r.item.code))).size,300);
 assert.equal(new Set(output.map(r=>r.sha256)).size,300);
 for(const r of output){
  const k=norm(r.item.code);
  assert.ok(!old.has(k));assert.equal(codes.has(k),r.listed);
  assert.match(r.sha256,/^[0-9a-f]{64}$/)
 }
 for(const style of ['clean','blur','dot','glare']){
  const group=output.filter(x=>x.style===style);
  assert.equal(group.length,75);assert.equal(group.filter(x=>x.listed).length,25)
 }
});
test('Reported holdout counts use observed verdicts, count near matches and retain all misses',()=>{
 const r=json('public/data/holdout.json'),data=json('evaluation/holdout.json').output;
 assert.equal(r.threshold,json('public/data/report.json').at1.threshold);
 const pos=data.filter(x=>x.listed),neg=data.filter(x=>!x.listed);
 assert.equal(r.tp,pos.filter(x=>alerted(x.observed)).length);
 assert.equal(r.fp,neg.filter(x=>alerted(x.observed)).length);
 assert.equal(r.recall,100*r.tp/pos.length);assert.equal(r.fpr,100*r.fp/neg.length);
 assert.equal(r.tp+r.listedRetry+r.listedAbsent,pos.length);
 assert.equal(r.medianMs,median(data.map(x=>x.ms)));
 assert.equal(r.exactBaseline.tp,pos.filter(x=>x.baseline===2).length);
 assert.equal(r.fuzzyOneEdit.fp,neg.filter(x=>x.baseline>=1).length)
});
test('Recorded iPhone results agree with printed codes and the June reference',()=>{
 const record=json('evaluation/camera.json');
 assert.deepEqual(json('evaluation/pdf-find.json').batches,packs.map(x=>x.code));
 for(const key of ['five','first_ten_attempt','ten']){
  const run=record[key],rows=run.final_attempts;
  assert.equal(rows.length,key==='five'?5:10);
  for(const [i,r] of rows.entries()){
   assert.equal(r.position,i+1);
   assert.equal(r.expected_code,packs[i].code);
   assert.equal(alerted(r.expected_verdict),june.some(x=>norm(x.code)===norm(packs[i].code)));
   assert.equal(r.correct,r.verdict!=='RETRY'&&norm(r.read)===norm(r.expected_code)&&alerted(r.verdict)===alerted(r.expected_verdict));
  }
  assert.equal(rows.filter(x=>x.correct).length,run.correct);
  assert.equal(rows.filter(x=>x.read===x.expected_code).length,run.exact_codes);
  assert.equal(rows.filter(x=>x.verdict===x.expected_verdict).length,run.correct_alert_decisions);
  // The phone rounds the per-row samples and the median separately.
  assert.ok(Math.abs(median(rows.map(r=>r.seconds_after_capture))-run.median_seconds_after_capture)<.011)
 }
});
test('An unlisted code misread as another unlisted code earns no combined point',()=>{
 const a=attempts.map(x=>({...x}));
 a[6].code='0S87316';
 const scored=cameraSummary(a,10,june,true);
 assert.deepEqual([scored.correctDecisions,scored.exactCodes,scored.correct],[10,9,9]);
 a[6].status='RETRY';
 assert.equal(cameraSummary(a,10,june,true).correctDecisions,9)
});
