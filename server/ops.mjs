import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { handle } from './attribution.mjs';

const types={
 html:'text/html; charset=utf-8',css:'text/css',mjs:'text/javascript',
 csv:'text/csv; charset=utf-8',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
};

export async function serve(request){
 const path=new URL(request.url).pathname;
 if(path==='/api/attribution'&&request.method==='POST')return handle(request);
 const file=path==='/'?'index.html':path.slice(1);
 if(request.method!=='GET'||!/^[\w-]+\.(html|css|mjs|csv|xlsx)$/.test(file))return new Response(null,{status:404});
 const bytes=await readFile(new URL('../public/ops/'+file,import.meta.url)).catch(()=>null);
 if(!bytes)return new Response(null,{status:404});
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
   res.writeHead(response.status,Object.fromEntries(response.headers));
   res.end(Buffer.from(await response.arrayBuffer()));
  } catch {
   res.writeHead(400);
   res.end();
  }
 }).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+'/index.html'));
}
