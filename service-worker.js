const CACHE_NAME = 'dh-quiz-v53';
self.addEventListener('install', e=>{
  e.waitUntil(caches.open(CACHE_NAME).then(c=>c.addAll([
    './index.html','./index-food.html','./index-xay-dung.html','./exam.html','./style.css','./paper.css','./paper.js','./exam.js','./answer-vi.js','./questions.js','./manifest.json','./icon-192.png','./icon-512.png','./login.html','./i18n.js','./language.html','./premium.html','./dang-ky.html','./tu-vung.html','./vocab-data.js','./vocab-food.html','./vocab-food.js','./my-questions.html','./guide.html','./prometric.html','./tai-lieu.html','./push.js'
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

/* ===== Web Push (thêm 2026-12-15) — payload JSON {title,body,url,icon?} =====
   Giữ nguyên cache offline ở trên; 2 handler này chỉ lo thông báo. */
self.addEventListener('push', e=>{
  let data = {};
  try { data = e.data ? e.data.json() : {}; }
  catch (err) { data = { body: e.data ? e.data.text() : '' }; }
  const title = data.title || 'Tokutei Gino';
  const options = {
    body: data.body || '',
    icon: data.icon || 'icon-192.png',
    badge: 'icon-192.png',
    data: { url: data.url || 'chat.html' }
  };
  e.waitUntil(self.registration.showNotification(title, options));
});
self.addEventListener('notificationclick', e=>{
  e.notification.close();
  const target = new URL((e.notification.data && e.notification.data.url) || 'chat.html',
                         self.registration.scope);
  // Chi mo trang cung origin (payload la khong keo nguoi dung di noi khac)
  const url = target.origin === self.location.origin
    ? target.href : new URL('chat.html', self.registration.scope).href;
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list=>{
    for (const c of list) {
      if (c.url === url && 'focus' in c) return c.focus();
    }
    // Co cua so app dang mo thi dieu huong cua so do, khong mo tab thua
    for (const c of list) {
      if (c.url.startsWith(self.registration.scope) && 'navigate' in c) {
        return c.navigate(url).then(w=>w && w.focus());
      }
    }
    return clients.openWindow(url);
  }));
});
/* Trinh duyet cap lai subscription (hiem): dang ky lai bang cung
   applicationServerKey cu va bao trang dang mo luu len Firestore
   (SW khong co phien dang nhap nen khong tu ghi duoc). */
self.addEventListener('pushsubscriptionchange', e=>{
  const key = e.oldSubscription && e.oldSubscription.options
    && e.oldSubscription.options.applicationServerKey;
  if (!key) return;
  e.waitUntil(self.registration.pushManager
    .subscribe({ userVisibleOnly: true, applicationServerKey: key })
    .then(sub=>clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then(list=>list.forEach(c=>c.postMessage({
        type: 'tk-push-subscription-changed', subscription: sub.toJSON()
      }))))
    .catch(()=>{}));
});
