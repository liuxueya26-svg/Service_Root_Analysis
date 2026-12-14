import test from 'node:test';
import assert from 'node:assert/strict';
import {serve} from '../../server/ops.mjs';

test('中英文查单首页、模拟时间线和分享信息使用同一语言',async()=>{
 const {messages}=await import('../../public/ops/messages.mjs');
 const {homePanel,example}=await import('../../public/ops/home.mjs');
 assert.deepEqual(Object.keys(messages.zh).sort(),Object.keys(messages.en).sort());
 for(const lang of ['zh','en']){
  const t=messages[lang];
  const html=homePanel(t);
  assert.ok(html.indexOf(t.hero)<html.indexOf('id="sid"'));
  assert.match(html,/id="sid"/);
  assert.match(html,/data-act="run"/);
  assert.doesNotMatch(html,/<button[^>]*disabled[^>]*data-act="run"|<button[^>]*data-act="run"[^>]*disabled/);
  assert.match(html,/id="hint" role="status"/);
  const sample=example(t,'main');
  assert.ok(sample.includes(t.demoCase)&&sample.includes(t.original));
  assert.match(sample,/15:35[\s\S]*16:05/);
  const page=await serve(new Request('http://localhost:8766/index.html?lang='+lang));
  const source=await page.text();
  assert.ok(source.includes(t.title)&&source.includes(t.description));
  const manifest=await serve(new Request('http://localhost:8766/'+lang+'.webmanifest'));
  assert.equal((await manifest.json()).name,t.brand);
  const image=await serve(new Request('http://localhost:8766/share-'+lang+'.png'));
  assert.equal(image.headers.get('content-type'),'image/png');
 }
});

test('英文表头和现场照片的证据边界',async()=>{
 const {preview,report}=await import('../../public/ops/model.mjs');
 assert.equal(preview([['Order ID','Feedback'],['S002','Check']]).orders.length,1);
 const event=report('S002').events.find(e=>e.photo);
 assert.match(event.detail,/拍摄时间未知/);
 const {example}=await import('../../public/ops/home.mjs');
 const {messages}=await import('../../public/ops/messages.mjs');
 for(const key of ['main','technical','conflict','missing']){
  assert.doesNotMatch(example(messages.en,key),/undefined/);
 }
});

test('英文模拟案例涵盖预约、派工流水和全部示例文案',async()=>{
 const {example}=await import('../../public/ops/home.mjs');
 const {messages}=await import('../../public/ops/messages.mjs');
 for(const key of ['main','technical','conflict','missing']){
  const html=example(messages.en,key);
  assert.doesNotMatch(html,/[\u4e00-\u9fff]/);
 }
 assert.match(example(messages.en,'main'),/14:00.*15:00[\s\S]*Dispatch log/);
});

test('英文上传模板可下载，CSV 保留去重与识别失败样例',async()=>{
 const {preview}=await import('../../public/ops/model.mjs');
 const {csv}=await import('../../public/ops/xlsx.mjs');
 for(const ext of ['xlsx','csv']){
  const response=await serve(new Request('http://localhost:8766/sample-en.'+ext));
  assert.equal(response.status,200);
  if(ext==='csv'){
   const rows=preview(csv(await response.text()));
   assert.equal(rows.orders.length,6);
   assert.equal(rows.rows.filter(r=>r.status==='重复').length,2);
  }
 }
});

test('首页按五个时间点串联原件、证据缺口与返回查单操作',async()=>{
 const {homePanel}=await import('../../public/ops/home.mjs');
 const {messages}=await import('../../public/ops/messages.mjs');
 const html=homePanel(messages.zh);
 assert.ok(html.includes('输入服务单号，如 S009'));
 assert.match(html,/<p>核对履约与反馈，查清异常的原委<\/p>/);
 assert.match(html,/查看示例[\s\S]*业务侧估算[\s\S]*20 分钟[\s\S]*14:40[\s\S]*15:35[\s\S]*15:52[\s\S]*16:05/);
 for(const key of ['E03','E04','E05','E06','E07','E08'])assert.ok(html.includes('data-ref="'+key+'"'));
 for(const label of ['网点接单后漏派工','回听客服承诺','客户反馈未上门，原因待核','补查网点派工记录','下一张异常单，从单号开始复盘。'])assert.ok(html.includes(label));
 assert.match(html,/data-act="focus-order"/);
});

