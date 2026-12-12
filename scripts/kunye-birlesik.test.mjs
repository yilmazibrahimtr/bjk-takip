import assert from 'node:assert/strict';
import test from 'node:test';
import B from '../docs/kunye-birlesik.js';

const r = (id, scope, values, updated = 1) => ({ id, scope, values, updated });

test('aynı rütbenin yazım farklı ve terfi kaydı olarak tekrarlarını birleştirir', () => {
  const records = [
    r('a', 'kunye/rutbe', { title: 'Komiser Yardımcısı', date: '2015' }),
    r('b', 'kunye/rutbe', { title: 'Kom. Yrd.', date: '2015-06', note: 'Akademi mezuniyeti' }),
    r('c', 'kunye/meslek', { title: 'Komiser rütbesine terfi', kind: 'Terfi', date: '2019' }),
    r('d', 'kunye/rutbe', { title: 'Komiser', date: '2019-06' }),
    r('e', 'kunye/rutbe', { title: 'Başkomiser', date: '2023' }),
    r('f', 'ocak/tarihler', { title: 'Başka kayıt', date: '2023' }),
  ];
  const { kayitlar, tekrarlar } = B.tekillestir(records);
  assert.equal(tekrarlar.length, 2);
  const rutbeler = kayitlar.filter(x => x.scope === 'kunye/rutbe').map(x => [x.values.title, x.values.date, x.values.note || '']);
  assert.deepEqual(rutbeler.sort(), [['Başkomiser', '2023', ''], ['Komiser Yardımcısı', '2015-06', 'Akademi mezuniyeti'], ['Komiser', '2019-06', '']]);
  assert.ok(!kayitlar.some(x => x.id === 'c'));
  assert.ok(kayitlar.some(x => x.id === 'f'));
});

test('farklı yıllardaki aynı adlı eğitimleri ayrı tutar, aynı dönemdekileri birleştirir', () => {
  const { kayitlar, tekrarlar } = B.tekillestir([
    r('a', 'kunye/egitimler', { title: 'Mali Soruşturma Kursu', date: '2018-03' }),
    r('b', 'kunye/egitimler', { title: 'Mali soruşturma kursu', date: '2018-03-12', place: 'Ankara' }),
    r('c', 'kunye/egitimler', { title: 'Mali Soruşturma Kursu', date: '2021-05' }),
  ]);
  assert.equal(tekrarlar.length, 1);
  assert.equal(kayitlar.length, 2);
  assert.equal(kayitlar.find(x => x.values.date.startsWith('2018')).values.place, 'Ankara');
});

test('yurt dışı görevi aynı tarihteki SEYİR ziyaretiyle eşleştirir', () => {
  const records = [
    r('g1', 'kunye/gorevler', { title: 'Polis İrtibat Görevi', date: '2024-01', end: '2024-07', place: 'Zagreb, Hırvatistan' }),
    r('g2', 'kunye/verdigim', { title: 'Eğiticinin eğitimi', date: '2023-05-10', end: '2023-05-14', place: 'Tiran' }),
    r('g3', 'kunye/egitimler', { title: 'Yıl boyu kurs', date: '2020' }),
  ];
  const trips = [
    { id: 't1', city: 'Zagreb', country: 'Hırvatistan', start: '2024-02-03', end: '2024-02-05' },
    { id: 't2', city: 'Tiran', country: 'Arnavutluk', start: '2023-05-09', end: '2023-05-15' },
    { id: 't3', city: 'Roma', country: 'İtalya', start: '2024-03-01', end: '2024-03-03' },
    { id: 't4', city: 'Antalya', country: 'Türkiye', scope: 'yurtici', start: '2020-06-01' },
  ];
  const { kayitTrip, tripKayit } = B.seyirEsle(records, trips);
  assert.equal(tripKayit.get('t1'), 'g1');
  assert.equal(tripKayit.get('t2'), 'g2');
  assert.ok(!tripKayit.has('t3') && !tripKayit.has('t4'));
  assert.equal(B.seyirEtiketi(kayitTrip.get('g1')), 'Zagreb, Hırvatistan');
});
