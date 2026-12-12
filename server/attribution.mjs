import { DatabaseSync } from 'node:sqlite';
import { categories } from '../public/ops/catalog.mjs';
import { collect, identify, resolve, service, validate, mainId } from '../public/ops/model.mjs';
import { prompt } from './prompt.mjs';

const messages={
 MODEL_NOT_CONFIGURED:'服务端未配置模型密钥，请联系管理员配置。',
 MODEL_AUTH:'模型服务鉴权失败，请管理员检查密钥是否有效或已过期。',
 MODEL_BALANCE:'模型账户余额或可用额度不足，请联系管理员查看账户用量。',
 MODEL_PERMISSION:'当前账号缺少该模型的调用权限，请联系管理员开通或切换模型。',
 MODEL_FORBIDDEN:'模型服务拒绝访问，请管理员检查访问策略。',
 MODEL_MISSING:'所选模型不存在或不可用，请管理员核对模型名称。',
 MODEL_RATE:'模型请求过于频繁，请稍后重试。',
 MODEL_TIMEOUT:'模型请求超时，30 秒内未收到完整结果，请重试。',
 MODEL_NETWORK:'服务器与模型服务之间的网络连接失败，请稍后重试。',
 MODEL_UNAVAILABLE:'模型服务暂时不可用，请稍后重试。',
 MODEL_INPUT:'模型服务拒绝了请求参数，请管理员检查模型配置和输入材料。',
 MODEL_LENGTH:'输入超过模型长度限制，请精简反馈或补充材料后重新提交。',
 MODEL_FILTER:'模型服务拦截了本次内容，请检查输入材料。',
 MODEL_TRUNCATED:'模型输出达到长度上限，未能生成完整报告。',
 QUOTA_UNAVAILABLE:'无法读取工作台每日用量，请管理员检查计数库和限额配置。',
 INVALID_MODEL_OUTPUT:'模型返回格式异常或证据引用无效，请重新分析。',
 FORBIDDEN:'工作台拒绝了本次请求，请从工作台原地址重新打开。',
 MODEL_ERROR:'模型请求失败，暂未获得具体原因，请稍后重试。'
};
function failure(status,code,message=messages[code]){
 return Response.json({code,message},{status});
}

function providerFailure(status,error){
 const codes=[error?.code,error?.type].map(value=>String(value).toLowerCase());
 const matches=(...values)=>values.some(value=>codes.includes(value));
 if(matches('insufficient_quota','insufficient_balance','balance_not_enough','billing_hard_limit_reached')||status===402)return failure(502,'MODEL_BALANCE');
 if(matches('invalid_api_key','unauthorized','invalid_token','token_expired')||status===401)return failure(502,'MODEL_AUTH');
 if(matches('model_access_denied','model_permission_denied'))return failure(502,'MODEL_PERMISSION');
 if(matches('model_not_found','invalid_model'))return failure(502,'MODEL_MISSING');
 if(matches('context_length_exceeded'))return failure(502,'MODEL_LENGTH');
 if(matches('content_filter','content_policy_violation'))return failure(502,'MODEL_FILTER');
 if(matches('rate_limit_exceeded','rate_limit_error')||status===429)return failure(502,'MODEL_RATE');
 if(status===403)return failure(502,'MODEL_FORBIDDEN');
 if(status===408||status===504)return failure(504,'UPSTREAM_TIMEOUT','模型服务报告请求超时，请稍后重试。');
 if(status>=500)return failure(502,'MODEL_UNAVAILABLE');
 if(status===400||status===422)return failure(502,'MODEL_INPUT');
 if(status>=400)return failure(502,'MODEL_HTTP_'+status,'模型服务返回 HTTP '+status+'，未提供可识别的失败原因。');
 return failure(502,'MODEL_ERROR');
}

function reserve(env,now){
 const limit=Number(env.OPS_DAILY_LIMIT ?? 200);
 if(!Number.isSafeInteger(limit)||limit<0)throw Error('Invalid limit');
 const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(now);
 const db=new DatabaseSync(env.OPS_DB_PATH || 'ops-usage.db');
 try {
  db.exec('PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS calls(day TEXT PRIMARY KEY, total INTEGER NOT NULL)');
  // One atomic statement across all processes sharing this database.
  const row=db.prepare(`INSERT INTO calls(day,total) SELECT ?,1 WHERE ?>0
    ON CONFLICT(day) DO UPDATE SET total=total+1 WHERE total<?
    RETURNING total`).get(date,limit,limit);
  return Boolean(row);
 } finally {
  db.close();
 }
}