test('照片对照与未派工主案例使用不同的模拟上门标识',async()=>{
 const {homePanel}=await import('../../public/ops/home.mjs');
 const {messages}=await import('../../public/ops/messages.mjs');
 for(const t of Object.values(messages))assert.match(homePanel(t),/VISIT-002/);
});

test('两种语言的来电卡片能直接回听第二次进线',async()=>{
 const {messages}=await import('../../public/ops/messages.mjs');
 const {homePanel}=await import('../../public/ops/home.mjs');
 for(const lang of ['zh','en']){
  const html=homePanel(messages[lang]);
  assert.ok(html.includes('id="caller"')&&html.includes('src="'+lang+'-E04.wav"'));
  assert.match(html,/data-act="play-call"/);
  for(const path of ['lounge.png',lang+'-E04.wav']){
   const response=await serve(new Request('http://localhost/'+path));
   assert.equal(response.status,200);
   assert.ok((await response.arrayBuffer()).byteLength>10000);
  }
 }
});

test('中英文首页统一分析入口，复制报告不区分生成来源',async()=>{
 const {messages}=await import('../../public/ops/messages.mjs');
 const {homePanel,example}=await import('../../public/ops/home.mjs');
 const {copyText}=await import('../../public/ops/cards.mjs');
 const {report}=await import('../../public/ops/model.mjs');
 for(const t of [messages.zh,messages.en]){
  assert.doesNotMatch(homePanel(t)+example(t,'main'),/id="mode"|模拟|AI 分析|simulation|simulated|AI analysis/i);
 }
 const row={id:'S001',result:report('S001')};
 const text=copyText(row);
 assert.match(text,/归因建议：/);
 row.result.generated=true;
 assert.equal(copyText(row),text);
});

test('首屏有可见单号标签和查单表单，案例链接直达详情',async()=>{
 const {homePanel}=await import('../../public/ops/home.mjs');
 const {messages}=await import('../../public/ops/messages.mjs');
 for(const t of Object.values(messages)){
  const html=homePanel(t);
  assert.ok(html.includes('<label for="sid">'+t.order+'</label>'));
  assert.match(html,/data-enter[\s\S]*id="sid"[\s\S]*data-act="run"/);
 }
 assert.equal(homePanel(messages.zh).match(/href="#case\/S0\d+"/g).length,6);
});

test('首屏查单优先，辅助操作位于输入框下方',async()=>{
 const {homePanel}=await import('../../public/ops/home.mjs');
 const {messages}=await import('../../public/ops/messages.mjs');
 for(const t of Object.values(messages)){
  const html=homePanel(t);
  assert.doesNotMatch(html,/product-line|一个单号，一条时间线/);
  assert.match(html,/data-act="run"[\s\S]*data-act="multi"[\s\S]*data-act="feedback"[\s\S]*data-act="show-example"/);
 }
});

test('四个案例按单号展示两级归因与核心动作，沙发返修仅展示待核查方向',async()=>{
 const {homePanel}=await import('../../public/ops/home.mjs');
 const {messages}=await import('../../public/ops/messages.mjs');
 const html=homePanel(messages.zh);
 for(const [id,cause,action] of [
  ['S008','工程师履约-作业异常','赔付补偿'],
  ['S009','业务配置-权益异常','系统优化'],
  ['S010','商家原因-配件异常','服务补救'],
  ['S011','其他-待核查','保留判断']
 ]){
  const card=html.split('<a href="#case/'+id+'"><span class="scene">')[1].split('</a>')[0];
  assert.ok(card.includes(cause)&&card.includes(action),id);
 }
});

test('首页案例标题与服务单对应',async()=>{
 const {homePanel}=await import('../../public/ops/home.mjs');
 const {messages}=await import('../../public/ops/messages.mjs');
 const html=homePanel(messages.zh);
 for(const [id,title] of Object.entries({
  S008:'排水管未固定，地板赔付待审',
  S009:'换板后再报修，上门费已撤销',
  S010:'衣柜拉手漏装，原单补件续装',
  S011:'沙发再次开线，是否同处待核'
 })){
  const card=html.split('<a href="#case/'+id+'"><span class="scene">')[1].split('</a>')[0];
  assert.ok(card.includes('<strong>'+title+'</strong>'),id);
 }
});
