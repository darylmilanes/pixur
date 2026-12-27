const cacheName = 'pixur-v1.9'
const assets = ['./','index.html','style.css','templates.js','filters.js','archive.js','app.js','studio.js','projects.js','manifest.webmanifest','travel.svg','favicon.ico','icon-192.png','icon-512.png']
self.oninstall = event => event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(assets)))
self.onactivate = event => event.waitUntil(Promise.all([caches.delete('pixur-v1.0'), caches.delete('pixur-v1.1'), caches.delete('pixur-v1.2'), caches.delete('pixur-v1.3'), caches.delete('pixur-v1.4'), caches.delete('pixur-v1.5'), caches.delete('pixur-v1.6'), caches.delete('pixur-v1.7'), caches.delete('pixur-v1.8'), self.clients.claim()]))
self.onfetch = event => {
  if(event.request.method==='GET' && event.request.url.startsWith(self.registration.scope)) {
    event.respondWith(caches.open(cacheName).then(async cache =>
      await cache.match(event.request,{ignoreSearch:true}) || fetch(event.request)))
  }
}
