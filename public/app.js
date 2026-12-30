import {cameraTrial} from './trial.js';
import {focusBatch} from './focus.js';
import {identifyPage,switcher} from './identify.js';
import {icons} from './icons.js';
import {norm,term,expiry,decide,median,recheck,alerted,csvCell} from './engine.js';
import {expiryNote} from './pack.js';
import {scan,startOCR,readPack,turnLeft} from './read.js';
import {packs,modes,renderLabel,sampleStock} from './demo.js';
import {verify,verifyIndex} from './verify.js';
const $=s=>document.querySelector(s),main=$('#app'),modal=$('#modal');
const escape=s=>String(s??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const get=(k,v)=>{try{return JSON.parse(localStorage.getItem('be:'+k))??v}catch{return v}};
const save=(k,v)=>{try{localStorage.setItem('be:'+k,JSON.stringify(v));return true}catch{notify('Device storage unavailable. Keep this tab open.');return false}};
const load=async file=>{const r=await fetch('data/'+file+'.json');if(!r.ok)throw Error('Missing '+file);return r.json()};
const icon=(key,s=19)=>'<svg class="ic" width="'+s+'" height="'+s+'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">'+(icons[key]||icons.info)+'</svg>';
const btn=(action,text,image='',style='soft',attr='')=>'<button class="'+style+'" data-do="'+action+'" '+attr+'>'+(image?icon(image):'')+text+'</button>';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const time=ms=>(ms/1000).toFixed(2)+' s';
const states=['MATCH','NEAR MATCH','NOT LISTED','RETRY'];
const alerts=['circle-alert','scan-text','file-search','rotate-ccw'];
const colors=['red','amber','slate','amber'];
const aboutStatus={en:['Check this entry with a pharmacist before taking action.','Check the highlighted details. Read the print again or type the code.','No match in the saved lists. Safety is unknown. Check the original source with a pharmacist.','Move closer, reduce glare or enter the batch code by hand.'],hi:['फार्मासिस्ट से मूल सूची की जाँच कराएँ।','बैच नंबर और विवरण फिर से जाँचें।','इस सूची में नहीं मिला। सुरक्षा या स्वीकृति की पुष्टि नहीं हुई है। फ़ार्मासिस्ट के साथ मूल सूचना जाँचें।','रोशनी बदलें या बैच नंबर टाइप करें।'],mr:['मूळ नोंद फार्मासिस्टकडून तपासून घ्या.','बॅच क्रमांक आणि तपशील पुन्हा तपासा.','या यादीत सापडले नाही. सुरक्षिततेची किंवा मंजुरीची खात्री नाही. फार्मासिस्टसोबत मूळ सूचना तपासा.','प्रकाश बदला किंवा बॅच क्रमांक टाइप करा.']};
const labels={en:states,hi:['मिलान','संभावित मिलान','सूची में नहीं','फिर प्रयास करें'],mr:['जुळणी','संभाव्य जुळणी','यादीत नाही','पुन्हा प्रयत्न करा']};
let lang=get('lang','en'),tts,stock=get('stock',[]),log=get('log',[]),records=[],version=202503,source,packets=[],report,accuracy,idx=0,busy=false,res,tab,stream,toastTimer,cacheReady=false,ocrReady=false,five=[],manual=get('manual',null),run=get('ten',null),clock,selected,stage=0,extra=get('deltas',[]);
const tr=(en,hi,mr)=>lang==='en'?en:lang==='hi'?hi:mr;
let indexInfo, pdfRecords, holdout;
const portal='https://cdscoonline.gov.in/CDSCO/viewPublicNSQDrug';
const monthName=doc=>indexInfo?.months.find(m=>m.doc===doc)?.label;
const nameDoc=d=>(d.includes('spurious')?'Spurious review':'Central NSQ')+' · '+d.split('-').at(-1).replace(/^./,x=>x.toUpperCase())+' 2025';
function notify(s){$('#toast').textContent=s;$('#toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').hidden=true,3600)}
function nav(){
 const items=[['check','scan-line',tr('Check','जाँच','तपासा')],['stock','boxes',tr('Stock','स्टॉक','साठा')],['alerts','book-open',tr('Alerts','सूची','यादी')],['lab','chart-no-axes-column',tr('Tests','परीक्षण','चाचणी')]];
 $('#nav').innerHTML=items.map(([k,i,s])=>'<a href="#'+k+'" '+(k===tab||k==='check'&&tab==='identify'?'aria-current="page"':'')+'>'+icon(i)+s+'</a>').join('');
 $('#lang').value=lang;document.documentElement.lang=lang;signal()
}
function signal(){
 const el=$('#cache');el.innerHTML=icon(!navigator.onLine?'wifi-off':cacheReady?'cloud-check':'hard-drive',17)+(navigator.onLine?(cacheReady?'Offline ready':'Cache status'):(cacheReady?'Offline':'No network'));
 el.classList.toggle('online',cacheReady)
}
function show(s){
 modal.innerHTML='<div class="modalbody">'+btn('close','','x','close','aria-label="Close"')+s+'</div>';if(!modal.open)modal.showModal();modal.scrollTop=0
}
function stopCamera(){stream?.getTracks().forEach(t=>t.stop());stream=null}
modal.addEventListener('close',()=>{stopCamera();if(!modal.open)modal.innerHTML=''});
function listen(status){
 tts?.pause();tts=new Audio('./voice/'+lang+states.indexOf(status)+'.mp3');tts.play().catch(()=>notify('Tap Listen to play the offline prompt.'))
}
function badge(status){const i=states.indexOf(status);return '<span class="tag '+colors[i]+'">'+icon(alerts[i],16)+labels[lang][i]+'</span>'}
function title(eyebrow,headline,extra=''){
 return '<div class="heading"><div><div class="over">'+eyebrow+'</div><h1>'+headline+'</h1></div>'+extra+'</div>'
}
function safety(){return '<div class="scope">'+icon('info',18)+'<span>'+tr('Training only. Selected CDSCO alerts, Jan 2025–Nov 2026. A missing entry cannot establish safety.','केवल प्रशिक्षण। जनवरी 2025 से नवंबर 2026 के चुनिंदा अलर्ट। सूची में न होना सुरक्षा का प्रमाण नहीं है।','फक्त प्रशिक्षणासाठी. जानेवारी २०२५ ते नोव्हेंबर २०२६ मधील निवडक सूचना. यादीत नसणे म्हणजे सुरक्षिततेची खात्री नाही.')+'</span></div>'}
function scanPage(){
 main.innerHTML=switcher(false,icon,tr)+title('Pharmacy workspace &nbsp; / &nbsp; FH-2',tr('Check a medicine batch','दवा के बैच की जाँच करें','औषधाची बॅच तपासा'),btn('five',tr('Run five samples','पाँच नमूने','पाच नमुने'),'play','outline'))+
 '<div class="split"><section class="scanner"><div class="scanhead"><span>'+icon('scan-line')+' <b id="packtitle"></b></span><span id="capturetype"></span></div><div id="view" class="view"></div><div class="rail" id="rail"></div>'+
 '<div class="ctas">'+btn('type',tr('Type batch','नंबर लिखें','क्रमांक लिहा'),'keyboard','honey')+btn('camera',tr('Camera','कैमरा','कॅमेरा'),'camera','glass')+'</div>'+
 '<div class="below">'+btn('scan',tr('Scan sample','स्कैन करें','स्कॅन करा'),'scan-text','flat')+btn('upload',tr('Open photo','फोटो चुनें','फोटो निवडा'),'image-up','flat')+btn('qr','GS1 QR','qr-code','flat')+'</div>'+btn('focusNew',tr('Shiny strip? Focus on batch','चमकीली स्ट्रिप? बैच पर फ़ोकस करें','चमकदार पट्टी? बॅचवर लक्ष द्या'),'focus','focusStart')+'</section><section id="out" aria-live="polite" class="panel"></section></div><section id="trials"></section>'+safety();
 if(customView)replaceView(customView.c,customView.title);else sample(idx);
 result();fiveList()
}
let customView;
async function sample(n){
 customView=null;
 idx=n;const v=$('#view');if(!v)return;
 $('#packtitle').textContent='Sample '+(n+1)+' of 5';$('#capturetype').textContent=({clean:'Clean print',dot:'Dot matrix',glare:'Glare',blur:'Blur'})[modes[n]];
 $('#rail').innerHTML=packs.slice(0,5).map((p,j)=>btn('pick'+j,''+(j+1),'',j===n?'lit':'off','aria-label="Sample '+(j+1)+'" aria-pressed="'+(j===n)+'"')).join('');
 const c=await renderLabel(packs[n],modes[n],n+1);
 if(!customView&&n===idx&&v.isConnected){v.replaceChildren(c);c.setAttribute('aria-label','Synthetic '+modes[n]+' label '+(n+1))}
}
function link(r){
 if(r.doc.startsWith('nsq-'))return '<a class="link" href="'+portal+'" target="_blank" rel="noopener noreferrer">'+icon('file-text',17)+'CDSCO NSQ · '+escape(monthName(r.doc))+' · source row '+r.row+'</a>';
 return '<a class="link" href="docs/'+r.doc+'.pdf#page='+r.page+'" target="_blank" rel="noopener">'+icon('file-text',17)+nameDoc(r.doc)+' · p. '+r.page+' · row '+r.row+'</a>'}
