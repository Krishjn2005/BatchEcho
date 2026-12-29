import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {norm,decide,parseLabel,parseGS1,expiry,distance,recheck,median,csvCell} from '../public/engine.js';
import {sampleStock,packs} from '../public/demo.js';
import {verify} from '../public/verify.js';
const json=f=>JSON.parse(readFileSync(f,'utf8'));
const records=json('evaluation/ledger.json'), pkt=json('public/data/june.json');
test('source checksums, row counts and reference fields',()=>{
 const src=json('public/data/sources.json');
 for(const [doc,x] of Object.entries(src)){
  assert.equal(createHash('sha256').update(readFileSync('public/docs/'+doc+'.pdf')).digest('hex'),x.sha256)
 }
 assert.equal(Object.values(src).reduce((s,x)=>s+x.rows,0),179);
 assert.equal(json('evaluation/review.json').length,3);
 assert.deepEqual(json('public/data/accuracy.json'),{fields:180,errors:[]})
});
test('signed ledger equals source extraction',async()=>{
 let v=202503;const ledger=[];
 for(const doc of ['april','may','june']){
  const p=await verify(json('public/data/'+doc+'.json'),v);
  v=p.version;ledger.push(...p.records)
 }
 assert.equal(ledger.length,178);assert.deepEqual(ledger,records)
});
test('a byte change, rollback or skipped month cannot activate',async()=>{
 const fake=structuredClone(pkt);fake.payload.records[0].code+='0';
 await assert.rejects(()=>verify(fake,202505),/Signature/);
 await assert.rejects(()=>verify(pkt,202506),/older/);
 await assert.rejects(()=>verify(pkt,202504),/order/)
});
test('two alerts, three non-listed examples, no reference to image names',()=>{
 assert.deepEqual(packs.slice(0,5).map(x=>decide(x,records).status),['MATCH','NOT LISTED','NOT LISTED','MATCH','NOT LISTED']);
 assert.equal(decide(packs[0],records).hits[0].record.row,39)
});
test('May to June delta changes only B2',()=>{
 const old=records.filter(x=>!x.doc.endsWith('june'));
 assert.deepEqual(recheck(sampleStock,old).map(x=>x.status),Array(3).fill('NOT LISTED'));
 assert.deepEqual(recheck(sampleStock,records).filter(x=>x.status==='MATCH').map(x=>x.shelf),['B2'])
});
test('two plausible last digits are retained for human review',()=>{
 const d=decide({...packs[0],code:'TLL-50?'},records);
 assert.equal(d.status,'NEAR MATCH');
 assert.deepEqual(d.hits.map(x=>x.record.code).sort(),['TLL-503','TLL-504'])
});
test('wrong expiry, manufacturer, low confidence and ties all prevent a confident match',()=>{
 for(const bad of [{exp:'05/2040'},{maker:'Example'}, {name:'EXAMPLE'},{uncertain:true}])
  assert.equal(decide({...packs[0],...bad},records).status,'NEAR MATCH');
 assert.equal(decide(packs[0],[packs[0],packs[0]]).status,'NEAR MATCH')
});
test('uncertain non-match, empty ledger and unrecognised input cannot return NOT LISTED',()=>{
 for(const input of [{code:'???'},{code:'AB'},{code:'NO-2345',uncertain:true},{code:''}])
  assert.equal(decide(input,records).status,'RETRY');
 assert.equal(decide(packs[0],[]).status,'RETRY')
});
test('printed prefixes, batch format and expiry',()=>{
 const pack=parseLabel('RX Example\nMFR TEST LAB\nBatch No. TLL-504\nEXP 12/26');
 assert.equal(pack.code,'TLL-504');assert.equal(pack.exp,'12/2026');assert.equal(pack.name,'EXAMPLE');assert.equal(pack.maker,'TEST LAB');
 assert.equal(norm(' Tll - 5/04 '),'TLL504');assert.equal(distance('TLL503','TLL504'),1);assert.equal(expiry('13/2027'),'')
});
test('GS1 identifiers, digital link, FNC1 separator and invalid payloads',()=>{
 for(const q of ['(01)09506000134352(10)TLL-504(17)261231','https://id.gs1.org/01/09506000134352/10/TLL-504?17=261231','010950600013435210TLL-504\u001d17261231']){
  const x=parseGS1(q);assert.equal(x.code,'TLL-504');assert.equal(x.exp,'12/2026')
 }
 for(const q of ['javascript:alert(1)','(10)ABC','x','(10)ABC(17)251309'])assert.equal(parseGS1(q),null)
});
test('CSV spreadsheet quoting and median',()=>{
 assert.equal(csvCell('=A2'),'"\'=A2"');assert.equal(csvCell('B"2'),'"B""2"');
 assert.equal(median([1,2,4,11]),3)
});
test('dataset consistency and 1% operating point',()=>{
 const {output}=json('evaluation/results.json'),r=json('public/data/report.json');
 assert.equal(output.filter(x=>x.listed).length,100);assert.equal(output.filter(x=>!x.listed).length,200);
 assert.ok(output.every(x=>records.some(y=>norm(y.code)===norm(x.code))===x.listed));
 assert.equal(output.filter(x=>x.listed&&x.score>=r.at1.threshold).length,r.at1.tp);
 assert.equal(output.filter(x=>!x.listed&&x.score>=r.at1.threshold).length,r.at1.fp);
 assert.ok(r.at1.fp<=2);
 assert.ok(output.filter(x=>!x.listed).every(x=>x.item.code===x.code))
});
test('repeat run keeps the fixed cutoff and accounts for non-alerts',()=>{
 const r=json('public/data/report.json').repeat,out=json('evaluation/repeat.json').output;
 assert.equal(r.threshold,73);assert.equal(r.n,100);assert.equal(r.m,200);
 assert.equal(out.filter(x=>x.listed&&x.score>=73).length,r.tp);
 assert.equal(out.filter(x=>!x.listed&&x.score>=73).length,r.fp);
 assert.equal(r.app.tp+r.listedRetry+r.listedAbsent,r.n);
 assert.equal(out.filter(x=>x.observed==='RETRY').length,r.retry)
});

test('short OCR prefixes cannot yield a negative result, manual confirmation remains available',()=>{
 const rows=[{code:'CG23-0372F'},{code:'GTL1299'}];
 for(const code of ['CG2','GTL1','4372']){
  assert.equal(decide({code,photo:true},rows).status,'RETRY');
  assert.equal(decide({code,photo:false},rows).status,'NOT LISTED')
 }
 assert.equal(decide({code:'ZZ90108',photo:true},rows).status,'NOT LISTED')
})
