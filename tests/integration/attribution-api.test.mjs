import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generate} from '../../server/attribution.mjs';

const input={id:'DEMO-SVC-001'};
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'ops-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const calls=[];
 const options={
  env:{EVOLINK_API_KEY:'test-only',OPS_DAILY_LIMIT:'1',OPS_DB_PATH:join(dir,'usage.db')},
  fetcher:async (url,options)=>{
   calls.push(JSON.parse(options.body));
   const content=JSON.stringify({cause:'网点/服务商组织原因',reason:'模型给出的依据',action:'补派',check:'线下安排',blocker:'无人接收',refs:['DEMO-SVC-001/E07','DEMO-SVC-001/E08']});
   return Response.json({choices:[{message:{content}}]});
  }
 };
 return {options,calls};
}
test('空单号和非法单号不消耗调用额度',async t=>{
 const {options,calls}=fixture(t);
 for(const id of ['', '  ','S999',null])assert.equal((await generate({id},options)).status,400);
 assert.equal(calls.length,0);
});
test('同站并发共享持久额度，跨北京时间午夜恢复，返回模型文本',async t=>{
 const {options,calls}=fixture(t);
 options.now=new Date('2026-12-11T15:59:59Z');
 const responses=await Promise.all([generate(input,options),generate(input,options)]);
 assert.deepEqual(responses.map(r=>r.status).sort(),[200,429]);
 assert.equal(calls.length,1);
 assert.equal((await responses.find(r=>r.ok).json()).reason,'模型给出的依据');
 assert.equal((await responses.find(r=>!r.ok).json()).message,'今天的体验次数用完了');
 options.now=new Date('2026-12-11T16:00:00Z');
 assert.equal((await generate(input,options)).status,200);
});
test('超时及上游出错时给出可重试错误，隐藏上游信息',async t=>{
 for(const status of [504,502]){
  const {options}=fixture(t);
  options.fetcher=async(url,{signal})=>{
   assert.ok(signal);
   if(status===504)throw new DOMException('test-only','TimeoutError');
   return new Response('test-only',{status:401});
  };
  const response=await generate(input,options);
  assert.equal(response.status,status);
  assert.equal((await response.json()).message,'生成有点慢，可以再试一次');
 }
});

test('缺证时拦截编造引用，模型收不到预设结论',async t=>{
 const {options,calls}=fixture(t);
 const response=await generate({...input,missing:true},options);
 assert.equal(response.status,502);
 const data=JSON.parse(calls[0].messages[1].content);
 assert.equal(data.cause,undefined);
 assert.equal(data.reason,undefined);
 assert.ok(!data.events.some(event=>event.ref.endsWith('/E07')));
});

test('本地入口仅提供工作台资源，空请求不会调用上游',async()=>{
 const {serve}=await import('../../server/ops.mjs');
 const base='http://localhost:8766';
 for(const path of ['/.env.local','/server/prompt.mjs','/ops-usage.db']){
  assert.equal((await serve(new Request(base+path))).status,404);
 }
 const page=await serve(new Request(base+'/index.html'));
 assert.equal(page.status,200);
 const empty=await serve(new Request(base+'/api/attribution',{
  method:'POST',headers:{'Content-Type':'application/json'},body:'{}'
 }));
 assert.equal(empty.status,400);
});
