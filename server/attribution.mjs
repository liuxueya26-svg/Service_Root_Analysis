import { DatabaseSync } from 'node:sqlite';
import { categories } from '../public/ops/catalog.mjs';
import { collect, identify, resolve, service, validate, mainId } from '../public/ops/model.mjs';
import { prompt } from './prompt.mjs';

const slow = '生成有点慢，可以再试一次';
function failure(status,code,message=slow){
 return Response.json({code,message},{status});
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
 const answer=JSON.parse(content.trim().replace(/^\x60{3}(?:json)?\s*/i,'').replace(/\s*\x60{3}$/,''));
 const {cause,reason,blocker,check,action,refs}=answer;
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
  if(!response.ok)return failure(502,'MODEL_HTTP_'+response.status);
  const payload=await response.json();
  return Response.json(parseAnswer(payload.choices[0].message.content,snapshot));
 } catch(error){
  if(signal.aborted||error.name==='TimeoutError')return failure(504,'MODEL_TIMEOUT');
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
