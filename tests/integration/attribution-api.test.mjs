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
  const failure=await response.json();
  assert.match(failure.message,status===504?/超时/:/密钥/);
  assert.doesNotMatch(JSON.stringify(failure),/test-only/);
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

test('兼容带说明文字的 JSON，系统技术统一分类，格式错误可重试',async t=>{
 const {options}=fixture(t);
 options.env.OPS_DAILY_LIMIT='5';
 const answer={cause:'系统技术',reason:'消息未送达',action:'核对日志',check:'查事件',blocker:'同步失败',refs:['S001/1']};
 async function run(content){
  options.fetcher=async()=>Response.json({choices:[{message:{content}}]});
  return (await generate({id:'S001'},options)).json();
 }
 assert.equal((await run('分析结果：'+JSON.stringify(answer))).cause,'系统技术原因');
 for(const text of ['未返回结果','{}',JSON.stringify({...answer,refs:['S002/1']})]){
  assert.equal((await run(text)).code,'INVALID_MODEL_OUTPUT');
 }
});

test('模型错误按实际原因提示，优先识别供应商错误码',async t=>{
 for(const [status,code,expected] of [
  [402,'insufficient_quota',/余额|额度不足/],
  [429,'insufficient_quota',/额度不足/],
  [403,'model_access_denied',/模型.*权限/],
  [429,'rate_limit_exceeded',/频繁/],
  [503,'unavailable',/暂时不可用/],
  [200,'invalid_api_key',/密钥/],
  [404,'model_not_found',/模型.*不存在/],
  [0,'',/网络/]
 ]){
  const {options}=fixture(t);
  options.fetcher=async()=>{
   if(!status)throw new TypeError('fetch failed');
   return Response.json({error:{code,message:'test-only'}},{status});
  };
  const response=await generate(input,options);
  const failure=await response.json();
  assert.match(failure.message,expected);
  assert.doesNotMatch(JSON.stringify(failure),/test-only/);
 }
});

test('新服务识别 S009 的 13 条证据并接受有效单号',async t=>{
 const {options}=fixture(t);
 options.fetcher=async(_,init)=>{
  const data=JSON.parse(JSON.parse(init.body).messages[1].content);
  assert.equal(data.events.length,13);
  const content=JSON.stringify({cause:'业务规则/配置原因',reason:'未读取延保',action:'排查',check:'核对报价',blocker:'配置',refs:['S009/J1','S009/J6']});
  return Response.json({choices:[{message:{content}}]});
 };
 const resp=await generate({id:'S009',feedback:'',extra:[],missing:false},options);
 assert.equal(resp.status,200);
 assert.equal((await resp.json()).generated,true);
});
