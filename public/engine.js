// Decision rules are independent of camera, file names, UI and benchmark labels.
export const norm=s=>String(s||'').toUpperCase().replace(/[^A-Z0-9?]/g,'');
export const term=s=>norm(s).replaceAll('?','');
export function distance(a,b){
 let p=Array.from({length:b.length+1},(_,i)=>i);
 for(let i=1;i<=a.length;i++){
  let t=[i];
  for(let j=1;j<=b.length;j++) t[j]=Math.min(t[j-1]+1,p[j]+1,p[j-1]+Number(a[i-1]!==b[j-1]));
  p=t;
 }
 return p.at(-1)
}
export function expiry(s){
 const m=String(s||'').match(/(?:^|\D)(0?[1-9]|1[0-2])\s*[/.-]\s*(?:20)?(\d\d)(?:\D|$)/);
 return m?m[1].padStart(2,'0')+'/20'+m[2]:''
}
export function parseLabel(text){
 const lines=text.toUpperCase().split(/[\r\n]+/).map(s=>s.trim()).filter(Boolean);
 const label=/\b(?:BATCH|B[.]?\s?NO|LOT|BN|BATCH\s*NO)\b[\s.:#-]*(?:NO[.:# ]+)?([A-Z0-9?][A-Z0-9?/-]{2,28})/;
 const code=lines.map(x=>x.match(label)?.[1]).find(c=>c&&/[0-9?]/.test(c))||
  lines.find(x=>/^[A-Z0-9/?-]{4,24}$/.test(x)&&/\d/.test(x)&&!expiry(x))||'';
 const exp=expiry(lines.find(x=>/\bEXP/.test(x)));
 const maker=lines.find(x=>/^(?:MFR|MFG BY|MAKER|BY)\b/.test(x))?.replace(/^(?:MFR|MFG BY|MAKER|BY)\b[. :]+/,'')||'';
 const name=lines.find(x=>/^(?:RX|DRUG|PRODUCT)\b/.test(x))?.replace(/^(?:RX|DRUG|PRODUCT)\b[. :]+/,'')||'';
 return {code,name,maker,exp}
}
function validGTIN(s){
 if(!/^\d{14}$/.test(s)||/^0+$/.test(s))return false;
 return Array.from(s).reduce((n,v,i)=>n+Number(v)*(i%2?1:3),0)%10===0
}
function gs1Month(s){
 if(!/^\d{6}$/.test(s))return '';
 const m=+s.slice(2,4),y=2000+Number(s.slice(0,2)),d=+s.slice(4);
 if(m<1||m>12||d>new Date(Date.UTC(y,m,0)).getUTCDate())return '';
 return s.slice(2,4)+'/'+y
}
export function parseGS1(s){
 if(typeof s!=='string'||s.length>2048)return null;
 const fields=new Map(),fixed={'01':14,'02':14,'11':6,'17':6};
 const put=(k,v)=>{
  if(!v||fields.has(k))throw Error('Missing or duplicate identifier');
  fields.set(k,v);
 };
 try{
  if(/^https?:\/\//i.test(s)){
   const u=new URL(s),p=u.pathname.split('/');
   let i=p.indexOf('01');
   if(i===-1)return null;
   for(;i<p.length;i+=2)if(p[i])put(p[i],decodeURIComponent(p[i+1]||''));
   for(const [k,v] of u.searchParams)if(['01','10','17','11','21'].includes(k))put(k,v)
  }else{
   let x=s.replace(/^\](?:Q3|d2)/,'');
   if(x.startsWith('('))x=x.replace(/\((\d{2})\)/g,'\u001d$1');
   while(x){
    x=x.replace(/^\u001d+/,'');if(!x)break;
    const ai=x.slice(0,2);x=x.slice(2);
    if(Object.hasOwn(fixed,ai)){
     const n=fixed[ai],v=x.slice(0,n);if(v.length!==n||!/^[0-9]+$/.test(v))return null;
     put(ai,v);x=x.slice(n)
    }else if(['10','21','37'].includes(ai)){
     const v=x.split('\u001d')[0];if(v.length>20)return null;
     put(ai,v);x=x.slice(v.length)
    }else return null
   }
  }
  const code=fields.get('10'),exp=gs1Month(fields.get('17')),made=gs1Month(fields.get('11'));
  const gtin=fields.get('01')||fields.get('02')||'';
  if(!code||!/^[A-Za-z0-9./-]{3,20}$/.test(code)||!/[0-9]/.test(code))return null;
  if(gtin&&!validGTIN(gtin)||fields.has('01')&&fields.has('02'))return null;
  if(fields.has('17')&&!exp||fields.has('11')&&!made||(!exp&&!gtin))return null;
  if(fields.has('37')&&!/^\d{1,8}$/.test(fields.get('37')))return null;
  return {code,exp,name:'',maker:'',gtin,...(made?{made}:{})}
 }catch{return null}
}
function same(a,b){
 if(!a||!b||/under investigation|not mentioned/i.test(b))return 0;
 const v=term(a),w=term(b);
 return v.length>=3&&(w.startsWith(v)||v.startsWith(w))?1:-1
}
export function rank(input,records){
 const c=norm(input.code);
 const rows=[];
 if(c.length<3||!/[0-9]/.test(c)||c.length>32||/\?{2}/.test(c))return [];
 for(const r of records){
  const actual=norm(r.code);
  if(Math.abs(c.length-actual.length)>1)continue;
  const d=distance(c,actual);
  if(d>1)continue;
  if(c.includes('?')&&(actual.length!==c.length||![...c].every((x,i)=>x==='?'||x===actual[i])))continue;
  const byName=same(input.name,r.name);
  const product=r.brand&&same(input.name,r.brand)===1?1:byName;
  const checks=[product,same(input.maker,r.maker),input.exp&&r.exp?(expiry(input.exp)===r.exp?1:-1):0];
  const n=checks.filter(x=>x===1).length,bad=checks.includes(-1);
  // Scores order plausible records. They are not probabilities.
  const optical=s=>s.replace(/[OQ6]/g,'0').replace(/[I1L]/g,'1').replace(/[ZS]/g,x=>x==='Z'?'2':'5').replace(/B/g,'8');
  const confusable=d===1&&optical(c)===optical(actual);
  const score=(d===0?96:45)+(confusable?10:0)+n*6-checks.filter(x=>x<0).length*8;
  rows.push({record:r,d,score,checks,bad,n});
 }
 return rows.sort((a,b)=>b.score-a.score)
}
export function decide(input,records){
 const c=norm(input.code), hits=rank(input,records), best=hits[0];
 let status='NOT LISTED';
 if(!records.length||c.length<3||!/[0-9]/.test(c)||c.length>32||(!best&&(c.includes('?')||input.uncertain)))status='RETRY';
 else if(best){
   const tie=hits[1]?.score===best.score;
   if(best.d===0&&!best.bad&&!tie&&!input.uncertain)status='MATCH';
   else if(!best.d||c.includes('?')||best.score>=73||(!input.photo&&(best.n>=2||input.uncertain||(!input.exp&&!input.maker&&!input.name))))status='NEAR MATCH';
   else if(best.d===1)status='RETRY';
 }
 // Glare can truncate a longer batch to a plausible short prefix.
 // A confirmed manual entry still supports genuinely short identifiers.
 if(input.photo&&c.length<=4&&status==='NOT LISTED')status='RETRY';
 return {status,hits,score:best?.score||0}
}
export const alerted=s=>s==='MATCH'||s==='NEAR MATCH';
export function recheck(stock,records){
 return stock.map(i=>({...i,...decide(i,records)}))
}
export const median=a=>{let v=[...a].sort((a,b)=>a-b);return v.length?(v[Math.floor((v.length-1)/2)]+v[Math.floor(v.length/2)])/2:0};
export const csvCell=value=>{let s=String(value??'');return '"'+(/^[\s]*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'};
