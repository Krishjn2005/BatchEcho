// Rebuild a frozen, signed index from the public NSQ Drugs table.
// Run in the repo root: node tools/expand.mjs <raw-response-cache> [--download]
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs';
import {generateKeyPairSync,createHash,sign} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {norm} from '../public/engine.js';
const cache=process.argv[2]||'.cache/nsq';
mkdirSync(cache,{recursive:true});
const months='JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ');
const clean=x=>String(x??'').replace(/\s+/g,' ').trim();
function date(s){
 const [mon,year]=clean(s).toUpperCase().split('-'),m=months.indexOf(mon)+1;
 return m&&/^20\d\d$/.test(year)?String(m).padStart(2,'0')+'/'+year:''
}
const digest=x=>createHash('sha256').update(x).digest('hex');
const records=JSON.parse(readFileSync('evaluation/ledger.json'));
const manifest={source:'https://cdscoonline.gov.in/CDSCO/viewPublicNSQDrug',months:[],parts:[]};
const parts=new Map();
for(let year=2025;year<=2026;year++){
 for(const [index,month] of months.entries()){
  if(year===2026&&index>=11)break;
  const label=month+'-'+year,period=year*100+index+1,doc='nsq-'+period;
  const file=cache+'/nsq-'+label+'.json',url='https://cdscoonline.gov.in/CDSCO/filteredNsqDrugTable?month='+label+'&source=All&tab=nsq';
  if(!existsSync(file)&&process.argv.includes('--download'))execFileSync('curl',['--retry','2','--max-time','60','-fsSL',url,'-o',file]);
  const raw=readFileSync(file);
  let text;
  try{text=new TextDecoder('utf-8',{fatal:true}).decode(raw)}catch{text=new TextDecoder('windows-1252').decode(raw)}
  const {aaData:rows,iTotalRecords}=JSON.parse(text);
  if(!rows.length||rows.length!==Number(iTotalRecords)||!rows.every(x=>x.dt_reporting_month_year.toUpperCase()===label))throw Error('Unexpected monthly source '+label);
  const part='nsq-'+year+'-'+(index<6?'a':'b');
  if(!parts.has(part))parts.set(part,[]);
  const data=parts.get(part);
  const previous=({202504:'april',202505:'may',202506:'june'})[period];
  const pdf=new Set(records.filter(r=>r.doc===previous).map(r=>norm(r.code)));
  const summary={doc,label,url,sha256:digest(raw),rows:rows.length,overlap:0,skipped:[],indexed:0};
  for(const [i,r] of rows.entries()){
   const code=clean(r.str_batch_no).replace(/\s/g,'').replace(/,$/,'').toUpperCase();
   const name=clean(r.str_product_name),maker=clean(r.str_manufactured_by).replace(/^M\/s\.?\s*/i,'');
   const brand=clean(r.str_brand_name);
   if(!name||!/^[-A-Z0-9/().]{3,32}$/.test(code)||!/[0-9]/.test(code)||norm(code).length<3||/-BRUISED$/i.test(code)){
    summary.skipped.push(i+1);continue
   }
   if(pdf.has(norm(code))&&/^CDSCO/i.test(r.str_reporting_source)){summary.overlap++;continue}
   const item={doc,row:i+1,code,name,maker,made:date(r.dt_manufacturing_date),exp:date(r.dt_expiry_date),reason:clean(r.str_nsq_result),lab:clean(r.str_reported_by_lab_or_state)};
   if(brand&&!/^(?:NA|N\/A|NIL|NOT APPLICABLE|NOT MENTIONED|-)$/i.test(brand))item.brand=brand;
   data.push(item);summary.indexed++;
  }
  manifest.months.push(summary)
 }
}
for(const [name,rows] of parts){
 const content=JSON.stringify(rows);
 writeFileSync('public/data/'+name+'.json',content);
 manifest.parts.push({name,sha256:digest(content),count:rows.length});
 console.log(name,rows.length,Buffer.byteLength(content))
}
const {publicKey,privateKey}=generateKeyPairSync('ed25519');
const signature=sign(null,Buffer.from(JSON.stringify(manifest)),privateKey).toString('base64url');
writeFileSync('public/data/nsq.json',JSON.stringify({manifest,signature},null,2)+'\n');
writeFileSync('public/nsq-key.js','export const snapshotKey='+JSON.stringify(publicKey.export({format:'jwk'}).x)+';\n');
const sum=fn=>manifest.months.reduce((t,m)=>t+fn(m),0);
console.log({tables:sum(m=>m.rows),skipped:sum(m=>m.skipped.length),overlap:sum(m=>m.overlap),added:sum(m=>m.indexed),total:records.length+sum(m=>m.indexed)})
