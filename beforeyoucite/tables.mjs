// Compact evidence is saved with the report. Parsing state stays local to this document.
const tableState=new WeakMap();
const tableNum=/^[-+]?(?:\d*\.)?\d+$/;
const countNum=x=>/^\d+$/.test(x)&&+x>0&&+x<=1e8;
const rounding=x=>0.5*10**-(x.split('.')[1]?.length||0);
const showNum=x=>String(+x.toPrecision(8));
const meanCells=/([-+]?(?:\d*\.)?\d+)\s*±\s*(?:\d*\.)?\d+/g;
const countCells=/(?<![\d./])(\d+)\s*\(\s*(\d*\.\d+|\d+)\s*(%?)\s*\)/g;
const beginTable=/^(?:table\s*[sS]?\d+[.:\s]|table\s*[sS]?\d+$|表\s*\d+)/i;

function record(s,kind,loc,raw,formula,bad,ref=0){
  if(s.tables.length>=2500){s.tablesLimited=true;return;}
  s.tables.push({kind,loc,raw:raw.slice(0,280),formula,bad,ref});
}
function proportion(s,loc,raw,x,n,p,kind='ratio',ref=0){
  if(!countNum(String(n))||!Number.isSafeInteger(+x)||+x<0||!tableNum.test(p)||+p<0||+p>100)return;
  const val=100*x/n;
  // A denominator recovered from a different table is only an upper bound.
  // Attrition can increase a proportion but cannot make it smaller.
  if(kind==='bound'&&val<+p-rounding(p))return;
  record(s,kind,loc,raw,x+' / '+n+' × 100 = '+showNum(val)+'% ↔ '+p+'%',
    Math.abs(val-p)>rounding(p)+1e-9||+x>n,ref);
}
function difference(s,loc,raw,start,end,delta,col='',ref=0){
  if(![start,end,delta].every(x=>tableNum.test(x)&&Number.isFinite(+x)))return;
  const change=end-start;
  record(s,'change',loc,raw,col+end+' − ('+start+') = '+showNum(change)+' ↔ '+delta,
    Math.abs(change-delta)>rounding(start)+rounding(end)+rounding(delta)+1e-9,ref);
}
function bounds(s,loc,raw,lo,hi){
  if(!tableNum.test(lo)||!tableNum.test(hi))return;
  record(s,'ci',loc,raw,'CI  ['+lo+', '+hi+']',+lo>+hi);
}
function sheet(s,lines,delimiter,fields){
  const heads=fields(lines[0],delimiter).map(x=>x.trim().toLowerCase().replace(/[\s_()-]+/g,''));
  const col=(...names)=>heads.findIndex(x=>names.includes(x));
  const n=col('n','total','samplesize','denominator','总人数','样本量','分母');
  const x=col('count','events','cases','人数','例数','分子');
  const p=col('%','percent','percentage','百分比','比例','比例%');
  const a=col('baseline','initial','before','pre','初始均值','基线','初始');
  const b=col('final','after','post','followup','最终均值','最终','随访');
  const c=col('change','delta','difference','diff','变化','差值','变化值');
  const l=col('lower','cilower','下限'),u=col('upper','ciupper','上限');
  for(let i=1;i<lines.length&&!s.tablesLimited;i++){
    const cells=fields(lines[i],delimiter).map(x=>x.trim());
    if(cells.length!==heads.length)continue;
    if(n>=0&&x>=0&&p>=0&&/^\d+$/.test(cells[x]))
      proportion(s,i+1,heads[x]+' / '+heads[n],cells[x],cells[n],cells[p].replace(/%$/,'').trim());
    if(a>=0&&b>=0&&c>=0)difference(s,i+1,[heads[a],heads[b],heads[c]].join(' · '),cells[a],cells[b],cells[c]);
    if(l>=0&&u>=0)bounds(s,i+1,'CI',cells[l],cells[u]);
  }
}
function samples(line){
  const matches=[...line.matchAll(/\bn\s*(?:=|¼|:)\s*(\d{1,3}(?:[ ,]\d{3})+|\d+)\s*(?=[),;\s]|$)/gi)];
  const sizes=matches.map(m=>+m[1].replace(/[ ,]/g,''));
  if(!sizes.length&&/^(?:number of (?:patients|participants|subjects|cases)|sample sizes?|样本量|人数)\s+\d+(?:\s+\d+)*$/i.test(line))
    sizes.push(...line.match(/\d+/g).map(Number));
  if(!sizes.length||sizes.length>30||sizes.some(n=>!countNum(String(n))))return;
  return {sizes,labels:matches.map(m=>line.slice(0,m.index).trim().replace(/\($/,'').trim().split(/\s+/).pop().toLowerCase())};
}
function analyzeCounts(s,lines,page,state){
  let header,percent=false;
  const pending=[];
  for(const [idx,line] of lines.entries()){
    const loc=page||idx+1;
    if(s.tablesLimited)break;
    if(beginTable.test(line)){header=null;percent=false;}
    if(/^(?:percentage|proportion)s?\b|\(\s*%\s*\)|百分比/i.test(line))percent=true;
    const head=samples(line);
    if(head&&(head.sizes.length>=2||/^.{0,32}[(]?n\s*=\s*\d+\s*\)?$/i.test(line))){
      if(header&&!header.bound&&!header.rows.length&&head.sizes.length===1&&
          idx-header.idx<=3&&header.sizes.length<30){
        header.sizes.push(head.sizes[0]);header.idx=idx;continue;
      }
      header={...head,loc,idx,rows:[],bound:false};
      pending.push(header);
      if(head.labels.length>=2&&new Set(head.labels).size===head.labels.length){
        head.labels.forEach((label,j)=>{
          if(label.length<3||!/^\p{L}[\p{L}\d®-]+$/u.test(label))return;
          state.labels.set(label,{n:head.sizes[j],loc});
        });
      }
      continue;
    }
    if(percent&&state.labels.size&&line.length<160){
      const names=line.toLowerCase().split(/\s+/);
      if(names.length>=2&&names.every(n=>state.labels.has(n))){
        const refs=names.map(n=>state.labels.get(n));
        if(refs.every(r=>r.loc===refs[0].loc)){
          header={sizes:refs.map(r=>r.n),loc:refs[0].loc,idx,rows:[],bound:true};
          pending.push(header);continue;
        }
      }
    }
    for(const m of line.matchAll(/(?<![\d./])(\d+)\s*\/\s*(\d+)\s*\(\s*(\d*\.?\d+)\s*%\s*\)/g))
      proportion(s,loc,line,m[1],m[2],m[3]);
    if(!header||idx-header.idx>100||line.length>550||!line.includes('(')||line.includes('±'))continue;
    const cells=[...line.matchAll(countCells)];
    if(cells.length!==header.sizes.length||!(percent||cells.every(c=>c[3])))continue;
    if(/mean|std\.?|standard deviation|均值|\bSD\b/i.test(line))continue;
    header.rows.push({cells,loc,line});
  }
  for(const h of pending){
    const valid=h.sizes.map((n,j)=>h.rows.reduce((v,r)=>{
      const [,x,p]=r.cells[j];
      return v+(+x>0&&Math.abs(100*x/n-p)<=rounding(p)+1e-9?1:0);
    },0));
    for(const r of h.rows){
      r.cells.forEach(([,x,p,mark],j)=>{
        if(h.bound?valid[j]<3:!mark&&!valid[j]&&!/n\s*\(\s*%\s*\)/i.test(r.line))return;
        proportion(s,r.loc,r.line,x,h.sizes[j],p,h.bound?'bound':'header',h.loc);
      });
    }
  }
}

