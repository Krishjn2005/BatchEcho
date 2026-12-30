// Offline line recognition. This module has no access to the alert list.
// The operator traces the printed characters in reading order, even on a
// rotated strip. A suggested code always needs a separate confirmation.
export function lineGeometry(a,b,percent=36){
 const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
 if(!Number.isFinite(length)||length<18||!Number.isFinite(percent)||percent<8||percent>65)return null;
 return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,angle:Math.atan2(dy,dx),width:length,height:length*percent/100}
}
function canvas(w,h){
 const c=document.createElement('canvas');c.width=Math.round(w);c.height=Math.round(h);return c
}
export function isolate(source,box){
 const scale=Math.min(6,88/box.height,1100/box.width);
 const c=canvas(box.width*scale,box.height*scale);
 const g=c.getContext('2d');
 g.fillStyle='white';g.fillRect(0,0,c.width,c.height);
 g.translate(c.width/2,c.height/2);g.scale(scale,scale);g.rotate(-box.angle);
 g.drawImage(source,-box.x,-box.y);
 return c
}
// Percentiles reduce the effect of a few dark dents or bright specular spots.
// A separate blue ink pass suppresses silver foil and red preprinted text.
function variants(c){
 const w=c.width,h=c.height,n=w*h,d=c.getContext('2d').getImageData(0,0,w,h).data;
 const mono=new Uint8Array(n),blue=new Uint8Array(n);
 let blueCount=0;
 for(let i=0;i<n;i++){
  const r=d[4*i],g=d[4*i+1],b=d[4*i+2];
  mono[i]=Math.round(.299*r+.587*g+.114*b);
  const ink=Math.max(0,b-.58*g-.42*r);
  if(ink>31)blueCount++;
  blue[i]=255-Math.min(255,Math.round(ink*2.7))
 }
 function enhance(p,slope){
  const hist=new Uint32Array(256);
  for(const v of p)hist[v]++;
  function percentile(k){let t=0;for(let v=0;v<=255;v++)if((t+=hist[v])>=n*k)return v}
  const lo=percentile(.045),hi=percentile(.85);
  if(hi-lo<22)return null;
  const out=canvas(w+32,h+32),g=out.getContext('2d'),buf=g.createImageData(w,h);
  g.fillStyle='#fff';g.fillRect(0,0,out.width,out.height);
  for(let i=0;i<n;i++){
   const v=127.5+255*slope*((p[i]-lo)/(hi-lo)-.48);
   buf.data[4*i]=buf.data[4*i+1]=buf.data[4*i+2]=v;buf.data[4*i+3]=255
  }
  g.putImageData(buf,16,16);
  return out
 }
 const chromatic=blueCount>.045*n&&blueCount<.62*n;
 if(chromatic)return [enhance(blue,1.15),enhance(blue,1.75),enhance(blue,2.35)].filter(Boolean);
 const primary=mono;
 return [enhance(primary,1.15),enhance(primary,2.8),enhance(mono,1.6)].filter(Boolean)
}
export function candidate(line){
 let text=line.trim().toUpperCase().replace(/[–—]/g,'-');
 text=text.replace(/^(?:BATCH(?:[ .]*(?:NO|N0|NUMBER))?|B[ .]*(?:NO|N0)|LOT(?:[ .]*NO)?)[ .:#-]+/,'');
 if(!/^[A-Z0-9]+(?:[-/][A-Z0-9]+)*$/.test(text)||text.length>26||text.replace(/[-/]/g,'').length<5||!/\d.*\d/.test(text))return '';
 if(/^(?:EXP|MFG|MFD|MKT|MRP|LIC|GTIN|SN|PIN|REG|PRICE|DATE|RS|HSN|GST|CIN|SERIAL|JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)/.test(text))return '';
 if(/^\d{1,4}[-/]\d{1,4}(?:[-/]\d{1,4})?$|^\d+(?:MG|ML|MCG|GM|IU)$|^\d{8,14}$/.test(text))return '';
 return text
}
export function consensus(reads){
 const valid=reads.map(r=>({...r,code:candidate(r.text)})).filter(r=>r.code&&r.confidence>=30);
 if(new Set(valid.map(r=>r.code)).size!==1||valid.length<2||!valid.some(r=>r.confidence>=65))return '';
 return valid[0].code
}
export async function readSelection(crop,worker,alternate){
 const reads=[];
 for(const [i,image] of variants(crop).entries()){
  const {data}=await worker.recognize(image,{tessedit_pageseg_mode:i===1?'8':'7',tessedit_char_whitelist:'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-/. '},{text:true});
  reads.push({text:data.text.trim(),confidence:data.confidence});
 }
 if(alternate&&!consensus(reads)){
  const image=variants(alternate)[0];
  if(image){
   const {data}=await worker.recognize(image,{tessedit_pageseg_mode:'7',tessedit_char_whitelist:'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-/. '},{text:true});
   reads.push({text:data.text.trim(),confidence:data.confidence})
  }
 }
 return {code:consensus(reads),reads}
}

// Two taps define both the baseline and reading direction. The width control
// adjusts the height of the sampled band without changing either endpoint.
export function focusBatch({source,show,tr,startOCR,accept,type}){
 show('<section id="focusBox"><h2>'+tr('Focus on the batch','बैच पर फ़ोकस करें','बॅचवर लक्ष केंद्रित करा')+'</h2><p id="focusHelp" aria-live="polite"></p>'+
 '<div class="focusStage"><canvas id="focusImage" aria-label="Select start and end of batch number"></canvas></div>'+
 '<div class="focusBar"><button id="focusClear">'+tr('Reset','फिर से','पुन्हा')+'</button><button id="focusZoom">'+tr('Zoom in','बड़ा करें','मोठे करा')+'</button><button id="focusManual">'+tr('Type batch','नंबर लिखें','क्रमांक लिहा')+'</button></div>'+
 '<div id="focusTools" hidden><label>'+tr('Line height','लाइन की ऊँचाई','ओळीची उंची')+'<input type="range" id="band" min="12" max="60" value="36"></label><div id="focusPreview"></div>'+
 '<button id="focusRead" class="primary">'+tr('Read this line','यह लाइन पढ़ें','ही ओळ वाचा')+'</button></div></section>');
 const panel=document.querySelector('#focusBox'),q=s=>panel.querySelector(s),im=q('#focusImage'),stage=q('.focusStage');
 const ink=inkLayer(source);
 const g=im.getContext('2d'),band=q('#band'),read=q('#focusRead'),help=q('#focusHelp');
 let points=[],crop,version=0;
 if(ink){
  const find=document.createElement('button');find.className='primary';find.id='findInk';
  const title=tr('Find blue or violet print','नीली या बैंगनी स्याही खोजें','निळी किंवा जांभळी शाई शोधा');
  find.textContent=title;stage.before(find);
  find.onclick=async()=>{
   const ticket=++version;
   find.disabled=true;find.textContent=tr('Checking the stamp…','जाँच जारी है…','तपासत आहे…');
   let result;
   try{result=await readStamp(ink,await startOCR())}catch{/* Preserve the two-tap fallback. */}
   find.disabled=false;find.textContent=title;
   if(ticket!==version||!panel.isConnected)return;
   if(result){accept(result);return}
   help.textContent=tr('No clear batch line. Tap just before and after the code to isolate it.','बैच नंबर की शुरुआत और अंत पर टैप करें।','बॅच क्रमांकाच्या सुरुवातीला आणि शेवटी टॅप करा.')
  }
 }
 im.width=source.width;im.height=source.height;
 function draw(){
  if(q('#findInk'))q('#findInk').hidden=!!points.length;
  version++;crop=null;read.disabled=false;read.textContent=tr("Read this line","यह लाइन पढ़ें","ही ओळ वाचा");
  g.drawImage(source,0,0);
  const scale=im.width/im.getBoundingClientRect().width;
  for(const p of points){
   g.beginPath();g.arc(p.x,p.y,5*scale,0,Math.PI*2);
   g.fillStyle='#ffcf77';g.fill();g.strokeStyle='#103f38';g.lineWidth=1.8*scale;g.stroke()
  }
  const box=points.length===2&&lineGeometry(...points,Number(band.value));
  q('#focusTools').hidden=!box;
  if(box){
   crop=isolate(source,box);q('#focusPreview').replaceChildren(crop);
   g.save();g.translate(box.x,box.y);g.rotate(box.angle);
   for(const [color,size] of [['#103f38',3],['#ffcf77',1.5]]){
    g.lineWidth=size*scale;g.strokeStyle=color;
    g.strokeRect(-box.width/2,-box.height/2,box.width,box.height)
   }
   g.restore();
   help.textContent=tr('Check the enlarged line below. Include only the code, without B.No. or dates.','नीचे सिर्फ़ बैच नंबर रखें। तारीख और B.No. हटाएँ।','खाली फक्त बॅच क्रमांक ठेवा. तारीख आणि B.No. वगळा.')
  }else{
   if(points.length===2){points=[];draw();return}
   help.textContent=points.length?tr('Now tap just after the last character.','अब आखिरी अंक के ठीक बाद टैप करें।','आता शेवटच्या अक्षरानंतर टॅप करा.'):tr('Zoom in. Tap just before the first character of the batch code, then just after the last. Sideways works too.','बड़ा करें। बैच नंबर के पहले और आखिरी अक्षर के ठीक बाहर क्रम से टैप करें।','मोठे करा. बॅच क्रमांकाच्या सुरुवातीला आणि शेवटी क्रमाने टॅप करा.')
  }
 }
 im.onclick=e=>{
  const r=im.getBoundingClientRect();
  if(points.length===2)points=[];
  points.push({x:(e.clientX-r.left)*im.width/r.width,y:(e.clientY-r.top)*im.height/r.height});
  draw();
  if(crop)read.scrollIntoView({block:'nearest'})
 };
 q('#focusClear').onclick=()=>{points=[];draw()};
 q('#focusManual').onclick=type;
 q('#focusZoom').onclick=e=>{
  const zoom=stage.classList.toggle('enlarged');
  e.currentTarget.textContent=zoom?tr('Zoom out','छोटा करें','लहान करा'):tr('Zoom in','बड़ा करें','मोठे करा');
  stage.scrollLeft=(stage.scrollWidth-stage.clientWidth)/2;stage.scrollTop=(stage.scrollHeight-stage.clientHeight)/2;
  draw()
 };
 band.oninput=draw;
 read.onclick=async()=>{
  if(!crop||read.disabled)return;
  const ticket=version;
  read.disabled=true;read.textContent=tr('Reading on device…','पढ़ रहे हैं…','वाचत आहे…');
  let code='';
  try{const box=lineGeometry(...points,Number(band.value));
   const alt=isolate(source,{...box,height:box.height*.83});
   ({code}=await readSelection(crop,await startOCR(),alt))}catch{ /* retain magnified manual fallback */ }
  if(!panel.isConnected||ticket!==version)return;
  accept({code,crop})
 };
 draw()
}

// Find overprinted blue or violet ink across a full photo. Suppress red
// branding and silver foil, then choose an axis by its line projections.
export function inkLayer(source){
 const w=source.width,h=source.height,ctx=source.getContext('2d');
 const p=ctx.getImageData(0,0,w,h),a=p.data,x=new Uint32Array(w),y=new Uint32Array(h);
 let total=0;
 for(let i=0,j=0;i<w*h;i++,j+=4){
  const ink=Math.min(a[j+2]-a[j+1],a[j+2]-a[j]+8);
  if(ink>=32){total++;x[i%w]++;y[Math.floor(i/w)]++}
  a[j]=a[j+1]=a[j+2]=255-(ink-14)*7.7;a[j+3]=255
 }
 if(total<Math.max(65,w*h*.00055)||total>w*h*.14)return;
 const energy=arr=>arr.reduce((n,t)=>n+t*t,0)*arr.length/total/total;
 if(Math.max(energy(x),energy(y))<1.9)return;
 const ink=canvas(w,h);ink.getContext('2d').putImageData(p,0,0);
 const vertical=energy(x)>1.35*energy(y);
 const zoom=Math.min(2.25,1380/Math.max(w,h));
 const out=canvas((vertical?h:w)*zoom,(vertical?w:h)*zoom),g=out.getContext('2d');
 if(vertical){g.translate(0,out.height);g.rotate(-Math.PI/2)}
 g.drawImage(ink,0,0,w*zoom,h*zoom);
 return out
}

function stampRows(ink){
 const w=ink.width,h=ink.height,d=ink.getContext('2d').getImageData(0,0,w,h).data;
 const counts=new Uint32Array(h),rows=[];
 for(let i=0;i<w*h;i++)if(d[i*4]<130)counts[Math.floor(i/w)]++;
 const nonblank=y=>counts[y]>=Math.max(7,w*.016);
 for(let y=0;y<h;y++){
  if(!nonblank(y))continue;
  const start=y;
  while(y+1<h&&(nonblank(y+1)||nonblank(y+2)))y++;
  const height=y-start+1;
  if(height<7||height>h*.17)continue;
  let left=w,right=0,area=0;
  for(let u=0;u<w;u++){
   let hits=0;
   for(let v=start;v<=y;v++)if(d[(v*w+u)*4]<130)hits++;
   if(hits<height*.14)continue;
   left=Math.min(left,u);right=u;area+=hits
  }
  const width=right-left+1;
  if(width<5*height||width>48*height||area>.8*width*height||area<.07*width*height)continue;
  rows.push({start,left,right,height,width})
 }
 return rows
}
function lineCanvas(ink,r,inverted,thick){
 const factor=thick?46/r.height:33/r.height;
 const c=canvas(r.width*factor+32,r.height*factor+28),g=c.getContext('2d');
 g.fillStyle='white';g.fillRect(0,0,c.width,c.height);
 if(inverted){g.translate(c.width,c.height);g.rotate(Math.PI)}
 g.drawImage(ink,r.left-3,r.start-2,r.width+6,r.height+4,16-3*factor,14-2*factor,(r.width+6)*factor,(r.height+4)*factor);
 return c
}
// A damaged prefix may locate a line but cannot by itself produce a
// suggestion. Require identical code text at two scales, with at least
// one high-confidence code word. Never convert it directly into a lookup.
export function stampedCode(line){
 const parts=line.toUpperCase().match(/^\s*(?:B[. ]*N[O0A]?|BATCH(?:[. ]*NO)?|LOT(?:[. ]*NO)?)[:.# -]+([A-Z0-9/-]{5,26})(?=[\s,:]|$)/);
 if(!parts||/(?:MFG|MFD|EXP|MRP|MFR)/.test(parts[1])||/^\d+$/.test(parts[1]))return '';
 return candidate(parts[1])
}
export async function readStamp(ink,worker){
 const rows=stampRows(ink);
 if(!rows.length)return null;
 const options=[],codes=new Set();
 for(const flip of [false,true]){
  const list=flip?[...rows].reverse():rows;
  for(const row of list.slice(0,2)){
   // Isolate the word next to a batch label. Do not turn a price,
   // product code or an unlabelled string into a batch.
   const crop=lineCanvas(ink,row,flip,false);
   const recognize=async c=>(await worker.recognize(c,{tessedit_pageseg_mode:'7'},{text:true,blocks:true})).data;
   const first=await recognize(crop),code=stampedCode(first.text);
   if(!code)continue;
   codes.add(code);
   const second=await recognize(lineCanvas(ink,row,flip,true));
   const other=stampedCode(second.text);
   if(other)codes.add(other);
   const words=second.blocks?.flatMap(b=>b.paragraphs.flatMap(p=>p.lines.flatMap(l=>l.words)))||[];
   if(words.some(w=>w.text.toUpperCase()===code&&w.confidence>=65)||other===code&&second.confidence>=65){
    options.push({code,crop})
   }
  }
 }
 return codes.size===1&&options.length?options[0]:null
}
