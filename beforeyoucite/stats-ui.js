const defaults={width:2,minN:20,share:20,minDistinct:3,alpha:.05};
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
    modeLabel:tr('Statistics only · skip images','只查统计，跳过图片'),
    pasteTitle:tr('Paste numbers or reported tests','粘贴数据或统计结果'),
    runText:tr('Check pasted text','检查粘贴内容'),tryStats:tr('Try 100 numbers ending in .72','试用 100 个 .72 尾数'),
    pasteNote:tr('Use a decimal point. For a spreadsheet choose tab-separated columns. Each run replaces all results.','用小数点表示小数。从电子表格复制多列时请选择制表符分列。每次检查会替换当前结果。'),
    statsTitle:tr('Statistics','统计复核'),widthLabel:tr('Last digits','末尾位数'),nLabel:tr('Min. group size','最少样本数'),
    distinctLabel:tr('Min. distinct values','最少不同数值'),shareLabel:tr('Flag at','提示占比 ≥'),statsReset:tr('Reset settings','恢复默认值'),
    statNote:tr('Grouped by file, precision, % and CSV/TSV column. Repeated constants stay visible below the distinct-value cutoff. PDF text can mix unrelated numbers. Check one column at a time. Rounding or fixed increments can produce clusters. Reports include the extracted numbers and matched text.',
      '按文件、小数位数、百分号和 CSV / TSV 列分组。未达到不同数值门槛的重复常数仍可展开查看。PDF 可能混入无关数字，建议粘贴单列复查。取整、固定步长也会造成集中。报告会保存提取的数字和匹配的文字。')
  };
  for(const [id,label] of Object.entries(labels))$(id).textContent=label;
  $('paste').placeholder='1.72\n2.72\n3.72\nF(2, 57) = 3.00, p = .003\nn = 20, M = 3.47\nn = 30, 43.8%';
  [...$('format').options].forEach((o,i)=>o.textContent=[tr('Plain text','普通文本'),tr('Tab-separated','制表符分列'),tr('Comma-separated','逗号分列')][i]);
  $('pasteBox').hidden=!!report;
  for(const id of ['runText','tryStats','statsOnly'])$(id).disabled=busy;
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
function statsDemo(){
  addText('Sample-72.txt',tailSample());
  addText('Sample-table.csv','count,n,percent,baseline,final,change\n12,40,25%,11.20,14.50,4.30\n20,40,50%,2,6,4','csv');
  addText('Sample-tests.txt','F(2, 57) = 3.00, p = .003\nt(10) = 2.228, p = .050\nn = 20, M = 3.47\nn = 30, 43.8%');
}
function checkPaste(sample){
  if(report||busy)return;
  if(!$('paste').value.trim()){$('paste').focus();return;}
  reset();demo=sample;
  addText(sample?'Sample-72.txt':tr('Pasted text','粘贴内容'),$('paste').value,$('format').value);
  words();draw();
}
$('runText').onclick=()=>checkPaste(false);
$('tryStats').onclick=()=>{$('paste').value=tailSample();$('format').value='text';checkPaste(true);};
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
function drawTables(parent,doc,s){
  const labels={ratio:tr('Count / N','人数与分母'),header:tr('Column N','列分母'),bound:tr('Check group size','核实跨表分母'),
    change:tr('Mean change','均值变化'),partition:tr('Pooled mean','加权总均值'),ci:tr('CI order','区间顺序')};
  const bad=s.tables.filter(x=>x.bad),ok=s.tables.filter(x=>!x.bad);
  if(!s.tables.length)return;
  node('h3',parent,tr('Table checks','表格复核')+' · '+bad.length+' / '+s.tables.length+tr(' to review',' 条待核对'));
  node('p',parent,tr('Verify the column, denominator, missing data and matched groups. A group size from an earlier header is an assumed upper bound. Mean comparisons assume the same people. Only recognized layouts are checked.',
    '请核对列顺序、有效分母和缺失值。跨表分母只作人数上限，均值比较假定样本相同。仅检查识别到的表格关系。'));
  function item(target,x){
    const row=node('div',target,'','checkRow tableCheck');
    node('span',row,where(doc,x.loc)+' · '+labels[x.kind]+(x.ref&&x.ref!==x.loc?tr(' · see ',' · 对照 ')+where(doc,x.ref):''),x.bad?'issue':'meta');
    node('div',row,x.raw,'meta');node('div',row,x.formula,'excerpt');
  }
  batch(parent,bad,x=>item(parent,x),6);
  if(ok.length){
    const details=node('details',parent);
    node('summary',details,tr('Compatible under assumptions','在上述假设下相容')+' · '+ok.length);
    details.ontoggle=()=>{if(details.open&&details.childElementCount===1)batch(details,ok,x=>item(details,x));};
  }
}
function showTest(parent,doc,row,alpha){
  const state=statusAt(row,alpha);
  const label={unknown:row.review?tr('Possible method difference','可能存在统计方法差异'):tr('Check method','核实方法'),changed:tr('Significance changes','显著性改变'),
    mismatch:tr('Recheck','建议复核'),ok:tr('Compatible','数值相容')}[state];
  const div=node('div',parent,'','checkRow');
  node('span',div,where(doc,row.loc)+(row.endPage?'–'+row.endPage:'')+' · '+row.kind+' · '+label,['ok','unknown'].includes(state)?'meta':'issue');
  node('div',div,row.raw,'excerpt');
  if(row.repaired)node('div',div,tr('Interpreted df as ','自由度按以下数字复算 ')+row.repaired.join(', '),'meta');
  if(row.endPage)node('div',div,tr('Joined across pages. Verify against the PDF.','跨页拼接，请对照原文。'),'meta');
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
function renderStats(){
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
  $('statCount').textContent=flags+tr(' groups flagged · ',' 组尾数集中 · ')+mismatches+' / '+total+tr(' reports to recheck',' 条报告数值不符')+' · '+tableAlerts+tr(' table checks to review',' 条表格提示');
  $('statCount').textContent+=' · '+reviews+tr(' pending review',' 条待核实方法');
  files.sort((a,b)=>b.count+b.flagged+b.alerts-a.count-a.flagged-a.alerts||b.review-a.review);
  batch(result,files,({doc,s,groups,rows,count,flagged,alerts,review})=>{
    const div=node('details',result,'','statFile');
    const heading=node('summary',div,doc.name);
    if(review)node('span',heading,' · '+review+tr(' pending review',' 条待核实方法'),'meta');
    node('span',heading,'  ·  '+flagged+' / '+groups.length+tr(' groups flagged',' 组尾数集中')+'  ·  '+count+' / '+rows.length+tr(' mismatches',' 条不符')+(alerts?' · '+alerts+tr(' table alerts',' 条表格提示'):''),count||flagged||alerts?'issue':'meta');
    function fill(){
      if(!div.open||div.childElementCount>1)return;
      if(s.limited||s.missed||doc.errors)node('p',div,tr('Partial or missing text. See coverage below.','文字缺失或结果不完整，请查看下方检查范围。'),'issue');
      if(s.tablesLimited)node('p',div,tr('Table checks truncated.','表格检查达到上限，结果不完整。'),'issue');
      drawTables(div,doc,s);
      if(groups.length){
        node('h3',div,tr('Decimal endings · select a row to see the values','小数尾数 · 点开一行查看原数'));
        batch(div,groups,g=>drawGroup(div,doc,g),5);
      }else node('p',div,tr('No extracted decimals at this precision.','未提取到满足当前位数的小数。'));
      if(rows.length){
        node('h3',div,tr('Reported results','统计报告复算'));
        node('p',div,tr('Compare both directions and two-sided p for t, r and Z. F and χ² use upper tails. Pending results are unclassified. Check the original methods. GRIM assumes one integer per person and percentages a fixed denominator. Both assume unweighted observations.',
          't、r、Z 同时算双侧和两个单侧，F、χ² 按右尾。待核实项未判定对错，请查原文方法。GRIM 假设每人一个整数评分，百分比假设分母固定，均假设无加权。'));
        batch(div,rows,row=>showTest(div,doc,row,alpha));
      }else node('p',div,tr('No inline tests recognized.','没有识别到可复算的行内统计式。'));
    }
    div.ontoggle=fill;
    div.open=files.length<=3||div===result.firstElementChild;
    fill();
  });
}
