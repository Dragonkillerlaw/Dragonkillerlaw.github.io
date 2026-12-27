// Framed filled histograms and sparse dot plots only. Never compare axes,
// legends or captions. Similar curves alone are not evidence of shared data:
// require matching small-scale irregularities away from the frame as well.
function flowFrames({g,w,h}){
  const tops=[],bottoms=[],boxes=[];
  for(let y=3;y<h-4;y++){
    const start=y*w;
    for(let x=0;x<w;){
      if(g[start+x]>=235){x++;continue;}
      const left=x;
      while(x<w&&g[start+x]<235)x++;
      const len=x-left;
      if(len<62||len>440)continue;
      let above=0,below=0;
      for(let i=left;i<x;i+=2){
        above+=g[start+i-3*w]>=235;below+=g[start+i+4*w]>=235;
      }
      if(above>.39*len&&below>.28*len)tops.push([left,x-1,y]);
      if(below>.31*len)bottoms.push([left,x-1,y]);
      if(tops.length>400||bottoms.length>800)return [];
    }
  }
  function wall(x,y,H){
    let best=-1,score=.74*H;
    for(let i=Math.max(0,x-7);i<=Math.min(w-1,x+7);i++){
      let n=0;
      for(let j=y;j<y+H;j++)n+=g[j*w+i]<235;
      const value=n-.014*H*Math.abs(i-x);
      if(value>score){best=i;score=value;}
    }
    return best;
  }
  for(const [l,r,y] of tops)for(const [u,v,b] of bottoms){
    const H=b-y;
    if(H<52||H<.53*(r-l)||Math.abs(l-u)>10||Math.abs(r-v)>10)continue;
    if(H>1.4*(r-l))break;
    if(boxes.some(([x,t])=>Math.abs(l-x)<10&&Math.abs(t-y)<5))break;
    const x=wall(Math.round((l+u)/2),y,H),right=wall(Math.round((r+v)/2),y,H);
    if(x<0||right<0||right-x<58)continue;
    boxes.push([x,y,right-x,H]);
    if(boxes.length===48)return boxes;
    break;
  }
  return boxes;
}
function flowCorr(a,b){
  let s=0,t=0,ss=0,tt=0,st=0;
  for(let i=0;i<a.length;i++){
    const x=a[i],y=b[i];
    s+=x;t+=y;ss+=x*x;tt+=y*y;st+=x*y;
  }
  const n=a.length,val=(ss-s*s/n)*(tt-t*t/n);
  return val>1e-12?Math.min(1,(st-s*t/n)/Math.sqrt(val)):0;
}
function flowCurve({w,g},[x,y,W,H]){
  // Integrate only ink connected to the baseline, allowing short gaps
  // from compression. Detached numbers and gate lines contribute nothing.
  const a=[];
  for(let i=x+4;i<x+W-4;i++){
    let ink=0,gap=0;
    for(let j=y+H-5;j>=y+4;j--){
      const value=g[j*w+i];
      if(value>=165){if(++gap===3)break;}
      else gap=0;
      ink+=255-value;
    }
    a.push(ink/(170*(H-8)));
  }
  if(Math.max(...a)<.28||a.filter(x=>x>.13).length<a.length*.18||
     a.filter(x=>x<.1).length<a.length*.09||
     new Set(a.map(x=>Math.round(x*40))).size<10)return;
  // Several solid bars can share a sharp outline even when the other
  // bars differ. Look for flat plateaus above the baseline before
  // resampling, which can turn vertical edges into apparent fine detail.
  let active=0,flat=0;
  for(let i=2;i<a.length-2;i++){
    if(a[i]<.17)continue;
    active++;
    const x=a.slice(i-2,i+3);
    if(Math.max(...x)-Math.min(...x)<.03)flat++;
  }
  if(active<10||flat>.45*active)return;
  // A repeating hatch or regularly spaced bars can have many sharp edges.
  const change=a.slice(1).map((u,j)=>u-a[j]);
  for(let lag=4;lag<=change.length/3;lag++){
    if(flowCorr(change.slice(lag),change.slice(0,-lag))>.90)return;
  }
  return a;
}
function flowDetail(a,offset){
  const f=[],v=[],d=[];
  for(let i=0;i<112;i++){
    const x=Math.max(0,Math.min(a.length-1,(i+offset)*(a.length-1)/111));
    const j=x|0;
    f.push(a[j]+(x-j)*((a[j+1]??a[j])-a[j]));
  }
  for(let i=5;i<107;i++){
    let sum=0;
    for(let j=i-5;j<=i+5;j++)sum+=f[j];
    v.push(f[i]-sum/11);
    d.push(f[i+1]-f[i-1]);
  }
  // Rectangular bars, a smooth peak or a few abrupt steps are insufficient.
  let flips=0;
  for(let i=1;i<v.length;i++)if(v[i]*v[i-1]<0&&Math.abs(v[i]-v[i-1])>.012)flips++;
  if(flips<10||v.filter(x=>Math.abs(x)>.012).length<22)return;
  return {f,d,v};
}
function flowDots({w,g},[x,y,W,H]){
  // Reject axes, gates and characters by component dimensions. Deposit
  // isolated dot centroids on a normalized lattice with bilinear weights.
  const ink=new Uint8Array(W*H),queue=new Int32Array(W*H);
  for(let j=5;j<H-5;j++)for(let i=5;i<W-5;i++)ink[j*W+i]=g[(y+j)*w+x+i]<150;
  const f=new Float32Array(48*48),d=[],v=[];
  let dots=0,total=0,used=0;
  const rows=new Set(),cols=new Set();
  for(let k=0;k<ink.length;k++){
    if(!ink[k])continue;
    let n=1,s=0,t=0;
    ink[k]=0;queue[0]=k;
    for(let z=0;z<n;z++){
      const p=queue[z];s+=p%W;t+=Math.floor(p/W);
      for(let a=p-W;a<=p+W;a+=W)for(let j=a-1;j<=a+1;j++)if(ink[j]){
        ink[j]=0;queue[n++]=j;
      }
    }
    total+=n;
    if(n>Math.max(8,.0004*W*H))continue;
    dots++;used+=n;
    const X=1+45*s/n/W,Y=1+45*t/n/H,i=X|0,j=Y|0;
    cols.add(i);rows.add(j);
    for(let a=i;a<=i+1;a++)for(let b=j;b<=j+1;b++)
      f[a+b*48]+=(1-Math.abs(a-X))*(1-Math.abs(b-Y));
  }
  if(dots<45||used<.35*total||rows.size<16||cols.size<16||rows.size*cols.size<2*dots)return;
  for(let i=48;i<f.length-48;i++){
    d.push(f[i+1]-f[i-1],f[i+48]-f[i-48]);
    v.push(f[i]-(f[i-1]+f[i+1]+f[i-48]+f[i+48])*.25);
  }
  return {f,d,v};
}
export function flowSearch(images){
  const pool=[],out=[];
  images.forEach((im,b)=>{
    if(!im?.g||im.w<64||im.h<64||out.length>=48)return;
    for(const boxB of flowFrames(im)){
      const curve=flowCurve(im,boxB),center=curve&&flowDetail(curve,0);
      const q=center||flowDots(im,boxB);
      if(!q)continue;
      const hist=!!center;
      let shifts;
      for(const p of pool){
        const {a,boxA}=p;
        if(p.hist!==hist||Math.abs(boxA[2]/boxB[2]-1)>.23||Math.abs(boxA[3]/boxB[3]-1)>.23)continue;
        if(a===b&&Math.abs(boxA[0]-boxB[0])<boxA[2]&&Math.abs(boxA[1]-boxB[1])<boxA[3])continue;
        if(hist&&flowCorr(p.q.f,q.f)<.90)continue;
        shifts??=hist?[q,...[-2,-1.5,-1,-.5,.5,1,1.5,2].map(s=>flowDetail(curve,s)).filter(Boolean)]:[q];
        let best;
        for(const z of shifts){
          const r=flowCorr(p.q.f,z.f);
          if(r<(hist?.985:.94))continue;
          const texture=flowCorr(p.q.v,z.v),edge=flowCorr(p.q.d,z.d);
          if(texture<(hist?.73:.86)||edge<(hist?.66:.86))continue;
          if(!best||texture>best.texture)best={r,texture,edge};
        }
        if(best)out.push({...best,a,b,boxA,boxB,t:0,family:'region',guided:true,flow:true,flowKind:hist?'histogram':'dots'});
        if(out.length===48)return;
      }
      if(pool.length<256)pool.push({a:b,boxA:boxB,q,hist});
    }
  });
  return out.sort((a,b)=>b.r-a.r);
}
