// Estimate the transform independently of the model. A proposed box only
// defines a search area. A score is always measured on the two rasters.
import {map,overlap,normalize,dot,grid,detail,residual,orders,splitPanels,bandRows,deepAppearance} from './engine.mjs';
const transforms=orders(40);
function pixelBox(im,[y,x,b,r]){
  return [x*im.w/1000,y*im.h/1000,(r-x)*im.w/1000,(b-y)*im.h/1000];
}
// Warp each proposed region onto a small common lattice. Search first for
// integer shifts including partial overlaps, then refine scale and translation.
function coarseAlign(a,b,t,range=16){
  const n=32,warp=new Float32Array(n*n);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const [i,j]=map(t,x,y,n);warp[i+j*n]=a[x+y*n];
  }
  let best=-1,params;
  for(let dy=-range;dy<=range;dy++)for(let dx=-range;dx<=range;dx++){
    const w=n-Math.abs(dx),h=n-Math.abs(dy);
    if(w*h<420)continue;
    let A=0,B=0,aa=0,bb=0,ab=0;
    for(let y=0;y<h;y++){
      let i=Math.max(0,-dx)+(Math.max(0,-dy)+y)*n,j=i+dx+dy*n;
      for(let x=0;x<w;x++){const u=warp[i++],v=b[j++];A+=u;B+=v;aa+=u*u;bb+=v*v;ab+=u*v;}
    }
    const count=w*h,va=aa-A*A/count,vb=bb-B*B/count;
    if(Math.min(va,vb)<count*16)continue;
    const r=(ab-A*B/count)/Math.sqrt(va*vb);
    if(r>best){best=r;params=[dx/n,dy/n,1,1];}
  }
  return {t,params,r:best};
}
function subBoxes(a,b,t,[dx,dy,sx,sy]){
  // coordinates in B = (oriented A - .5)*s + .5 + delta
  const part=(delta,s)=>{
    const left=Math.max(.05,.5+(-.45-delta)/s),right=Math.min(.95,.5+(.45-delta)/s);
    return [left,right-left,.5+delta+(left-.5)*s,(right-left)*s];
  };
  const x=part(dx,sx),y=part(dy,sy);
  if(Math.min(x[1],y[1],x[3],y[3])<.32||Math.min(x[1]*y[1],x[3]*y[3])<.25)return;
  if(t&1)x[0]=1-x[0]-x[1];
  if(t&2)y[0]=1-y[0]-y[1];
  const cut=([u,v,w,h],X,Y,j)=>[u+w*X[j],v+h*Y[j],w*X[j+1],h*Y[j+1]];
  return [cut(a,t&4?y:x,t&4?x:y,0),cut(b,x,y,2)];
}
function measure(A,B,a,b,t,params){
  const boxes=subBoxes(a,b,t,params);if(!boxes)return;
  const [x,y]=boxes;
  if(Math.min(x[2],x[3],y[2],y[3])<7||Math.min(x[2]*x[3],y[2]*y[3])<550)return;
  const u=grid(A,x,40),v=grid(B,y,40),p=normalize(u,5),q=normalize(v,5);
  if(!p||!q)return;
  return {r:dot(p,q,transforms[t]),boxA:x,boxB:y,u,v};
}
// Fold matches dominated by a single separator, letter or large stripe.
function spread(u,v,order){
  const rows=new Set(),cols=new Set();let n=0;
  for(let y=0;y<4;y++)for(let x=0;x<4;x++){
    let a=0,b=0,aa=0,bb=0,ab=0;
    for(let j=0;j<10;j++)for(let i=0;i<10;i++){
      const k=(y*10+j)*40+x*10+i,p=u[k],q=v[order[k]];
      a+=p;b+=q;aa+=p*p;bb+=q*q;ab+=p*q;
    }
    const p=aa-a*a/100,q=bb-b*b/100;
    if(Math.min(p,q)>900&&ab-a*b/100>.66*Math.sqrt(p*q)){n++;rows.add(y);cols.add(x);}
  }
  return n>=5&&rows.size>=3&&cols.size>=3;
}
function refine(A,B,a,b,c){
  const t=c.t;
  let params=c.params,best=measure(A,B,a,b,t,params);
  if(!best)return;
  for(const step of [.055,.025,.012,.005,.0025]){
    for(const i of [0,1,2,3])for(const dir of [-1,1]){
      const trial=params.slice();trial[i]+=step*dir*(i<2?1:2);
      const next=measure(A,B,a,b,t,trial);
      if(next&&next.r>best.r){best=next;params=trial;}
    }
  }
  if(best.r<.80)return;
  const {boxA,boxB,r,u,v}=best;
  const e=detail(u),f=detail(v),p=residual(u),q=residual(v);
  if(!e||!f||!p||!q)return;
  const texture=dot(p,q,transforms[t]),edge=dot(e,f,transforms[t]);
  const strip=boxA[2]>3*boxA[3]&&boxB[2]>3*boxB[3];
  if(texture<(strip?.81:.65)||edge<(strip?.65:.48))return;
  return {boxA,boxB,t,r,texture,edge,family:strip?'strip':'region',guided:true,
    reason:spread(u,v,transforms[t])?undefined:'weak'};
}
export function guidedSearch(images,regions){
  const found=[];
  for(const [idx,m] of regions.entries()){
    const A=images[m.a],B=images[m.b];if(!A||!B)continue;
    const a=pixelBox(A,m.A),b=pixelBox(B,m.B);
    if(Math.min(a[2],a[3],b[2],b[3])<8||A===B&&overlap(a,b)>.08)continue;
    const ga=grid(A,a,32),gb=grid(B,b,32),trial=[];
    for(let t=0;t<8;t++){
      const ratio=(t&4?a[3]/a[2]:a[2]/a[3])*b[3]/b[2];
      if(ratio<.55||ratio>1.82)continue;
      const c=coarseAlign(ga,gb,t);
      if(c.params&&c.r>.2)trial.push(c);
    }
    let best;
    for(const c of trial.sort((u,v)=>v.r-u.r).slice(0,3)){
      const r=refine(A,B,a,b,c);
      if(r&&(!best||best.r<r.r))best=r;
    }
    if(best)found.push({...best,a:m.a,b:m.b,proposal:idx});
  }
  return found.sort((a,b)=>b.r-a.r);
}