function evidence(r){
 return '<div class="evidence"><strong>'+escape(r.name)+(r.brand?' · '+escape(r.brand):'')+'</strong><p>'+escape(r.maker.split(',')[0])+' &nbsp; · &nbsp; Exp '+escape(r.exp||'—')+'</p><p>'+escape(r.reason)+'</p>'+link(r)+(r.doc.includes('spurious')?'<p>Purported spurious entry, subject to investigation. Refer to the PDF for the firm’s reply.</p>':'')+'</div>'
}
function photoResult(o){
 const {input:x,status,reason,method,alternatives=[],hits,ms,raw}=res;
 const corrected=method==='Edited',retry=status==='RETRY',i=states.indexOf(status);
 const date=expiryNote(x.exp,x.made);
 const caution={
  past:tr('The expiry month read is in the past. Check the foil with a pharmacist.','पढ़ी गई एक्सपायरी बीत चुकी है। फार्मासिस्ट से जाँच कराएँ।','वाचलेली मुदत संपली आहे. फार्मासिस्टकडून तपासा.'),
  conflict:tr('The dates look inconsistent. Recheck the printed dates.','तारीखें दोबारा जाँचें।','तारखा पुन्हा तपासा.'),
  current:tr('The expiry reads as this month. Check the exact date on the strip.','इस महीने की तारीख दिख रही है। पैक पर जाँचें।','या महिन्याची तारीख दिसते. पट्टीवर तपासा.')
 }[date];
 const hint={
  stamp:tr('A possible ink stamp needs confirmation. Compare it with the printed batch.','संभावित बैच नंबर को प्रिंट से मिलाएँ।','संभाव्य बॅच क्रमांक छपाईशी जुळवा.'),
  unavailable:tr('Text reader unavailable. Type the batch below.','बैच नंबर लिखें।','बॅच क्रमांक लिहा.'),
  missing:tr('Include the line marked Batch, B.No. or LOT. Move the strip out of glare.','Batch, B.No. या LOT वाली लाइन दिखाएँ। चमक कम करें।','Batch, B.No. किंवा LOT ओळ दाखवा. चमक कमी करा.'),
  conflict:tr('Different codes or dates were read. Check one strip at a time.','अलग-अलग कोड या तारीखें मिलीं। एक ही स्ट्रिप जाँचें।','वेगळे कोड किंवा तारखा दिसल्या. एकच पट्टी तपासा.'),
  column:tr('The code has no clear batch label. Confirm it by hand.','पैक पर बैच नंबर जाँचें।','पाकिटावरील बॅच क्रमांक तपासा.'),
  faint:tr('Faint print. Confirm the batch by hand.','धुंधला प्रिंट। बैच नंबर जाँचें।','अस्पष्ट छपाई. बॅच क्रमांक तपासा.')
 }[reason];
 const fields=[
  [tr('Batch','बैच','बॅच'),x.code||tr('Check print','जाँचें','तपासा')],
  [tr('Expiry','एक्सपायरी','मुदत'),x.exp||'—'],
  [tr('Made','निर्माण','निर्मिती'),x.made],
  ['MRP',x.mrp?'₹'+x.mrp:''],
  [tr('Printed amounts','छपी मात्रा','छापलेले प्रमाण'),retry?'':x.units],
  [tr('Manufacturer','निर्माता','उत्पादक'),x.maker],
  ['GTIN',x.gtin]
 ];
 const top=hits[0],ties=hits.filter(h=>h.score===top?.score);
 const name=x.name||(raw||x.code?tr('Partial label','अधूरा लेबल','अपूर्ण लेबल'):tr('No readable text','टेक्स्ट साफ़ नहीं है','मजकूर अस्पष्ट आहे'));
 const detail=alerted(status)&&top?status==='MATCH'?evidence(top.record):
  '<div class="quiet">'+tr('Possible entries. Compare the printed code, maker and dates.','संभावित मिलान। कोड और तारीख जाँचें।','संभाव्य नोंदी. कोड आणि तारीख तपासा.')+
  ties.slice(0,4).map(h=>'<b class="candidate">'+escape(h.record.code)+' · '+escape(h.record.name)+'</b>'+link(h.record)).join('')+'</div>':'';
 o.innerHTML='<div class="row"><span class="over">'+(corrected?tr('Edited details','सुधारा गया','दुरुस्ती'):tr('Read from pack','पैक से पढ़ा','पाकिटावरून वाचले'))+'</span><span class="small">'+escape(method)+' · '+time(ms)+'</span></div>'+
 '<h2 class="packtitle">'+escape(name)+'</h2><small>'+tr('Compare every field with the strip. Text recognition can make mistakes.','हर जानकारी पैक से मिलाएँ। स्कैन में गलती हो सकती है।','प्रत्येक तपशील पट्टीवर तपासा. वाचताना चुका होऊ शकतात.')+'</small>'+
 '<dl class="packfields">'+fields.filter(([,v])=>v).map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+escape(v)+'</dd></div>').join('')+'</dl>'+
 (caution?'<p class="expirywarn">'+icon('triangle-alert')+caution+'</p>':'')+
 '<div class="row"><b>'+tr('Batch alert check','बैच अलर्ट','बॅच सूचना')+'</b>'+badge(status)+'</div>'+
 '<p class="explain packmsg">'+(retry?tr('No conclusive check. ','जाँच अधूरी है। ','तपासणी अपूर्ण आहे. '):'')+(hint||aboutStatus[lang][i])+'</p>'+
 (reason==='conflict'&&alternatives.length>1?'<p class="mono">'+escape(alternatives.slice(0,5).join(' / '))+'</p>':'')+
 detail+'<small>'+tr('Saved alerts','सहेजे गए अलर्ट','साठवलेले इशारे')+' · '+records.length.toLocaleString('en-IN')+' · '+period()+'</small>'+
 '<small>'+tr('A scan cannot confirm safety or authenticity.','स्कैन से सुरक्षा या असली होने की पुष्टि नहीं होती।','स्कॅन सुरक्षितता किंवा अस्सलपणा सिद्ध करत नाही.')+'</small>'+
 '<div class="options">'+(customView&&['Camera','Photo'].includes(customView.title)?btn('focus',tr('Focus on batch','बैच पर फ़ोकस','बॅचवर लक्ष द्या'),'focus',retry?'primary':'soft'):'')+btn('edit',x.code?tr('Edit & check','सुधारें','दुरुस्त करा'):tr('Enter batch','बैच लिखें','बॅच लिहा'),'keyboard',retry?'soft':'primary')+
 btn('camera',tr('Retake','फिर से लें','पुन्हा घ्या'),'camera')+(customView?btn('rotate',tr('Rotate & read','घुमाएँ','फिरवा'),'rotate-ccw'):'')+btn('listen',tr('Listen','सुनें','ऐका'),'volume-2')+
 (!retry&&!x.code.includes('?')&&!x.uncertain?btn('shelf','Save to shelf','plus'):'')+(alerted(status)?btn('log','Log review','clipboard-check'):'')+'</div>'+
 (retry&&navigator.onLine?'<a class="btn soft" href="#identify">'+icon('wifi')+tr('Read the medicine name online','ऑनलाइन नाम पढ़ें','ऑनलाइन नाव वाचा')+'</a>':'')+
 (raw?'<details class="readback"><summary>'+tr('Inspect scanned text','पढ़ा गया टेक्स्ट','वाचलेला मजकूर')+'</summary><pre>'+escape(raw)+'</pre></details>':'')+
 '<div class="prooflinks"><a class="link" rel="noopener noreferrer" target="_blank" href="'+portal+'">'+tr('CDSCO alerts online','CDSCO अलर्ट','CDSCO सूचना')+'</a>'+(customView?btn('clearphoto',tr('Clear photo','फ़ोटो हटाएँ','फोटो हटवा'),'trash-2','simple'):'')+'</div>';
}
function result(){
 const o=$('#out');if(!o)return;
 if(!res){
 o.innerHTML='<div class="row"><span class="over">Local alert ledger</span>'+icon('shield-check',24)+'</div><h2>'+records.length.toLocaleString('en-IN')+' batch records</h2><p>'+tr('Use Camera or Open photo to read the back of a strip. See printed details even when the batch has no listed alert. Photos stay on this device.','नमूना चुनें या बैच और एक्सपायरी की फोटो लें।','नमुना निवडा किंवा बॅच व मुदतीचा फोटो घ्या.')+'</p><div class="sep"></div>'+
 states.slice(0,3).map((s,i)=>'<div class="legend">'+badge(s)+'<span>'+tr(['Review the source','Recheck the print','Safety unknown'][i],['स्रोत जाँचें','दोबारा पढ़ें','सुरक्षा अज्ञात'][i],['नोंद तपासा','पुन्हा वाचा','सुरक्षितता अज्ञात'][i])+'</span></div>').join('')+
 '<div class="sep"></div><a class="tour" href="#stock">'+icon('history',22)+'<div><b>Try the shelf B2 replay</b><small>See what a new alert changes.</small></div>'+icon('chevron-right')+'</a>';return}
 if(res.pack){photoResult(o);return}
 const {status,input:x,ms,hits,method,raw}=res,i=states.indexOf(status);
 const top=hits[0],diff=hits.filter(h=>h.score===top?.score);
 const highlight=[...norm(x.code)].map((ch,k)=>ch==='?'||top&&norm(top.record.code)[k]!==ch?'<mark>'+ch+'</mark>':ch).join('');
 o.innerHTML='<div class="row">'+badge(status)+'<span class="muted small">'+escape(method)+' · '+time(ms)+'</span></div>'+
 '<h2 class="code">'+(x.code?status==='NEAR MATCH'?highlight:escape(x.code):'Unreadable')+'</h2><p class="explain">'+aboutStatus[lang][i]+'</p>'+
 (status==='NOT LISTED'?'<div class="quiet">Searched '+records.length+' records · '+period()+'</div>':'')+
 (alerted(status)&&top?(status==='MATCH'?evidence(top.record):'<div class="quiet">'+(x.first?'Two OCR reads disagree. Confirm the original code. ':top.bad?'Pack details conflict with the alert. ':diff.length>1?'More than one possible batch. ':'Confirm the printed batch before acting. ')+diff.slice(0,4).map(h=>escape(h.record.code)).join(' / ')+'</div>'):'')+
 (raw?'<details><summary>Inspect what the camera read</summary><pre>'+escape(raw)+'</pre></details>':'')+
 '<div class="options">'+btn('listen',tr('Listen','सुनें','ऐका'),'volume-2')+btn('edit',tr('Check text','सुधारें','दुरुस्त करा'),'keyboard')+(status!=='RETRY'&&!x.code.includes('?')&&!x.first?btn('shelf','Save to shelf','plus'):'')+(alerted(status)?btn('log','Log review','clipboard-check'):'')+'</div>';
}
function period(){return 'Jan 2025 – Nov 2026'}
async function check(c){
 if(busy)return;
 busy=true;main.classList.add('busy');
 try{
  $('#out').innerHTML='<div class="load">Reading on device…</div>';
  const photo=customView?.title!=='Synthetic GS1';
  const x=photo?await readPack(c,records):await scan(c,records);
  if(x.stamp){
   if(tab==='check'&&customView?.c===c){
    res=x;result();entry({code:x.stamp.code},false,x.stamp.crop)
   }
   return
  }
  if(!customView)x.method='Sample';
  res=x;result();
  if(innerWidth<=760)$('#out')?.scrollIntoView({behavior:'smooth',block:photo?'start':'center'});
 }catch(e){notify('Photo unavailable. Try the printed batch manually.');console.warn(e);res=null;result()}
 finally{busy=false;main.classList.remove('busy')}
}
function replaceView(c,title){
 customView={c,title};
 const v=$('#view');if(!v)return;v.replaceChildren(c);$('#packtitle').textContent=title;$('#capturetype').textContent='On device';$('#rail').querySelectorAll('button').forEach(b=>{b.className='off';b.setAttribute('aria-pressed','false')});
 $('[data-do=scan]').innerHTML=title==='Typed code'?icon('keyboard')+'Edit text':icon('scan-text')+'Scan again';
}
async function openCamera(){
 show('<h2>Camera scan</h2><p>Fill the frame with one strip. Keep the name, B.No. and EXP upright and in focus. Tilt away from glare. Exclude personal information.</p><div class="camera"><video playsinline autoplay muted></video></div><div class="options">'+btn('capture','Read label','scan-line','primary','disabled')+btn('upload','Open photo','image-up')+'</div>');
 try{
 const video=$('video');const incoming=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false});
 if(!video.isConnected){incoming.getTracks().forEach(t=>t.stop());return}
 stream=incoming;video.srcObject=stream;await video.play();if(video.isConnected)$('[data-do=capture]').disabled=false;
 }catch{stopCamera();if(modal.open)show('<h2>Camera unavailable</h2><p>Allow camera access in your browser, open a photo or enter the batch by hand.</p><div class="options">'+btn('upload','Choose image','image-up')+btn('type','Enter code','keyboard')+'</div>')}
}
function frame(img,w,h){
 const c=document.createElement('canvas'),scale=Math.min(1,1700/Math.max(w,h));c.width=w*scale;c.height=h*scale;
 c.getContext('2d').drawImage(img,0,0,c.width,c.height);return c
}
function focusMenu(){
 show('<h2>'+tr('Focus on the batch','बैच पर फ़ोकस करें','बॅचवर लक्ष केंद्रित करा')+'</h2><p>'+tr('Choose one strip. Keep B.No. or LOT in view and tilt away from glare. The photo stays on this device.','स्ट्रिप पर B.No. या LOT दिखाएँ। फोटो डिवाइस पर ही रहेगी।','पट्टीवरील B.No. किंवा LOT दाखवा. फोटो याच डिव्हाइसवर राहतो.')+'</p>'+
 '<div class="options">'+btn('focusFile',tr('Take or open photo','फ़ोटो चुनें','फोटो निवडा'),'camera','primary')+btn('demoFoil',tr('Try real foil','असली स्ट्रिप का उदाहरण','खऱ्या पट्टीचे उदाहरण'),'scan-line')+'</div>'+
 '<small>Example only · <a href="https://commons.wikimedia.org/wiki/File:Favipill_800_-_Favipiravir_Tablets_800_mg_-_Howrah_2023-05-15_9871.jpg" target="_blank" rel="noopener noreferrer">Favipill 800, Howrah</a> by Biswarup Ganguly · <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener noreferrer">CC BY 3.0</a>. The reader resizes and isolates print.</small>')
}
function focusImage(source){
 focusBatch({source,show,tr,startOCR,type:()=>entry({},false,null,source),accept:({code,crop})=>{
  // Start a fresh typed check. Do not combine the selection with guesses
  // about the product or dates from a previous scan.
  entry({code},false,crop,source)
 }})
}
function entry(x={},correcting=false,crop=null,reference=null){
 const shot=reference||((correcting||crop||!x.code)&&['Photo','Camera'].includes(customView?.title)?customView.c:null);
 show('<h2>Check printed text</h2><p>Use ? for one unreadable character. Pack details help distinguish similar codes.</p><form id="edit" data-correct="'+(correcting?'yes':'no')+'"><label>Batch number<input name="code" required maxlength="35" autocapitalize="characters" placeholder="TLL-50?" value="'+escape(x.code)+'"></label><label>Product<input name="name" maxlength="100" value="'+escape(x.name)+'"></label><label>Manufacturer<input name="maker" maxlength="100" value="'+escape(x.maker)+'"></label><label>Expiry month<input name="exp" maxlength="7" placeholder="MM/YYYY" value="'+escape(x.exp)+'"></label><div class="options"><button class="primary">Check batch</button>'+btn('example','Try unclear digit','','soft','type="button"')+'</div></form>')
 if(shot){
  const hint=tr('Tap to zoom, drag to move. Copy only what you can read.','बड़ा करने के लिए टैप करें। केवल साफ़ नंबर लिखें।','मोठे करण्यासाठी टॅप करा. फक्त स्पष्ट क्रमांक लिहा.');
  const region=document.createElement(crop?'details':'div');
  region.className='photoDetails';
  region.innerHTML=(crop?'<summary>'+tr('Compare with full photo','पूरी फ़ोटो देखें','पूर्ण फोटो पाहा')+'</summary>':'')+
   '<div id="ref" class="ref" tabindex="0" role="button" aria-pressed="false" aria-label="'+hint+'"></div><p class="refhint">'+hint+'</p>';
  $('#edit').before(region);
  const c=document.createElement('canvas'),box=$('#ref');
  c.width=shot.width;c.height=shot.height;c.getContext('2d').drawImage(shot,0,0);box.append(c);
  const zoom=e=>{
   const r=c.getBoundingClientRect();
   const fx=e?Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)):.5;
   const fy=e?Math.max(0,Math.min(1,(e.clientY-r.top)/r.height)):.5;
   const on=box.classList.toggle('zoom');
   box.setAttribute('aria-pressed',String(on));
   box.scrollLeft=on?c.offsetWidth*fx-box.clientWidth/2:0;
   box.scrollTop=on?c.offsetHeight*fy-box.clientHeight/2:0
  };
  box.addEventListener('click',zoom);
  box.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();zoom()}});
 }
 if(crop){
  const form=$('#edit');
  $('#modal h2').textContent=tr('Verify the batch','बैच की पुष्टि करें','बॅच तपासा');
  $('#modal p').textContent=x.code?tr('Suggested reading. Compare every character with the original strip.','सुझाया गया नंबर। हर अक्षर स्ट्रिप से मिलाएँ।','सुचवलेला क्रमांक पट्टीशी जुळतो का तपासा.'):tr('No reliable reading. Type the code only if you can read it clearly.','रीडिंग स्पष्ट नहीं है। साफ़ दिखे तो ही नंबर लिखें।','क्रमांक स्पष्ट दिसत असेल तरच लिहा.');
  const preview=document.createElement('div');preview.className='focusReview';
  preview.append(crop);($('#modal .photoDetails')||form).before(preview);
  const label=document.createElement('label');label.className='confirmBatch';
  const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.required=true;
  label.append(checkbox,tr('I checked this code against the printed batch.','मैंने नंबर को छपे बैच से मिलाया है।','मी छापलेला बॅच क्रमांक तपासला.'));
  form.elements.code.addEventListener('input',()=>{checkbox.checked=false});
  form.dataset.source='focus';
  form.querySelector('label').after(label);
  form.querySelector('[data-do=example]').remove();
  form.querySelector('.primary').textContent=tr('Check batch','बैच जाँचें','बॅच तपासा')
 }
}
function fiveList(){
 const a=$('#trials');if(!a||!five.length)return;
 a.innerHTML='<div class="panel trials"><div class="row"><h3>Five synthetic packs</h3><b>'+five.length+'/5 &nbsp; · &nbsp; '+time(median(five.map(x=>x.ms)))+' median</b></div><div class="lines">'+five.map((x,i)=>'<div><b class="mono">'+escape(x.input.code||'—')+'</b>'+badge(x.status)+'<span>'+time(x.ms)+'</span></div>').join('')+'</div><small>Local OCR and lookup time, excluding staging. '+(navigator.onLine?'Browser reports a network connection.':'Browser offline.')+'</small></div>'
}
async function runFive(){
 if(busy)return;busy=true;five=[];main.classList.add('busy');const el=$('[data-do=five]');
 try{await startOCR();
 for(let i=0;i<5;i++){
  if(tab!=='check')break;await sample(i);if(tab!=='check')break;el.textContent='Scanning '+(i+1)+' / 5';$('#view').classList.add('sweep');
  $('[data-do=scan]').innerHTML=icon('scan-text')+tr('Scan sample','स्कैन करें','स्कॅन करा');const x=await scan($('#view canvas'),records);if(tab!=='check')break;
  five.push(x);res=x;result();fiveList();$('#view').classList.remove('sweep');await wait(650)
 }
 if(innerWidth<=760)$('#trials')?.scrollIntoView({behavior:'smooth',block:'center'})
 }finally{main.classList.remove('busy');busy=false;el.innerHTML=icon('play')+tr('Run five samples','पाँच नमूने','पाच नमुने')}
}
const uid=()=>crypto.randomUUID?.()||String(Date.now());
function saveForm(logMode=false,target=res){
 if(!target)return;
 selected=target;
 show('<h2>'+(logMode?'Quarantine log':'Save stock')+'</h2><p>'+escape(target.input.code)+' · '+escape(target.input.name||'Check pack details')+'</p><form id="'+(logMode?'log':'shelf')+'"><label>Shelf ID<input name="shelf" maxlength="16" required placeholder="B2" pattern="[a-zA-Z0-9_ ]+" value="'+escape(target.input.shelf||'')+'"></label>'+
 (logMode?'<label>Action<select name="action"><option>Pending pharmacist review</option><option>Set aside for review</option><option>Source checked</option></select></label>':'')+
 '<p>No names, patient data or pack photos. Stored only on this device.</p><button class="primary">Save record</button></form>')
}
const lineStock=(r,i,demo=false)=>'<div class="stockrow"><span class="shelf">'+escape(r.shelf)+'</span><div class="wide"><b>'+escape(r.name||'Batch')+'</b><small>'+escape(r.code)+' · '+escape(r.exp||'No expiry')+'</small></div>'+badge(r.status)+(!demo?btn('stock'+i,'','chevron-right','simple','aria-label="Review shelf '+escape(r.shelf)+'"'):'')+'</div>';
function stockPage(){
 const demo=recheck(sampleStock,stage?records.slice(0,packets.reduce((n,p)=>n+p.payload.records.length,0)):records.filter(r=>!r.doc.endsWith('june')&&r.doc in source));
 const items=recheck(stock,records);
 main.innerHTML=title('Inventory',tr('Shelf checks','स्टॉक की जाँच','साठा तपासा'),btn('export','Export log','download','outline',''+(log.length?'':'disabled')))+
 '<div class="split stockgrid"><section class="panel"><div class="row"><div class="over">Synthetic stock replay</div><span class="stamp">'+(stage?'June':'May')+' 2025</span></div><h2>'+(stage?'Review shelf B2':'Three packs on file')+'</h2><p>'+(stage?'The signed June update found TLL-504 in row 39. No second scan was needed.':'These codes are absent from the saved April and May lists. Load June to recheck all three shelves offline.')+'</p>'+
 demo.map((s,i)=>lineStock(s,i,true)).join('')+'<div class="options">'+(stage?btn('replayreset','Restart replay','rotate-ccw')+btn('replaylog','Log B2','clipboard-check','primary'):btn('june','Apply June update','refresh-cw','primary')+btn('tamper','Test altered file','shield-alert'))+'</div>'+
 (stage?evidence(demo[0].hits[0].record):'')+'<small class="disclose">Isolated replay. Your active ledger stays current to its saved date.</small></section>'+
 '<section class="panel"><div class="row"><div class="over">My device</div>'+icon('boxes',22)+'</div><h2>Saved stock</h2>'+
 (items.length?items.map((r,i)=>lineStock(r,i)).join(''):'<p>Check a pack, then use Save to shelf. Every update rechecks your saved stock.</p><a class="btn soft" href="#check">Check a pack</a>')+
 '<div class="sep"></div><h3>Quarantine log</h3>'+
 (log.length?log.slice().reverse().map(r=>'<div class="log"><b>'+escape(r.shelf)+' · '+escape(r.code)+'</b> — '+escape(r.action)+'<small>'+new Date(r.time).toLocaleString()+' · '+escape(r.status)+'</small></div>').join(''):'<p>Record a pharmacist review from a match or the shelf replay.</p>')+
 (log.length?btn('clearlog','Clear log','trash-2','simple'):'')+'</section></div>'+safety()
}
function ledgerPage(){
 main.innerHTML=title('Source documents',tr('Alert ledger','अलर्ट सूची','सूचना यादी'),btn('import','Import signed update','file-up','outline'))+
 '<div class="split ledger"><section class="panel"><label class="search">'+icon('search')+'<input id="find" aria-label="Search by batch, product or manufacturer" placeholder="Batch, product or manufacturer"></label><div id="matches"></div></section><section class="panel"><div class="over">Manufacturer groups</div><h2>Repeated entries</h2><p>Counts show batch records in this sample. Spurious reports with an unknown maker are excluded.</p><div id="groups"></div><div class="sep"></div><h3>Saved CDSCO tables</h3><p>23 monthly NSQ tables · Jan 2025 – Nov 2026. Check the reporting month and batch on the official portal. Row order can change.</p><a class="link" target="_blank" rel="noopener noreferrer" href="'+portal+'">Browse official reports</a><div class="sep"></div><h3>Offline documents</h3><p>NSQ means Not of Standard Quality. Read the original entry for details.</p>'+
 Object.entries(source).map(([d,s])=>'<a class="doc" target="_blank" rel="noopener" href="docs/'+d+'.pdf">'+icon('file-text')+nameDoc(d)+'<small>'+s.rows+' rows</small></a>').join('')+'</section></div>'+safety();
 const groups={};for(const r of records.filter(x=>!x.doc.startsWith('spurious'))){
  const name=r.maker.split(',')[0].split(/ Pvt| Priv| Ltd| Limited| Unit | Plot |[0-9]/i)[0].trim();if(name.length<4)continue;
  const k=term(name);groups[k]??={name,count:0};groups[k].count++
 }
 const list=Object.values(groups).sort((a,b)=>b.count-a.count).filter(r=>r.count>1).slice(0,5);
 $('#groups').innerHTML=list.map(r=>'<button class="bar" data-do="group" data-group="'+escape(r.name)+'"><span>'+escape(r.name)+'</span><b>'+r.count+'</b><i style="width:'+(100*r.count/list[0].count)+'%"></i></button>').join('');
 $('#find').oninput=drawMatches;drawMatches()
}
function drawMatches(limit=40){
 if(typeof limit!=='number')limit=40;
 const q=term($('#find').value);
 const matches=records.filter(r=>[r.code,r.name,r.brand,r.maker].some(t=>term(t).includes(q))).reverse();
 $('#matches').innerHTML='<p>'+matches.length+' records · '+period()+'</p><div class="results">'+matches.slice(0,limit).map(r=>'<details><summary><b class="mono">'+escape(r.code)+'</b><small>'+escape(r.name)+'</small></summary>'+evidence(r)+'</details>').join('')+'</div>'+(matches.length>limit?btn('more','Show more','','soft','data-limit="'+(limit+40)+'"'):'')
}
async function applyFile(file){
 if(!file)return;
 if(file.size>2000000)throw Error('File too large');
 const packet=JSON.parse(await file.text()),p=await verify(packet,version);
 if(!save('deltas',[...extra,packet]))return;
 extra.push(packet);version=p.version;records.push(...p.records);res=null;customView=null;five=[];
 const count=recheck(stock,records).filter(x=>alerted(x.status)).length;
 location.hash='stock';notify('Rechecked '+stock.length+' saved packs. '+count+' for review.')
}
function download(name,body,mime){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([body],{type:mime}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)
}
function exportLog(){
 const fields=['time','shelf','code','product','status','source','action','mode'];
 download('BatchEcho-review.csv',[fields,...log.map(r=>fields.map(k=>r[k]))].map(r=>r.map(csvCell).join(',')).join('\r\n'),'text/csv')
}
function labPage(){
 const r=report,a=r.at1,acc=accuracy,t=r.repeat;
 const h=holdout,cam=get("camera5",null);
 const metric=(n,s)=>'<div class="metric"><strong>'+n+'</strong><span>'+s+'</span></div>';
 main.innerHTML=title('Evaluation &nbsp; / &nbsp; FH-2','Test bench',btn('five','Run five samples','play','outline'))+
 '<div class="metrics">'+metric(((1-acc.errors.length/acc.fields)*100).toFixed(1)+'%','Held-out April PDF extraction · '+acc.fields+' fields')+
 metric((h??t).recall.toFixed(0)+'%',(h?'Held-out':'Repeat')+' synthetic labels · '+((h??t).fpr<=1?'recall at ≤1% false alerts':'above 1% false alerts'))+
 metric(time((h??t).medianMs),'Median to verdict · 300 synthetic labels')+
 metric(cam?time(cam.medianMs):'0.44 s',cam?'Your camera median · five captures':'Team iPhone median · five captures')+'</div>'+
 '<div class="trialCtas panel"><p><strong>Use the camera offline</strong><small>Print the training sheet or display it on another screen. Samples above skip the camera.</small></p><a class="btn primary" href="#camera5">'+icon('camera')+'Scan five packs</a><a class="btn soft" href="#camera10">Time ten packs</a><a class="link" href="labels.html" target="_blank">Labels</a></div>'+
 '<details class="panel"><summary>Team iPhone trial · 5/5 correct offline in 17.90 s</summary><p>Two matches, three unlisted. The camera read synthetic labels on another screen. The median from capture to verdict was 0.44 s. The full run includes moving the phone. These results do not measure real foil accuracy.</p><a class="link" href="demo.mp4#t=64" target="_blank">Watch five scans online</a></details>'+
 '<div class="split lab"><section class="panel"><div class="over">10 identical codes</div><h2>PDF versus camera</h2><p>Use Find in the June 2025 central report for each code. Enter Listed or Absent here. For the camera, scan all ten labels in order against that same report.</p><div id="comparison"></div></section>'+
 '<section class="panel"><div class="over">Synthetic images · fixed cutoff</div><h2>Recall at 1% false alerts</h2>'+
 (h?'<p><b>'+h.tp+' of '+h.n+' listed packs flagged</b> at '+h.fp+' false alerts in '+h.m+' negatives ('+h.fpr.toFixed(1)+'%). '+(h.fpr<=1?'Within the 1% ceiling.':'The 1% ceiling was exceeded.')+'</p>'+
 '<p>We selected cutoff 73 on separate images. This test uses 300 new codes against 4,370 records. MATCH and NEAR MATCH count as alerts. Of the listed packs, '+h.listedRetry+' prompted RETRY and '+h.listedAbsent+' returned NOT LISTED. Both count as misses.</p>'+
 '<div class="sheet"><div><b>Print</b><b>Flagged</b><b>False alerts</b></div>'+Object.entries(h.byStyle).map(([s,v])=>'<div><span>'+({dot:'Dot matrix',clean:'Clean',blur:'Blur',glare:'Glare'})[s]+'</span><span>'+v.tp+' / '+v.n+'</span><span>'+v.fp+' / '+v.m+'</span></div>').join('')+'</div>'+
 '<details><summary>Fuzzy vs closed-set verification</summary><p>First read, exact batch only at the tuned cutoff · '+h.exactBaseline.tp+'/100 flagged, '+h.exactBaseline.fp+'/200 false alerts. Allowing one edit · '+h.fuzzyOneEdit.tp+'/100 flagged, '+h.fuzzyOneEdit.fp+'/200 false alerts.</p><p>Closed-set verification ranks known batches using a second read when needed, product, maker and expiry. The same 300 images produced '+h.tp+'/100 alerts and '+h.fp+'/200 false alerts. '+h.negativeRetry+' unlisted reads required a retry. Timing excludes framing, loading and capture.</p></details>'+
 '<a class="link" href="data/holdout.json" target="_blank">Open held-out results</a>':'<p>Held-out image report unavailable. The metric above shows the earlier repeat.</p>')+
 '<details><summary>Development and repeat · 178 records</summary><p>On the PDF development set, '+a.tp+'/100 listed alerted at '+a.fp+'/200 false alerts. On repeat, '+t.tp+'/100 at '+t.fp+'/200. Eight clean or dot labels repeat across sets. These are development checks. <a class="link" href="data/report.json" target="_blank">Open original results</a></p></details>'+
 '<details><summary>Held-out PDF and timing</summary><p>April 2025 central NSQ · '+(acc.fields-acc.errors.length)+' of '+acc.fields+' checked fields. Batch, manufacture month and expiry month for 60 rows. This measures extraction from a PDF. Synthetic labels measure OCR and lookup under controlled conditions.</p></details></section></div>'+safety();
 drawComparison()
}
function drawComparison(){
 clearInterval(clock);
 const o=$('#comparison');if(!o)return;
 const cam=get('camera10',null);const completed=manual?.ms!=null;const count=manual?.answers?.length||0;
 o.innerHTML='<div class="times"><div><small>Human PDF lookup</small><strong id="tick">'+(completed?time(manual.ms):'—')+'</strong></div><div><small>Camera with capture</small><strong id="captureTime">'+(cam?time(cam.totalMs):'—')+'</strong></div></div>'+
 (manual&&!completed?'<div class="active"><small>Lookup '+(count+1)+' of 10 &nbsp; · &nbsp; Timer running</small><h2 class="mono">'+packs[count].code+'</h2><a href="docs/june.pdf" class="link" target="_blank" rel="noopener">Open June PDF</a><div class="options">'+btn('yes','Listed','check','primary')+btn('no','Absent','x')+btn('stop','Cancel','','simple')+'</div></div>':
 '<div class="options">'+btn('manual',completed?'Repeat PDF test':'Time PDF search','timer','primary')+'<a class="btn soft" href="#camera10">Time ten packs</a></div>')+
 (completed?'<p>PDF responses correct · '+Number(manual.score)+'/10</p>':'')+
 (cam?'<p>Camera · '+Number(cam.correct)+'/10 correct, '+Number(cam.retries)+(cam.retries===1?' retake · ':' retakes · ')+(cam.offline?'offline throughout':'online during run')+(Number.isInteger(cam.correctDecisions)?' · '+cam.correctDecisions+'/10 alert decisions · '+Number(cam.exactCodes)+'/10 exact codes':'')+'</p>':'')+
 '<small>These are your device times. PDF includes searching and answering. Camera includes aiming, switching labels and retakes through the last verdict. Check correctness before comparing.</small>'+
 '<details><summary>Recorded timing and built-in samples</summary><p>Manual PDF search took 204.41 s with 10/10 correct. The iPhone checked ten synthetic labels in 70.66 s with one retake. All 10 alert decisions agreed. 9/10 codes were exact. The phone read DS87316 as 0S87316, so label 7 scored zero. The earlier attempt repeated a label and scored 6/10 in 50.45 s. The timings cannot establish a speed advantage.</p><p>The separate 3.49 s iPhone sample run excludes capture.</p>'+
 '<p id="timingnote">'+(run?'Local samples':'Recorded browser samples')+' · OCR and lookup only · <b id="scanTime">'+time(run?.total??report.total)+'</b></p>'+
 btn('ten','Process ten samples','scan-text')+'<div id="progress"></div></details><details><summary>See the ten test codes</summary><p class="mono">'+packs.map(p=>p.code).join(' · ')+'</p></details>';
 if(manual&&!completed)clock=setInterval(()=>{if($('#tick'))$('#tick').textContent=time(Date.now()-manual.start)},200)
}
async function runTen(){
 if(busy)return;busy=true;main.classList.add('busy');
 try{
  const results=[];await startOCR();
  for(const [i,p] of packs.entries()){
   if(tab!=='lab')return;
   $('#progress').textContent='Reading pack '+(i+1)+' of 10…';
   const x=await scan(await renderLabel(p,modes[i%5],i+1),pdfRecords);
   results.push({code:x.input.code,status:x.status,ms:x.ms,exact:norm(p.code)===norm(x.input.code)});
   if($('#scanTime'))$('#scanTime').textContent=time(results.reduce((a,b)=>a+b.ms,0))
  }
  run={results,total:results.reduce((a,b)=>a+b.ms,0)};save('ten',run);drawComparison();
  $('#progress').textContent=results.filter(x=>x.exact).length+'/10 codes read exactly.'
 }finally{busy=false;main.classList.remove('busy')}
}
function answer(val){
 if(!manual||manual.ms!=null)return;
 manual.answers.push(val);
 if(manual.answers.length===10){
  manual.ms=Date.now()-manual.start;
  manual.score=packs.filter((p,i)=>manual.answers[i]===records.some(r=>r.doc==='june'&&norm(r.code)===norm(p.code))).length
 }
 save('manual',manual);drawComparison()
}
function about(){
 main.innerHTML=title('Documentation','Sources & limits')+'<div class="split"><div class="panel"><h2>Before going offline</h2><p>Open in Safari or Chrome. Wait for Offline ready, then reload once and test with the network disabled. Camera access requires HTTPS or localhost. On iPhone, use Share → Add to Home Screen, then open the installed app online once.</p><p>'+icon('hard-drive')+' '+(cacheReady?'App and offline files cached.':'Offline cache is not confirmed.')+' &nbsp; '+(ocrReady?'OCR loaded.':'OCR loads on demand.')+'</p><h3>Privacy</h3><p>Use synthetic labels for tests. Keep patient names and prescriptions outside the frame. Offline batch photos stay on this device. The online reader sends resized images to the BatchEcho server when you choose to read them. It does not save the photos or send them to a third-party OCR provider. Only explicitly saved stock, log entries, updates and test settings persist. Keep personal information out of all fields.</p><div class="options">'+btn('reset','Clear saved user data','trash-2')+'</div></div>'+
 '<div class="panel"><h2>Historical sample</h2><p>This training prototype searches '+records.length+' records from public CDSCO NSQ tables (Jan 2025 to Nov 2026) and five historical PDFs (Apr–Jun 2025). Records are a saved selection. They can change after download. It cannot establish safety, approval, authenticity, current recall status or suitability for use. Have a pharmacist verify the original source.</p><p>The portal import skips 58 unusable rows and 166 central lab overlaps. Three May PDF rows without batch IDs were excluded. The demo signs the extracted records. These signatures do not represent CDSCO endorsement.</p><p>Batch matching is local in both modes. Printed names and amounts are unverified text, never dosage advice. Date warnings compare the month to this device clock. OCR reads Latin batch text best. English, Hindi and Marathi prompts use local audio. The QR reader accepts selected GS1 fields, not all packaging formats.</p>'+
 '<a class="doc" target="_blank" rel="noopener noreferrer" href="'+portal+'">NSQ Drugs · CDSCO online</a><a class="doc" target="_blank" rel="noopener" href="data/nsq.json">Monthly sources and exclusions</a>'+Object.entries(source).map(([k,v])=>'<a class="doc" href="'+escape(v.url)+'" target="_blank" rel="noopener">'+nameDoc(k)+'<small>CDSCO</small></a>').join('')+'</div></div>'
}
let destroyReader;
function route(){
 if(!records.length)return;
 clearInterval(clock);
 if(modal.open)modal.close();
 destroyReader?.();destroyReader=null;
 tab=location.hash.slice(1)||'check';
 if(tab==='camera5'||tab==='camera10'){
  const count=tab==='camera5'?5:10;
  tab='lab';nav();
  destroyReader=cameraTrial({main,count,rows:count===5?records:pdfRecords.filter(r=>r.doc==='june'),
   save,badge,time,escape,download,listen,advice:status=>aboutStatus[lang][states.indexOf(status)]});
  window.scrollTo(0,0);return
 }
 const showFoil=tab==='foil';
 if(!['stock','alerts','lab','about','identify'].includes(tab))tab='check';
 if(tab==='identify'){
  nav();destroyReader=identifyPage({main,title,icon,escape,records,evidence,badge,message:status=>aboutStatus[lang][states.indexOf(status)],tr});window.scrollTo(0,0);return
 }
 nav();({check:scanPage,stock:stockPage,alerts:ledgerPage,lab:labPage,about})[tab]();window.scrollTo(0,0);if(showFoil)focusMenu()
}
function resetConfirm(action,description){show('<h2>Clear records?</h2><p>'+description+'</p>'+btn(action,'Confirm removal','trash-2','primary'))}
function logStock(r){selected=r;show('<h2>Shelf '+escape(r.input.shelf)+'</h2>'+badge(r.status)+'<h3>'+escape(r.input.code)+'</h3><p>'+aboutStatus[lang][states.indexOf(r.status)]+'</p>'+(r.hits[0]?evidence(r.hits[0].record):'')+'<div class="options">'+btn('addlog','Log review','clipboard-list')+btn('remove','Remove stock','trash-2')+'</div>')}
async function handle(a,b){
 if(!a)return;
 if(busy&&a!=='close')return;
 if(a==='close'){modal.close();return}
 if(a.startsWith('pick')){await sample(Number(a.slice(4)));res=null;result();$('[data-do=scan]').innerHTML=icon('scan-text')+'Scan sample';return}
 if(/^stock\d+$/.test(a)){
  const input=stock[Number(a.slice(5))];logStock({input,...decide(input,records)});return
 }
 switch(a){
  case 'info':location.hash='about';break;
  case 'scan':if(customView?.title==='Typed code'){entry(res?.input);return}if($('#view canvas'))await check($('#view canvas'));break;
  case 'type':entry();break;
  case 'edit':if(res.stamp)entry({code:res.stamp.code},false,res.stamp.crop);else entry(res.input,!!res.pack);break;
  case 'more':drawMatches(Number(b.dataset.limit));break;
  case 'focusNew':focusMenu();break;
  case 'focusFile':$('#focusFile').click();break;
  case 'demoFoil':{
   const image=new Image();image.src='packs/foil.jpg';await image.decode();
   if(modal.open&&modal.querySelector('[data-do=demoFoil]'))focusImage(frame(image,image.naturalWidth,image.naturalHeight));
   break
  }
  case 'focus':if(customView&&res?.pack)focusImage(customView.c);break;
  case 'clearphoto':res=null;customView=null;scanPage();main.scrollIntoView({block:'start'});break;
  case 'rotate':{if(!customView||!res?.pack)break;const c=turnLeft(customView.c);replaceView(c,'Photo');await check(c);break}
  case 'example':entry({...packs[0],code:'TLL-50?'});break;
  case 'upload':if(modal.open)modal.close();$('#photo').click();break;
  case 'camera':await openCamera();break;
  case 'capture':{const v=$('video');if(!v?.videoWidth)return;const c=frame(v,v.videoWidth,v.videoHeight);stopCamera();modal.close();replaceView(c,'Camera');await check(c);break}
  case 'qr':{const im=new Image();im.src='packs/gs1.png';await im.decode();const c=frame(im,im.width,im.height);replaceView(c,'Synthetic GS1');await check(c);break}
  case 'five':if(tab!=='check'){location.hash='check';await wait(100)}await runFive();break;
  case 'listen':listen(res.status);break;
  case 'shelf':saveForm();break;
  case 'log':saveForm(true);break;
  case 'june':await verify(packets[2],202505);stage=1;stockPage();notify('Signature verified · 3 shelves checked');break;
  case 'replayreset':stage=0;stockPage();break;
  case 'replaylog':saveForm(true,{input:sampleStock[0],method:'Replay',...decide(sampleStock[0],records),ms:0});break;
  case 'addlog':saveForm(true,{...selected,method:'Stock',ms:0});break;
  case 'remove':resetConfirm('confirmremove','Remove this shelf entry from local stock? The log is preserved.');break;
  case 'confirmremove':stock=stock.filter(i=>i.id!==selected.input.id);save('stock',stock);modal.close();stockPage();break;
  case 'export':exportLog();break;
  case 'clearlog':resetConfirm('confirmclear','This deletes all local review log entries.');break;
  case 'confirmclear':log=[];save('log',[]);modal.close();stockPage();break;
  case 'reset':resetConfirm('confirmreset','Delete local stock, log entries, updates and settings on this device.');break;
  case 'confirmreset':for(const k of ['stock','log','manual','ten','deltas','lang','camera5','camera10'])localStorage.removeItem('be:'+k);location.reload();break;
  case 'tamper':{const v=JSON.parse(JSON.stringify(packets[2]));v.payload.records[0].code='MODIFIED';
    try{await verify(v,202505);notify('Unexpected signature result')}catch{show('<div class="over">Signature test</div><h2>Altered file blocked</h2><p>One batch code was changed in a copy of June’s data. Its signature no longer matched. The saved list and shelves stayed unchanged.</p>'+btn('close','Back to replay','shield-check','primary'))}break}
  case 'group':$('#find').value=b.dataset.group;drawMatches();$('#find').scrollIntoView({block:'center'});break;
  case 'import':$('#packet').click();break;
  case 'manual':show('<h2>Time ten lookups</h2><p>Open the June PDF first. Return here, start the clock, then use Find in the PDF for each code. Mark the result here. Your time includes switching tabs.</p><a class="link" href="docs/june.pdf" target="_blank" rel="noopener">Open the June PDF</a><div class="options">'+btn('begin','Start clock','timer','primary')+'</div>');break;
  case 'begin':modal.close();manual={start:Date.now(),answers:[]};save('manual',manual);drawComparison();break;
  case 'yes':case 'no':answer(a==='yes');break;
  case 'stop':manual=null;save('manual',null);drawComparison();break;
  case 'ten':await runTen();break
 }
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-do]');if(b)handle(b.dataset.do,b).catch(err=>{console.warn(err);notify('Could not complete. Retry or enter the code manually.')})});
document.addEventListener('submit',e=>{
 if(!['edit','shelf','log'].includes(e.target.id))return;
 e.preventDefault();const f=e.target,d=Object.fromEntries(new FormData(f));
 if(f.id==='edit'){
  if(d.exp&&!/^(?:0?[1-9]|1[0-2])\/20\d\d$/.test(d.exp)){notify('Enter a valid expiry as MM/YYYY.');return}
  if(norm(d.code).length<3||norm(d.code).length>32||!/^[A-Za-z0-9 .?\/-]+$/.test(d.code)||!/[0-9]/.test(d.code)){notify('Enter a 3–32 character batch including a digit.');return}
  d.code=d.code.trim().toUpperCase();d.exp=expiry(d.exp);
  const t=performance.now(),decision=decide(d,records);
  if(f.dataset.correct==='yes'&&res?.pack){
   const input={...res.input,...d,uncertain:false,photo:false};
   res={...decision,input,pack:true,method:'Edited',raw:res.raw,ms:performance.now()-t};
   modal.close();result();$('#out').scrollIntoView({block:'start'});return
  }
  res={input:d,...decision,method:f.dataset.source==='focus'?'Confirmed':'Typed',ms:performance.now()-t};
  const c=document.createElement('canvas');c.width=920;c.height=468;
  const ctx=c.getContext('2d');ctx.fillStyle='#fdfbf4';ctx.fillRect(0,0,920,468);ctx.fillStyle='#103f38';ctx.font='500 28px Mono';ctx.fillText(f.dataset.source==='focus'?'CONFIRMED BY HAND':'ENTERED BY HAND',55,95);ctx.font='500 72px Mono';ctx.fillText(d.code,54,248,805);ctx.font='500 32px Mono';ctx.fillText([d.name,d.maker,d.exp].filter(Boolean).join('  /  '),55,369,805);
  replaceView(c,'Typed code');$('[data-do=scan]').innerHTML=icon('keyboard')+'Edit text';
  modal.close();result();$('#out').scrollIntoView({block:'center',behavior:'smooth'})
 }else{
  const x=selected.input,shelf=String(d.shelf).trim().toUpperCase();if(!shelf)return;
  if(f.id==='shelf'){
   if(x.code.includes('?')){notify('Confirm the complete batch before saving.');return}
   const entry={code:x.code,name:x.name,exp:x.exp,maker:x.maker,shelf,id:uid()};
   stock=stock.filter(i=>i.shelf!==shelf||norm(i.code)!==norm(x.code)||i.name!==x.name);stock.push(entry);save('stock',stock);notify('Stock saved · '+shelf)
  }else{
   const hit=selected.hits[0]?.record;
   log.push({time:new Date().toISOString(),shelf,code:x.code,product:x.name,status:selected.status,source:hit?selected.hits.filter(h=>h.score===selected.hits[0].score).map(h=>h.record.doc+' row '+h.record.row).join(' or '):'No listed source',action:d.action,mode:selected.method==='Replay'?'Synthetic replay':'Training'});
   save('log',log);notify('Recorded on this device');
  }
  modal.close();if(tab==='stock')stockPage()
 }
});
$('#focusFile').onchange=$('#photo').onchange=async e=>{
 const file=e.target.files[0];if(!file)return;
 const url=URL.createObjectURL(file);
 try{
 const im=new Image();im.src=url;await im.decode();const c=frame(im,im.naturalWidth,im.naturalHeight);if(!$('#view')||busy)return;if(e.target.id==='focusFile'){focusImage(c);return}replaceView(c,'Photo');await check(c)
 }catch{if(tab==='check'){res=null;customView=null;scanPage()}notify('Choose a readable photo or type the batch.')}finally{URL.revokeObjectURL(url);e.target.value=''}
};
$('#packet').onchange=async e=>{try{await applyFile(e.target.files[0])}catch{notify('Invalid, out-of-order or older file. Ledger unchanged.')}finally{e.target.value=''}};
$('#lang').onchange=e=>{lang=e.target.value;save('lang',lang);if(!busy){route();if(tab==='check'&&res&&innerWidth<=760)$('#out').scrollIntoView({block:'center'})}};
window.addEventListener('hashchange',route);
for(const name of ['online','offline'])window.addEventListener(name,signal);
window.addEventListener('pagehide',stopCamera);
async function boot(){
 if('serviceWorker' in navigator){
  navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{cacheReady=true;signal()}).catch(()=>signal())
 }
 try{
 [source,report,accuracy,...packets]=await Promise.all(['sources','report','accuracy','april','may','june'].map(load));
 const newRows=[];for(const packet of [...packets,...extra]){const p=await verify(packet,version);version=p.version;newRows.push(...p.records)}
 pdfRecords=newRows.slice(0,packets.reduce((n,p)=>n+p.payload.records.length,0));
 const index=await load('nsq');
 const more=await verifyIndex(index,async name=>{
  const response=await fetch('data/'+name+'.json');
  if(!response.ok)throw Error('Missing index data');
  return response.arrayBuffer()
 });
 indexInfo=index.manifest;
 holdout=await load('holdout').catch(()=>null);
 records=newRows.concat(more);route();startOCR().then(()=>{ocrReady=true}).catch(()=>notify('Scanner unavailable. Use manual entry.'))
 }catch(e){
 console.error(e);main.innerHTML='<div class="panel"><h2>Could not verify local files</h2><p>Open the original app over HTTPS or localhost. Reload online before checking any code.</p><a class="link" href="docs/june.pdf">View the June central report</a></div>'
 }
}
boot();
