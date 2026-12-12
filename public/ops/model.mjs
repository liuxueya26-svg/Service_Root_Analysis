import {journeys,journeyReport} from './journeys.mjs';
export const preset='网点核实工程师误点完工，现场尚未安装。';
export const services=['空调安装','电视安装','洗衣机安装','热水器安装','冰箱安装','净水器安装','洗碗机安装',...Object.values(journeys).map(j=>j.name)];
export const mainId='DEMO-SVC-001';
export function resolve(id){
 return ['DEMO-WO-001','DEMO-EX-001'].includes(id)?mainId:id;
}
export function kind(id){
 if(id.includes('-WO-'))return '售后工单';
 if(id.includes('-EX-'))return '异常单';
 return '服务单';
}
export function service(id){
 return id===mainId?'洗衣机安装':services[Number(id.slice(1))-1];
}
export function identify(id){
 if(resolve(id)===mainId)return '有效';
 if(id==='S403')return '无查询权限';
 if(id==='DEMO-EX-002')return '请选择关联服务';
 if(/^DEMO-(SVC|WO|EX)-\d{3}$/.test(id))return '未查到单据';
 if (/^O\d+$/i.test(id)) return '商品订单号';
 if (!/^S\d{3}$/.test(id)) return '单号格式有误';
 return services[Number(id.slice(1))-1]?'有效':'未找到服务单';
}
export function preview(matrix){
 const head=(matrix[0]||[]).map(x=>new Map([['Order ID','单号'],['Service order ID','单号'],['Type','单据类型'],['Feedback','反馈描述']]).get(x)||x), col=head.findIndex(x=>['单号','服务单号'].includes(x)), fc=head.findIndex(x=>['反馈描述','客户反馈'].includes(x));
 if(col<0)throw Error('缺少“单号”列');
 const orders=new Map(), rows=[];
 matrix.slice(1).forEach((cells,i)=>{
   if(!cells?.some(v=>String(v).trim()))return;
   if(rows.length===100)throw Error('超过 100 行，请拆分后上传');
   const raw=String(cells[col]||'').trim().toUpperCase(), id=resolve(raw), feedback=String(cells[fc]||'').trim();
   let status=feedback.length>1000?'反馈超过 1000 字':identify(raw);
   const type=String(cells[head.indexOf('单据类型')]||'').trim().replace(/号$/,'');
   if(type && type!==kind(raw) && type!==({'服务单':'Service order','售后工单':'After-sales ticket','异常单':'Exception ticket'})[kind(raw)])status='单据类型不匹配';
   if(status==='有效'){
     if(orders.has(id))status='重复';
     else orders.set(id,{id,feedback:''});
     if(feedback)orders.get(id).feedback += '第'+(i+2)+'行：'+feedback+'\n';
   }
   rows.push({row:i+2,id:raw,status,feedback,type});
 });
 return {rows,orders:[...orders.values()]};
}
export function collect(id,feedback='',extra=[],missing=false){
 return build(id,feedback,extra,missing,true);
}

