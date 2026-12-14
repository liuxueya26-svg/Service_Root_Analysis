// Local preview only. Cache the public demonstration, never API responses or reports.
const cacheName='servicehub-offline-v4';
const fallback='/ServiceHub.html';
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(cacheName);
 await cache.add(new Request(fallback,{cache:'reload'}));
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(url.origin!==self.location.origin)return;
 if(request.mode==='navigate'&&['/','/index.html'].includes(url.pathname)){
  event.respondWith(fetch(request).catch(async()=>{
   const cache=await caches.open(cacheName);
   return await cache.match(fallback)||Response.error();
  }));
 }
 if(request.method==='POST'&&url.pathname==='/api/attribution'){
  event.respondWith(fetch(request).catch(()=>Response.json({code:'LOCAL_PREVIEW',preliminary:true})));
 }
});
