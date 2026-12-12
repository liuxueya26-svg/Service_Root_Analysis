import test from 'node:test';
import assert from 'node:assert/strict';
import {collect} from '../../public/ops/model.mjs';

test('旧失败记录仍能补证、复核、查看分析报告并重新分析',async()=>{
 const id='DEMO-SVC-001';
 const row={id,key:'case',error:'生成有点慢，可以再试一次',extra:[],logs:[],result:{...collect(id),refs:[]}};
 const app={addEventListener(){}};
 global.document={querySelector:()=>app,querySelectorAll:()=>[]};
 global.window={addEventListener(){},scrollTo(){}};
 global.location={hash:'#detail/case'};
 global.localStorage={getItem:()=>null};
 global.sessionStorage={getItem:()=>JSON.stringify({batch:[row],batchMode:false}),setItem(){}};
 await import('../../public/ops/app.mjs');
 for(const action of ['retry','add','confirm','demo','timeline']){
  assert.ok(app.innerHTML.includes('data-act="'+action+'"'),action);
 }
 assert.match(app.innerHTML,/selected>暂无法归因/);
 await app.onclick({target:{closest:()=>({dataset:{act:'demo'}})}});
 assert.match(app.innerHTML,/>分析报告 ·/);
 assert.doesNotMatch(app.innerHTML,/模拟|AI 分析/);
 assert.match(app.innerHTML,/漏派工/);
 assert.match(app.innerHTML,/data-act="copy"/);
 assert.match(app.innerHTML,/data-act="retry"/);
});