// Explicit offline demo and regression fixture.
export function report(id,feedback='',extra=[],missing=false){
 return build(id,feedback,extra,missing,false);
}
function build(id,feedback,extra,missing,evidenceOnly){
 if(identify(id)!=='有效')throw Error('未找到服务单');
 if(journeys[id]){
  const result=journeyReport(id,feedback,extra,evidenceOnly);
  return evidenceOnly?result:validate(result);
 }
 if(resolve(id)===mainId)return installation(feedback,extra,missing,evidenceOnly);
 const conflict=['S002','S004','S006'].includes(id);
 const events=[];
 function add(time,node,source,detail){events.push({time,node,source,detail,ref:id+'/'+(events.length+1)});}
 add('08:30','生成服务单','订单系统','商品订单 O'+id.slice(1)+' 关联安装服务单 '+id);
 add('08:45','网点接单','服务商工作台','城东服务中心已接单。');
 add('09:00','确认预约','预约系统','预约时段 10:00 至 11:00。');
 if(id==='S007'){
   add('09:05','网点提交派工','调度系统','派工单 D007 已创建，指派陈师傅，消息编号 MSG007。');
   add('09:06','任务投递失败','消息平台','D007 · MSG007 投递失败，工程师任务接口返回 503。');
   add('09:12','自动重试耗尽','消息平台','D007 · MSG007 重试 3 次均失败，进入待补偿队列，未收到成功回执。');
   add('11:00','预约时段结束','预约系统','预约未改期，未查到上门签到。');
   add('11:10','客户呼入','联络中心','客户「说好十一点前来装洗碗机，现在还没人来，师傅收到单了吗？」');
   add('11:30','核查任务接收','工程师端','D007 查询成功，任务未入库，接收记录 0 条。');
   add('11:30','适用规则','服务规则库','安装派工 V1 · 网点提交后由调度平台投递，工程师接收任务后才承担上门职责。');
 }else if(conflict){
   add('10:50','登记完工','工程师端','工程师林师傅提交完工状态。');
   if(id==='S002'){
    const completion=events.at(-1);
    completion.photo='P-002';
    completion.detail+=' 现场照片 P-002，上传于 10:50，拍摄时间未知，原图无权限，未查到客户验收信息。';
   }
   add('11:05','客户反馈','客服工单','客户表示现场尚未安装。');
 }else{
   add('11:00','预约时段结束','预约系统','预约窗口截止。');
   add('11:30','核查派工与上门','调度系统','查询成功。线上派工记录 0 条，上门签到 0 条。');
 }
 if(id!=='S007')add('11:30','适用规则','服务规则库',conflict?'V1 · 完工记录与客户陈述矛盾时，应核对现场凭证与回访。':'V1 · 已接单且预约有效的安装服务，承接网点应在预约窗口内安排人员上门。');
 if(feedback)add('本次录入','补充反馈','本次客户反馈',feedback);
 for(const x of extra)add(x.time,'运营补证',x.source,x.detail);
 if(id==='S007'){
  const snapshot={id,events,title:'上门超时 · 派工消息未送达'};
  if(evidenceOnly)return snapshot;
  return validate({...snapshot,cause:'系统技术原因',
   refs:events.filter(event=>event.source!=='本次客户反馈'&&event.node!=='运营补证').map(event=>event.ref),
   reason:'网点已提交派工单 D007。消息 MSG007 投递失败，接口返回 503，重试 3 次仍未成功。工程师端未生成任务，暂无依据认定网点漏派或工程师爽约。',
   blocker:'派工消息停在待补偿队列，工程师尚未收到任务。',
   check:'请技术核对 MSG007 的失败日志和补偿结果，网点核实是否已有线下派工，避免重复安排。',
   action:'运营先联系网点落实人员并向客户同步新时间。技术排查接口故障，确认无重复任务后补发，核对任务入库和工程师接收回执。'});
 }
 if(evidenceOnly)return {id,events,title:conflict?'完工状态冲突':'上门超时'};
 const verified=conflict && extra.some(x=>x.detail===preset && x.source==='网点回访');
 const cause=conflict?(verified?'工程师原因':'暂无法归因'):'网点原因';
 const refs=conflict?[events[3].ref,events[4].ref,events[5].ref]:[events[1].ref,events[4].ref,events[5].ref];
 if(verified)refs.push(events.find(e=>e.detail===preset && e.source==='网点回访').ref);
 return validate({id,events,refs,cause,title:conflict?'完工状态冲突':'上门超时',
 reason:conflict?(verified?preset:'完工记录与客户反馈不一致，现有材料不足以判断责任。'):'网点已接单，预约已超时，线上未见派工记录。建议归因为网点/服务商未及时安排工程师。',
 blocker:conflict?'现场安装情况与完工状态不一致':'线上未见工程师分配记录',
 check:conflict?'核查现场安装凭证、完工操作记录及客户回访。':'核查是否存在线下派工记录及其实际安排时间。',
 action:conflict?'运营联系网点复核完工凭证，回访客户核实现场情况。':'承接网点落实工程师并确认新的上门时间，跟进运营向客户同步。'});
}
export function validate(result){
 if(!result.refs?.length || result.refs.some(ref=>!result.events.some(e=>e.ref===ref && ref.startsWith(result.id+'/'))))throw Error('证据引用无效');
 return result;
}

