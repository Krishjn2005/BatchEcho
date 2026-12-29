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
  res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-cache'});res.end(data);
 }catch{res.writeHead(404);res.end('File missing')}
}).listen(Number(process.env.PORT||4173),'127.0.0.1',()=>console.log('BatchEcho on http://localhost:'+(process.env.PORT||4173)));
