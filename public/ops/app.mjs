import {journeys,proofNotes} from './journeys.mjs';
import {checkConnection} from './connectivity.mjs';
import {mark} from './mark.mjs';
import {homePanel,example,cases} from './home.mjs';
import {messages,localize,errorText} from './messages.mjs';
const lang=new URLSearchParams(location.search).get('lang')==='en'?'en':'zh';
const t=messages[lang];
const en=lang==='en';
const tr=value=>localize(t,value);
import {copyReport,isTechnical} from './cards.mjs';
import {materialGroups,validInput,identify,preview,collect,report,preset,mainId,service,kind,resolve} from './model.mjs';
import {categories,catalog} from './catalog.mjs';
import {workbook,csv} from './xlsx.mjs';
const app=document.querySelector('#app'),drawer=document.querySelector('#drawer');
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const btn=(name,text,primary=false)=>'<button data-act="'+name+'" class="'+(primary?'primary':'')+'">'+tr(text)+'</button>';
const now=()=>new Date().toLocaleString('zh-CN',{hour12:false});
const day=()=>new Date().toLocaleDateString('sv-SE');
const operator=t.operator;
const records=()=>JSON.parse(localStorage.getItem('ops-history-v1')||'[]');
let batch=[],upload=null,active=null,running=false,batchMode=false,batchId='',fileVersion=0;
function go(route){if(location.hash==='#'+route)render();else location.hash=route;}
function shell(){
 if(!document.documentElement)return;
 document.documentElement.lang=en?'en':'zh-CN';
 document.title=t.title;
 document.querySelector('.skip').textContent=en?'Skip to content':'跳到主要内容';
 document.querySelector('link[rel=icon]').href=mark;
 document.querySelector('.brand i').style.backgroundImage='url('+mark+')';
 document.querySelector('meta[property="og:image"]').content=new URL('share-'+lang+'.png',location.href).href;
 for(const [id,key] of Object.entries({brand:'brand',nav:'nav',history:'history',operator:'operator',product:'brand',footnote:'footer'})){
  $(id).textContent=t[key];
 }
 $('avatar').textContent=en?'CN':'陈';
 $('profile').textContent=t.demoUser;
 if(window.parent!==window){
  const account=document.createElement('a');
  account.href='/'+lang+'/settings/profile';
  account.target='_top';
  account.textContent=t.profile;
  $('profile').append(account);
 }
 const next=en?'zh':'en';
 const link=$('language');
 link.lang=next;
 link.textContent=en?'中文':'English';
 link.title=t.language;
 link.href='?lang='+next+location.hash;
 link.onclick=event=>{
  event.preventDefault();
  if(window.parent!==window){
   window.parent.postMessage({type:'workbench-locale',locale:next,route:location.hash},location.origin);
  }else{
   const url=new URL(location.href);
   url.searchParams.set('lang',next);
   location.assign(url);
  }
 };
 document.querySelector('link[rel=manifest]').href=lang+'.webmanifest';
 for(const [selector,value] of Object.entries({'name=description':t.description,'property="og:title"':t.title,'property="og:site_name"':t.brand,'property="og:description"':t.description})){
  document.querySelector('meta['+selector+']').content=value;
 }
}
function home(){
 usingCase=false;
 missing=false;
 upload=null;
 fileVersion++;
 app.innerHTML=homePanel(t);
 const call=$('caller');
 const play=app.querySelector('[data-act=play-call]');
 const bars=app.querySelectorAll('.wave i');
 call.onplay=call.onpause=()=>{
  play.setAttribute('aria-pressed',String(!call.paused));
  play.setAttribute('aria-label',call.paused?t.playCall:t.pauseCall);
 };
 call.ontimeupdate=()=>bars.forEach((bar,i)=>bar.classList.toggle('heard',i<bars.length*call.currentTime/call.duration));
 hint();
}
function hint(){
 const id=$('sid').value.trim().toUpperCase(),state=identify(id);
 const multiple=state==='请选择关联服务';
 $('choice').innerHTML=multiple?`<select id="target" aria-label="${t.choose}"><option value="">${t.choose}</option><option value="DEMO-SVC-001">${tr(service(mainId))} · ${t.visit}</option><option value="S002">${tr(service('S002'))} · ${t.visit}</option></select>`:'';
 $('hint').textContent=!id?t.empty:state==='有效'?tr(kind(id))+' · '+resolve(id)+' · '+tr(service(resolve(id)))+(missing?' · '+t.pending:''):state==='商品订单号'&&!en?'请改用关联服务单号':tr(state);
 $('sid').removeAttribute('aria-invalid');
 $('hint').removeAttribute('data-error');
 $('quick-cases').hidden=true;
}
let matrix,missing=false,usingCase=false;
function showPreview(){
 upload=preview(matrix);
 const duplicates=upload.rows.filter(x=>x.status==='重复').length;
 const errors=upload.rows.length-upload.orders.length-duplicates;
 $('preview').innerHTML=`<section><h2>${t.valid} ${upload.orders.length} · ${t.duplicate} ${duplicates} · ${t.invalid} ${errors}</h2>
 <table><tr><th>${t.row}</th><th>${t.order}</th><th>${t.type}</th><th>${t.note}</th><th>${t.status}</th></tr>${upload.rows.map(x=>'<tr><td>'+x.row+'</td>'+['id','type','feedback'].map(k=>'<td><input aria-label="'+k+'" data-row="'+x.row+'" data-field="'+k+'" value="'+esc(x[k])+'"></td>').join('')+'<td>'+esc(tr(x.status))+'</td></tr>').join('')}</table>
 ${btn('batchrun',t.analyzeCount.replace('{count}',upload.orders.length),true)}</section>`;
 app.querySelector('[data-act=batchrun]').disabled=!upload.orders.length;
}
async function loadFile(file){
 $('filename').textContent=file?.name||'';
 const token=++fileVersion;
 upload=null;
 $('preview').textContent=file?t.reading:'';
 if(!file)return;
 try{
  if(file.size>5*1024*1024)throw Error('文件超过 5 MB');
  const rows=/\.csv$/i.test(file.name)?csv(await file.text()):await workbook(file);
  if(token!==fileVersion||!$('preview'))return;
  matrix=rows;
  showPreview();
 }catch(e){if(token===fileVersion&&$('preview'))$('preview').textContent=en&&tr(e.message)===e.message?t.fileError:tr(e.message);}
}
function make(order){return {...order,demo:!batchMode&&usingCase,key:crypto.randomUUID(),batchId,extra:[],logs:[],result:null,error:'',closed:false};}
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
// A long-running server can still have the old case catalog in memory.
function recoverCase(row){
 if(row.closed||!row.error||!validInput(row))return;
 if(['MODEL_NOT_CONFIGURED','LOCAL_PREVIEW'].includes(row.errorCode)){
  row.result=report(row.id,row.feedback,row.extra,row.missing);
  row.preliminary=true;
  row.error='';
  row.errorCode='';
  return;
 }
 if(row.errorCode!=='INVALID_INPUT'||!Object.hasOwn(journeys,row.id))return;
 if(row.extra?.length||row.feedback?.trim()||row.missing)return;
 row.result=report(row.id);
 row.preliminary=true;
 row.error='';
 row.errorCode='';
}
async function process(list,batching){
 if(running)return;running=true;
 try{
 for(const [i,r] of list.entries()){
  const steps=[t.basic,t.link,t.evidence,t.generate];
  for(const [j,step] of steps.entries()){
   app.innerHTML='<h1>'+t.progress+'</h1><section aria-live="polite"><h2>'+ (batching?t.batchProgress.replace('{index}',i+1).replace('{total}',list.length)+' · '+esc(r.id):step)+'</h2><progress max="'+(list.length*4)+'" value="'+(i*4+j)+'"></progress></section>';
   if(!batching){
    const snapshot=collect(r.id,r.feedback,r.extra,r.missing);
    app.querySelector('section').insertAdjacentHTML('beforeend','<h3>'+tr(service(r.id))+' · '+r.id+'</h3>'+['服务商工作台','预约系统',...(r.id===mainId?['联络中心','售后系统','调度系统']:r.id==='S007'?['调度系统','消息平台','工程师端']:[])].map((source,index)=>{
     const items=snapshot.events.filter(e=>e.source===source);
     const state=index>j+1?t.awaiting:items.length?t.received:t.failed;
     return '<p>'+tr(source)+' · '+state+' '+(index<=j+1?items.map(e=>esc(tr(e.node))).join('、'):'')+'</p>';
    }).join(''));
   }
   await sleep(batching?90:460);
  }
  if(r.result&&!r.error)(r.versions??=[]).push(r.result);
  const {id,feedback,extra,missing}=r;
  r.preliminary=false;
  // Keep manual analysis and retries aligned with the four homepage cases.
  if(!batching&&Object.hasOwn(journeys,id))r.demo=true;
  if(r.demo){
   r.result=report(id,feedback,extra,missing);
   r.error='';
   r.returned=false;
   continue;
  }
  r.result={...collect(id,feedback,extra,missing),refs:[],blocker:'生成失败'};
  r.error='';
  r.errorCode='';
  try {
   const response=await fetch('/api/attribution',{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({id,feedback,extra,missing}),
    signal:AbortSignal.timeout(35000)
   });
   const result=await response.json().catch(error=>{
    if(error.name==='SyntaxError')return null;
    throw error;
   });
   if(!response.ok||result?.code==='LOCAL_PREVIEW'){
    r.errorCode=result?.code;
    r.error=en?errorText(result?.code,response.status):legacyError(result)||result?.message||'工作台接口请求失败（HTTP '+response.status+'），请检查服务是否正常运行。';
    recoverCase(r);
   }else if(result?.generated&&result.id===id){
    r.result=result;
    r.returned=false;
   }else{
    r.error=t.incomplete;
   }
  } catch(error){
   r.error=error.name==='TimeoutError'||error.name==='AbortError'
    ?t.timeout
    :t.unavailable;
   if(r.error===t.unavailable)r.errorCode='WORKBENCH_CONNECTION';
  }
 }
 }finally{running=false;}
 sessionStorage.setItem('ops-active',JSON.stringify({batch,batchMode}));
 go(batching?'batch':'detail/'+list[0].key);
}
// Older running local servers return a generic message alongside a useful code.
function legacyError(result){
 if(result?.message!=='生成有点慢，可以再试一次')return '';
 const reasons={
  MODEL_HTTP_401:'模型鉴权失败，请检查密钥。',
  MODEL_HTTP_402:'模型服务要求支付，请检查余额和调用额度。',
  MODEL_HTTP_403:'模型服务拒绝访问，请核对账号权限。',
  MODEL_HTTP_429:'模型服务限制了调用，请检查频率和可用额度。',
  MODEL_TIMEOUT:'模型请求超时，请重试。',
  MODEL_NOT_CONFIGURED:'服务端未配置模型密钥。',
  INVALID_MODEL_OUTPUT:'模型返回格式或证据引用异常，请重新分析。',
  QUOTA_UNAVAILABLE:'无法读取工作台每日用量。',
  FORBIDDEN:'工作台拒绝了本次请求，请检查访问地址。'
 };
 return reasons[result.code]||'模型调用失败，服务端返回 '+(result.code||'未知错误')+'。';
}
function listView(){
 const dist={};for(const r of batch){const k=r.error?'分析失败':r.result.title;dist[k]=(dist[k]||0)+1;}
 const summary=Object.entries(dist).map(([title,count])=>esc(tr(title))+' '+count+(en?'':' 单')).join('　');
 app.innerHTML='<h1>'+(en?'Batch results':'批量盘点结果')+'</h1><p>'+summary+'</p>'+batch.map(row=>reportCard(row,true)).join('');
}

