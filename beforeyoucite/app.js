'use strict';
const $=id=>document.getElementById(id);
const report=window.savedReview;
const initial='<!doctype html>\n'+document.documentElement.outerHTML;
function preferredLanguage(){
  try{
    const saved=localStorage.getItem('beforeyoucite.lang');
    if(saved==='en'||saved==='zh')return saved==='zh';
  }catch{} // Storage may be disabled on local files.
  return navigator.language.startsWith('zh');
}
let zh=report?.zh??preferredLanguage();
const tr=(en,cn)=>zh?cn:en;
const escapeHTML=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nextFrame=()=>new Promise(resolve=>setTimeout(resolve,0));
let docs=[],images=[],hits=[],done=new Set(),busy=false,demo=false,saturated=false;
let cancelled=false,runner,task,failure='',pageSize=10;
const LIMIT=250, PIXELS=45000000;
let pixels=0;
const typeDefaults={strip:89,region:92,whole:97,extra:80,flow:94};
function detailedMatch(m){
  return m.guided&&m.family==='region'&&m.edge>=.8&&m.texture>=.8;
}
function matchCut(m,cuts){
  if(m.flow)return cuts.flow;
  return detailedMatch(m)?cuts.extra:cuts[m.family];
}
function setCuts(saved={}){
  $('byType').checked=!!saved.byType;
  $('showSecondary').checked=!!saved.showSecondary;
  for(const [key,value] of Object.entries(typeDefaults)){
    const menu=$(key+'Cut');
    if(!menu.options.length)for(let i=key==='flow'?94:80;i<=100;i++)menu.add(new Option((i/100).toFixed(2),i));
    menu.value=saved[key]??value;
  }
}
function cutSettings(){
  return {byType:$('byType').checked,showSecondary:$('showSecondary').checked,
    ...Object.fromEntries(Object.keys(typeDefaults).map(k=>[k,+$(k+'Cut').value]))};
}
function typeName(key){
  return {strip:tr('Strips','条带'),region:tr('Panels & local','分图与局部'),whole:tr('Whole','整图')}[key];
}
function whySecondary(key){
  return {graphic:tr('Possible text, symbol or diagram','可能是文字、符号或图表'),
    merge:tr('Possible single channel and composite','可能是单通道与合并图'),
    weak:tr('Agreement is weak or spatially concentrated','周围纹理一致性较弱或仅有局部吻合')}[key];
}
/* STATS */
/* RNG UI */
/* VISION */
/* AI UI */
function words(){
  visionWords();
  statsWords();
  rngWords();
  document.documentElement.lang=zh?'zh-CN':'en';
  const labels={
    lang:zh?'English':'中文',offline:tr('Save offline app','保存离线版'),
    title:tr('Check figures and statistics','引用之前，核对图片与数字'),
    sub:tr('Compare figures, check p-values and inspect repeated data or inconsistent correlation matrices. Both local modes work offline.','比较论文图片，复算 p 值，检查重复数据、尾数集中和相关矩阵矛盾。两种本地模式都可离线使用。'),
    hint:tr('Drop PDFs, images or data files here','拖入 PDF、图片或数据文件'),
    choose:tr('Choose files','选择文件'),folder:tr('Open folder','导入文件夹'),demo:tr('Try a demo','试用示例'),
    lbl:tr('Minimum correlation','最低相关系数'),reset:tr('Reset','恢复默认'),
    byTypeLabel:tr('Set by type','按类型设置'),stripName:typeName('strip'),regionName:typeName('region'),wholeName:typeName('whole'),
    flowName:tr('Flow profile','流式图轮廓'),
    extraName:tr('Deep · corroborated panels','深度 · 细节吻合的分图'),
    extraHint:tr('For new non-flow panel matches with both edge and residual correlation ≥ 0.80, the deep cutoff replaces the panel cutoff. Turn off “Set by type” for one global cutoff.','深度搜索新增的非流式分图中，边缘和去除行列趋势后的相关系数都达到 0.80 时，使用单独的深度阈值。关闭「按类型设置」可统一控制。'),
    stop:tr('Stop','停止'),clear:tr('Clear','清空'),save:tr('Export report','导出报告'),
    how:tr('How to interpret these results','如何理解检查结果'),
    explain:tr('Start at 0.92 or use adjustable type presets (strips 0.89, panels and local 0.92, whole 0.97). These are exploratory. Show lower-priority matches to check possible overlays, annotations or weak surrounding texture. Image matches use grayscale correlation. For flow plots, r compares histogram profiles or dot density. Check legends, group labels and shared controls. Check captions, controls and credits. Automatic panel checks compare interiors on a 40 × 40 grid and verify texture. Touching or faint panels may be missed. Whole figures use 32 × 32 thumbnails. Local search samples 17–43 px windows at four scales and 15° angle steps including reflections. Each local match needs at least two locations consistent with one transformation. Use the menu to inspect them. Coordinates start at the top left of the working image. Up to four local results per image pair. Templates can match. Small, faint, smooth or vector regions can be missed. Source sides under 64 px are skipped. Limit of 250 images or 45 megapixels. Reports include filenames and previews.','统一阈值默认 0.92，按类型可分别调整条带 0.89、分图与局部 0.92、整图 0.97。这些是试用起点。可展开低优先级结果，核实合并图、图表标注和周边纹理。普通图片的分数为灰度相关系数。流式图的 r 比较直方图轮廓或点云密度。请对照图例、分组及共用对照。请回原文核对图注、共用对照和来源。自动分图在 40 × 40 网格上比较内区并核对纹理，紧贴或过淡的分图可能漏掉。整图比较 32 × 32 缩略图，局部按四种尺度抽查约 17–43 像素的方块，尝试镜像和每隔 15° 的旋转。局部至少要有两处位置符合相同的几何变换，可下拉切换查看。坐标从工作图左上角起算。每对图片最多展示四组局部线索。模板可能误报，小块、低对比度、平滑区域和矢量图可能漏检。原图任一边小于 64 像素会跳过。每批最多 250 张或 4500 万工作像素。报告包含文件名和图片预览。')
  };
  for(const [key,value] of Object.entries(labels)) $(key).textContent=value;
  document.title='BeforeYouCite · '+(report?tr('Review report','复核报告'):labels.title);
  $('lang').lang=zh?'en':'zh-CN';
  $('lang').setAttribute('aria-label',zh?'Switch to English':'切换为中文');
  document.body.classList.toggle('report',!!report);
  document.querySelector('.threshold').hidden=!images.length;
  document.querySelector('.controls').hidden=!busy&&!docs.length;
  if(report) $('title').textContent=tr('Review report','复核报告');
  if(report) $('sub').textContent=tr('Local results, numeric excerpts and image previews.','本地检查结果、数字摘录与图片预览。');
  $('offline').hidden=$('drop').hidden=!!report;
  $('folder').hidden=!( 'webkitdirectory' in $('dir'));
  $('clear').hidden=!!report;
  $('stop').hidden=!busy;
  for(const id of ['demo','folder','choose','clear','save','lang']) $(id).disabled=busy;
  $('save').disabled=busy||!docs.length;
  $('clear').disabled=busy||!docs.length;
}
function reset(){
  clearVision();
  resetStatsView();
  docs=[]; images=[]; hits=[]; done.clear(); failure=''; saturated=demo=false; pixels=0;pageSize=10;
}
function readGray(ctx,w,h){
  const a=ctx.getImageData(0,0,w,h).data, out=new Uint8Array(w*h);
  for(let i=0;i<out.length;i++)out[i]=(77*a[4*i]+150*a[4*i+1]+29*a[4*i+2])>>8;
  return out;
}
function canvas(w,h){
  const c=document.createElement('canvas'); c.width=w; c.height=h; return c;
}
function add(doc,src,page){
  // PDF.js may return a JPEG as a VideoFrame instead of an ImageBitmap.
  const width=src.displayWidth??src.width,height=src.displayHeight??src.height;
  if(!width||!height||Math.min(width,height)<64){doc.skips++;return;}
  const f=Math.min(1,1024/Math.max(width,height)),w=Math.round(width*f),h=Math.round(height*f);
  if(images.length>=LIMIT||pixels+w*h>PIXELS){doc.limit=true;return;}
  if(Math.min(w,h)<41){doc.skips++;return;}
  const c=canvas(w,h),ctx=c.getContext('2d');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.drawImage(src,0,0,w,h);
  const s=canvas(32,32).getContext('2d');
  s.drawImage(c,0,0,32,32);
  const g=readGray(ctx,w,h),small=readGray(s,32,32);
  // Retain channel information at half resolution only for the worker.
  const cw=Math.ceil(w/2),ch=Math.ceil(h/2),color=new Uint16Array(cw*ch);
  const thumb=canvas(cw,ch).getContext('2d');
  thumb.drawImage(c,0,0,cw,ch);
  const rgb=thumb.getImageData(0,0,cw,ch).data;
  for(let i=0;i<color.length;i++)color[i]=(rgb[4*i]>>3)<<10|(rgb[4*i+1]>>3)<<5|rgb[4*i+2]>>3;
  images.push({doc:docs.length-1,page,id:++doc.count,w,h,width,height,g,small,color,url:c.toDataURL('image/jpeg',0.93)});
  pixels+=w*h;
  return images.at(-1);
}
// Only consider page-shaped, mostly transparent layers with no opaque
// content. A scanned page or an opaque figure must remain eligible.
function faintLayer(src,pg){
  const w=src.displayWidth??src.width,h=src.displayHeight??src.height;
  const [left,top,right,bottom]=pg.view;
  const aspect=(right-left)/(bottom-top);
  if(Math.min(w,h)<512||Math.abs(w/h/aspect-1)>.015)return false;
  const ctx=canvas(96,96).getContext('2d');
  ctx.drawImage(src,0,0,96,96);
  const data=ctx.getImageData(0,0,96,96).data;
  let ink=0;
  for(let i=3;i<data.length;i+=4){
    if(data[i]>128)return false;
    if(data[i]>0)ink++;
  }
  return ink<96*96*.25;
}
const moduleURL=content=>URL.createObjectURL(new Blob([content],{type:'text/javascript'}));
async function unpack(id){
  const raw=Uint8Array.from(atob($(id).textContent),x=>x.charCodeAt(0));
  return moduleURL(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).blob());
}
let pdf;
async function loadPDF(){
  if(!pdf){
    const mod=await import(await unpack('pdf'));
    mod.GlobalWorkerOptions.workerSrc=await unpack('pdfWorker');
    pdf=mod;
  }
  return pdf;
}
function bitmap(im){
  if(im?.bitmap)return im.bitmap;
  if(!im?.data || im.width*im.height>20000000)throw Error('Unsupported image');
  const {width:w,height:h,data:a,kind}=im,c=canvas(w,h),ctx=c.getContext('2d');
  const out=ctx.createImageData(w,h),b=out.data;
  if(kind===pdf.ImageKind.RGBA_32BPP)b.set(a);
  else if(kind===pdf.ImageKind.RGB_24BPP){
    for(let i=0,j=0;i<b.length;i+=4){b[i]=a[j++];b[i+1]=a[j++];b[i+2]=a[j++];b[i+3]=255;}
  }else if(kind===pdf.ImageKind.GRAYSCALE_1BPP){
    const stride=Math.ceil(w/8);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=(y*w+x)*4;
      b[i]=b[i+1]=b[i+2]=(a[y*stride+(x>>3)]&(128>>(x&7)))?255:0;b[i+3]=255;
    }
  }else throw Error('Unsupported pixel format');
  ctx.putImageData(out,0,0);
  return c;
}
function pdfObject(pg,key){
  if(typeof key!=='string')return key;
  const store=key.startsWith('g_')?pg.commonObjs:pg.objs;
  if(store.has(key))return store.get(key);
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Unresolved image')),4000);
    store.get(key,v=>{clearTimeout(timer);resolve(v);},reject);
  });
}
// A page edge alone is not grounds to discard a figure. Require the same
// sampled artwork at the same location on three distinct pages of one PDF.
function marginKey(pg,c){
  const [x,y,r,b]=pg.view,W=r-x,H=b-y;
  const w=(Math.abs(c.a)+Math.abs(c.c))/W,h=(Math.abs(c.b)+Math.abs(c.d))/H;
  const u=(c.e+.5*(c.a+c.c)-x)/W,v=(c.f+.5*(c.b+c.d)-y)/H;
  if(w<=0||w>.5||h<=0||h>.085||Math.min(v,1-v)+h/2>.13)return '';
  return [u,v,w,h].map(a=>Math.round(a*100)).join('/');
}
function artworkKey(src){
  const ctx=canvas(24,24).getContext('2d');
  ctx.drawImage(src,0,0,24,24);
  return String.fromCharCode(...ctx.getImageData(0,0,24,24).data);
}
async function extract(file,doc){
  if(doc.workbook)return checkSequences(doc,file);
  if(/\.(txt|tsv|csv)$/i.test(file.name)){
    const content=await file.slice(0,4000000).text();
    const format=file.name.split('.').pop().toLowerCase();
    if(format!=='txt'){
      const truncated=file.size>4000000;
      const data=rngTextColumns(truncated?content.slice(0,Math.max(0,content.lastIndexOf('\n'))):content,format);
      data.limited||=truncated;
      await checkSequences(doc,data);
      if(cancelled)return;
    }
    scanText(doc.stats,content,0,format);
    if(file.size>4000000)doc.stats.limited=true;
    return;
  }
  if(!doc.pdf){
    const bm=await createImageBitmap(file);
    try{add(doc,bm,1);}finally{bm.close();}
    return;
  }
  const lib=await loadPDF(), ops=lib.OPS;
  task=lib.getDocument({data:new Uint8Array(await file.arrayBuffer()),useWasm:false,
    useSystemFonts:false,fontExtraProperties:true,isEvalSupported:false,disableFontFace:true,maxImageSize:20000000,
    // A failed logo decoder must not truncate the remaining page operators.
    disableAutoFetch:true,stopAtErrors:doc.only});
  try{
    const book=await task.promise;
    const layers=new Map(),first=images.length,omit=new Set(),keys=new Map(),captions=new Map();
    for(let page=1;page<=book.numPages&&!cancelled;page++){
      $('status').textContent=doc.name+' · '+page+' / '+book.numPages;
      let pg;
      try{
        pg=await book.getPage(page);
        let operators;
        const opsForPage=()=>operators??=pg.getOperatorList({annotationMode:lib.AnnotationMode.DISABLE});
        try{
          const {items}=await pg.getTextContent();
          const fonts=new Map();
          const missing=items.filter(x=>/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(x.str));
          if(missing.length){
            try{
              await opsForPage();
              for(const {fontName} of missing)if(pg.commonObjs.has(fontName))fonts.set(fontName,pg.commonObjs.get(fontName));
            }catch{doc.errors++;}
          }
          const pageText=pdfText(items,fonts);
          scanText(doc.stats,pageText,page);
          captions.set(page,captionHints(items.map(i=>i.str).join(' ')));
        }catch{doc.stats.missed++;}
        if(doc.limit||doc.only)continue;
        const {fnArray:fn,argsArray:args}=await opsForPage();
        let c=new DOMMatrix();
        const stack=[];
        for(let k=0;k<fn.length&&!cancelled&&!doc.limit;k++){
          if(fn[k]===ops.save){stack.push(c);continue;}
          if(fn[k]===ops.restore){c=stack.pop()||new DOMMatrix();continue;}
          if(fn[k]===ops.transform){c=c.multiply(new DOMMatrix(args[k]));continue;}
          if(fn[k]===ops.paintFormXObjectBegin){
            stack.push(c);
            if(args[k][0])c=c.multiply(new DOMMatrix(args[k][0]));
            continue;
          }
          if(fn[k]===ops.paintFormXObjectEnd){c=stack.pop()||new DOMMatrix();continue;}
          if(fn[k]!==ops.paintImageXObject && fn[k]!==ops.paintInlineImageXObject && fn[k]!==ops.paintImageXObjectRepeat)continue;
          try{
            const im=await pdfObject(pg,args[k][0]);
            if(im && Math.min(im.width,im.height)<64){doc.skips++;continue;}
            const src=bitmap(im);
            const margin=marginKey(pg,c);
            const cache=im.ref&&[im.ref,margin,pg.view.join(',')].join(':');
            let key=cache?keys.get(cache):undefined;
            if(key===undefined){
              key=margin?'margin'+margin+artworkKey(src):faintLayer(src,pg)?'layer'+artworkKey(src):'';
              if(cache)keys.set(cache,key);
            }
            if(key&&!layers.has(key))layers.set(key,{pages:new Set(),copies:[]});
            const layer=layers.get(key);
            if(layer){
              layer.pages.add(page);
              if(layer.pages.size>=3){
                const prop=margin?'headers':'overlays';
                doc[prop]=(doc[prop]||0)+layer.copies.length+1;
                for(const copy of layer.copies){
                  omit.add(copy);pixels-=copy.w*copy.h;
                  copy.g=copy.small=copy.color=copy.url=null;
                }
                layer.copies.length=0;
                continue;
              }
            }
            const image=add(doc,src,page);
            if(image&&layer)layer.copies.push(image);
          }catch{doc.errors++;}
        }
      }catch{doc.errors++;}finally{pg?.cleanup();}
    }
    if(omit.size){
      images=images.filter(image=>!omit.has(image));
      doc.count=0;
      for(let i=first;i<images.length;i++)images[i].id=++doc.count;
    }
    for(const [page,hints] of captions){
      const list=images.slice(first).filter(im=>im.page===page&&Math.max(im.w,im.h)>=160);
      if(list.length===hints.length)list.forEach((im,j)=>im.caption=hints[j]);
    }
  }finally{await task?.destroy();task=null;}
}
function makeDoc(name){
  const d={name,count:0,errors:0,skips:0}; docs.push(d);return d;
}
function examples(){
  // Synthetic texture with one flipped region and one rotated copy.
  let seed=593;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const a=canvas(390,240),ctx=a.getContext('2d');
  ctx.fillStyle='#163d4a';ctx.fillRect(0,0,390,240);
  for(let i=0;i<980;i++){
    ctx.fillStyle=['#ec9f68','#60bea9','#095263','#9ce6d8','#516c91'][i%5];
    ctx.beginPath();ctx.ellipse(rand()*390,rand()*240,rand()*8+2,rand()*3+1,rand()*3,0,Math.PI*2);ctx.fill();
  }
  // Include fine texture in the demo before copying the region.
  const frame=ctx.getImageData(0,0,a.width,a.height);
  for(let i=0;i<frame.data.length;i+=4){
    const grain=(rand()-.5)*48;
    for(let j=0;j<3;j++)frame.data[i+j]+=grain;
  }
  ctx.putImageData(frame,0,0);
  ctx.save();ctx.translate(0,220);ctx.scale(1,-1);ctx.drawImage(a,18,24,112,105,240,24,112,105);ctx.restore();
  add(makeDoc('Sample-A.png'),a,1);
  const b=canvas(240,390),other=b.getContext('2d');
  other.translate(240,0);other.rotate(Math.PI/2);other.drawImage(a,0,0);
  add(makeDoc('Sample-B.png'),b,1);
  const c=canvas(380,152),pan=c.getContext('2d');
  pan.fillStyle='white';pan.fillRect(0,0,c.width,c.height);
  pan.fillStyle='#dde4e1';pan.fillRect(20,18,340,48);
  for(let i=0;i<6;i++){
    pan.fillStyle='rgba(21,54,55,'+(.25+.7*rand())+')';
    pan.beginPath();pan.ellipse(48+56*i,41+rand()*6,18+rand()*7,4+rand()*6,rand()*.2,0,Math.PI*2);pan.fill();
  }
  pan.translate(380,0);pan.scale(-1,1);pan.drawImage(c,20,18,340,48,20,86,340,48);
  add(makeDoc('Sample-C.png'),c,1);
}
function compare(){
  return new Promise((resolve,reject)=>{
    const url=moduleURL($('engine').textContent);
    const worker=new Worker(url);
    const finish=()=>{worker.terminate();URL.revokeObjectURL(url);runner=null;};
    runner=()=>{finish();resolve();};
    worker.onerror=()=>{finish();reject(Error('worker'));};
    worker.onmessage=({data})=>{
      if(data.n){$('progress').value=data.n;return;}
      hits=data.hits;saturated=data.saturated;
      images.forEach((im,i)=>{
        im.panels=data.panels[i];
        const doc=docs[im.doc];doc.panels=(doc.panels||0)+im.panels.length;
      });
      finish();resolve();
    };
      const list=images.map(({w,h,g,small,color})=>({w,h,g,small,color}));
      worker.postMessage(list,list.flatMap(im=>[im.g.buffer,im.small.buffer,im.color.buffer]));
  });
}
async function start(files,isDemo=false){
  if(busy||report||aiBusy)return;
  const only=$('statsOnly').checked;
  const list=[...files].filter(f=>/\.(pdf|csv|txt|tsv|xlsx)$/i.test(f.name)||(!only&&/\.(png|jpe?g|webp)$/i.test(f.name)));
  if(!list.length&&!isDemo){$('status').textContent=tr('No supported files for this mode.','所选模式下没有支持的文件。');return;}
  reset();busy=true;demo=isDemo;cancelled=false;words();
  $('results').replaceChildren();$('progress').hidden=false;$('progress').max=list.length||1;$('progress').value=0;
  $('secondary').hidden=true;
  try{
    if(demo){if(!only)examples();statsDemo();}
    for(const f of list){
      if(cancelled)break;
      const d=makeDoc(f.webkitRelativePath||f.name);
      $('status').textContent=d.name;
      d.pdf=/\.pdf$/i.test(f.name);
      d.workbook=/\.xlsx$/i.test(f.name);
      if(d.pdf||/\.(csv|tsv|txt)$/i.test(f.name))d.stats=newStats();
      d.only=d.workbook||only||(!d.pdf&&!!d.stats);
      if(!d.only&&(images.length>=LIMIT||pixels>=PIXELS))d.limit=true;
      if(!d.limit||d.pdf)try{await extract(f,d);}catch(e){d.errors++;d.locked=e?.name==='PasswordException';}
      $('progress').value=docs.length;
      await nextFrame();
    }
    if(!cancelled&&images.length){
      $('status').textContent=tr('Matching figures…','正在比对图片…');
      $('progress').max=images.length;$('progress').value=0;await compare();
    }
  }catch{failure='engine';}
  finally{
    if(cancelled){reset();failure='stopped';}
    busy=false;$('progress').hidden=true;words();draw();
  }
  if(visionMode==='localDeep')await runLocalDeep();
}
function coverage(d){
  const parts=d.only?[]:[d.count+tr(' images',' 张图片')];
  if(d.rng)parts.push(tr('Sequences · ','序列核查 · ')+rngSummary(d.rng));
  if(d.stats){
    if(d.pdf)parts.push(d.stats.pages+tr(' pages with text',' 页有文字'),d.stats.missed+tr(' pages missing text',' 页无可用文字'));
    parts.push(d.stats.rows.length+tr(' checks',' 条复算'),d.stats.tables.length+tr(' table checks',' 项表格核查'),d.stats.values.length+tr(' decimals',' 个小数'));
    if(d.stats.limited)parts.push(tr('statistics truncated','统计已截断'));
  }
  if(d.panels!=null)parts.push(d.panels+tr(' panel regions',' 个分图区域'));
  if(d.limit)parts.push(tr('batch limit reached','达到批次上限'));
  if(d.locked)parts.push(tr('password required','需要密码'));
  else if(d.errors)parts.push(d.errors+tr(' read errors',' 处读取失败'));
  if(d.skips)parts.push(d.skips+tr(' small images skipped',' 张小图跳过'));
  if(d.overlays)parts.push(d.overlays+tr(' recurring translucent layers excluded',' 个反复出现的半透明图层已排除'));
  if(d.headers)parts.push(d.headers+tr(' recurring margin images excluded',' 张重复页眉或页脚图片已排除'));
  if(!d.count&&!d.only)parts.push(tr('no figure check','未检查图片'));
  else if(d.limit||d.errors||d.skips)parts.push(tr('partial','仅部分检查'));
  return '<div class="line"><span>'+escapeHTML(d.name)+'</span><span class="'+((!d.count&&!d.only)||d.limit||d.errors||d.stats?.limited||d.stats?.missed?'issue':'')+'">'+parts.join(' · ')+'</span></div>';
}
function side(im,box,label,angle=0){
  const [x,y,w,h]=box||[0,0,im.w,im.h];
  const mark=box?'<span class="box" style="left:'+100*x/im.w+'%;top:'+100*y/im.h+'%;width:'+100*w/im.w+'%;height:'+100*h/im.h+'%;transform:rotate('+angle+'deg)"></span>':'';
  return '<div><div class="label">'+label+' · '+escapeHTML(docs[im.doc].name)+'</div><div class="field"><div><img alt="'+label+'" src="'+im.url+'">'+mark+'</div></div><div class="meta">'+tr('Page ','页 ')+im.page+' · '+tr('Image ','图片 ')+im.id+' · '+im.w+' × '+im.h+(box?' · ('+Math.round(x)+', '+Math.round(y)+')':'')+'</div></div>';
}
const trans=[[1,0,0,1],[-1,0,0,1],[1,0,0,-1],[-1,0,0,-1],[0,1,1,0],[0,1,-1,0],[0,-1,1,0],[0,-1,-1,0]];
function card(m,id){
  const a=images[m.a],b=images[m.b],el=document.createElement('article');
  const scope=a.doc!==b.doc?tr('Across files','跨文件'):m.a===m.b?tr('Within one image','同图内部'):tr('Within file','同一文件');
  const transform=(zh?['原方向','左右翻转','上下翻转','旋转 180°','主对角镜像','顺时针 90°','逆时针 90°','副对角镜像']:['Unchanged','Horizontal flip','Vertical flip','180°','Diagonal flip','90° clockwise','90° counterclockwise','Anti-diagonal flip'])[m.t];
  const regions=[[m.boxA,m.boxB,m.r],...(m.evidence||[])];
  const size=m.lanes?tr('Strip · '+m.lanes+' candidate lanes','条带 · '+m.lanes+' 个候选泳道'):m.panel?tr('Panel ','分图 ')+m.panel[0]+' ↔ '+m.panel[1]:m.boxA?tr('Local ','局部 ')+Math.round(m.boxA[2])+' → '+Math.round(m.boxB[2])+' px':tr('Whole image','整图');
  const rotation=m.deg?(m.deg>0?tr(' + CW ',' + 顺时针 '):tr(' + CCW ',' + 逆时针 '))+Math.abs(m.deg)+'°':'';
  const picker=m.panel?'<div class="meta">'+tr('Edge correlation ','边缘相关 ')+m.edge.toFixed(3)+tr(' · Residual correlation ',' · 去除行列趋势后 ')+m.texture.toFixed(3)+'</div>':m.boxA?'<label>'+tr('Location ','核对位置 ')+'<select>'+regions.map((p,i)=>'<option>'+(i+1)+' / '+regions.length+' · r = '+p[2].toFixed(4)+'</option>').join('')+'</select></label><br>':'';
  el.className='card';
  el.innerHTML='<div class="bar"><span>'+scope+' · '+size+' · '+transform+rotation+'</span><span class="score">r = '+m.r.toFixed(4)+'</span></div><div class="pair"></div><div class="inspect"><canvas width="200" height="200"></canvas><div>'+picker+tr('Compare aligned areas','对齐区域叠加比较')+'<br>A <input type="range" aria-label="A / B" value="50"> B<div class="meta">'+tr('Check group labels, shared controls and figure credits.','对照原文核实组别、共用对照与图片来源。')+'</div></div><button></button></div>';
  let first,second,boxA,boxB;
  const slider=el.querySelector('input'), ctx=el.querySelector('canvas').getContext('2d');
  if(m.guided||usesModel()&&m.ai||visionMode==='deep'&&m.confirmed){
    const tag=document.createElement('div');tag.className='aiNote';
    tag.textContent=[m.flow?(m.flowKind==='dots'?tr('Local · dot density similarity','本地 · 流式点云密度相似'):tr('Local · histogram profile similarity','本地 · 流式直方图轮廓相似')):m.sweep?tr('Independent local search in deep mode','深度模式 · 本地独立搜索'):m.expanded?tr('Local panel search within the suggested figures','建议组图内本地逐分图匹配'):m.guided?tr('Proposed by Gemini · checked against pixels','Gemini 提议 · 本地像素验证通过'):
      visionMode==='deep'&&m.confirmed?tr('Also found by guided search','深度搜索也命中此处'):'',
      usesModel()&&m.ai?tr('Gemini suggests ','Gemini 建议 · ')+decisionLabel(m.ai):'',
      usesModel()&&keepSequence(m)?tr('Check groups and times. Surrounding details also align.','周围细节也吻合，请核对组别和时间点。'):'',
      m.flow?tr('Changes ','变化趋势 ')+m.edge.toFixed(3)+tr(' · local residual ',' · 局部残差 ')+m.texture.toFixed(3)+tr('. Check gates and shared controls.','。请检查设门和共用对照。'):
      m.guided?tr('Edges ','边缘 ')+m.edge.toFixed(3)+tr(' · residual ',' · 去行列趋势后 ')+m.texture.toFixed(3):''].filter(Boolean).join(' · ');
    el.querySelector('.pair').before(tag);
  }
  // Preserve the aspect of a strip on screen, including transposed matches.
  if(m.reason||m.context!=null||m.lanes){
    const note=document.createElement('div');note.className='meta';
    note.textContent=[whySecondary(m.reason),m.context!=null?tr('Surrounding correlation ','周边相关 ')+m.context.toFixed(3):'',
      m.lanes&&!m.panel?tr('Lane residual correlation ','泳道残差相关 ')+m.texture.toFixed(3):''].filter(Boolean).join(' · ');
    el.querySelector('.pair').before(note);
  }
  if(m.panel||m.lanes||m.guided){
    const ratio=m.boxB[2]/m.boxB[3];
    ctx.canvas.width=Math.round(200*Math.max(1,Math.min(5,ratio)));
    ctx.canvas.height=Math.round(200*Math.max(1,Math.min(3,1/ratio)));
    ctx.canvas.style.cssText='width:min(100%,'+Math.min(600,ctx.canvas.width)+'px);height:auto';
  }
  function paint(){
    if(!first.naturalWidth||!second.naturalWidth)return;
    ctx.save();
    ctx.scale(ctx.canvas.width/200,ctx.canvas.height/200);
    ctx.translate(100,100);ctx.transform(...trans[m.t],0,0);
    ctx.drawImage(first,...(boxA||[0,0,a.w,a.h]),-100,-100,200,200);
    ctx.restore();ctx.save();ctx.scale(ctx.canvas.width/200,ctx.canvas.height/200);ctx.globalAlpha=+slider.value/100;
    if(m.deg){
      const [x,y,w,h]=boxB;
      ctx.translate(100,100);ctx.rotate(-m.deg*Math.PI/180);
      ctx.scale(200/w,200/h);ctx.drawImage(second,-x-w/2,-y-h/2);
    }else ctx.drawImage(second,...(boxB||[0,0,b.w,b.h]),0,0,200,200);
    ctx.restore();
  }
  const select=el.querySelector('select');
  function show(){
    [boxA,boxB]=regions[select?.selectedIndex??0];
    el.querySelector('.pair').innerHTML=side(a,boxA,'A')+side(b,boxB,'B',m.deg);
    [first,second]=el.querySelectorAll('img');
    for(const img of [first,second]){
      img.onload=paint;
      img.onclick=()=>img.closest('.field').classList.toggle('expanded');
    }
    paint();
  }
  if(select)select.onchange=show;
  slider.oninput=paint;show();
  const btn=el.querySelector('button');
  function mark(){
    el.classList.toggle('checked',done.has(id));
    btn.textContent=done.has(id)?tr('Reviewed · Undo','已复核 · 撤销'):tr('Mark reviewed','标为已复核');
  }
  btn.onclick=()=>{if(done.has(id))done.delete(id);else done.add(id);mark();};mark();
  return el;
}
function overview(results,open,selected){
  const available=images.filter(im=>im.panels?.length&&im.url);
  const count=images.reduce((sum,im)=>sum+(im.panels?.length||0),0);
  $('status').textContent+=' · '+count+tr(' panel regions checked',' 个分图区域参与比对');
  if(!available.length)return;
  const section=document.createElement('details');section.className='overview';
  section.innerHTML='<summary>'+tr('Inspect panel boundaries','查看自动分图边界')+'</summary><p>'+
    tr('Numbers are assigned within each image. Orange result boxes show the sampled interiors. Whole and local checks still run independently.',
       '编号仅用于定位，按每张图片单独分配。结果里的橙框是实际比较的内区。整图与局部检查仍独立运行。')+
    (report?tr(' Reports only include previews for matches.',' 报告仅保留参与匹配的图片预览。'):'')+
    '</p><select aria-label="'+tr('Image with panels','选择分图来源')+'"></select><div class="field expanded"></div>';
  const menu=section.querySelector('select'),field=section.querySelector('.field');
  for(const im of available){
    const item=document.createElement('option');
    item.textContent=docs[im.doc].name+tr(' · Page ',' · 页 ')+im.page+tr(' · Image ',' · 图片 ')+im.id+' ('+im.panels.length+')';
    menu.append(item);
  }
  menu.selectedIndex=Math.min(selected,available.length-1);
  function show(){
    const im=available[menu.selectedIndex];
    const holder=document.createElement('div'),img=new Image();
    img.alt=docs[im.doc].name;img.src=im.url;holder.append(img);
    for(const [i,[x,y,w,h]] of im.panels.entries()){
      const label=document.createElement('span');
      label.className='boundary';label.textContent=String(i+1);
      label.style.cssText='left:'+100*x/im.w+'%;top:'+100*y/im.h+'%;width:'+100*w/im.w+'%;height:'+100*h/im.h+'%';
      holder.append(label);
    }
    field.replaceChildren(holder);
  }
  menu.onchange=show;section.ontoggle=()=>{if(section.open)show();};
  results.append(section);section.open=open;
}
function draw(){
  const cuts=cutSettings();
  $('cuts').hidden=!cuts.byType;
  $('flowLabel').hidden=!cuts.byType||!usesSweep()||!hits.some(m=>m.flow);
  $('extraLabel').hidden=$('extraHint').hidden=!cuts.byType||!usesSweep();
  for(const id of ['slider','lbl','val'])$(id).hidden=cuts.byType;
  $('secondary').hidden=true;
  $('val').textContent=(+$('slider').value/100).toFixed(2);
  if(busy||aiBusy)return;
  const results=$('results');
  const open=results.querySelector('details')?.open;
  const expanded=results.querySelector('.overview')?.open??false;
  const selected=results.querySelector('.overview select')?.selectedIndex??0;
  results.replaceChildren();
  if(failure==='engine')$('status').textContent=tr('Comparison failed. Try a smaller batch in a current desktop browser.','比对失败，请用新版桌面浏览器缩小批次重试。');
  else if(failure==='stopped')$('status').textContent=tr('Stopped. No results kept.','已停止，未保留结果。');
  else if(!docs.length)$('status').textContent=tr('PDF · JPEG · PNG · WebP · TXT · CSV · TSV · XLSX   /   Each scan replaces the previous results.','PDF · JPEG · PNG · WebP · TXT · CSV · TSV · XLSX　/　新一轮检查会替换当前结果。');
  else $('status').textContent=(demo?tr('Synthetic demo · ','合成示例 · '):'')+(docs.every(d=>d.only)
    ?tr('Statistics only · Images skipped','仅检查统计 · 已跳过图片')
    :docs.length+tr(' files · ',' 个文件 · ')+images.length+tr(' extracted images · ',' 张已提取图片 · ')+docs.filter(d=>!d.count&&!d.only).length+tr(' failed image extractions',' 个文件未提取到可用图片'));
  if(!docs.length)return;
  results.innerHTML='<details '+((open??docs.some(d=>(!d.count&&!d.only)||d.errors||d.limit||d.stats?.limited||d.stats?.missed))?'open':'')+'><summary>'+tr('Coverage by file','逐份查看检查范围')+'</summary><div class="coverage">'+docs.map(coverage).join('')+'</div></details>';
  if(failure||!images.length)return;
  overview(results,expanded,selected);
  const selectedHits=[],globalCut=+$('slider').value;
  let secondary=0;
  hits.forEach((m,i)=>{
    if(!inVisionMode(m))return;
    if(m.r+1e-7<(cuts.byType?matchCut(m,cuts):globalCut)/100)return;
    if(m.reason||deprioritized(m)){secondary++;if(!cuts.showSecondary)return;}
    selectedHits.push(i);
  });
  if(visionMode!=='local')selectedHits.sort((i,j)=>priority(hits[i])-priority(hits[j])||hits[j].r-hits[i].r);
  $('secondary').hidden=!secondary&&!cuts.showSecondary;
  $('secondaryLabel').textContent=tr('Include lower-priority matches ('+secondary+')','同时显示 '+secondary+' 条低优先级匹配');
  const n=selectedHits.length;
  const h=document.createElement('h2');
  h.textContent=n?tr('Review queue · ','待复核线索 · ')+n:secondary?tr('Only lower-priority matches','仅有低优先级匹配'):tr('No matches above this threshold','当前阈值下未发现匹配');results.append(h);
  const note=document.createElement('p');
  note.textContent=tr('Check the source before interpreting a match. A clear screen cannot establish reliability.','请结合原文判断相似区域。未检出匹配也不能证明论文可靠。');
  if(saturated)note.textContent+=tr(' Some repeated patterns or results reached the search limit. Split the batch for a deeper check.',' 部分重复模式或结果达到搜索上限，建议分批检查。');
  results.append(note);
  if(usesSweep()){
    const hidden=hits.filter((m,i)=>m.guided&&inVisionMode(m)&&!selectedHits.includes(i)).length;
    if(hidden){
      const show=document.createElement('button');
      show.textContent=tr('See all candidates at 0.80 · '+hidden+' hidden deep matches','以 0.80 展开全部候选 · 含 '+hidden+' 条未显示的深度匹配');
      show.onclick=()=>{setCuts({showSecondary:true});$('slider').value=80;pageSize=10;draw();};
      results.append(show);
    }
  }
  for(const i of selectedHits.slice(0,pageSize))results.append(card(hits[i],i));
  if(n>pageSize){
    const more=document.createElement('button');more.textContent=tr('Show 10 more','再显示 10 条');
    more.onclick=()=>{pageSize+=10;draw();};results.append(more);
  }
}
function download(name,html){
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));
  a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}
