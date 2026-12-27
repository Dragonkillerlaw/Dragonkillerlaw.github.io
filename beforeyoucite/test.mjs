import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scan} from './engine.mjs';
import {guidedSearch,sameLocation,expandFigures,panelSweep} from './guided.mjs';
import {deepRequest,reviewCodes,proposals,fastGroups,figureGroups} from './vision.mjs';

test('proposed regions need matching pixel detail, including a reflected overlap',()=>{
  const a=sample(71),b=sample(78),noise=sample(11);
  for(let y=0;y<144;y++)for(let x=0;x<192;x++)b.g[y*192+191-x]=a.g[y*192+x];
  const box=[40,40,960,960];
  const r=guidedSearch([a,b,noise],[{a:0,b:1,A:box,B:box},{a:0,b:0,A:box,B:box},{a:0,b:2,A:box,B:box}]);
  assert.equal(r.length,1);assert.equal(r[0].t,1);assert.ok(r[0].r>.99);
  assert.ok(sameLocation(r[0],{...r[0],a:1,b:0}));
});
test('AI jobs remain within their document and only send selected fields',()=>{
  const imgs=[0,1,0].map(doc=>({doc,w:320,h:240,url:'data:image/jpeg;base64,AQ==',name:'private.pdf',stats:'private'}));
  assert.deepEqual(figureGroups(imgs,0),[[0,2]]);
  assert.deepEqual(fastGroups([{a:0,b:1},{a:0,b:2},{a:0,b:0,reason:'graphic'},{a:0,b:0,guided:true}],imgs,0),[[1]]);
  assert.ok(!JSON.stringify(deepRequest(imgs)).includes('private'));
});
test('a suggested figure pair can recover an adjacent mirrored subpanel',()=>{
  const a=sample(53),b=sample(54),other=sample(55);
  a.panels=b.panels=other.panels=[[20,30,90,65]];
  for(let y=30;y<95;y++)for(let x=20;x<110;x++)b.g[y*192+129-x]=a.g[y*192+x];
  const matches=expandFigures([a,b,other],[{a:0,b:1},{a:1,b:0}]);
  assert.equal(matches.length,1);assert.ok(matches[0].expanded&&matches[0].r>.99);
  assert.equal(matches[0].t,1);
});
test('independent deep sweep checks separated regions when the model proposes nothing',()=>{
  const a=sample(751),unrelated=sample(96);
  a.panels=unrelated.panels=[[8,17,76,63],[100,17,76,63]];
  for(let y=17;y<80;y++)for(let x=8;x<84;x++)a.g[y*192+x+92]=a.g[y*192+x];
  const matches=panelSweep([,a,unrelated]);
  assert.equal(matches.length,1);
  assert.ok(matches[0].sweep&&matches[0].a===1&&matches[0].b===1&&matches[0].r>.999);
});
test('malformed or incomplete reviews cannot hide existing candidates',()=>{
  assert.throws(()=>reviewCodes([4,3],[{id:1,decision:'shared'},{id:1,decision:'shared'}]));
  assert.throws(()=>reviewCodes([7],[{id:1,decision:'ignore'}]));
  assert.equal(reviewCodes([7],[{id:1,decision:'uncertain'}]).get(7),'uncertain');
  const r={a:1,b:2,A:[0,0,1000,1000],B:[0,0,200,200]};
  assert.deepEqual(proposals([2,9],[r,{...r,a:3},{...r,B:[0,0,1,1001]},null]),[{...r,a:2,b:9}]);
});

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
test('multiple irregular lanes detected on a continuous membrane',()=>{
  const im=sample(33);
  im.g.fill(212);
  for(let lane=0;lane<4;lane++){
    const r=[11,13,9,12][lane],s=[4,5,3,4][lane];
    for(let y=-s;y<=s;y++)for(let x=-r;x<=r;x++){
      if((x/r)**2+(y/s)**2>1)continue;
      const j=46+lane*32+x;
      im.g[(36+y)*192+j]=im.g[(102+y)*192+191-j]=30+lane*15;
    }
  }
  assert.ok(scan([im]).hits.some(m=>m.lanes===4&&m.t===1&&m.r>.98&&!m.reason));
});
test('channel overlays are retained with a reason, plain repeats are not hidden',()=>{
  const im=twoPanels(77);
  im.color=new Uint16Array(96*72);
  for(let i=0;i<im.color.length;i++)im.color[i]=(20<<5)+(i>=96*34?12:0);
  for(let y=0;y<44;y++)for(let x=0;x<132;x++)im.g[(y+80)*192+29+x]=im.g[(y+12)*192+29+x];
  assert.ok(scan([im]).hits.some(m=>m.panel&&m.reason==='merge'));
  im.color.fill(20<<5);
  assert.ok(scan([im]).hits.some(m=>m.panel&&!m.reason));
});
test('a common stripe layout alone is insufficient',()=>{
  const a=twoPanels(321);
  for(let y=0;y<44;y++)for(let x=0;x<132;x++){
    a.g[(y+12)*192+29+x]=a.g[(y+80)*192+29+x]=200-Math.round(154*Math.exp(-((y-21)**2)/20));
  }
  assert.equal(scan([a]).hits.length,0);
});

