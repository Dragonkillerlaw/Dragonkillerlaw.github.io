// Reproducible test inputs. Never imported into the app or its worker.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const fixtures=[
  ['0011813.g003','0327907','c0b4d32d6430aa3190a032233a0fb2bdf0d2e9c7e9b8cbc0c0bf6221e81643eb',2752,2160,[
    ['Bax / Bad left',[284,571,1046,174],[284,754,1044,169],2],
    ['Bcl-2 across columns',[283,932,1046,166],[1617,922,1042,164],0],
    ['GAPDH across columns',[286,1107,1039,154],[1617,1096,1039,156],0]
  ]],
  ['0058647.g009','0305938','30fe990da332a24c977235664d03ab4e67d6719ff18c0a9eca1ada7abeebeba6',2341,1991,[
    ['A H1 / Tubulin',[104,261,712,115],[104,388,712,107],0],
    ['B H1 / Tubulin',[1267,253,714,118],[1267,380,714,102],1]
  ]],
  // Label coordinates on the publisher's 600 x 433 preview, scaled at scoring time.
  ['0098370.g005','0296553','dfb4ae4c0efd49af0e45297d50e39a7e1af34c65ca4865b7657474d055e334ce',600,433,[
    ['A 468 D2 / D3',[202,105,59,39],[265,105,59,39],0],
    ['A 468 D2 / 231 D3',[202,105,59,39],[265,148,59,39],0],
    ['A 468 D3 / 231 D3',[265,105,59,39],[265,148,59,39],0],
    ['A 453 D1 / D2',[138,62,59,39],[202,62,59,39],1],
    ['B 468 control / D1',[74,332,59,39],[138,332,59,39],0],
    ['B 231 control / 453 D1',[74,375,59,39],[138,288,59,39],0],
    ['B 231 D1 / D2',[138,375,59,39],[202,375,59,39],0]
  ]]
];
function inside(b,ref){
  if(!b)return false;
  const [x,y,w,h]=b,[u,v,W,H]=ref;
  const dx=Math.max(0,Math.min(x+w,u+W)-Math.max(x,u));
  const dy=Math.max(0,Math.min(y+h,v+H)-Math.max(y,v));
  return dx*dy>=.8*w*h;
}
function correct(m,a,b,t){
  return m.t===t&&!m.deg&&((inside(m.boxA,a)&&inside(m.boxB,b))||
    (inside(m.boxB,a)&&inside(m.boxA,b)));
}
function evaluate(report,folder){
  const raw=readFileSync(report,'utf8').split('window.savedReview=')[1]?.split(';</script>')[0];
  const {images,hits,docs,failure,saturated}=JSON.parse(raw);
  if(failure||docs.length!==3||images.length!==3)throw Error('Expected a completed three-file scan');
  let total=0,found=0;
  const matched=new Set(), alerts=hits.filter(m=>m.r+1e-7>=.92);
  for(const [id,notice,sha,w,h,pairs] of fixtures){
    const file=id+'.png';
    if(createHash('sha256').update(readFileSync(resolve(folder,file))).digest('hex')!==sha)throw Error(file);
    const index=images.findIndex(im=>docs[im.doc].name===file);
    const im=images[index];
    if(!im||im.w!==1024||Math.abs(im.h/im.w-h/w)>.003)throw Error('Unexpected raster '+file);
    const scale=box=>box.map((x,i)=>x*(i%2?im.h/h:im.w/w));
    for(const [name,a,b,t] of pairs){
      const matches=alerts.filter(m=>m.a===index&&m.b===index&&correct(m,scale(a),scale(b),t));
      total++;
      if(matches.length)found++;
      matches.forEach(m=>matched.add(m));
      console.log(id,name,matches.length?'hit '+matches[0].r.toFixed(4):'miss');
    }
  }
  console.log({found,total,alerts:alerts.length,unassigned:alerts.length-matched.size,saturated});
}
function make(seed,mode){
  let state=seed;
  function rnd(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state/2**32;}
  const w=288,h=192,g=new Uint8Array(w*h).fill(255);
  const band=mode===1, W=band?224:104,H=band?34:68;
  const rects=band?[[30,14],[30,76],[30,138]]:[[16,15],[164,15],[16,107],[164,107]];
  const put=(i,x,y,v)=>g[(rects[i][1]+y)*w+rects[i][0]+x]=Math.max(0,Math.min(255,Math.round(v)));
  for(let i=0;i<rects.length;i++){
    const dots=Array.from({length:band?5:70},(_,j)=>[band?W*(j+.5)/5:rnd()*W,band?H*(.38+.24*rnd()):rnd()*H,band?90+80*rnd():12+24*rnd(),band?6+16*rnd():10+24*rnd(),40+125*rnd()]);
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      let v=(band?208:166)+rnd()*(mode===0?42:5);
      for(const [a,b,s,t,d] of dots){
        const f=(x-a)**2/s+(y-b)**2/t;
        if(f<6)v-=d*Math.exp(-f);
      }
      put(i,x,y,v);
    }
  }
  const a=[...rects[0],W,H],b=[...rects.at(-1),W,H],t=seed%4;
  if(seed%8<4)for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const v=g[(a[1]+(t&2?H-y-1:y))*w+a[0]+(t&1?W-x-1:x)];
    put(rects.length-1,x,y,v*.87+19+5*rnd());
  }
  const small=Uint8Array.from({length:1024},(_,i)=>g[(6*(i>>5)+3)*w+9*(i%32)+4]);
  return {im:{g,w,h,small},a,b,t,positive:seed%8<4,panels:rects.length};
}
async function synthetic(engine){
  const {scan}=await import(engine?pathToFileURL(resolve(engine)).href:'./engine.mjs');
  const start=performance.now();
  for(const [mode,name] of ['texture','bands','smooth'].entries()){
    let detected=0,negativeFlags=0,extra=0,panels=0;
    for(let i=0;i<16;i++){
      const {im,a,b,t,positive,panels:n}=make(0x96421780+mode*16+i,mode);
      const result=scan([im]),hits=result.hits.filter(m=>m.r+1e-7>=.92);
      const ok=m=>positive&&correct(m,a,b,t);
      if(hits.some(ok))detected++;
      if(!positive&&hits.length)negativeFlags++;
      extra+=hits.filter(m=>!ok(m)).length;
      panels+=(result.panels?.[0]?.length===n?1:0);
    }
    console.log(name,{detected,outOf:8,negativeFlags,negatives:8,extra,correctPanelCounts:panels});
  }
  console.log('Total ms including generation',Math.round(performance.now()-start));
}
const [mode,path,folder]=process.argv.slice(2);
if(mode==='--report')evaluate(path,folder);
else if(mode==='--urls')for(const [id,notice] of fixtures)console.log(id+'.png','https://journals.plos.org/plosone/article/figure/image?size=large&id=10.1371/journal.pone.'+id,'https://doi.org/10.1371/journal.pone.'+notice);
else if(!mode||mode==='--engine')await synthetic(path);
else throw Error('Expected --engine FILE or --report HTML FOLDER or --urls');
