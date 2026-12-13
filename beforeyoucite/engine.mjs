// All coordinates describe the working raster. A transform maps A into B.
export const SIDE = 41;
const R = SIDE >> 1;
function map(t,x,y,n) {
  if(t & 4) [x,y]=[y,x];
  return [t & 1 ? n-1-x : x, t & 2 ? n-1-y : y];
}
function orders(n) {
  return Array.from({length:8},(_,t)=>Int32Array.from({length:n*n},(_,i)=>{
    const [x,y]=map(t,i%n,Math.floor(i/n),n);
    return x+y*n;
  }));
}
const full=orders(32), tile=orders(5), local=orders(SIDE);
function normalize(a) {
  let s=0,q=0;
  for(const v of a){ s+=v; q+=v*v; }
  const len=Math.sqrt(Math.max(0,q-s*s/a.length));
  if(len < 5*Math.sqrt(a.length)) return null;
  const b=new Float32Array(a.length);
  for(let i=0;i<a.length;i++) b[i]=(a[i]-s/a.length)/len;
  return b;
}
function dot(a,b,order){
  let sum=0;
  for(let i=0;i<a.length;i++) sum+=a[i]*b[order[i]];
  return Math.min(1,sum);
}
function patch(im,x,y) {
  const out=new Uint8Array(SIDE*SIDE);
  for(let r=0;r<SIDE;r++){
    const i=(y-R+r)*im.w+x-R;
    out.set(im.g.subarray(i,i+SIDE),r*SIDE);
  }
  return normalize(out);
}
// Pick distinctive centers rather than comparing every pixel to every other pixel.
// A summed-area table keeps the cost of local averages independent of cell size.
function features(im){
  const {g,w,h}=im, s=w+1, integral=new Float64Array(s*(h+1));
  for(let y=0;y<h;y++){
    let row=0;
    for(let x=0;x<w;x++){
      row+=g[y*w+x];
      integral[(y+1)*s+x+1]=integral[y*s+x+1]+row;
    }
  }
  function box(x,y,d){
    const p=y*s+x;
    return integral[p+d*s+d]+integral[p]-integral[p+d]-integral[p+d*s];
  }
  const score=new Float32Array(w*h);
  for(let y=7;y<h-7;y++) for(let x=7;x<w-7;x++){
    score[y*w+x]=Math.abs(box(x-2,y-2,5)/25-box(x-7,y-7,15)/225);
  }
  const pts=[];
  for(let y=R;y<h-R;y++) outer: for(let x=R;x<w-R;x++){
    const i=y*w+x, v=score[i];
    if(v<12) continue;
    for(let j=-5;j<=5;j++) for(let k=-5;k<=5;k++){
      const a=i+j*w+k;
      if(score[a]>v || (score[a]===v && a<i)) continue outer;
    }
    // Exclude flat backgrounds, plot edges and most repeated labels.
    let mid=0;
    for(let j=-R;j<=R;j+=2) for(let k=-R;k<=R;k+=2){
      const z=g[i+j*w+k];
      if(z>12 && z<244) mid++;
    }
    if(mid<230) continue;
    let textured=0;
    for(let j=-20;j<20;j+=10) for(let k=-20;k<20;k+=10){
      let sum=0,sq=0;
      for(let dy=0;dy<10;dy+=2) for(let dx=0;dx<10;dx+=2){
        const v=g[i+(j+dy)*w+k+dx];
        sum+=v; sq+=v*v;
      }
      if(sq-sum*sum/25>25*100) textured++;
    }
    if(textured<13) continue;
    const raw=[];
    for(let j=-2;j<=2;j++) for(let k=-2;k<=2;k++){
      raw.push(box(x+8*k-3,y+8*j-3,7)/49);
    }
    const d=normalize(raw);
    if(d) pts.push({x,y,v,d});
  }
  return pts.sort((a,b)=>b.v-a.v).slice(0,550);
}
function key(d,order){
  let bits=0;
  for(let i=0;i<25;i++) if(i!==12) bits=(bits<<1)|(d[order[i]]>0);
  return bits;
}
function region(pt){return [pt.x-R,pt.y-R,SIDE,SIDE];}
export function scan(images,progress=()=>{}){
  const matches=new Map(), index=new Map(), thumbs=images.map(im=>normalize(im.small));
  let saturated=false;
  function record(a,b,t,r,boxA,boxB){
    const k=a+','+b;
    if(matches.size>=5000 && !matches.has(k)){ saturated=true; return; }
    const prev=matches.get(k);
    if(!prev || prev.r<r) matches.set(k,{a,b,t,r,boxA,boxB});
  }
  for(let b=0;b<images.length;b++){
    const B=images[b];
    for(let a=0;a<b;a++){
      const A=images[a];
      if(!thumbs[a] || !thumbs[b]) continue;
      for(let t=0;t<8;t++){
        const ratio=(t&4?A.h/A.w:A.w/A.h)/(B.w/B.h);
        if(ratio<0.94 || ratio>1.064) continue;
        const r=dot(thumbs[a],thumbs[b],full[t]);
        if(r>=0.8) record(a,b,t,r,null,null);
      }
    }
    for(const p of features(B)){
      let pb;
      for(let t=0;t<8;t++){
        // Inverse lookup for the two quarter turns.
        const code=key(p.d,tile[t]);
        for(const bucket of [code&0x555555, (code&0xaaaaaa)|0x1000000]){
        for(const {a,q} of index.get(bucket)||[]){
          if(a===b && Math.abs(p.x-q.x)<SIDE && Math.abs(p.y-q.y)<SIDE) continue;
          if(dot(q.d,p.d,tile[t])<0.81) continue;
          pb ??= patch(B,p.x,p.y);
          const pa=patch(images[a],q.x,q.y);
          if(!pa || !pb) continue;
          let r=dot(pa,pb,local[t]),best=p;
          if(r>0.55 && r<0.999){
            for(let y=p.y-1;y<=p.y+1;y++) for(let x=p.x-1;x<=p.x+1;x++){
              if(x<R || y<R || x>=B.w-R || y>=B.h-R) continue;
              if(a===b && Math.abs(x-q.x)<SIDE && Math.abs(y-q.y)<SIDE) continue;
              const candidate=patch(B,x,y);
              if(!candidate) continue;
              const alt=dot(pa,candidate,local[t]);
              if(alt>r){r=alt;best={x,y};}
            }
          }
          if(r>=0.8) record(a,b,t,r,region(q),region(best));
        }
        }
      }
      const code=key(p.d,tile[0]);
      for(const k of [code&0x555555,(code&0xaaaaaa)|0x1000000]){
      if(!index.has(k)) index.set(k,[]);
      const list=index.get(k);
      if(list.length<64) list.push({a:b,q:p});
      else saturated=true;
      }
    }
    progress(b+1);
  }
  return {hits:[...matches.values()].sort((a,b)=>b.r-a.r),saturated};
}
if(typeof self!=='undefined' && typeof document==='undefined'){
  self.onmessage=e=>self.postMessage(scan(e.data,n=>self.postMessage({n})));
}
