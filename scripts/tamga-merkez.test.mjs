import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import '../docs/tamga-merkez.js';
import '../docs/otag.js';
import '../docs/tamga-divan.js';

const { hub, otagSummary } = globalThis.TAMGA;
globalThis.TAMGA.content = {
  sectionLinks: route => route === 'arac' ? [['arac/giderler', 'Yakıt ve giderler'], ['arac/yol', 'Yol tarifi']] : [],
};

test('finds Turkish sections and saves or removes only known screen shortcuts', () => {
  const state = new Map();
  globalThis.localStorage = { getItem: key => state.get(key), setItem: (key, value) => state.set(key, value) };
  assert.deepEqual(hub.filtered('YAKIT').map(row => row.route), ['arac', 'arac/giderler']);
  assert.equal(hub.togglePin('https://example.com'), false);
  assert.equal(hub.togglePin('arac/yol'), true);
  assert.match(hub.favoriteRows(), /data-go="arac\/yol"/);
  assert.equal(hub.togglePin('arac/yol'), true);
  assert.doesNotMatch(hub.favoriteRows(), /data-go="arac\/yol"/);
});

test('shows today’s meetings and both fixtures until their Seoul time has passed', () => {
  const now = new Date('2026-12-07T00:00:00Z');
  const appointment = { title: 'Özel görüşme', due: '2026-12-07', time: '08:30', end: '09:30', source: 'VAKANÜVİS', route: 'ajanda/takvim' };
  const past = { ...appointment, title: 'Eski', end: '08:59' };
  const tomorrow = { ...appointment, title: 'Yarın', due: '2026-12-08' };
  const match = { sport: 'f', opp: 'Rakip', date: '2026-12-07T11:00:00Z', timed: true };
  const basketball = { ...match, sport: 'b', opp: 'Diğer rakip' };
  const finished = { ...match, date: '2026-12-06T23:55:00Z' };
  const rows = otagSummary([appointment, appointment, past, tomorrow], 2, [basketball, match, finished], true, now);
  assert.equal(rows[0].inProgress, true);
  assert.deepEqual(rows.map(row => [row.route, row.title]), [
    ['ajanda/takvim', 'Takvim hatırlatması'], ['finans/onay', '2 kayıt onay bekliyor'],
    ['b-fikstur', 'Diğer rakip'], ['f-fikstur', 'Rakip'],
  ]);
});

test('prepares shared HTTPS links for review and rejects embedded credentials', () => {
  assert.equal(hub.findSharedUrl('Örnek başlık (https://example.com/haber?x=1).'), 'https://example.com/haber?x=1');
  assert.equal(hub.findSharedUrl('https://isim:parola@example.com/'), '');
  assert.equal(hub.findSharedUrl('javascript:alert(1) http://example.com'), '');
  assert.equal(hub.safeUrl('https://example.com/x#y'), 'https://example.com/x#y');
});

test('lists the thirteen Kurultay cards with bespoke artwork and the current section', () => {
  const html = hub.menuRows('sporxtakibi', '');
  assert.equal([...html.matchAll(/<li>/g)].length, 13);
  assert.doesNotMatch(html, /data-go="otag"/);
  assert.equal([...html.matchAll(/aria-current="page"/g)].length, 1);
  assert.match(html, /data-go="spor"[^>]*aria-current="page"/);
  assert.match(html, /data-go="bilge"[\s\S]*?img\/kurultay\/bilge-acik\.webp[\s\S]*?img\/kurultay\/bilge-koyu\.webp[\s\S]*?BÖRÜ AI/);
  assert.match(html, /data-go="kunye"[\s\S]*?img\/kurultay\/kunye-acik\.webp[\s\S]*?img\/kurultay\/kunye-koyu\.webp[\s\S]*?ACUN/);
  assert.equal([...html.matchAll(/img\/kurultay\/[\w-]+\.webp/g)].length, 24);
  assert.match(html, /data-go="ulak"[\s\S]*?img\/simge\/ulak.webp[\s\S]*?ULAK/);
  assert.doesNotMatch(html, /img\/(?:ikon|otag-v11)\/|kabuk-kart-cip|kabuk-yon/);
  assert.match(hub.routeArt('sporxtakibi'), /simge\/x.webp/);
  assert.match(hub.routeArt('f-transfer'), /simge\/futbol.webp/);
  assert.match(hub.routeArt('finans/harcamalar?harcama=1'), /simge\/finans.webp/);
  assert.match(hub.menuRows('transfer', 'b'), /data-go="spor"[^>]*aria-current="page"/);
});

