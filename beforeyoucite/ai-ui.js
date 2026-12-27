let visionMode=report?.visionMode||'local',aiBusy=false,aiAbort=null,aiIssue='';
let aiSummary=report?.aiSummary||{};
function clearVision(){
  aiSummary={};aiIssue='';$('apiKey').value='';
}
function decisionLabel(k){
  return {graphics:tr('Graphic or label','图文标注'),overlay:tr('Possible composite channel','疑似合并通道'),
    sequence:tr('Possible time series','疑似时间序列'),shared:tr('Possible shared control','疑似共享对照'),
    uncertain:tr('Uncertain','无法判断'),unexpected:tr('Review first','优先复核')}[k];
}
function keepSequence(m){
  // A model sees crops with limited labels. Corroborating texture in the
  // surround warrants a manual check of groups and acquisition times.
  return m.ai==='sequence'&&m.votes>=2&&m.context>=.90&&m.r>=.92;
}
function deprioritized(m){
  return visionMode!=='local'&&m.ai&&!['unexpected','uncertain'].includes(m.ai)&&!keepSequence(m)&&!(visionMode==='deep'&&m.confirmed);
}
function priority(m){
  if(m.reason||deprioritized(m))return 2;
  return m.guided||visionMode==='deep'&&m.confirmed||m.ai==='unexpected'?0:1;
}
function jobsFor(mode){
  if(mode==='local'||report)return [];
  const jobs=[];
  for(const kind of mode==='deep'?['fast','deep']:['fast']){
    docs.forEach((doc,d)=>{
      const groups=kind==='fast'?fastGroups(hits,images,d):figureGroups(images,d);
      groups.forEach((ids,j)=>{
        const key=kind+'-'+d+'-'+j;
        if(!aiSummary[key])jobs.push({kind,d,ids,key});
      });
    });
  }
  return jobs;
}
function visionWords(){
  const local=visionMode==='local',deep=visionMode==='deep';
  $('visionTitle').textContent=tr('Figure review','图片复核');
  $('localMode').textContent=tr('Local','本地模式');
  $('fastMode').textContent=tr('AI quick','AI 快速');
  $('deepMode').textContent=tr('AI deep','AI 深度');
  for(const b of $('modes').children){
    b.disabled=busy;
    b.setAttribute('aria-pressed',String(visionMode===b.dataset.mode));
  }
  $('vision').hidden=!!report&&!images.length;
  $('visionHint').textContent=local?tr('Runs in this browser. Files are not sent to a model.','本地运行，不向模型发送数据。'):
    deep?tr('After quick review, check suggested areas and independently compare panels and strips within each batch of up to 12 figures.','先快速复核，再核对建议位置。每批最多 12 张组图，另在本地独立比对分图和条带。'):
    tr('Gemini ranks local candidates. Possible explanations stay available under lower-priority matches.','用 Gemini 复核本地候选。有合理解释的匹配会折叠，可随时展开。');
  const jobs=jobsFor(visionMode);
  $('sendPanel').hidden=local||!!report||!jobs.length||busy;
  $('apiKey').placeholder=tr('Your Gemini API key','粘贴自己的 Gemini API 密钥');
  $('getKey').textContent=tr('Get a key','获取密钥');
  $('privacy').textContent=tr('Clicking Send shares '+(deep?'candidate crops and full extracted images':'candidate crops')+' and available caption fragments with Google Gemini 3.5 Flash-Lite, grouped by file. Check your quota and billing. Do not submit sensitive material. Your key is cleared on submission.','点击发送后，按文件向 Google Gemini 3.5 Flash-Lite 发送'+(deep?'候选裁剪、完整提取图':'候选裁剪')+'和可读取的图注片段。请核对额度与计费，不要发送保密资料。提交后清空密钥框。');
  $('sendAI').textContent=tr('Send for review · '+jobs.length+' requests','发送复核 · '+jobs.length+' 次请求');
  const all=Object.values(aiSummary),fast=all.filter(x=>x.kind==='fast'),extra=all.filter(x=>x.kind==='deep');
  const total=(items,k)=>items.reduce((a,x)=>a+(x[k]||0),0);
  const n=total(fast,'n'),num=total(extra,'n'),added=total(extra,'added');
  const status=[];
  if(!local){
    if(n)status.push(tr('Reviewed '+n+' candidates','已复核 '+n+' 对候选'));
    if(deep&&extra.length)status.push(tr(num+' proposals · '+added+' new verified matches before cutoffs',num+' 个建议位置 · 阈值筛选前新增 '+added+' 对已验证匹配'));
    if(report)status.push(tr('Saved results only. No requests can be made.','仅查看已保存的结果，不联网。'));
    else if(!images.length)status.push(tr('Import files first. Sending requires a separate click.','先导入文件，再单独点击发送。'));
    else if(!jobs.length&&!n&&(!deep||!extra.length))status.push(tr('No eligible within-file images or pairs.','没有可发送的文件内图片或匹配。'));
    else if(jobs.length)status.push(tr('Local results until review completes.','未复核部分保留本地结果。'));
    if(!report&&aiIssue)status.push(aiMessage(aiIssue));
  }
  $('aiState').textContent=status.join(' · ');
}
function aiMessage(code){
  if(code==='stop')return tr('Stopped. Completed results kept.','已停止，保留已完成的结果。');
  if(code==='key'||['400','401','403'].includes(code))return tr('Check your Gemini key and model access.','请检查 Gemini 密钥与模型权限。');
  if(code==='429')return tr('Quota or rate limit reached. Resume later.','已触及额度或速率限制，稍后可续跑。');
  if(code==='shape')return tr('Invalid response. No guess was applied.','返回格式异常，这一批未采用。');
  return tr('Request or verification failed. Retry to resume.','请求或验证未完成，重新发送可续跑。');
}
async function visionRequest(body,key,signal){
  const response=await fetch(endpoint,{method:'POST',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
    headers:{'Content-Type':'application/json','x-goog-api-key':key},body:JSON.stringify(body),signal:AbortSignal.any([signal,AbortSignal.timeout(120000)])});
  if(!response.ok)throw Error(String(response.status));
  const value=await response.json();
  const text=value.candidates?.[0]?.content?.parts?.filter(p=>!p.thought).map(p=>p.text||'').join('');
  try{return JSON.parse(text);}catch{throw Error('shape');}
}
async function verifyProposals(regions,signal,batch=[]){
  const ids=new Set([...batch,...regions.flatMap(r=>[r.a,r.b])]);
  if(!ids.size)return [];
  const rasters=[];
  for(const i of ids){
    const {url,w,h}=images[i],src=new Image();src.src=url;await src.decode();
    const ctx=canvas(w,h).getContext('2d');ctx.drawImage(src,0,0);
    const small=canvas(Math.ceil(w/2),Math.ceil(h/2)),thumb=small.getContext('2d');
    thumb.drawImage(src,0,0,small.width,small.height);
    const rgb=thumb.getImageData(0,0,small.width,small.height).data,color=new Uint16Array(rgb.length/4);
    for(let k=0;k<color.length;k++)color[k]=(rgb[4*k]>>3)<<10|(rgb[4*k+1]>>3)<<5|rgb[4*k+2]>>3;
    rasters[i]={w,h,color,g:readGray(ctx,w,h),panels:images[i].panels};
  }
  signal.throwIfAborted();
  const url=moduleURL($('engine').textContent),worker=new Worker(url);
  const prior=hits.map(({a,b,boxA,boxB,t,deg})=>({a,b,boxA,boxB,t,deg}));
  let abort;
  try{
    return await new Promise((resolve,reject)=>{
      abort=()=>reject(Error('stop'));signal.addEventListener('abort',abort,{once:true});
      worker.onerror=()=>reject(Error('worker'));worker.onmessage=e=>resolve(e.data);
      worker.postMessage({regions,images:rasters,prior},rasters.filter(Boolean).map(x=>x.g.buffer));
    });
  }finally{signal.removeEventListener('abort',abort);worker.terminate();URL.revokeObjectURL(url);}
}
function delayAI(ms,signal){
  return new Promise((resolve,reject)=>{
    const abort=()=>{clearTimeout(timer);reject(Error('stop'));};
    const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve();},ms);
    signal.addEventListener('abort',abort,{once:true});
  });
}
async function runVision(){
  if(report||busy||visionMode==='local')return;
  let key=$('apiKey').value.trim();$('apiKey').value='';
  if(!key){aiIssue='key';visionWords();$('apiKey').focus();return;}
  const jobs=jobsFor(visionMode);
  aiBusy=busy=true;aiIssue='';aiAbort=new AbortController();
  const signal=aiAbort.signal;
  words();$('progress').max=jobs.length;$('progress').value=0;$('progress').hidden=false;
  let last=0;
  try{
    for(const [index,{kind,d,ids,key:job}] of jobs.entries()){
      $('status').textContent=(kind==='deep'?tr('AI deep','AI 深度'):tr('AI quick','AI 快速'))+' · '+(index+1)+' / '+jobs.length+' · '+docs[d].name;
      const body=kind==='fast'?await prepareFast(ids,hits,images):deepRequest(ids.map(i=>images[i]));
      signal.throwIfAborted();
      if(last)await delayAI(Math.max(0,6200-performance.now()+last),signal);
      last=performance.now();
      let data;
      try{data=await visionRequest(body,key,signal);}
      catch(e){
        if(e.message!=='503'||signal.aborted)throw e;
        $('status').textContent=tr('Gemini busy. Retrying in one minute…','Gemini 繁忙，将在一分钟后重试…');
        await delayAI(61000,signal);
        last=performance.now();
        data=await visionRequest(body,key,signal);
      }
      signal.throwIfAborted();
      if(kind==='fast'){
        const labels=reviewCodes(ids,data);
        for(const [i,value] of labels)hits[i].ai=value;
        aiSummary[job]={kind,n:ids.length};
      }else{
        const boxes=proposals(ids,data);
        const verified=await verifyProposals(boxes,signal,ids);
        signal.throwIfAborted();
        let added=0;
        for(const {m,prior} of verified){
          if(prior>=0){if(!m.reason)hits[prior].confirmed=true;}
          else{hits.push(m);added++;}
        }
        aiSummary[job]={kind,n:boxes.length,added,verified:verified.length,skips:data.length-boxes.length};
      }
      $('progress').value=index+1;
    }
  }catch(e){aiIssue=signal.aborted?'stop':e.message;}
  finally{key='';aiAbort=null;aiBusy=busy=false;$('progress').hidden=true;words();draw();}
}
for(const b of $('modes').children)b.onclick=()=>{
  if(busy||visionMode===b.dataset.mode)return;
  visionMode=b.dataset.mode;aiIssue='';$('apiKey').value='';
  $('byType').checked=visionMode!=='local';pageSize=10;words();draw();
};
$('sendAI').onclick=runVision;