$('offline').onclick=()=>download('BeforeYouCite-v0.14.0.html',initial);
$('save').onclick=()=>{
  const used=[...new Set(hits.flatMap(m=>[m.a,m.b]))];
  const data={settings:statSettings(),cuts:cutSettings(),zh,docs,demo,saturated,failure,threshold:$('slider').value,done:[...done],
    visionMode,aiSummary,
    images:images.map(({url,g,small,color,caption,...im},i)=>({...im,url:used.includes(i)?url:''})),
    hits};
  const copy=new DOMParser().parseFromString(initial,'text/html');
  for(const id of ['pdf','pdfWorker','engine','rngEngine','saved'])copy.getElementById(id)?.remove();
  const script=copy.createElement('script');script.id='saved';
  script.textContent='window.savedReview='+JSON.stringify(data).replace(/</g,'\\u003c')+';';
  copy.body.insertBefore(script,copy.body.querySelector('script'));
  download('BeforeYouCite-report.html','<!doctype html>\n'+copy.documentElement.outerHTML);
};
$('stop').onclick=()=>{if(aiBusy){aiAbort?.abort();return;}cancelled=true;runner?.();task?.destroy().catch(()=>{});};
$('clear').onclick=()=>{$('paste').value='';reset();words();draw();};
$('lang').onclick=()=>{
  zh=!zh;
  if(!report)try{localStorage.setItem('beforeyoucite.lang',zh?'zh':'en');}catch{}
  words();draw();
};
$('slider').oninput=()=>{pageSize=10;draw();};
for(const id of ['byType','stripCut','regionCut','wholeCut','extraCut','flowCut','showSecondary'])$(id).onchange=()=>{pageSize=10;draw();};
$('reset').onclick=()=>{$('slider').value=92;setCuts({byType:visionMode!=='local'});pageSize=10;draw();};
$('demo').onclick=()=>start([],true);
$('choose').onclick=()=>$('pick').click();$('folder').onclick=()=>$('dir').click();
for(const id of ['pick','dir']) $(id).onchange=e=>{start(e.target.files);e.target.value='';};
document.ondragover=e=>e.preventDefault();document.ondrop=e=>e.preventDefault();
$('drop').ondragover=e=>{e.preventDefault();$('drop').classList.add('over');};
$('drop').ondragleave=()=>$('drop').classList.remove('over');
$('drop').ondrop=e=>{e.preventDefault();$('drop').classList.remove('over');start(e.dataTransfer.files);};
setCuts(report?.cuts);
if(report){
  ({docs,images,hits,saturated,demo,failure}=report);done=new Set(report.done);
  $('slider').value=report.threshold;setStatSettings(report.settings);
}
words();draw();
