import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {Script} from 'node:vm';
const root=new URL('../public/ops/',import.meta.url);
const read=f=>readFileSync(new URL(f,root),'utf8');
const assets={};
for(const f of readdirSync(root)){
 if(!/^(visit|visits|lounge|mark)\.png$|^(zh|en)-E\d+\.wav$|^sample(-en)?\.(csv|xlsx)$/.test(f))continue;
 const mime={png:'image/png',wav:'audio/wav',csv:'text/csv',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}[f.split('.').pop()];
 assets[f]='data:'+mime+';base64,'+readFileSync(new URL(f,root)).toString('base64');
}
let js='const assets='+JSON.stringify(assets)+', modules={};\n';
const seen=new Set();
function bundle(name){
 if(seen.has(name))return;
 seen.add(name);
 let code=read(name+'.mjs').replace(/^import (\{[^}]+\}) from '\.\/(\w+)\.mjs';/gm,(_,names,dep)=>{
  bundle(dep);return 'const '+names+'=modules.'+dep+';';
 });
 const keys=[...code.matchAll(/^export (?:async )?(?:const|function) (\w+)/gm)].map(m=>m[1]);
 code=code.replace(/^export /gm,'');
 if(name==='app')code=code.replace("document.querySelector('link[rel=manifest]').href=lang+'.webmanifest';",'').replace(/  if\(r.demo\)\{[\s\S]*?\n \}\n \}finally/, '  r.preliminary=true; r.result=report(id,feedback,extra,missing); r.error=r.errorCode=""; r.returned=false;\n }\n }finally');
 if(name==='home')code=code.replace(/src="(visit.png|\$\{lang\}-[^"]+\.wav)"/g,(_,f)=>'src="${assets[`'+f+'`]}"')
 .replace(/href="\$\{template\}\.(xlsx|csv)" download/g,(_,ext)=>'href="${assets[template+\'.'+ext+'\']}" download="${template}.'+ext+'"');
 js+='modules.'+name+'=(()=>{\n'+code+'\nreturn {'+keys.join(',')+'};})();\n';
}
bundle('app');
new Script(js);
const css=read('style.css').replace(/url\("?((?:visits|lounge)\.png)"?\)/g,(_,f)=>'url('+assets[f]+')');
const html=read('index.html').replace(/<link rel="manifest".*>/,'').replace('href="mark.png"','href="'+assets['mark.png']+'"')
.replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+css+'</style>')
.replace('<script type="module" src="app.mjs"></script>',()=>'<script type="module">'+js.replaceAll('</script','<\\/script')+'</script>');
export default html;
if(import.meta.main)writeFileSync(new URL('../ServiceHub.html',import.meta.url),html);
