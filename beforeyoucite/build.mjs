import {readFileSync as read,writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
const pdf='node_modules/pdfjs-dist/';
const {streams,...scope}=JSON.parse(read('rng-library.json','utf8'));
if(streams.length!==scope.seeds.length*scope.generators.length||
   streams.some(s=>Buffer.from(s,'base64').length!==scope.length*8))throw Error('Incomplete reference series');
const inline=name=>read(name,'utf8').replace(/^export /gm,'');
const embed=name=>gzipSync(read(pdf+'build/'+name+'.min.mjs'),{level:9}).toString('base64');
const html=read('page.html','utf8')
  .replace('/* STYLE */',()=>read('style.css','utf8'))
  .replace('/* LOGIC */',()=>read('app.js','utf8'))
  .replace('/* RNG UI */',()=>[inline('rng-xlsx.mjs'),inline('rng-text.mjs'),inline('rng-ui.js')
    .replace('/* RNG SCOPE */',()=>JSON.stringify(scope))].join('\n'))
  .replace('/* RNG WORKER */',()=>inline('rng-worker.js').replace('/* RNG MATCH */',()=>inline('rng.mjs'))
    .replace('/* STREAMS */',()=>JSON.stringify({...scope,streams})))
  .replace('/* VISION */',()=>read('vision.mjs','utf8').replace(/^export /gm,''))
  .replace('/* STATS */',()=>['tables.mjs','statistics.mjs'].map(f=>read(f,'utf8').replace(/^import .*;$/gm,'')).join('\n').replace(/^export /gm,'')+'\n'+read('stats-ui.js','utf8'))
  .replace('/* AI UI */',()=>read('ai-ui.js','utf8'))
  .replace('/* MATCH */',()=>read('engine.mjs','utf8').replace(/^export \{.*$/gm,'').replace(/^export /gm,'')
    .replace('/* GUIDED */',()=>['guided.mjs','flow.mjs'].map(f=>read(f,'utf8')
      .replace(/^import .*;$/gm,'').replace(/^export /gm,'')).join('\n')))
  .replace('<!-- LICENSE -->',()=>read(pdf+'LICENSE','utf8'))
  .replace('@@LIB@@',()=>embed('pdf')).replace('@@WORKER@@',()=>embed('pdf.worker'));
writeFileSync('index.html',html);
