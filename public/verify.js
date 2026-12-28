import {verifyAsync} from './ocr/ed.js';
import {trustedKey} from './trust.js';
const bytes=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
export async function verify(packet,current){
 const {payload,signature}=packet;
 if(!await verifyAsync(bytes(signature),new TextEncoder().encode(JSON.stringify(payload)),bytes(trustedKey)))throw Error('Signature invalid. No changes applied.');
 if(payload.version<=current)throw Error('Repeated or older update. No changes applied.');
 if(payload.version!==current+1||!Array.isArray(payload.records))throw Error('Load updates in order.');
 return payload
}
