// Ağ öncelikli önbellek: çevrimdışıyken son görülen veriler açılır.
const C = 'tamga-v36';
const ASSETS = ['./', 'index.html', 'app.js?v=30', 'kisisel.js?v=30', 'style.css?v=30',
  'manifest.webmanifest', 'icon-192.png', 'tamga.js?v=1', 'tamga.css?v=1', 'otag.js?v=2', 'otag.css?v=1',
  'yasam.js?v=1', 'yasam.css?v=1', 'seyir.html', 'seyir.css?v=7', 'seyir.js?v=7',
  'seyir-map-tr.js?v=1', 'seyir-map-world.js?v=1', 'seyir-map.js?v=2', 'seyir-visits.js?v=1',
  'seyir-store.js?v=3', 'seyir-dates.js?v=1', 'seyir-archive.js?v=3',
  'seyir-city-media.js?v=1', 'seyir-city-covers.js?v=1'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(ASSETS))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.origin === location.origin) {
    const key = u.pathname.includes('/data/') ? new Request(u.origin + u.pathname) : e.request;
    e.respondWith(fetch(e.request).then(r => { if (r.ok) { const cp = r.clone(); caches.open(C).then(c => c.put(key, cp)); } return r; })
      .catch(() => caches.match(key).then(r => r || caches.match('index.html'))));
  } else if (/fonts\.(googleapis|gstatic)\.com/.test(u.hostname)) {
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => { const cp = res.clone(); caches.open(C).then(c => c.put(e.request, cp)); return res; })));
  }
});
