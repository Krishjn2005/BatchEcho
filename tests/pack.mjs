import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {packText,expiryNote,combinePack} from '../public/pack.js';
import {verifyIndex} from '../public/verify.js';
import {decide,norm} from '../public/engine.js';

const packet=JSON.parse(readFileSync('public/data/nsq.json'));
const pdf=JSON.parse(readFileSync('evaluation/ledger.json'));
const read=n=>readFileSync('public/data/'+n+'.json');
const rows=await verifyIndex(packet,read);
const records=pdf.concat(rows);
const photo=(...texts)=>combinePack(texts.map(text=>({text,confidence:90})),records);
test('23 saved public month tables reconcile with the original PDF rows',()=>{
 const {months}=packet.manifest;
 assert.equal(months.length,23);
 assert.equal(months[0].label,'JAN-2025');assert.equal(months.at(-1).label,'NOV-2026');
 assert.equal(records.length,4370);
 for(const m of months){
  assert.equal(m.indexed+m.overlap+m.skipped.length,m.rows);
  assert.equal(rows.filter(r=>r.doc===m.doc).length,m.indexed)
 }
 assert.equal(records.filter(r=>norm(r.code)==='TLL504').length,1);
 assert.equal(decide({code:'PSV-02/26'},records).hits[0].record.doc,'nsq-202611');
 assert.equal(decide({code:'TLL-504'},records).hits[0].record.row,39)
});
test('altered snapshot metadata or table content fails closed',async()=>{
 const tampered=structuredClone(packet);tampered.manifest.parts[0].count++;
 await assert.rejects(verifyIndex(tampered,read),/signature/);
 await assert.rejects(verifyIndex(packet,()=>Buffer.from('[]')),/Invalid index data/)
});
test('a brand outside the ledger still produces a complete transcription',()=>{
 const r=photo('Samplex\nExample Tablets 25 mg\nB. No.: ZK72984\nMfg. Lic. No: AB202\nMFD. 06/25 EXP. DATE: May 2028\nM.R.P.: Rs. 92.00\nMfg. by Example Pharma');
 assert.equal(r.status,'NOT LISTED');const x=r.input;
 assert.deepEqual([x.code,x.name,x.exp,x.made,x.mrp,x.units,x.maker],['ZK72984','SAMPLEX','05/2028','06/2025','92.00','25 MG','EXAMPLE PHARMA'])
});
test('prices, strength, licence numbers and dates are not fallback batch codes',()=>{
 for(const s of ['87.20','LOT 01/2025','B.No 52.25','MRP Rs. 78.90','100MG','EXP 01/2025','Mfg. Lic. NO 123456','LY6255','LOT 50MG','BATCH NOV-2025','']){
  const r=photo(s);assert.equal(r.status,'RETRY',s);assert.equal(r.input.code,'',s)
 }
 assert.equal(photo('Examplex\nEXP 12/26').input.exp,'12/2026')
});
test('two-line printed columns and month names',()=>{
 const t=packText('Brand: Samplex\nB.No. MFG EXP\nZK72984 06/25 05/28');
 assert.deepEqual([t.code,t.made,t.exp],['ZK72984','06/2025','05/2028']);
 assert.equal(packText('Lot No: FF7289 Mfg: SEP/26 Exp: 30-10-2027').exp,'10/2027')
});
test('conflicting reads, QR conflicts and poor confidence cannot clear a pack',()=>{
 for(const r of [photo('BATCH TLL-504','LOT TLL-503'),photo('BATCH TLL-504 BATCH XX2000'),photo('B.No XW7294 EXP 12/26','B.No XW7294 EXP 12/28'),combinePack([{text:'B.No AZ78944',confidence:91}],records,{code:'TLL-504',exp:'12/2026'}),combinePack([{text:'B.No XW7294',confidence:23}],records)]){
  assert.equal(r.status,'RETRY')
 }
 assert.equal(photo('BATCH TLL-504').status,'NEAR MATCH');
 assert.equal(photo('BATCH TLL-504\nEXP 12/26').status,'MATCH');
 assert.equal(photo('Examplex\nBATCH TLL-504\nEXP 12/26').status,'NEAR MATCH')
});
test('device calendar compares months, including conflicting dates',()=>{
 const day=new Date(2026,11,29);
 assert.equal(expiryNote('11/2026','',day),'past');
 assert.equal(expiryNote('12/2026','',day),'current');
 assert.equal(expiryNote('01/2027','',day),'');
 assert.equal(expiryNote('01/2026','03/2026',day),'conflict');
 assert.equal(expiryNote('','',day),'')
});
test('prefer a complete observed label over split fragments without inventing text',()=>{
 const a='RX AMLODIP:\nMFR ORCHII\nBATCH RX78263';
 const b='RX AMLODIPINE\nMFR ORCHID DEMO\nBATCH RX78263';
 const x=photo(a,b).input;
 assert.equal(x.name,'AMLODIPINE');assert.equal(x.maker,'ORCHID DEMO');
 assert.equal(photo(a).input.name,'AMLODIP')
});
