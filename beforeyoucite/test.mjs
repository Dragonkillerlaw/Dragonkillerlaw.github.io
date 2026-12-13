import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scan} from './engine.mjs';

function sample(seed){
  function noise(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return (seed>>>25)+55;}
  return {w:192,h:144,g:Uint8Array.from({length:192*144},noise),small:Uint8Array.from({length:1024},noise)};
}
test('within one raster, vertically flipped patch',()=>{
  const a=sample(17);
  for(let y=0;y<90;y++)for(let x=0;x<80;x++)a.g[(115-y)*192+105+x]=a.g[(y+10)*192+8+x];
  const hit=scan([a]).hits[0];
  assert.equal(hit.t,2);assert.ok(hit.r>0.999);assert.ok(hit.boxA);
});
test('across rasters, contrast change and horizontal flip',()=>{
  const a=sample(1),b=sample(2);
  for(let i=0;i<1024;i++)b.small[i]=a.small[i^31]+9;
  const hit=scan([a,b]).hits.find(x=>x.a!==x.b);
  assert.equal(hit.t,1);assert.ok(hit.r>0.999);assert.equal(hit.boxA,null);
});
test('no flags for unrelated noise or a flat background',()=>{
  const flat=sample(1);flat.g.fill(255);flat.small.fill(255);
  assert.equal(scan([sample(61),sample(72),flat,flat]).hits.length,0);
});
test('quarter rotation',()=>{
  const a=sample(42),b=sample(39);b.w=a.h;b.h=a.w;
  for(let y=0;y<32;y++)for(let x=0;x<32;x++)b.small[x*32+31-y]=a.small[y*32+x];
  assert.equal(scan([a,b]).hits[0].t,5);
});
