// Timed physical-camera protocol. The answer key is only used to grade finished attempts.
import {norm,median,alerted} from './engine.js';
import {scan,startOCR} from './read.js';
import {packs} from './demo.js';

export function sliceFrame(w,h){
 const ratio=920/468;
 const width=Math.min(w,h*ratio),height=width/ratio;
 return [(w-width)/2,(h-height)/2,width,height]
}
export function cameraSummary(attempts,count,rows,offline){
 if(![5,10].includes(count)||attempts.at(-1)?.position!==count)throw Error('Unfinished trial');
 const latest=new Map();
 let position=0,last=0;
 for(const a of attempts){
  if(a.position!==position+1&&(!position||a.position!==position))throw Error('Missing pack');
  if(!Number.isFinite(a.atMs)||a.atMs<last||a.elapsedMs<0||a.elapsedMs>a.atMs)throw Error('Invalid sample time');
  position=a.position;last=a.atMs;
  latest.set(position,a)
 }
 const verdicts=[...latest.values()];
 // A matching alert class can be a coincidence when the code was misread.
 const scores=verdicts.map(a=>{
  const code=norm(packs[a.position-1].code);
  const exact=norm(a.code)===code;
  const decision=a.status!=='RETRY'&&alerted(a.status)===rows.some(x=>norm(x.code)===code);
  return {exact,decision}
 });
 const exactCodes=scores.filter(x=>x.exact).length;
 const correctDecisions=scores.filter(x=>x.decision).length;
 const correct=scores.filter(x=>x.exact&&x.decision).length;
 return {count,offline,ledgerRecords:rows.length,correct,exactCodes,correctDecisions,attempts,verdicts,totalMs:last,
  medianMs:median(verdicts.map(a=>a.elapsedMs)),retries:attempts.length-count,
  clock:'From revealing the viewfinder through the last verdict, including repositioning and retakes. Individual times start at capture.',
  scope:count===5?'Full local ledger':'June 2025 central NSQ PDF',input:'getUserMedia, synthetic labels',finished:new Date().toISOString()}
}
export function cameraTrial({main,count,rows,save,badge,time,escape,download,listen,advice}){
 let alive=true,stream,position=1,pending=false,started=null,offline=false,ticker,last,finished,attempts=[];
 const stop=()=>{clearInterval(ticker);stream?.getTracks().forEach(t=>t.stop());stream=null};
 const el=id=>main.querySelector('#'+id);
 const now=()=>Math.round(performance.now()-started);
 function network(){if(navigator.onLine)offline=false}
 function abort(message){
  stop();started=null;pending=false;
  if(alive)main.innerHTML='<section class="panel trial"><h2>Camera paused</h2><p>'+message+'</p><p>Incomplete times are discarded. No photo was saved.</p><a class="btn primary" href="#lab">Back to Tests</a></section>'
 }
 function background(){if(alive&&!finished&&document.hidden)abort('The page left the foreground. Please restart the run.')}
 function release(){
  alive=false;stop();window.removeEventListener('online',network);
  document.removeEventListener('visibilitychange',background);
  window.removeEventListener('pagehide',background)
 }
 document.addEventListener('visibilitychange',background);
 window.addEventListener('online',network);
 window.addEventListener('pagehide',background);
 const subtitle=count===5?'Full local ledger':'June 2025 central NSQ PDF only';
 const instructions=count===5?'Close and reopen the app in airplane mode with Wi-Fi off. Keep the offline indicator visible as you record.':'Use the same ten codes in PDF order. The clock includes moving between labels and all retakes.';
 main.innerHTML='<section class="panel trial"><div class="row"><span class="over">Camera trial &nbsp; / &nbsp; '+count+' labels</span><a href="#lab" class="link">Exit</a></div>'+
  '<div id="intro"><h2>Scan '+count+' printed labels</h2><p>'+instructions+'</p><p>Read the sheet from left to right, one row at a time. Use the training sheet only. Compare the code with its print. Retake stays on this label. Next advances the counter.</p><a class="link" href="labels.html" target="_blank">Open training labels</a><p>Allow camera access, then tap Start. Aim after the preview appears. Each time runs from capture to verdict.</p><button class="primary" id="permit">Enable camera</button></div>'+
  '<div hidden id="running"><div class="row"><b id="step">Ready</b><span class="mono" id="elapsed">0.00 s</span></div>'+
  '<div class="lens"><video playsinline muted autoplay></video><div id="mask">Tap Start, then aim at label 1</div></div>'+
  '<div id="status" aria-live="polite"></div><div class="options" id="trialButtons"><button id="snap" class="primary">Start &amp; aim</button><button id="nextPack" hidden class="outline">Next label</button></div></div>'+
  '<div id="review"></div><small>Training only · '+subtitle+' · Photos stay in memory.</small></section>';
 const v=main.querySelector('video');
 el('permit').onclick=async e=>{
  e.target.disabled=true;e.target.textContent='Preparing reader…';
  try{
   const media=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}}});
   if(!alive||!v.isConnected){media.getTracks().forEach(t=>t.stop());return}
   stream=media;v.srcObject=stream;el('intro').hidden=true;el('running').hidden=false;
   const button=el('snap');button.disabled=true;el('mask').textContent='Preparing camera and offline reader…';
   await Promise.all([v.play(),startOCR()]);
   if(!alive||!v.isConnected)return;
   el('mask').textContent='Tap Start, then aim at label 1';button.disabled=false;
  }catch{if(alive)abort('Allow camera access in Safari or Chrome. Load the app online once and wait for Offline ready.')}
 };
 function aim(){
  el('step').textContent='Pack '+position+' of '+count;
  el('snap').textContent='Read label '+position;
  el('nextPack').hidden=true;
  el('status').textContent='Centre label '+String(position).padStart(2,'0')+'. Keep its number outside the frame.';
 }
 function resultRow(a){
  return '<div class="attempt"><span class="mono">'+a.position+' · '+escape(a.code||'—')+'</span>'+badge(a.status)+'<span class="mono">'+time(a.elapsedMs)+'</span></div>'
 }
 function conclude(){
  finished=cameraSummary(attempts,count,rows,offline);
  stop();v.srcObject=null;
  save('camera'+count,finished);
  el('running').hidden=true;
  const r=finished;
  el('review').innerHTML='<h2>'+count+' camera scans</h2><p class="trialMeta">'+(offline?'Offline throughout':'Online during run')+' · '+r.correct+'/'+count+' correct · '+r.retries+(r.retries===1?' retake':' retakes')+'</p>'+
   '<div class="times"><div><small>First aim to last verdict</small><strong>'+time(r.totalMs)+'</strong></div><div><small>Median after capture</small><strong>'+time(r.medianMs)+'</strong></div></div>'+
   '<p class="trialMeta">'+r.correctDecisions+'/'+count+' alert decisions agree · '+r.exactCodes+'/'+count+' exact codes. Both must match to score a point.</p>'+
   r.verdicts.map(a=>resultRow(a)+(norm(a.code)===norm(packs[a.position-1].code)?'':'<small>Check label '+a.position+'. Expected '+escape(packs[a.position-1].code)+'. The alert alone cannot verify the code.</small>')).join('')+
   '<p class="trialMeta">Times beside each code start at capture. NOT LISTED leaves safety unknown. Check the source with a pharmacist.</p>'+
   (r.retries?'<details><summary>All attempts including retakes</summary>'+r.attempts.map(resultRow).join('')+'</details>':'')+
   '<div class="options"><button class="primary" id="receipt">Save results</button><a class="btn soft" href="#lab">Tests</a></div>';
  el('receipt').onclick=()=>download('BatchEcho-camera-'+count+'.json',JSON.stringify(r,null,2),'application/json');
  window.scrollTo(0,0)
 }
 el('nextPack').onclick=()=>{
  if(!last||pending)return;
  if(position===count){conclude();return}
  last=null;position++;el('snap').className='primary';aim()
 };
 el('snap').onclick=async()=>{
  if(pending||!stream||!v.videoWidth||!v.videoHeight)return;
  if(started===null){
   offline=!navigator.onLine;started=performance.now();el('mask').hidden=true;aim();
   ticker=setInterval(()=>{if(el('elapsed'))el('elapsed').textContent=time(now())},100);
   return
  }
  if(last&&position===count){
   ticker=setInterval(()=>{if(el('elapsed'))el('elapsed').textContent=time(now())},100);
   el('step').textContent='Pack '+position+' of '+count
  }
  if(!stream.getVideoTracks()[0]?.enabled||stream.getVideoTracks()[0].readyState==='ended'){abort('Camera stream ended.');return}
  pending=true;el('snap').disabled=true;el('nextPack').hidden=true;
  el('snap').textContent='Reading…';el('status').textContent='Checking the captured frame on this device…';
  const capture=now();
  try{
   const c=document.createElement('canvas'),src=sliceFrame(v.videoWidth,v.videoHeight);
   c.width=Math.min(1700,Math.round(src[2]));c.height=Math.round(c.width*468/920);
   c.getContext('2d').drawImage(v,...src,0,0,c.width,c.height);
   const x=await scan(c,rows);
   if(!alive||!v.isConnected)return;
   network();
   const atMs=now();
   last={position,status:x.status,code:x.input.code||'',elapsedMs:atMs-capture,atMs};
   attempts.push(last);
   el('status').innerHTML=resultRow(last)+'<small>'+escape(advice(last.status))+'</small><button id="hear" class="link simple">Listen</button>';
   el('hear').onclick=()=>listen(last.status);
   const retry=last.status==='RETRY';
   el('snap').textContent='Retake '+position;el('snap').className=retry?'primary':'outline';
   el('nextPack').hidden=false;el('nextPack').className=retry?'outline':'primary';
   el('nextPack').textContent=position===count?'Show results':'Next label '+(position+1);
   if(position===count){clearInterval(ticker);el('elapsed').textContent=time(atMs);el('step').textContent='Final verdict'}
  }catch{if(alive&&v.isConnected)abort('Camera read failed. Check access and reload the offline files.')}
  finally{pending=false;if(alive&&el('snap'))el('snap').disabled=false}
 };
 return release
}
