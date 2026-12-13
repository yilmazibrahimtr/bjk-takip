import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const K = require('../docs/kunye-gorunum.js');

const D = {
  rutbe: [{ title: 'Komiser Yardımcısı', date: '2015' }, { title: 'Komiser', date: '2019' }, { title: 'Başkomiser', date: '2023' }, { title: 'Emniyet Amiri', date: '2026' }],
  meslek: [
    { title: 'Büro Amiri', institution: 'Örnek Akademisi', place: 'Ankara', date: '2016', end: '2023-12', kind: 'Asli görev' },
    { title: 'Polis İrtibat Görevlisi', institution: 'Büyükelçilik', place: 'Zagreb, Hırvatistan', date: '2024-01', end: '2024-07', kind: 'Yurt dışı görevlendirme' },
    { title: 'Şube Müdürü', institution: 'İl Emniyet Müdürlüğü', place: 'Iğdır', date: '2025-07', end: '2025-11', kind: 'Asli görev' },
    { title: 'Güvenlik Ataşesi', institution: 'Büyükelçilik', place: 'Seul, Kore', date: '2025-12-15', kind: 'Yurt dışı görevlendirme' },
  ],
  yerler: [], gorevler: [{ title: 'Bölgesel toplantı', place: 'Sofya', kind: 'Toplantı', date: '2022-05' }],
  verdigim: [{ title: 'Mali soruşturma eğitimi', place: 'Tiran', audience: 'Arnavutluk polisi', kapsam: 'UNODC', date: '2021-03' }], koordinator: [], egitimler: [],
};

test('rütbe apoleti ve o tarihteki rütbe bulunur', () => {
  assert.equal(K.rutbeGorsel('Başkomiser'), 'img/rutbe/baskomiser.png');
  assert.equal(K.rutbeGorsel('Komiser Yardımcısı'), 'img/rutbe/komiser-yardimcisi.png');
  assert.equal(K.rutbeGorsel('Komiser'), 'img/rutbe/komiser.png');
  assert.equal(K.rutbeGorsel('Emniyet Amiri'), 'img/rutbe/emniyet-amiri.png');
  assert.equal(K.rutbeTarihte('2024-03', D.rutbe), 'Başkomiser');
  assert.equal(K.rutbeTarihte('2025-12-15', D.rutbe), 'Başkomiser');
  assert.equal(K.rutbeTarihte('2026-05', D.rutbe), 'Emniyet Amiri');
});

test('görev ve atama kartında rütbe, görev yeri ve unvan birlikte', () => {
  const o = K.ozet('meslek', D.meslek[2], D);
  assert.equal(o.b, 'Şube Müdürü');
  assert.match(o.alt, /Rütbe<\/em> Başkomiser/);
  assert.match(o.alt, /Görev yeri<\/em> İl Emniyet Müdürlüğü · Iğdır/);
  assert.match(o.gorsel, /baskomiser\.png/);
});

test('görev yerleri ve yurt dışı listesi türetilir', () => {
  const yerler = K.gorevYerleri(D).map(y => y.yer);
  assert.deepEqual(yerler, ['Seul, Kore', 'Iğdır', 'Zagreb, Hırvatistan', 'Ankara']);
  const yd = K.yurtDisiGorevler(D);
  assert.deepEqual(yd.map(x => x.tur), ['Yurt dışı görev', 'Yurt dışı görev', 'Toplantı', 'Eğitim verdim']);
  assert.equal(yd.find(x => x.tur === 'Eğitim verdim').kime, 'Arnavutluk polisi');
});

test('eğitim kartlarında kimden / kime / kapsam / nerede', () => {
  assert.match(K.ozet('egitimler', { title: 'Kurs', org: 'AGİT', kapsam: 'Sınır güvenliği', place: 'Viyana', date: '2020' }).alt, /Kimden<\/em> AGİT.*Kapsam<\/em> Sınır güvenliği.*Nerede<\/em> Viyana/);
  assert.match(K.ozet('verdigim', D.verdigim[0]).alt, /Kime<\/em> Arnavutluk polisi.*Nerede<\/em> Tiran.*Kapsam<\/em> UNODC/);
  assert.equal(K.akisAyrinti('kunye/meslek', D.meslek[3], D), 'Rütbeler: Başkomiser → Emniyet Amiri · Görev yeri: Büyükelçilik, Seul, Kore');
});

test('görev süresince taşınan bütün rütbeler', () => {
  assert.equal(K.rutbeSerisi(D.meslek[0], D.rutbe), 'Komiser Yardımcısı → Komiser → Başkomiser');
  assert.equal(K.rutbeSerisi(D.meslek[2], D.rutbe), 'Başkomiser');
  assert.match(K.ozet('meslek', D.meslek[0], D).alt, /Rütbeler<\/em> Komiser Yardımcısı → Komiser → Başkomiser/);
  assert.equal((K.ozet('meslek', D.meslek[0], D).gorsel.match(/<img/g) || []).length, 3);
});

test('toplantılar: kendi kayıtları ve görevlerdeki toplantılar', () => {
  const T = K.toplantilar({ ...D, toplantilar: [{ title: 'Interpol bölgesel toplantı', place: 'Lyon, Fransa', date: '2024-03', seyirId: 's1' }] });
  assert.deepEqual(T.map(x => x.title), ['Interpol bölgesel toplantı', 'Bölgesel toplantı']);
});

test('the first rank is shown as the first appointment, later ones as promotions', () => {
  const D = { rutbe: [{ title: 'Komiser Yardımcısı', date: '2015-07-01' }, { title: 'Komiser', date: '2019-07-01' }] };
  assert.match(K.ozet('rutbe', D.rutbe[0], D).alt, /İlk atama/);
  assert.match(K.ozet('rutbe', D.rutbe[1], D).alt, /Terfi/);
});
