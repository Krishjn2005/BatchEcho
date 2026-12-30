"""Mobile Chromium integration test. This supplies simulated media tracks, never phone evidence."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os, subprocess, socket, json, tempfile
root=Path(__file__).resolve().parents[1]
with socket.socket() as s:
    s.bind(('127.0.0.1',0))
    port=s.getsockname()[1]
server=subprocess.Popen(['node','tools/serve.mjs'],cwd=root,env={**os.environ,'PORT':str(port)})
fixture="""async()=>{
 const {renderLabel,packs,modes}=await import('./demo.js');
 const c=document.createElement('canvas');c.width=920;c.height=640;
 const g=c.getContext('2d');
 window.draw=async i=>{
   g.fillStyle='#333';g.fillRect(0,0,920,640);
   const target=await renderLabel(packs[i],modes[i%5],i+1);
   g.drawImage(target,0,86);
 };
 Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:async()=>{
   await draw(0);
   const stream=c.captureStream(15);window.testStream=stream;
   const id=setInterval(()=>{
     if(!stream.active){clearInterval(id);return}
     g.fillRect(0,0,1,1);stream.getVideoTracks()[0].requestFrame()
   },70);return stream
 }});
}"""
try:
 with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('CHROME'),args=['--no-sandbox','--disable-dev-shm-usage'])
    ctx=b.new_context(viewport=dict(width=390,height=844),is_mobile=True,has_touch=True,reduced_motion='reduce')
    errors=[]
    p=ctx.new_page()
    p.on('pageerror',lambda e:errors.append(str(e)))
    url=f'http://127.0.0.1:{port}/'
    p.goto(url+'#lab')
    p.wait_for_selector('#cache.online',timeout=90000)
    ctx.set_offline(True)
    p.reload()
    p.wait_for_selector('.trialCtas')
    assert p.locator('#captureTime').inner_text()=='—'
    assert p.evaluate('!navigator.onLine')
    # Load all three languages from the offline cache and play through their start.
    for lang in ('mr','hi','en'):
        for i in range(4):
            t=p.evaluate("""async name=>{
              const audio=new Audio('./voice/'+name+'.mp3');audio.muted=true;
              await audio.play();await new Promise(resolve=>setTimeout(resolve,180));
              audio.pause();return [audio.duration,audio.currentTime]
            }""",lang+str(i))
            assert t[0]>0.5 and t[1]>0,(lang,i,t)
    print('Offline audio playback OK for 12 prompts')
    p.evaluate(fixture)
    def touch(key): p.locator('#'+key).click(timeout=60000)
    def screenshot(name):
        if os.getenv('TRIAL_SHOTS'):p.screenshot(path=os.environ['TRIAL_SHOTS']+'/'+name+'.jpg',quality=80)
    def start(n):
        p.locator(f'.trialCtas a[href="#camera{n}"]').click()
        touch('permit');touch('snap')
        p.wait_for_function('document.querySelector("#mask")?.hidden')
    for count in (5,10):
        screenshot('lab')
        start(count)
        for i in range(count):
            p.evaluate('i=>draw(i)',i)
            p.wait_for_timeout(250)
            touch('snap')
            p.wait_for_selector('#nextPack',timeout=90000)
            print('Simulated input',i+1,p.locator('#status .tag').inner_text(),flush=True)
            if i==1:
                assert 'Safety is unknown' in p.locator('#status').inner_text()
                screenshot('result')
            touch('nextPack')
        p.wait_for_selector('#receipt')
        assert p.evaluate('!testStream.active')
        assert p.evaluate('document.body.scrollWidth<=innerWidth')
        screenshot('summary'+str(count))
        with p.expect_download() as dl:touch('receipt')
        result=json.loads(dl.value.path().read_text())
        assert result['offline'] and result['correct']==count,result
        assert result['totalMs']>=sum(x['elapsedMs'] for x in result['attempts'])
        assert [x['status'] for x in result['verdicts'][:5]]==['MATCH','NOT LISTED','NOT LISTED','MATCH','NOT LISTED']
        p.locator('#review a').click()
        p.wait_for_selector('.trialCtas')
    p.reload()
    p.wait_for_selector('#captureTime')
    assert p.locator('#captureTime').inner_text()!='—'
    assert p.locator('#tick').inner_text()=='—'
    assert not errors,errors
    print('Camera interface checks passed with synthetic media input. No device timing recorded.')
    b.close()
finally:
 server.terminate()
 server.wait()
