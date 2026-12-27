import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newStats,scanText,pdfText,suffixGroups,statusAt} from './statistics.mjs';

test('two descriptive groups keep their own bounds and emit one result per group',()=>{
  const s=newStats();
  scanText(s,'Variable Mean Min p25 p50 p75 Max Mean Min p25 p50 p75 Max\nProfitability -9.106 -11.133 -10.165 -14.903 -10.561 -1.025 2 1 2 2 2 3',8);
  assert.deepEqual(s.tables.map(x=>[x.loc,x.group,x.bad]),[[8,1,true],[8,2,false]]);
  assert.match(s.tables[0].formula,/Min -11.133 > Median -14.903/);
});
test('descriptive bounds, SD, equality and partial data in delimited text',()=>{
  const s=newStats();
  scanText(s,'项目,平均值,标准差,最小值,第一四分位数,中位数,第三四分位数,最大值\nA,3,0,3,3,3,3,3\nB,5,1,0,1,2,3,4\nC,-4,-1,-5,-4,-4,-3,-3\nD,,,-1,,2,,1\nE,1,1,0,3,2,4,5\nF,,,,,,,',0,'csv');
  assert.deepEqual(s.tables.map(x=>[x.loc,x.bad]),[[2,false],[3,true],[4,true],[5,true],[6,true]]);
  assert.match(s.tables[1].formula,/Mean 5 > Max 4/);
  assert.match(s.tables[2].formula,/SD -1 < 0/);
  const u=newStats();
  scanText(u,'Name\tSD\nA\t−0.01\nB\t0',0,'tsv');
  assert.deepEqual(u.tables.map(x=>x.bad),[true,false]);
  const plain=newStats();
  scanText(plain,'变量 标准差\n质量 −1\n时间 0\n表 2\n温度 -3');
  assert.deepEqual(plain.tables.map(x=>x.bad),[true,false]);
});
test('percentile aliases, column order, units and table boundaries',()=>{
  const s=newStats();
  scanText(s,'Min Q1 Median Q3 Max Mean Standard deviation\nRow 1 2 3 4 5 0 1\nTable 2. Other\nOther 1 2 3 4 5 0 1\nMin 25% 50% 75% Max\nValid 0 1 2 3 4\nWrong 0 2 1 3 4\nShort 1 2 3\nMixed 1 2 3% 4 5\nExtra 1 2 3 4 5 0',1);
  scanText(s,'Next page 1 2 3 4 5',2);
  assert.deepEqual(s.tables.map(x=>x.bad),[true,false,true]);
  assert.match(s.tables[2].formula,/Q1 2 > Median 1/);
});
test('paired rows check a range once per group, including signed bounds',()=>{
  const s=newStats();
  scanText(s,'Score\nMean (SD) -1 (2) 7 (3)\nMedian [Min, Max] -2 [-4, -1] 3 [4, 9]',4);
  assert.deepEqual(s.tables.map(x=>[x.group,x.values.min,x.bad]),[[1,'-4',false],[2,'4',true]]);
  assert.match(s.tables[1].formula,/Min 4 > Median 3/);
});
test('packed cells retain missing slots and exclude trailing tests',()=>{
  const s=newStats();
  scanText(s,'A Mean (SD)\n[range]\nB Mean (SD)\n[range]\nAge - 6 (1) [2–5] -3 .01',2);
  assert.deepEqual(s.tables.map(x=>[x.group,x.values,x.bad]),[[2,{mean:'6',sd:'1',min:'2',max:'5'},true]]);
  scanText(s,'A 均值 ± 标准差 B 均值 ± 标准差\n评分 10\n±2\n11\n±-3\nNote. end\nX 1±-1 2±-2',3);
  assert.deepEqual(s.tables.slice(1).map(x=>[x.layout,x.bad]),[['wrapped',false],['wrapped',true]]);
});
test('vertical blocks require matching widths and never bridge pages',()=>{
  const s=newStats();
  scanText(s,'Trial A\nMean 1 2\nSD 3 4\nMin 0 3\nMax 6 8\nTrial B\nMean 1 2\nSD 3\nMin 4 5\nMax 6 8',5);
  scanText(s,'Mean 4 2',6);
  scanText(s,'SD -1 -2',7);
  assert.deepEqual(s.tables.map(x=>[x.loc,x.bad]),[[5,false],[5,true]]);
});
test('correlation coefficients are kept out of the descriptive block',()=>{
  const s=newStats();
  scanText(s,'Mean SD Min Max (1) (2)\n1 A 2 1 0 5 1\n2 B 4 2 0 3 -.8* 1\n3 C 1 1 0 2 .1 -.4\n4 D 1 2 3 4 .1 .1',7);
  assert.deepEqual(s.tables.map(x=>[x.values.max,x.bad]),[['5',false],['3',true],['2',false]]);
});
test('skip ambiguous mixed headings, incomplete blocks, SE and changes in layout',()=>{
  const s=newStats();
  scanText(s,'Mean (SD) or N (%)\nCases 4 (20)\nMean ± SE\nAge 8 ± 1\nMean (SD) Mean (SD)\nA 5 (1)\nTable 2\nB 3 (2) 4 (2)',1);
  assert.equal(s.tables.length,0);
});
test('trailing test statistics are not SD cells in a wrapped header',()=>{
  const s=newStats();
  scanText(s,'Control group (N = 27) Mean (S.D.)\n[range]\nGroup difference\nStudent’s T P-value\nAge 29.05 (5.38) [18–39] 27.70 (5.82) [18–40] 0.81 0.42',5);
  assert.equal(s.tables.length,0);
});