function validInput({id,feedback='',extra=[],missing=false}){
 const text=(value,size)=>typeof value==='string'&&value.trim()&&value.length<=size;
 return text(id,40)&&identify(id)==='有效'&&typeof feedback==='string'&&feedback.length<=100000
  && Array.isArray(extra)&&extra.length<=50&&extra.every(e=>e&&text(e.source,80)&&text(e.time,40)&&text(e.detail,1000))
  && (typeof missing==='boolean'||(Array.isArray(missing)&&missing.length<=2&&missing.every(k=>['E07','E08'].includes(k))));
}

function parseAnswer(content,snapshot){
 if(typeof content!=='string')throw Error('Expected text');
 // Accept surrounding prose or Markdown only when a single JSON object parses.
 const start=content.indexOf('{');
 const end=content.lastIndexOf('}');
 if(start<0||end<=start)throw Error('Missing JSON');
 const answer=JSON.parse(content.slice(start,end+1));
 const {reason,blocker,check,action,refs}=answer;
 const label=answer.cause?.trim();
 const cause=label==='系统技术'?'系统技术原因':label;
 if(![...categories,'暂无法归因'].includes(cause)||!Array.isArray(refs)||
    ![reason,blocker,check,action].every(v=>typeof v==='string'&&v.trim()&&v.length<=3000)){
  throw Error('Invalid answer');
 }
 const result=validate({...snapshot,cause,reason,blocker,check,action,refs,generated:true});
 if(snapshot.id===mainId&&cause!=='暂无法归因'&&
    !['E07','E08'].every(code=>refs.includes(mainId+'/'+code))){
  return {...snapshot,generated:true,refs:[],cause:'暂无法归因',reason:'关键派工依据不完整，原因待核。',blocker:'派工情况待核',check:'核对正式答复和派工流水。',action:'运营向网点核查实际安排。'};
 }
 return result;
}

export async function generate(input,{env=process.env,fetcher=fetch,now=new Date()}={}){
 if(!input||!validInput(input))return failure(400,'INVALID_INPUT','请填写有效单号和材料');
 const key=env.EVOLINK_API_KEY?.trim();
 if(!key)return failure(503,'MODEL_NOT_CONFIGURED');
 const snapshot=collect(resolve(input.id),input.feedback,input.extra,input.missing);
 const data={...snapshot,service:service(snapshot.id),categories:[...categories,'暂无法归因']};
 const body=JSON.stringify({
  model:env.EVOLINK_MODEL||'gemini-2.5-flash',
  messages:[{role:'system',content:prompt},{role:'user',content:JSON.stringify(data)}],
  stream:false
 });
 try {
  if(!reserve(env,now))return failure(429,'DAILY_LIMIT','今天的体验次数用完了');
 } catch {
  return failure(503,'QUOTA_UNAVAILABLE');
 }
 const signal=AbortSignal.timeout(30000);
 try {
  const response=await fetcher('https://api.evolink.ai/v1/chat/completions',{
   method:'POST',signal,redirect:'error',body,
   headers:{'Content-Type':'application/json',Authorization:'Bearer '+key}
  });
  const raw=await response.text();
  let payload;
  try {
   payload=JSON.parse(raw);
  } catch {
   return response.ok?failure(502,'INVALID_MODEL_OUTPUT'):providerFailure(response.status);
  }
  if(!response.ok||payload?.error)return providerFailure(response.status,payload?.error);
  const choice=payload?.choices?.[0];
  if(choice?.finish_reason==='length')return failure(502,'MODEL_TRUNCATED');
  if(choice?.finish_reason==='content_filter'||choice?.message?.refusal)return failure(502,'MODEL_FILTER');
  try {
   return Response.json(parseAnswer(choice?.message?.content,snapshot));
  } catch {
   return failure(502,'INVALID_MODEL_OUTPUT');
  }
 } catch(error){
  if(signal.aborted||error.name==='TimeoutError')return failure(504,'MODEL_TIMEOUT');
  if(error.cause?.code==='UND_ERR_CONNECT_TIMEOUT')return failure(504,'CONNECT_TIMEOUT','连接模型服务超时，请检查服务器网络后重试。');
  if(error instanceof TypeError||error.cause?.code)return failure(502,'MODEL_NETWORK');
  return failure(502,'MODEL_ERROR');
 }
}

export async function handle(request){
 if(!request.headers.get('content-type')?.startsWith('application/json'))return failure(415,'INVALID_TYPE','请提交 JSON');
 const origin=request.headers.get('origin');
 if(origin&&new URL(origin).host!==request.headers.get('host'))return failure(403,'FORBIDDEN');
 const input=await request.json().catch(()=>null);
 return generate(input);
}
