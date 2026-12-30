"""Run after npm run build. One offline Chromium worker. Writes a manifest, optional PNGs and an aggregate."""
from pathlib import Path
import os, json, random, hashlib, re, base64, argparse, statistics
from playwright.sync_api import sync_playwright
from bench import root, serve

SEED=20261230
def load(name):
    return json.loads((root/name).read_text())
def norm(s):
    return re.sub('[^A-Z0-9]','',s.upper())
def make_cases():
    # Freeze the design before OCR. Never use a prediction to select a case.
    rng=random.Random(SEED)
    banned={norm(x['code']) for name in ['results','repeat'] for k in ['ten','output']
            for x in load('evaluation/'+name+'.json')[k]}
    rows=load('evaluation/ledger.json')
    for part in load('public/data/nsq.json')['manifest']['parts']:
        rows.extend(load('public/data/'+part['name']+'.json'))
    assert len(rows)==4370
    unavailable={norm(x['code']) for x in rows}|banned
    pool=[r for r in rows if r['doc'].startswith('nsq-2026') and norm(r['code']) not in banned
          and re.fullmatch('[A-Z0-9-]{5,13}',r['code']) and re.search('[0-9]',r['code']) and r['exp']]
    rng.shuffle(pool)
    seen=set()
    def short(s,n):
        return re.sub('[^A-Z0-9 ]','',s.upper()).strip()[:n]
    cases=[]
    for r in pool:
        if len(cases)==300: break
        base=norm(r['code'])
        if base in seen: continue
        seen.add(base)
        i=len(cases)
        listed=i<100
        code,exp=r['code'],r['exp']
        changes=0 if listed else (1 if i<150 else 2 if i<200 else len(base))
        if not listed:
            while True:
                s=list(base)
                for j in rng.sample(range(len(s)),changes):
                    s[j]=rng.choice('23456789ABCDEFGHJKLMNPQRSTUVWXYZ'.replace(s[j],''))
                code=''.join(s)
                if code not in unavailable and re.search('[0-9]',code): break
            unavailable.add(code)
            if i%2: exp='08/2031'
        cases.append(dict(id=f'synthetic-{i+1:03d}',listed=listed,style=['clean','glare','blur','dot'][i%4],
                    seed=rng.randrange(1,2**31),source=r['doc'],row=r['row'],changes=changes,
                    item=dict(code=code,name=short(r['name'],19),maker=short(r['maker'],14),exp=exp)))
    rng.shuffle(cases)
    assert len(cases)==len({norm(x['item']['code']) for x in cases})==300
    return cases

def metrics(rows):
    def count(flag):
        positives=[x for x in rows if x['listed']]
        negatives=[x for x in rows if not x['listed']]
        tp=sum(flag(x) for x in positives)
        fp=sum(flag(x) for x in negatives)
        return dict(n=len(positives),m=len(negatives),tp=tp,fp=fp,recall=100*tp/len(positives),fpr=100*fp/len(negatives))
    alert=lambda x: x['observed'] in ['MATCH','NEAR MATCH']
    return dict(**count(alert),scoreRule=count(lambda x:x['score']>=73),
                exactBaseline=count(lambda x:x['baseline']==2),fuzzyOneEdit=count(lambda x:x['baseline']>=1),
                listedRetry=sum(x['listed'] and x['observed']=='RETRY' for x in rows),
                listedAbsent=sum(x['listed'] and x['observed']=='NOT LISTED' for x in rows),
                negativeRetry=sum(not x['listed'] and x['observed']=='RETRY' for x in rows),
                exactReads=sum(norm(x['read'])==norm(x['item']['code']) for x in rows),
                medianMs=statistics.median(x['ms'] for x in rows))

def run(directory):
    cases=make_cases()
    if directory: directory.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROME'),args=['--no-sandbox','--disable-dev-shm-usage'])
        page=browser.new_page()
        page.route('**/*',serve)
        page.route('https://bench.local/hold',lambda r:r.fulfill(content_type='text/html',body="""<!doctype html>
        <meta charset=utf-8><style>@font-face{font-family:Mono;font-weight:500;src:url('/fonts/mono.woff2')}</style>
        <script src="/ocr/tesseract.min.js"></script><script src="/ocr/jsqr.js"></script>"""))
        page.goto('https://bench.local/hold')
        page.evaluate("""async()=>{
          const {verify,verifyIndex}=await import('./verify.js'),{startOCR,scan}=await import('./read.js'),
           {renderLabel}=await import('./demo.js'),{decide}=await import('./engine.js');
          const rows=[],file=name=>fetch('data/'+name+'.json');
          for(const [i,key] of ['april','may','june'].entries()){
            rows.push(...(await verify(await (await file(key)).json(),202503+i)).records);
          }
          rows.push(...await verifyIndex(await (await file('nsq')).json(),async key=>(await file(key)).arrayBuffer()));
          if(rows.length!==4370) throw Error('Unexpected ledger');
          await startOCR();
          window.trial=async({item,style,seed})=>{
            const pixels=await renderLabel(item,style,seed);
            const x=await scan(pixels,rows);
            const first=x.input.first??x.input.code??'';
            const base=decide({code:first},rows).hits[0];
            return {first,read:x.input.code||'',score:x.score,observed:x.status,ms:x.ms,
              baseline:base?(base.d===0?2:1):0,png:pixels.toDataURL().split(',')[1]};
          };
        }""")
        for i,x in enumerate(cases):
            result=page.evaluate('x=>window.trial(x)',x)
            data=base64.b64decode(result.pop('png'))
            x.update(result,sha256=hashlib.sha256(data).hexdigest())
            if directory: (directory/(x['id']+'.png')).write_bytes(data)
            if i==0 or (i+1)%20==0: print(i+1,'of',len(cases),flush=True)
        version=browser.version
        browser.close()
    assert len(set(x['sha256'] for x in cases))==300
    common=dict(seed=SEED,chromium=version,ledger=4370,threshold=73,synthetic=True)
    summary=dict(**common,**metrics(cases),byStyle={s:metrics([x for x in cases if x['style']==s]) for s in ['clean','glare','blur','dot']})
    (root/'evaluation/holdout.json').write_text(json.dumps(dict(**common,output=cases),indent=1)+'\n')
    (root/'public/data/holdout.json').write_text(json.dumps(summary,indent=2)+'\n')
    print({k:v for k,v in summary.items() if k!='byStyle'})
if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--images',type=Path,help='Optional directory outside public/ for generated training PNGs')
    run(p.parse_args().images)
