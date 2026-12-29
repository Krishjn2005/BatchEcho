// Extract visible English pack text independently of the alert list.
// A printed candidate is never a product identity or a prescribing instruction.
import {norm,decide} from './engine.js';

const months=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
const dateToken=/^(?:(?:0?[1-9]|[12]\d|3[01])[.\/-])?(0?[1-9]|1[0-2]|JAN[A-Z]*|FEB[A-Z]*|MAR[A-Z]*|APR[A-Z]*|MAY|JUN[A-Z]*|JUL[A-Z]*|AUG[A-Z]*|SEP[A-Z]*|OCT[A-Z]*|NOV[A-Z]*|DEC[A-Z]*)[\s.\/'-]*(20\d\d|\d\d)(?![A-Z0-9])/;
const dateField=(t,pattern)=>{
 for(const v of t.matchAll(new RegExp(pattern.source,'g'))){
  const token=t.slice(v.index+v[0].length).replace(/^[\s.:-]*(?:(?:DATE|DT|END|OF MFG)\b[\s.:-]*)?/,'');
  // A compact numeric string can also be a price or batch.
  if(/^\d{3,}/.test(token))continue;
  const m=token.match(dateToken);
  if(!m)continue;
  const month=Number(m[1])||months.indexOf(m[1].slice(0,3))+1;
  return String(month).padStart(2,'0')+'/20'+m[2].slice(-2)
 }
 return ''
};
const batch=/\b(?:BATCH(?:\s*\.?\s*(?:NUMBER|NO|N0|CODE))?|B\s*[.-]?\s*(?:NO|N0|NUMBER)|LOT(?:\s*[.#-]?\s*(?:NO|N0|NUMBER))?|BN)(?=[.\s:#=/-]|\d)[\s.:#=/-]*([A-Z0-9?][A-Z0-9?./-]{1,30}[A-Z0-9?])(?![A-Z0-9?./-])/g;
const unit=/\b\d+(?:\.\d+)?\s*(?:MCG|MG|G|IU|ML|%)(?:\s*\/\s*(?:\d+\s*)?(?:ML|G))?(?![A-Z])/g;
const header=/\b(?:BATCH|B[. ]*NO|LOT|M[. ]?R[. ]?P|EXP(?:IRY|IRES)?|MFG|MFD|MFR|MKT|MARKETED|MANUFACTURED|MANUF|LIC(?:ENCE)?|SCHEDULE|WARNING|DATE|DOSAGE|EACH|STORE|STORAGE|COLOUR|KEEP|PRICE|COMPOSITION|CONTAINS|FOR SALE|PRESCRIPTION|NET QTY|TRAINING|SYNTHETIC|PVT|LTD|SWALLOW|RETAIL|PHARMACIST|TAXES|PROTECT|CHILDREN|DIRECTED|INDIA|CAUTION|ONLY|DRUGS|DISTRIBUTED)\b/;
const trim=s=>s.replace(/^[^A-Z0-9]+|[^A-Z0-9%)]+$/g,'').replace(/\s+/g,' ').trim();
function nameLine(lines){
 const named=lines.map(l=>l.match(/^(?:RX|PRODUCT(?: NAME)?|BRAND(?: NAME)?|DRUG(?: NAME)?)\b[. :-]+(.+)/)?.[1]).find(x=>x&&/[A-Z]{3}/.test(x)&&!header.test(x));
 if(named)return trim(named).slice(0,90);
 const options=lines.map(l=>trim(l.split(header)[0])).filter(l=>/^[A-Z][A-Z-]{2}/.test(l)&&l.length<=82&&!/^(?:TABLETS?|CAPSULES?|INJECTION|SYRUP|IP|USP|FILM COATED|BLISTER|PACK|READ|TAKE|NOT|AFTER|BEFORE|USE|NON|NEW|MADE|PER|AND|THE|SEE|DO|ALL|UNDER|FROM|BOX|LABS?|TEAR|INCL|BATCH|MFG|MFD|EXP|LICENSE|MFR|LOT|UNIT|MAR|JAN|FEB|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\b/.test(l));
 // Prefer a short brand-like line over a long ingredients paragraph.
 return options.find(l=>/^[A-Z][A-Z-]{2,}(?:\s+[A-Z]{1,3})?$/.test(l))||
  options.find(l=>/\b(?:TABLETS?|CAPSULES?|SYRUP|GEL|SUSPENSION|INJECTION)\b/.test(l)||l.match(unit))||
  options.find(l=>l.split(' ').length<=3)||''
}
export function packText(text){
 const lines=String(text||'').normalize('NFKC').toUpperCase().replace(/[‐–—]/g,'-').replace(/[®™]/g,' ').split(/[\r\n]+/).map(x=>x.trim().replace(/[ \t]+/g,' ')).filter(Boolean);
 // Handle a common two-row foil layout without treating a random code or
 // number found elsewhere on the package as a batch.
 const flat=lines.join(' ').replace(
  /\b(?:BATCH(?:\s*\.?\s*NO)?|B\.?\s*NO|LOT(?: NO)?)\s*[. :|]*MF[DG][. :|]*(?:DATE[. :|]*)?EXP(?:IRY)?[. :|]*(?:DATE[. :|]*)?([A-Z0-9/-]{3,25})\s+(\d\d?[./-](?:20)?\d\d)\s+(\d\d?[./-](?:20)?\d\d)\b/g,
  'BATCH $1 MFG $2 EXP $3');

 const codes=[];
 for(const m of flat.matchAll(batch)){
  const c=m[1];
  // A blurred photo can merge MFG or EXP and a printed date into the lot.
  // Do not guess where the original code ended.
  if(/(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[./-]20[0-9]{2}$/.test(c))continue;
  const looksLikeDate=/^(?:\d{1,2}|[A-Z]{3})[./-](?:20)?\d\d$/.test(c)&&dateToken.test(c);
  if(!/\d/.test(c)||norm(c).length<3||looksLikeDate||/^\d+\.\d{1,2}$/.test(c)||/^\d+(?:MG|ML|MCG)$/.test(c)||/^(?:EXP|MFG|MFD|MRP|RS)[./-]/.test(c))continue;
  if(!codes.some(s=>norm(s)===norm(c)))codes.push(c)
 }
 const maker=lines.map((l,i)=>{
  const m=l.match(/\b(?:(?:MANUFACTURED|MANUFACTURE|MANUF|MFD|MFG|MFRD)\.?\s*(?:&\s*(?:MKT(?:D)?\.?|MARKETED)\s*)?BY|MFR|MAKER)\b[. :\-]*(.*)$/);
  if(!m)return '';
  const value=(m[1]||lines[i+1]||'').split(/\b(?:BATCH|B[. ]*NO|LOT|EXP|MFG|MFD|MKT|MARKETED|LIC|MRP)\b/)[0];
  return /[A-Z]{3}/.test(value)?trim(value).slice(0,100):''
 }).find(Boolean)||'';
 const mrp=flat.match(/\bM\s*\.?\s*R\s*\.?\s*P\b[. :\-]*(?:\(.*?\)\s*)?(?:INR|RS\.?|₹)?\s*[:=]?\s*(\d{1,6}(?:\.\d\d?)?)(?![.\d])/i)?.[1]||'';
 const exp=dateField(flat,/\b(?:EXPIRY|EXPIRATION|EXPIRES|EXP|USE BEFORE|USE BY)(?=[. :\d/-])/);
 const made=dateField(flat,/\b(?:MFD|MFG|MANF|MANUFACTURED ON|MANUFACTURING)(?=[. :\d/-])/);
 const name=nameLine(lines);
 const strengths=[...new Set(flat.match(unit)||[])].slice(0,4);
 return {code:codes[0]||'',codes,name,maker,exp,made,mrp,units:strengths.join(' · ')}
}

export function expiryNote(exp,made='',now=new Date()){
 const month=s=>/^(0[1-9]|1[0-2])\/20\d\d$/.test(s)?Number(s.slice(3))*12+Number(s.slice(0,2)):0;
 const end=month(exp),start=month(made),today=now.getFullYear()*12+now.getMonth()+1;
 if(start>today||(start&&end&&start>end))return 'conflict';
 if(end&&end<today)return 'past';
 if(end===today)return 'current';
 return ''
}

// A disagreement between sources does not get resolved by choosing the
// nearest database entry. The user must check the printed label.
export function combinePack(reads,records,qr,layout={}){
 const symbols=Array.isArray(qr)?qr:qr?[qr]:[];
 const parsed=reads.map(r=>({...packText(r.text),confidence:r.confidence||0}));
 for(const field of layout.fields||[])parsed.push({...field,codes:field.code?[field.code]:[]});
 const p={};
 for(const key of ['name','maker','exp','made','mrp','units']){
  const candidates=parsed.filter(r=>r[key]);
  let best=candidates[0];
  if(key==='name'||key==='maker'){
   for(const next of candidates.slice(1)){
    const a=norm(best[key]),b=norm(next[key]);
    const prefix=a.slice(0,Math.max(4,a.length-1));
    if(b.length>a.length&&b.startsWith(prefix)&&next.confidence>=50)best=next
   }
  }
  p[key]=best?.[key]||''
 }
 if(layout.title!==undefined){
  const printed=reads.some(r=>/^(?:RX|PRODUCT(?: NAME)?|BRAND(?: NAME)?|DRUG(?: NAME)?)[ .:-]+[A-Z]{3}/im.test(r.text));
  if(!printed)p.name=layout.title;
  // The rupee sign is often recognised as a solitary '2'.
  if(!/^\d+\.\d{1,2}$/.test(p.mrp))p.mrp='';
 }
 const codes=new Map(),dates=new Set(),products=new Set();
 for(const r of parsed){
  for(const code of r.codes)codes.set(norm(code),code);
  if(r.exp)dates.add(r.exp)
 }
 for(const symbol of symbols){
  codes.set(norm(symbol.code),symbol.code);
  if(symbol.exp){dates.add(symbol.exp);p.exp=symbol.exp}
  if(symbol.made)p.made=symbol.made;
  if(symbol.gtin){products.add(symbol.gtin);p.gtin=symbol.gtin}
 }
 const conflict=codes.size>1||dates.size>1||products.size>1||!!layout.conflict;
 const code=codes.size===1?[...codes.values()][0]:'';
 const trusted=!!symbols.length||parsed.some(r=>r.code&&r.confidence>=63);
 const uncertain=conflict||!trusted||norm(code).length<4||code.includes('?')||expiryNote(p.exp,p.made)==='conflict';
 if(dates.size>1)p.exp='';
 if(products.size>1)p.gtin='';
 const input={...p,code,photo:true,uncertain};
 const result=decide(input,records);
 if(result.status==='MATCH'&&!result.hits[0]?.n)result.status='NEAR MATCH';
 // Unlabelled columns are never enough for a negative check or a
 // definitive alert without both product and expiry corroboration.
 const inferred=!!layout.inferred&&!symbols.length;
 if(inferred){
  if(result.status==='MATCH'&&!(result.hits[0].checks[0]===1&&result.hits[0].checks[2]===1))result.status='NEAR MATCH';
  if(result.status==='NOT LISTED')result.status='RETRY';
  if(result.status!=='MATCH')input.uncertain=true
 }
 if(conflict||!code){result.status='RETRY';result.hits=[];result.score=0}
 const reason=conflict?'conflict':!code?'missing':inferred&&result.status==='RETRY'?'column':!trusted?'faint':'';
 const method=symbols[0]?.format||(symbols.length?'GS1 + photo':inferred?'Photo · column':'Photo');
 return {...result,input,pack:true,reason,inferred,alternatives:[...codes.values()],raw:reads.map(r=>r.text.trim()).filter(Boolean).join('\n\n'),method}
}
