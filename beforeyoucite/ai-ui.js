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
function usesModel(mode=visionMode){return mode==='fast'||mode==='deep';}
function usesSweep(mode=visionMode){return mode==='localDeep'||mode==='deep';}
function inVisionMode(m){
  if(!m.guided)return true;
  return visionMode==='deep'||visionMode==='localDeep'&&(m.sweep||m.flow);
}
function deprioritized(m){
  return usesModel()&&m.ai&&!['unexpected','uncertain'].includes(m.ai)&&!keepSequence(m)&&!(visionMode==='deep'&&m.confirmed);
}
function priority(m){
  if(m.reason||deprioritized(m))return 2;
  return m.guided||visionMode==='deep'&&m.confirmed||usesModel()&&m.ai==='unexpected'?0:1;
}
function jobsFor(mode){
  if(mode==='local'||report)return [];
  const jobs=[];
  for(const kind of mode==='deep'?['fast','deep']:[mode]){
    docs.forEach((doc,d)=>{
      const groups=kind==='fast'?fastGroups(hits,images,d):figureGroups(images,d);
      groups.forEach((ids,j)=>{
        const key=kind+'-'+d+'-'+j;
        if(!aiSummary[key])jobs.push({kind,d,ids,key,sweepKey:'localDeep-'+d+'-'+j});
      });
    });
  }
  return jobs;
}
function visionWords(){
  const local=!usesModel(),deep=visionMode==='deep',standalone=visionMode==='localDeep';
  $('visionTitle').textContent=tr('Figure review','图片复核');
  $('localMode').textContent=tr('Local','本地模式');
  $('localDeepMode').textContent=tr('Local deep','本地深度');
  $('fastMode').textContent=tr('AI quick','AI 快速');
  $('deepMode').textContent=tr('AI deep','AI 深度');
  for(const b of $('modes').children){
    const available=!report||b.dataset.mode==='local'||b.dataset.mode===visionMode||
      Object.values(aiSummary).some(item=>item.kind===b.dataset.mode);
    b.disabled=busy||!available;
    b.setAttribute('aria-pressed',String(visionMode===b.dataset.mode));
  }
  $('vision').hidden=!!report&&!images.length;
  $('visionHint').textContent=standalone?tr('Automatic, on this device. Also checks panels, strips and flow plots in groups of up to 12 images per file. No key or upload.','自动在本机复查分图、条带和流式图。每份文件按最多 12 张图片分组，无需密钥，不上传。'):
    local?tr('Runs in this browser. Files are not sent to a model.','本地运行，不向模型发送数据。'):
    deep?tr('Combines the local deep search with Gemini crop review and full-figure suggestions. Completed local searches are reused.','结合本地深度搜索、Gemini 裁剪图复核和整图建议。已完成的本地检查会直接复用。'):
    tr('Gemini ranks local candidates. Possible explanations stay available under lower-priority matches.','用 Gemini 复核本地候选。有合理解释的匹配会折叠，可随时展开。');
  const jobs=jobsFor(visionMode);
  $('sendPanel').hidden=local||!!report||!jobs.length||busy;
  $('resumeLocal').hidden=!standalone||!jobs.length||busy||!!report||!!failure;
  $('resumeLocal').textContent=tr('Continue local search','继续本地搜索');
  $('apiKey').placeholder=tr('Your Gemini API key','粘贴自己的 Gemini API 密钥');
  $('getKey').textContent=tr('Get a key','获取密钥');
  $('privacy').textContent=tr('Clicking Send shares '+(deep?'candidate crops and full extracted images':'candidate crops')+' and available caption fragments with Google Gemini 3.5 Flash-Lite, grouped by file. Check your quota and billing. Do not submit sensitive material. Your key is cleared on submission.','点击发送后，按文件向 Google Gemini 3.5 Flash-Lite 发送'+(deep?'候选裁剪、完整提取图':'候选裁剪')+'和可读取的图注片段。请核对额度与计费，不要发送保密资料。提交后清空密钥框。');
  $('sendAI').textContent=tr('Send for review · '+jobs.length+' requests','发送复核 · '+jobs.length+' 次请求');
  const all=Object.values(aiSummary),fast=all.filter(x=>x.kind==='fast'),extra=all.filter(x=>x.kind==='deep');
  const total=(items,k)=>items.reduce((a,x)=>a+(x[k]||0),0);
  const n=total(fast,'n'),num=total(extra,'n'),added=total(extra,'added');
  const status=[];
  const sweeps=all.filter(x=>x.kind==='localDeep');
  if(usesSweep()&&sweeps.length){
    const count=total(sweeps,'n'),added=total(sweeps,'added');
    status.push(tr('Local deep search · '+count+' images · '+added+' added before cutoffs','本地深度已查 '+count+' 张图 · 阈值筛选前新增 '+added+' 条'));
  }
  if(standalone){
    if(!report&&aiIssue)status.push(aiIssue==='stop'?aiMessage('stop'):tr('Local search interrupted. Resume to retry.','本地搜索中断，可点击继续重试。'));
    else if(report)status.push(sweeps.length?tr('Saved results only.','仅显示已保存的结果。'):tr('No saved local deep search. Showing local scan only.','未保存本地深度结果，仅显示普通本地初筛。'));
    else if(!busy&&images.length&&!jobs.length&&!sweeps.length)status.push(tr('No images with a side of 160 px or longer.','未找到长边至少 160 像素的图片。'));
  }else if(!local){
    if(n)status.push(tr('Reviewed '+n+' candidates','已复核 '+n+' 对候选'));
    if(deep&&extra.length)status.push(tr(num+' model suggestions · '+added+' added before cutoffs',num+' 个模型建议位置 · 阈值筛选前新增 '+added+' 条'));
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
async function verifyProposals(regions,signal,batch=[],options={}){
  const ids=new Set([...batch,...regions.flatMap(r=>[r.a,r.b])]);
  if(!ids.size)return [];
  const rasters=[];
  for(const i of ids){
    signal.throwIfAborted();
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
      worker.postMessage({regions,images:rasters,prior,...options},rasters.filter(Boolean).flatMap(x=>[x.g.buffer,x.color.buffer]));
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
// Keep local results separate so switching modes never applies cloud
// judgements to an offline queue or sends independent hits back to the model.
function saveProposals(verified,ids,sweepKey){
  let local=0,model=0;
  for(const {m,prior} of verified){
    if(prior>=0){
      if(!m.reason&&!m.sweep&&!m.flow)hits[prior].confirmed=true;
    }else{
      hits.push(m);
      if(m.sweep||m.flow)local++;else model++;
    }
  }
  aiSummary[sweepKey]??={kind:'localDeep',n:ids.length,added:local};
  return model;
}
async function runLocalDeep(){
  if(report||busy||failure||visionMode!=='localDeep')return;
  const jobs=jobsFor('localDeep');
  if(!jobs.length)return;
  aiBusy=busy=true;aiIssue='';aiAbort=new AbortController();
  const signal=aiAbort.signal;
  words();$('progress').max=jobs.length;$('progress').value=0;$('progress').hidden=false;
  try{
    for(const [index,{d,ids,sweepKey}] of jobs.entries()){
      $('status').textContent=tr('Local deep','本地深度')+' · '+(index+1)+' / '+jobs.length+' · '+docs[d].name;
      const verified=await verifyProposals([],signal,ids,{localDeep:true});
      signal.throwIfAborted();
      saveProposals(verified,ids,sweepKey);
      $('progress').value=index+1;
    }
  }catch{aiIssue=signal.aborted?'stop':'localError';}
  finally{aiAbort=null;aiBusy=busy=false;$('progress').hidden=true;words();draw();}
}
async function runVision(){
  if(report||busy||!usesModel())return;
  let key=$('apiKey').value.trim();$('apiKey').value='';
  if(!key){aiIssue='key';visionWords();$('apiKey').focus();return;}
  const jobs=jobsFor(visionMode);
  aiBusy=busy=true;aiIssue='';aiAbort=new AbortController();
  const signal=aiAbort.signal;
  words();$('progress').max=jobs.length;$('progress').value=0;$('progress').hidden=false;
  let last=0;
  try{
    for(const [index,{kind,d,ids,key:job,sweepKey}] of jobs.entries()){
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
        const skipSweep=!!aiSummary[sweepKey];
        const verified=await verifyProposals(boxes,signal,skipSweep?[]:ids,{skipSweep});
        signal.throwIfAborted();
        const added=saveProposals(verified,ids,sweepKey);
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
  if(visionMode==='localDeep')runLocalDeep();
};
$('resumeLocal').onclick=runLocalDeep;
$('sendAI').onclick=runVision;
