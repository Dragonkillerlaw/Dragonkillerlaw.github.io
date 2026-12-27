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
// Rectangular photo/strip proposals. Grow connected interiors, not strokes
// from labels. Keep the original image intact for the independent local scan.
export function splitPanels({w,h,g}){
  const mask=new Uint8Array(w*h),queue=new Int32Array(w*h),out=[];
  for(let y=1;y<h-1;y++){
    let prev=0,last=0;
    for(let x=0;x<w;x++){
      const k=y*w+x, col=(g[k-w]<248)+(g[k]<248)+(g[k+w]<248);
      if(col+prev+last>=7)mask[k-1]=1;
      prev=last;last=col;
    }
  }
  for(let start=w;start<mask.length-w;start++){
    if(!mask[start])continue;
    let l=w,r=0,u=h,d=0,n=1;
    mask[start]=0;queue[0]=start;
    for(let a=0;a<n;a++){
      const k=queue[a],x=k%w,y=k/w|0;
      if(x<l)l=x;if(x>r)r=x;if(y<u)u=y;if(y>d)d=y;
      if(mask[k-1]){queue[n++]=k-1;mask[k-1]=0;}
      if(mask[k+1]){queue[n++]=k+1;mask[k+1]=0;}
      if(mask[k-w]){queue[n++]=k-w;mask[k-w]=0;}
      if(mask[k+w]){queue[n++]=k+w;mask[k+w]=0;}
    }
    const W=r-l+1,H=d-u+1;
    if(n<600||Math.min(W,H)<14||Math.max(W,H)<36||n<.42*W*H)continue;
    const rows=new Int32Array(H),cols=new Int32Array(W);
    for(let i=0;i<n;i++){
      const k=queue[i];rows[(k/w|0)-u]++;cols[k%w-l]++;
    }
    // Trim thin attached captions and leaders using both projections.
    const left=cols.findIndex(v=>v>=.43*H),right=cols.findLastIndex(v=>v>=.43*H);
    const top=rows.findIndex(v=>v>=.43*W),bottom=rows.findLastIndex(v=>v>=.43*W);
    if(left<0||top<0)continue;
    const x=l+left,y=u+top,bw=right-left+1,bh=bottom-top+1;
    if(Math.min(bw,bh)<14||Math.max(bw,bh)<36||bw*bh<1100||bh>3.5*bw||
       Math.max(bw,bh)>18*Math.min(bw,bh)||bw*bh>.9*w*h)continue;
    let paper=0,black=0,tones=0;
    const hist=new Uint32Array(16);
    for(let j=y;j<y+bh;j++)for(let i=x;i<x+bw;i++){
      const value=g[j*w+i];
      if(value>=249)paper++;
      if(value<8)black++;
      hist[value>>4]++;
    }
    for(const count of hist)if(count>.008*bw*bh)tones++;
    // Allow dark fluorescence panels when there is nontrivial signal.
    if(paper>.27*bw*bh||black>.97*bw*bh||tones<(black>.48*bw*bh?2:4))continue;
    out.push([x,y,bw,bh]);
  }
  return out.sort((a,b)=>b[2]*b[3]-a[2]*a[3]);
}
const mini=orders(8),dense=orders(40);
function interior(im,rect){
  const [x,y,w,h]=rect;
  // For long horizontal strips center the window on the strongest band row.
  // Suppress uniform margins while preserving the order of lanes.
  if(w<3*h)return [x+.07*w,y+.07*h,.86*w,.86*h];
  const row=new Float32Array(h);
  let high=0,low=255;
  for(let j=0;j<h;j++){
    let v=0;
    for(let i=0;i<w;i++)v+=im.g[(y+j)*im.w+x+i];
    v/=w;row[j]=v;high=Math.max(high,v);low=Math.min(low,v);
  }
  let v=0,mass=0;
  for(let j=0;j<h;j++){
    const weight=Math.max(0,high-row[j]-.25*(high-low));
    v+=weight*(j+.5);mass+=weight;
  }
  const c=Math.max(.33*h,Math.min(.67*h,mass?v/mass:h*.5));
  return [x+.035*w,y+c-.33*h,.93*w,.66*h];
}
function grid(im,rect,n){
  const [x,y,w,h]=rect,a=new Float32Array(n*n);
  // Average subpixels when scaling down to avoid aliasing small structures.
  const nx=Math.min(6,Math.ceil(w/n)),ny=Math.min(6,Math.ceil(h/n));
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    let v=0;
    for(let r=0;r<ny;r++)for(let c=0;c<nx;c++)
      v+=sample(im.g,im.w,x+(i+(c+.5)/nx)*w/n-.5,y+(j+(r+.5)/ny)*h/n-.5);
    a[j*n+i]=v/(nx*ny);
  }
  return a;
}
function detail(g){
  const a=new Float32Array(1600);
  for(let j=2;j<38;j++)for(let i=2;i<38;i++){
    const k=j*40+i;
    a[k]=g[k]-(g[k-2]+g[k+2]+g[k-80]+g[k+80])/4;
  }
  return normalize(a,1.2);
}
// Remove the average row and column profiles. Similar loading patterns and
// chart axes alone are poor evidence that two rasters share fine structure.
function residual(g){
  const rows=new Float32Array(40),cols=new Float32Array(40);
  for(let k=0;k<1600;k++){rows[k/40|0]+=g[k]/40;cols[k%40]+=g[k]/40;}
  return normalize(g.map((v,k)=>v-rows[k/40|0]-cols[k%40]),3);
}
function describePanel(im,rect,b,id){
  let box=interior(im,rect),g=grid(im,box,40);
  const dark=g.reduce((n,v)=>n+(v<18),0)>1100;
  if(dark&&rect[2]<3*rect[3]){
    // Bright letter boxes in dark corners can dominate the entire score.
    const [x,y,w,h]=rect;
    box=[x+.13*w,y+.1*h,.74*w,.64*h];
    g=grid(im,box,40);
    if(g.filter(v=>v>12).length<42)return null;
  }
  const d=normalize(g,dark?3:7),edges=detail(g),key=normalize(grid(im,box,8),dark?1:2);
  const texture=residual(g);
  if(!texture||!d||!edges||!key)return null;
  return {b,id,box,d,edges,key,texture,aspect:box[2]/box[3]};
}
function matchPanel(p,q){
  let best=null;
  for(let t=0;t<8;t++){
    const ratio=(t&4?1/p.aspect:p.aspect)/q.aspect;
    if(ratio<.70||ratio>1.43||dot(p.key,q.key,mini[t])<.56)continue;
    const r=dot(p.d,q.d,dense[t]);
    if(r<.8||best&&r<=best.r)continue;
    const edge=dot(p.edges,q.edges,dense[t]);
    const texture=dot(p.texture,q.texture,dense[t]);
    const strip=Math.max(p.aspect,q.aspect)>3;
    if(strip?(edge<.72||texture<.84):(edge<.47||texture<.60))continue;
    best={a:p.b,b:q.b,t,r,edge,texture,panel:[p.id,q.id],boxA:p.box,boxB:q.box};
  }
  return best;
}

