import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import '../docs/tamga-merkez.js';
import '../docs/otag.js';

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

test('limits daily items, skips duplicates and hides private titles without dropping routes', () => {
  const now = new Date(2026, 11, 7, 9);
  const appointment = { title: 'Özel görüşme', due: '2026-12-07', time: '10:00', source: 'VAKANÜVİS', route: 'ajanda/takvim' };
  const health = { title: 'Özel sağlık kaydı', due: '2026-12-08', route: 'saglik/program' };
  const late = { title: 'Eski', due: '2026-11-10', route: 'ajanda/takvim' };
  const match = { sport: 'f', opp: 'Rakip', date: new Date(2026, 11, 7, 22).toISOString() };
  const rows = otagSummary([appointment, appointment, health, late], 2, [match], true, now);
  assert.deepEqual(rows.map(row => [row.route, row.title]), [
    ['finans/onay', '2 kayıt onay bekliyor'], ['ajanda/takvim', 'Takvim hatırlatması'], ['saglik/program', 'Sağlık hatırlatması'],
  ]);
  assert.deepEqual(otagSummary([], null, [match], false, now).map(row => row.route), ['f-fikstur']);
});

test('prepares shared HTTPS links for review and rejects embedded credentials', () => {
  assert.equal(hub.findSharedUrl('Örnek başlık (https://example.com/haber?x=1).'), 'https://example.com/haber?x=1');
  assert.equal(hub.findSharedUrl('https://isim:parola@example.com/'), '');
  assert.equal(hub.findSharedUrl('javascript:alert(1) http://example.com'), '');
  assert.equal(hub.safeUrl('https://example.com/x#y'), 'https://example.com/x#y');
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
  assert.equal(installed.includes('tamga-codex.css?v=1'), true);
  assert.equal(installed.includes('tamga-merkez.js?v=1'), true);
  handlers.activate(event);
  await waiting;
  assert.deepEqual(removed, ['tamga-v1']);
});
