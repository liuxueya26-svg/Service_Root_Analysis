import {copyReport,isTechnical} from './cards.mjs';
import {materialGroups,identify,preview,collect,report,preset,mainId,service,kind,resolve} from './model.mjs';
import {categories,catalog} from './catalog.mjs';
import {workbook,csv} from './xlsx.mjs';
const app=document.querySelector('#app'),drawer=document.querySelector('#drawer');
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const btn=(name,text,primary=false)=>'<button data-act="'+name+'" class="'+(primary?'primary':'')+'">'+text+'</button>';
const now=()=>new Date().toLocaleString('zh-CN',{hour12:false});
const day=()=>new Date().toLocaleDateString('sv-SE');
const operator='运营 · 陈宁';
const records=()=>JSON.parse(localStorage.getItem('ops-history-v1')||'[]');
let batch=[],upload=null,active=null,running=false,batchMode=false,batchId='',fileVersion=0;
function go(route){if(location.hash==='#'+route)render();else location.hash=route;}
function home(){
 missing=false;upload=null;
 fileVersion++;
 app.innerHTML=`<h1>异常分析与归因</h1><p class="muted">从单据还原履约过程，核对证据并生成处理建议。</p>
 <label class="mode">分析方式 <select id="mode"><option value="ai">AI 分析 · 模拟材料</option><option value="demo">模拟演示 · 不调用模型</option></select></label>
 <div class="grid"><section><div class="tabs">${btn('single','单笔分析',true)}${btn('multi','批量盘点')}</div>
 <div id="single"><label>单号<input id="sid" placeholder="请输入服务单号、售后工单号或异常单号" autocomplete="off"></label>
 <div id="hint"></div><div id="choice"></div>
 <label>反馈描述 <small>选填</small><textarea id="feedback" maxlength="1000" placeholder="可粘贴客户原话，或补充需要核查的问题"></textarea></label>
 <div class="end">${btn('run','开始分析　→',true)}</div></div>
 <div id="multi" hidden><h2>导入异常单据</h2><p>必填单号，可补充单据类型和反馈描述。最多 100 行，5 MB 以内。</p>
 <a href="sample.xlsx" download>下载 Excel 模板</a>　<a href="sample.csv" download>下载 CSV 模板</a>
 <label>选择 Excel / CSV 文件<input id="file" type="file" accept=".xlsx,.csv"></label></div></section>
 <section class="cases"><h2>演示案例</h2><p class="muted">选择案例，自动填入单据信息</p>
 ${[['main','上门超时','网点漏派 · 证据齐全'],['missing','未上门原因待核','缺少答复和派工流水'],['conflict','完工状态冲突','系统完工 · 客户反馈未安装'],['technical','系统技术原因','S007 · 派工消息投递失败 · 模拟演示'],['many','一单多项服务','选择本次核查的履约记录']].map(([key,title,desc],i)=>btn(key,'<i>'+['◷','⌕','⇄','⚙','▤'][i]+'</i><span>'+title+'<small>'+desc+'</small></span>›')).join('')}</section></div>
 <div id="preview"></div>`;
 hint();
}
function hint(){
 const id=$('sid').value.trim().toUpperCase(),state=identify(id);
 const multiple=state==='请选择关联服务';
 $('choice').innerHTML=multiple?'<select id="target"><option value="">请选择商品 / 服务项目 / 履约次数</option><option value="DEMO-SVC-001">洗衣机 · 安装 · 第 1 次</option><option value="S002">电视 · 安装 · 第 1 次</option></select>':'';
 $('hint').textContent=!id?'请上传异常单据，或输入单号后开始分析':state==='有效'?kind(id)+' → '+resolve(id)+' · '+service(resolve(id))+(missing?' · 缺证模式':''):state==='商品订单号'?'请改用关联服务单号':state;
 app.querySelector('[data-act=run]').disabled=state!=='有效';
}
let matrix,missing=false;
function showPreview(){
 upload=preview(matrix);
 const duplicates=upload.rows.filter(x=>x.status==='重复').length;
 const errors=upload.rows.length-upload.orders.length-duplicates;
 $('preview').innerHTML=`<section><h2>可分析 ${upload.orders.length} 单 · 复用查询 ${duplicates} 行 · 识别失败 ${errors} 行</h2>
 <table><tr><th>原行号</th><th>单号</th><th>类型</th><th>反馈描述</th><th>状态</th></tr>${upload.rows.map(x=>'<tr><td>'+x.row+'</td>'+['id','type','feedback'].map(k=>'<td><input aria-label="'+k+'" data-row="'+x.row+'" data-field="'+k+'" value="'+esc(x[k])+'"></td>').join('')+'<td>'+esc(x.status)+'</td></tr>').join('')}</table>
 ${btn('batchrun','分析 '+upload.orders.length+' 单',true)}</section>`;
 app.querySelector('[data-act=batchrun]').disabled=!upload.orders.length;
}
async function loadFile(file){
 const token=++fileVersion;
 upload=null;
 $('preview').textContent=file?'正在读取…':'';
 if(!file)return;
 try{
  if(file.size>5*1024*1024)throw Error('文件超过 5 MB');
  const rows=/\.csv$/i.test(file.name)?csv(await file.text()):await workbook(file);
  if(token!==fileVersion||!$('preview'))return;
  matrix=rows;
  showPreview();
 }catch(e){if(token===fileVersion&&$('preview'))$('preview').textContent=e.message;}
}
function make(order){return {...order,demo:$('mode').value==='demo',key:crypto.randomUUID(),batchId,extra:[],logs:[],result:null,error:'',closed:false};}
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function process(list,batching){
 if(running)return;running=true;
 try{
 for(const [i,r] of list.entries()){
  const steps=['查询基本信息','关联履约记录','整理证据','生成归因'];
  for(const [j,step] of steps.entries()){
   app.innerHTML='<h1>分析中</h1><section aria-live="polite"><h2>'+ (batching?'正在生成第 '+(i+1)+' 个 · 共 '+list.length+' 个 · '+esc(r.id):step)+'</h2><progress max="'+(list.length*4)+'" value="'+(i*4+j)+'"></progress></section>';
   if(!batching){
    const snapshot=collect(r.id,r.feedback,r.extra,r.missing);
    app.querySelector('section').insertAdjacentHTML('beforeend','<h3>'+service(r.id)+' · '+r.id+'</h3>'+['服务商工作台','预约系统',...(r.id===mainId?['联络中心','售后系统','调度系统']:r.id==='S007'?['调度系统','消息平台','工程师端']:[])].map((source,index)=>{
     const items=snapshot.events.filter(e=>e.source===source);
     const state=index>j+1?'查询中':items.length?'已返回':'查询失败';
     return '<p>'+source+' · '+state+' '+(index<=j+1?items.map(e=>esc(e.node)).join('、'):'')+'</p>';
    }).join(''));
   }
   await sleep(batching?90:460);
  }
  if(r.result&&!r.error)(r.versions??=[]).push(r.result);
  const {id,feedback,extra,missing}=r;
  if(r.demo){
   r.result=report(id,feedback,extra,missing);
   r.error='';
   r.returned=false;
   continue;
  }
  r.result={...collect(id,feedback,extra,missing),refs:[],blocker:'生成失败'};
  r.error='';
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
   if(!response.ok){
    r.error=legacyError(result)||result?.message||'工作台接口请求失败（HTTP '+response.status+'），请检查服务是否正常运行。';
   }else if(result?.generated&&result.id===id){
    r.result=result;
    r.returned=false;
   }else{
    r.error='工作台返回的报告不完整或单号不匹配，请重新分析。';
   }
  } catch(error){
   r.error=error.name==='TimeoutError'||error.name==='AbortError'
    ?'工作台请求超时，35 秒内未收到完整结果，请重试。'
    :'无法连接工作台服务，请检查网络和本地服务是否已启动。';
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
 const summary=Object.entries(dist).map(([title,count])=>esc(title)+' '+count+' 单').join('　');
 app.innerHTML='<h1>批量盘点结果</h1><p>'+summary+'</p>'+batch.map(row=>reportCard(row,true)).join('');
}

function reportCard(row,inBatch=false){
 const result=row.result;
 const main=row.id===mainId;
 const link=inBatch?'<a href="#detail/'+esc(row.key)+'">查看详情 →</a>':'';
 const heading=esc(service(row.id)+' · '+row.id);
 if(row.error){
  const retry=inBatch||row.error==='今天的体验次数用完了'?'':btn('retry','重新分析',true);
  const reason=row.error==='生成有点慢，可以再试一次'
   ?'上次请求未记录具体原因，请重新分析以获取最新结果。':row.error;
  return `<section  ${inBatch?'':'id="report"'} class="report-card"><b>${heading}</b>
   <p role="alert"><strong>未生成原因</strong>　${esc(reason)}</p>
   <p class="muted">已保留本单证据，可继续补证和人工复核。</p>${retry}${inBatch?link:btn('demo','查看模拟报告')+btn('timeline','查看时间线')+btn('review','人工复核')}</section>`;
 }
 const status=row.closed?'已复核':row.returned?'待补证':result.cause==='暂无法归因'?'待核查':'待复核';
 const label=result.generated?'AI 建议':'模拟建议';
 const warning=isTechnical(row)?'<p class="technical">系统技术原因 · 请核对接口或事件日志，再交由技术同学排查。</p>':'';
 const controls=inBatch?link:btn('timeline','查看时间线')+(row.closed?'':btn('review','运营复核',true));
 return `<section ${inBatch?'':'id="report"'} class="callout report-card">
  <div class="report-head"><b>${heading}</b>
   <button data-act="copy" data-key="${esc(row.key)}" aria-live="polite">复制</button>
  </div>
  <small>${result.manual?'人工复核报告':result.generated?'AI 分析报告 · 模拟材料':'模拟分析报告'} · ${main?'截至 16:05 · 1 张服务单 · 1 张售后工单 · ':''}${status}</small>
  <h2>${esc(result.title)}　${row.closed?'人工结论 · '+esc(row.final):esc(result.cause)}</h2>
  ${warning}
  ${row.closed?'<p>复核理由　'+esc(row.reason)+'</p>'+(result.manual?'':'<b>'+label+'　'+esc(result.cause)+'</b>'):''}
  ${main&&!inBatch?'<p>客户要求核实原因并告知到达时间。预约 14:00–15:00，15:35 客户反馈仍无人上门，实际到场时间未知。</p>':''}
  <p>${esc(result.reason)}</p>
  <div class="actions"><b>当前阻塞</b>　${esc(result.blocker)}<p><b>建议动作</b>　${esc(result.action)}</p><b>待核查</b>　${esc(result.check)}</div>
  ${controls}${row.demo&&!inBatch&&!row.closed?btn('retry','切换为 AI 分析'):''}
 </section>`;
}
const options=[...categories,'暂无法归因'];
function eventTime(event){
 if(event.time==='本次录入')return '9999';
 return event.time.includes('T')?event.time:'2026-12-11T'+event.time;
}
function detail(r){
 active=r;
 const s=r.result,main=r.id===mainId;
 const cause=({'网点原因':categories[1],'工程师原因':categories[0],'系统原因':categories[3]})[s.cause]||s.cause||'暂无法归因';
 const absent=Array.isArray(r.missing)?r.missing:r.missing?['E07','E08']:[];
 const version=(r.versions?.length||0)+1;
 const reference=e=>btn('ref-'+s.events.indexOf(e),esc(e.ref.split('/').pop()+' '+e.node));
 const timeline=s.events.map((e,i)=>({e,i})).filter(({e})=>e.source!=='演示规则库')
 .sort((a,b)=>eventTime(a.e).localeCompare(eventTime(b.e))).map(({e,i})=>`
 <div class="event" id="event-${i}"><time>${esc(e.time)}</time><div><b>${esc(e.node)}</b>
 <p>${esc(e.detail)}</p>${e.clip?'<small>录音摘录 '+e.clip+'</small> ':''}${reference(e)}
 ${!r.error&&(s.refs.includes(e.ref)||(!s.generated&&e.ref.endsWith('/E06')))?btn('backreport','查看归因 ↗'):''}</div></div>`).join('');
 const sources=materialGroups(s.events).map(group=>`
  <details class="material">
   <summary>
    <b>${esc(group.source)} <small>${group.items.length} 条</small></b>
    <span>${esc(group.highlight)}</span>
    <span class="toggle"><span>展开</span><span>收起</span></span>
   </summary>
   ${group.items.map(event=>`
    <article>
     ${reference(event)} <small>${esc(event.time)}${event.clip?' · 录音 '+esc(event.clip):''}</small>
     <p>${esc(event.detail)}</p>
    </article>`).join('')}
  </details>`).join('');
 const past=(r.versions||[]).map((v,i)=>`<details><summary>V${i+1} · ${esc(v.cause)}</summary><p>${esc(v.reason)}</p>${v.events.map(e=>'<p>'+esc(e.ref+' · '+e.detail)+'</p>').join('')}</details>`).join('');
 app.innerHTML=`<a href="${batchMode&&batch.some(x=>x.key===r.key)?'#batch':'#home'}">← 返回${batchMode&&batch.some(x=>x.key===r.key)?'批量结果':'工作台'}</a>
 <h1>${service(r.id)}　<small>${esc(r.id)} · ${r.closed?'已确认 · 只读历史':'本次盘点'} · V${version}</small></h1>
 <p class="muted">商品订单 ${main||r.id==='S002'?'O001':'O'+r.id.slice(1)}　/　城东服务中心　/　上门安装　/　${s.title==='完工状态冲突'?'系统已完工':'待上门'}　·　快照更新于 ${main?'2026-12-11 16:05':'11:30'}</p>
 ${reportCard(r)}
 <details open id="materials"><summary>关联材料 · ${s.events.length} 条</summary>
 <button data-act="expand" aria-expanded="false">全部展开</button>${sources}
 ${main?'<p>现场照片 · 未查到　　通话原音 · 无权限，仅展示模拟摘录</p><p>待确认关联 · 同订单电视安装 S002，已排除</p>':''}
 ${absent.map(code=>'<p>'+(code==='E07'?'正式答复 · 未查到':'派工流水 · 查询失败')+(r.closed?'':btn('fetch-'+code,'重查 '+code))+'</p>').join('')}
 ${absent.length===2&&!r.closed?btn('restore','补查答复与派工流水'):''}</details>
 <details id="line" open><summary>履约时间线</summary>${timeline}</details>
 ${past}
 <details id="supp"><summary>待核查事项与补充证据</summary><p>${esc(s.check)}</p>
 ${r.closed?'':`<label>来源<input id="source" maxlength="80"></label><label>核实时间<input type="datetime-local" id="when"></label><label>记录原文<textarea id="proof" maxlength="1000"></textarea></label>${btn('preset',r.id==='S007'?'带入模拟技术记录':'带入模拟回访记录')}${btn('add','补证并重新分析',true)}`}</details>
 <details id="logs"><summary>处理动作与结果登记 · ${r.logs.length} 条</summary>
 ${r.logs.map(x=>'<p>'+esc(x.time+'　'+operator+'　'+x.text)+'</p>').join('')}
 ${r.closed?'':'<select id="outcome"><option>跟进进展</option><option>网点补派已接收</option><option>客户已获知安排</option><option>服务已恢复</option><option>客户问题已解决</option><option>工单已关闭</option></select><label>处理人、动作及凭证编号<textarea id="note" maxlength="1000"></textarea></label>'+btn('log','记录结果')}</details>
 ${r.closed?`<section><h2>复核记录</h2><p>${esc(r.confirmed+'　'+operator+'　'+r.final+'　'+r.reason)}</p>${s.events.filter(e=>r.selected.includes(e.ref)).map(reference).join('')}</section>`:`
 <section id="review"><h2>运营复核</h2><label>归因类别<select id="decision">${options.map(o=>'<option '+(o===cause?'selected':'')+'>'+o+'</option>').join('')}</select></label>
 <label>复核理由与二级原因<textarea id="reason" maxlength="1000"></textarea></label>
 <details><summary>关联证据 · V${version}</summary>${s.events.map(e=>'<label><input type="checkbox" name="ref" '+(s.refs.includes(e.ref)?'checked':'')+' value="'+esc(e.ref)+'"> '+esc(e.ref+' · '+e.node)+'</label>').join('')}</details>
 <p class="muted">确认后归入只读历史。源单状态、服务恢复和工单关闭分别记录。</p>
 ${btn('return','退回补证')}${btn('confirm','确认并归档',true)}</section>`}
 `;
}
function historyPage(){
 app.innerHTML='<h1>历史记录</h1><section><label>确认日期<input type="date" id="date"></label><label>服务单号<input id="search" placeholder="搜索历次盘点"></label><div id="matches"></div></section>';filter();
}
function filter(){
 const rows=records().filter(r=>(!$('date').value||r.date===$('date').value)&&r.id.includes($('search').value.trim().toUpperCase()));
 $('matches').innerHTML=rows.length?rows.map(r=>'<p><a href="#archive/'+esc(r.key)+'">'+esc(r.id)+'</a>　'+esc(r.final)+'　'+esc(r.confirmed)+'　'+operator+'　批次 '+esc(r.batchId.slice(0,8))+'</p>').join(''):'暂无符合条件的记录';
}
function render(){
 if(running)return;
 const [route,key]=location.hash.slice(1).split('/');
 window.scrollTo(0,0);
 document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('active',a.hash==='#'+(route==='archive'?'history':['history','catalog'].includes(route)?route:'home')));
 if(route==='catalog'){app.innerHTML=catalog();return;}
 if(route==='history')return historyPage();
 if(route==='batch'&&batch.length)return listView();
 if(['archive','detail'].includes(route)){
 const r=records().find(x=>x.key===key)||(route==='detail'&&batch.find(x=>x.key===key));if(r)return detail(r);
 }
 home();
}
const cached=JSON.parse(sessionStorage.getItem('ops-active')||'null');
if(cached){batch=cached.batch;batchMode=cached.batchMode;}
window.addEventListener('hashchange',render);
app.oninput=e=>{if(e.target.id==='sid'){missing=false;hint();}if(['date','search'].includes(e.target.id))filter();};
app.onchange=e=>{const input=e.target;
 if(input.id==='target')app.querySelector('[data-act=run]').disabled=!input.value;
 if(input.dataset.row){
  const names={id:['单号','服务单号'],feedback:['反馈描述','客户反馈'],type:['单据类型']}[input.dataset.field];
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
 toggle.textContent=expanded?'全部收起':'全部展开';
 toggle.setAttribute('aria-expanded',String(expanded));
},true);
app.onclick=async e=>{
 const act=e.target.closest('button')?.dataset.act;if(!act||running)return;
 try{
 if(act==='copy'){
  const button=e.target.closest('button');
  const row=location.hash==='#batch'?batch.find(item=>item.key===button.dataset.key):active;
  if(row&&!row.error)await copyReport(button,row);
  return;
 }
 if(['single','multi'].includes(act)){
  for(const key of ['single','multi']){
   $(key).hidden=key!==act;
   app.querySelector('[data-act='+key+']').classList.toggle('primary',key===act);
  }
  $('preview').hidden=act==='single';
  return;
 }
 if(['main','missing','conflict','technical','many'].includes(act)){
  app.querySelector('[data-act=single]').click();
  missing=act==='missing';
  if(act==='technical'){
   $('mode').value='demo';
   $('sid').value='S007';
   $('feedback').value='超过预约时间还没人上门，师傅收到安装单了吗？';
   hint();
   return;
  }
  $('sid').value=act==='many'?'DEMO-EX-002':act==='conflict'?'S002':mainId;
  $('feedback').value=act==='many'?'':act==='conflict'?'系统显示完工，但还没安装':'超过预约时间，仍未上门';
  hint();return;
 }
 if(['run','batchrun'].includes(act)){batchMode=act==='batchrun';batchId=crypto.randomUUID();batch=(batchMode?upload.orders:[{id:$('target')?.value||resolve($('sid').value.trim().toUpperCase()),missing,feedback:$('feedback').value.trim()}]).map(make);return await process(batch,batchMode);}
 const r=active;
 if(act==='expand'){
  const expand=e.target.getAttribute('aria-expanded')!=='true';
  for(const group of app.querySelectorAll('.material'))group.open=expand;
  return;
 }
 if(['timeline','review','backreport'].includes(act)){
  const target=$({timeline:'line',review:'review',backreport:'report'}[act]);
  target.open=true;target.scrollIntoView();return;
 }
 if(act.startsWith('ref-')){const x=r.result.events[Number(act.slice(4))];drawer.innerHTML='<h2>来源证据</h2><p>服务单 '+esc(r.id)+'</p><p>'+esc(x.source+' · '+x.ref)+'</p><p>记录时间 '+esc(x.time)+'</p><p>业务快照查询时间 '+(r.id===mainId?'16:05':'11:30')+'（模拟）</p>'+(x.clip?'<p>录音 '+x.clip+' · 原音无权限</p>':'')+'<section>'+esc(x.detail)+'</section><button autofocus>关闭</button><button id="locate">定位时间线</button>';drawer.querySelector('button').onclick=()=>drawer.close();$('locate').onclick=()=>{
  drawer.close();
  const event=$('event-'+act.slice(4));
  if(event){$('line').open=true;event.scrollIntoView({block:'center'});event.classList.add('marked');}
 };
 $('locate').hidden=!$('event-'+act.slice(4));
 drawer.showModal();return;}
 if(r.closed)return;
 if(act.startsWith('fetch-')){
  r.missing=(Array.isArray(r.missing)?r.missing:['E07','E08']).filter(code=>code!==act.slice(6));
  return await process([r],false);
 }
 if(act==='restore'){r.missing=false;return await process([r],false);}
 if(act==='return'){
  const reason=$('reason').value.trim();
  if(!reason)throw Error('请填写补证理由');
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
  r.demo=false;
  return await process([r],false);
 }
 if(act==='preset'&&r.id==='S007'){
  $('source').value='技术值班记录';
  $('when').value='2026-12-11T11:30';
  $('proof').value='核实 MSG007 三次重试均返回 503，D007 尚未补发。';
  return;
 }
 if(act==='preset'){$('source').value='网点回访';$('when').value=r.id===mainId?'2026-12-11T16:05':'2026-12-11T12:30';$('proof').value=r.result.title==='完工状态冲突'?preset:'网点核实截至预约结束未进行线下派工。';}
 if(act==='add'){const source=$('source').value.trim(),time=$('when').value,detail=$('proof').value.trim();if(!source||!time||!detail)throw Error('请填写来源、核实时间和记录原文');r.extra.push({source,time,detail});await process([r],false);}
 if(act==='log'){const text=$('note').value.trim();if(!text)throw Error('请填写已采取的动作');r.logs.push({time:now(),text:$('outcome').value+' · '+text});detail(r);$('note').closest('details').open=true;}
 if(act==='confirm'){
 const final=$('decision').value,reason=$('reason').value.trim(),selected=[...app.querySelectorAll('[name=ref]:checked')].map(x=>x.value);
 if(final==='暂无法归因'||r.returned)throw Error('请先补证重新分析，或选择有依据的明确归因');
 if(!reason||!selected.length)throw Error('请填写复核理由并关联至少一条证据');
 const result=r.error?{...r.result,manual:true,cause:'暂无法归因',reason:'AI 未生成报告。',blocker:'待核查',action:'按人工复核记录跟进。',check:'核对关联证据。',refs:selected}:r.result;
 const saved={...r,result,error:'',closed:true,confirmed:now(),date:day(),final,reason,selected};
 const all=records();if(all.some(x=>x.key===r.key))return go('archive/'+r.key);localStorage.setItem('ops-history-v1',JSON.stringify([saved,...all]));
 Object.assign(r,saved);go('archive/'+r.key);
 }
 if(batch.includes(r))sessionStorage.setItem('ops-active',JSON.stringify({batch,batchMode}));
 }catch(err){alert(err.message);}
};
render();
