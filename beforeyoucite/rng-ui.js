const rngScope=/* RNG SCOPE */;
const rngExample='Simulation\n13.3810514076\n9.06812525892\n10.06564032736\n10.81503256599\n8.42215394275\n10.00413114581\n9.99821922828\n6.49055138731\n12.03531601133\n11.20099703184\n8.74914205207\n9.65690347761\n11.01059874839\n9.47728716962\n9.51450184265\n7.09351717502';
$('tryRng').onclick=()=>{
  const rows=rngExample.split('\n');
  $('paste').value=rows.map((v,i)=>v+'\t'+(!i?'One changed cell':i===8?'-'+v:v)).join('\n');
  $('format').value='tsv';
  checkPaste(true,'Sample-simulation.tsv');
};
function rngWorkerCheck(columns){
  return new Promise((resolve,reject)=>{
    const url=moduleURL($('rngEngine').textContent);
    let worker;
    const finish=(value,failed=false)=>{
      runner=null;worker?.terminate();URL.revokeObjectURL(url);
      if(failed)reject(Error('Sequence comparison unavailable'));
      else resolve(value);
    };
    try{
      worker=new Worker(url);
      runner=()=>finish(null);
      worker.onmessage=e=>finish(e.data);
      worker.onerror=worker.onmessageerror=()=>finish(null,true);
      worker.postMessage(columns);
    }catch{finish(null,true);}
  });
}
async function checkSequences(doc,source){
  const empty={hits:[],checked:0,near:[],nearChecked:0,limited:false};
  let data;
  try{
    if(doc.workbook){
      if(source.size>16*1024*1024)throw RangeError();
      data=await readRngXlsx(await source.arrayBuffer());
    }else data=source;
  }catch(e){
    doc.rng={...empty,error:e instanceof RangeError?'size':'format'};return;
  }
  if(cancelled)return;
  const {columns,limited}=data;
  if(!columns.length){doc.rng={...empty,limited};return;}
  $('status').textContent=doc.name+tr(' · Comparing number sequences…',' · 正在核对数字序列…');
  try{
    const scan=await rngWorkerCheck(columns);
    if(scan){
      // A truncated text record cannot establish either end of a complete run.
      if(limited){scan.near=[];scan.nearChecked=0;}
      doc.rng={...scan,limited:limited||scan.limited};
    }
  }catch{doc.rng={...empty,error:'worker'};}
}
function rngSummary(s){
  if(s.error==='size')return tr('Workbook exceeds reading limits. Export one sheet as CSV.','工作簿超过读取上限，请将单张表导出为 CSV。');
  if(s.error==='format')return tr('Cannot read this workbook. Use an unencrypted .xlsx or CSV.','无法读取工作簿，请使用未加密的 .xlsx 或 CSV。');
  if(s.error)return tr('Sequence check failed. Try the offline app in a current browser.','序列核查失败，请在新版浏览器中尝试离线版。');
  const msg=s.checked||s.nearChecked?s.checked+tr(' strict windows',' 个严格核查窗口')+
    tr(' · full runs checked ',' · 核查完整列段 ')+s.nearChecked+' · '+rngCounts(s.hits.length,s.near.length):
    tr('No eligible run. Use at least 12 consecutive high-precision numbers. Two-decimal summaries may be skipped.','无符合条件的片段。请提供同一列中至少 12 个连续的高精度数值。仅保留两位小数的表格可能无法核查。');
  return msg+(s.limited?tr(' · Partial scan. Check limits and split the table.',' · 仅部分核查，请检查格式、上限或分表重试。'):'');
}
function rngCounts(n,near){
  return tr('Strict matches ','严格吻合 ')+n+tr(' · One discrepancy ',' · 仅一处不符 ')+near;
}
function rngRule(h){
  const compact=v=>String(Number(v.toPrecision(10)));
  return compact(h.shift)+' '+(h.scale<0?'−':'+')+' '+compact(Math.abs(h.scale))+tr(' × reference value',' × 参考值');
}
function showSequence(parent,h,strict=[]){
  const points=h.points,checkCount=points.length-5;
  const odd=points[h.mismatchIndex];
  const title=[h.sheet,h.label,points[0].at+'–'+points.at(-1).at].filter(Boolean).join(' · ');
  const card=node('section',parent,'',odd?'rngHit rngNear':'rngHit');
  node('h3',card,title);
  if(odd){
    node('div',card,tr('Fitted on 5 values. Of the next '+checkCount+', '+(checkCount-1)+' agree. Check the original record at '+odd.at+'.',
      '用前 5 个数拟合，随后 '+checkCount+' 个数中有 '+(checkCount-1)+' 个吻合。请核对原始记录中的 '+odd.at+'。'));
    const diff=node('div',card,'','rngDiff');
    node('span',diff,odd.at+' · '+tr('Observed ','原值 ')+odd.observed);
    node('span',diff,tr('Predicted ','复算值 ')+odd.predicted);
    node('span',diff,tr('Absolute error ','绝对误差 ')+Math.abs(odd.observed-odd.predicted).toPrecision(6));
    const overlap=strict.find(v=>v.sheet===h.sheet&&v.label===h.label&&v.generator===h.generator&&v.seed===h.seed&&
      v.offset-v.start===h.offset-h.start&&v.points.some(p=>p.at===odd.at));
    if(overlap){
      const range=overlap.points[0].at+'–'+overlap.points.at(-1).at;
      node('p',card,tr('This cell also fits the shorter run '+range+'. Each run uses its own first five values for both the fit and tolerance. Check the two ranges separately.',
        '这个数在较短的 '+range+' 片段内仍符合容许误差。每个片段按自己的前 5 个值拟合并确定误差限，请分开核对。'));
    }
  }else node('div',card,tr('Rule estimated from 5 values. The next '+checkCount+' agree within tolerance.',
    '用前 5 个数拟合，随后 '+checkCount+' 个数逐项吻合，均在误差范围内。'));
  node('div',card,h.generator+tr(' · seed ',' · 种子 ')+h.seed+
    tr(' · draws ',' · 序列第 ')+(h.offset+1)+'–'+(h.offset+points.length)+tr('',' 项'),'meta');
  node('div',card,tr('Estimate ≈ ','复算值 ≈ ')+rngRule(h),'rngRule');
  const fit=points.slice(0,5).map(x=>x.observed),tol=(Math.max(...fit)-Math.min(...fit))*5e-8;
  node('div',card,(odd?tr('Max. absolute error elsewhere ','其余位置最大绝对误差 '):tr('Max. absolute error ','最大绝对误差 '))+h.maxError.toExponential(3)+
       tr(' · Allowed per value ',' · 单点容许误差 ')+tol.toExponential(3),'meta');
  const detail=node('details',card);
  node('summary',detail,tr('Compare observed and predicted values','逐行对照原值和复算值'));
  detail.ontoggle=()=>{
    if(!detail.open||detail.childElementCount!==1)return;
    node('p',detail,tr('Fitted shift ','拟合截距 ')+h.shift+tr(' · scale ',' · 缩放倍数 ')+h.scale);
    const frame=node('div',detail,'','rngScroll');
    const table=node('table',frame),head=node('tr',node('thead',table));
    for(const title of [tr('Cell','单元格'),tr('Role','用途'),tr('Observed','原值'),tr('Predicted','复算值'),tr('Absolute error','绝对误差')]){
      node('th',head,title).scope='col';
    }
    const body=node('tbody',table);
    points.forEach((p,i)=>{
      const row=node('tr',body);
      if(p===odd)row.className='rngMismatch';
      for(const v of [p.at,i<5?tr('Fit','拟合'):p===odd?tr('Differs','不符'):tr('Check','核对'),p.observed,p.predicted,Math.abs(p.observed-p.predicted).toExponential(3)])node('td',row,String(v));
    });
    if(odd){
      const row=body.rows[h.mismatchIndex];
      frame.scrollTop=row.getBoundingClientRect().top-frame.getBoundingClientRect().top-frame.clientHeight/2;
    }
  };
}
function rngWords(){
  $('rngIntro').hidden=!!report;
  $('rngName').textContent=$('rngTitle').textContent=tr('Known random sequences','已知随机序列核查');
  $('rngHelp').textContent=tr('Drop a CSV, TSV or Excel (.xlsx) file above or paste a column below. Keep at least 12 consecutive values in their original order. XLSX runs this check only.',
    '在上方拖入 CSV、TSV 或 Excel（.xlsx），也可在下方粘贴一列数据。请保留原顺序和至少 12 个连续数值。Excel 仅核查序列。');
  $('tryRng').textContent=tr('Try a simulated series','试用模拟数据');
  $('tryRng').disabled=busy;
  const files=docs.filter(d=>d.rng);
  $('rngPanel').hidden=busy||!files.length;
  const out=$('rngOutput');out.replaceChildren();
  if($('rngPanel').hidden)return;
  const n=files.reduce((a,d)=>a+d.rng.hits.length,0);
  const near=files.reduce((a,d)=>a+d.rng.near.length,0);
  const checked=files.filter(d=>d.rng.checked||d.rng.nearChecked).length;
  $('rngCount').textContent=tr('Files checked ','有可核查片段的文件 ')+checked+' / '+files.length+
    (checked?' · '+rngCounts(n,near):'');
  $('rngAdvice').textContent=n||near?tr('Check whether these values are described as observations. Disclosed simulations, imputation or plot jitter can explain a match. A match cannot establish intent. Reports include matched values.',
    '请核对这些数是否被当作实测值。已说明的模拟、缺失值插补或绘图抖动都可能合理。匹配本身无法判定动机。导出的报告包含命中的数值。'):
    tr('Only selected reference sequences are covered. A negative result cannot verify the data.','仅检查有限的已知序列。没有匹配不能证明数据真实。');
  let first=true;
  files.sort((a,b)=>b.rng.hits.length-a.rng.hits.length||b.rng.near.length-a.rng.near.length||Number(!!b.rng.error)-Number(!!a.rng.error));
  batch(out,files,doc=>{
    const s=doc.rng;
    if(!s.hits.length&&!s.near.length){
      const line=node('div',out,'','line');
      node('span',line,doc.name);node('span',line,rngSummary(s),s.error||s.limited?'issue':'meta');return;
    }
    const block=node('details',out,'','statFile rngFile');
    const head=node('summary',block,doc.name);
    node('span',head,rngSummary(s),'badge '+(doc.sampleSeries?'pending':'hot'));
    if(doc.sampleSeries)node('p',block,tr('Disclosed simulation. A is unchanged. In B we reversed the sign of the eighth number at B9. Both prompts are expected.','两列都是已声明的模拟数据。A 列保留原值，B 列只改了第 8 个数的正负号，位置是 B9。两类提示均符合预期。'));
    if(s.near.length){
      const group=node('details',block,'','rngNearGroup');
      const firstOdd=s.near[0],at=firstOdd.points[firstOdd.mismatchIndex].at;
      node('summary',group,tr('One discrepancy · ','仅一处不符 · ')+s.near.length+tr(' runs · check ',' 段 · 请核对 ')+(firstOdd.sheet?firstOdd.sheet+'!':'')+at+(s.near.length>1?' …':''));
      node('p',group,tr('Inspect the original value, units, sign and any processing steps. A long run may also contain strictly matching sections. Do not add the two counts.',
        '请核对原始数值、单位、正负号和数据处理步骤。长列段也可能包含严格吻合的短片段，两类计数可能重叠，不能相加。'));
      batch(group,s.near,h=>showSequence(group,h,s.hits),3);
      group.open=!s.hits.length||!!doc.sampleSeries;
    }
    if(s.hits.length)node('h3',block,tr('Strict matches','严格吻合'));
    if(s.hits.length>1){
      const summary=node('details',block,'','rngList');
      node('summary',summary,tr('Overview of strict matches','查看全部严格吻合位置'));
      const frame=node('div',summary,'','rngScroll');
      const table=node('table',frame),head=node('tr',node('thead',table));
      for(const v of [tr('Cells','单元格'),tr('Generator','参考序列'),tr('Seed','种子'),tr('Draws','序列位置'),tr('Approximation','近似换算')])node('th',head,v).scope='col';
      const body=node('tbody',table);
      for(const h of s.hits){
        const row=node('tr',body);
        for(const v of [(h.sheet?h.sheet+'!':'')+h.points[0].at+'–'+h.points.at(-1).at,h.generator,h.seed,(h.offset+1)+'–'+(h.offset+h.points.length),rngRule(h)])node('td',row,String(v));
      }
    }
    batch(block,s.hits,h=>showSequence(block,h),4);
    block.open=first;first=false;
  },8);
  $('rngMethod').textContent=tr('What was compared and what can be missed','核查范围与可能漏检的情况');
  const scope=$('rngScope');scope.replaceChildren();
  node('p',scope,tr('Each generator starts fresh for each of these seeds ','生成器按以下种子分别初始化，每次从头取值 ')+rngScope.seeds.join(', ')+
    tr('. We keep the first ','。每条取前 ')+rngScope.length+tr(' values of each series.',' 个数。'));
  node('p',scope,rngScope.generators.join(' · '));
  node('p',scope,tr('One discrepancy is checked separately on complete runs of 15–512 consecutive numbers. Exactly one value must differ, with at least five agreeing values on each side. Missing cells break runs. The separate check skips truncated input.',
    '「仅一处不符」单独检查由 15 至 512 个连续数值组成的完整列段。只允许一个值超出误差范围，两边各至少 5 个值吻合。缺失值会断开列段。读取被截断时跳过此项。'));
  node('p',scope,tr('We fit one shift and scale to the first five values of each candidate and compare at least seven further values in order. Each error must be within 0.000005% of the initial range. Overlapping windows count separately. Short, low-precision, nearly constant, repeated or reordered sequences may be missed. This is a screening rule, not a probability.',
    '每个候选片段用前 5 个值估计一次平移和缩放，再按顺序核对至少 7 个值。每处允许的误差是前 5 个值极差的 0.000005%。重叠窗口分别计数。低精度、过短、近常数、含重复值或重新排序的序列可能漏检。误差限不代表概率。'));
  node('p',scope,tr('Visible numeric cells only for XLSX. Formulas, dates and hidden cells are skipped. CSV and TSV use one record per line. This check skips PDFs and figures. The report includes cell references and numeric excerpts, so keep it private.',
    'Excel 仅检查可见的数值单元格，跳过公式、日期和隐藏内容。CSV 与 TSV 每行一条记录。此项不扫描 PDF 或图片。报告保留位置和数值摘录，请注意隐私。'));
}
