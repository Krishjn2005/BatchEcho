import {verifyAsync} from './ocr/ed.js';
import {trustedKey} from './trust.js';
const bytes=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
export function nextMonth(current){
 if(!Number.isInteger(current)||current%100<1||current%100>12)throw Error('Invalid month.');
 return current%100===12?current+89:current+1
}
export async function verify(packet,current){
 const {payload,signature}=packet;
 if(!await verifyAsync(bytes(signature),new TextEncoder().encode(JSON.stringify(payload)),bytes(trustedKey)))throw Error('Signature invalid. No changes applied.');
 if(payload.version<=current)throw Error('Repeated or older update. No changes applied.');
 if(payload.version!==nextMonth(current)||!Array.isArray(payload.records))throw Error('Load updates in order.');
 return payload
}

import {snapshotKey} from './nsq-key.js';
// The extra public index is a frozen snapshot. Keep the original monthly chain
// separate so the May -> June replay always uses the same PDF evidence.
export async function verifyIndex(packet,loadBytes){
 const {manifest,signature}=packet;
 if(!await verifyAsync(bytes(signature),new TextEncoder().encode(JSON.stringify(manifest)),bytes(snapshotKey)))throw Error('Invalid index signature');
 const chunks=await Promise.all(manifest.parts.map(async part=>{
  const data=await loadBytes(part.name),hash=await crypto.subtle.digest('SHA-256',data);
  const hex=Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');
  if(hex!==part.sha256)throw Error('Invalid index data');
  const rows=JSON.parse(new TextDecoder().decode(data));
  if(rows.length!==part.count)throw Error('Invalid index count');
  return rows
 }));
 return chunks.flat()
}
