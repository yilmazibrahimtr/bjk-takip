import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const K = require('../docs/takvim-kategori.js');

test('on kategori ve 3B simgeler', () => {
  assert.equal(K.ADLAR.length, 10);
  assert.match(K.simge('Elçilik Ziyareti'), /img\/takvim\/elcilik\.png/);
  assert.match(K.simge('Gebelik Kontrolü'), /img\/takvim\/gebelik\.png/);
  assert.match(K.simge('Kendi kategorim'), /takvim-kat-nokta/);
});

test('kâğıt program büyükelçinin programı; elçilikte olan ziyaretçi', () => {
  assert.equal(K.sinifla({ title: 'Gamze Zorlu makam ziyareti', place: 'BE', kagit: true }), 'Elçilik Ziyareti');
  assert.equal(K.sinifla({ title: 'İki General için akşam yemeği', place: 'Residence', kagit: true }), 'Elçilik Ziyareti');
  assert.equal(K.sinifla({ title: 'Lübnan BE Friendly Dinner', place: 'Lebanon Residence', kagit: true }), 'Büyükelçi / Dış Program');
  assert.equal(K.sinifla({ title: 'Büyükelçi Hastane', place: 'Samsung Hospital', kagit: true }), 'Büyükelçi / Dış Program');
});

test('elle girilenler: şahsi, doktor, gebelik, görev', () => {
  assert.equal(K.sinifla({ title: 'Kadın Doğum', place: "Dr. Sung's Clinic" }), 'Gebelik Kontrolü');
  assert.equal(K.sinifla({ title: 'Diş Randevusu', place: 'Thenew Dental Clinic' }), 'Doktor Randevusu');
  assert.equal(K.sinifla({ title: 'KNPA görüşmesi' }), 'Ataşe Unvanıyla Katılım');
  assert.equal(K.sinifla({ title: 'Akşam yemeği', place: 'Itaewon' }), 'Kişisel Plan');
});

test('eski kategori adları yenisine çevrilir, kullanıcınınki korunur', () => {
  assert.equal(K.guncelle('Makam ziyareti', { title: 'Ziyaret', place: 'BE', source: 'Sekreter listesi' }), 'Elçilik Ziyareti');
  assert.equal(K.guncelle('Yemek', { title: 'GAROK lunch', place: 'Shilla Hotel', source: 'Sekreter listesi' }), 'Büyükelçi / Dış Program');
  assert.equal(K.guncelle('Gebelik / bebek', {}), 'Gebelik Kontrolü');
  assert.equal(K.guncelle('Kişisel', { title: 'Diş', source: 'BÖRÜ elle-1' }), 'Doktor Randevusu');
  assert.equal(K.guncelle('Konsolosluk', {}), 'Konsolosluk');
});

test('eski 7 ad geçmiş satırlarda yeni kanonik adlara eşlenir', () => {
  for (const [oldName, newName] of Object.entries(K.YENI_ADLAR)) {
    assert.equal(K.guncelle(oldName), newName);
    assert.equal(K.bul(oldName).ad, newName);
  }
  for (const added of ['Sosyal Aktivite','Milli Gün','Resepsiyon']) assert.ok(K.bul(added));
  assert.equal(K.sinifla({title:'Türkiye Milli Gün resepsiyonu'}),'Resepsiyon');
});

test('maç organizasyonu logosu', () => {
  assert.equal(K.orgLogo('Süper Lig', 'f'), 'img/lig/superlig.png');
  assert.equal(K.orgLogo('UEFA Europa League', 'f'), 'img/lig/uel.png');
  assert.equal(K.orgLogo('Avrupa Ligi', 'f'), 'img/lig/uel.png');
  assert.equal(K.orgLogo('EuroLeague', 'b'), 'img/lig/euroleague.png');
  assert.equal(K.orgLogo('BSL', 'b'), 'img/lig/tbf.png');
  assert.equal(K.orgLogo('Türkiye Kupası', 'f'), '');
});
