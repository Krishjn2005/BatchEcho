import {inkLayer,readStamp} from './focus.js';
import {combinePack,packText} from './pack.js';
import {positions,readRows,lotColumns,readableTitle} from './layout.js';
import {readMatrix} from './matrix.js';
import {parseLabel,parseGS1,decide,norm,distance} from './engine.js';
let ready;
export function startOCR(){
 if(!ready) ready=(async()=>{
  const root=new URL('./ocr/',import.meta.url).href;
  const w=await Tesseract.createWorker('eng',1,{workerPath:root+'worker.min.js',corePath:root+'core.wasm.js',langPath:root.slice(0,-1),workerBlobURL:false,gzip:false,cacheMethod:'none'});
  await w.setParameters({tessedit_pageseg_mode:'6',user_defined_dpi:'220'});
  return w
 })().catch(e=>{ready=null;throw e});
 return ready
}
export async function scan(source,records,qr=true,pixelsOnly=false){
 const t=performance.now(), c=document.createElement('canvas'),ctx=c.getContext('2d',{willReadFrequently:true});
 const scale=Math.min(1,850/Math.max(source.width,source.height));
 c.width=source.width*scale;c.height=source.height*scale;
 ctx.imageSmoothingQuality="high";ctx.drawImage(source,0,0,c.width,c.height);
 let input,method='OCR',raw='',confidence=null;
 if(qr){
  let small=document.createElement('canvas'),p=small.getContext('2d',{willReadFrequently:true});
  const ratio=Math.min(1,400/c.width);small.width=c.width*ratio;small.height=c.height*ratio;p.drawImage(c,0,0,small.width,small.height);
  const q=jsQR(p.getImageData(0,0,small.width,small.height).data,small.width,small.height,{inversionAttempts:'dontInvert'});
  if(q)input=parseGS1(q.data);
 }
 if(input){method='GS1 QR'}else{
  // Reduce narrow gaps in dot printing and compensate for uneven illumination.
  const w=c.width,h=c.height,p=ctx.getImageData(0,0,w,h),d=p.data;
  const y=new Float32Array(w*h);
  for(let i=0;i<y.length;i++)y[i]=.299*d[4*i]+.587*d[4*i+1]+.114*d[4*i+2];
  for(let j=1;j<h-1;j++)for(let x=1;x<w-1;x++){
   const i=j*w+x;
   const av=(2*(y[i-w]+y[i+w]+y[i-1]+y[i+1])+4*y[i]+y[i-1-w]+y[i-1+w]+y[i+1-w]+y[i+1+w])/16;
   const bg=Math.max(205,y[i+Math.min(17,w-x-1)],y[i-Math.min(17,x)],y[i-Math.min(j,17)*w],y[i+Math.min(17,h-j-1)*w]);
   const v=Math.min(av,(av-bg+66)*5);
   d[i*4]=d[i*4+1]=d[i*4+2]=v;
  }
  ctx.putImageData(p,0,0);
  const worker=await startOCR();
  const {data}=await worker.recognize(c,{}, {text:true,blocks:true});
  raw=data.text;confidence=data.confidence;
  if(pixelsOnly)return {text:raw,confidence};
  input=parseLabel(raw);
  if(confidence<63||!input.code)input.uncertain=true;
  // One optional independent crop. Keep both readings if the ink is ambiguous.
  const first=decide(input,records);
  if(!first.hits.length||first.hits[0].d!==0){
   const line=data.blocks?.flatMap(b=>b.paragraphs.flatMap(p=>p.lines)).find(l=>/BATCH|LOT|B[ .]?NO/i.test(l.text));
   if(line){
    const {x0,x1,y0,y1}=line.bbox, pad=13;
    const strip=document.createElement('canvas');
    strip.width=Math.max(40,Math.round((x1-x0+pad*3)*1.35));strip.height=Math.max(35,Math.round((y1-y0+pad*2)*1.35));
    const sc=strip.getContext('2d');
    sc.fillStyle='white';sc.fillRect(0,0,strip.width,strip.height);
    sc.drawImage(source,(x0-pad)/scale,(y0-pad)/scale,(x1-x0+pad*3)/scale,(y1-y0+pad*2)/scale,0,0,strip.width,strip.height);
    const crop=await worker.recognize(strip,{tessedit_pageseg_mode:'7',tessedit_char_whitelist:' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/-.'});
    const other=parseLabel(crop.data.text).code;
    raw+='\nSecond read: '+crop.data.text.trim();
    if(other&&norm(other)!==norm(input.code)){
     const alt=decide({...input,code:other},records);
     if(alt.hits[0]?.d===0&&(!input.code||distance(norm(other),norm(input.code))<=2)){
      input.first=input.code;input.code=other;input.uncertain=true
     }else if(!input.code){input.code=other;input.uncertain=true}
     else if(!first.hits.length&&alt.hits.length){input.uncertain=true}
    }
   }
  }
 }
 input.photo=method==='OCR';
 if(input.photo&&norm(input.code).length<4)input.uncertain=true;
 const result=decide(input,records);
 return {...result,input,method,raw,confidence,ms:Math.round(performance.now()-t)}
}



