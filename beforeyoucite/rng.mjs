// Compare contiguous observations with explicitly supplied scientific examples.
// No generator is run here. A hit describes a numerical match, not its origin.
export function scanRng(columns,streams){
  const result={hits:[],checked:0,limited:false};
  const FIT=5,WINDOW=12,EPS=5e-8;
  const MAX_STREAMS=128,MAX_WINDOWS=65536,MAX_COLUMNS=256,MAX_HITS=24;
  let referenceBudget=131072,cellBudget=200000,comparisonBudget=1000000,pointBudget=8192;
  if(!streams.length||!columns.length)return result;
  if(streams.length>MAX_STREAMS||columns.length>MAX_COLUMNS)result.limited=true;

  // Index the relative shape of the five calibration points. The two extrema
  // are ordered by position, so a negative slope has the same signature.
  // The other three coordinates each use 16 bins. All index arrays together
  // occupy < 1 MiB, independent of the number of input rows.
  const heads=new Uint32Array(25*4096);
  const next=new Uint32Array(MAX_WINDOWS),offsets=new Uint32Array(MAX_WINDOWS);
  const ids=new Uint8Array(MAX_WINDOWS),ends=new Uint32Array(MAX_STREAMS);
  const scratch=new Float64Array(WINDOW);
  const read=(sequence,i,observed)=>{
    const item=sequence[i];
    if(!observed)return item;
    return typeof item?.at==='string'&&item.at.trim()?item.value:NaN;
  };
  function signature(sequence,start,observed){
    let low=0,high=0,min=Infinity,max=-Infinity,turns=0;
    for(let i=0;i<WINDOW;i++){
      const x=read(sequence,start+i,observed);
      if(!Number.isFinite(x)||Math.abs(x)>1e100)return;
      scratch[i]=x;
      if(i<FIT){
        if(x<scratch[low])low=i;
        if(x>scratch[high])high=i;
      }
      if(i>1&&(x>scratch[i-1])!==(scratch[i-1]>scratch[i-2]))turns++;
      min=Math.min(min,x);max=Math.max(max,x);
    }
    const span=scratch[high]-scratch[low];
    if(turns<2||span<1e-8||span<(max-min)*.05||Math.max(Math.abs(min),Math.abs(max))>span*1e5)return;

    // Reject categorical codes, short decimal grids and nearly repeated points.
    // These are coverage rules, not a goodness-of-fit or randomness test.
    const step=10**(Math.floor(Math.log10(max-min))-5);
    let fine=0;
    for(let i=0;i<WINDOW;i++){
      const x=scratch[i],q=x/step;
      if(!Number.isInteger(x)&&Math.abs(q-Math.round(q))>1e-4)fine++;
      for(let j=0;j<i;j++)if(Math.abs(x-scratch[j])<=span*EPS*8)return;
    }
    if(fine<6)return;
    if(low>high)[low,high]=[high,low];
    const delta=scratch[high]-scratch[low],key=(low*5+high)*4096;
    const shape=[];
    for(let i=0;i<FIT;i++)if(i!==low&&i!==high)shape.push((scratch[i]-scratch[low])/delta);
    return {key,shape,span};
  }
  const bin=x=>Math.max(0,Math.min(15,Math.floor(16*x)));
  let size=0;
  build:for(let id=0;id<Math.min(streams.length,MAX_STREAMS);id++){
    const seq=streams[id].values;
    const end=ends[id]=Math.min(seq.length,referenceBudget);
    if(end<seq.length)result.limited=true;
    referenceBudget-=end;
    for(let offset=0;offset+WINDOW<=end;offset++){
      const ref=signature(seq,offset,false);
      if(!ref)continue;
      if(size===MAX_WINDOWS){result.limited=true;break build;}
      const [a,b,c]=ref.shape;
      const key=ref.key+bin(a)*256+bin(b)*16+bin(c);
      offsets[size]=offset;ids[size]=id;
      next[size]=heads[key];
      heads[key]=++size; // one-based links reserve zero for the end of a chain
    }
  }
  if(!size)return result;

  function verify(col,start,end,id,offset,span){
    const stream=streams[id],seq=stream.values,cells=col.cells;
    // Shift the observations before fitting to avoid cancellation. Never
    // estimate or tighten either coefficient using the validation points.
    const x0=seq[offset],y0=cells[start].value;
    let sx=0,sy=0,sxx=0,sxy=0;
    for(let k=1;k<FIT;k++){
      const x=seq[offset+k]-x0,y=cells[start+k].value-y0;
      sx+=x;sy+=y;sxx+=x*x;sxy+=x*y;
    }
    const scale=(FIT*sxy-sx*sy)/(FIT*sxx-sx*sx);
    const shift=(y0-scale*x0)+(sy-scale*sx)/FIT;
    if(!scale||!Number.isFinite(scale)||!Number.isFinite(shift))return;
    let maxError=0;
    const points=[],seen=new Set();
    const available=Math.min(end-start,ends[id]-offset);
    for(let k=0;k<available;k++){
      const observed=read(cells,start+k,true),source=seq[offset+k];
      const predicted=scale*source+shift,error=Math.abs(observed-predicted);
      if(!Number.isFinite(error)||error>span*EPS||seen.has(observed))break;
      if(points.length>=pointBudget){result.limited=true;break;}
      seen.add(observed);
      points.push({at:cells[start+k].at,observed,predicted});
      maxError=Math.max(maxError,error);
    }
    if(points.length<WINDOW)return;
    return {sheet:col.sheet,label:col.label,generator:stream.generator,seed:stream.seed,
      offset,start,scale,shift,maxError,points};
  }

  for(let column=0;column<Math.min(columns.length,MAX_COLUMNS);column++){
    const col=columns[column],cells=col.cells;
    const end=Math.min(cellBudget,cells.length);
    if(end<cells.length)result.limited=true;
    cellBudget-=end;
    const covered=new Map();
    for(let start=0;start+WINDOW<=end;start++){
      const obs=signature(cells,start,true);
      if(!obs)continue;
      result.checked++;
      // A tiny perturbation can cross a bin boundary. Query every bin that
      // could represent the calibrated shape at our pointwise tolerance.
      const [a,b,c]=obs.shape,pad=8*EPS;
      for(let i=bin(a-pad);i<=bin(a+pad);i++)
      for(let j=bin(b-pad);j<=bin(b+pad);j++)
      for(let k=bin(c-pad);k<=bin(c+pad);k++){
        const key=obs.key+i*256+j*16+k;
        for(let link=heads[key];link;link=next[link-1]){
          if(comparisonBudget--<=0){result.limited=true;return result;}
          const id=ids[link-1],offset=offsets[link-1];
          const alignment=id+':'+(offset-start);
          if(start<covered.get(alignment))continue;
          const hit=verify(col,start,end,id,offset,obs.span);
          if(!hit)continue;
          result.hits.push(hit);
          covered.set(alignment,start+hit.points.length);
          pointBudget-=hit.points.length;
          if(result.hits.length>=MAX_HITS||pointBudget<WINDOW){result.limited=true;return result;}
        }
      }
    }
  }
  return result;
}
