"""Offline photo-path checks with generated text fixtures, no patient data or real pack images."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os, subprocess, socket, base64, time
root=Path(__file__).resolve().parents[1]
with socket.socket() as s:
 s.bind(('127.0.0.1',0));port=s.getsockname()[1]
server=subprocess.Popen(['node','tools/serve.mjs'],cwd=root,env={**os.environ,'PORT':str(port)})
make="""async ({lines,mode})=>{
 await document.fonts.load('500 40px Mono');
 let c=document.createElement('canvas');c.width=1250;c.height=650;
 let g=c.getContext('2d');
 const bg=g.createLinearGradient(0,0,c.width,50);
 bg.addColorStop(0,'#dedede');bg.addColorStop(.45,'#f7f7f7');bg.addColorStop(1,'#d2d2d2');
 g.fillStyle=bg;g.fillRect(0,0,c.width,c.height);
 g.font='500 42px Mono';g.fillStyle=mode==='faint'?'#898989':'#12232a';
 for(let [i,line] of lines.entries())g.fillText(line,70,89+i*84);
 if(mode==='glare'){
  let spot=g.createRadialGradient(940,320,10,940,320,300);
  spot.addColorStop(0,'white');spot.addColorStop(1,'#ffffff00');g.fillStyle=spot;g.fillRect(0,0,1250,650);
 }
 if(mode==='side'){
  let r=document.createElement('canvas');r.width=c.height;r.height=c.width;
  let rc=r.getContext('2d');rc.translate(r.width,0);rc.rotate(Math.PI/2);rc.drawImage(c,0,0);c=r
 }
 return c.toDataURL('image/png').split(',')[1]
}"""
try:
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('CHROME'))
  context=browser.new_context(viewport=dict(width=390,height=844),reduced_motion='reduce')
  page=context.new_page();errors=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.on('console',lambda e:print('Browser:',e.text[:200],flush=True) if e.type=='error' else None)
  page.goto(f'http://127.0.0.1:{port}/')
  page.wait_for_selector('#cache.online')
  context.set_offline(True);page.reload()
  page.wait_for_selector('#view canvas')
  def click(a):page.locator('[data-do='+a+']').first.click()
  def check(lines,mode):
   body=page.evaluate(make,dict(lines=lines,mode=mode))
   page.locator('#photo').set_input_files({'name':'synthetic.png','mimeType':'image/png','buffer':base64.b64decode(body)})
   page.wait_for_selector('#out .packfields',timeout=60000)
   out=page.locator('#out').inner_text()
   print(mode,out.replace('\n',' ')[:460],flush=True)
   if os.environ.get('PHOTO_SCREEN'):
    page.locator('#out').screenshot(path=os.environ['PHOTO_SCREEN']+mode+'.png')
    print(page.locator('.readback pre').all_text_contents(),flush=True)
   assert page.evaluate('document.body.scrollWidth<=390')
   assert page.evaluate('!navigator.onLine')
   return out
  unknown=['Samplex','EXAMPLE TABLETS  25 MG','B.No. ZK72984','MFG  06/2025   EXP  05/2028','M.R.P. Rs. 92.00','MFD BY  EXAMPLE LABS','SYNTHETIC TEST']
  missing=['Samplex','EXAMPLE TABLETS  25 MG','MFG  06/2022   EXP  05/2024','MRP  91.00','SYNTHETIC TEST']
  for mode in ('clear','glare','faint','side','missing','blank'):
   out=check([] if mode=='blank' else missing if mode=='missing' else unknown,mode)
   if mode in ('blank','missing'):
    assert 'RETRY' in out and 'NOT LISTED' not in out
    if mode=='missing':
     assert '05/2024' in out and 'past' in out
     click('edit')
     ref=page.locator('#ref')
     assert ref.locator('canvas').count()==1
     ref.click()
     assert ref.evaluate("r=>r.scrollWidth>r.clientWidth && r.getAttribute('aria-pressed')==='true'")
     ref.press('Enter')
     assert ref.get_attribute('aria-pressed')=='false'
     page.locator('#edit [name=code]').fill('ZK72984');page.locator('#edit .primary').click()
     page.wait_for_selector('.packfields')
     assert 'NOT LISTED' in page.locator('#out').inner_text()
     for lang,warning in [('hi','फ़ार्मासिस्ट के साथ मूल सूचना'),('mr','फार्मासिस्टसोबत मूळ सूचना'),('en','original source with a pharmacist')]:
      page.locator('#lang').select_option(lang)
      assert warning in page.locator('#out .explain').inner_text()
   elif mode=='clear':
    for token in ['SAMPLEX','25 MG','ZK72984','NOT LISTED','05/2028','06/2025','EXAMPLE LABS','92.00']:assert token in out,token
   else:assert 'ZK72984' in out or 'RETRY' in out
   click('clearphoto')
   page.wait_for_selector('#out .packfields',state='detached')
  # Exercise the actual video capture handler using a synthetic media track.
  page.evaluate("""async()=>{
   const {renderLabel,packs}=await import('./demo.js');
   const c=await renderLabel(packs[0]);
   Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:async()=>{
    const stream=c.captureStream(12);
    const id=setInterval(()=>{
     if(!stream.active){clearInterval(id);return}
     c.getContext('2d').fillRect(0,0,1,1);stream.getVideoTracks()[0].requestFrame()
    },90);return stream
   }})
  }""")
  click('camera')
  page.wait_for_function('document.querySelector("video")?.videoWidth>0')
  page.wait_for_timeout(300);click('capture')
  page.wait_for_selector('#out .packfields',timeout=60000)
  camera=page.locator('#out').inner_text()
  print('Simulated camera',camera.replace('\n',' ')[:360],flush=True)
  assert 'TLL-504' in camera and 'MATCH' in camera and 'NOT LISTED' not in camera
  click('clearphoto')
  click('pick1');click('scan');page.wait_for_selector('#out .packfields')
  out=page.locator('#out').inner_text()
  print('Sample 2',out.replace('\n',' ')[:350],flush=True)
  assert 'RX78263' in out and 'AMLODIPINE' in out and 'ORCHID DEMO' in out
  click('type');page.locator('#edit [name=code]').fill('PSV-02/26');page.locator('#edit .primary').click()
  assert 'NOV-2026' in page.locator('#out').inner_text()
  assert not errors,errors
  print('Passed offline photo checks')
  browser.close()
finally:server.terminate();server.wait()