function installation(feedback,extra,missing,evidenceOnly){
 const id=mainId;
 const events=[];
 function add(code,time,node,source,detail,clip){
  events.push({ref:id+'/'+code,time,node,source,detail,clip});
 }
 add('E01','09:00','网点接单','服务商工作台','城东服务中心确认接收洗衣机安装单，负责安排工程师。');
 add('E02','09:00','确认预约','预约系统','双方确认 14:00–15:00 上门，未改约。实际到场时间未知。');
 add('E03','14:40','客户呼入 · 首次咨询','联络中心','客户「师傅大概几点能到？」仍在预约时段内，本次未建工单。','00:26–00:41');
 add('E04','15:35','客户呼入 · 反馈未上门','联络中心','客户「说好三点前到，现在还没人来，能帮我看看什么时候到吗？」关联 DEMO-WO-001。','00:18–00:36');
 add('E05','15:39','创建售后工单','售后系统','DEMO-WO-001 · 来源 E04 · 核实未到原因并告知到达时间。转城东服务中心，在办，暂无附件。');
 add('E06','15:52','客服回拨 · 已接通','联络中心','客服「我会在半小时内回复您。」承诺截止 16:22，尚无执行凭证。','00:48–01:02');
 const absent=Array.isArray(missing)?missing:missing?['E07','E08']:[];
 const gap=absent.map(code=>code==='E07'?'网点正式答复':'派工流水').join('和');
 missing=absent.length>0;
 if(!absent.includes('E07')){
  add('E07','16:05','网点正式答复','售后系统','DEMO-WO-001 · 已发送 · 城东服务中心「交接时漏派了，正在安排人员。」');
 }
 if(!absent.includes('E08')){
  add('E08','16:05','派工流水','调度系统','已派出 0 人，工程师接收 0 人，未查到签到记录。');
 }
 add('R01','09:00','适用规则','服务规则库','安装上门 V1 · 2026-12-01 生效。网点接单后负责派工，工程师接收后承担上门职责。按有效预约结束时间核查，宽限 0 分钟，双方改约以新时段为准。');
 if(feedback)add('F01','本次录入','补充反馈','本次客户反馈',feedback);
 extra.forEach((x,i)=>add('P'+(i+1),x.time,'运营补证',x.source,x.detail));
 if(evidenceOnly)return {id,events,title:'上门超时'};
 const refs=['E01','E02','E04','R01'];
 refs.push(...['E07','E08'].filter(code=>!absent.includes(code)));
 return validate({id,events,refs:refs.map(code=>id+'/'+code),title:'上门超时',
 cause:missing?'暂无法归因':'网点/服务商组织原因',
 reason:missing?'已收到未上门反馈，原因待核。缺少'+gap+'。':'网点已接单，交接时漏派工。派工流水显示无人接收，尚无依据认定工程师爽约。',
 blocker:missing?'派工情况待核':'网点尚未派工',
 check:missing?'向网点补查'+gap+'。':'核实是否存在线下安排及实际到场记录。',
 action:missing?'运营核对派工和接收情况，客服在 16:22 前向客户反馈核查进度并留存凭证。':'网点补派并取得工程师接收记录。客服在 16:22 前回复客户，留存新安排的通知凭证。'});
}

const highlights = {
 E01: '09:00 城东服务中心接单，负责派工',
 E02: '预约 14:00–15:00，未改约，实际到场时间未知',
 E03: '14:40 咨询到达时间',
 E04: '15:35 反馈未上门',
 E06: '客服承诺 16:22 前回复',
 E05: 'DEMO-WO-001 在办',
 E07: '16:05 网点确认交接时漏派',
 E08: '派出 0 人，接收 0 人，未查到签到',
 R01: '网点接单后负责派工，工程师接收后承担上门职责'
};

export function materialGroups(events){
 const groups=new Map();
 for(const event of events){
  if(!groups.has(event.source))groups.set(event.source,[]);
  groups.get(event.source).push(event);
 }
 return Array.from(groups,([source,items])=>{
  const facts=items.map(event=>{
   const [id,code]=event.ref.split('/');
   return (id===mainId && highlights[code]) || event.detail;
  });
  const text=facts.join(' · ');
  return {source,items,highlight:text.length>70?text.slice(0,70)+'…':text};
 });
}

export function validInput({id,feedback='',extra=[],missing=false}){
 const text=(value,size)=>typeof value==='string'&&value.trim()&&value.length<=size;
 return text(id,40)&&identify(id)==='有效'&&typeof feedback==='string'&&feedback.length<=100000
  && Array.isArray(extra)&&extra.length<=50&&extra.every(e=>e&&text(e.source,80)&&text(e.time,40)&&text(e.detail,1000))
  && (typeof missing==='boolean'||(Array.isArray(missing)&&missing.length<=2&&missing.every(k=>['E07','E08'].includes(k))));
}
