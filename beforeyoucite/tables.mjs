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
// A single result represents one variable in one group. Keep the printed
// values so a reader can distinguish small differences from column misalignment.
const summaryNames={
  min:['min','minimum','最小','最小值'],q1:['q1','p25','25%','25th','第一四分位数','下四分位数'],
  median:['median','med','md','mdn','q2','p50','50%','50th','中位数','中位值'],
  q3:['q3','p75','75%','75th','第三四分位数','上四分位数'],max:['max','maximum','最大','最大值'],
  mean:['mean','m','average','avg','均值','平均','平均值'],
  sd:['sd','std','stddev','stddeviation','standarddeviation','标准差']
};
const summaryAlias=new Map(Object.entries(summaryNames).flatMap(([k,vs])=>vs.map(v=>[v,k])));
const summaryKey=s=>summaryAlias.get(s.toLowerCase().replace(/[\s()._-]/g,''));
const orderKeys=['min','q1','median','q3','max'];
const summaryLabel={min:'Min',q1:'Q1',median:'Median',q3:'Q3',max:'Max',mean:'Mean',sd:'SD'};

function summaryPlan(keys){
  const used=keys.filter(Boolean);
  if(!used.length)return;
  const repeat=used.indexOf(used[0],1);
  const width=repeat<0?used.length:repeat;
  if(used.length%width||new Set(used.slice(0,width)).size!==width||
    used.some((k,i)=>k!==used[i%width]))return;
  if(!used.includes('sd')&&orderKeys.filter(k=>used.includes(k)).length<2&&
     !(used.includes('mean')&&(used.includes('min')||used.includes('max'))))return;
  const groups=[];
  let i=0;
  keys.forEach((key,col)=>{
    if(!key)return;
    if(i++%width===0)groups.push([]);
    groups.at(-1).push({col,key});
  });
  return groups;
}
function checkSummary(s,loc,label,cells,plan){
  for(const [j,columns] of plan.entries()){
    if(s.tablesLimited)break;
    const values={};
    const units=new Set();
    for(const {col,key} of columns){
      const v=cells[col];
      if(!v||/^(?:-|—|n\/?a|nan|\.{1,3})$/i.test(v))continue;
      const n=v.replace(/%$/,'');
      if(!tableNum.test(n)||!Number.isFinite(+n)){units.add('invalid');break;}
      values[key]=n;
      units.add(v.endsWith('%')?'%':'');
    }
    if(units.size!==1||units.has('invalid'))continue;
    const unit=[...units][0],keys=orderKeys.filter(k=>k in values);
    const desc=k=>summaryLabel[k]+' '+values[k]+unit;
    const failures=[],rules=[];
    const compare=(a,b)=>{
      if(+values[a]>+values[b])failures.push(desc(a)+' > '+desc(b));
    };
    if(keys.length>1){
      rules.push(keys.map(k=>summaryLabel[k]).join(' ≤ '));
      // Include non-adjacent violations, e.g. a median below the minimum.
      for(let a=0;a<keys.length;a++)for(let b=a+1;b<keys.length;b++)compare(keys[a],keys[b]);
    }
    if('mean' in values&&('min' in values||'max' in values)){
      rules.push(['min','mean','max'].filter(k=>k in values).map(k=>summaryLabel[k]).join(' ≤ '));
      if('min' in values)compare('min','mean');
      if('max' in values)compare('mean','max');
    }
    if('sd' in values){
      rules.push('SD ≥ 0');
      if(+values.sd<0)failures.push(desc('sd')+' < 0');
    }
    if(!rules.length)continue;
    const group=j+1;
    const raw=[label.slice(0,100),plan.length>1?'#'+group:'',Object.keys(values).map(desc).join(' · ')].filter(Boolean).join(' · ');
    const item={kind:'descriptive',loc,raw,formula:(failures.length?failures:rules).join('  ·  '),
      bad:!!failures.length,group,values,unit};
    if(s.tables.length>=2500){s.tablesLimited=true;break;}
    s.tables.push(item);
  }
}

