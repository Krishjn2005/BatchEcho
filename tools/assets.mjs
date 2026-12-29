import {copyFileSync as copy,existsSync,readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
for(const dir of ['ocr','fonts','licenses'])mkdirSync('public/'+dir,{recursive:true});
const ln=(a,b)=>copy('node_modules/'+a,'public/'+b);
for (const f of ['tesseract.min.js','worker.min.js']) {
 ln('tesseract.js/dist/'+f,'ocr/'+f);ln('tesseract.js/dist/'+f+'.LICENSE.txt','licenses/'+f+'.txt')
}
ln('tesseract.js-core/tesseract-core-lstm.wasm.js','ocr/core.wasm.js');
write('public/ocr/eng.traineddata',gunzipSync(read('node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz')));
ln('jsqr/dist/jsQR.js','ocr/jsqr.js');ln('@noble/ed25519/index.js','ocr/ed.js');
for(const f of ['dm-sans','newsreader'])ln('@fontsource-variable/'+f+'/files/'+f+'-latin-wght-normal.woff2','fonts/'+f+'.woff2');
ln('@fontsource/roboto-mono/files/roboto-mono-latin-500-normal.woff2','fonts/mono.woff2');
for(const pkg of ['jsqr','tesseract.js','tesseract.js-core','@noble/ed25519','lucide-static','@fontsource-variable/newsreader','@fontsource-variable/dm-sans','@fontsource/roboto-mono']){
 const fn=pkg+'/LICENSE';ln(fn+(existsSync('node_modules/'+fn)?'':'.md'),'licenses/'+pkg.replace('/','-')+'.txt')
}
// Keep matrix decoding local even on browsers without BarcodeDetector.
mkdirSync('public/ocr/reader',{recursive:true});
for(const asset of ['reader/index.js','share.js'])ln('zxing-wasm/dist/es/'+asset,'ocr/'+asset);
ln('zxing-wasm/dist/reader/zxing_reader.wasm','ocr/zxing_reader.wasm');
ln('zxing-wasm/LICENSE','licenses/zxing-wasm.txt');
const icons='scan-line scan-barcode scan-text library package-search archive box boxes chart-no-axes-column clipboard-list gauge book-open menu camera keyboard image-up audio-lines wifi-off wifi volume-2 volume-x triangle-alert shield-check cloud-check cloud-off circle-help search check check-check chevron-right chevron-down file-text download file-down refresh-cw repeat-2 timer x play circle-play plus undo-2 flashlight undo circle-check circle-alert history focus languages package-check pointer list-filter rotate-ccw package-open qr-code test-tube-diagonal circle-x trash-2 info pills pill capsule layers stack layers-3 grid-2x2 grid-3x3 clipboard-check file-check-2 git-compare-arrows shield-alert list-checks flask-conical scan eye save file-search folder-input file-up camera-off square pause hard-drive cross panel-left close settings store signal notebook-text clock-3 zoom-in file-clock smartphone'.split(' ');
let html={};for (const icon of icons){
 const p='node_modules/lucide-static/icons/'+icon+'.svg';if(existsSync(p))html[icon]=read(p,'utf8').split('<svg')[1].split('>').slice(1).join('>').split('</svg>')[0].trim()
}
write('public/icons.js','export const icons='+JSON.stringify(html)+';\n')