// An empty list of model boxes must not rule out a match. Work only within
// the current group of figures. Keep all geometry in working-image pixels.
// Narrow separators can disappear in the connected-component pass. Look
// for repeated, mostly light columns on a dark horizontal montage.
function cutMontage(im,[x,y,w,h]){
  if(w<2.7*h||h<32)return [];
  const seams=[0],step=Math.max(1,Math.floor(h/50));
  let dark=0,n=0;
  for(let i=2;i<w-2;i++){
    let white=0,count=0;
    for(let j=3;j<h-3;j+=step){
      const v=im.g[(y+j)*im.w+x+i];
      if(v>112)white++;
      if(v<75)dark++;
      count++;n++;
    }
    if(white>.8*count&&i-seams.at(-1)>4)seams.push(i);
  }
  if(dark<.6*n||seams.length<3)return [];
  seams.push(w);
  const boxes=[];
  for(let i=1;i<seams.length;i++){
    const len=seams[i]-seams[i-1];
    if(len>.52*h&&len<1.9*h)boxes.push([x+seams[i-1]+.07*len,y+.07*h,.86*len,.86*h]);
  }
  return boxes.length>=3?boxes:[];
}
function sweepWindows(im){
  const found=[];
  function add(rect,band){
    const [x,y,w,h]=rect;
    if(w<32||h<9||w*h<900||x<1||y<1||x+w>=im.w||y+h>=im.h)return;
    const aspect=w/h;
    if(aspect<.4||aspect>22||found.some(p=>overlap(p.rect,rect)>.9&&Math.min(w*h,p.area)>.8*Math.max(w*h,p.area)))return;
    const values=grid(im,rect,16),key=normalize(values,3);
    if(!key)return;
    const light=values.reduce((n,v)=>n+(v>240),0);
    if(light>145&&!band)return;
    found.push({rect,key,aspect,area:w*h,band});
  }
  for(const r of (im.panels||[]).slice(0,40)){
    const [x,y,w,h]=r;
    if(w<38||h<15)continue;
    const sub=cutMontage(im,r);
    if(sub.length){for(const box of sub)add(box,false);continue;}
    const band=w/h>2.65;
    if(band){
      add([x+.025*w,y+.10*h,.95*w,.8*h],true);
      if(w>5*h)for(const u of [0,.5])add([x+(u+.015)*w,y+.1*h,.47*w,.8*h],true);
    }else{
      // Inset away from lower-right panel letters and scale bars.
      add([x+.065*w,y+.055*h,.76*w,.76*h],false);
      // Adjoining rows of blots may have been extracted as one rectangle.
      if(w>100&&w>1.35*h&&h<136){
        for(const v of [0,.5])add([x+.03*w,y+(v+.045)*h,.94*w,.41*h],true);
      }
    }
  }
  for(const row of bandRows(im)){
    add(row.box,true);
    if(row.lanes>=6&&!(row.lanes%2)){
      const [x,y,w,h]=row.box;
      for(const u of [0,.5])add([x+u*w,y,w/2,h],true);
    }
  }
  return found.slice(0,72);
}
export function panelSweep(images){
  const all=[],results=[];
  images.forEach((im,b)=>{
    if(!im)return;
    const trials=[];
    for(const q of sweepWindows(im)){
      for(const p of all){
        if(p.band!==q.band||p.a===b&&overlap(p.rect,q.rect)>.05)continue;
        if(Math.max(p.area,q.area)>2.5*Math.min(p.area,q.area))continue;
        const ratio=p.aspect/q.aspect;
        if(ratio<.72||ratio>1.39)continue;
        let best=p.band?.62:.36,orientation=-1;
        // Repetitive rows can look mirrored in a thumbnail. Preserve a
        // second, unreflected hypothesis for subpixel verification.
        const raw=dot(p.key,q.key,tileOrders[0]);
        if(raw>best)trials.push({p,q,t:0,r:raw});
        for(let t=1;t<4;t++){
          const r=dot(p.key,q.key,tileOrders[t]);
          if(r>best){best=r;orientation=t;}
        }
        if(orientation>=0&&best>raw)trials.push({p,q,t:orientation,r:best});
      }
      all.push({...q,a:b});
    }
    // Bound runtime even for dense plate layouts or repeated graphics.
    for(const {p,q,t} of trials.sort((x,y)=>y.r-x.r).slice(0,32)){
      const A=images[p.a],x=p.rect,y=q.rect;
      const start=coarseAlign(p.gray??=grid(A,x,32),q.gray??=grid(im,y,32),t,7);
      if(!start.params||start.r<(p.band?.75:.43))continue;
      const hit=refine(A,im,x,y,start);
      if(!hit)continue;
      if(p.band){
        // A common lane layout can dominate raw correlation. Require
        // strong agreement after removing row and column profiles too.
        if(hit.r<.96||hit.edge<.89||hit.texture<.94||Math.min(hit.boxA[3],hit.boxB[3])<12)continue;
        hit.family='strip';
      }else if(hit.edge<.76||hit.texture<.8)continue;
      results.push({...hit,a:p.a,b,sweep:true});
    }
  });
  // Prefer larger supporting rectangles among equally good matches.
  const value=m=>m.r+.004*Math.log(m.boxA[2]*m.boxA[3]);
  return results.sort((p,q)=>value(q)-value(p));
}
export function sameLocation(a,b){
  const close=(x,y)=>x&&y&&overlap(x,y)>.65;
  return !a.deg&&!b.deg&&a.t===b.t&&(a.a===b.a&&a.b===b.b&&close(a.boxA,b.boxA)&&close(a.boxB,b.boxB)
    ||a.a===b.b&&a.b===b.a&&close(a.boxA,b.boxB)&&close(a.boxB,b.boxA));
}

