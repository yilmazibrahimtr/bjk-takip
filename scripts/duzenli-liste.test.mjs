import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { sonraki, taksitPlani, normalize, FORMAT } = require('../docs/duzenli-liste.js');

test('next payment date follows the day of month, month length and first payment', () => {
  assert.equal(sonraki({ gun: 24, durum: 'aktif' }, '2026-12-13'), '2026-12-24');
  assert.equal(sonraki({ gun: 10, durum: 'aktif' }, '2026-12-13'), '2027-01-10');
  assert.equal(sonraki({ gun: 'son', durum: 'aktif' }, '2027-02-03'), '2027-02-28');
  assert.equal(sonraki({ gun: 31, durum: 'aktif' }, '2026-11-05'), '2026-11-30');
  assert.equal(sonraki({ gun: 6, durum: 'aktif', ilk: '2027-01-06' }, '2026-12-13'), '2027-01-06');
  assert.equal(sonraki({ gun: 13, durum: 'aktif' }, '2026-12-13'), '2026-12-13');
  assert.equal(sonraki({ gun: 23, durum: 'iptal' }, '2026-12-13'), '');
});

test('import file is validated and refuses card or account numbers', () => {
  const ok = normalize({ format: FORMAT, items: [{ id: 'kira', ad: 'Kira', tur: 'ev', tutar: 1650000, gun: 10, kaynak: 'Woori hesabı', simge: 'ev' }] });
  assert.equal(ok[0].durum, 'aktif');
  assert.throws(() => normalize({ format: FORMAT, items: [{ id: 'x', ad: 'Kart', tur: 'kart', gun: 5, kaynak: '1234 5678 9012 3456' }] }), /geçersiz/);
  assert.throws(() => normalize({ format: FORMAT, items: [{ id: 'x', ad: 'A', tur: 'ev', gun: 32 }] }), /gün/);
  assert.throws(() => normalize({ format: 'baska', items: [] }), /TAMGA/);
  assert.throws(() => normalize({ format: FORMAT, items: [{ id: 'a', ad: 'A', tur: 'ev', gun: 1 }, { id: 'a', ad: 'B', tur: 'ev', gun: 2 }] }), /yinelenen/);
});

test('phone bill: last bill vs average, subscriptions inside the bill and device instalment countdown', async () => {
  const { fatura } = require('../docs/duzenli-liste.js');
  const [skt] = normalize({ format: FORMAT, items: [{ id: 'tel', ad: 'Telefon', tur: 'ev', gun: 12, tarife: 'Tarife A',
    gecmis: [{ ay: '2026-09', tutar: 100000 }, { ay: '2026-10', tutar: 80000 }],
    icerik: [{ ad: 'Abonelik', tutar: 30000, ay: '2026-11' }], taksit: { aylik: 20000, bitis: '2027-06' } }] });
  const f = fatura(skt, '2026-12-13');
  assert.equal(f.son.tutar, 80000);
  assert.equal(f.ort, 90000);
  assert.equal(f.fark, -10000);
  assert.equal(f.tarife, 60000);          // 80.000 − 20.000 taksit (abonelik henüz bu faturada yok)
  assert.equal(f.tahmin, 110000);         // sonraki fatura: 80.000 + 30.000 abonelik
  assert.equal(f.kalan, 7);               // Aralık 2026 … Haziran 2027
  assert.throws(() => normalize({ format: FORMAT, items: [{ id: 'x', ad: 'X', tur: 'ev', gun: 1, taksit: { aylik: 1, bitis: '2027-13' } }] }), /taksit/);
});

