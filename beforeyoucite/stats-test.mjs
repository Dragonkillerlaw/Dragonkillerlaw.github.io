import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newStats,scanText,pdfText,suffixGroups} from './statistics.mjs';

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
