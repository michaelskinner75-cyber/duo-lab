const CACHE_PREFIX='michaels-pocket-arcade-';
const CACHE=CACHE_PREFIX+'v3';
const ROOT=new URL('./',self.registration.scope);
const FILES=['./','index.html','style.css?v=3','app.js?v=3','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'].map(p=>new URL(p,ROOT).href);
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(url=>new Request(url,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(CACHE_PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const req=e.request,url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==ROOT.origin||!url.pathname.startsWith(ROOT.pathname))return;
 if(req.mode==='navigate'){
   e.respondWith(fetch(req,{cache:'no-store'}).then(async r=>{
     if(!r.ok)throw new Error('offline');
     // Keep the installed build fallback consistent with cached assets.
     return r;
   }).catch(async()=>{const cache=await caches.open(CACHE);return (await cache.match(ROOT.href))||Response.error()}));
   return;
 }
 if(!FILES.includes(url.href))return;
 e.respondWith(caches.open(CACHE).then(async c=>(await c.match(url.href))||fetch(req)));
});