// Offline support: app files and trip data load fresh when online, the cached copy when offline.
// Bump CACHE on every release so phones pick up the new version.
const CACHE='cq-trip-v22';
const CORE=['./','index.html','places.json','itinerary.json','sync.json','t2s.json','districts.json','rivers.json','echarts.min.js','trio.png','manifest.webmanifest','photos/open-cable.jpg','photos/open-ciqikou.jpg','photos/open-guanyinqiao.jpg','photos/open-hongya-street.jpg','photos/open-hongyadong.jpg','photos/open-lanterns.jpg','photos/open-liziba.jpg','photos/open-monorail.jpg','photos/open-neon.jpg','photos/open-skyline-day.jpg','photos/open-skyline-night.jpg','photos/open-temple.jpg','photos/open-train-night.jpg','photos/area-bars.jpg','photos/area-ciqikou.jpg','photos/area-eling.jpg','photos/area-guanyinqiao.jpg','photos/area-jiefangbei.jpg','photos/area-nanan.jpg','photos/cover-d1.jpg','photos/cover-d2.jpg','photos/cover-d3.jpg','photos/cover-d4.jpg','photos/cover-d5.jpg','photos/crave-bars.jpg','photos/crave-dessert.jpg','photos/crave-hotpot.jpg','photos/crave-nature.jpg','photos/crave-night.jpg','photos/crave-noodles.jpg','photos/crave-restaurant.jpg','photos/crave-shopping.jpg','photos/crave-sights.jpg','photos/crave-snacks.jpg','photos/crave-temple.jpg',
  'icons/icon-192.png','icons/icon-512.png','icons/apple-touch-icon.png','icons/favicon.png',
  'fonts/overpass-latin-400.woff2','fonts/overpass-latin-700.woff2','fonts/overpass-latin-800.woff2','fonts/overpass-latin-900.woff2',
  'fonts/bagel-fat-one-latin.woff2','fonts/zcool-kuaile-stamp.woff2','fonts/zcool-kuaile-latin.woff2'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE.map(u=>new Request(u,{cache:'no-cache'})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const req=e.request; if(req.method!=='GET')return;
  const url=new URL(req.url); if(url.origin!==location.origin)return;
  const fresh=req.mode==='navigate'||/\.(html|json|webmanifest)$/.test(url.pathname)||url.pathname.endsWith('/');
  if(fresh){
    e.respondWith(fetch(req,{cache:'no-cache'}).then(r=>{const cp=r.clone();caches.open(CACHE).then(c=>c.put(req,cp));return r}).catch(()=>caches.match(req).then(r=>r||caches.match('index.html'))));
    return;
  }
  e.respondWith(caches.match(req).then(hit=>hit||fetch(req).then(r=>{if(r.ok){const cp=r.clone();caches.open(CACHE).then(c=>c.put(req,cp))}return r})));
});
