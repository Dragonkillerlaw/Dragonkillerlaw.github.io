// Read only the small, internal XML parts needed for literal numeric series.
// Never open relationship URLs, expand an archive on disk or evaluate formulas.
const rngBookLimit=(ok)=>{if(!ok)throw new RangeError('XLSX size or complexity limit');};
const rngBookCheck=(ok)=>{if(!ok)throw new Error('Invalid or unsupported XLSX');};

function rngBookArchive(bytes){
  const src=ArrayBuffer.isView(bytes)?new Uint8Array(bytes.buffer,bytes.byteOffset,bytes.byteLength):new Uint8Array(bytes);
  const mb=1024*1024,n=src.length;
  rngBookLimit(n<=16*mb);
  const view=new DataView(src.buffer,src.byteOffset,n);
  const u16=p=>view.getUint16(p,true),u32=p=>view.getUint32(p,true);
  const decode=new TextDecoder('utf-8',{fatal:true});
  let end=n-22;
  while(end>=Math.max(0,n-65557)&&(u32(end)!==0x06054b50||end+22+u16(end+20)!==n))end--;
  rngBookCheck(end>=Math.max(0,n-65557)&&!u32(end+4)&&u16(end+8)===u16(end+10));
  const count=u16(end+10),directory=u32(end+16),files=new Map();
  rngBookLimit(count<=512);
  rngBookCheck(directory+u32(end+12)===end);
  let pos=directory,total=0;
  for(let j=0;j<count;j++){
    rngBookCheck(pos+46<=end&&u32(pos)===0x02014b50);
    const flags=u16(pos+8),method=u16(pos+10),crc=u32(pos+16),packed=u32(pos+20),size=u32(pos+24);
    const len=u16(pos+28),local=u32(pos+42);
    rngBookLimit((total+=size)<=32*mb&&len<=1024);
    rngBookCheck(!u16(pos+34)&&!(flags&0x41)&&(method===0||method===8)&&local+30<=directory);
    const name=decode.decode(src.subarray(pos+46,pos+46+len));
    rngBookCheck(name&&!files.has(name)&&!/^\/|[\\:\x00]|(?:^|\/)\.\.?(?:\/|$)/.test(name));
    rngBookCheck(u32(local)===0x04034b50&&u16(local+6)===flags&&u16(local+8)===method&&u16(local+26)===len);
    const start=local+30+len+u16(local+28);
    rngBookCheck(start+packed<=directory&&decode.decode(src.subarray(local+30,local+30+len))===name);
    files.set(name,{start,method,crc,packed,size});
    pos+=46+len+u16(pos+30)+u16(pos+32);
  }
  rngBookCheck(pos===end);
  const table=Uint32Array.from({length:256},(_,x)=>{
    for(let k=0;k<8;k++)x=(x>>>1)^(x&1?0xedb88320:0);
    return x;
  });
  const seen=new Set();
  async function xml(name,root){
    rngBookCheck(files.has(name)&&!seen.has(name));
    seen.add(name);
    const {start,method,crc,packed,size}=files.get(name);
    rngBookLimit(size<=8*mb);
    let raw=src.subarray(start,start+packed);
    if(method===8){
      // Check each chunk before appending; declared ZIP sizes are untrusted.
      const reader=new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
      raw=new Uint8Array(size);
      let filled=0;
      for(;;){
        const {done,value}=await reader.read();
        if(done)break;
        if(filled+value.length>size){await reader.cancel();rngBookLimit(false);}
        raw.set(value,filled);filled+=value.length;
      }
      rngBookCheck(filled===size);
    }
    rngBookCheck(raw.length===size);
    let sum=-1;
    for(const b of raw)sum=(sum>>>8)^table[(sum^b)&255];
    rngBookCheck((~sum>>>0)===crc);
    const text=decode.decode(raw);
    rngBookCheck(!/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(text));
    let tags=0;
    for(let k=text.indexOf('<');k!==-1;k=text.indexOf('<',k+1))rngBookLimit(++tags<=550000);
    const element=new DOMParser().parseFromString(text,'application/xml').documentElement;
    rngBookCheck(element?.localName===root);
    return element;
  }
  return {files,xml};
}

