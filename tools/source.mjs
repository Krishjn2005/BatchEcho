// Rebuild from an explicit list, including the video. No .git, uploads, .env,
// build caches, signing keys or previous ZIP can be picked up by a glob.
import {readFileSync,writeFileSync} from 'node:fs';
import {zipSync} from 'fflate';
const paths=readFileSync('tools/source-files.txt','utf8').trim().split(/\r?\n/);
const entries={};
for(const path of paths){
 if(!/^[\w./-]+$/.test(path)||path.startsWith('/')||path.includes('..')||path==='public/source.zip')throw Error('Invalid release path');
 entries['BatchEcho/'+path]=[readFileSync(path),{level:/\.(mp4|mp3|jpg|pdf|png)$/.test(path)?0:6,mtime:new Date(2025,0,1)}];
}
writeFileSync('public/source.zip',zipSync(entries));
