import test from 'node:test';
import assert from 'node:assert/strict';
import {flowSearch} from './flow.mjs';

function plot(kind,seed,label=0){
  const w=152,h=126,g=new Uint8Array(w*h).fill(255);
  const put=(x,y)=>{g[(y+12)*w+x+12]=44;};
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let x=0;x<=124;x++){put(x,0);put(x,96);}
  for(let y=0;y<=96;y++){put(0,y);put(124,y);}
  for(let x=84+label;x<109+label;x+=5)for(let y=13;y<19;y++)put(x,y);
  for(let x=72;x<112;x++)put(x,8);
  if(kind==='dots')for(let j=0;j<140;j++)put(8+Math.floor(rand()*104),24+Math.floor(rand()*59));
  if(kind==='grid')for(let x=10;x<=110;x+=5)for(let y=30;y<85;y+=5)put(x,y);
  if(['filled','smooth','bars'].includes(kind)){
    for(let x=1;x<124;x++){
      const envelope=Math.exp(-(((x-51)/25)**2));
      const v=kind==='bars'?(x%18<8?50:0):Math.round((kind==='filled'?56+25*rand():70)*envelope);
      for(let y=96-v;y<96;y++)put(x,y);
    }
  }
  return {w,h,g};
}
test('masked histogram detail survives different labels and sparse batches',()=>{
  const images=[];
  images[1]=plot('filled',23);images[4]=plot('filled',23,7);
  const [m]=flowSearch(images);
  assert.equal(m.flowKind,'histogram');
  assert.equal(m.a,1);assert.equal(m.b,4);assert.ok(m.flow&&m.guided&&m.r>.99);
});
test('shared axes, labels, bars and smooth envelopes do not suffice',()=>{
  for(const kind of ['empty','smooth','bars','grid','filled','dots'])
    assert.deepEqual(flowSearch([plot(kind,23),plot(kind,45)]),[],kind);
});
test('matching isolated dots survive a change in annotation',()=>{
  const [m]=flowSearch([plot('dots',13),plot('dots',13,7)]);
  assert.equal(m.flowKind,'dots');assert.ok(m.r>.95&&m.edge>.9&&m.texture>.9);
});
test('unequal solid bars with antialiased edges are not jagged histograms',()=>{
  function bars(label){
    const im=plot('empty',0,label);
    for(const [x,height] of [[9,49],[31,71],[68,34],[95,58]]){
      for(let i=0;i<15;i++)for(let j=0;j<height;j++)
        im.g[(107-j)*im.w+12+x+i]=i===0?100+x%45:i===14?98+x%56:12;
    }
    return im;
  }
  assert.deepEqual(flowSearch([bars(0),bars(7)]),[]);
});
