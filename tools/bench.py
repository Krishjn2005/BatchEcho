"""Chromium integration benchmark, one off-screen browser with requests fulfilled only from public/."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json, mimetypes, os, sys
from urllib.parse import urlparse
root=Path(__file__).resolve().parents[1]
def serve(r):
 u=urlparse(r.request.url)
 if u.netloc!='bench.local':return r.abort()
 p=(root/'public'/u.path.lstrip('/')).resolve()
 if not p.is_relative_to(root/'public') or not p.is_file():return r.fulfill(status=404,body='Missing')
 return r.fulfill(path=str(p),content_type='application/javascript' if p.suffix=='.js' else mimetypes.guess_type(p)[0] or 'application/octet-stream')
pageHTML="""<!doctype html><meta charset=utf-8><style>@font-face{font-family:Mono;font-weight:500;src:url('/fonts/mono.woff2')}</style>
<script src="/ocr/tesseract.min.js"></script><script src="/ocr/jsqr.js"></script><script type="module">
import {scan,startOCR} from './read.js';
import {renderLabel,packs,modes} from './demo.js';
import {norm,median,decide} from './engine.js';
import {verify} from './verify.js';
window.test=async()=>{
 const rows=[];
 for(const [i,month] of ['april','may','june'].entries()){
 let packet=await (await fetch('data/'+month+'.json')).json();
 rows.push(...(await verify(packet,202503+i)).records);
 }
 const t0=performance.now();await startOCR();
 console.log('Model ready in '+(performance.now()-t0)+'ms')
 async function trial(item,style,n){
  const c=await renderLabel(item,style,n);
  const x=await scan(c,rows);
  if(location.search)console.log(x.raw);const correct=norm(x.input.code)===norm(item.code);
  const base=decide({code:x.input.first??x.input.code},rows);
  return {code:item.code,style,first:x.input.first,read:x.input.code,observed:x.status,ms:x.ms,score:x.score,correct,confidence:x.confidence,baseline:base.hits.length?(base.hits[0].d===0?2:1):0}
 }
 const ten=[];
 for(const [i,p] of packs.entries()){
 const x=await trial(p,modes[i%5],i+1);
 console.log(JSON.stringify(x));ten.push(x)
 }
 if(location.search)return {ten};
 let seed=78130;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const order=rows.filter(r=>r.code.length>=5&&r.code.length<14&&!r.doc.startsWith('spurious')).map(r=>({...r,shuffle:rand()})).sort((a,b)=>a.shuffle-b.shuffle);
 const cs=new Set(rows.map(r=>norm(r.code)));
 const alphabet='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
 const test=[];
 for(let i=0;i<300;i++){
  const r=order[i%order.length],listed=i<100;
  let code=r.code,exp=r.exp;
  if(!listed){
   do{
    let s=[...norm(r.code)];
    const cnt=i<150?1:i<200?2:s.length,ix=s.map((x,j)=>[j,rand()]).sort((a,b)=>a[1]-b[1]);
    for (const [j] of ix.slice(0,cnt)){let a=s[j];while(s[j]===a)s[j]=alphabet[Math.floor(rand()*alphabet.length)]}
    code=s.join('');
   }while(cs.has(norm(code)));
   cs.add(norm(code));
   if(i%2)exp='08/2031'
  }
  const item={name:r.name.toUpperCase().replace(/[^A-Z0-9 ]/g,'').trim().slice(0,19),maker:r.maker.toUpperCase().replace(/[^A-Z0-9 ]/g,'').trim().slice(0,14),exp,code};
  test.push({item,listed,style:['clean','glare','blur','dot'][i%4],seed:Math.floor(rand()*2147483647)})
 }
 const output=[];
 for(let i=0;i<test.length;i++){
  const a=test[i],x=await trial(a.item,a.style,a.seed);
  output.push({...a,...x});
  if(i%50===49)console.log(i+1+' of '+test.length)
 }
 return {ten,output}
};
</script>"""
def run(smoke):
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.environ.get('CHROME'),args=['--no-sandbox','--disable-dev-shm-usage'])
  t=b.new_page()
  t.route('**/*',serve)
  if '--repeat' in sys.argv:
   global pageHTML
   pageHTML=pageHTML.replace('let seed=78130;', 'let seed=925147;')
  t.route('https://bench.local/test*',lambda r:r.fulfill(content_type='text/html',body=pageHTML))
  t.on('pageerror',lambda e:print(e,flush=True));t.on('console',lambda m:print(m.text[:340],flush=True))
  t.goto('https://bench.local/test'+('?smoke' if smoke else ''))
  t.evaluate('document.fonts.ready');t.wait_for_function('!!window.test')
  result=t.evaluate('window.test()');result['chromium']=b.version;b.close()
 if not smoke:
  (root/('evaluation/repeat.json' if '--repeat' in sys.argv else 'evaluation/results.json')).write_text(json.dumps(result,indent=1))
 return result
if __name__=='__main__':
 run('--smoke' in sys.argv)
