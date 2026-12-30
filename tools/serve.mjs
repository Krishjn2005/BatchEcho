import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname,resolve,sep} from 'node:path';
const root=resolve('public');
createServer(async(req,res)=>{
 try{
  const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if(path==='/api/identify'){
   let body='';
   for await(const b of req){
    body+=b;
    if(body.length>3750000){res.writeHead(413);res.end();return}
   }
   req.body=body;
   const {default:identify}=await import('../api/identify.js');
   return await identify(req,res)
  }
  const fn=resolve(root,'.'+(path==='/'?'/index.html':path));
  if(!fn.startsWith(root+sep))throw Error('bad path');
  const data=await readFile(fn);
  const type=({'.wasm':'application/wasm','.js':'application/javascript','.html':'text/html; charset=utf-8','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.woff2':'font/woff2','.png':'image/png','.svg':'image/svg+xml','.pdf':'application/pdf','.webp':'image/webp','.vtt':'text/vtt','.jpg':'image/jpeg','.mp4':'video/mp4','.mp3':'audio/mpeg'})[extname(fn)]||'application/octet-stream';
  const headers={'Content-Type':type,'Cache-Control':'no-cache'};
  // Allow the local demo to seek to a chapter before the whole MP4 downloads.
  if(type==='video/mp4'){
   headers['Accept-Ranges']='bytes';
   const part=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
   if(part){
    const start=Number(part[1]),end=part[2]?Math.min(Number(part[2]),data.length-1):data.length-1;
    if(start>end){
     res.writeHead(416,{'Content-Range':'bytes */'+data.length});res.end();return
    }
    res.writeHead(206,{...headers,'Content-Range':'bytes '+start+'-'+end+'/'+data.length,'Content-Length':end-start+1});
    res.end(data.subarray(start,end+1));return
   }
  }
  res.writeHead(200,{...headers,'Content-Length':data.length});res.end(data);
 }catch{res.writeHead(404);res.end('File missing')}
}).listen(Number(process.env.PORT||4173),'127.0.0.1',()=>console.log('BatchEcho on http://localhost:'+(process.env.PORT||4173)));
