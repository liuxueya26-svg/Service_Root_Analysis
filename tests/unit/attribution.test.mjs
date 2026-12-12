import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, parseOrders } from '../../src/shared/attribution/analyze.ts';
test('空输入提示补充单号', () => assert.throws(() => parseOrders('  '), /上传.*输入单号/));
test('读取单号和表格中的单号列，保留前导零并去重', () => {
  assert.deepEqual(parseOrders('0001'), ['0001']);
  assert.deepEqual(parseOrders('备注,单号\n"加急,核查",0001\n重复,0001\n安装,0002'), ['0001','0002']);
});
test('拒绝无单号列的多列表格', () => assert.throws(() => parseOrders('备注,姓名\n安装,张三')));
test('示例结论引用时间线证据，未知单号保留待核实', () => {
  for (const [i,cause] of ['工程师原因','系统原因','客服原因','网点原因'].entries()) {
    const result = analyze('DEMO-00' + (i+1));
    assert.equal(result.cause,cause);
    assert.ok(result.events.some(e => e.abnormal && e.source && e.ref));
  }
  assert.equal(analyze('0001').cause,'待核实');
});
