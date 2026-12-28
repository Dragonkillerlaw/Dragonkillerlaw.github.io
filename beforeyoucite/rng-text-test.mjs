import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {rngTextColumns} from './rng-text.mjs';
import {scanRng} from './rng.mjs';

const series=Array.from({length:12},(_,i)=>String(i+1));
test('Numeric text keeps quoted headers, sheet addresses, exponent notation and breaks',()=>{
  const csv=['\ufeffid,"Measured, ""A"""','a,2e+1','b,NA','c,4','',...series.map(n=>'x,"'+n+'"')].join('\r\n');
  const {columns,limited}=rngTextColumns(csv,'csv');
  assert.equal(limited,false);
  assert.equal(columns.length,1);
  assert.equal(columns[0].label,'B · Measured, "A"');
  assert.deepEqual(columns[0].cells.slice(0,5),[{at:'B2',value:20},null,{at:'B4',value:4},null,{at:'B6',value:1}]);
  const tsv=series.map(n=>'\t'.repeat(26)+n).join('\n');
  assert.equal(rngTextColumns(tsv,'tsv').columns[0].cells[11].at,'AA12');
});
test('Blank lines, units and formulas break runs; bad quoting stops the scan',()=>{
  for(const value of ['','-','1%','=4+1','5 mg']){
    const text=[...series.slice(0,6),value,...series.slice(6)].join('\n');
    assert.equal(rngTextColumns(text,'csv').columns.length,0);
  }
  assert.equal(rngTextColumns(['a,"b',...series].join('\n'),'csv').limited,true);
});
test('Embedded references include the independently generated synthetic demo',()=>{
  const lib=JSON.parse(readFileSync(new URL('rng-library.json',import.meta.url)));
  const streams=lib.streams.map((data,i)=>{
    const bytes=Buffer.from(data,'base64'),n=lib.generators.length;
    assert.equal(bytes.length,lib.length*8);
    return {generator:lib.generators[i%n],seed:lib.seeds[Math.floor(i/n)],values:Float64Array.from({length:lib.length},(_,j)=>bytes.readDoubleLE(8*j))};
  });
  const demo='13.3810514076\n9.06812525892\n10.06564032736\n10.81503256599\n8.42215394275\n10.00413114581\n9.99821922828\n6.49055138731\n12.03531601133\n11.20099703184\n8.74914205207\n9.65690347761';
  const {hits}=scanRng(rngTextColumns(demo,'tsv').columns,streams);
  assert.equal(hits.length,1);
  assert.equal(hits[0].seed,7);
  assert.equal(hits[0].generator,'NumPy RandomState.randn');
  assert.equal(hits[0].points.length,12);
});
