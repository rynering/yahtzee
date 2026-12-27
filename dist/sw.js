const CACHE='lucky-roll-v33';
const ASSETS=['./','./index.html','./style.css?v=32','./table.css?v=32','./scorecard.css?v=32','./app.mjs?v=32','./engine.mjs','./preview.mjs?v=32','./motion.mjs?v=32','./celebration.mjs?v=9','./manifest.webmanifest','./icon.svg?v=32','./icons/icon-192.png?v=32','./icons/icon-512.png?v=32','./icons/icon-maskable-512.png?v=32','./icons/apple-touch-icon.png?v=32'];
self.addEventListener('install',event=>{
  // A new offline bundle must not inherit a previous release's cached HTML or manifest.
  const requests=ASSETS.map(path=>new Request(path,{cache:'reload'}));
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(requests)));
});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('lucky-roll-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==self.location.origin)return;
  if(event.request.mode==='navigate'){
    event.respondWith(fetch(event.request,{cache:'no-cache'}).then(response=>{
      if(response.ok){
        const copy=response.clone();
        event.waitUntil(caches.open(CACHE).then(cache=>cache.put('./index.html',copy)));
      }
      return response;
    }).catch(()=>caches.match('./index.html',{cacheName:CACHE})));
    return;
  }
  event.respondWith(caches.match(event.request,{cacheName:CACHE}).then(cached=>cached||fetch(event.request)));
});
