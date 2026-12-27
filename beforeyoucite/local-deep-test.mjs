import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkDeepBatch} from './guided.mjs';

// A batch can begin at any image index in a multi-document scan.
function fixture(){
  let seed=43;
  const image=()=>({w:200,h:200,g:Uint8Array.from({length:40000},()=>{
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    return 55+(seed>>>25);
  }),panels:[[50,50,100,100]]});
  const images=[];
  images[4]=image();images[6]=image();
  for(let y=50;y<150;y++)for(let x=50;x<150;x++)images[6].g[y*200+x]=images[4].g[y*200+x];
  const box=[250,250,750,750];
  return {images,regions:[{a:4,b:6,A:box,B:box}]};
}

test('local sweep needs no proposals, repeated batches keep a single independent result',()=>{
  const {images,regions}=fixture(),empty=()=>[];
  const local=checkDeepBatch({images,localDeep:true},empty);
  assert.equal(local.length,1);
  assert.ok(local[0].m.sweep&&local[0].m.guided&&local[0].prior===-1);
  const prior=local.map(x=>x.m);
  assert.deepEqual(checkDeepBatch({images,regions,prior,localDeep:true},empty),[]);
  assert.deepEqual(checkDeepBatch({images,regions:[]},empty),local);
});

test('combined and incremental reviews preserve the same local result and prior indices',()=>{
  const batch=fixture(),empty=()=>[];
  const local=checkDeepBatch({...batch,localDeep:true},empty);
  const added=checkDeepBatch({...batch,prior:local.map(x=>x.m),skipSweep:true},()=>{
    assert.fail('cached independent search must not run twice');
  });
  assert.ok(added.length&&added.every(x=>x.prior===0));
  assert.deepEqual(checkDeepBatch(batch,empty),[...local,...added]);
});

test('flow matches retain their own reason and win over generic overlapping panels',()=>{
  const {images}=fixture();
  const flow={a:4,b:6,boxA:[50,50,100,100],boxB:[50,50,100,100],t:0,
    r:.99,guided:true,flow:true,family:'region',reason:'weak'};
  const out=checkDeepBatch({images,localDeep:true},()=>[flow]);
  assert.equal(out.length,1);
  assert.equal(out[0].m.reason,'weak');
  assert.ok(out[0].m.flow);
});