test('lays out labeled section cards in one grid and preserves filtering', async () => {
  const html = hub.menuRows('seyahat', '');
  assert.match(html, /Sık kullanılanlar[\s\S]*data-go="ekle"[\s\S]*<ul class="kabuk-menu-izgara">/);
  assert.match(hub.menuRows('seyahat', '', 'yakıt'), /Alt başlıklar[\s\S]*data-go="arac\/giderler"/);
  assert.match(html, /data-go="seyahat"[^>]*aria-current="page">[\s\S]*?<strong>SEYİR<\/strong><small>Seyahat atlası<\/small>/);
  const filtered = hub.menuRows('seyahat', '', 'belgeler');
  assert.match(filtered, /data-go="kasa"/);
  assert.doesNotMatch(filtered, /data-go="seyahat"/);
  const index = await readFile(new URL('../docs/index.html', import.meta.url), 'utf8');
  assert.equal([...index.matchAll(/data-merkez-menu aria-label="Kurultay menüsünü aç"\s+aria-controls="merkez-menu"[^>]*><img class="kabuk-menu-amblem" src="icon-192\.png\?v=2"/g)].length, 2);
  assert.match(index, /data-go="otag" aria-label="OTAĞ — ana sayfa">\s+<img src="img\/otag-v30\/otag-diorama.webp"/);
  assert.match(index, /aria-label="Kurultayda ara" placeholder="Kurultayda ara"/);
  assert.doesNotMatch(index, /kabuk-ust-ara/);
});