test('24-month commitment from the first bill, without a monthly instalment amount; window and subscription filters', () => {
  const { fatura } = require('../docs/duzenli-liste.js');
  const [skt] = normalize({ format: FORMAT, items: [{ id: 'tel', ad: 'Telefon', tur: 'ev', gun: 12,
    gecmis: [{ ay: '2026-02', tutar: 100000 }, { ay: '2026-11', tutar: 140000 }, { ay: '2026-10', tutar: 90000 }],
    icerik: [{ ad: 'A', tutar: 30000, ay: '2026-11' }], taksit: { baslangic: '2026-02', bitis: '2028-01' } }] });
  const f = fatura(skt, '2026-12-13');
  assert.deepEqual([f.toplamAy, f.kalan, f.gecen, f.taksit], [24, 14, 10, 0]);
  assert.equal(f.ort, 110000);
  const son2 = fatura(skt, '2026-12-13', { pencere: 2 });
  assert.equal(son2.ort, 115000);                      // Eki 90.000 + Kas 140.000
  const haric = fatura(skt, '2026-12-13', { aboneHaric: true });
  assert.equal(haric.son.tutar, 110000);               // Kasım faturası − 30.000 abonelik
  assert.equal(haric.abone, 0);
  assert.throws(() => normalize({ format: FORMAT, items: [{ id: 'x', ad: 'X', tur: 'ev', gun: 1, taksit: { baslangic: '2028-02', bitis: '2028-01' } }] }), /taksit/);
});

test('statement merchant names are matched to the recurring payment', () => {
  const { eslesen } = require('../docs/duzenli-liste.js');
  const items = normalize({ format: FORMAT, items: [{ id: 'ms', ad: 'Microsoft 365', tur: 'abonelik', tutar: 12500, gun: 26, isyeri: ['MICROSOFT*STORE'], kategori: 'Abonelik' }] });
  assert.equal(eslesen('MICROSOFT*STORE  MSBILL.INFO', items)?.id, 'ms');
  assert.equal(eslesen('microsoft store', items)?.id, 'ms');
  assert.equal(eslesen('MICROSOFT AZURE', items), null);
});

test('subscriptions moved out of the phone bill stop counting after their last bill month', () => {
  const { fatura } = require('../docs/duzenli-liste.js');
  const [skt] = normalize({ format: FORMAT, items: [{ id: 'tel', ad: 'Telefon', tur: 'ev', gun: 11,
    gecmis: [{ ay: '2026-11', tutar: 130000 }], icerik: [{ ad: 'A', tutar: 30000, ay: '2026-11', son: '2026-12' }] }] });
  assert.equal(fatura(skt, '2026-12-05').abone, 30000);   // Aralık faturası hâlâ içeriyor
  assert.equal(fatura(skt, '2026-12-14').abone, 0);       // sıradaki (Ocak) faturada yok
  assert.equal(fatura(skt, '2026-12-14').tahmin, 100000);
  assert.throws(() => normalize({ format: FORMAT, items: [{ id: 'x', ad: 'X', tur: 'ev', gun: 1, icerik: [{ ad: 'A', tutar: 1, son: '2026-13' }] }] }), /içerik/);
});

test('payments fall into three classes and sort by day of month', () => {
  const { sinifOf, gunSira, SINIF } = require('../docs/duzenli-liste.js');
  assert.deepEqual(Object.keys(SINIF), ['ev', 'kart', 'dijital']);
  assert.equal(sinifOf({ tur: 'kart' }), 'kart');
  assert.equal(sinifOf({ tur: 'abonelik' }), 'dijital');
  for (const tur of ['ev', 'sigorta', 'diger']) assert.equal(sinifOf({ tur }), 'ev', tur);
  const sirali = [{ gun: 'son' }, { gun: 4 }, { gun: 28 }, { gun: 10 }].sort((a, b) => gunSira(a) - gunSira(b)).map(i => i.gun);
  assert.deepEqual(sirali, [4, 10, 28, 'son']);
});

test('insurance instalments include todays due date and respect the first and last plan months', () => {
  const plan = { gun: 16, taksit: { baslangic: '2026-12', bitis: '2027-02' } };
  assert.deepEqual(taksitPlani(plan, '2026-11-30'), { kalan: 3, sonraki: '2026-12-16' });
  assert.deepEqual(taksitPlani(plan, '2026-12-16'), { kalan: 3, sonraki: '2026-12-16' });
  assert.deepEqual(taksitPlani(plan, '2026-12-17'), { kalan: 2, sonraki: '2027-01-16' });
  assert.deepEqual(taksitPlani({ ...plan, gun: 31 }, '2027-02-28'), { kalan: 1, sonraki: '2027-02-28' });
  assert.deepEqual(taksitPlani(plan, '2027-02-17'), { kalan: 0, sonraki: '' });
  assert.equal(taksitPlani({ ...plan, durum: 'iptal' }, '2026-12-16'), null);
  assert.equal(taksitPlani({ gun: 16 }, '2026-12-16'), null);
});
