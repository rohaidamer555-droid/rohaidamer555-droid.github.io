// My Quran: offline support for the home page and every surah under it.
// Each surah keeps its own saved copies (e.g. 'kahf-shell', 'kahf-audio-v1'); this worker reads from all of them.
importScripts('/namaz.js?v=4','/plan.js?v=1'); // when one of these files changes, raise its number here and in the pages that use it: phones then take the new one at once
const HOME='home-shell';
const CODE=['/namaz.js','/plan.js','/qibla.js','/azaan.js'];
const CORE=['/','/index.html',...CODE,'/namaz-cities.json','/amiri-quran.woff2','/amiri-bold-ar.woff2','/amiri-bold-lat.woff2','/icon-180.png','/icon-192.png','/manifest.webmanifest'];
const SURAH={'surahfatiha':'fat','quran-chapter-2-':'baq','surahkahf':'kahf','surahmaryam':'mar','surahyaseen':'yas','surahrahman':'rah','surahwaqiah':'waq','surahmulk':'mulk','surahmuzzammil':'muz','shortsurahs':'short'};
self.addEventListener('install',e=>{e.waitUntil(caches.open(HOME).then(c=>c.addAll(CORE.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(self.clients.claim())});
self.addEventListener('fetch',e=>{
  const req=e.request,url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==location.origin)return;
  const top=url.pathname.split('/')[1]||'';
  const k=SURAH[top];
  const isHome=!k&&(url.pathname==='/'||CORE.includes(url.pathname));
  if(!k&&!isHome)return; // leave other sites on this address (such as the quizzes) alone
  const store=k?k+'-shell':HOME;
  if(k&&/\.mp3$/.test(url.pathname)){
    e.respondWith(caches.match(req,{ignoreSearch:true}).then(hit=>hit||fetch(req).then(r=>{if(r.ok&&r.status===200){const cp=r.clone();caches.open(k+'-audio-v1').then(c=>c.put(url.pathname,cp))}return r})));
    return;
  }
  const code=CODE.includes(url.pathname);
  if(req.mode==='navigate'||code){
    // pages, and the code they need: fresh when online (so new things show at once), saved copy when offline
    e.respondWith(fetch(req).then(r=>{if(r.ok&&r.status===200){const cp=r.clone();caches.open(store).then(c=>c.put(code?url.pathname:req,cp))}return r})
      .catch(()=>caches.match(req,{ignoreSearch:true}).then(hit=>hit||caches.match(k?'/'+top+'/index.html':'/index.html'))));
    return;
  }
  e.respondWith(caches.match(req,{ignoreSearch:true}).then(hit=>{
    const net=fetch(req).then(r=>{if(r.ok&&r.status===200){const cp=r.clone();caches.open(store).then(c=>c.put(req,cp))}return r})
      .catch(()=>hit||(req.mode==='navigate'?caches.match(k?'/'+top+'/index.html':'/index.html'):Response.error()));
    return hit||net;
  }));
});
// namaz alerts: show each one as it arrives, and open the app when it is tapped
self.addEventListener('push',e=>e.waitUntil(Namaz.arrived(e)));
self.addEventListener('pushsubscriptionchange',e=>e.waitUntil(Namaz.check(self.registration).catch(()=>{})));
self.addEventListener('notificationclick',e=>{
  const azaan=e.notification.data;e.notification.close(); // set when a tap should play the azaan: {k: which namaz, t: its time}
  const note=azaan?caches.open('namaz-data').then(c=>c.put('/azaan-tap.json',new Response(JSON.stringify(azaan)))).catch(()=>{}):0; // azaan.js reads it
  const mine=c=>{const t=new URL(c.url).pathname.split('/')[1]||'';return !t||t==='index.html'||!!SURAH[t]};
  const show=self.clients.matchAll({type:'window',includeUncontrolled:true}).then(w=>{
    const c=w.find(mine);if(!c)return self.clients.openWindow('/');
    if(azaan)c.postMessage({azaan:'tap'});return c.focus();
  });
  e.waitUntil(Promise.all([note,show]));
});
