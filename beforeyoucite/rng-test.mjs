import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scanRng} from './rng.mjs';

// Handwritten fixtures. Neither a generator nor a seed search is involved.
const series=[.18347910821,.94630209015,.30890185192,.40210181239,.06242089362,
  .11059699281,.80389721831,.20002109757,.90301847231,.49182652092,
  .72792781827,.11496036712,.43364108812,.38009067418,.02173980265];
const stream=(values=series)=>({generator:'fixture',seed:42,values:Float64Array.from(values)});
const column=(values=series)=>({sheet:'One',label:'measurement',
  cells:values.map((value,i)=>value===null?null:{at:'B'+(i+2),value})});
const run=(observed,reference=series)=>scanRng([column(observed)],[stream(reference)]);

test('15 exact observations form one verified run, not four overlapping hits',()=>{
  const {hits,checked,limited}=run(series);
  assert.equal(limited,false);
  assert.equal(checked,4);
  assert.equal(hits.length,1);
  const [h]=hits;
  assert.deepEqual([h.sheet,h.label,h.generator,h.seed,h.start,h.offset],
    ['One','measurement','fixture',42,0,0]);
  assert.equal(h.scale,1);
  assert.equal(h.shift,0);
  assert.equal(h.maxError,0);
  assert.deepEqual(h.points,series.map((v,i)=>({at:'B'+(i+2),observed:v,predicted:v})));
  assert.equal(run(series.slice(0,12)).hits[0].points.length,12);
  assert.equal(run(series.slice(0,11)).checked,0);
});

test('signed affine match can start inside either sequence and stops at a changed value',()=>{
  for(const scale of [-3.25,.275]){
    const values=series.map(x=>scale*x+11.75);
    const {hits}=run([-.6,2.17,...values,6,8],[3,5,-2,...series,.73,.08]);
    assert.equal(hits.length,1);
    const [h]=hits;
    assert.deepEqual([h.start,h.offset,h.points.length,h.points[0].at,h.points.at(-1).at],[2,3,15,'B4','B18']);
    assert.ok(Math.abs(h.scale-scale)<1e-12);
    assert.ok(Math.abs(h.shift-11.75)<1e-12);
    assert.equal(h.maxError,Math.max(...h.points.map(p=>Math.abs(p.observed-p.predicted))));
    assert.ok(h.points.every((p,i)=>p.observed===values[i]&&p.predicted===h.scale*series[i]+h.shift));
  }
});

test('verification checks every holdout point against the original five-point fit',()=>{
  const first=series.slice(0,12);
  for(let k=5;k<12;k++){
    const perturbed=first.slice();
    perturbed[k]+=1e-6;
    assert.equal(run(perturbed).hits.length,0);
  }
  const tiny=first.slice();
  tiny[9]+=2e-8;
  const [h]=run(tiny).hits;
  assert.equal(h.scale,1);
  assert.equal(h.shift,0);
  assert.ok(h.maxError>1.99e-8);
  assert.equal(run(series.slice().reverse()).hits.length,0);
});

test('precision screen and neighbor bins distinguish coarse rounding and a tiny perturbation',()=>{
  const rounded=places=>series.map(x=>+x.toFixed(places));
  assert.equal(run(rounded(8)).hits[0].points.length,15);
  assert.equal(run(rounded(6)).hits.length,0);
  assert.equal(run(rounded(2),rounded(2)).checked,0);
  const edge=[.125,.875,.50,.325,.750,...series.slice(5)];
  const jitter=edge.slice();
  jitter[2]-=1e-9;
  assert.equal(run(jitter,edge).hits.length,1);
});

test('empty, non-numeric and non-finite cells are boundaries, never dropped',()=>{
  for(const v of [null,NaN,Infinity,'0.80']){
    const broken=series.slice();broken[6]=v;
    assert.equal(run(broken).hits.length,0);
  }
  const clipped=series.slice();clipped[12]=null;
  assert.equal(run(clipped).hits[0].points.length,12);
  const ref=series.slice();ref[9]=NaN;
  assert.equal(run(series,ref).hits.length,0);
  const parts=[column(series.slice(0,7)),column(series.slice(7))];
  assert.equal(scanRng(parts,[stream()]).hits.length,0);
  assert.deepEqual(run([...series,null,...series]).hits.map(h=>h.start),[0,16]);
});

test('constant, repeated, discrete, offset-dominated and low-variation input is skipped',()=>{
  for(const observed of [series.map(()=>.72),series.map(x=>Math.round(x*1e8)),
    series.map(x=>1e9+x),series.map(x=>x*1e-10),series.slice().sort((a,b)=>a-b),
    [...series.slice(0,8),...series.slice(3,10)]]){
    const {checked,hits}=run(observed);
    assert.equal(checked,0);
    assert.equal(hits.length,0);
  }
});

