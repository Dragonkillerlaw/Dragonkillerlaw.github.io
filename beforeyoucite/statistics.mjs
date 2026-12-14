import {scanTables} from './tables.mjs';
// Survival probabilities via incomplete beta and gamma. Evaluate small tails directly.
function logGamma(z){
  const c=[676.5203681218851,-1259.1392167224028,771.3234287776531,-176.6150291621406,
    12.507343278686905,-0.13857109526572012,9.984369578019572e-6,1.5056327351493116e-7];
  if(z<0.5)return logGamma(z+1)-Math.log(z);
  let s=0.99999999999980993;
  for(let i=0;i<c.length;i++)s+=c[i]/(z+i);
  return 0.9189385332046727+(z-0.5)*Math.log(z+6.5)-(z+6.5)+Math.log(s);
}
const safe=x=>Math.abs(x)<1e-290?1e-290:x;
function beta(x,a,b){
  if(x<=0||x>=1)return x;
  if(x>(a+1)/(a+b+2))return 1-betaDirect(1-x,b,a);
  return betaDirect(x,a,b);
}
function betaDirect(x,a,b){
  const factor=Math.exp(logGamma(a+b)-logGamma(a)-logGamma(b)+a*Math.log(x)+b*Math.log1p(-x))/a;
  let c=1,d=1/safe(1-(a+b)*x/(a+1)),h=d;
  for(let m=1;m<=10000;m++){
    const k=a+2*m;
    for(const t of [m*(b-m)*x/((k-1)*k),-(a+m)*(a+b+m)*x/(k*(k+1))]){
      d=1/safe(1+t*d);c=safe(1+t/c);h*=c*d;
    }
    if(Math.abs(c*d-1)<1e-13)return h*factor;
  }
  return NaN;
}
function gammaQ(a,x){
  if(!x)return 1;
  const factor=Math.exp(a*Math.log(x)-x-logGamma(a));
  if(x<a+1){
    let term=1/a,sum=term;
    for(let i=1;i<=10000;i++){
      term*=x/(a+i);sum+=term;
      if(term<sum*1e-14)return 1-sum*factor;
    }
  }else{
    let b=x+1-a,c=1e290,d=1/b,h=d;
    for(let i=1;i<=10000;i++){
      const t=i*(a-i);b+=2;
      d=1/safe(b+t*d);c=safe(b+t/c);h*=c*d;
      if(Math.abs(c*d-1)<1e-13)return h*factor;
    }
  }
  return NaN;
}
export function probability(kind,x,a,b){
  if(kind==='F')return beta(b/(b+a*x),b/2,a/2);
  if(kind==='t')return beta(a/(a+x*x),a/2,.5);
  if(kind==='r')return beta(1-x*x,a/2,.5);
  if(kind==='Z')return gammaQ(.5,x*x/2);
  return gammaQ(a/2,x/2);
}
const digits=s=>s.split('.')[1]?.length||0;
const margin=s=>.5*10**-digits(s);
// Font subset codes vary between PDFs. Only use a glyph name from that font's Encoding.
const mathGlyphs=new Map(Object.entries({
  H11005:'=',H11002:'−',H11021:'<',H11022:'>',H9273:'χ',H11003:'×',H11006:'±',
  equal:'=',minus:'−',less:'<',greater:'>',lessequal:'≤',greaterequal:'≥',chi:'χ',plusminus:'±'
}));
export function pdfText(items,fonts){
  return items.map(item=>{
    const str=item.str.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffd]/g,c=>{
      const font=fonts.get(item.fontName);
      const glyph=font?.differences?.get?.(c.charCodeAt(0));
      if(!glyph||(/^H\d/.test(glyph)&&!/GreekwithMathPi/i.test(font.name)))return c;
      return mathGlyphs.get(glyph)??c;
    });
    return str+(item.hasEOL?'\n':'');
  }).join('');
}
// Scientific notation keeps the printed mantissa for rounding. Accept a PDF superscript
// flattened to 10-6, but never consume just the "10" of an unsupported exponent.
const testRE=/(?<![\w.])(?:(F|t|r|[χΧx]\s*(?:²|\^?2)|chi[- ]?(?:square[d]?|2))\s*[(\[]\s*([\dlI]+(?:\.\d+)?)\s*(?:[,;，]\s*([\dlI]+(?:\.\d+)?))?\s*(?:[,;，]\s*N\s*=\s*\d+)?\s*[)\]]|(z))\s*=\s*([+-]?\s*(?:\d*\.\d+|\d+))\s*[,;，；]?\s*p\s*(<=|>=|[=<>≤≥])\s*(10\s*\^?\s*-\s*\d+|(?:\d*\.\d+|\d+)(?:\s*(?:e|[×x*]\s*10\s*\^?)\s*[+-]?\s*\d+)?)(?![\w%]|\.\d|\s*(?:[×x*]\s*10|\^|[⁻⁺]))/gi;
function pNumber(token){
  const v=token.replace(/\s/g,'').replace(/^10\^?-(\d+)$/,'1e-$1').replace(/[×x*]10\^?/i,'e');
  const [mantissa,exponent]=v.toLowerCase().split('e');
  return {v:Number(v),half:margin(mantissa)*10**Number(exponent||0)};
}
const pending=new WeakMap();
function acrossPage(s,text,page){
  const prev=pending.get(s);
  pending.delete(s);
  const end=text.slice(-155).match(/(?:^|[^\w])((?:(?:[Ftr]|[χx]2|χ²|chi[- ]?(?:square|2))\s*[(\[][^)\]\n]{1,60}[)\]]|z)\s*=\s*[+-]?\s*[\d.]+[,;，；]?)\s*$/i);
  if(end)pending.set(s,{page,head:end[1]});
  if(prev?.page!==page-1||s.rows.length>=2000)return;
  // Skip page furniture or an intervening table. Only a standalone continuation
  // at the beginning of a line can complete the last statistic on the previous page.
  const start=text.slice(0,1800);
  const cont=start.match(/^[ \t]*p\s*[=<>≤≥]/im);
  if(!cont||/(?:\b[Ftr]\s*\([^)]{1,50}\)\s*=|\bz\s*=)/i.test(start.slice(0,cont.index)))return;
  const joined=prev.head+' '+start.slice(cont.index,cont.index+120);
  const m=joined.matchAll(testRE).next().value;
  if(m&&m.index===0){
    s.rows.push({...checkTest(m),loc:prev.page,endPage:page});
    const v=s.values.at(-1);
    if(v?.loc===prev.page&&prev.head.replace(/[,;，；]$/,'').endsWith(v.value))s.values.pop();
  }
}
function checkTest(m){
  const [,symbol,df1,df2,z,value,op,p]=m;
  const kind=z?'Z':symbol.length>1?'χ²':symbol.toLowerCase()==='f'?'F':symbol.toLowerCase();
  const repair=v=>v?Number(v.replace(/[lI]/g,'1')):NaN;
  const a=repair(df1),b=repair(df2),x=+value.replace(/\s/g,'');
  const {v:reported,half}=pNumber(p);
  const row={raw:m[0],kind,status:'unknown'};
  if(/[lI]/.test((df1||'')+(df2||'')))row.repaired=[a,...(df2?[b]:[])];
  if(!Number.isFinite(reported)||!Number.isFinite(half)||half===0)return row;
  if((!z&&(!(a>0)||a>1e6))||(kind==='F'?!(b>0)||b>1e6:!!df2)||
     reported>1||Math.abs(x)>1e8||(kind==='r'&&Math.abs(x)>1)||
     (['F','χ²'].includes(kind)&&x<0))return row;
  const calc=v=>probability(kind,v,a,b);
  const lo=calc(Math.min(kind==='r'?1:Infinity,Math.abs(x)+margin(value)));
  const hi=calc(Math.max(0,Math.abs(x)-margin(value)));
  const expected=calc(Math.abs(x));
  if(![lo,hi,expected].every(Number.isFinite)||lo>hi+1e-10)return row;
  Object.assign(row,{lo,hi,expected});
  const context=m.input.slice(Math.max(0,m.index-90),m.index+m[0].length+65);
  if(/one[- ]?(?:tail|side)|single[- ]tail|adjusted|corrected|permutation|bonferroni|单侧|单尾|校正|置换/i.test(context))return row;
  const err=Math.max(reported,lo)*2e-12;
  const less=['<','≤','<='].includes(op);
  const ok=op==='='?lo<=reported+half+err&&hi>=reported-half-err:
    less?(op==='<'?lo<reported:lo<=reported+err):(op==='>'?hi>reported:hi>=reported-err);
  row.status=ok?'ok':'mismatch';
  row.op=op;row.p=reported;
  return row;
}
export function statusAt(row,alpha){
  if(row.status!=='mismatch'||!row.op)return row.status;
  const {lo,hi,p,op}=row;
  const sig=op==='='?p<alpha:['<','≤','<='].includes(op)?
    (p<alpha||(op==='<'&&p===alpha)?true:null):p>=alpha?false:null;
  return (sig===true&&lo>=alpha)||(sig===false&&hi<alpha)?'changed':'mismatch';
}
// Allow both rounding tie conventions. A possible total does not validate the data.
export function integerCheck(n,value,percent){
  const x=Number(value),unit=(percent?100:1)/n;
  if(!Number.isInteger(n)||n<1||n>1e8||!/^[-+]?(?:\d*\.\d+|\d+)$/.test(value)||
     !Number.isSafeInteger(Math.round(x/unit))||percent&&(x<0||x>100))return {status:'unknown'};
  const total=Math.round(x/unit);
  const ok=Math.abs(total*unit-x)<=margin(value)+1e-12*Math.max(1,Math.abs(x));
  return {status:ok?'ok':'mismatch',total,near:[Math.floor(x/unit)*unit,Math.ceil(x/unit)*unit]};
}
const pairRE=/(?<!\w)n\s*=\s*(\d+)\s*[,;，；]\s*(?:(mean|M|均值|平均值)\s*[:=：]\s*)?([-+]?(?:\d*\.\d+|\d+))([ \t]*%)?(?!\w|\.\d)/gi;
const decimalRE=/(?<![\w.])[-+]?\d*\.(\d+)(?!\w|\.\d)([ \t]*%)?/g;
export function newStats(){
  return {rows:[],tables:[],values:[],pages:0,missed:0,limited:false};
}
function collect(s,raw,loc,column=0){
  for(const m of raw.matchAll(decimalRE)){
    if(s.values.length>=50000){s.limited=true;break;}
    if(/(?:\bp\s*[=<>≤≥]+|doi[/: ]*|https?:\/\/\S*)\s*$/i.test(raw.slice(Math.max(0,m.index-45),m.index)))continue;
    s.values.push({value:m[0],fraction:m[1],percent:!!m[2],loc,column});
  }
}
function fields(line,delimiter){
  const cells=[''];let quoted=false;
  for(const ch of line){
    if(ch==='"')quoted=!quoted;
    else if(ch===delimiter&&!quoted)cells.push('');
    else cells[cells.length-1]+=ch;
  }
  return quoted?[]:cells;
}
export function scanText(s,input,page=0,format='text'){
  const text=input.replace(/[−–﹣]/g,'-').replace(/[％＝＜＞，（）]/g,x=>String.fromCharCode(x.charCodeAt(0)-65248))
    .replace(/(?:10)[⁻⁺][⁰¹²³⁴⁵⁶⁷⁸⁹]+/g,x=>'10^'+(x[2]==='⁻'?'-':'+')+[...x.slice(3)].map(c=>'⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)).join(''))
    .replace(/\r\n?/g,'\n');
  if(!text.trim()){s.missed++;return;}
  s.pages++;
  if(s.limited)return;
  if(page)acrossPage(s,text,page);
  scanTables(s,text,page,format,fields);
  let index=0,line=1;
  function location(i){
    if(page)return page;
    for(;index<i;index++)if(text[index]==='\n')line++;
    return line;
  }
  const chunks=[];let offset=0;
  for(const m of text.matchAll(testRE)){
    if(s.rows.length>=2000){s.limited=true;break;}
    s.rows.push({...checkTest(m),loc:location(m.index)});
    chunks.push(text.slice(offset,m.index),m[0].replace(/[^\n]/g,' '));offset=m.index+m[0].length;
  }
  index=0;line=1;
  for(const m of text.matchAll(pairRE)){
    if(s.rows.length>=2000){s.limited=true;break;}
    if(!m[2]&&!m[4])continue;
    const percent=!!m[4];
    s.rows.push({raw:m[0],kind:percent?'%':'GRIM',loc:location(m.index),...integerCheck(+m[1],m[3],percent)});
  }
  if(format==='csv'||format==='tsv'){
    const lines=text.split('\n');
    for(let i=0;i<lines.length&&!s.limited;i++){
      const cells=fields(lines[i],format==='csv'?',':'\t');
      for(const [j,cell] of cells.entries()){
        if(/^[-+]?\d*\.\d+\s*%?$/.test(cell.trim()))collect(s,cell.trim(),i+1,j+1);
      }
    }
  }else{
    chunks.push(text.slice(offset));
    const lines=chunks.join('').split('\n');
    for(let i=0;i<lines.length&&!s.limited;i++)collect(s,lines[i],page||i+1);
  }
}
export function suffixGroups(s,width=2,minN=20,share=20,minDistinct=3){
  const groups=new Map();
  for(const item of s.values){
    const {fraction,column,percent}=item,precision=fraction.length;
    if(precision<width)continue;
    const key=[column,percent,precision].join('/');
    if(!groups.has(key))groups.set(key,{precision,column,percent,n:0,bins:new Map()});
    const g=groups.get(key),tail=fraction.slice(-width);
    if(!g.bins.has(tail))g.bins.set(tail,{tail,items:[]});
    g.bins.get(tail).items.push(item);g.n++;
  }
  for(const g of groups.values()){
    g.bins=[...g.bins.values()].sort((a,b)=>b.items.length-a.items.length||a.tail.localeCompare(b.tail));
    for(const bin of g.bins){
      const numbers=new Set(bin.items.map(x=>Number.parseFloat(x.value)));
      bin.distinct=numbers.size;
      bin.concentrated=g.n>=minN&&bin.items.length>=2&&100*bin.items.length>=share*g.n;
      bin.flag=bin.concentrated&&bin.distinct>=minDistinct;
    }
    g.flag=g.bins.some(bin=>bin.flag);
  }
  return [...groups.values()].sort((a,b)=>Number(b.flag)-Number(a.flag)||b.n-a.n);
}
