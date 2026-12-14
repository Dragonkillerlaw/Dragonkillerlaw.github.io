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

test('a narrow repeated strip supplies multiple locations',()=>{
  const a=sample(90);
  for(let y=0;y<106;y++)for(let x=0;x<30;x++)a.g[(y+12)*192+123+x]=a.g[(y+19)*192+25+x];
  const hit=scan([a]).hits[0];
  assert.ok(hit.r>.99 && hit.votes>=2);
  for(const [left,right,r] of [[hit.boxA,hit.boxB,hit.r],...hit.evidence]){
    assert.ok(Math.abs(right[0]-left[0]-98)<3 && Math.abs(right[1]-left[1]+7)<3);
    assert.ok(r>.85);
  }
});
test('scaled local crop rotated through 180 degrees',()=>{
  const a=sample(8),b=sample(71);
  for(let y=0;y<112;y++)for(let x=0;x<160;x++){
    b.g[(130-y)*192+175-x]=a.g[(20+(y>>1))*192+44+(x>>1)];
  }
  const hit=scan([a,b]).hits.find(m=>m.a!==m.b&&m.t===3&&m.boxA);
  assert.ok(hit.r>.92 && hit.boxB[2]===2*hit.boxA[2]);
});
test('oblique local rotation',()=>{
  const a=sample(8),b=sample(71),angle=Math.PI/12,c=Math.cos(angle),s=Math.sin(angle);
  // Use spatially correlated texture so interpolation preserves local structure.
  const raw=a.g.slice();
  for(let y=0;y<144;y++)for(let x=0;x<192;x++)a.g[y*192+x]=raw[(y>>2)*192+(x>>2)];
  for(let y=10;y<130;y++)for(let x=28;x<160;x++){
    const i=Math.round(96+c*(x-96)+s*(y-72)),j=Math.round(72+c*(y-72)-s*(x-96));
    if(j>0&&j<144)b.g[y*192+x]=a.g[j*192+i];
  }
  assert.ok(scan([a,b]).hits.some(m=>m.a!==m.b&&m.deg===15&&m.t===0&&m.votes>=2));
});
test('striped chart bars do not count as repeated local evidence',()=>{
  const a=sample(501);a.g.fill(255);
  for(let y=12;y<=130;y++)for(let x=12;x<180;x++){
    if(x%48<32)a.g[y*192+x]=(x+y)%7<3?60:200;
  }
  assert.deepEqual(scan([a]).hits,[]);
});

function twoPanels(seed){
  const a=sample(seed),src=a.g.slice();
  a.g.fill(255);
  for(let y=0;y<44;y++)for(let x=0;x<132;x++){
    const v=src[(y>>1)*192+(x>>1)];
    a.g[(y+12)*192+29+x]=v;
    a.g[(y+80)*192+160-x]=v+20;
  }
  return a;
}
test('detect separated panels even with no accepted local keypoints',()=>{
  const a=twoPanels(75),{hits,panels}=scan([a]);
  assert.equal(panels[0].length,2);
  const pair=hits.find(m=>m.panel);
  assert.deepEqual(pair.panel,[1,2]);
  assert.ok(pair.t===1&&pair.r>.999&&pair.boxA[1]<60&&pair.boxB[1]>=80);
});
test('compare panels across files, keep original coordinates',()=>{
  const a=twoPanels(76),b=twoPanels(77);
  for(let y=0;y<44;y++)for(let x=0;x<132;x++)
    b.g[(y+80)*192+29+x]=a.g[(y+12)*192+29+x];
  const hit=scan([a,b]).hits.find(m=>m.a===0&&m.b===1&&m.panel&&m.t===0);
  assert.ok(hit&&hit.r>.999&&hit.boxA[1]<60&&hit.boxB[1]>75);
});
test('a common stripe layout alone is insufficient',()=>{
  const a=twoPanels(321);
  for(let y=0;y<44;y++)for(let x=0;x<132;x++){
    a.g[(y+12)*192+29+x]=a.g[(y+80)*192+29+x]=200-Math.round(154*Math.exp(-((y-21)**2)/20));
  }
  assert.equal(scan([a]).hits.length,0);
});