test('OTAĞ answers now, approvals and today in a slim layout with both clocks and a weather strip', async () => {
  const html = globalThis.TAMGA.otag();
  assert.match(html, /class="otag5-bar"[\s\S]*?id="otag-baslik">OTAĞ<[\s\S]*?class="otag5-saatler"/);
  assert.deepEqual([...html.matchAll(/data-clk="([^"]+)"/g)].map(match => match[1]), ['Asia/Seoul', 'Europe/Istanbul']);
  assert.match(html, /data-otag-hava[\s\S]*?data-otag-baglam[\s\S]*?data-otag-today[\s\S]*?data-otag-gosterge[\s\S]*?data-otag-ahval/);
  const image = await readFile(new URL('../docs/img/otag-v30/otag-diorama.webp', import.meta.url));
  assert.equal(image.toString('ascii', 8, 16), 'WEBPVP8X');
  assert.doesNotMatch(html, /data-otag-week-days|data-favorite-list|data-subscription-agenda|merkez-otag-moduller/);
});

test('OTAĞ parts: approval breakdown, next item, done marks and period title', () => {
  const P = globalThis.TAMGA.otagParca;
  assert.equal(P.onayDagilim(3, { Harcama: 2, Transfer: 1 }, 1, 0), '4 kayıt: 2 fiş, 1 havale, 1 randevu');
  assert.equal(P.onayDagilim(0, {}, 0, 0), '');
  const now = new Date('2026-12-12T01:30:00Z'); // Seul 10:30
  const rows = [
    { due: '2026-12-12', time: '09:00', end: '10:00', title: 'Sabah toplantısı', route: 'ajanda/takvim', kind: 'randevu' },
    { due: '2026-12-12', time: '14:00', title: 'Kontrol', route: 'ajanda/takvim', kind: 'randevu' },
    { due: '2026-12-13', time: '11:00', title: 'Yarın', route: 'ajanda/takvim', kind: 'randevu' },
  ];
  const s = P.siradaki(rows, now);
  assert.equal(s.row.title, 'Kontrol'); assert.equal(s.kalan, 210);
  assert.deepEqual(P.gunAkisi(rows, now).map(r => [r.title, r.bitti]), [['Sabah toplantısı', true], ['Kontrol', false]]);
  assert.equal(P.siradaki(rows.slice(0, 1), now), null);
  assert.equal(P.siradaki([rows[0], rows[2]], now).row.title, 'Yarın');
  assert.equal(P.donem(now)[1], 'Günü planla');
  assert.equal(P.donem(new Date('2026-12-12T10:00:00Z'))[1], 'Günü kapat, yarına bak');
  assert.equal(P.renderGosterge([]), '');
  assert.equal(P.kalanYazi(135), '2 sa 15 dk sonra');
});

test('limits OTAĞ favorites to ten subsection shortcuts', () => {
  const memory = new Map([['tamga:merkez:v1', JSON.stringify({ pins: [] })]]);
  globalThis.localStorage = { getItem: key => memory.get(key), setItem: (key, value) => memory.set(key, value) };
  const sectionLinks = globalThis.TAMGA.content.sectionLinks;
  globalThis.TAMGA.content.sectionLinks = route => route === 'arac' ? Array.from({ length: 11 }, (_, i) => ['arac/alt-' + i, 'Alt ' + i]) : [];
  try {
    assert.equal(hub.togglePin('arac'), false);
    assert.equal(hub.togglePin('link:https://drive.google.com/drive/my-drive'), false);
    for (let i = 0; i < 10; i++) assert.equal(hub.togglePin('arac/alt-' + i), true);
    assert.equal(hub.togglePin('arac/alt-10'), false);
    assert.equal((hub.favoriteRows().match(/data-go=/g) || []).length, 10);
    const shortcuts = hub.menuRows('arac', '').split('<ul class="kabuk-menu-izgara">')[0];
    assert.match(shortcuts, /data-go="arac\/alt-9"/);
    assert.equal((shortcuts.match(/data-go="arac\/alt-/g) || []).length, 5);
    assert.equal(hub.preferences().pins.length, 10);
  } finally { globalThis.TAMGA.content.sectionLinks = sectionLinks; }
});

test('saves Kurultay shortcut selection and order separately from OTAĞ favorites', () => {
  const favoritesKey = 'tamga:merkez:v1';
  const original = JSON.stringify({ pins: ['arac/yol', 'arac/giderler', 'f-transfer'], privatePreview: true });
  const storage = new Map([[favoritesKey, original]]);
  globalThis.localStorage = { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) };
  assert.deepEqual(hub.menuShortcutRoutes(), ['arac/yol', 'arac/giderler', 'f-transfer']);
  assert.equal(hub.saveMenuShortcuts(['f-transfer', 'finans/onay', 'arac/yol']), true);
  const shortcuts = hub.menuRows('arac', '').split('<ul class="kabuk-menu-izgara">')[0];
  assert.deepEqual([...shortcuts.matchAll(/data-go="([^"]+)"/g)].map(match => match[1]), ['ekle', 'f-transfer', 'finans/onay', 'arac/yol']);
  assert.equal(storage.get(favoritesKey), original);
  assert.equal(hub.saveMenuShortcuts(['arac/yol', 'arac/yol']), false);
  assert.equal(hub.saveMenuShortcuts(['https://example.test']), false);
  assert.equal(hub.togglePin('arac/yol'), true);
  assert.deepEqual(hub.menuShortcutRoutes(), ['f-transfer', 'finans/onay', 'arac/yol']);
  assert.deepEqual(hub.preferences().pins, ['arac/giderler', 'f-transfer']);
  assert.equal(hub.saveMenuShortcuts([]), true);
  assert.deepEqual(hub.menuShortcutRoutes(), []);
});

test('reorders existing OTAĞ favorites without changing the effective Kurultay order', () => {
  const pins = ['arac/yol', 'arac/giderler', 'f-transfer'];
  const memory = new Map([['tamga:merkez:v1', JSON.stringify({ pins, privatePreview: true })]]);
  globalThis.localStorage = { getItem: key => memory.get(key), setItem: (key, value) => memory.set(key, value) };
  assert.equal(hub.saveFavoriteOrder(['arac/yol', 'arac/yol', 'f-transfer']), false);
  assert.equal(hub.saveFavoriteOrder(['finans/onay', 'arac/yol', 'f-transfer']), false);
  assert.deepEqual(hub.preferences().pins, pins);
  const reordered = ['f-transfer', 'arac/yol', 'arac/giderler'];
  assert.equal(hub.saveFavoriteOrder(reordered), true);
  assert.deepEqual(hub.preferences().pins, reordered);
  assert.deepEqual([...hub.favoriteRows().matchAll(/data-go="([^"]+)"/g)].map(match => match[1]), reordered);
  assert.deepEqual(hub.menuShortcutRoutes(), pins);
  const custom = ['finans/onay', 'arac/yol'];
  assert.equal(hub.saveMenuShortcuts(custom), true);
  assert.equal(hub.saveFavoriteOrder(pins), true);
  assert.deepEqual(hub.menuShortcutRoutes(), custom);
  assert.equal(hub.preferences().privatePreview, true);
});

test('builds a life timeline with distinct visits and exports only selected dated metadata', () => {
  const { timelineRows, summaryHTML } = globalThis.TAMGA.akis;
  const rows = timelineRows([
    { id: 'career', scope: 'kunye/meslek', values: { title: '<Görev>', date: '2024-06', note: 'Özel not' } },
    { id: 'health', scope: 'saglik/tahliller', values: { title: 'Hassas kayıt', date: '2024-06-08' } },
  ], [
    { id: 'a-2019', city: 'Atina', country: 'Yunanistan', start: '2019' },
    { id: 'a-2024', city: 'Atina', country: 'Yunanistan', start: '2024-05' },
  ]);
  assert.deepEqual(rows.map(row => [row.key, row.date]), [['arsiv:career', '2024-06'], ['seyir:a-2024', '2024-05'], ['seyir:a-2019', '2019']]);
  assert.match(rows[1].route, /ziyaret=a-2024/);
  const report = summaryHTML('2024', [rows[0]]);
  assert.match(report, /&lt;Görev&gt;[\s\S]*Haziran 2024/);
  assert.doesNotMatch(report, /Atina|Özel not|Hassas kayıt/);
});

test('applies theme before rendering and keeps the selection on restart', async () => {
  const script = await readFile(new URL('../docs/tamga-tema.js', import.meta.url), 'utf8');
  const values = new Map();
  const native = [];
  let meta;
  const launch = () => {
    const root = { localStorage: { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) },
      document: { documentElement: { dataset: {} }, querySelector: () => ({ setAttribute: (key, value) => { if (key === 'content') meta = value; } }) },
      Android: { setAppearance: light => native.push(light) } };
    runInNewContext(script, root);
    return root;
  };
  const root = launch();
  assert.equal(root.document.documentElement.dataset.theme, 'dark');
  assert.equal(root.TAMGA.theme.set('light'), true);
  assert.equal(meta, '#f1f3f9');
  assert.equal(root.TAMGA.theme.set('unknown'), false);
  assert.equal(launch().document.documentElement.dataset.theme, 'light');
  assert.deepEqual(native, [false, true, true]);
});

test('installs each web asset once and retains caches owned by other apps', async () => {
  const worker = await readFile(new URL('../docs/sw.js', import.meta.url), 'utf8');
  const handlers = {};
  let installed, active;
  const removed = [];
  runInNewContext(worker, {
    self: { addEventListener: (name, handler) => { handlers[name] = handler; },
      skipWaiting() {}, clients: { claim: async () => {} } },
    caches: {
      open: async name => { active = name; return { addAll: async assets => { installed = assets; } }; },
      keys: async () => [active, 'tamga-v1', 'kafkas-kartali'],
      delete: async key => { removed.push(key); },
    },
  });
  let waiting;
  const event = { waitUntil: promise => { waiting = promise; } };
  handlers.install(event);
  await waiting;
  assert.equal(installed.length, new Set(installed).size);
  const index = await readFile(new URL('../docs/index.html', import.meta.url), 'utf8');
  const versionedFiles = [...index.matchAll(/(?:src|href)="([a-z0-9.-]+\.(?:js|css|webmanifest)\?v=\d+)"/g)].map(match => match[1]);
  assert.equal(versionedFiles.filter(asset => asset.includes('.css?')).length, 7); // + garaj-estetik.css (2.59)
  assert.ok(versionedFiles.some(asset => /^tamga-tokens\.css\?v=\d+$/.test(asset)));
  for (const asset of [...versionedFiles, 'img/otag-v30/otag-diorama.webp', 'fonts/bricolage-latin-variable.woff2', 'icon-192.png?v=2']) {
    assert.equal(installed.includes(asset), true, asset);
  }
  const standalone = await readFile(new URL('../docs/seyir.html', import.meta.url), 'utf8');
  for (const [, asset] of standalone.matchAll(/href="([^"?]+\.css\?v=\d+)"/g)) {
    assert.ok(installed.includes(asset), asset);
    await readFile(new URL('../docs/' + asset, import.meta.url));
  }
  const icons = installed.filter(asset => asset.startsWith('img/simge/'));
  assert.equal(icons.length, 18);
  assert.ok(icons.includes('img/simge/ulak.webp'));
  assert.equal(installed.some(asset => asset.startsWith('img/otag-v11/')), false);
  for (const asset of icons) {
    const image = await readFile(new URL('../docs/' + asset, import.meta.url));
    if (image.toString('ascii', 8, 16) === 'WEBPVP8X') {
      assert.ok(image[20] & 0x10, asset);
      assert.equal(image.readUIntLE(24, 3) + 1, 512, asset);
      assert.equal(image.readUIntLE(27, 3) + 1, 512, asset);
      continue;
    }
    assert.equal(image.toString('ascii', 8, 16), 'WEBPVP8L', asset);
    assert.equal(image[20], 0x2f, asset);
    const dimensionsAndAlpha = image.readUInt32LE(21);
    assert.ok(dimensionsAndAlpha & (1 << 28), asset);
    assert.equal((dimensionsAndAlpha & 0x3fff) + 1, 512, asset);
    assert.equal(((dimensionsAndAlpha >>> 14) & 0x3fff) + 1, 512, asset);
  }
  handlers.activate(event);
  await waiting;
  assert.deepEqual(removed, ['tamga-v1']);
});