// Keep discontinuities without allocating intervening rows in sparse sheets.
export function rngXlsxSeries(sheet,entries){
  const byCol=new Map();
  for(const {col,row,text,value} of entries){
    let state=byCol.get(col);
    if(!state){
      let letter='';
      for(let k=col;k>0;k=Math.floor((k-1)/26))letter=String.fromCharCode(65+(k-1)%26)+letter;
      state={letter,header:'',cells:[],run:0,max:0,last:0};
      byCol.set(col,state);
    }
    if(text&&!state.last)state.header=text.replace(/\s+/g,' ').trim().slice(0,160);
    if(!Number.isFinite(value))continue;
    if(state.last&&row!==state.last+1){state.cells.push(null);state.run=0;}
    state.cells.push({at:state.letter+row,value});state.last=row;
    state.max=Math.max(state.max,++state.run);
  }
  return [...byCol].sort(([a],[b])=>a-b).filter(([,s])=>s.max>=12)
    .map(([,s])=>({sheet,label:s.letter+(s.header?' · '+s.header:''),cells:s.cells}));
}

export function rngXlsxDateFormat(id,code){
  if(code==null)return id>=14&&id<=22||id>=27&&id<=36||id>=45&&id<=47||id>=50&&id<=58||id>=71&&id<=81;
  // Ignore quoted units, escaped characters, colours, conditions and locales.
  rngBookLimit(code.length<=1024);
  const fmt=code.replace(/"[^"]*"|[\\_*]./g,'');
  return /\[(?:h+|m+|s+|\$-f[48]00)\]/i.test(fmt)||/[ymdhs]/i.test(fmt.replace(/\[[^\]]*\]/g,''));
}

