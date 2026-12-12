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
