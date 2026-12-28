import './assets.mjs';
import './detail.mjs';
import {createHash} from 'node:crypto';
import {readdirSync,readFileSync,writeFileSync} from 'node:fs';
const names=readdirSync('public',{recursive:true,withFileTypes:true}).filter(f=>f.isFile()).map(f=>(f.parentPath+'/'+f.name).replaceAll('\\','/').replace(/^public\//,'')).filter(s=>!['sw.js','demo.mp4','video.html','source.zip','poster.jpg','captions.vtt','training.pdf','entry.html'].includes(s)&&!s.startsWith('licenses/')).sort();
const hash=createHash('sha256');for(const n of names)hash.update(n).update(readFileSync('public/'+n));
writeFileSync('public/sw.js',`const version="batchecho-${hash.digest('hex').slice(0,12)}",files=${JSON.stringify(['./',...names])};
self.addEventListener("install",e=>e.waitUntil(caches.open(version).then(c=>c.addAll(files)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(Promise.all([self.clients.claim(),caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith("batchecho-")&&k!==version).map(k=>caches.delete(k))))])));
self.addEventListener("fetch",e=>{
 const u=new URL(e.request.url);
 if(u.origin!==location.origin||e.request.method!=="GET")return;
 e.respondWith(caches.open(version).then(async c=>(await c.match(e.request,{ignoreSearch:true}))||fetch(e.request)));
});`);
console.log(names.length+' offline assets')
