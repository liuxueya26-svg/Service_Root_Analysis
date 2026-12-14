import { messages } from '../public/ops/messages.mjs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { handle } from './attribution.mjs';

const types={
 wav:'audio/wav',png:'image/png',webmanifest:'application/manifest+json',html:'text/html; charset=utf-8',css:'text/css',mjs:'text/javascript',
 csv:'text/csv; charset=utf-8',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
};

export async function serve(request){
 const path=new URL(request.url).pathname;
 if(path==='/api/attribution'&&request.method==='POST')return handle(request);
 const preview=process.env.OPS_LOCAL_PREVIEW==='1';
 if(path==='/preview-worker.mjs'&&!preview)return new Response(null,{status:404});
 if(preview&&path==='/ServiceHub.html'&&request.method==='GET'){
  const offline=(await import('./offline.mjs')).default;
  return new Response(offline,{status:offline?200:404,headers:{'Content-Type':types.html}});
 }
 const file=path==='/'?'index.html':path.slice(1);
 if(request.method!=='GET'||!/^[\w-]+\.(html|css|mjs|csv|xlsx|wav|png|webmanifest)$/.test(file))return new Response(null,{status:404});
 let bytes=await readFile(new URL('../public/ops/'+file,import.meta.url)).catch(()=>null);
 if(!bytes)return new Response(null,{status:404});
 if(file==='index.html'){
  const url=new URL(request.url);
  const lang=url.searchParams.get('lang')==='en'?'en':'zh';
  let page=bytes.toString().replace('share-zh.png',url.origin+'/share-'+lang+'.png');
  if(lang==='en'){
   page=page.replace('zh-CN','en').replace('zh.webmanifest','en.webmanifest')
    .replace('href="?lang=en" lang="en">English','href="?lang=zh" lang="zh">中文');
   for(const key of ['brand','title','description','nav','history','operator']){
    page=page.replaceAll(messages.zh[key],messages.en[key]);
   }
  }
  if(preview)page=page.replace('src="app.mjs"','src="app.mjs?v=7"').replace('href="style.css"','href="style.css?v=7"').replace('</body>',`<script>
   if('serviceWorker' in navigator)navigator.serviceWorker.register('/preview-worker.mjs')
    .then(()=>navigator.serviceWorker.ready).then(()=>{document.documentElement.dataset.offline='ready'})
    .catch(error=>console.warn('Offline preview unavailable',error));
  </script></body>`);
  bytes=page;
 }
 return new Response(bytes,{headers:{'Content-Type':types[file.split('.').pop()]}});
}

if(import.meta.main){
 const port=Number(process.env.OPS_PORT||8766);
 createServer(async(req,res)=>{
  try {
   const init={method:req.method,headers:req.headers};
   if(req.method==='POST'){
    init.body=Readable.toWeb(req);
    init.duplex='half';
   }
   const response=await serve(new Request('http://127.0.0.1:'+port+req.url,init));
   if(process.env.OPS_LOCAL_PREVIEW==='1')res.setHeader('X-Ops-Mode','preview');
   res.writeHead(response.status,Object.fromEntries(response.headers));
   res.end(Buffer.from(await response.arrayBuffer()));
  } catch {
   res.writeHead(400);
   res.end();
  }
 }).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+'/index.html'));
}
