import {messages} from './messages.mjs';
import {service} from './model.mjs';

export function isTechnical(row){
 return ['系统技术原因','系统技术','系统原因'].includes(row.result.cause);
}

export function copyText(row){
 const result=row.result;
 const lines=[`【${service(row.id)}】${row.id} · ${result.title}`];
 if(row.closed)lines.push('人工结论：'+row.final,'复核理由：'+row.reason);
 else lines.push('状态：'+(row.returned?'待补证':result.cause==='暂无法归因'?'待核查':'待复核'));
 if(result.manual)return lines.join('\n');
 lines.push(
  (result.generated?'AI 建议：':'模拟建议：')+result.cause,
  '判断依据：'+result.reason,
  '当前阻塞：'+result.blocker,
  '建议动作：'+result.action,
  '待核查：'+result.check
 );
 return lines.join('\n');
}

export async function copyReport(button,row,t=messages.zh){
 const text=copyText(row);
 button.disabled=true;
 try {
  await navigator.clipboard.writeText(text);
  button.textContent=t.copied;
  setTimeout(()=>{button.textContent=t.copy;button.disabled=false;},1600);
 } catch {
  button.disabled=false;
  const dialog=document.createElement('dialog');
  dialog.innerHTML='<h2>'+t.manualCopy+'</h2><textarea readonly aria-label="'+t.report+'" ></textarea><form method="dialog"><button>'+t.close+'</button></form>';
  const field=dialog.querySelector('textarea');
  field.value=text;
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  document.body.append(dialog);
  dialog.showModal();
  field.select();
 }
}
