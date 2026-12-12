import test from 'node:test';
import assert from 'node:assert/strict';
import {serve} from '../../server/ops.mjs';

test('连接检查验证同源分析接口，不提交单号、不调用模型',async()=>{
 const {checkConnection}=await import('../../public/ops/connectivity.mjs');
 let count=0;
 const ready=await checkConnection(async(path,init)=>{
  count++;
  assert.equal(path,'/api/attribution');
  assert.equal(init.body,'{}');
  return serve(new Request('http://127.0.0.1:8768'+path,init));
 });
 assert.equal(count,1);
 assert.equal(ready,true);
 assert.equal(await checkConnection(async()=>new Response('static homepage')),false);
 assert.equal(await checkConnection(async()=>{throw new TypeError('offline')}),false);
});

test('旧连接错误在恢复后保留原单，提示手动重试且不自动提交分析',async()=>{
 const {collect,mainId:id}=await import('../../public/ops/model.mjs');
 const {messages}=await import('../../public/ops/messages.mjs');
 const row={id,key:'lost',error:messages.zh.unavailable,logs:[],extra:[],result:{...collect(id),refs:[]}};
 const status={},button={},app={addEventListener(){},querySelector:()=>button};
 global.document={querySelector:()=>app,querySelectorAll:()=>[],getElementById:()=>status};
 global.window={scrollTo(){},addEventListener(){}};
 global.location={hash:'#detail/lost'};
 global.localStorage={getItem:()=>null};
 global.sessionStorage={getItem:()=>JSON.stringify({batch:[row],batchMode:false})};
 const calls=[];
 global.fetch=async(path,init)=>{
  calls.push(init.body);
  return serve(new Request('http://localhost:8768'+path,init));
 };
 await import('../../public/ops/app.mjs');
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(calls,['{}']);
 assert.equal(status.textContent,messages.zh.restored);
 assert.match(app.innerHTML,/data-act="retry"/);
 assert.ok(app.innerHTML.includes(id));
});
