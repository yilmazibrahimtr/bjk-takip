import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const source = await readFile(new URL('../docs/kisisel.js', import.meta.url), 'utf8');

function setup() {
  const headings = ['Tarih', 'Açıklama / işyeri', 'Kategori', 'Tutar (kart para birimi)', 'Para birimi', 'Durum'];
  const expenses = [headings,
    [45658, 'Deneme kaydı', 'Yeme içme', 500, 'KRW', 'Onaylandı'],
    [45658, 'Deneme kaydı', 'Yeme içme', 500, 'KRW', 'Onaylandı'],
    [45658, 'Aktarma', 'Para transferi', 200, 'KRW', 'Onaylandı'],
    [45658, 'Onaysız örnek', 'Yeme içme', 42, 'KRW', 'Onay bekliyor'],
    [45659, 'İkinci kayıt', 'Giyim', 900, 'TRY'],
  ];
  const requests = [], location = { hash: '' };
  const window = { TAMGA: {}, crypto: { randomUUID }, Android: { requestToken: () => window.bjkOnToken('fixture') }, bjkNavigate(route) { location.hash = `#${route}`; } };
  const document = { addEventListener() {} };
  runInNewContext(source, { window, document, location, URL, URLSearchParams, Blob, setTimeout() {}, fetch: async (url, options) => {
    const path = new URL(url);
    if (path.pathname.includes('/upload/')) {
      requests.push(options);
      return { ok: true, json: async () => ({ id: 'fixture' }) };
    }
    const valueRanges = path.searchParams.getAll('ranges').map(range => ({ values: range.startsWith('Harcamalar!') ? expenses : [] }));
    return { ok: true, json: async () => ({ valueRanges }) };
  } });
  return { api: window.BJKP, requests, location };
}

test('the visit linking picker exposes approved expenses without payout or transfer rows', async () => {
  const { api, location } = setup();
  const items = await api.approvedExpenses({ start: '2025', end: '2025-01' });
  assert.equal(items.length, 3);
  assert.equal(new Set(items.map(x => x.id)).size, 3);
  assert.doesNotMatch(JSON.stringify(items), /Onaysız örnek|Aktarma|Kart \/ hesap/);
  const item = items.find(x => x.title === 'İkinci kayıt');
  assert.equal(api.openExpense(item.id), true);
  assert.match(location.hash, /^#finans\/harcamalar\?harcama=h-/);
  assert.match(await api.finans('harcamalar'), /Seçilen harcama[\s\S]*İkinci kayıt/);
});

test('sending a confirmed receipt creates a metadata-and-file multipart Drive request', async () => {
  const { api, requests } = setup();
  assert.throws(() => api.uploadReceiptFile(new Blob(['sample'], { type: 'text/html' })), /fotoğraf ya da PDF/);
  const fixture = Object.assign(new Blob(['fixture PDF'], { type: 'application/pdf' }), { name: 'ornek.pdf' });
  assert.equal(await api.uploadReceiptFile(fixture), 1);
  const request = requests[0];
  assert.match(request.headers['Content-Type'], /^multipart\/related; boundary=tamga_/);
  const body = await request.body.text();
  assert.match(body, /Content-Type: application\/json; charset=UTF-8[\s\S]*ornek.pdf[\s\S]*"parents"[\s\S]*Content-Type: application\/pdf[\s\S]*fixture PDF/);
});
