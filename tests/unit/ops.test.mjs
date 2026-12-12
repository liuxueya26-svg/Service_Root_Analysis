import test from 'node:test';
import assert from 'node:assert/strict';
import {preview, report, validate} from '../../public/ops/model.mjs';
test('批量识别、去重、行限制',()=>{
 const p=preview([['服务单号'],['S001'],['S001'],['O001'],['S999']]);
 assert.deepEqual(p.rows.map(x=>x.status),['有效','重复','商品订单号','未找到服务单']);
 assert.equal(p.orders.length,1);
 assert.throws(()=>preview([['服务单号'],...Array(101).fill(['S001'])]),/100/);
});
test('建议有本单引用，冲突待核查，补证后可重析',()=>{
 assert.equal(report('S001').cause,'网点原因');
 assert.equal(report('S002').cause,'暂无法归因');
 assert.equal(report('S002','',[{source:'网点回访',time:'12:30',detail:'网点核实工程师误点完工，现场尚未安装。'}]).cause,'工程师原因');
 assert.ok(!report('S001').events.some(x=>x.source==='本次客户反馈'));
 assert.throws(()=>validate({...report('S001'),refs:['S002/1']}),/引用/);
});

test('S007 网点已派工，消息投递失败，工程师未收到任务',async()=>{
 const {collect,service}=await import('../../public/ops/model.mjs');
 const {copyText,isTechnical}=await import('../../public/ops/cards.mjs');
 const result=report('S007');
 assert.equal(service('S007'),'洗碗机安装');
 assert.equal(result.cause,'系统技术原因');
 const row={id:result.id,result};
 assert.ok(isTechnical(row));
 assert.match(copyText(row),/系统技术原因[\s\S]*投递失败/);
 const evidence=result.events.filter(e=>result.refs.includes(e.ref));
 for(const source of ['调度系统','消息平台','工程师端']){
  assert.ok(evidence.some(e=>e.source===source&&e.detail.includes('D007')));
 }
 const snapshot=collect('S007','未上门');
 assert.equal(snapshot.cause,undefined);
 assert.equal(snapshot.events.at(-1).detail,'未上门');
 assert.equal(preview([['单号'],['S007'],['S007']]).orders.length,1);
});
