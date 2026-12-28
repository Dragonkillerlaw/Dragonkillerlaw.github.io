const defaults={width:2,minN:20,share:20,minDistinct:3,alpha:.05};
let statFilter='all',expandedFiles=new Set(),lastFiles=[];
function resetStatsView(){
  statFilter='all';expandedFiles=new Set();lastFiles=[];
  $('docSearch').value='';
}
$('docSearch').oninput=()=>renderStats(true);
$('expandFiles').onclick=()=>{
  const expand=lastFiles.some(doc=>!expandedFiles.has(doc));
  for(const doc of lastFiles)expand?expandedFiles.add(doc):expandedFiles.delete(doc);
  renderStats();
};
function statSettings(){
  return Object.fromEntries(Object.entries(defaults).map(([id,fallback])=>{
    const el=$(id);
    return [id,el.value&&el.validity.valid?+el.value:fallback];
  }));
}
function setStatSettings(config=defaults){
  for(const id of Object.keys(defaults))$(id).value=config[id];
}
for(const id of Object.keys(defaults))$(id).onchange=()=>{setStatSettings(statSettings());renderStats();};
$('statsReset').onclick=()=>{setStatSettings();renderStats();};
function statsWords(){
  const labels={
    statOptionsLabel:tr('Thresholds and calculation settings','调整阈值与复算设置'),
    modeLabel:tr('Statistics only · skip images','只查统计，跳过图片'),
    pasteTitle:tr('Paste numbers or reported tests','粘贴数据或统计结果'),
    runText:tr('Check pasted text','检查粘贴内容'),tryStats:tr('Try 100 numbers ending in .72','试用 100 个 .72 尾数'),
    tryMatrix:tr('Try a correlation matrix','试用相关矩阵'),
    pasteNote:tr('Use a decimal point. Choose tab-separated columns for a spreadsheet. Paste one correlation matrix at a time with matching row and column labels. Each run replaces all results.','请用小数点。从电子表格复制时选制表符分列。检查相关矩阵时每次粘贴一张表，保留同序的行名和列名。每次检查会替换当前结果。'),
    statsTitle:tr('Statistics','统计复核'),widthLabel:tr('Last digits','末尾位数'),nLabel:tr('Min. group size','最少样本数'),
    distinctLabel:tr('Min. distinct values','最少不同数值'),shareLabel:tr('Flag at','提示占比 ≥'),statsReset:tr('Reset settings','恢复默认值'),
    statNote:tr('Grouped by file, precision, % and CSV/TSV column. Repeated constants stay visible below the distinct-value cutoff. PDF text can mix unrelated numbers. Check one column at a time. Rounding or fixed increments can produce clusters. Reports include the extracted numbers and matched text.',
      '按文件、小数位数、百分号和 CSV / TSV 列分组。未达到不同数值门槛的重复常数仍可展开查看。PDF 可能混入无关数字，建议粘贴单列复查。取整、固定步长也会造成集中。报告会保存提取的数字和匹配的文字。')
  };
  for(const [id,label] of Object.entries(labels))$(id).textContent=label;
  $('docSearch').placeholder=tr('Find a filename','按文件名查找');
  $('docSearch').setAttribute('aria-label',$('docSearch').placeholder);
  $('paste').placeholder='1.72\n2.72\n3.72\nF(2, 57) = 3.00, p = .003\nn = 20, M = 3.47\nn = 30, 43.8%';
  [...$('format').options].forEach((o,i)=>o.textContent=[tr('Plain text','普通文本'),tr('Tab-separated','制表符分列'),tr('Comma-separated','逗号分列')][i]);
  $('pasteBox').hidden=!!report;
  for(const id of ['runText','tryStats','tryMatrix','statsOnly'])$(id).disabled=busy;
  $('statsPanel').hidden=busy;
  if(!busy)renderStats();
}
function tailSample(){
  return Array.from({length:100},(_,i)=>(i+1)+'.72').join('\n');
}
function addText(name,text,format='text'){
  const d=makeDoc(name);d.only=true;d.stats=newStats();
  scanText(d.stats,text,0,format);
}
const matrixSample='Correlation,A,B,C\nA,1,.90,.90\nB,.90,1,-.90\nC,.90,-.90,1';
function statsDemo(){
  addText('Sample-correlations.csv',matrixSample,'csv');
  addText('Sample-complex.txt','Table 1\nAge\nMean (SD) 42 (8) 35 (6)\nMedian [Min, Max] 41 [24, 60] 17 [20, 55]\nTable 2\nGroup A Mean ± SD Group B Mean ± SD\nScore 18\n±2\n21\n±3');
  addText('Sample-72.txt',tailSample());
  addText('Sample-summary.csv','Variable,Mean,SD,Min,Q1,Median,Q3,Max\nA,8,1.3,5,7,8,9,11\nB,6,2,3,4,1,8,10\nC,12,-1,0,3,5,7,10','csv');
  addText('Sample-table.csv','count,n,percent,baseline,final,change\n12,40,25%,11.20,14.50,4.30\n20,40,50%,2,6,4','csv');
  addText('Sample-tests.txt','F(2, 57) = 3.00, p = .003\nt(10) = 2.228, p = .050\nn = 20, M = 3.47\nn = 30, 43.8%');
}
async function checkPaste(sample,sampleName){
  if(report||busy)return;
  if(!$('paste').value.trim()){$('paste').focus();return;}
  reset();demo=sample;cancelled=false;
  const content=$('paste').value,format=$('format').value;
  addText(sampleName||(sample?(format==='csv'?'Sample-correlations.csv':'Sample-72.txt'):tr('Pasted text','粘贴内容')),content,format);
  const data=rngTextColumns(content,format);
  if(data.columns.length||format!=='text'||/^\s*[+−.-]?\d/m.test(content)&&content.includes('\n')){
    busy=true;words();
    $('results').replaceChildren();$('secondary').hidden=true;
    docs[0].sampleSeries=!!sampleName;
    try{await checkSequences(docs[0],data);}
    finally{busy=false;if(cancelled){reset();failure='stopped';}}
  }
  words();draw();
  if(sampleName&&!cancelled)$('rngPanel').scrollIntoView({block:'start'});
}
$('runText').onclick=()=>checkPaste(false);
$('tryStats').onclick=()=>{$('paste').value=tailSample();$('format').value='text';checkPaste(true);};
$('tryMatrix').onclick=()=>{$('paste').value=matrixSample;$('format').value='csv';checkPaste(true);};
const fmt=x=>String(+x.toPrecision(6));
const where=(doc,loc)=>(doc.pdf?tr('Page ','页 '):tr('Line ','行 '))+loc;
function node(tag,parent,label='',cls=''){
  const el=document.createElement(tag);
  el.textContent=label;el.className=cls;parent.append(el);
  return el;
}
function batch(parent,items,show,count=12){
  let offset=0;
  function more(){
    const end=Math.min(items.length,offset+count);
    while(offset<end)show(items[offset++]);
    if(offset<items.length){
      const btn=node('button',parent,tr('Show more','显示更多')+' · '+(items.length-offset));
      btn.onclick=()=>{btn.remove();more();};
    }
  }
  more();
}
function drawGroup(parent,doc,g){
  const div=node('div',parent,'','dist');
  const heading=(g.column?tr('Column ','第 ')+g.column+tr(' · ',' 列 · '):'')+g.precision+
    tr(' decimal places',' 位小数')+(g.percent?' (%)':'')+' · n = '+g.n+' · '+g.bins.length+tr(' endings',' 种尾数');
  node('div',div,heading,'meta');
  batch(div,g.bins,bin=>{
    const n=bin.items.length,share=n*100/g.n;
    const details=node('details',div,'','ending');
    const summary=node('summary',details);
    const bar=node('span',summary,'','freq');
    const tail=(g.precision===bin.tail.length?'.':'…')+bin.tail;
    node('span',bar,tail,'tail');
    const track=node('span',bar,'','track');
    node('span',track).style.width=share+'%';
    node('span',bar,n+' / '+g.n+' · '+fmt(share)+'%'+(bin.flag?tr(' · Review',' · 建议复核'):bin.concentrated?tr(' · Few distinct values',' · 数值种类少'):''),bin.flag?'issue':'');
    details.ontoggle=()=>{
      if(!details.open||details.childElementCount>1)return;
      const values=node('div',details,'','values');
      node('p',values,bin.distinct+tr(' distinct values',' 个不同数值'));
      batch(values,bin.items,item=>{
        const el=node('span',values,where(doc,item.loc)+'  ·  '+item.value,'number');
        const start=item.value.lastIndexOf(bin.tail);
        el.textContent=where(doc,item.loc)+'  ·  '+item.value.slice(0,start);
        node('mark',el,bin.tail);
        el.append(item.value.slice(start+bin.tail.length));
      },100);
    };
  },8);
}
function drawTables(parent,doc,s,alertsOnly=false){
  const labels={ratio:tr('Count / N','人数与分母'),header:tr('Column N','列分母'),bound:tr('Check group size','核实跨表分母'),
    change:tr('Mean change','均值变化'),partition:tr('Pooled mean','加权总均值'),ci:tr('CI order','区间顺序'),
    descriptive:tr('Descriptive statistics','描述性统计'),
    repeatedValue:tr('Repeated value','完全重复的数值'),repeatedRow:tr('Repeated row','完整行重复'),
    corrRange:tr('Correlation outside its range','相关系数超出范围'),
    corrDiagonal:tr('Check the diagonal','请核实对角线'),
    corrSymmetry:tr('Mirrored coefficients disagree after rounding','对称位置的差异超过舍入范围'),
    corrTriple:tr('Three correlations cannot hold in one sample','三项相关系数无法在同一样本中同时成立'),
    corrPSD:tr('Negative quadratic form after allowing for rounding','考虑舍入后，矩阵二次型仍为负')};
  const bad=s.tables.filter(x=>x.bad),ok=s.tables.filter(x=>!x.bad);
  if(!s.tables.length&&!s.correlation&&!s.patternLimit)return;
  node('h3',parent,tr('Table checks','表格复核')+' · '+bad.length+tr(' to review',' 条待核对'));
  if(s.patternLimit)node('p',parent,tr('More than 100,000 cells. Matrix and repetition checks skipped.','超过 10 万个单元格，跳过相关矩阵和重复数据检查。'),'issue');
  if(s.correlation){
    const c=s.correlation;
    node('p',parent,tr('Correlation matrix','相关矩阵')+' · '+c.n+' × '+c.n+' · '+
      c.pairs+tr(' pairs read',' 对系数已读取')+' · '+c.triples+tr(' complete triples tested',' 组三变量检验')+' · '+
      c.missing+tr(' missing pairs',' 对缺失')+' · '+c.diagMissing+tr(' missing diagonals',' 个对角值缺失'),'meta');
    node('p',parent,tr('Assumes the same observations and method throughout, with each value rounded by up to half its last printed unit. Pairwise deletion, different groups or a diagonal of reliability estimates can explain alerts. Missing pairs are skipped. Passing these checks does not validate the matrix.',
      '假设所有系数采用同一批观测和同一种方法，每个数允许末位半个单位的舍入误差。成对删除缺失值、分组不同或对角线填写信度系数都可能解释提示。缺失的变量对跳过检查。未提示不能证明矩阵正确。'),'meta');
    if(c.issues>100)node('p',parent,tr('Showing the first 100 of ','仅列出前 100 条，共 ')+c.issues+tr(' matrix alerts.',' 条矩阵提示。'),'issue');
  }
  if(bad.some(x=>x.kind==='repeatedRow'||x.kind==='repeatedValue')){
    node('p',parent,tr('Value checks require at least 20 numbers and at least 50% with the same non-integer value. Rows must match in every cell, with at least two numbers including a non-integer. Repeated settings, rounding and legitimate replicates can explain these matches. This cannot identify a random number generator.',
      '同列至少 20 个数，完全相同的非整数占一半以上（含一半）才提示。重复行要求每个单元格都相同，且至少有两个数，其中有非整数。固定设置、舍入和重复测量都可能解释这些现象。无法据此识别随机数生成器。'),'meta');
  }
  const summaries=s.tables.filter(x=>x.kind==='descriptive');
  const layouts={packed:tr('Mean and SD in one cell','均值和标准差同格'),wrapped:tr('Split cells','跨行单元格'),
    bounds:tr('Reported range','含取值范围'),vertical:tr('Statistics in rows','统计量纵排'),
    pairedRows:tr('Paired rows','均值与中位数分行'),matrix:tr('Correlation matrix','相关矩阵')};
  if(summaries.length){
    const signOnly=summaries.filter(({values:v})=>'sd' in v&&
      orderKeys.filter(k=>k in v).length<2&&!('mean' in v&&('min' in v||'max' in v))).length;
    if(signOnly)node('p',parent,tr('Groups checked only for negative SD: ','仅能检查标准差是否为负的分组数为 ')+signOnly,'meta');
    node('p',parent,tr('Descriptive statistics · ','描述性统计 · ')+summaries.length+
      tr(' variable groups. ',' 个变量分组。')+tr('Check the order of the displayed percentiles, mean against the range and SD ≥ 0 where available. # indicates group order. Confirm units, rounding and headers.',
      '按可用列检查分位数顺序、均值是否在范围内以及标准差是否非负。# 表示从左到右的组号。请核实单位、舍入与表头。'));
  }
  if(s.tables.some(x=>!x.kind.startsWith('corr')&&!x.kind.startsWith('repeated')))node('p',parent,tr('Verify the column, denominator, missing data and matched groups. A group size from an earlier header is an assumed upper bound. Mean comparisons assume the same people. Only recognized layouts are checked.',
    '请核对列顺序、有效分母和缺失值。跨表分母只作人数上限，均值比较假定样本相同。仅检查识别到的表格关系。'));
  function item(target,x){
    const row=node('div',target,'','checkRow tableCheck'+(x.bad?' mismatch':''));
    node('span',row,where(doc,x.loc)+' · '+labels[x.kind]+(layouts[x.layout]?' · '+layouts[x.layout]:'')+(x.ref&&x.ref!==x.loc?tr(' · see ',' · 对照 ')+where(doc,x.ref):''),x.bad?'issue':'meta');
    node('div',row,x.raw,'meta');
    if(x.kind==='descriptive'&&x.bad){
      const v=x.values;
      const why=+v.median<+v.min?tr('Median below minimum','中位数低于最小值'):
        +v.median>+v.max?tr('Median above maximum','中位数高于最大值'):
        +v.sd<0?tr('Negative standard deviation','标准差为负'):
        +v.mean<+v.min||+v.mean>+v.max?tr('Mean outside range','均值超出取值范围'):
        tr('Check the order of the reported quantiles','请核实分位数和极值顺序');
      node('div',row,why,'issue');
    }
    node('div',row,x.formula,'excerpt');
    if(x.lines){
      node('div',row,(x.kind==='repeatedRow'?tr('Denominator includes eligible complete rows.','分母为符合条件的完整行数。'):tr('Denominator includes numbers in this column and unit.','分母为本列同单位的数值个数。'))+
        ' '+tr('Lines','行号')+' '+[...new Set(x.lines)].join(', ')+(x.count>x.lines.length?tr(' (first 100 matches)','（前 100 次）'):''),'meta');
    }
    if(x.kind==='corrTriple')node('div',row,tr('Variables 1, 2 and 3 follow the label order above. A correlation matrix requires a nonnegative determinant.','变量 1、2、3 按上方名称依次编号。相关矩阵的行列式应当非负。'),'meta');
    if(x.kind==='corrPSD')node('div',row,tr('The vector follows column order, with omitted trailing entries set to zero. Every such quadratic form must be nonnegative.','向量按列顺序排列，省略的尾项均为零。相关矩阵对任意向量的二次型应当非负。'),'meta');
  }
  const outside=x=>x.values&&(+x.values.median<+x.values.min||+x.values.median>+x.values.max);
  bad.sort((a,b)=>Number(!!outside(b))-Number(!!outside(a)));
  batch(parent,bad,x=>item(parent,x),6);
  if(ok.length&&!alertsOnly){
    const details=node('details',parent);
    node('summary',details,tr('Compatible under assumptions','在上述假设下相容')+' · '+ok.length);
    details.ontoggle=()=>{if(details.open&&details.childElementCount===1)batch(details,ok,x=>item(details,x));};
  }
}
function showTest(parent,doc,row,alpha){
  const state=statusAt(row,alpha);
  const label={unknown:row.review?tr('Possible method difference','可能存在统计方法差异'):tr('Check method','核实方法'),changed:tr('Recalculation crosses α','复算结果跨过显著性阈值'),
    mismatch:tr('Recheck','建议复核'),ok:tr('Compatible','数值相容')}[state];
  const div=node('div',parent,'','checkRow '+state);
  node('span',div,where(doc,row.loc)+(row.endPage?'–'+row.endPage:'')+' · '+row.kind+' · '+label,['ok','unknown'].includes(state)?'meta':'issue');
  node('div',div,row.raw,'excerpt');
  if(state==='changed'||state==='mismatch'){
    if(row.expected!=null)node('div',div,state==='changed'?
      tr('The comparison crosses α = ','按当前算法，结果跨过显著性阈值 α = ')+alpha+tr('. Verify the test and the original text.','。请核对原文和检验方法。'):
      tr('Check the printed numbers, rounding and method in the paper.','请核对原文数字、舍入精度与检验方法。'),'action');
  }
  if(row.repaired)node('div',div,tr('Interpreted df as ','自由度按以下数字复算 ')+row.repaired.join(', '),'meta');
  if(row.endPage)node('div',div,tr('Joined across pages. Verify against the PDF.','跨页拼接，请对照原文。'),'meta');
  if(row.review==='rank')node('div',div,tr('Check the reported rank correlation method. No Pearson p-value was calculated.','请核对原文中的秩相关检验方法。此处未用 Pearson 公式复算 p 值。'),'meta');
  if(row.review==='sampleMethod')node('div',div,tr('The method may require a different sample size or test. No p-value was inferred from n.','检验方法或有效样本量可能不同。此处未用 n 推算 p 值。'),'meta');
  if(row.sample)node('div',div,tr('Assumes an ordinary Pearson test with independent pairs. Confirm the effective sample size.','假设采用普通 Pearson 检验且各对观测相互独立，请核实有效样本量。')+' n = '+row.sample+' · df = n − 2 = '+(row.sample-2),'meta');
  if(row.expected!=null){
    const prob=x=>x===0?'< 1e-300':fmt(x);
    const reasons={
      possible:tr('A one-sided value fits. Verify the prespecified direction.','单侧计算可以解释原值，请核对事先设定的方向。'),
      direction:tr('One-sided test. Check the direction in the paper.','文中提及单侧检验，请核实方向。'),
      mixed:tr('Several methods mentioned. Verify which one applies.','附近有多种检验方法，请核实本条采用哪一种。'),
      tost:tr('Check the equivalence bounds and both one-sided tests.','请核实等效界值和两次单侧检验。'),
      adjusted:tr('Check corrections or resampling. Values below are unadjusted.','请核实多重比较校正或重抽样方法。下方是未经校正的参考值。')
    };
    if(row.review)node('div',div,reasons[row.review],'meta');
    if(row.ref)node('div',div,tr('Method clue on page ','方法线索见第 ')+row.ref+tr('. Verify its scope.',' 页，请确认是否适用。'),'meta');
    if(row.tails){
      node('div',div,tr('Reference p · two-sided ','参考 p · 双侧 ')+prob(row.two??row.expected)+
        tr(' · left ',' · 左尾 ')+prob(row.tails.left)+tr(' · right ',' · 右尾 ')+prob(row.tails.right),'meta');
    }
    if(!row.review&&row.tail!=='one'){
      const basis={left:tr('Left','左尾'),right:tr('Right','右尾'),two:tr('Two-sided','双侧')};
      node('div',div,(row.tails?basis[row.tail||'two']+' · ':'')+tr('Recomputed p ≈ ','复算 p ≈ ')+prob(row.expected)+tr(' · Rounding interval ',' · 舍入区间 ')+prob(row.lo)+' – '+prob(row.hi),'meta');
    }else if(!row.tails)node('div',div,tr('Reference p ≈ ','参考 p ≈ ')+prob(row.expected),'meta');
    if(row.tail==='one'&&state==='mismatch')node('div',div,tr('Neither one-sided result fits.','两个方向的单侧结果都与原文不符。'),'meta');
  }else if(row.near){
    const note=row.status==='ok'?(row.kind==='%'?tr('Possible count ','可能人数 '):tr('Possible sum ','可能总分 '))+row.total:
      tr('Nearest possible values ','相邻可行值 ')+row.near.map(x=>fmt(x)+(row.kind==='%'?'%':'')).join(' / ');
    node('div',div,note,'meta');
  }
}
function renderStats(restart=false){
  const {width,minN,share,minDistinct,alpha}=statSettings();
  const result=$('statsOutput');
  result.replaceChildren();
  let tableAlerts=0,flags=0,mismatches=0,total=0,reviews=0;
  const files=[];
  for(const doc of docs){
    const s=doc.stats;
    if(!s)continue;
    const groups=suffixGroups(s,width,minN,share,minDistinct);
    const flagged=groups.filter(g=>g.flag).length;
    const priority={changed:0,mismatch:1,unknown:2,ok:3};
    const rows=[...s.rows].sort((a,b)=>priority[statusAt(a,alpha)]-priority[statusAt(b,alpha)]);
    const count=rows.filter(r=>r.status==='mismatch').length;
    const alerts=s.tables.filter(x=>x.bad).length;
    tableAlerts+=alerts;flags+=flagged;mismatches+=count;total+=rows.length;
    const review=rows.filter(r=>r.status==='unknown').length;
    reviews+=review;
    files.push({doc,s,groups,rows,count,flagged,alerts,review});
  }
  $('statsPanel').hidden=!files.length;
  if(!files.length)return;
  const compatible=total-mismatches-reviews;
  $('statCount').textContent=files.length+tr(' files · ',' 份文件 · ')+total+tr(' inline checks',' 条行内复算');
  const filters=[
    ['all',tr('All files','所有文件'),files.length],
    ['mismatch',tr('Mismatches','数值不符'),mismatches],
    ['unknown',tr('Check method','待核实方法'),reviews],
    ['ok',tr('Compatible','数值相容'),compatible],
    ['tables',tr('Table alerts','表格提示'),tableAlerts],
    ['tails',tr('Ending clusters','尾数集中'),flags]
  ];
  const strip=$('statFilters');
  strip.replaceChildren();
  for(const [id,label,n] of filters){
    const button=node('button',strip);
    button.dataset.filter=id;
    node('span',button,label);node('span',button,n,'metric');
    button.setAttribute('aria-pressed',String(id===statFilter));
    button.onclick=()=>{
      statFilter=id;renderStats(true);
      strip.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
    };
  }
  const guidance={
    all:tr('Select a count to filter. Start with mismatches, then check methods. Only recognized expressions are counted.','点上方数字筛选。先看数值不符，再核实方法。只统计识别到的公式。'),
    mismatch:tr('Check the source page first. Rounding, PDF extraction or an adjustment can explain the difference.','先对照原文页码。舍入、PDF 提取或统计校正都可能造成差异。'),
    unknown:tr('Look for test direction and corrections in Methods. These results have no verdict.','请到方法章节查检验方向和多重比较校正。这些结果暂未判定。'),
    ok:tr('The reported numbers fit the calculation under its assumptions. This does not verify the underlying data.','在当前假设下，数字能对上。原始数据仍需另行核实。'),
    tables:tr('Check column alignment, group, effective sample size and rounding. Only recognized rows are tested.','请确认列顺序、组别、有效分母和舍入精度。只检查能识别的行。'),
    tails:tr('Open a highlighted ending to see the values. Rounding can produce clusters.','展开标记的尾数查看原值。取整也会造成集中。')
  };
  $('guide').textContent=guidance[statFilter];
  const query=$('docSearch').value.trim().toLowerCase();
  files.sort((a,b)=>b.count-a.count||b.review-a.review||b.alerts-a.alerts||b.flagged-a.flagged);
  const visible=files.filter(f=>f.doc.name.toLowerCase().includes(query)&&(
    statFilter==='all'||(statFilter==='tables'?f.alerts:statFilter==='tails'?f.flagged:f.rows.some(r=>r.status===statFilter))));
  if(restart||!lastFiles.length){
    expandedFiles=new Set(visible.slice(0,visible.length<=3?3:1).map(f=>f.doc));
  }
  lastFiles=visible.map(f=>f.doc);
  $('shown').textContent=visible.length+' / '+files.length+tr(' files',' 份文件');
  const updateExpand=()=>{
    $('expandFiles').hidden=!visible.length;
    $('expandFiles').textContent=lastFiles.every(d=>expandedFiles.has(d))?tr('Collapse all','全部收起'):tr('Expand all','全部展开');
  };
  updateExpand();
  if(!visible.length)node('p',result,query?tr('No matches. Clear the filename or change the filter.','没有匹配的文件。请清空文件名或切换分类。'):tr('No entries in this category. Choose All files to check coverage.','这一类没有记录。请点「所有文件」查看检查范围。'),'empty');
  const all=statFilter==='all';
  batch(result,visible,({doc,s,groups,rows,count,flagged,alerts,review})=>{
    const div=node('details',result,'','statFile');
    const heading=node('summary',div,doc.name);
    const badge=(n,en,cn,cls)=>{if(n)node('span',heading,n+tr(en,cn),'badge '+cls);};
    badge(count,' mismatches',' 条不符','hot');
    badge(review,' pending',' 条待核实','pending');
    badge(alerts,' table alerts',' 项表格提示','hot');
    badge(flagged,' clusters',' 组尾数集中','hot');
    badge(rows.length-count-review,' compatible',' 条相容','good');
    const nDesc=s.tables.filter(x=>x.kind==='descriptive').length;
    if(s.correlation)badge(s.correlation.n,' matrix variables',' 个矩阵变量','meta');
    else if(nDesc)badge(nDesc,' descriptive groups',' 组描述统计','meta');
    else if(all)node('span',heading,tr('No descriptive groups read','未读取到描述统计组'),'badge meta');
    if(!rows.length)node('span',heading,tr('No inline tests read','未读取到行内统计式'),'badge pending');
    if(s.limited||s.missed||doc.errors||s.tablesLimited||s.patternLimit)node('span',heading,tr('Partial coverage','提取不完整'),'badge hot');
    function fill(){
      if(!div.open||div.childElementCount>1)return;
      if(s.limited||s.missed||doc.errors)node('p',div,tr('Partial or missing text. See coverage below.','文字缺失或结果不完整，请查看下方检查范围。'),'issue');
      if(s.tablesLimited)node('p',div,tr('Table checks truncated.','表格检查达到上限，结果不完整。'),'issue');
      const wanted=rows.filter(r=>all||r.status===statFilter);
      const showRows=(parent,items)=>batch(parent,items,row=>showTest(parent,doc,row,alpha));
      if(wanted.length){
        node('h3',div,tr('Reported results','统计报告复算'));
        const attention=wanted.filter(r=>r.status!=='ok');
        const ok=wanted.filter(r=>r.status==='ok');
        showRows(div,attention);
        if(ok.length&&all&&attention.length){
          const detail=node('details',div);
          node('summary',detail,tr('Show compatible results','查看相容结果')+' · '+ok.length);
          detail.ontoggle=()=>{if(detail.open&&detail.childElementCount===1)showRows(detail,ok);};
        }else if(ok.length)showRows(div,ok);
      }
      if(all||statFilter==='tables')drawTables(div,doc,s,!all);
      if(all||statFilter==='tails'){
        const selected=all?groups:groups.filter(g=>g.flag);
        if(selected.length){
          const box=node('details',div);
          node('summary',box,tr('Decimal endings · choose a row to see the values','小数尾数 · 点开一行查看原值')+' · '+selected.length);
          box.open=!all||flagged>0||!rows.length;
          batch(box,selected,g=>drawGroup(box,doc,g),5);
        }else node('p',div,tr('No decimals at this precision.','未提取到满足当前位数的小数。'));
      }
    }
    div.open=expandedFiles.has(doc);
    div.ontoggle=()=>{
      if(!div.isConnected)return;
      if(div.open)expandedFiles.add(doc);else expandedFiles.delete(doc);
      updateExpand();fill();
    };
    fill();
  });
}
