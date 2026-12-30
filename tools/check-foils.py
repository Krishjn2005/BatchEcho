"""Test the offline colour stamp reader and a separate, human-selected crop.
Default uses only the licensed example in the repo. See evaluation/foil-check.csv.
Controls have no annotated batch. They are not labelled alert negatives.
"""
import argparse, csv, hashlib, os, socket, subprocess, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
source = parser.add_mutually_exclusive_group()
source.add_argument('--download', action='store_true', help='Request the other 14 licensed files from Wikimedia')
source.add_argument('--local', type=Path, help='Use existing foil-01.jpg through foil-15.jpg')
args = parser.parse_args()
with (root / 'evaluation/foil-check.csv').open(encoding='utf-8',newline='') as f:
    rows=list(csv.DictReader(f))
assert len(rows)==len({r['sha256'] for r in rows})==15
for r in rows:
    assert r['image_url'].startswith(('https://upload.wikimedia.org/','https://thumb.wikimedia.org/'))
    assert r['author'] and r['title'] and r['source'].startswith('https://commons.wikimedia.org/wiki/File:')
    assert r['licence_url'].startswith('https://creativecommons.org/')
    assert r['licence'] in ('CC BY 3.0','CC BY-SA 4.0','CC BY-SA 3.0','CC BY-SA 2.0','CC0')
if not args.local and not args.download:
    rows=rows[:1]

def photo(row):
    name=row['case']+'.jpg'
    if args.local:
        data=(args.local/name).read_bytes()
    elif row['case']=='foil-01':
        data=(root/'public/packs/foil.jpg').read_bytes()
    else:
        time.sleep(4)
        data=subprocess.check_output(['curl','--disable','-fsSL','--proto','=https','--max-time','50',
            '--user-agent','BatchEcho/1.0 (https://github.com/Krishjn2005/BatchEcho)',
            '--max-filesize','8388608','--',row['image_url']])
    if hashlib.sha256(data).hexdigest()!=row['sha256']:
        raise ValueError('Changed source bytes')
    return dict(name=name,mimeType='image/jpeg',buffer=data)

with socket.socket() as s:
    s.bind(('127.0.0.1',0))
    port=s.getsockname()[1]
server=subprocess.Popen(['node','tools/serve.mjs'],cwd=root,env={**os.environ,'PORT':str(port)})
try:
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.getenv('CHROME'))
        ctx=b.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,reduced_motion='reduce')
        page=ctx.new_page()
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(f'http://127.0.0.1:{port}/')
        page.wait_for_selector('#cache.online')
        ctx.set_offline(True)
        page.reload()
        page.wait_for_selector('#view canvas')
        assert page.evaluate('!navigator.onLine')
        print('Chromium',b.version,'offline')
        # The OCR function only gets the pixels. No batch string, file name,
        # code list, or outcome is used to choose or transcribe the stamp.
        page.evaluate("""()=>{const f=document.createElement('input');f.type='file';f.id='pixels';f.hidden=true;document.body.append(f)}""")
        run="""async points=>{
         const {inkLayer,readStamp,readSelection,isolate,lineGeometry}=await import('./focus.js');
         const worker=await (await import('./read.js')).startOCR();
         const im=new Image();im.src=URL.createObjectURL(document.querySelector('#pixels').files[0]);
         await im.decode();URL.revokeObjectURL(im.src);
         const k=Math.min(1,1700/Math.max(im.width,im.height)),c=document.createElement('canvas');
         c.width=im.width*k;c.height=im.height*k;c.getContext('2d').drawImage(im,0,0,c.width,c.height);
         const ink=inkLayer(c),stamp=ink&&await readStamp(ink,worker);
         let selected='';
         if(points.length){
          const [x,y,u,v,height]=points,box=lineGeometry({x:x*k,y:y*k},{x:u*k,y:v*k},height);
          selected=(await readSelection(isolate(c,box),worker,isolate(c,{...box,height:box.height*.83}))).code
         }
         return [stamp?.code||'',selected]
        }"""
        failed=0
        for row in rows:
            try:
                image=photo(row)
            except (OSError,ValueError,subprocess.CalledProcessError) as e:
                sys.exit(f"{row['case']} unavailable, test incomplete: {e}")
            page.locator('#pixels').set_input_files(image)
            readings=page.evaluate(run,list(map(int,row['selection'].split())))
            expected=[row['blue_pass'],row['selected_line']]
            ok=readings==expected and all(x==row['expected'] for x in readings if x)
            failed+=not ok
            print(row['case'], 'ink',readings[0] or '—','selected',readings[1] or '—','OK' if ok else 'CHANGED',flush=True)
            if row['case']=='foil-01':
                page.locator('#photo').set_input_files(image)
                page.wait_for_selector('#edit .confirmBatch',timeout=90000)
                assert page.locator('#out .tag').inner_text()=='RETRY'
                assert page.locator('#edit [name=code]').input_value()==row['expected']
                assert not page.locator('#edit').evaluate('f=>f.checkValidity()')
                page.locator('.confirmBatch input').check()
                page.locator('#edit [name=code]').fill(row['expected']+'1')
                assert not page.locator('.confirmBatch input').is_checked()
                page.locator('#edit [name=code]').fill(row['expected'])
                page.locator('.confirmBatch input').check()
                page.locator('#edit .primary').click()
                assert page.locator('#out .tag').inner_text()=='NOT LISTED'
                assert 'pharmacist' in page.locator('#out').inner_text()
        assert not errors,errors
        assert not failed,f'{failed} changed results'
        print(len(rows),'photos replayed. No photo sent to a recognition service.')
        b.close()
finally:
    server.terminate()
    server.wait()
