// BeforeYouCite · local comparisons use pixel centers in working-image coordinates.
// Transform order: transpose, reflect horizontal/vertical, then rotate in screen space.
export const SIDE=17;
const R=SIDE>>1;
function map(t,x,y,n) {
  if(t&4) [x,y]=[y,x];
  return [t&1?n-1-x:x, t&2?n-1-y:y];
}
function orders(n){
  return Array.from({length:8},(_,t)=>Int32Array.from({length:n*n},(_,i)=>{
    const [x,y]=map(t,i%n,Math.floor(i/n),n);
    return x+y*n;
  }));
}
const full=orders(32), coarse=orders(5), fine=orders(SIDE);
function normalize(a,min=5){
  let s=0,q=0;
  for(let i=0;i<a.length;i++){s+=a[i];q+=a[i]*a[i];}
  const len=Math.sqrt(Math.max(0,q-s*s/a.length));
  if(len<min*Math.sqrt(a.length))return null;
  const b=new Float32Array(a.length);
  for(let i=0;i<a.length;i++)b[i]=(a[i]-s/a.length)/len;
  return b;
}
function dot(a,b,order){
  let sum=0;
  for(let i=0;i<a.length;i++)sum+=a[i]*b[order[i]];
  return Math.min(1,sum);
}
function sample(g,w,x,y){
  const i=x|0,j=y|0,u=x-i,v=y-j,k=j*w+i;
  return (1-v)*((1-u)*g[k]+u*g[k+1])+v*((1-u)*g[k+w]+u*g[k+w+1]);
}
// Form an antialiased scale space. Only the current level has to stay in memory.
function plane(im,s){
  const w=Math.floor(im.w/s),h=Math.floor(im.h/s),g=new Float32Array(w*h);
  const src=im.g,W=im.w,d=s/4;
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const x=(i+.5)*s-.5,y=(j+.5)*s-.5;
    if(s===1){g[j*w+i]=src[j*w+i];continue;}
    if(i===0||j===0||i===w-1||j===h-1)continue;
    g[j*w+i]=(sample(src,W,x-d,y-d)+sample(src,W,x+d,y-d)
        +sample(src,W,x-d,y+d)+sample(src,W,x+d,y+d))/4;
  }
  return {g,w,h,s};
}
// Reject annotations at the point of sampling. Check local tone diversity,
// orientation balance, spatial spread of edges and periodic hatch patterns.
function layout(g,w,i){
  // Long rules, gutters, ticks and near-binary halftones dominate row/column
  // profiles. Measure this on the source as well as on the antialiased level.
  let s=0,sq=0,edge=0,clipped=0,bright=0;
  for(let y=-8;y<=8;y++){
    let row=0,col=0,white=0,dark=0,whiteC=0,darkC=0;
    for(let x=-8;x<=8;x++){
      const a=g[i+y*w+x],b=g[i+x*w+y];
      row+=a;col+=b;s+=a;sq+=a*a;
      if(a>240)white++;
      if(b>240)whiteC++;
      if(a<24)dark++;
      if(b<24)darkC++;
    }
    if(Math.max(white,whiteC,dark,darkC)>=16)return true;
    bright+=white;clipped+=white+dark;
    edge+=row*row+col*col;
  }
  const variance=sq-s*s/289;
  return clipped>75||bright>60||variance<289*55||variance>289*5700||
    edge/17-2*s*s/289>.79*variance;
}
// Test a larger neighborhood on the unscaled raster. Periodic bar fills
// often survive local edge tests but repeat on a short horizontal cycle.
function context(im,x,y){
  const {g,w,h}=im;
  x=Math.max(16,Math.min(w-17,Math.round(x)));
  y=Math.max(16,Math.min(h-17,Math.round(y)));
  let quiet=0,paper=0,base=0;
  const i=y*w+x;
  for(let j=-15;j<=15;j+=2)for(let k=-15;k<=15;k+=2){
    const a=i+j*w+k;
    if(g[a]>=240||g[a]<20)paper++;
    if(Math.abs(g[a+1]-g[a-1])+Math.abs(g[a+w]-g[a-w])<8)quiet++;
    base+=Math.abs(g[a]-g[a+1])+Math.abs(g[a]-g[a+w]);
  }
  if(quiet>79||paper>80)return false;
  if(base<11000)return true;
  for(let shift=2;shift<=10;shift++){
    let u=0,v=0;
    for(let j=-13;j<=5;j+=2)for(let k=-13;k<=5;k+=2){
      const a=i+j*w+k;
      u+=Math.abs(g[a]-g[a+shift]);v+=Math.abs(g[a]-g[a+w*shift]);
    }
    if(Math.min(u,v)<base*.092)return false;
  }
  return true;
}
function texture(g,w,i){
  if(layout(g,w,i))return false;
  let xx=0,yy=0,xy=0,flat=0,extreme=0,axial=0,power=0;
  const cells=new Float32Array(9);
  for(let y=-8;y<=8;y++)for(let x=-8;x<=8;x++){
    const k=i+y*w+x,z=g[k];
    if(z<12||z>245)extreme++;
    const u=g[k+1]-g[k-1],v=g[k+w]-g[k-w],e=u*u+v*v;
    if(e<36)flat++;
    const a=Math.min(e,10000);
    power+=a;
    if(Math.min(u*u,v*v)<.015*e)axial+=a;
    cells[((x+8)/6|0)+3*((y+8)/6|0)]+=a;
    xx+=u*u;yy+=v*v;xy+=u*v;
  }
  if(extreme>135 || flat>157 || power<48000 || axial>.62*power ||
     xx*yy-xy*xy<.084*(xx+yy)**2)return false;
  let active=0;
  for(const c of cells)if(c>power*.018)active++;
  if(active<6)return false;
  for(let shift=2;shift<=6;shift++){
    let a=0,b=0,base=0;
    for(let y=-7;y<7;y+=2)for(let x=-7;x<7;x+=2){
      const k=i+y*w+x;
      base+=Math.abs(g[k]-g[k+1])+Math.abs(g[k]-g[k+w]);
      a+=Math.abs(g[k]-g[k+shift]);
      b+=Math.abs(g[k]-g[k+shift*w]);
    }
    if(Math.min(a,b)<.16*base)return false;
  }
  return true;
}
function points(im,s){
  const {g,w,h}=plane(im,s),stride=w+1,ii=new Float64Array(stride*(h+1));
  for(let y=0;y<h;y++){
    let row=0;
    for(let x=0;x<w;x++){
      row+=g[y*w+x];ii[(y+1)*stride+x+1]=ii[y*stride+x+1]+row;
    }
  }
  function mean(x,y,r){
    const p=(y-r)*stride+x-r,d=r*2+1;
    return (ii[p+d*stride+d]+ii[p]-ii[p+d]-ii[p+d*stride])/(d*d);
  }
  const score=new Float32Array(w*h), smooth=new Float32Array(w*h);
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
    const i=y*w+x;
    smooth[i]=mean(x,y,1);
    if(y>=4 && x>=4 && x<w-4 && y<h-4)score[i]=Math.abs(smooth[i]-mean(x,y,4));
  }
  const pts=[];
  for(let y=14;y<h-14;y++)outer:for(let x=14;x<w-14;x++){
    const k=y*w+x,v=score[k];
    if(v<8)continue;
    for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++){
      const a=k+j*w+i;
      if(score[a]>v||(score[a]===v&&a<k))continue outer;
    }
    if(!texture(g,w,k))continue;
    if(s>1 && layout(im.g,im.w,Math.floor((y+.5)*s)*im.w+Math.floor((x+.5)*s)))continue;
    function offset(step){
      const a=score[k-step],b=score[k+step];
      return .5*(b-a)/(2*v-a-b||1);
    }
    const u=x+offset(1),z=y+offset(w);
    if(!context(im,(u+.5)*s-.5,(z+.5)*s-.5))continue;
    const d=describe(smooth,w,u,z,0,5,3);
    if(d)pts.push({x:(u+.5)*s-.5,y:(z+.5)*s-.5,s,v,u,z,d});
  }
  pts.sort((a,b)=>b.v-a.v);
  return {pts:pts.slice(0,Math.ceil(2200/s)),smooth,w};
}
function describe(g,w,x,y,angle,n,step){
  const c=Math.cos(angle)*step,s=Math.sin(angle)*step,r=n>>1;
  const out=new Float32Array(n*n);
  let i=0;
  for(let j=-r;j<=r;j++)for(let k=-r;k<=r;k++){
    out[i++]=sample(g,w,x+k*c-j*s,y+k*s+j*c);
  }
  return normalize(out,4);
}
// Two interleaved sign hashes. A hit merely proposes a pair for verification.
function key(d,order){
  let bits=0;
  for(let i=0;i<25;i++)if(i!==12)bits=(bits<<1)|(d[order[i]]>0);
  return bits;
}
function bucket(code,odd){
  return odd?(code&0xaaaaaa)|0x1000000:code&0x555555;
}
// Verify candidate correspondences in a finer, mildly smoothed luminance field.
function verify(A,B,q,p,t,deg){
  const angle=deg*Math.PI/180;
  const a=describe(A.g,A.w,q.x,q.y,0,SIDE,q.s);
  if(!a)return null;
  let best=null;
  for(const [dx,dy] of [[0,0],[-.5,0],[.5,0],[0,-.5],[0,.5]]){
    const x=p.x+dx*p.s,y=p.y+dy*p.s;
    const b=describe(B.g,B.w,x,y,angle,SIDE,p.s);
    if(!b)break;
    const r=dot(a,b,fine[t]);
    if(!best||r>best.r)best={r,x,y};
    if(r<.70||r>.997)break;
  }
  return best;
}
function box(x,y,s){
  return [x+.5-s*SIDE/2,y+.5-s*SIDE/2,s*SIDE,s*SIDE].map(v=>Math.round(v*100)/100);
}
function project(pt,t,angle,scale){
  const [x,y]=map(t,pt.x,pt.y,1);
  const cos=Math.cos(angle)*scale,sin=Math.sin(angle)*scale;
  return [cos*x-sin*y,sin*x+cos*y];
}
function periodic(im,p){
  // Normalized autocorrelation remains informative across resampled hatch fills.
  const {g,w}=im,k=Math.round(p.y)*w+Math.round(p.x);
  for(const radius of [8,12])for(const stride of [1,w])for(let d=3;d<=radius;d++){
    let a=0,b=0,aa=0,bb=0,ab=0,n=0;
    for(let j=-radius;j<=radius-(stride===w?d:0);j++)for(let i=-radius;i<=radius-(stride===1?d:0);i++){
      const z=k+j*w+i,u=g[z],v=g[z+stride*d];
      a+=u;b+=v;aa+=u*u;bb+=v*v;ab+=u*v;n++;
    }
    if(ab-a*b/n>.80*Math.sqrt((aa-a*a/n)*(bb-b*b/n)))return true;
  }
  return false;
}
function addVote(bins,a,b,q,p,t,deg,best){
  const m={a,b,t,deg,r:best.r,x:q.x,y:q.y,u:best.x,v:best.y,s:q.s,z:p.s};
  // Canonicalize within-image pairs so reflections and rotations vote together.
  if(a===b && (m.x>m.u+8 || Math.abs(m.x-m.u)<=8&&m.y>m.v)){
    [m.x,m.y,m.u,m.v,m.s,m.z]=[m.u,m.v,m.x,m.y,m.z,m.s];
    if(t===5||t===6)m.t=11-t;
    if([0,3,5,6].includes(t))m.deg=-deg;
  }
  const scale=m.z/m.s, [x,y]=project(m,m.t,m.deg*Math.PI/180,scale);
  m.dx=m.u-x;m.dy=m.v-y;
  const id=[a,b,m.t,m.deg,scale.toFixed(2)].join('/');
  if(!bins.has(id))bins.set(id,[]);
  const group=bins.get(id);
  if(group.length>=900)return false;
  group.push(m);
  return true;
}
// A single matching corner never suffices. Demand independent texture under
// one transform, then collapse neighboring votes for the same overlap.
function consensus(bins){
  const local=[];
  for(const group of bins.values()){
    if(group.length<2)continue;
    group.sort((a,b)=>b.r-a.r);
    for(const m of group){
      if(m.used)continue;
      const support=[m];
      for(const k of group){
        if(k.used||k.r<.86||Math.hypot(k.dx-m.dx,k.dy-m.dy)>2.3*m.z)continue;
        const dist=Math.hypot(k.x-m.x,k.y-m.y)/m.s;
        if(dist>180||dist<12)continue;
        if(support.some(p=>Math.hypot(k.x-p.x,k.y-p.y)<10*m.s))continue;
        support.push(k);
        if(support.length>=12)break;
      }
      if(support.length<2)continue;
      for(const p of support)p.used=true;
      const {a,b,t,deg,r,x,y,u,v,s,z}=m;
      local.push({a,b,t,deg,r,boxA:box(x,y,s),boxB:box(u,v,z),votes:support.length,
        evidence:support.slice(1).map(p=>[box(p.x,p.y,p.s),box(p.u,p.v,p.z),p.r])});
    }
  }
  return local;
}
function separated(hits){
  const out=[];
  for(const h of hits.sort((a,b)=>b.r-a.r)){
    if(out.length===4)break;
    const near=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])<3*Math.max(a[2],b[2]);
    if(out.some(m=>near(h.boxA,m.boxA)&&near(h.boxB,m.boxB)))continue;
    out.push(h);
  }
  return out;
}
export function scan(images,progress=()=>{}){
  const hits=[],index=new Map(),thumbs=images.map(im=>normalize(im.small));
  let saturated=false;
  for(let b=0;b<images.length;b++){
    const B=images[b],whole=new Set(),bins=new Map();
    for(let a=0;a<b;a++){
      const A=images[a];
      if(!thumbs[a]||!thumbs[b])continue;
      let best=null;
      for(let t=0;t<8;t++){
        const ratio=(t&4?A.h/A.w:A.w/A.h)/(B.w/B.h);
        if(ratio<.94||ratio>1.064)continue;
        const r=dot(thumbs[a],thumbs[b],full[t]);
        if(r>=.8&&(!best||best.r<r))best={a,b,t,r,boxA:null,boxB:null};
      }
      if(best){hits.push(best);if(best.r>=.97)whole.add(a);}
    }
    for(const s of [1,Math.SQRT2,2,Math.sqrt(6.4)]){
      if(Math.min(B.w,B.h)<Math.max(34,s*32))continue;
      const {pts,smooth,w}=points(B,s);
      for(const p of pts){
        for(const deg of [0,15,-15,30,-30,45]){
          const d=deg?describe(smooth,w,p.u,p.z,deg*Math.PI/180,5,3):p.d;
          if(!d)continue;
          for(let t=0;t<8;t++){
            const code=key(d,coarse[t]);
            for(let j=0;j<2;j++){
              const list=index.get(bucket(code,j));
              if(!list)continue;
              for(const q of list){
                const a=q.a;
                if(whole.has(a)||a===b&&Math.max(Math.abs(p.x-q.x),Math.abs(p.y-q.y))<SIDE*(p.s+q.s)/2)continue;
                if(j && (code&0x555555)===(q.code&0x555555))continue;
                if(dot(q.d,d,coarse[t])<.935)continue;
                const best=verify(images[a],B,q,p,t,deg);
                if(!best||best.r<.80)continue;
                q.periodic??=periodic(images[a],q);
                p.periodic??=periodic(B,p);
                if(!q.periodic&&!p.periodic&&!addVote(bins,a,b,q,p,t,deg,best))saturated=true;
              }
            }
          }
        }
        p.a=b;p.code=key(p.d,coarse[0]);
        for(let j=0;j<2;j++){
          const k=bucket(p.code,j);
          if(!index.has(k))index.set(k,[]);
          const list=index.get(k);
          if(list.length<256)list.push(p);
          else saturated=true;
        }
      }
    }
    const byPair=new Map();
    for(const m of consensus(bins)){
      if(!byPair.has(m.a))byPair.set(m.a,[]);
      byPair.get(m.a).push(m);
    }
    for(const pair of byPair.values())hits.push(...separated(pair));
    progress(b+1);
  }
  return {hits:hits.sort((a,b)=>b.r-a.r).slice(0,5000),saturated:saturated||hits.length>5000};
}
if(typeof self!=='undefined' && typeof document==='undefined'){
  self.onmessage=e=>self.postMessage(scan(e.data,n=>self.postMessage({n})));
}
