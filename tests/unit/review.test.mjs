import test from 'node:test';
import assert from 'node:assert/strict';
import {preview,report,identify} from '../../public/ops/model.mjs';
const id='DEMO-SVC-001';
test('售后单反查、合并反馈、隔离无权行',()=>{
 const result=preview([['单号','反馈描述'],['DEMO-WO-001','何时到'],[id,'未到'],['S403']]);
 assert.equal(result.orders.length,1);
 assert.match(result.orders[0].feedback,/何时到[\s\S]*未到/);
 assert.equal(identify('S403'),'无查询权限');
});
test('漏派需双证据，呼入两次，回拨承诺与实际履约分开',()=>{
 const full=report(id);
 assert.equal(full.events.filter(e=>e.node.includes('呼入')).length,2);
 assert.match(full.action,/16:22/);
 assert.match(full.reason,/漏派/);
 assert.equal(report(id,'',[],true).cause,'暂无法归因');
});
import {csv} from '../../public/ops/xlsx.mjs';
import {catalog} from '../../public/ops/catalog.mjs';
test('逐项补查时单份证据不直接定责',()=>{
 const partial=report(id,'',[],['E07']);
 assert.ok(partial.events.some(e=>e.ref.endsWith('/E08')));
 assert.equal(partial.cause,'暂无法归因');
 assert.doesNotMatch(partial.action,/网点补派/);
});
test('CSV 引号和场景清单',()=>{
 assert.deepEqual(csv('单号,反馈描述\r\nS001,"时间,地点"')[1],['S001','时间,地点']);
 assert.equal(catalog().match(/<tr><td>/g).length,42);
});

test('关联材料按来源聚合，重点保留通话承诺和派工结果，缺证不补造',async()=>{
 const {materialGroups}=await import('../../public/ops/model.mjs');
 const groups=materialGroups(report(id).events);
 const calls=groups.find(g=>g.source==='联络中心');
 assert.equal(calls.items.length,3);
 assert.match(calls.highlight,/16:22/);
 assert.match(groups.find(g=>g.source==='调度系统').highlight,/0 人/);
 assert.ok(!materialGroups(report(id,'',[],true).events).some(g=>g.highlight.includes('漏派')));
});

test('卡片只按 AI 分类提示，复制单张结果并区分人工改判',async()=>{
 const {copyText,isTechnical}=await import('../../public/ops/cards.mjs');
 const row={id:'S001',result:{...report('S001'),cause:'系统技术原因'},closed:true,final:'网点/服务商组织原因',reason:'已核实漏派'};
 assert.ok(isTechnical(row));
 assert.match(copyText(row),/S001[\s\S]*网点[\s\S]*已核实漏派[\s\S]*系统技术原因/);
 row.result.cause='暂无法归因';
 row.result.reason='系统技术原因待排除';
 assert.equal(isTechnical(row),false);
});
