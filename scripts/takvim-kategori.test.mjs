import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const K = require('../docs/takvim-kategori.js');

test('yedi kategori ve 3B simgeler', () => {
  assert.equal(K.ADLAR.length, 7);
  assert.match(K.simge('Elçiliğe ziyaretçi'), /img\/takvim\/elcilik\.png/);
  assert.match(K.simge('Gebelik · doktor'), /img\/takvim\/gebelik\.png/);
  assert.match(K.simge('Kendi kategorim'), /takvim-kat-nokta/);
});

test('kâğıt program büyükelçinin programı; elçilikte olan ziyaretçi', () => {
  assert.equal(K.sinifla({ title: 'Gamze Zorlu makam ziyareti', place: 'BE', kagit: true }), 'Elçiliğe ziyaretçi');
  assert.equal(K.sinifla({ title: 'İki General için akşam yemeği', place: 'Residence', kagit: true }), 'Elçiliğe ziyaretçi');
  assert.equal(K.sinifla({ title: 'Lübnan BE Friendly Dinner', place: 'Lebanon Residence', kagit: true }), 'Büyükelçi · dış program');
  assert.equal(K.sinifla({ title: 'Büyükelçi Hastane', place: 'Samsung Hospital', kagit: true }), 'Büyükelçi · dış program');
});

test('elle girilenler: şahsi, doktor, gebelik, görev', () => {
  assert.equal(K.sinifla({ title: 'Kadın Doğum', place: "Dr. Sung's Clinic" }), 'Gebelik · doktor');
  assert.equal(K.sinifla({ title: 'Diş Randevusu', place: 'Thenew Dental Clinic' }), 'Doktor randevusu');
  assert.equal(K.sinifla({ title: 'KNPA görüşmesi' }), 'Ataşelik görevi');
  assert.equal(K.sinifla({ title: 'Akşam yemeği', place: 'Itaewon' }), 'Şahsi plan');
});

test('eski kategori adları yenisine çevrilir, kullanıcınınki korunur', () => {
  assert.equal(K.guncelle('Makam ziyareti', { title: 'Ziyaret', place: 'BE', source: 'Sekreter listesi' }), 'Elçiliğe ziyaretçi');
  assert.equal(K.guncelle('Yemek', { title: 'GAROK lunch', place: 'Shilla Hotel', source: 'Sekreter listesi' }), 'Büyükelçi · dış program');
  assert.equal(K.guncelle('Gebelik / bebek', {}), 'Gebelik · doktor');
  assert.equal(K.guncelle('Kişisel', { title: 'Diş', source: 'BÖRÜ elle-1' }), 'Doktor randevusu');
  assert.equal(K.guncelle('Konsolosluk', {}), 'Konsolosluk');
});

test('maç organizasyonu logosu', () => {
  assert.equal(K.orgLogo('Süper Lig', 'f'), 'img/lig/superlig.png');
  assert.equal(K.orgLogo('UEFA Europa League', 'f'), 'img/lig/uel.png');
  assert.equal(K.orgLogo('Avrupa Ligi', 'f'), 'img/lig/uel.png');
  assert.equal(K.orgLogo('EuroLeague', 'b'), 'img/lig/euroleague.png');
  assert.equal(K.orgLogo('BSL', 'b'), 'img/lig/tbf.png');
  assert.equal(K.orgLogo('Türkiye Kupası', 'f'), '');
});
