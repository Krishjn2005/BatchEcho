import {test} from 'node:test';
import assert from 'node:assert/strict';
import {extractLabel,joinLabels} from '../public/label.js';
import {readSymbols} from '../public/matrix.js';
import {parseGS1} from '../public/engine.js';
import identify from '../api/identify.js';

// Synthetic text and geometry. No patient data or user photos.
const line=(text,x=15,y=0,h=14,w=120)=>({text,x,y,h,w,confidence:.97});
test('a name can stand alone without a lot, alert lookup or expiry',()=>{
 const x=extractLabel([line('ALPHAMED',5,10,26),line('Made by',12,85),line('Mfg. Lic. No. G/04/2016'),line('Registration No. 182975')]);
 assert.equal(x.name,'ALPHAMED');assert.equal(x.code,'');assert.equal(x.exp,'');
 assert.equal(extractLabel([line('Brand: Samplex 250')]).name,'Samplex 250')
});
test('name, strength and expiry can arrive independently on two sides',()=>{
 const a=extractLabel([line('Examplex',14,10,30),line('Azithromycin Tablets IP 250 mg',10,80)]);
 const b=extractLabel([line('B.No. XK3142'),line('EXP 04/29',10,40)]);
 const x=joinLabels([a,b]);
 assert.equal(x.name,'Examplex');assert.deepEqual(x.amounts,['250 MG']);
 assert.equal(x.code,'XK3142');assert.equal(x.exp,'04/2029');assert.ok(!x.conflict)
});
test('different labels or dates cannot be merged into a single check',()=>{
 const one=extractLabel([line('EXAMPLEA'),line('LOT XM178'),line('EXP 02/2029')]);
 for(const text of ['EXAMPLEB','LOT XM173','EXP 03/2029']){
  const merged=joinLabels([one,extractLabel([line(text)])]);
  assert.ok(merged.conflict);assert.equal(merged.code,'')
 }
 const x=extractLabel([line('LOT XM100'),line('LOT XM200')]);
 assert.ok(x.conflict);assert.equal(x.code,'')
});
test('a side panel can have dates and a batch without a visible name',()=>{
 const x=extractLabel([line('Batch No.',10,10,12,65),line('KL1004',135,9),
  line('Expiry date',10,40,12,75),line('09/2029',140,39)]);
 assert.equal(x.code,'KL1004');assert.equal(x.exp,'09/2029');assert.equal(x.name,'')
});
test('no product from headings, a web link, dates or low confidence text',()=>{
 const x=extractLabel([line('PRESCRIPTION'),line('Store in a cool place'),line('https://example.com'),line('MFG. LIC. No. G/25/2807'),line('02/24'),{...line('FEINT'),confidence:.62}]);
 assert.equal(x.name,'');assert.equal(x.code,'');assert.equal(x.exp,'')
});
test('GS1 matrix verifies GTIN, parses dates and ignores unrelated codes',()=>{
 const msg='01054008350037291726123110ABC345';
 const r=readSymbols([{text:msg,isValid:true,format:'DataMatrix',symbologyIdentifier:']d2'}]);
 assert.equal(r[0].code,'ABC345');assert.equal(r[0].exp,'12/2026');
 assert.equal(parseGS1(msg.replace('3729','3728')),null);
 assert.equal(parseGS1(msg.replace('261231','260231')),null);
 assert.equal(readSymbols([{text:msg,isValid:true,format:'DataMatrix',symbologyIdentifier:']d1'}]).length,0)
});
test('photo endpoint accepts only bounded, same-site JSON image requests',async()=>{
 const call=async(method,body,headers={})=>{
  const res={setHeader(k,v){this[k]=v},end(raw){this.data=JSON.parse(raw)}};
  await identify({method,body,headers:{'content-type':'application/json',...headers}},res);
  assert.match(res['Cache-Control'],/no-store/);
  return res.statusCode
 };
 assert.equal(await call('GET',{}),405);assert.equal(await call('POST',{image:'https://example.com/pack.png'}),400);
 assert.equal(await call('POST',{},{'sec-fetch-site':'cross-site'}),415);
 assert.equal(await call('POST',{},{'content-length':'8000000'}),413)
})
test('discard a fused date instead of proposing it as a lot',()=>{
 assert.equal(extractLabel([line('B.No.CHF-874FG.DEC.2021')]).code,'')
});
