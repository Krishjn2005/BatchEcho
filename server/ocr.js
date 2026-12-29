// Detect text with PP-OCRv4 and transcribe independent lines. No catalogue or
// alert record is used to generate, complete or autocorrect a label.
import * as ort from 'onnxruntime-web/wasm';
import sharp from 'sharp';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
ort.env.wasm.numThreads=1;
const models=join(process.cwd(),'node_modules/@gutenye/ocr-models/assets');
let ready;
async function load(){
 const file=n=>readFileSync(join(models,n));
 const keys=['',...file('ppocr_keys_v1.txt').toString('utf8').trimEnd().split(/\r?\n/),' '];
 const create=n=>ort.InferenceSession.create(file('ch_PP-OCRv4_'+n+'_infer.onnx'),{executionProviders:['wasm']});
 const det=await create('det'),rec=await create('rec');
 return {keys,det,rec}
}
const run=async(session,data,w,h)=>{
 const result=await session.run({[session.inputNames[0]]:new ort.Tensor('float32',data,[1,3,h,w])});
 return result[session.outputNames[0]]
};
function regions(map,w,h){
 const pixels=w*h,seen=new Uint8Array(pixels),q=new Int32Array(pixels),boxes=[];
 const steps=[-w-1,-w,-w+1,-1,1,w-1,w,w+1];
 for(let i=0;i<pixels;i++){
  if(seen[i]||map[i]<.30)continue;
  let x1=w,x2=0,y1=h,y2=0,n=1,sum=0,sx=0,sy=0,sxx=0,sxy=0;
  q[0]=i;seen[i]=1;
  for(let j=0;j<n;j++){
   const t=q[j],x=t%w,y=Math.floor(t/w);
   if(x<x1)x1=x;if(x>x2)x2=x;if(y<y1)y1=y;if(y>y2)y2=y;
   sum+=map[t];sx+=x;sy+=y;sxx+=x*x;sxy+=x*y;
   for(const d of steps){
    const k=t+d;
    if(k<0||k>=pixels||seen[k]||map[k]<.30||Math.abs(x-k%w)>1)continue;
    seen[k]=1;q[n++]=k
   }
  }
  if(n<16||sum/n<.50||x2-x1<6||y2-y1<2||y2-y1>(x2-x1)*1.6)continue;
  const slope=(sxy-sx*sy/n)/(sxx-sx*sx/n);
  const a=Math.abs(slope)<.52&&x2-x1>2*(y2-y1)?slope:0;
  let low=Infinity,high=-Infinity;
  for(let j=0;j<n;j++){
   const dy=Math.floor(q[j]/w)-a*(q[j]%w-(x2+x1)/2);
   low=Math.min(low,dy);high=Math.max(high,dy)
  }
  const height=high-low+1,pad=height*.66;
  boxes.push({x:x1,y:y1,w:x2-x1+1,h:height,a,top:low-pad,left:x1-pad,width:x2-x1+1+2*pad,height:height+2*pad,n})
 }
 return boxes.sort((a,b)=>b.n-a.n).slice(0,38)
}
function crop(src,w,h,b){
 const W=Math.max(24,Math.min(768,Math.round(48*b.width/b.height))),H=48;
 const row=Math.ceil(Math.max(W,64)/8)*8,layer=row*H,d=new Float32Array(3*layer);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const u=Math.min(w-1.01,Math.max(0,b.left+(x+.5)*b.width/W));
  const v=Math.min(h-1.01,Math.max(0,b.top+(y+.5)*b.height/H+b.a*(u-b.left-b.width/2)));
  const dx=u%1,dy=v%1,pt=3*(Math.floor(v)*w+Math.floor(u));
  for(let k=0;k<3;k++){
   const i=pt+2-k,j=i+w*3;
   const value=(src[i]*(1-dx)+src[i+3]*dx)*(1-dy)+(src[j]*(1-dx)+src[j+3]*dx)*dy;
   d[k*layer+row*y+x]=value/127.5-1
  }
 }
 return {row,d}
}
function decode(output,keys){
 const {data,dims:[,len,classes]}=output;
 let prev=0,text='',confidence=0,count=0;
 for(let t=0;t<len;t++){
  const start=t*classes;let best=0;
  for(let k=1;k<classes;k++)if(data[start+k]>data[start+best])best=k;
  if(best&&best!==prev){text+=keys[best]||'';confidence+=data[start+best];count++}
  prev=best
 }
 return {text:text.trim(),confidence:+(confidence/Math.max(count,1)).toFixed(3)}
}
export async function readImage(buffer){
 const image=sharp(buffer,{limitInputPixels:4500000,failOn:'error'});
 const meta=await image.metadata();
 if(!['jpeg','png','webp'].includes(meta.format)||Math.min(meta.width,meta.height)<45)throw Error('format');
 const {keys,det,rec}=await (ready??=load().catch(e=>{ready=null;throw e}));
 const k=Math.min(2,928/Math.max(meta.width,meta.height)),round=n=>Math.max(32,32*Math.round(n*k/32)),w=round(meta.width),h=round(meta.height);
 const src=await image.flatten({background:'white'}).toColourspace('srgb').removeAlpha().resize(w,h,{fit:'fill'}).raw().toBuffer();
 const pixels=w*h,input=new Float32Array(3*pixels),ink=Buffer.alloc(pixels*3);
 let strong=0,foil=0;
 for(let i=0;i<pixels;i++){
  const r=src[i*3],g=src[i*3+1],b=src[i*3+2];
  const delta=Math.max(b-g,r-g,g-r-(b-r)*.45);
  const mono=Math.max(0,Math.min(255,255-(delta-23)*7));
  ink[3*i]=ink[3*i+1]=ink[3*i+2]=mono;
  if(mono<70)strong++;
  if(b>r+17&&b<247&&g>=r&&b>=g)foil++;
  input[i]=(src[i*3+2]/255-.485)/.229;
  input[pixels+i]=(src[i*3+1]/255-.456)/.224;
  input[2*pixels+i]=(src[i*3]/255-.406)/.225
 }
 const shiny=foil>pixels*.22;
 // Improve contrast on blue-grey foil, where the embossing can break up text.
 if(shiny)for(let i=0;i<pixels;i++){
  const gray=Math.max(0,Math.min(255,(src[i*3+1]-55)*3.5));
  src[i*3]=src[i*3+1]=src[i*3+2]=gray;
  input[i]=input[i+pixels]=input[i+2*pixels]=(gray/255-.45)/.23
 }
 const lines=[];
 async function pass(source,colored){
  const out=await run(det,input,w,h);
  const boxes=regions(out.data,w,h);
  for(const b of boxes.slice(0,colored?6:32)){
   const {row,d}=crop(source,w,h,b);
   const r=decode(await run(rec,d,row,48),keys);
   if(r.text.length>=2&&r.confidence>=(colored?.80:.52))lines.push({...r,x:b.x,y:b.y,w:b.w,h:Math.round(b.h),colored})
  }
 }
 await pass(src,false);
 // Isolate coloured ink in a second pass for labels with a contrasting logo.
 if(strong>pixels*.001&&strong<pixels*.22){
  for(let i=0;i<pixels;i++)input[i]=input[i+pixels]=input[i+2*pixels]=(ink[i*3]/255-.45)/.23;
  await pass(ink,true)
 }
 return lines.sort((a,b)=>a.y-b.y||a.x-b.x)
}
