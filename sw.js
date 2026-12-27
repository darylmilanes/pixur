const cacheName='pixur-v2.3.2'
const assets=['./','index.html','manifest.webmanifest','favicon.ico','icon-192.png','icon-512.png','travel.svg',
  ...['style.css','templates.js','filters.js','archive.js','app.js','studio.js','projects.js','release.js','mobile.js','mobile.css','grid.js'].map(path=>path+'?v=2.3.2')]
self.oninstall=event=>event.waitUntil(caches.open(cacheName).then(cache=>
  cache.addAll(assets.map(path=>new Request(new URL(path,self.registration.scope),{cache:'reload'})))))
self.onmessage=event=>{if(event.data==='activate') event.waitUntil(self.skipWaiting())}
self.onactivate=event=>event.waitUntil((async()=>{
  for(const key of await caches.keys()) if(key.startsWith('pixur-v')&&key!==cacheName) await caches.delete(key)
  await self.clients.claim()
})())
self.onfetch=event=>{
  const req=event.request
  if(req.method!=='GET'||!req.url.startsWith(self.registration.scope)||req.cache==='reload') return
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName)
    const match=await cache.match(req,{ignoreSearch:req.mode==='navigate'})
    return match||fetch(req)
  })())
}
