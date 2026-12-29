// The order of sparse OCR blocks need not be the reading order. Use the
// positions of the actual ink, before consulting any list of known batches.
import {packText} from './pack.js';
const batches=/^(?:BATCH(?:[ .]*(?:NO|N0|NUMBER|CODE))?|B[ .-]*NO|LOT(?:[ .]*(?:NO|NUMBER))?|BN)$/;
const expiry=/^(?:EXP(?:IRY|IRES|IRATION)?|USE BEFORE|USE BY)(?:[ .]*(?:DATE|DT))?$/;
const made=/^(?:MFD|MFG|MANF|MAN|MANUFACTURED ON)(?:[ .,]*(?:DATE|DT))?$/;
const price=/^M[ .]*R[ .]*P(?:\s*₹)?$/;
const badPrefix=/^(?:LIC|MFG|EXP|PIN|GTIN|MRP|SN|IP|ISO|CODE|DRUG|HSN|REG|TIN|CIN|GST|FSSAI)(?:\b|\d)/;
const dateCode=/^(?:0?[1-9]|1[0-2]|JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[.\s'\/-]*(?:20)?\d{2}$/;
const clean=s=>s.toUpperCase().replace(/[–—‐]/g,'-').replace(/\s+/g,' ').trim().replace(/^[ :|#]+|[ .:|#]+$/g,'');
const plainLot=s=>s.length>=4&&s.length<=20&&/[0-9]/.test(s)&&/^[A-Z0-9]+(?:[-/][A-Z0-9]+)*$/.test(s)&&!dateCode.test(s)&&!badPrefix.test(s)&&packText('BATCH '+s).code===s;
function month(s){
 if(!dateCode.test(s))return '';
 // An unseparated number could also be a price or an identifier.
 return packText('EXP '+s).exp
}
const yearMonth=s=>Number(s.slice(3))*12+Number(s.slice(0,2));

export function positions(blocks){
 return (blocks||[]).flatMap(b=>b.paragraphs.flatMap(p=>p.lines)).map(line=>{
  const {x0,x1,y0,y1}=line.bbox;
  const text=clean(line.text);
  return {text,confidence:line.confidence,x0,x1,y0,y1,h:y1-y0,cy:(y1+y0)/2,date:month(text)}
 }).filter(b=>b.text&&b.h>0).sort((a,b)=>a.cy-b.cy)
}

// Pair a detached heading only with one nearby, same-row value to its right.
export function readRows(lines){
 const fields=[];
 for(const l of lines){
  if(l.confidence<50)continue;
  const kind=batches.test(l.text)?'code':expiry.test(l.text)?'exp':made.test(l.text)?'made':price.test(l.text)?'mrp':'';
  if(!kind)continue;
  const matches=lines.filter(v=>{
   const h=Math.max(v.h,l.h);
   if(v.x0<l.x1-2||v.x0-l.x1>14*h||Math.abs(v.cy-l.cy)>.72*h||v.confidence<50)return false;
   if(kind==='code')return plainLot(v.text);
   if(kind==='mrp')return /^\d{1,6}\.\d{2}$/.test(v.text);
   return !!v.date
  });
  if(matches.length===1){
   const v=matches[0];
   fields.push({[kind]:v.date||v.text,confidence:Math.min(v.confidence,l.confidence)})
  }
 }
 return fields
}

// When a curved surface hides the captions, look for one alphanumeric
// identifier directly above two aligned, chronologically ordered dates.
// Never search for a likely code in the alert list. Require a second read.
export function lotColumns(lines){
 const groups=[];
 for(const l of lines){
  if(l.confidence<63||!plainLot(l.text)||!/[A-Z]/.test(l.text)||!/[0-9].*[0-9]/.test(l.text))continue;
  const near=v=>Math.abs(v.cy-l.cy)<l.h*.8&&v.x1<l.x0&&l.x0-v.x1<12*l.h;
  if(lines.some(v=>near(v)&&/SERIAL|LIC|GTIN|DRUG CODE|PIN|M[ .]?R[ .]?P|\bS\/?N\b|REGIST|HSN|PRODUCT CODE/.test(v.text)))continue;
  const below=lines.filter(v=>v.cy>l.cy+.5*l.h&&v.cy-l.cy<8*l.h&&Math.abs(v.x0-l.x0)<.95*l.h&&v.h>=.48*l.h&&v.h<2.1*l.h);
  const [m,e]=below;
  if(!m?.date||!e?.date||e.confidence<60||below[2]?.date)continue;
  if(!/20\d\d$/.test(m.text)||!/20\d\d$/.test(e.text))continue;
  const gap=m.cy-l.cy;
  if(gap>3.5*l.h||Math.abs(e.cy-m.cy-gap)>.55*gap)continue;
  if(yearMonth(e.date)<=yearMonth(m.date)||yearMonth(e.date)-yearMonth(m.date)>120)continue;
  groups.push({line:l,code:l.text,made:m.date,exp:e.date})
 }
 return groups
}

export function readableTitle(lines){
 // Avoid promoting boilerplate, prices, OCR fragments or dates to a name.
 const skip=/^(?:TABLETS?|CAPSULES?|PACK|INCL(?:USIVE)?|MANF?|SHAKE|SYRUP|STERILE|STORAGE|STORE|DOSAGE|LICENSE|LOT|BATCH|TAXES|EXPIRY|EXPIRATION|MFG|DATE|MRP|MANUFACTURED|WARNING|CAUTION|BEFORE|KEEP|PRESCRIPTION|CAREFULLY|CONTENTS|COMPOSITION|PRICE|SCAN|DRUG|INDIA|NUMBER|TOTAL|PRINTED|SCHEDULE|AFTER|GTIN|SERIAL|PHARMA(?:CEUTICALS)?|SUSPENSION|INJECTION|BLISTER|CAUTION|LABEL|STRIP|TRAINING|SYNTHETIC|MARKETED|TRADE|MADE|EXTERNAL|MEDICINE|DIRECTIONS)$/;
 const names=lines.filter(l=>l.confidence>=70&&/^[A-Z]{4,}(?:-[A-Z]+)?$/.test(l.text)&&!skip.test(l.text));
 return names.sort((l,r)=>r.h-l.h)[0]?.text||''
}
