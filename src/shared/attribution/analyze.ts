export function parseOrders(text: string): string[] {
  const rows = text.trim().split(/\r?\n/).filter(line => line.trim()).map(line => {
    const cells = line.match(/(?:"(?:[^"]|"")*"|[^,"\t]*)(?:[,\t]|$)/g) || [];
    return cells.slice(0,-1).map(cell => cell.replace(/[,\t]$/, '').trim().replace(/^"|"$/g,''));
  });
  if (!rows.length) throw Error('请上传异常单据或输入单号');
  const col = rows[0].findIndex(v => ['单号','服务单号','单据编号','订单号','异常单号'].includes(v));
  if (col < 0 && rows.some(row => row.length !== 1)) throw Error('多列表格请提供“单号”列');
  const ids = (col < 0 ? rows : rows.slice(1)).map(row => row[Math.max(col,0)]);
  if (!ids.length || ids.some(id => !id || !/^[A-Za-z0-9_-]{1,80}$/.test(id))) throw Error('请检查单号，支持字母、数字、下划线和短横线');
  return [...new Set(ids)];
}

const examples = [
  ['空调安装','工程师原因','上门签到','工程师端','工程师确认因上一单延误，未按预约上门。','联系工程师核实到达时间，与客户重新确认。'],
  ['洗衣机维修','系统原因','派单同步','调度日志','派单消息投递失败，重试耗尽，网点未收到任务。','由技术运营核对投递日志，确认未重复派单后补发。'],
  ['电视安装','客服原因','改约登记','客服工单','客户已确认新时段，客服复核记录确认漏提交改约。','联系客户复核时段，补录预约并通知网点。'],
  ['热水器维修','网点原因','网点分派','网点工单','网点确认已接单，因排班遗漏未分配工程师。','请网点补派工程师，回填接单时间。'],
];
export function analyze(id: string) {
  const index = examples.findIndex((_, i) => id === 'DEMO-00' + (i + 1));
  const item = examples[index];
  const events = item ? [
    { time:'09:00', node:'服务单创建', source:'订单系统', ref:id+'/01', detail:'服务请求已登记。', abnormal:false },
    { time:'09:15', node:'网点受理', source:'履约系统', ref:id+'/02', detail:index === 1 ? '已发起派单，等待接收。' : '网点已确认服务请求。', abnormal:false },
    { time:'11:30', node:item[2], source:item[3], ref:id+'/03', detail:item[4], abnormal:true },
  ] : [];
  return {id, service:item?.[0] ?? '暂无资料', cause:item?.[1] ?? '待核实', events,
    reason:item?.[4] ?? '暂无关联业务记录，证据不足。', action:item?.[5] ?? '核对单号，并补充订单、履约或工单记录后复核。'};
}