function analyzeMeans(s,lines,page,state){
  let head=null,ci=false,section=0;
  const phaseRows=new Map();
  for(let i=0;i<lines.length&&!s.tablesLimited;i++){
    const line=lines[i].replace(/(\d),(?=\d{3}(?:\.\d+)?\s*±)/g,'$1'),loc=page||i+1;
    if(beginTable.test(line)){head=null;ci=false;section++;phaseRows.clear();}
    if(/^(?:Lower\s+Upper|下限\s+上限)$/i.test(line)&&
       /(?:\bCI\b|confidence interval|置信区间)/i.test(lines.slice(Math.max(0,i-10),i).join(' ')))ci=true;
    const h=samples(line);
    if(h?.sizes.length>=2)head={...h,loc,i};
    if(!line.includes('±'))continue;
    const cells=[...line.matchAll(meanCells)];
    if(!cells.length)continue;
    if(ci&&cells.length===2){
      const last=cells[1];
      const tail=line.slice(last.index+last[0].length).trim().split(/\s+/);
      if(tail.length===4&&tableNum.test(tail[0]))bounds(s,loc,line,tail[1],tail[2]);
    }
    const label=line.slice(0,cells[0].index).trim();
    const phase=label.match(/^(.*?)\s+(baseline|initial|final|change|基线|最终|变化)$/i);
    if(phase){
      const variable=phase[1].toLowerCase(),key=phase[2].toLowerCase();
      const values=cells.map(m=>m[1]);
      // A PDF cell may also have a second line for a median and interquartile range.
      if(head&&values.length===1){
        for(let j=i+1;j<Math.min(i+head.sizes.length*3,lines.length)&&values.length<head.sizes.length;j++){
          const rest=lines[j];
          if(/^[+-]?\d*\.?\d+\s*\(/.test(rest)||!rest)continue;
          if(!/^[+-]?\d*\.?\d+\s*±/.test(rest))break;
          values.push(...[...rest.matchAll(meanCells)].map(m=>m[1]));
        }
      }
      if(head&&values.length!==head.sizes.length)continue;
      if(!phaseRows.has(variable))phaseRows.set(variable,{});
      const a=phaseRows.get(variable);
      if(['baseline','initial','基线'].includes(key))a.start={values,loc};
      else if(['final','最终'].includes(key))a.end=values;
      else if(a.start&&a.end&&a.start.values.length===values.length&&a.end.length===values.length){
        values.forEach((v,j)=>difference(s,loc,phase[1],a.start.values[j],a.end[j],v,'#'+(j+1)+'  ',a.start.loc));
        phaseRows.delete(variable);
      }
    }else if(head&&i-head.i<80&&cells.length===head.sizes.length&&label.length>=3&&label.length<=110){
      // Compare alternative partitions only for equal totals and repeated variable labels.
      const total=head.sizes.reduce((a,b)=>a+b);
      const mean=cells.reduce((v,m,j)=>v+head.sizes[j]*Number(m[1]),0)/total;
      const error=cells.reduce((v,m,j)=>v+head.sizes[j]*rounding(m[1]),0)/total;
      const key=total+'|'+label.toLowerCase();
      const prior=state.means.get(key);
      const part=head.sizes.join('/');
      if(prior&&prior.part!==part&&(prior.page!==page||section!==prior.section)&&page-prior.page<=2){
        record(s,'partition',loc,label+' · '+prior.data+' ↔ '+cells.map(c=>c[1]).join(' / '),
          'N = '+total+' · '+prior.part+' → '+showNum(prior.mean)+' ↔ '+part+' → '+showNum(mean),
          Math.abs(mean-prior.mean)>error+prior.error+1e-9,prior.loc);
      }
      if(state.means.size<1500)state.means.set(key,{loc,mean,error,part,page,section,data:cells.map(c=>c[1]).join(' / ')});
    }
  }
}
export function scanTables(s,text,page,format,fields){
  if(s.tablesLimited)return;
  if(!tableState.has(s))tableState.set(s,{labels:new Map(),means:new Map()});
  const state=tableState.get(s);
  const lines=text.split('\n');
  if(format==='csv'||format==='tsv'){
    sheet(s,lines,format==='csv'?',':'\t',fields);
    return;
  }
  const clean=lines.map(l=>l.trim().replace(/([+-])\s+(?=\d)/g,'$1').replace(/[ \t]+/g,' '));
  analyzeCounts(s,clean,page,state);
  if(text.includes('±'))analyzeMeans(s,clean,page,state);
}
