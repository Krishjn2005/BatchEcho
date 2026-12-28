import {readFileSync as read,writeFileSync as write} from 'node:fs';
import {median,alerted} from '../public/engine.js';
const {ten,output,chromium}=JSON.parse(read('evaluation/results.json'));
const stat=(data,fn)=>{
 const pos=data.filter(x=>x.listed),neg=data.filter(x=>!x.listed);
 const tp=pos.filter(fn).length,fp=neg.filter(fn).length;
 return {tp,fp,n:pos.length,m:neg.length,recall:100*tp/pos.length,fpr:100*fp/neg.length}
};
function curve(key){
 const scores=[Infinity,...new Set(output.map(x=>x[key]).filter(x=>x>0))].sort((a,b)=>b-a);
 return scores.map(s=>({threshold:s,...stat(output,x=>x[key]>=s)})).filter(x=>x.fpr<=1).sort((a,b)=>b.tp-a.tp||a.fp-b.fp||b.threshold-a.threshold)[0]
}
const summary={chromium,ten,ms:median(ten.slice(0,5).map(x=>x.ms)),total:ten.reduce((a,b)=>a+b.ms,0),allMedian:median(output.map(x=>x.ms)),at1:curve('score'),fuzzy:curve('baseline'),app:stat(output,x=>alerted(x.observed)),retries:output.filter(x=>x.observed==='RETRY').length,byStyle:{}};
for(const s of ['clean','blur','glare','dot']){
 const rows=output.filter(x=>x.style===s);
 summary.byStyle[s]={...stat(rows,x=>x.score>=summary.at1.threshold),exact:rows.filter(x=>x.correct).length}
}
console.log(summary);
const again=JSON.parse(read('evaluation/repeat.json'));
const held=again.output;
summary.repeat={
  seed:925147,threshold:73,
  ...stat(held,x=>x.score>=73),
  baseline:stat(held,x=>x.baseline>=2),
  app:stat(held,x=>alerted(x.observed)),
  retry:held.filter(x=>x.observed==='RETRY').length,
  listedRetry:held.filter(x=>x.listed&&x.observed==='RETRY').length,
  listedAbsent:held.filter(x=>x.listed&&x.observed==='NOT LISTED').length,
  medianMs:median(held.map(x=>x.ms)),
};
write('public/data/report.json',JSON.stringify(summary,null,2));
