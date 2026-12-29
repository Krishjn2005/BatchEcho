"""Smoke test of the built app over a localhost origin with Chromium offline."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os, subprocess, socket, time
root=Path(__file__).resolve().parents[1]
with socket.socket() as s:
 s.bind(('127.0.0.1',0));port=s.getsockname()[1]
service=subprocess.Popen(['node','tools/serve.mjs'],cwd=root,env={**os.environ,'PORT':str(port)})
try:
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('CHROME'))
  context=browser.new_context(viewport=dict(width=390,height=844),reduced_motion='reduce')
  page=context.new_page()
  errors=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(f'http://127.0.0.1:{port}/');page.wait_for_selector('#cache.online')
  assert page.locator('.reader-switch a[aria-current=page]').get_attribute('href')=='#check'
  for action in ('type','camera'):
   button=page.locator('.ctas [data-do='+action+']')
   assert button.bounding_box()['height']>=44
  page.locator('.reader-switch a[href="#identify"]').click()
  page.wait_for_selector('.reader-switch a[href="#identify"][aria-current=page]')
  page.goto(f'http://127.0.0.1:{port}/')
  page.wait_for_selector('#view canvas')
  context.set_offline(True)
  page.reload();page.wait_for_selector('#view canvas')
  assert page.evaluate('!navigator.onLine')
  def click(a):page.locator('[data-do='+a+']').first.click()
  def nav(a):page.locator('nav a[href="#'+a+'"]').click()
  click('five')
  page.wait_for_function("document.querySelectorAll('.lines>div').length===5&&!document.querySelector('.busy')",timeout=90000)
  out=page.locator('.lines .tag').all_inner_texts()
  print('Five scans',out)
  assert out==['MATCH','NOT LISTED','NOT LISTED','MATCH','NOT LISTED']
  click('qr');page.wait_for_function("document.querySelector('#out .small')?.textContent.includes('GS1 QR')")
  assert 'GS1 QR' in page.locator('#out').inner_text()
  click('type');click('example');page.locator('#edit .primary').click()
  assert 'NEAR MATCH' in page.locator('#out').inner_text()
  assert 'TLL-503' in page.locator('#out').inner_text()
  nav('stock');click('tamper');page.get_by_text('Altered file blocked').wait_for();click('close')
  click('june');page.get_by_text('Review shelf B2').wait_for()
  click('replaylog');page.locator('#log .primary').click()
  with page.expect_download() as dl:click('export')
  assert 'june row 39' in dl.value.path().read_text()
  assert page.evaluate("async()=>{const r=await fetch('docs/june.pdf');return r.ok&&(await r.blob()).size===188795}")
  nav('alerts');page.locator('#find').fill('TLL-504')
  assert page.locator('.results summary').count()==1
  nav('lab')
  page.wait_for_selector('.metric')
  assert 'April PDF extraction' in page.locator('.metric').nth(0).inner_text()
  assert 'synthetic labels' in page.locator('.metric').nth(1).inner_text()
  click('manual');click('begin');click('yes');click('stop')
  nav('check')
  for lang in ['mr','hi','en']:page.locator('#lang').select_option(lang)
  assert not errors,errors
  assert page.evaluate('document.body.scrollWidth<=390')
  browser.close()
  print('Offline checks passed')
finally:service.terminate();service.wait()
