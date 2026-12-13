import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('Vercel serves the workbench at root with relative assets',async()=>{
 const {outputDirectory}=JSON.parse(await readFile('vercel.json','utf8'));
 const html=await readFile(outputDirectory+'/index.html','utf8');
 assert.match(html,/src="app.mjs"/);
 for(const file of ['app.mjs','style.css','service-home.png'])assert.ok((await readFile(outputDirectory+'/'+file)).length);
});
test('Vercel API rejects GET and empty POST without model calls',async()=>{
 const api=(await import('../../api/attribution.mjs')).default;
 const url='https://example.org/api/attribution';
 assert.equal((await api.fetch(new Request(url))).status,405);
 const res=await api.fetch(new Request(url,{method:'POST',headers:{'content-type':'application/json'},body:'{}'}));
 assert.equal(res.status,400);
 assert.equal((await res.json()).code,'INVALID_INPUT');
});
