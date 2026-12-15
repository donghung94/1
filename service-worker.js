const CACHE_NAME = 'dh-quiz-v44';
self.addEventListener('install', e=>{
  e.waitUntil(caches.open(CACHE_NAME).then(c=>c.addAll([
    './index.html','./index-food.html','./index-xay-dung.html','./exam.html','./style.css','./paper.css','./paper.js','./exam.js','./answer-vi.js','./questions.js','./manifest.json','./icon-192.png','./icon-512.png','./login.html','./i18n.js','./language.html','./premium.html','./dang-ky.html','./tu-vung.html','./vocab-data.js','./vocab-food.html','./vocab-food.js','./my-questions.html','./guide.html','./prometric.html','./tai-lieu.html'
  ])).then(()=>self.skipWaiting()));
});
self.addEventListener('activate', e=>{
  e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE_NAME).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch', e=>{
  if(e.request.method!=='GET') return;
  e.respondWith(fetch(e.request).then(r=>{
    const clone = r.clone();
    caches.open(CACHE_NAME).then(c=>c.put(e.request, clone));
    return r;
  }).catch(()=>caches.match(e.request)));
});
