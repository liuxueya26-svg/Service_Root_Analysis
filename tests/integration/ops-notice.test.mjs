import test from 'node:test';
import assert from 'node:assert/strict';
import {report,preset} from '../../public/ops/model.mjs';

test('完工冲突需核实，补证后与其他明确案例均可归因',()=>{
 assert.equal(report('S004').cause,'暂无法归因');
 assert.equal(report('S004','',[{source:'网点回访',time:'12:30',detail:preset}]).cause,'工程师原因');
 assert.equal(report('S001').cause,'网点原因');
 assert.equal(report('S007').cause,'系统技术原因');
});

test('退回缺理由时展示标题、原因和填写入口，不写入记录',async()=>{
 const row={id:'S004',key:'case',extra:[],logs:[],result:report('S004')};
 const app={addEventListener(){},querySelectorAll:()=>[]};
 let focused=false,shown=false;
 const fields={'notice-cancel':{},reason:{value:' ',focus(){focused=true}},notice:{showModal(){shown=true},close(){}},'notice-title':{},'notice-body':{},'notice-action':{},decision:{value:'暂无法归因'}};
 global.document={querySelector:()=>app,querySelectorAll:()=>[],getElementById:id=>fields[id]};
 global.window={addEventListener(){},scrollTo(){}};
 global.location={hash:'#detail/case'};
 global.localStorage={getItem:()=>null};
 global.sessionStorage={getItem:()=>JSON.stringify({batch:[row],batchMode:false}),setItem(){assert.fail('未通过校验不得写入')}};
 global.alert=()=>assert.fail('不应触发原生 alert');
 await import('../../public/ops/app.mjs');
 const click=act=>app.onclick({target:{closest:()=>({dataset:{act}})}});
 await click('return');
 assert.ok(shown);
 assert.equal(fields['notice-title'].textContent,'暂时无法退回补证');
 assert.match(fields['notice-body'].textContent,/复核理由与二级原因/);
 assert.equal(fields['notice-action'].textContent,'去填写');
 fields['notice-action'].onclick();
 assert.ok(focused);
 await click('confirm');
 assert.equal(fields['notice-title'].textContent,'暂时无法归档');
 assert.match(fields['notice-body'].textContent,/补证/);
});
