import {test} from 'node:test';
import assert from 'node:assert/strict';
import {lineGeometry,candidate,consensus,stampedCode} from '../public/focus.js';
import {readFileSync} from 'node:fs';

test('selected text follows the two taps in reading order',()=>{
 const segment=lineGeometry({x:7,y:90},{x:7,y:10},25);
 assert.deepEqual(segment,{x:7,y:50,width:80,height:20,angle:-Math.PI/2});
 assert.equal(lineGeometry({x:1,y:2},{x:2,y:3}),null);
 assert.equal(lineGeometry({x:1,y:2},{x:68,y:34},NaN),null)
});
test('line OCR discards prices, dates, short strings, ID fields and dose text',()=>{
 for(const text of ['GTIN98765','MRP 120','EXP02/27','02/2027','02-04-2027','APR2028','1234567891234','D34','500MG','390.20','CG2','GTL1','BLURRED',''])assert.equal(candidate(text),'',text);
 assert.equal(candidate('TLL-504'),'TLL-504');
 assert.equal(candidate('ZK91283'),'ZK91283')
});
test('stamp detection needs a batch prefix and a separated batch token',()=>{
 for(const text of ['ZK91283','LOT 01/2026','EXP 10/28','B.NO.12345678','B.No.AA2008MFG','PRICE ZK93729','LIC. A982833','BNO 43'])assert.equal(stampedCode(text),'',text);
 assert.equal(stampedCode('B.No. ZK91283'),'ZK91283')
});
test('one confident read is insufficient and different plausible readings need human input',()=>{
 const a={text:'ZK91283',confidence:89},b={text:'ZK912B3',confidence:66};
 assert.equal(consensus([a]),'');
 assert.equal(consensus([a,{...a,confidence:8}]),'');
 assert.equal(consensus([{...a,confidence:46},{...a,confidence:47}]),'');
 assert.equal(consensus([a,b,a]),'');
 assert.equal(consensus([a,{...a,confidence:53}]),a.text)
});
test('focus recognition cannot use a known example or a list of alert codes',()=>{
 const source=readFileSync(new URL('../public/focus.js',import.meta.url),'utf8');
 assert.doesNotMatch(source,/\bfetch\(|\bimport\b|XFA20002|07E184|foil\.jpg|\.name\b/)
})