// Accept regular rows only. Never carry a heading across pages or silently
// shift a short row to another group. Unlabelled trailing numbers are ambiguous.
function summaryHeading(line){
  if(line.length>360||!/(?:\b(?:min(?:imum)?|max(?:imum)?|median|p(?:25|50|75)|q[123]|s\.?d|std|deviation)\b|25%|75%|50%|四分位|中位|标准差|最[大小])/i.test(line))return;
  const parts=line.replace(/\b(?:standard|std\.?)\s+dev(?:iation)?\b/ig,'stddev')
    .replace(/\bt\s*\(\d+\)/ig,'t').replace(/\badjusted p\b/ig,'p')
    .replace(/\bcohen[’']s d\b/ig,'effect').split(/\s+/);
  let first=parts.findIndex(x=>summaryKey(x));
  if(first>0&&/^(?:n|count|样本量)$/i.test(parts[first-1]))first--;
  if(first<0||first>6||parts.slice(0,first).some(x=>tableNum.test(x)))return;
  const keys=parts.slice(first).map(summaryKey);
  for(let i=0;i<keys.length;i++){
    if(!keys[i]&&!/^(?:n|count|α|iqr|se|t\d*|f|p|ηp2|effect|lower|upper|variance|样本量)$/i.test(parts[first+i]))return;
  }
  if(keys.filter(Boolean).length<2&&!(keys.includes('sd')&&
      (first===0||/^(?:variable|measure|name|item|变量|指标|项目)$/i.test(parts.slice(0,first).join(' ')))))return;
  const plan=summaryPlan(keys);
  if(!plan)return;
  return {plan,width:keys.length,parts:parts.slice(first),keys};
}
function analyzeSummaries(s,lines,page){
  let header;
  for(const [i,line] of lines.entries()){
    if(s.tablesLimited)return;
    if(!line)continue;
    if(beginTable.test(line)||/^(?:https?:|doi:|note[:.]|注[:：])/i.test(line)){header=null;continue;}
    const h=summaryHeading(line);
    if(h){header={...h,i};continue;}
    if(!header||i-header.i>100||line.length>650)continue;
    const {plan,width,parts,keys}=header;
    const tokens=line.replace(/([<>])\s+(?=\d|\.)/g,'$1').split(/\s+/);
    const statStart=parts.findIndex(x=>/^(?:t\d*|f|p)$/i.test(x));
    if(statStart>=0&&tokens.at(-1).toLowerCase()==='ns'&&keys.slice(statStart).every(k=>!k)){
      tokens.pop();
      if(tokens.at(-1)==='-')tokens.pop();
      tokens.push(...Array(width-statStart).fill('-'));
    }
    if(tokens.length<width)continue;
    const cells=tokens.slice(-width),prefix=tokens.slice(0,-width);
    // An unlabelled count column before the first statistic is only safe
    // if the heading declares it. Do not consume an extra numeric cell.
    const label=prefix.join(' ');
    const plainLabel=label.replace(/\bn\s*=\s*\d+\b/gi,'');
    if(prefix.length>24||plainLabel.split(/\s+/).some(x=>tableNum.test(x))||
       /(?:^|\s)[[(][+-]?\d*\.?\d+[\])](?:$|\s)/.test(plainLabel))continue;
    if(cells.some((x,j)=>!keys[j]&&!/^(?:[<>]?[+-]?\d*\.?\d+\**|-|n\/?a|\d*\.?\d+[-–]\d*\.?\d+)$/i.test(x)))continue;
    if(cells.some((x,j)=>keys[j]&&!/^(?:[+-]?\d*\.?\d+%?|-|—|n\/?a)$/i.test(x)))continue;
    checkSummary(s,page||i+1,label,cells,plan);
  }
}


function sheet(s,lines,delimiter,fields){
  const heads=fields(lines[0],delimiter).map(x=>x.trim().toLowerCase().replace(/[\s_()-]+/g,''));
  const summary=summaryPlan(heads.map(summaryKey));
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
    if(summary)checkSummary(s,i+1,summaryKey(heads[0])?'':cells[0],cells,summary);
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
  // Preserve a standalone dash as a missing cell instead of making the
  // next column negative. Other readers retain their existing sign repair.
  analyzeSummaries(s,lines.map(l=>l.trim()),page);
  if(text.includes('±'))analyzeMeans(s,clean,page,state);
}
