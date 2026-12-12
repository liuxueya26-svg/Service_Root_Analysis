// Read worksheet cells using the ZIP central directory and OOXML relationships.
export async function workbook(file){
 if(!/\.xlsx$/i.test(file.name)||file.size>5*1024*1024)throw Error('请选择 5 MB 以内的 .xlsx 文件');
 const bytes=new Uint8Array(await file.arrayBuffer()), view=new DataView(bytes.buffer);
 const u16=p=>view.getUint16(p,true),u32=p=>view.getUint32(p,true), dec=new TextDecoder();
 let end=bytes.length-22;
 while(end>=0 && u32(end)!==0x06054b50)end--;
 if(end<0)throw Error('文件不是有效的 Excel 工作簿');
 const entries=new Map();
 let pos=u32(end+16);
 for(let i=0;i<u16(end+10);i++){
   if(u32(pos)!==0x02014b50)throw Error('工作簿目录损坏');
   entries.set(dec.decode(bytes.slice(pos+46,pos+46+u16(pos+28))),pos);
   pos+=46+u16(pos+28)+u16(pos+30)+u16(pos+32);
 }
 async function xml(path){
   const p=entries.get(path);if(p===undefined)throw Error('缺少工作簿内容');
   const local=u32(p+42),start=local+30+u16(local+26)+u16(local+28);
   if(u32(p+24)>8e6)throw Error('工作表过大');
   const blob=new Blob([bytes.slice(start,start+u32(p+20))]);
   const str=u16(p+10)===0?await blob.text():await new Response(blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
   const doc=new DOMParser().parseFromString(str,'application/xml');
   if(doc.querySelector('parsererror'))throw Error('工作簿格式有误');return doc;
 }
 const doc=await xml('xl/workbook.xml'),rel=await xml('xl/_rels/workbook.xml.rels');
 const rid=doc.querySelector('sheet')?.getAttribute('r:id');
 const target=[...rel.querySelectorAll('Relationship')].find(r=>r.getAttribute('Id')===rid)?.getAttribute('Target');
 if(!target)throw Error('未找到首个工作表');
 const sheet=await xml(new URL(target,'https://local/xl/workbook.xml').pathname.slice(1));
 const strings=entries.has('xl/sharedStrings.xml')?[...(await xml('xl/sharedStrings.xml')).querySelectorAll('si')].map(n=>n.textContent):[];
 const rows=[];
 for(const row of sheet.querySelectorAll('sheetData > row')){
   const n=Number(row.getAttribute('r'));if(n<1||n>1048576)throw Error('行号无效');
   const cells=[];
   for(const c of row.querySelectorAll('c')){
     const letters=c.getAttribute('r')?.match(/^[A-Z]+/)?.[0]||'A';
     const col=[...letters].reduce((v,l)=>v*26+l.charCodeAt(0)-64,0)-1;
     if(col>16383)throw Error('列号无效');
     const value=c.querySelector('v')?.textContent||'';
     cells[col]=c.getAttribute('t')==='s'?strings[Number(value)]:c.querySelector('is')?.textContent||value;
   }
   rows[n-1]=cells;
 }
 return rows;
}

export function csv(text){
 const rows=[];
 let quoted=false, field='',row=[];
 text=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
 for(let i=0;i<text.length;i++){
  const char=text[i];
  if(char==='"'){
   if(quoted&&text[i+1]==='"'){field+='"';i++;}
   else quoted=!quoted;
  }else if(!quoted&&(char===','||char==='\n')){
   row.push(field.trim());
   field='';
   if(char==='\n'){rows.push(row);row=[];}
  }else field+=char;
 }
 if(quoted)throw Error('CSV 引号未闭合');
 if(row.length||field)rows.push([...row,field.trim()]);
 return rows;
}
