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