// Find rows of individual bands even when adjoining lanes share one background.
// Bounding boxes are in source coordinates. Test light-on-dark and dark-on-light.
function bandRows(im){
  const {g,w,h}=im,rows=[];
  if(w<72||h<30)return rows;
  const mask=new Uint8Array(g.length),queue=new Int32Array(g.length);
  for(const cutoff of [106,160,191,-152]){
    for(let i=w;i<g.length-w;i++){
      if(i%w===0||i%w===w-1)continue;
      mask[i]=cutoff<0?g[i]>-cutoff:g[i]<cutoff;
    }
    const bands=[];
    for(let k=w;k<mask.length-w;k++){
      if(!mask[k])continue;
      let l=w,r=0,u=h,d=0,n=1;
      queue[0]=k;mask[k]=0;
      for(let i=0;i<n;i++){
        const v=queue[i],x=v%w,y=v/w|0;
        if(x<l)l=x;if(x>r)r=x;if(y<u)u=y;if(y>d)d=y;
        if(mask[v+1]){mask[v+1]=0;queue[n++]=v+1;}
        if(mask[v-1]){mask[v-1]=0;queue[n++]=v-1;}
        if(mask[v+w]){mask[v+w]=0;queue[n++]=v+w;}
        if(mask[v-w]){mask[v-w]=0;queue[n++]=v-w;}
      }
      const W=r-l+1,H=d-u+1;
      if(W<10||H<3||H>45||W<1.45*H||W>11*H||n<.42*W*H||n>.986*W*H)continue;
      bands.push({x:(l+r+1)/2,y:(u+d+1)/2,W,H});
    }
    if(bands.length>400)continue;
    bands.sort((a,b)=>a.x-b.x);
    for(const p of bands){
      if(p.used)continue;
      const line=[p];
      for(const q of bands){
        const last=line.at(-1),pitch=q.x-last.x;
        if(pitch<=0||pitch<.48*(last.W+q.W)||pitch>2.6*Math.max(last.W,q.W))continue;
        if(Math.abs(p.y-q.y)>.55*Math.max(p.H,q.H)||q.W/p.W<.42||q.W/p.W>2.35)continue;
        if(line.length>1&&Math.abs(pitch/(last.x-line.at(-2).x)-1)>.4)continue;
        line.push(q);
      }
      if(line.length<3||line.length>18)continue;
      for(const q of line)q.used=true;
      const pitch=(line.at(-1).x-p.x)/(line.length-1);
      const cx=(line.at(-1).x+p.x)/2,cy=line.reduce((s,q)=>s+q.y,0)/line.length;
      const W=Math.min(2*(cx-1),2*(w-cx-1),pitch*(line.length-.08));
      const H=Math.min(2*(cy-1),2*(h-cy-1),2.0*line.reduce((s,q)=>s+q.H,0)/line.length);
      if(H<8||W<62||W<3*H||W>22*H||W<pitch*(line.length-.6))continue;
      const box=[cx-W/2,cy-H/2,W,H];
      if(rows.some(r=>overlap(r.box,box)>.72))continue;
      const row=laneDescriptor(im,box,line.length);
      if(row)rows.push(row);
      if(rows.length>=32)return rows;
    }
  }
  return rows;
}
function laneDescriptor(im,box,n){
  const g40=grid(im,box,40),d=normalize(g40,10),edges=detail(g40),texture=residual(g40);
  if(!d||!edges||!texture)return;
  const lanes=grid(im,box,4*n),profile=new Float32Array(4*n);
  for(let i=0;i<lanes.length;i++)profile[i%profile.length]+=lanes[i]/profile.length;
  const desc=normalize(profile,4);
  if(desc)return {box,d,edges,texture,desc,lanes:n,aspect:box[2]/box[3]};
}
function overlap(a,b){
  const w=Math.min(a[0]+a[2],b[0]+b[2])-Math.max(a[0],b[0]);
  const h=Math.min(a[1]+a[3],b[1]+b[3])-Math.max(a[1],b[1]);
  return Math.max(0,w)*Math.max(0,h)/Math.min(a[2]*a[3],b[2]*b[3]);
}
function compareBands(p,q){
  if(p.lanes!==q.lanes||p.aspect/q.aspect<.62||p.aspect/q.aspect>1.61||
     (p.b===q.b&&overlap(p.box,q.box)>.1))return;
  let best;
  for(let t=0;t<4;t++){
    let profile=0;
    for(let j=0;j<p.desc.length;j++)profile+=p.desc[j]*q.desc[t&1?p.desc.length-1-j:j];
    if(profile<.77)continue;
    const r=dot(p.d,q.d,dense[t]);
    if(r<.83||best&&best.r>=r)continue;
    const edge=dot(p.edges,q.edges,dense[t]),texture=dot(p.texture,q.texture,dense[t]);
    // A regular ladder alone often correlates across independent assays.
    if(edge<.82||texture<.90)continue;
    best={a:p.b,b:q.b,boxA:p.box,boxB:q.box,lanes:p.lanes,r,t,edge,texture};
  }
  return best;
}

