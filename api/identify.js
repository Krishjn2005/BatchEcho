import {readImage} from '../server/ocr.js';

// Same-origin, bounded, no storage, no remote OCR vendor. The client drops
// metadata and recompresses before transfer. Never log photos or readings.
const maxBody=3750000;
export default async function identify(req,res){
 res.setHeader('Content-Type','application/json; charset=utf-8');
 res.setHeader('Cache-Control','private, no-store');
 res.setHeader('X-Content-Type-Options','nosniff');
 const send=(status,data)=>{res.statusCode=status;res.end(JSON.stringify(data))};
 if(req.method!=='POST')return send(405,{error:'POST an image to read a pack.'});
 if(req.headers['sec-fetch-site']==='cross-site'||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return send(415,{error:'Expected a photo from BatchEcho.'});
 if(+req.headers['content-length']>maxBody)return send(413,{error:'Use a smaller image.'});
 let image;
 try{
  const body=typeof req.body==='string'?JSON.parse(req.body):req.body;
  if(!body||typeof body.image!=='string'||body.image.length>maxBody-32||!/^\/9j\/[A-Za-z0-9+/]+=*$/.test(body.image))throw Error();
  image=Buffer.from(body.image,'base64');
  if(image.length<100)throw Error()
 }catch{return send(400,{error:'Please choose a different photo.'})}
 try{
  const lines=await readImage(image);
  return send(200,{lines})
 }catch(e){
  if(e.message==='format'||/input (buffer|image)|pixel limit|unsupported image|corrupt/i.test(e.message))return send(422,{error:'Zoom out slightly or choose another photo.'});
  return send(503,{error:'The reader is unavailable. Try the on-device reader.'})
 }
}
