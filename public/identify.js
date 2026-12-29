import {extractLabel,joinLabels} from './label.js';
import {readMatrix} from './matrix.js';
import {expiryNote} from './pack.js';
import {decide,norm} from './engine.js';

export function switcher(online,icon,tr){
 return `<div class="reader-switch">
 <a href="#check" ${!online?'aria-current="page"':''}>${icon('wifi-off',17)} ${tr('Offline batch','ऑफ़लाइन बैच','ऑफलाइन बॅच')}</a>
 <a href="#identify" ${online?'aria-current="page"':''}>${icon('scan-text',18)} ${tr('Identify medicine','दवा पहचानें','औषध ओळखा')}</a></div>`
}

// Decode in the browser. Canvas exports just the label pixels, not EXIF or a filename.
async function prepare(file){
 if(file.size>30000000)throw Error('Choose a photo smaller than 30 MB.');
 const url=URL.createObjectURL(file);
 try{
  const im=new Image();im.src=url;await im.decode();
  const k=Math.min(1,1450/Math.max(im.naturalWidth,im.naturalHeight));
  const c=document.createElement('canvas');
  c.width=Math.round(im.naturalWidth*k);c.height=Math.round(im.naturalHeight*k);
  if(Math.min(c.width,c.height)<45)throw Error();
  const g=c.getContext('2d',{willReadFrequently:true});
  g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(im,0,0,c.width,c.height);
  let jpeg=c.toDataURL('image/jpeg',.93);
  if(jpeg.length>3650000)jpeg=c.toDataURL('image/jpeg',.79);
  if(jpeg.length>3650000||!jpeg.startsWith('data:image/jpeg;'))throw Error();
  return {canvas:c,jpeg}
 }catch{throw Error('Choose a clear JPG, PNG or a photo from your camera.')}
 finally{URL.revokeObjectURL(url)}
}
async function upload(photo,signal){
 if(photo.label)return photo.label;
 const response=await fetch('/api/identify',{method:'POST',signal,cache:'no-store',credentials:'omit',
  headers:{'Content-Type':'application/json'},body:JSON.stringify({image:photo.jpeg.split(',')[1]})});
 const body=await response.json();
 if(!response.ok||!Array.isArray(body.lines))throw Error('Read failed');
 const symbols=await readMatrix(photo.canvas).catch(()=>[]);
 photo.label=extractLabel(body.lines,symbols);
 return photo.label
}
export function identifyPage({main,title,icon,escape:esc,records,evidence,badge,message,tr}){
 const sides=[tr('Front','सामने','समोर'),tr('Back','पीछे','मागे')];
 let photos=[null,null],working=false,active=true,controller;
 const $=q=>main.querySelector(q);
 const online=tr('Online','ऑनलाइन','ऑनलाइन');
 const slot=(i)=>`<div class="photo-slot">
 <div class="slot-top"><b>${sides[i]}</b><button class="clear-side" type="button" data-clear="${i}" hidden aria-label="Remove ${sides[i]} photo">${icon('x',18)}</button></div>
 <div id="thumb${i}" class="thumb"></div>
 <button class="cam-btn" data-pick="device${i}">${icon('camera',17)} ${tr('Camera','कैमरा','कॅमेरा')}</button>
 <button class="library-btn" data-pick="side${i}">${icon('image-up',16)} ${tr('Photos','फोटो','फोटो')}</button>
 <input type="file" hidden accept="image/*" data-slot="${i}" id="side${i}" aria-label="Choose ${sides[i]} photo">
 <input type="file" hidden accept="image/*" capture="environment" data-slot="${i}" id="device${i}" aria-label="Take ${sides[i]} photo">
 </div>`;
 main.innerHTML=switcher(true,icon,tr)+title('BatchEcho &nbsp; / &nbsp; '+online,tr('What medicine is this?','यह कौन सी दवा है?','हे कोणते औषध आहे?'))+
 `<div class="split id-split"><section class="scanner online-scanner" id="online-scan">
 <p>${tr('Add one or both sides of the same pack.','एक ही पैक की एक या दोनों तरफ़ की फोटो जोड़ें।','एकाच पाकिटाच्या एका किंवा दोन्ही बाजूंचे फोटो जोडा.')}</p>
 <div class="photo-pair">${slot(0)}${slot(1)}</div>
 <button class="honey full" id="read-label" disabled>${icon('scan-text',21)} ${tr('Read medicine name','दवा का नाम पढ़ें','औषधाचे नाव वाचा')}</button>
 <div id="read-note" role="status"></div>
 <p class="upload-note">${tr('Reading sends the selected photos to BatchEcho’s server. The app does not save them. Keep personal details out of the frame.','फोटो पढ़ने के लिए सर्वर पर भेजे जाते हैं। ऐप इन्हें सेव नहीं करता। निजी जानकारी न दिखाएँ।','फोटो वाचनासाठी सर्व्हरवर पाठवले जातात. ॲप ते साठवत नाही. खाजगी माहिती दाखवू नका.')}</p>
 </section><section id="identity" class="panel" aria-live="polite" tabindex="-1"></section></div>`;
 const out=$('#identity'),read=$('#read-label'),note=$('#read-note'),readText=read.innerHTML;
 function guide(){
  out.innerHTML=`<div class="over">${tr('Photo guide','फोटो गाइड','फोटो मार्गदर्शक')}</div>
  <h2>${tr('Start with the name.','पहले नाम।','आधी नाव.')}</h2>
  <p>${tr('Keep the large lettering upright. Tilt shiny foil away from the light. A batch number is optional.','नाम सीधा रखें और चमक से बचें। बैच नंबर ज़रूरी नहीं है।','नाव सरळ ठेवा आणि चमक टाळा. बॅच क्रमांक आवश्यक नाही.')}</p>
  <div class="id-guide">${icon('scan-line',24)}<div><b>${tr('Read the label','लेबल पढ़ें','लेबल वाचा')}</b><p>${tr('Review the suggested name and any readable strength or ingredient text.','नाम और साफ़ दिखने वाली मात्रा या सामग्री की जाँच करें।','नाव व स्पष्ट दिसणारे घटक किंवा मात्रा तपासा.')}</p></div></div>
  <div class="id-guide">${icon('package-search',24)}<div><b>${tr('Check the batch later','बैच बाद में जाँचें','बॅच नंतर तपासा')}</b><p>${tr('Find B.No., LOT and EXP on the strip edge or box flap. Compare with saved CDSCO alerts.','पैक पर B.No., LOT या EXP देखें और CDSCO सूची से मिलाएँ।','पाकिटावर B.No., LOT किंवा EXP शोधा आणि CDSCO सूचीशी जुळवा.')}</p></div></div>
  <a class="btn soft" href="#check">${icon('wifi-off',17)} ${tr('Use the offline scanner','ऑफ़लाइन जाँचें','ऑफलाइन तपासा')}</a>`
 }
 function refresh(){
  for(const [i,p] of photos.entries()){
   $('#thumb'+i).innerHTML=p?`<img src="${p.jpeg}" alt="${sides[i]} preview">`:
   `${icon(i?'scan-barcode':'pill',33)}<span>${i?tr('Printed details','पैक की जानकारी','पाकिटावरील माहिती'):tr('Name & strength','नाम और मात्रा','नाव आणि मात्रा')}</span>`;
   $('[data-clear="'+i+'"]').hidden=!p
  }
  read.disabled=working||!photos.some(Boolean);
  main.querySelectorAll('[data-pick],[data-clear]').forEach(b=>b.disabled=working)
 }
 function offlineHint(){
  note.innerHTML=navigator.onLine?'':'You’re offline. <a href="#check">Open the offline batch scanner</a>.'
 }
 guide();refresh();offlineHint();
 for(const btn of main.querySelectorAll('[data-pick]'))btn.onclick=()=>$('#'+btn.dataset.pick).click();
 for(const btn of main.querySelectorAll('[data-clear]'))btn.onclick=()=>{photos[+btn.dataset.clear]=null;refresh();guide();offlineHint()};
 for(const input of main.querySelectorAll('[data-slot]'))input.onchange=async()=>{
  const file=input.files[0];if(!file||working)return;
  input.value='';working=true;refresh();
  try{
   const photo=await prepare(file);if(!active)return;
   photos[+input.dataset.slot]=photo;guide();offlineHint()
  }catch(e){note.textContent=e.message}
  finally{working=false;if(active)refresh()}
 };
 async function request(p){
  controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),52000);
  try{return await upload(p,controller.signal)}finally{clearTimeout(timer)}
 }
 read.onclick=async()=>{
  if(working||!photos.some(Boolean))return;
  if(!navigator.onLine){offlineHint();return}
  working=true;refresh();guide();note.textContent='';
  const valid=[],failed=[];
  try{
   for(const [i,p] of photos.entries()){
    if(!p||!active)continue;
    read.innerHTML=`<span class="id-spin"></span> ${tr('Reading','पढ़ रहे हैं','वाचत आहे')} · ${sides[i]}`;
    try{const x=await request(p);valid.push({...x,side:i})}catch{failed.push(sides[i])}
   }
   if(!active)return;
   if(failed.length)note.innerHTML=esc(failed.join(' & '))+' could not reach the reader. Try again or <a href="#check">check offline</a>.';
   if(valid.length){showName(valid,failed);focus(out)}
  }finally{working=false;if(active){read.innerHTML=readText;refresh()}}
 };
 function focus(el){if(innerWidth<=760){el.focus({preventScroll:true});el.scrollIntoView({block:'start'})}}
 function showName(valid,failed){
  const label=joinLabels(valid),{name,conflict}=label;
  const raw=valid.map(v=>`<details><summary>${sides[v.side]} · ${tr('Detected text','पढ़ा गया टेक्स्ट','वाचलेला मजकूर')}</summary><pre>${esc(v.lines.join('\n')||'No clear lines')}</pre></details>`).join('');
  const subtitle=conflict?'The photos disagree. Remove the other pack or retake one clear side.':
   name?tr('Compare this reading with the pack. A name alone cannot confirm safety or authenticity.','नाम को पैक से मिलाएँ। केवल नाम से सुरक्षा या असली होने की पुष्टि नहीं होती।','नाव पाकिटाशी जुळवा. केवळ नावावरून सुरक्षितता किंवा अस्सलपणा ठरत नाही.'):
   label.code||label.exp?'This side shows batch or date details. Add the side with the printed name, or continue below.':'Try a closer view of the large brand name in even light. You can still enter the batch manually.';
  out.innerHTML=`<div class="row"><span class="over">${tr('Name on pack','पैक पर नाम','पाकिटावरील नाव')}</span><button class="simple" id="restart">${icon('rotate-ccw',16)} ${tr('Start over','फिर शुरू करें','पुन्हा सुरू करा')}</button></div>
  <h2 id="id-name">${esc(conflict?'Check the two photos':name||(label.code||label.exp?'Batch details found':'Name unclear'))}</h2>
  ${label.detail.length?`<p class="id-detail">${esc(label.detail.join(' '))}</p>`:''}
  ${label.amounts.length?`<p class="id-data">Printed amounts <strong>${esc(label.amounts.join(' · '))}</strong></p>`:''}
  ${label.maker?`<p class="id-data">Company on pack <strong>${esc(label.maker)}</strong></p>`:''}
  <p class="subtle">${esc(subtitle)}</p>
  ${failed.length?'<p class="expirywarn">Only one photo was processed.</p>':''}
  ${!conflict?`<button class="primary full" id="to-batch">${icon('package-search')} ${tr('Check batch & expiry','बैच और एक्सपायरी जाँचें','बॅच आणि मुदत तपासा')}</button>
  <div id="batch-step" hidden></div>`:`<button class="primary full" id="retake-side">${icon('camera')} Choose photos again</button>`}
  <div class="id-raw">${raw}</div>`;
  $('#restart').onclick=()=>{photos=[null,null];guide();refresh();offlineHint();window.scrollTo(0,0)};
  if(conflict){$('#retake-side').onclick=()=>$('#restart').click();return}
  $('#to-batch').onclick=()=>{$('#to-batch').hidden=true;batchStep(label);focus($('#batch-step'))}
 }
 function batchStep(x){
  const step=$('#batch-step');step.hidden=false;step.tabIndex=-1;
  const field=(id,caption,value,placeholder,length)=>`<label>${caption}<input type="text" autocomplete="off" spellcheck="false" id="review-${id}" maxlength="${length}" value="${esc(value)}" placeholder="${placeholder}"></label>`;
  step.innerHTML=`<div class="over">${tr('Optional check','वैकल्पिक जाँच','ऐच्छिक तपासणी')}</div>
  <p>${x.code?'Compare each field with the original pack before checking.':'No clear batch number yet. Look for B.No. or LOT. Add a close-up or type the printed details.'}</p>
  <button type="button" id="add-detail" class="outline full">${icon('image-up',17)} Read a close-up online</button>
  <input hidden type="file" id="detail-photo" accept="image/*" aria-label="Batch close-up">
  <div id="detail-msg" role="status"></div>
  <form id="review-form">
  ${field('name',tr('Medicine','दवा','औषध'),x.name,'Name on the pack',90)}
  ${field('code',tr('Batch number','बैच नंबर','बॅच क्रमांक'),x.code,'B.No. / LOT',32)}
  <div class="id-dates">${field('exp',tr('Expiry','एक्सपायरी','मुदत'),x.exp,'MM/YYYY',7)}${field('made',tr('Made','निर्माण','उत्पादन'),x.made,'MM/YYYY',7)}</div>
  <button type="submit" class="primary full">${icon('search',18)} ${tr('Check these details','जानकारी जाँचें','तपशील तपासा')}</button></form>
  <div id="id-verdict" role="status" tabindex="-1"></div>`;
  const panel=$('#id-verdict'),form=$('#review-form'),tip=$('#detail-msg'),extra=$('#add-detail');
  const input=k=>$('#review-'+k),value=k=>input(k).value.trim();
  extra.onclick=()=>$('#detail-photo').click();
  $('#detail-photo').onchange=async e=>{
   const f=e.target.files[0];e.target.value='';if(!f||working)return;
   working=true;refresh();extra.disabled=true;form.querySelector('button').disabled=true;panel.innerHTML='';
   tip.textContent='Reading close-up online…';
   try{
    const shot=await prepare(f);if(!active||!step.isConnected)return;
    const y=await request(shot);if(!step.isConnected)return;
    const combined=joinLabels([x,y]);
    const keys=['code','exp','made'].filter(k=>y[k]);
    if(combined.conflict||keys.some(k=>value(k)&&norm(y[k])!==norm(value(k)))){
     tip.textContent='The details disagree. No values were changed. Recheck the pack and type the printed details.';return
    }
    for(const k of keys)input(k).value=y[k];
    tip.textContent=keys.length?'Details added. Confirm them below.':'No batch or dates found. Try a closer photo or type them below.'
   }catch{tip.textContent='Could not read that photo. You can type the details below.'}
   finally{working=false;extra.disabled=false;form.querySelector('button').disabled=false;if(active)refresh()}
  };
  form.oninput=()=>panel.replaceChildren();
  form.onsubmit=e=>{
   e.preventDefault();
   const code=value('code').toUpperCase(),name=value('name');
   const date=v=>v.replace(/^(\d{1,2})[./-](?:20)?(\d\d)$/,(m,a,b)=>a.padStart(2,'0')+'/20'+b);
   const exp=date(value('exp')),made=date(value('made'));
   if([exp,made].some(v=>v&&!/^(0[1-9]|1[0-2])\/20\d\d$/.test(v))){panel.textContent='Use a month and year, for example 04/2027.';return}
   if(!code&&!exp){panel.textContent='Enter the batch number or an expiry month to continue.';return}
   if(code&&(!/^[A-Z0-9. /?-]+$/.test(code)||norm(code).length<3||!/\d/.test(code))){panel.textContent='Check the batch code. Include the digits printed next to LOT or B.No.';return}
   const note=expiryNote(exp,made);
   if(note==='conflict'){panel.textContent='These dates conflict. Confirm both dates on the pack.';return}
   let html=exp?`<p class="${note?'expirywarn':'quiet'}">${esc(exp)} · ${note==='past'?'Expiry month has passed.':note==='current'?'Expires this month. Check the exact date.':'Expiry month is in the future.'}</p>`:'<p>Expiry unknown. No date was entered.</p>';
   if(code){
    const result=decide({name,code,exp,made,photo:norm(code)===norm(x.code)},records);
    const {hits}=result;
    const status=result.status==='MATCH'&&!hits[0]?.n?'NEAR MATCH':result.status;
    html+=`<div class="row"><b>${esc(code)}</b>${badge(status)}</div><p>${esc(message(status))}</p>`;
    if(['MATCH','NEAR MATCH'].includes(status))html+=hits.filter(h=>h.score===hits[0].score).slice(0,3).map(h=>evidence(h.record)).join('');
    html+=`<small>${records.length.toLocaleString('en-IN')} saved alert entries · Jan 2025 – Nov 2026</small>`
   }else html+='<p>Batch alerts were not checked. A batch number is required.</p>';
   panel.innerHTML=html+'<small>This check cannot establish safety or authenticity. Verify the package with a pharmacist.</small>';
   focus(panel)
  }
 }
 return ()=>{active=false;controller?.abort();photos=[null,null]}
}