// Check whether a local resemblance extends into the surrounding tissue.
// Only use the outer ring, so the central peak cannot verify itself.
function surround(im,box,angle=0){
  const [x,y,w]=box,s=w/17,cx=x+w/2-.5,cy=y+w/2-.5;
  const r=Math.min(cx,cy,im.w-1-cx,im.h-1-cy);
  if(r<21*s)return null;
  const outer=describe(im.g,im.w,cx,cy,angle,21,1.48*s);
  if(!outer)return null;
  for(let j=5;j<=15;j++)outer.fill(0,21*j+5,21*j+16);
  return normalize(outer,0.00001);
}
const ringOrder=orders(21);
function tissueCheck(m,images){
  const a=surround(images[m.a],m.boxA),b=surround(images[m.b],m.boxB,m.deg*Math.PI/180);
  return a&&b?dot(a,b,ringOrder[m.t]):null;
}
function patchStats(im,box){
  const {g,w,h,color}=im;
  const [x,y,W,H]=box||[0,0,w,h],ch=[0,0,0],hist=new Uint16Array(32);
  let gray=0,bright=0,dark=0,flat=0,count=0,axial=0,energy=0,sharp=0;
  const stride=Math.ceil(w/2);
  for(let j=0;j<32;j++)for(let i=0;i<32;i++){
    const u=Math.max(1,Math.min(w-2,Math.floor(x+(i+.5)*W/32)));
    const v=Math.max(1,Math.min(h-2,Math.floor(y+(j+.5)*H/32)));
    const k=v*w+u,V=g[k];
    hist[V>>3]++;gray+=V;
    if(V>241)bright++;if(V<14)dark++;
    const dx=Math.abs(g[k+1]-g[k-1]),dy=Math.abs(g[k+w]-g[k-w]);
    if(dx+dy<6)flat++;
    energy+=dx+dy;
    if(dx+dy>95)sharp++;
    if(Math.min(dx,dy)*5<Math.max(dx,dy))axial+=dx+dy;
    if(color){
      const p=color[(v>>1)*stride+(u>>1)];
      const r=p>>10,b=p&31,a=p>>5&31;
      const lo=Math.min(r,a,b);
      ch[0]+=r-lo;ch[1]+=a-lo;ch[2]+=b-lo;
    }
    count++;
  }
  const total=ch.reduce((x,y)=>x+y);
  return {ch:ch.map(t=>t/(total||1)),color:total/count,flat:flat/count,clip:(bright+dark)/count,
    white:bright/count,black:dark/count,sharp:sharp/count,
    peak:Math.max(...hist)/count,axial:axial/(energy||1),gray:gray/count};
}
function mergeLike(a,b){
  const c=a.ch.indexOf(Math.max(...a.ch));
  return a.color>1.1&&b.color>1.1&&a.ch[c]>.71&&b.ch[c]>.14&&
    a.ch[c]-b.ch[c]>.105&&b.ch[c]*b.color>.36*a.ch[c]*a.color;
}
function addedChannel(a,b){
  // A retained channel plus extra colour outside a shared nucleus.
  // Require similar absolute intensity in the retained channel.
  if(a.color<1.2||b.color<1.2||a.gray>115||b.gray>115)return false;
  const channel=a.ch.indexOf(Math.max(...a.ch));
  const ratio=b.ch[channel]*b.color/(a.ch[channel]*a.color);
  return a.ch[channel]>.53&&ratio>.78&&ratio<1.22&&
    a.ch.some((v,i)=>i!==channel&&b.ch[i]*b.color-v*a.color>Math.max(.42,v*a.color*.45));
}
function classify(m,images){
  const A=images[m.a],B=images[m.b],p=patchStats(A,m.boxA),q=patchStats(B,m.boxB);
  const strip=m.lanes||m.panel&&m.boxA[2]>3*m.boxA[3];
  m.family=strip?'strip':m.boxA?'region':'whole';
  if(m.a===m.b&&!m.t&&!m.deg&&m.boxA){
    const a=m.boxA,b=m.boxB;
    const aligned=Math.min(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]))<.42*Math.max(a[2],b[2]);
    const wider=([x,y,w,h])=>patchStats(A,[x-w,y-h,w*3,h*3]);
    if(aligned){
      const u=wider(a),v=wider(b);
      if(mergeLike(p,q)||mergeLike(q,p)||!m.panel&&
         (mergeLike(u,v)||mergeLike(v,u)||addedChannel(u,v)||addedChannel(v,u))){m.reason='merge';return;}
    }
  }
  if(strip){
    if([p,q].every(s=>s.clip>.36&&s.sharp>.22))m.reason='graphic';
    return;
  }
  const flat=x=>x.flat>.57||x.peak>.52||x.clip>.60;
  if(m.panel||!m.boxA){
    if(p.gray<45&&q.gray<45&&p.color>.6&&q.color>.6)return;
    if(flat(p)&&flat(q)&&(Math.min(p.axial,q.axial)>.47||Math.min(p.clip,q.clip)>.55||
       Math.min(p.flat,q.flat)>.72))m.reason='graphic';
    return;
  }
  m.context=tissueCheck(m,images);
  const sparse=x=>x.peak>.38||x.clip>.29||x.flat>.42||x.axial>.61;
  const ink=x=>(x.white>.035||x.black>.06)&&x.sharp>.125;
  if(ink(p)&&ink(q)&&m.votes<=7)m.reason='graphic';
  else if(sparse(p)&&sparse(q)&&(m.context==null||m.context<.76)&&m.votes<=5)m.reason='graphic';
  else if(m.context!==null&&m.context<.38&&m.votes===2)m.reason='weak';
}

