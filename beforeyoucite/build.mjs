import {readFileSync as read,writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
const pdf='node_modules/pdfjs-dist/';
const embed=name=>gzipSync(read(pdf+'build/'+name+'.min.mjs'),{level:9}).toString('base64');
const html=read('page.html','utf8')
  .replace('/* STYLE */',()=>read('style.css','utf8'))
  .replace('/* LOGIC */',()=>read('app.js','utf8'))
  .replace('/* VISION */',()=>read('vision.mjs','utf8').replace(/^export /gm,''))
  .replace('/* STATS */',()=>['tables.mjs','statistics.mjs'].map(f=>read(f,'utf8').replace(/^import .*;$/gm,'')).join('\n').replace(/^export /gm,'')+'\n'+read('stats-ui.js','utf8'))
  .replace('/* AI UI */',()=>read('ai-ui.js','utf8'))
  .replace('/* MATCH */',()=>read('engine.mjs','utf8').replace(/^export \{.*$/gm,'').replace(/^export /gm,'')
    .replace('/* GUIDED */',()=>['guided.mjs','flow.mjs'].map(f=>read(f,'utf8')
      .replace(/^import .*;$/gm,'').replace(/^export /gm,'')).join('\n')))
  .replace('<!-- LICENSE -->',()=>read(pdf+'LICENSE','utf8'))
  .replace('@@LIB@@',()=>embed('pdf')).replace('@@WORKER@@',()=>embed('pdf.worker'));
writeFileSync('index.html',html);
