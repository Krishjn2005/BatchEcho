import {generateKeyPairSync,sign,createPrivateKey,createPublicKey} from 'node:crypto';
import {writeFileSync,readFileSync} from 'node:fs';
const key = process.env.BATCHECHO_PRIVATE_KEY_FILE ? createPrivateKey(readFileSync(process.env.BATCHECHO_PRIVATE_KEY_FILE)) : generateKeyPairSync('ed25519').privateKey;
const pub = createPublicKey(key).export({format:'jwk'}).x;
const rows=JSON.parse(readFileSync('evaluation/ledger.json'));
writeFileSync('public/trust.js','export const trustedKey='+JSON.stringify(pub)+';\n');
for (const [month,version] of [['april',202504],['may',202505],['june',202506]]){
 const payload={version,records:rows.filter(r=>r.doc.endsWith(month))};
 const signature=sign(null,Buffer.from(JSON.stringify(payload)),key).toString('base64url');
 writeFileSync('public/data/'+month+'.json',JSON.stringify({payload,signature}));
}