async function refreshConnection(){
 const status=$('connection-status');
 if(!status)return;
 const button=app.querySelector('[data-act=connection]');
 button.disabled=true;
 status.textContent=t.checking;
 const ready=await checkConnection();
 status.textContent=ready?t.restored:t.offline+' ('+location.host+')';
 if(!ready&&['127.0.0.1','localhost'].includes(location.hostname)&&location.port==='8768'){
  status.textContent+=' OPS_PORT=8768 npm run dev:ops';
 }
 button.disabled=false;
}
function connectionFailed(row){
 return row.errorCode==='WORKBENCH_CONNECTION'||[messages.zh.unavailable,messages.en.unavailable].includes(row.error);
}
const evidenceTypes={
 '生成服务单':'单据关联','网点接单':'责任起点','确认预约':'时效基准','预约时段结束':'时效核验',
 '核查派工与上门':'派工核验','适用规则':'判断标准','登记完工':'证明有限','客户反馈':'客户陈述',
 '网点提交派工':'派工凭证','任务投递失败':'异常起点','自动重试耗尽':'重试结果','客户呼入':'客户陈述',
 '核查任务接收':'接收核验','网点正式答复':'直接证据','派工流水':'派工核验','补充反馈':'客户陈述',
 '客户呼入 · 反馈未上门':'客户陈述','创建售后工单':'协同记录','客服回拨 · 已接通':'服务承诺','运营补证':'补充核实'
};
function proofFor(e){
 if(en)return [tr(e.node),tr(e.source),tr(e.detail)];
 if(Object.hasOwn(proofNotes,e.ref))return proofNotes[e.ref];
 const role=evidenceTypes[e.node]||'业务记录';
 const summary={
  '登记完工':e.photo?'已提交完工照，但拍摄时间未知，未见客户验收记录。':'工程师已在系统登记完工，仅凭状态无法确认现场已安装。',
  '客户反馈':'客户表示尚未安装，与系统完工状态冲突，需回访核实。',
  '核查派工与上门':'预约已结束，线上派工和签到均为 0 条，仍需排查线下安排。',
  '核查任务接收':'工程师端未收到任务，不能据此认定工程师爽约。',
  '网点正式答复':'网点确认交接时漏派，正在安排人员，尚未确认到场时间。',
  '客服回拨 · 已接通':'客服承诺 16:22 前回复进度，未承诺在此之前上门。'
 }[e.node];
 return [e.node,role,summary||e.detail];
}
function evidencePanel(row,inBatch){
 const result=row.result;
 const refs=new Set(row.closed&&row.selected?.length?row.selected:result.refs);
 const secondary=[];
 const rows=result.events.flatMap((event,i)=>{
  if(!refs.has(event.ref))return [];
  const [title,role,summary]=proofFor(event);
  const tone=['证明有限','待核查','缺少证据','客户陈述'].includes(role)?'limited':['直接证据','免收依据','处理结果'].includes(role)?'direct':'fact';
  const item=`<button type="button" class="proof-row" data-key="${esc(row.key)}" data-act="ref-${i}" aria-haspopup="dialog">
   <span class="proof-name"><b>${esc(title)}</b><time>${esc(event.time.replace(/^2026-/,'').replace('T',' '))}</time></span>
   <span class="proof-role ${tone}">${esc(role)}</span>
   <span class="proof-text">${esc(summary)}<small>${esc(tr(event.source))} · ${esc(event.ref)}</small></span><span class="proof-open">${en?'View record':'查看记录'} ↗</span>
  </button>`;
  if(row.id==='S007'&&refs.size>5&&!['网点提交派工','任务投递失败','自动重试耗尽','核查任务接收'].includes(event.node)){
   secondary.push(item);
   return [];
  }
  return [item];
 });
 if(!rows.length)rows.push(...secondary.splice(0));
 if(!rows.length)return `<p class="muted">${en?'No supporting references yet.':'暂无可引用的判断依据，请补充核实。'}</p>`;
 const more=secondary.length?`<details><summary>${en?'Additional records':'其余依据'} · ${secondary.length}</summary>${secondary.join('')}</details>`:'';
 const label=(row.closed&&row.selected?.length?(en?'Review evidence':'复核依据'):(en?'Evidence':'引用证据'))+' <small>'+(rows.length+secondary.length)+(en?'':' 条')+'</small>';
 return inBatch?`<details class="proof-list"><summary>${label}</summary>${rows.join('')}${more}</details>`:
 `<div class="proof-list"><h3>${label}</h3>${rows.join('')}${more}</div>`;
}
function conflictReason(row){
 const events=row.result.events;
 const cite=(node,label)=>{
  const i=events.findIndex(e=>e.node===node&&row.result.refs.includes(e.ref));
  if(i<0)return label;
  return `<button class="inline-ref" data-key="${esc(row.key)}" data-act="ref-${i}" aria-haspopup="dialog">${label} [${esc(events[i].ref)}]</button>`;
 };
 return `${cite('登记完工','10:50 工程师登记完工')}，但${cite('客户反馈','11:05 客户反馈尚未安装')}。根据${cite('适用规则','完工核验规则')}，需核对现场凭证并回访客户，暂不能判定责任。`;
}
function reportCard(row,inBatch=false){
 const result=row.result;
 const main=row.id===mainId;
 const link=inBatch?'<a href="#detail/'+esc(row.key)+'">'+t.details+' →</a>':'';
 const heading=esc(tr(service(row.id))+' · '+row.id);
 if(row.error){
  const retry=inBatch||row.errorCode==='DAILY_LIMIT'||row.error==='今天的体验次数用完了'?'':btn('retry',t.retry,true);
  const reason=connectionFailed(row)?t.priorFailure:row.error==='生成有点慢，可以再试一次'
   ?'上次请求未记录具体原因，请重新分析以获取最新结果。':row.error;
  return `<section  ${inBatch?'':'id="report"'} class="report-card report-failure"><b>${heading}</b>
   <p role="alert"><strong>${t.unavailableReason}</strong>　${esc(reason)}</p>
   ${!inBatch&&connectionFailed(row)?'<p role="status" id="connection-status"></p>'+btn('connection',t.checkConnection):''}
   <p class="muted">${t.saved}</p><div class="report-actions">${retry}${inBatch?link:btn('demo',t.demoReport)+btn('timeline',t.timeline)+btn('review',t.manualReview)}</div></section>`;
 }
 const status=row.closed?'已复核':row.returned?'待补证':result.cause==='暂无法归因'?'待核查':'待复核';
 const label=tr('归因建议');
 const warning=isTechnical(row)?'<p class="technical">' + tr('系统技术原因 · 请核对接口或事件日志，再交由技术同学排查。') + '</p>':'';
 const washer=!en&&row.id==='S008'&&!row.closed&&!result.generated&&!result.manual&&result.cause===journeys.S008.cause;
 const controls=inBatch?link:btn('timeline',t.timeline)+(row.closed?'':btn('review',t.review,true));
 return `<section ${inBatch?'':'id="report"'} class="callout report-card">
  <div class="report-head"><b>${heading}</b>
   <button data-act="copy" data-key="${esc(row.key)}" aria-live="polite">${t.copy}</button>
  </div>
  <small>${row.preliminary?(en?'Preliminary report':'初步报告'):tr(result.manual?'人工复核报告':'分析报告')} · ${main?(en?'As of 16:05 · 1 order · 1 ticket · ':'截至 16:05 · 1 张服务单 · 1 张售后工单 · '):''}${tr(status)}</small>
  <h2>${washer?'排水管未固定，导致安装后漏水':esc(tr(result.title))}　${row.closed?'人工结论 · '+esc(row.final):esc(tr(result.cause))}</h2>
  ${warning}
  ${row.closed?'<p>复核理由　'+esc(row.reason)+'</p>'+(result.manual?'':'<b>'+label+'　'+esc(tr(result.cause))+'</b>'):''}
  ${main&&!inBatch&&en?'<p>Appointment 14:00–15:00. At 15:35 the customer reported no visit and requested a reason and ETA. Actual arrival unknown.</p>':main&&!inBatch?'<p>客户要求核实原因并告知到达时间。预约 14:00–15:00，15:35 客户反馈仍无人上门，实际到场时间未知。</p>':''}
  <div class="reason">${!en&&!result.generated&&!row.closed&&['S002','S004','S006'].includes(row.id)&&result.cause==='暂无法归因'?conflictReason(row):washer?'客户视频记录了排水管滑脱，现场复勘确认安装时未固定。返工已验收，地板赔付仍在审核中。':esc(tr(result.reason))}</div>
  ${evidencePanel(row,inBatch)}
  <div class="steps">${[['当前阻塞',result.blocker],['建议动作',result.action],['待核查',result.check]].map(([name,value])=>`<div><b>${tr(name)}</b>${esc(tr(value))}</div>`).join('')}</div>
  <div class="report-actions">${controls}${(row.preliminary||(row.demo&&!journeys[row.id]))&&!inBatch&&!row.closed?btn('retry','重新分析'):''}</div>
 </section>`;
}
const options=[...categories,'暂无法归因'];
function eventTime(event){
 if(event.time==='本次录入')return '9999';
 return event.time.includes('T')?event.time:'2026-12-11T'+event.time;
}
function visitPhoto(id,event){
 if(!journeys[id]||event.photo!=='P'+id.slice(1))return '';
 return '<div class="visit v'+Object.keys(journeys).indexOf(id)+'" role="img" aria-label="'+journeys[id].name+'完工照片"></div>';
}
function detail(r){
 const journey=journeys[r.id];
 active=r;
 const s=r.result,main=r.id===mainId;
 const cause=({'网点原因':categories[1],'工程师原因':categories[0],'系统原因':categories[3]})[s.cause]||s.cause||'暂无法归因';
 const absent=Array.isArray(r.missing)?r.missing:r.missing?['E07','E08']:[];
 const version=(r.versions?.length||0)+1;
 const reference=e=>btn('ref-'+s.events.indexOf(e),esc(e.ref.split('/').pop()+' '+tr(e.node)));
 const timeline=s.events.map((e,i)=>({e,i})).filter(({e})=>e.source!=='服务规则库')
 .sort((a,b)=>eventTime(a.e).localeCompare(eventTime(b.e))).map(({e,i})=>`
 <div class="event" id="event-${i}"><time>${journey?esc(e.time.replace('2026-','').replace('T',' ')):esc(tr(e.time))}</time><div>${journey?'<small>'+esc(e.source)+'</small> ':''}<b>${esc(tr(e.node))}</b>
 <p>${esc(tr(e.detail))}</p>${visitPhoto(r.id,e)}${e.clip?'<small>'+t.call+' '+esc(e.clip)+'</small> ':''}${e.photo?'<small>'+t.photo+' '+esc(e.photo)+'</small> ':''}${e.source==='售后系统'?'<small>'+t.ticket+' DEMO-WO-001</small> ':''}${btn('ref-'+i,t.original)}
 ${!r.error&&(s.refs.includes(e.ref)||(!s.generated&&e.ref.endsWith('/E06')))?btn('backreport','查看归因 ↗'):''}</div></div>`).join('');
 const sources=materialGroups(s.events).map(group=>`
  <details class="material">
   <summary>
    <b>${esc(tr(group.source))} <small>${group.items.length} 条</small></b>
    <span>${esc(group.highlight)}</span>
    <span class="toggle"><span>${tr('展开')}</span><span>${tr('收起')}</span></span>
   </summary>
   ${group.items.map(event=>`
    <article id="material-${s.events.indexOf(event)}">
     ${reference(event)} <small>${esc(event.time)}${event.clip?' · 录音 '+esc(event.clip):''}</small>
     <p>${esc(event.detail)}</p>
    </article>`).join('')}
  </details>`).join('');
 const past=(r.versions||[]).map((v,i)=>`<details><summary>V${i+1} · ${esc(v.cause)}</summary><p>${esc(v.reason)}</p>${v.events.map(e=>'<p>'+esc(e.ref+' · '+e.detail)+'</p>').join('')}</details>`).join('');
 app.innerHTML=`<a href="${batchMode&&batch.some(x=>x.key===r.key)?'#batch':'#home'}">← ${batchMode&&batch.some(x=>x.key===r.key)?(en?'Batch results':'返回批量结果'):(en?t.nav:'返回工作台')}</a>
 <h1>${tr(service(r.id))}　<small>${esc(r.id)} · ${tr(r.closed?'已确认 · 只读历史':'本次盘点')} · V${version}</small></h1>
 ${journey?`<p class="muted">商品订单 O${r.id.slice(1)}　/　${journey.site}　·　快照更新于 ${esc(s.updated?.replace('T',' '))}</p>
 <div class="visit-status">${journey.states.map((state,i)=>`<span>${['履约','问题处理','售后跟进'][i]}<b>${state}</b></span>`).join('')}</div>`:` <p class="muted">${tr('商品订单')} ${main||r.id==='S002'?'O001':'O'+r.id.slice(1)}　/　${tr('城东服务中心')}　/　${tr('上门安装')}　/　${tr(s.title==='完工状态冲突'?'系统已完工':'待上门')}　·　${tr('快照更新于')} ${main?'2026-12-11 16:05':'11:30'}</p>`}
 ${reportCard(r)}
 <details id="line" open><summary>${t.timeline}</summary>${timeline}</details>
 <details open id="materials"><summary>${t.materials} · ${s.events.length}</summary>
 <button data-act="expand" aria-expanded="false">${tr('全部展开')}</button>${sources}
 ${main?'<p>现场照片 · 未查到　　通话原音 · 无权限，仅展示摘录</p><p>待确认关联 · 同订单电视安装 S002，已排除</p>':''}
 ${absent.map(code=>'<p>'+(code==='E07'?'正式答复 · 未查到':'派工流水 · 查询失败')+(r.closed?'':btn('fetch-'+code,'重查 '+code))+'</p>').join('')}
 ${absent.length===2&&!r.closed?btn('restore','补查答复与派工流水'):''}</details>

 ${past}
 <details id="supp"><summary>${tr('待核查事项与补充证据')}</summary><p>${esc(s.check)}</p>
 ${r.closed?'':`<label>${tr('来源')}<input id="source" maxlength="80"></label><label>${tr('核实时间')}<input type="datetime-local" id="when"></label><label>${tr('记录原文')}<textarea id="proof" maxlength="1000"></textarea></label>${btn('preset',r.id==='S007'?'带入技术记录':'带入回访记录')}${btn('add','补证并重新分析',true)}`}</details>
 <details id="logs"><summary>${tr('处理动作与结果登记')} · ${r.logs.length} 条</summary>
 ${r.logs.map(x=>'<p>'+esc(x.time+'　'+operator+'　'+x.text)+'</p>').join('')}
 ${r.closed?'':'<select id="outcome"><option>'+tr('跟进进展')+'</option><option>'+tr('网点补派已接收')+'</option><option>'+tr('客户已获知安排')+'</option><option>'+tr('服务已恢复')+'</option><option>'+tr('客户问题已解决')+'</option><option>'+tr('工单已关闭')+'</option></select><label>'+tr('处理人、动作及凭证编号')+'<textarea id="note" maxlength="1000"></textarea></label>'+btn('log','记录结果')}</details>
 ${r.closed?`<section><h2>${tr('复核记录')}</h2><p>${esc(r.confirmed+'　'+operator+'　'+r.final+'　'+r.reason)}</p>${s.events.filter(e=>r.selected.includes(e.ref)).map(reference).join('')}</section>`:`
 <section id="review"><h2>${tr('运营复核')}</h2><label>${tr('归因类别')}<select id="decision">${options.map(o=>'<option value="'+o+'" '+(o===cause?'selected':'')+'>'+tr(o)+'</option>').join('')}</select></label>
 <label>${tr('复核理由与二级原因')}<textarea id="reason" maxlength="1000"></textarea></label>
 <details><summary id="review-refs">${tr('关联证据')} · V${version}</summary>${s.events.map(e=>'<label><input type="checkbox" name="ref" '+(s.refs.includes(e.ref)?'checked':'')+' value="'+esc(e.ref)+'"> '+esc(e.ref+' · '+tr(e.node))+'</label>').join('')}</details>
 <p class="muted">${tr('确认后归入只读历史。源单状态、服务恢复和工单关闭分别记录。')}</p>
 <div class="report-actions">${btn('return','退回补证')}${btn('confirm','确认并归档',true)}</div></section>`}
 `;
 if(r.error&&connectionFailed(r))void refreshConnection();
}
function historyPage(){
 app.innerHTML='<h1>'+t.history+'</h1><section><label>'+t.recordDate+'<input type="date" id="date"></label><label>'+t.order+'<input id="search" placeholder="'+t.search+'" ></label><div id="matches"></div></section>';filter();
}
function filter(){
 const rows=records().filter(r=>(!$('date').value||r.date===$('date').value)&&r.id.includes($('search').value.trim().toUpperCase()));
 $('matches').innerHTML=rows.length?rows.map(r=>'<p><a href="#archive/'+esc(r.key)+'">'+esc(r.id)+'</a>　'+esc(tr(r.final))+'　'+esc(r.confirmed)+'　'+operator+'　'+t.batch+' '+esc(r.batchId.slice(0,8))+'</p>').join(''):t.noHistory;
}
function render(){
 if(running)return;
 const [route,key]=location.hash.slice(1).split('/');
 window.scrollTo(0,0);
 document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('active',a.hash==='#'+(route==='archive'?'history':['history','catalog'].includes(route)?route:'home')));
 if(route==='case'&&key&&identify(key)==='有效'){
  const id=resolve(key);
  const row=make({id,feedback:''});
  row.demo=true;
  row.result=report(id);
  return detail(row);
 }
 if(route==='catalog'){app.innerHTML=catalog();return;}
 if(route==='history')return historyPage();
 if(route==='batch'&&batch.length)return listView();
 if(['archive','detail'].includes(route)){
 const r=records().find(x=>x.key===key)||(route==='detail'&&batch.find(x=>x.key===key));if(r)return detail(r);
 }
 home();
 if(route==="cases")$("cases")?.scrollIntoView({block:"start"});
}
const cached=JSON.parse(sessionStorage.getItem('ops-active')||'null');
if(cached){batch=cached.batch;batchMode=cached.batchMode;batch.forEach(recoverCase);}
shell();
window.addEventListener('hashchange',render);
app.onkeydown=event=>{
 if(event.target.id==='sid'&&event.key==='Enter'&&!event.isComposing)app.querySelector('[data-act=run]').click();
};
app.oninput=e=>{if(e.target.id==='sid'){usingCase=false;missing=false;hint();}if(['date','search'].includes(e.target.id))filter();};
app.onchange=e=>{const input=e.target;
 if(input.id==='scenario'){
  $('story').innerHTML=example(t,input.value);
  $('scenario').focus({preventScroll:true});
 }
 if(input.id==='target'&&input.value){
  $('hint').removeAttribute('data-error');
  $('hint').textContent=input.value+' · '+tr(service(input.value));
  input.removeAttribute('aria-invalid');
 }
 if(input.dataset.row){
  const names={id:['单号','服务单号','Order ID','Service order ID'],feedback:['反馈描述','客户反馈','Feedback'],type:['单据类型','Type']}[input.dataset.field];
  let index=matrix[0].findIndex(x=>names.includes(x));
  if(index<0)index=matrix[0].push(names[0])-1;
  matrix[input.dataset.row-1][index]=input.value;
  showPreview();
 }
 if(e.target.id==='file')loadFile(e.target.files[0]);};
