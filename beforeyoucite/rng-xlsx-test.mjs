import {test} from 'node:test';
import assert from 'node:assert/strict';
import {crc32,deflateRawSync} from 'node:zlib';
import {readRngXlsx,rngXlsxSeries,rngXlsxDateFormat} from './rng-xlsx.mjs';

test('XLSX columns keep addresses and breaks without allocating sparse rows',()=>{
  const rows=(col,start,len)=>Array.from({length:len},(_,i)=>({col,row:start+i,value:i}));
  const picked=rngXlsxSeries('Run 1',[
    {col:27,row:1,text:'VO2_3000 (L/min)'},{col:2,row:1,text:'Temperature'},
    ...rows(27,2,12),{col:27,row:14,text:'1.25'},...rows(27,15,2),
    ...rows(2,2,12),...rows(2,1048576,1),
    ...rows(1,1,11),...rows(1,13,11)
  ]);
  assert.deepEqual(picked.map(c=>c.label),['B · Temperature','AA · VO2_3000 (L/min)']);
  assert.equal(picked[1].sheet,'Run 1');
  assert.deepEqual(picked[1].cells.slice(-3),[null,{at:'AA15',value:0},{at:'AA16',value:1}]);
  assert.equal(picked[0].cells.length,14);
  assert.deepEqual(picked[0].cells.at(-1),{at:'B1048576',value:0});
});

test('XLSX date and duration styles are distinct from quoted units and scientific numbers',()=>{
  for(const id of [14,20,28,36,45,50,57,78])assert.ok(rngXlsxDateFormat(id));
  for(const code of ['yyyy-mm-dd','h:mm:ss','[hh]:mm','[$-F800]','[$-409]mmm d, yyyy'])
    assert.ok(rngXlsxDateFormat(165,code));
  for(const code of ['0.00 "m/s"','0.00E+00','[Red]0;[Blue]0','0\\h'])
    assert.ok(!rngXlsxDateFormat(165,code));
});

// Single-entry archives let Node exercise the checks that precede DOMParser.
function workbookPart(xml,declared,method=8){
  const name=Buffer.from('xl/workbook.xml'),raw=Buffer.from(xml),data=method?deflateRawSync(raw):raw;
  const local=Buffer.alloc(30),central=Buffer.alloc(46),end=Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50);central.writeUInt32LE(0x02014b50);end.writeUInt32LE(0x06054b50);
  local.writeUInt16LE(method,8);local.writeUInt32LE(crc32(raw),14);
  local.writeUInt32LE(data.length,18);local.writeUInt32LE(declared??raw.length,22);
  local.writeUInt16LE(name.length,26);local.copy(central,6,4,30);
  end.writeUInt16LE(1,8);end.writeUInt16LE(1,10);
  end.writeUInt32LE(46+name.length,12);end.writeUInt32LE(30+name.length+data.length,16);
  return Buffer.concat([local,name,data,central,name,end]);
}

test('XLSX rejects invalid, oversized and misleading compressed entries before XML parsing',async()=>{
  await assert.rejects(readRngXlsx(new ArrayBuffer(8)),/Invalid/);
  await assert.rejects(readRngXlsx(workbookPart('a',9*1024*1024)),RangeError);
  await assert.rejects(readRngXlsx(workbookPart('0'.repeat(64000),128)),RangeError);
  const corrupt=workbookPart('<workbook/>',undefined,0);
  corrupt[45]^=1;
  await assert.rejects(readRngXlsx(corrupt),/Invalid/);
  await assert.rejects(readRngXlsx(workbookPart('<!DOCTYPE workbook><workbook/>')),/Invalid/);
});