export function turnLeft(source){
 const c=document.createElement('canvas');
 c.width=source.height;c.height=source.width;
 const ctx=c.getContext('2d');
 ctx.translate(0,c.height);ctx.rotate(-Math.PI/2);ctx.drawImage(source,0,0);
 return c
}

// Read only the pixels of the suspected lot. No alert data is passed to OCR.
async function confirmLine(source,l,worker){
 const pad=l.h*.18,zoom=44/l.h,c=document.createElement('canvas');
 const width=l.x1-l.x0+2*pad,height=l.h+pad;
 c.width=width*zoom+24;c.height=height*zoom+24;
 const g=c.getContext('2d');
 g.fillStyle='white';g.fillRect(0,0,c.width,c.height);
 g.drawImage(source,l.x0-pad,l.y0-pad/2,width,height,12,12,c.width-24,c.height-24);
 const {data}=await worker.recognize(c,{tessedit_pageseg_mode:'7',tessedit_char_whitelist:'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/-.'},{text:true});
 return {text:data.text.trim(),confidence:data.confidence}
}
async function sparse(canvas,worker){
 const {data}=await worker.recognize(canvas,{tessedit_pageseg_mode:'11'},{text:true,blocks:true});
 const lines=positions(data.blocks);
 return {text:data.text,confidence:data.confidence,lines,rows:readRows(lines),canvas}
}

export async function readPack(source,records){
 const t=performance.now(),reads=[],layout={fields:[]};
 const matrices=readMatrix(source).catch(e=>{console.warn('Matrix reader unavailable',e);return []});
 let symbols=await matrices;
 // Always prefer a barcode. For a plausible colour stamp, try short
 // bounded line reads before a full frame of reflective texture.
 if(!symbols.length){
  try{
   const ink=inkLayer(source);
   const stamp=ink&&await readStamp(ink,await startOCR());
   if(stamp){
    const review=combinePack([],records,[]);
    // A stamp by itself cannot trigger a negative verdict or an alert.
    review.input.code=stamp.code;
    return {...review,reason:'stamp',method:'Ink',stamp,ms:Math.round(performance.now()-t)}
   }
  }catch(e){console.warn('Ink pass unavailable',e)}
 }
 try{
  const first=await scan(source,[],false,true);
  reads.push(first);
 }catch(e){console.warn('Initial read unavailable',e)}
 try{
  const worker=await startOCR();
  let detail=await sparse(source,worker);
  const hasCode=r=>packText(r.text).code||r.rows?.some(f=>f.code);
  // Try a sideways label when there is no upright batch or column.
  if(!symbols.length&&!hasCode(detail)&&!reads.some(hasCode)&&source.height>source.width&&!lotColumns(detail.lines).length){
   const side=await sparse(turnLeft(source),worker);
   if(hasCode(side)||lotColumns(side.lines).length)detail=side
  }
  reads.unshift({text:detail.text,confidence:detail.confidence});
  layout.title=readableTitle(detail.lines);
  layout.fields=detail.rows;
  // Only recover an unlabelled column if there is no explicit lot. Two
  // candidates or a different read of the crop cannot resolve a pack.
  if(!symbols.length&&!reads.some(hasCode)&&!layout.fields.some(v=>v.code)){
   const groups=lotColumns(detail.lines);
   if(groups.length>1)layout.conflict=true;
   if(groups.length===1){
    const {line,code,made,exp}=groups[0];
    const crop=await confirmLine(detail.canvas,line,worker);
    if(norm(crop.text)===norm(code)&&crop.confidence>=63){
     layout.fields.push({code,made,exp,confidence:Math.min(line.confidence,crop.confidence)});
     layout.inferred=true
    }
   }
  }
 }catch(e){console.warn('Detailed read unavailable',e)}
 const pack=combinePack(reads,records,symbols,layout);
 if(!reads.length&&!symbols.length)pack.reason='unavailable';
 return {...pack,ms:Math.round(performance.now()-t)}
}