export function scan(images,progress=()=>{}){
  const bands=[];
  const panels=[],pool=[],hits=[],index=new Map(),thumbs=images.map(im=>normalize(im.small));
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
    const rects=splitPanels(B),accepted=[];
    panels.push(accepted);
    for(const rect of rects){
      if(accepted.length>=64||pool.length>=1800){saturated=true;break;}
      const q=describePanel(B,rect,b,accepted.length+1);
      if(!q)continue;
      accepted.push(rect);
      for(const p of pool){
        if(whole.has(p.b))continue;
        const candidate=matchPanel(p,q);
        if(candidate){
          hits.push(candidate);
          if(hits.length>=10000){
            hits.sort((a,b)=>b.r-a.r);
            hits.length=5000;saturated=true;
          }
        }
      }
      pool.push(q);
    }
    for(const row of bandRows(B)){
      if(bands.length>=900){saturated=true;break;}
      row.b=b;
      // Two neighbouring experimental groups may share a single membrane.
      // Require at least three lanes on either side and strong detail.
      if(row.lanes>=6&&row.lanes%2===0){
        const [x,y,w,h]=row.box;
        const left=laneDescriptor(B,[x,y,w/2,h],row.lanes/2);
        const right=laneDescriptor(B,[x+w/2,y,w/2,h],row.lanes/2);
        if(left&&right){
          left.b=right.b=b;
          const halves=compareBands(left,right);
          if(halves&&hits.length<10000)hits.push(halves);
        }
      }
      for(const p of bands){
        if(whole.has(p.b))continue;
        const hit=compareBands(p,row);
        if(!hit)continue;
        const prior=hits.find(m=>m.boxA&&m.a===hit.a&&m.b===hit.b&&m.t===hit.t&&
          (overlap(m.boxA,hit.boxA)>.72&&overlap(m.boxB,hit.boxB)>.72||
           m.a===m.b&&overlap(m.boxB,hit.boxA)>.72&&overlap(m.boxA,hit.boxB)>.72));
        if(prior){prior.lanes=hit.lanes;if(hit.r>prior.r)Object.assign(prior,hit);}
        else if(hits.length<10000)hits.push(hit);
        else saturated=true;
      }
      bands.push(row);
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
                const rough=dot(q.d,d,coarse[t]);
                if(rough<.90)continue;
                const best=verify(images[a],B,q,p,t,deg);
                if(!best||best.r<.80)continue;
                if(rough<.935){
                  if(best.r<.86)continue;
                  const ring=tissueCheck({a,b,t,deg,boxA:box(q.x,q.y,q.s),boxB:box(best.x,best.y,p.s)},images);
                  if(ring===null||ring<.68)continue;
                }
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
  const ranked=hits.sort((a,b)=>b.r-a.r).slice(0,5000);
  for(const hit of ranked)classify(hit,images);
  return {panels,hits:ranked,saturated:saturated||hits.length>5000};
}
// Apply these checks only to the deeper sweep, leaving the original quick
// review inputs intact. Fold probable annotations rather than discarding them.
function deepAppearance(m,images){
  const copy={...m,panel:true,lanes:m.family==='strip'};
  classify(copy,images);
  const A=images[m.a],B=images[m.b],p=patchStats(A,m.boxA),q=patchStats(B,m.boxB);
  if(m.family==='strip'){
    if([p,q].every(v=>v.color>4&&v.flat>.6))return 'graphic';
    if(m.sweep&&copy.reason==='graphic'&&m.edge>.93&&m.texture>.96&&
       [p,q].every(v=>v.black>.4&&v.white<.5))return m.reason;
    return copy.reason;
  }
  if(copy.reason)return copy.reason;
  // In a dark multichannel view the same field may be shown with an
  // added stain. Look for a retained channel and changed colour mix.
  if(m.a===m.b&&!m.t&&[p,q].every(v=>v.gray<80&&v.color>.55)){
    const common=p.ch.some((c,i)=>Math.min(c*p.color,q.ch[i]*q.color)>.25);
    if(common&&p.ch.some((v,i)=>Math.abs(v-q.ch[i])>.08))return 'merge';
  }
  // High-frequency repeating bar fills may survive the 40x40 resampling.
  const hatch=(im,[x,y,w,h])=>{
    if(Math.min(w,h)<28)return false;
    let dx=0,dy=0;
    const u=Math.round(x+w/2),v=Math.round(y+h/2);
    for(let r=-10;r<=10;r++)for(let c=-10;c<=10;c++){
      const k=(v+r)*im.w+u+c;
      dx+=Math.abs(im.g[k]-im.g[k+1]);dy+=Math.abs(im.g[k]-im.g[k+im.w]);
    }
    return Math.min(dx,dy)>441*25&&periodic(im,{x:u,y:v});
  };
  if(hatch(A,m.boxA)&&hatch(B,m.boxB))return 'graphic';
}
export {map,overlap,normalize,dot,grid,detail,residual,orders,bandRows};
/* GUIDED */
if(typeof self!=='undefined' && typeof document==='undefined'){
  self.onmessage=e=>{
    if(!e.data.regions)return self.postMessage(scan(e.data,n=>self.postMessage({n})));
    const verified=guidedSearch(e.data.images,e.data.regions),results=[];
    verified.push(...panelSweep(e.data.images),...expandFigures(e.data.images,e.data.regions));
    const pool=[...e.data.prior];
    for(const m of verified){
      m.reason=deepAppearance(m,e.data.images);
      const prior=pool.findIndex(other=>sameLocation(m,other));
      // Supplemental sweeps must not revive a local result that the model
      // identified as a plausible overlay or shared control.
      if(m.sweep&&prior>=0)continue;
      results.push({m,prior});if(prior<0)pool.push(m);
    }
    self.postMessage(results);
  };
}
