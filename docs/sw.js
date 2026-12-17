// Ağ öncelikli önbellek: çevrimdışıyken son görülen veriler açılır.
const C = 'tamga-v235';
const ASSETS = ['tamga-tokens.css?v=3', 'tamga-kabuk.css?v=12', 'seyir.css?v=11', 'spor.css?v=30', 'tamga-bilesen.css?v=24', 'tamga-moduller.css?v=31', './', 'index.html', 'amblem-3d.js?v=1', 'serencebey-kart.js?v=4', 'app.js?v=79', 'kisisel.js?v=109', 'garaj-estetik.css?v=2', 'manifest.webmanifest?v=3', 'icon-192.png?v=2', 'icon-512.png?v=2', 'tamga.js?v=8', 'img/tamga-amblem.png', 'img/tamga-yazi.png', 'img/otag/boru-banner.webp', 'img/otag/borui.webp', 'img/otag/otag.webp', 'img/otag/kunye.webp', 'img/otag/boru-genis.webp', 'img/otag/ajanda.webp', 'img/otag/gundem.webp', 'img/otag/spor.webp', 'img/otag/ocak.webp', 'img/otag/saglik.webp', 'img/otag/seyahat.webp', 'img/otag/arac.webp', 'img/otag/finans.webp', 'img/otag/kasa.webp', 'img/otag/notlar.webp', 'img/0d7efc1766c9d8-96.png', 'img/ikon/spor.png', 'img/ikon/gundem.png', 'img/ikon/finans.png', 'img/ikon/arac.png', 'img/ikon/saglik.png', 'img/ikon/ajanda.png', 'img/ikon/kasa.png', 'img/ikon/ocak.png', 'img/ikon/seyahat.png', 'img/ikon/notlar.png', 'img/ikon/bilge.png', 'img/ikon/futbol.png', 'img/ikon/basket.png', 'img/ikon/sporhaber.png', 'img/ikon/x.png', 'img/ikon/kur.png', 'hava.js?v=2', 'otag.js?v=39', 'basketbol-adlari.js?v=1', 'spor.js?v=22', 'radar-gecmisi.js?v=2', 'radar-arama.js?v=10', 'radar-profili.js?v=6',
  'x-takibi.js?v=2', 'data/x-takibi.json',
  'defterdar-ekstre.js?v=7', 'duzenli-liste.js?v=8',
  'img/radar/sofascore.png', 'img/radar/transfermarkt.png', 'img/radar/capology.jpg', 'img/radar/datamb.jpg',
  'img/radar/euroleague.png', 'img/radar/realgm.png', 'img/radar/hoopmarkt.svg',
  'img/haber/uefa.svg', 'img/haber/tff.png', 'img/haber/ortacizgi.png',
  'img/haber/kartalrecord.png', 'img/haber/bein.svg', 'img/haber/nba.svg', 'img/haber/cbssports.svg',
  'yerel-arsiv.js?v=3', 'yedek-sifre.js?v=1', 'yerel-indirme.js?v=1', 'alt-basliklar.js?v=34', 'yol.js?v=2', 'boru-belge.js?v=6', 'boru-motor.js?v=13', 'kunye-birlesik.js?v=2', 'kunye-gorunum.js?v=3', 'takvim-kategori.js?v=4', 'logo-secim.js?v=4', 'img/takvim/buyukelci.png', 'img/takvim/birlikte.png', 'img/takvim/elcilik.png', 'img/takvim/atase.png', 'img/takvim/sahsi.png', 'img/takvim/doktor.png', 'img/takvim/gebelik.png', 'img/takvim/futbol.png', 'img/takvim/basketbol.png', 'img/lig/superlig.png', 'img/lig/uel.png', 'img/lig/superlig-beyaz.png', 'img/lig/uel-beyaz.png', 'img/lig/euroleague.png', 'img/lig/tbf.png', 'img/yurt/ogrenim.webp', 'img/yurt/atama.webp', 'img/yurt/yerler.webp', 'img/yurt/yurtdisi.webp', 'img/yurt/aldigim.webp', 'img/yurt/verdigim.webp', 'img/yurt/koordinator.webp', 'img/yurt/toplanti.webp', 'img/yurt/akis.webp', 'img/yurt/devlet.webp', 'img/odeme/ev.webp', 'img/odeme/apartman.webp', 'img/odeme/gaz.webp', 'img/odeme/internet.webp', 'img/odeme/sigorta.webp', 'img/odeme/kart.webp', 'img/odeme/abonelik.webp', 'img/harcama/market.webp', 'img/harcama/food.webp', 'img/harcama/car.webp', 'img/harcama/transport.webp', 'img/harcama/coffee.webp', 'img/harcama/utilities.webp', 'img/harcama/clothes.webp', 'img/harcama/tech.webp', 'img/harcama/care.webp', 'img/harcama/sport.webp', 'img/harcama/leisure.webp', 'img/harcama/gift.webp', 'img/harcama/other.webp', 'img/harcama/health.webp', 'data/devlet-kapisi.json?v=1', 'img/okul/hacettepe.png', 'img/okul/polis-akademisi.png', 'img/rutbe/komiser-yardimcisi.png', 'img/rutbe/komiser.png', 'img/rutbe/baskomiser.png', 'img/rutbe/emniyet-amiri.png', 'seul-radar.js?v=1', 'tamga-icerik.js?v=52', 'yerel-yedek.js?v=2', 'marka.js?v=2', 'xlsx-mini.js?v=1', 'saglik-aktivite.js?v=4', 'tarihte-bugun.js?v=1', 'widget-veri.js?v=22', 'tamga-merkez.js?v=121', 'tamga-bolum.js?v=12', 'boru-baloncuk.js?v=1', 'tamga-tema.js?v=3', 'tamga-oda.js?v=6', 'img/otag-v30/otag-diorama.webp', 'fonts/bricolage-latin-variable.woff2', 'fonts/bricolage-latin-ext-variable.woff2', 'tamga-divan.js?v=10', 'tamga-ara.js?v=13',
  'img/simge/ajanda.webp', 'img/simge/finans.webp', 'img/simge/arac.webp', 'img/simge/saglik.webp', 'img/simge/seyahat.webp', 'img/simge/gundem.webp',
  'img/simge/spor.webp', 'img/simge/ocak.webp', 'img/simge/kasa.webp', 'img/simge/notlar.webp', 'img/simge/kunye.webp', 'img/simge/bilge.webp',
  'tamga-ulak.js?v=3',
  ...['ajanda', 'finans', 'arac', 'saglik', 'seyahat', 'gundem', 'spor', 'ocak', 'kasa', 'notlar', 'bilge', 'kunye']
    .flatMap(route => ['acik', 'koyu'].map(theme => `img/kurultay/${route}-${theme}.webp`)),
  'img/f6b6a2a0aca5a9-96.png', 'img/kulup/barcelona.png', 'img/kulup/bayerleverkusen.png', 'img/kulup/caykurrizespor.png', 'img/kulup/celtic.png', 'img/kulup/corum.png', 'img/kulup/crystalpalace.png', 'img/kulup/dynamomalzenice.jpeg', 'img/kulup/fcsb.png', 'img/kulup/galatasaray.png', 'img/kulup/gaziantep.png', 'img/kulup/goztepe.png', 'img/kulup/hapoelbeer.png', 'img/kulup/hradeckralove.png', 'img/kulup/kaunozalgiris.png', 'img/kulup/marseille.png', 'img/kulup/midtjylland.png', 'img/kulup/omonia.png', 'img/kulup/samsunspor.png', 'img/kulup/spartaktrnava.png', 'img/kulup/tsghoffenheim.png', 'img/kulup/unionstgilloise.png',
  'img/simge/futbol.webp', 'img/simge/basket.webp', 'img/simge/sporhaber.webp', 'img/simge/x.webp', 'img/simge/fis.webp', 'img/simge/ulak.webp',
  'fonts/inter-latin-variable.woff2', 'fonts/inter-latin-ext-variable.woff2', 'fonts/manrope-latin-variable.woff2', 'fonts/manrope-latin-ext-variable.woff2', 'img/otag/garaj-arac.webp', 'fonts/archivo-latin-400-normal.woff2', 'fonts/archivo-latin-ext-400-normal.woff2', 'fonts/archivo-latin-500-normal.woff2', 'fonts/archivo-latin-ext-500-normal.woff2', 'fonts/archivo-latin-600-normal.woff2', 'fonts/archivo-latin-ext-600-normal.woff2', 'fonts/archivo-latin-700-normal.woff2', 'fonts/archivo-latin-ext-700-normal.woff2', 'fonts/montserrat-latin-600-normal.woff2', 'fonts/montserrat-latin-ext-600-normal.woff2', 'fonts/montserrat-latin-700-normal.woff2', 'fonts/montserrat-latin-ext-700-normal.woff2', 'fonts/montserrat-latin-800-normal.woff2', 'fonts/montserrat-latin-ext-800-normal.woff2', 'yasam.js?v=7', 'seyir.html', 'seyir.js?v=13',
  'seyir-map-tr.js?v=1', 'seyir-map-world.js?v=1', 'seyir-map.js?v=3', 'seyir-visits.js?v=2',
  'seyir-store.js?v=6', 'seyir-dates.js?v=1', 'seyir-archive.js?v=5', 'seyir-dosya.js?v=1',
  'seyir-city-media.js?v=2', 'seyir-city-covers.js?v=2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(ASSETS))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('tamga-v') && key !== C)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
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
