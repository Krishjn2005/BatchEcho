// No network lookup. Only read supported identifiers. Never open links in a symbol.
import {parseGS1} from './engine.js';

let decoder;
async function localDecoder(){
 const mod=await import('./ocr/reader/index.js');
 const wasm=new URL('./ocr/zxing_reader.wasm',import.meta.url).href;
 mod.prepareZXingModule({overrides:{locateFile:()=>wasm}});
 return mod.readBarcodes
}

export function readSymbols(symbols){
 const values=[];
 for(const sym of symbols){
  if(!sym.isValid)continue;
  const matrix=sym.format==='DataMatrix';
  if(!matrix&&sym.format!=='QRCode')continue;
  // FNC1 in first position identifies GS1. Ignore arbitrary inventory codes.
  if(matrix&&sym.symbologyIdentifier!==']d2'&&!/^https?:\/\//i.test(sym.text))continue;
  const x=parseGS1(sym.text);
  if(!x)continue;
  if(matrix&&!x.gtin)continue;
  values.push({...x,format:matrix?'GS1 Data Matrix':'GS1 QR'})
 }
 return values
}

export async function readMatrix(canvas){
 decoder??=localDecoder().catch(err=>{decoder=null;throw err});
 const read=await decoder;
 const pixels=canvas.getContext('2d',{willReadFrequently:true}).getImageData(0,0,canvas.width,canvas.height);
 const results=await read(pixels,{formats:['DataMatrix','QRCode'],tryHarder:true,textMode:'Plain',maxNumberOfSymbols:8});
 return readSymbols(results)
}