test('figure positions do not set the statistical alternative',()=>{
  const s=newStats();
  scanText(s,'Fig 5 left side, left panel, t(39)=0.128, p=.449. 右侧面板 Z=-1.96,p=.050。Right-sided test Z=1.96,p=.025');
  assert.deepEqual(s.rows.map(r=>[r.tail,r.status]),[[undefined,'unknown'],[undefined,'ok'],['right','ok']]);
});

test('directional alternatives are signed, rounded and separate from mismatches',()=>{
  const s=newStats();
  scanText(s,'t(44)=3.18, p=.001. Next t(104)=1.64, p=.95, 1-tailed. Left-tailed Z=-1.96, p=.025. Right-tailed r(18)=.50, p=.0124.');
  assert.deepEqual(s.rows.map(x=>x.status),['unknown','unknown','ok','ok']);
  assert.equal(s.rows[0].review,'possible');
  assert.equal(s.rows[1].review,'direction');
  assert.ok(Math.abs(s.rows[1].tails.left-.9479867)<1e-6);
  assert.ok(Math.abs(s.rows[2].expected-.0249979)<1e-6);
  assert.ok(Math.abs(s.rows[3].tails.right-.0123848)<1e-6);
});
test('rank correlations need method review without a Pearson reference p',()=>{
  const s=newStats();
  scanText(s,'Pearson r(18)=.50, p=.20, Spearman r(18)=.50, p=.20. Kendall’s r(18)=.50, p=.025. '+
    '秩相关 r(18)=.50,p=.20。r(18)=.50,p=.025 (Spearman). Pearson r(18)=.50,p=.025.');
  assert.deepEqual(s.rows.map(x=>statusAt(x,.05)),['changed','unknown','unknown','unknown','unknown','ok']);
  for(const row of s.rows.slice(1,5)){
    assert.equal(row.review,'rank');
    assert.equal(row.expected,undefined);
    assert.equal(row.tails,undefined);
  }
});
test('adjacent n supplies Pearson degrees of freedom only for simple correlations',()=>{
  const s=newStats();
  scanText(s,'r=.50, p=.20, n=20. t(18)=2.10, p=.05. n=20, r=.50, p=.025. r=.50, n=20, p=.20. '+
    'Spearman r=.50,p=.20,n=20. Partial correlation r=.50, p=.20, n=20. r=.50, p=.20. n=20.');
  assert.deepEqual(s.rows.map(x=>x.kind),['r','t','r','r','r','r']);
  assert.ok(Math.abs(s.rows[0].expected-.02476956)<1e-7);
  assert.equal(s.rows[0].sample,20);
  assert.equal(statusAt(s.rows[0],.05),'changed');
  assert.equal(s.rows[2].status,'ok');
  assert.equal(s.rows[3].status,'mismatch');
  assert.deepEqual(s.rows.slice(-2).map(x=>[x.review,x.expected]),[['rank',undefined],['sampleMethod',undefined]]);
});
test('previous methods page, local exceptions, and independent documents',()=>{
  const s=newStats();
  scanText(s,'Statistical methods\nAll tests were two-sided.',1);
  scanText(s,'Results. t(10)=2.228,p=.025. For a one-tailed test t(10)=2.228,p=.025.',5);
  assert.deepEqual(s.rows.map(x=>[x.status,x.ref]),[['mismatch',1],['unknown',undefined]]);
  const u=newStats();
  scanText(u,'t(10)=2.228,p=.025',5);
  assert.equal(u.rows[0].review,'possible');
  scanText(u,'We used one-sided paired t-tests.',6);
  scanText(u,'t(10)=2.228,p=.025',8);
  assert.equal(u.rows.at(-1).ref,6);
});
test('equivalence and correction prompts never become significance changes',()=>{
  const s=newStats();
  scanText(s,'Equivalence test t(38)=-1.812,p=.039. Bonferroni t(39)=2.982,p=.015. 普通双侧检验 t(38)=-1.812,p=.039');
  assert.deepEqual(s.rows.map(x=>x.review),['tost','adjusted',undefined]);
  assert.deepEqual(s.rows.map(x=>statusAt(x,.05)),['unknown','unknown','changed']);
});
test('unexplained errors stay visible even when one tail is suggested',()=>{
  const s=newStats();
  scanText(s,'单侧检验 t(32)=1.352,p=.001。双侧检验 t(18)=-0.12,p=.09。Z=4.50,p>.05。右尾检验 Z=-1.96,p=.025。F(3,133)=2.37,p=.09');
  assert.ok(s.rows.length===5&&s.rows.every(r=>r.status==='mismatch'));
  assert.ok(s.rows[3].expected>.97);
});

