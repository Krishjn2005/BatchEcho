import {icons} from './icons.js';
import {norm,term,expiry,decide,median,recheck,alerted,csvCell} from './engine.js';
import {scan,startOCR} from './read.js';
import {packs,modes,renderLabel,sampleStock} from './demo.js';
import {verify} from './verify.js';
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
const aboutStatus={en:['Check this entry with a pharmacist before taking action.','Check the highlighted details. Read the print again or type the code.','No entry in these saved lists. This does not establish safety or approval.','Move closer, reduce glare or enter the batch code by hand.'],hi:['फार्मासिस्ट से मूल सूची की जाँच कराएँ।','बैच नंबर और विवरण फिर से जाँचें।','इस सूची में नहीं मिला। सुरक्षा या स्वीकृति की पुष्टि नहीं हुई है।','रोशनी बदलें या बैच नंबर टाइप करें।'],mr:['मूळ नोंद फार्मासिस्टकडून तपासून घ्या.','बॅच क्रमांक आणि तपशील पुन्हा तपासा.','या यादीत सापडले नाही. सुरक्षिततेची किंवा मंजुरीची खात्री नाही.','प्रकाश बदला किंवा बॅच क्रमांक टाइप करा.']};
const labels={en:states,hi:['मिलान','संभावित मिलान','सूची में नहीं','फिर प्रयास करें'],mr:['जुळणी','संभाव्य जुळणी','यादीत नाही','पुन्हा प्रयत्न करा']};
let lang=get('lang','en'),tts,stock=get('stock',[]),log=get('log',[]),records=[],version=202503,source,packets=[],report,accuracy,idx=0,busy=false,res,tab,stream,toastTimer,cacheReady=false,ocrReady=false,five=[],manual=get('manual',null),run=get('ten',null),clock,selected,stage=0,extra=get('deltas',[]);
const tr=(en,hi,mr)=>lang==='en'?en:lang==='hi'?hi:mr;
const nameDoc=d=>(d.includes('spurious')?'Spurious review':'Central NSQ')+' · '+d.split('-').at(-1).replace(/^./,x=>x.toUpperCase())+' 2025';
function notify(s){$('#toast').textContent=s;$('#toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').hidden=true,3600)}
function nav(){
 const items=[['check','scan-line',tr('Check','जाँच','तपासा')],['stock','boxes',tr('Stock','स्टॉक','साठा')],['alerts','book-open',tr('Alerts','सूची','यादी')],['lab','chart-no-axes-column',tr('Tests','परीक्षण','चाचणी')]];
 $('#nav').innerHTML=items.map(([k,i,s])=>'<a href="#'+k+'" '+(k===tab?'aria-current="page"':'')+'>'+icon(i)+s+'</a>').join('');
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
modal.addEventListener('close',()=>{stopCamera();modal.innerHTML=''});
function listen(status){
 tts?.pause();tts=new Audio('./voice/'+lang+states.indexOf(status)+'.mp3');tts.play().catch(()=>notify('Tap Listen to play the offline prompt.'))
}
function badge(status){const i=states.indexOf(status);return '<span class="tag '+colors[i]+'">'+icon(alerts[i],16)+labels[lang][i]+'</span>'}
function title(eyebrow,headline,extra=''){
 return '<div class="heading"><div><div class="over">'+eyebrow+'</div><h1>'+headline+'</h1></div>'+extra+'</div>'
}
function safety(){return '<div class="scope">'+icon('info',18)+'<span>'+tr('Training only. Selected CDSCO reports from Apr–Jun 2025. An absent code never confirms safety.','केवल प्रशिक्षण। अप्रैल–जून 2025 की सीमित सूची। सूची में न होना सुरक्षा का प्रमाण नहीं है।','फक्त प्रशिक्षणासाठी. एप्रिल–जून २०२५ मधील निवडक याद्या. यादीत नसणे म्हणजे सुरक्षिततेची खात्री नाही.')+'</span></div>'}
function scanPage(){
 main.innerHTML=title('Pharmacy workspace &nbsp; / &nbsp; FH-2',tr('Check a medicine batch','दवा के बैच की जाँच करें','औषधाची बॅच तपासा'),btn('five',tr('Run five scans','पाँच स्कैन','पाच स्कॅन'),'play','outline'))+
 '<div class="split"><section class="scanner"><div class="scanhead"><span>'+icon('scan-line')+' <b id="packtitle"></b></span><span id="capturetype"></span></div><div id="view" class="view"></div><div class="rail" id="rail"></div>'+
 '<div class="ctas">'+btn('scan',tr('Scan sample','स्कैन करें','स्कॅन करा'),'scan-text','honey')+btn('camera',tr('Camera','कैमरा','कॅमेरा'),'camera','glass')+'</div>'+
 '<div class="below">'+btn('upload',tr('Open photo','फोटो चुनें','फोटो निवडा'),'image-up','flat')+btn('type',tr('Type batch','नंबर लिखें','क्रमांक लिहा'),'keyboard','flat')+btn('qr','GS1 QR','qr-code','flat')+'</div></section><section id="out" aria-live="polite" class="panel"></section></div><section id="trials"></section>'+safety();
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
 if(n===idx&&v.isConnected){v.replaceChildren(c);c.setAttribute('aria-label','Synthetic '+modes[n]+' label '+(n+1))}
}
function link(r){return '<a class="link" href="docs/'+r.doc+'.pdf#page='+r.page+'" target="_blank" rel="noopener">'+icon('file-text',17)+nameDoc(r.doc)+' · p. '+r.page+' · row '+r.row+'</a>'}
function evidence(r){
 return '<div class="evidence"><strong>'+escape(r.name)+'</strong><p>'+escape(r.maker.split(',')[0])+' &nbsp; · &nbsp; Exp '+escape(r.exp)+'</p><p>'+escape(r.reason)+'</p>'+link(r)+(r.doc.includes('spurious')?'<p>Purported spurious entry, subject to investigation. Refer to the PDF for the firm’s reply.</p>':'')+'</div>'
}
function result(){
 const o=$('#out');if(!o)return;
 if(!res){
 o.innerHTML='<div class="row"><span class="over">Local alert ledger</span>'+icon('shield-check',24)+'</div><h2>'+records.length+' batch records</h2><p>'+tr('Choose a sample or scan a training label with your camera. Photos stay on this device.','नमूना चुनें या बैच और एक्सपायरी की फोटो लें।','नमुना निवडा किंवा बॅच व मुदतीचा फोटो घ्या.')+'</p><div class="sep"></div>'+
 states.slice(0,3).map((s,i)=>'<div class="legend">'+badge(s)+'<span>'+tr(['Review the source','Recheck the print','Safety unknown'][i],['स्रोत जाँचें','दोबारा पढ़ें','सुरक्षा अज्ञात'][i],['नोंद तपासा','पुन्हा वाचा','सुरक्षितता अज्ञात'][i])+'</span></div>').join('')+
 '<div class="sep"></div><a class="tour" href="#stock">'+icon('history',22)+'<div><b>Try the shelf B2 replay</b><small>See what a new alert changes.</small></div>'+icon('chevron-right')+'</a>';return}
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
function period(){return 'Apr 2025 – '+String(version).slice(4)+'/'+String(version).slice(0,4)}
async function check(c){
 if(busy)return;
 busy=true;main.classList.add('busy');
 try{
  $('#out').innerHTML='<div class="load">Reading on device…</div>';
  const x=await scan(c,records);res=x;result();
  if(innerWidth<=760)$('#out')?.scrollIntoView({behavior:'smooth',block:'center'});
 }catch(e){notify('Photo unavailable. Try the printed batch manually.');console.warn(e);res=null;result()}
 finally{busy=false;main.classList.remove('busy')}
}
function replaceView(c,title){
 customView={c,title};
 const v=$('#view');if(!v)return;v.replaceChildren(c);$('#packtitle').textContent=title;$('#capturetype').textContent='On device';$('#rail').querySelectorAll('button').forEach(b=>{b.className='off';b.setAttribute('aria-pressed','false')});
 $('[data-do=scan]').innerHTML=title==='Typed code'?icon('keyboard')+'Edit text':icon('scan-text')+'Scan again';
}
async function openCamera(){
 show('<h2>Camera scan</h2><p>Centre the batch, expiry and maker. Avoid glare. Use training labels only.</p><div class="camera"><video playsinline autoplay muted></video></div><div class="options">'+btn('capture','Read label','scan-line','primary','disabled')+btn('upload','Open photo','image-up')+'</div>');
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
function entry(x={}){
 show('<h2>Check printed text</h2><p>Use ? for one unreadable character. Pack details help distinguish similar codes.</p><form id="edit"><label>Batch number<input name="code" required maxlength="35" autocapitalize="characters" placeholder="TLL-50?" value="'+escape(x.code)+'"></label><label>Product<input name="name" maxlength="100" value="'+escape(x.name)+'"></label><label>Manufacturer<input name="maker" maxlength="100" value="'+escape(x.maker)+'"></label><label>Expiry month<input name="exp" maxlength="7" placeholder="MM/YYYY" value="'+escape(x.exp)+'"></label><div class="options"><button class="primary">Check batch</button>'+btn('example','Try unclear digit','','soft','type="button"')+'</div></form>')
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
 }finally{main.classList.remove('busy');busy=false;el.innerHTML=icon('play')+tr('Run five scans','पाँच स्कैन','पाच स्कॅन')}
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
 '<div class="split ledger"><section class="panel"><label class="search">'+icon('search')+'<input id="find" aria-label="Search by batch, product or manufacturer" placeholder="Batch, product or manufacturer"></label><div id="matches"></div></section><section class="panel"><div class="over">Manufacturer groups</div><h2>Repeated entries</h2><p>Counts show batch records in this sample. Spurious reports with an unknown maker are excluded.</p><div id="groups"></div><div class="sep"></div><h3>Offline documents</h3><p>NSQ means Not of Standard Quality. Read the original entry for details.</p>'+
 Object.entries(source).map(([d,s])=>'<a class="doc" target="_blank" rel="noopener" href="docs/'+d+'.pdf">'+icon('file-text')+nameDoc(d)+'<small>'+s.rows+' rows</small></a>').join('')+'</section></div>'+safety();
 const groups={};for(const r of records.filter(x=>!x.doc.startsWith('spurious'))){
  const name=r.maker.split(',')[0].split(/ Pvt| Priv| Ltd| Limited| Unit | Plot |[0-9]/i)[0].trim();if(name.length<4)continue;
  const k=term(name);groups[k]??={name,count:0};groups[k].count++
 }
 const list=Object.values(groups).sort((a,b)=>b.count-a.count).filter(r=>r.count>1).slice(0,5);
 $('#groups').innerHTML=list.map(r=>'<button class="bar" data-do="group" data-group="'+escape(r.name)+'"><span>'+escape(r.name)+'</span><b>'+r.count+'</b><i style="width:'+(100*r.count/list[0].count)+'%"></i></button>').join('');
 $('#find').oninput=drawMatches;drawMatches()
}
function drawMatches(){
 const q=term($('#find').value);
 const matches=records.filter(r=>[r.code,r.name,r.maker].some(t=>term(t).includes(q))).reverse();
 $('#matches').innerHTML='<p>'+matches.length+' records · '+period()+'</p><div class="results">'+matches.map(r=>'<details><summary><b class="mono">'+escape(r.code)+'</b><small>'+escape(r.name)+'</small></summary>'+evidence(r)+'</details>').join('')+'</div>'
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
 const metric=(n,s)=>'<div class="metric"><strong>'+n+'</strong><span>'+s+'</span></div>';
 main.innerHTML=title('Evaluation &nbsp; / &nbsp; FH-2','Test bench',btn('five','Run five scans','play','outline'))+
 '<div class="metrics">'+metric(((1-acc.errors.length/acc.fields)*100).toFixed(1)+'%','April field accuracy')+metric(a.recall.toFixed(0)+'%','Recall at ≤1% false alerts')+metric(time(r.ms),'Median of five sample scans')+metric(time(r.total),'Ten scans · recorded run')+'</div>'+
 '<div class="split lab"><section class="panel"><div class="over">10 identical codes</div><h2>PDF versus scanner</h2><p>Use Find in the June report for each code. Return here and tap Listed or Absent. The timer stops after ten answers.</p><div id="comparison"></div></section>'+
 '<section class="panel"><div class="over">300 synthetic images</div><h2>How many did we miss?</h2><p><b>'+ (a.n-a.tp)+' of '+a.n+' listed packs missed</b> at '+a.fp+' false alerts in '+a.m+' negatives ('+a.fpr.toFixed(1)+'%). We selected a score threshold of '+a.threshold+' on this test set.</p>'+
 '<div class="sheet"><div><b>Print</b><b>Found</b><b>False alerts</b></div>'+Object.entries(r.byStyle).map(([s,v])=>'<div><span>'+({dot:'Dot matrix',clean:'Clean',blur:'Blur',glare:'Glare'})[s]+'</span><span>'+v.tp+' / '+v.n+'</span><span>'+v.fp+' / '+v.m+'</span></div>').join('')+'</div>'+
 '<div class="quiet"><strong>Repeat test · '+t.tp+'/100 listed</strong><p style="margin:5px 0 0">Fixed cutoff of 73. On 300 regenerated labels, '+t.fp+'/200 false alerts. Of '+(100-t.tp)+' missed alerts, '+t.listedRetry+' asked for a retry and '+t.listedAbsent+' returned not listed. The same template and source pool were used.</p></div>'+
 '<details><summary>Method and baseline</summary><p>Batch-only lookup at the same 1% ceiling found '+r.fuzzy.tp+' of 100 with '+r.fuzzy.fp+' false alerts. The app uses a separate cautious review rule. Counting both MATCH and NEAR MATCH gives '+r.app.tp+'/100 and '+r.app.fp+'/200 false alerts, with '+r.retries+' retries counted as non-alerts.</p><p>Fixed template, 100 listed and 200 mutated codes, Chromium '+escape(r.chromium)+'. Median across all 300 was '+time(r.allMedian)+'. No physical-phone accuracy claim.</p></details>'+
 '<details><summary>Held-out PDF and timing</summary><p>April central NSQ, '+(acc.fields-acc.errors.length)+' of '+acc.fields+' reference fields. Checked batch, manufacture month and expiry month for 60 rows. Model loading and pack positioning excluded from scan time.</p></details><a class="link" href="data/report.json" target="_blank">Open measured results</a></section></div>'+safety();
 drawComparison()
}
function drawComparison(){
 clearInterval(clock);
 const o=$('#comparison');if(!o)return;
 const completed=manual?.ms!=null;const count=manual?.answers?.length||0;
 o.innerHTML='<div class="times"><div><small>PDF lookup</small><strong id="tick">'+(completed?time(manual.ms):'—')+'</strong></div><div><small>Scan time</small><strong id="scanTime">'+time(run?.total??report.total)+'</strong></div></div>'+
 (manual&&!completed?'<div class="active"><small>Lookup '+(count+1)+' of 10 &nbsp; · &nbsp; Timer running</small><h2 class="mono">'+packs[count].code+'</h2><a href="docs/june.pdf" class="link" target="_blank" rel="noopener">Open June PDF</a><div class="options">'+btn('yes','Listed','check','primary')+btn('no','Absent','x')+btn('stop','Cancel','','simple')+'</div></div>':
 '<div class="options">'+btn('manual',completed?'Repeat PDF test':'Time PDF search','timer','primary')+btn('ten','Scan ten','scan-text')+'</div>')+
 (completed?'<p>PDF responses correct · '+manual.score+'/10. '+(manual.score===10?'Measured time ratio · '+(manual.ms/(run?.total??report.total)).toFixed(1)+'×.':'Review any incorrect responses before comparing.')+'</p>':'')+
 '<small id="timingnote">'+(run?'Local scan run':'Recorded browser run')+' · OCR and lookup only, excluding photo capture. PDF time includes finding and entering responses.</small>'+
 '<div id="progress"></div><details><summary>Why is the PDF time blank?</summary><p>The timer needs a person to complete ten lookups. An agent took 27.92 s to enter and check these ten codes one by one in the PDF. That includes tool delays and cannot establish human speed.</p></details><details><summary>See the ten test codes</summary><p class="mono">'+packs.map(p=>p.code).join(' · ')+'</p></details>';
 if(manual&&!completed)clock=setInterval(()=>{if($('#tick'))$('#tick').textContent=time(Date.now()-manual.start)},200)
}
async function runTen(){
 if(busy)return;busy=true;main.classList.add('busy');
 try{
  const results=[];await startOCR();
  for(const [i,p] of packs.entries()){
   if(tab!=='lab')return;
   $('#progress').textContent='Reading pack '+(i+1)+' of 10…';
   const x=await scan(await renderLabel(p,modes[i%5],i+1),records);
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
 main.innerHTML=title('Documentation','Sources & limits')+'<div class="split"><div class="panel"><h2>Before going offline</h2><p>Open in Safari or Chrome. Wait for Offline ready, then reload once and test with the network disabled. Camera access requires HTTPS or localhost. On iPhone, use Share → Add to Home Screen, then open the installed app online once.</p><p>'+icon('hard-drive')+' '+(cacheReady?'App and offline files cached.':'Offline cache is not confirmed.')+' &nbsp; '+(ocrReady?'OCR loaded.':'OCR loads on demand.')+'</p><h3>Privacy</h3><p>Use synthetic packs only. Camera pixels stay in memory on this device. Only explicitly saved stock, log entries, updates and test settings persist. Keep personal information out of all fields.</p><div class="options">'+btn('reset','Clear saved user data','trash-2')+'</div></div>'+
 '<div class="panel"><h2>Historical sample</h2><p>This educational prototype checks selected central NSQ and spurious bulletins from April to June 2025. It cannot establish safety, approval, authenticity, current recall status or suitability for use. Have a pharmacist verify the original source.</p><p>Three May rows without batch IDs were excluded. The demo signs the extracted records. These signatures do not represent CDSCO endorsement.</p><p>OCR reads Latin batch text best. English, Hindi and Marathi prompts use local audio. The QR reader accepts selected GS1 fields, not all packaging formats.</p>'+
 Object.entries(source).map(([k,v])=>'<a class="doc" href="'+escape(v.url)+'" target="_blank" rel="noopener">'+nameDoc(k)+'<small>CDSCO</small></a>').join('')+'</div></div>'
}
function route(){
 if(!records.length)return;
 clearInterval(clock);
 if(modal.open)modal.close();
 tab=location.hash.slice(1);if(!['stock','alerts','lab','about'].includes(tab))tab='check';
 nav();({check:scanPage,stock:stockPage,alerts:ledgerPage,lab:labPage,about})[tab]();window.scrollTo(0,0)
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
  case 'edit':entry(res.input);break;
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
  case 'confirmreset':for(const k of ['stock','log','manual','ten','deltas','lang'])localStorage.removeItem('be:'+k);location.reload();break;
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
 e.preventDefault();const f=e.target,d=Object.fromEntries(new FormData(f));
 if(f.id==='edit'){
  if(d.exp&&!expiry(d.exp)){notify('Enter a valid expiry as MM/YYYY.');return}
  if(!/^[A-Za-z0-9 .?\/-]+$/.test(d.code)||!/[0-9]/.test(d.code)){notify('Enter a batch with a number.');return}
  d.code=d.code.trim().toUpperCase();const t=performance.now(),decision=decide(d,records);res={input:d,...decision,method:'Typed',ms:performance.now()-t};
  const c=document.createElement('canvas');c.width=920;c.height=468;
  const ctx=c.getContext('2d');ctx.fillStyle='#fdfbf4';ctx.fillRect(0,0,920,468);ctx.fillStyle='#103f38';ctx.font='500 28px Mono';ctx.fillText('ENTERED BY HAND',55,95);ctx.font='500 72px Mono';ctx.fillText(d.code,54,248,805);ctx.font='500 32px Mono';ctx.fillText([d.name,d.maker,d.exp].filter(Boolean).join('  /  '),55,369,805);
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
$('#photo').onchange=async e=>{
 const file=e.target.files[0];if(!file)return;
 const url=URL.createObjectURL(file);
 try{
 const im=new Image();im.src=url;await im.decode();const c=frame(im,im.naturalWidth,im.naturalHeight);if(!$('#view'))return;replaceView(c,'Photo');await check(c)
 }catch{notify('Choose a readable PNG or JPEG.')}finally{URL.revokeObjectURL(url);e.target.value=''}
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
 records=newRows;route();startOCR().then(()=>{ocrReady=true}).catch(()=>notify('Scanner unavailable. Use manual entry.'))
 }catch(e){
 console.error(e);main.innerHTML='<div class="panel"><h2>Could not verify local files</h2><p>Open the original app over HTTPS or localhost. Reload online before checking any code.</p><a class="link" href="docs/june.pdf">View the June central report</a></div>'
 }
}
boot();