// Results index the original hit list followed by every new match in order.
// Run the independent searches first so their matches remain available when
// switching from AI review to local review, even on overlapping proposals.
export function checkDeepBatch({images,regions=[],prior=[],localDeep=false,skipSweep=false},flowSearch){
  const pool=prior.slice(),results=[];
  function collect(matches,independent){
    for(const m of matches){
      const index=pool.findIndex(other=>sameLocation(m,other));
      if(independent&&index>=0)continue;
      // Flow plots have their own annotation masks and texture checks.
      if(!m.flow)m.reason=deepAppearance(m,images);
      results.push({m,prior:index});
      if(index<0)pool.push(m);
    }
  }
  if(localDeep||!skipSweep){
    collect(flowSearch(images),true);
    collect(panelSweep(images),true);
  }
  if(!localDeep&&regions.length){
    const available=regions.filter(m=>images[m.a]&&images[m.b]);
    collect(guidedSearch(images,available),false);
    collect(expandFigures(images,available),false);
  }
  return results;
}

// The model can identify the right figures but point to an adjacent panel.
// Search *only* image pairs proposed by the model. The alternate segmentation
// suppresses near-white JPEG seams. Scores still use the original luminance.
const tileOrders=orders(16);
function tiles(im){
  const mask=im.g.map(x=>x>216?255:32+Math.floor(x*.94));
  const out=[];
  for(const [x,y,w,h] of splitPanels({...im,g:mask}).concat(im.panels||[])){
    if(w<38||h<32||w>4*h||h>3*w)continue;
    // Keep panel interiors away from surrounding labels and corner keys.
    const rect=[x+.11*w,y+.15*h,.78*w,.70*h];
    if(out.some(t=>overlap(t.rect,rect)>.85))continue;
    const key=normalize(grid(im,rect,16),2);
    if(key)out.push({rect,key});
    if(out.length===36)break;
  }
  return out;
}
export function expandFigures(images,regions){
  const cache=new Map(),seen=new Set(),found=[];
  function get(i){if(!cache.has(i))cache.set(i,tiles(images[i]));return cache.get(i);}
  for(const {a,b} of regions){
    const id=Math.min(a,b)+'/'+Math.max(a,b);
    if(seen.has(id))continue;
    seen.add(id);
    const checks=[],A=images[a],B=images[b];
    for(const p of get(a))for(const q of get(b)){
      const x=p.rect,y=q.rect;
      if(a===b&&(x[0]+x[1]*A.w>=y[0]+y[1]*B.w||overlap(x,y)>.05))continue;
      let best={r:.33};
      for(let t=0;t<8;t++){
        const scale=(t&4?x[3]/x[2]:x[2]/x[3])*y[3]/y[2];
        if(scale<.72||scale>1.4)continue;
        const r=dot(p.key,q.key,tileOrders[t]);
        if(r>best.r)best={x,y,r,t};
      }
      if(best.x)checks.push(best);
    }
    for(const {x,y,t} of checks.sort((p,q)=>q.r-p.r).slice(0,24)){
      const align=coarseAlign(grid(A,x,32),grid(B,y,32),t);
      if(!align.params)continue;
      const match=refine(A,B,x,y,align);
      if(match)found.push({...match,a,b,expanded:true});
    }
  }
  return found.sort((a,b)=>b.r-a.r);
}