test('symbol subsets use their own glyph names, not global character codes',()=>{
  const fonts=new Map(['H11021','H11022'].map((name,i)=>[i,{name:'Universal-GreekwithMathPi',differences:new Map([[3,name]])}]));
  assert.equal(pdfText([0,1,2].map(fontName=>({fontName,str:'\x03'})),fonts),'<>\x03');
});
test('page continuation across a table, without joining a different test',()=>{
  const s=newStats();
  scanText(s,'test x2(3, N = 91) = 16.10,',2);
  scanText(s,'Figure 3\nF\n(1, 51)\nMean 3.34\np < .0001. More text.',3);
  assert.deepEqual(s.rows.map(x=>[x.kind,x.loc,x.endPage,x.status]),[['χ²',2,3,'mismatch']]);
  assert.deepEqual(s.values.map(v=>v.value),['3.34']);
  scanText(s,'F(1,100)=10.12,',4);
  scanText(s,'A different test t(22)=1.6,\np = .119',5);
  assert.equal(s.rows.length,2);
  assert.equal(s.rows[1].kind,'t');
});
test('df OCR, scientific notation, optional N and decimal rounding',()=>{
  const s=newStats();
  scanText(s,'F(l, 52) = 7.03, p < .01\nZ = 4.5, p = 6.8 × 10⁻⁶\nt(89) = 17.0, p < 10-6\nχ²(4, N=322) = 391.671, p > .001\nZ = 5.0, p < 1e-50');
  assert.deepEqual(s.rows.map(x=>x.status),['mismatch','ok','ok','mismatch','mismatch']);
  assert.deepEqual(s.rows[0].repaired,[1,52]);
  assert.equal(s.rows[2].p,.000001);
});
test('show constants without treating them as diverse endings, with optional override',()=>{
  const s=newStats();
  scanText(s,Array(24).fill('1.96').join(' ')+' '+[3,4,5,6,7,8,9,10,11].map(x=>x+'.72').join(' '));
  const g=suffixGroups(s)[0];
  assert.ok(g.flag&&g.bins[0].concentrated&&!g.bins[0].flag&&g.bins[1].flag);
  assert.ok(suffixGroups(s,2,20,20,1)[0].bins[0].flag);
});
test('column denominator, multiline labels, published numerator and explicit fractions',()=>{
  const s=newStats();
  scanText(s,'Group A\nN = 40\nGroup B\nN = 60\nCases 12 (30%) 12 (25%)\nMore 1/2 (50%)',2);
  assert.equal(s.tables.length,3);
  assert.equal(s.tables.filter(x=>x.bad).length,1);
  assert.match(s.tables.find(x=>x.bad).formula,/12 \/ 60/);
});
test('a previous group size is used only with corroboration and as an upper bound',()=>{
  const s=newStats();
  scanText(s,'GroupA (n = 40) GroupB (n = 50)',1);
  scanText(s,'Table 2\nPercentage of participants\nGroupA GroupB\nCold 4 (10) 2 (4)\nHot 8 (20) 5 (10)\nDry 10 (25) 6 (12)\nWet 4 (20) 10 (10)',2);
  assert.deepEqual(s.tables.filter(x=>x.bad).map(x=>[x.kind,x.ref,x.loc]),[['bound',1,2]]);
});
test('alternative partitions, mean changes and reversed interval limits',()=>{
  const s=newStats();
  scanText(s,'A (n=10) B (n=20)\nScore 10 ± 1 7 ± 2',1);
  scanText(s,'A (n=15) B (n=15)\nScore 8 ± 1 12 ± 2\nBP baseline 3.00 ± 1 7 ± 1\nBP final 5.00 ± 1 9 ± 1\nBP change 0.12 ± 0.1 2 ± 0.2\nDiff 95% CI P\nLower Upper\nMonth 2 5 ± 1 8 ± 2 -3 -2 -4 .01',2);
  assert.deepEqual(s.tables.filter(x=>x.bad).map(x=>x.kind),['partition','change','ci']);
});
test('labeled data columns and no guessed labels for raw numbers',()=>{
  const s=newStats();
  scanText(s,'count,n,percent,baseline,final,change,lower,upper\n10,40,25%,1.00,1.50,.50,0,1\n12,40,25%,1,8,2,1,-1',0,'csv');
  assert.equal(s.tables.length,6);
  assert.equal(s.tables.filter(x=>x.bad).length,3);
  const t=newStats();
  scanText(t,'A,B,C\n10,4,3',0,'csv');
  assert.deepEqual(t.tables,[]);
});
test('matrix prompts retain specific coefficients and survive report serialization',()=>{
  const s=newStats();
  scanText(s,',A,B,C\nA,1,.90,.90\nB,.90,1,-.90\nC,.90,-.90,1',0,'csv');
  const {tables,correlation}=JSON.parse(JSON.stringify(s));
  assert.equal(correlation.triples,1);
  assert.deepEqual(tables.map(x=>x.kind),['corrTriple']);
  assert.equal(tables[0].loc,2);
  assert.equal(tables[0].ref,4);
  assert.match(tables[0].raw,/A \/ B \/ C .*-.90/);
  assert.match(tables[0].formula,/< 0/);
});
test('matrix checks require labels, never fill missing pairs or mistake rounding for conflicts',()=>{
  const t=newStats();
  scanText(t,'\tA\tB\tC\nA\t1\t\t\nB\t.71\t1\t\nC\t.71\t.00\t1',0,'tsv');
  assert.equal(t.correlation.triples,1);
  assert.deepEqual(t.tables,[]);
  const u=newStats();
  scanText(u,'Variable,A,B,C\nA,1,.9,.90\nB,.94,1,NA\nC,.90,,1');
  assert.equal(u.correlation.triples,0);
  assert.equal(u.correlation.missing,1);
  assert.deepEqual(u.tables,[]);
  const v=newStats();
  scanText(v,',A,B,C\nB,1,.90,.90\nA,.90,1,-.90\nC,.90,-.90,1',0,'csv');
  assert.equal(v.correlation,undefined);
});
test('matrix prompts separate range, symmetry and diagonal errors',()=>{
  const s=newStats();
  scanText(s,'Correlation,A,B,C\nA,1.00,.80,1.12\nB,.50,1.00,.20\nC,1.12,.20,.85',0,'csv');
  assert.deepEqual(s.tables.map(x=>x.kind).sort(),['corrDiagonal','corrRange','corrSymmetry']);
});
test('four individually feasible triples can fail the full matrix check',()=>{
  const s=newStats();
  scanText(s,',A,B,C,D\nA,1\nB,-.40,1\nC,-.40,-.40,1\nD,-.40,-.40,-.40,1',0,'csv');
  assert.equal(s.correlation.triples,4);
  assert.deepEqual(s.tables.map(x=>x.kind),['corrPSD']);
  assert.match(s.tables[0].formula,/< 0/);
});
test('repeat evidence is independent of ending settings and restricted to structured data',()=>{
  const s=newStats(),input=Array(100).fill('0.72').join('\n');
  scanText(s,input);
  assert.equal(suffixGroups(s)[0].flag,false);
  assert.equal(s.tables.length,1);
  assert.equal(s.tables[0].kind,'repeatedValue');
  assert.equal(s.tables[0].count,100);
  assert.equal(s.tables[0].lines.at(-1),100);
  const t=newStats();
  scanText(t,input,5);
  assert.deepEqual(t.tables,[]);
  const u=newStats();
  scanText(u,['id,value',...Array.from({length:20},(_,i)=>i+','+(i<10?'.720':'.72%'))].join('\n'),0,'csv');
  assert.deepEqual(u.tables,[]);
});
test('only complete duplicate records match, including text, decimal equivalents and units',()=>{
  const s=newStats();
  scanText(s,'Group\tA\tB\nx\t1.50\t3\nx\t1.5\t3\ny\t1.5\t3\nNA\t1.5\t3\nNA\t1.5\t3\nx\t1.5%\t3\nx\t1\t1\nx\t1\t1',0,'tsv');
  assert.deepEqual(s.tables.map(x=>[x.kind,x.lines]),[['repeatedRow',[2,3]]]);
});