import {newStats,scanText,probability,statusAt,suffixGroups} from './statistics.mjs';

test('upper and two-sided tails against high-precision beta and gamma values',()=>{
  for(const [kind,x,a,b,want] of [
    ['F',3,2,57,.0577068976737325],['F',5.09,1.5,4.3,.0773954220653526],
    ['t',-2.228,10,null,.0500117718171114],['r',-.5,18,null,.0247695588041097],
    ['Z',-1.96,null,null,.0499957902964409],['χ²',14,5,null,.0156094161002669]
  ])assert.ok(Math.abs(probability(kind,x,a,b)-want)<1e-11,kind);
});
test('rounding, inequalities, context and conditional integer checks',()=>{
  const s=newStats();
  scanText(s,`F(2, 57) = 3.00, p = .003
t(10) = −2.228, p = .050
r(18) = .50, p < .05
χ²(5)=14.00, p=.016
Z=1.96, p=.050`,2);
  scanText(s,'one-tailed t(10)=2.228, p=.025',3);
  assert.equal(s.values.length,0);
  assert.deepEqual(s.rows.map(r=>statusAt(r,.05)),['changed','ok','ok','ok','ok','unknown']);
  assert.equal(statusAt(s.rows[0],.001),'mismatch');
  scanText(s,`n=20, M=3.47
n=20, mean=3.45
n=30, 43.8%
n=30, 43.3%`);
  assert.deepEqual(s.rows.slice(6).map(r=>r.status),['mismatch','ok','mismatch','ok']);
});
test('decimal strings preserve zeros, units and location across pages',()=>{
  const s=newStats();
  for(const page of [1,2])scanText(s,Array.from({length:50},(_,i)=>i+'.72').join(' '),page);
  scanText(s,'3.720 -4.720 0.72% p < .05 7.00 3.00',3);
  const g=suffixGroups(s);
  assert.equal(g.length,3);
  assert.equal(g[0].bins[0].tail,'72');
  assert.equal(g[0].bins[0].items.length,100);
  assert.equal(g[0].bins[0].items.at(-1).loc,2);
  assert.equal(g[0].bins[1].tail,'00');
  assert.equal(g[0].flag,true);
  assert.equal(suffixGroups(s,2,20,100)[0].flag,false);
  assert.equal(suffixGroups(s,3,2,100)[0].bins[0].tail,'720');
});
test('uniform control and repeated endings in different spreadsheet columns',()=>{
  const s=newStats();
  scanText(s,Array.from({length:100},(_,i)=>'"row,'+i+'",'+i+'.72,'+i+'.'+String(i).padStart(2,'0')).join('\n'),0,'csv');
  const g=suffixGroups(s);
  assert.deepEqual(g.map(x=>[x.column,x.n,x.flag]),[[2,100,true],[3,100,false]]);
  assert.equal(g[0].bins[0].items.at(-1).loc,100);
  assert.equal(suffixGroups(s,2,101)[0].flag,false);
});