test('resource bounds are reported even if nothing was found',()=>{
  const blank={...column(),cells:Array(200001).fill(null)};
  assert.deepEqual(scanRng([blank],[stream()]),{limited:true,hits:[],checked:0,near:[],nearChecked:0});
  const emptyStream=stream([]);
  const late=scanRng([column()],[...Array(128).fill(emptyStream),stream()]);
  assert.equal(late.limited,true);
  assert.equal(late.hits.length,0);
  const many=scanRng(Array(36).fill(column()),[stream()]);
  assert.equal(many.limited,true);
  assert.equal(many.hits.length,24);
});

test('evidence is explicitly truncated for a very long matching run',()=>{
  const long=Array.from({length:8300},(_,i)=>Math.sin(2.13*i+.23)+Math.cos(.51*i+.84));
  const {hits,limited}=run(long,long);
  assert.equal(limited,true);
  assert.equal(hits.length,1);
  assert.equal(hits[0].points.length,8192);
  assert.equal(hits[0].points.at(-1).at,'B8193');
});

const change=(source,index=7)=>source.map((x,i)=>i===index?-x:x);
const extension=[...series,...series.map(x=>1+.3*x*x)];

test('one changed sign retains the complete evidence and excludes only the mismatch from maxError',()=>{
  const values=change(series);
  values[11]+=2e-8;
  const result=run(values);
  assert.equal(result.nearChecked,1);
  assert.equal(result.near.length,1);
  assert.equal(result.hits.length,0);
  assert.equal(result.checked,4);
  const [h]=result.near;
  assert.deepEqual([h.start,h.offset,h.mismatchIndex,h.scale,h.shift],[0,0,7,1,0]);
  assert.equal(h.maxError,Math.abs(values[11]-series[11]));
  assert.deepEqual(h.points,series.map((predicted,i)=>({at:'B'+(i+2),observed:values[i],predicted})));
});

test('one outlier in positions 6 through 12 cannot spoil the prefix query or refit the line',()=>{
  for(let index=5;index<=11;index++){
    const observed=extension.map(x=>-2*x+3.5);
    observed[index]=1e9;
    const {near}=run([null,...observed],[.012,.45,...extension]);
    assert.equal(near.length,1);
    assert.deepEqual([near[0].mismatchIndex,near[0].start,near[0].offset],[index,1,2]);
    assert.ok(Math.abs(near[0].scale+2)<1e-12);
    assert.ok(Math.abs(near[0].shift-3.5)<1e-12);
  }
});

test('complete runs require five good neighbors on both sides and exactly one changed value',()=>{
  assert.equal(run(series).near.length,0);
  assert.equal(run(change(series,9)).near.length,1);
  for(const i of [0,4,10,14])assert.equal(run(change(series,i)).near.length,0);
  assert.equal(run(change(series).slice(0,14)).nearChecked,0);
  const twoBad=change(change(extension,7),21);
  assert.equal(run(twoBad,extension).near.length,0);
  assert.equal(run([...series,8],[...series,9]).near.length,0);
  assert.equal(run([7,...series],[9,...series]).near.length,0);
  assert.equal(run([...change(series),.321],series).near.length,0);
});

test('missing cells, coarse data and duplicate values cannot become one-off evidence',()=>{
  for(const value of [null,NaN,Infinity,series[5]]){
    const obs=series.slice();obs[7]=value;
    const result=run(obs);
    assert.equal(result.near.length,0);
    assert.equal(result.nearChecked,0);
  }
  const coarse=change(series).map(v=>+v.toFixed(4));
  assert.equal(run(coarse).nearChecked,0);
  const cols=[column(series.slice(0,7)),column(change(series).slice(7))];
  assert.equal(scanRng(cols,[stream()]).near.length,0);
});

test('strict matches on both sides stay intact when the entire run has one change',()=>{
  const {hits,near}=run(change(extension,13),extension);
  assert.deepEqual(hits.map(h=>[h.start,h.offset,h.points.length]),[[0,0,13],[14,14,16]]);
  assert.deepEqual(near.map(h=>[h.mismatchIndex,h.points.length]),[[13,30]]);
});

test('same alignment keeps the longest whole segment, breaking ties by earlier position',()=>{
  for(const length of [15,17]){
    const second=extension.slice(13,13+length);
    const result=run([...change(series),null,...change(second)],[...series,.26,...second]);
    assert.equal(result.nearChecked,2);
    const aligned=result.near.filter(h=>h.offset===h.start);
    assert.equal(aligned.length,1);
    assert.equal(aligned[0].start,length===15?0:16);
  }
});

test('near limits leave the original strict evidence budget available',()=>{
  const cols=[...Array.from({length:13},()=>column(change(series))),column()];
  const result=scanRng(cols,[stream()]);
  assert.equal(result.near.length,12);
  assert.equal(result.limited,true);
  assert.equal(result.hits.length,1);
  assert.equal(result.hits[0].points.length,15);
  const long=Array.from({length:513},(_,i)=>Math.sin(2.13*i+.23)+Math.cos(.51*i+.84));
  const over=run(change(long),long);
  assert.equal(over.nearChecked,0);
  assert.equal(over.near.length,0);
  assert.equal(over.limited,true);
  assert.ok(over.hits.length>0);
});
