import test from 'node:test';
import assert from 'node:assert/strict';

test('单笔入口校验单号，首页四例手输和重试保持相同归因，其他单号请求分析接口',async()=>{
 let focus='',requests=0,render,saved;
 const {report}=await import('../../public/ops/model.mjs');
 const timers=global.setTimeout;
 global.setTimeout=fn=>fn();
 const fields={sid:{id:'sid',value:'',focus(){focus='sid'},scrollIntoView(){},setAttribute(){},removeAttribute(){}},hint:{setAttribute(){},removeAttribute(){}},'quick-cases':{},choice:{},feedback:{value:''},caller:{},single:{},multi:{},preview:{}};
 const button={disabled:false,setAttribute(){},classList:{toggle(){}},click(){click('single')}};
 const app={addEventListener(){},querySelector:()=>button,querySelectorAll:()=>[]};
 global.document={querySelector:()=>app,querySelectorAll:()=>[],getElementById:id=>fields[id]};
 global.window={addEventListener(k,f){if(k==="hashchange")render=f},scrollTo(){}};
 global.location={hash:'#home'};
 global.localStorage={getItem:()=>null};
 global.sessionStorage={getItem:()=>null,setItem(_,v){saved=JSON.parse(v)}};
 global.fetch=async(url,init)=>{
  requests++;
  assert.equal(JSON.parse(init.body).id,'S007');
  return Response.json({id:'S007',generated:true});
 };
 const click=act=>app.onclick({target:{closest:()=>({dataset:{act}})}});
 await import('../../public/ops/app.mjs');
 assert.equal(button.disabled,false);
 for(const action of ['run','focus-order']){
  fields.sid.value='';
  await click(action);
  assert.match(fields.hint.textContent,/请输入服务单号/);
  assert.equal(focus,'sid');
  fields.sid.value='S999';
  await click(action);
  assert.match(fields.hint.textContent,/未找到服务单/);
  assert.equal(requests,0);
 }
 button.insertAdjacentHTML=()=>{};
 try{
  for(const id of ['S008','S009','S010','S011']){
   location.hash='#case/'+id;render();
   const selected=()=>app.innerHTML.match(/<option value="([^"]+)" selected>/)?.[1];
   const expected=report(id);
   assert.equal(selected(),expected.cause);
   location.hash='#home';render();
   fields.sid.value=' '+id.toLowerCase()+' ';
   app.oninput({target:fields.sid});
   await click('run');
   assert.equal(requests,0,id);
   assert.deepEqual(saved.batch[0].result,expected);
   location.hash='#'+location.hash;render();
   assert.equal(selected(),expected.cause);
   await click('retry');
   assert.equal(requests,0,id);
   assert.deepEqual(saved.batch[0].result,expected);
  }
 }finally{global.setTimeout=timers}
 location.hash='#home';render();
 fields.sid.value=' s007 ';
 await click('focus-order');
 assert.equal(requests,1);
 assert.equal(saved.batch[0].result.generated,true);
 assert.match(location.hash,/^detail\//);
});

test('接口拒绝新案例时保留初步结论，刷新也能恢复，不能掩盖无效材料',async()=>{
 const {collect}=await import('../../public/ops/model.mjs');
 const row={id:'S009',key:'tv',extra:[],feedback:'',logs:[],result:{...collect('S009'),refs:[]},errorCode:'INVALID_INPUT',error:'请填写有效单号和材料'};
 const app={addEventListener(){},querySelector:()=>({insertAdjacentHTML(){}})};
 global.document={querySelector:()=>app,querySelectorAll:()=>[]};
 global.location={hash:'#detail/tv'};
 global.window={addEventListener(){},scrollTo(){}};
 global.localStorage={getItem:()=>null};
 let saved;
 global.sessionStorage={getItem:()=>JSON.stringify({batch:[row],batchMode:false}),setItem:(_,v)=>saved=JSON.parse(v)};
 global.fetch=async()=>Response.json({code:'INVALID_INPUT',message:row.error},{status:400});
 await import('../../public/ops/app.mjs?cachedTV');
 assert.match(app.innerHTML,/初步报告/);
 assert.match(app.innerHTML,/返修入口|未读取已生效/);
 assert.doesNotMatch(app.innerHTML,/请填写有效单号和材料/);
 await app.onclick({target:{closest:()=>({dataset:{act:'retry'}})}});
 assert.equal(saved.batch[0].result.cause,'业务规则/配置原因');
 assert.equal(saved.batch[0].result.events.length,13);
 assert.ok(!saved.batch[0].result.generated);
 row.extra=[{source:'',detail:'',time:''}];
 await import('../../public/ops/app.mjs?badMaterial');
 assert.match(app.innerHTML,/请填写有效单号和材料/);
});

test('缺密钥时恢复三单各自的证据与初步判断，保留补证',async()=>{
 const {preset}=await import('../../public/ops/model.mjs');
 const app={querySelector:()=>({}),addEventListener(){}};
 global.document={querySelector:()=>app,querySelectorAll:()=>[]};
 global.window={addEventListener(){},scrollTo(){}};
 global.localStorage={getItem:()=>null};
 for(const [id,expected,extra=[]] of [['S001','网点原因'],['S002','暂无法归因'],['S003','网点原因'],['S002','工程师原因',[{detail:preset,time:'12:00',source:'网点回访'}]]]){
  const row={id,key:id,extra,feedback:'',logs:[],errorCode:'MODEL_NOT_CONFIGURED',error:'未配置密钥'};
  global.location={hash:'#detail/'+id};
  global.sessionStorage={getItem:()=>JSON.stringify({batch:[row],batchMode:false}),setItem(){}};
  await import('../../public/ops/app.mjs?missingKey='+id+extra.length);
  assert.ok(app.innerHTML.includes('初步报告')&&app.innerHTML.includes(expected));
  assert.doesNotMatch(app.innerHTML,/未配置密钥/);
 }
});
