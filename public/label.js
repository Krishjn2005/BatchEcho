// Build an editable transcription, never predict a medicine from a batch list.
import {packText} from './pack.js';
import {norm} from './engine.js';
import {positions,readRows,lotColumns,readableTitle} from './layout.js';

const clean=t=>t.normalize('NFKC').replace(/[®™©]/g,'').replace(/[‐–—]/g,'-').replace(/\s+/g,' ').trim();
const ignore=/^(?:Rx|Google|Browser|WhatsApp|Front|Back|Phone|Photo|EXP|LOT|MFG|Batch|Contents|Date|Manuf|Manufactur|Store|Dosage|Dose|Price|Shake|Keep|Product|Tab[líi]|Doses|Sterile|Pharma|Manufact|Packed|Market|Capsule|Prescription|Direction|Warning|Distributor|Instruction|Liquid|Nutrition|Expiry|Expdate|See|Read|Before|Use |For |After|Caution|Compos|Each|Scan|Licence|Licen|GOVT|Strip|Colour|Excip|Storage|Syrup|Suspension|Coated|Ingredients|Medicine|Serial|Trade|MRP|Manufactur|Printed|Shelf|India|Tested|Certified|Salts|Sample\b|Schedule|Quality|Inclusive|Injection|CONTAINS|SODIUM\b|\w+by$)/i;
const form=/\b(?:Tablets?|Capsules?|Suspension|Solution|Injection|Syrup|Cream|Powder|Drops|Gel|Ointment|Spray|Inhaler|Granules)\b/i;
const format=t=>clean(t).replace(/([a-z])([A-Z][a-z]+)/g,'$1 $2').replace(/^(?:Rx|Brand(?: Name)?|Product(?: Name)?)\s*[:.-]?\s+/i,'').replace(/[.,:;-]+$/,'').trim();
function product(lines){
 const size=Math.max(1,...lines.map(l=>l.h)),candidates=[];
 for(const l of lines){
  const name=format(l.text);
  if(l.confidence<.875||name.length<4||name.length>46||ignore.test(name)||!/^[A-Za-z][A-Za-z-]{2,}/.test(name))continue;
  if(!/^[\w &+./()-]+$/.test(name)||!/[aeiouy]/i.test(name)||/\b(?:by|mfg|lic|mrp|batch|lot|no|manufacturing|india|ltd|BEFORE|TAXES|register|design|address|expiry|only|well|info|storage|including|per|app|over|shake|use)\b/i.test(name)||/\d{4,}|pharma|taxes|marketing|medical|contain|beforeuse|limited|expir|instruct|manufact|physician|[^ ]by$/i.test(name))continue;
  if(/^[A-Z]{1,3}\d|^[A-Z]+-?\d+[A-Z]/.test(name)||(!form.test(name)&&name.split(' ').length>3))continue;
  const caps=!!readableTitle([{...l,text:name,confidence:l.confidence*100}]);
  const single=/^[A-Z][A-Za-z-]{2,}(?:[ -](?:[A-Z]{1,4}|\d{1,3}(?:\.\d+)?(?: ?mg)?)){0,2}$/.test(name)||
   /^[A-Z][a-z]{3,}\d{1,3}$/.test(name);
  const generic=form.test(name)&&name.split(' ').length>=2;
  if(!caps&&!single&&!generic&&!/^[A-Z][a-z]{3,} [A-Z][a-z]{2,}$/.test(name))continue;
  if(l.h<size*.42||(!caps&&l.h<size*.49&&!l.colored))continue;
  const score=l.h/size*2+(caps?2:single?1.3:generic?.42:0)+l.confidence*4+(l.colored?.34:0);
  candidates.push({name,score,l})
 }
 const sorted=candidates.sort((a,b)=>b.score-a.score);
 return sorted[0]?.name||''
}
function unique(values,fn=norm){
 const map=new Map();
 for(const value of values)if(value)map.set(fn(value),value);
 return map.size===1?[...map.values()][0]:''
}
function tilted(lines){
 // A slanted panel can put a value above its caption. Require an ordered,
 // aligned pair of neighbouring batch and expiry rows with distinct types.
 const labels=lines.filter(l=>l.confidence>80&&/^(?:BATCH(?:[ .]*(?:NUMBER|NO))?|LOT|B[ .]*NO|EXP(?:IRY)?(?:[ .]*DATE)?|USE BEFORE)$/.test(l.text));
 const fields=[];
 for(const l of labels){
  const code=/^(?:BATCH|B\b|LOT)/.test(l.text);
  const candidates=lines.filter(v=>v.x0>l.x1&&v.x0-l.x1<16*Math.max(v.h,l.h)&&Math.abs(v.cy-l.cy)<2.4*Math.max(v.h,l.h)&&v.confidence>=85&&(code?!v.date&&/^\d{4,12}$/.test(v.text):v.date));
  if(candidates.length===1)fields.push({l,v:candidates[0],code})
 }
 if(fields.length!==2||fields[0].code===fields[1].code)return [];
 const [a,b]=fields,H=Math.max(a.v.h,b.v.h);
 if(a.v.cy>=b.v.cy||Math.abs(a.v.x0-b.v.x0)>H||Math.abs(a.l.x0-b.l.x0)>2*H||Math.abs((a.v.cy-b.v.cy)-(a.l.cy-b.l.cy))>H*1.5)return [];
 return fields.map(({code,v})=>code?{code:v.text}:{exp:v.date})
}
export function extractLabel(rows,symbols=[]){
 const all=rows.map(r=>({...r,text:clean(r.text)})).filter(l=>l.text.length>1);
 const raw=all.filter(l=>!l.colored&&l.confidence>=.73);
 const lines=positions([{paragraphs:[{lines:raw.map(l=>({text:l.text,confidence:l.confidence*100,bbox:{x0:l.x,x1:l.x+l.w,y0:l.y,y1:l.y+l.h}}))}]}]);
 const fields=[...symbols,...readRows(lines),...tilted(lines),...lotColumns(lines)];
 for(const l of raw){
  // Parse only self-contained labels or spatially paired fields. Never join
  // the end of a licence number to the start of a lot or medicine name.
  const r=packText(l.text);
  for(const code of r.codes)fields.push({code});
  if(r.exp||r.made)fields.push({exp:r.exp,made:r.made})
 }
 const name=product(all);
 const amounts=new Set(),detail=[];
 let maker='';
 for(const l of raw){
  if(l.confidence<.90)continue;
  const text=format(l.text),units=packText(text).units;
  if(units&&!/licen|dosage|batch|\bdate|\bLOT\b/i.test(text))for(const u of units.split(' · '))amounts.add(u);
  if(!maker&&/\b(?:pharmaceuticals?|pharma|laboratories|healthcare|biotech|labs)\b/i.test(text)&&text.length<70&&/\b(?:Ltd|Limited|Pvt|Inc|LLP)\b/i.test(text))maker=text;
  if(!name||norm(name)===norm(text)||ignore.test(text)||l.h<7||text.length>78||text.length<5)continue;
  if((form.test(text)||/\b(?:and|Sodium|Hydrochloride|Potassium|Sulphate|Acid|IP|BP|USP)\b$/i.test(text)||units&&/[a-z]{4}/i.test(text))&&!/\b(?:price|strip|per|by|store|dose|batch|only|contains|taxes|adult)\b/i.test(text)){
   if(!detail.some(v=>norm(v)===norm(text)))detail.push(text)
  }
 }
 const value=k=>unique(fields.map(v=>v[k]));
 const conflict=['code','made','exp','gtin'].some(k=>new Set(fields.map(v=>norm(v[k])).filter(Boolean)).size>1);
 return {name,maker,amounts:[...amounts].slice(0,4),detail:detail.slice(0,3),code:value('code'),exp:value('exp'),made:value('made'),gtin:value('gtin'),conflict,lines:raw.map(r=>r.text)}
}
export function joinLabels(labels){
 const get=k=>unique(labels.map(v=>v[k]));
 const differences=['name','code','exp','made','gtin'].filter(k=>new Set(labels.map(v=>norm(v[k])).filter(Boolean)).size>1);
 const conflict=labels.some(x=>x.conflict)||differences.length>0;
 const details=k=>[...new Set(labels.flatMap(x=>x[k]||[]))].slice(0,4);
 if(conflict)return {conflict:true,name:'',maker:'',detail:[],amounts:[],code:'',exp:'',made:'',gtin:''};
 return {name:get('name'),maker:get('maker'),detail:details('detail'),amounts:details('amounts'),exp:get('exp'),code:get('code'),made:get('made'),gtin:get('gtin'),conflict:false}
}
