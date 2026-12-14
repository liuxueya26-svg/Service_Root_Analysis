import test from 'node:test';
import assert from 'node:assert/strict';
import {report,collect,identify} from '../../public/ops/model.mjs';
import {homePanel} from '../../public/ops/home.mjs';
import {messages} from '../../public/ops/messages.mjs';
import {serve} from '../../server/ops.mjs';
test('四条复杂履约案例可直达，证据与完工照片可追溯',async()=>{
 const html=homePanel(messages.zh);
 for(const [id,cause] of Object.entries({S008:'工程师履约原因',S009:'业务规则/配置原因',S010:'商家/商品/配件原因',S011:'暂无法归因'})){
  assert.ok(html.includes('#case/'+id));
  assert.equal(identify(id),'有效');
  const r=report(id);
  assert.equal(r.cause,cause);
  assert.deepEqual(collect(id).events,r.events);
  assert.equal(collect(id).cause,undefined);
  assert.equal(r.events.filter(e=>e.photo).length,1);
  for(const source of ['客户举证','客服事件','网点工单','在线客服'])assert.ok(r.events.some(e=>e.source===source));
  assert.ok(r.events.some(e=>e.node.includes('AI 外呼')));
  assert.ok(r.events.every((e,i)=>!i||e.time>r.events[i-1].time));
  assert.ok(r.refs.length>=2&&r.refs.every(ref=>r.events.some(e=>e.ref===ref)));
 }
 assert.equal((await serve(new Request('http://localhost/visits.png'))).status,200);
});

test('归因区按实际引用展示证据，点击可查看记录并定位时间线',async()=>{
 const app={addEventListener(){}};
 let opened=false,located='';
 const fields={line:{},locate:{},drawer:{querySelector:()=>({}),showModal(){opened=true},close(){opened=false}}};
 global.document={querySelector:s=>s==='#drawer'?fields.drawer:app,querySelectorAll:()=>[],getElementById:id=>fields[id]};
 global.window={addEventListener(){},scrollTo(){}};
 global.localStorage=global.sessionStorage={getItem:()=>null};
 for(const [id,count] of [['S008',3],['S009',5],['S010',3],['S011',4]]){
  global.location={hash:'#case/'+id};
  await import('../../public/ops/app.mjs?proof='+id);
  const panel=app.innerHTML.split('id="line"')[0];
  assert.equal((panel.match(/class="proof-row"/g)||[]).length,count);
  if(id!=='S008')continue;
  assert.match(panel,/无法证明.*排水测试/);
  for(const [index,name] of [[3,'原完工照'],[5,'客户漏水视频'],[8,'现场复勘记录']]){
   const key='event-'+index;
   fields[key]={scrollIntoView(){located=key},classList:{add(){}},focus(){}};
   const button=panel.split('data-act="ref-'+index+'"')[1].split('</button>')[0];
   assert.ok(button.includes(name));
   await app.onclick({target:{closest:()=>({dataset:{act:'ref-'+index}})}});
   assert.ok(opened&&fields.drawer.innerHTML.includes('S008/J'+(index+1))&&fields.drawer.innerHTML.includes(name));
   fields.locate.onclick();
   assert.equal(located,key);
   assert.equal(opened,false);
  }
 }
});

test('所有可查询服务单及关联入口共用证据行，批量操作按单号隔离，缺证不引用',async()=>{
 const {services,mainId,resolve}=await import('../../public/ops/model.mjs');
 const ids=services.map((_,i)=>'S'+String(i+1).padStart(3,'0')).concat(mainId,'DEMO-WO-001','DEMO-EX-001');
 const batch=ids.map((raw,i)=>({id:resolve(raw),key:'item'+i,logs:[],result:report(resolve(raw),'',[],raw==='DEMO-EX-001')}));
 const app={addEventListener(){}},fields={drawer:{querySelector:()=>({}),showModal(){}},locate:{}};
 global.document={querySelector:s=>s==='#drawer'?fields.drawer:app,querySelectorAll:()=>[],getElementById:id=>fields[id]};
 global.window={addEventListener(){},scrollTo(){}};
 global.localStorage={getItem:()=>null};
 global.sessionStorage={getItem:()=>JSON.stringify({batch,batchMode:true})};
 for(const row of batch){
  global.location={hash:'#detail/'+row.key};
  await import('../../public/ops/app.mjs?all='+row.key);
  assert.equal((app.innerHTML.match(/class="proof-row"/g)||[]).length,row.result.refs.length,row.id);
  assert.doesNotMatch(app.innerHTML,/class="citations"/);
  const reportHtml=app.innerHTML.split('id="line"')[0];
  assert.ok(reportHtml.includes('引用证据'));
  for(const e of row.result.events.filter(e=>row.result.refs.includes(e.ref))){
   assert.ok(reportHtml.includes(e.source+' · '+e.ref),e.ref);
  }
 }
 global.location={hash:'#batch'};
 await import('../../public/ops/app.mjs?all=batch');
 assert.equal((app.innerHTML.match(/class="proof-row"/g)||[]).length,batch.reduce((n,r)=>n+r.result.refs.length,0));
 await app.onclick({target:{closest:()=>({dataset:{act:'ref-4',key:'item1'}})}});
 assert.ok(fields.drawer.innerHTML.includes('S002/5'));
});
