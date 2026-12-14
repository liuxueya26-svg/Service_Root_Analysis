import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';

test('从其他目录启动工作台，提供首页、插画和分析接口',async t=>{
 const launcher=fileURLToPath(new URL('../../启动服务家.command',import.meta.url));
 const child=spawn(launcher,[],{cwd:'/tmp',env:{PATH:process.env.PATH,HOME:process.env.HOME,OPS_PORT:'18768',OPS_NO_OPEN:'1',EVOLINK_API_KEY:'test'}});
 t.after(()=>child.kill());
 await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('unexpected exit')})]);
 const base='http://127.0.0.1:18768';
 for(const path of ['/','/service-home.png','/zh-E04.wav'])assert.equal((await fetch(base+path)).status,200);
 const response=await fetch(base+'/api/attribution',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
 assert.equal((await response.json()).code,'INVALID_INPUT');
});

test('本地预览自动提供独立页面，断开服务后无需重新请求分析接口',async t=>{
 const launcher=fileURLToPath(new URL('../../启动服务家.command',import.meta.url));
 const child=spawn(launcher,[],{cwd:'/tmp',env:{PATH:process.env.PATH,HOME:process.env.HOME,OPS_PORT:'18770',OPS_NO_OPEN:'1',OPS_LOCAL_PREVIEW:'1'}});
 t.after(()=>child.kill());
 await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('unexpected exit')})]);
 const base='http://127.0.0.1:18770';
 const html=await (await fetch(base+'/ServiceHub.html')).text();
 assert.ok(html.includes('服务单异常分析')&&!html.includes("fetch('/api/attribution'"));
 assert.equal((await fetch(base+'/preview-worker.mjs')).status,200);
});