export async function readRngXlsx(bytes){
  const {files,xml}=rngBookArchive(bytes);
  const kids=(el,name)=>Array.from(el.children).filter(c=>c.localName===name);
  const first=(el,name)=>kids(el,name)[0];
  const attr=(el,k)=>el.getAttribute(k);
  const yes=(el,k)=>/^(1|true)$/i.test(attr(el,k));
  const zero=(el,k)=>el.hasAttribute(k)&&Number(attr(el,k))===0;
  const integer=(v,max)=>{
    rngBookCheck(/^\d+$/.test(v)&&Number(v)<=max);
    return +v;
  };
  const address=ref=>{
    const m=/^([A-Z]{1,3})([1-9]\d{0,6})$/i.exec(ref);
    rngBookCheck(m);
    let col=0;
    for(const c of m[1].toUpperCase())col=26*col+c.charCodeAt(0)-64;
    rngBookCheck(col<=16384&&+m[2]<=1048576);
    return [col,+m[2]];
  };
  const textOf=el=>Array.from(el.children).map(c=>c.localName==='t'?c.textContent:
    c.localName==='r'?first(c,'t')?.textContent||'':'').join('');
  const workbook=await xml('xl/workbook.xml','workbook');
  const relationships=await xml('xl/_rels/workbook.xml.rels','Relationships');
  const sheets=new Map(),parts={styles:'xl/styles.xml',sharedStrings:'xl/sharedStrings.xml'};
  for(const r of kids(relationships,'Relationship')){
    const type=(attr(r,'Type')||'').split('/').pop();
    if(!['worksheet','styles','sharedStrings'].includes(type))continue;
    const target=attr(r,'Target')||'';
    rngBookCheck(!attr(r,'TargetMode')||attr(r,'TargetMode')==='Internal');
    const path=target.startsWith('/')?target.slice(1):'xl/'+target;
    rngBookCheck(/^xl\/[\w./ -]+\.xml$/i.test(path)&&files.has(path));
    if(type==='worksheet'){
      const id=attr(r,'Id');rngBookCheck(id&&!sheets.has(id));sheets.set(id,path);
    }else parts[type]=path;
  }
  const strings=[];
  if(files.has(parts.sharedStrings)){
    const sst=await xml(parts.sharedStrings,'sst');
    for(const item of kids(sst,'si')){
      rngBookLimit(strings.length<100000);
      strings.push(textOf(item).slice(0,512));
    }
  }
  const dateStyles=new Set();
  let styleCount=1;
  if(files.has(parts.styles)){
    const styles=await xml(parts.styles,'styleSheet'),codes=new Map();
    const formats=first(styles,'numFmts'),xfs=first(styles,'cellXfs'),bases=first(styles,'cellStyleXfs');
    const inherited=bases?kids(bases,'xf').map(f=>+attr(f,'numFmtId')):[];
    if(formats)for(const f of kids(formats,'numFmt'))codes.set(+attr(f,'numFmtId'),attr(f,'formatCode'));
    if(xfs)kids(xfs,'xf').forEach((f,i)=>{
      styleCount=i+1;
      const base=inherited[+attr(f,'xfId')]??0;
      const id=/^(0|false)$/i.test(attr(f,'applyNumberFormat'))?base:+(attr(f,'numFmtId')??base);
      if(rngXlsxDateFormat(id,codes.get(id)))dateStyles.add(i);
    });
  }
  let budget=100000,formulaBudget=100000;
  function* entries(ws){
    const columns=new Map(),sheetData=first(ws,'sheetData');
    rngBookCheck(sheetData);
    let colBudget=32768;
    for(const cols of kids(ws,'cols'))for(const col of kids(cols,'col')){
      const lo=integer(attr(col,'min'),16384),hi=integer(attr(col,'max'),16384);
      rngBookCheck(lo>=1&&hi>=lo);rngBookLimit((colBudget-=hi-lo+1)>=0);
      const hidden=yes(col,'hidden')||zero(col,'width');
      for(let i=lo;i<=hi;i++)columns.set(i,{hidden,style:attr(col,'style')});
    }
    const format=first(ws,'sheetFormatPr'),zeroHeight=format&&yes(format,'zeroHeight');
    // Array formulas can have cached numeric cells with no formula tag.
    const cached=new Set();
    for(const f of sheetData.getElementsByTagNameNS('*','f')){
      const ref=attr(f,'ref');
      if(!ref)continue;
      const [from,to]=ref.split(':'),[x,y]=address(from),[u,v]=address(to||from);
      rngBookCheck(x<=u&&y<=v);
      rngBookLimit((formulaBudget-=(u-x+1)*(v-y+1))>=0);
      for(let j=y;j<=v;j++)for(let i=x;i<=u;i++)cached.add(j*16384+i);
    }
    let row=0;
    for(const r of kids(sheetData,'row')){
      const number=integer(attr(r,'r')??row+1,1048576);
      rngBookCheck(number>row);row=number;
      const hidden=yes(r,'hidden')||zero(r,'ht')||zeroHeight&&!yes(r,'customHeight');
      let col=0;
      for(const c of kids(r,'c')){
        rngBookLimit(--budget>=0);
        const ref=attr(c,'r'),[index,at]=ref?address(ref):[col+1,row];
        rngBookCheck(index>col&&index<=16384&&at===row);col=index;
        if(hidden||columns.get(col)?.hidden||first(c,'f')||cached.has(row*16384+col))continue;
        const type=attr(c,'t')||'n',raw=first(c,'v')?.textContent.trim()||'';
        if(type==='s'||type==='inlineStr'||type==='str'){
          const inline=first(c,'is');
          const text=type==='s'?strings[integer(raw,99999)]:type==='str'?raw:inline?textOf(inline):'';
          if(text)yield {col,row,text};
        }else if(type==='n'&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?$/.test(raw)){
          const style=attr(c,'s')??attr(r,'s')??columns.get(col)?.style??0;
          if(!dateStyles.has(integer(style,styleCount-1)))yield {col,row,value:Number(raw)};
        }
      }
    }
  }
  const columns=[],list=first(workbook,'sheets');
  rngBookCheck(list);
  const items=kids(list,'sheet');
  rngBookLimit(items.length<=64);
  for(const s of items){
    if(attr(s,'state')&&attr(s,'state')!=='visible')continue;
    const id=Array.from(s.attributes).find(a=>a.localName==='id')?.value;
    if(!sheets.has(id))continue; // e.g. chart sheets
    const sheet=attr(s,'name');
    rngBookCheck(sheet&&sheet.length<=128);
    columns.push(...rngXlsxSeries(sheet,entries(await xml(sheets.get(id),'worksheet'))));
  }
  return {columns,limited:false};
}
