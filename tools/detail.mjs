import {readFileSync,writeFileSync} from 'node:fs';
const raw=readFileSync('SUBMISSION.md','utf8');
const chunks=raw.split('\n## ').slice(1).map(s=>s.trim().split('\n\n')).filter(([k])=>k!=='Links');
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
writeFileSync('public/entry.html',`<!doctype html><html lang="en"><head>
<title>BatchEcho • Project details</title><link rel="stylesheet" href="style.css">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<link rel="icon" href="logo.svg"><meta charset="UTF-8"><style>main{max-width:800px;margin:0 auto 4rem}.panel{margin-bottom:14px}p{margin:10px 0 0}h1{margin:16px 0}h2{font-size:25px}.row h2{font-size:25px;margin:4px 0}button{flex:none}.row{align-items:center}.options{margin-bottom:28px}.options a{min-width:100px}#toast{bottom:18px}</style></head><body>
<main><a class="brand" href="./"><img width="40" height="40" src="logo.svg" alt="">Batch<i>Echo</i></a><h1>Project details</h1>
<div class="over">Hustlers · Pune · INCURSION 2027</div>
<p>Track 03 · Final Hour (Open Innovation)<br>FH-2 · Last-Mile Recall: Offline Batch Check for Substandard Medicines</p>
<div class="options"><a class="btn primary" href="./">Open app</a><a class="btn outline" href="./video.html">Watch demo</a><a class="btn outline" href="https://github.com/Krishjn2005/BatchEcho">GitHub repo</a><a class="btn outline" href="https://batchecho-hustlers.vercel.app/source.zip">Source ZIP</a><a class="btn outline" href="./training.pdf">Print labels</a></div>
${chunks.map(([k,v])=>'<section class="panel"><div class="row"><h2>'+escape(k)+'</h2><button class="soft">Copy</button></div><p>'+escape(v)+'</p></section>').join('')}
</main><div id="toast" hidden role="status"></div>
<script>for(const b of document.querySelectorAll('button'))b.onclick=async()=>{const p=b.closest('section').querySelector('p');try{await navigator.clipboard.writeText(p.textContent);b.textContent='Copied';setTimeout(()=>b.textContent='Copy',1600)}catch{const s=getSelection();s.removeAllRanges();s.selectAllChildren(p);b.textContent='Select text'}};</script>
</body></html>`);
