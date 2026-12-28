export const packs=[
 ['TLL-504','TELMISARTAN','HEALERS LAB','12/2026'],
 ['RX78263','AMLODIPINE','ORCHID DEMO','07/2027'],
 ['AZ72098','VITAMIN C','NILA DEMO','10/2027'],
 ['DP2143','HEPARIN','DIVINE LAB','06/2025'],
 ['KT86572','CETIRIZINE','VISTA DEMO','11/2027'],
 ['P25L269','ASCORBIC ACID','PAKSONS','01/2027'],
 ['DS87316','SALINE','NILA DEMO','01/2028'],
 ['AYC-2407','AZITHROMYCIN','APPLE FORM','12/2025'],
 ['MV13397','VITAMIN D','VISTA DEMO','09/2027'],
 ['NFDT1201','NITROFURANTOIN','UNICURE','09/2026']
].map(([code,name,maker,exp])=>({code,name,maker,exp}));
export const sampleStock=[{...packs[0],shelf:'B2'}, {...packs[1],shelf:'A1'}, {...packs[2],shelf:'C4'}];
export const modes=['clean','glare','blur','dot','clean'];
// Deterministic test fixtures. Only raster pixels are passed to the reader.
export async function renderLabel(item,style='clean',seed=1){
 await document.fonts.load('500 36px Mono');
 const c=document.createElement('canvas');c.width=920;c.height=468;
 const ctx=c.getContext('2d'),rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 ctx.fillStyle='#fdfbf4';ctx.fillRect(0,0,920,468);
 ctx.fillStyle='#125949';ctx.fillRect(0,0,18,468);ctx.fillRect(888,0,32,468);
 ctx.font='500 22px Mono';ctx.fillText('SYNTHETIC     /     TRAINING PACK',60,55);
 ctx.fillStyle='#b9c8be';ctx.fillRect(60,79,790,2);
 ctx.fillStyle='#1b302b';ctx.font='500 34px Mono';
 ctx.fillText('RX '+item.name,60,145,784);
 ctx.fillText('MFR '+item.maker,60,207,784);
 ctx.fillStyle='#08120f';ctx.font='500 54px Mono';ctx.fillText('BATCH '+item.code,58,310,785);
 ctx.font='500 40px Mono';ctx.fillText('EXP '+item.exp,60,394);
 if(style==='dot'){
  ctx.fillStyle='rgba(254,251,244,.94)';
  for(let x=52;x<855;x+=5)ctx.fillRect(x,245,1.2,90);
  for(let y=246;y<330;y+=5)ctx.fillRect(52,y,800,1.2)
 }
 if(style==='glare'){
  const x=200+rand()*380,gr=ctx.createLinearGradient(x-160,130,x+110,205);
  gr.addColorStop(0,'#ffffff00');gr.addColorStop(.56,'rgba(255,255,255,'+(.52+rand()*.45)+')');gr.addColorStop(1,'#ffffff00');
  ctx.fillStyle=gr;ctx.fillRect(0,0,c.width,c.height)
 }
 if(style==='blur'){
  const a=document.createElement('canvas');a.width=920;a.height=468;const p=a.getContext('2d');
  p.filter='blur('+(1.1+2.5*rand())+'px)';p.drawImage(c,0,0);return a
 }
 return c
}