app.addEventListener('toggle',event=>{
 if(!event.target.matches('.material'))return;
 const toggle=app.querySelector('[data-act=expand]');
 const expanded=!app.querySelector('.material:not([open])');
 toggle.textContent=tr(expanded?'全部收起':'全部展开');
 toggle.setAttribute('aria-expanded',String(expanded));
},true);
app.addEventListener('play',event=>{
 for(const audio of document.querySelectorAll('audio'))if(audio!==event.target)audio.pause();
},true);
function notice(title,body,action,target){
 const dialog=$('notice');
 $('notice-title').textContent=title;
 $('notice-body').textContent=body;
 const cancel=$('notice-cancel');
 cancel.hidden=!target;
 cancel.textContent=en?'Cancel':'取消';
 const button=$('notice-action');
 button.textContent=action;
 button.onclick=()=>{
  dialog.close();
  if(!target)return;
  const field=$(target);
  const section=field.closest?.('details');
  if(section)section.open=true;
  field.focus();
 };
 dialog.showModal();
}
app.onclick=async e=>{
 const proof=e.target.closest('button')?.dataset.proof;
 if(proof){
  const panel=$('originals');
  for(const button of app.querySelectorAll('[data-proof]'))button.setAttribute('aria-pressed',String(button.dataset.proof===proof));
  const selected=proof.split(' ');
  for(const row of panel.querySelectorAll('[data-ref]'))row.classList.toggle('selected',selected.includes(row.dataset.ref));
  const audio=panel.querySelector('audio');
  const status=panel.querySelector('[role=status]');
  status.textContent='';
  if(proof==='E06'){
   audio.currentTime=0;
   audio.play().catch(err=>{if(err.name!=='AbortError')status.textContent=t.audioError;});
  }else audio.pause();
  panel.querySelector('.selected').scrollIntoView({block:'nearest'});
  return;
 }
 const act=e.target.closest('button')?.dataset.act;if(!act||running)return;
 try{
 if(act==='connection')return refreshConnection();
 if(act==='play-call'){
  const call=$('caller');
  $('call-error').textContent='';
  if(!call.paused)call.pause();
  else await call.play().catch(err=>{if(err.name!=='AbortError')$('call-error').textContent=t.audioError;});
  return;
 }
 if(act==='show-example'){
  $('example').focus({preventScroll:true});
  $('example').scrollIntoView({block:'start'});
  return;
 }
 if(act==='focus-order'||act==='run'){
  if(act==='focus-order')app.querySelector('[data-act=single]').click();
  const raw=$('sid').value.trim().toUpperCase();
  const state=identify(raw);
  const multiple=state==='请选择关联服务';
  const id=multiple?$('target')?.value:resolve(raw);
  if((!multiple&&state!=='有效')||!id){
   if(!multiple)hint();
   const field=multiple?$('target'):$('sid');
   if(!raw)$('hint').textContent=en?'Enter a service order ID or explore an example below.':'请输入服务单号，或直接查看下方案例。';
   if(multiple)$('hint').textContent=tr(state);
   $('quick-cases').hidden=multiple;
   $('hint').setAttribute('data-error','true');
   field.setAttribute('aria-invalid','true');
   field.focus({preventScroll:true});
   field.scrollIntoView({block:'center'});
   return;
  }
  batchMode=false;
  batchId=crypto.randomUUID();
  batch=[make({id,missing,feedback:$('feedback').value.trim()})];
  window.scrollTo(0,0);
  return await process(batch,false);
 }
 if(act==='copy'){
  const button=e.target.closest('button');
  const row=location.hash==='#batch'?batch.find(item=>item.key===button.dataset.key):active;
  if(row&&!row.error)await copyReport(button,row,t);
  return;
 }
 if(['single','multi'].includes(act)){
  for(const key of ['single','multi']){
   $(key).hidden=key!==act;
   app.querySelector('[data-act='+key+']').setAttribute('aria-pressed',String(key===act));
   app.querySelector('[data-act='+key+']').classList.toggle('primary',key===act);
  }
  $('preview').hidden=act==='single';
  return;
 }
 if(act==='feedback'){
  const field=$('feedback');
  field.hidden=!field.hidden;
  e.target.closest('button').setAttribute('aria-expanded',String(!field.hidden));
  if(!field.hidden)field.focus();
  return;
 }
 if(act==='use'||act==='many'){
  const key=act==='many'?'many':$('scenario').value;
  const sample=cases[key];
  app.querySelector('[data-act=single]').click();
  missing=key==='missing';
  usingCase=true;
  $('sid').value=sample.id;
  $('feedback').value=t[sample.feedback]||'';
  $('feedback').hidden=!sample.feedback;
  app.querySelector('[data-act=feedback]').setAttribute('aria-expanded',String(Boolean(sample.feedback)));
  hint();
  $('sid').focus();
  $('single').scrollIntoView({block:'center'});
  return;
 }
 if(act==='batchrun'){batchMode=true;batchId=crypto.randomUUID();batch=upload.orders.map(make);return await process(batch,true);}
 const r=location.hash==='#batch'&&act.startsWith('ref-')?batch.find(item=>item.key===e.target.closest('button').dataset.key):active;
 if(act==='expand'){
  const expand=e.target.getAttribute('aria-expanded')!=='true';
  for(const group of app.querySelectorAll('.material'))group.open=expand;
  return;
 }
 if(['timeline','review','backreport'].includes(act)){
  const target=$({timeline:'line',review:'review',backreport:'report'}[act]);
  target.open=true;target.scrollIntoView();return;
 }
 if(act.startsWith('ref-')){const x=r.result.events[Number(act.slice(4))];const note=proofFor(x);
  const rule=x.source==='服务规则库';
  const targetId=(rule?'material-':'event-')+act.slice(4);
  drawer.innerHTML='<h2 id="record-title">'+(note?esc(note[0]):t.original)+'</h2><p>'+t.order+' '+esc(r.id)+'</p><p>'+esc(tr(x.source)+' · '+x.ref)+'</p><p>'+(en?'Recorded':'记录时间')+' '+esc(tr(x.time))+'</p><p>'+(en?'Retrieved':'业务快照查询时间')+' '+(esc(r.result.updated?.replace('T',' '))||(r.id===mainId?'16:05':'11:30'))+'</p>'+(x.clip?'<p>'+t.call+' '+esc(x.clip)+(en?' · Audio restricted':' · 原音无权限')+'</p>':'')+'<section>'+esc(x.detail)+visitPhoto(r.id,x)+'</section>'+(note[2]!==tr(x.detail)?'<div class="proof-note"><b>'+esc(note[1])+'</b><p>'+esc(note[2])+'</p></div>':'')+'<button autofocus>'+t.close+'</button><button id="locate">'+(rule?(en?'View rule':'定位到适用规则'):(en?t.timeline:'定位到时间线'))+'</button>';drawer.querySelector('button').onclick=()=>drawer.close();$('locate').onclick=()=>{
  drawer.close();
  const locate=()=>{
   const event=$(targetId);
   if(!event)return;
   for(const item of document.querySelectorAll('#app .marked'))item.classList.remove('marked');
   if(rule){$('materials').open=true;event.closest('details').open=true;}
   else $('line').open=true;
   event.tabIndex=-1;event.focus({preventScroll:true});event.scrollIntoView({block:'center'});event.classList.add('marked');
  };
  if(location.hash==='#batch'){
   window.addEventListener('hashchange',locate,{once:true});
   go('detail/'+r.key);
  }else locate();
 };
 $('locate').hidden=location.hash!=='#batch'&&!$(targetId);
 drawer.showModal();return;}
 if(r.closed)return;
 if(act.startsWith('fetch-')){
  r.missing=(Array.isArray(r.missing)?r.missing:['E07','E08']).filter(code=>code!==act.slice(6));
  return await process([r],false);
 }
 if(act==='restore'){r.missing=false;return await process([r],false);}
 if(act==='return'){
  const reason=$('reason').value.trim();
  if(!reason)return notice(en?'Cannot return for evidence':'暂时无法退回补证',
   en?'Enter the missing evidence and why it is needed in the review notes.':'尚未填写补证理由。请在「复核理由与二级原因」中说明缺少哪些证据、需要核实什么。',
   en?'Add reason':'去填写','reason');
  r.logs.push({time:now(),text:'V'+((r.versions?.length||0)+1)+' 退回补证 · '+reason});
  r.returned=true;sessionStorage.setItem('ops-active',JSON.stringify({batch,batchMode}));detail(r);$('supp').open=true;$('supp').scrollIntoView();return;
 }
 if(act==='demo'){
  r.demo=true;
  r.result=report(r.id,r.feedback,r.extra,r.missing);
  r.error='';
  detail(r);
 }
 if(act==='retry'){
  if(!batch.includes(r)){batch=[r];batchMode=false;}
  r.demo=false;
  return await process([r],false);
 }
 if(act==='preset'&&journeys[r.id]){
  $('source').value='客服回访';
  $('when').value='2026-12-11T16:00';
  $('proof').value=journeys[r.id].follow;
  return;
 }
 if(act==='preset'&&r.id==='S007'){
  $('source').value='技术值班记录';
  $('when').value='2026-12-11T11:30';
  $('proof').value='核实 MSG007 三次重试均返回 503，D007 尚未补发。';
  return;
 }
 if(act==='preset'){$('source').value='网点回访';$('when').value=r.id===mainId?'2026-12-11T16:05':'2026-12-11T12:30';$('proof').value=r.result.title==='完工状态冲突'?preset:'网点核实截至预约结束未进行线下派工。';}
 if(act==='add'){const source=$('source').value.trim(),time=$('when').value,detail=$('proof').value.trim();if(!source||!time||!detail)throw Error('请填写来源、核实时间和记录原文');if(!batch.includes(r)){batch=[r];batchMode=false;batchId=r.batchId;}
 r.extra.push({source,time,detail});await process([r],false);}
 if(act==='log'){const text=$('note').value.trim();if(!text)throw Error('请填写已采取的动作');r.logs.push({time:now(),text:$('outcome').value+' · '+text});detail(r);$('note').closest('details').open=true;}
 if(act==='confirm'){
 const final=$('decision').value,reason=$('reason').value.trim(),selected=[...app.querySelectorAll('[name=ref]:checked')].map(x=>x.value);
 const title=en?'Cannot archive yet':'暂时无法归档';
 if(r.returned)return notice(title,en?'Add evidence and run the analysis again before archiving.':'本单已退回补证，请补充记录并重新分析后再归档。',en?'Add evidence':'去补证','source');
 if(final==='暂无法归因')return notice(title,tr('请先补证重新分析，或选择有依据的明确归因'),en?'Add evidence':'去补证','source');
 if(!reason)return notice(title,en?'Explain the review decision before archiving.':'尚未填写复核理由，请说明归因依据和二级原因。',en?'Add reason':'去填写','reason');
 if(!selected.length)return notice(title,en?'Select at least one supporting record.':'还没有关联证据，请至少选择一条支持结论的记录。',en?'Select evidence':'去关联','review-refs');
 const result=r.error?{...r.result,manual:true,cause:'暂无法归因',reason:'未生成分析报告。',blocker:'待核查',action:'按人工复核记录跟进。',check:'核对关联证据。',refs:selected}:r.result;
 const saved={...r,result,error:'',closed:true,confirmed:now(),date:day(),final,reason,selected};
 const all=records();if(all.some(x=>x.key===r.key))return go('archive/'+r.key);localStorage.setItem('ops-history-v1',JSON.stringify([saved,...all]));
 Object.assign(r,saved);go('archive/'+r.key);
 }
 if(batch.includes(r))sessionStorage.setItem('ops-active',JSON.stringify({batch,batchMode}));
 }catch(err){notice(en?'Action unsuccessful':'操作未完成',tr(err.message),en?'Close':'知道了');}
};
render();
